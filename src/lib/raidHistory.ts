import type { LiveRaid } from './liveRaid.ts';

export type RaidEntry = {
  player: string;
  map: string;
  mode: LiveRaid['mode'];
  start: number | null;
  end: number;
  exit: string | null;
};

export function readHistory(raw: string | null): RaidEntry[] {
  try {
    const rows = JSON.parse(raw ?? '[]');
    return Array.isArray(rows) ? rows.filter(r =>
      r && typeof r.player === 'string' && typeof r.map === 'string' &&
      [null, 'regular', 'pve', 'seasonal'].includes(r.mode) &&
      (r.exit === null || typeof r.exit === 'string') && Number.isFinite(r.end) &&
      (r.start === null || (Number.isFinite(r.start) && r.start <= r.end))
    ).slice(0, 100) : [];
  } catch { return []; }
}

// A squad can move to a new ID and keep its player IDs. Player IDs are random, so a raid of one of these
// players in another squad's saved history is this squad's raid.
export function carriedHistory(saved: (string | null)[], playerIds: string[]): RaidEntry[] {
  const rows = new Map<string, RaidEntry>();
  for (const r of saved.flatMap(readHistory)) if (playerIds.includes(r.player)) rows.set(`${r.player}:${r.end}`, r);
  return [...rows.values()].sort((a, b) => b.end - a.end).slice(0, 100);
}

export function recordRaids(previous: RaidEntry[], players: { id: string; live: LiveRaid | null }[]) {
  const rows = [...previous];
  for (const { id, live } of players) {
    // Aborted queues also send an ended record, without a start or outcome.
    if (live?.state !== 'ended' || !live.endedAt || (!live.raidStartedAt && !live.exit)) continue;
    const end = Date.parse(live.endedAt);
    const start = live.raidStartedAt ? Date.parse(live.raidStartedAt) : null;
    if (start !== null && start > end) continue;
    const index = rows.findIndex(r => r.player === id && r.end === end);
    const old = rows[index];
    const row = {
      player: id, map: live.map || live.rawMap || old?.map || 'Unknown map',
      mode: live.mode ?? old?.mode ?? null, start: start ?? old?.start ?? null, end,
      exit: live.exit || old?.exit || null,
    };
    if (index < 0) rows.push(row);
    else rows[index] = row;
  }
  return rows.sort((a, b) => b.end - a.end).slice(0, 100);
}
