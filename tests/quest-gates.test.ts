// Checks the unlock rules that the feed leaves out (src/lib/questGates.ts). Run with `npm test`.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { heldBack } from '../src/lib/blockers.ts';
import { withLighthouseBtr } from '../src/lib/lighthouseBtr.ts';
import { QUEST_RULES, TRADER_UNLOCKS, withQuestGates } from '../src/lib/questGates.ts';
import { applyTaskDiff, evaluateTasks, isArenaTask, parseLevels, playerLevels, type PlayerLevels, type TaskStatus, type TraderTaskFile } from '../src/lib/traderTasks.ts';
import { withUntarQuests } from '../src/lib/untarQuests.ts';

const read = (f: string) => JSON.parse(readFileSync(new URL(`../src/data/${f}`, import.meta.url), 'utf8'));
const pvp: TraderTaskFile = read('trader-tasks.json');
const data = withQuestGates(withUntarQuests(withLighthouseBtr(pvp)));
const stepIds = new Set<string>(read('quests.json').quests.flatMap((c: { steps: Array<{ id: string }> }) => c.steps.map((s) => s.id)));
const trader = (name: string) => Object.keys(data.traders).find((id) => data.traders[id].name === name)!;
const task = (name: string) => data.tasks.find((t) => t.name.replace(/ \[PV[PE] ZONE\]$/, '') === name)!;
const pve = withQuestGates(applyTaskDiff(pvp, read('trader-tasks-pve.json')));
const run = (levels: PlayerLevels = {}, status: Record<string, TaskStatus> = {}) =>
  evaluateTasks(data.tasks, (id) => status[id] ?? 'not_started', (id) => data.traders[id]?.name ?? id, levels);
const shown = (s: ReturnType<typeof run>) => data.tasks.filter((t) => s.get(t.id)!.isAvailable && !isArenaTask(t));

test('every rule names a real trader, quest and story step', () => {
  for (const [name, rule] of Object.entries(TRADER_UNLOCKS)) {
    assert.ok(trader(name), name);
    for (const s of rule.steps ?? []) assert.ok(stepIds.has(s), s);
    if (rule.quest) assert.ok(task(rule.quest[1]), rule.quest[1]);
  }
  for (const [who, name, extra] of QUEST_RULES) {
    assert.ok(data.tasks.some((t) => t.name === name && t.trader === trader(who)), name);
    for (const q of extra.anyOf ?? []) assert.ok(task(q[1]), q[1]);
    for (const g of extra.gates ?? []) if (g.kind === 'story') for (const s of g.steps) assert.ok(stepIds.has(s), s);
  }
});

test('a new character sees only quests from traders that are open, with no level or reputation need', () => {
  const open = shown(run());
  const names = new Set(open.map((t) => data.traders[t.trader].name));
  assert.deepEqual([...names].filter((n) => n in TRADER_UNLOCKS), []);
  assert.ok(open.length > 0);
  for (const t of open) assert.ok(t.minLevel <= 1 && t.tab === 1, t.name);
  const pveStates = evaluateTasks(pve.tasks, () => 'not_started');
  assert.deepEqual(pve.tasks.filter((t) => pveStates.get(t.id)!.isAvailable && pve.traders[t.trader].name in TRADER_UNLOCKS).map((t) => t.name), []);
});

test('a trader opens by a Tour step, a loyalty level, a taken quest, or the quest that unlocks them', () => {
  const can = (name: string, levels?: PlayerLevels, status?: Record<string, TaskStatus>) => run(levels, status).get(task(name).id)!.isAvailable;
  assert.equal(can('Shooting Cans'), false);
  assert.ok(can('Shooting Cans', { storyDone: (s) => s === 'tour--talk-to-skier-2' }));
  assert.ok(can('Shooting Cans', { ll: { [trader('Prapor')]: 1 } }));
  assert.ok(can('Shooting Cans', {}, { [task('Debut').id]: 'in_progress' }));
  assert.equal(can('Acquaintance', {}, { [task('Introduction').id]: 'in_progress' }), false);
  assert.ok(can('Acquaintance', {}, { [task('Introduction').id]: 'done' }));
  assert.equal(can('Honest Review'), false);
  assert.ok(can('Honest Review', {}, { [task('A Helping Hand').id]: 'in_progress' }));
});

