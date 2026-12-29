// Trader quest log: types for src/data/trader-tasks.json (built by scripts/build_trader_tasks.py) and the
// rules that decide when a quest is available. This file has no runtime imports, so the tests can load it directly.

export type TaskZone = { map: string; x: number; y: number; z: number };
export type TaskObjective = {
  type: string;
  text: string;
  optional?: boolean;
  count?: number;
  fir?: boolean;
  maps?: string[];
  variant?: string[];
  // Item IDs when the objective names 3 items or fewer (for "how to get").
  items?: string[];
  zones?: TaskZone[];
  // Item names to carry into the raid (marker, item to plant, signal flare). Two or more mean "any one of these".
  bring?: string[];
};
export type TaskRequirementStatus = 'complete' | 'active' | 'failed';
// What opens a quest, on top of its prerequisite quests. See scripts/build_trader_tasks.py and lib/questGates.ts.
export type TaskGate =
  // N done quests of the trader on one loyalty tab. Tab null: the counter could not be matched to a tab.
  // `bear`: the count for BEAR, when it is not the same as for USEC.
  | { kind: 'loyaltyTab'; counter: string; tab: number | null; min: number; bear?: number }
  | { kind: 'dialogue'; traders: string[] }
  // Nobody has published what opens the quest (lib/untarQuests.ts, lib/patchQuests.ts).
  | { kind: 'unpublished' }
  // A known step that the app does not track.
  | { kind: 'manual'; text: string }
  // Fence reputation (Scav karma).
  | { kind: 'karma'; op: '>=' | '<=' | '<' | '>'; value: number }
  // Any one of these story steps is done.
  | { kind: 'story'; steps: string[]; text: string }
  // The trader is open: a story step or quest below, a loyalty level that is set, or any quest of the trader taken.
  | { kind: 'trader'; steps: string[]; quests: string[]; status: 'active' | 'complete'; text: string }
  // Any one of these quests has the status.
  | { kind: 'anyQuest'; quests: string[]; status: 'active' | 'complete' };
export type TraderTask = {
  id: string;
  name: string;
  trader: string;
  minLevel: number;
  // The trader's loyalty tab that lists the quest (1 to 4).
  tab: number;
  xp: number;
  maps: string[];
  objectives: TaskObjective[];
  wiki: string;
  requires?: Array<{ task: string; status: TaskRequirementStatus[] }>;
  traderLevels?: Array<{ trader: string; level: number }>;
  keys?: Array<{ map: string | null; names: string[] }>;
  kappa?: boolean;
  lightkeeper?: boolean;
  faction?: 'USEC' | 'BEAR';
  prestige?: boolean;
  restartable?: boolean;
  canFail?: boolean;
  delayHours?: [number, number];
  gates?: TaskGate[];
  // A quest of the current season (Seasonal mode only).
  season?: true;
  // The quest line of a hand-kept quest, for the chip. Nobody has published its loyalty tab, so it does not count for
  // the loyalty-tab gates.
  line?: string;
  // A short remark for the quest card.
  note?: string;
};
export type TraderTaskFile = {
  built_at: string;
  mode: string;
  attribution: string;
  traders: Record<string, { name: string; slug: string; levels?: Array<{ level: number; player: number; rep: number; spend: number }> }>;
  tasks: TraderTask[];
  // XP for each player level alone (index 0 = level 1).
  playerLevelXp?: number[];
};

// src/data/trader-tasks-pve.json: the PvE quests as a difference from the PvP file (see scripts/build_trader_tasks.py).
export type TraderTaskDiff = { built_at: string; mode: string; base: string; attribution: string; remove: string[]; tasks: TraderTask[] };

