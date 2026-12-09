import { BossesCard, EventsCard } from '../components/IntelCards';
import { RaidClocks, TraderRestocks } from '../components/RaidTimers';
import { currentEvents, eventsBuiltAt, eventsForMap, eventsSource } from '../data/events';
import { mapIntel, type GameMode } from '../data/mapIntel';
import { activeBosses, liveEventRow, summarizeBosses } from '../lib/intel';
import { RAID_MAPS, mapFromSlug, mapSlug } from '../lib/maps';

// The Intel page (#/intel[/<map>]): bosses and events for one map, live events on all maps, and trader restocks.
export function IntelView({ mapSlugParam, dataMode: mode }: { mapSlugParam?: string; dataMode: GameMode }) {
  const map = (mapSlugParam && mapFromSlug(mapSlugParam)) || 'Customs';
  const perMap = RAID_MAPS.map((m) => {
    const intel = mapIntel(m);
    return { map: m, bosses: activeBosses(summarizeBosses(intel?.bosses[mode] ?? [])).length, live: eventsForMap(m, (intel?.variants ?? []).map((v) => v.name)).length };
  });
  return (
    <main className="page intel">
      <section className="pick">
        <div className="sectionhead"><h1 className="h2">Intel</h1><span className="small muted">Bosses, events, and trader restocks.</span><RaidClocks /></div>
        <section className="card pad">
          <div className="sectionhead"><h3 className="h2">Live events</h3><span className="count">{currentEvents.length}</span></div>
          {currentEvents.length ? currentEvents.map((e) => {
            const row = liveEventRow(e);
            return (
              <div key={e.name} className="eventrow live">
                <div className="t">{e.name}{e.maps.length ? <span className="small muted"> · {e.maps.join(', ')}</span> : null}</div>
                <div className="s">{row.text}</div>
              </div>
            );
          }) : <p className="small muted">No event is live now.</p>}
          <p className="small muted">From the <a href={eventsSource} target="_blank" rel="noreferrer">wiki Events page</a> (CC BY-NC-SA), checked {eventsBuiltAt}.</p>
        </section>
      </section>
      <nav className="mapchips" aria-label="Maps">
        {perMap.map((s) => (
          <a key={s.map} href={`#/intel/${mapSlug(s.map)}`} className="mapchip" aria-current={s.map === map ? 'true' : undefined}>
            {s.live ? <span className="best">Live event</span> : null}
            <span className="n">{s.map}</span>
            <span className="c">{s.bosses} boss{s.bosses === 1 ? '' : 'es'}</span>
          </a>
        ))}
      </nav>
      <div className="intel-grid">
        <BossesCard map={map} mode={mode} />
        <div className="intel-col">
          <EventsCard map={map} mode={mode} />
          <TraderRestocks mode={mode} />
          <a className="btn wide" href={`#/planner/${mapSlug(map)}`}>Plan a raid on {map}</a>
        </div>
      </div>
    </main>
  );
}
