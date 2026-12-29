import { useDeferredValue, useEffect, useMemo, useState, type ReactNode } from 'react';
import { ItemArt } from '../components/GameImage';
import { Choice } from '../components/Choice';
import { Fold } from '../components/Fold';
import { GunBench } from '../components/GunBench';
import { Toggle, WarnIcon } from '../components/ui';
import { useTaskData } from '../data/traderTaskData';
import { useGunData } from '../hooks/useGunData';
import type { Route } from '../hooks/useRoute';
import { rub } from '../lib/crafts';
import { readSetting, writeSetting } from '../lib/browserStorage';
import { ergoNeeded, flat, type Fitted } from '../lib/gunBuild';
import { GEAR, META, nextSteps, planGun, type Access, type Armory, type GunGoal, type Plan, type Step } from '../lib/gunData';
import { assemble, bill, fits, fitSight, sameBuild, type BillRow } from '../lib/gunEdit';
import { questName, slotName, traderName, unlockText, where } from '../lib/gunText';
import type { PlayMode } from '../lib/playMode';
import { QUEST_LEVELS_LINK } from '../lib/questSummaries';
import { effectiveLevels, playerLevels, taskKey } from '../lib/traderTasks';
import type { StepProgressRecord } from '../types';

// Gun builder (#/guns): pick a gun, then see its stock build, the best build that you can buy now, and the best build
// with everything unlocked. The build rule is in lib/gunBuild.ts.
type Props = { gunParam?: string; go: (r: Route) => void; progress: Record<string, StepProgressRecord>; mode: PlayMode };

const FLEA_LOCKED_KEY = 'tarkov-savior-guide-seasonal-flea-locked'; // Shared with the Items tab.
const EDITS_KEY = 'tarkov-savior-guide-gun-edits';
const GOAL_KEY = 'tarkov-savior-guide-gun-goal';
const TYPES: Array<[string, string[]]> = [
  ['Rifles', ['assault-rifle', 'assault-carbine']], ['SMGs', ['smg']], ['Marksman and sniper', ['marksman-rifle', 'sniper-rifle']],
  ['Machine guns', ['l-m-g', 's-a-w']], ['Shotguns', ['shotgun', 'revolver-shotgun']], ['Pistols', ['handgun', 'revolver-pistol']],
];
const ERGO: Array<[number, string]> = [[0, 'Auto'], [50, '50'], [60, '60'], [70, '70']];
// `sights`: the sight that the player picked for each gun.
type Saved = { minErgo: number; silenced: boolean; sights: Record<string, string> };

function loadGoal(): Saved {
  try {
    const g = JSON.parse(window.localStorage.getItem(GOAL_KEY) || '{}');
    return { minErgo: ERGO.some(([n]) => n === g.minErgo) ? g.minErgo : 0, silenced: g.silenced === true, sights: g.sights && typeof g.sights === 'object' ? g.sights : {} };
  } catch { return { minErgo: 0, silenced: false, sights: {} }; }
}

function Picker({ armory, who, go }: { armory: Armory; who: Access; go: Props['go'] }) {
  const [query, setQuery] = useState('');
  const [type, setType] = useState<string | null>(null);
  const q = useDeferredValue(query.trim().toLowerCase());
  const rows = useMemo(() => Object.entries(armory.file.guns).map(([id, g]) => {
    const start = armory.starts(id, who)[0];
    return { id, g, price: start?.offer.price ?? null, note: start ? where(armory, start.offer) : unlockText(armory, id, who) };
  }).sort((a, b) => a.g.n.localeCompare(b.g.n)), [armory, who]);
  const kinds = TYPES.find(([t]) => t === type)?.[1];
  const shown = rows.filter((r) => (!kinds || kinds.includes(r.g.k)) && (!q || `${r.g.n} ${r.g.f}`.toLowerCase().includes(q)));
  const available = shown.filter((r) => r.price != null);
  const locked = shown.filter((r) => r.price == null);
  const tiles = (list: typeof rows) => (
      <ul className="guns__grid">
        {list.map((r) => (
          <li key={r.id}>
            <button type="button" className={`guns__tile${r.price == null ? ' locked' : ''}`} title={r.g.f} onClick={() => go({ view: 'guns', gun: r.id })}>
              <span className="guns__art"><ItemArt id={r.g.d} name={r.g.n} slot="gun" /></span>
              <b>{r.g.n}</b>
              <span className="small muted">{r.price != null ? `${rub(r.price)} · ` : ''}{r.note}</span>
            </button>
          </li>
        ))}
      </ul>
  );
  const group = (title: string, list: typeof rows) => (list.length ? (
    <section className="card pad strip" data-domain="gear">
      <div className="sectionhead"><h2 className="h3">{title}</h2><span className="count">{list.length}</span></div>
      {tiles(list)}
    </section>
  ) : null);
  return (
    <>
      <div className="guns__find">
        <input className="field" type="search" aria-label="Find a gun" placeholder="Find a gun by name or caliber" value={query} onChange={(e) => setQuery(e.target.value)} />
        <span className="bringfilter" role="group" aria-label="Gun type">
          {TYPES.map(([t]) => <button key={t} type="button" aria-pressed={type === t} className={`lootchip${type === t ? ' on' : ''}`} onClick={() => setType(type === t ? null : t)}>{t}</button>)}
        </span>
      </div>
      {!q && locked.length > 0 && (
        <section className="card strip" data-domain="gear" aria-label="Locked guns">
          <Fold title="Locked" count={String(locked.length)}>{tiles(locked)}</Fold>
        </section>
      )}
      {group('You can buy now', available)}
      {q && group('Locked', locked)}
      {shown.length ? null : <p className="muted">No gun matches. Try a shorter name.</p>}
    </>
  );
}

