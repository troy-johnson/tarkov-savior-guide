import { useCallback, useEffect, useState } from 'react';

// "Packed" ticks for the raid kit, saved per run profile and map in this browser.
const key = (runId: string, map: string) => `tarkov-savior-guide-packed:${runId}:${map}`;

export function usePacked(runId: string, map: string) {
  const read = useCallback(() => {
    try {
      return new Set<string>(JSON.parse(window.localStorage.getItem(key(runId, map)) ?? '[]'));
    } catch {
      return new Set<string>();
    }
  }, [runId, map]);
  const [packed, setPacked] = useState<Set<string>>(read);
  useEffect(() => setPacked(read()), [read]);

  const toggle = useCallback(
    (item: string, on: boolean) => {
      setPacked((prev) => {
        const next = new Set(prev);
        if (on) next.add(item);
        else next.delete(item);
        window.localStorage.setItem(key(runId, map), JSON.stringify([...next]));
        return next;
      });
    },
    [runId, map],
  );
  return { packed, toggle };
}
