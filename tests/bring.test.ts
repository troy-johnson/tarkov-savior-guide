// Checks the "what to bring" list. Run with `npm test`.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { bringList, filterBring, isKeyItem } from '../src/lib/bring.ts';

const step = (title: string, required_items: string[] = [], notes = '') => ({ title, notes, required_items });

test('keys come first, the same item is one line, and hideout levels are not items', () => {
  const out = bringList([step('A', ['Toolset', 'Dorm room 110 key']), step('B', ['Dorm room 110 key', 'Solar Power level 1'])], [], 'Customs');
  assert.deepEqual(out, [
    { item: 'Dorm room 110 key', kind: 'key', from: [{ src: 'story', name: 'A' }, { src: 'story', name: 'B' }] },
    { item: 'Toolset', kind: 'gear', from: [{ src: 'story', name: 'A' }] },
  ]);
  assert.ok(isKeyItem('TerraGroup Labs access keycard') && !isKeyItem('Monkey figurine'));
});

test('implied equipment: no ordinary loadout, no false match on "Knight"', () => {
  assert.deepEqual(bringList([step('Eliminate Knight on Woods', [], 'Found in raid item')], [], 'Woods'), []);
  assert.deepEqual(bringList([step('Fire a flare at the pier')], [], 'Woods').map((l) => l.item), ['Signal flare (colour as the step says)']);
  assert.deepEqual(bringList([step('Fire a flare', ['Yellow signal flare'])], [], 'Woods').map((l) => l.item), ['Yellow signal flare']);
});

test('trader quests: only this map, required objectives, counts add up', () => {
  const q = {
    name: 'Q', keys: [{ map: 'Customs', names: ['A key', 'B key'] }, { map: 'Woods', names: ['C key'] }],
    objectives: [
      { bring: ['MS2000 Marker'], maps: ['Customs'] }, { bring: ['MS2000 Marker'], count: 2, zones: [{ map: 'Customs' }] },
      { bring: ['MS2000 Marker'], maps: ['Woods'] }, { bring: ['WI-FI Camera'], maps: ['Customs'], optional: true },
    ],
  };
  assert.deepEqual(bringList([], [q], 'Customs'), [
    { item: 'A key or B key', kind: 'key', from: [{ src: 'quest', name: 'Q' }] },
    { item: 'MS2000 Marker', kind: 'gear', from: [{ src: 'quest', name: 'Q', count: 3 }] },
  ]);
});

test('filter by source: story steps, trader quests, or both', () => {
  const q = { name: 'Q', objectives: [{ bring: ['Toolset'], maps: ['Woods'] }, { bring: ['MS2000 Marker'], maps: ['Woods'] }] };
  const all = bringList([step('S', ['Toolset', 'Pier door key'])], [q], 'Woods');
  assert.deepEqual(all.map((l) => [l.item, l.from.map((f) => f.src)]), [['Pier door key', ['story']], ['Toolset', ['story', 'quest']], ['MS2000 Marker', ['quest']]]);
  assert.deepEqual(filterBring(all, { story: false, quest: true, extract: true }).map((l) => [l.item, l.from.map((f) => f.name)]), [['Toolset', ['Q']], ['MS2000 Marker', ['Q']]]);
  assert.deepEqual(filterBring(all, { story: true, quest: false, extract: true }).map((l) => l.item), ['Pier door key', 'Toolset']);
  assert.deepEqual(filterBring(all, { story: false, quest: false, extract: false }), []);
});

test('the quest data names every item to bring', () => {
  const d = JSON.parse(readFileSync(new URL('../src/data/trader-tasks.json', import.meta.url), 'utf8'));
  const all = d.tasks.flatMap((t: { objectives: Array<{ bring?: string[] }> }) => t.objectives.flatMap((o) => o.bring ?? []));
  assert.ok(all.length > 100);
  for (const n of all) assert.ok(!/^[0-9a-f]{24}$/.test(n), `no name for ${n}`);
});

test('extract needs come last, under their own source', () => {
  const ex = [{ extract: 'Dorms V-Ex', bring: ['20,000 roubles'], text: '' }, { extract: 'ZB-1013', bring: ['ZB-1013 key'], text: '' }];
  const out = bringList([step('S', ['Toolset'])], [], 'Customs', ex);
  assert.deepEqual(out.map((l) => [l.item, l.from[0].src]), [['Toolset', 'story'], ['ZB-1013 key', 'extract'], ['20,000 roubles', 'extract']]);
  assert.deepEqual(filterBring(out, { story: true, quest: true, extract: false }).map((l) => l.item), ['Toolset']);
});

test('every map with extracts that need something lists them, with no Scav-only extract', () => {
  const intel = JSON.parse(readFileSync(new URL('../src/data/map-intel.json', import.meta.url), 'utf8')).maps;
  for (const m of ['Customs', 'Woods', 'Shoreline', 'Interchange', 'Lighthouse']) assert.ok(intel[m].extractNeeds?.some((e: { bring: string[] }) => e.bring.length), m);
  assert.ok(intel.Customs.extractNeeds.some((e: { extract: string; bring: string[] }) => e.extract === 'Dorms V-Ex' && /roubles/.test(e.bring[0])));
  assert.ok(!intel.Customs.extractNeeds.some((e: { extract: string }) => e.extract === 'Administration Gate'));
});

test('extract conditions are not items in the bring list', () => {
  const ex = [{ extract: 'Sewer Manhole', bring: [], conditions: ['No backpack'], text: '' }, { extract: 'Mountain Pass', bring: ['Paracord'], conditions: ['No armor vest'], text: '' }];
  assert.deepEqual(bringList([], [], 'Reserve', ex).map((l) => l.item), ['Paracord']);
});
