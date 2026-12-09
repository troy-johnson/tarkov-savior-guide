import { currentEvents, eventsBuiltAt, eventsForMap, eventsSource, recentEvents } from '../data/events';
import { intelBuiltAt, mapIntel, type GameMode } from '../data/mapIntel';
import { eventRows, pct, summarizeBosses, type BossSummary } from '../lib/intel';

const modeName = (mode: GameMode) => (mode === 'pve' ? 'PvE' : 'PvP');

// Everything the Intel page and the planner's Intel tab need for one map.
export function useMapIntelRows(map: string, mode: GameMode) {
  const intel = mapIntel(map);
  const bosses = summarizeBosses(intel?.bosses[mode] ?? []);
  const versions = intel?.variants ?? [];
  const liveHere = eventsForMap(map, versions.map((v) => v.name));
  return { bosses, liveHere, events: eventRows(liveHere, bosses, versions, mode) };
}

export function BossRow({ b, full }: { b: BossSummary; full: boolean }) {
  return (
    <div className="bossrow">
      <span className={`bosschance${b.hi >= 0.5 ? ' high' : ''}`}>{pct(b.lo, b.hi)}</span>
      <div style={{ minWidth: 0 }}>
        <div className="t">{b.name}{full && b.groups > 1 ? <span className="small muted"> · {b.groups} spawn groups</span> : null}{full && b.maxEscorts ? <span className="small muted"> · up to {b.maxEscorts} guards</span> : null}</div>
        <div className="s">{b.locations.length ? b.locations.slice(0, full ? 6 : 3).join(' · ') + (b.locations.length > (full ? 6 : 3) ? ` +${b.locations.length - (full ? 6 : 3)}` : '') : 'Location not listed'}{full && b.triggers.length ? ` · trigger: ${b.triggers.join(', ')}` : ''}</div>
      </div>
    </div>
  );
}

export function BossesCard({ map, mode }: { map: string; mode: GameMode }) {
  const { bosses } = useMapIntelRows(map, mode);
  return (
    <section className="card pad">
      <div className="sectionhead"><h3 className="h2">Bosses on {map}</h3><span className="small muted">{modeName(mode)} data</span></div>
      {bosses.length === 0 ? <p className="small muted">No boss spawns listed for {map} in {modeName(mode)}.</p> : null}
      {bosses.map((b) => <BossRow key={b.name} b={b} full />)}
      <p className="small muted">Spawn chances from tarkov.dev (the data eftboss.com shows), as of {intelBuiltAt}. They change with patches and events.</p>
    </section>
  );
}

export function EventsCard({ map, mode }: { map: string; mode: GameMode }) {
  const { events, liveHere } = useMapIntelRows(map, mode);
  const lastEvent = recentEvents[0];
  return (
    <section className="card pad">
      <div className="sectionhead"><h3 className="h2">Events on {map}</h3></div>
      {events.map((e) => (
        <div key={e.name} className={`eventrow${e.live ? ' live' : ''}`}>
          <div className="t">{e.name}</div>
          <div className="s">{e.text}</div>
        </div>
      ))}
      {!liveHere.length ? (
        <p className="small">{currentEvents.length ? `No live event touches ${map}. Live now: ${currentEvents.map((e) => e.name).join(', ')}.` : 'No event is live now.'}
          {lastEvent ? <span className="muted"> Last event: {lastEvent.name} ({lastEvent.date}).</span> : null}</p>
      ) : null}
      <p className="small muted">Live events from the <a href={eventsSource} target="_blank" rel="noreferrer">wiki Events page</a> (CC BY-NC-SA), checked {eventsBuiltAt}. Bosses and map versions from tarkov.dev ({modeName(mode)}).</p>
    </section>
  );
}
