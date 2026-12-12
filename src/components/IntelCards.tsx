import { eventsForMap } from '../data/events';
import { mapIntel, type GameMode } from '../data/mapIntel';
import { pct, summarizeBosses, type BossSummary } from '../lib/intel';
import { GameImage } from './GameImage';
import { useImageData } from '../hooks/useGameImages';
import { bossPortrait } from '../lib/gameImages';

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
