import { useEffect, useState } from 'react';

// Built by scripts/build_map_intel.py. Loaded only when a key or loot layer is on (about 150 kB).
export type Lock = { key: string; type: string; power: boolean; x: number; y: number; z: number; quests: string[] };
// What a key is good for on a map: the extract it opens, the trader quests that list it, and what is behind the lock.
// `note` is the wiki's lock location or notes, for keys whose wiki page has no "Behind the Lock" section.
export type KeyInfo = { behind?: string; note?: string; loot?: boolean; extract?: string[]; quests?: string[] };
export type MapLoot = { locks: Lock[]; containers: Record<string, Array<[number, number, number]>>; keys?: Record<string, KeyInfo> };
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

export type KeyUse = 'now' | 'extract' | 'story' | 'quest' | 'loot' | 'other';
export type KeyRow = KeyInfo & { key: string; doors: number; trunks: number; quests: string[]; extract: string[]; uses: KeyUse[] };

// One row per key on the map: doors it opens, and what it is good for. `needed` holds keys that this raid's story
// steps and active trader quests ask you to bring.
export function keysOnMap(loot: MapLoot | null, needed: Set<string> = new Set(), story: Set<string> = new Set()): KeyRow[] {
  const rows = new Map<string, KeyRow>();
  const row = (key: string) => rows.get(key) ?? { key, doors: 0, trunks: 0, quests: [], extract: [], uses: [] };
  for (const l of loot?.locks ?? []) {
    const r = row(l.key);
    if (l.type === 'trunk') r.trunks += 1; else r.doors += 1;
    r.quests = [...new Set([...r.quests, ...l.quests])];
    rows.set(l.key, r);
  }
  for (const [key, info] of Object.entries(loot?.keys ?? {})) {
    const r = row(key);
    rows.set(key, { ...r, ...info, quests: [...new Set([...r.quests, ...(info.quests ?? [])])], extract: info.extract ?? [] });
  }
  const rank: KeyUse[] = ['now', 'extract', 'story', 'quest', 'loot', 'other'];
  return [...rows.values()].map((r) => {
    const uses: KeyUse[] = [];
    if (needed.has(r.key.toLowerCase())) uses.push('now');
    if (r.extract.length) uses.push('extract');
    if (story.has(r.key.toLowerCase())) uses.push('story');
    if (r.quests.length) uses.push('quest');
    if (r.loot) uses.push('loot');
    if (!uses.length) uses.push('other');
    return { ...r, uses };
  }).sort((a, b) => rank.indexOf(a.uses[0]) - rank.indexOf(b.uses[0]) || a.key.localeCompare(b.key));
}
