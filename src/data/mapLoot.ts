import { useEffect, useState } from 'react';

// Built by scripts/build_map_intel.py. Loaded only when a key or loot layer is on (about 150 kB).
export type Lock = { key: string; type: string; power: boolean; x: number; y: number; z: number; quests: string[] };
export type MapLoot = { locks: Lock[]; containers: Record<string, Array<[number, number, number]>> };
type LootFile = { built_at: string; attribution: string; maps: Record<string, MapLoot> };

let cache: LootFile | null = null;
export function useMapLoot(enabled: boolean, map: string): MapLoot | null {
  const [data, setData] = useState<LootFile | null>(cache);
  useEffect(() => {
    if (!enabled || cache) return;
    let live = true;
    import('./map-loot.json').then((m) => { cache = m.default as unknown as LootFile; if (live) setData(cache); }).catch(() => undefined);
    return () => { live = false; };
  }, [enabled]);
  return enabled ? data?.maps[map] ?? null : null;
}

// Container types shown when the loot layer is first turned on.
export const DEFAULT_LOOT = ['Safe', 'Weapon box', 'Medcase', 'PC block', 'Technical supply crate', 'Jacket'];

// One distinct key per row: doors it opens and quests that list it.
export function keysOnMap(loot: MapLoot | null) {
  const rows = new Map<string, { key: string; doors: number; trunks: number; quests: string[] }>();
  for (const l of loot?.locks ?? []) {
    const r = rows.get(l.key) ?? { key: l.key, doors: 0, trunks: 0, quests: [] };
    if (l.type === 'trunk') r.trunks += 1; else r.doors += 1;
    r.quests = [...new Set([...r.quests, ...l.quests])];
    rows.set(l.key, r);
  }
  return [...rows.values()].sort((a, b) => b.quests.length - a.quests.length || a.key.localeCompare(b.key));
}
