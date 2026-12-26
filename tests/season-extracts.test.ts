// Checks the Season 2 extract reports (lib/seasonExtracts.ts) and the route's extract choice in Seasonal mode.
// Run with `npm test`.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { rawKey } from '../src/lib/playMode.ts';
import { chooseExtracts, type Extract } from '../src/lib/route.ts';
import { CHECKLIST_RAW_KEY, STARTER_CHECKLIST, toggleChecked } from '../src/lib/season2.ts';
import { CHANGED_MAPS, extractId, extractsRecordId, isExtractsRecordId, parseReports, seasonLine, setReport, squadReports, statusFor } from '../src/lib/seasonExtracts.ts';

const KEY = /^[a-z0-9-]{1,160}$/;
const MAPS = ['Streets of Tarkov', 'Woods', 'Shoreline', 'Lighthouse', 'Reserve', 'Customs', 'Interchange', 'Factory', 'Ground Zero', 'Icebreaker', 'Terminal', 'The Lab', 'The Labyrinth'];

test('each map has a Seasonal record key that the Worker accepts', () => {
  for (const m of MAPS) {
    const id = extractsRecordId(m);
    assert.ok(isExtractsRecordId(id), id);
    assert.match(rawKey('seasonal', id), KEY);
    assert.ok(rawKey('seasonal', id).startsWith('seasonal--extracts-'));
  }
  assert.equal(extractsRecordId('Streets of Tarkov'), 'extracts-streets-of-tarkov');
  assert.ok(!isExtractsRecordId('extracts-'));
  assert.ok(!isExtractsRecordId('task-abc'));
  assert.match(CHECKLIST_RAW_KEY, KEY);
});

test('extract ids ignore the co-op and flare tags and the case', () => {
  assert.equal(extractId('Scav Camp (Co-Op)'), extractId('Scav Camp (Co-op)'));
  assert.equal(extractId('Scav Camp (Co-op)'), 'scav-camp');
  assert.equal(extractId('ZB-1011'), 'zb-1011');
  assert.equal(extractId('Road to Military Base V-Ex'), 'road-to-military-base-v-ex');
  assert.equal(extractId('???'), 'extract');
});

test('parseReports keeps only valid reports', () => {
  assert.deepEqual(parseReports(undefined), {});
  assert.deepEqual(parseReports('not json'), {});
  assert.deepEqual(parseReports('[1,2]'), {});
  const at = '2026-12-28T10:00:00.000Z';
  assert.deepEqual(parseReports(JSON.stringify({ 'zb-1011': { s: 'open', at }, 'bad id!': { s: 'open', at }, x: { s: 'maybe', at }, y: { s: 'closed', at: 'never' } })),
    { 'zb-1011': { s: 'open', at } });
});

test('setReport sets, replaces, and clears one report without changing the input', () => {
  const a = setReport({}, 'ZB-1011', 'open', '2026-12-28T10:00:00.000Z');
  assert.deepEqual(a, { 'zb-1011': { s: 'open', at: '2026-12-28T10:00:00.000Z' } });
  const b = setReport(a, 'ZB-1011', 'closed', '2026-12-29T10:00:00.000Z');
  assert.equal(b['zb-1011'].s, 'closed');
  assert.equal(a['zb-1011'].s, 'open');
  assert.deepEqual(setReport(b, 'ZB-1011', null, 'x'), {});
  assert.deepEqual(parseReports(JSON.stringify(b)), b);
});

test('the squad sees the newest report of any player', () => {
  const troy = { name: 'Troy', reports: { 'zb-1011': { s: 'open' as const, at: '2026-12-28T10:00:00.000Z' }, 'smugglers-boat': { s: 'closed' as const, at: '2026-12-28T10:00:00.000Z' } } };
  const brendan = { name: 'Brendan', reports: { 'zb-1011': { s: 'closed' as const, at: '2026-12-29T09:00:00.000Z' } } };
  const sq = squadReports([troy, brendan]);
  assert.deepEqual(statusFor(sq, 'ZB-1011'), { status: 'closed', at: '2026-12-29T09:00:00.000Z', by: 'Brendan' });
  assert.equal(statusFor(sq, 'Smugglers Boat')?.by, 'Troy');
  assert.equal(statusFor(sq, 'Crossroads'), null);
  assert.equal(seasonLine(null), 'Not confirmed for Season 2');
  assert.equal(seasonLine(null, 'Customs'), 'Not confirmed for Season 2');
  assert.match(seasonLine(null, 'Reserve'), /no extract changes/);
  assert.ok(CHANGED_MAPS.length === 7 && CHANGED_MAPS.every((m) => MAPS.includes(m)));
  assert.match(seasonLine(statusFor(sq, 'ZB-1011')), /^Season 2: closed \(Brendan, 29 Dec\)$/);
});

type E = Extract & { restricted: boolean };
const ex = (name: string, season?: E['season'], restricted = false): E => ({ name, x: 0, z: 0, restricted, season });

test('outside Seasonal mode the route choice is unchanged', () => {
  const all = [ex('A', 'closed'), ex('B', undefined, true), ex('C', 'open')];
  assert.deepEqual(chooseExtracts(all, false, false).extracts.map((e) => e.name), ['A', 'C']);
  assert.deepEqual(chooseExtracts(all, true, false).extracts.map((e) => e.name), ['A', 'B', 'C']);
  assert.equal(chooseExtracts(all, false, false).basis, null);
});

test('in Seasonal mode the route uses extracts seen open first and skips closed ones', () => {
  const names = (c: { extracts: E[] }) => c.extracts.map((e) => e.name);
  const r1 = chooseExtracts([ex('A', 'unconfirmed'), ex('B', 'open'), ex('C', 'closed')], false, true);
  assert.deepEqual(names(r1), ['B']);
  assert.equal(r1.basis, 'open');
  const r2 = chooseExtracts([ex('A', 'unconfirmed'), ex('B', 'unconfirmed'), ex('C', 'closed')], false, true);
  assert.deepEqual(names(r2), ['A', 'B']);
  assert.equal(r2.basis, 'unconfirmed');
  // An open extract that needs an item is used only when "Use extracts that need items" is on.
  const all = [ex('A', 'unconfirmed'), ex('B', 'open', true)];
  assert.deepEqual(names(chooseExtracts(all, false, true)), ['A']);
  assert.deepEqual(names(chooseExtracts(all, true, true)), ['B']);
  // Every extract closed: the marks are ignored, so the route still has an end.
  const shut = chooseExtracts([ex('A', 'closed'), ex('B', 'closed')], false, true);
  assert.deepEqual(names(shut), ['A', 'B']);
  assert.ok(shut.allClosed);
});

test('the starter checklist has unique ids and toggles', () => {
  const ids = STARTER_CHECKLIST.map((c) => c.id);
  assert.equal(new Set(ids).size, ids.length);
  assert.ok(ids.every((id) => /^[a-z0-9-]{1,60}$/.test(id)));
  for (const id of ['fuel-task', 'save-euros', 'squad-extracts', 'un-radio']) assert.ok(ids.includes(id), id);
  assert.deepEqual(toggleChecked([], 'stock-meds'), ['stock-meds']);
  assert.deepEqual(toggleChecked(['stock-meds', 'gone'], 'stock-meds'), []);
  assert.deepEqual(toggleChecked([], 'unknown'), []);
});
