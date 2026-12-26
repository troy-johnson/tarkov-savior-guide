import { useEffect, useState } from 'react';
import type { LivePlayer } from '../hooks/useLiveRaid';
import { carriedHistory, readHistory, recordRaids, type RaidEntry } from '../lib/raidHistory';

const PREFIX = 'tarkov-savior-guide-raid-history:';

export function useRaidHistory(squad: string | undefined, live: LivePlayer[] | null) {
  const [saved, setSaved] = useState<{ squad: string; rows: RaidEntry[]; failed: boolean }>();
  useEffect(() => {
    if (!squad || !live) return;
    const key = PREFIX + squad;
    try {
      const raw = localStorage.getItem(key);
      const rows = recordRaids(raw === null
        ? carriedHistory(Object.keys(localStorage).filter(k => k.startsWith(PREFIX)).map(k => localStorage.getItem(k)), live.map(p => p.id))
        : readHistory(raw), live);
      const next = JSON.stringify(rows);
      if ((raw ?? '[]') !== next) localStorage.setItem(key, next);
      setSaved({ squad, rows, failed: false });
    } catch {
      setSaved(old => ({ squad, rows: recordRaids(old?.squad === squad ? old.rows : [], live), failed: true }));
    }
  }, [squad, live]);
  return saved?.squad === squad ? saved : undefined;
}

export function RaidHistory({ history, live, mode }: {
  history: ReturnType<typeof useRaidHistory>; live: LivePlayer[]; mode: RaidEntry['mode'];
}) {
  const [player, setPlayer] = useState('');
  const [allModes, setAllModes] = useState(false);
  const names = new Map(live.map(p => [p.id, p.name]));
  const rows = history?.rows.filter(r => (allModes || r.mode === mode) && (!player || player === r.player)) ?? [];
  return <details className="raid-history">
    <summary>Raid history · {rows.length} results · {rows.filter(r => r.exit === 'survived').length} survived · {rows.filter(r => r.exit === 'killed').length} killed</summary>
    <p className="small muted">This browser keeps the last 100 squad results from the tray, one per player. Keep Exfil open to avoid gaps. All modes includes unknown modes.</p>
    {history?.failed && <p role="alert">This browser could not save raid history.</p>}
    <div className="sectionhead">
      <select aria-label="Raid history player" value={player} onChange={e => setPlayer(e.target.value)}>
        <option value="">Whole squad</option>
        {live.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
      </select>
      <label><input type="checkbox" checked={allModes} onChange={e => setAllModes(e.target.checked)} /> All modes</label>
    </div>
    {!rows.length && <p className="small">No finished raids for this selection.</p>}
    <div className="raid-results">{rows.map(r => {
      const seconds = r.start === null ? null : Math.floor((r.end - r.start) / 1000);
      return <div key={`${r.player}:${r.end}`}>
        <strong>{names.get(r.player) ?? 'Former player'} · {r.map}</strong>
        <span>{r.exit === 'missinginaction' ? 'Missing in action' : r.exit || 'Unknown outcome'}</span>
        <span>{seconds === null ? 'Duration unknown' : `${Math.floor(seconds / 60)}m ${seconds % 60}s`}</span>
        <span className="small muted">{r.mode === 'regular' ? 'PvP' : r.mode === 'pve' ? 'PvE' : r.mode === 'seasonal' ? 'Seasonal' : 'Unknown mode'} · {new Date(r.end).toLocaleString()}</span>
      </div>;
    })}</div>
  </details>;
}
