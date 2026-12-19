import test from 'node:test';
import assert from 'node:assert/strict';
import { countdown, parseTimers, remaining, togglePause, MAX_TIMERS, type Timer } from '../src/lib/hideoutTimers.ts';

const timer: Timer = { id: 1, name: 'Generator', kind: 'Fuel', end: 9000 };
test('timers use elapsed time across reloads and pause without drifting', () => {
  const [paused] = parseTimers(JSON.stringify([togglePause(timer, 4000)]));
  assert.equal(remaining(paused, 20000), 5000);
  const resumed = togglePause(paused, 20000);
  assert.equal(resumed.end, 25000);
  assert.equal(remaining(resumed, 25001), 0);
  assert.deepEqual(togglePause(resumed, 30000), resumed);
});
test('invalid timer records cannot break reminders', () => {
  assert.deepEqual(parseTimers('{'), []);
  assert.deepEqual(parseTimers(JSON.stringify([null, {}, { ...timer, paused: -1 }, { ...timer, end: 'bad' }])), []);
  assert.equal(parseTimers(JSON.stringify(Array(22).fill(timer))).length, MAX_TIMERS);
});
test('countdowns round up and support multi-day crafts', () => {
  assert.equal(countdown(1), '00:00:01');
  assert.equal(countdown(476000000), '132:13:20');
});
