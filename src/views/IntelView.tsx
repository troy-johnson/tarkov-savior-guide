import { GoonsLastSeen } from '../components/GoonsLastSeen';
import { GameImage } from '../components/GameImage';
import { useImageData } from '../hooks/useGameImages';
import { bossPortrait } from '../lib/gameImages';
import { RaidClocks, TraderRestocks } from '../components/RaidTimers';
import { currentEvents, eventsBuiltAt, eventsSource, recentEvents, type GameEvent } from '../data/events';
import { intelBuiltAt, mapIntel, type GameMode } from '../data/mapIntel';
import { GOONS } from '../lib/goons';
import { bossesAcrossMaps, pct } from '../lib/intel';
import { RAID_MAPS, mapSlug } from '../lib/maps';

const modeName = (mode: GameMode) => (mode === 'pve' ? 'PvE' : 'PvP');

function EventRow({ e, live }: { e: GameEvent; live: boolean }) {
  return (
    <div className={`eventrow${live ? ' live' : ''}`}>
      <div className="t">{e.name}<span className="small muted"> · {live ? 'live now' : e.date}{e.maps.length ? ` · ${e.maps.join(', ')}` : ''}</span></div>
      <div className="s">{[e.modes, ...e.changes.filter((c) => c.level === 1).slice(0, 4).map((c) => c.text)].filter(Boolean).join(' ')}</div>
    </div>
  );
}

// The Intel page (#/intel): every boss with its chance and locations on each map, game-wide events, and trader restocks.
export function IntelView({ dataMode: mode }: { dataMode: GameMode }) {
  const bosses = bossesAcrossMaps(RAID_MAPS.map((m) => ({ map: m, bosses: mapIntel(m)?.bosses[mode] ?? [], versions: mapIntel(m)?.variants ?? [] })), currentEvents, mode);
  const firstGoon = bosses.find((b) => GOONS.includes(b.name))?.name;
  const imgData = useImageData();
  const mobOf: Record<string, string> = {};
  for (const m of RAID_MAPS) for (const b of mapIntel(m)?.bosses[mode] ?? []) mobOf[b.name] ??= b.mob;
  return (
    <main className="page intel" data-domain="intel">
      <div className="sectionhead"><h1 className="h2">Intel</h1><span className="small muted">Bosses on every map, game events, and trader restocks.</span><RaidClocks /></div>
      <div className="intel-grid">
        <section className="card pad strip" data-domain="intel">
          <div className="sectionhead"><h3 className="h2">Bosses</h3><span className="count">{bosses.length}</span><span className="small muted">{modeName(mode)} data</span></div>
          {firstGoon ? null : <GoonsLastSeen mode={mode} />}
          {bosses.map((b) => (
            <div key={b.name} className="bossmaps">
              <GameImage src={bossPortrait(mobOf[b.name] ?? '', imgData)} slot="boss" whenOff={null} />
              <div className="t">{b.name}</div>
              {b.spawns.map((s) => {
                const map = RAID_MAPS.find((m) => m === s.map);
                return (
                  <div key={s.map} className="bossrow">
                    <span className={`bosschance${s.hi >= 0.5 ? ' high' : ''}`}>{pct(s.lo, s.hi)}</span>
                    <div style={{ minWidth: 0 }}>
                      <div className="t">{map ? <a href={`#/planner/${mapSlug(map)}`}>{s.map}</a> : s.map}{s.maxEscorts ? <span className="small muted"> · up to {s.maxEscorts} guards</span> : null}</div>
                      <div className="s">{s.locations.length ? s.locations.join(' · ') : 'Location not listed'}{s.triggers.length ? ` · trigger: ${s.triggers.join(', ')}` : ''}</div>
                    </div>
                  </div>
                );
              })}
              {b.name === firstGoon ? <GoonsLastSeen mode={mode} /> : null}
            </div>
          ))}
          <p className="small muted">Spawn chances from tarkov.dev (the data eftboss.com shows), as of {intelBuiltAt}. They change with patches and events.</p>
        </section>
        <div className="intel-col">
          <section className="card pad strip" data-domain="intel">
            <div className="sectionhead"><h3 className="h2">Events</h3></div>
            {currentEvents.map((e) => <EventRow key={e.name} e={e} live />)}
            {currentEvents.length ? null : <p className="small">No event is live now.</p>}
            {recentEvents.length ? <div className="sectionhead sub"><h3 className="h3">Recent events</h3></div> : null}
            {recentEvents.map((e) => <EventRow key={e.name} e={e} live={false} />)}
            <p className="small muted">From the <a href={eventsSource} target="_blank" rel="noreferrer">wiki Events page</a> (CC BY-NC-SA), checked {eventsBuiltAt}.</p>
          </section>
          <TraderRestocks mode={mode} />
        </div>
      </div>
    </main>
  );
}
