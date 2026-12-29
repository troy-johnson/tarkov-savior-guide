import { useEffect, useMemo, useState } from 'react';
import { stepField, stepMaps } from '../data/fieldData';
import { bringList } from '../lib/bring';
import { readSetting, writeSetting } from '../lib/browserStorage';
import { Fold } from '../components/Fold';
import { MapView, type PinItem } from '../components/MapView';
import { BringList, KeysCard, LayerToggles, LootTypes, StepRow } from '../components/RaidParts';
import { GameImage } from '../components/GameImage';
import { useImageData } from '../hooks/useGameImages';
import { wikiThumb } from '../lib/gameImages';
import { RoutePanel, routeOnMap } from '../components/RoutePanel';
import { routeStops, useRaidRoute } from '../hooks/useRaidRoute';
import { useSeasonExtracts } from '../hooks/useSeasonExtracts';
import { SeasonExtractsCard, SeasonRulesBanner } from '../components/SeasonExtractsCard';
import { mapIntel, type GameMode } from '../data/mapIntel';
import { RaidClocks } from '../components/RaidTimers';
import { useMapChipTip } from '../components/MapChipTip';
import { BossRow, useMapIntelRows } from '../components/IntelCards';
import { activeBosses, liveEventRow } from '../lib/intel';
import { keysOnMap, useMapLoot } from '../data/mapLoot';
import { StepDetail, type StepActions } from '../components/StepDetail';
import { Checkbox, Chip, SquadTicks, Toggle, stepCheckState } from '../components/ui';
import { useOverlays } from '../hooks/useOverlays';
import { useMapDocs } from '../data/battlepass';
import { DocsCard, type DocsSquad } from '../components/Documents';
import { raidForMap, useRaidRoster, type ProgressByPlayer } from '../hooks/useRaid';
import { rankRaids } from '../lib/raidPicks';
import { packedKey } from '../lib/packed';
import { numbersFor, pinNumbers } from '../lib/pinNumbers';
import { RaidHistory, type useRaidHistory } from '../components/RaidHistory';
import { TopBlockersLine } from '../components/QuestBlockers';
import { playerLevels, taskKey, type TaskStatus } from '../lib/traderTasks';
import type { Route } from '../hooks/useRoute';
import { RAID_MAPS, mapFromSlug, mapSlug, mapsForLabel } from '../lib/maps';
import type { StepView, StoryQuestView } from '../types';
import type { Player } from '../lib/squad';
import { useFollowRaid, type LivePlayer } from '../hooks/useLiveRaid';
import { FollowToggle, LiveChips } from '../components/LiveRaid';

type Props = {
  storyQuests: StoryQuestView[];
  allSteps: StepView[];
  history: ReturnType<typeof useRaidHistory>;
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
  // BattlePass documents: only in Seasonal mode (null otherwise).
  docs: DocsSquad | null;
  // Seasonal mode: Season 2 rules banner and extract reports.
  seasonal?: boolean;
  fleaLocked: boolean;
  // Squad players' live raid state from the Exfil tray app (null in solo mode), and whether the app's dialog is open.
  live?: LivePlayer[] | null;
  dialogOpen?: boolean;
};

const pending = (s: StepView) => s.is_required && s.isApplicable && !s.isComplete;

// The rail shows one group of cards at a time.
type RailTab = 'todo' | 'prepare' | 'intel';
const TAB_KEY = 'tarkov-savior-guide-rail-tab';
const readTab = (): RailTab => { const t = readSetting(TAB_KEY); return t === 'prepare' || t === 'intel' ? t : 'todo'; };

