import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { fieldData, stepField, type StepPin } from '../data/fieldData';
import { imageBox, tileGrid, toImageFraction } from '../lib/mapProjection';
import type { StepView } from '../types';
import { Chip, ItemIcon } from './ui';

export type PinItem = { step: StepView; pin: StepPin; number?: number };
type Cluster = { key: string; fx: number; fy: number; items: PinItem[] };

const pinState = (items: PinItem[]) =>
  items.some((i) => i.step.isAvailable) ? (items.some((i) => i.step.progress.status === 'in_progress' && i.step.isAvailable) ? 'prog' : 'avail')
    : items.some((i) => !i.step.isComplete) ? 'locked' : 'done';

function PinCard({ cluster }: { cluster: Cluster }) {
  const single = cluster.items.length === 1 ? cluster.items[0] : null;
  const photo = stepField(cluster.items[0].step.id).guide?.images[0];
  return (
    <div className="hovercard pincard" role="tooltip">
      <div className="pincard__photo">
        {photo ? <img src={photo.thumb} alt={photo.caption} referrerPolicy="no-referrer" /> : <span className="muted small">No photo on the wiki</span>}
      </div>
      {photo?.caption ? <div className="small muted pincard__cap">{photo.caption}</div> : null}
      <div className="pincard__body">
        {single ? null : <div className="label">{cluster.items.length} steps at this spot · {[...new Set(cluster.items.map((i) => i.step.quest.title))].join(', ')}</div>}
        {cluster.items.map(({ step, pin, number }) => {
          const items = [...step.required_items.map((l) => ['Bring', l]), ...step.items_to_obtain.map((l) => ['Pick up', l])];
          return (
            <div key={step.id} className="pincard__step">
              <div className="pincard__meta">
                {number ? <span className="numb">{number}</span> : null}
                <span className="small" style={{ fontWeight: 600 }}>{step.quest.title}</span>
                {pin.floor != null && pin.floor !== -1 ? <Chip>Floor {pin.floor}</Chip> : null}
                {step.progress.status === 'in_progress' ? <Chip kind="prog">In progress</Chip> : null}
                {step.isComplete ? <Chip kind="done">Done</Chip> : !step.isAvailable ? <Chip kind="locked">Locked</Chip> : null}
              </div>
              <div className="h3 pincard__title">{step.title}</div>
              {step.squad.length > 1 ? (
                <div className="pincard__squad small">
                  {step.squad.map((m) => <span key={m.playerId} className={`sqtag ${m.isComplete ? 'done' : m.isAvailable ? 'avail' : 'locked'}`}>{m.name}: {m.isComplete ? 'done' : m.isAvailable ? 'needs it' : 'locked'}</span>)}
                </div>
              ) : null}
              {items.length ? (
                <div className="pincard__items">
                  {items.slice(0, 5).map(([kind, label]) => (
                    <div key={kind + label} className="pincard__item">
                      <ItemIcon label={label} size={36} />
                      <span><span className="label">{kind}</span> {label}</span>
                    </div>
                  ))}
                </div>
              ) : null}
            </div>
          );
        })}
        <div className="small muted">Click the pin to open the step.</div>
      </div>
    </div>
  );
}

