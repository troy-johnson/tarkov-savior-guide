import { useCallback, useEffect, useState } from 'react';

const readKey = (key: string) => {
  try {
    return new Set<string>(JSON.parse(window.localStorage.getItem(key) ?? '[]'));
  } catch {
    return new Set<string>();
  }
};

// "Packed" ticks for the raid kit, saved in this browser under `key` (see packedKey in src/lib/packed.ts).
export function usePacked(key: string) {
  const [packed, setPacked] = useState<Set<string>>(() => readKey(key));
  useEffect(() => setPacked(readKey(key)), [key]);

  const toggle = useCallback(
    (item: string, on: boolean) => {
      setPacked((prev) => {
        const next = new Set(prev);
        if (on) next.add(item);
        else next.delete(item);
        window.localStorage.setItem(key, JSON.stringify([...next]));
        return next;
      });
    },
    [key],
  );
  const clear = useCallback(() => {
    window.localStorage.removeItem(key);
    setPacked(new Set());
  }, [key]);
  return { packed, toggle, clear };
}
