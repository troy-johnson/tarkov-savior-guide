import raw from '../data/quest-game-ids.json' with { type: 'json' };

// Game IDs of hand-kept quests. The game logs name a quest only by its game ID, so the tray app and log import can
// check off a hand-kept quest only when its game ID is in this file. The tray app reads the same file ("go generate").
// Read on 28 December 2026 from https://tarkov.aquapado.com/guide/en/quests/peacekeeper/ (attribute data-q).
const gameIds = new Map(raw.tasks.map((t) => [t.was, t.id]));

// The game ID of a hand-kept quest, or our own ID when nobody has published the game ID.
export const questId = (ours: string) => gameIds.get(ours) ?? ours;

// One player's records (plain keys), with progress saved under our old ID moved to the game ID. A record that is
// already saved under the game ID wins.
export function withGameIds<T extends { step_id: string }>(records: Record<string, T>): Record<string, T> {
  const out = { ...records };
  for (const [was, id] of gameIds) {
    const [from, to] = [`task-${was}`, `task-${id}`];
    if (!out[from]) continue;
    out[to] ??= { ...out[from], step_id: to };
    delete out[from];
  }
  return out;
}
