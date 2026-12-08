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
  zones?: TaskZone[];
};
export type TaskRequirementStatus = 'complete' | 'active' | 'failed';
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
  // See scripts/build_trader_tasks.py. A loyalty-tab gate with tab null could not be matched to a tab.
  gates?: Array<{ kind: 'loyaltyTab'; counter: string; tab: number | null; min: number } | { kind: 'dialogue'; traders: string[] }>;
};
export type TraderTaskFile = {
  built_at: string;
  mode: string;
  attribution: string;
  traders: Record<string, { name: string; slug: string }>;
  tasks: TraderTask[];
};

// Saved progress uses the same records as the story steps, with the key "task-<game task ID>".
// Status meaning for a quest: not_started = not taken, in_progress = active (taken), done = complete, blocked = failed.
export type TaskStatus = 'not_started' | 'in_progress' | 'blocked' | 'done';
export const taskKey = (taskId: string) => `task-${taskId}`;
export const TASK_KEY = /^task-[0-9a-f]{24}$/;

export const ANY_MAP = 'Any map';

// "[PVP ZONE]" quests are for the Arena PvP zone, not a raid map.
export const isArenaTask = (t: TraderTask) => /\[PVP ZONE\]/i.test(t.name);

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

// One player's state for every quest. `statusOf` reads that player's saved status for a task ID.
// `traderName` turns a trader ID into a name for the "waiting for" text.
export function evaluateTasks(tasks: TraderTask[], statusOf: (taskId: string) => TaskStatus, traderName: (id: string) => string = (id) => id): Map<string, TaskState> {
  const byId = new Map(tasks.map((t) => [t.id, t]));
  // Done quests per trader loyalty tab: the counters behind the loyalty-tab gates.
  const doneOnTab = new Map<string, number>();
  for (const t of tasks) {
    if (statusOf(t.id) === 'done') doneOnTab.set(`${t.trader}:${t.tab}`, (doneOnTab.get(`${t.trader}:${t.tab}`) ?? 0) + 1);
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
  const out = new Map<string, TaskState>();
  for (const t of tasks) {
    const status = statusOf(t.id);
    const isDone = status === 'done';
    const isFailed = status === 'blocked';
    const waitingFor = (t.requires ?? []).filter((r) => !met(r)).map(label);
    let unknownGate = false;
    for (const g of t.gates ?? []) {
      if (g.kind !== 'loyaltyTab') continue;
      if (g.tab == null) { unknownGate = true; continue; }
      const n = doneOnTab.get(`${t.trader}:${g.tab}`) ?? 0;
      if (n < g.min) waitingFor.push(`${g.min} ${traderName(t.trader)} LL${g.tab} quests done (${n} done)`);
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
