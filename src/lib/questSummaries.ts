import type { Unlocker } from './blockers.ts';
import type { PlanStep } from './levelling.ts';
import type { PlayerLevels } from './traderTasks.ts';

// The ! segment cannot be produced by mapSlug.
export const QUEST_LEVELS_LINK = '#/quests/!/levels';

const quests = (count: number) => `${count} quest${count === 1 ? '' : 's'}`;

export function levelsSummary(levels: PlayerLevels, traderIds: string[]) {
  const set = traderIds.filter((id) => levels.ll?.[id] != null).length;
  const attention = !levels.side || levels.level == null || (set === 0 && traderIds.length > 0);
  const text = attention
    ? 'Set levels for accurate quest locks'
    : `${levels.side} · level ${levels.level} · ${set} of ${traderIds.length} traders set`;
  return { text, attention };
}

export const formatPlanXp = (n: number) => (n >= 1e6 ? `${(n / 1e6).toFixed(2).replace(/\.?0+$/, '')}M` : n >= 1e3 ? `${Math.round(n / 1e3)}k` : String(n));

export function planSummary(next?: PlanStep) {
  if (!next) return 'No raid quests available now';
  const count = next.players.reduce((total, player) => total + player.tasks.length, 0);
  return `${next.map} · ${quests(count)} · ${formatPlanXp(next.totalXp)} XP`;
}

export function blockersSummary(lead: Unlocker | undefined, traderName: (id: string) => string) {
  if (!lead) return 'No open quest unlocks another quest';
  if (lead.kind === 'tab') {
    return `${traderName(lead.trader)} LL${lead.tab}: ${quests(lead.more)} to open ${lead.opensNow.length}`;
  }
  if (lead.opensNow.length) return `${lead.task.name} opens ${quests(lead.opensNow.length)} now`;
  return `${lead.task.name} leads to ${quests(lead.downstream)}`;
}
