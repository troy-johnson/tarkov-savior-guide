import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { parseLiters, recordCheck, type CounterState } from '../counter-worker/src/counter.ts';
import {
  estimatedOpening, FLEA_KEY, FLEA_RAW_KEY, fleaIsLocked, fleaMarkTime, fuelPercent, fuelQuestionSnoozed, fuelRate,
  fuelStale, newestFleaMark, parseFuel, snoozeFuelQuestion,
} from '../src/lib/fuel.ts';
import { modeView, replaceMode } from '../src/lib/playMode.ts';

const fixture = readFileSync(new URL('./fixtures/fuel-counter.json', import.meta.url), 'utf8');
const hour = 3_600_000;
const now = Date.parse('2026-12-29T08:00:00Z');
const iso = (at: number) => new Date(at).toISOString();

test('parses the official counter and accepts common thousands separators', () => {
  for (const text of ['1 342 255', '1\u00a0342\u00a0255', '1\\u00a0342\\u00A0255', '1,342,255', '1.342.255', '1342255']) {
    assert.equal(parseLiters(fixture.replace('1 342 255', text)), 1_342_255);
  }
  assert.equal(parseLiters(fixture.replace('1 342 255', '0')), 0);
});

test('rejects challenge pages, unrelated or missing counters, and invalid readings', () => {
  for (const body of ['<html>Just a moment…</html>', '', '{"title":"Untar Control"}', fixture.replace('Liters transferred:', 'Players:')]) {
    assert.equal(parseLiters(body), null);
  }
  for (const text of ['-1', '', '12.5', '42 liters', '1,23,456', '1,234.255', '1000000001']) {
    assert.equal(parseLiters(fixture.replace('1 342 255', text)), null);
  }
});

test('keeps the last good value through failures and confirms a repeated drop', () => {
  const empty: CounterState = { latest: null, checkedAt: null, failedAt: null, suspect: null, history: [] };
  const offline = recordCheck(empty, now - 1, null);
  assert.equal(offline.latest, null);
  assert.equal(offline.failedAt, now - 1);
  const good = recordCheck(offline, now, 200);
  const suspect = recordCheck(good, now + hour, 100);
  assert.equal(suspect.latest?.liters, 200);
  assert.equal(suspect.checkedAt, now + hour);
  assert.equal(suspect.failedAt, now + hour);
  const failed = recordCheck(suspect, now + 2 * hour, null);
  assert.equal(failed.latest?.at, now);
  assert.equal(failed.failedAt, failed.checkedAt);
  const corrected = recordCheck(failed, now + 3 * hour, 100);
  assert.equal(corrected.latest?.liters, 100);
  assert.equal(corrected.suspect, null);
  assert.equal(recordCheck(corrected, now + 2 * hour, 999), corrected);
  const recovered = recordCheck(suspect, now + 2 * hour, 201);
  assert.equal(recordCheck(recovered, now + 3 * hour, 100).latest?.liters, 201);
  // The counter keeps rising after a correction, so the confirming value is higher than the first low one.
  assert.equal(recordCheck(suspect, now + 2 * hour, 110).latest?.liters, 110);
  assert.equal(recordCheck(suspect, now + 2 * hour, 90).latest?.liters, 200);
});

test('keeps at most one history sample per six hours for 14 days', () => {
  let state: CounterState = { latest: null, checkedAt: null, failedAt: null, suspect: null, history: [] };
  for (let h = 0; h < 24 * 20; h++) state = recordCheck(state, now + h * hour, h);
  assert.equal(state.history.length, 56);
  assert.ok(state.history.every((point, i) => !i || point.at - state.history[i - 1].at === 6 * hour));
  assert.equal(recordCheck(state, now + 24 * 35 * hour, null).history.length, 0);
});

const payload = {
  liters: 4_000_000, target: 8_000_000, readAt: iso(now), checkedAt: iso(now + hour), stale: false,
  history: [{ at: iso(now - 12 * hour), liters: 3_000_000 }],
};

