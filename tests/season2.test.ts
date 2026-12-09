// Checks the Season 2 perk planner: point math, saved picks, and the built modifier list. Run with `npm test`.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { CREATOR_BUILDS, PERKS_RAW_KEY, TEMPLATES, balance, matchesSearch, parsePerks, togglePick, type Modifier, type Season2File } from '../src/lib/season2.ts';

const data = JSON.parse(readFileSync(new URL('../src/data/season2.json', import.meta.url), 'utf8')) as Season2File;
const mods = data.modifiers;
const mod = (id: string, kind: Modifier['kind'], points: number): Modifier => ({ id, name: id, kind, points, effect: '', note: '' });
const sample = [mod('g', 'global', 0), mod('a', 'positive', -4), mod('b', 'positive', -2), mod('x', 'negative', 3), mod('y', 'negative', 2)];

// These checks match the build script's own checks for a broken parse. They do not pin point values: BSG can change
// them, and the nightly refresh must still pass.
test('the built file has 6 global, 31 positive, and 25 negative modifiers with the right point signs', () => {
  const count = (k: string) => mods.filter((m) => m.kind === k).length;
  assert.deepEqual([count('global'), count('positive'), count('negative')], [6, 31, 25]);
  assert.ok(mods.filter((m) => m.kind === 'positive').every((m) => m.points < 0));
  assert.ok(mods.filter((m) => m.kind === 'negative').every((m) => m.points > 0));
  assert.ok(mods.filter((m) => m.kind === 'global').every((m) => m.points === 0));
  assert.equal(new Set(mods.map((m) => m.id)).size, mods.length);
  assert.ok(mods.every((m) => /^[a-z0-9-]{1,60}$/.test(m.id) && m.effect));
});

test('balance adds costs and gains, and a build below 0 is over budget', () => {
  assert.deepEqual(balance([], sample), { cost: 0, gain: 0, net: 0, picks: 0, over: false, tooMany: false });
  assert.deepEqual(balance(['a', 'x'], sample), { cost: 4, gain: 3, net: -1, picks: 2, over: true, tooMany: false });
  assert.deepEqual(balance(['a', 'x', 'y'], sample), { cost: 4, gain: 5, net: 1, picks: 3, over: false, tooMany: false });
  assert.equal(balance(['a', 'b', 'x', 'y'], sample).net, -1);
});

test('balance ignores global modifiers, unknown ids, and repeats; the rule and pick limit can change', () => {
  assert.equal(balance(['g', 'zzz', 'x', 'x'], sample).net, 3);
  assert.equal(balance(['g', 'zzz', 'x', 'x'], sample).picks, 1);
  assert.equal(balance(['b'], sample, -2).over, false);
  assert.equal(balance(['b', 'x', 'y'], sample, 0, 2).tooMany, true);
});

test('togglePick adds and removes, and never picks a global modifier', () => {
  assert.deepEqual(togglePick([], 'a', sample), ['a']);
  assert.deepEqual(togglePick(['a', 'x'], 'a', sample), ['x']);
  assert.deepEqual(togglePick(['a'], 'g', sample), ['a']);
  assert.deepEqual(togglePick(['a'], 'nope', sample), ['a']);
});

test('saved picks are parsed safely', () => {
  assert.equal(PERKS_RAW_KEY, 'seasonal--perks');
  assert.match(PERKS_RAW_KEY, /^[a-z0-9-]{1,160}$/);
  assert.deepEqual(parsePerks(undefined), []);
  assert.deepEqual(parsePerks('not json'), []);
  assert.deepEqual(parsePerks('{"a":1}'), []);
  assert.deepEqual(parsePerks('["a","a",3,"BAD ID","x"]'), ['a', 'x']);
  assert.deepEqual(parsePerks('["a","gone"]', new Set(['a'])), ['a']);
});

test('search matches every word in the name, effect, or note', () => {
  const street = mods.find((m) => m.id === 'street-tax')!;
  assert.ok(matchesSearch(street, 'fence roubles'));
  assert.ok(matchesSearch(street, 'STREET'));
  assert.ok(!matchesSearch(street, 'street thermal'));
});

// The point values of 2026-12-09 (official sheet). The templates are checked against these, not against the built
// file, so a changed value does not fail the nightly refresh; the page shows the live net points.
const SNAPSHOT: Record<string, number> = {
  'peacekeepers-insurance': -4, 'enhanced-secure-container': -2, lockpicker: -1, extrovert: 3, schizo: 2, 'loose-tongue': 2,
  'advanced-hideout': -4, 'street-tax': -2, 'fast-crafting': -2, 'no-scav-runs': 3, 'no-love-from-fence': 2,
  sprinter: -4, 'marathon-runner': -5, 'sturdy-bones': -2, 'tap-rack-roll': -1, unlucky: 1, 'third-leg': 1,
  introvert: -1, kleptomaniac: -2, prodigy: -4, 'refs-builders': -2, thrombophilia: -6, 'no-repairs': 2, deadline: 4,
  polydipsia: 1, 'chronic-fatigue-syndrome': 1, allergic: 2, osteoporosis: 2, coagulopathy: 3, 'no-flea-market': 8,
};
const snapshotMods = Object.entries(SNAPSHOT).map(([id, p]) => mod(id, p < 0 ? 'positive' : 'negative', p));

test('every template nets to 0 points with the values of 2026-12-09', () => {
  for (const t of TEMPLATES) {
    assert.ok(t.picks.every((id) => id in SNAPSHOT), t.id);
    const b = balance(t.picks, snapshotMods);
    assert.equal(b.net, 0, t.id);
    assert.equal(b.picks, t.picks.length, t.id);
  }
});

test('creator builds use real modifier ids and keep 0 or more points with the values of 2026-12-09', () => {
  const net = (ids: string[]) => balance(ids, snapshotMods).net;
  const ids = new Set(mods.map((m) => m.id));
  for (const c of CREATOR_BUILDS) {
    for (const id of [...c.picks, ...(c.maybe ?? [])]) assert.ok(id in SNAPSHOT && ids.has(id), `${c.id}: ${id}`);
    assert.ok(net(c.picks) >= 0, c.id);
  }
  const p = CREATOR_BUILDS.find((c) => c.id === 'pestily')!;
  assert.equal(net(p.picks), 6);
  assert.equal(net([...p.picks, ...p.maybe!]), 11);
  for (const id of ['timesaver-solo', 'timesaver-hideout', 'timesaver-pvp']) assert.equal(net(CREATOR_BUILDS.find((c) => c.id === id)!.picks), 0, id);
});
