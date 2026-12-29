import { useMemo, useState } from 'react';
import { ItemArt } from '../components/GameImage';
import { CraftTrend } from '../components/Trends';
import { Fold } from '../components/Fold';
import { Toggle, WarnIcon } from '../components/ui';
import type { GameMode } from '../data/mapIntel';
import { useCraftData } from '../hooks/useCraftData';
import { craftBlockers, duration, rankCrafts, rub, type CraftFile, type CraftProfit, type Maker, type ProfitSort } from '../lib/crafts';
import { HIDEOUT_KEY, parseHideout } from '../lib/hideout';
import type { Player } from '../lib/squad';
import { LEVELS_KEY, parseLevels, taskKey } from '../lib/traderTasks';
import type { StepProgressRecord } from '../types';

// Hideout profit (#/profit): each station's crafts, best first by profit per hour or total profit per craft, at the prices of the header game mode.
type Props = { players: Player[]; me: string; progressByPlayer: Record<string, Record<string, StepProgressRecord>>; dataMode: GameMode; seasonal?: boolean; fleaLocked: boolean };

const INTEL = '5d484fdf654e7600691aadf8';
const BITCOIN = '5d494a445b56502f18c98a10';
const SHOW = 6;

type SquadRow = Player & { isMe: boolean; maker: Maker };

function Who({ row, data, squad }: { row: CraftProfit; data: CraftFile; squad: SquadRow[] }) {
  return (
    <span className="profit__who">
      {squad.map((p) => {
        const b = craftBlockers(row.craft, data.stations[row.craft.s], p.maker);
        const have = p.maker.levels[row.craft.s] ?? 0;
        return (
          <span key={p.id} className={`howto__p ${b.ok ? 'ok' : 'no'}`} title={b.ok ? 'Can craft now' : `Needs ${b.why.join(', ')}`}>
            {squad.length > 1 ? p.name : 'You'} {b.ok ? '✓' : have < row.craft.l ? `has level ${have}` : 'needs quest'}
          </span>
        );
      })}
    </span>
  );
}

function CraftRow({ row, data, squad, best, by, mode, intel }: { row: CraftProfit; data: CraftFile; squad: SquadRow[]; best?: boolean; by: ProfitSort; mode: GameMode; intel: number }) {
  const [trend, setTrend] = useState(false);
  const c = row.craft;
  const out = data.items[c.out[0]];
  const inputs = c.in.map(([id, n, tool]) => `${n !== 1 ? `${n}× ` : ''}${data.items[id]?.[0] ?? id}${tool ? ' (tool)' : ''}`).join(' + ');
  return (
    <li className={`profit__row${best ? ' best-row' : ''}${row.priced ? '' : ' unpriced'}`}>
      <div className="profit__out">
        <ItemArt id={c.out[0]} slot="row" />
        <div>
          <div className="t">{c.out[1] > 1 ? `${c.out[1]}× ` : ''}{out?.[0] ?? c.out[0]}</div>
          <div className="small muted">
            Level {c.l} · {duration(c.t)}{c.s === BITCOIN ? ' with 1 graphics card' : ''}
            {c.q ? ` · after quest ${c.q[1]}` : ''}{c.ed ? ' · needs a game edition' : ''}
          </div>
        </div>
      </div>
      <div className="profit__in small">{inputs || 'No inputs'}{row.cost ? <> · <b>{rub(row.cost)}</b></> : null}</div>
      <div className="profit__sell small">{row.value ? <>Sells {rub(row.value)} ({row.sellWhere}{row.fee ? `, after ${rub(row.fee)} fee` : ''})</> : 'No sell price'}</div>
      <div className="profit__num">
        {!row.priced ? <span className="small muted">Some prices missing</span>
          : by === 'total' ? <><b className={row.profit < 0 ? 'loss' : 'gain'}>{rub(row.profit)} a craft</b><span className="small muted">{rub(row.perHour)}/h</span></>
          : <><b className={row.profit < 0 ? 'loss' : 'gain'}>{rub(row.perHour)}/h</b><span className="small muted">{rub(row.profit)} a craft</span></>}
      </div>
      <Who row={row} data={data} squad={squad} />
      <div className="profit__trend">
        <button type="button" className="linkish small" aria-expanded={trend} onClick={() => setTrend(!trend)}>{trend ? 'Hide the trend ▴' : 'Profit trend ▾'}</button>
        {trend ? <CraftTrend craft={c} file={data} mode={mode} intel={intel} /> : null}
      </div>
    </li>
  );
}