type Shown = { ergo: number; recoilV: number; weight: number };
function Delta({ now, base, lowIsGood }: { now: number; base: number; lowIsGood?: boolean }) {
  const d = Math.round(now) - Math.round(base);
  if (!d) return <span className="small muted">same as stock</span>;
  return <span className={`small ${d < 0 === Boolean(lowIsGood) ? 'gain' : 'loss'}`}>{d > 0 ? '+' : '−'}{Math.abs(d)} from stock</span>;
}

function BuildCard({ title, note, s, base, cost, on, edited, onPick, children }: { edited?: boolean; title: string; note: string; s: Shown; base?: Shown; cost?: number; on?: boolean; onPick?: () => void; children?: ReactNode }) {
  const need = ergoNeeded(s.weight, GEAR);
  return (
    <section className={`card pad guns__build${on ? ' on' : ''}`}>
      <div><h3 className="h3">{title}</h3><span className="small muted">{note}{edited ? ' · you have an edited version' : ''}</span></div>
      <dl className="guns__stats">
        <div><dt className="label">Recoil</dt><dd><b>{Math.round(s.recoilV)}</b>{base ? <Delta now={s.recoilV} base={base.recoilV} lowIsGood /> : null}</dd></div>
        <div><dt className="label">Ergonomics</dt><dd><b>{Math.round(s.ergo)}</b>{base ? <Delta now={s.ergo} base={base.ergo} /> : null}</dd></div>
      </dl>
      <p className="small">{cost != null ? <><b>{rub(cost)}</b> · </> : null}{s.weight.toFixed(1)} kg loaded</p>
      {Math.min(s.ergo, 100) < need - 1e-6
        ? <p className="small guns__warn"><WarnIcon /> Overswings: needs {Math.ceil(need)} ergonomics at this weight.</p>
        : <p className="small muted">No overswing (needs {Math.ceil(need)}).</p>}
      {children}
      {onPick ? <button type="button" className="btn" aria-pressed={on} onClick={onPick}>{on ? 'On the workbench' : 'Put on the workbench'}</button> : null}
    </section>
  );
}

