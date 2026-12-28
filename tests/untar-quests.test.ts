// Checks the hand-kept Season 2 UNTAR Control quests. Run with `npm test`.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { topUnlockers } from '../src/lib/blockers.ts';
import { bringList } from '../src/lib/bring.ts';
import { withLighthouseBtr } from '../src/lib/lighthouseBtr.ts';
import { RAID_MAPS } from '../src/lib/maps.ts';
import { evaluateTasks, taskKey, TASK_KEY, type TaskStatus, type TraderTaskFile } from '../src/lib/traderTasks.ts';
import { addQuests, patchQuests } from '../src/lib/patchQuests.ts';
import { questId, withGameIds } from '../src/lib/questIds.ts';
import { withQuestGates } from '../src/lib/questGates.ts';
import { untarQuests, withUntarQuests } from '../src/lib/untarQuests.ts';

const pvp = withLighthouseBtr(JSON.parse(readFileSync(new URL('../src/data/trader-tasks.json', import.meta.url), 'utf8')) as TraderTaskFile);
const season = withUntarQuests(pvp);
const byName = (name: string) => untarQuests.find((t) => t.name === name)!;
const stateOf = (done: string[]) => evaluateTasks(season.tasks, (id): TaskStatus => (done.includes(id) ? 'done' : 'not_started'));

test('Seasonal adds the UNTAR quests, and the PvP list stays the same', () => {
  assert.equal(untarQuests.length, 26);
  assert.equal(season.mode, 'seasonal');
  assert.equal(pvp.tasks.some((t) => t.season), false);
  assert.equal(new Set(season.tasks.map((t) => t.id)).size, season.tasks.length);
  const ids = new Set(season.tasks.map((t) => t.id));
  const maps = new Set<string>(RAID_MAPS);
  for (const q of untarQuests) {
    assert.match(taskKey(q.id), TASK_KEY);
    assert.ok(season.traders[q.trader]);
    for (const m of [...q.maps, ...q.objectives.flatMap((o) => o.maps ?? [])]) assert.ok(maps.has(m), `${q.name}: ${m}`);
    for (const r of q.requires ?? []) assert.ok(ids.has(r.task), `${q.name} needs ${r.task}`);
    // A quest has goals and XP, or it says that they are not published.
    const unpublished = Boolean(q.gates?.some((g) => g.kind === 'unpublished'));
    assert.equal(q.objectives.length === 0, unpublished, q.name);
    // The guides list no XP for the shared fuel quest.
    if (q.name !== 'Reshaping the Market') assert.equal(q.xp === 0, unpublished, q.name);
  }
});

test('the known quests open in order', () => {
  const line = ['Peace Begins with Me', 'Lay the Cable', 'Rerouting...', 'Decapitate the Hydra', 'Full Disclosure'].map((n) => byName(n).id);
  line.forEach((id, i) => {
    const states = stateOf(line.slice(0, i));
    assert.ok(states.get(id)!.isAvailable);
    if (line[i + 1]) assert.equal(states.get(line[i + 1])!.isAvailable, false);
  });
  assert.equal(stateOf(line.slice(0, 2)).get(byName('In and Out').id)!.isAvailable, false);
  assert.ok(stateOf(line.slice(0, 3)).get(byName('In and Out').id)!.isAvailable);
  // The next quest has an unpublished unlock, so it is "check in game" and never "available".
  const next = stateOf(line).get(byName('Vanguard').id)!;
  assert.deepEqual([next.isAvailable, next.isGated], [false, true]);
});

test('UNTAR quests do not count for Peacekeeper loyalty-tab gates', () => {
  const none = stateOf([]);
  const all = stateOf(untarQuests.map((q) => q.id));
  for (const t of pvp.tasks) assert.deepEqual(all.get(t.id), none.get(t.id), t.name);
  const player = { id: 'a', name: 'A', levels: {}, statusOf: () => 'not_started' as TaskStatus };
  for (const u of topUnlockers(season.tasks, player, season.traders, Infinity)) if (u.kind === 'tab') assert.ok(u.open.every((t) => !t.line));
});

test('the bring list has what each map needs', () => {
  const items = (name: string, map: string) => bringList([], [byName(name)], map).map((l) => [l.item, l.kind, l.from[0].count]);
  assert.deepEqual(items('Lay the Cable', 'Customs'), [['Any Electronics or Energy item', 'gear', 2], ['UNTAR radio (special slot)', 'gear', 1]]);
  assert.deepEqual(items('In and Out', 'Reserve'), [['RB-PSP1 key or RB-PSP2 key', 'key', 1], ['RB-PSV1 key or RB-PSV2 key', 'key', 1]]);
});

