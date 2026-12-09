import { useEffect, useMemo, useState } from 'react';
import { stepField } from '../data/fieldData';
import { MapView, type PinItem } from '../components/MapView';
import { BringList, LayerToggles, LootTypes, StepRow } from '../components/RaidParts';
import { currentEvents, eventsBuiltAt, eventsForMap, eventsSource, recentEvents } from '../data/events';
import { intelBuiltAt, mapIntel, type GameMode } from '../data/mapIntel';
import { RaidTimers } from '../components/RaidTimers';
import { keysOnMap, useMapLoot } from '../data/mapLoot';
import { StepDetail, type StepActions } from '../components/StepDetail';
import { Checkbox, Chip, SquadTicks, Toggle, stepCheckState } from '../components/ui';
import { useOverlays } from '../hooks/useOverlays';
import { useRaid, type ProgressByPlayer } from '../hooks/useRaid';
import type { Route } from '../hooks/useRoute';
import { RAID_MAPS, mapFromSlug, mapSlug, mapsForLabel } from '../lib/maps';
import type { StepView, StoryQuestView } from '../types';
import type { Player } from '../lib/squad';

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
  progressByPlayer: ProgressByPlayer;
  // Data set for bosses and restocks: follows the header game mode (Seasonal uses PvP data).
  dataMode: GameMode;
};

const pending = (s: StepView) => s.is_required && s.isApplicable && !s.isComplete;

// The rail shows one group of cards at a time.
type RailTab = 'todo' | 'prepare' | 'intel';
const TAB_KEY = 'tarkov-savior-guide-rail-tab';
const readTab = (): RailTab => { const t = window.localStorage.getItem(TAB_KEY); return t === 'prepare' || t === 'intel' ? t : 'todo'; };

export function PlannerView({ storyQuests, allSteps, bestMap, mapSlugParam, stepParam, go, actions, runId, players, me, progressByPlayer, dataMode: mode }: Props) {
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
  const [tab, setTabState] = useState<RailTab>(readTab);
  const setTab = (t: RailTab) => { window.localStorage.setItem(TAB_KEY, t); setTabState(t); };
  const [floor, setFloor] = useState<string | null>(null);
  const [wide, setWideState] = useState(() => window.localStorage.getItem('tarkov-savior-guide-map-wide') === '1');
  const setWide = (w: boolean) => { window.localStorage.setItem('tarkov-savior-guide-map-wide', w ? '1' : '0'); setWideState(w); };
  const [overlays, setOverlays] = useOverlays('tarkov-savior-guide-overlays');
  const intel = mapIntel(map);
  const raid = useRaid(map, allSteps, players, me, progressByPlayer);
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
            <a className="btn primary" href={`#/raid/${mapSlug(map)}`}>Start raid</a>
            <span className="spacer" />
            <Toggle on={showLocked} label="Show locked" onChange={setShowLocked} />
            <Toggle on={showDone} label="Show done" onChange={setShowDone} />
          </div>
          <div className="overlaybar">
            <span className="label">On the map</span>
            <LayerToggles overlays={overlays} set={setOverlays} intel={intel} />
          </div>
          <LootTypes loot={loot} overlays={overlays} set={setOverlays} />
          <div className="mapbox">
            <MapView map={map} pins={pins} selectedId={selected?.id ?? null} onSelect={(id) => open(id)} mode={mode} overlays={overlays} floor={floor} onFloor={setFloor} wide={wide} onWide={setWide}
              questZones={raid.zonesFor(raid.quests)} onQuest={(id) => go({ view: 'quests', map: mapSlug(map), task: id })} />
          </div>
          {availUnpinned.length ? <p className="small muted">{availUnpinned.length} of the {summary.available.length} available steps on {map} have no map pin. They are in the list with “no pin”.</p> : null}
        </section>

        <aside className="planner-side">
          <div className="railtabs" role="tablist" aria-label="Raid information">
            {([['todo', 'To do', raid.available.length + raid.activeQuests.length], ['prepare', 'Prepare', raid.bring.length], ['intel', 'Intel', 0]] as const).map(([k, label, n]) => (
              <button key={k} type="button" role="tab" aria-selected={tab === k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>
                {label}{n ? <span className="railtabs__n">{n}</span> : null}{k === 'intel' && liveHere.length ? <span className="railtabs__live">Live event</span> : null}
              </button>
            ))}
          </div>
          {tab === 'todo' ? (
            <>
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
          {raid.quests.length ? (
            <section className="card pad">
              <div className="sectionhead"><h3 className="h2">Trader quests on {map}</h3><span className="count">{raid.quests.length}</span></div>
              <p className="small muted">Quests {raid.squad.length > 1 ? 'someone in the squad' : 'you'} can do now on {map}, active first, then by XP.{overlays.quests ? ' Q markers show their objective zones.' : ''}</p>
              <div className="rows">
                {raid.quests.slice(0, 8).map((t) => (
                  <a key={t.id} className="keyrow qrow" href={`#/quests/${mapSlug(map)}/${t.id}`}>
                    <div className="t">{t.name} <span className="small muted">· {raid.traderName(t.trader)} · {t.xp.toLocaleString()} XP</span>{raid.isActive(t) ? <> <Chip kind="prog">Active</Chip></> : null}</div>
                    {raid.squad.length > 1 ? <div className="s">{raid.who(t.id)}</div> : null}
                  </a>
                ))}
              </div>
              {raid.quests.length > 8 ? <a className="btn wide" href={`#/quests/${mapSlug(map)}`}>All {raid.quests.length} on the Quests tab</a> : null}
            </section>
          ) : null}
            </>
          ) : null}
          {tab === 'prepare' ? (
            <>
          <section className="card pad">
            <div className="sectionhead"><h3 className="h2">Bring</h3><span className="count">{raid.bring.length}</span></div>
            <p className="small muted">Keys and special equipment for the story steps and active trader quests on {map}.</p>
            <BringList lines={raid.bring} runId={runId} map={map} />
          </section>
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
            </>
          ) : null}
          {tab === 'intel' ? (
            <>
          <section className="card pad">
            <div className="sectionhead"><h3 className="h2">Bosses on {map}</h3>
              <span className="status small" role="radiogroup" aria-label="Game mode">
                <button type="button" role="radio" aria-checked className="on" disabled>{mode === 'pve' ? 'PvE' : 'PvP'} data</button>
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
          <RaidTimers mode={mode} />
            </>
          ) : null}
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
