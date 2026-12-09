import type { GameEvent } from '../data/events';
import type { Boss, GameMode, MapVariant } from '../data/mapIntel';

// Boss and event rows, shared by the raid planner's Intel tab and the Intel page.

export type BossSummary = { mob: string; name: string; isBoss: boolean; lo: number; hi: number; groups: number; maxEscorts: number; locations: string[]; triggers: string[] };
export type EventRow = { name: string; text: string; live: boolean };

export const pct = (lo: number, hi: number) => (lo === hi ? `${Math.round(hi * 100)}%` : `${Math.round(lo * 100)}–${Math.round(hi * 100)}%`);

// Bosses, and other spawns with a chance of 20% or more. Same-name spawns (for example many Raider groups) are
// merged into one row with a chance range. Bosses first, then by the highest chance.
export function summarizeBosses(list: Boss[]): BossSummary[] {
  const acc: Record<string, BossSummary> = {};
  for (const b of list.filter((x) => x.isBoss || (x.chance ?? 0) >= 0.2)) {
    const c = b.chance ?? 0;
    const e = (acc[b.name] ??= { mob: b.mob, name: b.name, isBoss: b.isBoss, lo: c, hi: c, groups: 0, maxEscorts: 0, locations: [], triggers: [] });
    e.lo = Math.min(e.lo, c); e.hi = Math.max(e.hi, c); e.groups += 1; e.maxEscorts = Math.max(e.maxEscorts, b.maxEscorts);
    for (const l of b.locations) {
      const t = `${l.name}${l.chance != null && b.locations.length > 1 ? ` ${Math.round(l.chance * 100)}%` : ''}`;
      if (!e.locations.includes(t)) e.locations.push(t);
    }
    if (b.trigger && !e.triggers.includes(b.trigger)) e.triggers.push(b.trigger);
  }
  return Object.values(acc).sort((a, b) => Number(b.isBoss) - Number(a.isBoss) || b.hi - a.hi);
}

// Active bosses: real bosses (not Raiders or Rogues) that can spawn now, highest chance first.
export const activeBosses = (rows: BossSummary[]) => rows.filter((b) => b.isBoss && b.hi > 0).sort((a, b) => b.hi - a.hi);

// The map versions to show: permanent ones (Night Factory, Ground Zero 21+), and event versions (Infected Factory)
// only while a live event names them.
export function shownVersions(versions: MapVariant[], liveHere: GameEvent[]) {
  const liveText = liveHere.flatMap((e) => e.changes.map((c) => c.text)).join(' ').toLowerCase();
  return versions.filter((v) => v.kind === 'permanent' || liveText.includes(v.name.toLowerCase()));
}

// One row per boss, with the maps (and map versions) where it can spawn: chance and locations on each.
export type BossSpawn = { map: string; lo: number; hi: number; locations: string[]; maxEscorts: number; triggers: string[] };
export type BossAcrossMaps = { name: string; hi: number; spawns: BossSpawn[] };
export function bossesAcrossMaps(maps: Array<{ map: string; bosses: Boss[]; versions: MapVariant[] }>, liveEvents: GameEvent[], mode: GameMode): BossAcrossMaps[] {
  const acc: Record<string, BossAcrossMaps> = {};
  const add = (name: string, s: BossSpawn) => {
    const e = (acc[name] ??= { name, hi: 0, spawns: [] });
    e.spawns.push(s); e.hi = Math.max(e.hi, s.hi);
  };
  for (const m of maps) {
    for (const b of activeBosses(summarizeBosses(m.bosses))) add(b.name, { map: m.map, lo: b.lo, hi: b.hi, locations: b.locations, maxEscorts: b.maxEscorts, triggers: b.triggers });
    for (const v of shownVersions(m.versions, liveEvents)) {
      for (const r of (v.bosses[mode] ?? v.bosses.regular ?? []).filter((x) => x.isBoss && x.hi > 0)) add(r.name, { map: v.name, lo: r.lo, hi: r.hi, locations: [], maxEscorts: 0, triggers: [] });
    }
  }
  for (const e of Object.values(acc)) e.spawns.sort((a, b) => b.hi - a.hi || a.map.localeCompare(b.map));
  return Object.values(acc).sort((a, b) => b.hi - a.hi || a.name.localeCompare(b.name));
}

export const liveEventRow = (e: GameEvent): EventRow => ({
  name: `Live event: ${e.name}`,
  text: [e.modes, ...e.changes.filter((c) => c.level === 1).slice(0, 4).map((c) => c.text)].filter(Boolean).join(' '),
  live: true,
});
