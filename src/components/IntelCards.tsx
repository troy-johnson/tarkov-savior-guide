import { currentEvents, eventsBuiltAt, eventsForMap, eventsSource, recentEvents, type GameEvent } from '../data/events';
import { mapIntel, type GameMode } from '../data/mapIntel';
import { pct, summarizeBosses, type BossSummary } from '../lib/intel';
import { GameImage } from './GameImage';
import { useImageData } from '../hooks/useGameImages';
import { bossPortrait } from '../lib/gameImages';
import { splitEvents } from '../lib/eventTimeline';
import { Fold } from './Fold';

// The bosses and live events of one map, for the planner's Intel tab.
export function useMapIntelRows(map: string, mode: GameMode) {
  const intel = mapIntel(map);
  const bosses = summarizeBosses(intel?.bosses[mode] ?? []);
  const liveHere = eventsForMap(map, (intel?.variants ?? []).map((v) => v.name));
  return { bosses, liveHere };
}

export function BossRow({ b, full }: { b: BossSummary; full: boolean }) {
  const imgData = useImageData();
  return (
    <div className="bossrow">
      <GameImage src={bossPortrait(b.mob, imgData)} slot="portrait" whenOff={null} />
      <span className={`bosschance${b.hi >= 0.5 ? ' high' : ''}`}>{pct(b.lo, b.hi)}</span>
      <div style={{ minWidth: 0 }}>
        <div className="t">{b.name}{full && b.groups > 1 ? <span className="small muted"> · {b.groups} spawn groups</span> : null}{full && b.maxEscorts ? <span className="small muted"> · up to {b.maxEscorts} guards</span> : null}</div>
        <div className="s">{b.locations.length ? b.locations.slice(0, full ? 6 : 3).join(' · ') + (b.locations.length > (full ? 6 : 3) ? ` +${b.locations.length - (full ? 6 : 3)}` : '') : 'Location not listed'}{full && b.triggers.length ? ` · trigger: ${b.triggers.join(', ')}` : ''}</div>
      </div>
    </div>
  );
}

function EventRow({ event, state }: { event: GameEvent; state: 'live' | 'upcoming' | 'past' }) {
  const date = state === 'live' ? 'live now' : event.date;
  return (
    <div className={`eventrow${state === 'live' ? ' live' : ''}`}>
      <div className="t">{event.name}<span className="small muted">{state === 'upcoming' ? ' · upcoming' : ''}{date ? ` · ${date}` : ''}{event.maps.length ? ` · ${event.maps.join(', ')}` : ''}</span></div>
      <div className="s">{[event.modes, ...event.changes.filter((c) => c.level === 1).slice(0, 4).map((c) => c.text)].filter(Boolean).join(' ')}</div>
    </div>
  );
}

export function IntelEvents() {
  const { live, upcoming, past } = splitEvents(currentEvents, recentEvents, Date.now());
  return (
    <section className="card pad strip" data-domain="intel">
      <div className="sectionhead"><h3 className="h2">Events</h3></div>
      {live.length ? live.map((event) => <EventRow key={`${event.name}:${event.date}`} event={event} state="live" />) : <p className="small">No event is live now.</p>}
      {upcoming.map((event) => <EventRow key={`${event.name}:${event.date}`} event={event} state="upcoming" />)}
      {past.length ? (
        <div className="card">
          <Fold title="Past events" count={`(${past.length})`}>
            {past.map((event) => <EventRow key={`${event.name}:${event.date}`} event={event} state="past" />)}
          </Fold>
        </div>
      ) : null}
      <p className="small muted">From the <a href={eventsSource} target="_blank" rel="noreferrer">wiki Events page</a> (CC BY-NC-SA), checked {eventsBuiltAt}.</p>
    </section>
  );
}
