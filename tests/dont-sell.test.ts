// Checks the raid screen's "Don't sell" list. Run with `npm test`.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { dontSellList, filterDontSell, type ItemsIndex, type NeedPlayer } from '../src/lib/items.ts';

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

test('only open FIR needs count, close needs first', () => {
  const rows = dontSellList(index, [player('Troy', ['q2'], [], { lav: 1 }), player('Brendan', [], ['q2'], { lav: 2 })]);
  assert.deepEqual(rows.map((r) => r.id), ['wires', 'gas', 'salewa']);
  const gas = rows[1];
  // Troy: quest q1 (not active) and Lavatory 2 (next level); Brendan: q1 only (Lavatory 2 built).
  assert.equal(gas.total, 4);
  assert.equal(gas.people, 2);
  assert.deepEqual(gas.needs.filter((n) => n.soon).map((n) => `${n.who}:${n.name}`), ['Troy:Lavatory 2']);
  assert.equal(rows[2].needs[0].who, 'Brendan');
  assert.equal(rows[0].total, 10);
});

test('done quests and built levels drop off', () => {
  assert.deepEqual(dontSellList(index, [player('Troy', ['q1', 'q2'], [], { lav: 3 })]), []);
});

test('filter by item or by need name', () => {
  const rows = dontSellList(index, [player('Troy', [], [], {})]);
  assert.deepEqual(filterDontSell(rows, 'gasan').map((r) => r.id), ['gas']);
  assert.deepEqual(filterDontSell(rows, 'lavatory').map((r) => r.id).sort(), ['gas', 'wires']);
  assert.equal(filterDontSell(rows, '  ').length, 3);
});
