import { useId } from 'react';
import { Area, CartesianGrid, ComposedChart, Line, ReferenceDot, ReferenceLine, RechartsThemeProvider, Tooltip, XAxis, YAxis, type RechartsTheme, type TooltipContentProps } from 'recharts';
import { chartRows, dayTicks, marks, niceTicks, shortRub } from '../lib/chart';
import { type ChartLine, day, lineColor, rub } from './PriceChart';

// The Recharts part of PriceChart. Loaded lazily, so Recharts is not in the main bundle.
// Every colour and font is a CSS variable (`--chart-*` in src/design/tokens.css): a theme change edits only CSS.
// Value is a dashed line and cost a dotted line, so the series differ by more than colour.
const v = (name: string) => `var(--chart-${name})`;
const theme: RechartsTheme = {
  graphicalItems: [{ stroke: v('line-1'), fill: v('line-1') }],
  typography: { fontFamily: v('font'), fontSize: v('font-size'), color: v('text') },
  axis: { stroke: v('axis') },
  grid: { stroke: v('grid'), strokeDasharray: '3 3', fill: 'none' },
  reference: { stroke: v('zero'), strokeWidth: 1 },
  cursor: { stroke: v('cursor'), strokeWidth: 1 },
  pageBackground: v('bg'),
  label: { style: { fill: v('text'), fontSize: v('font-size') } },
};
const tick = { fill: v('axis-text'), fontSize: v('font-size'), fontFamily: v('font') };

function Tip({ active, payload, label }: TooltipContentProps) {
  if (!active || !payload?.length || label == null) return null;
  return (
    <div className="pchart__tooltip">
      <div className="pchart__tooltip-date">{day(Number(label))}</div>
      {payload.filter((p) => p.value != null).map((p) => (
        <div key={String(p.dataKey)} className="pchart__tooltip-row"><i style={{ background: p.color }} />{p.name}<b>{rub(Number(p.value))}</b></div>
      ))}
    </div>
  );
}

export default function PriceChartPlot({ lines }: { lines: ChartLine[] }) {
  const gid = `pchart-fill-${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  const rows = chartRows(lines.map((l) => l.points));
  const t0 = rows[0].t, t1 = rows[rows.length - 1].t;
  const vs = lines.flatMap((l) => l.points.map((p) => p.v));
  const below0 = Math.min(...vs) < 0;
  const lo = Math.min(...vs), hi = below0 ? Math.max(0, ...vs) : Math.max(...vs);
  // Room above the high and below the low point, so their labels fit inside the plot.
  const pad = (hi - lo) * 0.1;
  const yt = niceTicks(lo - pad, hi + pad, 4);
  const m = marks(lines[0]?.points ?? []);
  // Labels near the left or right end go beside the dot, so they are not cut off.
  const side = (t: number, up: boolean) => (t - t0 < (t1 - t0) * 0.12 ? 'right' : t1 - t < (t1 - t0) * 0.12 ? 'left' : up ? 'top' : 'bottom');
  const main = lineColor(lines[0]?.cls ?? '');
  return (
    <RechartsThemeProvider value={theme}>
      <div className="pchart__plot">
        <ComposedChart responsive style={{ width: '100%', height: '100%' }} data={rows} margin={{ top: 6, right: 16, bottom: 0, left: 0 }}
          accessibilityLayer title={`Price chart, ${rows.length} days`}>
          <defs>
            <linearGradient id={gid} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" style={{ stopColor: main, stopOpacity: v('area-top') }} />
              <stop offset="100%" style={{ stopColor: main, stopOpacity: v('area-bottom') }} />
            </linearGradient>
          </defs>
          <CartesianGrid vertical={false} />
          <XAxis dataKey="t" type="number" scale="time" domain={[t0, t1]} ticks={dayTicks(t0, t1)} tickFormatter={day}
            tick={tick} tickLine={false} minTickGap={12} interval="preserveEnd" padding={{ left: 6, right: 6 }} />
          <YAxis width="auto" tickFormatter={shortRub} tick={tick} tickLine={false} axisLine={false} ticks={yt} domain={[yt[0], yt[yt.length - 1]]} />
          {below0 ? <ReferenceLine y={0} strokeDasharray="4 3" /> : null}
          <Tooltip content={Tip} cursor={{ stroke: v('cursor'), strokeWidth: 1 }} isAnimationActive={false} />
          {lines.map((l, i) => i === 0 ? (
            <Area key={l.label} name={l.label} dataKey={`v${i}`} type="monotone" stroke={main} strokeWidth={2.25} fill={`url(#${gid})`} fillOpacity={1}
              baseValue={below0 ? 0 : 'dataMin'} dot={false} activeDot={{ r: 4, stroke: v('bg'), strokeWidth: 2, fill: main }} connectNulls animationDuration={350} />
          ) : (
            <Line key={l.label} name={l.label} dataKey={`v${i}`} type="monotone" stroke={lineColor(l.cls)} strokeWidth={2} dot={false}
              strokeDasharray={l.cls === 'value' ? '7 4' : l.cls === 'cost' ? '2 3' : undefined}
              activeDot={{ r: 3.5, stroke: v('bg'), strokeWidth: 2, fill: lineColor(l.cls) }} connectNulls animationDuration={350} />
          ))}
          {m && m.hi.t !== m.lo.t ? <>
            <ReferenceDot x={m.hi.t} y={m.hi.v} r={3.5} fill={v('high')} stroke={v('bg')} strokeWidth={1.5}
              label={{ value: `High ${shortRub(m.hi.v)}`, position: side(m.hi.t, true), fill: v('high'), fontSize: v('font-size') }} />
            <ReferenceDot x={m.lo.t} y={m.lo.v} r={3.5} fill={v('low')} stroke={v('bg')} strokeWidth={1.5}
              label={{ value: `Low ${shortRub(m.lo.v)}`, position: side(m.lo.t, false), fill: v('low'), fontSize: v('font-size') }} />
          </> : null}
          {m ? <ReferenceDot x={m.last.t} y={m.last.v} r={5} fill={v('bg')} stroke={main} strokeWidth={2.5} /> : null}
        </ComposedChart>
      </div>
    </RechartsThemeProvider>
  );
}
