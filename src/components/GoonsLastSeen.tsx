import { useEffect, useState } from 'react';
import type { GameMode } from '../data/mapIntel';
import { goonsLastSeen, parseGoonReports, type GoonReport } from '../lib/goons';
import { RAID_MAPS, mapSlug } from '../lib/maps';

// Player reports of where the Goons were seen, live from tarkov.dev, fetched when the page opens and every 15 minutes.
// The GraphQL API is small; when it fails, the JSON feed (about 800 kB, it also holds all map data) is the fallback.
const QUERY = 'query($m: GameMode) { goonReports(gameMode: $m, limit: 10) { map { id name } timestamp } }';

async function loadReports(mode: GameMode): Promise<GoonReport[]> {
  try {
    const r = await fetch('https://api.tarkov.dev/graphql', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ query: QUERY, variables: { m: mode } }),
    });
    const j = await r.json();
    if (r.ok && Array.isArray(j?.data?.goonReports)) return parseGoonReports(j.data.goonReports);
  } catch { /* use the fallback */ }
  const r = await fetch(`https://json.tarkov.dev/${mode}/maps`, { cache: 'no-cache' });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  const j = await r.json();
  if (!Array.isArray(j?.data?.goonReports)) throw new Error('no goonReports');
  return parseGoonReports(j.data.goonReports);
}

function useGoonReports(mode: GameMode) {
  const [reports, setReports] = useState<GoonReport[] | null>(null);
  const [error, setError] = useState(false);
  useEffect(() => {
    let live = true;
    setReports(null); setError(false);
    const load = async () => {
      try {
        const list = await loadReports(mode);
        if (live) { setReports(list); setError(false); }
      } catch {
        if (live) setError(true);
      }
    };
    void load();
    const timer = window.setInterval(load, 15 * 60 * 1000);
    return () => { live = false; window.clearInterval(timer); };
  }, [mode]);
  return { reports, error };
}

function useMinute() {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 60 * 1000);
    return () => window.clearInterval(t);
  }, []);
  return now;
}

const MapLink = ({ name }: { name: string }) => {
  const map = RAID_MAPS.find((m) => m === name);
  return map ? <a href={`#/planner/${mapSlug(map)}`}>{name}</a> : <>{name}</>;
};

export function GoonsLastSeen({ mode }: { mode: GameMode }) {
  const now = useMinute();
  const { reports, error } = useGoonReports(mode);
  const { latest, earlier } = goonsLastSeen(reports ?? [], now);
  return (
    <div className="goons-seen">
      <div className="t">Goons last seen <span className="small muted">Knight, Big Pipe, Birdeye · {mode === 'pve' ? 'PvE' : 'PvP'}</span></div>
      {error && !reports ? <p className="small muted">Could not load Goons reports from tarkov.dev.</p> : null}
      {!reports && !error ? <p className="small muted">Loading…</p> : null}
      {reports && !latest ? <p className="small muted">No recent reports.</p> : null}
      {latest ? <div className="goons-latest"><strong><MapLink name={latest.map} /></strong> <span className="small">{latest.ago}</span></div> : null}
      {earlier.length ? (
        <div className="s">Before that: {earlier.map((r, i) => <span key={`${r.at}-${i}`}>{i ? ' · ' : ''}{r.map} <span className="muted">{r.ago}</span></span>)}</div>
      ) : null}
      <p className="small muted">Reports come from players on tarkov.dev and may be wrong. Refreshed every 15 minutes.</p>
    </div>
  );
}
