import { useEffect, useMemo, useState } from 'react';
import { useCraftData } from '../hooks/useCraftData';
import { countdown, kinds, MAX_TIMERS, parseTimers, remaining, togglePause, type Timer, type TimerKind } from '../lib/hideoutTimers';
import type { Station } from '../lib/hideout';
import type { GameMode } from '../data/mapIntel';
import { Fold } from './Fold';

function useTimers(note?: string) {
  const timers = useMemo(() => parseTimers(note), [note]);
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    if (!timers.length) return;
    const tick = () => setNow(Date.now());
    tick();
    const id = window.setInterval(tick, 1000);
    window.addEventListener('focus', tick);
    return () => { clearInterval(id); window.removeEventListener('focus', tick); };
  }, [timers]);
  return { timers, now };
}

export function TimerReminder({ note }: { note?: string }) {
  const { timers, now } = useTimers(note);
  const due = timers.filter(t => !remaining(t, now));
  if (!due.length) return null;
  return <div role="status" className="card pad" data-domain="craft" style={{ overflowWrap: 'anywhere' }}>
    <a href="#/hideout">Hideout · {due.length} due</a> · {due.map(t => t.name).join(', ')}
  </div>;
}

export function HideoutTimers({ mode, stations, note, save }: {
  mode: GameMode; stations: Station[]; note?: string; save: (note: string) => void;
}) {
  const { timers, now } = useTimers(note);
  const [tooLong, setTooLong] = useState(false);
  const write = (rows: Timer[]) => {
    const note = rows.length ? JSON.stringify(rows) : '';
    // Leave room for pause timestamps under the squad record limit.
    if (note.length > 4000 - rows.filter(t => !t.paused).length * 26) {
      setTooLong(true);
      return false;
    }
    setTooLong(false);
    save(note);
    return true;
  };
  return <section className="card timer-panel" data-domain="craft" aria-label="Hideout timers">
    {timers.length > 0 ? <div className="timer-panel__list">
      <div className="sectionhead"><h2 className="h3">Timers</h2><span className="count">{timers.length}</span></div>
      {[...timers].sort((a, b) => remaining(a, now) - remaining(b, now)).map(t => {
        const left = remaining(t, now);
        return <div className="sectionhead" key={t.id}>
          <strong style={{ overflowWrap: 'anywhere' }}>{t.name}</strong>
          <span className="small">{t.kind} · {left ? `${t.paused ? 'Paused · ' : ''}${countdown(left)}` : t.kind === 'Fuel' ? 'Check fuel' : 'Ready to check'}</span>
          {left > 0 && !t.paused && <span className="small muted">Due {new Date(t.end).toLocaleString()}</span>}
          <div className="bringfilter">
            {left > 0 && <button className="btn" onClick={() => write(timers.map(row => row.id === t.id ? togglePause(row, Date.now()) : row))}>{t.paused ? 'Resume' : 'Pause'}</button>}
            <button className="btn" onClick={() => write(timers.filter(row => row.id !== t.id))}>{left ? 'Cancel' : 'Dismiss'}</button>
          </div>
        </div>;
      })}
    </div> : null}
    <Fold title="Add timer" summary={timers.length === 0 ? 'No timers' : undefined}>
      <NewTimer mode={mode} stations={stations} full={timers.length >= MAX_TIMERS} tooLong={tooLong}
        add={(timer) => write([...timers, timer])} />
    </Fold>
  </section>;
}

function NewTimer({ mode, stations, full, tooLong, add }: {
  mode: GameMode; stations: Station[]; full: boolean; tooLong: boolean; add: (timer: Timer) => boolean;
}) {
  const { data, error } = useCraftData(mode);
  const [kind, setKind] = useState<TimerKind>('Craft');
  const [name, setName] = useState('');
  const [time, setTime] = useState(['0', '0', '0']);
  const [preset, setPreset] = useState('');
  const presets = useMemo(() => {
    if (kind === 'Fuel') return [];
    if (kind === 'Construction') return stations.flatMap(s => s.levels.filter(l => l.time > 0)
      .map(l => ({ name: `${s.name} · Level ${l.level}`, seconds: l.time })));
    return data?.crafts.filter(c => c.t > 0).map(c => ({
      name: `${data.stations[c.s]} ${c.l} · ${data.items[c.out[0]]?.[0] ?? c.out[0]} ×${c.out[1]}`, seconds: c.t,
    })).sort((a, b) => a.name.localeCompare(b.name)) ?? [];
  }, [kind, stations, data]);
  const seconds = Number(time[0]) * 3600 + Number(time[1]) * 60 + Number(time[2]);
  return <form onSubmit={e => {
      e.preventDefault();
      if (!name.trim() || seconds <= 0 || full) return;
      const id = Date.now();
      if (!add({ id, name: name.trim().slice(0, 80), kind, end: id + seconds * 1000 })) return;
      setPreset(''); setName(kind === 'Fuel' ? 'Generator' : ''); setTime(['0', '0', '0']);
    }}>
      <div className="bringfilter">{kinds.map(k => <button type="button" key={k} className={kind === k ? 'btn primary' : 'btn'} aria-pressed={kind === k}
        onClick={() => { setKind(k); setName(k === 'Fuel' ? 'Generator' : ''); setPreset(''); setTime(['0', '0', '0']); }}>{k}</button>)}</div>
      <p className="small muted">{kind === 'Fuel' ? 'Enter the remaining generator time shown in game.' : 'Choose a base time or enter the time remaining in game.'} Exfil shows reminders when open. Check the game before you update progress.</p>
      {kind === 'Craft' && error && <p role="alert">Craft times unavailable. Enter the time manually.</p>}
      <div className="sectionhead">
        {kind !== 'Fuel' && <select className="field" style={{ maxWidth: '100%' }} aria-label="Base time" value={preset} onChange={e => {
          const value = e.target.value;
          setPreset(value);
          const row = presets[Number(value)];
          setName(value ? row.name.slice(0, 80) : '');
          setTime(countdown(value ? row.seconds * 1000 : 0).split(':').map(v => String(Number(v))));
        }}>
          <option value="">Custom time</option>
          {presets.map((p, i) => <option key={i} value={i}>{p.name} · {countdown(p.seconds * 1000)}</option>)}
        </select>}
        <input className="field" aria-label="Timer name" placeholder="Timer name" maxLength={80} value={name} required onChange={e => setName(e.target.value)} />
      </div>
      <div className="sectionhead" style={{ alignItems: 'end' }}>
        {['Hours', 'Minutes', 'Seconds'].map((unit, i) => <label key={unit} className="small">{unit}<br />
          <input className="field" style={{ width: '5em' }} type="number" min={0} max={i ? 59 : 9999} value={time[i]}
            onChange={e => setTime(time.map((v, j) => j === i ? e.target.value : v))} /></label>)}
        <button className="btn primary" disabled={!name.trim() || !(seconds > 0) || full}>Start timer</button>
      </div>
      {full && <p>Remove a timer before adding another.</p>}
      {tooLong && <p role="alert">Shorten the timer name or remove another timer.</p>}
    </form>;
}