test('a feed quest with the same trader and name replaces ours', () => {
  const ours = byName('Lay the Cable');
  const feed = { ...ours, id: 'a'.repeat(24), season: undefined };
  const out = withUntarQuests({ ...pvp, tasks: [...pvp.tasks, feed] });
  assert.deepEqual(out.tasks.filter((t) => t.name === ours.name).map((t) => t.id), [feed.id]);
  assert.equal(out.tasks.find((t) => t.name === 'Rerouting...')!.requires![0].task, feed.id);
});

test('every mode gets the patch 1.4.0.0 quests, and only Seasonal gets the Twitch quests', () => {
  const regular = addQuests(pvp, patchQuests(false));
  for (const data of [regular, season]) {
    const ids = new Set(data.tasks.map((t) => t.id));
    assert.equal(ids.size, data.tasks.length);
    const maps = new Set<string>(RAID_MAPS);
    for (const q of data.tasks.filter((t) => t.id.startsWith('p14-'))) {
      assert.match(taskKey(q.id), TASK_KEY);
      assert.ok(data.traders[q.trader] && q.line && q.objectives.length, q.name);
      for (const m of q.maps) assert.ok(maps.has(m), `${q.name}: ${m}`);
      for (const r of q.requires ?? []) assert.ok(ids.has(r.task), `${q.name} needs ${r.task}`);
    }
  }
  assert.equal(regular.tasks.some((t) => t.season), false);
  assert.equal(season.tasks.filter((t) => t.line === 'Twitch drops').length, 6);
  const dinner = (data: TraderTaskFile) => data.tasks.find((t) => t.name === 'Christmas Dinner (2026)')!;
  assert.deepEqual([regular, season].map((d) => [dinner(d).xp, dinner(d).objectives[0].count]), [[10000, 5], [3000, 2]]);
});

const intercom = 'tour--use-the-intercom-to-contact-the-port-garrison';
const levels = { level: 79, ll: Object.fromEntries(Object.keys(pvp.traders).map((id) => [id, 4])) };

test('The Guiding Hand opens in order, and its first quest needs the Tour intercom', () => {
  const tasks = withQuestGates(addQuests(pvp, patchQuests(false))).tasks;
  const id = (name: string) => tasks.find((t) => t.name === name)!.id;
  const states = (done: string[]) => evaluateTasks(tasks, (x): TaskStatus => (done.map(id).includes(x) ? 'done' : 'not_started'), undefined, { ...levels, storyDone: (s) => s === intercom });
  const H = 'The Guiding Hand - ';
  const first = tasks.find((t) => t.name === `${H}Failed Retreat`)!;
  assert.deepEqual(evaluateTasks(tasks, () => 'not_started', undefined, levels).get(first.id)!.waitingFor, ['Tour: use the port intercom at the Terminal']);
  assert.ok(states([]).get(first.id)!.isAvailable);
  const line = ['Failed Retreat', 'Trails', "In Beast's Skin", 'Invitation', 'Price of Scientific Discovery', 'Last Trump Card'].map((n) => H + n);
  for (let i = 1; i < line.length; i++) {
    assert.ok(states(line.slice(0, i)).get(id(line[i]))!.isAvailable, line[i]);
    assert.equal(states(line.slice(0, i - 1)).get(id(line[i]))!.isAvailable, false, line[i]);
  }
  for (const n of ['Junction Station', 'Risk Management', 'Suspicious Med History', 'Strategic Reserve - Reconnaissance']) assert.ok(states(line.slice(0, 4)).get(id(n))!.isAvailable, n);
  const mark = tasks.find((t) => t.name === `${H}The Mark`)!;
  assert.deepEqual(bringList([], [mark], 'Reserve').map((l) => [l.item, l.from[0].count]), [["Killer's knife", 1]]);
});

test('a quest with a known game ID uses it, and keeps progress saved under our old ID', () => {
  const peace = '6b13e179f59dfc4a9f698e8d';
  const old = 'untar-peace-begins-with-me';
  assert.equal(byName('Peace Begins with Me').id, peace);
  assert.equal(byName('Lay the Cable').requires![0].task, peace);
  assert.equal(season.tasks.find((t) => t.name === 'Undesirable Elements')!.requires![0].task, peace);
  assert.equal(questId('untar-lay-the-cable'), 'untar-lay-the-cable');
  const rec = (key: string, status: string) => ({ [key]: { step_id: key, status } });
  assert.deepEqual(withGameIds(rec(taskKey(old), 'done')), rec(taskKey(peace), 'done'));
  assert.deepEqual(withGameIds({ ...rec(taskKey(old), 'in_progress'), ...rec(taskKey(peace), 'done') }), rec(taskKey(peace), 'done'));
});
