import { useMemo, useState } from 'react';
import { blockerText, heldBack, outOfStep, topUnlockers, type BlockPlayer, type Blocker, type Unlocker } from '../lib/blockers';
import { mapSlug } from '../lib/maps';
import { taskGroups, type TraderTask, type TraderTaskFile } from '../lib/traderTasks';
import { Chip } from './ui';

const OPEN_KEY = 'tarkov-savior-guide-blockers-open';
const link = (t: TraderTask) => `#/quests/${mapSlug(taskGroups(t)[0])}/${t.id}`;
const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`;
const names = (ts: TraderTask[], n = 3) => `${ts.slice(0, n).map((t) => t.name).join(', ')}${ts.length > n ? ` +${ts.length - n}` : ''}`;

// "Do Debut next to open 3 quests now", or "Do 1 more Peacekeeper LL1 quest to open 3 quests".
function Lead({ u, traderName }: { u: Unlocker; traderName: (id: string) => string }) {
  if (u.kind === 'tab') {
    return (
      <p className="bk-lead">
        Do <b>{u.more} more {traderName(u.trader)} LL{u.tab} quest{u.more === 1 ? '' : 's'}</b> next to open <b>{plural(u.opensNow.length, 'quest')}</b>
        <span className="muted"> (any of {u.open.length} open now: {names(u.open, 2)})</span>.
      </p>
    );
  }
  return (
    <p className="bk-lead">
      Do <a href={link(u.task)}>{u.task.name}</a> next{u.opensNow.length ? <> to open <b>{plural(u.opensNow.length, 'quest')}</b> now</> : null}
      <span className="muted"> ({plural(u.downstream, 'quest')} later in the chain)</span>.
    </p>
  );
}

function UnlockRow({ u, traderName }: { u: Unlocker; traderName: (id: string) => string }) {
  if (u.kind === 'tab') {
    return (
      <li>
        <b>{u.more} more {traderName(u.trader)} LL{u.tab} quest{u.more === 1 ? '' : 's'}</b>
        <span className="small muted"> · any of {u.open.length} open now</span>
        <div className="small">
          Opens <b>{u.opensNow.length}</b> (loyalty-tab count){u.then ? <>; {u.then.more} more open {u.then.opens} in all</> : null}
          <span className="muted"> · {names(u.opensNow)}</span>
        </div>
      </li>
    );
  }
  return (
    <li>
      <a href={link(u.task)}>{u.task.name}</a>{u.active ? <> <Chip kind="prog">Active</Chip></> : null}
      <span className="small muted"> · {traderName(u.task.trader)}</span>
      <div className="small">
        Opens <b>{u.opensNow.length}</b> now, {u.direct} next in the chain, {u.downstream} later
        {u.opensNow.length ? <span className="muted"> · {names(u.opensNow)}</span> : null}
      </div>
    </li>
  );
}

function BlockerLabel({ b, traderName }: { b: Blocker; traderName: (id: string) => string }) {
  return b.kind === 'quest' ? <a href={link(b.task)}>{blockerText(b, traderName)}</a> : <>{blockerText(b, traderName)}</>;
}

// Quest blockers: for each player, the open quests that unlock the most other quests, and what holds the player
// back behind the rest of the squad.
export function QuestBlockers({ data, players }: { data: TraderTaskFile; players: Array<BlockPlayer & { isMe: boolean }> }) {
  const [open, setOpen] = useState(() => window.localStorage.getItem(OPEN_KEY) !== 'closed');
  const [allHeld, setAllHeld] = useState<Record<string, boolean>>({});
  const toggle = () => setOpen((o) => { window.localStorage.setItem(OPEN_KEY, o ? 'closed' : 'open'); return !o; });
  const traderName = (id: string) => data.traders[id]?.name ?? 'Trader';
  const multi = players.length > 1;
  const view = useMemo(() => (open ? {
    per: players.map((p) => ({
      p,
      top: topUnlockers(data.tasks, p, data.traders),
      held: multi ? heldBack(data.tasks, p, players.filter((o) => o.id !== p.id), data.traders) : [],
    })),
    steps: outOfStep(data.tasks, players),
  } : null), [open, data, players, multi]);

  return (
    <section className="card pad levelplan blockers" data-domain="quest" aria-label="Quest blockers">
      <button type="button" className="levelplan__toggle" aria-expanded={open} onClick={toggle}>
        <span className="h3">Quest blockers</span> <span className="small muted">{open ? '▾' : '▸'} the quests that open the most{multi ? ', and what holds each player back' : ''}</span>
      </button>
      {view ? (
        <>
          {view.steps.length ? (
            <div className="bk-steps" role="note">
              <span className="label">Squad out of step</span>
              {view.steps.slice(0, 4).map((s) => (
                <span key={s.trader} className="bk-step">
                  <b>{traderName(s.trader)}</b>: {s.done.map((d) => `${d.name} ${d.done}`).join(' · ')} done <span className="muted">({s.gap} apart)</span>
                </span>
              ))}
            </div>
          ) : null}
          <div className="lp-players bk-players">
            {view.per.map(({ p, top, held }) => {
              const lead = top[0];
              const behind = held.reduce((n, g) => n + g.tasks.length, 0);
              return (
                <div key={p.id} className="lp-player bk-player">
                  <div className="t">{p.name}{p.isMe ? ' (you)' : ''}</div>
                  {!p.levels.level || !Object.keys(p.levels.ll ?? {}).length ? <div className="small muted">Levels not set in Your levels, so no player level or loyalty level blocks a quest here.</div> : null}
                  {lead ? <Lead u={lead} traderName={traderName} /> : <p className="small muted">No open quest unlocks another quest.</p>}
                  {top.length > 1 ? <ol className="bk-list">{top.map((u) => <UnlockRow key={u.kind === 'quest' ? u.task.id : `${u.trader}:${u.tab}`} u={u} traderName={traderName} />)}</ol> : null}
                  {multi ? (
                    held.length ? (
                      <>
                        <div className="label bk-label">Held back: {plural(behind, 'quest')} that {players.filter((o) => o.id !== p.id).map((o) => o.name).join(' or ')} {players.length > 2 ? 'have' : 'has'} done or can do</div>
                        <ul className="bk-list">
                          {held.slice(0, allHeld[p.id] ? held.length : 5).map((g) => (
                            <li key={g.blockers.map((b) => b.kind).join() + g.tasks[0].task.id}>
                              <b><BlockerLabel b={g.blockers[0]} traderName={traderName} /></b>
                              <span className="small"> blocks {plural(g.tasks.length, 'quest')}</span>
                              <div className="small muted">
                                {names(g.tasks.map((t) => t.task))}
                                {g.blockers.length > 1 ? <> · also {g.blockers.slice(1, 3).map((b, i) => <span key={i}>{i ? ', ' : ''}<BlockerLabel b={b} traderName={traderName} /></span>)}</> : null}
                              </div>
                            </li>
                          ))}
                        </ul>
                        {held.length > 5 ? (
                          <button type="button" className="btn" onClick={() => setAllHeld((a) => ({ ...a, [p.id]: !a[p.id] }))}>
                            {allHeld[p.id] ? 'Show the top 5' : `Show all ${held.length} blockers`}
                          </button>
                        ) : null}
                      </>
                    ) : <p className="small muted">Nothing holds {p.isMe ? 'you' : p.name} back behind the squad.</p>
                  ) : null}
                </div>
              );
            })}
          </div>
          <p className="small muted">"Opens now" counts the quests whose every other gate is met, loyalty-tab counts included. "Later" follows the prerequisite links only. A blocker is the first thing in the chain that is not met: a quest you can do now, a player level, a trader loyalty level, or a count of loyalty-tab quests. A level that is not set does not block. Arena and prestige quests are left out.</p>
        </>
      ) : null}
    </section>
  );
}

// Raid planner, To do tab: for each player, the quest on this map that opens the most other quests.
export function TopBlockersLine({ data, players, map }: { data: TraderTaskFile; players: BlockPlayer[]; map: string }) {
  // One entry per quest, with the players it is the top blocker for.
  const rows = useMemo(() => {
    const out: Array<{ u: Extract<Unlocker, { kind: 'quest' }>; who: string[] }> = [];
    for (const p of players) {
      const u = topUnlockers(data.tasks, p, data.traders, Infinity).find((x): x is Extract<Unlocker, { kind: 'quest' }> => x.kind === 'quest' && x.task.maps.includes(map));
      if (!u) continue;
      const same = out.find((r) => r.u.task.id === u.task.id);
      if (same) same.who.push(p.name); else out.push({ u, who: [p.name] });
    }
    return out;
  }, [data, players, map]);
  if (!rows.length) return null;
  return (
    <p className="small bk-line">
      <b>Top blockers here:</b>{' '}
      {rows.map(({ u, who }, i) => (
        <span key={u.task.id}>
          {i ? ' · ' : ''}{players.length > 1 ? `${who.join(', ')}: ` : ''}<a href={link(u.task)}>{u.task.name}</a>
          <span className="muted"> (opens {u.opensNow.length} now, {u.downstream} later)</span>
        </span>
      ))}
    </p>
  );
}
