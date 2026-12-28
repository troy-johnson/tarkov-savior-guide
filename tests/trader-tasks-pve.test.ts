// Checks src/data/trader-tasks-pve.json (the PvE quests as a difference from the PvP file) and how the app applies it.
// Run with `npm test`.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { RAID_MAPS } from '../src/lib/maps.ts';
import { applyTaskDiff, evaluateTasks, isArenaTask, taskKey, TASK_KEY, type TaskStatus, type TraderTask, type TraderTaskDiff, type TraderTaskFile } from '../src/lib/traderTasks.ts';
import { needsInMode, type Need } from '../src/lib/items.ts';

const read = <T>(f: string): T => JSON.parse(readFileSync(new URL(`../src/data/${f}`, import.meta.url), 'utf8'));
const pvp = read<TraderTaskFile>('trader-tasks.json');
const diff = read<TraderTaskDiff>('trader-tasks-pve.json');
const pve = applyTaskDiff(pvp, diff);
const pvpIds = new Set(pvp.tasks.map((t) => t.id));

test('the PvE file is a small difference from the PvP file', () => {
  assert.equal(diff.mode, 'pve');
  assert.equal(diff.base, 'regular');
  assert.ok(diff.tasks.length < 100, `${diff.tasks.length} PvE records: the difference is not small any more`);
  for (const id of diff.remove) assert.ok(pvpIds.has(id), `removed task ${id} is not in the PvP file`);
  // Every record in the file is new or differs from the PvP record.
  const base = new Map(pvp.tasks.map((t) => [t.id, t]));
  for (const t of diff.tasks) assert.notDeepEqual(t, base.get(t.id), `${t.name} is the same as in PvP`);
});

test('the PvE list is complete and consistent', () => {
  const ids = new Set(pve.tasks.map((t) => t.id));
  assert.equal(pve.mode, 'pve');
  assert.equal(ids.size, pve.tasks.length, 'duplicate quest IDs');
  assert.ok(pve.tasks.length > 400, `only ${pve.tasks.length} PvE quests`);
  const known = new Set<string>(RAID_MAPS);
  for (const t of pve.tasks) {
    assert.match(taskKey(t.id), TASK_KEY);
    assert.ok(pve.traders[t.trader], `${t.name} has an unknown trader`);
    for (const m of t.maps) assert.ok(known.has(m), `${t.name} names unknown map ${m}`);
    for (const r of t.requires ?? []) assert.ok(ids.has(r.task), `${t.name} needs unknown quest ${r.task}`);
    for (const g of t.gates ?? []) if (g.kind === 'loyaltyTab') assert.equal(g.tab, t.tab, `${t.name}: gate counts LL${g.tab}, quest is on LL${t.tab}`);
  }
  // The build order (player level, then name) is kept.
  for (let i = 1; i < pve.tasks.length; i++) {
    const [a, b] = [pve.tasks[i - 1], pve.tasks[i]];
    assert.ok(a.minLevel < b.minLevel || (a.minLevel === b.minLevel && a.name <= b.name), `${a.name} before ${b.name}`);
  }
});

test('PvE has its own Arena quests, and the PvP Arena quests are gone', () => {
  const added = pve.tasks.filter((t) => !pvpIds.has(t.id));
  assert.ok(added.length > 0);
  assert.ok(added.every(isArenaTask), 'a PvE-only quest is not an Arena quest: check the Quests tab filters');
  assert.equal(pve.tasks.filter((t) => /\[PVP ZONE\]/.test(t.name)).length, 0);
});

test('from an empty PvE profile, every quest opens except ones that need a failed quest', () => {
  const status = new Map<string, TaskStatus>();
  for (;;) {
    const states = evaluateTasks(pve.tasks, (id) => status.get(id) ?? 'not_started', undefined, { level: 79, ll: Object.fromEntries(Object.keys(pve.traders).map((id) => [id, 4])), karma: 6 });
    const open = pve.tasks.filter((t) => !status.has(t.id) && states.get(t.id)!.isAvailable);
    if (!open.length) break;
    for (const t of open) status.set(t.id, 'done');
  }
  const byId = new Map(pve.tasks.map((t) => [t.id, t]));
  const needsFail = (t: TraderTask, seen = new Set<string>()): boolean => {
    if (seen.has(t.id)) return false;
    seen.add(t.id);
    return (t.requires ?? []).some((r) => (!r.status.includes('complete') && !r.status.includes('active')) || needsFail(byId.get(r.task)!, seen));
  };
  // Compensation for Damage needs a low Fence reputation.
  assert.deepEqual(pve.tasks.filter((t) => !status.has(t.id) && !needsFail(t) && !t.name.startsWith('Compensation for Damage')).map((t) => t.name), []);
});

test('applyTaskDiff removes, replaces, adds, and sorts', () => {
  const q = (id: string, minLevel: number, name = id): TraderTask => ({ id, name, trader: 't', minLevel, tab: 1, xp: 0, maps: [], objectives: [], wiki: '' });
  const base: TraderTaskFile = { built_at: '1', mode: 'regular', attribution: '', traders: {}, tasks: [q('a', 1), q('b', 2), q('c', 3)] };
  const out = applyTaskDiff(base, { built_at: '2', mode: 'pve', base: 'regular', attribution: '', remove: ['b'], tasks: [{ ...q('c', 1), xp: 5 }, q('d', 2)] });
  assert.deepEqual(out.tasks.map((t) => [t.id, t.minLevel, t.xp]), [['a', 1, 0], ['c', 1, 5], ['d', 2, 0]]);
  assert.equal(out.mode, 'pve');
  assert.equal(base.tasks.length, 3, 'the PvP file is not changed');
});

test('item needs follow the game mode', () => {
  const needs: Need[] = [
    { task: 'a', name: 'Both', count: 1, fir: false },
    { task: 'b', name: 'PvP', count: 1, fir: false, only: 'regular' },
    { task: 'c', name: 'PvE', count: 1, fir: false, only: 'pve' },
  ];
  assert.deepEqual(needsInMode(needs, 'regular').map((n) => n.name), ['Both', 'PvP']);
  assert.deepEqual(needsInMode(needs, 'pve').map((n) => n.name), ['Both', 'PvE']);
  // Every PvE-only need in the index points to a PvE quest.
  const index = read<{ needed: Record<string, Need[]> }>('items-index.json');
  const pveIds = new Set(pve.tasks.map((t) => t.id));
  for (const rows of Object.values(index.needed)) {
    for (const n of rows) if (n.only === 'pve') assert.ok(pveIds.has(n.task!), `${n.name} is not a PvE quest`);
    for (const n of rows) if (n.only === 'regular') assert.ok(pvpIds.has(n.task!), `${n.name} is not a PvP quest`);
  }
});
