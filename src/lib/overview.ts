import { isStandardTask, type TaskStatus, type TraderTask } from './traderTasks.ts';

export type ProgressCount = { done: number; total: number };
export type QuestCount = ProgressCount & { active: number; failed: number };
export const emptyQuestCount = (): QuestCount => ({ done: 0, total: 0, active: 0, failed: 0 });

export function countTraderQuests(tasks: readonly TraderTask[], side: TraderTask['faction'], statusOf: (id: string) => TaskStatus) {
  const total = emptyQuestCount();
  const byTrader = new Map<string, QuestCount>();
  for (const task of tasks) {
    if (!isStandardTask(task)) continue;
    const status = statusOf(task.id);
    if (task.faction && (side ? task.faction !== side : status !== 'done')) continue;
    const trader = byTrader.get(task.trader) ?? emptyQuestCount();
    byTrader.set(task.trader, trader);
    for (const count of [total, trader]) {
      count.total += 1;
      if (status === 'done') count.done += 1;
      if (status === 'in_progress') count.active += 1;
      if (status === 'blocked') count.failed += 1;
    }
  }
  return { total, byTrader };
}

export function progressPercent({ done, total }: ProgressCount): number {
  return total > 0 ? Math.min(100, 100 * done / total) : 0;
}

export function progressLabel(count: ProgressCount): string {
  const value = progressPercent(count);
  return value > 0 && value < 1 ? '<1%' : `${Math.floor(value)}%`;
}
