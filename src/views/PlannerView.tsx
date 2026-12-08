import { useEffect, useMemo, useState } from 'react';
import { stepField } from '../data/fieldData';
import { baselineKit, specialKit } from '../data/kit';
import { MapView, type PinItem } from '../components/MapView';
import { StepDetail, type StepActions } from '../components/StepDetail';
import { Checkbox, Chip, ItemIcon, SquadTicks, Toggle, stepCheckState } from '../components/ui';
import { usePacked } from '../hooks/usePacked';
import type { Route } from '../hooks/useRoute';
import { RAID_MAPS, mapFromSlug, mapSlug, mapsForLabel } from '../lib/maps';
import type { StepView, StoryQuestView } from '../types';

type Props = {
  storyQuests: StoryQuestView[];
  allSteps: StepView[];
  bestMap: string;
  mapSlugParam?: string;
  stepParam?: string;
  go: (r: Route) => void;
  actions: StepActions;
  runId: string;
};

const pending = (s: StepView) => s.is_required && s.isApplicable && !s.isComplete;

function StepRow({ step, number, pinned, selected, actions, onOpen }: {
  step: StepView; number?: number; pinned: boolean; selected: boolean; actions: StepActions; onOpen: () => void;
}) {
  const cls = step.isComplete ? 'done' : !step.isApplicable ? 'na' : step.isAvailable ? '' : 'locked';
  const meta = [step.quest.title, step.progress.status === 'in_progress' && !step.isComplete ? 'In progress' : null].filter(Boolean).join(' · ');
  return (
    <div className={`row ${cls}${selected ? ' selected' : ''}`}>
      <Checkbox state={stepCheckState(step)} label={`Mark done: ${step.title}`} onChange={(c) => actions.setStatus(step, c ? 'done' : 'not_started')} />
      {number ? <span className="numb">{number}</span> : step.isAvailable && !pinned ? <span className="numb nopin">no pin</span> : !step.isAvailable && !step.isComplete ? <span className="numb locked">🔒</span> : <span className="numb nopin">✓</span>}
      <button type="button" className="row__open" onClick={onOpen}>
        <span className="t">{step.title}</span>
        {step.squad.length > 1 ? <span className="s"><SquadTicks step={step} onToggle={(p, d) => actions.setStatus(step, d ? 'done' : 'not_started', p)} /></span> : null}
        <span className="s">{meta}{step.major_evidence ? <> <Chip kind="ev">Major evidence</Chip></> : null}{!step.isAvailable && !step.isComplete && step.waitingFor[0] ? ` · Waiting for: ${step.waitingFor[0]}${step.waitingFor.length > 1 ? ` +${step.waitingFor.length - 1}` : ''}` : ''}</span>
      </button>
    </div>
  );
}

