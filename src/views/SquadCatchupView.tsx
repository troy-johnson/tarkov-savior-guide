import { useState, type ReactNode } from 'react';
import { Fold } from '../components/Fold';
import { TaskCard } from '../components/TaskCard';
import { Chip, Toggle } from '../components/ui';
import type { Route } from '../hooks/useRoute';
import { RAID_MAPS } from '../lib/maps';
import { catchupSections, questRow, type compareSquadQuests, type evaluateQuestPlayers, type TaskRow } from '../lib/squadQuests';
import { ANY_MAP, taskGroups, type TaskStatus, type TraderTask, type TraderTaskFile } from '../lib/traderTasks';

type Props = {
  data: TraderTaskFile;
  players: ReturnType<typeof evaluateQuestPlayers>;
  comparisons: ReturnType<typeof compareSquadQuests>;
  traderIds: string[];
  trader: string;
  kappaOnly: boolean;
  showExtra: boolean;
  setTrader: (trader: string) => void;
  setKappa: (on: boolean) => void;
  setExtra: (on: boolean) => void;
  taskParam?: string;
  go: (route: Route) => void;
  setStatus: (task: TraderTask, status: TaskStatus, playerId: string) => Promise<void>;
  credit: ReactNode;
};

function CatchupSection({ title, count, folded, openTask, children }: {
  title: string; count: number; folded?: boolean; openTask?: boolean; children: ReactNode;
}) {
  if (!count && title !== 'Can do now') return null;
  return (
    <section className="quests__more" aria-label={title}>
      {folded ? <div className="card"><Fold title={title} count={String(count)} forcedOpen={openTask}>{children}</Fold></div> : (
        <>
          <div className="maphead"><h2 className="h3">{title}</h2><Chip kind={title === 'Can do now' ? 'avail' : undefined}>{count}</Chip></div>
          {children}
        </>
      )}
    </section>
  );
}

export function SquadCatchupView({
  data, players, comparisons, traderIds, trader, kappaOnly, showExtra,
  setTrader, setKappa, setExtra, taskParam, go, setStatus, credit,
}: Props) {
  const [playerId, setPlayerId] = useState('');
  const [map, setMap] = useState('');
  const ranked = [...comparisons].sort((a, b) => b.quests.length - a.quests.length || Number(b.isMe) - Number(a.isMe));
  const selected = ranked.find((p) => p.id === playerId)
    ?? ranked.find((p) => taskParam && p.quests.some((task) => task.id === taskParam)) ?? ranked[0];
  const header = (
    <div className="sectionhead">
      <h1 className="h2">Squad catch-up</h1>
      <a className="btn" href="#/quests" onClick={() => window.scrollTo(0, 0)}>← Quests by map</a>
    </div>
  );

  if (players.length < 2) return (
    <main className="page quests" data-domain="quest">
      {header}
      <p className="muted">Squad catch-up needs at least two players in a squad.</p>
    </main>
  );

  const goToTask = (task?: string) => go({ view: 'quests', map: 'squad', task });
  const rows = selected.quests.map((task) => questRow(task, players, selected.id));
  const matching = rows.filter((r) => (!trader || r.trader === trader) && (!kappaOnly || r.kappa));
  const visible = matching.filter((r) => !map || taskGroups(r).includes(map));
  const sections = catchupSections(visible, data.tasks);
  const mapsWithQuests = new Set(rows.flatMap(taskGroups));
  const maps = ['', ...RAID_MAPS, ANY_MAP].filter((m) => !m || m === map || mapsWithQuests.has(m));
  const ready = matching.filter((r) => r.isAvailable);
  const selectedName = selected.isMe ? 'you' : selected.name;

  const card = (row: TaskRow) => (
    <TaskCard key={row.id} row={row} map={map || ANY_MAP} open={row.id === taskParam} traders={data.traders} catchup
      onOpen={(open) => { setPlayerId(selected.id); goToTask(open ? row.id : undefined); }}
      setStatus={(status, id) => { setPlayerId(selected.id); void setStatus(row, status, id); }} />
  );

  return (
    <main className="page quests squad-catchup" data-domain="quest">
      {header}
      <p className="small muted">Pick a player to see which quests their squad has done and they still need.</p>
      <div className="squad-catchup__players" role="group" aria-label="Player">
        {comparisons.map((p) => (
          <button type="button" key={p.id} className={`btn lp-player${p.id === selected.id ? ' primary' : ''}`} aria-pressed={p.id === selected.id}
            onClick={() => { setPlayerId(p.id); setMap(''); goToTask(); }}>
            <span className="t">{p.isMe ? 'You' : p.name}</span><span className="num">{p.quests.length}</span>
          </button>
        ))}
      </div>

      <section className="questfilters card pad" aria-label="Filters">
        <label className="qf"><span className="label">Trader</span>
          <select className="field" value={trader} onChange={(e) => setTrader(e.target.value)}>
            <option value="">All traders</option>
            {traderIds.map((id) => <option key={id} value={id}>{data.traders[id]?.name ?? id}</option>)}
          </select>
        </label>
        <div className="qf toggles">
          <Toggle on={kappaOnly} label="Kappa only" onChange={setKappa} />
          <Toggle on={showExtra} label="Arena and prestige" onChange={setExtra} />
        </div>
      </section>

      {rows.length ? (
        <div className="mapchips" role="group" aria-label="Map filter">
          {maps.map((m) => {
            const count = m ? ready.filter((r) => taskGroups(r).includes(m)).length : ready.length;
            return (
              <button key={m} type="button" className={`mapchip${count ? '' : ' zero'}`} aria-pressed={m === map}
                onClick={() => setMap(m)}>
                <span className="n">{m || 'All maps'}</span><span className="c">{count ? <b>{count} now</b> : '0 now'}</span>
              </button>
            );
          })}
        </div>
      ) : null}

      {visible.length ? (
        <>
          <CatchupSection title="Can do now" count={sections.ready.length}>
            {sections.ready.length ? <div className="jlist">{sections.ready.map(card)}</div>
              : <p className="small muted">No quests to do now with these filters.</p>}
          </CatchupSection>
          <CatchupSection title="Check in game" count={sections.gated.length}>
            <div className="jlist">{sections.gated.map(card)}</div>
          </CatchupSection>
          <CatchupSection title="Locked" count={sections.locked.length} folded={sections.locked.length > 6}
            openTask={sections.locked.some((r) => r.id === taskParam)}>
            <div className="jlist">{sections.locked.map(card)}</div>
          </CatchupSection>
          <CatchupSection title="Failed" count={sections.failed.length} folded={sections.failed.length > 6}
            openTask={sections.failed.some((r) => r.id === taskParam)}>
            <div className="jlist">{sections.failed.map(card)}</div>
          </CatchupSection>
        </>
      ) : (
        <p className="card pad" role="status">{rows.length || selected.hiddenExtra
          ? `No catch-up quests for ${selectedName} match these filters.`
          : `${selected.isMe ? 'You have' : `${selected.name} has`} done every quest that the rest of the squad has done.`}</p>
      )}
      {credit}
    </main>
  );
}
