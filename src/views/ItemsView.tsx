import { useEffect, useMemo, useState } from 'react';
import { ItemArt } from '../components/GameImage';
import { wishes, wishKey } from '../lib/wishlist';
import { HowToGet } from '../components/HowToGet';
import { useRoute } from '../hooks/useRoute';
import { ItemTrend } from '../components/Trends';
import { Toggle, WarnIcon } from '../components/ui';
import type { GameMode } from '../data/mapIntel';
import { HIDEOUT_KEY, parseHideout } from '../lib/hideout';
import { advise, needsInMode, openNeeds, searchItems, type ItemsIndex, type Need, type PriceFile } from '../lib/items';
import type { Player } from '../lib/squad';
import { LEVELS_KEY, parseLevels, taskKey } from '../lib/traderTasks';
import type { StepProgressRecord } from '../types';

// dataMode: price set, follows the header game mode (Seasonal uses PvP prices).
type Props = { players: Player[]; me: string; progressByPlayer: Record<string, Record<string, StepProgressRecord>>; dataMode: GameMode; seasonal?: boolean; setNote: (key: string, note: string) => void };

let indexCache: ItemsIndex | null = null;
const priceCache: Partial<Record<GameMode, PriceFile>> = {};
function useItemsData(mode: GameMode) {
  const [index, setIndex] = useState<ItemsIndex | null>(indexCache);
  const [prices, setPrices] = useState<PriceFile | null>(priceCache[mode] ?? null);
  const [error, setError] = useState(false);
  useEffect(() => {
    if (!indexCache) import('../data/items-index.json').then((m) => { indexCache = m.default as unknown as ItemsIndex; setIndex(indexCache); }).catch(() => setError(true));
  }, []);
  useEffect(() => {
    if (priceCache[mode]) { setPrices(priceCache[mode]!); return; }
    setPrices(null);
    const load = mode === 'pve' ? import('../data/prices-pve.json') : import('../data/prices-regular.json');
    load.then((m) => { priceCache[mode] = m.default as unknown as PriceFile; setPrices(priceCache[mode]!); }).catch(() => setError(true));
  }, [mode]);
  return { index, prices, error };
}

const FLEA_LOCKED_KEY = 'tarkov-savior-guide-seasonal-flea-locked';

const rub = (n: number) => (n ? `${n.toLocaleString()} ₽` : '–');

function NeedList({ needs }: { needs: Need[] }) {
  return <>{needs.map((n, i) => <span key={i} className="need">{n.count}× {n.name}{n.fir ? <span className="fir">FIR</span> : null}</span>)}</>;
}

