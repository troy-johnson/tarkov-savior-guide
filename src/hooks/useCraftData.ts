import { useEffect, useState } from 'react';
import type { GameMode } from '../data/mapIntel';
import type { CraftFile } from '../lib/crafts';

// crafts-<mode>.json (scripts/build_crafts.py), loaded on first use and kept per game mode.
const cache: Partial<Record<GameMode, CraftFile>> = {};
const loading: Partial<Record<GameMode, Promise<CraftFile>>> = {};

export function useCraftData(mode: GameMode) {
  const [data, setData] = useState<CraftFile | null>(cache[mode] ?? null);
  const [error, setError] = useState(false);
  useEffect(() => {
    if (cache[mode]) { setData(cache[mode]!); return; }
    setData(null);
    loading[mode] ??= (mode === 'pve' ? import('../data/crafts-pve.json') : import('../data/crafts-regular.json'))
      .then((m) => (cache[mode] = m.default as unknown as CraftFile));
    let live = true;
    loading[mode]!.then((d) => live && setData(d)).catch(() => { delete loading[mode]; if (live) setError(true); });
    return () => { live = false; };
  }, [mode]);
  return { data, error };
}
