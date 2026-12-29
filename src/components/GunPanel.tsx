import { useDeferredValue, useEffect, useRef, useState, type ReactNode } from 'react';
import { ItemArt } from './GameImage';

// The list beside the workbench: parts for a slot, sights, or ammo. Search, sort, and one row for each choice.
export const signed = (n: number, digits = 0) => { const v = Number(n.toFixed(digits)); return v === 0 ? '±0' : `${v > 0 ? '+' : '−'}${Math.abs(v).toLocaleString('en-US')}`; };
export function Change({ value, lowIsGood, digits, unit = '' }: { value: number; lowIsGood?: boolean; digits?: number; unit?: string }) {
  const zero = Math.abs(value) < (digits ? 0.05 : 0.5);
  return <span className={zero ? 'muted' : value < 0 === Boolean(lowIsGood) ? 'gain' : 'loss'}>{signed(value, digits)}{unit}</span>;
}

export type PanelRow = {
  id: string; name: string; text: string; mine: boolean; from: string; on?: boolean;
  blocked?: string; notes?: string[]; info?: string; nums: ReactNode;
  // The value for each sort order, lowest first.
  sort: Record<string, number>;
};

export function GunPanel({ title, what, sorts, rows, head, onPick, onClose }: {
  title: string; what: string; sorts: ReadonlyArray<readonly [string, string]>; rows: PanelRow[]; head?: ReactNode; onPick: (id: string) => void; onClose: () => void;
}) {
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState(sorts[0][0]);
  const q = useDeferredValue(query.trim().toLowerCase());
  const top = useRef<HTMLHeadingElement>(null);
  useEffect(() => { top.current?.focus({ preventScroll: true }); }, [title]);
  const rest = sorts.map(([k]) => k).filter((k) => k !== sort);
  const shown = rows.filter((r) => !q || r.text.includes(q)).sort((x, y) => Number(Boolean(x.blocked)) - Number(Boolean(y.blocked))
    || [sort, ...rest].reduce((d, k) => d || x.sort[k] - y.sort[k], 0) || x.name.localeCompare(y.name));
  const list = (label: string, some: PanelRow[]) => (some.length ? (
    <>
      <h4 className="label">{label} · {some.length}</h4>
      <ul>
        {some.map((r) => (
          <li key={r.id}>
            <button type="button" className={`bench__row${r.mine ? '' : ' locked'}${r.on ? ' on' : ''}`} aria-pressed={r.on} disabled={Boolean(r.blocked)} onClick={() => onPick(r.id)}>
              <ItemArt id={r.id} name={r.name} slot="row" />
              <span className="bench__info">
                <b>{r.name}</b>
                {r.info ? <span className="small">{r.info}</span> : null}
                <span className="small muted">{r.mine ? r.from : `Locked: ${r.from}`}</span>
                {r.blocked ? <span className="small loss">{r.blocked}</span> : null}
                {r.notes?.map((n) => <span key={n} className="small bench__off">{n}</span>)}
              </span>
              {r.blocked ? null : <span className="bench__nums">{r.nums}</span>}
            </button>
          </li>
        ))}
      </ul>
    </>
  ) : null);
  return (
    <section className="bench__list" aria-label={title} onKeyDown={(e) => { if (e.key === 'Escape') onClose(); }}>
      <div className="bench__listhead">
        <div className="sectionhead"><h3 className="h3" tabIndex={-1} ref={top}>{title}</h3><button type="button" className="btn" onClick={onClose}>Close</button></div>
        {head}
        <input className="field" type="search" aria-label={`Find ${what}`} placeholder={`Find ${what}`} value={query} onChange={(e) => setQuery(e.target.value)} />
        <span className="bringfilter" role="radiogroup" aria-label="Sort by">
          {sorts.map(([k, t]) => <button key={k} type="button" role="radio" aria-checked={sort === k} className={`lootchip${sort === k ? ' on' : ''}`} onClick={() => setSort(k)}>{t}</button>)}
        </span>
      </div>
      <div className="bench__scroll">
        {list('You can buy', shown.filter((r) => r.mine))}
        {list('Locked', shown.filter((r) => !r.mine))}
        {shown.length ? null : <p className="muted">{q ? 'Nothing matches.' : 'Nothing else fits here.'}</p>}
      </div>
    </section>
  );
}
