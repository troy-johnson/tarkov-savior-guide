// Checks the in-game clock rule. Run with `npm test`.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { formatClock, realMsUntilTarkovHour, tarkovTimeOfDay, clockCorrection, nextClockTick } from '../src/lib/tarkovTime.ts';

test('update at the game minute boundary even between real seconds', () => {
  const t = Date.parse('2026-12-18T16:09:59.800Z');
  const left = tarkovTimeOfDay(t, 'left');
  assert.equal(formatClock(left), '20:09');
  assert.equal(nextClockTick(left), 200);
  assert.equal(formatClock(tarkovTimeOfDay(t + nextClockTick(left), 'left')), '20:10');
});

test('one observation corrects both clocks across midnight without changing their speed', () => {
  const offset = clockCorrection(0, '23:59:53');
  assert.equal(offset, -10807000);
  assert.equal(formatClock(tarkovTimeOfDay(0, 'right', offset)), '11:59');
  assert.equal(formatClock(tarkovTimeOfDay(1000, 'left', offset)), '00:00');
  assert.equal(clockCorrection(0, '03:01'), 60000);
  assert.equal(clockCorrection(0, '24:00'), null);
  assert.equal(clockCorrection(0, '00:60'), null);
});

test('in-game clocks', () => {
  // Unix 0 is 03:00 on the left clock and 15:00 on the right clock.
  assert.equal(formatClock(tarkovTimeOfDay(0, 'left')), '03:00');
  assert.equal(formatClock(tarkovTimeOfDay(0, 'right')), '15:00');
  // One real hour is 7 in-game hours.
  assert.equal(formatClock(tarkovTimeOfDay(3600_000, 'left')), '10:00');
  // From 03:00 to 10:00 in game is one real hour.
  assert.equal(realMsUntilTarkovHour(0, 'left', 10), 3600_000);
  // A full in-game day is 24/7 real hours.
  assert.equal(realMsUntilTarkovHour(0, 'left', 3), (24 * 3600_000) / 7);
});
