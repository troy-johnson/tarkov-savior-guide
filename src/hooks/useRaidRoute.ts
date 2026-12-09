import { useMemo, useState } from 'react';
import { stepField } from '../data/fieldData';
import { mapIntel, type GameMode } from '../data/mapIntel';
import { planRoute, spawnAreas, type Danger, type Extract, type Stop } from '../lib/route';
import type { TraderTask } from '../lib/traderTasks';
import type { StepView } from '../types';

// Route stops: story steps with a pin on the map, and each required objective of a trader quest with a zone there.
export function routeStops(map: string, steps: StepView[], quests: TraderTask[]): Stop[] {
  const story: Stop[] = steps.map((s) => ({ id: s.id, label: s.title, kind: 'step' as const, points: (stepField(s.id).pins ?? []).filter((p) => p.map === map).map((p) => ({ x: p.x, z: p.z })) }));
  const side: Stop[] = quests.flatMap((t) => t.objectives.map((o, i) => ({ o, i })).filter(({ o }) => !o.optional && o.zones?.some((z) => z.map === map))
    .map(({ o, i }) => ({ id: `${t.id}:${i}`, label: t.name, sub: o.text, kind: 'quest' as const, points: o.zones!.filter((z) => z.map === map).map((z) => ({ x: z.x, z: z.z })) })));
  return [...story, ...side].filter((s) => s.points.length);
}

// An extract is "restricted" when it needs an item, a fee, or a player Scav (co-op).
export function mapExtracts(map: string): Array<Extract & { restricted: boolean }> {
  const intel = mapIntel(map);
  const needs = intel?.extractNeeds ?? [];
  return (intel?.extracts ?? []).filter((e) => e.faction !== 'scav').map((e) => {
    const n = needs.find((x) => x.extract === e.name);
    const restricted = Boolean(n?.bring.length) || /co-?op/i.test(e.name ?? '');
    return { name: e.name ?? 'Extract', x: e.x, z: e.z, needs: n ? (n.bring.length ? n.bring.join(', ') : n.text) : undefined, restricted };
  });
}

const SPAWN_KEY = (map: string) => `tarkov-savior-guide-route-spawn:${map}`;
const NEEDS_KEY = 'tarkov-savior-guide-route-extract-needs';

// The spawn-to-extract route for one map. The spawn choice is saved per map in this browser; '' means "nearest".
export function useRaidRoute(map: string, mode: GameMode, stops: Stop[], on: boolean) {
  const intel = mapIntel(map);
  const areas = useMemo(() => spawnAreas(intel?.pmcSpawns ?? [], (intel?.labels ?? []).filter((l) => l.src === 'tarkov.dev')), [intel]);
  const [choice, setChoice] = useState<Record<string, string>>({});
  const spawn = choice[map] ?? window.localStorage.getItem(SPAWN_KEY(map)) ?? '';
  const setSpawn = (name: string) => { window.localStorage.setItem(SPAWN_KEY(map), name); setChoice((c) => ({ ...c, [map]: name })); };
  const [allowNeeds, setAllowState] = useState(() => window.localStorage.getItem(NEEDS_KEY) === '1');
  const setAllowNeeds = (v: boolean) => { window.localStorage.setItem(NEEDS_KEY, v ? '1' : '0'); setAllowState(v); };

  const stopsKey = JSON.stringify(stops);
  const plan = useMemo(() => {
    if (!on || !intel) return null;
    const all = mapExtracts(map);
    const free = all.filter((e) => !e.restricted);
    const extracts = allowNeeds || !free.length ? all : free;
    const dangers: Danger[] = (intel.bosses[mode] ?? []).flatMap((b) => b.locations.flatMap((l) => l.positions.map((p) => ({ name: b.name, chance: b.chance ?? 0, x: p.x, z: p.z }))));
    const picked = areas.filter((a) => a.name === spawn);
    return planRoute(JSON.parse(stopsKey) as Stop[], picked.length ? picked : areas, extracts, dangers);
  }, [on, intel, map, mode, allowNeeds, areas, spawn, stopsKey]);

  return { areas, spawn: areas.some((a) => a.name === spawn) ? spawn : '', setSpawn, allowNeeds, setAllowNeeds, plan };
}
