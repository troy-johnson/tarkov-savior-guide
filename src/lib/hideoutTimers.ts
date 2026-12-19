export const TIMER_KEY = 'hideout-timers';
export const MAX_TIMERS = 16;
export const kinds = ['Craft', 'Construction', 'Fuel'] as const;
export type TimerKind = typeof kinds[number];
export type Timer = { id: number; kind: TimerKind; name: string; end: number; paused?: number };

export function parseTimers(note?: string): Timer[] {
  try {
    const rows = JSON.parse(note || '[]');
    if (!Array.isArray(rows)) return [];
    return rows.filter(t => t && Number.isSafeInteger(t.id) && kinds.includes(t.kind) &&
      typeof t.name === 'string' && t.name.length <= 80 && Number.isSafeInteger(t.end) &&
      t.end > 0 && t.end < 8.64e15 && (t.paused === undefined || (Number.isSafeInteger(t.paused) && t.paused > 0)))
      .slice(0, MAX_TIMERS);
  } catch { return []; }
}

export const remaining = (timer: Timer, now: number) => timer.paused ?? Math.max(0, timer.end - now);

export function togglePause(timer: Timer, now: number): Timer {
  if (timer.paused) return { ...timer, end: now + timer.paused, paused: undefined };
  const left = remaining(timer, now);
  return left ? { ...timer, paused: left } : timer;
}

export function countdown(ms: number) {
  const s = Math.ceil(ms / 1000);
  return [Math.floor(s / 3600), Math.floor(s / 60) % 60, s % 60].map(n => String(n).padStart(2, '0')).join(':');
}
