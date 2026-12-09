import { useEffect, useMemo, useState } from 'react';
import { stepField } from '../data/fieldData';
import { baselineKit, specialKit } from '../data/kit';
import { MapView, defaultOverlays, type Overlays, type PinItem, type QuestZone } from '../components/MapView';
import { currentEvents, eventsBuiltAt, eventsForMap, eventsSource, recentEvents } from '../data/events';
import { intelBuiltAt, mapIntel, readMode, writeMode, type GameMode } from '../data/mapIntel';
import { RaidTimers } from '../components/RaidTimers';
import { keysOnMap, useMapLoot } from '../data/mapLoot';
import { StepDetail, type StepActions } from '../components/StepDetail';
import { Checkbox, Chip, ItemIcon, SquadTicks, Toggle, stepCheckState } from '../components/ui';
import { usePacked } from '../hooks/usePacked';
import type { Route } from '../hooks/useRoute';
import { RAID_MAPS, mapFromSlug, mapSlug, mapsForLabel } from '../lib/maps';
import type { StepProgressRecord, StepView, StoryQuestView } from '../types';
import type { Player } from '../lib/squad';
import { useTaskData } from '../data/traderTaskData';
import { isArenaTask, squadAvailability } from '../lib/traderTasks';

type Props = {
  storyQuests: StoryQuestView[];
  allSteps: StepView[];
  bestMap: string;
  mapSlugParam?: string;
  stepParam?: string;
  go: (r: Route) => void;
  actions: StepActions;
  runId: string;
  players: Player[];
  me: string;
  progressByPlayer: Record<string, Record<string, StepProgressRecord>>;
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

export function PlannerView({ storyQuests, allSteps, bestMap, mapSlugParam, stepParam, go, actions, runId, players, me, progressByPlayer }: Props) {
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
  const [floor, setFloor] = useState<string | null>(null);
  const [wide, setWideState] = useState(() => window.localStorage.getItem('tarkov-savior-guide-map-wide') === '1');
  const setWide = (w: boolean) => { window.localStorage.setItem('tarkov-savior-guide-map-wide', w ? '1' : '0'); setWideState(w); };
  const [mode, setModeState] = useState<GameMode>(readMode);
  const setMode = (m: GameMode) => { writeMode(m); setModeState(m); };
  const [overlays, setOverlays] = useState<Overlays>(() => {
    try { return { ...defaultOverlays, ...JSON.parse(window.localStorage.getItem('tarkov-savior-guide-overlays') ?? '{}') }; } catch { return defaultOverlays; }
  });
  const setOverlay = (k: Exclude<keyof Overlays, 'lootTypes'>, v: boolean) => setOverlays((o) => { const n = { ...o, [k]: v }; window.localStorage.setItem('tarkov-savior-guide-overlays', JSON.stringify(n)); return n; });
  const intel = mapIntel(map);
  // Trader quests on this map that someone in the squad can do now, and their objective zones.
  const { data: taskData } = useTaskData(overlays.quests);
  const squadList = players.length ? players : [{ id: me, name: 'Me' }];
  const avail = useMemo(() => (taskData ? squadAvailability(taskData.tasks, squadList, (p, k) => progressByPlayer[p]?.[k], (id) => taskData.traders[id]?.name ?? 'Trader') : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [taskData, players, me, progressByPlayer]);
  const mapQuests = taskData && avail ? taskData.tasks.filter((t) => t.maps.includes(map) && avail.has(t.id) && !isArenaTask(t) && !t.prestige)
    .sort((a, b) => Number(avail.get(b.id)!.some((x) => x.active)) - Number(avail.get(a.id)!.some((x) => x.active)) || b.xp - a.xp) : [];
  const whoText = (id: string) => (squadList.length > 1 ? avail?.get(id)?.map((x) => x.name).join(', ') ?? '' : '');
  const questZones: QuestZone[] = mapQuests.flatMap((t) => t.objectives.flatMap((o) => (o.zones ?? []).filter((z) => z.map === map)
    .map((z) => ({ taskId: t.id, quest: t.name, text: o.text, who: whoText(t.id), active: avail!.get(t.id)!.some((x) => x.id === me && x.active), x: z.x, y: z.y, z: z.z }))));
  const loot = useMapLoot(overlays.keys || overlays.loot, map);
  const keyRows = keysOnMap(loot);
  // Keys that available story steps on this map ask you to bring.
  const storyKeys = new Set(summary.available.flatMap((s) => s.required_items).filter((i) => /key|keycard/i.test(i)).map((i) => i.toLowerCase()));
  // Same-name spawns (for example many Raider groups) are merged into one row with a chance range.
  const bosses = Object.values((intel?.bosses[mode] ?? []).filter((b) => b.isBoss || (b.chance ?? 0) >= 0.2).reduce<Record<string, { mob: string; name: string; isBoss: boolean; lo: number; hi: number; groups: number; maxEscorts: number; locations: string[]; triggers: string[] }>>((acc, b) => {
    const c = b.chance ?? 0;
    const e = (acc[b.name] ??= { mob: b.mob, name: b.name, isBoss: b.isBoss, lo: c, hi: c, groups: 0, maxEscorts: 0, locations: [], triggers: [] });
    e.lo = Math.min(e.lo, c); e.hi = Math.max(e.hi, c); e.groups += 1; e.maxEscorts = Math.max(e.maxEscorts, b.maxEscorts);
    for (const l of b.locations) { const t = `${l.name}${l.chance != null && b.locations.length > 1 ? ` ${Math.round(l.chance * 100)}%` : ''}`; if (!e.locations.includes(t)) e.locations.push(t); }
    if (b.trigger && !e.triggers.includes(b.trigger)) e.triggers.push(b.trigger);
    return acc;
  }, {})).sort((a, b) => Number(b.isBoss) - Number(a.isBoss) || b.hi - a.hi);

  // Events: live events on this map (wiki), bosses that always spawn, and other versions of the map. An event
  // version (for example Infected Factory) shows only while a live event names it.
  const pct = (lo: number, hi: number) => (lo === hi ? `${Math.round(hi * 100)}%` : `${Math.round(lo * 100)}–${Math.round(hi * 100)}%`);
  const versions = intel?.variants ?? [];
  const liveHere = eventsForMap(map, versions.map((v) => v.name));
  const liveText = liveHere.flatMap((e) => e.changes.map((c) => c.text)).join(' ').toLowerCase();
  const shownVersions = versions.filter((v) => v.kind === 'permanent' || liveText.includes(v.name.toLowerCase()));
  const events = [
    ...liveHere.map((e) => ({ name: `Live event: ${e.name}`, text: [e.modes, ...e.changes.filter((c) => c.level === 1).slice(0, 4).map((c) => c.text)].filter(Boolean).join(' '), live: true })),
    ...bosses.filter((b) => b.isBoss && b.lo >= 1).map((b) => ({ name: `${b.name} always spawns`, text: b.locations.length ? `At ${b.locations.slice(0, 4).join(' · ')}` : 'Location not listed', live: false })),
    ...shownVersions.map((v) => {
      const rows = v.bosses[mode] ?? v.bosses.regular ?? [];
      return { name: `${v.name}${v.kind === 'event' ? ' (event)' : ''}`, text: rows.length ? rows.slice(0, 5).map((r) => `${r.name} ${pct(r.lo, r.hi)}${r.groups > 1 ? ` (${r.groups} groups)` : ''}`).join(' · ') : 'No bosses listed', live: false };
    }),
  ];
  const lastEvent = recentEvents[0];

  useEffect(() => { setShowLocked(false); setShowDone(false); setFloor(null); }, [map]);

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

      <div className={`planner-grid${wide ? ' wide' : ''}`}>
        <section className="planner-map">
          <div className="maphead">
            <h2 className="h1">{map}</h2>
            <span className="chip avail">{summary.available.length} step{summary.available.length === 1 ? '' : 's'} available · {availPinned.length} with pins</span>
            <span className="spacer" />
            <Toggle on={showLocked} label="Show locked" onChange={setShowLocked} />
            <Toggle on={showDone} label="Show done" onChange={setShowDone} />
          </div>
          <div className="overlaybar">
            <span className="label">On the map</span>
            <Toggle on={overlays.callouts} label="Callouts" onChange={(v) => setOverlay('callouts', v)} />
            {overlays.callouts ? <Toggle on={overlays.moreCallouts} label="More callouts" onChange={(v) => setOverlay('moreCallouts', v)} /> : null}
            <Toggle on={overlays.bosses} label="Bosses" onChange={(v) => setOverlay('bosses', v)} />
            <Toggle on={overlays.extracts} label="Extracts" onChange={(v) => setOverlay('extracts', v)} />
            <Toggle on={overlays.spawns} label="PMC spawns" onChange={(v) => setOverlay('spawns', v)} />
            {intel?.hazards?.length || intel?.artillery?.length ? <Toggle on={overlays.hazards} label="Hazards" onChange={(v) => setOverlay('hazards', v)} /> : null}
            {intel?.btrStops?.length ? <Toggle on={overlays.btr} label="BTR stops" onChange={(v) => setOverlay('btr', v)} /> : null}
            <Toggle on={overlays.quests} label="Trader quests" onChange={(v) => setOverlay('quests', v)} />
            <Toggle on={overlays.keys} label="Locked doors" onChange={(v) => setOverlay('keys', v)} />
            <Toggle on={overlays.loot} label="Loot" onChange={(v) => setOverlay('loot', v)} />
          </div>
          {overlays.loot && loot ? (
            <div className="overlaybar lootbar" role="group" aria-label="Loot container types">
              <span className="label">Loot</span>
              {Object.entries(loot.containers).sort((a, b) => b[1].length - a[1].length).map(([type, pts]) => (
                <button key={type} type="button" className={`lootchip${overlays.lootTypes.includes(type) ? ' on' : ''}`} aria-pressed={overlays.lootTypes.includes(type)}
                  onClick={() => setOverlays((o) => { const n = { ...o, lootTypes: o.lootTypes.includes(type) ? o.lootTypes.filter((t) => t !== type) : [...o.lootTypes, type] }; window.localStorage.setItem('tarkov-savior-guide-overlays', JSON.stringify(n)); return n; })}>
                  {type} <span className="muted">{pts.length}</span>
                </button>
              ))}
            </div>
          ) : null}
          <div className="mapbox">
            <MapView map={map} pins={pins} selectedId={selected?.id ?? null} onSelect={(id) => open(id)} mode={mode} overlays={overlays} floor={floor} onFloor={setFloor} wide={wide} onWide={setWide}
              questZones={questZones} onQuest={(id) => go({ view: 'quests', map: mapSlug(map), task: id })} />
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

          {overlays.quests && mapQuests.length ? (
            <section className="card pad">
              <div className="sectionhead"><h3 className="h2">Trader quests on {map}</h3><span className="count">{mapQuests.length}</span></div>
              <p className="small muted">Quests {squadList.length > 1 ? 'someone in the squad' : 'you'} can do now on {map}, active first, then by XP. {questZones.length ? 'Q markers show their objective zones.' : ''}</p>
              <div className="rows">
                {mapQuests.slice(0, 12).map((t) => (
                  <a key={t.id} className="keyrow qrow" href={`#/quests/${mapSlug(map)}/${t.id}`}>
                    <div className="t">{t.name} <span className="small muted">· {taskData?.traders[t.trader]?.name} · {t.xp.toLocaleString()} XP</span>{avail!.get(t.id)!.some((x) => x.active) ? <> <Chip kind="prog">Active</Chip></> : null}</div>
                    {squadList.length > 1 ? <div className="s">{whoText(t.id)}</div> : null}
                  </a>
                ))}
              </div>
              {mapQuests.length > 12 ? <a className="btn wide" href={`#/quests/${mapSlug(map)}`}>All {mapQuests.length} on the Quests tab</a> : null}
            </section>
          ) : null}

          {overlays.keys && keyRows.length ? (
            <section className="card pad">
              <div className="sectionhead"><h3 className="h2">Keys on {map}</h3><span className="count">{keyRows.length}</span></div>
              <div className="rows">
                {keyRows.map((k) => (
                  <div key={k.key} className={`keyrow${k.quests.length || storyKeys.has(k.key.toLowerCase()) ? ' useful' : ''}`}>
                    <div className="t">{k.key}{storyKeys.has(k.key.toLowerCase()) ? <> <Chip kind="avail">Story step</Chip></> : null}</div>
                    <div className="s">{[k.doors ? `${k.doors} door${k.doors === 1 ? '' : 's'}` : null, k.trunks ? `${k.trunks} trunk${k.trunks === 1 ? '' : 's'}` : null].filter(Boolean).join(', ')}{k.quests.length ? ` · Quests: ${k.quests.join(', ')}` : ''}</div>
                  </div>
                ))}
              </div>
              <p className="small muted">Locks and keys from tarkov.dev. Hover a ⚿ on the map to see its key.</p>
            </section>
          ) : null}

          <RaidTimers mode={mode} />

          <section className="card pad">
            <div className="sectionhead"><h3 className="h2">Bosses on {map}</h3>
              <span className="status small" role="radiogroup" aria-label="Game mode">
                <button type="button" role="radio" aria-checked={mode === 'regular'} className={mode === 'regular' ? 'on' : ''} onClick={() => setMode('regular')}>PvP</button>
                <button type="button" role="radio" aria-checked={mode === 'pve'} className={mode === 'pve' ? 'on' : ''} onClick={() => setMode('pve')}>PvE</button>
              </span>
            </div>
            {bosses.length === 0 ? <p className="small muted">No boss spawns listed for {map} in {mode === 'pve' ? 'PvE' : 'PvP'}.</p> : null}
            {bosses.map((b) => (
              <div key={b.name} className="bossrow">
                <span className={`bosschance${b.hi >= 0.5 ? ' high' : ''}`}>{b.lo === b.hi ? `${Math.round(b.hi * 100)}%` : `${Math.round(b.lo * 100)}–${Math.round(b.hi * 100)}%`}</span>
                <div style={{ minWidth: 0 }}>
                  <div className="t">{b.name}{b.groups > 1 ? <span className="small muted"> · {b.groups} spawn groups</span> : null}{b.maxEscorts ? <span className="small muted"> · up to {b.maxEscorts} guards</span> : null}</div>
                  <div className="s">{b.locations.length ? b.locations.slice(0, 6).join(' · ') + (b.locations.length > 6 ? ` +${b.locations.length - 6}` : '') : 'Location not listed'}{b.triggers.length ? ` · trigger: ${b.triggers.join(', ')}` : ''}</div>
                </div>
              </div>
            ))}
            <p className="small muted">Spawn chances from tarkov.dev (the data eftboss.com shows), as of {intelBuiltAt}. They change with patches and events.</p>
          </section>

          <section className="card pad">
            <div className="sectionhead"><h3 className="h2">Events on {map}</h3></div>
            {events.map((e) => (
              <div key={e.name} className={`eventrow${e.live ? ' live' : ''}`}>
                <div className="t">{e.name}</div>
                <div className="s">{e.text}</div>
              </div>
            ))}
            {!liveHere.length ? (
              <p className="small">{currentEvents.length ? `No live event touches ${map}. Live now: ${currentEvents.map((e) => e.name).join(', ')}.` : 'No event is live now.'}
                {lastEvent ? <span className="muted"> Last event: {lastEvent.name} ({lastEvent.date}).</span> : null}</p>
            ) : null}
            <p className="small muted">Live events from the <a href={eventsSource} target="_blank" rel="noreferrer">wiki Events page</a> (CC BY-NC-SA), checked {eventsBuiltAt}. Bosses and map versions from tarkov.dev ({mode === 'pve' ? 'PvE' : 'PvP'}).</p>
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
