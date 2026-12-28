// Checks src/data/trader-tasks.json and the quest availability rules. Run with `npm test`.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { RAID_MAPS } from '../src/lib/maps.ts';
import { ANY_MAP, TASK_KEY, evaluateTasks, loyaltyNeeds, openPrerequisiteTasks, squadAvailability, parseLevels, taskGroups, taskKey, type TaskStatus, type TraderTask, type TraderTaskFile } from '../src/lib/traderTasks.ts';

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
    { id: 'a', name: 'A', trader: 't', minLevel: 1, tab: 1, xp: 0, maps: [], objectives: [], wiki: '' },
    { id: 'b', name: 'B', trader: 't', minLevel: 1, tab: 1, xp: 0, maps: [], objectives: [], wiki: '', requires: [{ task: 'a', status: ['complete'] }] },
    { id: 'c', name: 'C', trader: 't', minLevel: 1, tab: 1, xp: 0, maps: [], objectives: [], wiki: '', requires: [{ task: 'a', status: ['active'] }] },
    { id: 'd', name: 'D', trader: 't', minLevel: 1, tab: 1, xp: 0, maps: [], objectives: [], wiki: '', requires: [{ task: 'a', status: ['failed'] }] },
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

test('loyalty-tab gates count done quests of the trader on that tab; marking a quest active overrides', () => {
  const q = (id: string, extra: Partial<TraderTask> = {}): TraderTask => ({ id, name: id.toUpperCase(), trader: 't', minLevel: 1, tab: 2, xp: 0, maps: [], objectives: [], wiki: '', ...extra });
  const tasks = [
    q('a'), q('b'), q('other-tab', { tab: 1 }), q('other-trader', { trader: 'u' }),
    q('g', { gates: [{ kind: 'loyaltyTab', counter: 'c', tab: 2, min: 2 }] }),
    q('x', { gates: [{ kind: 'loyaltyTab', counter: 'c2', tab: null, min: 1 }] }),
    q('d', { gates: [{ kind: 'dialogue', traders: ['t'] }] }),
  ];
  const run = (done: string[], active: string[] = []) =>
    evaluateTasks(tasks, (id) => (done.includes(id) ? 'done' : active.includes(id) ? 'in_progress' : 'not_started'), () => 'Prapor');
  let s = run(['a', 'other-tab', 'other-trader']);
  assert.equal(s.get('g')!.isAvailable, false);
  assert.deepEqual(s.get('g')!.waitingFor, ['2 Prapor LL2 quests done (1 done)']);
  s = run(['a', 'b']);
  assert.equal(s.get('g')!.isAvailable, true);
  // A gate with no known tab asks for a check in game; a dialogue gate does not block.
  assert.deepEqual([s.get('x')!.isAvailable, s.get('x')!.isGated, s.get('d')!.isAvailable], [false, true, true]);
  s = run([], ['g', 'x']);
  assert.deepEqual([s.get('g')!.isAvailable, s.get('g')!.waitingFor, s.get('x')!.isAvailable, s.get('x')!.isGated], [true, [], true, false]);
});

test('every loyalty-tab gate is matched to a tab', () => {
  const gates = data.tasks.flatMap((t) => (t.gates ?? []).filter((g) => g.kind === 'loyaltyTab').map((g) => ({ t, g })));
  assert.ok(gates.length > 100, `only ${gates.length} loyalty-tab gates`);
  assert.deepEqual(gates.filter(({ g }) => g.kind === 'loyaltyTab' && g.tab == null).map(({ t }) => t.name), []);
});

// Every level at the top. The story rules are in tests/quest-gates.test.ts.
const karma = (value: number) => ({ level: 79, ll: Object.fromEntries(Object.keys(data.traders).map((id) => [id, 4])), karma: value });
const maxed = karma(6);

test('from an empty profile, every quest opens except ones that need a failed quest or a choice', () => {
  // Do every available quest, again and again, until nothing new opens.
  const status = new Map<string, TaskStatus>();
  for (;;) {
    const states = evaluateTasks(data.tasks, (id) => status.get(id) ?? 'not_started', undefined, maxed);
    const open = data.tasks.filter((t) => !status.has(t.id) && states.get(t.id)!.isAvailable);
    if (!open.length) break;
    for (const t of open) status.set(t.id, 'done');
  }
  const needsFail = (t: TraderTask, seen = new Set<string>()): boolean => {
    if (seen.has(t.id)) return false;
    seen.add(t.id);
    return (t.requires ?? []).some((r) => !r.status.includes('complete') && !r.status.includes('active')
      || needsFail(data.tasks.find((x) => x.id === r.task)!, seen));
  };
  const stuck = data.tasks.filter((t) => !status.has(t.id) && !needsFail(t)).map((t) => t.name);
  // Compensation for Damage needs a low Fence reputation.
  assert.deepEqual([...new Set(stuck.map((n) => n.split(' - ')[0]))], ['Compensation for Damage']);
  const low = evaluateTasks(data.tasks, () => 'not_started', undefined, karma(-4));
  assert.deepEqual(data.tasks.filter((t) => stuck.includes(t.name) && !low.get(t.id)!.isAvailable && !t.requires).map((t) => t.name), []);
});

