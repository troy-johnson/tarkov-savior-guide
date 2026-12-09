import { useEffect, useState } from 'react';
import type { TraderTaskFile } from '../lib/traderTasks';

// Loads src/data/trader-tasks.json once (about 60 kB gzip), for the Quests tab and the raid planner.
let cache: TraderTaskFile | null = null;
let loading: Promise<TraderTaskFile> | null = null;

export function useTaskData(enabled = true) {
  const [data, setData] = useState<TraderTaskFile | null>(cache);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!enabled || cache) return;
    let live = true;
    loading ??= import('./trader-tasks.json').then((m) => (cache = m.default as unknown as TraderTaskFile));
    loading.then((d) => live && setData(d)).catch(() => { loading = null; if (live) setError('Could not load the quest data. Reload the page to try again.'); });
    return () => { live = false; };
  }, [enabled]);
  return { data, error };
}
