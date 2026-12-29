import { useState } from 'react';
import { defaultOverlays, type Overlays } from '../components/MapView';
import { writeSetting } from '../lib/browserStorage';

// Map layer choices, saved in this browser. The planner and the raid screen keep separate choices.
export function useOverlays(key: string, defaults: Partial<Overlays> = {}) {
  const [overlays, setState] = useState<Overlays>(() => {
    const base = { ...defaultOverlays, ...defaults };
    try { return { ...base, ...JSON.parse(window.localStorage.getItem(key) ?? '{}') }; } catch { return base; }
  });
  const set = (patch: Partial<Overlays>) => setState((o) => { const n = { ...o, ...patch }; writeSetting(key, JSON.stringify(n)); return n; });
  return [overlays, set] as const;
}
