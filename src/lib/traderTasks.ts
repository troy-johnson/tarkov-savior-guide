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
  // Gates the app cannot track (see scripts/build_trader_tasks.py).
  gates?: Array<{ kind: 'loyaltyTab'; counter: string; min: number } | { kind: 'dialogue'; traders: string[] }>;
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
  // Not done, not failed, and every prerequisite quest is in the state it needs.
  // A quest with an untracked gate is available only after the player marks it active (taken in game).
  isAvailable: boolean;
  // Every tracked prerequisite is met, but an untracked gate may still hide the quest. Check the trader in game.
  isGated: boolean;
  // Names of the prerequisites that are not met, with the state they need.
  waitingFor: string[];
};

// One player's state for every quest. `statusOf` reads that player's saved status for a task ID.
export function evaluateTasks(tasks: TraderTask[], statusOf: (taskId: string) => TaskStatus): Map<string, TaskState> {
  const byId = new Map(tasks.map((t) => [t.id, t]));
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
    const open = !isDone && !isFailed && waitingFor.length === 0;
    const isGated = open && Boolean(t.gates?.length) && status === 'not_started';
    out.set(t.id, { status, isDone, isFailed, isAvailable: open && !isGated, isGated, waitingFor });
  }
  return out;
}

// The groups a quest is listed in: its raid maps, or "Any map" when it names no map.
export const taskGroups = (t: TraderTask) => (t.maps.length ? t.maps : [ANY_MAP]);
