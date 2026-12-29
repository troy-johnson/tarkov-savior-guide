type FoldStorage = Pick<Storage, 'getItem' | 'setItem'>;

const storageKey = (key: string) => `tarkov-savior-guide-fold:${key}`;

export function readFold(key: string, storage = () => window.localStorage as FoldStorage): boolean {
  try { return storage().getItem(storageKey(key)) === 'open'; } catch { return false; }
}

export function writeFold(key: string, open: boolean, storage = () => window.localStorage as FoldStorage): void {
  try { storage().setItem(storageKey(key), open ? 'open' : 'closed'); } catch { /* Keep the current view usable. */ }
}
