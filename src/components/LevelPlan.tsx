import { useMemo, useState } from 'react';
import { loyaltyOutlook, planRaids, type PlanPlayer } from '../lib/levelling';
import { RAID_MAPS, mapSlug } from '../lib/maps';
import type { TraderTaskFile } from '../lib/traderTasks';

const OPEN_KEY = 'tarkov-savior-guide-plan-open';
const k = (n: number) => (n >= 1e6 ? `${(n / 1e6).toFixed(2).replace(/\.?0+$/, '')}M` : n >= 1e3 ? `${Math.round(n / 1e3)}k` : String(n));

// Levelling planner: XP to the next level, trader loyalty levels within reach, and the next 3 raids by quest XP.
export function LevelPlan({ data, players }: { data: TraderTaskFile; players: Array<PlanPlayer & { isMe: boolean }> }) {
  const [open, setOpen] = useState(() => window.localStorage.getItem(OPEN_KEY) !== 'closed');
  const toggle = () => setOpen((o) => { window.localStorage.setItem(OPEN_KEY, o ? 'closed' : 'open'); return !o; });
  const table = data.playerLevelXp ?? [];
  const plan = useMemo(() => (open && table.length ? planRaids(data.tasks, players, RAID_MAPS, table, 3, (id) => data.traders[id]?.name ?? 'Trader') : []),
    [open, data, players, table]);
  const multi = players.length > 1;
  return (
    <section className="card pad levelplan" data-domain="quest">
      <button type="button" className="levelplan__toggle" aria-expanded={open} onClick={toggle}>
        <span className="h3">Levelling plan</span> <span className="small muted">{open ? '▾' : '▸'} next raids by quest XP</span>
      </button>
      {open ? (
        <>
          <div className="lp-players">
            {players.map((p) => {
              const lv = p.levels.level;
              const outlook = loyaltyOutlook(data.traders, p.levels);
              return (
                <div key={p.id} className="lp-player">
                  <div className="t">{p.name}{p.isMe ? ' (you)' : ''}: {lv ? `level ${lv}` : 'level not set'}</div>
                  {lv && lv < table.length ? <div className="small">{k(table[lv])} XP from level {lv} to {lv + 1} (counted from the start of level {lv})</div> : null}
                  {outlook.filter((o) => o.ready).length ? <div className="small">Loyalty within reach by level: {outlook.filter((o) => o.ready).map((o) => `${o.trader} LL${o.next}`).join(', ')} (also needs reputation and money spent)</div> : null}
                  {outlook.filter((o) => !o.ready).slice(0, 3).length ? <div className="small muted">Next by level: {outlook.filter((o) => !o.ready).slice(0, 3).map((o) => `${o.trader} LL${o.next} at level ${o.atPlayerLevel}`).join(', ')}</div> : null}
                  {!lv || Object.keys(p.levels.ll ?? {}).length === 0 ? <div className="small muted">Set {p.isMe ? 'your' : 'their'} level and trader loyalty in Your levels for a better plan.</div> : null}
                </div>
              );
            })}
          </div>
          {plan.length === 0 ? <p className="small muted">No trader quest on a raid map is available now.</p> : (
            <ol className="lp-steps">
              {plan.map((s, i) => (
                <li key={i} className="lp-step">
                  <div className="lp-step__head">
                    <a href={`#/quests/${mapSlug(s.map)}`} className="h3">Raid {i + 1}: {s.map}</a>
                    <span className="num">{k(s.totalXp)} XP</span>
                  </div>
                  {s.players.map((p) => (
                    <div key={p.id} className="small">
                      {multi ? <b>{p.name}: </b> : null}
                      {p.tasks.length ? `${p.tasks.length} quest${p.tasks.length === 1 ? '' : 's'}, ${k(p.xp)} XP` : 'no quests here'}
                      {p.levelAfter ? ` → level ${p.levelAfter}` : ''}
                      {p.tasks.length ? <span className="muted"> · {p.tasks.slice(0, 4).map((t) => t.name).join(', ')}{p.tasks.length > 4 ? ` +${p.tasks.length - 4}` : ''}</span> : null}
                    </div>
                  ))}
                </li>
              ))}
            </ol>
          )}
          <p className="small muted">An estimate. It counts quest XP only (not kills, loot, or survival), takes at most the 6 quests with the most XP per player per raid and assumes you finish them, and follows the quest chains that open. Quests with no map are left out.{table.length ? '' : ' The level table is missing from the data.'}</p>
        </>
      ) : null}
    </section>
  );
}

