import { useEffect, useRef, useState, type ReactNode } from 'react';
import { GameImage } from './GameImage';
import { useImageData, useShowImages } from '../hooks/useGameImages';
import { initials, itemImage } from '../lib/gameImages';
import { itemRefs, type StepImage } from '../data/fieldData';
import { endingLabel, pathVerdict } from '../lib/endings';
import type { StepStatus, StepView } from '../types';

// ---------- Checkbox: native input, drawn box, 44 px hit area ----------
export type CheckState = 'empty' | 'progress' | 'done' | 'na';

export function Checkbox({ state, label, onChange, small, disabled }: {
  state: CheckState;
  label: string;
  onChange?: (checked: boolean) => void;
  small?: boolean;
  disabled?: boolean;
}) {
  return (
    <label className="cbwrap" title={label}>
      <input
        className="sr"
        type="checkbox"
        aria-label={label}
        checked={state === 'done'}
        disabled={disabled || state === 'na'}
        onChange={(event) => onChange?.(event.target.checked)}
      />
      <span className={`cb${small ? ' sm' : ''}${state === 'done' ? ' on' : state === 'progress' ? ' half' : state === 'na' ? ' na' : ''}`} aria-hidden="true">
        {state === 'done' ? (
          <svg width="16" height="16" viewBox="0 0 16 16"><path d="M3 8.5l3 3 7-7" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" /></svg>
        ) : null}
      </span>
    </label>
  );
}

// The main checkbox is this browser's player.
export function stepCheckState(step: StepView): CheckState {
  if (!step.me.isApplicable) return 'na';
  if (step.me.isComplete) return 'done';
  if (step.progress.status === 'in_progress') return 'progress';
  return 'empty';
}

// Squad mode: one small tick per player. Anyone can tick for anyone.
export function SquadTicks({ step, onToggle }: { step: StepView; onToggle: (playerId: string, done: boolean) => void }) {
  if (step.squad.length < 2) return null;
  return (
    <span className="squadticks" aria-label="Squad progress">
      {step.squad.map((m) => {
        const state = !m.isApplicable ? 'na' : m.isComplete ? 'done' : m.isAvailable ? 'avail' : 'locked';
        const na = m.onPath ? 'does not apply' : `not on the ${endingLabel(m.ending)} path`;
        const label = `${m.name}${m.isMe ? ' (you)' : ''}: ${state === 'done' ? 'done' : state === 'na' ? na : state === 'avail' ? 'available' : 'locked'}`;
        return (
          <button key={m.playerId} type="button" className={`sq ${state}${m.isMe ? ' me' : ''}`} title={`${label}. Click to ${m.isComplete ? 'untick' : 'tick'}.`} aria-label={label}
            disabled={!m.isApplicable} onClick={(e) => { e.stopPropagation(); onToggle(m.playerId, !m.isComplete); }}>
            <span className="sq__i">{m.name.slice(0, 1).toUpperCase()}</span>{state === 'done' ? '✓' : state === 'locked' ? '🔒' : ''}
          </button>
        );
      })}
    </span>
  );
}

// ---------- Chips ----------
export function Chip({ kind, children }: { kind?: 'avail' | 'prog' | 'ev' | 'wait' | 'na' | 'done' | 'locked' | 'crit'; children: ReactNode }) {
  return <span className={`chip${kind ? ` ${kind}` : ''}`}>{children}</span>;
}

// ---------- Notes: critical (point of no return), caution (warning), plain ----------
export type NoteLevel = 'critical' | 'caution' | 'plain';

export function noteLevel(notes: string): NoteLevel {
  if (/POINT OF NO RETURN|ENDS the Savior/i.test(notes)) return 'critical';
  if (/\bWARNING\b/.test(notes)) return 'caution';
  return 'plain';
}

export function criticalHeading(notes: string) {
  if (/POINT OF NO RETURN/i.test(notes)) return 'Point of no return';
  if (/ENDS the Savior/i.test(notes)) return 'Ends the Savior route';
  return 'Warning';
}

// The point-of-no-return text, with a line on what the choice means for this player's target ending (none for a
// Savior target on the Savior path).
export const stepVerdict = (step: StepView) => pathVerdict(step, step.me.ending);

export function CriticalWarning({ notes, step }: { notes: string; step?: StepView }) {
  const body = notes.replace(/^POINT OF NO RETURN\.?\s*/i, '');
  const verdict = step ? stepVerdict(step) : null;
  return (
    <div className="crit" role="alert">
      <WarnIcon />
      <div>
        <div className="k">{criticalHeading(notes).toUpperCase()}</div>
        {verdict ? <div className={`verdict ${verdict.keeps ? 'keeps' : 'breaks'}`}><b>{verdict.text}</b></div> : null}
        <div>{body}</div>
      </div>
    </div>
  );
}

export function Caution({ notes }: { notes: string }) {
  const body = notes.replace(/^WARNING:?\s*/i, '');
  return (
    <div className="caution">
      <WarnIcon dark />
      <div><b>WARNING</b> {body}</div>
    </div>
  );
}

export function WarnIcon({ dark }: { dark?: boolean }) {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true" style={{ flex: 'none', marginTop: 2 }}>
      <path d="M12 2L1 21h22L12 2z" style={{ fill: dark ? 'var(--warning)' : 'currentColor' }} />
      <path d="M12 9v5M12 17v.5" style={{ stroke: dark ? 'var(--gear-bg)' : 'var(--warn-mark, var(--danger))' }} strokeWidth="2.4" strokeLinecap="round" />
    </svg>
  );
}

