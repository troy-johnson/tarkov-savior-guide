// Checks src/data/trader-tasks.json and the quest availability rules. Run with `npm test`.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { RAID_MAPS } from '../src/lib/maps.ts';
import { ANY_MAP, TASK_KEY, evaluateTasks, taskGroups, taskKey, type TaskStatus, type TraderTask, type TraderTaskFile } from '../src/lib/traderTasks.ts';

const data: TraderTaskFile = JSON.parse(readFileSync(new URL('../src/data/trader-tasks.json', import.meta.url), 'utf8'));
const ids = new Set(data.tasks.map((t) => t.id));

test('every quest has an ID, a name, and a known trader', () => {
  assert.ok(data.tasks.length > 400, `only ${data.tasks.length} quests`);
  assert.equal(ids.size, data.tasks.length, 'duplicate quest IDs');
  for (const t of data.tasks) {
    assert.match(taskKey(t.id), TASK_KEY, `quest ID ${t.id} does not make a valid progress key`);
    assert.ok(t.name && !t.name.endsWith(' name'), `quest ${t.id} has no English name`);
    assert.ok(data.traders[t.trader], `quest ${t.name} has an unknown trader ${t.trader}`);
  }
});

test('every quest map is a raid map in the app', () => {
  const known = new Set<string>(RAID_MAPS);
  for (const t of data.tasks) {
    for (const m of t.maps) assert.ok(known.has(m), `quest ${t.name} names unknown map ${m}`);
    for (const g of taskGroups(t)) assert.ok(known.has(g) || g === ANY_MAP);
  }
});

test('every prerequisite points to a real quest, and the prerequisites have no cycle', () => {
  const byId = new Map(data.tasks.map((t) => [t.id, t]));
  for (const t of data.tasks) {
    for (const r of t.requires ?? []) assert.ok(ids.has(r.task), `quest ${t.name} needs unknown quest ${r.task}`);
  }
  const state = new Map<string, 'visiting' | 'done'>();
  const visit = (t: TraderTask, path: string[]) => {
    if (state.get(t.id) === 'done') return;
    assert.notEqual(state.get(t.id), 'visiting', `prerequisite cycle: ${[...path, t.name].join(' -> ')}`);
    state.set(t.id, 'visiting');
    for (const r of t.requires ?? []) visit(byId.get(r.task)!, [...path, t.name]);
    state.set(t.id, 'done');
  };
  for (const t of data.tasks) visit(t, []);
});

test('a new profile has quests to take at the start', () => {
  const states = evaluateTasks(data.tasks, () => 'not_started');
  const open = data.tasks.filter((t) => states.get(t.id)!.isAvailable && t.minLevel <= 1);
  assert.ok(open.length >= 5, `only ${open.length} quests open at level 1`);
  assert.ok(open.some((t) => t.maps.length > 0), 'no level-1 quest has a raid map');
});

test('requirement states: complete, active, and failed', () => {
  const tasks: TraderTask[] = [
    { id: 'a', name: 'A', trader: 't', minLevel: 1, xp: 0, maps: [], objectives: [], wiki: '' },
    { id: 'b', name: 'B', trader: 't', minLevel: 1, xp: 0, maps: [], objectives: [], wiki: '', requires: [{ task: 'a', status: ['complete'] }] },
    { id: 'c', name: 'C', trader: 't', minLevel: 1, xp: 0, maps: [], objectives: [], wiki: '', requires: [{ task: 'a', status: ['active'] }] },
    { id: 'd', name: 'D', trader: 't', minLevel: 1, xp: 0, maps: [], objectives: [], wiki: '', requires: [{ task: 'a', status: ['failed'] }] },
  ];
  const run = (a: TaskStatus) => evaluateTasks(tasks, (id) => (id === 'a' ? a : 'not_started'));
  let s = run('not_started');
  assert.deepEqual([s.get('b')!.isAvailable, s.get('c')!.isAvailable, s.get('d')!.isAvailable], [false, false, false]);
  assert.deepEqual(s.get('c')!.waitingFor, ['A (active)']);
  s = run('in_progress');
  assert.deepEqual([s.get('b')!.isAvailable, s.get('c')!.isAvailable, s.get('d')!.isAvailable], [false, true, false]);
  s = run('done');
  assert.deepEqual([s.get('a')!.isAvailable, s.get('b')!.isAvailable, s.get('c')!.isAvailable, s.get('d')!.isAvailable], [false, true, true, false]);
  s = run('blocked');
  assert.deepEqual([s.get('a')!.isFailed, s.get('b')!.isAvailable, s.get('d')!.isAvailable], [true, false, true]);
});

test('a quest with an untracked gate needs a check in game until it is marked active', () => {
  const tasks: TraderTask[] = [
    { id: 'g', name: 'G', trader: 't', minLevel: 1, xp: 0, maps: [], objectives: [], wiki: '', gates: [{ kind: 'loyaltyTab', counter: 'c', min: 1 }] },
    { id: 'h', name: 'H', trader: 't', minLevel: 1, xp: 0, maps: [], objectives: [], wiki: '', requires: [{ task: 'g', status: ['complete'] }], gates: [{ kind: 'dialogue', traders: ['t'] }] },
  ];
  let s = evaluateTasks(tasks, () => 'not_started');
  assert.deepEqual([s.get('g')!.isAvailable, s.get('g')!.isGated], [false, true]);
  // A gated quest whose tracked prerequisites are not met is locked, not "check in game".
  assert.deepEqual([s.get('h')!.isAvailable, s.get('h')!.isGated], [false, false]);
  s = evaluateTasks(tasks, (id) => (id === 'g' ? 'in_progress' : 'not_started'));
  assert.deepEqual([s.get('g')!.isAvailable, s.get('g')!.isGated], [true, false]);
  s = evaluateTasks(tasks, (id) => (id === 'g' ? 'done' : 'not_started'));
  assert.deepEqual([s.get('g')!.isAvailable, s.get('h')!.isGated], [false, true]);
});

test('loyalty-tab gates are read from the feed', () => {
  const gated = data.tasks.filter((t) => t.gates?.some((g) => g.kind === 'loyaltyTab'));
  assert.ok(gated.length > 50, `only ${gated.length} quests with a loyalty-tab gate`);
  for (const t of gated) for (const g of t.gates!) if (g.kind === 'loyaltyTab') assert.ok(g.counter && g.min >= 1, `bad gate on ${t.name}`);
});
