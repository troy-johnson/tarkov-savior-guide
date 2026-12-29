import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { fieldData, stepField, type StepPin } from '../data/fieldData';
import { readSetting, writeSetting } from '../lib/browserStorage';
import { buildingsAt, layerAt, mapIntel, type GameMode, type Layer, type MapIntel } from '../data/mapIntel';
import { DEFAULT_LOOT, useMapLoot } from '../data/mapLoot';
import type { MapDoc } from '../lib/battlepass';
import { needFor, needParts, seasonNeeds } from '../lib/extractNeeds';
import { imageBox, tileGrid, toImageFraction, type MapInfo } from '../lib/mapProjection';
import { pinchView, type Pt, type View } from '../lib/pinch';
import type { StepView } from '../types';
import type { SeasonExtracts } from '../hooks/useSeasonExtracts';
import { Chip, ItemIcon } from './ui';
import { LiveMarkers } from './LiveRaid';
import { GameImage } from './GameImage';
import { useImageData, useShowImages } from '../hooks/useGameImages';
import { pickStepPhoto, wikiThumb } from '../lib/gameImages';
import type { LivePlayer } from '../hooks/useLiveRaid';

export type PinItem = { step: StepView; pin: StepPin; number?: number };
type Cluster = { key: string; fx: number; fy: number; items: PinItem[] };
export type Overlays = { callouts: boolean; moreCallouts: boolean; bosses: boolean; extracts: boolean; spawns: boolean; hazards: boolean; btr: boolean; keys: boolean; loot: boolean; lootTypes: string[]; quests: boolean; steps: boolean; buildings: boolean; docs: boolean };
export const defaultOverlays: Overlays = { callouts: true, moreCallouts: false, bosses: true, extracts: false, spawns: false, hazards: false, btr: false, keys: false, loot: false, lootTypes: DEFAULT_LOOT, quests: true, steps: true, buildings: true, docs: true };

const svgCache = new Map<string, Promise<string>>();
const loadSvg = (url: string) => {
  if (!svgCache.has(url)) svgCache.set(url, fetch(url).then((r) => (r.ok ? r.text() : Promise.reject(new Error(`HTTP ${r.status}`)))));
  return svgCache.get(url)!;
};

const pinState = (items: PinItem[]) =>
  items.some((i) => i.step.isAvailable) ? (items.some((i) => i.step.progress.status === 'in_progress' && i.step.isAvailable) ? 'prog' : 'avail')
    : items.some((i) => !i.step.isComplete) ? 'locked' : 'done';

