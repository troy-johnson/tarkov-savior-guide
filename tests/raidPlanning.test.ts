import test from 'node:test';
import assert from 'node:assert/strict';
import { readHistory, recordRaids } from '../src/lib/raidHistory.ts';
import { rankRaids } from '../src/lib/raidPicks.ts';
import type { LiveRaid } from '../src/lib/liveRaid.ts';

const raid: LiveRaid = {
  state: 'ended', rawMap: 'bigmap', map: 'Customs', mode: 'regular',
  raidStartedAt: '2026-12-19T12:00:00Z', endedAt: '2026-12-19T12:22:00Z',
  exit: 'survived', pos: { x: 1, y: 0, z: 2, at: '2026-12-19T12:05:00Z' },
  updatedAt: '2026-12-19T12:23:01Z',
};

test('keep simultaneous squad exits separate and ignore replays after reload', () => {
  const players = [{ id: 'a', live: raid }, { id: 'b', live: { ...raid, exit: 'killed' } }];
  const rows = recordRaids([], players);
  assert.deepEqual(rows.map(r => r.exit), ['survived', 'killed']);
  assert.equal(rows[0].end - rows[0].start!, 22 * 60000);
  assert.equal('pos' in rows[0], false);
  assert.deepEqual(recordRaids(readHistory(JSON.stringify(rows)), players), rows);
});

test('ignore cancelled queues, open raids and negative durations; preserve unknown outcomes', () => {
  const live: LiveRaid[] = [
    { ...raid, raidStartedAt: null, exit: null }, { ...raid, state: 'in_raid' },
    { ...raid, endedAt: '2026-12-19T11:00:00Z' }, { ...raid, exit: null, mode: null },
  ];
  const rows = recordRaids([], live.map((live, i) => ({ id: String(i), live })));
  assert.deepEqual(rows.map(r => [r.player, r.mode, r.exit]), [['3', null, null]]);
});

test('keep the newest 100 results and tolerate malformed storage', () => {
  assert.deepEqual(readHistory('['), []);
  assert.deepEqual(readHistory('[{},null]'), []);
  const rows = recordRaids([], Array.from({ length: 105 }, (_, i) => ({
    id: 'a', live: { ...raid, endedAt: new Date(Date.parse(raid.endedAt!) + i * 1000).toISOString() },
  })));
  assert.equal(rows.length, 100);
  assert.equal(rows.at(-1)?.end, Date.parse(raid.endedAt!) + 5000);
});

const step = { squad: [{ playerId: 'a', isAvailable: true }, { playerId: 'b', isAvailable: false }] };
const quest = [{ id: 'a', active: true }, { id: 'b', active: true }];
const maps = [
  { map: 'Woods', steps: [step, step], quests: [[{ id: 'b', active: false }]], locked: 5 },
  { map: 'Customs', steps: [], quests: [quest], locked: 0 },
];

test('shared active quests outrank individual steps; inactive quests and locked steps add no credit', () => {
  const [first, second] = rankRaids(maps, { steps: true, quests: true });
  assert.equal(first.map, 'Customs');
  assert.equal(first.shared, 1);
  assert.equal(first.total, 1);
  assert.deepEqual([...first.counts], [['a', 1], ['b', 1]]);
  assert.deepEqual([...second.counts], [['a', 2]]);
});

test('Story and Quests independently control ranking and shared counts', () => {
  const shared = { squad: step.squad.map(p => ({ ...p, isAvailable: true })) };
  const candidates = [{ ...maps[0], steps: [shared, step] }, maps[1]];
  const [story] = rankRaids(candidates, { steps: true, quests: false });
  assert.deepEqual([story.map, story.total, story.shared], ['Woods', 2, 1]);
  assert.equal(rankRaids(candidates, { steps: false, quests: true })[0].map, 'Customs');
  assert.ok(rankRaids(maps, { steps: false, quests: false }).every(c => c.total === 0));
});
