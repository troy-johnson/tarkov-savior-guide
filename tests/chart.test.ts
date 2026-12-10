// Checks the chart helpers. Run with `npm test`.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { chartRows, dayTicks, marks, niceTicks, shortRub } from '../src/lib/chart.ts';
import { DAY } from '../src/lib/priceHistory.ts';

test('short rouble labels', () => {
  assert.equal(shortRub(0), '0 ₽');
  assert.equal(shortRub(950), '950 ₽');
  assert.equal(shortRub(999.4), '999 ₽');
  assert.equal(shortRub(1000), '1k ₽');
  assert.equal(shortRub(1250), '1.3k ₽');
  assert.equal(shortRub(25_000), '25k ₽');
  assert.equal(shortRub(11_500), '11.5k ₽');
  assert.equal(shortRub(250_400), '250k ₽');
  assert.equal(shortRub(999_400), '999k ₽');
  assert.equal(shortRub(999_600), '1M ₽');
  assert.equal(shortRub(1_200_000), '1.2M ₽');
  assert.equal(shortRub(12_400_000), '12.4M ₽');
  assert.equal(shortRub(124_000_000), '124M ₽');
  assert.equal(shortRub(-3400), '-3.4k ₽');
  assert.equal(shortRub(-40), '-40 ₽');
});

test('date ticks end on the last day; long ranges step by weeks', () => {
  const t1 = Date.parse('2026-12-09T00:00:00Z');
  assert.deepEqual(dayTicks(t1, t1), [t1]);
  assert.deepEqual(dayTicks(t1 - 6 * DAY, t1), Array.from({ length: 7 }, (_, i) => t1 - (6 - i) * DAY));
  const two = dayTicks(t1 - 13 * DAY, t1);
  assert.equal(two.length, 7);
  assert.equal(two[1] - two[0], 2 * DAY);
  const four = dayTicks(t1 - 27 * DAY, t1);
  assert.deepEqual(four, [t1 - 21 * DAY, t1 - 14 * DAY, t1 - 7 * DAY, t1]);
  const twelve = dayTicks(t1 - 83 * DAY, t1);
  assert.equal(twelve[twelve.length - 1], t1);
  assert.ok(twelve.length <= 8);
  assert.equal(twelve[1] - twelve[0], 14 * DAY);
  assert.ok(dayTicks(t1 - 83 * DAY, t1, 4).length <= 4);
});

test('chart rows join lines by day, and marks find high, low, and latest', () => {
  const rows = chartRows([[{ t: 2, v: 20 }, { t: 1, v: 10 }], [{ t: 2, v: -5 }, { t: 3, v: 7 }]]);
  assert.deepEqual(rows, [{ t: 1, v0: 10 }, { t: 2, v0: 20, v1: -5 }, { t: 3, v1: 7 }]);
  assert.equal(marks([]), null);
  const m = marks([{ t: 1, v: 5 }, { t: 2, v: 9 }, { t: 3, v: 1 }, { t: 4, v: 9 }, { t: 5, v: 4 }]);
  assert.deepEqual(m, { hi: { t: 2, v: 9 }, lo: { t: 3, v: 1 }, last: { t: 5, v: 4 } });
});

test('y ticks are round numbers that cover the range', () => {
  assert.deepEqual(niceTicks(19_800, 33_400), [15_000, 20_000, 25_000, 30_000, 35_000]);
  assert.deepEqual(niceTicks(2_800, 49_600), [0, 10_000, 20_000, 30_000, 40_000, 50_000]);
  assert.deepEqual(niceTicks(-3_100, 8_200), [-5_000, -2_500, 0, 2_500, 5_000, 7_500, 10_000]);
  assert.deepEqual(niceTicks(100, 100), [90, 95, 100, 105, 110]);
  for (const [lo, hi] of [[1, 7], [123, 98_765], [-50_000, -1_000], [0.2, 0.9]]) {
    const t = niceTicks(lo, hi);
    assert.ok(t[0] <= lo && t[t.length - 1] >= hi && t.length >= 3 && t.length <= 8, `${lo}..${hi}: ${t}`);
  }
});