test('Fence reputation, Boreas steps and faction counts lock their quests', () => {
  const of = (name: string, levels: PlayerLevels, status: Record<string, TaskStatus> = {}) => run(levels, status).get(task(name).id)!;
  assert.deepEqual(of('Establish Contact', {}).waitingFor, ['Fence reputation at least 4 (not set)']);
  assert.deepEqual(of('Establish Contact', { karma: 1.5 }).waitingFor, ['Fence reputation at least 4 (you have 1.5)']);
  assert.ok(of('Establish Contact', { karma: 4 }).isAvailable);
  assert.equal(of('Compensation for Damage - Wager', { karma: 2 }).isAvailable, false);
  assert.ok(of('Compensation for Damage - Wager', { karma: -1 }).isAvailable);
  assert.equal(of('Fresh Stock', {}).isAvailable, false);
  assert.ok(of('Fresh Stock', { storyDone: (s) => s === 'boreas--ask-mechanic-to-decode-the-hard-drives' }).isAvailable);
  const jaeger = { [trader('Jaeger')]: 2 };
  assert.ok(of('The Huntsman Path - Factory Chief', { side: 'BEAR', ll: jaeger }).isAvailable);
  assert.deepEqual(of('The Huntsman Path - Factory Chief', { side: 'USEC', ll: jaeger }).waitingFor, ['4 Jaeger LL2 quests done (0 done)']);
});

test('levels keep the reputation, and the story comes from the progress records', () => {
  assert.equal(parseLevels('{"karma":-0.5}').karma, -0.5);
  assert.equal(parseLevels('{"karma":"x"}').karma, undefined);
  const l = playerLevels((k) => (k === 'levels' ? { current_note: '{"level":7}' } : k === 'tour--talk-to-skier' ? { status: 'done' } : undefined));
  assert.deepEqual([l.level, l.storyDone!('tour--talk-to-skier'), l.storyDone!('tour--talk-to-mechanic')], [7, true, false]);
});

test('the blocker view names the quest that opens a trader', () => {
  const p = { id: 'a', name: 'A', levels: { ll: { [trader('Mechanic')]: 1 } }, statusOf: () => 'not_started' as TaskStatus };
  const mate = { id: 'b', name: 'B', levels: {}, statusOf: (id: string): TaskStatus => (id === task('Acquaintance').id ? 'done' : 'not_started') };
  const group = heldBack(data.tasks, p, [mate], data.traders).find((g) => g.tasks.some((t) => t.task.name === 'Acquaintance'))!;
  assert.ok(group.blockers.some((b) => b.kind === 'quest' && b.task.name === 'Introduction'));
});

test('with every level and story step, every quest still opens', () => {
  const ll = Object.fromEntries(Object.keys(data.traders).map((id) => [id, 4]));
  const seen = new Set<string>();
  for (const side of ['USEC', 'BEAR'] as const) for (const karma of [6, -4]) {
    const status: Record<string, TaskStatus> = {};
    for (;;) {
      const s = run({ level: 79, ll, side, karma, storyDone: () => true }, status);
      const next = data.tasks.filter((t) => !status[t.id] && (s.get(t.id)!.isAvailable || s.get(t.id)!.isGated));
      if (!next.length) break;
      for (const t of next) { status[t.id] = 'done'; seen.add(t.id); }
    }
  }
  const byId = new Map(data.tasks.map((t) => [t.id, t]));
  const needsFail = (id: string): boolean => (byId.get(id)!.requires ?? []).some((r) => (r.status.length === 1 && r.status[0] === 'failed') || needsFail(r.task));
  assert.deepEqual(data.tasks.filter((t) => !seen.has(t.id) && !needsFail(t.id)).map((t) => t.name), []);
});
