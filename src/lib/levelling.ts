// Levelling planner: player level from XP, and a greedy "next raids" plan from trader quest XP.
// No runtime imports except types, so the tests can load it directly.
import { evaluateTasks, isArenaTask, type PlayerLevels, type TaskStatus, type TraderTask } from './traderTasks.ts';

// xpTable[i] is the XP for level i + 1 alone; the total to reach level L is the sum of the first L entries.
export const xpToReach = (xpTable: number[], level: number) => xpTable.slice(0, Math.max(0, level)).reduce((a, b) => a + b, 0);
export function levelForXp(xpTable: number[], xp: number): number {
  let total = 0;
  for (let i = 0; i < xpTable.length; i++) {
    total += xpTable[i];
    if (total > xp) return Math.max(1, i);
  }
  return xpTable.length;
}

export type PlanPlayer = { id: string; name: string; statusOf: (taskId: string) => TaskStatus; levels: PlayerLevels };
export type PlanStep = {
  map: string;
  players: Array<{ id: string; name: string; xp: number; tasks: TraderTask[]; levelAfter: number | null }>;
  totalXp: number;
};

// Picks `raids` maps one after another. For each map it sums the XP of quests each player can do now that list the
// map, picks the best map, marks those quests done for that player, and adds the XP (which can raise the level and
// open follow-up quests). Quests with no map, Arena quests, and prestige quests are left out. An estimate: raids,
// kills, and survival XP are not counted, and a player may not finish every quest in one raid.
// At most `perRaid` quests per player count in one raid (the ones with the most XP).
export function planRaids(tasks: TraderTask[], players: PlanPlayer[], maps: readonly string[], xpTable: number[], raids = 3, traderName: (id: string) => string = (id) => id, perRaid = 6): PlanStep[] {
  const pool = tasks.filter((t) => t.maps.length && !isArenaTask(t) && !t.prestige);
  const state = players.map((p) => ({
    p,
    done: new Set<string>(),
    xp: p.levels.level ? xpToReach(xpTable, p.levels.level) : 0,
    level: p.levels.level ?? null as number | null,
  }));
  const steps: PlanStep[] = [];
  for (let r = 0; r < raids; r++) {
    const avail = state.map((s) => {
      const st = evaluateTasks(tasks, (id) => (s.done.has(id) ? 'done' : s.p.statusOf(id)), traderName, { ...s.p.levels, level: s.level ?? undefined });
      return pool.filter((t) => st.get(t.id)!.isAvailable);
    });
    let best: PlanStep | null = null;
    for (const map of maps) {
      const per = state.map((s, i) => {
        const here = avail[i].filter((t) => t.maps.includes(map)).sort((a, b) => b.xp - a.xp).slice(0, perRaid);
        return { id: s.p.id, name: s.p.name, xp: here.reduce((a, t) => a + t.xp, 0), tasks: here, levelAfter: null as number | null };
      });
      const totalXp = per.reduce((a, x) => a + x.xp, 0);
      if (totalXp > 0 && (!best || totalXp > best.totalXp)) best = { map, players: per, totalXp };
    }
    if (!best) break;
    best.players.forEach((x, i) => {
      const s = state[i];
      x.tasks.forEach((t) => s.done.add(t.id));
      if (s.level != null) { s.xp += x.xp; s.level = levelForXp(xpTable, s.xp); x.levelAfter = s.level; }
    });
    steps.push(best);
  }
  return steps;
}

// Trader loyalty levels whose player-level requirement a player meets now but whose loyalty they have not set as
// reached, and the next level that needs a higher player level. Reputation and money spent are not tracked.
export function loyaltyOutlook(traders: Record<string, { name: string; levels?: Array<{ level: number; player: number }> }>, levels: PlayerLevels) {
  const out: Array<{ trader: string; next: number; atPlayerLevel: number; ready: boolean }> = [];
  for (const [id, t] of Object.entries(traders)) {
    const have = levels.ll?.[id];
    if (have == null || !t.levels?.length) continue;
    const next = t.levels.find((l) => l.level === have + 1);
    if (next) out.push({ trader: t.name, next: next.level, atPlayerLevel: next.player, ready: (levels.level ?? 0) >= next.player });
  }
  return out.sort((a, b) => Number(b.ready) - Number(a.ready) || a.atPlayerLevel - b.atPlayerLevel);
}
