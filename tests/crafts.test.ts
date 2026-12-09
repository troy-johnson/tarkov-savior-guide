// Checks the craft and barter data and the profit rules. Run with `npm test`.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { blockers, buyPrice, craftBlockers, craftProfit, fleaFee, inputCost, rankCrafts, sellPrice, type Craft, type CraftFile, type CraftItem, type Source } from '../src/lib/crafts.ts';

const load = <T,>(name: string): T => JSON.parse(readFileSync(new URL(`../src/data/${name}`, import.meta.url), 'utf8'));
const regular = load<CraftFile>('crafts-regular.json');
const pve = load<CraftFile>('crafts-pve.json');
const sources = load<{ items: Record<string, Source[]> }>('item-sources.json');

test('both craft files have crafts, stations, and prices', () => {
  for (const f of [regular, pve]) {
    assert.ok(f.crafts.length > 150);
    assert.ok(f.fee[0] > 0 && f.fee[1] > 0);
    for (const name of ['Workbench', 'Lavatory', 'Medstation', 'Nutrition Unit', 'Intelligence Center', 'Water Collector', 'Bitcoin Farm', 'Booze Generator']) {
      assert.ok(Object.values(f.stations).includes(name), `${name} is missing`);
    }
    for (const c of f.crafts) {
      assert.ok(f.stations[c.s], `station ${c.s} has no name`);
      assert.ok(c.l >= 1 && c.t > 0 && c.out[1] > 0);
      assert.ok(f.items[c.out[0]], `craft output ${c.out[0]} has no item row`);
    }
  }
});

test('How to get rows carry the IDs the app needs to check a player', () => {
  const rows = Object.values(sources.items).flat();
  assert.ok(rows.length > 100);
  for (const r of rows) {
    if (r.kind === 'craft') assert.ok(r.sid, `craft at ${r.station} has no station ID`);
    else assert.ok(r.tid, `barter at ${r.trader} has no trader ID`);
    if (r.quest) assert.ok(r.qid);
    for (const c of r.cost) assert.ok(regular.items[c.id], `${c.name} has no price row`);
  }
});

test('flea fee follows the tarkov.dev formula', () => {
  // Base price 38000 sold at 29430, rates 5%. Worked out by hand from the resolver code; not compared with the live API.
  assert.equal(fleaFee(38000, 29430, [0.05, 0.05]), 3423);
  assert.equal(fleaFee(38000, 29430, [0.05, 0.05], 1, 3), Math.round(3423.4 * 0.7));
  assert.ok(Math.abs(fleaFee(38000, 29430, [0.05, 0.05], 2) - 2 * 3423) <= 1, 'the fee is per item');
  assert.ok(fleaFee(1000, 10000, [0.05, 0.05]) > fleaFee(1000, 2000, [0.05, 0.05]), 'a higher price costs a higher fee');
  assert.equal(fleaFee(0, 100, [0.05, 0.05]), 0);
});

// [name, base, flea avg, flea low, trader sell, trader, trader buy, trader, LL, no flea]
const it = (o: Partial<{ base: number; avg: number; low: number; sell: number; buy: number; noFlea: boolean }>): CraftItem =>
  ['X', o.base ?? 1000, o.avg ?? 0, o.low ?? 0, o.sell ?? 0, 0, o.buy ?? 0, 1, 2, o.noFlea ? 1 : 0];
const file = (items: Record<string, CraftItem>, crafts: Craft[] = []): CraftFile =>
  ({ built_at: '', updated_at: '', attribution: '', fee: [0.05, 0.05], traders: ['Prapor', 'Therapist'], traderIds: ['p', 't'], stations: { w: 'Workbench' }, crafts, items });

test('buy and sell prices pick the better place', () => {
  const traders = ['Prapor', 'Therapist'];
  assert.deepEqual(buyPrice(it({ avg: 5000, buy: 4000 }), traders), { price: 4000, where: 'Therapist LL2' });
  assert.deepEqual(buyPrice(it({ avg: 3000, buy: 4000 }), traders), { price: 3000, where: 'flea' });
  assert.deepEqual(buyPrice(it({ low: 3000 }), traders), { price: 3000, where: 'flea' });
  assert.deepEqual(buyPrice(it({ avg: 3000, noFlea: true }), traders), { price: 0, where: '' });
  const f = file({});
  const s = sellPrice(it({ avg: 1000, sell: 500 }), f);
  assert.equal(s.where, 'flea');
  assert.equal(s.price, 1000 - fleaFee(1000, 1000, f.fee));
  assert.deepEqual(sellPrice(it({ avg: 1000, sell: 990 }), f), { price: 990, where: 'Prapor', fee: 0 });
  assert.deepEqual(sellPrice(it({ avg: 1000, sell: 400, noFlea: true }), f), { price: 400, where: 'Prapor', fee: 0 });
});

