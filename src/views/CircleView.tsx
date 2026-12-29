import { useEffect, useMemo, useState } from 'react';
import { ItemArt } from '../components/GameImage';
import { Fold } from '../components/Fold';
import { Toggle, WarnIcon } from '../components/ui';
import type { GameMode } from '../data/mapIntel';
import {
  SLOTS, GRID_CELLS, TARGETS, baseNeeded, bestValue, buyCost, candidates, cheapestCombo, groupItems, sacrificeValue, searchCircle, tally,
  type CircleFile,
} from '../lib/circle';
import { HIDEOUT_KEY, parseHideout } from '../lib/hideout';
import { needsInMode, openNeeds, type ItemsIndex } from '../lib/items';
import type { Player } from '../lib/squad';
import { taskKey } from '../lib/traderTasks';
import type { StepProgressRecord } from '../types';

// Cultist Circle (#/circle): the cheapest items to reach a sacrifice value, at the prices of the header game mode.
type Props = { players: Player[]; me: string; progressByPlayer: Record<string, Record<string, StepProgressRecord>>; dataMode: GameMode; seasonal?: boolean; fleaLocked: boolean };

const STORE = 'tarkov-savior-guide-circle';
const WIKI = 'https://escapefromtarkov.fandom.com/wiki/Hideout#Cultist_Circle';
const BEST = 10;
const BEST_MORE = 30;
type Settings = { target: number; noFlea: boolean; keepNeeded: boolean; amulet: boolean; rituals: boolean; picks: string[] };
const DEFAULTS: Settings = { target: TARGETS[0].value, noFlea: false, keepNeeded: true, amulet: false, rituals: false, picks: [] };

function loadSettings(): Settings {
  try {
    const s = { ...DEFAULTS, ...JSON.parse(window.localStorage.getItem(STORE) ?? '{}') } as Settings;
    if (!TARGETS.some((t) => t.value === s.target)) s.target = DEFAULTS.target;
    if (!Array.isArray(s.picks)) s.picks = [];
    s.picks = s.picks.filter((x) => typeof x === 'string').slice(0, SLOTS);
    return s;
  } catch {
    return DEFAULTS;
  }
}

const circleCache: Partial<Record<GameMode, CircleFile>> = {};
let indexCache: ItemsIndex | null = null;
function useCircleData(mode: GameMode) {
  const [data, setData] = useState<CircleFile | null>(circleCache[mode] ?? null);
  const [index, setIndex] = useState<ItemsIndex | null>(indexCache);
  const [error, setError] = useState(false);
  useEffect(() => {
    if (circleCache[mode]) { setData(circleCache[mode]!); return; }
    setData(null);
    let live = true;
    (mode === 'pve' ? import('../data/circle-pve.json') : import('../data/circle-regular.json'))
      .then((m) => { circleCache[mode] = m.default as unknown as CircleFile; if (live) setData(circleCache[mode]!); })
      .catch(() => live && setError(true));
    return () => { live = false; };
  }, [mode]);
  useEffect(() => {
    if (!indexCache) import('../data/items-index.json').then((m) => { indexCache = m.default as unknown as ItemsIndex; setIndex(indexCache); }).catch(() => setError(true));
  }, []);
  return { data, index, error };
}

const rub = (n: number) => `${Math.round(n).toLocaleString()} ₽`;

