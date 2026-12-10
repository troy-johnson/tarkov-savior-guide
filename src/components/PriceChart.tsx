import { lazy, Suspense, useState } from 'react';
import { WEEK_CHOICES, change, type Point, type Weeks } from '../lib/priceHistory';

// A line chart of daily prices, with chips for the number of weeks. The plot uses Recharts, loaded only when a chart opens.
export type ChartLine = { label: string; cls: string; points: Point[] };

const Plot = lazy(() => import('./PriceChartPlot'));

const WEEKS_KEY = 'tarkov-savior-guide-chart-weeks';
export function useChartWeeks(): [Weeks, (w: Weeks) => void] {
  const saved = Number(window.localStorage.getItem(WEEKS_KEY));
  const [weeks, setW] = useState<Weeks>((WEEK_CHOICES as readonly number[]).includes(saved) ? (saved as Weeks) : 4);
  return [weeks, (w) => { window.localStorage.setItem(WEEKS_KEY, String(w)); setW(w); }];
}

export const rub = (n: number) => `${Math.round(n).toLocaleString()} ₽`;
export const day = (t: number) => new Date(t).toLocaleDateString(undefined, { month: 'short', day: 'numeric', timeZone: 'UTC' });
// The CSS variable that colours a line of class `cls` (the legend uses the same variable in styles.css).
export const lineColor = (cls: string) => `var(--chart-${cls === 'value' ? 'line-2' : cls === 'cost' ? 'line-3' : 'line-1'})`;

export function PriceChart({ lines, weeks, setWeeks, loading, note }: { lines: ChartLine[]; weeks: Weeks; setWeeks: (w: Weeks) => void; loading?: boolean; note?: string }) {
  const ts = [...new Set(lines.flatMap((l) => l.points.map((p) => p.t)))];
  return (
    <div className="pchart">
      <div className="pchart__head">
        <span className="bringfilter" role="radiogroup" aria-label="Weeks to show">
          {WEEK_CHOICES.map((w) => (
            <button key={w} type="button" role="radio" aria-checked={weeks === w} className={`lootchip${weeks === w ? ' on' : ''}`} onClick={() => setWeeks(w)}>{w} wk</button>
          ))}
        </span>
        <span className="pchart__legend">
          {lines.map((l) => {
            const c = change(l.points);
            return <span key={l.label} className={`pchart__key ${l.cls}`}><i />{l.label}{c != null ? <b className={c >= 0 ? 'up' : 'down'}> {c >= 0 ? '+' : ''}{Math.round(c * 100)}%</b> : null}</span>;
          })}
        </span>
      </div>
      {ts.length > 1 ? (
        <Suspense fallback={<div className="pchart__plot pchart__plot--wait small muted">Loading the chart…</div>}><Plot lines={lines} /></Suspense>
      ) : ts.length === 1 ? (
        <p className="pchart__one small">
          <span className="pchart__dot" aria-hidden="true" />
          Only one day so far ({day(ts[0])}): {lines.filter((l) => l.points.length).map((l) => `${l.label} ${rub(l.points[0].v)}`).join(' · ')}. The line starts on the second day.
        </p>
      ) : <p className="small muted">{loading ? 'Loading the price history…' : 'No price history for this range yet.'}</p>}
      {note ? <p className="small muted">{note}</p> : null}
    </div>
  );
}