export function PlannerView({ storyQuests, allSteps, history, mapSlugParam, stepParam, go, actions, runId, players, me, progressByPlayer, dataMode: mode, docs, seasonal = false, fleaLocked, live = null, dialogOpen = false }: Props) {
  const summaries = useMemo(() =>
    RAID_MAPS.map((map) => {
      const here = allSteps.filter((s) => pending(s) && stepMaps(s).includes(map));
      return { map, available: here.filter((s) => s.isAvailable), locked: here.filter((s) => !s.isAvailable) };
    }).filter((s) => s.available.length + s.locked.length > 0)
      .sort((a, b) => b.available.length - a.available.length || b.locked.length - a.locked.length),
  [allSteps]);

  const [overlays, setOverlays] = useOverlays('tarkov-savior-guide-overlays');
  const roster = useRaidRoster(players, me, progressByPlayer, seasonal ? 'seasonal' : mode);
  const chips = rankRaids(RAID_MAPS.map(map => {
    const story = summaries.find(s => s.map === map);
    return { map, steps: story?.available ?? [], locked: story?.locked.length ?? 0,
      quests: roster.questsOn(map).map(q => roster.avail?.get(q.id) ?? []) };
  }), overlays);
  const best = chips[0]?.total ? chips[0].map : null;
  const map = (mapSlugParam && mapFromSlug(mapSlugParam)) || best || summaries[0]?.map || 'Woods';
  const selectedPick = chips.find(c => c.map === map);
  const summary = summaries.find((s) => s.map === map) ?? { map, available: [], locked: [] };
  const [showLocked, setShowLocked] = useState(false);
  const [showDone, setShowDone] = useState(false);
  const [tab, setTabState] = useState<RailTab>(readTab);
  const setTab = (t: RailTab) => { writeSetting(TAB_KEY, t); setTabState(t); };
  const [floor, setFloor] = useState<string | null>(null);
  const [wide, setWideState] = useState(() => readSetting('tarkov-savior-guide-map-wide') === '1');
  const setWide = (w: boolean) => { writeSetting('tarkov-savior-guide-map-wide', w ? '1' : '0'); setWideState(w); };
  const intel = mapIntel(map);
  const mapDocs = useMapDocs(Boolean(docs), map);
  const chipTip = useMapChipTip(seasonal);
  const imgData = useImageData();
  const raid = raidForMap(map, allSteps, roster, seasonal);
  const blockPlayers = useMemo(() => raid.squad.map((p) => ({
    id: p.id, name: p.name,
    statusOf: (id: string) => (progressByPlayer[p.id]?.[taskKey(id)]?.status ?? 'not_started') as TaskStatus,
    levels: playerLevels((key) => progressByPlayer[p.id]?.[key]),
  })), [raid.squad, progressByPlayer]);
  const loot = useMapLoot(overlays.keys || overlays.loot || tab === 'prepare', map);
  const storyKeys = useMemo(() => {
    const lines = bringList(allSteps.filter((s) => stepMaps(s).includes(map)), [], map);
    return new Set(lines.flatMap((l) => l.item.toLowerCase().split(' or ')));
  }, [allSteps, map]);
  const neededKeys = raid.bring.filter((l) => l.kind === 'key' && l.from.some((f) => f.src !== 'extract'));
  const keyRows = keysOnMap(loot, new Set(neededKeys.flatMap((l) => l.item.toLowerCase().split(' or '))), storyKeys);
  // Intel tab: only the bosses that can spawn now and the live events on this map. The Intel page has the rest.
  const { bosses, liveHere } = useMapIntelRows(map, mode);
  const active = activeBosses(bosses);

  useEffect(() => { setShowLocked(false); setShowDone(false); setFloor(null); }, [map]);

  const hasPin = (s: StepView) => (stepField(s.id).pins ?? []).some((p) => p.map === map);
  const availPinned = summary.available.filter(hasPin);
  const availUnpinned = summary.available.filter((s) => !hasPin(s));
  const [routeOpen, setRouteOpenState] = useState(() => readSetting('tarkov-savior-guide-planner-route') === '1');
  const setRouteOpen = (o: boolean) => { writeSetting('tarkov-savior-guide-planner-route', o ? '1' : '0'); setRouteOpenState(o); };
  const season = useSeasonExtracts(map, seasonal, players, me, progressByPlayer, actions.setNote);
  const stops = routeStops(map, overlays.steps ? availPinned : [], overlays.quests ? raid.activeQuests : []);
  const routeState = useRaidRoute(map, mode, stops, routeOpen, season);
  const todoCount = (overlays.steps ? raid.available.length : 0) + (overlays.quests ? raid.activeQuests.length : 0);
  // With the route open, step numbers follow the route order. If not, each step has one fixed number per map.
  const routed = routeOnMap(routeOpen ? routeState.plan : null);
  const numbers = routed.route ? routed.numbers : numbersFor(pinNumbers(allSteps, hasPin), availPinned);
  const doneHere = allSteps.filter((s) => s.is_required && s.isComplete && stepMaps(s).includes(map));
  const listed = [...availPinned, ...availUnpinned, ...(showLocked ? summary.locked : []), ...(showDone ? doneHere : [])];
  const pins: PinItem[] = listed.flatMap((step) => (stepField(step.id).pins ?? []).filter((p) => p.map === map).map((pin) => ({ step, pin, number: numbers.get(step.id) })));

  const offRaid = allSteps.filter((s) => s.isActive && mapsForLabel(s.map).length === 0);

  const selected = stepParam ? allSteps.find((s) => s.id === stepParam) ?? null : null;
  const selectedQuest = selected ? storyQuests.find((q) => q.id === selected.quest_id) : null;
  const open = (id: string | null) => go({ view: 'planner', map: mapSlug(map), step: id ?? undefined });
  // Follow my raid: switch to the map of my live raid, but not while a step sheet or dialog is open.
  const follow = useFollowRaid(live?.find((l) => l.isMe)?.live ?? null, map, Boolean(selected) || dialogOpen, (m) => go({ view: 'planner', map: mapSlug(m) }));

  useEffect(() => {
    if (!selected) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') open(null); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  return (
    <main className="page planner">
      <section className="pick">
        <h1 className="h2">Pick a raid</h1>
        <nav className="mapchips" aria-label="Maps">
          {chips.map((c) => (
            <a key={c.map} href={`#/planner/${mapSlug(c.map)}`} className={`mapchip${c.story + c.side ? '' : ' zero'}`} aria-current={c.map === map ? 'true' : undefined} {...chipTip.handlers(c.map)}
              aria-label={`${c.map}: ${c.story} story steps, ${c.side} active quests, ${c.shared} shared, ${c.locked} locked story steps`}>
              <GameImage src={wikiThumb(imgData?.maps[c.map], 360)} slot="chip" fallback="" whenOff={null} eager />
              {c.map === best ? <span className="best">★ Best raid</span> : null}
              <span className="n">{c.map}</span>
              <span className="split">{overlays.steps && <span className="story"><b>{c.story}</b> Story</span>}{overlays.quests && <span className="side"><b>{c.side}</b> Quests</span>}</span>
              {c.shared > 0 && <span className="c"><b>{c.shared}</b> shared</span>}
              {c.locked ? <span className="c">{c.locked} story locked</span> : null}
            </a>
          ))}
        </nav>
        {chipTip.card}
        <div className="maphead">
          <h2 className="h1">{map}</h2>
          <a className="btn primary go" href={`#/raid/${mapSlug(map)}`}>Start raid</a>
          {live ? <FollowToggle on={follow.on} onChange={follow.setOn} /> : null}
          <LiveChips live={live} />
          {live && selectedPick?.total ? <span className="small">{raid.squad.map(p => `${p.name}: ${selectedPick.counts.get(p.id) ?? 0}`).join(' · ')}</span> : null}
        </div>
        {seasonal ? <SeasonRulesBanner fleaLocked={fleaLocked} /> : null}
      </section>

      <div className={`planner-grid${wide ? ' wide' : ''}`}>
        <section className="planner-map">
          <div className="mapbox">
            <MapView map={map} pins={pins} selectedId={selected?.id ?? null} onSelect={(id) => open(id)} mode={mode} overlays={overlays} floor={floor} onFloor={setFloor} wide={wide} onWide={setWide}
              questZones={raid.zonesFor(raid.quests)} onQuest={(id) => go({ view: 'quests', map: mapSlug(map), task: id })} route={routed.route} season={season} docs={mapDocs} live={live} />
          </div>
          <div className="planner-layers card">
            <Fold title="Map layers and filters">
              <div className="overlaybar">
                <span className="label">Map and To do</span>
                <LayerToggles overlays={overlays} set={setOverlays} intel={intel} docs={mapDocs.length > 0} />
                <Toggle on={showLocked} label="Show locked" onChange={setShowLocked} />
                <Toggle on={showDone} label="Show done" onChange={setShowDone} />
              </div>
              <LootTypes loot={loot} overlays={overlays} set={setOverlays} />
            </Fold>
          </div>
          <div className="sectionhead planner-map__info">
            <span className="chip avail">{summary.available.length} step{summary.available.length === 1 ? '' : 's'} available · {availPinned.length} with pins</span>
            {!selectedPick?.total ? <span className="small muted">No objectives match your filters.</span>
              : !live ? <span className="small">Your objectives: {selectedPick.counts.get(me) ?? 0}</span> : null}
            <RaidClocks />
          </div>
          <p className="small muted">Map picks rank shared objectives first, then available story steps and active quests. Map filters affect the order.</p>
          {overlays.steps && availUnpinned.length ? <p className="small muted">{availUnpinned.length} of the {summary.available.length} available steps on {map} have no map pin. They are in the list with “no pin”.</p> : null}
          {live && <RaidHistory key={runId} history={history} live={live} mode={seasonal ? 'seasonal' : mode} />}
        </section>

        <aside className="planner-side">
          <div className="railtabs" role="tablist" aria-label="Raid information">
            {([['todo', 'To do', todoCount], ['prepare', 'Prepare', raid.bringCount], ['intel', 'Intel', active.length + liveHere.length]] as const).map(([k, label, n]) => (
              <button key={k} type="button" role="tab" aria-selected={tab === k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>
                {label}{n ? <span className="railtabs__n">{n}</span> : null}{k === 'intel' && liveHere.length ? <span className="railtabs__live">Live event</span> : null}
              </button>
            ))}
          </div>
          {tab === 'todo' ? (
            <>
          <section className="card pad" data-domain="maps">
            <div className="sectionhead">
              <button type="button" className="raidlist__fold routefold" aria-expanded={routeOpen} onClick={() => setRouteOpen(!routeOpen)}>Route: spawn to extract {routeOpen ? '▴' : '▾'}</button>
              {routeOpen && routeState.plan ? <span className="count">{routeState.plan.stops.length}</span> : null}
            </div>
            {routeOpen ? <RoutePanel r={routeState} map={map} onOpen={(st) => (st.kind === 'step' ? open(st.id) : go({ view: 'quests', map: mapSlug(map), task: st.id.split(':')[0] }))} /> : <p className="small muted">The order to do this raid's story steps and active trader quests, from a spawn to an extract. Opens on the map.</p>}
          </section>
          {!overlays.steps && !overlays.quests ? <p className="small muted">Turn on Story steps or Trader quests under Map layers and filters.</p> : null}
          {overlays.steps ? <section className="card pad strip" data-domain="story">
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
          </section> : null}
          {overlays.quests && raid.quests.length ? (
            <section className="card pad strip" data-domain="quest">
              <div className="sectionhead"><h3 className="h2">Trader quests on {map}</h3><span className="count">{raid.quests.length}</span></div>
              <p className="small muted">Quests {raid.squad.length > 1 ? 'someone in the squad' : 'you'} can do now on {map}, active first, then by XP.{overlays.quests ? ' Q markers show their objective zones.' : ''}{mode === 'pve' ? ' PvE quest list.' : ''}</p>
              {raid.taskData && tab === 'todo' ? <TopBlockersLine data={raid.taskData} players={blockPlayers} map={map} /> : null}
              <div className="rows">
                {raid.quests.slice(0, 8).map((t) => (
                  <a key={t.id} className="keyrow qrow" href={`#/quests/${mapSlug(map)}/${t.id}`}>
                    <div className="t">{t.name} <span className="small muted">· {raid.traderName(t.trader)} · {t.xp.toLocaleString()} XP</span>{raid.isActive(t) ? <> <Chip kind="prog">Active</Chip></> : null}</div>
                    {raid.squad.length > 1 ? <div className="s">{raid.who(t.id)}</div> : null}
                  </a>
                ))}
              </div>
              {raid.quests.length > 8 ? <a className="btn wide" href={`#/quests/${mapSlug(map)}`}>View all {raid.quests.length} in Quests</a> : null}
            </section>
          ) : null}
          {docs ? <DocsCard map={map} docs={mapDocs} squad={docs} on={overlays.docs} /> : null}
            </>
          ) : null}
          {tab === 'prepare' ? (
            <>
          <section className="card pad strip" data-domain="gear">
            <div className="sectionhead"><h3 className="h2">Bring</h3><span className="count">{raid.bringCount}</span></div>
            <p className="small muted">Keys and special equipment for the story steps, active trader quests, and extracts on {map}.</p>
            <BringList lines={raid.bring} packKey={packedKey(runId, map, seasonal ? 'seasonal' : mode, me)} map={map} needs={raid.extractNeeds} season={season} />
          </section>
          {season ? (
            <section className="card pad strip" data-domain="season">
              <div className="sectionhead"><h3 className="h2">Season 2 extracts on {map}</h3></div>
              <SeasonExtractsCard map={map} season={season} />
            </section>
          ) : null}
          {keyRows.length ? <KeysCard rows={keyRows} map={map} /> : null}
          <section className="card pad strip" data-domain="story">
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
          <section className="card pad strip" data-domain="intel">
            <div className="sectionhead"><h3 className="h2">Live events on {map}</h3><span className="count">{liveHere.length}</span></div>
            {liveHere.length ? liveHere.map((e) => { const row = liveEventRow(e); return (
              <div key={e.name} className="eventrow live"><div className="t">{e.name}</div><div className="s">{row.text}</div></div>
            ); }) : <p className="small muted">No live event touches {map}.</p>}
            <div className="sectionhead sub"><h3 className="h2">Bosses that can spawn</h3><span className="count">{active.length}</span></div>
            {active.length ? active.map((b) => <BossRow key={b.name} b={b} full={false} />) : <p className="small muted">No boss spawns on {map} in {mode === 'pve' ? 'PvE' : 'PvP'}.</p>}
            <a className="btn wide" href="#/intel">All bosses by map, game events, and restocks</a>
          </section>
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
              <a className="btn" href={`#/journal/${selected.quest_id}/${selected.id}`}>Open in Story</a>
              <button type="button" className="btn icon dark-fill" onClick={() => open(null)} aria-label="Close">✕</button>
            </div>
            <StepDetail step={selected} questSteps={selectedQuest.steps} allSteps={allSteps} actions={actions} />
          </aside>
        </div>
      ) : null}
    </main>
  );
}