function PinCard({ cluster, map }: { cluster: Cluster; map: string }) {
  const single = cluster.items.length === 1 ? cluster.items[0] : null;
  const photo = pickStepPhoto(stepField(cluster.items[0].step.id).guide?.images);
  const [showImages] = useShowImages();
  const inside = buildingsAt(mapIntel(map), cluster.items[0].pin.x, cluster.items[0].pin.z);
  return (
    <div className="hovercard pincard" role="tooltip">
      <GameImage src={photo?.thumb} slot="pin" alt={photo?.caption ?? ''} eager />
      {photo?.caption && showImages ? <div className="small muted pincard__cap">{photo.caption}</div> : null}
      <div className="pincard__body">
        {inside.length ? (
          <div className="pincard__inside small">⧉ Inside <b>{inside.map((b) => b.name).join(', ')}</b>: has {[...new Set(inside.flatMap((b) => b.floors))].join(', ')}. Use the floor buttons; the guide text says which floor.</div>
        ) : null}
        {single ? null : <div className="label">{cluster.items.length} steps at this spot · {[...new Set(cluster.items.map((i) => i.step.quest.title))].join(', ')}</div>}
        {cluster.items.map(({ step, number }) => {
          const items = [...step.required_items.map((l) => ['Bring', l]), ...step.items_to_obtain.map((l) => ['Pick up', l])];
          return (
            <div key={step.id} className="pincard__step">
              <div className="pincard__meta">
                {number ? <span className="numb">{number}</span> : null}
                <span className="small" style={{ fontWeight: 600 }}>{step.quest.title}</span>
                {step.progress.status === 'in_progress' ? <Chip kind="prog">In progress</Chip> : null}
                {step.isComplete ? <Chip kind="done">Done</Chip> : !step.isAvailable ? <Chip kind="locked">Locked</Chip> : null}
              </div>
              <div className="h3 pincard__title">{step.title}</div>
              {step.squad.length > 1 ? (
                <div className="pincard__squad small">
                  {step.squad.map((m) => <span key={m.playerId} className={`sqtag ${m.isComplete ? 'done' : m.isAvailable ? 'avail' : 'locked'}`}>{m.name}: {m.isComplete ? 'done' : m.isAvailable ? 'needs it' : !m.onPath ? 'not on path' : 'locked'}</span>)}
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

// The SVG map, inlined so floor groups can be switched on and off.
function SvgMap({ url, layers, groundLayer, floor }: { url: string; layers: Layer[]; groundLayer?: string | null; floor: string | null }) {
  const ref = useRef<HTMLDivElement>(null);
  const [svg, setSvg] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let live = true;
    setSvg(null); setFailed(false);
    loadSvg(url).then((t) => live && setSvg(t)).catch(() => live && setFailed(true));
    return () => { live = false; };
  }, [url]);
  useLayoutEffect(() => {
    const root = ref.current?.querySelector('svg');
    if (!root) return;
    root.setAttribute('preserveAspectRatio', 'none');
    root.style.width = '100%';
    root.style.height = '100%';
    const active = layers.find((l) => l.name === floor);
    for (const l of layers) {
      if (!l.svgLayer) continue;
      const g = root.querySelector<SVGGElement>(`#${CSS.escape(l.svgLayer)}`);
      if (g) g.style.display = active?.svgLayer === l.svgLayer ? '' : 'none';
    }
    if (groundLayer) {
      const g = root.querySelector<SVGGElement>(`#${CSS.escape(groundLayer)}`);
      // Dim the ground floor behind the selected floor, but keep it readable.
      if (g) g.style.opacity = active ? '0.6' : '1';
    }
  }, [svg, floor, layers, groundLayer]);
  // Keep the same object between renders. React 19 rewrites innerHTML whenever this prop object changes, which
  // reloaded the SVG on every zoom or pan and lost the floor settings above.
  const html = useMemo(() => ({ __html: svg ?? '' }), [svg]);
  if (failed) return <img className="map-img" src={url} alt="" draggable={false} />;
  return svg ? <div ref={ref} className="map-img map-svg" dangerouslySetInnerHTML={html} /> : <div className="map-img map-loading small muted">Loading map…</div>;
}

function Tiles({ info, path }: { info: MapInfo; path: string }) {
  const box = imageBox(info);
  const zoom = Math.max(info.minZoom ?? 0, Math.min(info.maxZoom ?? 5, Math.round(Math.log2(1600 / (box.maxX - box.minX)))));
  const grid = tileGrid({ ...info, tiles: path }, zoom);
  return (
    <>
      {grid.tiles.map((t) => (
        <img key={t.url} className="map-tile" src={t.url} alt="" draggable={false}
          style={{ left: `${t.left}%`, top: `${t.top}%`, width: `${t.size}%`, height: `${grid.tileHeightPct}%` }}
          onError={(e) => { (e.target as HTMLImageElement).style.visibility = 'hidden'; }} />
      ))}
    </>
  );
}

// Explains every symbol that is on the map now. It sits below the map, so it never hides part of it.
// `docs`: the BattlePass document pins on the map (Seasonal mode only; empty otherwise).
// Extract markers: a letter per kind (the colour is a second cue, not the only one).
const extractLetter = (kind: string) => ({ pmc: 'P', scav: 'S', shared: 'A', all: 'A', transit: 'T' } as Record<string, string>)[kind] ?? 'E';

export function MapLegend({ overlays, hasFloors, intel, seasonal, docs = [] }: { overlays: Overlays; hasFloors: boolean; intel: MapIntel | null; seasonal?: boolean; docs?: MapDoc[] }) {
  const docTypes = [...new Map(docs.map((d) => [d.t, d.type])).entries()];
  const hz = new Set((intel?.hazards ?? []).map((h) => h.type));
  const [open, setOpen] = useState(() => readSetting('tarkov-savior-guide-legend') !== 'closed');
  const toggle = () => setOpen((o) => { writeSetting('tarkov-savior-guide-legend', o ? 'closed' : 'open'); return !o; });
  return (
    <div className={`map-legend${open ? '' : ' closed'}`}>
      <button type="button" className="map-legend__toggle" aria-expanded={open} onClick={toggle}>Legend {open ? '▾' : '▸'}</button>
      {open ? (
        <div className="map-legend__items">
          {overlays.steps ? <>
          <span><i className="dot avail" /> Step available</span>
          <span><i className="dot prog" /> In progress</span>
          <span><i className="dot locked" /> Locked</span>
          <span><i className="dot done" /> Done</span>
          </> : null}
          {hasFloors && overlays.buildings ? <span><i className="key-outline" /> Multi-level building (click for floors)</span> : null}
          {overlays.callouts ? <span><i className="key-callout">Aa</i> Callout</span> : null}
          {overlays.extracts ? (
            <>
              <span><i className="mk-key extract pmc">P</i> PMC extract</span>
              <span><i className="mk-key extract scav">S</i> Scav extract</span>
              <span><i className="mk-key extract shared">A</i> Shared extract (PMC and Scav)</span>
              <span><i className="mk-key extract transit">T</i> Transit to another map</span>
              <span><i className="mk-key extract pmc has-need">P<b className="xneed-dot">!</b></i> Extract needs an item or a condition (hover)</span>
              {seasonal ? (
                <>
                  <span><i className="mk-key extract pmc s2-unconfirmed">P</i> Season 2: not confirmed</span>
                  <span><i className="mk-key extract pmc s2-open">P</i> Season 2: seen open</span>
                  <span><i className="mk-key extract pmc s2-closed">P</i> Season 2: closed</span>
                </>
              ) : null}
            </>
          ) : null}
          {overlays.bosses ? (
            <>
              <span><i className="mk-key boss sure">☠</i> Boss, always spawns</span>
              <span><i className="mk-key boss">☠</i> Boss</span>
              <span><i className="mk-key boss minor">☠</i> Raiders, Rogues, and other groups</span>
            </>
          ) : null}
          {overlays.spawns ? <span><i className="mk-key spawn" /> PMC spawn</span> : null}
          {overlays.hazards && hz.has('minefield') ? <span><i className="key-zone minefield" /> Minefield</span> : null}
          {overlays.hazards && hz.has('sniper') ? <span><i className="key-zone sniper" /> Scav sniper zone</span> : null}
          {overlays.hazards && intel?.artillery?.length ? <span><i className="key-zone artillery" /> Artillery zone</span> : null}
          {overlays.hazards && hz.has('hazard') ? <span><i className="mk-key trap">!</i> Trap</span> : null}
          {overlays.btr && intel?.btrStops?.length ? <span><i className="mk-key btr">B</i> BTR stop</span> : null}
          {overlays.quests ? <span><i className="mk-key qzone">Q</i> Trader quest objective (click to open)</span> : null}
          {overlays.quests ? <span><i className="mk-key qzone active">Q</i> Trader quest you have active</span> : null}
          {overlays.keys ? <span><i className="mk-key lock">⚿</i> Locked door</span> : null}
          {overlays.keys ? <span><i className="mk-key lock quest">⚿</i> Key used by a quest</span> : null}
          {overlays.loot ? <span><i className="mk-key loot" /> Loot container (hover for type)</span> : null}
          {overlays.docs ? docTypes.map(([t, type]) => <span key={`d${t}`}><i className={`mk-key doc d${t}`}>D</i> {type.name} (Season 1 spot)</span>) : null}
          <span className="muted">Hover or tap a marker for its name.</span>
        </div>
      ) : null}
    </div>
  );
}

// An objective zone of a trader quest that someone in the squad can do now.
export type QuestZone = { taskId: string; quest: string; text: string; who: string; active: boolean; x: number; y: number; z: number };
// A spawn-to-extract route: the line, and its numbered stops. Story step pins show their own number, so 'step' marks
// show only when the step layer is off.
export type RouteMark = { x: number; z: number; label: string; kind: 'spawn' | 'step' | 'quest' | 'extract'; title: string };
export type MapRoute = { marks: RouteMark[] };

export function MapView({ map, pins, selectedId, onSelect, mode, overlays, floor, onFloor, wide, onWide, questZones = [], onQuest, route, season, docs = [], live }: {
  map: string; pins: PinItem[]; selectedId: string | null; onSelect: (id: string) => void;
  mode: GameMode; overlays: Overlays; floor: string | null; onFloor: (f: string | null) => void;
  // Full-width layout: the map spans the page and the step cards move below it.
  // Leave onWide out on the raid screen: no full-width button, and no legend below the map.
  wide?: boolean; onWide?: (wide: boolean) => void;
  questZones?: QuestZone[]; onQuest?: (taskId: string) => void;
  route?: MapRoute | null;
  // Seasonal mode: Season 2 extract reports. Each PMC and shared extract hover says whether it is confirmed.
  season?: SeasonExtracts | null;
  docs?: MapDoc[];
  // Squad players' live state from the Exfil tray app: positions from screenshots show as markers.
  live?: LivePlayer[] | null;
}) {
  const imgData = useImageData();
  const info = fieldData.maps[map];
  const intel = mapIntel(map);
  const frameRef = useRef<HTMLDivElement>(null);
  const [frame, setFrame] = useState({ w: 900, h: 640 });
  const [view, setView] = useState({ scale: 1, x: 0, y: 0 });
  const [hover, setHover] = useState<string | null>(null);
  const drag = useRef<{ x: number; y: number; vx: number; vy: number } | null>(null);
  // Touch: every finger on the map, and the start of a two-finger pinch.
  const fingers = useRef(new Map<number, Pt>());
  const pinch = useRef<{ v: View; a: Pt; b: Pt } | null>(null);
  const viewRef = useRef(view);
  viewRef.current = view;

  const box = info ? imageBox(info) : null;
  const baseTiles = info && !info.svg && info.tiles ? info.tiles : null;
  const aspect = useMemo(() => {
    if (!info || !box) return 1;
    if (baseTiles) return tileGrid(info, 0).aspect;
    return (box.maxX - box.minX) / (box.maxY - box.minY);
  }, [info, box, baseTiles]);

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
  // Fit again when the map changes or the frame changes size (for example the full-width layout).
  useEffect(() => { fit(); }, [map, fit]);

  // A finger lifts: after a pinch, the finger that stays down drags from where it is.
  const endPointer = (id: number) => {
    fingers.current.delete(id);
    if (pinch.current && fingers.current.size < 2) {
      pinch.current = null;
      const left = [...fingers.current.values()][0];
      const r = frameRef.current?.getBoundingClientRect();
      const v = viewRef.current;
      drag.current = left && r ? { x: left.x + r.left, y: left.y + r.top, vx: v.x, vy: v.y } : null;
      return;
    }
    drag.current = null;
  };

  const zoomAt = (factor: number, cx = frame.w / 2, cy = frame.h / 2) =>
    setView((v) => {
      const scale = Math.min(10, Math.max(1, v.scale * factor));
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

  const frac = useCallback((x: number, z: number) => (info ? toImageFraction(info, x, z) : { fx: 0, fy: 0 }), [info]);
  const loot = useMapLoot(overlays.keys || overlays.loot, map);
  const poly = (pts: Array<[number, number]>) => pts.map(([x, z]) => { const f = frac(x, z); return `${f.fx * 1000},${f.fy * 1000}`; }).join(' ');
  const inMap = (f: { fx: number; fy: number }) => f.fx > -0.02 && f.fx < 1.02 && f.fy > -0.02 && f.fy < 1.02;

  const clusters = useMemo<Cluster[]>(() => {
    const out: Cluster[] = [];
    for (const item of pins) {
      const f = frac(item.pin.x, item.pin.z);
      if (!inMap(f)) continue;
      const near = out.find((c) => Math.hypot(c.fx - f.fx, (c.fy - f.fy) / aspect) < 0.012);
      if (near) { if (!near.items.some((i) => i.step.id === item.step.id)) near.items.push(item); }
      else out.push({ key: `${item.step.id}:${item.pin.x}:${item.pin.z}`, fx: f.fx, fy: f.fy, items: [item] });
    }
    return out;
  }, [pins, aspect, frac]);

  const activeLayer = intel?.layers.find((l) => l.name === floor) ?? null;
  // Building outlines: the selected floor's buildings, or every multi-level building on the ground view.
  const outlines = useMemo(() => {
    if (!intel) return [];
    const layers = activeLayer ? [activeLayer] : intel.layers;
    const seen = new Set<string>();
    const out: Array<{ key: string; points: string; name: string; layer: string; cx: number; cy: number }> = [];
    for (const layer of layers) {
      for (const ext of layer.extents) {
        for (const b of ext.bounds) {
          const key = `${b.name}:${b.x1}:${b.z1}:${b.x2}:${b.z2}`;
          if (seen.has(key)) continue;
          seen.add(key);
          const corners = [frac(b.x1, b.z1), frac(b.x2, b.z1), frac(b.x2, b.z2), frac(b.x1, b.z2)];
          out.push({ key, name: b.name, layer: layer.name, points: corners.map((c) => `${c.fx * 1000},${c.fy * 1000}`).join(' '),
            cx: corners.reduce((s, c) => s + c.fx, 0) / 4, cy: Math.min(...corners.map((c) => c.fy)) });
        }
      }
    }
    return out;
  }, [intel, activeLayer, frac]);

  if (!info) {
    return <div className="map map--missing"><p className="muted">No map image for {map}. Use the step list.</p></div>;
  }

  const labels = (intel?.labels ?? []).filter((l) => overlays.callouts && (l.src === 'tarkov.dev' || overlays.moreCallouts));
  const bosses = overlays.bosses ? (intel?.bosses[mode] ?? []).filter((b) => b.isBoss || (b.chance ?? 0) >= 0.2) : [];
  const layerTiles = activeLayer && !activeLayer.svgLayer && activeLayer.tilePath ? activeLayer.tilePath : null;

  return (
    <>
    <div className="map" ref={frameRef}
      onPointerDown={(e) => {
        const r = e.currentTarget.getBoundingClientRect();
        const p = { x: e.clientX - r.left, y: e.clientY - r.top };
        if (e.pointerType === 'touch') {
          fingers.current.set(e.pointerId, p);
          if (fingers.current.size === 2) {
            // Two fingers: pinch zoom. It works on markers too, and it ends any drag.
            const [a, b] = [...fingers.current.values()];
            pinch.current = { v: view, a, b };
            drag.current = null;
            for (const id of fingers.current.keys()) { try { (e.currentTarget as HTMLElement).setPointerCapture(id); } catch { /* already gone */ } }
            return;
          }
        }
        // Callouts do not block dragging; the other markers open on hover, tap, or focus.
        if ((e.target as HTMLElement).closest('.pin, .hovercard, .map-controls, .floorbar, .map-legend, .mk:not(.callout), .outline-hit')) return;
        drag.current = { x: e.clientX, y: e.clientY, vx: view.x, vy: view.y };
        (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
      }}
      onPointerMove={(e) => {
        if (e.pointerType === 'touch' && fingers.current.has(e.pointerId)) {
          const r = e.currentTarget.getBoundingClientRect();
          fingers.current.set(e.pointerId, { x: e.clientX - r.left, y: e.clientY - r.top });
          const pz = pinch.current;
          if (pz && fingers.current.size >= 2) {
            const [a, b] = [...fingers.current.values()];
            setView(pinchView(pz.v, pz.a, pz.b, a, b));
            return;
          }
        }
        const d = drag.current;
        if (!d) return;
        setView((v) => ({ ...v, x: d.vx + e.clientX - d.x, y: d.vy + e.clientY - d.y }));
      }}
      onPointerUp={(e) => endPointer(e.pointerId)}
      onPointerCancel={(e) => endPointer(e.pointerId)}
    >
      <div className="map-layer" style={{ width: base.w, height: base.h, transform: `translate(${view.x}px, ${view.y}px) scale(${view.scale})`, ['--inv' as string]: 1 / view.scale }}>
        {info.svg ? <SvgMap url={info.svg} layers={intel?.layers ?? []} groundLayer={intel?.groundLayer} floor={floor} /> : null}
        {baseTiles ? <div className={`layer-tiles${layerTiles ? ' dim' : ''}`}><Tiles info={info} path={baseTiles} /></div> : null}
        {layerTiles ? <div className="layer-tiles"><Tiles info={info} path={layerTiles} /></div> : null}

        {overlays.hazards && (intel?.hazards?.length || intel?.artillery?.length) ? (
          <svg className="map-hazards" viewBox="0 0 1000 1000" preserveAspectRatio="none" aria-hidden="true">
            {(intel?.artillery ?? []).map((o, i) => <polygon key={`a${i}`} className="zone artillery" points={poly(o)} />)}
            {(intel?.hazards ?? []).filter((h) => h.type !== 'hazard').map((h, i) => <polygon key={`h${i}`} className={`zone ${h.type}`} points={poly(h.outline)} />)}
          </svg>
        ) : null}
        {overlays.hazards ? (intel?.hazards ?? []).filter((h) => h.type === 'hazard').map((h, i) => {
          const f = frac(h.x, h.z);
          return inMap(f) ? <span key={`t${i}`} tabIndex={0} className="mk trap" style={{ left: `${f.fx * 100}%`, top: `${f.fy * 100}%` }} aria-label="Trap">!<em>Trap</em></span> : null;
        }) : null}
        {overlays.loot ? Object.entries(loot?.containers ?? {}).filter(([type]) => overlays.lootTypes.includes(type)).flatMap(([type, pts]) => pts.map(([x, y, z], i) => {
          const f = frac(x, z);
          if (!inMap(f)) return null;
          const fl = layerAt(intel, x, y, z);
          return <span key={`c${type}${i}`} tabIndex={0} className={`mk loot t${type.length % 6}`} style={{ left: `${f.fx * 100}%`, top: `${f.fy * 100}%` }} aria-label={type}><em>{type}{fl ? ` · ${fl}` : ''}</em></span>;
        })) : null}
        {overlays.keys ? (loot?.locks ?? []).map((l, i) => {
          const f = frac(l.x, l.z);
          if (!inMap(f)) return null;
          const fl = layerAt(intel, l.x, l.y, l.z);
          return (
            <span key={`k${i}`} tabIndex={0} className={`mk lock${l.quests.length ? ' quest' : ''}`} style={{ left: `${f.fx * 100}%`, top: `${f.fy * 100}%` }}
              aria-label={`${l.type === 'trunk' ? 'Locked trunk' : 'Locked door'}: ${l.key}`}>
              ⚿<em>{l.key}{l.type === 'trunk' ? ' (car trunk)' : ''}{fl ? ` · ${fl}` : ''}{l.power ? ' · needs power' : ''}{l.quests.length ? ` · quests: ${l.quests.join(', ')}` : ''}</em>
            </span>
          );
        }) : null}
        {overlays.docs ? docs.map((d, i) => {
          const f = frac(d.x, d.z);
          if (!inMap(f)) return null;
          const fl = d.floor > 0 ? ` · floor ${d.floor}` : '';
          return (
            <span key={`d${i}`} tabIndex={0} className={`mk doc d${d.t}`} style={{ left: `${f.fx * 100}%`, top: `${f.fy * 100}%` }} aria-label={`Document spot: ${d.type.name}${fl}`}>
              D<em>{d.type.name}{fl} · Season 1 spot</em>
            </span>
          );
        }) : null}
        {overlays.quests ? questZones.map((q, i) => {
          const f = frac(q.x, q.z);
          if (!inMap(f)) return null;
          const fl = layerAt(intel, q.x, q.y, q.z);
          return (
            <button key={`q${i}`} type="button" className={`mk qzone${q.active ? ' active' : ''}`} style={{ left: `${f.fx * 100}%`, top: `${f.fy * 100}%` }}
              aria-label={`${q.quest}: ${q.text}`} onClick={() => onQuest?.(q.taskId)}>
              Q<em>{q.quest} · {q.text}{fl ? ` · ${fl}` : ''}{q.who ? ` · ${q.who}` : ''}</em>
            </button>
          );
        }) : null}
        {overlays.btr ? (intel?.btrStops ?? []).map((b, i) => {
          const f = frac(b.x, b.z);
          return inMap(f) ? <span key={`btr${i}`} tabIndex={0} className="mk btr" style={{ left: `${f.fx * 100}%`, top: `${f.fy * 100}%` }} aria-label={`BTR stop: ${b.name}`}>B<em>BTR stop · {b.name}</em></span> : null;
        }) : null}
        {overlays.buildings && outlines.length ? (
          <svg className="map-outlines" viewBox="0 0 1000 1000" preserveAspectRatio="none" aria-hidden={!activeLayer}>
            {outlines.map((o) => (
              <polygon key={o.key} points={o.points} className={`outline${activeLayer ? ' active' : ''}`}
                onClick={() => !activeLayer && onFloor(o.layer)}>
                <title>{o.name || 'Building'}: {activeLayer ? activeLayer.name : 'has upper or lower floors. Click to see them.'}</title>
              </polygon>
            ))}
          </svg>
        ) : null}
        {overlays.buildings && activeLayer ? outlines.filter((o) => o.name).map((o) => (
          <span key={`n-${o.key}`} className="mk outline-name" style={{ left: `${o.cx * 100}%`, top: `${o.cy * 100}%` }}>{o.name}</span>
        )) : null}

        {labels.map((l, i) => {
          const f = frac(l.x, l.z);
          if (!inMap(f)) return null;
          return <span key={`l${i}`} className={`mk callout${l.src === 'szepiz' ? ' minor' : ''}`} style={{ left: `${f.fx * 100}%`, top: `${f.fy * 100}%` }} title={l.text}>{l.text}</span>;
        })}

        {overlays.extracts ? [...(intel?.extracts ?? []).map((x) => ({ ...x, kind: x.faction ?? 'shared' })), ...(intel?.transits ?? []).map((x) => ({ ...x, kind: 'transit' }))].map((x, i) => {
          const f = frac(x.x, x.z);
          if (!inMap(f)) return null;
          const floorName = layerAt(intel, x.x, x.y, x.z);
          const need = x.kind === 'transit' || x.kind === 'scav' ? null : needFor(seasonNeeds(intel?.extractNeeds, Boolean(season)), x.name ?? '');
          const parts = need ? needParts(need) : [];
          const s2 = season && x.kind !== 'transit' && x.kind !== 'scav' ? { st: season.statusOf(x.name ?? '')?.status ?? 'unconfirmed', line: season.lineOf(x.name ?? '') } : null;
          return (
            <span key={`x${i}`} tabIndex={0} className={`mk extract ${x.kind}${parts.length ? ' has-need' : ''}${s2 ? ` s2-${s2.st}` : ''}`} style={{ left: `${f.fx * 100}%`, top: `${f.fy * 100}%` }}
              aria-label={`${x.kind === 'transit' ? 'Transit' : `Extract (${x.kind})`}: ${x.name}${floorName ? `, ${floorName}` : ''}${parts.length ? `. Needs: ${parts.join(', ')}` : ''}${s2 ? `. ${s2.line}` : ''}`}>
              {extractLetter(x.kind)}{parts.length ? <b className="xneed-dot" aria-hidden>!</b> : null}
              <em><GameImage src={wikiThumb(imgData?.extracts[map]?.[x.name ?? ""], 240)} slot="extract" />{x.name}{floorName ? ` · ${floorName}` : ''}{parts.length ? <small className="xneed">Needs: {parts.join(' · ')}</small> : null}{s2 ? <small className={`xs2 ${s2.st}`}>{s2.line}</small> : null}</em>
            </span>
          );
        }) : null}

        {overlays.spawns ? (intel?.pmcSpawns ?? []).map((s, i) => {
          const f = frac(s.x, s.z);
          return inMap(f) ? <span key={`s${i}`} className="mk spawn" style={{ left: `${f.fx * 100}%`, top: `${f.fy * 100}%` }} title={`PMC spawn · ${s.zone}`} /> : null;
        }) : null}

        {bosses.flatMap((b) => b.locations.flatMap((loc) => loc.positions.slice(0, 3).map((p, i) => {
          const f = frac(p.x, p.z);
          if (!inMap(f)) return null;
          const floorName = layerAt(intel, p.x, p.y, p.z);
          return (
            <span key={`b${b.mob}${loc.name}${i}`} tabIndex={0} className={`mk boss${b.isBoss ? '' : ' minor'}${(b.chance ?? 0) >= 1 ? ' sure' : ''}`} style={{ left: `${f.fx * 100}%`, top: `${f.fy * 100}%` }}
              aria-label={`${b.name}: ${Math.round((b.chance ?? 0) * 100)}% to spawn at ${loc.name}${floorName ? `, ${floorName}` : ''}`}>
              ☠<em>{b.name} {Math.round((b.chance ?? 0) * 100)}%{loc.chance != null && b.locations.length > 1 ? ` · ${Math.round(loc.chance * 100)}% at ${loc.name}` : ` · ${loc.name}`}{floorName ? ` · ${floorName}` : ''}</em>
            </span>
          );
        }))) }

        {route?.marks.length ? (
          <svg className="map-route" viewBox="0 0 1000 1000" preserveAspectRatio="none" aria-hidden="true">
            <polyline points={poly(route.marks.map((m) => [m.x, m.z]))} />
          </svg>
        ) : null}
        {(route?.marks ?? []).filter((m) => m.kind !== 'step' || !overlays.steps).map((m, i) => {
          const f = frac(m.x, m.z);
          return inMap(f) ? <span key={`r${i}`} tabIndex={0} className={`mk routemk r-${m.kind}`} style={{ left: `${f.fx * 100}%`, top: `${f.fy * 100}%` }} aria-label={`Route ${m.label}: ${m.title}`}>{m.label}<em>{m.title}</em></span> : null;
        })}

        {(overlays.steps ? clusters : []).map((c) => {
          const state = pinState(c.items);
          const label = c.items.find((i) => i.number)?.number ?? (state === 'done' ? '✓' : '•');
          const selected = c.items.some((i) => i.step.id === selectedId);
          const multi = overlays.buildings && buildingsAt(intel, c.items[0].pin.x, c.items[0].pin.z).length > 0;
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
                {multi ? <span className="floors" title="Inside a multi-level building">⧉</span> : null}
              </button>
              {hover === c.key ? (
                <div className={`pincard-wrap${c.fx > 0.55 ? ' left' : ''}${c.fy > 0.55 ? ' up' : ''}`}>
                  <PinCard cluster={c} map={map} />
                </div>
              ) : null}
            </div>
          );
        })}
        {live?.length ? <LiveMarkers live={live} map={map} intel={intel} floor={floor} frac={frac} /> : null}
      </div>

      {intel?.layers.length ? (
        // A narrow map (pop-out window, phone) has no room for a button per floor: use one menu.
        frame.w < 700 ? (
          <select className={`floorbar floormenu${floor ? ' on' : ''}`} aria-label="Floor" value={floor ?? ''} onChange={(e) => onFloor(e.target.value || null)}>
            <option value="">Ground</option>
            {intel.layers.map((l) => <option key={l.name} value={l.name}>{l.name}</option>)}
          </select>
        ) : (
          <div className="floorbar" role="group" aria-label="Floor">
            <button type="button" className={floor ? '' : 'on'} onClick={() => onFloor(null)}>Ground</button>
            {intel.layers.map((l) => (
              <button key={l.name} type="button" className={floor === l.name ? 'on' : ''} onClick={() => onFloor(l.name)}>{l.name}</button>
            ))}
          </div>
        )
      ) : null}
      <div className="map-controls">
        <button type="button" className="btn icon" onClick={() => zoomAt(1.4)} aria-label="Zoom in">+</button>
        <button type="button" className="btn icon" onClick={() => zoomAt(1 / 1.4)} aria-label="Zoom out">−</button>
        <button type="button" className="btn icon" onClick={fit} aria-label="Fit map to the frame" title="Fit map">⌂</button>
        {onWide ? <button type="button" className="btn icon" onClick={() => onWide(!wide)} aria-pressed={wide}
          aria-label={wide ? 'Show the map next to the steps' : 'Expand the map to full width'} title={wide ? 'Collapse map' : 'Expand map'}>{wide ? '⤡' : '⤢'}</button> : null}
      </div>
      <div className="map-credit">Map: tarkov.dev (CC BY-NC-SA 4.0) · Pins, position fixes{docs.length && overlays.docs ? ', and document spots' : ''}: <a href="https://github.com/szepiz/tarkov-quest-data" target="_blank" rel="noreferrer">szepiz/tarkov-quest-data</a> (CC0)</div>
    </div>
    {onWide ? <MapLegend overlays={overlays} hasFloors={Boolean(intel?.layers.length)} intel={intel} seasonal={Boolean(season)} docs={docs} /> : null}
    </>
  );
}
