import { useEffect, useMemo, useState } from 'react';
import type { ConfirmOptions } from '../components/ConfirmDialog';
import { Fold } from '../components/Fold';
import { LevelPlan } from '../components/LevelPlan';
import { QuestBlockers } from '../components/QuestBlockers';
import { TaskCard, xpText } from '../components/TaskCard';
import { Chip, Toggle } from '../components/ui';
import { GameImage } from '../components/GameImage';
import { useImageData } from '../hooks/useGameImages';
import { wikiThumb } from '../lib/gameImages';
import type { Route } from '../hooks/useRoute';
import { RAID_MAPS, mapSlug } from '../lib/maps';
import type { Player } from '../lib/squad';
import {
  ANY_MAP, LEVELS_KEY, isStandardTask, loyaltyNeeds, openPrerequisiteTasks, parseLevels, playerLevels, taskGroups, taskKey,
  type PlayerLevels, type TaskStatus, type TraderTask, type TraderTaskFile,
} from '../lib/traderTasks';
import type { StepProgressRecord } from '../types';
import { useTaskData } from '../data/traderTaskData';
import { QuestCatchup } from '../components/QuestCatchup';
import type { PlayMode } from '../lib/playMode';
import type { Change } from '../lib/questHistory';
import { levelsSummary } from '../lib/questSummaries';
import { compareSquadQuests, evaluateQuestPlayers, questRow, type TaskRow } from '../lib/squadQuests';
import { SquadCatchupView } from './SquadCatchupView';

type Props = {
  profile: string;
  connected: boolean;
  // The header game mode. The quest list follows it (Seasonal: the PvP list plus the season's quests).
  mode: PlayMode;
  importQuests: (changes: Change[]) => () => boolean;
  players: Player[];
  me: string;
  progressByPlayer: Record<string, Record<string, StepProgressRecord>>;
  mapSlugParam?: string;
  taskParam?: string;
  go: (r: Route) => void;
  setTaskStatus: (taskId: string, status: TaskStatus, playerId?: string) => void;
  setTaskStatuses: (taskIds: string[], status: TaskStatus, playerId?: string) => void;
  ask: (o: ConfirmOptions) => Promise<boolean>;
  setLevels: (levels: PlayerLevels) => void;
};

const GROUPS = [...RAID_MAPS, ANY_MAP];
const FILTER_KEY = 'tarkov-savior-guide-quest-filters';
type Filters = { trader: string; kappaOnly: boolean; showCheck: boolean; showSquad: boolean; showLocked: boolean; showDone: boolean; showExtra: boolean };
const defaultFilters: Filters = { trader: '', kappaOnly: false, showCheck: false, showSquad: false, showLocked: false, showDone: false, showExtra: false };

// Trader loyalty levels that gate at least one quest, in the trader order of the data.
function loyaltyTraders(data: TraderTaskFile) {
  const ids = new Set(data.tasks.flatMap((t) => loyaltyNeeds(t).map((n) => n.trader)));
  return Object.keys(data.traders).filter((id) => ids.has(id));
}

