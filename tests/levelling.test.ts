// Checks the levelling planner. Run with `npm test`.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { levelForXp, planRaids, xpToReach } from '../src/lib/levelling.ts';
import { RAID_MAPS } from '../src/lib/maps.ts';
import type { TraderTask, TraderTaskFile } from '../src/lib/traderTasks.ts';

const data: TraderTaskFile & { playerLevelXp: number[] } = JSON.parse(readFileSync(new URL('../src/data/trader-tasks.json', import.meta.url), 'utf8'));
const table = data.playerLevelXp;

test('XP and level conversions', () => {
  assert.equal(table.length, 79);
  assert.equal(xpToReach(table, 1), 0);
  assert.equal(xpToReach(table, 2), 1000);
  assert.equal(levelForXp(table, 0), 1);
  assert.equal(levelForXp(table, 999), 1);
  assert.equal(levelForXp(table, 1000), 2);
  for (const l of [10, 30, 50]) assert.equal(levelForXp(table, xpToReach(table, l)), l);
});

test('the plan picks the map with the most quest XP and opens follow-ups', () => {
  const q = (id: string, map: string, xp: number, extra: Partial<TraderTask> = {}): TraderTask => ({ id, name: id, trader: 't', minLevel: 1, tab: 1, xp, maps: [map], objectives: [], wiki: '', ...extra });
  const tasks = [q('a', 'Woods', 5000), q('b', 'Customs', 3000), q('c', 'Customs', 3000, { requires: [{ task: 'a', status: ['complete'] }] }), q('d', 'Customs', 2500)];
  const p = { id: 'p', name: 'P', statusOf: () => 'not_started' as const, levels: { level: 1 } };
  const plan = planRaids(tasks, [p], RAID_MAPS, table, 3);
  assert.deepEqual(plan.map((s) => s.map), ['Customs', 'Woods', 'Customs']);
  assert.deepEqual(plan[0].players[0].tasks.map((t) => t.id), ['b', 'd']);
  assert.ok(plan[0].players[0].levelAfter! >= 2);
});

test('with the real data, a new profile gets a 3-raid plan', () => {
  const p = { id: 'p', name: 'P', statusOf: () => 'not_started' as const, levels: { level: 5 } };
  const plan = planRaids(data.tasks, [p, { ...p, id: 'q' }], RAID_MAPS, table, 3);
  assert.equal(plan.length, 3);
  for (const s of plan) assert.ok(s.totalXp > 0 && s.players.length === 2);
});