export function ItemsView({ players, me, progressByPlayer, dataMode: mode, seasonal = false, setNote }: Props) {
  const { index, prices, error } = useItemsData(mode);
  // The Seasonal flea market starts locked. The player turns this off after the global fuel task opens it.
  const [fleaLocked, setFleaLockedState] = useState(() => window.localStorage.getItem(FLEA_LOCKED_KEY) !== '0');
  const setFleaLocked = (on: boolean) => { window.localStorage.setItem(FLEA_LOCKED_KEY, on ? '1' : '0'); setFleaLockedState(on); };
  const noFlea = seasonal && fleaLocked;
  const { route } = useRoute();
  const initial = route.view === 'items' ? route.query ?? '' : '';
  const [query, setQuery] = useState(initial);
  useEffect(() => { setQuery(initial); }, [initial]);

  // Each player's quest and hideout state, for "still needed".
  const squad = useMemo(() => (players.length ? players : [{ id: me, name: 'Me' }]).map((p) => {
    const prog = progressByPlayer[p.id] ?? {};
    const hideout = parseHideout(prog[HIDEOUT_KEY]?.current_note);
    const taskDone = (t: string) => prog[taskKey(t)]?.status === 'done';
    const maker = { levels: hideout, ll: parseLevels(prog[LEVELS_KEY]?.current_note).ll ?? {}, taskDone };
    return { ...p, isMe: p.id === me, taskDone, level: (s: string) => hideout[s] ?? 0, maker };
  }), [players, me, progressByPlayer]);
  const multi = squad.length > 1;
  const list = useMemo(() => wishes(squad, progressByPlayer), [squad, progressByPlayer]);

  const ids = useMemo(() => (index ? searchItems(index, query) : []), [index, query]);
  // With no search: every item an open quest or hideout level of any squad member still needs.
  const keepList = useMemo(() => {
    if (!index || query.trim()) return [];
    return Object.entries(index.needed)
      .map(([id, needs]) => ({ id, per: squad.map((p) => ({ p, open: openNeeds(needsInMode(needs, mode), p.taskDone, p.level) })) }))
      .filter((r) => r.per.some((x) => x.open.length))
      .sort((a, b) => Number(b.per.some((x) => x.open.some((n) => n.fir))) - Number(a.per.some((x) => x.open.some((n) => n.fir))) || index.items[a.id][0].localeCompare(index.items[b.id][0]));
  }, [index, query, squad, mode]);

  if (error) return <main className="page"><div className="crit" role="alert">Could not load the item data. Reload the page to try again.</div></main>;
  if (!index) return <main className="page"><p className="muted">Loading items…</p></main>;
  const traderName = (i: number) => (i >= 0 ? prices?.traders[i] ?? 'a trader' : 'a trader');

  const controls = (id: string) => {
    const requests = list.get(id) ?? [];
    const count = requests.find((p) => p.id === me)?.count ?? 0;
    const set = (n: number) => setNote(wishKey(id), n ? String(n) : '');
    return <div className="bringfilter">
      <span className="small">{requests.map((p) => `${p.id === me ? 'You' : p.name} ×${p.count}`).join(' · ')}</span>
      {count > 0 && <button className="btn" onClick={() => set(count - 1)}>{count === 1 ? 'Remove mine' : 'Found one'}</button>}
      <button className="btn" disabled={count >= 999} onClick={() => set(count + 1)}>{count ? 'Need one more' : 'Add to wishlist'}</button>
    </div>;
  };

  const card = (id: string) => {
    const [name, short, slots, fleaOk] = index.items[id];
    const needs = needsInMode(index.needed[id] ?? [], mode);
    const per = squad.map((p) => ({ p, open: openNeeds(needs, p.taskDone, p.level) }));
    const mine = per.find((x) => x.p.isMe)?.open ?? [];
    const others = per.filter((x) => !x.p.isMe && x.open.length);
    const price = prices?.prices[id];
    const a = advise(mine, price, slots, Boolean(fleaOk) && !noFlea, traderName);
    const verdict = a.verdict !== 'keep' && others.length
      ? { cls: 'keep', text: `You do not need it. ${others.map((x) => x.p.name).join(' and ')} still need${others.length === 1 ? 's' : ''} it: give it to them.` }
      : { cls: a.verdict === 'keep' ? 'keep' : 'sell', text: seasonal && a.verdict === 'sell-flea' ? `${a.text} This is a PvP reference price.` : a.text };
    return (
      <article key={id} className="card pad itemcard" data-domain="gear">
        <div className="itemcard__head">
          <ItemArt id={id} name={name} slot="item" size="512" />
          <div className="itemcard__title"><div className="t">{name}</div><div className="small muted">{short} · {slots} slot{slots === 1 ? '' : 's'}{fleaOk ? '' : ' · cannot be sold on the flea market'}</div></div>
        </div>
        {controls(id)}
        {list.has(id) && verdict.cls === 'sell' ? <div className="verdict keep">Keep for the wishlist.</div>
          : <div className={`verdict ${verdict.cls}`}>{verdict.text}</div>}
        {needs.length ? (
          <div className="small">
            {multi ? per.filter((x) => x.open.length).map((x) => <div key={x.p.id}><b>{x.p.name}{x.p.isMe ? ' (you)' : ''}:</b> <NeedList needs={x.open} /></div>) : mine.length ? <NeedList needs={mine} /> : null}
            {per.every((x) => !x.open.length) ? <span className="muted">Every quest and hideout level that used it is done.</span> : null}
          </div>
        ) : null}
        <dl className="prices">
          <div><dt>{seasonal ? 'PvP flea, 24 h average' : 'Flea, 24 h average'}</dt><dd>{fleaOk ? rub(price?.[0] ?? 0) : 'Not on flea'}</dd></div>
          <div><dt>{seasonal ? 'PvP flea, last low' : 'Flea, last low'}</dt><dd>{fleaOk ? rub(price?.[1] ?? 0) : '–'}</dd></div>
          <div><dt>Best trader</dt><dd>{price?.[2] ? `${rub(price[2])} (${traderName(price[3])})` : '–'}</dd></div>
          <div><dt>Per slot</dt><dd>{rub(a.perSlot)}</dd></div>
        </dl>
        {fleaOk ? <ItemTrend id={id} mode={mode} /> : null}
        <HowToGet ids={[id]} mode={mode} squad={squad} />
      </article>
    );
  };

  return (
    <main className="page items" data-domain="gear">
      <div className="sectionhead">
        <h1 className="h2">Items: keep or sell</h1>
        <span className="small muted">{seasonal ? 'PvP reference' : mode === 'pve' ? 'PvE' : 'PvP'} prices (switch the game mode in the header)</span>
      </div>
      {seasonal ? (
        <div className="s2caveat small" role="note"><WarnIcon /><div>
          The Seasonal flea market starts locked and uses only euros. The prices here come from PvP, so use them only as a reference.
          <div><Toggle on={fleaLocked} label="Flea locked (advise traders only)" onChange={setFleaLocked} /></div>
        </div></div>
      ) : null}
      <input className="field itemsearch" type="search" placeholder="Search an item, for example “gas analyzer” or “GasAn”" value={query} onChange={(e) => setQuery(e.target.value)} autoFocus />
      <section className="card pad strip" aria-label="Wishlist">
        <h2 className="h3">{multi ? 'Squad wishlist' : 'Wishlist'} · {list.size}</h2>
        {!list.size && <p className="small muted">Search for an item to add it. Each player controls their own quantity.</p>}
        {[...list.keys()].map((id) => <div className="sectionhead" key={id}>
          <button className="btn" onClick={() => setQuery(index.items[id]?.[0] ?? id)}>{index.items[id]?.[0] ?? id}</button>
          {controls(id)}
        </div>)}
      </section>
      {query.trim() ? (
        <div className="itemgrid">{ids.length ? ids.map(card) : <p className="small muted">No item matches “{query}”.</p>}</div>
      ) : (
        <section className="card pad strip" data-domain="gear">
          <div className="sectionhead"><h3 className="h3">Don't sell</h3><span className="count">{keepList.length}</span></div>
          <p className="small muted">Items that an open trader quest or an unbuilt hideout level still needs{multi ? ' for someone in the squad' : ''}. FIR items first. Done quests and built levels drop off.</p>
          <div className="shopscroll" tabIndex={0} role="region" aria-label="Items that the squad still needs"><table className="shop">
            <thead><tr><th>Item</th>{squad.map((p) => <th key={p.id}>{multi ? p.name : 'Needed for'}</th>)}</tr></thead>
            <tbody>
              {keepList.map(({ id, per }) => (
                <tr key={id}>
                  <td><button type="button" className="linkish hitem" onClick={() => setQuery(index.items[id][0])}><ItemArt id={id} slot="tiny" /> {index.items[id][0]}</button></td>
                  {per.map(({ p, open }) => <td key={p.id} className="small">{open.length ? <NeedList needs={open} /> : <span className="muted">–</span>}</td>)}
                </tr>
              ))}
            </tbody>
          </table></div>
        </section>
      )}
      <p className="small muted">
        Prices from tarkov.dev ({mode === 'pve' ? 'PvE' : 'PvP'}), as of {prices?.updated_at.replace('T', ' ') ?? '…'} UTC; refreshed once a day, so check the flea market before you sell.
        {' '}Needs count {mode === 'pve' ? 'PvE' : 'PvP'} trader quests that name the item (not "any item of a kind" objectives) and hideout levels; story steps are not included.
      </p>
    </main>
  );
}
