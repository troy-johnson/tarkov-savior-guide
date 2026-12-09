import raw from './map-intel.json';
import type { ExtractNeed } from '../lib/extractNeeds';

// Built by scripts/build_map_intel.py from tarkov.dev and szepiz/tarkov-quest-data.
export type Bounds = { x1: number; z1: number; x2: number; z2: number; name: string };
export type Layer = { name: string; svgLayer?: string | null; tilePath?: string | null; extents: Array<{ height: [number, number] | null; bounds: Bounds[] }> };
export type Label = { x: number; z: number; text: string; floor?: number | null; size?: number | null; rotation?: number | null; src: 'tarkov.dev' | 'szepiz' };
export type BossLocation = { name: string; chance: number | null; positions: Array<{ x: number; y: number; z: number }> };
export type Boss = { mob: string; name: string; isBoss: boolean; chance: number | null; locations: BossLocation[]; maxEscorts: number; trigger: string | null };
export type Point = { name?: string; zone?: string; faction?: string; x: number; y: number; z: number };
export type Hazard = { type: 'minefield' | 'sniper' | 'hazard'; outline: Array<[number, number]>; x: number; z: number };
export type BossRow = { name: string; isBoss: boolean; lo: number; hi: number; groups: number };
// An event or level version of the map (for example Infected Factory), with its own boss and enemy list.
// kind "permanent" is always in the game; "event" only while an event runs.
export type MapVariant = { key: string; name: string; kind: 'permanent' | 'event'; bosses: Partial<Record<'regular' | 'pve', BossRow[]>> };
export type MapIntel = {
  groundLayer?: string | null;
  layers: Layer[];
  labels: Label[];
  bosses: Record<'regular' | 'pve', Boss[]>;
  extracts: Point[];
  transits: Point[];
  pmcSpawns: Point[];
  hazards?: Hazard[];
  artillery?: Array<Array<[number, number]>>;
  btrStops?: Array<{ name: string; x: number; z: number }>;
  variants?: MapVariant[];
  // What a PMC must bring (items, fees) or do (conditions) to use an extract (tarkov.dev fees and the wiki Extractions table).
  extractNeeds?: ExtractNeed[];
};

const data = raw as unknown as { built_at: string; attribution: string; maps: Record<string, MapIntel> };
export const intelBuiltAt = data.built_at;
export const intelAttribution = data.attribution;
export const mapIntel = (map: string): MapIntel | null => data.maps[map] ?? null;

// Multi-level buildings that contain a point (from the floor layers' outlines).
export function buildingsAt(intel: MapIntel | null, x: number, z: number) {
  if (!intel) return [];
  const hits = new Map<string, string[]>();
  for (const layer of intel.layers) {
    for (const ext of layer.extents) {
      for (const b of ext.bounds) {
        const inside = x >= Math.min(b.x1, b.x2) && x <= Math.max(b.x1, b.x2) && z >= Math.min(b.z1, b.z2) && z <= Math.max(b.z1, b.z2);
        if (inside) hits.set(b.name || 'building', [...(hits.get(b.name || 'building') ?? []), layer.name]);
      }
    }
  }
  return [...hits.entries()].map(([name, floors]) => ({ name, floors: [...new Set(floors)] }));
}

// The floor layer a point with height y is on, or null for the ground floor.
export function layerAt(intel: MapIntel | null, x: number, y: number, z: number): string | null {
  if (!intel) return null;
  for (const layer of intel.layers) {
    for (const ext of layer.extents) {
      if (!ext.height || y < ext.height[0] || y > ext.height[1]) continue;
      for (const b of ext.bounds) {
        if (x >= Math.min(b.x1, b.x2) && x <= Math.max(b.x1, b.x2) && z >= Math.min(b.z1, b.z2) && z <= Math.max(b.z1, b.z2)) return layer.name;
      }
    }
  }
  return null;
}

export type GameMode = 'regular' | 'pve';
const MODE_KEY = 'tarkov-savior-guide-mode';
export const readMode = (): GameMode => (window.localStorage.getItem(MODE_KEY) === 'pve' ? 'pve' : 'regular');
export const writeMode = (m: GameMode) => window.localStorage.setItem(MODE_KEY, m);
