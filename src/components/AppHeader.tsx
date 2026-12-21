import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { SyncStatus } from '../hooks/useProgress';
import { TRAY_DOWNLOAD } from '../lib/trayRelease';
import { SyncDot } from './SquadPanel';
import { UniversalSearch } from './UniversalSearch';
import type { Route } from '../hooks/useRoute';
import { Toggle, WarnIcon } from './ui';
import { useShowImages } from '../hooks/useGameImages';
import { PLAY_MODES, type PlayMode } from '../lib/playMode';
import { THEME_CHOICES } from '../lib/theme';
import { useTheme } from '../hooks/useTheme';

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

function ThemeSwitch() {
  const [theme, setTheme] = useTheme();
  return (
    <div className="profile__theme">
      <span className="label" id="theme-label">Theme</span>
      <span className="status small" role="radiogroup" aria-labelledby="theme-label">
        {THEME_CHOICES.map(([k, label]) => (
          <button key={k} type="button" role="radio" aria-checked={theme === k} className={theme === k ? 'on' : ''} onClick={() => setTheme(k)}>{label}</button>
        ))}
      </span>
    </div>
  );
}

// One switch for every game image (item art, photos, portraits, banners). Exfil's own logo and icons stay.
function ImagesSwitch() {
  const [show, setShow] = useShowImages();
  return <Toggle on={show} label="Show game images" onChange={setShow} />;
}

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
      <button type="button" className="btn dark profile__btn" aria-expanded={open} aria-label={`Profile and squad: ${runId}`} title={runId} onClick={() => setOpen((o) => !o)}>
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
          <ThemeSwitch />
          <ImagesSwitch />
          <button type="button" className="btn wide" onClick={onExport}>⤓ Export progress</button>
          <button type="button" className="btn wide" onClick={() => fileRef.current?.click()}>⤒ Import progress</button>
          <input ref={fileRef} type="file" accept="application/json,.json" hidden
            onChange={(e) => { const f = e.target.files?.[0]; if (f) onImport(f); e.target.value = ''; }} />
          {message ? <p className="small" role="status">{message}</p> : null}
          <a className="btn wide" href={TRAY_DOWNLOAD}>Download latest tray app (Windows ZIP)</a>
          <a className="btn wide" href="#/tray" onClick={() => setOpen(false)}>Tray setup and live raid status</a>
          <p className="small muted">ⓘ {isSquad ? 'Export and import act on your own progress in the squad.' : 'Progress is saved in this browser only. Export it, or create a squad, to use it elsewhere.'}</p>
        </div>
      ) : null}
    </div>
  );
}

// Main tabs: route view, link, label.
const TABS: Array<[Route['view'], string, string]> = [
  ['planner', '#/planner', 'Raid planner'], ['journal', '#/journal', 'Journal'], ['quests', '#/quests', 'Quests'], ['intel', '#/intel', 'Intel'],
  ['hideout', '#/hideout', 'Hideout'], ['items', '#/items', 'Items'], ['profit', '#/profit', 'Profit'], ['circle', '#/circle', 'Circle'], ['season', '#/season', 'Season 2'],
  ['goals', '#/goals', 'Goals'],
];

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
  // Phones: the tabs fold into a menu button beside the app name. The menu closes when the page changes.
  const [menu, setMenu] = useState(false);
  const routeKey = JSON.stringify(route);
  useEffect(() => { setMenu(false); }, [routeKey]);
  useEffect(() => {
    if (!menu) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setMenu(false); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [menu]);
  const current = TABS.find(([view]) => view === route.view)?.[2];
  return (
    <header className="appbar">
      <div className="appbar__inner">
        <button type="button" className="menubtn" aria-expanded={menu} aria-controls="main-tabs" aria-label={menu ? 'Close the menu' : 'Open the menu'} onClick={() => setMenu(!menu)}>
          <svg width="22" height="22" viewBox="0 0 22 22" aria-hidden="true">{menu
            ? <path d="M5 5l12 12M17 5L5 17" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
            : <path d="M3 6h16M3 11h16M3 16h16" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />}</svg>
        </button>
        <a className="brand" href="#/planner">
          {/* The logo art is made in tray/icon (go generate writes public/favicon.svg). */}
          <img className="brand__logo" src={`${import.meta.env.BASE_URL}favicon.svg`} width="30" height="30" alt="" />
          <span>Exfil</span>
          {current ? <span className="brand__page">{current}</span> : null}
        </a>
        <nav id="main-tabs" className={`tabs${menu ? ' open' : ''}`} aria-label="Main">
          {TABS.map(([view, href, label]) => (
            <a key={view} className="tab" href={href} aria-current={route.view === view ? 'page' : undefined} onClick={() => setMenu(false)}>{label}</a>
          ))}
        </nav>
        <UniversalSearch mode={mode === 'pve' ? 'pve' : 'regular'} />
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