test('craft profit counts tools as free and flags missing prices', () => {
  const items = { a: it({ avg: 1000 }), tool: it({ avg: 99999 }), out: it({ sell: 5000 }), nop: it({}) };
  const c: Craft = { s: 'w', l: 1, t: 7200, in: [['a', 2], ['tool', 1, 1]], out: ['out', 2] };
  const p = craftProfit(c, file(items));
  assert.equal(p.cost, 2000);
  assert.equal(p.value, 10000);
  assert.equal(p.perHour, 4000);
  assert.ok(p.priced);
  const q = craftProfit({ ...c, in: [['nop', 1]] }, file(items));
  assert.equal(q.priced, false);
  assert.equal(q.perHour, 0);
  assert.deepEqual(inputCost([{ id: 'nop', count: 1 }], file(items)).missing, ['nop']);
});

test('rank puts the best craft first and unpriced crafts last', () => {
  const items = { a: it({ avg: 1000 }), out: it({ sell: 5000 }), nop: it({}) };
  const f = file(items, [
    { s: 'w', l: 1, t: 3600, in: [['a', 1]], out: ['out', 1] },
    { s: 'w', l: 2, t: 3600, in: [['nop', 1]], out: ['out', 1] },
    { s: 'w', l: 3, t: 1800, in: [['a', 1]], out: ['out', 1] },
  ]);
  const [w] = rankCrafts(f);
  assert.deepEqual(w.rows.map((r) => r.craft.l), [3, 1, 2]);
  for (const s of rankCrafts(regular)) {
    const priced = s.rows.filter((r) => r.priced).map((r) => r.perHour);
    assert.deepEqual(priced, [...priced].sort((a, b) => b - a), `${s.name} is not sorted`);
  }
});

test('sort by total profit puts the biggest single craft first, and stations follow their best craft', () => {
  const items = { a: it({ avg: 1000 }), out: it({ sell: 5000 }), big: it({ sell: 50000 }) };
  const f = file(items, [
    { s: 'w', l: 1, t: 1800, in: [['a', 1]], out: ['out', 1] },
    { s: 'w', l: 2, t: 36000, in: [['a', 1]], out: ['big', 1] },
    { s: 'm', l: 1, t: 3600, in: [['a', 1]], out: ['out', 2] },
  ]);
  const hour = rankCrafts(f, 0, 'hour');
  assert.deepEqual(hour.map((s) => s.station), ['m', 'w']);
  assert.deepEqual(hour.find((s) => s.station === 'w')!.rows.map((r) => r.craft.l), [1, 2]);
  const total = rankCrafts(f, 0, 'total');
  assert.deepEqual(total.map((s) => s.station), ['w', 'm']);
  assert.deepEqual(total[0].rows.map((r) => r.craft.l), [2, 1]);
  for (const s of rankCrafts(regular, 0, 'total')) {
    const priced = s.rows.filter((r) => r.priced).map((r) => r.profit);
    assert.deepEqual(priced, [...priced].sort((a, b) => b - a), `${s.name} is not sorted by total`);
  }
});

test('blockers check station level, loyalty, and quest', () => {
  const p = { levels: { w: 2 }, ll: { t: 1 }, taskDone: (id: string) => id === 'done' };
  assert.deepEqual(blockers({ kind: 'craft', sid: 'w', level: 2 }, p), { ok: true, why: [], unknown: false });
  assert.equal(blockers({ kind: 'craft', sid: 'w', level: 3, station: 'Workbench' }, p).why[0], 'Workbench 3 (has 2)');
  assert.equal(blockers({ kind: 'craft', sid: 'w', level: 1, qid: 'open', quest: 'Q' }, p).why[0], 'quest Q');
  assert.equal(blockers({ kind: 'craft', sid: 'w', level: 1, qid: 'done' }, p).ok, true);
  assert.equal(blockers({ kind: 'barter', tid: 't', level: 2, trader: 'Therapist' }, p).why[0], 'Therapist LL2 (has LL1)');
  assert.deepEqual(blockers({ kind: 'barter', tid: 'x', level: 2 }, p), { ok: false, why: [], unknown: true });
  assert.equal(blockers({ kind: 'barter', tid: 'x', level: 1 }, p).ok, true);
  assert.equal(craftBlockers({ s: 'w', l: 2, t: 1, in: [], out: ['o', 1] }, 'Workbench', p).ok, true);
});
