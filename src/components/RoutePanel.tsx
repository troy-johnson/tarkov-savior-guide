import type { MapRoute } from './MapView';
import type { useRaidRoute } from '../hooks/useRaidRoute';
import type { RoutePlan, Stop } from '../lib/route';

type RouteState = ReturnType<typeof useRaidRoute>;

// The map line and the step numbers for a route. A step can have more than one objective stop only for quests, so
// each story step gets one number.
export function routeOnMap(plan: RoutePlan | null): { route: MapRoute | null; numbers: Map<string, number> } {
  if (!plan) return { route: null, numbers: new Map() };
  const numbers = new Map(plan.stops.map((s, i) => [s.stop.id, i + 1]));
  return {
    numbers,
    route: {
      marks: [
        { ...plan.spawn, label: 'S', kind: 'spawn', title: `Spawn: ${plan.spawnName}` },
        ...plan.stops.map((s, i) => ({ ...s.point, label: String(i + 1), kind: s.stop.kind, title: s.stop.sub ? `${s.stop.label}: ${s.stop.sub}` : s.stop.label })),
        { x: plan.extract.x, z: plan.extract.z, label: 'E', kind: 'extract', title: `Extract: ${plan.extract.name}${plan.extract.needs ? ` (${plan.extract.needs})` : ''}${plan.extract.seasonNote ? `. ${plan.extract.seasonNote}` : ''}` },
      ],
    },
  };
}

const boss = (names: string[]) => (names.length ? <span className="routewarn" title="This leg passes near a boss spawn">☠ near {names.join(', ')}</span> : null);

// Spawn picker and the ordered list. Used on the raid planner and the raid screen.
export function RoutePanel({ r, map, onOpen }: { r: RouteState; map: string; onOpen?: (stop: Stop) => void }) {
  const { plan } = r;
  return (
    <div className="routep">
      <div className="routep__bar">
        <label className="routep__spawn">
          <span className="label">Spawn</span>
          <select className="field" value={r.spawn} onChange={(e) => r.setSpawn(e.target.value)} disabled={!r.areas.length}>
            <option value="">Best for this route</option>
            {r.areas.map((a) => <option key={a.name} value={a.name}>{a.name}</option>)}
          </select>
        </label>
        <label className="small routep__needs"><input type="checkbox" checked={r.allowNeeds} onChange={(e) => r.setAllowNeeds(e.target.checked)} /> Use extracts that need items</label>
      </div>
      {!plan ? <p className="small muted">No PMC spawn or extract data for {map}.</p> : (
        <>
          <ol className="routelist">
            <li><span className="rnum r-spawn">S</span><span className="routelist__t">Spawn near {plan.spawnName}</span></li>
            {plan.stops.map((s, i) => {
              return (
                <li key={s.stop.id}>
                  <span className={`rnum r-${s.stop.kind}`}>{i + 1}</span>
                  <button type="button" className="routelist__t linkish" onClick={() => onOpen?.(s.stop)} disabled={!onOpen}>
                    {s.stop.kind === 'quest' ? <b>Q </b> : null}{s.stop.label}{s.stop.sub ? <span className="routelist__s">{s.stop.sub}</span> : null}
                  </button>
                  {boss(s.nearBoss)}
                </li>
              );
            })}
            <li>
              <span className="rnum r-extract">E</span>
              <span className="routelist__t">Extract: {plan.extract.name}{plan.extract.needs ? <span className="routelist__need"> · needs {plan.extract.needs}</span> : null}
                {plan.extract.seasonNote ? <span className={`routelist__s s2x ${plan.extract.season ?? ''}`}>{plan.extract.seasonNote}</span> : null}</span>
              {boss(plan.endNearBoss)}
            </li>
          </ol>
          {r.seasonBasis ? (
            <p className="small s2routenote">
              {r.allClosed ? `Every extract on ${map} is marked closed, so the route ignores the marks. `
                : r.seasonBasis === 'open' ? 'Season 2: the route ends only at extracts that the squad saw open. '
                : `Season 2: no usable extract on ${map} is confirmed open yet (Tough Times limits extracts). `}
              Mark extracts after each raid under Season 2 extracts.
            </p>
          ) : null}
          {!plan.stops.length ? <p className="small muted">No story step pin or active quest zone on {map}: straight to the extract.</p> : null}
          <p className="small muted">About {plan.length.toLocaleString()} m in straight lines. Keeps away from bosses with a 50% or higher spawn chance. Only story steps with a pin and Active quests.</p>
        </>
      )}
    </div>
  );
}
