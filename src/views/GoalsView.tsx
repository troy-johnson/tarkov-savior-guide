import { useEffect, useMemo, useState } from 'react';
import { GameImage } from '../components/GameImage';
import { Chip } from '../components/ui';
import { EndgamePlans } from '../components/EndgamePlans';
import { Fold } from '../components/Fold';
import { loadAchievements } from '../data/achievementData';
import {
  RARITY_ORDER, conditionState, conditionText, levelProgress, matchesAchievement, prestigeFor, rarityLabel, tickedAchievements,
  type Achievement, type AchievementFile, type CondState, type PlayerFacts, type PrestigeFile,
} from '../lib/goals';
import { GOALS_TABS, type GoalsTab } from '../lib/goalsTabs';
import { routeHash } from '../hooks/useRoute';
import { HIDEOUT_KEY, parseHideout } from '../lib/hideout';
import type { Player } from '../lib/squad';
import { LEVELS_KEY, parseLevels, taskKey } from '../lib/traderTasks';
import type { StepProgressRecord } from '../types';

// Both files load only when the page opens.
type GoalsData = { prestige: PrestigeFile; ach: AchievementFile };
let cache: GoalsData | null = null;
function useGoalsData() {
  const [data, setData] = useState<GoalsData | null>(cache);
  const [error, setError] = useState(false);
  useEffect(() => {
    if (cache) return;
    Promise.all([import('../data/prestige.json'), loadAchievements()])
      .then(([p, ach]) => { cache = { prestige: p.default as unknown as PrestigeFile, ach }; setData(cache); })
      .catch(() => setError(true));
  }, []);
  return { data, error };
}

type Props = {
  tab?: GoalsTab;
  setCheck: (record: string, id: string, checked: boolean) => void;
  players: Player[];
  me: string;
  progressByPlayer: Record<string, Record<string, StepProgressRecord>>;
  dataMode: 'regular' | 'pve';
  modeLabel: string;
  setTick: (achievementId: string, done: boolean) => void;
};

type Filter = 'all' | 'open' | 'done';
const FILTERS: Array<[Filter, string]> = [['all', 'All'], ['open', 'Not done (you)'], ['done', 'Done (you)']];
const MARK: Record<CondState, string> = { done: '✓', open: '✗', unknown: '?' };
const MARK_TITLE: Record<CondState, string> = { done: 'done', open: 'not done', unknown: 'not tracked or not set' };

function AchIcon({ id }: { id: string }) {
  return <GameImage src={`https://assets.tarkov.dev/achievement-${id}-icon.webp`} slot="row" fallback="" />;
}

