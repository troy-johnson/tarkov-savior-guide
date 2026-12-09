import { useEffect, useMemo, useState } from 'react';
import { HIDEOUT_KEY, parseHideout } from '../lib/hideout';
import { dontSellList, filterDontSell, type DontSellRow, type ItemsIndex } from '../lib/items';
import type { Player } from '../lib/squad';
import { taskKey } from '../lib/traderTasks';
import type { StepProgressRecord } from '../types';
import { Chip } from './ui';

let indexCache: ItemsIndex | null = null;
function useItemsIndex(load: boolean) {
  const [index, setIndex] = useState<ItemsIndex | null>(indexCache);
  useEffect(() => {
    if (load && !indexCache) import('../data/items-index.json').then((m) => { indexCache = m.default as unknown as ItemsIndex; setIndex(indexCache); }).catch(() => undefined);
  }, [load]);
  return index;
}

const SHOW = 12;
const OPEN_KEY = 'tarkov-savior-guide-raid-dontsell';

// One entry per quest or station level, with the initials of who needs it when the squad has more than one player.
function Needs({ row, multi }: { row: DontSellRow; multi: boolean }) {
  const groups = new Map<string, { name: string; count: number; soon: boolean; who: string[] }>();
  for (const n of row.needs) {
    const key = `${n.task ?? n.station}:${n.level ?? ''}:${n.count}`;
    const g = groups.get(key) ?? { name: n.name, count: n.count, soon: false, who: [] };
    g.soon ||= n.soon;
    g.who.push(n.who);
    groups.set(key, g);
  }
  return (
    <>
      {[...groups.values()].sort((a, b) => Number(b.soon) - Number(a.soon)).map((g, i) => (
        <span key={i} className={g.soon ? 'dsoon' : undefined} title={g.who.join(', ')}>
          {i ? ' · ' : ''}{g.name}{g.count > 1 ? ` ×${g.count}` : ''}{multi ? <span className="dwho"> {g.who.map((w) => w.slice(0, 1).toUpperCase()).join('+')}</span> : null}
        </span>
      ))}
    </>
  );
}

// Found-in-raid items that the squad's open trader quests and unbuilt hideout levels still need, for the raid screen.
// Progress comes in with plain keys for the current game mode, so the list follows the header switch.
export function DontSell({ players, me, progressByPlayer }: { players: Player[]; me: string; progressByPlayer: Record<string, Record<string, StepProgressRecord>> }) {
  const [open, setOpenState] = useState(() => window.localStorage.getItem(OPEN_KEY) === '1');
  const setOpen = (o: boolean) => { window.localStorage.setItem(OPEN_KEY, o ? '1' : '0'); setOpenState(o); };
  const [query, setQuery] = useState('');
  const [all, setAll] = useState(false);
  const index = useItemsIndex(true);
  const multi = players.length > 1;
  const rows = useMemo(() => (index ? dontSellList(index, (players.length ? players : [{ id: me, name: 'Me' }]).map((p) => {
    const prog = progressByPlayer[p.id] ?? {};
    const hideout = parseHideout(prog[HIDEOUT_KEY]?.current_note);
    return { name: p.name, taskDone: (t: string) => prog[taskKey(t)]?.status === 'done', taskActive: (t: string) => prog[taskKey(t)]?.status === 'in_progress', level: (s: string) => hideout[s] ?? 0 };
  })) : []), [index, players, me, progressByPlayer]);
  const shown = filterDontSell(rows, query);
  return (
    <section>
      <button type="button" className="raidlist__fold" aria-expanded={open} onClick={() => setOpen(!open)}>Don't sell (found in raid) {index ? <Chip>{rows.length}</Chip> : null} {open ? '▴' : '▾'}</button>
      {open ? (
        <div className="dsell">
          {rows.length > SHOW ? <input className="field dsell__search" type="search" placeholder="Filter: item, quest, or station" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Filter the Don't sell list" /> : null}
          {!index ? <p className="small muted">Loading items…</p> : null}
          {index && !rows.length ? <p className="small muted">No open quest or hideout level needs a found-in-raid item.</p> : null}
          {(all || query ? shown : shown.slice(0, SHOW)).map((r) => (
            <div key={r.id} className={`dsrow${r.soon ? ' soon' : ''}`}>
              <img className="dsrow__img" src={`https://assets.tarkov.dev/${r.id}-icon.webp`} alt="" loading="lazy" onError={(e) => { (e.target as HTMLImageElement).style.visibility = 'hidden'; }} />
              <div className="dsrow__main">
                <div className="t"><b>{r.total}×</b> {r.name}</div>
                <div className="s"><Needs row={r} multi={multi} /></div>
              </div>
            </div>
          ))}
          {query && !shown.length && rows.length ? <p className="small muted">Nothing matches “{query}”.</p> : null}
          {!query && shown.length > SHOW ? <button type="button" className="linkish small" onClick={() => setAll(!all)}>{all ? 'Show fewer' : `Show all ${shown.length}`}</button> : null}
          {rows.length ? <p className="small muted">Bold: needed soon (an active quest or the next station level). Letters: who needs it. <a href="#/items">Items tab</a> for prices.</p> : null}
        </div>
      ) : null}
    </section>
  );
}
