import { useCallback, useMemo, useState } from 'react';
import { AppHeader } from './components/AppHeader';
import { useConfirm } from './components/ConfirmDialog';
import { SquadPanel, SyncDot } from './components/SquadPanel';
import type { StepActions } from './components/StepDetail';
import { criticalHeading, noteLevel, stepVerdict } from './components/ui';
import { TARGET_ENDING_KEY, endingLabel, parseEnding } from './lib/endings';
import { fieldData } from './data/fieldData';
import { questDataGamePatch, questDataVerifiedOn } from './data/tasks';
import { useProgress } from './hooks/useProgress';
import { useFuelCounter } from './hooks/useFuelCounter';
import type { FleaMarket } from './components/FleaCounter';
import { readSetting } from './lib/browserStorage';
import { fleaIsLocked, LEGACY_FLEA_KEY, newestFleaMark } from './lib/fuel';
import { useRoute } from './hooks/useRoute';
import type { StepStatus, StepView } from './types';
import { JoinView } from './views/JoinView';
import { JournalView } from './views/JournalView';
import { OverviewView } from './views/OverviewView';
import { PlannerView } from './views/PlannerView';
import { RaidView } from './views/RaidView';
import { QuestsView } from './views/QuestsView';
import { HideoutView } from './views/HideoutView';
import { TimerReminder } from './components/HideoutTimers';
import { TIMER_KEY } from './lib/hideoutTimers';
import { ItemsView } from './views/ItemsView';
import { GunsView } from './views/GunsView';
import { ProfitView } from './views/ProfitView';
import { CircleView } from './views/CircleView';
import { IntelView } from './views/IntelView';
import { SeasonView } from './views/SeasonView';
import { GoalsView } from './views/GoalsView';
import { achKey } from './lib/goals';
import { CHECKLIST_RAW_KEY, PERKS_RAW_KEY } from './lib/season2';
import { DOCS_RAW_KEY } from './lib/battlepass';
import type { DocsSquad } from './components/Documents';
import { HIDEOUT_KEY } from './lib/hideout';
import { LEVELS_KEY, parseLevels, taskKey } from './lib/traderTasks';
import { PLAY_MODE_KEY, isPlayMode, playModeLabel, rawKey } from './lib/playMode';
import { LIVE_RAID_KEY, parseLiveRaid } from './lib/liveRaid';
import { LOCATION_IDS } from './data/locationIds';
import type { LivePlayer } from './hooks/useLiveRaid';
import { useRaidHistory } from './components/RaidHistory';
import { TrayView } from './views/TrayView';
import { TRAY_DOWNLOAD } from './lib/trayRelease';
import { CreditsView } from './views/CreditsView';
import { GameArtCredit } from './components/GameImage';