// The Goals page (#/goals): prestige levels with each squad player's progress, and achievements with a tick per player.
export function GoalsView({ tab = 'plans', players, me, progressByPlayer, dataMode, modeLabel, setTick, setCheck }: Props) {
  const [filter, setFilter] = useState<Filter>('all');
  const [rarity, setRarity] = useState<string>('all');
  const [search, setSearch] = useState('');
  useEffect(() => { window.scrollTo(0, 0); }, [tab]);

  const squad = useMemo(() => (players.length ? players : [{ id: me, name: 'Me' }]).map((p) => {
    const recs = progressByPlayer[p.id] ?? {};
    const facts: PlayerFacts = {
      level: parseLevels(recs[LEVELS_KEY]?.current_note).level,
      taskDone: (id) => recs[taskKey(id)]?.status === 'done',
      hideout: parseHideout(recs[HIDEOUT_KEY]?.current_note),
    };
    return { ...p, isMe: p.id === me, facts, ticks: tickedAchievements(recs) };
  }).sort((a, b) => Number(b.isMe) - Number(a.isMe)), [players, me, progressByPlayer]);
  const mine = squad.find((p) => p.isMe) ?? squad[0];
  const multi = squad.length > 1;
  const { data, error } = useGoalsData();
  if (error) return <main className="page"><div className="crit" role="alert">Could not load the prestige and achievement data. Reload the page to try again.</div></main>;
  if (!data) return <main className="page"><p className="muted">Loading…</p></main>;
  const { prestige: prestigeData, ach: achData } = data;

  const levels = prestigeFor(prestigeData, dataMode);
  const all = achData.achievements;
  const shown = all
    .filter((a) => rarity === 'all' || a.rarity === rarity)
    .filter((a) => filter === 'all' || (filter === 'done') === mine.ticks.has(a.id))
    .filter((a) => matchesAchievement(a, search));
  const rarities = [...new Set([...RARITY_ORDER, ...all.map((a) => a.rarity)])].filter((r) => all.some((a) => a.rarity === r));
  const counts = { plans: undefined, prestige: levels.length, achievements: all.length };

  const achievementRows = (rows: Achievement[]) => (
    <ul className="achlist">
      {rows.map((a) => {
        const on = mine.ticks.has(a.id);
        const also = squad.filter((p) => !p.isMe && p.ticks.has(a.id));
        return (
          <li key={a.id} className={`achrow${on ? ' on' : ''}`}>
            <label className="achpick" title={on ? 'Done (you). Click to clear.' : 'Mark done (you)'}>
              <input type="checkbox" checked={on} onChange={() => setTick(a.id, !on)} aria-label={`${a.name}: done (you)`} />
            </label>
            <AchIcon id={a.id} />
            <div className="achbody">
              <div className="t">
                {a.name}
                <span className={`achrar ${a.rarity}`}>{rarityLabel(a.rarity)}</span>
                {a.hidden ? <Chip kind="na">Hidden</Chip> : null}
                {a.side === 'savage' ? <Chip kind="na">Scav</Chip> : a.side === 'pmc' ? <Chip kind="na">PMC</Chip> : null}
                {also.map((p) => <span key={p.id} className="chip done s2also">✓ {p.name}</span>)}
              </div>
              <div className="s">{a.description}</div>
            </div>
            <span className="achpct num" title="Share of players who have it (tarkov.dev)">{a.pct != null ? `${a.pct}%` : '–'}</span>
          </li>
        );
      })}
    </ul>
  );

  return (
    <main className="page goals" data-domain="proof">
      <div className="sectionhead">
        <h1 className="h2">Goals</h1>
        <span className="small muted">{modeLabel}.</span>
      </div>
      <nav className="railtabs goals__tabs" aria-label="Goals sections">
        {GOALS_TABS.map(([id, label]) => (
          <a key={id} href={routeHash({ view: 'goals', tab: id })} aria-current={tab === id ? 'page' : undefined}>
            {label}{counts[id] != null && <span className="railtabs__n">{counts[id]}</span>}
          </a>
        ))}
      </nav>

      {tab === 'plans' && <EndgamePlans squad={squad} mode={dataMode} me={me} progress={progressByPlayer} setCheck={setCheck} />}
      {tab === 'prestige' && <section aria-label="Prestige levels">
        <p className="small muted">Set player and trader levels in Quests. Set station levels in Hideout. Check items and skills in game.</p>
        <div className="prlevels">
          {levels.map((lv) => {
            const progress = squad.map((p) => {
              const pr = levelProgress(lv, p.facts);
              return `${multi ? `${p.name}: ` : ''}${pr.done} of ${pr.total}${pr.ready ? ' (all tracked done)' : ''}`;
            });
            return <article key={lv.level} className="card">
              <Fold title={lv.name} summary={progress.join(' · ')}>
              <table className="prconds">
                {multi ? <thead><tr><th>Needs</th>{squad.map((p) => <th key={p.id} className="n">{p.name}</th>)}</tr></thead> : null}
                <tbody>
                  {lv.conditions.map((c, i) => (
                    <tr key={i}>
                      <td>{conditionText(c)}</td>
                      {squad.map((p) => {
                        const st = conditionState(c, p.facts);
                        return <td key={p.id} className={`n prmark ${st}`} title={`${p.name}: ${MARK_TITLE[st]}`} aria-label={`${p.name}: ${MARK_TITLE[st]}`}>{MARK[st]}</td>;
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
              <details className="prrewards">
                <summary className="small">Rewards and carry-over</summary>
                <ul className="small">
                  {lv.rewards.items.map((r) => <li key={r.id}>{r.count > 1 ? `${r.count}× ` : ''}{r.name}</li>)}
                  {lv.rewards.skills.map((s) => <li key={s.name}>{s.name} skill +{s.level}</li>)}
                  {lv.rewards.cosmetics.map((c, i) => <li key={i}>{c.type}: {c.name}</li>)}
                  {lv.carry.grid || lv.carry.skillRate != null ? (
                    <li>Carry over: {lv.carry.grid ? `${lv.carry.grid[0]}×${lv.carry.grid[1]} stash space` : ''}{lv.carry.grid && lv.carry.skillRate != null ? ', ' : ''}{lv.carry.skillRate != null ? `${Math.round(lv.carry.skillRate * 100)}% of skills and weapon mastering` : ''}</li>
                  ) : null}
                </ul>
              </details>
              </Fold>
            </article>;
          })}
        </div>
        <p className="small muted">✓ done · ✗ not done · ? not tracked by the app, or not set. "All tracked done" means that nothing the app tracks is open; check the ? lines in game. A prestige also resets your character; check the full rules in game.</p>
      </section>}

      {tab === 'achievements' && <section className="card pad strip" data-domain="proof" aria-label="Achievements">
        <div className="sectionhead">
          <h3 className="h3">Achievements</h3><span className="count">{shown.length}</span>
          <span className="small muted">{squad.map((p) => `${p.name}${p.isMe && multi ? ' (you)' : ''}: ${p.ticks.size} of ${all.length}`).join(' · ')}</span>
        </div>
        <div className="questfilters s2filters">
          <span className="status small" role="radiogroup" aria-label="Show">
            {FILTERS.map(([k, label]) => (
              <button key={k} type="button" role="radio" aria-checked={filter === k} className={filter === k ? 'on' : ''} onClick={() => setFilter(k)}>{label}</button>
            ))}
          </span>
          <label className="qf"><span className="label">Rarity</span>
            <select className="field" value={rarity} onChange={(e) => setRarity(e.target.value)}>
              {['all', ...rarities].map((r) => <option key={r} value={r}>{r === 'all' ? 'Any rarity' : rarityLabel(r)}</option>)}
            </select>
          </label>
          <label className="qf grow"><span className="label">Search</span>
            <input className="field" type="search" placeholder="Name or description, for example Shturman" value={search} onChange={(e) => setSearch(e.target.value)} />
          </label>
        </div>
        {shown.length === 0 ? <p className="small muted">No achievements match.</p> : null}
        {search.trim() || rarity !== 'all' ? achievementRows(shown) : <div className="list-folds">
          {rarities.map((r) => {
            const group = shown.filter((a) => a.rarity === r);
            return group.length ? <Fold key={r} title={rarityLabel(r)} count={String(group.length)}>
              {achievementRows(group)}
            </Fold> : null;
          })}
        </div>}
        <p className="small muted">Percent: share of players who have the achievement, from tarkov.dev. Ticks are kept per game mode and sync with the squad.</p>
      </section>}
      <p className="small muted">{prestigeData.attribution} As of {prestigeData.built_at}.</p>
    </main>
  );
}
