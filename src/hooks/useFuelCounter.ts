import { useEffect, useState } from 'react';
import { readSetting, writeSetting } from '../lib/browserStorage';
import { FLEA_SNOOZE_KEY, fuelQuestionSnoozed, parseFuel, snoozeFuelQuestion, type FuelReading } from '../lib/fuel';

const URL = import.meta.env.VITE_FUEL_COUNTER_URL || 'https://exfil-fuel-counter.troyjohnson.workers.dev';
const REFRESH = 15 * 60_000;
let cached: FuelReading | null = null;
let lastAttempt = -Infinity;
let pending: Promise<void> | null = null;

function refreshFuel() {
  if (pending) return pending;
  if (Date.now() - lastAttempt < REFRESH) return;
  lastAttempt = Date.now();
  pending = fetch(`${URL.replace(/\/$/, '')}/api/fuel`, { signal: AbortSignal.timeout(10_000) })
    .then(async (response) => {
      const reading = response.ok ? parseFuel(await response.json()) : null;
      if (reading) cached = reading;
    })
    .catch(() => { /* Keep the last good reading, or the official link. */ })
    .finally(() => { pending = null; });
  return pending;
}

export function useFuelCounter(enabled: boolean) {
  const [reading, setReading] = useState(cached);
  const [now, setNow] = useState(Date.now);
  const [until, setUntil] = useState(() => readSetting(FLEA_SNOOZE_KEY));

  useEffect(() => {
    if (!enabled) return;
    let active = true;
    const update = async () => {
      if (document.visibilityState !== 'visible') return;
      setNow(Date.now());
      setReading(cached);
      await refreshFuel();
      if (active) setReading(cached);
    };
    void update();
    const timer = window.setInterval(update, 60_000);
    document.addEventListener('visibilitychange', update);
    return () => {
      active = false;
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', update);
    };
  }, [enabled]);

  useEffect(() => {
    const syncSnooze = (event: StorageEvent) => {
      if (event.key !== FLEA_SNOOZE_KEY && event.key !== null) return;
      setUntil(readSetting(FLEA_SNOOZE_KEY));
      setNow(Date.now());
    };
    window.addEventListener('storage', syncSnooze);
    return () => window.removeEventListener('storage', syncSnooze);
  }, []);

  const postpone = () => {
    const time = Date.now();
    const next = snoozeFuelQuestion(time);
    writeSetting(FLEA_SNOOZE_KEY, next);
    setUntil(next);
    setNow(time);
  };
  return {
    reading: enabled ? reading : null, now, postpone,
    shouldConfirm: enabled && Boolean(reading && reading.liters >= reading.target) && !fuelQuestionSnoozed(until, now),
  };
}
