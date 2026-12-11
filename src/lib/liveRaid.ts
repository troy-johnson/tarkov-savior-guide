// Live raid state from the Exfil tray app: the record "live-raid" (no mode prefix, one per player). The note is v1
// JSON (see the tray app contract): state, map (game location id or tarkov.dev normalizedName), mode, raid start,
// end, exit, and an optional position from a screenshot file name. No runtime imports except maps.ts, so the tests
// can load it directly.
import { RAID_MAPS, mapFromSlug } from './maps.ts';

export const LIVE_RAID_KEY = 'live-raid';
export type LiveState = 'matching' | 'loading' | 'in_raid' | 'ended';
export type LivePos = { x: number; y: number; z: number; at: string };
export type LiveRaid = {
  state: LiveState;
  // Raw map id from the record, and our map name for it (null when the id is not known).
  rawMap: string;
  map: string | null;
  mode: 'regular' | 'pve' | 'seasonal' | null;
  raidStartedAt: string | null;
  endedAt: string | null;
  exit: string | null;
  pos: LivePos | null;
  updatedAt: string;
};
type Rec = { status?: string; current_note?: string; updated_at?: string } | undefined;

// A record not updated for 3 hours is stale; an ended raid shows for 10 minutes.
export const STALE_MS = 3 * 60 * 60 * 1000;
export const ENDED_SHOW_MS = 10 * 60 * 1000;
const STATES = new Set<LiveState>(['matching', 'loading', 'in_raid', 'ended']);

const time = (v: unknown) => (typeof v === 'string' && !Number.isNaN(Date.parse(v)) ? v : null);
const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null);

// Our map name for a game location id ("bigmap", "factory4_night", "Sandbox_high"), a tarkov.dev normalizedName,
// or one of our own map names or slugs. `ids` is src/data/location-ids.json (lower-case keys).
export function mapForLocation(id: string, ids: Record<string, string>): string | null {
  const k = id.trim().toLowerCase();
  if (!k) return null;
  return ids[k] ?? RAID_MAPS.find((m) => m.toLowerCase() === k) ?? mapFromSlug(k);
}

export function parseLiveRaid(rec: Rec, ids: Record<string, string>): LiveRaid | null {
  if (!rec?.current_note || !time(rec.updated_at)) return null;
  let n: Record<string, unknown>;
  try { n = JSON.parse(rec.current_note); } catch { return null; }
  if (!n || typeof n !== 'object' || n.v !== 1 || !STATES.has(n.state as LiveState)) return null;
  const rawMap = typeof n.map === 'string' ? n.map.slice(0, 60) : '';
  const p = n.pos as Record<string, unknown> | null | undefined;
  const pos = p && num(p.x) !== null && num(p.z) !== null && time(p.at)
    ? { x: p.x as number, y: num(p.y) ?? 0, z: p.z as number, at: p.at as string } : null;
  return {
    // The tray app sets status "done" when the raid is over, whatever the note says.
    state: rec.status === 'done' ? 'ended' : (n.state as LiveState),
    rawMap,
    map: rawMap ? mapForLocation(rawMap, ids) : null,
    mode: n.mode === 'regular' || n.mode === 'pve' || n.mode === 'seasonal' ? n.mode : null,
    raidStartedAt: time(n.raidStartedAt),
    endedAt: time(n.endedAt),
    exit: typeof n.exit === 'string' ? n.exit.slice(0, 40) : null,
    pos,
    updatedAt: rec.updated_at as string,
  };
}

// Show it? Not when the last update is more than 3 hours old, or the raid ended more than 10 minutes ago.
export function liveShown(l: LiveRaid | null, now: number): l is LiveRaid {
  if (!l) return false;
  const updated = Date.parse(l.updatedAt);
  if (now - updated > STALE_MS) return false;
  if (l.state === 'ended') return now - Date.parse(l.endedAt ?? l.updatedAt) <= ENDED_SHOW_MS;
  return true;
}

export const isGoing = (l: LiveRaid | null) => l?.state === 'loading' || l?.state === 'in_raid';

export function agoText(iso: string, now: number) {
  const min = Math.max(0, Math.floor((now - Date.parse(iso)) / 60000));
  if (min < 1) return 'just now';
  if (min < 60) return `${min} min ago`;
  const h = Math.floor(min / 60);
  return `${h} h ${min % 60} min ago`;
}

// "Queuing for Customs", "Loading Woods", "In raid: Woods · 12 min", "Out of Woods · survived". Null when not shown.
export function liveLabel(l: LiveRaid | null, now: number): string | null {
  if (!liveShown(l, now)) return null;
  const map = l.map ?? (l.rawMap || 'a raid');
  if (l.state === 'matching') return `Queuing for ${map}`;
  if (l.state === 'loading') return `Loading ${map}`;
  if (l.state === 'in_raid') {
    const min = l.raidStartedAt ? Math.max(0, Math.floor((now - Date.parse(l.raidStartedAt)) / 60000)) : null;
    return `In raid: ${map}${min === null ? '' : min < 1 ? ' · just started' : ` · ${min} min`}`;
  }
  return `Out of ${map}${l.exit ? ` · ${l.exit.replace(/_/g, ' ')}` : ''}`;
}

// A position to draw on `map`: only while loading or in raid on that map, and only when shown.
export function livePosOn(l: LiveRaid | null, map: string, now: number): LivePos | null {
  return liveShown(l, now) && isGoing(l) && l.map === map ? l.pos : null;
}

// "Follow my raid": the map to switch to, once per raid. `last` is the key of the raid followed last.
// When my record goes to loading or in raid on a known map, the result has `go` (the map) unless `blocked`
// (an open dialog or step sheet; it then waits and switches when the dialog closes) or the screen is on that map.
export function followStep(last: string | null, l: LiveRaid | null, current: string, now: number, blocked = false): { key: string | null; go: string | null } {
  if (!liveShown(l, now) || !isGoing(l) || !l.map) return { key: null, go: null };
  const key = `${l.map}|${l.raidStartedAt ?? ''}`;
  // Loading, then in raid on the same map: one raid, not a new one.
  if (last === key || last === `${l.map}|`) return { key: last, go: null };
  if (blocked) return { key: last, go: null };
  return { key, go: l.map === current ? null : l.map };
}
