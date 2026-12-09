// Price history for the charts on the Items and Profit tabs. Pure functions, so the tests can load this file.
// Data: public/history/<mode>/ (scripts/build_price_history.py, one file per day) and, when it answers, the
// tarkov.dev API (historicalItemPrices, at most 30 days).
import { craftProfit, type Craft, type CraftFile, type CraftItem } from './crafts.ts';

export type HistoryIndex = { ids: string[]; dates: string[] };
export type HistoryDay = { d: string; p: number[] };
export type Point = { t: number; v: number };
export type ApiPoint = { price: number | null; timestamp: string | number };

export const DAY = 86_400_000;
export const WEEK_CHOICES = [1, 2, 4, 8, 12] as const;
export type Weeks = (typeof WEEK_CHOICES)[number];

export const dayStart = (t: number) => Math.floor(t / DAY) * DAY;
export const dateMs = (d: string) => Date.parse(`${d}T00:00:00Z`);

// The day files that fall in the last `weeks` weeks before `now`.
export function datesInRange(index: HistoryIndex, weeks: number, now: number): string[] {
  const from = dayStart(now) - weeks * 7 * DAY;
  return index.dates.filter((d) => dateMs(d) > from);
}

// One item's price on each day we have. Days with no price are left out.
export function ownSeries(index: HistoryIndex, days: HistoryDay[], id: string): Point[] {
  const pos = index.ids.indexOf(id);
  if (pos < 0) return [];
  return days.map((day) => ({ t: dateMs(day.d), v: day.p[pos] ?? 0 })).filter((x) => x.v > 0).sort((a, b) => a.t - b.t);
}

// API points (many a day) as one average a day.
export function dailyFromApi(points: ApiPoint[]): Point[] {
  const by = new Map<number, { sum: number; n: number }>();
  for (const p of points) {
    const t = typeof p.timestamp === 'number' ? p.timestamp : Number(p.timestamp) || Date.parse(p.timestamp);
    if (!p.price || !Number.isFinite(t)) continue;
    const k = dayStart(t);
    const e = by.get(k) ?? { sum: 0, n: 0 };
    e.sum += p.price; e.n += 1; by.set(k, e);
  }
  return [...by.entries()].map(([t, e]) => ({ t, v: Math.round(e.sum / e.n) })).sort((a, b) => a.t - b.t);
}

// Our own daily value wins on a day that both have; the API fills the other days.
export function mergeSeries(own: Point[], api: Point[]): Point[] {
  const have = new Set(own.map((p) => p.t));
  return [...own, ...api.filter((p) => !have.has(p.t))].sort((a, b) => a.t - b.t);
}

export const inWeeks = (s: Point[], weeks: number, now: number) => s.filter((p) => p.t > dayStart(now) - weeks * 7 * DAY);

// Change from the first to the last point, as a share (0.1 = +10%). Null with fewer than 2 points.
export function change(s: Point[]): number | null {
  if (s.length < 2 || !s[0].v) return null;
  return (s[s.length - 1].v - s[0].v) / Math.abs(s[0].v);
}

// A craft on each day: input cost, output value, and profit, with that day's flea averages and today's trader prices.
// A day counts only when every input and the output has a price that day (an item with no flea price uses its
// trader price, which does not change).
export type CraftDay = { t: number; cost: number; value: number; profit: number };
export function craftSeries(craft: Craft, file: CraftFile, priceOn: (id: string) => Map<number, number>, intelLevel = 0): CraftDay[] {
  const ids = [...new Set([...craft.in.filter(([, , tool]) => !tool).map(([id]) => id), craft.out[0]])];
  const maps = new Map(ids.map((id) => [id, priceOn(id)]));
  const flea = (id: string) => { const it = file.items[id]; return Boolean(it && !it[9] && (it[2] || it[3])); };
  const days = [...new Set(ids.flatMap((id) => [...(maps.get(id)?.keys() ?? [])]))].sort((a, b) => a - b);
  const out: CraftDay[] = [];
  for (const t of days) {
    if (ids.some((id) => flea(id) && !maps.get(id)?.has(t))) continue;
    const items: Record<string, CraftItem> = { ...file.items };
    for (const id of ids) {
      const v = maps.get(id)?.get(t);
      if (v && items[id]) { const it = [...items[id]] as CraftItem; it[2] = v; it[3] = v; items[id] = it; }
    }
    const p = craftProfit(craft, { ...file, items }, intelLevel);
    if (p.priced) out.push({ t, cost: p.cost, value: p.value, profit: p.profit });
  }
  return out;
}
