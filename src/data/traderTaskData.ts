import { useEffect, useState } from 'react';
import { applyTaskDiff, type TraderTaskDiff, type TraderTaskFile } from '../lib/traderTasks';
import { withLighthouseBtr } from '../lib/lighthouseBtr';
import { withQuestGates } from '../lib/questGates';
import { addQuests, patchQuests } from '../lib/patchQuests';
import { withUntarQuests } from '../lib/untarQuests';
import type { PlayMode } from '../lib/playMode';

// Loads src/data/trader-tasks.json once (about 60 kB gzip), for the Quests tab and the raid planner. PvE mode also
// loads trader-tasks-pve.json (about 4 kB gzip: only the quests that differ) and applies it on top.
// Every mode adds the patch 1.4.0.0 quests (lib/patchQuests.ts). Seasonal uses the PvP list plus the season's quests
// (lib/untarQuests.ts). Every mode also gets the unlock rules that the feed leaves out (lib/questGates.ts).
const cache: Partial<Record<PlayMode, TraderTaskFile>> = {};
const loading: Partial<Record<PlayMode, Promise<TraderTaskFile>>> = {};

const loadBase = () => import('./trader-tasks.json').then((m) => m.default as unknown as TraderTaskFile);
function load(mode: PlayMode): Promise<TraderTaskFile> {
  loading[mode] ??= (mode === 'pve'
    ? Promise.all([loadBase(), import('./trader-tasks-pve.json')]).then(([base, d]) => applyTaskDiff(base, d.default as unknown as TraderTaskDiff))
    : loadBase()).then((d) => (cache[mode] = withQuestGates(mode === 'seasonal' ? withUntarQuests(withLighthouseBtr(d)) : addQuests(withLighthouseBtr(d), patchQuests(false)))));
  return loading[mode]!;
}

export function useTaskData(mode: PlayMode = 'regular', enabled = true) {
  const [data, setData] = useState<TraderTaskFile | null>(cache[mode] ?? null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!enabled) return;
    if (cache[mode]) { setData(cache[mode]!); return; }
    let live = true;
    setData(null);
    load(mode).then((d) => live && setData(d)).catch(() => { delete loading[mode]; if (live) setError('Could not load the quest data. Reload the page to try again.'); });
    return () => { live = false; };
  }, [enabled, mode]);
  // Right after a mode switch, the state can still hold the other mode's list for one render.
  return { data: data?.mode === mode ? data : cache[mode] ?? null, error };
}
