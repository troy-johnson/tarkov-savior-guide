// Checks the quest blocker view. Run with `npm test`.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { blockerText, heldBack, outOfStep, topUnlockers, type BlockPlayer } from '../src/lib/blockers.ts';
import type { TaskStatus, TraderTask, TraderTaskFile } from '../src/lib/traderTasks.ts';

const data: TraderTaskFile = JSON.parse(readFileSync(new URL('../src/data/trader-tasks.json', import.meta.url), 'utf8'));

const q = (id: string, extra: Partial<TraderTask> = {}): TraderTask => ({ id, name: id.toUpperCase(), trader: 'p', minLevel: 1, tab: 1, xp: 1000, maps: ['Customs'], objectives: [], wiki: '', ...extra });
const after = (...ids: string[]) => ({ requires: ids.map((task) => ({ task, status: ['complete' as const] })) });
const traders: TraderTaskFile['traders'] = {
  p: { name: 'Prapor', slug: 'prapor', levels: [{ level: 1, player: 0, rep: 0, spend: 0 }, { level: 2, player: 15, rep: 0.2, spend: 0 }] },
  t: { name: 'Therapist', slug: 'therapist' },
};
const name = (id: string) => traders[id]?.name ?? id;
const player = (id: string, done: string[], levels: BlockPlayer['levels'] = {}, active: string[] = []): BlockPlayer => ({
  id, name: id, levels, statusOf: (x) => (done.includes(x) ? 'done' : active.includes(x) ? 'in_progress' : 'not_started') as TaskStatus,
});

// a → b → (c, d); d → e. f opens after 2 Prapor LL1 quests. g needs level 10. h needs Prapor LL2.
const tasks = [
  q('a'), q('b', after('a')), q('c', after('b')), q('d', after('b')), q('e', after('d')),
  q('f', { gates: [{ kind: 'loyaltyTab', counter: 'x', tab: 1, min: 2 }] }),
  q('g', { minLevel: 10 }), q('h', { tab: 2 }), q('i', { trader: 't' }),
  q('arena', { name: 'Arena [PVP ZONE]', ...after('a') }),
];

test('the quest that opens the most comes first, with direct and later counts', () => {
  const top = topUnlockers(tasks, player('me', [], { level: 5, ll: { p: 1 } }), traders);
  const a = top[0];
  assert.ok(a.kind === 'quest' && a.task.id === 'a');
  assert.deepEqual(a.opensNow.map((t) => t.id), ['b']);
  // The Arena quest is left out of the counts.
  assert.equal(a.direct, 1);
  assert.equal(a.downstream, 4);
  // f needs 2 Prapor LL1 quests; a is the only one open now.
  const f = top.find((u) => u.kind === 'tab');
  assert.ok(f && f.kind === 'tab');
  assert.deepEqual([f.trader, f.tab, f.more, f.open.map((t) => t.id), f.opensNow.map((t) => t.id)], ['p', 1, 2, ['a'], ['f']]);
});

test('a loyalty-tab count is one entry, not one per quest on the tab', () => {
  const levels = { level: 10, ll: { p: 1 } };
  const top = topUnlockers(tasks, player('me', ['a'], levels), traders);
  const b = top.find((u) => u.kind === 'quest' && u.task.id === 'b')!;
  assert.deepEqual(b.opensNow.map((t) => t.id).sort(), ['c', 'd']);
  const tab = top.filter((u) => u.kind === 'tab');
  assert.equal(tab.length, 1);
  assert.ok(tab[0].kind === 'tab' && tab[0].more === 1 && tab[0].open.map((t) => t.id).sort().join() === 'b,g', 'h is on tab 2');
  // A bigger count on the same tab shows as "then" on the one entry.
  const more = topUnlockers([...tasks, q('k', { gates: [{ kind: 'loyaltyTab', counter: 'z', tab: 1, min: 3 }] })], player('me', ['a'], levels), traders).filter((u) => u.kind === 'tab');
  assert.equal(more.length, 1);
  assert.ok(more[0].kind === 'tab' && more[0].more === 1);
  assert.deepEqual(more[0].kind === 'tab' && more[0].then, { more: 2, opens: 2 });
  // A tab above the player's loyalty level is not a separate blocker: the loyalty level is.
  const gated = [...tasks, q('j', { tab: 2, gates: [{ kind: 'loyaltyTab', counter: 'y', tab: 2, min: 1 }] })];
  const groups = heldBack(gated, player('B', [], { ll: { p: 1 } }), [player('T', ['h'], { ll: { p: 2 } })], traders);
  const j = groups.find((g) => g.tasks.some((t) => t.task.id === 'j'))!;
  assert.deepEqual(j.blockers.map((b) => b.kind), ['loyalty']);
});

