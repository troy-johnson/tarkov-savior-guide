export const TARGET = 8_000_000;
export const STALE_AFTER = 3 * 60 * 60_000;
const MAX_LITERS = 1_000_000_000;
const SAMPLE_INTERVAL = 6 * 60 * 60_000;
const RETENTION = 14 * 24 * 60 * 60_000;
const LABEL = 'Liters transferred:';

export function parseLiters(body: string): number | null {
  // The template starts with an inline picture. Decode only the markup next to the reading.
  if (!/^\s*\{\s*"template"\s*:\s*"/.test(body.slice(0, 150))) return null;
  const labelAt = body.lastIndexOf(LABEL);
  if (labelAt < 0) return null;
  const start = labelAt + LABEL.length;
  const tail = body.slice(start, start + 600)
    .replace(/\\u(003c|003e|0022|00a0)/gi, (_, hex: string) => String.fromCharCode(parseInt(hex, 16)))
    .replace(/\\\//g, '/')
    .replace(/\\[rnt]/g, ' ');
  const match = /^<\/span>\s*<\/div>\s*<div class="counter">\s*<span>>[ \t]*<\/span>[ \t]*([0-9 ,.\u00a0]+?)\s*<span><<\/span>/.exec(tail);
  if (!match) return null;
  const digits = match[1].trim().replace(/\u00a0/g, ' ');
  if (!/^(?:\d+|\d{1,3}([ ,.])\d{3}(?:\1\d{3})*)$/.test(digits)) return null;
  const liters = Number(digits.replace(/[ ,\.]/g, ''));
  return Number.isSafeInteger(liters) && liters <= MAX_LITERS ? liters : null;
}

type Reading = { at: number; liters: number };
export type CounterState = {
  latest: Reading | null;
  checkedAt: number | null;
  failedAt: number | null;
  suspect: number | null;
  history: Reading[];
};

export function recordCheck(state: CounterState, at: number, liters: number | null): CounterState {
  if (state.checkedAt !== null && at <= state.checkedAt) return state;
  const next = { ...state, checkedAt: at, history: state.history.filter((point) => point.at > at - RETENTION) };
  if (liters === null) return { ...next, failedAt: at };
  // Accept a drop when the next check confirms it. The counter keeps rising, so the second value can be higher.
  const confirmed = state.suspect !== null && liters >= state.suspect;
  if (state.latest && liters < state.latest.liters && !confirmed) {
    return { ...next, failedAt: at, suspect: liters };
  }
  const latest = { at, liters };
  const last = next.history.at(-1);
  if (!last || at - last.at >= SAMPLE_INTERVAL) next.history.push(latest);
  return { ...next, latest, suspect: null };
}
