import { rawKey } from './playMode.ts';

export const FLEA_KEY = 'flea-market';
export const FLEA_RAW_KEY = rawKey('seasonal', FLEA_KEY);
export const LEGACY_FLEA_KEY = 'tarkov-savior-guide-seasonal-flea-locked';

type FleaRecord = { current_note: unknown; updated_at: unknown };
type Player = { id: string; name: string };
type FleaMark = { player: Player; locked: boolean; at: number };

const timestamp = (value: unknown): number =>
  typeof value === 'string' && value.length <= 40 ? Date.parse(value) : NaN;

export function newestFleaMark(players: Player[], progress: Record<string, Record<string, FleaRecord>>): FleaMark | null {
  let newest: FleaMark | null = null;
  for (const player of players) {
    const record = progress[player.id]?.[FLEA_RAW_KEY];
    const note = record?.current_note;
    if (note !== 'locked' && note !== 'open') continue;
    const at = timestamp(record?.updated_at);
    if (!Number.isFinite(at) || at >= 8.64e15) continue;
    if (!newest || at > newest.at || (at === newest.at && player.id > newest.player.id)) {
      newest = { player, at, locked: note === 'locked' };
    }
  }
  return newest;
}

export const fleaIsLocked = (mark: FleaMark | null, legacy: string | null) => mark?.locked ?? legacy !== '0';

// A new mark must supersede the marks the browser has seen, even if its clock is behind.
export const fleaMarkTime = (mark: FleaMark | null, now: number) => new Date(Math.max(now, (mark?.at ?? 0) + 1)).toISOString();
