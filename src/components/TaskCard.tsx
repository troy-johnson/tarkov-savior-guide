import { useEffect, useRef } from 'react';
import { HowToGet } from './HowToGet';
import { Checkbox, Chip, type CheckState } from './ui';
import { GameImage } from './GameImage';
import { useImageData } from '../hooks/useGameImages';
import { taskImage, traderImage } from '../lib/gameImages';
import { buildingsAt, layerAt, mapIntel } from '../data/mapIntel';
import { ANY_MAP, loyaltyNeeds, tabCount, taskGroups, type TaskObjective, type TaskStatus, type TraderTaskFile } from '../lib/traderTasks';
import type { TaskRow } from '../lib/squadQuests';

const STATUS_LABELS: Array<[TaskStatus, string]> = [['not_started', 'Not taken'], ['in_progress', 'Active'], ['done', 'Done'], ['blocked', 'Failed']];
// 950, 3k, 28.5k, 902k, 1.78M
export function xpText(xp: number) {
  const trim = (n: number, digits: number) => n.toFixed(digits).replace(/\.?0+$/, '');
  if (xp >= 1e6) return `${trim(xp / 1e6, 2)}M`;
  if (xp >= 1e3) return `${trim(xp / 1e3, xp >= 1e5 ? 0 : 1)}k`;
  return String(xp);
}

function TaskTicks({ row, onToggle }: { row: TaskRow; onToggle: (playerId: string, done: boolean) => void }) {
  if (row.squad.length < 2) return null;
  return (
    <span className="squadticks" aria-label="Squad progress">
      {row.squad.map((m) => {
        const state = m.isDone ? 'done' : m.isAvailable ? 'avail' : m.status === 'blocked' ? 'na' : m.isGated ? 'gated' : 'locked';
        const label = `${m.name}${m.isMe ? ' (you)' : ''}: ${state === 'done' ? 'done' : state === 'na' ? 'failed' : state === 'avail' ? (m.status === 'in_progress' ? 'active' : 'available') : state === 'gated' ? 'check in game' : 'locked'}`;
        return (
          <button key={m.playerId} type="button" className={`sq ${state}${m.isMe ? ' me' : ''}`} title={`${label}. Click to ${m.isDone ? 'untick' : 'tick'}.`} aria-label={label}
            onClick={(e) => { e.stopPropagation(); onToggle(m.playerId, !m.isDone); }}>
            <span className="sq__i">{m.name.slice(0, 1).toUpperCase()}</span>{state === 'done' ? '✓' : state === 'locked' ? '🔒' : state === 'gated' ? '?' : ''}
          </button>
        );
      })}
    </span>
  );
}

function ObjectiveLine({ o, map }: { o: TaskObjective; map: string }) {
  const intel = map !== ANY_MAP ? mapIntel(map) : null;
  const zonesHere = (o.zones ?? []).filter((z) => z.map === map);
  const floors = [...new Set(zonesHere.map((z) => layerAt(intel, z.x, z.y, z.z)).filter((f): f is string => Boolean(f)))];
  const buildings = [...new Set(zonesHere.flatMap((z) => buildingsAt(intel, z.x, z.z).map((b) => b.name)).filter(Boolean))];
  const otherMaps = (o.maps ?? []).filter((m) => m !== map);
  const notHere = map !== ANY_MAP && (o.maps ?? []).length > 0 && !(o.maps ?? []).includes(map);
  const meta = [
    o.count ? `×${o.count}` : null,
    o.fir ? 'Found in raid' : null,
    o.variant ? `${o.variant.join(' or ')} only` : null,
    floors.length ? `Floor: ${floors.join(', ')}` : null,
    buildings.length && floors.length ? `in ${buildings.join(', ')}` : null,
    notHere || (map === ANY_MAP && otherMaps.length) ? `On ${(o.maps ?? []).join(', ')}` : otherMaps.length ? `Also on ${otherMaps.join(', ')}` : null,
  ].filter(Boolean);
  return (
    <li className={`obj${o.optional ? ' optional' : ''}${notHere ? ' elsewhere' : ''}`}>
      <span>{o.optional ? '(Optional) ' : ''}{o.text}</span>
      {meta.length ? <span className="s"> · {meta.join(' · ')}</span> : null}
      {o.items?.length ? <> <HowToGet ids={o.items} /></> : null}
    </li>
  );
}

