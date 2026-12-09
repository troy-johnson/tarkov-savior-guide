import { useEffect, useState } from 'react';

// Barters and crafts for an item (src/data/item-sources.json, built by scripts/build_sources.py). Loaded on first use.
type Cost = { id: string; name: string; count: number; tool?: boolean };
type Source =
  | { kind: 'barter'; trader: string; level: number; gives: number; cost: Cost[]; quest?: string }
  | { kind: 'craft'; station: string; level: number; hours: number; gives: number; cost: Cost[]; quest?: string };
type SourcesFile = { built_at: string; items: Record<string, Source[]> };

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

const costText = (cost: Cost[]) => cost.map((c) => `${c.count > 1 ? `${c.count.toLocaleString()}× ` : ''}${c.name}${c.tool ? ' (tool, kept)' : ''}`).join(' + ');

export function HowToGet({ ids }: { ids: string[] }) {
  const data = useSources();
  const [open, setOpen] = useState(false);
  const rows = ids.flatMap((id) => data?.items[id] ?? []);
  if (!rows.length) return null;
  const barters = rows.filter((r) => r.kind === 'barter').length;
  const crafts = rows.length - barters;
  return (
    <span className="howto">
      <button type="button" className="howto__btn" aria-expanded={open} onClick={(e) => { e.stopPropagation(); setOpen((o) => !o); }}>
        How to get: {[barters ? `${barters} barter${barters === 1 ? '' : 's'}` : null, crafts ? `${crafts} craft${crafts === 1 ? '' : 's'}` : null].filter(Boolean).join(', ')} {open ? '▴' : '▾'}
      </button>
      {open ? (
        <ul className="howto__list">
          {rows.map((r, i) => (
            <li key={i}>
              {r.kind === 'barter'
                ? <><b>Barter</b> · {r.trader} LL{r.level}: {costText(r.cost)}{r.gives > 1 ? ` → ${r.gives}` : ''}</>
                : <><b>Craft</b> · {r.station} {r.level} · {r.hours} h: {costText(r.cost)}{r.gives > 1 ? ` → ${r.gives}` : ''}</>}
              {r.quest ? <span className="muted"> · after quest {r.quest}</span> : null}
            </li>
          ))}
        </ul>
      ) : null}
    </span>
  );
}
