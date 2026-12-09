// Checks the "Goons last seen" parsing and time text on the Intel page. Run with `npm test`.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { goonsLastSeen, parseGoonReports, timeAgo } from '../src/lib/goons.ts';

const MIN = 60000;

test('time text uses minutes, then hours, then days', () => {
  const now = 1_000_000_000_000;
  assert.equal(timeAgo(now - 20 * 1000, now), 'just now');
  assert.equal(timeAgo(now + 5 * MIN, now), 'just now');
  assert.equal(timeAgo(now - MIN, now), '1 minute ago');
  assert.equal(timeAgo(now - 59 * MIN, now), '59 minutes ago');
  assert.equal(timeAgo(now - 60 * MIN, now), '1 hour ago');
  assert.equal(timeAgo(now - 47 * 60 * MIN, now), '47 hours ago');
  assert.equal(timeAgo(now - 72 * 60 * MIN, now), '3 days ago');
});

test('reports from GraphQL and from the JSON feed parse the same, newest first', () => {
  const graphql = parseGoonReports([
    { map: { id: '56f40101d2720b2a4d8b45d6', name: 'Customs' }, timestamp: '1796815176000' },
    { map: { name: 'Woods' }, timestamp: '1796829803000' },
  ]);
  const json = parseGoonReports([
    { map: '56f40101d2720b2a4d8b45d6', timestamp: '1796815176000' },
    { map: '5704e3c2d2720bac5b8b4567', timestamp: '1796829803000' },
  ]);
  assert.deepEqual(graphql, [{ map: 'Woods', at: 1796829803000 }, { map: 'Customs', at: 1796815176000 }]);
  assert.deepEqual(json, graphql);
});

test('bad reports are dropped, and bad input gives no reports', () => {
  assert.deepEqual(parseGoonReports(null), []);
  assert.deepEqual(parseGoonReports({ errors: ['down'] }), []);
  assert.deepEqual(parseGoonReports([null, { map: 'unknown-id', timestamp: '1' }, { map: { name: 'Woods' }, timestamp: 'x' }, { map: null, timestamp: '5' }]), []);
  assert.deepEqual(parseGoonReports([{ map: { id: '5704e554d2720bac5b8b456e', name: '' }, timestamp: 7 }]), [{ map: 'Shoreline', at: 7 }]);
});

test('last seen gives the latest report and a short history', () => {
  const now = 10 * 60 * MIN;
  const reports = [9, 8, 6, 3, 2, 1].map((h, i) => ({ map: `M${i}`, at: h * 60 * MIN }));
  const s = goonsLastSeen(reports, now, 4);
  assert.deepEqual(s.latest, { map: 'M0', at: 9 * 60 * MIN, ago: '1 hour ago' });
  assert.deepEqual(s.earlier.map((r) => `${r.map} ${r.ago}`), ['M1 2 hours ago', 'M2 4 hours ago', 'M3 7 hours ago']);
  assert.deepEqual(goonsLastSeen([], now), { latest: null, earlier: [] });
});
