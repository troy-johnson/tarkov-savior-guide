import assert from 'node:assert/strict';
import { test } from 'node:test';
import { catchupSections, compareSquadQuests, evaluateQuestPlayers, questRow } from '../src/lib/squadQuests.ts';
import { taskKey, type TaskStatus, type TraderTask, type TraderTaskFile } from '../src/lib/traderTasks.ts';

const quest = (id: string, extra: Partial<TraderTask> = {}): TraderTask => ({
  id, name: id, trader: 't', minLevel: 1, tab: 1, xp: 100, maps: ['Customs'], objectives: [], wiki: '', ...extra,
});

function setup(tasks: TraderTask[], marks: Record<string, Record<string, TaskStatus>>, sides: Record<string, string> = {}) {
  const data: TraderTaskFile = { built_at: '', mode: '', attribution: '', tasks, traders: { t: { name: 'Trader', slug: 'trader' } } };
  const players = evaluateQuestPlayers(data, Object.keys(marks).map((id) => ({ id, name: id })), 'me', (id, key) => {
    if (key === 'levels') return { status: 'not_started', current_note: JSON.stringify({ side: sides[id] }) };
    const task = tasks.find((t) => taskKey(t.id) === key);
    return task ? { status: marks[id][task.id] ?? 'not_started' } : undefined;
  });
  return { players, compare: (extra = false) => compareSquadQuests(tasks, players, extra) };
}

test('compare two players in both directions and leave out quests done by both or neither', () => {
  const tasks = ['own', 'other', 'both', 'neither'].map((id) => quest(id));
  const { compare } = setup(tasks, { me: { own: 'done', both: 'done' }, brendan: { other: 'done', both: 'done' } });
  assert.deepEqual(compare().map((p) => p.quests.map((t) => t.id)), [['other'], ['own']]);
});

test('a quest counts once even when more than one of three squadmates has done it', () => {
  const tasks = ['shared', 'third'].map((id) => quest(id));
  const { players, compare } = setup(tasks, { me: { shared: 'done' }, brendan: { shared: 'done' }, sam: { third: 'done' } });
  assert.deepEqual(compare().map((p) => p.quests.map((t) => t.id)), [['third'], ['third'], ['shared']]);
  const row = questRow(tasks[0], players, 'sam');
  assert.equal(row.focus.playerId, 'sam');
  assert.deepEqual(row.squad.filter((p) => p.isDone).map((p) => p.playerId), ['me', 'brendan']);
});

test("filter each player's missing quests by their own side", () => {
  const tasks = [quest('usec', { faction: 'USEC' }), quest('bear', { faction: 'BEAR' })];
  const { compare } = setup(tasks, { me: { usec: 'done', bear: 'done' }, brendan: {}, sam: {} }, { me: 'USEC', brendan: 'BEAR' });
  assert.deepEqual(compare().map((p) => p.quests.map((t) => t.id)), [[], ['bear'], ['usec', 'bear']]);
});

test('group by the selected player’s status and sort active quests and prerequisites first', () => {
  const tasks = [
    quest('A later', { requires: [{ task: 'Z earlier', status: ['complete'] }] }),
    quest('Z earlier', { requires: [{ task: 'available', status: ['complete'] }] }),
    quest('available', { xp: 500 }),
    quest('active', { minLevel: 40, xp: 2 }),
    quest('gated', { gates: [{ kind: 'unpublished' }] }),
    quest('failed'),
  ];
  const done = Object.fromEntries(tasks.map((t) => [t.id, 'done' as const]));
  const { players, compare } = setup(tasks, { me: done, brendan: { active: 'in_progress', failed: 'blocked' } });
  const { ready, gated, locked, failed } = catchupSections(compare()[1].quests.map((t) => questRow(t, players, 'brendan')), tasks);
  assert.deepEqual(ready.map((t) => t.id), ['active', 'available']);
  assert.deepEqual(gated.map((t) => t.id), ['gated']);
  assert.deepEqual(locked.map((t) => [t.id, t.waitingFor]), [['Z earlier', ['available']], ['A later', ['Z earlier']]]);
  assert.deepEqual(failed.map((t) => t.id), ['failed']);
});

test('Arena and prestige quests count only when the switch is on', () => {
  const tasks = [quest('standard'), quest('arena', { name: '[PVP ZONE] Arena' }), quest('pve-arena', { name: '[PVE ZONE] Arena' }), quest('prestige', { prestige: true })];
  const { compare } = setup(tasks, { me: { standard: 'done', arena: 'done', 'pve-arena': 'done', prestige: 'done' }, brendan: {} });
  assert.deepEqual(compare()[1].quests.map((t) => t.id), ['standard']);
  assert.equal(compare()[1].hiddenExtra, true);
  assert.equal(compare(true)[1].quests.length, 4);
});
