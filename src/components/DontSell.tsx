import { useEffect, useMemo, useState } from 'react';
import { ItemArt } from './GameImage';
import { HIDEOUT_KEY, parseHideout } from '../lib/hideout';
import type { GameMode } from '../data/mapIntel';
import { wishes } from '../lib/wishlist';
import { dontSellList, filterDontSell, notNeeded, type DontSellRow, type ItemsIndex } from '../lib/items';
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
const MAX_FOUND = 30;
const OPEN_KEY = 'tarkov-savior-guide-raid-dontsell';

// One entry per quest or station level, with the initials of who needs it when the squad has more than one player.
function Needs({ row, multi }: { row: DontSellRow; multi: boolean }) {
  const groups = new Map<string, { name: string; count: number; fir: boolean; soon: boolean; who: string[] }>();
  // A quest can ask for the same item in more than one objective: add those up for each player first.
  const perPlayer = new Map<string, DontSellRow['needs'][number]>();
  for (const n of row.needs) {
    const key = `${n.who}:${n.task ?? n.station ?? 'wish'}:${n.level ?? ''}:${n.fir}`;
    const seen = perPlayer.get(key);
    perPlayer.set(key, seen ? { ...seen, count: seen.count + n.count } : n);
  }
  for (const n of perPlayer.values()) {
    const key = `${n.task ?? n.station ?? 'wish'}:${n.level ?? ''}:${n.count}:${n.fir}`;
    const g = groups.get(key) ?? { name: n.name, count: n.count, fir: n.fir, soon: false, who: [] };
    g.soon ||= n.soon;
    g.who.push(n.who);
    groups.set(key, g);
  }
  return (
    <>
      {[...groups.values()].sort((a, b) => Number(b.soon) - Number(a.soon)).map((g, i) => (
        <span key={i} className={g.soon ? 'dsoon' : undefined} title={g.who.join(', ')}>
          {i ? ' · ' : ''}{g.name}{g.count > 1 ? ` ×${g.count}` : ''}{g.fir ? <span className="fir">FIR</span> : null}{multi ? <span className="dwho"> {g.who.map((w) => w.slice(0, 1).toUpperCase()).join('+')}</span> : null}
        </span>
      ))}
    </>
  );
}

type ListProps = { players: Player[]; me: string; progressByPlayer: Record<string, Record<string, StepProgressRecord>>; dataMode: GameMode };

// Items that the squad's open trader quests, unbuilt hideout levels, and wishlists still need, for the raid screen.
// Progress comes in with plain keys for the current game mode, so the list follows the header switch.
function useLootRows({ players, me, progressByPlayer, dataMode }: ListProps) {
  const index = useItemsIndex(true);
  const rows = useMemo(() => {
    if (!index) return [];
    const squad = players.length ? players : [{ id: me, name: 'Me' }];
    const wished = wishes(squad, progressByPlayer);
    return dontSellList(index, squad.map((p) => {
      const prog = progressByPlayer[p.id] ?? {};
      const hideout = parseHideout(prog[HIDEOUT_KEY]?.current_note);
      const mine = new Map([...wished].flatMap(([id, who]) => who.filter((w) => w.id === p.id).map((w) => [id, w.count] as [string, number])));
      return { name: p.name, taskDone: (t: string) => prog[taskKey(t)]?.status === 'done', taskActive: (t: string) => prog[taskKey(t)]?.status === 'in_progress', level: (s: string) => hideout[s] ?? 0, wishes: mine };
    }), dataMode);
  }, [index, players, me, progressByPlayer, dataMode]);
  return { index, rows };
}

function LootList({ index, rows, multi, focus }: { index: ItemsIndex | null; rows: DontSellRow[]; multi: boolean; focus?: boolean }) {
  const [query, setQuery] = useState('');
  const [all, setAll] = useState(false);
  const q = query.trim();
  const found = filterDontSell(rows, query);
  const shown = q ? found.slice(0, MAX_FOUND) : all ? found : found.slice(0, SHOW);
  const free = index && q ? notNeeded(index, rows, query) : [];
  return (
    <div className="dsell">
      <input className="field dsell__search" type="search" placeholder="Item, quest, or station" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Check loot: item, quest, or station" autoFocus={focus} />
      <div className="dsell" role="status">
        {!index ? <p className="small muted">Loading items…</p> : null}
        {index && !q && !rows.length ? <p className="small muted">No open quest, hideout level, or wishlist needs an item.</p> : null}
        {shown.map((r) => (
          <div key={r.id} className={`dsrow${r.soon ? ' soon' : ''}`}>
            <ItemArt id={r.id} slot="tiny" />
            <div className="dsrow__main">
              <div className="t"><b>Keep {r.total}×</b> {r.name}</div>
              <div className="s"><Needs row={r} multi={multi} /></div>
            </div>
          </div>
        ))}
        {q && found.length > MAX_FOUND ? <p className="small muted">{found.length - MAX_FOUND} more. Type more of the name.</p> : null}
        {free.map((id) => (
          <div key={id} className="dsrow">
            <ItemArt id={id} slot="tiny" />
            <div className="dsrow__main"><div className="t">{index!.items[id][0]}</div><div className="s">No tracked need</div></div>
          </div>
        ))}
        {index && q && !found.length && !free.length ? <p className="small muted">No item matches “{q}”. Check the spelling.</p> : null}
      </div>
      {!q && found.length > SHOW ? <button type="button" className="linkish small" onClick={() => setAll(!all)}>{all ? 'Show fewer' : `Show all ${found.length}`}</button> : null}
      <p className="small muted">FIR: must be found in raid. Bold: needed soon.{multi ? ' Letters: who needs it.' : ''} Not checked: story steps, and quests that accept any item of a kind. <a href="#/items">Items tab</a> for prices.</p>
    </div>
  );
}

// The loot check over the map and the list: opens from the raid bar with the search box ready.
export function LootPanel({ onClose, ...props }: ListProps & { onClose: () => void }) {
  const { index, rows } = useLootRows(props);
  return (
    <section className="lootpanel" aria-label="Loot check" onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); onClose(); } }}>
      <LootList index={index} rows={rows} multi={props.players.length > 1} focus />
    </section>
  );
}

export function DontSell(props: ListProps) {
  const [open, setOpenState] = useState(() => window.localStorage.getItem(OPEN_KEY) === '1');
  const setOpen = (o: boolean) => { window.localStorage.setItem(OPEN_KEY, o ? '1' : '0'); setOpenState(o); };
  const { index, rows } = useLootRows(props);
  return (
    <section>
      <button type="button" className="raidlist__fold" aria-expanded={open} onClick={() => setOpen(!open)}>Loot to keep {index ? <Chip>{rows.length}</Chip> : null} {open ? '▴' : '▾'}</button>
      {open ? <LootList index={index} rows={rows} multi={props.players.length > 1} /> : null}
    </section>
  );
}
