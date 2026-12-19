import { useEffect, useMemo, useState } from 'react';
import { ItemArt } from '../components/GameImage';
import { HideoutTimers } from '../components/HideoutTimers';
import { TIMER_KEY } from '../lib/hideoutTimers';
import type { GameMode } from '../data/mapIntel';
import { HowToGet } from '../components/HowToGet';
import { Chip, Toggle } from '../components/ui';
import { HIDEOUT_KEY, blockers, maxLevel, nextLevel, parseHideout, shoppingList, type HideoutFile, type HideoutLevels, type HideoutLevel } from '../lib/hideout';
import type { Player } from '../lib/squad';
import { LEVELS_KEY, parseLevels, taskKey } from '../lib/traderTasks';
import type { StepProgressRecord } from '../types';

type Props = {
  mode: GameMode;
  saveTimers: (note: string) => void;
  players: Player[];
  me: string;
  progressByPlayer: Record<string, Record<string, StepProgressRecord>>;
  setHideout: (levels: HideoutLevels) => void;
};

let cache: HideoutFile | null = null;
function useHideoutData() {
  const [data, setData] = useState<HideoutFile | null>(cache);
  const [error, setError] = useState(false);
  useEffect(() => {
    if (cache) return;
    import('../data/hideout.json').then((m) => { cache = m.default as unknown as HideoutFile; setData(cache); }).catch(() => setError(true));
  }, []);
  return { data, error };
}

const hours = (s: number) => (s >= 3600 ? `${Math.round((s / 3600) * 10) / 10} h` : `${Math.round(s / 60)} min`);
const SCOPE_KEY = 'tarkov-savior-guide-hideout-scope';

function ItemTile({ id, name, count, fir }: { id: string; name: string; count: number; fir: boolean }) {
  return (
    <span className="hitem" title={`${name}${fir ? ' (found in raid)' : ''}`}>
      <ItemArt id={id} slot="tiny" />
      <span className="hitem__n">{count.toLocaleString()}×</span> {name}{fir ? <span className="fir">FIR</span> : null}
    </span>
  );
}

function LevelNeeds({ level, why }: { level: HideoutLevel; why: string[] }) {
  return (
    <div className="hneeds">
      <div className="hitems">{level.items.map((it) => <ItemTile key={`${it.id}${it.fir}`} {...it} />)}</div>
      <div className="small muted">
        Build time {hours(level.time)}
        {level.skills.length ? ` · Skills: ${level.skills.map((s) => `${s.name} ${s.level}`).join(', ')} (not tracked)` : ''}
        {level.crafts.length ? ` · Unlocks crafts: ${level.crafts.slice(0, 6).join(', ')}${level.crafts.length > 6 ? ` +${level.crafts.length - 6}` : ''}` : ''}
      </div>
      {why.length ? <div className="small hblock">Needs first: {why.join(' · ')}</div> : null}
    </div>
  );
}

