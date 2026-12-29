import { rawKey } from './playMode.ts';

const HOUR = 60 * 60_000;
const TARGET = 8_000_000;
const STALE_AFTER = 3 * HOUR;
const MAX_LITERS = 1_000_000_000;
export const OFFICIAL_COUNTER = 'https://www.escapefromtarkov.com/counter/untar-control';
export const FLEA_KEY = 'flea-market';
export const FLEA_RAW_KEY = rawKey('seasonal', FLEA_KEY);
export const LEGACY_FLEA_KEY = 'tarkov-savior-guide-seasonal-flea-locked';
export const FLEA_SNOOZE_KEY = 'tarkov-savior-guide-flea-check-after';

type Point = { at: number; liters: number };
export type FuelReading = {
  liters: number;
  target: number;
  readAt: number;
  checkedAt: number;
  history: Point[];
  stale: boolean;
};

const object = (value: unknown): Record<string, unknown> | null =>
  value !== null && typeof value === 'object' ? value as Record<string, unknown> : null;
const fuelValue = (value: unknown): value is number =>
  typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 && value <= MAX_LITERS;
const timestamp = (value: unknown): number =>
  typeof value === 'string' && value.length <= 40 ? Date.parse(value) : NaN;

export function parseFuel(value: unknown): FuelReading | null {
  const data = object(value);
  if (!data || !fuelValue(data.liters) || data.target !== TARGET || typeof data.stale !== 'boolean') return null;
  const readAt = timestamp(data.readAt);
  const checkedAt = timestamp(data.checkedAt);
  if (!Number.isFinite(readAt) || !Number.isFinite(checkedAt) || checkedAt < readAt) return null;
  const history: Point[] = [];
  if (Array.isArray(data.history)) {
    for (const raw of data.history.slice(0, 56)) {
      const point = object(raw);
      const at = timestamp(point?.at);
      if (point && fuelValue(point.liters) && Number.isFinite(at) && at < readAt && readAt - at <= 14 * 24 * HOUR) {
        history.push({ at, liters: point.liters });
      }
    }
    history.sort((a, b) => a.at - b.at);
  }
  return { liters: data.liters, target: TARGET, readAt, checkedAt, history, stale: data.stale };
}

export const fuelPercent = ({ liters, target }: FuelReading) => Math.min(100, Math.floor(liters * 100 / target));
export const fuelStale = (reading: FuelReading, now: number) => reading.stale || now - reading.readAt > STALE_AFTER;

// Average liters per millisecond over the retained history.
export function fuelRate({ history, readAt, liters }: FuelReading): number | null {
  const first = history[0];
  if (!first || readAt - first.at < 12 * HOUR || liters <= first.liters) return null;
  return (liters - first.liters) / (readAt - first.at);
}

export function estimatedOpening(reading: FuelReading): Date | null {
  const remaining = reading.target - reading.liters;
  const rate = fuelRate(reading);
  if (!rate || remaining <= 0) return null;
  const estimate = new Date(reading.readAt + remaining / rate);
  return Number.isFinite(estimate.getTime()) ? estimate : null;
}

type FleaRecord = { current_note: unknown; updated_at: unknown };
type Player = { id: string; name: string };
type FleaMark = { player: Player; locked: boolean; at: number };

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

export const snoozeFuelQuestion = (now: number) => String(now + 6 * HOUR);
export function fuelQuestionSnoozed(until: string | null, now: number) {
  const expiry = Number(until);
  return expiry > now && expiry <= now + 6 * HOUR;
}