function App() {
  const p = useProgress();
  const { allSteps, storyQuests, run, session, players, me, sync } = p;
  const { route, go } = useRoute();
  const [importMessage, setImportMessage] = useState<string | null>(null);
  const { ask, dialog } = useConfirm();

  const actions = useMemo<StepActions>(() => ({
    setStatus: (step: StepView, status: StepStatus, playerId?: string) => {
      const target = playerId ?? me;
      const mark = step.squad.find((m) => m.playerId === target);
      const who = step.squad.length > 1 && mark ? ` (${mark.name})` : '';
      // Ticking a step whose earlier steps are open offers to mark the whole chain done (catching up on a run).
      const earlier = status === 'done' && !mark?.isComplete ? p.openPrereqs(step.id, target) : [];
      if (earlier.length) {
        const critical = [step.id, ...earlier].filter((id) => noteLevel(allSteps.find((s) => s.id === id)?.notes ?? '') === 'critical').length;
        void ask({
          title: 'Mark earlier steps done too?',
          body: `${step.title}${who}\n\n${earlier.length} earlier step${earlier.length === 1 ? ' in this chain is' : 's in this chain are'} not done. If you finished this step in game, you finished ${earlier.length === 1 ? 'it' : 'them'} too.${critical ? `\n\n${critical} of these steps ${critical === 1 ? 'is a point' : 'are points'} of no return. Mark them only if you did them in game.` : ''}`,
          okLabel: `Mark ${earlier.length + 1} steps done`, cancelLabel: 'Only this step', danger: critical > 0,
        }).then((all) => { if (all) p.setStatusMany([step.id, ...earlier], 'done', target); else p.setStatus(step.id, status, target); });
        return;
      }
      // Ticking a point of no return asks once.
      if (status === 'done' && !mark?.isComplete && noteLevel(step.notes) === 'critical') {
        const verdict = stepVerdict(step);
        void ask({ title: criticalHeading(step.notes), body: `${step.title}${who}\n\n${verdict ? `${verdict.text}\n\n` : ''}${step.notes}\n\nDid you do this in game?`, okLabel: 'Yes, mark it done', cancelLabel: 'Not yet', danger: true })
          .then((ok) => { if (ok) p.setStatus(step.id, status, target); });
        return;
      }
      p.setStatus(step.id, status, target);
    },
    setSubstep: p.setSubstep,
    setNote: (stepId: string, note: string) => p.updateStep(stepId, { current_note: note }),
  }), [allSteps, ask, me, p]);

  const warnings = allSteps.filter((s) => s.me.isApplicable && !s.me.isComplete && noteLevel(s.notes) === 'critical');

  const onExport = useCallback(() => {
    const blob = new Blob([p.exportProgress()], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `tarkov-savior-progress-${run.id}.json`;
    link.click();
    URL.revokeObjectURL(url);
  }, [p, run.id]);

  const onImport = useCallback(async (file: File) => {
    const target = session ? `your progress (${run.id}) in the squad` : `run "${run.id}"`;
    const ok = await ask({ title: 'Import progress', body: `Replace all progress in ${target} with ${file.name}?`, okLabel: 'Import' });
    if (!ok) { setImportMessage('Import cancelled. Nothing changed.'); return; }
    try {
      const { loaded, loadedFlea, unknown } = p.importProgress(await file.text());
      setImportMessage(`Imported ${loaded} steps.${loadedFlea ? ' Imported the flea market setting.' : ''}${unknown.length ? ` Skipped ${unknown.length} unknown step IDs.` : ''}`);
    } catch (e) {
      setImportMessage(`Import failed: ${e instanceof Error ? e.message : 'unknown error'}`);
    }
  }, [ask, p, run.id, session]);

  // Each squad player's live raid state from the Exfil tray app (record "live-raid", no mode). Null in solo mode.
  const live = useMemo<LivePlayer[] | null>(() => (session ? players.map((pl) => ({
    id: pl.id, name: pl.name, isMe: pl.id === me, live: parseLiveRaid(p.rawProgress[pl.id]?.[LIVE_RAID_KEY], LOCATION_IDS),
  })) : null), [session, players, me, p.rawProgress]);
  const history = useRaidHistory(session?.squad, live);

  const squadPanel = (
    <SquadPanel session={session} players={players} me={me} sync={sync} live={live}
      describe={(id) => {
        const raw = p.rawProgress[id] ?? {};
        const m = raw[PLAY_MODE_KEY]?.current_note;
        const pm = isPlayMode(m) ? m : 'regular';
        const l = parseLevels(raw[rawKey(pm, LEVELS_KEY)]?.current_note);
        const target = endingLabel(parseEnding(raw[rawKey(pm, TARGET_ENDING_KEY)]?.current_note));
        return [isPlayMode(m) ? playModeLabel(m) : 'mode not shared yet', l.side, l.level ? `level ${l.level}` : null, `target ${target}`].filter(Boolean).join(' · ');
      }}
      onStart={async (name, upload) => { await p.startSquad(name, upload); }}
      onChooseMe={p.chooseMe}
      onLeave={async () => {
        if (await ask({ title: 'Leave squad', body: 'This browser stops syncing with the squad and goes back to its own local progress. The squad keeps its data; you can rejoin with the invite link.', okLabel: 'Leave' })) p.leaveSquad();
      }} />
  );

  // BattlePass documents layer and counter: Seasonal mode only. The counter is the Seasonal record "battlepass-docs".
  const docs: DocsSquad | null = p.mode === 'seasonal' ? {
    players, me, rawProgress: p.rawProgress,
    setCounter: (c, playerId) => p.updateRaw(DOCS_RAW_KEY, { current_note: c.count ? JSON.stringify(c) : '' }, playerId),
  } : null;

  // Seasonal mode uses PvP prices, but its flea market has its own rules.
  const seasonal = p.mode === 'seasonal';
  const myName = session ? players.find((pl) => pl.id === me)?.name : undefined;
  const savingTo = [myName, playModeLabel(p.mode)].filter(Boolean).join(' · ');

  const needsPick = session && !session.me && route.view !== 'join';
  const mark = seasonal ? newestFleaMark(players, p.rawProgress) : null;
  const locked = seasonal && fleaIsLocked(mark, readSetting(LEGACY_FLEA_KEY));
  const fuel = useFuelCounter(locked && !needsPick && (route.view === 'season' || route.view === 'items' || route.view === 'guns'));
  const flea: FleaMarket = {
    ...fuel, locked, setLocked: p.setFleaLocked,
    confirmedBy: mark?.player.id === me ? 'you' : mark?.player.name,
  };
  // The raid screen has its own one-line header, and shows the dialog itself (it can be in the pop-out window).
  const inRaid = route.view === 'raid' && !needsPick;
  const showMenu = !inRaid;

  return (
    <div className={`app${showMenu ? ' app--menu' : ''}`}>
      {showMenu ? <AppHeader route={needsPick && session ? { view: 'join', squad: session.squad } : route} warningsAhead={warnings.length} runId={run.id} onLoadRun={p.selectRun} onExport={onExport}
        onImport={(f) => void onImport(f)} importMessage={importMessage} squadPanel={squadPanel} sync={sync} isSquad={Boolean(session)}
        mode={p.mode} onMode={p.setMode} /> : null}
      {p.error ? <div className="crit savefail" role="alert">{p.error}</div> : null}
      {!needsPick && !inRaid && route.view !== 'hideout' && route.view !== 'join' &&
        <TimerReminder note={p.progressByPlayer[me]?.[TIMER_KEY]?.current_note} />}

      {route.view === 'join' || needsPick ? (
        <JoinView squad={route.view === 'join' ? route.squad : session!.squad} session={session} players={players} sync={sync}
          onOpen={p.openSquad} onChooseMe={p.chooseMe} onJoin={p.joinAs} onDone={() => go({ view: 'planner' })} />
      ) : null}
      {route.view === 'planner' && !needsPick ? (
        <PlannerView storyQuests={storyQuests} allSteps={allSteps} history={history} mapSlugParam={route.map} stepParam={route.step} go={go} actions={actions} runId={session ? session.squad : run.id}
          players={players} me={me} progressByPlayer={p.progressByPlayer} dataMode={p.mode === 'pve' ? 'pve' : 'regular'} seasonal={p.mode === 'seasonal'} docs={docs}
          live={live} dialogOpen={Boolean(dialog)} fleaLocked={locked} />
      ) : null}
      {route.view === 'raid' && !needsPick ? (
        <RaidView storyQuests={storyQuests} allSteps={allSteps} mapSlugParam={route.map} stepParam={route.step} go={go} actions={actions} runId={session ? session.squad : run.id}
          players={players} me={me} progressByPlayer={p.progressByPlayer} dataMode={p.mode === 'pve' ? 'pve' : 'regular'} seasonal={p.mode === 'seasonal'}
          setTaskStatus={(taskId, status, playerId) => p.setStatus(taskKey(taskId), status, playerId ?? me)}
          reviewRaid={(ids) => p.setStatusMany(ids, 'done')} reviewMode={p.mode} savingTo={savingTo}
          syncNote={<><SyncDot sync={sync} /> {savingTo}</>} dialog={dialog} docs={docs} live={live} />
      ) : null}
      {route.view === 'journal' && !needsPick ? (
        <JournalView storyQuests={storyQuests} allSteps={allSteps} chapterParam={route.chapter} stepParam={route.step} go={go} actions={actions}
          key={JSON.stringify([session?.squad, me, run.id, p.mode, p.myEnding])} finishChapter={p.finishChapter}
          ending={p.myEnding} onEnding={p.setTargetEnding} />
      ) : null}
      {route.view === 'quests' && !needsPick ? (
        <QuestsView players={players} me={me} progressByPlayer={p.progressByPlayer} mapSlugParam={route.map} taskParam={route.task} go={go}
          profile={p.run.id} mode={p.mode} importQuests={p.importQuests} connected={!session || p.sync === 'live'}
          setTaskStatus={(taskId, status, playerId) => p.setStatus(taskKey(taskId), status, playerId ?? me)}
          setTaskStatuses={(taskIds, status, playerId) => p.setStatusMany(taskIds.map(taskKey), status, playerId ?? me)}
          ask={ask}
          setLevels={(levels) => p.updateStep(LEVELS_KEY, { current_note: JSON.stringify(levels) })} />
      ) : null}
      {route.view === 'hideout' && !needsPick ? (
        <HideoutView players={players} me={me} progressByPlayer={p.progressByPlayer}
          mode={p.mode === 'pve' ? 'pve' : 'regular'} key={JSON.stringify([me, session?.squad, run.id, p.mode])}
          saveTimers={current_note => p.updateStep(TIMER_KEY, { current_note })}
          setHideout={(levels) => p.updateStep(HIDEOUT_KEY, { current_note: JSON.stringify(levels) })} />
      ) : null}
      {route.view === 'intel' && !needsPick ? <IntelView dataMode={p.mode === 'pve' ? 'pve' : 'regular'} /> : null}
      {route.view === 'season' && !needsPick ? (
        <SeasonView players={players} me={me} rawProgress={p.rawProgress} ask={ask} flea={flea}
          setPerks={(ids) => p.updateRaw(PERKS_RAW_KEY, { current_note: JSON.stringify(ids) })}
          seasonal={p.mode === 'seasonal'} onSeasonal={() => p.setMode('seasonal')}
          setChecklist={(ids) => p.updateRaw(CHECKLIST_RAW_KEY, { current_note: JSON.stringify(ids) })} />
      ) : null}
      {route.view === 'items' && !needsPick ? <ItemsView players={players} me={me} progressByPlayer={p.progressByPlayer} setNote={actions.setNote} dataMode={p.mode === 'pve' ? 'pve' : 'regular'} seasonal={seasonal} flea={flea} /> : null}
      {route.view === 'profit' && !needsPick ? <ProfitView players={players} me={me} progressByPlayer={p.progressByPlayer} dataMode={p.mode === 'pve' ? 'pve' : 'regular'} seasonal={seasonal} fleaLocked={locked} /> : null}
      {route.view === 'guns' && !needsPick ? <GunsView gunParam={route.gun} go={go} progress={p.progressByPlayer[me] ?? {}} mode={p.mode} flea={flea} /> : null}
      {route.view === 'circle' && !needsPick ? <CircleView players={players} me={me} progressByPlayer={p.progressByPlayer} dataMode={p.mode === 'pve' ? 'pve' : 'regular'} seasonal={seasonal} fleaLocked={locked} /> : null}
      {route.view === 'goals' && !needsPick ? <GoalsView tab={route.tab} players={players} me={me} progressByPlayer={p.progressByPlayer} dataMode={p.mode === 'pve' ? 'pve' : 'regular'}
        key={JSON.stringify([session?.squad, me, run.id, p.mode])} setCheck={p.setSubstep}
        modeLabel={`${playModeLabel(p.mode)} progress${p.mode === 'seasonal' ? ' (prestige list from PvP)' : ''}`} setTick={(id, done) => p.setStatus(achKey(id), done ? 'done' : 'not_started')} /> : null}
      {route.view === 'tray' && !needsPick ? <TrayView live={live} /> : null}
      {route.view === 'credits' && !needsPick ? <CreditsView /> : null}
      {route.view === 'overview' && !needsPick ? <OverviewView storyQuests={storyQuests} allSteps={allSteps} warnings={warnings}
        ending={p.myEnding} onEnding={p.setTargetEnding} players={players} me={me} targets={p.targets}
        mode={p.mode} progressByPlayer={p.progressByPlayer} section={route.section} /> : null}

      {inRaid ? null : dialog}
      {inRaid ? null : <footer className="credits small">
        <p><a href={TRAY_DOWNLOAD}>Download latest tray app (Windows ZIP)</a> · <a href="#/tray">Setup and safety</a></p>
        <GameArtCredit />
        <p>{Object.values(fieldData.attribution).join(' ')}</p>
        <p>Showing {playModeLabel(p.mode)} progress (kept separately per game mode). Quest data verified {questDataVerifiedOn} (patch {questDataGamePatch}). {session ? 'Squad progress is saved on Cloudflare and shared with everyone who has the invite link.' : 'Progress is saved in this browser only.'}</p>
      </footer>}
    </div>
  );
}

export default App;
