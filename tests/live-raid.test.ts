// Checks the Exfil tray app's "live-raid" record on the site (lib/liveRaid.ts): map ids, staleness, labels, and
// "Follow my raid". Run with `npm test`.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { RAID_MAPS } from '../src/lib/maps.ts';
import { splitKey } from '../src/lib/playMode.ts';
import { ENDED_SHOW_MS, LIVE_RAID_KEY, STALE_MS, followStep, liveLabel, livePosOn, liveShown, mapForLocation, parseLiveRaid } from '../src/lib/liveRaid.ts';

const ids: Record<string, string> = JSON.parse(readFileSync(new URL('../src/data/location-ids.json', import.meta.url), 'utf8')).ids;
const NOW = Date.parse('2026-12-10T20:00:00Z');
const ago = (min: number) => new Date(NOW - min * 60000).toISOString();
const rec = (note: object, updatedMin = 0, status = 'in_progress') => ({ status, current_note: JSON.stringify({ v: 1, mode: 'regular', raidStartedAt: null, endedAt: null, exit: null, pos: null, ...note }), updated_at: ago(updatedMin) });
const parse = (note: object, updatedMin = 0, status = 'in_progress') => parseLiveRaid(rec(note, updatedMin, status), ids);

test('game location ids map to the app map names', () => {
  const want: Record<string, string> = {
    bigmap: 'Customs', Woods: 'Woods', factory4_day: 'Factory', factory4_night: 'Factory', RezervBase: 'Reserve', laboratory: 'The Lab',
    Shoreline: 'Shoreline', Interchange: 'Interchange', Lighthouse: 'Lighthouse', TarkovStreets: 'Streets of Tarkov', Sandbox: 'Ground Zero',
    Sandbox_high: 'Ground Zero', Labyrinth: 'The Labyrinth', Terminal: 'Terminal', Icebreaker: 'Icebreaker', End_of_line: 'End of the Line',
  };
  for (const [id, map] of Object.entries(want)) assert.equal(mapForLocation(id, ids), map, id);
  // tarkov.dev normalizedNames and our own names work too.
  assert.equal(mapForLocation('streets-of-tarkov', ids), 'Streets of Tarkov');
  assert.equal(mapForLocation('night-factory', ids), 'Factory');
  assert.equal(mapForLocation('The Lab', ids), 'The Lab');
  assert.equal(mapForLocation('nowhere', ids), null);
  assert.equal(mapForLocation('', ids), null);
  // Every map in the table is a map of the app, and every app map has an id.
  for (const m of Object.values(ids)) assert.ok((RAID_MAPS as readonly string[]).includes(m), m);
  for (const m of RAID_MAPS) assert.ok(Object.values(ids).includes(m), m);
});

test('live-raid has no mode: it is not part of any mode\'s records', () => {
  assert.equal(splitKey(LIVE_RAID_KEY), null);
  assert.match(LIVE_RAID_KEY, /^[a-z0-9-]{1,160}$/);
});

test('the note parses, and bad notes give null', () => {
  const l = parse({ state: 'in_raid', map: 'Woods', raidStartedAt: ago(12), pos: { x: 10, y: 2, z: -30, at: ago(3) } });
  assert.equal(l?.map, 'Woods');
  assert.equal(l?.state, 'in_raid');
  assert.deepEqual(l?.pos, { x: 10, y: 2, z: -30, at: ago(3) });
  assert.equal(parseLiveRaid(undefined, ids), null);
  assert.equal(parseLiveRaid({ status: 'in_progress', current_note: 'not json', updated_at: ago(0) }, ids), null);
  assert.equal(parse({ v: 2, state: 'in_raid', map: 'Woods' }), null);
  assert.equal(parse({ state: 'dancing', map: 'Woods' }), null);
  assert.equal(parse({ state: 'in_raid', map: 'Woods', pos: { x: 'a', z: 1, at: ago(0) } })?.pos, null);
  // Status done means the raid is over.
  assert.equal(parse({ state: 'in_raid', map: 'Woods' }, 0, 'done')?.state, 'ended');
  // An unknown id keeps the raw text.
  const u = parse({ state: 'matching', map: 'NewMap' });
  assert.equal(u?.map, null);
  assert.equal(liveLabel(u, NOW), 'Queuing for NewMap');
});

