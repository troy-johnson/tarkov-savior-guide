import test from 'node:test';
import assert from 'node:assert/strict';
import { parseRoute, routeHash } from '../src/hooks/useRoute.ts';
import { currentGroup, navGroups } from '../src/lib/nav.ts';
import { goalsTab } from '../src/lib/goalsTabs.ts';

const baseGroups = [
  ['Raid', ['Planner', 'Intel']],
  ['Quests', ['Quests', 'Story', 'Goals', 'Overview']],
  ['Gear', ['Items', 'Guns']],
  ['Hideout', ['Stations', 'Profit', 'Circle']],
];
const pages = ['planner', 'intel', 'quests', 'journal', 'goals', 'overview', 'items', 'guns', 'hideout', 'profit', 'circle', 'season'];

for (const mode of ['regular', 'pve', 'seasonal'] as const) {
  test(`${mode} menu has the approved groups and all pages once`, () => {
    const groups = navGroups(mode);
    const expected = mode === 'seasonal'
      ? [...baseGroups, ['Seasonal', ['Seasonal']]]
      : [baseGroups[0], ['Quests', ['Quests', 'Story', 'Goals', 'Overview', 'Seasonal']], ...baseGroups.slice(2)];
    assert.deepEqual(groups.map(group => [group.label, group.pages.map(page => page.label)]), expected);
    assert.deepEqual(groups.flatMap(group => group.pages.map(page => page.view)).sort(), [...pages].sort());

    for (const group of groups) {
      for (const page of group.pages) {
        const route = parseRoute(page.href);
        assert.equal(route.view, page.view);
        assert.equal(currentGroup(route, mode), group);
      }
    }
  });
}

test('deep links select a group and standalone routes have no group', () => {
  assert.equal(currentGroup(parseRoute('#/journal/batya'), 'regular')?.id, 'quests');
  assert.equal(currentGroup(parseRoute('#/season'), 'seasonal')?.id, 'seasonal');
  for (const hash of ['#/raid/customs', '#/tray', '#/credits', '#/join/test']) {
    assert.equal(currentGroup(parseRoute(hash), 'regular'), undefined);
  }
});

test('the warnings deep link keeps Overview current', () => {
  const route = parseRoute('#/overview/warnings');
  assert.deepEqual(route, { view: 'overview', section: 'warnings' });
  assert.equal(routeHash(route), '#/overview/warnings');
  assert.equal(currentGroup(route, 'regular')?.id, 'quests');
});

test('Goals links round trip and stay in the Quests group', () => {
  for (const tab of ['plans', 'prestige', 'achievements'] as const) {
    const route = parseRoute(`#/goals/${tab}`);
    assert.deepEqual(route, { view: 'goals', tab });
    assert.equal(routeHash(route), `#/goals/${tab}`);
    assert.equal(currentGroup(route, 'regular')?.id, 'quests');
  }
  assert.deepEqual(parseRoute('#/goals'), { view: 'goals' });
  assert.equal(goalsTab(), 'plans');
  assert.deepEqual(parseRoute('#/goals/unknown'), { view: 'goals', tab: 'plans' });
});
