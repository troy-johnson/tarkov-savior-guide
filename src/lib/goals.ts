// Prestige and achievements (#/goals): types for src/data/prestige.json and src/data/achievements.json
// (scripts/build_prestige.py), each player's progress on a prestige level, and achievement ticks.
// No runtime imports, so the tests can load it directly.

export type PrestigeCondition =
  | { kind: 'level'; level: number }
  | { kind: 'task'; id: string; name: string }
  | { kind: 'skill'; name: string; level: number }
  | { kind: 'station'; id: string; name: string; level: number }
  | { kind: 'item'; id: string; name: string; count: number; fir?: boolean }
  | { kind: 'other'; text: string };
export type PrestigeLevel = {
  level: number;
  name: string;
  conditions: PrestigeCondition[];
  rewards: {
    items: Array<{ id: string; name: string; count: number }>;
    skills: Array<{ name: string; level: number }>;
    cosmetics: Array<{ name: string; type: string }>;
  };
  carry: { grid: [number, number] | null; skillRate: number | null };
};
export type PrestigeFile = { built_at: string; attribution: string; modes: Record<string, PrestigeLevel[]> };

export type Achievement = { id: string; name: string; description: string; hidden: boolean; side: string; rarity: string; pct: number | null };
export type AchievementFile = { built_at: string; attribution: string; achievements: Achievement[] };

// The prestige levels of a game mode. Seasonal uses the PvP list.
export const prestigeFor = (file: PrestigeFile, mode: string): PrestigeLevel[] => file.modes[mode] ?? file.modes.regular ?? [];

export function conditionText(c: PrestigeCondition): string {
  switch (c.kind) {
    case 'level': return `Reach player level ${c.level}`;
    case 'task': return `Complete the quest "${c.name}"`;
    case 'skill': return `${c.name} skill level ${c.level}`;
    case 'station': return `${c.name} level ${c.level}`;
    case 'item': return `Hand over ${c.count.toLocaleString('en-US')} ${c.name}${c.fir ? ' (found in raid)' : ''}`;
    default: return c.text;
  }
}

// What the app knows about a player: level (Levels record), quests done, and hideout levels (Hideout tab).
export type PlayerFacts = { level?: number; taskDone: (id: string) => boolean; hideout?: Record<string, number> };
// done / open: the app knows. unknown: the app does not track it (skills, items) or the player did not set it.
export type CondState = 'done' | 'open' | 'unknown';

export function conditionState(c: PrestigeCondition, f: PlayerFacts): CondState {
  if (c.kind === 'level') return f.level == null ? 'unknown' : f.level >= c.level ? 'done' : 'open';
  if (c.kind === 'task') return f.taskDone(c.id) ? 'done' : 'open';
  if (c.kind === 'station') {
    if (!f.hideout || !Object.keys(f.hideout).length) return 'unknown';
    return (f.hideout[c.id] ?? 0) >= c.level ? 'done' : 'open';
  }
  return 'unknown';
}

export type LevelProgress = { done: number; open: number; unknown: number; total: number; ready: boolean };

// A level is "ready" when nothing the app tracks is open and at least one tracked condition is done.
export function levelProgress(level: PrestigeLevel, f: PlayerFacts): LevelProgress {
  const out = { done: 0, open: 0, unknown: 0, total: level.conditions.length, ready: false };
  for (const c of level.conditions) out[conditionState(c, f)] += 1;
  out.ready = out.open === 0 && out.done > 0;
  return out;
}

// Achievement ticks: one progress record per achievement, key "ach-<achievement id>", status "done". In PvE and
// Seasonal the key gets the mode prefix (lib/playMode.ts), so ticks are kept per game mode.
export const ACH_PREFIX = 'ach-';
export const ACH_KEY = /^ach-[0-9a-f]{24}$/;
export const achKey = (id: string) => `${ACH_PREFIX}${id}`;

// Achievement ids a player has ticked, from that player's records in the current mode (plain keys).
export function tickedAchievements(records: Record<string, { status?: string } | undefined> | undefined): Set<string> {
  const out = new Set<string>();
  for (const [k, r] of Object.entries(records ?? {})) if (ACH_KEY.test(k) && r?.status === 'done') out.add(k.slice(ACH_PREFIX.length));
  return out;
}

export const RARITY_ORDER = ['common', 'rare', 'legendary', 'seasonal'];
export const rarityLabel = (r: string) => r.charAt(0).toUpperCase() + r.slice(1);

export function matchesAchievement(a: Achievement, search: string): boolean {
  const q = search.trim().toLowerCase();
  if (!q) return true;
  return q.split(/\s+/).every((w) => a.name.toLowerCase().includes(w) || a.description.toLowerCase().includes(w));
}