test('a gated quest sits on the loyalty tab its gate counts', () => {
  for (const t of data.tasks) {
    for (const g of t.gates ?? []) if (g.kind === 'loyaltyTab') assert.equal(g.tab, t.tab, `${t.name}: gate counts LL${g.tab}, quest is on LL${t.tab}`);
  }
});

test('a level that is not set locks the quests that need it', () => {
  const q: TraderTask = { id: 'q', name: 'Q', trader: 'p', minLevel: 20, tab: 3, xp: 0, maps: [], objectives: [], wiki: '', traderLevels: [{ trader: 's', level: 2 }] };
  assert.deepEqual(loyaltyNeeds(q), [{ trader: 'p', level: 3 }, { trader: 's', level: 2 }]);
  const run = (levels: object) => evaluateTasks([q], () => 'not_started', (id) => id.toUpperCase(), parseLevels(JSON.stringify(levels))).get('q')!;
  assert.equal(run({}).isAvailable, false);
  assert.deepEqual(run({}).waitingFor, ['Player level 20 (your level is not set)', 'P LL3 (your loyalty level is not set)', 'S LL2 (your loyalty level is not set)']);
  // A quest that the player has taken shows the levels they must have.
  const other = { ...q, id: 'o' };
  assert.equal(evaluateTasks([q, other], (id) => (id === 'o' ? 'in_progress' : 'not_started')).get('q')!.isAvailable, true);
  assert.deepEqual(run({ level: 15, ll: { p: 2, s: 2 } }).waitingFor, ['Player level 20 (you are 15)', 'P LL3 (you have LL2)']);
  assert.equal(run({ level: 20, ll: { p: 3, s: 2 } }).isAvailable, true);
  // Bad values are ignored.
  assert.deepEqual(parseLevels('{"level":-1,"ll":{"p":9,"s":2}}'), { level: undefined, ll: { s: 2 } });
  assert.deepEqual(parseLevels('not json'), {});
});

test('catching up: earlier quests follow only "complete" requirements and skip done quests', () => {
  const q = (id: string, requires?: TraderTask['requires']): TraderTask => ({ id, name: id, trader: 't', minLevel: 1, tab: 1, xp: 0, maps: [], objectives: [], wiki: '', requires });
  const tasks = [
    q('a'), q('b', [{ task: 'a', status: ['complete'] }]), q('c', [{ task: 'b', status: ['complete'] }]),
    q('act'), q('fail'), q('d', [{ task: 'c', status: ['complete'] }, { task: 'act', status: ['active'] }, { task: 'fail', status: ['complete', 'failed'] }]),
  ];
  assert.deepEqual(openPrerequisiteTasks(tasks, 'd', () => 'not_started').sort(), ['a', 'b', 'c']);
  assert.deepEqual(openPrerequisiteTasks(tasks, 'd', (id) => (id === 'b' ? 'done' : 'not_started')), ['c']);
  // With the real data, marking the chain done meets every "complete" requirement of the quest.
  for (const t of data.tasks) {
    const pre = new Set(openPrerequisiteTasks(data.tasks, t.id, () => 'not_started'));
    const left = (t.requires ?? []).filter((r) => r.status.includes('complete') && !r.status.includes('failed') && !pre.has(r.task));
    assert.deepEqual(left, [], `${t.name}`);
  }
});

test('squad availability merges players and uses each player\'s own levels', () => {
  const q = (id: string, extra: Partial<TraderTask> = {}): TraderTask => ({ id, name: id, trader: 't', minLevel: 1, tab: 1, xp: 0, maps: [], objectives: [], wiki: '', ...extra });
  const tasks = [q('a'), q('b', { requires: [{ task: 'a', status: ['complete'] }] }), q('hi', { minLevel: 30 })];
  const progress: Record<string, Record<string, { status?: string; current_note?: string }>> = {
    p1: { 'task-a': { status: 'done' }, levels: { current_note: JSON.stringify({ level: 10 }) } },
    p2: { levels: { current_note: JSON.stringify({ level: 40 }) } },
  };
  const m = squadAvailability(tasks, [{ id: 'p1', name: 'One' }, { id: 'p2', name: 'Two' }], (p, k) => progress[p][k]);
  assert.deepEqual(m.get('a')?.map((x) => x.id), ['p2']);
  assert.deepEqual(m.get('b')?.map((x) => x.id), ['p1']);
  assert.deepEqual(m.get('hi')?.map((x) => x.id), ['p2']);
});

test('a player with a side never gets the other faction\'s quest', () => {
  const q = (id: string, faction?: 'USEC' | 'BEAR'): TraderTask => ({ id, name: id, trader: 't', minLevel: 1, tab: 1, xp: 0, maps: [], objectives: [], wiki: '', faction });
  const tasks = [q('u', 'USEC'), q('b', 'BEAR'), q('any')];
  const s = evaluateTasks(tasks, () => 'not_started', (id) => id, parseLevels(JSON.stringify({ side: 'USEC' })));
  assert.deepEqual(tasks.map((t) => s.get(t.id)!.isAvailable), [true, false, true]);
  // No side set: both versions show.
  const n = evaluateTasks(tasks, () => 'not_started');
  assert.deepEqual(tasks.map((t) => n.get(t.id)!.isAvailable), [true, true, true]);
});
