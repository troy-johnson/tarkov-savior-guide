// Checks the Items tab data and rules. Run with `npm test`.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { advise, openNeeds, searchItems, type ItemsIndex, type PriceFile } from '../src/lib/items.ts';

const index: ItemsIndex = JSON.parse(readFileSync(new URL('../src/data/items-index.json', import.meta.url), 'utf8'));
const prices: PriceFile = JSON.parse(readFileSync(new URL('../src/data/prices-regular.json', import.meta.url), 'utf8'));

test('the index has names and prices', () => {
  assert.ok(Object.keys(index.items).length > 4000);
  assert.ok(Object.keys(prices.prices).length > 3000);
  for (const [id, needs] of Object.entries(index.needed)) {
    assert.ok(index.items[id], `needed item ${id} is not in the index`);
    for (const n of needs) assert.ok(n.name && n.count > 0 && (n.task || n.station));
  }
});

test('search finds by short name and by words in any order', () => {
  const name = (id: string) => index.items[id][0];
  assert.equal(name(searchItems(index, 'GasAn')[0]), 'Gas analyzer');
  assert.ok(searchItems(index, 'analyzer gas').map(name).includes('Gas analyzer'));
  assert.deepEqual(searchItems(index, '   '), []);
});

test('open needs and advice', () => {
  const needs = [
    { task: 't1', name: 'Quest A', count: 2, fir: true },
    { station: 's1', level: 2, name: 'Medstation 2', count: 1, fir: false },
  ];
  assert.equal(openNeeds(needs, () => false, () => 0).length, 2);
  assert.equal(openNeeds(needs, (t) => t === 't1', () => 2).length, 0);
  const name = () => 'Therapist';
  assert.equal(advise(needs, [10000, 9000, 5000, 0], 1, true, name).verdict, 'keep');
  assert.equal(advise([], [10000, 9000, 5000, 0], 2, true, name).verdict, 'sell-flea');
  assert.equal(advise([], [10000, 9000, 5000, 0], 2, true, name).perSlot, 5000);
  // Not sellable on the flea market: the trader price wins.
  assert.equal(advise([], [10000, 9000, 5000, 0], 1, false, name).verdict, 'sell-trader');
  assert.equal(advise([], undefined, 1, true, name).verdict, 'no-price');
});
