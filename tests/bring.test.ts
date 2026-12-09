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
  assert.deepEqual(filterBring(all, { story: false, quest: true }).map((l) => [l.item, l.from.map((f) => f.name)]), [['Toolset', ['Q']], ['MS2000 Marker', ['Q']]]);
  assert.deepEqual(filterBring(all, { story: true, quest: false }).map((l) => l.item), ['Pier door key', 'Toolset']);
  assert.deepEqual(filterBring(all, { story: false, quest: false }), []);
});

test('the quest data names every item to bring', () => {
  const d = JSON.parse(readFileSync(new URL('../src/data/trader-tasks.json', import.meta.url), 'utf8'));
  const all = d.tasks.flatMap((t: { objectives: Array<{ bring?: string[] }> }) => t.objectives.flatMap((o) => o.bring ?? []));
  assert.ok(all.length > 100);
  for (const n of all) assert.ok(!/^[0-9a-f]{24}$/.test(n), `no name for ${n}`);
});
