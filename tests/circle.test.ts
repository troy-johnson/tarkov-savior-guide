// Checks the Cultist Circle data and the combination search. Run with `npm test`.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import {
  baseNeeded, bestValue, buyCost, candidates, cheapestCombo, fitsGrid, groupItems, paretoFront, sacrificeValue, searchCircle, tally,
  type Candidate, type CircleFile, type CircleItem,
} from '../src/lib/circle.ts';

const load = (name: string): CircleFile => JSON.parse(readFileSync(new URL(`../src/data/${name}`, import.meta.url), 'utf8'));
const files = [load('circle-regular.json'), load('circle-pve.json')];

const cand = (id: string, base: number, cost: number, area = 1): Candidate => ({ id, name: id, base, cost, from: 'flea', area, perRub: base / cost });

// Every set of up to `slots` items (repeats allowed): the cheapest that reaches `need`.
function bruteForce(list: Candidate[], need: number, slots: number, cells: number): number | null {
  let best: number | null = null;
  const walk = (start: number, left: number, base: number, cost: number, area: number) => {
    if (base >= need) { if (best === null || cost < best) best = cost; return; }
    if (!left) return;
    for (let i = start; i < list.length; i++) {
      if (area + list[i].area > cells) continue;
      walk(i, left - 1, base + list[i].base, cost + list[i].cost, area + list[i].area);
    }
  };
  walk(0, slots, 0, 0, 0);
  return best;
}

test('both circle files have items, prices, and special rituals', () => {
  for (const f of files) {
    assert.ok(Object.keys(f.items).length > 2000);
    assert.ok(Object.keys(f.special).length >= 40);
    assert.ok(f.wiki_revid > 0 && f.traders.length > 5);
    let priced = 0;
    for (const row of Object.values(f.items)) {
      assert.equal(row.length, 8);
      assert.ok(row[1] >= 1000 && row[6] >= 1 && row[7] >= 1);
      if (row[2] || row[3]) priced++;
    }
    assert.ok(priced > 1500);
    // The LEDX starts a special ritual (wiki, Unique Sacrifices).
    assert.ok(f.special['5c0530ee86f774697952d952']);
  }
});

test('buy cost: the cheaper of flea and trader, trader only without the flea', () => {
  const row: CircleItem = ['X', 100_000, 40_000, 50_000, 0, 2, 1, 1];
  assert.deepEqual(buyCost(row, true), { cost: 40_000, from: 'flea' });
  assert.deepEqual(buyCost(row, false), { cost: 50_000, from: 'trader' });
  assert.deepEqual(buyCost(['Y', 1, 10, 0, -1, 0, 1, 1], false), { cost: 0, from: null });
  assert.deepEqual(buyCost(['Z', 1, 0, 7, 0, 1, 1, 1], true), { cost: 7, from: 'trader' });
});

test('grid fit and amulet value', () => {
  assert.ok(fitsGrid(9, 6) && fitsGrid(6, 9) && fitsGrid(1, 1));
  assert.ok(!fitsGrid(10, 1) && !fitsGrid(7, 7));
  assert.equal(baseNeeded(400_000, false), 400_000);
  assert.equal(baseNeeded(400_000, true), 347_827);
  assert.ok(sacrificeValue(347_827, true) >= 400_000);
  assert.ok(sacrificeValue(347_826, true) < 400_000);
});

test('candidates leave out excluded items, ritual items, and flea-only items without the flea', () => {
  const f: CircleFile = {
    built_at: '', updated_at: '', attribution: '', wiki_revid: 1, traders: ['A'],
    special: { r: [['R', '1 h', 'x', 0]] },
    items: {
      a: ['A', 10_000, 5_000, 0, -1, 0, 1, 1],
      b: ['B', 10_000, 0, 6_000, 0, 1, 1, 1],
      r: ['R', 10_000, 1_000, 0, -1, 0, 1, 1],
      big: ['Big', 10_000, 1_000, 0, -1, 0, 10, 1],
      n: ['N', 10_000, 1_000, 0, -1, 0, 1, 1],
    },
  };
  assert.deepEqual(candidates(f, { flea: true, exclude: new Set(['n']) }).map((c) => c.id).sort(), ['a', 'b']);
  assert.deepEqual(candidates(f, { flea: false }).map((c) => c.id), ['b']);
  assert.deepEqual(candidates(f, { flea: true, allowRituals: true }).map((c) => c.id).sort(), ['a', 'b', 'n', 'r']);
  assert.deepEqual(bestValue(candidates(f, { flea: true }), 2).map((c) => c.id), ['n', 'a']);
});

test('pareto front drops items that another item beats', () => {
  const front = paretoFront([cand('a', 100, 50), cand('b', 90, 60), cand('c', 200, 120), cand('d', 100, 50, 4)]);
  assert.deepEqual(front.map((c) => c.id).sort(), ['a', 'c']);
});

test('cheapest combo matches a brute force search', () => {
  let seed = 7;
  const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31);
  for (let round = 0; round < 60; round++) {
    const list = Array.from({ length: 14 }, (_, i) => cand(`i${i}`, Math.round(10_000 + rnd() * 190_000), Math.round(5_000 + rnd() * 150_000), 1 + Math.floor(rnd() * 12)));
    const need = Math.round(100_000 + rnd() * 500_000);
    const slots = 1 + Math.floor(rnd() * 5);
    const cells = 20 + Math.floor(rnd() * 40);
    const got = cheapestCombo(list, need, slots, cells);
    const want = bruteForce(list, need, slots, cells);
    assert.equal(got ? got.cost : null, want, `round ${round}`);
    if (got) {
      assert.ok(got.base >= need && got.items.length <= slots && got.area <= cells);
      assert.equal(got.cost, got.items.reduce((a, x) => a + x.cost, 0));
    }
  }
});

test('cheapest combo: repeats, one big item, and no answer', () => {
  const list = [cand('a', 100_000, 30_000), cand('big', 450_000, 200_000), cand('c', 50_000, 40_000)];
  const r = cheapestCombo(list, 400_000);
  assert.deepEqual(r?.items.map((x) => x.id), ['a', 'a', 'a', 'a']);
  assert.equal(r?.cost, 120_000);
  assert.equal(cheapestCombo([cand('a', 10_000, 1)], 400_000), null);
  assert.equal(cheapestCombo(list, 0)?.items.length, 0);
});

test('the real data has a 400,000 combo with and without the flea', () => {
  for (const f of files) {
    for (const flea of [true, false]) {
      const r = cheapestCombo(candidates(f, { flea }), 400_000);
      assert.ok(r, `no combo (flea ${flea})`);
      assert.ok(r.base >= 400_000 && r.items.length <= 5);
      assert.ok(r.cost < 2_000_000, `cost ${r.cost}`);
      if (!flea) assert.ok(r.items.every((x) => x.from === 'trader'));
    }
  }
});

test('tally, grouping, and search', () => {
  const f = files[0];
  const ids = Object.keys(f.items).slice(0, 3);
  const t = tally(f, [...ids, ids[0]], true, false);
  assert.equal(t.count, 4);
  assert.equal(t.base, f.items[ids[0]][1] * 2 + f.items[ids[1]][1] + f.items[ids[2]][1]);
  assert.deepEqual(groupItems([{ id: 'a' }, { id: 'b' }, { id: 'a' }]), [{ id: 'a', count: 2 }, { id: 'b', count: 1 }]);
  const hits = searchCircle(f, 'ledx');
  assert.ok(hits.includes('5c0530ee86f774697952d952'));
  assert.deepEqual(searchCircle(f, '  '), []);
});
