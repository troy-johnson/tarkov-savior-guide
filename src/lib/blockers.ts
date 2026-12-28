// Quest blockers: which open trader quests unlock the most other quests, and what holds one squad player back
// behind another. No runtime imports except types, so the tests can load it directly.
import {
  effectiveLevels, evaluateTasks, gateNeeds, isArenaTask, loyaltyNeeds, tabCount,
  type EffectiveLevels, type PlayerLevels, type TaskRequirementStatus, type TaskState, type TaskStatus, type TraderTask, type TraderTaskFile,
} from './traderTasks.ts';

export type BlockPlayer = { id: string; name: string; statusOf: (taskId: string) => TaskStatus; levels: PlayerLevels };

// One thing that stops a quest from opening for a player.
export type Blocker =
  // A prerequisite quest that the player can do (or take) now.
  | { kind: 'quest'; task: TraderTask; need: TaskRequirementStatus[] }
  // `unset`: the player has not set the value, so it counts as `have`.
  | { kind: 'level'; need: number; have: number; unset?: boolean }
  // `atPlayerLevel`: the player level that the trader's loyalty level needs.
  | { kind: 'loyalty'; trader: string; need: number; have: number; atPlayerLevel?: number; levelMet?: boolean; unset?: boolean }
  // N quests done on a trader's loyalty tab. `open`: the player's quests on that tab that are available now.
  | { kind: 'tab'; trader: string; tab: number; need: number; have: number; open: number }
  // A gate the app cannot work out (loyalty-tab counter without a tab).
  | { kind: 'unknown'; trader: string; unpublished?: boolean; text?: string }
  // A trader that is not open, a story step, Fence reputation, or one of several quests.
  | { kind: 'step'; text: string }
  // A prerequisite that can no longer be met (for example it had to fail, but it is done).
  | { kind: 'closed'; task: TraderTask }
  | { kind: 'faction'; faction: 'USEC' | 'BEAR' };

export const blockerKey = (b: Blocker): string => {
  switch (b.kind) {
    case 'quest': case 'closed': return `${b.kind}:${b.task.id}`;
    case 'level': return `level:${b.need}`;
    case 'loyalty': return `loyalty:${b.trader}:${b.need}`;
    case 'tab': return `tab:${b.trader}:${b.tab}:${b.need}`;
    case 'unknown': return `unknown:${b.trader}${b.unpublished ? ':unpublished' : b.text ? `:${b.text}` : ''}`;
    case 'step': return `step:${b.text}`;
    case 'faction': return `faction:${b.faction}`;
  }
};

// The hardest blocker comes first: a level takes many raids, a quest one raid.
const WEIGHT: Record<Blocker['kind'], number> = { faction: 0, closed: 1, level: 2, loyalty: 3, tab: 4, step: 5, unknown: 6, quest: 7 };

// Quests the blocker view counts: Arena and prestige quests are left out (as in the levelling plan).
export const blockerPool = (tasks: TraderTask[]) => tasks.filter((t) => !isArenaTask(t) && !t.prestige);

type Ctx = {
  byId: Map<string, TraderTask>;
  states: Map<string, TaskState>;
  statusOf: (id: string) => TaskStatus;
  levels: PlayerLevels;
  eff: EffectiveLevels;
  doneOnTab: Map<string, number>;
  openOnTab: Map<string, number>;
  traders: TraderTaskFile['traders'];
};

function context(tasks: TraderTask[], p: BlockPlayer, traders: TraderTaskFile['traders']): Ctx {
  const states = evaluateTasks(tasks, p.statusOf, (id) => traders[id]?.name ?? id, p.levels);
  const doneOnTab = new Map<string, number>();
  const openOnTab = new Map<string, number>();
  for (const t of tasks) {
    if (t.line) continue;
    const k = `${t.trader}:${t.tab}`;
    const st = states.get(t.id)!;
    if (st.isDone) doneOnTab.set(k, (doneOnTab.get(k) ?? 0) + 1);
    else if (st.isAvailable) openOnTab.set(k, (openOnTab.get(k) ?? 0) + 1);
  }
  return { byId: new Map(tasks.map((t) => [t.id, t])), states, statusOf: p.statusOf, levels: p.levels, eff: effectiveLevels(tasks, p.statusOf, p.levels), doneOnTab, openOnTab, traders };
}

const reqMet = (s: TaskStatus, need: TaskRequirementStatus[]) =>
  (need.includes('complete') && s === 'done') || (need.includes('active') && (s === 'in_progress' || s === 'done')) || (need.includes('failed') && s === 'blocked');