function Parts({ armory, gun, tree, access, who, title }: { armory: Armory; gun: string; tree: Fitted[]; access: Access; who: Access; title: string }) {
  const [by, setBy] = useState<'shop' | 'slot'>('shop');
  const cost = useMemo(() => bill(armory, gun, flat(tree), access), [armory, gun, tree, access]);
  const groups = new Map<string, BillRow[]>();
  for (const b of cost.rows) {
    const k = !b.offer ? 'Not sold: find it in raid' : b.offer.from === 'trader' ? traderName(armory, b.offer.trader) : where(armory, b.offer);
    groups.set(k, [...(groups.get(k) ?? []), b]);
  }
  const line = (id: string, right: ReactNode, sub?: ReactNode) => (
    <><ItemArt id={id} name={armory.name(id)} slot="tiny" /><span className="guns__part"><span className="t">{armory.fullName(id)}</span>{sub ? <span className="small muted">{sub}</span> : null}</span><span className="guns__price">{right}</span></>
  );
  const nest = (rows: Fitted[]): ReactNode => (
    <ul className="guns__tree">{rows.map((f) => <li key={f.slot}><div className="guns__line">{line(f.id, '', slotName(f.slot))}</div>{f.children.length ? nest(f.children) : null}</li>)}</ul>
  );
  return (
    <section className="card pad strip" data-domain="gear">
      <div className="sectionhead"><h2 className="h3">{title}: parts</h2><span className="count">{rub(cost.total)}</span></div>
      <Choice label="List" options={[['shop', 'Shopping list'], ['slot', 'How it fits']]} value={by} onChange={setBy} />
      {by === 'slot' ? nest(tree) : (
        <div className="guns__shops">
          {[...groups].map(([name, rows]) => (
            <div key={name}>
              <h4 className="label">{name} · {rub(rows.reduce((n, r) => n + (r.offer?.price ?? 0) * r.count, 0))}</h4>
              <ul>{rows.map((r) => (
                <li key={r.id} className="guns__line">{line(r.id, r.offer ? rub(r.offer.price * r.count) : '', [
                  r.count > 1 ? `${r.count}×` : '', r.offer?.from === 'trader' ? `Level ${r.offer.level}` : '', !armory.offer(r.id, who) ? 'locked for you' : '', r.offer?.quest ? `after ${questName(armory, r.offer.quest)}` : '',
                ].filter(Boolean).join(' · '))}</li>
              ))}</ul>
            </div>
          ))}
          {cost.kept.length ? (
            <div>
              <h4 className="label">Comes with the gun · keep on</h4>
              <ul>{cost.kept.map((id, i) => <li key={`${id}${i}`} className="guns__line">{line(id, '')}</li>)}</ul>
            </div>
          ) : null}
        </div>
      )}
    </section>
  );
}

const stepText = (a: Armory, s: Step) => (s.kind === 'level' ? `${traderName(a, s.trader)} level ${s.level}` : s.kind === 'quest' ? `Quest: ${questName(a, s.quest)}` : 'Flea market opens');

// Tries each single unlock, one at a time, so the page stays usable while it works.
function useUpgrades(armory: Armory, gun: string, who: Access, goal: GunGoal, now: Plan | null) {
  const [out, setOut] = useState<{ rows: Array<{ step: Step; plan: Plan }>; done: boolean }>({ rows: [], done: false });
  useEffect(() => {
    setOut({ rows: [], done: false });
    if (!now) return;
    const steps = nextSteps(armory, gun, who);
    const rows: Array<{ step: Step; plan: Plan }> = [];
    let timer = 0;
    const run = () => {
      const s = steps.pop();
      if (!s) {
        const gain = (p: Plan) => (Number(p.sight != null) - Number(now.sight != null)) * 1000 + (Number(p.silenced === goal.silenced) - Number(now.silenced === goal.silenced)) * 800
          + (Number(p.build.reached) - Number(now.build.reached)) * 500
          + (p.build.reached ? now.build.recoilV - p.build.recoilV : p.build.ergo - now.build.ergo);
        setOut({ rows: rows.filter((r) => gain(r.plan) >= 0.5).sort((a, b) => gain(b.plan) - gain(a.plan)).slice(0, 3), done: true });
        return;
      }
      const plan = planGun(armory, gun, s.who, goal);
      if (plan) rows.push({ step: s.step, plan });
      timer = window.setTimeout(run, 0);
    };
    timer = window.setTimeout(run, 50);
    return () => window.clearTimeout(timer);
  }, [armory, gun, who, goal, now]);
  return out;
}

// The player's own changes to a build, saved in this browser for each gun and start build.
type StartKey = 'stock' | 'now' | 'meta';
function readEdits(): Record<string, Fitted[]> {
  try { return JSON.parse(window.localStorage.getItem(EDITS_KEY) || '{}') ?? {}; } catch { return {}; }
}

