import { useEffect, useState } from 'react';
import type { HideoutFile } from '../lib/hideout';

let cache: HideoutFile | null = null;

export function useHideoutData() {
  const [data, setData] = useState<HideoutFile | null>(cache);
  const [error, setError] = useState(false);
  useEffect(() => {
    if (data) return;
    let live = true;
    import('../data/hideout.json').then(m => {
      cache = m.default as unknown as HideoutFile;
      if (live) setData(cache);
    }).catch(() => { if (live) setError(true); });
    return () => { live = false; };
  }, [data]);
  return { data, error };
}