// The blockers of one quest, one level deep (prerequisite quests are not followed). Same rules as evaluateTasks.
function directBlockers(t: TraderTask, c: Ctx): Array<Blocker | { kind: 'prereq'; task: TraderTask; need: TaskRequirementStatus[] }> {
  if (c.levels.side && t.faction && t.faction !== c.levels.side) return [{ kind: 'faction', faction: t.faction }];
  const out: Array<Blocker | { kind: 'prereq'; task: TraderTask; need: TaskRequirementStatus[] }> = [];
  if (t.minLevel > c.eff.level) out.push({ kind: 'level', need: t.minLevel, have: c.eff.level, unset: !c.eff.levelSet });
  for (const n of loyaltyNeeds(t)) {
    const have = c.eff.ll(n.trader);
    if (have < n.level) {
      const atPlayerLevel = c.traders[n.trader]?.levels?.find((l) => l.level === n.level)?.player;
      const levelMet = atPlayerLevel != null && c.levels.level != null && c.levels.level >= atPlayerLevel;
      out.push({ kind: 'loyalty', trader: n.trader, need: n.level, have, atPlayerLevel, levelMet, unset: !c.eff.llSet(n.trader) });
    }
  }
  for (const r of t.requires ?? []) {
    const p = c.byId.get(r.task);
    if (p && !reqMet(c.statusOf(r.task), r.status)) out.push({ kind: 'prereq', task: p, need: r.status });
  }
  for (const g of t.gates ?? []) {
    if (g.kind === 'unpublished') { out.push({ kind: 'unknown', trader: t.trader, unpublished: true }); continue; }
    if (g.kind === 'manual') { out.push({ kind: 'unknown', trader: t.trader, text: g.text }); continue; }
    // A trader that one quest opens: follow that quest back to its own blockers.
    const needs = gateNeeds(t, g, c.statusOf, c.levels, c.eff.openTraders, (id) => c.byId.get(id)?.name ?? id);
    if (needs) {
      const opener = g.kind === 'trader' && g.quests.length === 1 ? c.byId.get(g.quests[0]) : undefined;
      out.push(opener && g.kind === 'trader' ? { kind: 'prereq', task: opener, need: [g.status] } : { kind: 'step', text: needs });
    }
    if (g.kind !== 'loyaltyTab') continue;
    if (g.tab == null) { out.push({ kind: 'unknown', trader: t.trader }); continue; }
    const tab = g.tab;
    const k = `${t.trader}:${tab}`;
    const have = c.doneOnTab.get(k) ?? 0;
    // A tab above the player's loyalty level cannot gain done quests: the loyalty level is the blocker.
    if (out.some((b) => b.kind === 'loyalty' && b.trader === t.trader && b.have < tab)) continue;
    const min = tabCount(g, c.levels.side);
    if (have < min) out.push({ kind: 'tab', trader: t.trader, tab: g.tab, need: min, have, open: c.openOnTab.get(k) ?? 0 });
  }
  return out;
}

// The root blockers of a quest: prerequisite quests that are locked too are followed back to what locks them.
function rootBlockers(t: TraderTask, c: Ctx, seen = new Set<string>()): Blocker[] {
  seen.add(t.id);
  const out = new Map<string, Blocker>();
  for (const b of directBlockers(t, c)) {
    if (b.kind !== 'prereq') { out.set(blockerKey(b), b); continue; }
    const st = c.states.get(b.task.id)!;
    if (st.isAvailable) out.set(`quest:${b.task.id}`, { kind: 'quest', task: b.task, need: b.need });
    else if (st.isDone || st.isFailed) out.set(`closed:${b.task.id}`, { kind: 'closed', task: b.task });
    else if (!seen.has(b.task.id)) for (const r of rootBlockers(b.task, c, seen)) out.set(blockerKey(r), r);
  }
  return [...out.values()].sort((a, b) => WEIGHT[a.kind] - WEIGHT[b.kind]);
}

export type Unlocker =
  | {
    kind: 'quest';
    task: TraderTask;
    active: boolean;
    // Quests that list this quest as a prerequisite and open when it is done (every other gate already met).
    opensNow: TraderTask[];
    // Open quests that list this quest as a prerequisite.
    direct: number;
    // Open quests anywhere later in the chain from this quest.
    downstream: number;
  }
  | {
    // Loyalty-tab gate: `more` quests of any of the `open` quests on the trader's tab open `opensNow`.
    kind: 'tab';
    trader: string;
    tab: number;
    more: number;
    open: TraderTask[];
    opensNow: TraderTask[];
    // A bigger count on the same tab that opens more quests.
    then?: { more: number; opens: number };
  };

