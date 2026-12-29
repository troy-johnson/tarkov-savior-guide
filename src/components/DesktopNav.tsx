import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import type { Route } from '../hooks/useRoute';
import type { NavGroup } from '../lib/nav';

type OpenGroup = { id: NavGroup['id']; clicked: boolean };

export function DesktopNav({ groups, view, current }: {
  groups: readonly NavGroup[];
  view: Route['view'];
  current?: NavGroup;
}) {
  const [open, setOpen] = useState<OpenGroup | null>(null);
  const nav = useRef<HTMLElement>(null);
  const closeTimer = useRef<number | undefined>(undefined);
  const cancelClose = () => window.clearTimeout(closeTimer.current);
  useEffect(() => () => window.clearTimeout(closeTimer.current), []);

  useEffect(() => {
    if (!open) return;
    const button = nav.current?.querySelector<HTMLButtonElement>('button[aria-expanded="true"]');
    const outside = (event: PointerEvent) => {
      if (event.target instanceof Node && !button?.parentElement?.contains(event.target)) setOpen(null);
    };
    const escape = (event: globalThis.KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      setOpen(null);
      button?.focus();
    };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('keydown', escape);
    };
  }, [open]);

  const move = (event: KeyboardEvent<HTMLUListElement>) => {
    if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
    const links = [...event.currentTarget.querySelectorAll('a')];
    const index = links.findIndex(link => link === event.target);
    if (index < 0) return;
    event.preventDefault();
    const step = event.key === 'ArrowDown' ? 1 : -1;
    links[(index + step + links.length) % links.length]?.focus();
  };

  return (
    <nav className="desktop-nav" aria-label="Main groups" ref={nav}>
      <ul className="desktop-nav__groups">
        {groups.map(group => {
          const selected = current?.id === group.id;
          const page = selected ? group.pages.find(p => p.view === view) : undefined;
          const expanded = open?.id === group.id;
          const panelId = `group-pages-${group.id}`;
          if (group.pages.length === 1) return <li key={group.id}>
            <a className="navlink" href={group.pages[0].href} aria-current={selected ? 'page' : undefined}
              onPointerEnter={event => { if (event.pointerType === 'mouse') setOpen(null); }}>{group.label}</a>
          </li>;
          return (
            <li className="desktop-nav__group" key={group.id}
              onPointerEnter={event => {
                if (event.pointerType !== 'mouse') return;
                cancelClose();
                setOpen(previous => previous?.id === group.id ? previous : { id: group.id, clicked: false });
              }}
              onPointerLeave={event => {
                if (event.pointerType !== 'mouse') return;
                cancelClose();
                closeTimer.current = window.setTimeout(() => {
                  if (document.getElementById(panelId)?.contains(document.activeElement)) return;
                  setOpen(previous => previous?.id === group.id ? null : previous);
                }, 200);
              }}
              onBlur={event => {
                if (!event.currentTarget.contains(event.relatedTarget)) setOpen(previous => previous?.id === group.id ? null : previous);
              }}>
              <button className="navlink" type="button" aria-current={selected ? 'true' : undefined}
                aria-expanded={expanded} aria-controls={panelId} onClick={() => {
                  cancelClose();
                  setOpen(previous => previous?.id === group.id && previous.clicked ? null : { id: group.id, clicked: true });
                }} onKeyDown={event => {
                  if (event.key !== 'ArrowDown') return;
                  event.preventDefault();
                  cancelClose();
                  setOpen({ id: group.id, clicked: true });
                  window.requestAnimationFrame(() => document.getElementById(panelId)?.querySelector('a')?.focus());
                }}>
                {group.label}
                {page && page.label !== group.label ? <span className="desktop-nav__page"> · {page.label}</span> : null}
                <svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden="true"><path d="m2 4 4 4 4-4" stroke="currentColor" strokeWidth="1.5" /></svg>
              </button>
              <ul className="hovercard desktop-nav__panel" id={panelId} hidden={!expanded} onKeyDown={move}>
                {group.pages.map(item => (
                  <li key={item.view}>
                    <a href={item.href} aria-current={item.view === view ? 'page' : undefined} onClick={() => setOpen(null)}>
                      <strong>{item.label}</strong>
                      <span className="small muted">{item.description}</span>
                    </a>
                  </li>
                ))}
              </ul>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
