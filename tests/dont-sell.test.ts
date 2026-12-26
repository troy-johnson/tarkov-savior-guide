// Checks the raid screen's "Don't sell" list. Run with `npm test`.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { dontSellList, filterDontSell, notNeeded, type ItemsIndex, type NeedPlayer } from '../src/lib/items.ts';

const index: ItemsIndex = {
  built_at: '',
  items: { gas: ['Gas analyzer', 'GasAn', 1, 1], bolts: ['Bolts', 'Bolts', 1, 1], salewa: ['Salewa', 'Salewa', 1, 1], wires: ['Wires', 'Wires', 1, 1] },
  needed: {
    gas: [{ task: 'q1', name: 'Kind of sabotage', count: 1, fir: true }, { station: 'lav', level: 2, name: 'Lavatory 2', count: 2, fir: true }],
    bolts: [{ station: 'wb', level: 1, name: 'Workbench 1', count: 3, fir: false }],
    salewa: [{ task: 'q2', name: 'Shortage', count: 3, fir: true }],
    wires: [{ station: 'lav', level: 3, name: 'Lavatory 3', count: 5, fir: true }],
  },
};
const player = (name: string, done: string[], active: string[], levels: Record<string, number>): NeedPlayer => ({
  name, taskDone: (t) => done.includes(t), taskActive: (t) => active.includes(t), level: (s) => levels[s] ?? 0,
});

test('only open needs count, close needs first', () => {
  const rows = dontSellList(index, [player('Troy', ['q2'], [], { lav: 1 }), player('Brendan', [], ['q2'], { lav: 2 })]);
  assert.deepEqual(rows.map((r) => r.id), ['wires', 'bolts', 'gas', 'salewa']);
  const gas = rows[2];
  // Troy: quest q1 (not active) and Lavatory 2 (next level); Brendan: q1 only (Lavatory 2 built).
  assert.equal(gas.total, 4);
  assert.equal(gas.people, 2);
  assert.deepEqual(gas.needs.filter((n) => n.soon).map((n) => `${n.who}:${n.name}`), ['Troy:Lavatory 2']);
  assert.equal(rows[3].needs[0].who, 'Brendan');
  assert.equal(rows[0].total, 10);
});

test('done quests and built levels drop off', () => {
  assert.deepEqual(dontSellList(index, [player('Troy', ['q1', 'q2'], [], { lav: 3, wb: 1 })]), []);
});

test('filter by item or by need name', () => {
  const rows = dontSellList(index, [player('Troy', [], [], {})]);
  assert.deepEqual(filterDontSell(rows, 'gasan').map((r) => r.id), ['gas']);
  assert.deepEqual(filterDontSell(rows, 'lavatory').map((r) => r.id).sort(), ['gas', 'wires']);
  assert.equal(filterDontSell(rows, '  ').length, 4);
});

test('needs that are not found in raid count, and keep their tag', () => {
  const rows = dontSellList(index, [player('A', [], [], {})]);
  assert.equal(rows.find((r) => r.id === 'bolts')?.needs[0].fir, false);
  assert.equal(rows.find((r) => r.id === 'gas')?.needs[0].fir, true);
});

test('a need of the other game mode does not count', () => {
  const modes: ItemsIndex = { ...index, needed: { gas: [{ task: 'p', name: 'PvP only', count: 1, fir: false, only: 'regular' }], bolts: [{ task: 'e', name: 'PvE only', count: 1, fir: false, only: 'pve' }] } };
  const squad = [player('A', [], [], {})];
  assert.deepEqual(dontSellList(modes, squad, 'regular').map((r) => r.id), ['gas']);
  assert.deepEqual(dontSellList(modes, squad, 'pve').map((r) => r.id), ['bolts']);
});

test('a wishlist item counts, also when no quest needs it', () => {
  const extra: ItemsIndex = { ...index, items: { ...index.items, gpu: ['Graphics card', 'GPU', 2, 1] } };
  const rows = dontSellList(extra, [{ ...player('A', ['q1', 'q2'], [], { lav: 3, wb: 1 }), wishes: new Map([['gpu', 2]]) }]);
  assert.deepEqual(rows.map((r) => [r.id, r.total, r.needs[0].name]), [['gpu', 2, 'Wishlist']]);
});

test('an item without a need is named, not hidden', () => {
  const rows = dontSellList(index, [player('A', ['q2'], [], {})]);
  assert.deepEqual(notNeeded(index, rows, 'salewa'), ['salewa']);
  assert.deepEqual(notNeeded(index, rows, 'gas'), []);
});
