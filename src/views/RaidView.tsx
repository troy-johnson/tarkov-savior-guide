import { useEffect, useRef, useState, type MouseEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { MapLegend, MapView, type PinItem } from '../components/MapView';
import { DontSell, LootPanel } from '../components/DontSell';
import { RaidReview } from '../components/RaidReview';
import { TimerReminder } from '../components/HideoutTimers';
import { TIMER_KEY } from '../lib/hideoutTimers';
import { BringList, LayerToggles, LootTypes, StepRow } from '../components/RaidParts';
import { RoutePanel, routeOnMap } from '../components/RoutePanel';
import { StepDetail, type StepActions } from '../components/StepDetail';
import { Checkbox, Chip } from '../components/ui';
import { stepField } from '../data/fieldData';
import { mapIntel, type GameMode } from '../data/mapIntel';
import { useMapLoot } from '../data/mapLoot';
import { useOverlays } from '../hooks/useOverlays';
import { useMapDocs } from '../data/battlepass';
import { DocTypes, DocsChip, DocsCounter, SEASON_NOTE, type DocsSquad } from '../components/Documents';
import { usePopOut } from '../hooks/usePopOut';
import { useRaid, type ProgressByPlayer } from '../hooks/useRaid';
import { routeStops, useRaidRoute } from '../hooks/useRaidRoute';
import { useSeasonExtracts } from '../hooks/useSeasonExtracts';
import { SeasonExtractsCard } from '../components/SeasonExtractsCard';
import type { Route } from '../hooks/useRoute';
import { useWakeLock } from '../hooks/useWakeLock';
import { questKeys } from '../lib/bring';
import { packedKey } from '../lib/packed';
import { numbersFor, pinNumbers } from '../lib/pinNumbers';
import { RAID_MAPS, mapFromSlug, mapSlug } from '../lib/maps';
import type { Player } from '../lib/squad';
import { taskKey, type TaskStatus, type TraderTask } from '../lib/traderTasks';
import type { StepView, StoryQuestView } from '../types';
import { useFollowRaid, type LivePlayer } from '../hooks/useLiveRaid';
import { FollowToggle, LiveChips } from '../components/LiveRaid';
import { GameArtCredit, GameImage } from '../components/GameImage';
import { useImageData } from '../hooks/useGameImages';
import { taskImage } from '../lib/gameImages';

// Phones start without boss markers, because they cover the objectives on a small map. A saved choice wins.
const PHONE = '(max-width: 820px)';

type Props = {
  storyQuests: StoryQuestView[];
  allSteps: StepView[];
  mapSlugParam: string;
  stepParam?: string;
  go: (r: Route) => void;
  actions: StepActions;
  runId: string;
  players: Player[];
  me: string;
  progressByPlayer: ProgressByPlayer;
  dataMode: GameMode;
  // Seasonal mode: Season 2 extract reports.
  seasonal?: boolean;
  setTaskStatus: (taskId: string, status: TaskStatus, playerId?: string) => void;
  reviewRaid: (ids: string[]) => void;
  reviewMode: string;
  // Whose progress the review saves, and in which game mode: "Name · Seasonal".
  savingTo: string;
  // Sync state, and the app's confirm dialog: both must show inside the pop-out window too.
  syncNote: ReactNode;
  dialog: ReactNode;
  // BattlePass documents: only in Seasonal mode (null otherwise).
  docs: DocsSquad | null;
  // Squad players' live raid state from the Exfil tray app (null in solo mode).
  live?: LivePlayer[] | null;
};

// The screen to use while you play: one map and one list, on a second monitor, a phone, or an always-on-top window.
export function RaidView({ storyQuests, allSteps, mapSlugParam, stepParam, go, actions, runId, players, me, progressByPlayer, dataMode, seasonal = false, setTaskStatus, syncNote, dialog, docs, live = null, reviewRaid, reviewMode, savingTo }: Props) {
  const [review, setReview] = useState(false);
  const map = mapFromSlug(mapSlugParam) ?? 'Woods';
  const raid = useRaid(map, allSteps, players, me, progressByPlayer, dataMode, seasonal);
  // The pop-out window is small: it starts with your objectives only, and keeps its own layer choices.
  const popOut = usePopOut();
  const full = useOverlays('tarkov-savior-guide-raid-overlays', { extracts: true, ...(window.matchMedia(PHONE).matches ? { bosses: false } : {}) });
  const small = useOverlays('tarkov-savior-guide-popout-overlays', { callouts: false, bosses: false, buildings: false, docs: false });
  const [overlays, setOverlays] = popOut.container ? small : full;
  const [layersOpen, setLayersOpen] = useState(false);
  const [lootOpen, setLootOpen] = useState(false);
  const lootButton = useRef<HTMLButtonElement>(null);
  const [bringOpen, setBringOpen] = useState(false);
  const [docsOpen, setDocsOpen] = useState(false);
  const [s2Open, setS2Open] = useState(false);
  const [routeOpen, setRouteOpenState] = useState(() => window.localStorage.getItem('tarkov-savior-guide-raid-route') === '1');
  const setRouteOpen = (o: boolean) => { window.localStorage.setItem('tarkov-savior-guide-raid-route', o ? '1' : '0'); setRouteOpenState(o); };
  const [showUntaken, setShowUntaken] = useState(false);
  // Chips under "Quests / Story": show trader quests, story steps, or both (list and map). Saved in this browser.
  const [listShow, setListShowState] = useState<{ quest: boolean; story: boolean }>(() => {
    try { return { quest: true, story: true, ...JSON.parse(window.localStorage.getItem('tarkov-savior-guide-raid-show') ?? '{}') }; } catch { return { quest: true, story: true }; }
  });
  const setListShow = (k: 'quest' | 'story', on: boolean) => setListShowState((v) => { const n = { ...v, [k]: on }; window.localStorage.setItem('tarkov-savior-guide-raid-show', JSON.stringify(n)); return n; });
  const [openQuest, setOpenQuest] = useState<string | null>(null);
  // A quest opened from the map or the route: bring its row into view. A second tap on the same marker scrolls again.
  // The refs also work in the pop-out window, which is a separate document.
  const questRows = useRef(new Map<string, HTMLDivElement>());
  const [reveal, setReveal] = useState<{ id: string } | null>(null);
  useEffect(() => { if (reveal) questRows.current.get(reveal.id)?.scrollIntoView({ block: 'start' }); }, [reveal]);
  const showQuest = (id: string) => { setOpenQuest(id); setReveal({ id }); };
  const imgData = useImageData();
  const [floor, setFloor] = useState<string | null>(null);
  // Rows ticked on this screen stay in the list, so a wrong tick is easy to undo.
  const [ticked, setTicked] = useState<Set<string>>(new Set());
  const keep = (id: string) => setTicked((t) => new Set(t).add(id));
  useWakeLock();
  useEffect(() => { setFloor(null); setTicked(new Set()); setOpenQuest(null); setShowUntaken(false); }, [map]);

  const intel = mapIntel(map);
  const mapDocs = useMapDocs(Boolean(docs), map);
  const loot = useMapLoot(overlays.loot || overlays.keys, map);
  const availIds = new Set(raid.available.map((s) => s.id));
  // Steps that only the squadmate still needs go last. A step ticked just now keeps its place.
  const onlyOthers = (s: StepView) => s.me.isComplete && !ticked.has(s.id);
  const steps = allSteps.filter((s) => availIds.has(s.id) || ticked.has(s.id))
    .sort((a, b) => Number(onlyOthers(a)) - Number(onlyOthers(b)) || Number(raid.hasPin(b)) - Number(raid.hasPin(a)));
  // With the route open, step numbers follow the route order. If not, each step has one fixed number per map.
  const season = useSeasonExtracts(map, seasonal, players, me, progressByPlayer, actions.setNote);
  const routeSteps = listShow.story && overlays.steps ? steps.filter((s) => raid.hasPin(s) && !s.isComplete) : [];
  const routeQuests = listShow.quest && overlays.quests ? raid.activeQuests : [];
  const routeState = useRaidRoute(map, dataMode, routeStops(map, routeSteps, routeQuests), routeOpen, season);
  const routed = routeOnMap(routeOpen ? routeState.plan : null);
  const numbers = routed.route ? routed.numbers : numbersFor(pinNumbers(allSteps, raid.hasPin), steps);
  const pins: PinItem[] = (listShow.story ? steps : []).flatMap((step) => (stepField(step.id).pins ?? []).filter((p) => p.map === map).map((pin) => ({ step, pin, number: numbers.get(step.id) })));
  const raidActions: StepActions = { ...actions, setStatus: (step, status, playerId) => { keep(step.id); actions.setStatus(step, status, playerId); } };

  const statusOf = (taskId: string, playerId: string) => progressByPlayer[playerId]?.[taskKey(taskId)]?.status ?? 'not_started';
  const activeIds = new Set(raid.activeQuests.map((t) => t.id));
  const active = (raid.taskData?.tasks ?? []).filter((t) => activeIds.has(t.id) || ticked.has(t.id));
  const untaken = raid.quests.filter((t) => !activeIds.has(t.id) && !ticked.has(t.id));
  const tickQuest = (t: TraderTask, done: boolean, playerId: string) => { keep(t.id); setTaskStatus(t.id, done ? 'done' : 'in_progress', playerId); };

  const selected = stepParam ? allSteps.find((s) => s.id === stepParam) ?? null : null;
  const selectedChapter = selected ? storyQuests.find((q) => q.id === selected.quest_id) : null;
  const openStep = (id: string | null) => go({ view: 'raid', map: mapSlug(map), step: id ?? undefined });
  // Follow my raid: switch to the map of my live raid, but not while a step sheet or dialog is open.
  const follow = useFollowRaid(live?.find((l) => l.isMe)?.live ?? null, map, review || Boolean(selected) || Boolean(dialog), (m) => go({ view: 'raid', map: mapSlug(m) }));

  // In the pop-out window, "#/…" links must change the main page, not the small window.
  const onLinkClick = (e: MouseEvent) => {
    const a = (e.target as HTMLElement).closest?.('a[href^="#"]');
    if (a && popOut.container) { e.preventDefault(); window.location.hash = a.getAttribute('href')!; }
  };

  const questRow = (t: TraderTask, taken: boolean) => {
    const holders = raid.squad.filter((p) => ['in_progress', 'done'].includes(statusOf(t.id, p.id)));
    const mine = statusOf(t.id, me);
    const iHold = holders.some((p) => p.id === me);
    const open = openQuest === t.id;
    const keys = questKeys(t, map);
    const objectives = t.objectives.filter((o) => (o.maps?.length ? o.maps.includes(map) : true));
    return (
      <div key={t.id} ref={(el) => { if (el) questRows.current.set(t.id, el); else questRows.current.delete(t.id); }} className={`row qraid${open ? ' selected' : ''}${taken && holders.length && holders.every((p) => statusOf(t.id, p.id) === 'done') ? ' done' : ''}`}>
        {taken ? <Checkbox state={mine === 'done' ? 'done' : iHold ? 'empty' : 'na'} disabled={!iHold} label={iHold ? `Mark quest done: ${t.name}` : `You do not have this quest: ${t.name}`} onChange={(c) => tickQuest(t, c, me)} /> : null}
        <span className={`qmark${iHold ? ' mine' : ''}`} aria-hidden="true">Q</span>
        <GameImage src={taskImage(t.id, imgData)} slot="raid" whenOff={null} />
        <div className="row__main">
          <button type="button" className="row__open" aria-expanded={open} onClick={() => setOpenQuest(open ? null : t.id)}>
            <span className="t">{t.name}</span>
            <span className="s">{raid.traderName(t.trader)} {open ? '▴' : '▾'}</span>
            {keys.length ? <span className="needkey">⚿ {keys.join(', ')}</span> : null}
          </button>
          {open ? <ul className="objs">{objectives.map((o, i) => <li key={i}>{o.optional ? '(Optional) ' : ''}{o.text}{o.count && o.count > 1 ? <span className="muted"> · ×{o.count}</span> : null}</li>)}</ul> : null}
          {taken && raid.squad.length > 1 ? (
            <span className="squadticks" aria-label="Squad progress">
              {holders.map((p) => {
                const done = statusOf(t.id, p.id) === 'done';
                return (
                  <button key={p.id} type="button" className={`sq ${done ? 'done' : 'avail'}${p.id === me ? ' me' : ''}`} aria-label={`${p.name}: ${done ? 'done' : 'active'}`} title={`${p.name}: ${done ? 'done' : 'active'}. Click to ${done ? 'untick' : 'tick'}.`}
                    onClick={() => tickQuest(t, !done, p.id)}><span className="sq__i">{p.name.slice(0, 1).toUpperCase()}</span>{done ? '✓' : ''}</button>
                );
              })}
            </span>
          ) : null}
          {!taken ? <button type="button" className="linkish small" onClick={() => setTaskStatus(t.id, 'in_progress', me)}>I have this quest</button> : null}
        </div>
      </div>
    );
  };

  const screen = (
    <main className="raid" onClickCapture={onLinkClick}>
      <header className="raidbar">
        <select className="raidbar__map" aria-label="Map" value={map} onChange={(e) => go({ view: 'raid', map: mapSlug(e.target.value) })}>
          {RAID_MAPS.map((m) => <option key={m} value={m}>{m}</option>)}
        </select>
        <span className="raidbar__sync">{syncNote}</span>
        <LiveChips live={live} dark />
        <span className="spacer" />
        {live ? <FollowToggle on={follow.on} onChange={follow.setOn} dark /> : null}
        <button type="button" className="btn dark" aria-expanded={layersOpen} onClick={() => setLayersOpen((o) => !o)}>Layers</button>
        <button ref={lootButton} type="button" className="btn dark" aria-expanded={lootOpen} title="Check if the squad needs an item" onClick={() => setLootOpen((o) => !o)}>Loot</button>
        {popOut.supported ? (
          <button type="button" className="btn dark" title="Open in a small window that stays on top of other windows" onClick={() => (popOut.container ? popOut.close() : void popOut.open().catch(() => undefined))}>{popOut.container ? 'Dock' : 'Pop out'}</button>
        ) : null}
        <button type="button" className="btn dark" onClick={() => setReview(true)}>Review raid</button>
        <button type="button" className="btn dark" onClick={() => go({ view: 'planner', map: mapSlug(map) })}>Exit raid</button>
      </header>
      {review && <RaidReview key={JSON.stringify([runId, me, map, reviewMode])} map={map} savingTo={savingTo}
        story={raid.available.filter(s => s.me.isAvailable)} allSteps={allSteps}
        quests={raid.activeQuests.filter(t => statusOf(t.id, me) === 'in_progress')}
        close={() => setReview(false)} save={ids => {
          reviewRaid(ids);
          setReview(false);
          go({ view: 'planner', map: mapSlug(map) });
        }} />}
      {layersOpen ? (
        <section className="raidlayers" aria-label="Map layers">
          <div className="overlaybar"><LayerToggles overlays={overlays} set={setOverlays} intel={intel} all docs={mapDocs.length > 0} /></div>
          {mapDocs.length ? <p className="small muted raidlayers__note">{SEASON_NOTE}</p> : null}
          <LootTypes loot={loot} overlays={overlays} set={setOverlays} />
          <MapLegend overlays={overlays} hasFloors={Boolean(intel?.layers.length)} intel={intel} seasonal={seasonal} docs={mapDocs} />
        </section>
      ) : null}
      <div className="raidbody">
        {lootOpen ? <LootPanel players={players} me={me} progressByPlayer={progressByPlayer} dataMode={dataMode} onClose={() => { setLootOpen(false); lootButton.current?.focus(); }} /> : null}
        <div className="raidmap">
          <MapView map={map} pins={pins} selectedId={selected?.id ?? null} onSelect={openStep} mode={dataMode} overlays={overlays} floor={floor} onFloor={setFloor}
            questZones={listShow.quest ? raid.zonesFor(showUntaken ? [...active, ...untaken] : active) : []} onQuest={(id) => { showQuest(id); if (!activeIds.has(id)) setShowUntaken(true); }} route={routed.route} season={season} docs={mapDocs} live={live} />
        </div>
        <aside className="raidlist" aria-label="Quests and story steps">
          <TimerReminder note={progressByPlayer[me]?.[TIMER_KEY]?.current_note} />
          {raid.bringCount ? (
            <section>
              <button type="button" className="raidlist__fold" aria-expanded={bringOpen} onClick={() => setBringOpen((o) => !o)}>Bring <Chip>{raid.bringCount}</Chip> {bringOpen ? '▴' : '▾'}</button>
              {bringOpen ? <BringList lines={raid.bring} packKey={packedKey(runId, map, seasonal ? 'seasonal' : dataMode, me)} map={map} needs={raid.extractNeeds} season={season} /> : null}
            </section>
          ) : null}
          {season ? (
            <section>
              <button type="button" className="raidlist__fold" aria-expanded={s2Open} onClick={() => setS2Open((o) => !o)}>Season 2 extracts {s2Open ? '▴' : '▾'}</button>
              {s2Open ? <SeasonExtractsCard map={map} season={season} /> : null}
            </section>
          ) : null}
          {docs ? (
            <section>
              <button type="button" className="raidlist__fold" aria-expanded={docsOpen} onClick={() => setDocsOpen((o) => !o)}>Documents today <DocsChip squad={docs} /> {docsOpen ? '▴' : '▾'}</button>
              {docsOpen ? (
                <div className="raiddocs">
                  <DocTypes map={map} docs={mapDocs} />
                  <p className="small muted">{SEASON_NOTE}</p>
                  <DocsCounter squad={docs} />
                </div>
              ) : null}
            </section>
          ) : null}
          <section>
            <button type="button" className="raidlist__fold" aria-expanded={routeOpen} onClick={() => setRouteOpen(!routeOpen)}>Route: spawn to extract {routeState.plan ? <Chip>{routeState.plan.stops.length} stop{routeState.plan.stops.length === 1 ? '' : 's'}</Chip> : null} {routeOpen ? '▴' : '▾'}</button>
            {routeOpen ? <RoutePanel r={routeState} map={map} onOpen={(st) => (st.kind === 'step' ? openStep(st.id) : showQuest(st.id.split(':')[0]))} /> : null}
          </section>
          <h2 className="h2">Quests / Story <span className="count">{(listShow.quest ? active.length : 0) + (listShow.story ? steps.length : 0)}</span>{dataMode === 'pve' ? <span className="small muted modenote"> · PvE quest list</span> : null}</h2>
          <div className="bringfilter" role="group" aria-label="Show in the list and on the map">
            {([['quest', 'Quests', active.length], ['story', 'Story', steps.length]] as const).map(([k, label, n]) => (
              <button key={k} type="button" className={`lootchip${listShow[k] ? ' on' : ''}`} aria-pressed={listShow[k]} onClick={() => setListShow(k, !listShow[k])}>{label} <span className="muted">{n}</span></button>
            ))}
          </div>
          <div className="rows">
            {listShow.quest ? active.map((t) => questRow(t, true)) : null}
            {listShow.story ? steps.map((s) => <StepRow key={s.id} step={s} number={numbers.get(s.id)} pinned={raid.hasPin(s)} selected={s.id === selected?.id} actions={raidActions} onOpen={() => openStep(s.id)} showKeys compact />) : null}
            {!active.length && !steps.length ? <p className="muted">No story step or active trader quest on {map}.</p>
              : !listShow.quest && !listShow.story ? <p className="small muted">Turn on Quests or Story to see the list.</p> : null}
          </div>
          {untaken.length && listShow.quest ? (
            <section>
              <button type="button" className="raidlist__fold" aria-expanded={showUntaken} onClick={() => setShowUntaken((o) => !o)}>Trader quests not marked Active <Chip>{untaken.length}</Chip> {showUntaken ? '▴' : '▾'}</button>
              {showUntaken ? <div className="rows">{untaken.map((t) => questRow(t, false))}</div> : null}
            </section>
          ) : null}
          <DontSell players={players} me={me} progressByPlayer={progressByPlayer} dataMode={dataMode} />
          <GameArtCredit compact />
        </aside>
      </div>
      {selected && selectedChapter ? (
        <div className="sheet-backdrop" onClick={() => openStep(null)}>
          <aside className="sheet" role="dialog" aria-label={selected.title} onClick={(e) => e.stopPropagation()}>
            <div className="sheet__bar">
              <span className="label">{selected.quest.title}</span><span className="spacer" />
              <button type="button" className="btn icon dark-fill" onClick={() => openStep(null)} aria-label="Close">✕</button>
            </div>
            <StepDetail step={selected} questSteps={selectedChapter.steps} allSteps={allSteps} actions={raidActions} />
          </aside>
        </div>
      ) : null}
      {dialog}
    </main>
  );

  if (!popOut.container) return screen;
  return (
    <>
      {createPortal(screen, popOut.container)}
      <main className="page popped">
        <h1 className="h2">{map} is in the pop-out window</h1>
        <p>It stays on top of other windows while this tab stays open. Set the game to Borderless to see it over the game.</p>
        <button type="button" className="btn primary" onClick={popOut.close}>Bring it back here</button>
      </main>
    </>
  );
}