// Later quests through the prerequisite links (every link status), not done or failed for the player.
function downstreamOf(id: string, next: Map<string, TraderTask[]>, c: Ctx) {
  const out = new Set<string>();
  const visit = (x: string) => {
    for (const t of next.get(x) ?? []) {
      const st = c.states.get(t.id)!;
      if (out.has(t.id) || st.isDone || st.isFailed) continue;
      out.add(t.id);
      visit(t.id);
    }
  };
  visit(id);
  return out;
}

const nextMap = (tasks: TraderTask[]) => {
  const next = new Map<string, TraderTask[]>();
  for (const t of tasks) for (const r of t.requires ?? []) next.set(r.task, [...(next.get(r.task) ?? []), t]);
  return next;
};

const steps = (u: Unlocker) => (u.kind === 'tab' ? u.more : 1);
const later = (u: Unlocker) => (u.kind === 'quest' ? u.downstream : 0);

// What to do next to open the most quests: the player's open quests (available or active) with the quests that
// open in their chain, and the loyalty-tab counts that are the last gate of a quest. Ranked by the quests that open
// for each quest to do (a tab count of 3 that opens 6 quests scores 2), then by the quests to do, the quests that
// open, the later chain, and XP.
export function topUnlockers(tasks: TraderTask[], p: BlockPlayer, traders: TraderTaskFile['traders'], limit = 5): Unlocker[] {
  const pool = blockerPool(tasks);
  const c = context(tasks, p, traders);
  const next = nextMap(pool);
  const out: Unlocker[] = [];
  for (const t of pool) {
    const st = c.states.get(t.id)!;
    if (!st.isAvailable || st.isDone) continue;
    const kids = (next.get(t.id) ?? []).filter((x) => !c.states.get(x.id)!.isDone && !c.states.get(x.id)!.isFailed);
    const downstream = downstreamOf(t.id, next, c).size;
    if (downstream === 0) continue;
    const after = evaluateTasks(tasks, (id) => (id === t.id ? 'done' : p.statusOf(id)), (id) => traders[id]?.name ?? id, p.levels);
    const opensNow = kids.filter((x) => !c.states.get(x.id)!.isAvailable && after.get(x.id)!.isAvailable);
    out.push({ kind: 'quest', task: t, active: st.status === 'in_progress', opensNow, direct: kids.length, downstream });
  }
  const tabs = new Map<string, Extract<Unlocker, { kind: 'tab' }>>();
  for (const t of pool) {
    const st = c.states.get(t.id)!;
    if (st.isDone || st.isFailed || st.isAvailable || st.isGated) continue;
    const roots = rootBlockers(t, c);
    const b = roots[0];
    if (roots.length !== 1 || b.kind !== 'tab' || b.open === 0) continue;
    const key = blockerKey(b);
    const open = pool.filter((x) => !x.line && x.trader === b.trader && x.tab === b.tab && c.states.get(x.id)!.isAvailable && !c.states.get(x.id)!.isDone);
    const u = tabs.get(key) ?? { kind: 'tab' as const, trader: b.trader, tab: b.tab, more: b.need - b.have, open, opensNow: [] };
    u.opensNow.push(t);
    tabs.set(key, u);
  }
  // Doing 3 more quests on a tab also meets the gates that need 1 or 2 more.
  for (const u of tabs.values()) {
    const opens = [...tabs.values()].filter((v) => v.trader === u.trader && v.tab === u.tab && v.more <= u.more).flatMap((v) => (v === u ? [] : v.opensNow));
    out.push({ ...u, opensNow: [...opens, ...u.opensNow] });
  }
  const name = (u: Unlocker) => (u.kind === 'quest' ? u.task.name : `${u.trader}:${u.tab}`);
  const xp = (u: Unlocker) => (u.kind === 'quest' ? u.task.xp : 0);
  out.sort((a, b) => b.opensNow.length / steps(b) - a.opensNow.length / steps(a) || steps(a) - steps(b) || b.opensNow.length - a.opensNow.length || later(b) - later(a) || xp(b) - xp(a) || name(a).localeCompare(name(b)));
  // One entry per loyalty tab: the best count, with the biggest count on that tab as "then".
  const seen = new Set<string>();
  const ranked: Unlocker[] = [];
  for (const u of out) {
    if (u.kind === 'tab') {
      const k = `${u.trader}:${u.tab}`;
      if (seen.has(k)) continue;
      seen.add(k);
      const big = out.filter((v): v is Extract<Unlocker, { kind: 'tab' }> => v.kind === 'tab' && v.trader === u.trader && v.tab === u.tab && v.more > u.more)
        .sort((a, b) => b.more - a.more)[0];
      ranked.push(big ? { ...u, then: { more: big.more, opens: big.opensNow.length } } : u);
    } else ranked.push(u);
  }
  return ranked.slice(0, limit);
}

