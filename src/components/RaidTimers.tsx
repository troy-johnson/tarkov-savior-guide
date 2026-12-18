import { useEffect, useState } from 'react';
import type { GameMode } from '../data/mapIntel';
import { clockCorrection, formatClock, formatDuration, nextClockTick, tarkovTimeOfDay } from '../lib/tarkovTime';

// In-game clocks and trader restock timers. Restock times come live from tarkov.dev (rebuilt about every hour),
// fetched when the card opens and every 15 minutes.
type Restock = { id: string; name: string; at: number };
const TRADERS = ['prapor', 'therapist', 'fence', 'skier', 'peacekeeper', 'mechanic', 'ragman', 'jaeger', 'lightkeeper', 'ref'];

function useNow() {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, []);
  return now;
}

function useRestocks(mode: GameMode) {
  const [rows, setRows] = useState<Restock[] | null>(null);
  const [error, setError] = useState(false);
  useEffect(() => {
    let live = true;
    const load = async () => {
      try {
        const [t, en] = await Promise.all([
          fetch(`https://json.tarkov.dev/${mode}/traders`).then((r) => r.json()),
          fetch(`https://json.tarkov.dev/${mode}/traders_en`).then((r) => r.json()),
        ]);
        const list = Object.values(t.data as Record<string, { id: string; name: string; normalizedName: string; resetTime?: string }>)
          .filter((x) => TRADERS.includes(x.normalizedName) && x.resetTime)
          .map((x) => ({ id: x.id, name: en.data[x.name] ?? x.normalizedName, at: Date.parse(x.resetTime!) }));
        if (live) { setRows(list); setError(false); }
      } catch {
        if (live) setError(true);
      }
    };
    void load();
    const timer = window.setInterval(load, 15 * 60 * 1000);
    return () => { live = false; window.clearInterval(timer); };
  }, [mode]);
  return { rows, error };
}

const CLOCK_KEY = 'tarkov-savior-guide-clock-offset';

export function RaidClocks() {
  const [now, setNow] = useState(Date.now);
  const [offset, setOffset] = useState(() => Number(sessionStorage.getItem(CLOCK_KEY)) || 0);
  const [sample, setSample] = useState<number | null>(null);
  const [value, setValue] = useState('');
  const correction = sample === null ? null : clockCorrection(sample, value.trim());
  useEffect(() => {
    let timer: number;
    const tick = () => {
      window.clearTimeout(timer);
      const t = Date.now();
      setNow(t);
      timer = window.setTimeout(tick, nextClockTick(tarkovTimeOfDay(t, 'left', offset)));
    };
    tick();
    document.addEventListener('visibilitychange', tick);
    window.addEventListener('focus', tick);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', tick);
      window.removeEventListener('focus', tick);
    };
  }, [offset]);
  function apply(ms: number) {
    sessionStorage.setItem(CLOCK_KEY, String(ms));
    setOffset(ms);
    setSample(null);
  }
  return (
    <div className="miniclocks">
      <span className="label" title="One real minute is 7 in-game minutes. Factory and The Lab have fixed times.">Raid time{offset ? ' · Adjusted' : ''}</span>
      {(['left', 'right'] as const).map((c) => (
        <span key={c} className="miniclock"><span className="num">{formatClock(tarkovTimeOfDay(now, c, offset))}</span></span>
      ))}
      <button className="btn" type="button" aria-expanded={sample !== null} onClick={() => {
        setSample(sample === null ? Date.now() : null);
        setValue('');
      }}>{sample === null ? 'Sync clocks' : 'Cancel'}</button>
      {offset !== 0 && <button className="btn" type="button" onClick={() => apply(0)}>Reset</button>}
      {sample !== null && (
        <form className="clocksync small" onSubmit={e => { e.preventDefault(); if (correction !== null) apply(correction); }}>
          <label>Enter the left raid time you saw when you clicked Sync clocks. Use 24-hour time.
            <input className="field" autoFocus placeholder="HH:MM or HH:MM:SS" value={value} onChange={e => setValue(e.target.value)} />
          </label>
          <button className="btn primary" disabled={correction === null}>Apply to this tab</button>
        </form>
      )}
    </div>
  );
}

export function TraderRestocks({ mode }: { mode: GameMode }) {
  const now = useNow();
  const { rows, error } = useRestocks(mode);
  const sorted = [...(rows ?? [])].sort((a, b) => (a.at < now ? Infinity : a.at) - (b.at < now ? Infinity : b.at));
  return (
    <section className="card pad timers strip" data-domain="intel">
      <div className="sectionhead"><h3 className="h2">Trader restock</h3><span className="small muted">{mode === 'pve' ? 'PvE' : 'PvP'}</span></div>
      {error && !rows ? <p className="small muted">Could not load restock times from tarkov.dev.</p> : null}
      {!rows && !error ? <p className="small muted">Loading…</p> : null}
      <div className="restocks">
        {sorted.map((r) => (
          <div key={r.id} className={`restock${r.at - now < 10 * 60 * 1000 && r.at > now ? ' soon' : ''}`}>
            <span>{r.name}</span>
            <span className="small">{r.at > now ? formatDuration(r.at - now) : 'restocked; next time after the data refreshes'}</span>
          </div>
        ))}
      </div>
      <p className="small muted">Restock times from tarkov.dev, refreshed every 15 minutes.</p>
    </section>
  );
}
