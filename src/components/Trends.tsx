import { useMemo, useState } from 'react';
import type { GameMode } from '../data/mapIntel';
import { usePriceHistory, type ItemHistory } from '../hooks/usePriceHistory';
import type { Craft, CraftFile } from '../lib/crafts';
import { craftSeries, inWeeks } from '../lib/priceHistory';
import { PriceChart, useChartWeeks } from './PriceChart';

const note = (h: ItemHistory) =>
  `Flea 24 h average, one point a day. ${h.ownDays} day${h.ownDays === 1 ? '' : 's'} saved by this site${h.since ? ` (it saves one a day since ${h.since})` : ''}${h.apiDays ? `, plus up to ${h.apiDays} days from the tarkov.dev API` : h.loading ? '' : '; the tarkov.dev API did not answer, so older days are missing'}. Prices: tarkov.dev.`;

// Flea price trend of one item. Loads nothing until opened.
export function ItemTrend({ id, mode }: { id: string; mode: GameMode }) {
  const [open, setOpen] = useState(false);
  const [weeks, setWeeks] = useChartWeeks();
  const h = usePriceHistory(mode, [id], weeks, open);
  const points = inWeeks(h.series.get(id) ?? [], weeks, Date.now());
  return (
    <div className="trend">
      <button type="button" className="raidlist__fold" aria-expanded={open} onClick={() => setOpen(!open)}>Price trend {open ? '▴' : '▾'}</button>
      {open ? <PriceChart lines={[{ label: 'Flea average', cls: 'price', points }]} weeks={weeks} setWeeks={setWeeks} loading={h.loading} note={note(h)} /> : null}
    </div>
  );
}

// Profit trend of one craft: input cost, output value, and profit per craft on each day.
export function CraftTrend({ craft, file, mode, intel }: { craft: Craft; file: CraftFile; mode: GameMode; intel: number }) {
  const [weeks, setWeeks] = useChartWeeks();
  const ids = useMemo(() => [...new Set([...craft.in.filter(([, , tool]) => !tool).map(([id]) => id), craft.out[0]])], [craft]);
  const h = usePriceHistory(mode, ids, weeks, true);
  const rows = craftSeries(craft, file, (id) => new Map(inWeeks(h.series.get(id) ?? [], weeks, Date.now()).map((p) => [p.t, p.v])), intel);
  return (
    <PriceChart weeks={weeks} setWeeks={setWeeks} loading={h.loading}
      lines={[
        { label: 'Profit', cls: 'profit', points: rows.map((r) => ({ t: r.t, v: r.profit })) },
        { label: 'Sells for', cls: 'value', points: rows.map((r) => ({ t: r.t, v: r.value })) },
        { label: 'Inputs cost', cls: 'cost', points: rows.map((r) => ({ t: r.t, v: r.cost })) },
      ]}
      note={`${note(h)} A day shows only when every input and the output has a price. Trader prices are today's.`} />
  );
}
