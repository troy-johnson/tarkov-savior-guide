// Pure helpers for the price charts (labels, ticks, rows, markers). The tests load this file.
import { DAY, type Point } from './priceHistory.ts';

// Short rouble label for an axis: 950 ₽, 1.2k ₽, 11.5k ₽, 250k ₽, 1.2M ₽, -3.4k ₽.
export function shortRub(n: number): string {
  const a = Math.abs(n), s = n < 0 ? '-' : '';
  const fmt = (x: number, unit: string) => `${s}${x < 100 ? String(Number(x.toFixed(1))) : String(Math.round(x))}${unit} ₽`;
  if (a >= 999_500) return fmt(a / 1e6, 'M');
  if (a >= 999.5) return fmt(a / 1e3, 'k');
  return `${s}${Math.round(a)} ₽`;
}

// Date ticks for the x axis. The last day is always a tick. Ranges longer than two weeks get weekly (or wider) steps.
export function dayTicks(t0: number, t1: number, maxTicks = 8): number[] {
  if (!(t1 > t0)) return [t0];
  const span = Math.round((t1 - t0) / DAY);
  const min = span > 14 ? 7 : 1;
  const step = [1, 2, 7, 14, 28, 56].find((s) => s >= min && Math.floor(span / s) + 1 <= maxTicks) ?? 56;
  const out: number[] = [];
  for (let t = t1; t >= t0; t -= step * DAY) out.unshift(t);
  return out;
}

// Round y ticks from lo to hi (about `count` of them), with steps of 1, 2, 2.5, or 5 times a power of 10.
// The first and last tick are the axis ends, so they are at or outside lo and hi.
export function niceTicks(lo: number, hi: number, count = 5): number[] {
  if (!(hi > lo)) { const d = Math.abs(lo) * 0.1 || 1; lo -= d; hi += d; }
  const raw = (hi - lo) / Math.max(1, count), p = 10 ** Math.floor(Math.log10(raw));
  const step = ([1, 2, 2.5, 5, 10].find((m) => m * p >= raw) ?? 10) * p;
  const out: number[] = [];
  for (let i = Math.floor(lo / step); !out.length || out[out.length - 1] < hi; i++) out.push(i * step);
  return out;
}

// One row per day for the chart, with the value of line i in key `v<i>` (missing on days the line has no point).
export type ChartRow = { t: number } & Record<string, number>;
export function chartRows(lines: Point[][]): ChartRow[] {
  const rows = new Map<number, ChartRow>();
  lines.forEach((pts, i) => pts.forEach((p) => {
    const r = rows.get(p.t) ?? { t: p.t };
    r[`v${i}`] = p.v;
    rows.set(p.t, r);
  }));
  return [...rows.values()].sort((a, b) => a.t - b.t);
}

// The highest, lowest, and latest point of a line. The first of equal values wins. Null for an empty line.
export function marks(pts: Point[]): { hi: Point; lo: Point; last: Point } | null {
  if (!pts.length) return null;
  let hi = pts[0], lo = pts[0];
  for (const p of pts) { if (p.v > hi.v) hi = p; if (p.v < lo.v) lo = p; }
  return { hi, lo, last: pts.reduce((a, b) => (b.t > a.t ? b : a)) };
}