// The PvP file with a mode's difference applied: removed tasks dropped, changed tasks replaced, new tasks added.
// The order is the build order (player level, then name).
export function applyTaskDiff(base: TraderTaskFile, diff: TraderTaskDiff): TraderTaskFile {
  const gone = new Set(diff.remove);
  const next = new Map(diff.tasks.map((t) => [t.id, t]));
  const tasks = base.tasks.filter((t) => !gone.has(t.id)).map((t) => next.get(t.id) ?? t);
  const have = new Set(tasks.map((t) => t.id));
  tasks.push(...diff.tasks.filter((t) => !have.has(t.id)));
  tasks.sort((a, b) => a.minLevel - b.minLevel || (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
  return { ...base, built_at: diff.built_at, mode: diff.mode, tasks };
}

// Saved progress uses the same records as the story steps, with the key "task-<game task ID>".
// Status meaning for a quest: not_started = not taken, in_progress = active (taken), done = complete, blocked = failed.
export type TaskStatus = 'not_started' | 'in_progress' | 'blocked' | 'done';
export const taskKey = (taskId: string) => `task-${taskId}`;
export const TASK_KEY = /^task-(?:[0-9a-f]{24}|btr-honest-review|btr-myself|(?:untar|p14)-[a-z0-9-]+)$/;

export const ANY_MAP = 'Any map';

// A player's level and trader loyalty levels. Saved as JSON in the note of the progress record "levels", so they
// sync with the squad like quest progress. A value that is not set comes from the quests that the player has taken or done
// (see effectiveLevels). `karma`: Fence reputation. `storyDone`: is a story step done (not saved here).
export type PlayerLevels = { level?: number; ll?: Record<string, number>; side?: 'USEC' | 'BEAR'; karma?: number; storyDone?: (stepId: string) => boolean };
export const LEVELS_KEY = 'levels';
export function parseLevels(note: string | undefined): PlayerLevels {
  try {
    const v = JSON.parse(note || '{}');
    const level = Number.isInteger(v?.level) && v.level > 0 ? v.level : undefined;
    const ll: Record<string, number> = {};
    for (const [k, n] of Object.entries(v?.ll ?? {})) if (Number.isInteger(n) && (n as number) >= 1 && (n as number) <= 4) ll[k] = n as number;
    const out: PlayerLevels = { level, ll };
    if (v?.side === 'USEC' || v?.side === 'BEAR') out.side = v.side;
    if (typeof v?.karma === 'number' && Number.isFinite(v.karma)) out.karma = v.karma;
    return out;
  } catch {
    return {};
  }
}

// A player's levels and story progress, from the progress records of the current mode.
export function playerLevels(recordOf: (key: string) => { status?: string; current_note?: string } | undefined): PlayerLevels {
  return { ...parseLevels(recordOf(LEVELS_KEY)?.current_note), storyDone: (id) => recordOf(id)?.status === 'done' };
}

// The loyalty level a quest needs with each trader: its own tab, and the feed's requirements for other traders.
export function loyaltyNeeds(t: TraderTask): Array<{ trader: string; level: number }> {
  const needs = new Map<string, number>([[t.trader, t.tab]]);
  for (const r of t.traderLevels ?? []) if (r.trader !== t.trader) needs.set(r.trader, Math.max(needs.get(r.trader) ?? 1, r.level));
  return [...needs].filter(([, level]) => level > 1).map(([trader, level]) => ({ trader, level }));
}

// "[PVP ZONE]" quests (PvE mode: "[PVE ZONE]") are for the Arena zone, not a raid map.
export const isArenaTask = (t: TraderTask) => /\[PV[PE] ZONE\]/i.test(t.name);
export const isStandardTask = (t: TraderTask) => !isArenaTask(t) && !t.prestige;

export type TaskState = {
  status: TaskStatus;
  isDone: boolean;
  isFailed: boolean;
  // Active, or not done, not failed, and every prerequisite and loyalty-tab gate is met.
  // A quest marked active is always available: the player has it in game, whatever the app works out.
  isAvailable: boolean;
  // Every other prerequisite is met, but a gate the app cannot work out may still hide the quest. Check in game.
  isGated: boolean;
  // Names of the prerequisites that are not met, with the state they need.
  waitingFor: string[];
};

// The levels to check quests against. A value that the player has not set is the highest one that their taken or done
// quests need, or 1. `openTraders`: traders that the player has a loyalty level or a quest with.
export type EffectiveLevels = { level: number; levelSet: boolean; ll: (trader: string) => number; llSet: (trader: string) => boolean; openTraders: Set<string> };
export function effectiveLevels(tasks: TraderTask[], statusOf: (taskId: string) => TaskStatus, levels: PlayerLevels): EffectiveLevels {
  let level = 1;
  const seen: Record<string, number> = {};
  const openTraders = new Set(Object.keys(levels.ll ?? {}));
  for (const t of tasks) {
    if (statusOf(t.id) === 'not_started') continue;
    openTraders.add(t.trader);
    level = Math.max(level, t.minLevel);
    for (const n of loyaltyNeeds(t)) seen[n.trader] = Math.max(seen[n.trader] ?? 1, n.level);
  }
  return {
    level: levels.level ?? level, levelSet: levels.level != null,
    ll: (trader) => levels.ll?.[trader] ?? seen[trader] ?? 1, llSet: (trader) => levels.ll?.[trader] != null, openTraders,
  };
}

// The done quests that a loyalty-tab gate needs. With no side set, the higher count.
export const tabCount = (g: Extract<TaskGate, { kind: 'loyaltyTab' }>, side?: 'USEC' | 'BEAR') =>
  (g.bear == null ? g.min : side === 'BEAR' ? g.bear : side === 'USEC' ? g.min : Math.max(g.min, g.bear));

// What a karma, story, trader or any-quest gate still needs, or null when it is met. Other gates: null.
export function gateNeeds(t: TraderTask, g: TaskGate, statusOf: (taskId: string) => TaskStatus, levels: PlayerLevels, openTraders: Set<string>, questName: (id: string) => string): string | null {
  const has = (id: string, status: 'active' | 'complete') => statusOf(id) === 'done' || (status === 'active' && statusOf(id) === 'in_progress');
  switch (g.kind) {
    case 'karma': {
      const k = levels.karma;
      if (k != null && (g.op === '>=' ? k >= g.value : g.op === '<=' ? k <= g.value : g.op === '<' ? k < g.value : k > g.value)) return null;
      return `${karmaText(g)} (${k == null ? 'not set' : `you have ${k}`})`;
    }
    case 'story': return g.steps.some((s) => levels.storyDone?.(s)) ? null : g.text;
    case 'trader': return openTraders.has(t.trader) || g.steps.some((s) => levels.storyDone?.(s)) || g.quests.some((q) => has(q, g.status)) ? null : g.text;
    case 'anyQuest': return g.quests.some((q) => has(q, g.status)) ? null : `${g.quests.map(questName).join(' or ')}${g.status === 'active' ? ' (active or complete)' : ''}`;
    default: return null;
  }
}
const KARMA_WORDS = { '>=': 'at least', '<=': 'at most', '<': 'below', '>': 'above' };
export const karmaText = (g: Extract<TaskGate, { kind: 'karma' }>) => `Fence reputation ${KARMA_WORDS[g.op]} ${g.value}`;

// One player's state for every quest. `statusOf` reads that player's saved status for a task ID.
// `traderName` turns a trader ID into a name for the "waiting for" text.
// `levels` gates quests by player level, trader loyalty level, Fence reputation and story steps.
export function evaluateTasks(tasks: TraderTask[], statusOf: (taskId: string) => TaskStatus, traderName: (id: string) => string = (id) => id, levels: PlayerLevels = {}): Map<string, TaskState> {
  const byId = new Map(tasks.map((t) => [t.id, t]));
  // Done quests per trader loyalty tab: the counters behind the loyalty-tab gates.
  const doneOnTab = new Map<string, number>();
  for (const t of tasks) {
    if (!t.line && statusOf(t.id) === 'done') doneOnTab.set(`${t.trader}:${t.tab}`, (doneOnTab.get(`${t.trader}:${t.tab}`) ?? 0) + 1);
  }
  const met = (req: { task: string; status: TaskRequirementStatus[] }) => {
    const s = statusOf(req.task);
    return (req.status.includes('complete') && s === 'done')
      || (req.status.includes('active') && (s === 'in_progress' || s === 'done'))
      || (req.status.includes('failed') && s === 'blocked');
  };
  const label = (req: { task: string; status: TaskRequirementStatus[] }) => {
    const name = byId.get(req.task)?.name ?? req.task;
    const need = req.status.length === 1 && req.status[0] === 'complete' ? '' : ` (${req.status.join(' or ')})`;
    return `${name}${need}`;
  };
  const eff = effectiveLevels(tasks, statusOf, levels);
  const out = new Map<string, TaskState>();
  for (const t of tasks) {
    const status = statusOf(t.id);
    const isDone = status === 'done';
    const isFailed = status === 'blocked';
    const waitingFor: string[] = [];
    // The other faction's version of a quest never opens for this player.
    if (levels.side && t.faction && t.faction !== levels.side) {
      out.set(t.id, { status, isDone, isFailed, isAvailable: false, isGated: false, waitingFor: [`${t.faction} only`] });
      continue;
    }
    if (t.minLevel > eff.level) waitingFor.push(`Player level ${t.minLevel} (${eff.levelSet ? `you are ${eff.level}` : 'your level is not set'})`);
    for (const n of loyaltyNeeds(t)) {
      const have = eff.ll(n.trader);
      if (have < n.level) waitingFor.push(`${traderName(n.trader)} LL${n.level} (${eff.llSet(n.trader) ? `you have LL${have}` : 'your loyalty level is not set'})`);
    }
    waitingFor.push(...(t.requires ?? []).filter((r) => !met(r)).map(label));
    let unknownGate = false;
    for (const g of t.gates ?? []) {
      if (g.kind === 'unpublished' || g.kind === 'manual') { unknownGate = true; continue; }
      const needs = gateNeeds(t, g, statusOf, levels, eff.openTraders, (id) => byId.get(id)?.name ?? id);
      if (needs) waitingFor.push(needs);
      if (g.kind !== 'loyaltyTab') continue;
      if (g.tab == null) { unknownGate = true; continue; }
      const n = doneOnTab.get(`${t.trader}:${g.tab}`) ?? 0;
      const min = tabCount(g, levels.side);
      if (n < min) waitingFor.push(`${min} ${traderName(t.trader)} LL${g.tab} quest${min === 1 ? '' : 's'} done (${n} done)`);
    }
    const open = !isDone && !isFailed && waitingFor.length === 0;
    const isActive = status === 'in_progress';
    const isGated = open && unknownGate && !isActive;
    out.set(t.id, { status, isDone, isFailed, isAvailable: isActive || (open && !isGated), isGated, waitingFor: isActive ? [] : waitingFor });
  }
  return out;
}

// The groups a quest is listed in: its raid maps, or "Any map" when it names no map.
export const taskGroups = (t: TraderTask) => (t.maps.length ? t.maps : [ANY_MAP]);

// Quests that must be complete before `taskId` and are not done yet, back through the chain. Only "complete"
// requirements are followed: an "active" or "failed" requirement does not say the earlier quest was finished.
export function openPrerequisiteTasks(tasks: TraderTask[], taskId: string, statusOf: (taskId: string) => TaskStatus): string[] {
  const byId = new Map(tasks.map((t) => [t.id, t]));
  const out = new Set<string>();
  const visit = (id: string) => {
    for (const r of byId.get(id)?.requires ?? []) {
      if (!r.status.includes('complete') || r.status.includes('failed')) continue;
      if (out.has(r.task) || !byId.has(r.task) || statusOf(r.task) === 'done') continue;
      out.add(r.task);
      visit(r.task);
    }
  };
  visit(taskId);
  return [...out];
}

// Quest state for each squad member, with each player's own levels. `progressOf` returns that player's saved
// status for a progress key. Returns, per task ID, the players who can do it now (available or active).
export function squadAvailability(
  tasks: TraderTask[],
  players: Array<{ id: string; name: string }>,
  progressOf: (playerId: string, key: string) => { status?: string; current_note?: string } | undefined,
  traderName: (id: string) => string = (id) => id,
): Map<string, Array<{ id: string; name: string; active: boolean }>> {
  const out = new Map<string, Array<{ id: string; name: string; active: boolean }>>();
  for (const p of players) {
    const levels = playerLevels((key) => progressOf(p.id, key));
    const states = evaluateTasks(tasks, (id) => (progressOf(p.id, taskKey(id))?.status ?? 'not_started') as TaskStatus, traderName, levels);
    for (const t of tasks) {
      const st = states.get(t.id)!;
      if (st.isAvailable) out.set(t.id, [...(out.get(t.id) ?? []), { id: p.id, name: p.name, active: st.status === 'in_progress' }]);
    }
  }
  return out;
}
