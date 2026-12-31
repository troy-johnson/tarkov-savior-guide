import type { Player } from './squad.ts';
import { evaluateTasks, isStandardTask, playerLevels, taskKey, type TaskState, type TaskStatus, type TraderTask, type TraderTaskFile } from './traderTasks.ts';

type Mark = TaskState & { playerId: string; name: string; isMe: boolean };
export type TaskRow = TraderTask & {
  squad: Mark[];
  focus: Mark;
  isAvailable: boolean;
  isGated: boolean;
  squadOnly: boolean;
  isDone: boolean;
  waitingFor: string[];
};

export function evaluateQuestPlayers(
  data: TraderTaskFile, players: Player[], me: string,
  recordOf: (playerId: string, key: string) => { status: TaskStatus; current_note?: string } | undefined,
) {
  return players.map((player) => {
    const levels = playerLevels((key) => recordOf(player.id, key));
    const states = evaluateTasks(data.tasks, (id) => recordOf(player.id, taskKey(id))?.status ?? 'not_started',
      (id) => data.traders[id]?.name ?? 'Trader', levels);
    return { ...player, isMe: player.id === me, side: levels.side, states };
  });
}

type QuestPlayers = ReturnType<typeof evaluateQuestPlayers>;

export function questRow(task: TraderTask, players: QuestPlayers, playerId: string): TaskRow {
  const squad = players.map(({ id, name, isMe, states }) => ({
    ...states.get(task.id)!, playerId: id, name, isMe,
  }));
  const focus = squad.find((mark) => mark.playerId === playerId) ?? squad[0];
  return {
    ...task, squad, focus,
    isAvailable: focus.isAvailable, isGated: focus.isGated, isDone: focus.isDone,
    squadOnly: !focus.isAvailable && squad.some((mark) => mark.isAvailable),
    waitingFor: focus.waitingFor,
  };
}

export function compareSquadQuests(tasks: TraderTask[], players: QuestPlayers, showExtra: boolean) {
  const done = new Set(tasks.filter((task) => players.some((p) => p.states.get(task.id)?.isDone)).map((task) => task.id));
  return players.map((player) => {
    const missing = tasks.filter((task) => done.has(task.id) && !player.states.get(task.id)?.isDone
      && (!player.side || !task.faction || player.side === task.faction));
    const quests = showExtra ? missing : missing.filter(isStandardTask);
    return { id: player.id, name: player.name, isMe: player.isMe, quests, hiddenExtra: quests.length < missing.length };
  });
}

export function catchupSections(rows: TaskRow[], tasks: TraderTask[]) {
  const byXp = (a: TaskRow, b: TaskRow) => b.xp - a.xp || a.name.localeCompare(b.name);
  const ready = rows.filter((r) => r.isAvailable).sort((a, b) =>
    Number(b.focus.status === 'in_progress') - Number(a.focus.status === 'in_progress') || byXp(a, b));
  const gated = rows.filter((r) => r.isGated).sort(byXp);
  const failed = rows.filter((r) => r.focus.isFailed).sort(byXp);
  const lockedById = new Map(rows.filter((r) => !r.isAvailable && !r.isGated && !r.focus.isFailed)
    .sort((a, b) => a.minLevel - b.minLevel || a.name.localeCompare(b.name)).map((row) => [row.id, row]));
  const byId = new Map(tasks.map((task) => [task.id, task]));
  const visited = new Set<string>();
  const locked: TaskRow[] = [];
  // Visit earlier quests even if a filter hides a link in the chain.
  const visit = (id: string) => {
    if (visited.has(id)) return;
    visited.add(id);
    for (const req of byId.get(id)?.requires ?? []) visit(req.task);
    const row = lockedById.get(id);
    if (row) locked.push(row);
  };
  for (const id of lockedById.keys()) visit(id);

  return { ready, gated, locked, failed };
}
