// In-game time. One real second is 7 in-game seconds. In-game midnight on the first clock was 3 hours after
// Unix time 0 (Moscow time, UTC+3); the second clock is 12 hours later. Same rule as adamburgess/tarkov-time.
const DAY = 24 * 3600 * 1000;
const RATIO = 7;

// In-game time of day in milliseconds since in-game midnight.
export function tarkovTimeOfDay(realMs: number, clock: 'left' | 'right', correction = 0): number {
  const offset = 3 * 3600 * 1000 + (clock === 'right' ? 12 * 3600 * 1000 : 0);
  return ((offset + realMs * RATIO + correction) % DAY + DAY) % DAY;
}

// Both clocks change minute at the same instant. Round up to avoid an early tick.
export const nextClockTick = (gameMs: number) => Math.ceil((60000 - gameMs % 60000) / RATIO);

export function clockCorrection(observedAt: number, input: string): number | null {
  if (!/^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/.test(input)) return null;
  const [h, m, s = 0] = input.split(':').map(Number);
  const diff = ((h * 60 + m) * 60 + s) * 1000 - tarkovTimeOfDay(observedAt, 'left');
  return (diff + DAY * 1.5) % DAY - DAY / 2;
}

// Real milliseconds until the in-game clock next shows `hour`:00.
export function realMsUntilTarkovHour(realMs: number, clock: 'left' | 'right', hour: number): number {
  const now = tarkovTimeOfDay(realMs, clock);
  let target = hour * 3600 * 1000;
  if (target <= now) target += DAY;
  return (target - now) / RATIO;
}

export const formatClock = (ms: number) => {
  const m = Math.floor(ms / 60000);
  return `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
};

export const formatDuration = (ms: number) => {
  const s = Math.max(0, Math.round(ms / 1000));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return h ? `${h} h ${m} min` : m ? `${m} min` : `${s % 60} s`;
};
