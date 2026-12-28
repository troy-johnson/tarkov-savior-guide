import assert from 'node:assert/strict';
import test from 'node:test';
import { countTraderQuests, emptyQuestCount, progressLabel, progressPercent } from '../src/lib/overview.ts';
import type { TaskStatus, TraderTask } from '../src/lib/traderTasks.ts';

const quest = (id: string, fields: Partial<TraderTask> = {}): TraderTask => ({
  id, name: id, trader: 'prapor', minLevel: 30, tab: 1, xp: 0, maps: [], objectives: [], wiki: '', ...fields,
});
const tasks = [
  quest('complete'),
  quest('active', { trader: 'skier' }),
  quest('failed', { trader: 'skier' }),
  quest('later'),
  quest('usec-done', { faction: 'USEC' }),
  quest('usec-later', { faction: 'USEC' }),
  quest('bear-later', { faction: 'BEAR', trader: 'skier' }),
  quest('bear-failed', { faction: 'BEAR', trader: 'skier' }),
  quest('arena', { name: 'Win a round [PVE ZONE]' }),
  quest('prestige', { prestige: true }),
];
const statuses: Record<string, TaskStatus> = {
  complete: 'done', active: 'in_progress', failed: 'blocked', 'usec-done': 'done',
  'bear-failed': 'blocked', arena: 'done', prestige: 'done',
};
const statusOf = (id: string) => statuses[id] ?? 'not_started';

test('trader counts add up to the headline and failed quests stay in the total', () => {
  const { total, byTrader } = countTraderQuests(tasks, 'BEAR', statusOf);
  assert.deepEqual(total, { done: 1, total: 6, active: 1, failed: 2 });
  assert.deepEqual([...byTrader], [
    ['prapor', { done: 1, total: 2, active: 0, failed: 0 }],
    ['skier', { done: 0, total: 4, active: 1, failed: 2 }],
  ]);
  for (const field of ['done', 'total', 'active', 'failed'] as const) {
    assert.equal(total[field], [...byTrader.values()].reduce((sum, row) => sum + row[field], 0));
  }
});

test('without a side, count completed faction quests only; with a side, count its full list', () => {
  assert.deepEqual(countTraderQuests(tasks, undefined, statusOf).total, { done: 2, total: 5, active: 1, failed: 1 });
  assert.deepEqual(countTraderQuests(tasks, 'USEC', statusOf).total, { done: 2, total: 6, active: 1, failed: 1 });
});

test('empty lists are zero and all completed quests are 100%', () => {
  const empty = countTraderQuests([], 'USEC', statusOf);
  assert.deepEqual(empty.total, emptyQuestCount());
  assert.equal(empty.byTrader.size, 0);
  assert.equal(progressLabel(empty.total), '0%');
  const complete = countTraderQuests([quest('complete'), quest('arena', { name: 'Win [PVP ZONE]' })], 'USEC', statusOf);
  assert.equal(progressLabel(complete.total), '100%');
  assert.equal(progressPercent({ done: 4, total: 3 }), 100);
});

test('partial progress never rounds to 0% or 100%', () => {
  assert.equal(progressLabel({ done: 1, total: 500 }), '<1%');
  assert.equal(progressLabel({ done: 499, total: 500 }), '99%');
});