function GunPage({ armory, gun, who, goal, onSight }: { armory: Armory; gun: string; who: Access; goal: GunGoal; onSight: (id: string | null) => void }) {
  const g = armory.file.guns[gun];
  const stock = useMemo(() => armory.stock(gun), [armory, gun]);
  const now = useMemo(() => planGun(armory, gun, who, goal), [armory, gun, who, goal]);
  const meta = useMemo(() => planGun(armory, gun, META, goal), [armory, gun, goal]);
  const [pick, setPick] = useState<StartKey>('now');
  const stockTree = useMemo(() => assemble(armory, gun, stock.parts) ?? [], [armory, gun, stock]);
  const [edits, setEdits] = useState(readEdits);
  // Each set of choices has its own edits, so a new choice shows the best build for it.
  const keyFor = (k: StartKey, sight = goal.sight) => (k === 'stock' ? `${gun} stock` : [gun, k, goal.minErgo, goal.silenced ? 'silenced' : 'loud', sight ?? ''].join(' '));
  const edit = (k: StartKey) => { const t = edits[keyFor(k)]; return Array.isArray(t) && fits(armory, gun, t) ? t : null; };
  const saveEdit = (key: string, t: Fitted[] | null) => {
    const next = { ...readEdits() };
    if (t) next[key] = t; else delete next[key];
    window.localStorage.setItem(EDITS_KEY, JSON.stringify(next));
    setEdits(next);
  };
  const setEdit = (t: Fitted[]) => saveEdit(keyFor(tab), sameBuild(t, start) ? null : t);
  const pickSight = (id: string | null) => {
    // On an edited build, put the sight on that build. If not, find the best build again with the sight.
    const next = tab === 'stock' || tree !== start ? fitSight(armory, gun, tree, id, access) : null;
    if (tab === 'stock') { if (next) setEdit(next); return; }
    saveEdit(keyFor(tab, id), next);
    onSight(id);
  };
  const up = useUpgrades(armory, gun, who, goal, now);
  const tab: StartKey = pick === 'now' && !now ? (meta ? 'meta' : 'stock') : pick;
  const start = (tab === 'now' ? now?.build.tree : tab === 'meta' ? meta?.build.tree : null) ?? stockTree;
  const tree = edit(tab) ?? start;
  const access = tab === 'meta' ? META : who;
  const title = tab === 'now' ? 'Best now' : tab === 'meta' ? 'Meta' : 'Stock';
  const cost = (p: Plan, w: Access) => bill(armory, gun, p.build.parts, w).total;
  const miss = (p: Plan) => (
    <>
      {goal.sight && !p.sight ? <p className="small guns__warn"><WarnIcon /> {armory.name(goal.sight)} does not fit with these parts.</p> : null}
      {goal.silenced && !p.silenced ? <p className="small guns__warn"><WarnIcon /> No silencer that you can get fits this gun.</p> : null}
      {!goal.silenced && p.silenced ? <p className="small muted">This gun always has a silencer.</p> : null}
      {goal.minErgo && p.build.ergo < goal.minErgo - 1e-6 ? <p className="small guns__warn"><WarnIcon /> Cannot reach {goal.minErgo} ergonomics. This is the closest build.</p> : null}
    </>
  );
  return (
    <>
      <div><h2 className="h1">{g.n}</h2><p className="muted guns__sub">{g.f} · {g.rpm} rounds a minute · {g.auto ? 'full auto' : 'no full auto'}</p></div>
      <div className="guns__builds">
        <BuildCard title="Stock" note="As it comes" s={stock} cost={bill(armory, gun, stock.parts, who).total} on={tab === 'stock'} edited={edit('stock') != null} onPick={() => setPick('stock')} />
        {now ? <BuildCard title="Best now" note="With your unlocks" s={now.build} base={stock} cost={cost(now, who)} on={tab === 'now'} edited={edit('now') != null} onPick={() => setPick('now')}>{miss(now)}</BuildCard>
          : <section className="card pad guns__build"><h3 className="h3">Best now</h3><p>You cannot buy this gun yet.</p><p className="small"><b>To unlock it:</b> {unlockText(armory, gun, who)}</p></section>}
        {meta ? <BuildCard title="Meta" note="Everything unlocked, flea market open" s={meta.build} base={stock} cost={cost(meta, META)} on={tab === 'meta'} edited={edit('meta') != null} onPick={() => setPick('meta')}>{miss(meta)}</BuildCard>
          : <section className="card pad guns__build"><h3 className="h3">Meta</h3><p>No trader or flea offer sells this gun.</p></section>}
      </div>
      <GunBench key={tab} armory={armory} gun={gun} tree={tree} start={start} title={title} who={who} access={access} startKey={keyFor(tab)} onChange={setEdit} onSight={pickSight} />
      <Parts armory={armory} gun={gun} tree={tree} access={access} who={who} title={`${title}${tree === start ? '' : ' (edited)'}`} />
        <section className="card pad" data-domain="quest">
          <div className="sectionhead"><h2 className="h3">Next upgrade for Best now</h2></div>
          {!now ? <p>Unlock the gun first: {unlockText(armory, gun, who)}.</p>
            : !up.done ? <p className="muted">Checking your unlocks…</p>
            : up.rows.length ? <ol className="guns__ups">{up.rows.map((r) => (
              <li key={stepText(armory, r.step)}><b>{stepText(armory, r.step)}</b><span className="small">Recoil {Math.round(now.build.recoilV)} → {Math.round(r.plan.build.recoilV)}, ergonomics {Math.round(now.build.ergo)} → {Math.round(r.plan.build.ergo)}, {rub(r.plan.total)}</span></li>
            ))}</ol>
            : <p>No single unlock makes this build clearly better.</p>}
        </section>
    </>
  );
}