export type HeldBack = {
  // The hardest root blocker first.
  blockers: Blocker[];
  tasks: Array<{ task: TraderTask; ahead: Array<{ id: string; name: string; done: boolean }> }>;
};

// Quests that another squad player has done or can do now, but that this player cannot do yet, grouped by the
// hardest root blocker. Groups with the most quests come first.
export function heldBack(tasks: TraderTask[], p: BlockPlayer, others: BlockPlayer[], traders: TraderTaskFile['traders']): HeldBack[] {
  const pool = blockerPool(tasks);
  const c = context(tasks, p, traders);
  const theirs = others.map((o) => ({ o, states: evaluateTasks(tasks, o.statusOf, (id) => traders[id]?.name ?? id, o.levels) }));
  const groups = new Map<string, HeldBack>();
  for (const t of pool) {
    const st = c.states.get(t.id)!;
    if (st.isDone || st.isFailed || st.isAvailable || st.isGated) continue;
    const ahead = theirs.flatMap(({ o, states }) => {
      const s = states.get(t.id)!;
      return s.isDone || s.isAvailable ? [{ id: o.id, name: o.name, done: s.isDone }] : [];
    });
    if (!ahead.length) continue;
    const roots = rootBlockers(t, c);
    if (!roots.length || roots[0].kind === 'faction') continue;
    const key = blockerKey(roots[0]);
    const g = groups.get(key) ?? { blockers: roots, tasks: [] };
    for (const r of roots) if (!g.blockers.some((b) => blockerKey(b) === blockerKey(r))) g.blockers.push(r);
    g.tasks.push({ task: t, ahead });
    groups.set(key, g);
  }
  return [...groups.values()].sort((a, b) => b.tasks.length - a.tasks.length || WEIGHT[a.blockers[0].kind] - WEIGHT[b.blockers[0].kind]);
}

export type OutOfStep = { trader: string; done: Array<{ id: string; name: string; done: number }>; gap: number };

// Traders where one player has done at least `minGap` more of that trader's quests than another player.
export function outOfStep(tasks: TraderTask[], players: BlockPlayer[], minGap = 4): OutOfStep[] {
  if (players.length < 2) return [];
  const pool = blockerPool(tasks);
  const traderIds = [...new Set(pool.map((t) => t.trader))];
  const out: OutOfStep[] = [];
  for (const trader of traderIds) {
    const here = pool.filter((t) => t.trader === trader);
    const done = players.map((p) => ({ id: p.id, name: p.name, done: here.filter((t) => p.statusOf(t.id) === 'done').length }));
    const gap = Math.max(...done.map((d) => d.done)) - Math.min(...done.map((d) => d.done));
    if (gap >= minGap) out.push({ trader, done: done.sort((a, b) => b.done - a.done), gap });
  }
  return out.sort((a, b) => b.gap - a.gap);
}

// Short text for a blocker, for example "Player level 15 (level 12 now)".
export function blockerText(b: Blocker, traderName: (id: string) => string): string {
  switch (b.kind) {
    case 'quest': return b.need.length === 1 && b.need[0] === 'active' ? `Take ${b.task.name}` : b.need.length === 1 && b.need[0] === 'failed' ? `Fail ${b.task.name}` : `Do ${b.task.name}`;
    case 'closed': return `${b.task.name} can no longer be met`;
    case 'level': return `Player level ${b.need} (${b.unset ? 'level not set' : `level ${b.have} now`})`;
    case 'loyalty': return `${traderName(b.trader)} LL${b.need} (${b.unset ? 'not set' : `LL${b.have} now`}${b.levelMet ? `; level ${b.atPlayerLevel} met, needs reputation and money spent` : b.atPlayerLevel ? `, needs player level ${b.atPlayerLevel}` : ''})`;
    case 'tab': return `${b.need - b.have} more ${traderName(b.trader)} LL${b.tab} quest${b.need - b.have === 1 ? '' : 's'} (${b.have} of ${b.need} done, ${b.open} open now)`;
    case 'unknown': return b.text ? `${b.text} (check in game)` : b.unpublished ? 'An unlock that nobody has published (check in game)' : `A ${traderName(b.trader)} loyalty gate (check in game)`;
    case 'step': return b.text;
    case 'faction': return `${b.faction} only`;
  }
}