function LevelsPanel({ data, mine, squad, onChange, expanded }: {
  data: TraderTaskFile;
  mine: PlayerLevels;
  squad: Array<{ name: string; isMe: boolean; levels: PlayerLevels }>;
  onChange: (l: PlayerLevels) => void;
  expanded: boolean;
}) {
  const ids = loyaltyTraders(data);
  const set = (patch: PlayerLevels) => onChange({ level: mine.level, ll: { ...(mine.ll ?? {}) }, side: mine.side, karma: mine.karma, ...patch });
  const missing = ids.filter((id) => mine.ll?.[id] == null).length + (mine.level == null ? 1 : 0) + (mine.side ? 0 : 1);
  const summary = levelsSummary(mine, ids);
  return (
    <Fold title="Your levels" summary={summary.text} attention={summary.attention} storageKey="quest-levels" forcedOpen={expanded}>
      <p className="small muted">{missing ? `${missing} not set. Quests stay locked until you set the level they need. Leave a trader blank if you have not unlocked them.` : 'Quests that need a higher level are locked.'}</p>
      <div className="levels__row">
        <label className="qf narrow"><span className="label">Side</span>
          <select className="field" value={mine.side ?? ''} onChange={(e) => set({ side: (e.target.value || undefined) as PlayerLevels['side'] })}>
            <option value="">?</option><option value="USEC">USEC</option><option value="BEAR">BEAR</option>
          </select>
        </label>
        <label className="qf narrow"><span className="label">Player level</span>
          <input className="field" type="number" min={1} max={79} inputMode="numeric" placeholder="Not set" value={mine.level ?? ''}
            onChange={(e) => { const n = parseInt(e.target.value, 10); set({ level: Number.isFinite(n) && n > 0 ? n : undefined }); }} />
        </label>
        <label className="qf narrow"><span className="label">Fence rep</span>
          <input key={mine.karma ?? ''} className="field" type="number" step={0.01} inputMode="decimal" placeholder="Not set" defaultValue={mine.karma ?? ''}
            onBlur={(e) => { const n = parseFloat(e.target.value); const karma = Number.isFinite(n) ? n : undefined; if (karma !== mine.karma) set({ karma }); }} />
        </label>
        {ids.map((id) => (
          <label key={id} className="qf ll"><span className="label">{data.traders[id]?.name ?? id}</span>
            <select className="field" value={mine.ll?.[id] ?? ''} onChange={(e) => {
              const ll = { ...(mine.ll ?? {}) };
              if (e.target.value) ll[id] = Number(e.target.value); else delete ll[id];
              set({ ll });
            }}>
              <option value="">LL ?</option>{[1, 2, 3, 4].map((n) => <option key={n} value={n}>LL{n}</option>)}
            </select>
          </label>
        ))}
      </div>
      {squad.length > 1 ? (
        <p className="small muted">
          {squad.filter((p) => !p.isMe).map((p) => `${p.name}: ${p.levels.side ?? 'side not set'}, ${p.levels.level ? `level ${p.levels.level}` : 'level not set'}, ${Object.keys(p.levels.ll ?? {}).length} of ${ids.length} trader levels set`).join(' · ')}.
          {' '}Each player sets their own levels on their own device.
        </p>
      ) : null}
    </Fold>
  );
}

