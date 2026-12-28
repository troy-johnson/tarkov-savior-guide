import { useMemo } from 'react';
import type { QuestZone } from '../components/MapView';
import { stepField, stepMaps } from '../data/fieldData';
import { useTaskData } from '../data/traderTaskData';
import { bringList } from '../lib/bring';
import { conditionsOnly, seasonNeeds } from '../lib/extractNeeds';
import { mapIntel, type GameMode } from '../data/mapIntel';
import type { PlayMode } from '../lib/playMode';
import type { Player } from '../lib/squad';
import { isArenaTask, squadAvailability, type TraderTask } from '../lib/traderTasks';
import type { StepProgressRecord, StepView } from '../types';

export type ProgressByPlayer = Record<string, Record<string, StepProgressRecord>>;
const pending = (s: StepView) => s.is_required && s.isApplicable && !s.isComplete;

// Everything to do on one map, for the raid planner and the raid screen: story steps, trader quests that someone in
// the squad can do now, their map zones, and what to bring. `mode` picks the PvP or PvE quest list; `seasonal` adds the season's quests.
export function useRaid(map: string, allSteps: StepView[], players: Player[], me: string, progressByPlayer: ProgressByPlayer, mode: GameMode = 'regular', seasonal = false) {
  const roster = useRaidRoster(players, me, progressByPlayer, seasonal ? 'seasonal' : mode);
  return raidForMap(map, allSteps, roster, seasonal);
}

export function useRaidRoster(players: Player[], me: string, progressByPlayer: ProgressByPlayer, mode: PlayMode) {
  const { data: taskData } = useTaskData(mode);
  const squad = useMemo(() => (players.length ? players : [{ id: me, name: 'Me' }]), [players, me]);
  const avail = useMemo(() => (taskData ? squadAvailability(taskData.tasks, squad, (p, k) => progressByPlayer[p]?.[k], (id) => taskData.traders[id]?.name ?? 'Trader') : null),
    [taskData, squad, progressByPlayer]);

  const questsOn = (m: string) => (taskData && avail ? taskData.tasks.filter((t) => t.maps.includes(m) && avail.has(t.id) && !isArenaTask(t) && !t.prestige) : []);
  return { taskData, squad, avail, me, questsOn };
}

export function raidForMap(map: string, allSteps: StepView[], { taskData, squad, avail, me, questsOn }: ReturnType<typeof useRaidRoster>, seasonal = false) {
  const here = allSteps.filter((s) => pending(s) && stepMaps(s).includes(map));
  const available = here.filter((s) => s.isAvailable);
  const locked = here.filter((s) => !s.isAvailable);
  const hasPin = (s: StepView) => (stepField(s.id).pins ?? []).some((p) => p.map === map);

  const isActive = (t: TraderTask) => Boolean(avail?.get(t.id)?.some((x) => x.active));
  const quests = questsOn(map).sort((a, b) => Number(isActive(b)) - Number(isActive(a)) || b.xp - a.xp);
  const activeQuests = quests.filter(isActive);
  const who = (id: string) => (squad.length > 1 ? avail?.get(id)?.map((x) => x.name).join(', ') ?? '' : '');
  const traderName = (id: string) => taskData?.traders[id]?.name ?? 'Trader';
  const zonesFor = (list: TraderTask[]): QuestZone[] => list.flatMap((t) => t.objectives.flatMap((o) => (o.zones ?? []).filter((z) => z.map === map)
    .map((z) => ({ taskId: t.id, quest: t.name, text: o.text, who: who(t.id), active: Boolean(avail?.get(t.id)?.some((x) => x.id === me && x.active)), x: z.x, y: z.y, z: z.z }))));

  // This raid: available steps, plus locked ones whose only blockers are available steps on this map.
  const availIds = new Set(available.map((s) => s.id));
  const doneIds = new Set(allSteps.filter((s) => s.isComplete).map((s) => s.id));
  const raidSteps = [...available, ...locked.filter((s) => (s.requires ?? []).every((id) => availIds.has(id) || doneIds.has(id)))];
  // Only active quests count for the bring list: a quest you have not taken cannot progress in raid.
  const extractNeeds = seasonNeeds(mapIntel(map)?.extractNeeds, seasonal);
  const bring = bringList(raidSteps, activeQuests, map, extractNeeds);
  // Bring card count: items, plus extracts that have conditions but nothing to bring.
  const bringCount = bring.length + conditionsOnly(extractNeeds).length;

  return { taskData, squad, available, locked, hasPin, quests, questsOn, activeQuests, isActive, who, traderName, zonesFor, bring, extractNeeds, bringCount };
}