export function ProfitView({ players, me, progressByPlayer, dataMode: mode, seasonal = false, fleaLocked }: Props) {
  const { data, error } = useCraftData(mode);
  const [onlyNow, setOnlyNow] = useState(false);
  const [by, setByState] = useState<ProfitSort>(() => {
    try { return window.localStorage.getItem('tarkov-savior-guide-profit-sort') === 'total' ? 'total' : 'hour'; } catch { return 'hour'; }
  });
  const setBy = (v: ProfitSort) => {
    setByState(v);
    try { window.localStorage.setItem('tarkov-savior-guide-profit-sort', v); } catch { /* Keep the sort for this visit. */ }
  };
  const [openAll, setOpenAll] = useState<Record<string, boolean>>({});

  const squad: SquadRow[] = useMemo(() => (players.length ? players : [{ id: me, name: 'Me' }]).map((p) => {
    const prog = progressByPlayer[p.id] ?? {};
    return { ...p, isMe: p.id === me, maker: { levels: parseHideout(prog[HIDEOUT_KEY]?.current_note), ll: parseLevels(prog[LEVELS_KEY]?.current_note).ll ?? {}, taskDone: (t: string) => prog[taskKey(t)]?.status === 'done' } };
  }), [players, me, progressByPlayer]);
  const mine = squad.find((p) => p.isMe) ?? squad[0];
  const intel = mine.maker.levels[INTEL] ?? 0;
  const ranked = useMemo(() => (data ? rankCrafts(data, intel, by) : []), [data, intel, by]);

  if (error) return <main className="page"><div className="crit" role="alert">Could not load the craft data. Reload the page to try again.</div></main>;
  if (!data) return <main className="page"><p className="muted">Loading crafts…</p></main>;

  const canNow = (r: CraftProfit) => craftBlockers(r.craft, data.stations[r.craft.s], mine.maker).ok;
  const stations = ranked.map((s) => ({ ...s, rows: onlyNow ? s.rows.filter(canNow) : s.rows }));
  const modeLabel = mode === 'pve' ? 'PvE' : 'PvP';

  return (
    <main className="page profit" data-domain="craft">
      <div className="sectionhead">
        <h1 className="h2">Hideout profit</h1>
        <span className="small muted">{seasonal ? 'PvP reference' : modeLabel} prices (switch the game mode in the header)</span>
      </div>
      {seasonal && fleaLocked ? <div className="s2caveat small" role="note"><WarnIcon /> <span>While the Seasonal flea market is locked, you may get less than the profit shown.</span></div> : null}
      <div className="card" data-domain="craft">
        <Fold title="How this works" storageKey="profit-explainer">
          {seasonal ? <p className="small muted">The Seasonal flea market uses euros only. Profits here use PvP prices, so a craft can pay less or be impossible to sell.</p> : null}
          <p className="small muted">
            Profit = what the output sells for, minus what the inputs cost. Inputs: the cheaper of the flea 24 h average and a trader's cash price (any loyalty level).
            Output: the better of the flea 24 h average after the flea fee, and the best trader price. Tools are kept, so they cost nothing.
            {' '}{intel >= 3 ? 'Your Intelligence Center 3 takes 30% off the flea fee.' : 'Flea fee without the Intelligence Center 3 discount.'}
            {' '}Not counted: fuel, the Hideout Management and Crafting skills, flea market level 15, and buy limits.
          </p>
          <p className="small muted">Bitcoin Farm time is for 1 graphics card. Water Collector filter counts are a share of one filter.</p>
        </Fold>
      </div>
      <div className="profit__controls">
        <span className="bringfilter" role="radiogroup" aria-label="Sort crafts by">
          <span className="small muted">Sort by</span>
          {([['hour', 'Profit per hour'], ['total', 'Total profit per craft']] as const).map(([k, label]) => (
            <button key={k} type="button" role="radio" aria-checked={by === k} className={`lootchip${by === k ? ' on' : ''}`} onClick={() => setBy(k)}>{label}</button>
          ))}
        </span>
        <Toggle on={onlyNow} label="Only crafts I can do now" onChange={setOnlyNow} />
      </div>

      <section className="card pad strip" data-domain="craft">
        <div className="sectionhead"><h3 className="h3">Best craft per station</h3></div>
        <ol className="profit__list">
          {stations.filter((s) => s.rows[0]).map((s) => (
            <li key={s.station} className="profit__best">
              <a className="profit__station" href={`#/profit`} onClick={(e) => { e.preventDefault(); document.getElementById(`st-${s.station}`)?.scrollIntoView({ behavior: 'smooth' }); }}>{s.name}</a>
              <CraftRow row={s.rows[0]} data={data} squad={squad} best by={by} mode={mode} intel={intel} />
            </li>
          ))}
        </ol>
        {stations.every((s) => !s.rows.length) ? <p className="small muted">No craft you can do now. Set your hideout levels in <a href="#/hideout">Stations</a>.</p> : null}
      </section>

      {stations.filter((s) => s.rows.length).map((s) => {
        const all = openAll[s.station];
        return (
          <section key={s.station} id={`st-${s.station}`} className="card pad strip" data-domain="craft">
            <div className="sectionhead">
              <h3 className="h3">{s.name}</h3>
              <span className="count">{s.rows.length}</span>
              <span className="small muted">{squad.map((p) => `${squad.length > 1 ? p.name : 'You'}: level ${p.maker.levels[s.station] ?? 0}`).join(' · ')}</span>
            </div>
            <ol className="profit__list">
              {(all ? s.rows : s.rows.slice(0, SHOW)).map((r, i) => <CraftRow key={i} row={r} data={data} squad={squad} best={i === 0} by={by} mode={mode} intel={intel} />)}
            </ol>
            {s.rows.length > SHOW ? (
              <button type="button" className="btn" onClick={() => setOpenAll((o) => ({ ...o, [s.station]: !all }))}>{all ? 'Show fewer' : `Show all ${s.rows.length} crafts`}</button>
            ) : null}
          </section>
        );
      })}

      <p className="small muted">
        {data.attribution} {modeLabel} prices as of {data.updated_at.replace('T', ' ')} UTC; refreshed once a day, so check the flea market before you buy.
      </p>
    </main>
  );
}
