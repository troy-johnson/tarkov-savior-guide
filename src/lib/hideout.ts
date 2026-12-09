// Hideout tracker: types for src/data/hideout.json (scripts/build_hideout.py) and the rules for what a player can
// build next and what to collect. No runtime imports, so the tests can load it directly.

export type HideoutItem = { id: string; name: string; count: number; fir: boolean; money: boolean };
export type HideoutLevel = {
  level: number;
  time: number;
  items: HideoutItem[];
  stations: Array<{ id: string; level: number }>;
  traders: Array<{ id: string; name: string; level: number }>;
  skills: Array<{ name: string; level: number }>;
  crafts: string[];
};
export type Station = { id: string; name: string; slug: string; levels: HideoutLevel[] };
export type HideoutFile = { built_at: string; attribution: string; stations: Station[] };

// A player's built level per station. Saved as JSON in the note of the progress record "hideout", so it syncs with
// the squad. A station that is not listed is level 0 (not built).
export const HIDEOUT_KEY = 'hideout';
export type HideoutLevels = Record<string, number>;
export function parseHideout(note: string | undefined): HideoutLevels {
  try {
    const v = JSON.parse(note || '{}');
    const out: HideoutLevels = {};
    for (const [k, n] of Object.entries(v ?? {})) if (Number.isInteger(n) && (n as number) >= 0 && (n as number) <= 10) out[k] = n as number;
    return out;
  } catch {
    return {};
  }
}

export const maxLevel = (s: Station) => Math.max(0, ...s.levels.map((l) => l.level));
export const nextLevel = (s: Station, have: HideoutLevels) => s.levels.find((l) => l.level === (have[s.id] ?? 0) + 1) ?? null;

// What stops a player from building a level. Trader loyalty is checked only when the player set it; skills are not
// tracked, so they never block.
export function blockers(level: HideoutLevel, have: HideoutLevels, stationName: (id: string) => string, traderLL: Record<string, number> = {}): string[] {
  const out: string[] = [];
  for (const r of level.stations) if ((have[r.id] ?? 0) < r.level) out.push(`${stationName(r.id)} level ${r.level}`);
  for (const t of level.traders) {
    const ll = traderLL[t.id];
    if (ll != null && ll < t.level) out.push(`${t.name} LL${t.level} (you have LL${ll})`);
  }
  return out;
}

export type ShoppingRow = { id: string; name: string; fir: boolean; money: boolean; count: number; uses: string[] };

// Items still to collect. scope "next": the next level of every station; "all": every level not built yet.
// FIR and non-FIR needs of the same item are separate rows, because only FIR items count for FIR needs.
export function shoppingList(stations: Station[], have: HideoutLevels, scope: 'next' | 'all'): ShoppingRow[] {
  const rows = new Map<string, ShoppingRow>();
  for (const s of stations) {
    const built = have[s.id] ?? 0;
    const levels = s.levels.filter((l) => l.level > built && (scope === 'all' || l.level === built + 1));
    for (const l of levels) {
      for (const it of l.items) {
        const key = `${it.id}:${it.fir}`;
        const r = rows.get(key) ?? { id: it.id, name: it.name, fir: it.fir, money: it.money, count: 0, uses: [] };
        r.count += it.count;
        r.uses.push(`${s.name} ${l.level}`);
        rows.set(key, r);
      }
    }
  }
  return [...rows.values()].sort((a, b) => Number(b.fir) - Number(a.fir) || b.uses.length - a.uses.length || a.name.localeCompare(b.name));
}