export function MapView({ map, pins, selectedId, onSelect }: { map: string; pins: PinItem[]; selectedId: string | null; onSelect: (id: string) => void }) {
  const info = fieldData.maps[map];
  const frameRef = useRef<HTMLDivElement>(null);
  const [frame, setFrame] = useState({ w: 900, h: 640 });
  const [view, setView] = useState({ scale: 1, x: 0, y: 0 });
  const [hover, setHover] = useState<string | null>(null);
  const drag = useRef<{ x: number; y: number; vx: number; vy: number; moved: boolean } | null>(null);

  const box = info ? imageBox(info) : null;
  const tiles = useMemo(() => {
    if (!info || info.svg || !info.tiles || !box) return null;
    const zoom = Math.max(info.minZoom ?? 0, Math.min(info.maxZoom ?? 5, Math.round(Math.log2(1600 / (box.maxX - box.minX)))));
    return tileGrid(info, zoom);
  }, [info, box]);
  const aspect = tiles ? tiles.aspect : box ? (box.maxX - box.minX) / (box.maxY - box.minY) : 1;

  // Base size: the map fills the frame width; tall maps fit the frame height.
  const base = useMemo(() => {
    const w = Math.min(frame.w, frame.h * aspect);
    return { w, h: w / aspect };
  }, [frame, aspect]);

  const fit = useCallback(() => setView({ scale: 1, x: (frame.w - base.w) / 2, y: (frame.h - base.h) / 2 }), [frame, base]);

  useLayoutEffect(() => {
    const el = frameRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setFrame({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    setFrame({ w: el.clientWidth, h: el.clientHeight });
    return () => ro.disconnect();
  }, []);
  useEffect(() => { fit(); }, [map, fit]);

  const zoomAt = (factor: number, cx = frame.w / 2, cy = frame.h / 2) =>
    setView((v) => {
      const scale = Math.min(8, Math.max(1, v.scale * factor));
      const k = scale / v.scale;
      return { scale, x: cx - (cx - v.x) * k, y: cy - (cy - v.y) * k };
    });

  useEffect(() => {
    const el = frameRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const r = el.getBoundingClientRect();
      zoomAt(e.deltaY < 0 ? 1.2 : 1 / 1.2, e.clientX - r.left, e.clientY - r.top);
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  });

  const clusters = useMemo<Cluster[]>(() => {
    if (!info) return [];
    const out: Cluster[] = [];
    for (const item of pins) {
      const { fx, fy } = toImageFraction(info, item.pin.x, item.pin.z);
      if (fx < -0.02 || fx > 1.02 || fy < -0.02 || fy > 1.02) continue;
      const near = out.find((c) => Math.hypot(c.fx - fx, (c.fy - fy) / aspect) < 0.012);
      if (near) {
        if (!near.items.some((i) => i.step.id === item.step.id)) near.items.push(item);
      } else out.push({ key: `${item.step.id}:${item.pin.x}:${item.pin.z}`, fx, fy, items: [item] });
    }
    return out;
  }, [info, pins, aspect]);

  if (!info) {
    return <div className="map map--missing"><p className="muted">No map image for {map}. Use the step list.</p></div>;
  }

  return (
    <div className="map" ref={frameRef}
      onPointerDown={(e) => {
        if ((e.target as HTMLElement).closest('.pin, .hovercard, .map-controls')) return;
        drag.current = { x: e.clientX, y: e.clientY, vx: view.x, vy: view.y, moved: false };
        (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
      }}
      onPointerMove={(e) => {
        const d = drag.current;
        if (!d) return;
        const dx = e.clientX - d.x;
        const dy = e.clientY - d.y;
        if (Math.abs(dx) + Math.abs(dy) > 3) d.moved = true;
        setView((v) => ({ ...v, x: d.vx + dx, y: d.vy + dy }));
      }}
      onPointerUp={() => { drag.current = null; }}
      onPointerCancel={() => { drag.current = null; }}
    >
      <div className="map-layer" style={{ width: base.w, height: base.h, transform: `translate(${view.x}px, ${view.y}px) scale(${view.scale})`, ['--inv' as string]: 1 / view.scale }}>
        {info.svg ? <img className="map-img" src={info.svg} alt={`${map} map`} draggable={false} /> : null}
        {tiles?.tiles.map((t) => (
          <img key={t.url} className="map-tile" src={t.url} alt="" draggable={false}
            style={{ left: `${t.left}%`, top: `${t.top}%`, width: `${t.size}%`, height: `${tiles.tileHeightPct}%` }}
            onError={(e) => { (e.target as HTMLImageElement).style.visibility = 'hidden'; }} />
        ))}
        {clusters.map((c) => {
          const state = pinState(c.items);
          const label = c.items.find((i) => i.number)?.number ?? (state === 'done' ? '✓' : '•');
          const selected = c.items.some((i) => i.step.id === selectedId);
          return (
            <div key={c.key} className={`pin-anchor${hover === c.key ? ' is-hover' : ''}`} style={{ left: `${c.fx * 100}%`, top: `${c.fy * 100}%` }}
              onMouseEnter={() => setHover(c.key)} onMouseLeave={() => setHover((h) => (h === c.key ? null : h))}>
              <button type="button" className={`pin ${state}${selected ? ' active' : ''}`}
                aria-label={c.items.map((i) => `${i.number ? `${i.number}. ` : ''}${i.step.title}`).join('; ')}
                onFocus={() => setHover(c.key)} onBlur={() => setHover(null)}
                onClick={() => onSelect(c.items[0].step.id)}>
                <span className="head" />
                <span className="lab">{state === 'done' ? '✓' : label}</span>
                {c.items.length > 1 ? <span className="count">{c.items.length}</span> : null}
              </button>
              {hover === c.key ? (
                <div className={`pincard-wrap${c.fx > 0.55 ? ' left' : ''}${c.fy > 0.55 ? ' up' : ''}`}>
                  <PinCard cluster={c} />
                </div>
              ) : null}
            </div>
          );
        })}
      </div>

      <div className="map-controls">
        <button type="button" className="btn icon" onClick={() => zoomAt(1.4)} aria-label="Zoom in">+</button>
        <button type="button" className="btn icon" onClick={() => zoomAt(1 / 1.4)} aria-label="Zoom out">−</button>
        <button type="button" className="btn icon" onClick={fit} aria-label="Fit map">⤢</button>
      </div>
      <div className="map-legend">
        <span><i className="dot avail" /> Available</span>
        <span><i className="dot prog" /> In progress</span>
        <span><i className="dot locked" /> Locked</span>
        <span><i className="dot done" /> Done</span>
      </div>
      <div className="map-credit">Map: tarkov.dev (CC BY-NC-SA 4.0) · Pins: szepiz/tarkov-quest-data (CC0)</div>
    </div>
  );
}