test('held back: quests the partner can do, grouped by the root blocker', () => {
  const ahead = player('Troy', ['a', 'b', 'd'], { level: 20, ll: { p: 2 } });
  const behind = player('Brendan', [], { level: 5, ll: { p: 1 } });
  assert.equal(blockerText({ kind: 'loyalty', trader: 'p', need: 2, have: 1, atPlayerLevel: 15, levelMet: true }, name), 'Prapor LL2 (LL1 now; level 15 met, needs reputation and money spent)');
  const groups = heldBack(tasks, behind, [ahead], traders);
  const byText = new Map(groups.map((g) => [blockerText(g.blockers[0], name), g.tasks.map((t) => t.task.id).sort()]));
  // b, c, d, e all wait on a, which Brendan can do now. c and e are open or done for Troy; b and d are done.
  assert.deepEqual(byText.get('Do A'), ['b', 'c', 'd', 'e']);
  assert.deepEqual(byText.get('Player level 10 (level 5 now)'), ['g']);
  assert.deepEqual(byText.get('Prapor LL2 (LL1 now, needs player level 15)'), ['h']);
  assert.deepEqual(byText.get('2 more Prapor LL1 quests (0 of 2 done, 1 open now)'), ['f']);
  assert.equal(groups[0].tasks.length, 4);
  // Nothing holds Troy back behind Brendan.
  assert.deepEqual(heldBack(tasks, ahead, [behind], traders).map((g) => g.tasks.length), []);
});

test('out of step: traders where one player is far ahead', () => {
  const ahead = player('Troy', ['a', 'b', 'c', 'd', 'e']);
  const behind = player('Brendan', ['a']);
  assert.deepEqual(outOfStep(tasks, [ahead, behind]), [{ trader: 'p', done: [{ id: 'Troy', name: 'Troy', done: 5 }, { id: 'Brendan', name: 'Brendan', done: 1 }], gap: 4 }]);
  assert.deepEqual(outOfStep(tasks, [ahead, behind], 5), []);
  assert.deepEqual(outOfStep(tasks, [ahead]), []);
});

test('with the real data, a new profile gets unlockers, and a partner ahead shows blockers', () => {
  const fresh = player('new', [], { level: 1, side: 'USEC' });
  const top = topUnlockers(data.tasks, fresh, data.traders);
  assert.equal(top.length, 5);
  for (const u of top) assert.ok(u.kind === 'tab' ? u.opensNow.length > 0 && u.open.length > 0 : u.downstream > 0 && u.downstream >= u.direct);
  // A partner who has done every quest a fresh profile can do now, at level 20.
  const avail = top.flatMap((u) => (u.kind === 'quest' ? [u.task.id] : u.open.map((t) => t.id)));
  const groups = heldBack(data.tasks, fresh, [player('ahead', avail, { level: 20, side: 'USEC' })], data.traders);
  assert.ok(groups.length > 0);
  assert.ok(groups.some((g) => g.blockers[0].kind === 'level' || g.blockers[0].kind === 'quest'));
  for (const g of groups) assert.notEqual(g.blockers[0].kind, 'faction');
});
