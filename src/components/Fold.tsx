import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { readFold, writeFold } from '../lib/foldState';

type Props = {
  title: ReactNode;
  summary?: string;
  count?: string;
  storageKey?: string;
  forcedOpen?: boolean;
  startClosed?: boolean;
  attention?: boolean;
  children: ReactNode;
};

export function Fold({ title, summary, count, storageKey, forcedOpen, startClosed, attention, children }: Props) {
  const id = useId();
  const toggle = useRef<HTMLButtonElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(() => Boolean(forcedOpen || (!startClosed && storageKey && readFold(storageKey))));

  useEffect(() => {
    if (forcedOpen) setOpen(true);
  }, [forcedOpen]);
  useEffect(() => {
    if (!startClosed) return;
    if (body.current?.contains(document.activeElement)) toggle.current?.focus();
    setOpen(false);
  }, [startClosed]);

  return (
    <div className="fold">
      <button ref={toggle} type="button" className="fold__toggle" aria-expanded={open} aria-controls={id} onClick={() => {
        setOpen(!open);
        if (storageKey && !startClosed) writeFold(storageKey, !open);
      }}>
        <span className="fold__text">
          <span className="fold__title">{title}</span>
          {count ? <> <span className="count">{count}</span></> : null}
          {summary ? <> <span className={`fold__summary small${attention ? ' attention' : ''}`}>· {summary}</span></> : null}
        </span>
        <span className="fold__arrow" aria-hidden="true">{open ? '▾' : '▸'}</span>
      </button>
      <div ref={body} id={id} className="fold__body" hidden={!open}>{open ? children : null}</div>
    </div>
  );
}