export function GunsView({ gunParam, go, progress, mode }: Props) {
  const { armory, error } = useGunData(mode);
  const { data: tasks, error: taskError } = useTaskData(mode);
  const [goal, setGoalState] = useState(loadGoal);
  const setGoal = (g: Saved) => { writeSetting(GOAL_KEY, JSON.stringify(g)); setGoalState(g); };
  const [fleaLocked, setFleaLockedState] = useState(() => readSetting(FLEA_LOCKED_KEY) !== '0');
  const setFleaLocked = (on: boolean) => { writeSetting(FLEA_LOCKED_KEY, on ? '1' : '0'); setFleaLockedState(on); };
  const seasonal = mode === 'seasonal';

  // The levels that the player set, or the lowest levels that their quests show.
  const mine = useMemo(() => {
    if (!armory || !tasks) return null;
    const eff = effectiveLevels(tasks.tasks, (id) => progress[taskKey(id)]?.status ?? 'not_started', playerLevels((k) => progress[k]));
    const ids = armory.shopFile.traderIds;
    const who: Access = {
      ll: Object.fromEntries(ids.map((t) => [t, eff.ll(t)])), level: eff.level,
      taskDone: (id) => progress[taskKey(id)]?.status === 'done', flea: !(seasonal && fleaLocked),
    };
    return { who, levelSet: eff.levelSet, set: ids.some((t) => eff.llSet(t)) };
  }, [armory, tasks, progress, seasonal, fleaLocked]);

  const sight = (gunParam && goal.sights[gunParam]) || null;
  const gunGoal = useMemo((): GunGoal => ({ minErgo: goal.minErgo, silenced: goal.silenced, sight: sight && armory?.file.parts[sight] ? sight : null }), [goal.minErgo, goal.silenced, sight, armory]);
  const setSight = (id: string | null) => { const { [gunParam ?? '']: _, ...rest } = goal.sights; setGoal({ ...goal, sights: id && gunParam ? { ...rest, [gunParam]: id } : rest }); };

  useEffect(() => { window.scrollTo(0, 0); }, [gunParam]);

  if (error || taskError) return <main className="page"><div className="crit" role="alert">Could not load the gun data. Reload the page to try again.</div></main>;
  if (!armory || !mine) return <main className="page"><p className="muted">Loading guns…</p></main>;
  const gun = gunParam && armory.file.guns[gunParam] ? gunParam : null;
  const { who } = mine;

  return (
    <main className="page guns" data-domain="gear">
      <div className="sectionhead">
        <h1 className="h2">Gun builder</h1>
        {gun ? <a className="btn" href="#/guns">Change gun</a> : <span className="small muted">Pick a gun to see the best build that you can buy now.</span>}
      </div>
      {mine.set ? null : <div className="caution"><WarnIcon dark /><div><b>Trader levels not set.</b> Best now counts only what your quests show. <a href={QUEST_LEVELS_LINK}>Set your levels on the Quests tab</a>.</div></div>}
      <div className="card pad guns__controls">
        {gun ? <Choice label="Minimum ergonomics" options={ERGO} value={goal.minErgo} onChange={(minErgo) => setGoal({ ...goal, minErgo })} /> : null}
        {gun ? <Choice label="Silencer" options={[[false, 'Not silenced'], [true, 'Silenced']] as const} value={goal.silenced} onChange={(silenced) => setGoal({ ...goal, silenced })} /> : null}
        {seasonal ? <Toggle on={fleaLocked} label="Flea market locked" onChange={setFleaLocked} /> : null}
        <p className="small muted">
          Your levels: player {who.level} · {armory.sellers.map((t) => `${t.name} ${who.ll[t.id]}`).join(' · ')}
        </p>
      </div>
      {gun ? <GunPage key={gun} armory={armory} gun={gun} who={who} goal={gunGoal} onSight={setSight} /> : <Picker armory={armory} who={who} go={go} />}
      <p className="small muted">
        The best build has the lowest recoil without overswing. Paying 200,000 ₽ more must take off at least 1% of the gun's recoil. Overswing starts when weight × (1 − ergonomics) is more than 3 kg, with {GEAR * 100}% less ergonomics from armor. This rule comes from the
        community, not from Battlestate. Magazines hold 30 rounds where possible. Barters and crafts count only for Meta.
        {' '}{armory.file.attribution} Prices as of {armory.shopFile.updated_at.replace('T', ' ').replace('Z', '')} UTC.{seasonal ? ' Seasonal flea prices are mostly PvP prices.' : ''}
      </p>
    </main>
  );
}