export function CircleView({ players, me, progressByPlayer, dataMode: mode, seasonal = false, fleaLocked }: Props) {
  const { data, index, error } = useCircleData(mode);
  const [s, setS] = useState<Settings>(loadSettings);
  const [seasonalOverride, setSeasonalOverride] = useState<boolean | null>(null);
  useEffect(() => { if (!seasonal) setSeasonalOverride(null); }, [seasonal]);
  const set = (patch: Partial<Settings>) => setS((old) => {
    const next = { ...old, ...patch };
    try { window.localStorage.setItem(STORE, JSON.stringify(next)); } catch { /* Keep settings for this visit. */ }
    return next;
  });
  const [query, setQuery] = useState('');
  const [more, setMore] = useState(false);

  // Items that an open quest or unbuilt hideout level of anyone in the squad still needs (current game mode).
  const needed = useMemo(() => {
    const out = new Map<string, string[]>();
    if (!index) return out;
    const squad = (players.length ? players : [{ id: me, name: 'Me' }]).map((p) => {
      const prog = progressByPlayer[p.id] ?? {};
      const hideout = parseHideout(prog[HIDEOUT_KEY]?.current_note);
      return { name: p.name, taskDone: (t: string) => prog[taskKey(t)]?.status === 'done', level: (st: string) => hideout[st] ?? 0 };
    });
    for (const [id, needs] of Object.entries(index.needed)) {
      const inMode = needsInMode(needs, mode);
      const who = squad.filter((p) => openNeeds(inMode, p.taskDone, p.level).length).map((p) => p.name);
      if (who.length) out.set(id, who);
    }
    return out;
  }, [index, players, me, progressByPlayer, mode]);

  const noFlea = seasonal ? seasonalOverride ?? fleaLocked : s.noFlea;
  const flea = !noFlea;
  const list = useMemo(() => (data ? candidates(data, { flea, allowRituals: s.rituals, exclude: s.keepNeeded ? new Set(needed.keys()) : undefined }) : []),
    [data, flea, s.rituals, s.keepNeeded, needed]);
  const need = baseNeeded(s.target, s.amulet);
  const combo = useMemo(() => cheapestCombo(list, need), [list, need]);
  const best = useMemo(() => bestValue(list, more ? BEST_MORE : BEST), [list, more]);
  const hits = useMemo(() => (data ? searchCircle(data, query) : []), [data, query]);

  if (error) return <main className="page"><div className="crit" role="alert">Could not load the Cultist Circle data. Reload the page to try again.</div></main>;
  if (!data) return <main className="page"><p className="muted">Loading items…</p></main>;

  const modeLabel = mode === 'pve' ? 'PvE' : 'PvP';
  const target = TARGETS.find((t) => t.value === s.target) ?? TARGETS[0];
  const where = (id: string) => {
    const row = data.items[id];
    const c = buyCost(row, flea);
    if (c.from === 'flea') return 'flea 24 h avg';
    if (c.from === 'trader') return `${data.traders[row[4]] ?? 'trader'} LL${row[5]}`;
    return !flea && row[2] ? 'flea only' : 'no price';
  };
  const add = (id: string) => { if (s.picks.length < SLOTS) set({ picks: [...s.picks, id] }); };
  const t = tally(data, s.picks, flea, s.amulet);
  const pct = Math.min(100, Math.round((t.value / s.target) * 100));
  const ritualPicks = [...new Set(s.picks.filter((id) => data.special[id]))];
  const neededPicks = [...new Set(s.picks.filter((id) => needed.has(id)))];

  return (
    <main className="page circle" data-domain="gear">
      <div className="sectionhead">
        <h1 className="h2">Cultist Circle</h1>
        <span className="small muted">{seasonal ? 'PvP reference' : modeLabel} prices (switch the game mode in the header)</span>
        <span className="circle__warning small" role="note"><WarnIcon /> You lose the items you put in the Circle.</span>
      </div>
      <div className="card" data-domain="gear">
        <Fold title="How this works" storageKey="circle-explainer">
          {seasonal ? <p className="small muted">The Seasonal flea market uses euros only. Costs here use PvP prices.</p> : null}
          <p className="small muted">
            Put up to {SLOTS} items in the circle (a 9×6 grid). The game adds up their base values (not the flea price). At {rub(400_000)} or more, there is a 25% chance of a
            6 h ritual that gives items for your active quests and unbuilt hideout levels; otherwise the ritual takes 14 h. At {rub(350_001)} or more, the ritual takes 14 h with a higher
            chance of rare items. Below that, the wiki gives no timers. The Sacred Amulet adds 15%. Rules: <a href={WIKI} target="_blank" rel="noreferrer">EFT Wiki, Hideout</a>.
          </p>
          <p className="small muted">
            Cost: {flea ? 'the cheaper of the flea 24 h average and a trader cash price' : 'trader cash prices only'} (the loyalty level is shown).
            {' '}The same item can repeat. Buy limits, stock, and flea level 15 are not checked. Items do not need to be found in raid.
          </p>
          <p className="small muted">Not counted: the Hideout Management bonus to the amulet. Research notes: docs/cultist-circle.md in the repository.</p>
        </Fold>
      </div>

      <div className="profit__controls">
        <span className="bringfilter" role="radiogroup" aria-label="Target value">
          <span className="small muted">Target</span>
          {TARGETS.map((x) => (
            <button key={x.value} type="button" role="radio" aria-checked={s.target === x.value} className={`lootchip${s.target === x.value ? ' on' : ''}`} onClick={() => set({ target: x.value })}>{x.label}</button>
          ))}
        </span>
        <Toggle on={noFlea} label="No flea market (trader prices only)" onChange={(v) => seasonal ? setSeasonalOverride(v) : set({ noFlea: v })} />
        <Toggle on={s.keepNeeded} label="Keep items the squad still needs" onChange={(v) => set({ keepNeeded: v })} />
        <Toggle on={s.amulet} label="Sacred Amulet (+15%)" onChange={(v) => set({ amulet: v })} />
        <Toggle on={s.rituals} label="Allow special-ritual items" onChange={(v) => set({ rituals: v })} />
      </div>
      <p className="small">{target.text}{s.amulet ? ` With the amulet, the items need ${rub(need)} of base value.` : ''}</p>

      <div className="circle__grid">
        <section className="card pad strip" data-domain="gear">
          <div className="sectionhead">
            <h3 className="h3">Cheapest {target.label}</h3>
            {combo ? <span className="small muted">{combo.items.length} item{combo.items.length === 1 ? '' : 's'}</span> : null}
          </div>
          {combo ? (
            <>
              <ul className="circle__list">
                {groupItems(combo.items).map(({ id, count }) => {
                  const row = data.items[id];
                  return (
                    <li key={id} className="circle__row">
                      <ItemArt id={id} slot="row" />
                      <span className="circle__name">{count > 1 ? <b>{count}× </b> : null}{row[0]}<span className="small muted"> · {where(id)}</span></span>
                      <span className="circle__num small">{rub(row[1] * count)} base<br /><b>{rub(buyCost(row, flea).cost * count)}</b></span>
                    </li>
                  );
                })}
              </ul>
              <p className="circle__total">
                Base {rub(combo.base)}{s.amulet ? ` → value ${rub(sacrificeValue(combo.base, true))}` : ''} · <b>Cost {rub(combo.cost)}</b>
              </p>
              <button type="button" className="btn" onClick={() => set({ picks: combo.items.map((x) => x.id) })}>Put in the builder</button>
            </>
          ) : <p className="small muted">No set of {SLOTS} items reaches {target.label} with these options.</p>}
        </section>

        <section className="card pad strip" data-domain="gear">
          <div className="sectionhead">
            <h3 className="h3">Best base value per rouble</h3>
            <span className="count">{list.length}</span>
          </div>
          <ol className="circle__list">
            {best.map((c) => (
              <li key={c.id} className="circle__row">
                <ItemArt id={c.id} slot="row" />
                <span className="circle__name">{c.name}<span className="small muted"> · {where(c.id)}</span></span>
                <span className="circle__num small"><b>{c.perRub.toFixed(2)}</b> base/₽<br />{rub(c.base)} for {rub(c.cost)}</span>
                <button type="button" className="btn circle__btn" disabled={s.picks.length >= SLOTS} aria-label={`Add ${c.name} to the builder`} onClick={() => add(c.id)}>+</button>
              </li>
            ))}
          </ol>
          <button type="button" className="btn" onClick={() => setMore(!more)}>{more ? 'Show fewer' : `Show the top ${BEST_MORE}`}</button>
        </section>
      </div>

      <section className="card pad strip" data-domain="gear">
        <div className="sectionhead">
          <h3 className="h3">Build your own</h3>
          <span className="count">{t.count} / {SLOTS}</span>
          {s.picks.length ? <button type="button" className="linkish small" onClick={() => set({ picks: [] })}>Clear</button> : null}
        </div>
        <div className="circle__meter" role="progressbar" aria-valuemin={0} aria-valuemax={s.target} aria-valuenow={t.value} aria-label="Sacrifice value against the target">
          <i className={t.value >= s.target ? 'ok' : ''} style={{ width: `${pct}%` }} />
        </div>
        <p className="circle__total">
          {s.amulet ? <>Base {rub(t.base)} → value <b>{rub(t.value)}</b></> : <>Base value <b>{rub(t.base)}</b></>} of {target.label}
          {t.value >= s.target ? <span className="gain"> · target reached</span> : <span className="muted"> · {rub(s.target - t.value)} to go</span>}
          {' '}· Cost <b>{rub(t.cost)}</b>{t.unpriced ? <span className="small muted"> ({t.unpriced} with no buy price)</span> : null}
        </p>
        {t.cells > GRID_CELLS ? <p className="small warn">These items take {t.cells} grid cells; the circle has {GRID_CELLS}.</p> : null}
        {ritualPicks.map((id) => (
          <p key={id} className="small warn">{data.items[id][0]} starts a special ritual: {data.special[id].map((r) => `${r[0] !== data.items[id][0] ? `with ${r[0]}: ` : ''}${r[2]} (${r[1]}${r[3] ? ', repeatable' : ''})`).join('; ')}.</p>
        ))}
        {neededPicks.length ? <p className="small warn">Still needed: {neededPicks.map((id) => `${data.items[id][0]} (${needed.get(id)!.join(', ')})`).join('; ')}.</p> : null}
        {s.picks.length ? (
          <ul className="circle__list">
            {s.picks.map((id, i) => {
              const row = data.items[id];
              if (!row) return null;
              const c = buyCost(row, flea).cost;
              return (
                <li key={`${id}-${i}`} className="circle__row">
                  <ItemArt id={id} slot="row" />
                  <span className="circle__name">{row[0]}<span className="small muted"> · {where(id)}</span></span>
                  <span className="circle__num small">{rub(row[1])} base<br />{c ? rub(c) : 'no price'}</span>
                  <button type="button" className="btn circle__btn" aria-label={`Remove ${row[0]}`} onClick={() => set({ picks: s.picks.filter((_, j) => j !== i) })}>×</button>
                </li>
              );
            })}
          </ul>
        ) : null}
        <label className="label" htmlFor="circle-search">Add an item</label>
        <input id="circle-search" className="field" type="search" placeholder="Search items, for example LEDX" value={query} onChange={(e) => setQuery(e.target.value)} />
        {hits.length ? (
          <ul className="circle__list">
            {hits.map((id) => {
              const row = data.items[id];
              const c = buyCost(row, flea).cost;
              return (
                <li key={id} className="circle__row">
                  <ItemArt id={id} slot="row" />
                  <span className="circle__name">{row[0]}{data.special[id] ? <span className="small warn"> · special ritual</span> : null}{needed.has(id) ? <span className="small warn"> · still needed</span> : null}</span>
                  <span className="circle__num small">{rub(row[1])} base<br />{c ? rub(c) : 'no price'}</span>
                  <button type="button" className="btn circle__btn" disabled={s.picks.length >= SLOTS} aria-label={`Add ${row[0]}`} onClick={() => add(id)}>+</button>
                </li>
              );
            })}
          </ul>
        ) : query.trim() ? <p className="small muted">No item matches. Items with a base value under 1,000 ₽ are not listed.</p> : null}
      </section>

      <p className="small muted">
        {data.attribution} {modeLabel} prices as of {data.updated_at.replace('T', ' ')} UTC; refreshed once a day, so check the flea market before you buy.
        {' '}Special rituals: <a href={WIKI} target="_blank" rel="noreferrer">EFT Wiki</a> (revision {data.wiki_revid}), licensed <a href="https://creativecommons.org/licenses/by-nc-sa/3.0/" target="_blank" rel="noreferrer">CC BY-NC-SA 3.0</a>.
      </p>
    </main>
  );
}
