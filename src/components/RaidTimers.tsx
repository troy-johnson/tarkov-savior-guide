import { useEffect, useState } from 'react';
import type { GameMode } from '../data/mapIntel';
import { formatClock, formatDuration, tarkovTimeOfDay } from '../lib/tarkovTime';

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

// The two raid times you can pick on the map screen, in one line (beside "Pick a raid").
export function RaidClocks() {
  const now = useNow();
  return (
    <div className="miniclocks" title="The two times you can pick on the map screen. One real minute is 7 in-game minutes. Factory and The Lab have fixed times.">
      <span className="label">Raid time</span>
      {(['left', 'right'] as const).map((c) => (
        <span key={c} className="miniclock"><span className="num">{formatClock(tarkovTimeOfDay(now, c))}</span><span className="small muted">{c === 'left' ? 'left' : 'right'}</span></span>
      ))}
    </div>
  );
}

export function TraderRestocks({ mode }: { mode: GameMode }) {
  const now = useNow();
  const { rows, error } = useRestocks(mode);
  const sorted = [...(rows ?? [])].sort((a, b) => (a.at < now ? Infinity : a.at) - (b.at < now ? Infinity : b.at));
  return (
    <section className="card pad timers">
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
