// Checks the story pins in src/data/field-data.json (scripts/build_field_data.py, szepiz story marks) and the rule that
// puts a step on the maps where it has a pin. Run with `npm test`.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { RAID_MAPS, mapsForLabel, stepRaidMaps } from '../src/lib/maps.ts';

type Pin = { map: string; floor: number | null; x: number; z: number };
const field: { maps: Record<string, unknown>; steps: Record<string, { pins?: Pin[] }> } = JSON.parse(readFileSync(new URL('../src/data/field-data.json', import.meta.url), 'utf8'));
const quests: { quests: Array<{ steps: Array<{ id: string; map: string }> }> } = JSON.parse(readFileSync(new URL('../src/data/quests.json', import.meta.url), 'utf8'));
const stepIds = new Set(quests.quests.flatMap((q) => q.steps.map((s) => s.id)));

test('a step is on the maps of its label and on the raid maps where it has a pin', () => {
  assert.deepEqual(stepRaidMaps('Prapor', ['Reserve']), ['Reserve']);
  assert.deepEqual(stepRaidMaps('Lighthouse', ['Reserve', 'Lighthouse', 'Interchange']), ['Lighthouse', 'Reserve', 'Interchange']);
  assert.deepEqual(stepRaidMaps('Customs, Woods, Reserve, or Lighthouse'), mapsForLabel('Customs, Woods, Reserve, or Lighthouse'));
  assert.deepEqual(stepRaidMaps('Mechanic', ['Not a map']), []);
  assert.deepEqual(stepRaidMaps('The Labyrinth', []), ['The Labyrinth']);
});

test('every story pin belongs to a known step and sits on a map with a projection', () => {
  const pinned = Object.entries(field.steps).filter(([, v]) => v.pins?.length);
  assert.ok(pinned.length >= 95, `only ${pinned.length} steps with pins`);
  for (const [id, v] of pinned) {
    assert.ok(stepIds.has(id), `pins for an unknown step ${id}`);
    for (const p of v.pins ?? []) {
      assert.ok((RAID_MAPS as readonly string[]).includes(p.map) && p.map in field.maps, `${id}: pin on ${p.map}`);
      assert.ok(Number.isFinite(p.x) && Number.isFinite(p.z), `${id}: pin position`);
    }
  }
});

test('szepiz matches: wrong-title pins are gone, sub-objective pins are added', () => {
  // These steps took a pin of another objective with a similar title before the mutual-best match.
  for (const id of ['batya--optional-investigate-the-cultist-circle-on-reserve', 'falling-skies--keep-the-armored-case', 'the-unheard--learn-more-about-a-p-s-activities']) {
    assert.equal(field.steps[id]?.pins, undefined, id);
  }
  for (const id of ['falling-skies--hand-over-the-flight-crew-s-transcript-to-prapor', 'boreas--board-the-icebreaker', 'batya--search-the-gnezdo-outpost']) {
    assert.ok(field.steps[id]?.pins?.length, id);
  }
});
