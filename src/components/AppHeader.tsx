import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { SyncStatus } from '../hooks/useProgress';
import { TRAY_DOWNLOAD } from '../lib/trayRelease';
import { SyncDot } from './SquadPanel';
import { UniversalSearch } from './UniversalSearch';
import type { Route } from '../hooks/useRoute';
import { Toggle, WarnIcon } from './ui';
import { useShowImages } from '../hooks/useGameImages';
import { isPlayMode, PLAY_MODES, type PlayMode } from '../lib/playMode';
import { currentGroup, navGroups, type NavGroup } from '../lib/nav';
import { THEME_CHOICES } from '../lib/theme';
import { useTheme } from '../hooks/useTheme';
import { DesktopNav } from './DesktopNav';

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

const groupIcons: Record<NavGroup['id'], string> = {
  raid: 'M12 2l6 16-6-3-6 3 6-16zM4 22h16',
  quests: 'M9 4H5v17h14V4h-4M9 3h6v4H9zM8 13l2 2 5-5',
  gear: 'M3 8l9-5 9 5v9l-9 5-9-5zM3 8l9 5 9-5M12 13v9M7.5 5.5l9 5',
  hideout: 'M3 11l9-8 9 8v10H3zM9 21v-7h6v7',
  seasonal: 'M12 2v20M2 12h20M5 5l14 14M19 5L5 19',
};

const modeLabel = 'Game mode: progress is kept separately per mode';

export function AppHeader({ route, warningsAhead, runId, onLoadRun, onExport, onImport, importMessage, squadPanel, sync, isSquad, mode, onMode }: {
  mode: PlayMode;
  onMode: (m: PlayMode) => void;
  squadPanel: ReactNode;
  sync: SyncStatus;
  isSquad: boolean;
  route: Route;
  warningsAhead: number;
  runId: string;
  onLoadRun: (id: string) => void;
  onExport: () => void;
  onImport: (file: File) => void;
  importMessage: string | null;
}) {
  const current = currentGroup(route, mode);
  const groups = navGroups(mode);
  const showWarning = warningsAhead > 0 && (current?.id === 'raid' || current?.id === 'quests');
  const warning = `${warningsAhead} point${warningsAhead === 1 ? '' : 's'} of no return ahead`;
  const warningLink = (className: string) => <a className={`noreturn ${className}`} href="#/overview/warnings" aria-label={warning} title={warning}>
    <WarnIcon /> {warningsAhead}
  </a>;
  return (
    <header className="appbar">
      <div className="appbar__inner">
        <a className="brand" href="#/planner">
          {/* The logo art is made in tray/icon (go generate writes public/favicon.svg). */}
          <img className="brand__logo" src={`${import.meta.env.BASE_URL}favicon.svg`} width="30" height="30" alt="" />
          <span>Exfil</span>
        </a>
        <DesktopNav key={JSON.stringify([mode, route])} groups={groups} view={route.view} current={current} />
        <nav className="appbar__groups" aria-label="Main groups">
          {groups.map(group => (
            <a key={group.id} className="navlink" href={group.pages[0].href} aria-current={current?.id === group.id ? (group.pages.length === 1 ? 'page' : 'true') : undefined}>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d={groupIcons[group.id]} />
              </svg>
              {group.label}
            </a>
          ))}
        </nav>
        {showWarning ? warningLink('noreturn--desktop') : null}
        <UniversalSearch mode={mode} />
        <span className="status small modeswitch" role="radiogroup" aria-label={modeLabel}>
          {PLAY_MODES.map(([k, label]) => (
            <button key={k} type="button" role="radio" aria-checked={mode === k} className={mode === k ? 'on' : ''} onClick={() => onMode(k)}>{label}</button>
          ))}
        </span>
        <select className="modepick" aria-label={modeLabel} value={mode} onChange={e => {
          const value = e.target.value;
          if (isPlayMode(value)) onMode(value);
        }}>
          {PLAY_MODES.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
        <ProfileMenu runId={runId} onLoadRun={onLoadRun} onExport={onExport} onImport={onImport} message={importMessage} squadPanel={squadPanel} sync={sync} isSquad={isSquad} />
      </div>
      {current && current.pages.length > 1 ? (
        <div className="appbar__sub">
          <nav className="appbar__pages" aria-label={`${current.label} pages`}>
            {current.pages.map(p => (
              <a key={p.view} className="navlink" href={p.href} aria-current={p.view === route.view ? 'page' : undefined}>{p.label}</a>
            ))}
          </nav>
          {showWarning ? warningLink('noreturn--phone') : null}
        </div>
      ) : null}
    </header>
  );
}