export function QuestsView({ players, me, progressByPlayer, mapSlugParam, taskParam, go, setTaskStatus, setTaskStatuses, ask, setLevels, mode, profile, connected, importQuests }: Props) {
  const { data, error } = useTaskData(mode);
  const [filters, setFiltersState] = useState<Filters>(() => {
    try { return { ...defaultFilters, ...JSON.parse(window.localStorage.getItem(FILTER_KEY) ?? '{}') }; } catch { return defaultFilters; }
  });
  const setFilter = <K extends keyof Filters>(k: K, v: Filters[K]) => setFiltersState((f) => {
    const n = { ...f, [k]: v };
    try { window.localStorage.setItem(FILTER_KEY, JSON.stringify(n)); } catch { /* Keep filters for this visit. */ }
    return n;
  });
  const [search, setSearch] = useState('');
  const direct = mapSlugParam === 'search' ? taskParam : undefined;
  const showLevels = mapSlugParam === '!' && taskParam === 'levels';
  const showCatchup = mapSlugParam === 'catch-up';
  const showSquadCatchup = mapSlugParam === 'squad';
  useEffect(() => {
    if (showLevels || showCatchup) window.scrollTo(0, 0);
  }, [showLevels, showCatchup]);
  useEffect(() => {
    if (direct && data) setSearch(data.tasks.find(t => t.id === direct)?.name ?? '');
  }, [direct, data]);

  const questPlayers = useMemo(() => {
    if (!data) return [];
    const list = players.length ? players : [{ id: me, name: 'Me' }];
    return evaluateQuestPlayers(data, list, me, (id, key) => progressByPlayer[id]?.[key]);
  }, [data, players, progressByPlayer, me]);
  const rows = useMemo(() => data && !showSquadCatchup
    ? data.tasks.map((task) => questRow(task, questPlayers, me)) : [], [data, me, questPlayers, showSquadCatchup]);
  const comparisons = useMemo(() => data && players.length > 1
    ? compareSquadQuests(data.tasks, questPlayers, filters.showExtra) : [], [data, players.length, questPlayers, filters.showExtra]);

  const squadLevels = (players.length ? players : [{ id: me, name: 'Me' }]).map((p) => ({
    name: p.name, isMe: p.id === me, levels: parseLevels(progressByPlayer[p.id]?.[LEVELS_KEY]?.current_note),
  }));
  const myLevels = squadLevels.find((p) => p.isMe)?.levels ?? {};
  const planPlayers = useMemo(() => (players.length ? players : [{ id: me, name: 'Me' }]).map((p) => ({
    id: p.id, name: p.name, isMe: p.id === me,
    statusOf: (id: string) => (progressByPlayer[p.id]?.[taskKey(id)]?.status ?? 'not_started') as TaskStatus,
    levels: playerLevels((key) => progressByPlayer[p.id]?.[key]),
  })), [players, me, progressByPlayer]);

  const visible = (r: TaskRow) =>
    (filters.showExtra || isStandardTask(r))
    && (!myLevels.side || !r.faction || r.faction === myLevels.side)
    && (!filters.kappaOnly || r.kappa)
    && (!filters.trader || r.trader === filters.trader);

  const imgData = useImageData();
  const summaries = useMemo(() => GROUPS.map((g) => {
    const all = rows.filter((r) => visible(r) && taskGroups(r).includes(g));
    const here = filters.showSquad ? all.filter((r) => !r.squadOnly) : all;
    const available = here.filter((r) => r.isAvailable);
    return {
      map: g, available, squad: all.filter((r) => r.squadOnly), xp: available.reduce((n, r) => n + r.xp, 0),
      gated: here.filter((r) => r.isGated && !r.isDone),
      locked: here.filter((r) => !r.isAvailable && !r.isGated && !r.isDone),
      done: here.filter((r) => r.isDone),
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [rows, filters]);

  const raidSummaries = summaries.filter((s) => s.map !== ANY_MAP);
  const best = [...raidSummaries].sort((a, b) => b.xp - a.xp)[0];
  const map = GROUPS.find((g) => mapSlug(g) === mapSlugParam) ?? (best?.xp ? best.map : raidSummaries[0]?.map) ?? ANY_MAP;
  const summary = summaries.find((s) => s.map === map)!;

  const q = search.trim().toLowerCase();
  const matches = (r: TaskRow) => !q || r.name.toLowerCase().includes(q) || (r.line && (r.line === 'UNTAR' ? 'untar control' : r.line.toLowerCase()).includes(q)) || r.objectives.some((o) => o.text.toLowerCase().includes(q));
  const byXp = (a: TaskRow, b: TaskRow) => Number(b.focus.status === 'in_progress') - Number(a.focus.status === 'in_progress') || b.xp - a.xp || a.name.localeCompare(b.name);
  const byLevel = (a: TaskRow, b: TaskRow) => a.minLevel - b.minLevel || a.name.localeCompare(b.name);
  // A search looks through every map, so you can find any quest by name (for example to mark it Active).
  const searching = Boolean(q);
  const pool = searching ? rows.filter(r => r.id === direct || visible(r)) : null;
  const available = pool ? pool.filter((r) => r.isAvailable && matches(r)).sort(byXp) : summary ? summary.available.filter(matches).sort(byXp) : [];
  const gated = pool ? pool.filter((r) => r.isGated && !r.isDone && matches(r)).sort(byXp) : summary ? summary.gated.filter(matches).sort(byXp) : [];
  const locked = pool ? pool.filter((r) => !r.isAvailable && !r.isGated && !r.isDone && matches(r)).sort(byLevel) : summary ? summary.locked.filter(matches).sort(byLevel) : [];
  const done = pool ? pool.filter((r) => r.isDone && matches(r)).sort(byLevel) : summary ? summary.done.filter(matches).sort(byLevel) : [];

  const squadCan = pool ? [] : summary ? summary.squad.filter(matches).sort(byXp) : [];

  const open = (taskId: string | null) => go({ view: 'quests', map: mapSlug(map), task: taskId ?? undefined });
  const traders = data?.traders ?? {};
  const traderIds = useMemo(() => [...new Set((data?.tasks ?? []).map((t) => t.trader))].sort((a, b) => (traders[a]?.name ?? '').localeCompare(traders[b]?.name ?? '')),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [data]);

  // Open a linked task: scroll it into view once the list is drawn.
  useEffect(() => {
    if (taskParam && !showLevels && !showSquadCatchup) document.getElementById(`task-${taskParam}`)?.scrollIntoView({ block: 'nearest' });
  }, [taskParam, showLevels, showSquadCatchup, data, direct && search === data?.tasks.find(t => t.id === direct)?.name]);

  if (error) return <main className="page"><div className="crit" role="alert">{error}</div></main>;
  if (!data) return <main className="page"><p className="muted">Loading quests…</p></main>;

  // Marking a quest done offers to mark the earlier quests in its chain done too (catching up).
  const setStatus = async (r: TraderTask, status: TaskStatus, pid: string) => {
    const prog = progressByPlayer[pid] ?? {};
    const statusOf = (id: string) => (prog[taskKey(id)]?.status ?? 'not_started') as TaskStatus;
    // Done or Active: every quest before it in the chain must be complete in game, so offer to mark them done.
    const now = statusOf(r.id);
    const earlier = (status === 'done' && now !== 'done') || (status === 'in_progress' && now === 'not_started') ? openPrerequisiteTasks(data.tasks, r.id, statusOf) : [];
    if (earlier.length) {
      const who = players.length > 1 ? ` (${players.find((p) => p.id === pid)?.name ?? 'player'})` : '';
      const verb = status === 'done' ? 'finished' : 'have';
      const all = await ask({
        title: 'Mark earlier quests done too?',
        body: `${r.name}${who}\n\n${earlier.length} earlier quest${earlier.length === 1 ? ' in this chain is' : 's in this chain are'} not done. If you ${verb} this quest in game, you finished ${earlier.length === 1 ? 'it' : 'them'}.`,
        okLabel: `Mark ${earlier.length} earlier quest${earlier.length === 1 ? '' : 's'} done`, cancelLabel: status === 'done' ? 'Only this quest' : 'Only set Active',
      });
      if (all) {
        setTaskStatuses(earlier, 'done', pid);
        setTaskStatus(r.id, status, pid);
        return;
      }
    }
    setTaskStatus(r.id, status, pid);
  };

  const credit = (
    <p className="small muted quests__note">
      {mode === 'pve' ? 'PvE' : 'PvP'} quest data from tarkov.dev, as of {data.built_at}. The End of the Line quests and Christmas Dinner are added by hand from the Escape from Tarkov Wiki, outputlag.com and tarkov.help, as of 2026-12-27.{mode === 'seasonal' ? ' The Twitch drop quests are from tarkov.help. The UNTAR Control quests are added by hand from the Escape from Tarkov Wiki and tarkov-changes.com, as of 2026-12-27. Quests with unknown goals show only a name.' : ''}{mode === 'pve' ? ' PvE has its own Arena quests and a few changed quests; switch the game mode in the header for the PvP list.' : ''} Loyalty tabs from the Escape from Tarkov Wiki (CC BY-NC-SA) and szepiz/tarkov-quest-data (CC0). Objective markers: tarkov.dev, with position fixes and false markers removed by szepiz/tarkov-quest-data (CC0). If the game offers a quest that shows here as locked, mark it Active.
    </p>
  );

  if (showSquadCatchup) return (
    <SquadCatchupView key={`${me}:${profile}:${mode}`} data={data} players={questPlayers} comparisons={comparisons} traderIds={traderIds}
      trader={filters.trader} kappaOnly={filters.kappaOnly} showExtra={filters.showExtra}
      setTrader={(v) => setFilter('trader', v)} setKappa={(v) => setFilter('kappaOnly', v)} setExtra={(v) => setFilter('showExtra', v)}
      taskParam={taskParam} go={go} setStatus={setStatus} credit={credit} />
  );

  const card = (r: TaskRow) => (
    <TaskCard key={r.id} row={r} map={map} open={taskParam === r.id} traders={traders}
      onOpen={(o) => open(o ? r.id : null)} setStatus={(s, p) => void setStatus(r, s, p)} />
  );

  return (
    <main className="page quests" data-domain="quest">
      <section className="pick">
        <div className="sectionhead">
          <h1 className="h2">Trader quests by map</h1>
          {mode === 'pve' ? <Chip kind="ev">PvE quest list</Chip> : null}
          <span className="small muted">Quests that you can take now, and their XP. A quest with objectives on more than one map is listed on each map.</span>
        </div>
        {comparisons.length > 1 ? (
          <a className="btn squad-catchup__entry" href="#/quests/squad">
            Squad catch-up{comparisons.map((p) => ` · ${p.isMe ? 'You' : p.name} ${p.quests.length}`).join('')}
          </a>
        ) : null}
        <nav className="mapchips" aria-label="Maps">
          {summaries.map((s) => (
            <a key={s.map} href={`#/quests/${mapSlug(s.map)}`} className={`mapchip${s.available.length ? '' : ' zero'}`} aria-current={s.map === map ? 'true' : undefined}>
              <GameImage src={wikiThumb(imgData?.maps[s.map], 360)} slot="chip" fallback="" whenOff={null} eager />
              {best && s.map === best.map && best.xp ? <span className="best">★ Most XP</span> : null}
              <span className="n">{s.map}</span>
              <span className="c"><b>{s.available.length} now</b> · {xpText(s.xp)} XP{s.gated.length ? ` · ${s.gated.length} to check` : ''}</span>
            </a>
          ))}
        </nav>
      </section>

      <section className="card questfolds" data-domain="quest" aria-label="Quest setup and advice">
        <LevelsPanel data={data} mine={myLevels} squad={squadLevels} onChange={setLevels} expanded={showLevels} />
        <LevelPlan data={data} players={planPlayers} />
        <QuestBlockers data={data} players={planPlayers} />
        <QuestCatchup key={`${me}:${profile}:${mode}`} data={data} mode={mode} player={profile} expanded={showCatchup}
          connected={connected} status={id => progressByPlayer[me]?.[taskKey(id)]?.status ?? 'not_started'} apply={importQuests} />
      </section>

      <section className="questfilters card pad" aria-label="Filters">
        <label className="qf"><span className="label">Trader</span>
          <select className="field" value={filters.trader} onChange={(e) => setFilter('trader', e.target.value)}>
            <option value="">All traders</option>
            {traderIds.map((id) => <option key={id} value={id}>{traders[id]?.name ?? id}</option>)}
          </select>
        </label>
        <label className="qf grow"><span className="label">Search</span>
          <input className="field" type="search" placeholder="All maps" title="Search quest names and objectives on all maps" value={search} onChange={(e) => setSearch(e.target.value)} />
        </label>
        <div className="qf toggles">
          <Toggle on={filters.kappaOnly} label="Kappa only" onChange={(v) => setFilter('kappaOnly', v)} />
          <Toggle on={filters.showExtra} label="Arena and prestige" onChange={(v) => setFilter('showExtra', v)} />
        </div>
      </section>

      <div className="maphead">
        <h2 className="h1">{searching ? 'Search, all maps' : map}</h2>
        <span className="chip avail">{available.length} quest{available.length === 1 ? '' : 's'} now · {xpText(available.reduce((n, r) => n + r.xp, 0))} XP</span>
        <span className="spacer" />
        {squadCan.length ? <Toggle on={filters.showSquad} label={`Squad can take (${squadCan.length})`} onChange={(v) => setFilter('showSquad', v)} /> : null}
        {gated.length ? <Toggle on={filters.showCheck} label={`Check in game (${gated.length})`} onChange={(v) => setFilter('showCheck', v)} /> : null}
        <Toggle on={filters.showLocked} label={`Show locked (${locked.length})`} onChange={(v) => setFilter('showLocked', v)} />
        <Toggle on={filters.showDone} label={`Show done (${done.length})`} onChange={(v) => setFilter('showDone', v)} />
      </div>

      <div className="jlist">
        {available.map(card)}
        {available.length === 0 ? <p className="small muted">No quests to take {searching ? 'now that match the search' : `on ${map} now`}.{locked.length && !filters.showLocked ? ` ${locked.length} open later.` : ''}</p> : null}
      </div>
      {filters.showSquad && squadCan.length ? (
        <section className="jsection quests__more">
          <h3 className="h3">Squad can take</h3>
          <p className="small muted">You cannot take these quests now, but someone in your squad can.</p>
          <div className="jlist">{squadCan.map(card)}</div>
        </section>
      ) : null}
      {(filters.showCheck || searching) && gated.length ? (
        <section className="jsection quests__more">
          <h3 className="h3">Check in game</h3>
          <p className="small muted">Every other prerequisite is met, but the app does not know the last gate of these quests: a loyalty gate it cannot match to a tab, a step that it does not track, or an unlock that nobody has published. If the trader offers the quest, mark it Active.</p>
          <div className="jlist">{gated.map(card)}</div>
        </section>
      ) : null}
      {(filters.showLocked || searching) && locked.length ? (
        <section className="jsection quests__more">
          <h3 className="h3">Locked</h3>
          <div className="jlist">{locked.map(card)}</div>
        </section>
      ) : null}
      {(filters.showDone || searching) && done.length ? (
        <section className="jsection quests__more">
          <h3 className="h3">Done</h3>
          <div className="jlist">{done.map(card)}</div>
        </section>
      ) : null}

      {credit}
    </main>
  );
}
