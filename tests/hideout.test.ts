// Checks src/data/hideout.json and the hideout rules. Run with `npm test`.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { blockers, nextLevel, parseHideout, shoppingList, type HideoutFile } from '../src/lib/hideout.ts';

const data: HideoutFile = JSON.parse(readFileSync(new URL('../src/data/hideout.json', import.meta.url), 'utf8'));
const ids = new Set(data.stations.map((s) => s.id));
const byName = (n: string) => data.stations.find((s) => s.name === n)!;

test('stations and their requirements are consistent', () => {
  assert.ok(data.stations.length >= 20);
  for (const s of data.stations) {
    assert.ok(s.name && !/hideout_area/.test(s.name), `station ${s.id} has no English name`);
    s.levels.forEach((l, i) => assert.equal(l.level, s.levels[0].level + i, `${s.name} levels are not in order`));
    for (const l of s.levels) for (const r of l.stations) assert.ok(ids.has(r.id), `${s.name} ${l.level} needs unknown station ${r.id}`);
    for (const l of s.levels) for (const it of l.items) assert.ok(it.count > 0 && it.name !== it.id, `${s.name} ${l.level}: item ${it.id} has no name`);
  }
});

test('next level, blockers, and the shopping list', () => {
  const range = byName('Shooting Range');
  const name = (id: string) => data.stations.find((s) => s.id === id)?.name ?? id;
  assert.equal(nextLevel(range, {})!.level, 1);
  // Level 1 needs another station first; with every station at its max, nothing blocks it.
  const maxed = Object.fromEntries(data.stations.map((s) => [s.id, Math.max(...s.levels.map((l) => l.level))]));
  assert.ok(blockers(nextLevel(range, {})!, {}, name).length > 0);
  assert.deepEqual(blockers(nextLevel(range, {})!, { ...maxed, [range.id]: 0 }, name), []);
  // Everything built: nothing left to collect.
  assert.deepEqual(shoppingList(data.stations, maxed, 'all'), []);
  // "next" is a subset of "all".
  const next = shoppingList(data.stations, {}, 'next');
  const all = new Map(shoppingList(data.stations, {}, 'all').map((r) => [`${r.id}:${r.fir}`, r.count]));
  for (const r of next) assert.ok((all.get(`${r.id}:${r.fir}`) ?? 0) >= r.count, r.name);
  assert.deepEqual(parseHideout('{"a":2,"b":-1,"c":"x"}'), { a: 2 });
});

test('item sources name every item and point at hideout or quest needs', () => {
  const src = JSON.parse(readFileSync(new URL('../src/data/item-sources.json', import.meta.url), 'utf8'));
  const entries = Object.entries(src.items) as Array<[string, Array<{ kind: string; cost: Array<{ id: string; name: string; count: number }> }>]>;
  assert.ok(entries.length > 50, `only ${entries.length} items have a source`);
  for (const [id, rows] of entries) {
    for (const r of rows) {
      assert.ok(r.kind === 'barter' || r.kind === 'craft');
      for (const c of r.cost) assert.ok(c.name && c.name !== c.id && c.count > 0, `${id}: cost item ${c.id} has no name`);
    }
  }
});

test('keys on each map are tagged; extract keys know their extract', async () => {
  const { keysOnMap } = await import('../src/data/mapLoot.ts');
  const loot = JSON.parse(readFileSync(new URL('../src/data/map-loot.json', import.meta.url), 'utf8')).maps;
  const rows = keysOnMap(loot.Customs, new Set(['dorm room 110 key']));
  assert.equal(rows[0].key, 'Dorm room 110 key');
  assert.deepEqual(rows.find((r) => r.key === 'ZB-1013 key')?.extract, ['ZB-1013']);
  assert.ok(rows.find((r) => r.key === 'Military checkpoint key')?.uses.includes('loot'));
  for (const m of Object.values(loot) as Array<{ keys?: Record<string, { behind?: string }> }>) for (const [k, v] of Object.entries(m.keys ?? {})) assert.ok(!/Category:|\[\[/.test(v.behind ?? ''), k);
});