test('validates API answers and never rounds up to 100%', () => {
  assert.equal(parseFuel(null), null);
  assert.equal(parseFuel({ ...payload, liters: 1.5 }), null);
  assert.equal(parseFuel({ ...payload, readAt: 'bad' }), null);
  assert.equal(parseFuel({ ...payload, checkedAt: iso(now - hour) }), null);
  assert.equal(fuelPercent(parseFuel({ ...payload, liters: 7_999_999 })!), 99);
  assert.equal(fuelPercent(parseFuel({ ...payload, liters: 8_000_000 })!), 100);
  assert.equal(fuelPercent(parseFuel({ ...payload, liters: 9_000_000 })!), 100);
  assert.equal(fuelStale(parseFuel(payload)!, now + 3 * hour), false);
  assert.equal(fuelStale(parseFuel(payload)!, now + 3 * hour + 1), true);
});

test('estimates from at least 12 hours of positive progress', () => {
  const reading = parseFuel(payload)!;
  assert.equal(fuelRate(reading), 1_000_000 / (12 * hour));
  assert.equal(estimatedOpening(reading)?.getTime(), now + 48 * hour);
  assert.equal(estimatedOpening({ ...reading, history: [] }), null);
  assert.equal(estimatedOpening({ ...reading, history: [{ at: now - 11 * hour, liters: 3_000_000 }] }), null);
  assert.equal(estimatedOpening({ ...reading, liters: 3_000_000 }), null);
  assert.equal(estimatedOpening({ ...reading, liters: 8_000_000 }), null);
});

test('the newest valid mark wins across players, including when a clock is behind', () => {
  const players = [{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }];
  const progress = {
    a: { [FLEA_RAW_KEY]: { current_note: 'open', updated_at: iso(now) } },
    b: { [FLEA_RAW_KEY]: { current_note: 'locked', updated_at: iso(now - hour) } },
  };
  const mark = newestFleaMark(players, progress);
  assert.equal(mark?.player.id, 'a');
  assert.equal(fleaIsLocked(mark, '1'), false);
  progress.b[FLEA_RAW_KEY].updated_at = fleaMarkTime(mark, now - hour);
  assert.equal(fleaIsLocked(newestFleaMark(players, progress), '0'), true);
  progress.b[FLEA_RAW_KEY].updated_at = iso(now);
  assert.equal(newestFleaMark([...players].reverse(), progress)?.player.id, 'b');
  progress.b[FLEA_RAW_KEY].current_note = '{"locked":true}';
  assert.equal(newestFleaMark(players, progress)?.player.id, 'a');
  progress.a[FLEA_RAW_KEY].updated_at = 'invalid';
  assert.equal(newestFleaMark(players, progress), null);
});

test('legacy value is a fallback only, and the mark round trips with Seasonal records', () => {
  assert.equal(fleaIsLocked(null, null), true);
  assert.equal(fleaIsLocked(null, '1'), true);
  assert.equal(fleaIsLocked(null, '0'), false);
  assert.match(FLEA_RAW_KEY, /^[a-z0-9-]{1,160}$/);
  const record = { status: 'not_started', current_note: 'open', updated_at: iso(now) };
  const raw = { [FLEA_RAW_KEY]: record };
  assert.deepEqual(modeView(raw, 'seasonal'), { [FLEA_KEY]: record });
  assert.deepEqual(replaceMode({}, 'seasonal', modeView(raw, 'seasonal')), raw);
  assert.deepEqual(modeView(raw, 'regular'), {});
  assert.deepEqual(modeView(raw, 'pve'), {});
  assert.deepEqual(replaceMode(raw, 'regular', {}), raw);
});

test('not yet expires six hours later and rejects a bad saved value', () => {
  const until = snoozeFuelQuestion(now);
  assert.equal(fuelQuestionSnoozed(until, now + 6 * hour - 1), true);
  assert.equal(fuelQuestionSnoozed(until, now + 6 * hour), false);
  assert.equal(fuelQuestionSnoozed('garbage', now), false);
  assert.equal(fuelQuestionSnoozed('Infinity', now), false);
});
