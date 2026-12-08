import { useEffect, useMemo, useState } from 'react';
import { fieldData, itemRefs, stepField, type StepPin } from '../../data/fieldData';
import { baselineKit, specialKit } from '../../data/kit';
import { imageBox, tileGrid, toImageFraction } from '../../lib/mapProjection';
import type { StepView, StoryQuestView } from '../../types';
import { getRaidMapsForLabel } from '../dashboard/dashboardData';
import { StepJournal, type StepActions } from '../StepJournal';

// dashboardData uses "Labs"; the field data uses "The Lab".
const toFieldMap = (map: string) => (map === 'Labs' ? 'The Lab' : map);
const stepMaps = (step: StepView) => getRaidMapsForLabel(step.map).map(toFieldMap);

type Props = {
  storyQuests: StoryQuestView[];
  actions: StepActions;
  bestMap: string | null;
};

type MapSummary = { map: string; available: StepView[]; locked: StepView[] };

function MapCanvas({ map, steps, numbers, selectedId, onSelect, zoom }: {
  map: string;
  steps: Array<{ step: StepView; pin: StepPin }>;
  numbers: Map<string, number>;
  selectedId: string | null;
  onSelect: (id: string) => void;
  zoom: number;
}) {
  const info = fieldData.maps[map];
  const [hover, setHover] = useState<string | null>(null);
  if (!info) {
    return <div className="map-canvas map-canvas--missing">No map image for {map}. Use the step list.</div>;
  }
  const box = imageBox(info);
  const svgAspect = (box.maxX - box.minX) / (box.maxY - box.minY);
  // Pick the tile zoom that makes the image about 1600 px wide.
  const tileZoom = Math.max(info.minZoom ?? 0, Math.min(info.maxZoom ?? 5, Math.round(Math.log2(1600 / (box.maxX - box.minX)))));
  const tiles = !info.svg && info.tiles ? tileGrid(info, tileZoom) : null;
  const aspect = tiles ? tiles.aspect : svgAspect;

  // Pins closer than 1.5% of the map width are merged, so no pin hides another.
  const clusters: Array<{ key: string; fx: number; fy: number; items: Array<{ step: StepView; pin: StepPin }> }> = [];
  for (const item of steps) {
    const { fx, fy } = toImageFraction(info, item.pin.x, item.pin.z);
    if (fx < -0.02 || fx > 1.02 || fy < -0.02 || fy > 1.02) continue;
    const near = clusters.find((c) => Math.hypot(c.fx - fx, (c.fy - fy) / aspect) < 0.015);
    if (near) {
      if (!near.items.some((i) => i.step.id === item.step.id)) near.items.push(item);
    } else {
      clusters.push({ key: `${item.step.id}-${item.pin.x}-${item.pin.z}`, fx, fy, items: [item] });
    }
  }

  return (
    <div className="map-scroll">
      <div className="map-canvas" style={{ width: `${zoom * 100}%`, aspectRatio: String(aspect) }}>
        {info.svg ? <img className="map-image" src={info.svg} alt={`${map} map`} draggable={false} /> : null}
        {tiles
          ? tiles.tiles.map((tile) => (
              <img
                key={tile.url}
                className="map-tile"
                src={tile.url}
                alt=""
                draggable={false}
                style={{ left: `${tile.left}%`, top: `${tile.top}%`, width: `${tile.size}%`, height: `${tiles.tileHeightPct}%` }}
                onError={(event) => {
                  (event.target as HTMLImageElement).style.visibility = 'hidden';
                }}
              />
            ))
          : null}
        {clusters.map((cluster) => {
          const { fx, fy } = cluster;
          const first = cluster.items[0].step;
          const any = (f: (st: StepView) => boolean) => cluster.items.some(({ step }) => f(step));
          const cls = any((st) => st.isAvailable) ? 'is-available' : any((st) => !st.isComplete) ? 'is-locked' : 'is-done';
          const label = cluster.items
            .map(({ step }) => (step.isComplete ? '✓' : numbers.get(step.id) ?? '•'))
            .filter((v, i, arr) => arr.indexOf(v) === i)
            .join(',');
          const isHover = hover === cluster.key;
          return (
            <div
              key={cluster.key}
              className={`map-pin ${cls}${cluster.items.some(({ step }) => step.id === selectedId) ? ' is-selected' : ''}${isHover ? ' is-hover' : ''}`}
              style={{ left: `${fx * 100}%`, top: `${fy * 100}%` }}
              onMouseEnter={() => setHover(cluster.key)}
              onMouseLeave={() => setHover((h) => (h === cluster.key ? null : h))}
            >
              <button type="button" className="map-pin__dot" onClick={() => onSelect(first.id)} onFocus={() => setHover(cluster.key)} aria-label={cluster.items.map(({ step }) => step.title).join('; ')}>
                {label}
              </button>
              {isHover ? (
                <div className={`pin-tip${fx > 0.6 ? ' pin-tip--left' : ''}${fy > 0.6 ? ' pin-tip--up' : ''}`}>
                  {cluster.items.map(({ step, pin }) => {
                    const field = stepField(step.id);
                    const labels = [...step.required_items, ...step.items_to_obtain];
                    return (
                      <button key={step.id} type="button" className="pin-tip__step" onClick={() => onSelect(step.id)}>
                        <strong>{numbers.get(step.id) ? `${numbers.get(step.id)}. ` : ''}{step.title}</strong>
                        <em>{step.quest.title}{pin.floor != null && pin.floor !== -1 ? ` · floor ${pin.floor}` : ''}{step.isAvailable ? ' · available' : step.isComplete ? ' · done' : ' · locked'}</em>
                        {cluster.items.length === 1 && field.guide?.images[0] ? <img src={field.guide.images[0].thumb} alt="" referrerPolicy="no-referrer" /> : null}
                        {cluster.items.length === 1 && field.guide?.images[0]?.caption ? <small>{field.guide.images[0].caption}</small> : null}
                        {labels.length ? (
                          <span className="pin-tip__items">
                            {labels.slice(0, 6).map((l) => {
                              const icon = itemRefs(l).find((r) => r.icon)?.icon;
                              return (
                                <span key={l} title={l}>
                                  {icon ? <img src={icon} alt="" referrerPolicy="no-referrer" /> : null}
                                  {l}
                                </span>
                              );
                            })}
                          </span>
                        ) : null}
                      </button>
                    );
                  })}
                  <small className="pin-tip__hint">Click a step to open it.</small>
                </div>
              ) : null}
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function FieldMapView({ storyQuests, actions, bestMap }: Props) {
  const allSteps = useMemo(() => storyQuests.flatMap((q) => q.steps), [storyQuests]);

  const summaries = useMemo<MapSummary[]>(() => {
    const byMap = new Map<string, MapSummary>();
    for (const step of allSteps) {
      if (!step.is_required || !step.isApplicable || step.isComplete) continue;
      for (const map of stepMaps(step)) {
        const entry = byMap.get(map) ?? { map, available: [], locked: [] };
        (step.isAvailable ? entry.available : entry.locked).push(step);
        byMap.set(map, entry);
      }
    }
    return [...byMap.values()].sort((a, b) => b.available.length - a.available.length || b.locked.length - a.locked.length);
  }, [allSteps]);

  const best = toFieldMap(bestMap ?? summaries[0]?.map ?? 'Woods');
  const [map, setMap] = useState(best);
  const [showLocked, setShowLocked] = useState(false);
  const [showDone, setShowDone] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  useEffect(() => {
    if (!summaries.some((s) => s.map === map) && summaries[0]) setMap(best);
  }, [summaries, map, best]);

  const summary = summaries.find((s) => s.map === map) ?? { map, available: [], locked: [] };
  const doneHere = allSteps.filter((s) => s.isComplete && s.is_required && stepMaps(s).includes(map));
  const listed = [...summary.available, ...(showLocked ? summary.locked : []), ...(showDone ? doneHere : [])];
  const numbers = new Map(summary.available.map((s, i) => [s.id, i + 1]));

  const pinned = listed.flatMap((step) => (stepField(step.id).pins ?? []).filter((p) => p.map === map).map((pin) => ({ step, pin })));
  const pinnedIds = new Set(pinned.map((p) => p.step.id));

  // This raid: steps available now, plus locked steps whose unmet requirements are all available steps on this map.
  const availableHere = new Set(summary.available.map((s) => s.id));
  const raidSteps = [
    ...summary.available,
    ...summary.locked.filter((s) => (s.requires ?? []).every((id) => availableHere.has(id) || allSteps.find((x) => x.id === id)?.isComplete)),
  ];
  const kit = specialKit(raidSteps);

  const selected = allSteps.find((s) => s.id === selectedId) ?? null;
  const selectedQuest = selected ? storyQuests.find((q) => q.id === selected.quest_id) ?? null : null;

  return (
    <section className="field-view">
      <nav className="map-tabs" aria-label="Maps">
        {summaries.map((s) => (
          <button key={s.map} type="button" className={`map-tab${s.map === map ? ' is-active' : ''}`} onClick={() => { setMap(s.map); setSelectedId(null); }}>
            {s.map === best ? <span className="star" title="Best raid">★</span> : null}
            {s.map}
            <span className="count">{s.available.length}</span>
            {s.locked.length ? <span className="count count--locked">+{s.locked.length}</span> : null}
          </button>
        ))}
      </nav>

      <div className="field-grid">
        <div className="panel field-map">
          <div className="field-map__bar">
            <h2>{map}{map === best ? <small> · best raid</small> : null}</h2>
            <div className="field-map__controls">
              <label><input type="checkbox" checked={showLocked} onChange={(e) => setShowLocked(e.target.checked)} /> Locked</label>
              <label><input type="checkbox" checked={showDone} onChange={(e) => setShowDone(e.target.checked)} /> Done</label>
              <button type="button" onClick={() => setZoom((z) => Math.max(1, z - 0.5))} aria-label="Zoom out">−</button>
              <span>{zoom}x</span>
              <button type="button" onClick={() => setZoom((z) => Math.min(4, z + 0.5))} aria-label="Zoom in">+</button>
            </div>
          </div>
          <MapCanvas map={map} steps={pinned} numbers={numbers} selectedId={selectedId} onSelect={setSelectedId} zoom={zoom} />
          <p className="field-map__legend">
            <span className="dot is-available" /> available <span className="dot is-locked" /> locked <span className="dot is-done" /> done ·
            Hover a pin for details, click it to open the step. Pins show the ground floor map; check the floor in the tooltip.
          </p>
        </div>

        <aside className="panel field-list">
          <h3>Steps on {map}</h3>
          <ul>
            {listed.map((step) => (
              <li key={step.id} className={`field-step${step.id === selectedId ? ' is-selected' : ''}${step.isAvailable ? ' is-available' : ''}${step.isComplete ? ' is-done' : ''}`}>
                <input
                  type="checkbox"
                  checked={step.isComplete}
                  onChange={(e) => void actions.setStatus(step.id, e.target.checked ? 'done' : 'not_started')}
                  aria-label={`Mark ${step.title} done`}
                />
                <button type="button" onClick={() => setSelectedId(step.id)}>
                  <span className="num">{numbers.get(step.id) ?? (step.isComplete ? '✓' : '🔒')}</span>
                  <span>
                    <strong>{step.title}</strong>
                    <em>{step.quest.title}{pinnedIds.has(step.id) ? '' : ' · no map pin'}</em>
                  </span>
                </button>
              </li>
            ))}
            {listed.length === 0 ? <li className="empty-state">Nothing to do on this map now. Tick “Locked” to see later steps.</li> : null}
          </ul>
        </aside>
      </div>

      {selected && selectedQuest ? (
        <div className="field-journal">
          <StepJournal quest={selectedQuest} actions={actions} selectedStepId={selected.id} />
        </div>
      ) : null}

      <div className="kit-grid">
        <article className="panel kit">
          <h3>Special equipment for this raid</h3>
          {kit.length === 0 ? <p className="empty-state">No special items needed for the available steps on {map}.</p> : null}
          <ul>
            {kit.map((line) => {
              const icon = line.label ? itemRefs(line.label).find((r) => r.icon)?.icon : null;
              return (
                <li key={line.item}>
                  {icon ? <img className="item-icon" src={icon} alt="" referrerPolicy="no-referrer" /> : <span className="item-icon item-icon--blank" />}
                  <span><strong>{line.item}</strong><em>{line.why}</em></span>
                </li>
              );
            })}
          </ul>
        </article>
        <article className="panel kit">
          <h3>Baseline loadout <small>(suggestion)</small></h3>
          <dl>
            {baselineKit(map).map((line) => (
              <div key={line.slot}><dt>{line.slot}</dt><dd>{line.pick}</dd></div>
            ))}
          </dl>
        </article>
      </div>

      <p className="attribution">
        {Object.values(fieldData.attribution).join(' ')} Field data built {fieldData.built_at}.
      </p>
    </section>
  );
}
