import assert from 'node:assert/strict';
import { test } from 'node:test';
import { splitEvents } from '../src/lib/eventTimeline.ts';
import { readFold, writeFold } from '../src/lib/foldState.ts';
import { RAID_MAPS, mapSlug } from '../src/lib/maps.ts';
import { blockersSummary, levelsSummary, planSummary, QUEST_LEVELS_LINK } from '../src/lib/questSummaries.ts';
import { ANY_MAP, type TraderTask } from '../src/lib/traderTasks.ts';

test('folds start closed, ignore old keys, and remember views independently', () => {
  const records = new Map([['tarkov-savior-guide-plan-open', 'open'], ['tarkov-savior-guide-blockers-open', 'open']]);
  const storage = () => ({
    getItem: (key: string) => records.get(key) ?? null,
    setItem: (key: string, value: string) => { records.set(key, value); },
  });
  assert.equal(readFold('levelling', storage), false);
  assert.equal(readFold('quest-blockers', storage), false);
  writeFold('levelling', true, storage);
  assert.equal(readFold('levelling', storage), true);
  assert.equal(readFold('quest-blockers', storage), false);
  writeFold('levelling', false, storage);
  assert.equal(readFold('levelling', storage), false);
});

test('folds tolerate blocked storage and write errors', () => {
  const blocked = () => { throw new Error('Storage blocked'); };
  const full = () => ({ getItem: () => null, setItem: blocked });
  assert.equal(readFold('levelling', blocked), false);
  assert.doesNotThrow(() => writeFold('levelling', true, blocked));
  assert.doesNotThrow(() => writeFold('levelling', true, full));
});

test('levels ask for setup if the side, player level, or all trader levels are missing', () => {
  const ids = ['a', 'b'];
  const side = 'BEAR';
  assert.equal(levelsSummary({ level: 23, ll: { a: 2 } }, ids).attention, true);
  assert.equal(levelsSummary({ side, ll: { a: 2 } }, ids).attention, true);
  assert.equal(levelsSummary({ side, level: 23 }, ids).attention, true);
  assert.deepEqual(levelsSummary({ side, level: 23, ll: { a: 2, old: 4 } }, ids), {
    text: 'BEAR · level 23 · 1 of 2 traders set', attention: false,
  });
  assert.equal([...RAID_MAPS, ANY_MAP, '!'].some((map) => mapSlug(map) === QUEST_LEVELS_LINK.split('/')[2]), false);
});

const quest: TraderTask = { id: 'q', name: 'Gunsmith - Part 1', trader: 'a', minLevel: 1, tab: 1, xp: 3000, maps: ['Interchange'], objectives: [], wiki: '' };

test('quest advice summaries give the next raid and distinguish current and later unlocks', () => {
  assert.equal(planSummary(), 'No raid quests available now');
  assert.equal(planSummary({
    map: 'Interchange', totalXp: 9000, players: [{ id: 'me', name: 'Me', tasks: [quest, quest, quest], xp: 9000, levelAfter: 2 }],
  }), 'Interchange · 3 quests · 9k XP');
  const lead = { kind: 'quest' as const, task: quest, active: false, direct: 1, downstream: 14 };
  const traderName = () => 'Peacekeeper';
  assert.equal(blockersSummary({ ...lead, opensNow: [quest] }, traderName), 'Gunsmith - Part 1 opens 1 quest now');
  assert.equal(blockersSummary({ ...lead, opensNow: [] }, traderName), 'Gunsmith - Part 1 leads to 14 quests');
  assert.equal(blockersSummary({ kind: 'tab', more: 1, trader: 'a', tab: 1, open: [quest], opensNow: [quest, quest] }, traderName),
    'Peacekeeper LL1: 1 quest to open 2');
});

test('Intel keeps live and future events visible and folds ended events', () => {
  const live = { date: '24 December 2026' };
  const unknown = { date: '' };
  const upcoming = { date: '1 January 2027' };
  const alsoUpcoming = { date: '2 January 2027 – 8 January 2027' };
  const past = { date: '4 December 2026' };
  assert.deepEqual(splitEvents([live, unknown, upcoming], [past, alsoUpcoming], Date.UTC(2026, 11, 28)), {
    live: [live, unknown], upcoming: [upcoming, alsoUpcoming], past: [past],
  });
});
