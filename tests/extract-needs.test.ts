// Checks extract needs: conditions, summaries, and the built data. Run with `npm test`.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { conditionsOnly, extractKey, mapNeedsSummary, needFor, needParts, seasonNeeds, SEASON_CAR_FEE } from '../src/lib/extractNeeds.ts';

const intel = JSON.parse(readFileSync(new URL('../src/data/map-intel.json', import.meta.url), 'utf8')).maps;
const loot = JSON.parse(readFileSync(new URL('../src/data/map-loot.json', import.meta.url), 'utf8')).maps;
const FLARE = 'Green signal flare (RSP-30 or 26x75mm)';

test('names match with or without "(Co-op)" and "(Flare)"', () => {
  assert.equal(extractKey('Scav Camp (Co-Op)'), extractKey('Scav Camp (Co-op)'));
  assert.equal(extractKey('Railroad Passage (Flare)'), 'railroad passage');
  const needs = [{ extract: 'Railroad Passage (Flare)', bring: [FLARE], conditions: [], text: '' }];
  assert.equal(needFor(needs, 'Railroad Passage')?.extract, 'Railroad Passage (Flare)');
  assert.equal(needFor(needs, 'Dorms V-Ex'), null);
});

test('summary parts: items first, short flare name, no repeated flare condition, no player limit', () => {
  assert.deepEqual(needParts({ extract: 'ZB-014', bring: ['ZB-014 key', FLARE], conditions: ['Fire a green flare to open it'], text: '' }), ['ZB-014 key', 'green flare']);
  assert.deepEqual(needParts({ extract: 'Dorms V-Ex', bring: ['20,000 roubles'], conditions: ['Up to 4 players'], text: '' }), ['20,000 roubles']);
  assert.deepEqual(needParts({ extract: 'Mountain Pass', bring: ['Red Rebel ice pick', 'Paracord'], conditions: ['No armor vest'], text: '' }), ['Red Rebel ice pick', 'Paracord', 'no armor vest']);
  assert.deepEqual(needParts({ extract: 'Side Tunnel', bring: [], conditions: ['Co-op with a player Scav'], text: '' }), ['Co-op with a player Scav']);
  assert.deepEqual(needParts({ extract: 'V-Ex', bring: ['5,000 roubles per player (wiki)'], text: '' }), ['5,000 roubles']);
});

test('conditions-only extracts and map summaries', () => {
  const needs = [
    { extract: 'Sewer Manhole', bring: [], conditions: ['No backpack'], text: '' },
    { extract: 'Exit to Woods', bring: ['Minefield map (Reserve)'], conditions: [], text: '' },
    { extract: 'Empty', bring: [], conditions: [], text: '' },
  ];
  assert.deepEqual(conditionsOnly(needs).map((n) => n.extract), ['Sewer Manhole']);
  assert.deepEqual(mapNeedsSummary(needs).map((n) => `${n.extract}: ${n.parts.join(' · ')}`), ['Sewer Manhole: No backpack', 'Exit to Woods: Minefield map (Reserve)']);
});

test('built data: conditions are short phrases, separate from items', () => {
  const all = Object.values(intel).flatMap((m) => (m as { extractNeeds?: Array<{ extract: string; bring: string[]; conditions: string[] }> }).extractNeeds ?? []);
  assert.ok(all.length > 30);
  for (const n of all) {
    assert.ok(Array.isArray(n.conditions), n.extract);
    for (const c of n.conditions) assert.ok(c.length <= 90 && !/\[\[|<|;/.test(c), `${n.extract}: ${c}`);
    for (const b of n.bring) assert.ok(!/^(No |Co-op)/.test(b) && b !== 'Scav body', `${n.extract}: ${b}`);
  }
  const need = (map: string, ex: string) => intel[map].extractNeeds.find((n: { extract: string }) => n.extract === ex);
  assert.deepEqual(need('Lighthouse', 'Mountain Pass').conditions, ['No armor vest']);
  assert.deepEqual(need('Reserve', 'Sewer Manhole').conditions, ['No backpack']);
  assert.deepEqual(need('Customs', 'Boiler Room Basement (Co-op)').conditions, ['Co-op with a player Scav']);
  assert.ok(need('Customs', 'ZB-1013').conditions.some((c: string) => /^Pull the lever/.test(c)));
  assert.ok(need('Interchange', 'Saferoom Exfil').conditions.some((c: string) => /^Turn on power/.test(c)));
  // tarkov.dev has no fee for this car, and the wiki icon is the same on every car: the amount is not known.
  assert.equal(need('Lighthouse', 'Road to Military Base V-Ex').bring[0], 'Cash for the car fee (amount not known)');
  assert.match(need('Customs', 'Dorms V-Ex').bring[0], /^[\d,]+ roubles$/);
  assert.ok(!need('Terminal', 'Zubr Boat').bring.length, 'the Alpha-1 container is a condition, not an item to bring');
  assert.ok(need('Icebreaker', 'Helicopter').bring.includes('2,400 euros'));
});

test('built data: keys without a "behind the lock" note get the wiki lock location or notes', () => {
  assert.match(loot.Customs.keys['Trailer park portable cabin key'].note, /^Lock: /);
  assert.match(loot.Customs.keys['VAZ car key'].note, /^Notes: /);
  assert.match(loot['The Labyrinth'].keys['Ariadne symbol key'].note, /Ariadne's Path/);
});

test('in Seasonal mode every car extract costs euros, and nothing else changes', () => {
  const needs = [
    { extract: 'Dorms V-Ex', bring: ['20,000 roubles'], conditions: ['Up to 4 players'], text: 'x' },
    { extract: 'ZB-1013', bring: ['Factory emergency exit key'], text: 'y' },
  ];
  assert.deepEqual(seasonNeeds(needs, false), needs);
  const s = seasonNeeds(needs, true);
  assert.deepEqual(s[0].bring, [SEASON_CAR_FEE]);
  assert.deepEqual(needParts(s[0]), ['euros for the car']);
  assert.deepEqual(s[1], needs[1]);
  assert.deepEqual(seasonNeeds(undefined, true), []);
});
