// Checks the BattlePass documents layer data and the daily document counter. Run with `npm test`.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { DAILY_CAP, DOCS_RAW_KEY, RESET_MS, addDocs, counterAt, docsOnMap, parseCounter, typesOnMap, untilText, type BattlepassFile } from '../src/lib/battlepass.ts';

const data = JSON.parse(readFileSync(new URL('../src/data/battlepass.json', import.meta.url), 'utf8')) as BattlepassFile;
const fieldMaps = Object.keys((JSON.parse(readFileSync(new URL('../src/data/field-data.json', import.meta.url), 'utf8')) as { maps: object }).maps);
const at = (iso: string) => new Date(iso);

test('the built file has pins on known maps, each with a known type', () => {
  assert.ok(data.pins > 100);
  assert.equal(Object.values(data.maps).reduce((n, v) => n + v.length, 0), data.pins);
  for (const map of Object.keys(data.maps)) assert.ok(fieldMaps.includes(map), map);
  for (const pins of Object.values(data.maps)) for (const p of pins) assert.ok(data.types[p.t], `type ${p.t}`);
});

test('docsOnMap joins the type, and typesOnMap counts them', () => {
  const file: BattlepassFile = { ...data, types: [{ id: 'a', name: 'A docs', short: 'A', maps: ['M'], pins: 2 }, { id: 'b', name: 'B docs', short: 'B', maps: ['M'], pins: 1 }],
    maps: { M: [{ t: 1, x: 0, z: 0, floor: -1 }, { t: 0, x: 1, z: 1, floor: 0 }, { t: 0, x: 2, z: 2, floor: 1 }, { t: 9, x: 3, z: 3, floor: -1 }] } };
  const docs = docsOnMap(file, 'M');
  assert.equal(docs.length, 3);
  assert.equal(docs[0].type.short, 'B');
  assert.deepEqual(typesOnMap(docs).map((t) => [t.type.short, t.count]), [['A', 2], ['B', 1]]);
  assert.deepEqual(docsOnMap(file, 'Nowhere'), []);
  assert.deepEqual(docsOnMap(null, 'M'), []);
});

test('the counter record is a Seasonal record with a valid key', () => {
  assert.equal(DOCS_RAW_KEY, 'seasonal--battlepass-docs');
  assert.match(DOCS_RAW_KEY, /^[a-z0-9-]{1,160}$/);
});

test('parseCounter accepts only a valid start and a positive count', () => {
  assert.deepEqual(parseCounter(undefined), { start: null, count: 0 });
  assert.deepEqual(parseCounter('not json'), { start: null, count: 0 });
  assert.deepEqual(parseCounter('{"start":"nope","count":3}'), { start: null, count: 0 });
  assert.deepEqual(parseCounter('{"start":"2026-12-09T10:00:00.000Z","count":0}'), { start: null, count: 0 });
  assert.deepEqual(parseCounter('{"start":"2026-12-09T10:00:00.000Z","count":4.7}'), { start: '2026-12-09T10:00:00.000Z', count: 4 });
});

test('the first document opens a 24 hour window; later documents keep its start', () => {
  const a = addDocs({ start: null, count: 0 }, 1, at('2026-12-09T10:00:00Z'));
  assert.deepEqual(a, { start: '2026-12-09T10:00:00.000Z', count: 1 });
  const b = addDocs(a, 2, at('2026-12-09T20:00:00Z'));
  assert.deepEqual(b, { start: '2026-12-09T10:00:00.000Z', count: 3 });
  const s = counterAt(b, at('2026-12-09T20:00:00Z'));
  assert.equal(s.count, 3);
  assert.equal(s.left, DAILY_CAP.seasonal - 3);
  assert.equal(s.resetsAt?.toISOString(), '2026-12-10T10:00:00.000Z');
});

test('the counter resets 24 hours after the first document', () => {
  const c = { start: '2026-12-09T10:00:00.000Z', count: 12 };
  assert.equal(counterAt(c, new Date(Date.parse(c.start) + RESET_MS - 1)).count, 12);
  const after = counterAt(c, new Date(Date.parse(c.start) + RESET_MS));
  assert.equal(after.count, 0);
  assert.equal(after.resetsAt, null);
  // The next document after the reset opens a new window.
  assert.deepEqual(addDocs(c, 1, at('2026-12-10T11:30:00Z')), { start: '2026-12-10T11:30:00.000Z', count: 1 });
});

test('the count stays between 0 and the cap, and 0 clears the window', () => {
  const now = at('2026-12-09T12:00:00Z');
  const full = addDocs({ start: null, count: 0 }, 50, now);
  assert.equal(full.count, DAILY_CAP.seasonal);
  assert.equal(counterAt(full, now).full, true);
  assert.deepEqual(addDocs({ start: '2026-12-09T10:00:00.000Z', count: 1 }, -1, now), { start: null, count: 0 });
  assert.deepEqual(addDocs({ start: null, count: 0 }, -1, now), { start: null, count: 0 });
  assert.equal(addDocs({ start: null, count: 0 }, 5, now, 4).count, 4);
});

test('untilText shows hours and minutes', () => {
  assert.equal(untilText(at('2026-12-09T15:20:00Z'), at('2026-12-09T10:00:00Z')), '5 h 20 min');
  assert.equal(untilText(at('2026-12-09T10:09:30Z'), at('2026-12-09T10:00:00Z')), '10 min');
  assert.equal(untilText(at('2026-12-09T09:00:00Z'), at('2026-12-09T10:00:00Z')), '0 min');
});
