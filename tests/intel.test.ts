// Checks the boss and event rows of the Intel tab and the Intel page. Run with `npm test`.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { activeBosses, eventRows, shownVersions, summarizeBosses } from '../src/lib/intel.ts';

const boss = (name: string, chance: number | null, isBoss = true, loc = 'Dorms') =>
  ({ mob: name, name, isBoss, chance, locations: [{ name: loc, chance: null, positions: [] }], maxEscorts: 0, trigger: null });

test('same-name spawns merge into one row with a chance range', () => {
  const rows = summarizeBosses([boss('Raider', 0.4, false, 'A'), boss('Raider', 0.25, false, 'B'), boss('Reshala', 0.35)]);
  assert.deepEqual(rows.map((r) => [r.name, r.lo, r.hi, r.groups]), [['Reshala', 0.35, 0.35, 1], ['Raider', 0.25, 0.4, 2]]);
});

test('active bosses are real bosses with a chance above zero, highest first', () => {
  const rows = summarizeBosses([boss('Raider', 0.9, false), boss('Tagilla', 0), boss('Killa', 0.3), boss('Glukhar', 1)]);
  assert.deepEqual(activeBosses(rows).map((r) => r.name), ['Glukhar', 'Killa']);
});

test('an event version shows only while a live event names it', () => {
  const versions = [
    { key: 'night', name: 'Night Factory', kind: 'permanent' as const, bosses: {} },
    { key: 'inf', name: 'Infected Factory', kind: 'event' as const, bosses: {} },
  ];
  assert.deepEqual(shownVersions(versions, []).map((v) => v.name), ['Night Factory']);
  const live = [{ name: 'Halloween', date: '', modes: '', maps: ['Factory'], changes: [{ level: 1, text: 'Infected Factory is open.' }] }];
  assert.deepEqual(shownVersions(versions, live).map((v) => v.name), ['Night Factory', 'Infected Factory']);
  const rows = eventRows(live, summarizeBosses([boss('Tagilla', 1)]), versions, 'regular');
  assert.deepEqual(rows.map((r) => [r.name, r.live]), [['Live event: Halloween', true], ['Tagilla always spawns', false], ['Night Factory', false], ['Infected Factory (event)', false]]);
});