export function PlannerView({ storyQuests, allSteps, bestMap, mapSlugParam, stepParam, go, actions, runId }: Props) {
  const summaries = useMemo(() =>
    RAID_MAPS.map((map) => {
      const here = allSteps.filter((s) => pending(s) && mapsForLabel(s.map).includes(map));
      return { map, available: here.filter((s) => s.isAvailable), locked: here.filter((s) => !s.isAvailable) };
    }).filter((s) => s.available.length + s.locked.length > 0)
      .sort((a, b) => b.available.length - a.available.length || b.locked.length - a.locked.length),
  [allSteps]);

  const best = summaries.find((s) => s.map === bestMap && s.available.length)?.map ?? summaries[0]?.map ?? 'Woods';
  const map = (mapSlugParam && mapFromSlug(mapSlugParam)) || best;
  const summary = summaries.find((s) => s.map === map) ?? { map, available: [], locked: [] };
  const [showLocked, setShowLocked] = useState(false);
  const [showDone, setShowDone] = useState(false);
  const [loadoutOpen, setLoadoutOpen] = useState(() => window.innerWidth > 720);
  const { packed, toggle } = usePacked(runId, map);

  useEffect(() => { setShowLocked(false); setShowDone(false); }, [map]);

  const hasPin = (s: StepView) => (stepField(s.id).pins ?? []).some((p) => p.map === map);
  const availPinned = summary.available.filter(hasPin);
  const availUnpinned = summary.available.filter((s) => !hasPin(s));
  const numbers = new Map(availPinned.map((s, i) => [s.id, i + 1]));
  const doneHere = allSteps.filter((s) => s.is_required && s.isComplete && mapsForLabel(s.map).includes(map));
  const listed = [...availPinned, ...availUnpinned, ...(showLocked ? summary.locked : []), ...(showDone ? doneHere : [])];
  const pins: PinItem[] = listed.flatMap((step) => (stepField(step.id).pins ?? []).filter((p) => p.map === map).map((pin) => ({ step, pin, number: numbers.get(step.id) })));

  // This raid: available steps plus locked ones whose only blockers are available steps on this map.
  const availIds = new Set(summary.available.map((s) => s.id));
  const raidSteps = [...summary.available, ...summary.locked.filter((s) => (s.requires ?? []).every((id) => availIds.has(id) || allSteps.find((x) => x.id === id)?.isComplete))];
  const kit = specialKit(raidSteps);
  const offRaid = allSteps.filter((s) => s.isActive && mapsForLabel(s.map).length === 0);

  const selected = stepParam ? allSteps.find((s) => s.id === stepParam) ?? null : null;
  const selectedQuest = selected ? storyQuests.find((q) => q.id === selected.quest_id) : null;
  const open = (id: string | null) => go({ view: 'planner', map: mapSlug(map), step: id ?? undefined });

  useEffect(() => {
    if (!selected) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') open(null); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const nextMapWithSteps = summaries.find((s) => s.available.length && s.map !== map);

  return (
    <main className="page planner">
      <section className="pick">
        <div className="sectionhead"><h1 className="h2">Pick a raid</h1><span className="small muted">Steps available now on each map. The best raid is selected.</span></div>
        <nav className="mapchips" aria-label="Maps">
          {summaries.map((s) => (
            <a key={s.map} href={`#/planner/${mapSlug(s.map)}`} className={`mapchip${s.available.length ? '' : ' zero'}`} aria-current={s.map === map ? 'true' : undefined}>
              {s.map === best ? <span className="best">★ Best raid</span> : null}
              <span className="n">{s.map}</span>
              <span className="c"><b>{s.available.length} now</b> · {s.locked.length} locked</span>
            </a>
          ))}
        </nav>
      </section>

      <div className="planner-grid">
        <section className="planner-map">
          <div className="maphead">
            <h2 className="h1">{map}</h2>
            <span className="chip avail">{summary.available.length} step{summary.available.length === 1 ? '' : 's'} available · {availPinned.length} with pins</span>
            <span className="spacer" />
            <Toggle on={showLocked} label="Show locked" onChange={setShowLocked} />
            <Toggle on={showDone} label="Show done" onChange={setShowDone} />
          </div>
          <div className="mapbox">
            <MapView map={map} pins={pins} selectedId={selected?.id ?? null} onSelect={(id) => open(id)} />
            {summary.available.length === 0 && !showLocked && !showDone ? (
              <div className="emptymap">
                <div className="hovercard">
                  <h3 className="h2">Nothing to do on {map} yet</h3>
                  <p className="small">0 steps available. {summary.locked.length} step{summary.locked.length === 1 ? '' : 's'} on {map} open later.</p>
                  {nextMapWithSteps ? <a className="btn primary" href={`#/planner/${mapSlug(nextMapWithSteps.map)}`}>Go to {nextMapWithSteps.map} ({nextMapWithSteps.available.length} now)</a> : null}
                  {summary.locked.length ? <button type="button" className="btn" onClick={() => setShowLocked(true)}>Show locked</button> : null}
                </div>
              </div>
            ) : null}
          </div>
          {availUnpinned.length ? <p className="small muted">{availUnpinned.length} of the {summary.available.length} available steps on {map} have no map pin. They are in the list with “no pin”.</p> : null}
        </section>

        <aside className="planner-side">
          <section className="card pad">
            <div className="sectionhead"><h3 className="h2">Steps on this map</h3><span className="count">{summary.available.length}</span></div>
            <div className="rows">
              {listed.map((s) => (
                <StepRow key={s.id} step={s} number={numbers.get(s.id)} pinned={hasPin(s)} selected={s.id === selected?.id} actions={actions} onOpen={() => open(s.id)} />
              ))}
              {listed.length === 0 ? <p className="small muted">No steps to show.</p> : null}
            </div>
            {summary.locked.length ? (
              <button type="button" className="btn wide" onClick={() => setShowLocked((v) => !v)}>
                {showLocked ? 'Hide' : 'Show'} {summary.locked.length} locked step{summary.locked.length === 1 ? '' : 's'} on {map}
              </button>
            ) : null}
          </section>

          <section className="card pad">
            <h3 className="h2">Raid kit</h3>
            <div className="label sub">Special equipment</div>
            {kit.length === 0 ? <p className="small muted">No special items for the available steps on {map}.</p> : null}
            {kit.map((line) => {
              const on = packed.has(line.item);
              return (
                <div key={line.item} className={`item${on ? ' is-checked' : ''}`}>
                  <Checkbox small state={on ? 'done' : 'empty'} label={`Packed: ${line.item}`} onChange={(c) => toggle(line.item, c)} />
                  <ItemIcon label={line.label ?? line.item} />
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div className="t">{line.item}</div>
                    <div className="s">For: {line.why}</div>
                  </div>
                  <span className={`small ${on ? 'packed' : 'muted'}`}>{on ? 'Packed' : 'Not packed'}</span>
                </div>
              );
            })}
            <button type="button" className="loadout-toggle" aria-expanded={loadoutOpen} onClick={() => setLoadoutOpen((o) => !o)}>
              <span className="label">Baseline loadout</span> <Chip>Suggestion</Chip> <span className="muted">{loadoutOpen ? '▴' : '▾'}</span>
            </button>
            {loadoutOpen ? (
              <dl className="loadout">
                {baselineKit(map).map((l) => (<div key={l.slot}><dt>{l.slot}</dt><dd>{l.pick}</dd></div>))}
              </dl>
            ) : null}
          </section>

          <section className="card pad">
            <div className="sectionhead"><h3 className="h2">Off-raid now</h3><span className="count">{offRaid.length}</span></div>
            <p className="small muted">Traders and Hideout. Do these between raids.</p>
            <div className="rows">
              {offRaid.map((s) => (
                <div key={s.id} className="row">
                  <Checkbox state={stepCheckState(s)} label={`Mark done: ${s.title}`} onChange={(c) => actions.setStatus(s, c ? 'done' : 'not_started')} />
                  <a className="row__open" href={`#/journal/${s.quest_id}/${s.id}`}>
                    <span className="t">{s.title}</span>
                    {s.squad.length > 1 ? <span className="s"><SquadTicks step={s} onToggle={(p, d) => actions.setStatus(s, d ? 'done' : 'not_started', p)} /></span> : null}
                    <span className="s">{s.quest.title} · {s.map || 'Off-raid'}</span>
                  </a>
                </div>
              ))}
            </div>
          </section>
        </aside>
      </div>

      {selected && selectedQuest ? (
        <div className="sheet-backdrop" onClick={() => open(null)}>
          <aside className="sheet" role="dialog" aria-label={selected.title} onClick={(e) => e.stopPropagation()}>
            <div className="sheet__bar">
              {numbers.get(selected.id) ? <span className="numb">{numbers.get(selected.id)}</span> : null}
              <span className="label">{numbers.get(selected.id) ? `Pin ${numbers.get(selected.id)} on ${map}` : selected.quest.title}</span>
              <span className="spacer" />
              <a className="btn" href={`#/journal/${selected.quest_id}/${selected.id}`}>Open in journal</a>
              <button type="button" className="btn icon dark-fill" onClick={() => open(null)} aria-label="Close">✕</button>
            </div>
            <StepDetail step={selected} questSteps={selectedQuest.steps} allSteps={allSteps} actions={actions} />
          </aside>
        </div>
      ) : null}
    </main>
  );
}
