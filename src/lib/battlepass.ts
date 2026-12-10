// BattlePass documents: types for src/data/battlepass.json (scripts/build_battlepass.py), the pins of one map, and the
// daily document counter. No runtime imports except playMode, so the tests can load it directly.
import { rawKey } from './playMode.ts';

export type DocType = { id: string; name: string; short: string; maps: string[]; pins: number };
export type DocPin = { t: number; x: number; z: number; floor: number };
export type BattlepassFile = {
  built_at: string; source: string; source_generated: string | null; season: string; license: string; attribution: string;
  caveats: string[]; types: DocType[]; maps: Record<string, DocPin[]>; pins: number;
};
export type MapDoc = DocPin & { type: DocType };

// The pins on one map, each with its document type. Pins with an unknown type are dropped.
export function docsOnMap(data: BattlepassFile | null, map: string): MapDoc[] {
  if (!data) return [];
  return (data.maps[map] ?? []).flatMap((p) => (data.types[p.t] ? [{ ...p, type: data.types[p.t] }] : []));
}

// The document types on one map, with the number of pins of each, most pins first.
export function typesOnMap(docs: readonly MapDoc[]): Array<{ type: DocType; t: number; count: number }> {
  const by = new Map<string, { type: DocType; t: number; count: number }>();
  for (const d of docs) {
    const e = by.get(d.type.id) ?? { type: d.type, t: d.t, count: 0 };
    e.count++;
    by.set(d.type.id, e);
  }
  return [...by.values()].sort((a, b) => b.count - a.count || a.type.short.localeCompare(b.type.short));
}

// Icebreaker has no pins in the szepiz file. The wiki BattlePass page (Season 1) lists these types there.
export const ICEBREAKER_TYPES = ['Medical documents', 'PMC personnel files', 'Test documentation'];

// Daily limit on documents carried out of raids, per game mode. Source: BSG's post of 13 August 2026 (Season 1),
// as reported by several guides: Seasonal 30, PvP 20, PvE 15. The count is shared across modes. The EFT Wiki
// (BattlePass page, edited 2026-12-07) says 40 / 25 / 15. Season 2 values are not published.
export const DAILY_CAP = { seasonal: 30, regular: 20, pve: 15 } as const;
export const WIKI_DAILY_CAP = { seasonal: 40, regular: 25, pve: 15 } as const;

// ASSUMPTION: BSG has published no reset time. BSG says the count starts when the first document is taken out of a
// raid; players report that the limit resets 24 hours after that, not at a fixed time of day. The counter follows
// that rule: a window opens with the first document and closes RESET_MS later.
export const RESET_MS = 24 * 60 * 60 * 1000;

// Each player's counter is saved as JSON ({ start, count }) in the note of the Seasonal record "battlepass-docs",
// so it syncs with the squad. The raw key is "seasonal--battlepass-docs" in every game mode.
export const DOCS_KEY = 'battlepass-docs';
export const DOCS_RAW_KEY = rawKey('seasonal', DOCS_KEY);

export type DocCounter = { start: string | null; count: number };
export const EMPTY_COUNTER: DocCounter = { start: null, count: 0 };

export function parseCounter(note: string | undefined): DocCounter {
  try {
    const v = JSON.parse(note || 'null') as Partial<DocCounter> | null;
    if (!v || typeof v !== 'object') return EMPTY_COUNTER;
    const start = typeof v.start === 'string' && !Number.isNaN(Date.parse(v.start)) ? v.start : null;
    const count = typeof v.count === 'number' && Number.isFinite(v.count) ? Math.max(0, Math.floor(v.count)) : 0;
    return start && count > 0 ? { start, count } : EMPTY_COUNTER;
  } catch {
    return EMPTY_COUNTER;
  }
}

export type CounterState = { count: number; cap: number; left: number; full: boolean; resetsAt: Date | null };

// The counter as it is at `now`: an expired window counts 0.
export function counterAt(c: DocCounter, now: Date, cap: number = DAILY_CAP.seasonal): CounterState {
  const startMs = c.start ? Date.parse(c.start) : NaN;
  const live = c.count > 0 && Number.isFinite(startMs) && now.getTime() < startMs + RESET_MS;
  const count = live ? c.count : 0;
  return { count, cap, left: Math.max(0, cap - count), full: count >= cap, resetsAt: live ? new Date(startMs + RESET_MS) : null };
}

// Adds `delta` documents (negative to undo). The first document after a reset opens a new window at `now`.
// The count stays between 0 and `cap`; going back to 0 clears the window.
export function addDocs(c: DocCounter, delta: number, now: Date, cap: number = DAILY_CAP.seasonal): DocCounter {
  const cur = counterAt(c, now, cap);
  const count = Math.max(0, Math.min(cap, cur.count + Math.trunc(delta)));
  if (count === 0) return EMPTY_COUNTER;
  return { start: cur.resetsAt ? c.start : now.toISOString(), count };
}

// "5 h 20 min" until the reset.
export function untilText(to: Date, now: Date): string {
  const min = Math.max(0, Math.ceil((to.getTime() - now.getTime()) / 60000));
  const h = Math.floor(min / 60);
  return h ? `${h} h ${min % 60} min` : `${min} min`;
}
