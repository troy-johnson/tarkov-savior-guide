import { useEffect, useState } from 'react';
import type { GameMode } from '../data/mapIntel';
import { useCraftData } from '../hooks/useCraftData';
import { blockers, buyPrice, inputCost, rub, type Maker, type Source, type SourceCost } from '../lib/crafts';

// Barters and crafts for an item (src/data/item-sources.json, built by scripts/build_sources.py). Loaded on first use.
// With `mode`, it also shows the input cost against the buy price (crafts-<mode>.json). With `squad`, it shows who
// can do each barter or craft now.
type SourcesFile = { built_at: string; items: Record<string, Source[]> };
export type HowToGetPlayer = { id: string; name: string; isMe: boolean; maker: Maker };

let cache: SourcesFile | null = null;
let loading: Promise<SourcesFile> | null = null;
function useSources() {
  const [data, setData] = useState<SourcesFile | null>(cache);
  useEffect(() => {
    if (cache) return;
    loading ??= import('../data/item-sources.json').then((m) => (cache = m.default as unknown as SourcesFile));
    let live = true;
    void loading.then((d) => live && setData(d)).catch(() => undefined);
    return () => { live = false; };
  }, []);
  return data;
}

const costText = (cost: SourceCost[]) => cost.map((c) => `${c.count > 1 ? `${c.count.toLocaleString()}× ` : ''}${c.name}${c.tool ? ' (tool, kept)' : ''}`).join(' + ');

function PriceNote({ id, r, mode }: { id: string; r: Source; mode: GameMode }) {
  const { data } = useCraftData(mode);
  if (!data) return null;
  const { cost, missing } = inputCost(r.cost, data);
  const buy = buyPrice(data.items[id], data.traders);
  if (missing.length && !buy.price) return null;
  const each = Math.round(cost / Math.max(1, r.gives));
  const cheaper = !missing.length && buy.price > 0 && each < buy.price;
  return (
    <span className="howto__price">
      {' · '}{missing.length ? 'inputs: some have no price' : <>inputs ≈ <b className={cheaper ? 'cheaper' : undefined}>{rub(each)}</b>{r.gives > 1 ? ' each' : ''}</>}
      {buy.price ? <> vs buy {rub(buy.price)} ({buy.where})</> : <> · no buy price</>}
    </span>
  );
}

function Who({ r, squad }: { r: Source; squad: HowToGetPlayer[] }) {
  return (
    <span className="howto__who">
      {squad.map((p) => {
        const b = blockers(r, p.maker);
        return (
          <span key={p.id} className={`howto__p ${b.ok ? 'ok' : b.unknown ? 'unk' : 'no'}`}>
            {squad.length > 1 ? p.name : 'You'}{b.ok ? ': can do now' : b.unknown ? `: ${r.kind === 'barter' ? r.trader : 'trader'} loyalty level not set` : `: needs ${b.why.join(', ')}`}
          </span>
        );
      })}
    </span>
  );
}

export function HowToGet({ ids, mode, squad }: { ids: string[]; mode?: GameMode; squad?: HowToGetPlayer[] }) {
  const data = useSources();
  const [open, setOpen] = useState(false);
  const rows = ids.flatMap((id) => (data?.items[id] ?? []).map((r) => ({ id, r })));
  if (!rows.length) return null;
  const barters = rows.filter(({ r }) => r.kind === 'barter').length;
  const crafts = rows.length - barters;
  const anyNow = squad?.length ? rows.some(({ r }) => squad.some((p) => blockers(r, p.maker).ok)) : false;
  return (
    <span className="howto">
      <button type="button" className="howto__btn" aria-expanded={open} onClick={(e) => { e.stopPropagation(); setOpen((o) => !o); }}>
        How to get: {[barters ? `${barters} barter${barters === 1 ? '' : 's'}` : null, crafts ? `${crafts} craft${crafts === 1 ? '' : 's'}` : null].filter(Boolean).join(', ')}
        {anyNow ? ' · some can be done now' : ''} {open ? '▴' : '▾'}
      </button>
      {open ? (
        <ul className="howto__list">
          {rows.map(({ id, r }, i) => (
            <li key={i}>
              {r.kind === 'barter'
                ? <><b>Barter</b> · {r.trader} LL{r.level}: {costText(r.cost)}{r.gives > 1 ? ` → ${r.gives}` : ''}</>
                : <><b>Craft</b> · {r.station} {r.level} · {r.hours} h: {costText(r.cost)}{r.gives > 1 ? ` → ${r.gives}` : ''}</>}
              {r.quest ? <span className="muted"> · after quest {r.quest}</span> : null}
              {mode ? <PriceNote id={id} r={r} mode={mode} /> : null}
              {squad?.length ? <Who r={r} squad={squad} /> : null}
            </li>
          ))}
        </ul>
      ) : null}
    </span>
  );
}