// ---------- Item icon with a fallback tile ----------
// `id`: the tarkov.dev item ID, when known; otherwise the wiki icon from field-data.json.
export function ItemIcon({ label, size = 44, id, slot = 'icon' }: { label: string; size?: number; id?: string | null; slot?: 'icon' | 'gear' }) {
  const ref = itemRefs(label).find((r) => r.icon);
  const data = useImageData();
  const src = id ? itemImage(id, 'base', data) : ref?.icon;
  return <GameImage src={src} slot={slot} size={slot === 'icon' ? size : undefined} fallback={initials(itemRefs(label)[0]?.name ?? label)} />;
}

// ---------- Item list with checkboxes (sub-steps) ----------
export function ItemChecklist({ step, kind, onToggle }: { step: StepView; kind: 'bring' | 'get'; onToggle: (key: string, checked: boolean) => void }) {
  const labels = kind === 'bring' ? step.required_items : step.items_to_obtain;
  if (labels.length === 0) return null;
  return (
    <div className="detail-block">
      <div className="label">{kind === 'bring' ? 'Bring' : 'Pick up / read'}</div>
      {labels.map((label) => {
        const key = `${kind}:${label}`;
        const checked = Boolean(step.progress.substeps?.[key]);
        const wiki = itemRefs(label)[0]?.wiki;
        return (
          <div key={key} className={`item${checked ? ' is-checked' : ''}`}>
            <Checkbox small state={checked ? 'done' : 'empty'} label={`${label}: ${kind === 'bring' ? 'packed' : 'picked up'}`} onChange={(c) => onToggle(key, c)} />
            <ItemIcon label={label} />
            <div style={{ minWidth: 0 }}>
              <div className="t">{label}</div>
              <div className="s">
                {checked ? (kind === 'bring' ? 'Packed' : 'Picked up') : kind === 'bring' ? 'Not packed' : 'Not picked up'}
                {wiki ? <> · <a href={wiki} target="_blank" rel="noreferrer">wiki</a></> : null}
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}

// ---------- Status segmented control ----------
const STATUSES: Array<[StepStatus, string]> = [['not_started', 'Pending'], ['in_progress', 'In progress'], ['blocked', 'Blocked'], ['done', 'Done']];

export function StatusSegmented({ value, onChange }: { value: StepStatus; onChange: (s: StepStatus) => void }) {
  return (
    <div className="status" role="radiogroup" aria-label="Status">
      {STATUSES.map(([key, label]) => (
        <button key={key} type="button" role="radio" aria-checked={value === key} className={value === key ? 'on' : ''} onClick={() => onChange(key)}>
          {label}
        </button>
      ))}
    </div>
  );
}

// ---------- Photo grid with lightbox ----------
export function PhotoGrid({ images }: { images: StepImage[] }) {
  const [open, setOpenState] = useState<number | null>(null);
  const [show] = useShowImages();
  const opener = useRef<HTMLButtonElement | null>(null);
  const closeBtn = useRef<HTMLButtonElement | null>(null);
  // The viewer: Enter or tap opens it, Escape or Close shuts it, and focus goes back to the photo that opened it.
  const setOpen = (i: number | null) => {
    if (i != null && open == null) opener.current = document.activeElement as HTMLButtonElement;
    setOpenState(i);
    if (i == null) requestAnimationFrame(() => opener.current?.focus());
  };
  useEffect(() => {
    if (open == null) return;
    closeBtn.current?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(null); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });
  if (images.length === 0 || !show) return null;
  const current = open == null ? null : images[open];
  return (
    <>
      <div className="photos">
        {images.slice(0, 6).map((image, i) => (
          <button key={image.thumb} type="button" className="photo" onClick={() => setOpen(i)} aria-label={`Enlarge: ${image.caption || 'photo'}`}>
            <img src={image.thumb} alt={image.caption} referrerPolicy="no-referrer" loading="lazy" />
            {image.caption ? <span className="cap">{image.caption}</span> : null}
          </button>
        ))}
      </div>
      {current ? (
        <div className="lightbox" role="dialog" aria-modal="true" aria-label={current.caption || 'Photo'} onClick={() => setOpen(null)}>
          <figure onClick={(e) => e.stopPropagation()}>
            <img src={current.full} alt={current.caption} referrerPolicy="no-referrer" />
            <figcaption>
              {current.caption} · {open! + 1} of {images.length}
              {images.length > 1 ? (
                <>
                  {' '}<button type="button" onClick={() => setOpen((open! + images.length - 1) % images.length)}>Previous</button>
                  {' '}<button type="button" onClick={() => setOpen((open! + 1) % images.length)}>Next</button>
                </>
              ) : null}
              {' '}<button ref={closeBtn} type="button" onClick={() => setOpen(null)}>Close</button>
              {' '}<a href="#/credits">Image credits</a>
            </figcaption>
          </figure>
        </div>
      ) : null}
    </>
  );
}

// ---------- Toggle switch ----------
export function Toggle({ on, label, onChange }: { on: boolean; label: string; onChange: (on: boolean) => void }) {
  return (
    <label className="toggle">
      <input className="sr" type="checkbox" checked={on} onChange={(e) => onChange(e.target.checked)} />
      <span className={`sw${on ? ' on' : ''}`} aria-hidden="true" />
      {label}
    </label>
  );
}
