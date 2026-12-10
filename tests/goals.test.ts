// Checks prestige progress, achievement ticks, and the built prestige and achievement files. Run with `npm test`.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import {
  ACH_KEY, achKey, conditionState, conditionText, levelProgress, matchesAchievement, prestigeFor, tickedAchievements,
  type Achievement, type AchievementFile, type PlayerFacts, type PrestigeFile, type PrestigeLevel,
} from '../src/lib/goals.ts';
import { rawKey } from '../src/lib/playMode.ts';

const load = <T,>(f: string) => JSON.parse(readFileSync(new URL(`../src/data/${f}`, import.meta.url), 'utf8')) as T;
const prestige = load<PrestigeFile>('prestige.json');
const achievements = load<AchievementFile>('achievements.json').achievements;

const level: PrestigeLevel = {
  level: 1, name: 'Prestige 1',
  conditions: [
    { kind: 'level', level: 25 },
    { kind: 'task', id: 't1', name: 'New Beginning' },
    { kind: 'station', id: 's1', name: 'Security', level: 2 },
    { kind: 'skill', name: 'Strength', level: 10 },
    { kind: 'item', id: 'r', name: 'Roubles', count: 10000000 },
  ],
  rewards: { items: [], skills: [], cosmetics: [] },
  carry: { grid: [8, 3], skillRate: 0.05 },
};
const facts = (f: Partial<PlayerFacts>): PlayerFacts => ({ taskDone: () => false, ...f });

test('the built files have prestige levels for PvP and PvE, and achievements with valid fields', () => {
  for (const mode of ['regular', 'pve']) {
    const lv = prestige.modes[mode];
    assert.ok(lv.length >= 4, mode);
    assert.deepEqual(lv.map((l) => l.level), lv.map((_, i) => i + 1));
    assert.ok(lv.every((l) => l.conditions.some((c) => c.kind === 'level')), `${mode}: every level needs a player level`);
  }
  assert.ok(achievements.length >= 100);
  assert.equal(new Set(achievements.map((a) => a.id)).size, achievements.length);
  assert.ok(achievements.every((a) => ACH_KEY.test(achKey(a.id)) && a.name && typeof a.hidden === 'boolean'));
  assert.ok(achievements.some((a) => a.hidden));
});

test('prestigeFor uses the PvP list for Seasonal', () => {
  assert.equal(prestigeFor(prestige, 'seasonal'), prestige.modes.regular);
  assert.equal(prestigeFor(prestige, 'pve'), prestige.modes.pve);
});

test('conditionState knows level, quests, and stations; skills and items are unknown', () => {
  const f = facts({ level: 30, taskDone: (id) => id === 't1', hideout: { s1: 1 } });
  assert.deepEqual(level.conditions.map((c) => conditionState(c, f)), ['done', 'done', 'open', 'unknown', 'unknown']);
  assert.equal(conditionState(level.conditions[0], facts({})), 'unknown', 'level not set');
  assert.equal(conditionState(level.conditions[0], facts({ level: 24 })), 'open');
  assert.equal(conditionState(level.conditions[2], facts({ hideout: {} })), 'unknown', 'hideout not set');
  assert.equal(conditionState(level.conditions[2], facts({ hideout: { s1: 2 } })), 'done');
});

test('levelProgress counts states and is ready only with nothing open', () => {
  assert.deepEqual(levelProgress(level, facts({ level: 30, taskDone: () => true, hideout: { s1: 3 } })), { done: 3, open: 0, unknown: 2, total: 5, ready: true });
  assert.equal(levelProgress(level, facts({ level: 30, taskDone: () => true, hideout: { s1: 1 } })).ready, false);
  assert.equal(levelProgress(level, facts({ taskDone: () => false })).open, 1);
  const unknownOnly: PrestigeLevel = { ...level, conditions: [{ kind: 'skill', name: 'Strength', level: 10 }] };
  assert.equal(levelProgress(unknownOnly, facts({})).ready, false);
});

test('tickedAchievements reads done "ach-" records only, and keys fit the record key rule in every mode', () => {
  const id = 'a'.repeat(24);
  const recs = { [achKey(id)]: { status: 'done' }, [achKey('b'.repeat(24))]: { status: 'not_started' }, 'task-x': { status: 'done' }, 'ach-bad': { status: 'done' } };
  assert.deepEqual([...tickedAchievements(recs)], [id]);
  assert.deepEqual([...tickedAchievements(undefined)], []);
  for (const mode of ['regular', 'pve', 'seasonal'] as const) assert.match(rawKey(mode, achKey(id)), /^[a-z0-9-]{1,160}$/);
});

test('conditionText and search', () => {
  assert.equal(conditionText(level.conditions[4]), 'Hand over 10,000,000 Roubles');
  assert.equal(conditionText(level.conditions[1]), 'Complete the quest "New Beginning"');
  const a: Achievement = { id: 'x', name: 'Silence of the Sawmill', description: 'Neutralize Shturman', hidden: false, side: 'pmc', rarity: 'rare', pct: 1 };
  assert.ok(matchesAchievement(a, 'shturman'));
  assert.ok(matchesAchievement(a, 'sawmill shturman'));
  assert.ok(!matchesAchievement(a, 'killa'));
  assert.ok(matchesAchievement(a, '  '));
});