export function TaskCard({ row, map, open, traders, onOpen, setStatus, catchup = false }: {
  row: TaskRow;
  map: string;
  open: boolean;
  traders: TraderTaskFile['traders'];
  onOpen: (open: boolean) => void;
  setStatus: (status: TaskStatus, playerId: string) => void;
  catchup?: boolean;
}) {
  const { focus } = row;
  const check: CheckState = focus.isDone ? 'done' : focus.status === 'in_progress' ? 'progress' : focus.isFailed ? 'na' : 'empty';
  const cls = focus.isDone ? ' done' : row.isAvailable ? '' : row.isGated ? ' gated' : ' locked';
  const playerLabel = catchup && !focus.isMe ? ` for ${focus.name}` : '';
  const fir = row.objectives.filter((o) => o.fir).length;
  const objectiveMap = catchup && map === ANY_MAP && row.maps.length === 1 ? row.maps[0] : map;
  const keys = (row.keys ?? []).filter((k) => !k.map || k.map === map || map === ANY_MAP);
  const imgData = useImageData();
  const article = useRef<HTMLElement>(null);
  useEffect(() => {
    if (catchup && open) article.current?.scrollIntoView({ block: 'nearest' });
  }, [catchup, open]);
  return (
    <article ref={article} className={`jstep task${cls}${open ? ' open' : ''}`} id={`task-${row.id}`}>
      <div className="jstep__head">
        <Checkbox state={check} label={`Mark done${playerLabel}: ${row.name}`} onChange={(c) => setStatus(c ? 'done' : 'not_started', focus.playerId)} />
        <GameImage src={taskImage(row.id, imgData)} slot="quest" whenOff={null} />
        <button type="button" className="jstep__title" aria-expanded={open} onClick={() => onOpen(!open)}>
          <span className="t">{row.name}</span>
          <span className="task__sub small muted">
            <GameImage src={traderImage(row.trader, imgData)} slot="portrait" whenOff={null} />
            {traders[row.trader]?.name ?? 'Unknown trader'}{row.line ? `${row.tab > 1 ? ` LL${row.tab}` : ''}${row.season ? ' · Season 2 quest' : ''}` : ` LL${row.tab} · Level ${row.minLevel || 1}`}
            {catchup && map === ANY_MAP ? ` · ${taskGroups(row).join(', ')}` : ''}
            {!row.isAvailable && !row.isDone && row.waitingFor[0] ? ` · Waiting for: ${row.waitingFor[0]}${row.waitingFor.length > 1 ? ` +${row.waitingFor.length - 1}` : ''}` : ''}
          </span>
          {catchup ? <span className="small muted">Done: {row.squad.filter((m) => m.isDone).map((m) => m.isMe ? 'You' : m.name).join(', ')}</span> : null}
        </button>
        <span className="jstep__chips">
          <TaskTicks row={row} onToggle={(p, d) => setStatus(d ? 'done' : 'not_started', p)} />
          {focus.status === 'in_progress' ? <Chip kind="prog">Active</Chip> : null}
          {focus.isFailed ? <Chip kind="na">Failed</Chip> : null}
          {row.isGated && !focus.isDone ? <Chip kind="wait">Check in game</Chip> : null}
          {row.gates?.some((g) => g.kind === 'dialogue') && !focus.isDone && focus.status !== 'in_progress' ? <Chip kind="wait">Talk first</Chip> : null}
          {row.line ? <Chip kind="ev">{row.line}</Chip> : null}
          {row.kappa ? <Chip kind="ev">Kappa</Chip> : null}
          {row.lightkeeper ? <Chip>Lightkeeper</Chip> : null}
          {row.faction ? <Chip kind="wait">{row.faction} only</Chip> : null}
          {keys.length ? <Chip kind="wait">Key</Chip> : null}
          {fir ? <Chip>FIR</Chip> : null}
          <span className="xp num">{row.line && !row.xp ? 'XP not known' : `${xpText(row.xp)} XP`}</span>
        </span>
        <button type="button" className="chev" aria-label={open ? 'Collapse' : 'Expand'} onClick={() => onOpen(!open)}>{open ? '▴' : '▾'}</button>
      </div>
      {open ? (
        <div className="jstep__body task__body">
          {playerLabel ? <div className="label">Quest status{playerLabel}</div> : null}
          <div className="status" role="radiogroup" aria-label={`Quest status${playerLabel}`}>
            {STATUS_LABELS.map(([key, label]) => (
              <button key={key} type="button" role="radio" aria-checked={focus.status === key} className={focus.status === key ? 'on' : ''} onClick={() => setStatus(key, focus.playerId)}>{label}</button>
            ))}
          </div>
          <div className="detail-block">
            <div className="label">Objectives</div>
            {row.objectives.length ? <ul className="objs">{row.objectives.map((o, i) => <ObjectiveLine key={i} o={o} map={objectiveMap} />)}</ul>
              : <p className="small muted">Not published yet. If you have this quest, read the objectives in game.</p>}
            {row.note ? <p className="small muted">{row.note}</p> : null}
          </div>
          {keys.length ? (
            <div className="detail-block">
              <div className="label">Keys</div>
              <ul className="objs">{keys.map((k, i) => <li key={i}>{k.names.join(' or ')}{k.map && map === ANY_MAP ? <span className="s"> · {k.map}</span> : null}</li>)}</ul>
            </div>
          ) : null}
          {row.requires?.length || row.minLevel > 1 || loyaltyNeeds(row).length || row.gates?.length ? (
            <div className="detail-block">
              <div className="label">Unlocks after</div>
              <ul className="objs">
                {row.minLevel > 1 ? <li>Player level {row.minLevel}</li> : null}
                {loyaltyNeeds(row).map((n) => <li key={n.trader}>{traders[n.trader]?.name ?? 'Trader'} loyalty level {n.level}</li>)}
                {/* Story, trader, reputation and any-quest gates show below as "Waiting for" until they are met. */}
                {(row.gates ?? []).map((g, i) => (g.kind === 'story' || g.kind === 'trader' || g.kind === 'karma' || g.kind === 'anyQuest' ? null :
                  <li key={`g${i}`}>
                    {g.kind === 'unpublished'
                      ? <>Not published yet <span className="s">· if the trader offers it, mark it Active</span></>
                      : g.kind === 'manual'
                      ? <>{g.text} <span className="s">· not checked here: if the trader offers the quest, mark it Active</span></>
                      : g.kind === 'dialogue'
                      ? <>Talk to {g.traders.map((id) => traders[id]?.name ?? 'the trader').join(' or ')} in game first <span className="s">· not tracked</span></>
                      : g.tab == null
                        ? <>{g.min} {traders[row.trader]?.name ?? 'trader'} quest{g.min === 1 ? '' : 's'} done on one loyalty tab <span className="s">· the app cannot tell which tab: if the trader offers it, mark it Active</span></>
                        : <>{g.bear == null ? g.min : `${g.min} (BEAR: ${g.bear})`} {traders[row.trader]?.name ?? 'trader'} LL{g.tab} quest{tabCount(g) === 1 ? '' : 's'} done <span className="s">· worked out from the quest data, not confirmed in game</span></>}
                  </li>
                ))}
                {row.waitingFor.length ? row.waitingFor.map((w) => <li key={w}>Waiting for: {w}</li>) : !row.isGated && (row.requires?.length || row.gates?.some((g) => g.kind !== 'dialogue')) ? <li className="s">Met.</li> : null}
              </ul>
            </div>
          ) : null}
          <p className="small muted">
            {[
              row.canFail ? 'This quest can fail.' : null,
              row.restartable ? 'You can restart it after a fail.' : null,
              row.delayHours ? `Opens ${row.delayHours[0] === row.delayHours[1] ? row.delayHours[1] : `${row.delayHours[0]}–${row.delayHours[1]}`} h after the previous quest.` : null,
            ].filter(Boolean).join(' ')}
            {row.wiki ? <> <a href={row.wiki} target="_blank" rel="noreferrer">Wiki page</a></> : null}
          </p>
        </div>
      ) : null}
    </article>
  );
}
