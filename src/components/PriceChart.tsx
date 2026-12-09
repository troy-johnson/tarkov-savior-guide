import { useState } from 'react';
import { WEEK_CHOICES, change, type Point, type Weeks } from '../lib/priceHistory';

// A small line chart of daily prices, with chips for the number of weeks. No chart library.
export type ChartLine = { label: string; cls: string; points: Point[] };

const WEEKS_KEY = 'tarkov-savior-guide-chart-weeks';
export function useChartWeeks(): [Weeks, (w: Weeks) => void] {
  const saved = Number(window.localStorage.getItem(WEEKS_KEY));
  const [weeks, setW] = useState<Weeks>((WEEK_CHOICES as readonly number[]).includes(saved) ? (saved as Weeks) : 4);
  return [weeks, (w) => { window.localStorage.setItem(WEEKS_KEY, String(w)); setW(w); }];
}

const W = 600, H = 170, L = 64, R = 12, T = 10, B = 24;
const rub = (n: number) => `${Math.round(n).toLocaleString()} ₽`;
const day = (t: number) => new Date(t).toLocaleDateString(undefined, { month: 'short', day: 'numeric', timeZone: 'UTC' });

export function PriceChart({ lines, weeks, setWeeks, loading, note }: { lines: ChartLine[]; weeks: Weeks; setWeeks: (w: Weeks) => void; loading?: boolean; note?: string }) {
  const [hover, setHover] = useState<number | null>(null);
  const all = lines.flatMap((l) => l.points);
  const ts = [...new Set(all.map((p) => p.t))].sort((a, b) => a - b);
  const vs = all.map((p) => p.v);
  let lo = vs.length ? Math.min(...vs) : 0, hi = vs.length ? Math.max(...vs) : 1;
  const pad = (hi - lo) * 0.08 || Math.abs(hi) * 0.1 || 1;
  lo -= pad; hi += pad;
  const t0 = ts[0] ?? 0, t1 = ts[ts.length - 1] ?? 1;
  const x = (t: number) => L + (t1 === t0 ? (W - L - R) / 2 : ((t - t0) / (t1 - t0)) * (W - L - R));
  const y = (v: number) => T + (1 - (v - lo) / (hi - lo)) * (H - T - B);
  const at = hover != null ? ts[hover] : null;
  const onMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!ts.length) return;
    const r = e.currentTarget.getBoundingClientRect();
    const px = ((e.clientX - r.left) / r.width) * W;
    let best = 0;
    ts.forEach((t, i) => { if (Math.abs(x(t) - px) < Math.abs(x(ts[best]) - px)) best = i; });
    setHover(best);
  };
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
      {ts.length ? (
        <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Price chart, ${ts.length} days`} onPointerMove={onMove} onPointerLeave={() => setHover(null)}>
          {[lo, (lo + hi) / 2, hi].map((v) => (
            <g key={v}><line x1={L} x2={W - R} y1={y(v)} y2={y(v)} className="pchart__grid" /><text x={L - 6} y={y(v) + 4} textAnchor="end" className="pchart__axis">{rub(v)}</text></g>
          ))}
          {lo < 0 && hi > 0 ? <line x1={L} x2={W - R} y1={y(0)} y2={y(0)} className="pchart__zero" /> : null}
          <text x={L} y={H - 6} className="pchart__axis">{day(t0)}</text>
          {t1 !== t0 ? <text x={W - R} y={H - 6} textAnchor="end" className="pchart__axis">{day(t1)}</text> : null}
          {lines.map((l) => (
            <g key={l.label} className={`pchart__line ${l.cls}`}>
              {l.points.length > 1 ? <polyline points={l.points.map((p) => `${x(p.t)},${y(p.v)}`).join(' ')} /> : null}
              {l.points.map((p) => <circle key={p.t} cx={x(p.t)} cy={y(p.v)} r={l.points.length > 40 ? 1.5 : 3} />)}
            </g>
          ))}
          {at != null ? <line x1={x(at)} x2={x(at)} y1={T} y2={H - B} className="pchart__cursor" /> : null}
        </svg>
      ) : <p className="small muted">{loading ? 'Loading the price history…' : 'No price history for this range yet.'}</p>}
      {at != null ? (
        <div className="pchart__tip small">{day(at)}: {lines.map((l) => { const p = l.points.find((q) => q.t === at); return p ? `${l.label} ${rub(p.v)}` : null; }).filter(Boolean).join(' · ')}</div>
      ) : null}
      {note ? <p className="small muted">{note}</p> : null}
    </div>
  );
}
