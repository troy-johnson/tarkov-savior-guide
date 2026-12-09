import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { SyncStatus } from '../hooks/useProgress';
import { SyncDot } from './SquadPanel';
import type { Route } from '../hooks/useRoute';
import { WarnIcon } from './ui';
import { PLAY_MODES, type PlayMode } from '../lib/playMode';

export type RunStats = {
  requiredPct: number;
  chaptersDone: number;
  chaptersTotal: number;
  evidenceDone: number;
  evidenceTotal: number;
  evidenceNeed: number;
  availableNow: number;
  warningsAhead: number;
};

export function EvidenceDots({ done, total, need }: { done: number; total: number; need: number }) {
  return (
    <span className="ev-dots" aria-label={`${done} of ${total} major evidence, ${need} needed`}>
      {Array.from({ length: total }, (_, i) => (
        <i key={i} className={`ev-dot${i < done ? ' on' : i < need ? ' need' : ''}`} />
      ))}
    </span>
  );
}

function ProfileMenu({ runId, onLoadRun, onExport, onImport, message, squadPanel, sync, isSquad }: {
  runId: string;
  squadPanel: ReactNode;
  sync: SyncStatus;
  isSquad: boolean;
  onLoadRun: (id: string) => void;
  onExport: () => void;
  onImport: (file: File) => void;
  message: string | null;
}) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState(runId);
  const ref = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  useEffect(() => setName(runId), [runId]);
  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      const t = e.target as HTMLElement;
      if (!ref.current?.contains(t) && !t.closest('.confirm-backdrop')) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', onDoc);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('mousedown', onDoc); document.removeEventListener('keydown', onKey); };
  }, [open]);

  return (
    <div className="profile" ref={ref}>
      <button type="button" className="btn dark" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8" r="4" fill="none" stroke="currentColor" strokeWidth="2" /><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6" fill="none" stroke="currentColor" strokeWidth="2" /></svg>
        <span className="profile__name">{runId}</span>
        <SyncDot sync={sync} />
      </button>
      {open ? (
        <div className="hovercard profile__menu">
          {squadPanel}
          {!isSquad ? (
            <>
              <label className="label" htmlFor="run-name">Run profile name (this browser)</label>
              <div className="profile__row">
                <input id="run-name" className="field" value={name} onChange={(e) => setName(e.target.value)} />
                <button type="button" className="btn" onClick={() => onLoadRun(name)}>Load</button>
              </div>
            </>
          ) : null}
          <button type="button" className="btn wide" onClick={onExport}>⤓ Export progress</button>
          <button type="button" className="btn wide" onClick={() => fileRef.current?.click()}>⤒ Import progress</button>
          <input ref={fileRef} type="file" accept="application/json,.json" hidden
            onChange={(e) => { const f = e.target.files?.[0]; if (f) onImport(f); e.target.value = ''; }} />
          {message ? <p className="small" role="status">{message}</p> : null}
          <p className="small muted">ⓘ {isSquad ? 'Export and import act on your own progress in the squad.' : 'Progress is saved in this browser only. Export it, or create a squad, to use it elsewhere.'}</p>
        </div>
      ) : null}
    </div>
  );
}

export function AppHeader({ route, go, stats, runId, onLoadRun, onExport, onImport, importMessage, squadPanel, sync, isSquad, mode, onMode }: {
  mode: PlayMode;
  onMode: (m: PlayMode) => void;
  squadPanel: ReactNode;
  sync: SyncStatus;
  isSquad: boolean;
  route: Route;
  go: (r: Route) => void;
  stats: RunStats;
  runId: string;
  onLoadRun: (id: string) => void;
  onExport: () => void;
  onImport: (file: File) => void;
  importMessage: string | null;
}) {
  return (
    <header className="appbar">
      <div className="appbar__inner">
        <a className="brand" href="#/planner">
          <svg width="30" height="30" viewBox="0 0 30 30" aria-hidden="true"><circle cx="15" cy="15" r="13" fill="none" stroke="#F2EFE6" strokeWidth="2" /><path d="M15 4v6M15 20v6M4 15h6M20 15h6" stroke="#F2EFE6" strokeWidth="2" /><circle cx="15" cy="15" r="3" fill="#7EA2FF" /></svg>
          <span>Savior Guide</span>
        </a>
        <nav className="tabs" aria-label="Main">
          <a className="tab" href="#/planner" aria-current={route.view === 'planner' ? 'page' : undefined}>Raid planner</a>
          <a className="tab" href="#/journal" aria-current={route.view === 'journal' ? 'page' : undefined}>Journal</a>
          <a className="tab" href="#/quests" aria-current={route.view === 'quests' ? 'page' : undefined}>Quests</a>
          <a className="tab" href="#/intel" aria-current={route.view === 'intel' ? 'page' : undefined}>Intel</a>
          <a className="tab" href="#/hideout" aria-current={route.view === 'hideout' ? 'page' : undefined}>Hideout</a>
          <a className="tab" href="#/items" aria-current={route.view === 'items' ? 'page' : undefined}>Items</a>
          <a className="tab" href="#/profit" aria-current={route.view === 'profit' ? 'page' : undefined}>Profit</a>
          <a className="tab" href="#/season" aria-current={route.view === 'season' ? 'page' : undefined}>Season 2</a>
        </nav>
        <button type="button" className="runstats" onClick={() => go({ view: 'overview' })} aria-label="Open run overview">
          <span className="stat"><span className="v">{stats.requiredPct}%</span><span className="k">Required steps</span></span>
          <span className="stat"><span className="v">{stats.chaptersDone} / {stats.chaptersTotal}</span><span className="k">Chapters</span></span>
          <span className="stat"><span className="v">{stats.evidenceDone} / {stats.evidenceTotal} <EvidenceDots done={stats.evidenceDone} total={stats.evidenceTotal} need={stats.evidenceNeed} /></span><span className="k">Major evidence · need {stats.evidenceNeed}</span></span>
          <span className="stat"><span className="v avail">{stats.availableNow}</span><span className="k">Available now</span></span>
        </button>
        {stats.warningsAhead ? (
          <a className="noreturn" href="#/overview"><WarnIcon /> {stats.warningsAhead} point{stats.warningsAhead === 1 ? '' : 's'} of no return ahead</a>
        ) : null}
        <span className="status small modeswitch" role="radiogroup" aria-label="Game mode: progress is kept separately per mode">
          {PLAY_MODES.map(([k, label]) => (
            <button key={k} type="button" role="radio" aria-checked={mode === k} className={mode === k ? 'on' : ''} onClick={() => onMode(k)}>{label}</button>
          ))}
        </span>
        <ProfileMenu runId={runId} onLoadRun={onLoadRun} onExport={onExport} onImport={onImport} message={importMessage} squadPanel={squadPanel} sync={sync} isSquad={isSquad} />
      </div>
    </header>
  );
}
