// Checks the price history for the charts. Run with `npm test`.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import type { Craft, CraftFile, CraftItem } from '../src/lib/crafts.ts';
import { DAY, change, craftSeries, dailyFromApi, datesInRange, inWeeks, mergeSeries, ownSeries } from '../src/lib/priceHistory.ts';

const t = (d: string) => Date.parse(`${d}T00:00:00Z`);

test('day files give one point a day, and missing prices are left out', () => {
  const index = { ids: ['a', 'b'], dates: ['2026-12-01', '2026-12-02', '2026-12-03'] };
  const days = [{ d: '2026-12-03', p: [30, 5] }, { d: '2026-12-01', p: [10] }, { d: '2026-12-02', p: [0, 4] }];
  assert.deepEqual(ownSeries(index, days, 'a'), [{ t: t('2026-12-01'), v: 10 }, { t: t('2026-12-03'), v: 30 }]);
  assert.deepEqual(ownSeries(index, days, 'b').map((p) => p.v), [4, 5]);
  assert.deepEqual(ownSeries(index, days, 'zzz'), []);
  assert.deepEqual(datesInRange(index, 1, t('2026-12-09') + 5000), ['2026-12-03']);
});

test('API points become one average a day; our own day wins when both have it', () => {
  const api = dailyFromApi([{ price: 100, timestamp: String(t('2026-12-01') + 1000) }, { price: 200, timestamp: t('2026-12-01') + 9000 }, { price: null, timestamp: t('2026-12-02') }, { price: 50, timestamp: '2026-12-02T10:00:00Z' }]);
  assert.deepEqual(api, [{ t: t('2026-12-01'), v: 150 }, { t: t('2026-12-02'), v: 50 }]);
  assert.deepEqual(mergeSeries([{ t: t('2026-12-02'), v: 60 }], api).map((p) => p.v), [150, 60]);
  assert.deepEqual(inWeeks(api, 1, t('2026-12-08') + 1), [{ t: t('2026-12-02'), v: 50 }]);
  assert.equal(change([{ t: 0, v: 100 }, { t: DAY, v: 125 }]), 0.25);
  assert.equal(change([{ t: 0, v: 100 }]), null);
});

test('craft trend: a day counts only when every flea-priced input and the output has a price', () => {
  const it = (avg: number, sell = 0, noFlea = 0): CraftItem => ['x', 1000, avg, avg, sell, 0, 0, 0, 0, noFlea];
  const file = { fee: [0, 0], traders: ['T'], items: { in: it(1000), tool: it(5000), out: it(4000) } } as unknown as CraftFile;
  const craft: Craft = { s: 'w', l: 1, t: 3600, in: [['in', 2], ['tool', 1, 1]], out: ['out', 1] };
  const prices: Record<string, Map<number, number>> = {
    in: new Map([[t('2026-12-01'), 1000], [t('2026-12-02'), 1500]]),
    out: new Map([[t('2026-12-01'), 4000], [t('2026-12-03'), 9000]]),
  };
  const rows = craftSeries(craft, file, (id) => prices[id] ?? new Map());
  assert.equal(rows.length, 1);
  assert.equal(rows[0].t, t('2026-12-01'));
  assert.equal(rows[0].cost, 2000);
  assert.ok(rows[0].value > 0 && rows[0].value <= 4000);
  assert.equal(rows[0].profit, rows[0].value - rows[0].cost);
});

test('the saved history has an index and a file for each listed day', () => {
  for (const mode of ['regular', 'pve']) {
    const index = JSON.parse(readFileSync(new URL(`../public/history/${mode}/index.json`, import.meta.url), 'utf8'));
    assert.ok(index.ids.length > 1000 && index.dates.length >= 1 && index.dates.length <= 84, mode);
    const last = JSON.parse(readFileSync(new URL(`../public/history/${mode}/${index.dates.at(-1)}.json`, import.meta.url), 'utf8'));
    assert.equal(last.d, index.dates.at(-1));
    assert.ok(last.p.length <= index.ids.length && last.p.filter((v: number) => v > 0).length > 1000, mode);
  }
});