test('stale and ended records are hidden', () => {
  assert.equal(liveShown(parse({ state: 'in_raid', map: 'Woods' }, 60), NOW), true);
  assert.equal(liveShown(parse({ state: 'in_raid', map: 'Woods' }, STALE_MS / 60000 + 1), NOW), false);
  assert.equal(liveShown(parse({ state: 'ended', map: 'Woods', endedAt: ago(5) }, 5), NOW), true);
  assert.equal(liveShown(parse({ state: 'ended', map: 'Woods', endedAt: ago(ENDED_SHOW_MS / 60000 + 1) }, 0), NOW), false);
  assert.equal(liveShown(parse({ state: 'ended', map: 'Woods' }, 11), NOW), false);
  assert.equal(liveShown(null, NOW), false);
});

test('labels', () => {
  assert.equal(liveLabel(parse({ state: 'matching', map: 'bigmap' }), NOW), 'Queuing for Customs');
  assert.equal(liveLabel(parse({ state: 'loading', map: 'Woods' }), NOW), 'Loading Woods');
  assert.equal(liveLabel(parse({ state: 'in_raid', map: 'Woods', raidStartedAt: ago(12) }), NOW), 'In raid: Woods · 12 min');
  assert.equal(liveLabel(parse({ state: 'in_raid', map: 'Woods' }), NOW), 'In raid: Woods');
  assert.equal(liveLabel(parse({ state: 'ended', map: 'Woods', endedAt: ago(2), exit: 'survived' }, 2), NOW), 'Out of Woods · survived');
  assert.equal(liveLabel(parse({ state: 'in_raid', map: 'Woods' }, 200), NOW), null);
});

test('positions show only in raid on that map', () => {
  const pos = { x: 1, y: 0, z: 2, at: ago(1) };
  assert.deepEqual(livePosOn(parse({ state: 'in_raid', map: 'Woods', pos }), 'Woods', NOW), pos);
  assert.equal(livePosOn(parse({ state: 'in_raid', map: 'Woods', pos }), 'Customs', NOW), null);
  assert.equal(livePosOn(parse({ state: 'ended', map: 'Woods', endedAt: ago(1), pos }, 1), 'Woods', NOW), null);
});

test('follow my raid switches once per raid, and waits for an open dialog', () => {
  const matching = parse({ state: 'matching', map: 'Woods' });
  const loading = parse({ state: 'loading', map: 'Woods' });
  const inRaid = parse({ state: 'in_raid', map: 'Woods', raidStartedAt: ago(1) });
  // Queuing does not switch.
  assert.deepEqual(followStep(null, matching, 'Customs', NOW), { key: null, go: null });
  // Loading switches.
  const s1 = followStep(null, loading, 'Customs', NOW);
  assert.equal(s1.go, 'Woods');
  // In raid on the same map after loading: no second switch, even if the user picked another map.
  assert.equal(followStep(s1.key, inRaid, 'Customs', NOW).go, null);
  // An open dialog: wait, then switch when it closes.
  const b = followStep(null, loading, 'Customs', NOW, true);
  assert.deepEqual(b, { key: null, go: null });
  assert.equal(followStep(b.key, loading, 'Customs', NOW).go, 'Woods');
  // Already on the map: no route change, but the raid counts as followed.
  assert.deepEqual(followStep(null, inRaid, 'Woods', NOW), { key: `Woods|${ago(1)}`, go: null });
  // Opening the page in a raid switches once.
  assert.equal(followStep(null, inRaid, 'Customs', NOW).go, 'Woods');
  // A new raid (new start time) switches again; back to the menu resets.
  assert.equal(followStep(`Woods|${ago(40)}`, inRaid, 'Customs', NOW).go, 'Woods');
  assert.equal(followStep(s1.key, parse({ state: 'ended', map: 'Woods', endedAt: ago(0) }), 'Customs', NOW).key, null);
  // Stale or unknown maps never switch.
  assert.equal(followStep(null, parse({ state: 'loading', map: 'Woods' }, 200), 'Customs', NOW).go, null);
  assert.equal(followStep(null, parse({ state: 'loading', map: 'NewMap' }), 'Customs', NOW).go, null);
});
