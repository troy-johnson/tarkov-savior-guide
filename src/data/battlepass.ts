import { useEffect, useState } from 'react';
import { docsOnMap, type BattlepassFile, type MapDoc } from '../lib/battlepass';

// Built by scripts/build_battlepass.py. Loaded only in Seasonal mode (about 4 kB gzip).
let cache: BattlepassFile | null = null;
export function useBattlepass(enabled: boolean): BattlepassFile | null {
  const [data, setData] = useState<BattlepassFile | null>(cache);
  useEffect(() => {
    if (!enabled || cache) return;
    let live = true;
    import('./battlepass.json').then((m) => { cache = m.default as unknown as BattlepassFile; if (live) setData(cache); }).catch(() => undefined);
    return () => { live = false; };
  }, [enabled]);
  return enabled ? data : null;
}

// The document pins on one map, or none when the layer is not offered.
export function useMapDocs(enabled: boolean, map: string): MapDoc[] {
  return docsOnMap(useBattlepass(enabled), map);
}
