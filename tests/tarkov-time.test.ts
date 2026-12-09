// Checks the in-game clock rule. Run with `npm test`.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { formatClock, realMsUntilTarkovHour, tarkovTimeOfDay } from '../src/lib/tarkovTime.ts';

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