export function HideoutView({ players, me, progressByPlayer, setHideout, mode, saveTimers }: Props) {
  const { data, error } = useHideoutData();
  type Scope = 'ready' | 'next' | 'all';
  const [scope, setScopeState] = useState<Scope>(() => { const v = window.localStorage.getItem(SCOPE_KEY); return v === 'all' || v === 'next' ? v : 'ready'; });
  const setScope = (s: Scope) => { window.localStorage.setItem(SCOPE_KEY, s); setScopeState(s); };
  const [showMoney, setShowMoney] = useState(false);
  const [showDone, setShowDone] = useState(false);

  const squad = useMemo(() => (players.length ? players : [{ id: me, name: 'Me' }]).map((p) => ({
    ...p, isMe: p.id === me,
    have: parseHideout(progressByPlayer[p.id]?.[HIDEOUT_KEY]?.current_note),
    ll: parseLevels(progressByPlayer[p.id]?.[LEVELS_KEY]?.current_note).ll ?? {},
  })).map((p) => ({ ...p, maker: { levels: p.have, ll: p.ll, taskDone: (t: string) => progressByPlayer[p.id]?.[taskKey(t)]?.status === 'done' } })), [players, me, progressByPlayer]);
  const mine = squad.find((p) => p.isMe) ?? squad[0];

  if (error) return <main className="page"><div className="crit" role="alert">Could not load the hideout data. Reload the page to try again.</div></main>;
  if (!data) return <main className="page"><p className="muted">Loading hideout…</p></main>;

  const stationName = (id: string) => data.stations.find((s) => s.id === id)?.name ?? id;
  const setLevel = (id: string, level: number) => setHideout({ ...mine.have, [id]: level });
  // "ready": only stations whose next level that player can build now.
  const lists = squad.map((p) => ({
    p,
    rows: shoppingList(scope === 'ready' ? data.stations.filter((s) => { const n = nextLevel(s, p.have); return n && !blockers(n, p.have, stationName, p.ll).length; }) : data.stations, p.have, scope === 'all' ? 'all' : 'next'),
  }));
  // One row per item: each player's count and the squad total.
  const merged = new Map<string, { id: string; name: string; fir: boolean; money: boolean; uses: Set<string>; per: Record<string, number> }>();
  for (const { p, rows } of lists) {
    for (const r of rows) {
      const key = `${r.id}:${r.fir}`;
      const m = merged.get(key) ?? { id: r.id, name: r.name, fir: r.fir, money: r.money, uses: new Set<string>(), per: {} };
      m.per[p.id] = r.count;
      if (p.isMe) r.uses.forEach((u) => m.uses.add(u));
      merged.set(key, m);
    }
  }
  const shop = [...merged.values()].filter((m) => showMoney || !m.money)
    .sort((a, b) => Number(b.fir) - Number(a.fir) || (b.per[mine.id] ?? 0) - (a.per[mine.id] ?? 0) || a.name.localeCompare(b.name));
  const multi = squad.length > 1;
  const builtCount = data.stations.filter((s) => (mine.have[s.id] ?? 0) >= maxLevel(s)).length;
  const stations = data.stations.filter((s) => showDone || (mine.have[s.id] ?? 0) < maxLevel(s));

  return (
    <main className="page hideout" data-domain="craft">
      <div className="sectionhead">
        <h1 className="h2">Hideout</h1>
        <span className="small muted">Set the level of each station you have built. Levels sync with the squad; each player sets their own.</span>
      </div>

      <HideoutTimers mode={mode} stations={data.stations} save={saveTimers} note={progressByPlayer[me]?.[TIMER_KEY]?.current_note} />
      <section className="card pad strip" data-domain="craft">
        <div className="sectionhead">
          <h3 className="h3">Items to collect</h3>
          <span className="status small" role="radiogroup" aria-label="Scope">
            <button type="button" role="radio" aria-checked={scope === 'ready'} className={scope === 'ready' ? 'on' : ''} onClick={() => setScope('ready')}>Can build now</button>
            <button type="button" role="radio" aria-checked={scope === 'next'} className={scope === 'next' ? 'on' : ''} onClick={() => setScope('next')}>Next level</button>
            <button type="button" role="radio" aria-checked={scope === 'all'} className={scope === 'all' ? 'on' : ''} onClick={() => setScope('all')}>All levels</button>
          </span>
          <Toggle on={showMoney} label="Money" onChange={setShowMoney} />
        </div>
        {shop.length === 0 ? <p className="small muted">Nothing left to collect.</p> : (
          <table className="shop">
            <thead><tr><th>Item</th>{multi ? squad.map((p) => <th key={p.id} className="n">{p.name}{p.isMe ? ' (you)' : ''}</th>) : <th className="n">Count</th>}{multi ? <th className="n">Squad</th> : null}<th>For (you)</th></tr></thead>
            <tbody>
              {shop.map((m) => (
                <tr key={`${m.id}${m.fir}`}>
                  <td><ItemTile id={m.id} name={m.name} count={0} fir={m.fir} />{m.fir || m.money ? null : <div><HowToGet ids={[m.id]} squad={squad} /></div>}</td>
                  {squad.map((p) => <td key={p.id} className="n num">{m.per[p.id] ? m.per[p.id].toLocaleString() : '–'}</td>)}
                  {multi ? <td className="n num">{Object.values(m.per).reduce((a, b) => a + b, 0).toLocaleString()}</td> : null}
                  <td className="small muted">{[...m.uses].join(', ')}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <p className="small muted">FIR: the item must be found in raid. Keep these; do not sell them.</p>
      </section>

      <div className="sectionhead hstations-head">
        <h3 className="h3">Stations</h3>
        <span className="small muted">{builtCount} of {data.stations.length} fully built</span>
        <span className="spacer" />
        <Toggle on={showDone} label="Show fully built" onChange={setShowDone} />
      </div>
      <div className="hstations">
        {stations.map((s) => {
          const have = mine.have[s.id] ?? 0;
          const next = nextLevel(s, mine.have);
          const why = next ? blockers(next, mine.have, stationName, mine.ll) : [];
          return (
            <article key={s.id} className={`card pad hstation${next && !why.length ? ' ready' : ''}`} data-domain="craft">
              <div className="hstation__head">
                <h4 className="h3">{s.name}</h4>
                <label className="small">Level{' '}
                  <select className="field hsel" value={have} onChange={(e) => setLevel(s.id, Number(e.target.value))}>
                    {Array.from({ length: maxLevel(s) + 1 }, (_, i) => <option key={i} value={i}>{i === 0 ? 'Not built' : i}</option>)}
                  </select>
                </label>
              </div>
              {multi ? <div className="small muted">{squad.filter((p) => !p.isMe).map((p) => `${p.name}: ${p.have[s.id] ?? 0} of ${maxLevel(s)}`).join(' · ')}</div> : null}
              {next ? (
                <>
                  <div className="label sub">Level {next.level} {why.length ? <Chip kind="locked">Locked</Chip> : <Chip kind="avail">Can build</Chip>}</div>
                  <LevelNeeds level={next} why={why} />
                </>
              ) : <p className="small muted">Fully built.</p>}
            </article>
          );
        })}
      </div>
      <p className="small muted">Hideout data from tarkov.dev, as of {data.built_at}. Trader loyalty uses your levels from the Quests tab; skills are not tracked.</p>
    </main>
  );
}
