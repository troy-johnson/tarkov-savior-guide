import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { seedQuestSteps, seedStoryQuests } from '../data/tasks';
import { evaluateSteps, linkedStepIds, openPrerequisites } from '../lib/dependencies';
import { connectSquad, createSquad, readSession, writeSession, type Connection, type Player, type ServerMessage, type Session } from '../lib/squad';
import { LEVELS_KEY, TASK_KEY, taskKey } from '../lib/traderTasks';
import type { Change } from '../lib/questHistory';
import { withGameIds } from '../lib/questIds';
import { PLAY_MODE_KEY, isPlayMode, modeView, rawKey, replaceMode, type PlayMode } from '../lib/playMode';
import { HIDEOUT_KEY } from '../lib/hideout';
import { TIMER_KEY } from '../lib/hideoutTimers';
import { CHECKLIST_KEY, PERKS_KEY } from '../lib/season2';
import { isExtractsRecordId } from '../lib/seasonExtracts';
import { FLEA_KEY, FLEA_RAW_KEY, fleaMarkTime, newestFleaMark } from '../lib/fleaMarket';
import { DOCS_KEY } from '../lib/battlepass';
import { ACH_KEY } from '../lib/goals';
import { WISH_KEY } from '../lib/wishlist';
import { LIVE_RAID_KEY } from '../lib/liveRaid';
import { TARGET_ENDING_KEY, notesFor, parseEnding } from '../lib/endings';
import type { Ending, QuestStepDefinition, SquadMark, StepProgressRecord, StepStatus, StepView, StoryQuestDefinition, StoryQuestView } from '../types';

// Two modes:
// - solo: progress for one player, saved in this browser's localStorage (per run profile).
// - squad: progress for every player in a squad, saved in a Cloudflare Durable Object and pushed live to every browser.
// The views merge all players: a step is "available" when any player can do it, and "complete" when every player has.

const STORAGE_KEY = 'tarkov-savior-guide-run';
const STORAGE_PROGRESS_PREFIX = 'tarkov-savior-guide-progress:';
const SQUAD_CACHE_PREFIX = 'tarkov-savior-guide-squad-cache:';
const MODE_KEY = 'tarkov-savior-guide-play-mode';
const DEFAULT_RUN_ID = 'shared-savior-run';
const SOLO_PLAYER = 'local';

export type SyncStatus = 'local' | 'connecting' | 'live' | 'offline' | 'not_found';
type ProgressMap = Record<string, StepProgressRecord>;

const createDefaultProgress = (runId: string, stepId: string): StepProgressRecord => ({
  run_id: runId, step_id: stepId, status: 'not_started', current_note: '', updated_at: new Date().toISOString(),
});
const hasContent = (row: StepProgressRecord) => row.status !== 'not_started' || row.current_note !== '' || Object.values(row.substeps ?? {}).some(Boolean);

const readLocalRunId = () => {
  try { return window.localStorage.getItem(STORAGE_KEY) ?? DEFAULT_RUN_ID; } catch { return DEFAULT_RUN_ID; }
};
const writeLocalRunId = (runId: string) => window.localStorage.setItem(STORAGE_KEY, runId);

function rowsToMap(rows: unknown, runId: string): ProgressMap {
  if (!Array.isArray(rows)) return {};
  return Object.fromEntries(rows.filter((r) => typeof r?.step_id === 'string').map((r) => [r.step_id, { ...r, run_id: runId }]));
}
function readLocalProgress(runId: string): ProgressMap {
  try {
    return rowsToMap(JSON.parse(window.localStorage.getItem(`${STORAGE_PROGRESS_PREFIX}${runId}`) ?? '[]'), runId);
  } catch {
    return {};
  }
}
function writeLocalProgress(runId: string, map: ProgressMap) {
  window.localStorage.setItem(`${STORAGE_PROGRESS_PREFIX}${runId}`, JSON.stringify(Object.values(map).filter(hasContent)));
}

const normalizeQuestStep = (step: QuestStepDefinition): QuestStepDefinition => ({
  ...step,
  time_gate: step.time_gate ?? '',
  required_items: Array.isArray(step.required_items) ? step.required_items.filter((i): i is string => typeof i === 'string') : [],
  items_to_obtain: Array.isArray(step.items_to_obtain) ? step.items_to_obtain.filter((i): i is string => typeof i === 'string') : [],
  notes: step.notes ?? '',
});

const quests: StoryQuestDefinition[] = seedStoryQuests;
const steps: QuestStepDefinition[] = seedQuestSteps.map(normalizeQuestStep);
const knownIds = new Set(steps.map((s) => s.id));
// Story step IDs, plus trader quest keys ("task-<id>") and the player's levels from the quest log.
const isKnownId = (id: string) => knownIds.has(id) || WISH_KEY.test(id) || TASK_KEY.test(id) || id === LEVELS_KEY || id === HIDEOUT_KEY || id === TIMER_KEY || id === PERKS_KEY || id === CHECKLIST_KEY || isExtractsRecordId(id) || id === DOCS_KEY || id === TARGET_ENDING_KEY || ACH_KEY.test(id) || id === LIVE_RAID_KEY;
const VALID_STATUSES = new Set<StepStatus>(['not_started', 'in_progress', 'blocked', 'done']);

// A player's target ending, from their records in the current mode (Savior when not set).
export const targetEndingOf = (progress: ProgressMap | undefined): Ending => parseEnding(progress?.[TARGET_ENDING_KEY]?.current_note);

// One player's view of every step, for that player's target ending.
function playerViews(progress: ProgressMap, runId: string, ending: Ending) {
  const progressFor = (id: string) => progress[id] ?? createDefaultProgress(runId, id);
  const states = evaluateSteps(steps, (id) => progressFor(id).status === 'done', ending);
  return new Map(steps.map((step) => {
    const st = states.get(step.id)!;
    const onPath = !step.endings || step.endings.includes(ending);
    return [step.id, { progress: progressFor(step.id), isAvailable: st.isAvailable, isApplicable: st.isApplicable, isComplete: st.isDone, waitingFor: st.waitingFor, onPath }];
  }));
}

function buildViews(players: Player[], progressByPlayer: Record<string, ProgressMap>, me: string, runId: string) {
  const questById = Object.fromEntries(quests.map((q) => [q.id, q]));
  const per = players.map((p) => {
    const ending = targetEndingOf(progressByPlayer[p.id]);
    return { player: p, ending, views: playerViews(progressByPlayer[p.id] ?? {}, runId, ending) };
  });
  const mine = per.find((p) => p.player.id === me) ?? per[0];

  const allSteps: StepView[] = [...steps].sort((a, b) => a.sort_order - b.sort_order).map((step) => {
    const m = mine.views.get(step.id)!;
    const squad: SquadMark[] = per.map(({ player, views, ending }) => {
      const v = views.get(step.id)!;
      return { playerId: player.id, name: player.name, isMe: player.id === mine.player.id, status: v.progress.status, isComplete: v.isComplete, isAvailable: v.isAvailable, isApplicable: v.isApplicable, onPath: v.onPath, ending };
    });
    const applicable = squad.filter((s) => s.isApplicable);
    const isAvailable = squad.some((s) => s.isAvailable);
    return {
      ...step,
      notes: notesFor(step, mine.ending),
      quest: questById[step.quest_id],
      progress: m.progress,
      me: { isComplete: m.isComplete, isAvailable: m.isAvailable, isApplicable: m.isApplicable, onPath: m.onPath, ending: mine.ending },
      squad,
      isApplicable: applicable.length > 0,
      onPath: squad.some((s) => s.onPath),
      isComplete: applicable.length > 0 ? applicable.every((s) => s.isComplete) : m.isComplete,
      isAvailable,
      isActive: isAvailable && step.is_required,
      // Show why it is locked only when nobody can do it yet.
      waitingFor: isAvailable ? [] : m.waitingFor.length ? m.waitingFor : per.find((p) => p.views.get(step.id)!.waitingFor.length)?.views.get(step.id)!.waitingFor ?? [],
    } satisfies StepView;
  });

  const byQuest = new Map<string, StepView[]>();
  for (const s of allSteps) byQuest.set(s.quest_id, [...(byQuest.get(s.quest_id) ?? []), s]);
  const storyQuests: StoryQuestView[] = quests.map((q) => {
    const qs = byQuest.get(q.id) ?? [];
    const counted = qs.filter((s) => s.is_required && s.isApplicable);
    const completedSteps = counted.filter((s) => s.isComplete).length;
    const perPlayer = per.map(({ player, ending }) => {
      const marks = qs.filter((s) => s.is_required).map((s) => s.squad.find((m) => m.playerId === player.id)).filter((m) => m && m.isApplicable);
      return { playerId: player.id, name: player.name, isMe: player.id === mine.player.id, done: marks.filter((m) => m!.isComplete).length, required: marks.length, ending };
    }).sort((a, b) => Number(b.isMe) - Number(a.isMe));
    return {
      ...q, steps: qs, activeSteps: qs.filter((s) => s.isActive), availableSteps: qs.filter((s) => s.isAvailable),
      completedSteps, requiredSteps: counted.length, perPlayer, isComplete: counted.length > 0 && completedSteps === counted.length,
    };
  }).sort((a, b) => a.sort_order - b.sort_order);
  return { storyQuests, allSteps: storyQuests.flatMap((q) => q.steps) };
}

const toSync = (r: StepProgressRecord) => ({ status: r.status, current_note: r.current_note, updated_at: r.updated_at, substeps: r.substeps ?? {} });

export function useProgress() {
  const [runId, setRunId] = useState(readLocalRunId);
  // Game mode switch (per browser). Every read and write below uses this mode's records (lib/playMode.ts).
  const [mode, setModeState] = useState<PlayMode>(() => {
    try {
      const m = window.localStorage.getItem(MODE_KEY);
      return isPlayMode(m) ? m : 'regular';
    } catch { return 'regular'; }
  });
  const modeRef = useRef(mode);
  modeRef.current = mode;
  const [session, setSession] = useState<Session | null>(readSession);
  const [players, setPlayers] = useState<Player[]>(() => (session ? readCache(session.squad)?.players ?? [] : [{ id: SOLO_PLAYER, name: 'Me' }]));
  const [progressByPlayer, setProgressByPlayer] = useState<Record<string, ProgressMap>>(() =>
    session ? readCache(session.squad)?.progress ?? {} : { [SOLO_PLAYER]: readLocalProgress(readLocalRunId()) });
  const [sync, setSync] = useState<SyncStatus>(session ? 'connecting' : 'local');
  const [error, setError] = useState<string | null>(null);
  const [lastSavedAt, setLastSavedAt] = useState<string | null>(null);
  const ref = useRef(progressByPlayer);
  ref.current = progressByPlayer;
  const conn = useRef<Connection | null>(null);
  const pendingJoin = useRef<((p: Player) => void) | null>(null);

  const me = session ? session.me ?? '' : SOLO_PLAYER;

  // Solo: load from localStorage when the run profile changes.
  useEffect(() => {
    if (session) return;
    setPlayers([{ id: SOLO_PLAYER, name: 'Me' }]);
    setProgressByPlayer({ [SOLO_PLAYER]: readLocalProgress(runId) });
    setSync('local');
  }, [runId, session]);

  // Squad: keep a live connection (one per squad; changing who "me" is does not reconnect).
  const squadId = session?.squad ?? null;
  useEffect(() => {
    if (!squadId) return;
    const squad = squadId;
    const c = connectSquad(squad, {
      onStatus: setSync,
      onMessage: (m: ServerMessage) => {
        if (m.t === 'state') {
          const progress: Record<string, ProgressMap> = {};
          for (const [pid, recs] of Object.entries(m.progress)) {
            progress[pid] = Object.fromEntries(Object.entries(recs).map(([sid, r]) => [sid, { ...r, run_id: squad, step_id: sid }]));
          }
          setPlayers(m.players);
          setProgressByPlayer(progress);
          writeCache(squad, { players: m.players, progress });
        } else if (m.t === 'players') {
          setPlayers(m.players);
        } else if (m.t === 'set') {
          setProgressByPlayer((prev) => {
            const next = { ...prev, [m.player]: { ...(prev[m.player] ?? {}) } };
            for (const [sid, r] of Object.entries(m.records)) next[m.player][sid] = { ...r, run_id: squad, step_id: sid };
            return next;
          });
        } else if (m.t === 'joined') {
          pendingJoin.current?.(m.player);
          pendingJoin.current = null;
        } else if (m.t === 'error') {
          setError(m.error);
        }
      },
    });
    conn.current = c;
    return () => { c.close(); conn.current = null; };
  }, [squadId]);

  // Cache squad state so a reload shows it at once (and offline).
  useEffect(() => {
    if (session) writeCache(session.squad, { players, progress: progressByPlayer });
  }, [session, players, progressByPlayer]);

  // Apply new records for one player, save, and send.
  const commit = useCallback((player: string, records: ProgressMap) => {
    const next = { ...ref.current, [player]: { ...(ref.current[player] ?? {}), ...records } };
    ref.current = next;
    setProgressByPlayer(next);
    const now = new Date().toISOString();
    if (!session) {
      try {
        writeLocalProgress(runId, next[player]);
        setError(null);
        setLastSavedAt(now);
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Unable to save progress in this browser');
      }
      return;
    }
    // The Worker stores at most 20 records from one message, so send larger changes in parts.
    const entries = Object.entries(records);
    let sent = entries.length > 0;
    for (let i = 0; i < entries.length; i += 20) {
      sent = Boolean(conn.current?.send({ t: 'set', player, records: Object.fromEntries(entries.slice(i, i + 20).map(([k, r]) => [k, toSync(r)])) })) && sent;
    }
    if (sent) { setError(null); setLastSavedAt(now); }
    else setError('Not connected to the squad. This change is not saved yet; it will be lost if you reload.');
  }, [runId, session]);

  const updateStep = useCallback((stepId: string, changes: Partial<Pick<StepProgressRecord, 'status' | 'current_note'>>, player = me) => {
    const now = new Date().toISOString();
    const current = ref.current[player] ?? {};
    const k = (id: string) => rawKey(modeRef.current, id);
    const rec = (id: string) => current[k(id)] ?? createDefaultProgress(runId, k(id));
    const records: ProgressMap = { [k(stepId)]: { ...rec(stepId), ...changes, updated_at: now } };
    if (changes.status) {
      // The game completes linked steps together.
      for (const id of linkedStepIds(steps, stepId)) records[k(id)] = { ...rec(id), status: changes.status, updated_at: now };
    }
    commit(player, records);
  }, [commit, me, runId]);

  const setStatus = useCallback((stepId: string, status: StepStatus, player = me) => updateStep(stepId, { status }, player), [me, updateStep]);

  // Writes one record by its raw key, whatever the current mode (for records of one mode, such as Season 2 perks).
  const updateRaw = useCallback((key: string, changes: Partial<Pick<StepProgressRecord, 'status' | 'current_note'>>, player = me) => {
    const rec = ref.current[player]?.[key] ?? createDefaultProgress(runId, key);
    commit(player, { [key]: { ...rec, ...changes, updated_at: new Date().toISOString() } });
  }, [commit, me, runId]);

  const setFleaLocked = (locked: boolean) => {
    if (mode !== 'seasonal' || !me) return;
    const newest = newestFleaMark(players, ref.current);
    commit(me, {
      [FLEA_RAW_KEY]: {
        ...createDefaultProgress(runId, FLEA_RAW_KEY),
        current_note: locked ? 'locked' : 'open',
        updated_at: fleaMarkTime(newest, Date.now()),
      },
    });
  };

  // Sets one status on many records at once (story steps with their linked steps, or trader quest keys).
  const setStatusMany = useCallback((ids: string[], status: StepStatus, player = me) => {
    const now = new Date().toISOString();
    const current = ref.current[player] ?? {};
    const records: ProgressMap = {};
    for (const id of ids) {
      for (const plain of [id, ...linkedStepIds(steps, id)]) {
        const k = rawKey(modeRef.current, plain);
        records[k] = { ...(current[k] ?? createDefaultProgress(runId, k)), status, updated_at: now };
      }
    }
    commit(player, records);
  }, [commit, me, runId]);

  // Undo only the exact batch that this browser wrote. Keep later edits intact.
  const applyBatch = (changes: { id: string; status: StepStatus }[]) => {
    const records: ProgressMap = {};
    const previous: ProgressMap = {};
    const now = new Date().toISOString();
    for (const step of changes) {
      const key = rawKey(mode, step.id);
      const row = ref.current[me]?.[key] ?? createDefaultProgress(runId, key);
      previous[key] = row;
      records[key] = { ...row, status: step.status, updated_at: now };
    }
    commit(me, records);
    return () => {
      const restore: ProgressMap = {};
      for (const [key, row] of Object.entries(previous)) {
        const latest = ref.current[me]?.[key];
        if (latest?.updated_at !== now || latest.status !== records[key].status) return false;
        restore[key] = { ...latest, status: row.status, updated_at: new Date().toISOString() };
      }
      commit(me, restore);
      return true;
    };
  };

  const finishChapter = (changes: StepView[]) => applyBatch(changes.map(({ id }) => ({ id, status: 'done' })));
  const importQuests = (changes: Change[]) => applyBatch(changes.map(({ id, status }) => ({ id: taskKey(id), status })));

  // Story steps before `stepId` in its chain that this player has not done.
  const openPrereqs = useCallback((stepId: string, player = me) =>
    openPrerequisites(steps, stepId, (id) => ref.current[player]?.[rawKey(modeRef.current, id)]?.status === 'done',
      parseEnding(ref.current[player]?.[rawKey(modeRef.current, TARGET_ENDING_KEY)]?.current_note)), [me]);

  const setSubstep = useCallback((stepId: string, key: string, checked: boolean) => {
    const k = rawKey(modeRef.current, stepId);
    const current = ref.current[me]?.[k] ?? createDefaultProgress(runId, k);
    commit(me, { [k]: { ...current, substeps: { ...(current.substeps ?? {}), [key]: checked }, updated_at: new Date().toISOString() } });
  }, [commit, me, runId]);

  const exportProgress = useCallback(() => {
    // Exports the current mode only, with plain keys.
    const view = withGameIds(modeView(ref.current[me] ?? {}, modeRef.current, (r, id) => ({ ...r, step_id: id })));
    const progress = Object.values(view).filter(hasContent)
      .map(({ step_id, status, current_note, updated_at, substeps }) => ({ step_id, status, current_note, updated_at, substeps }));
    return JSON.stringify({ run_id: runId, mode: modeRef.current, exported_at: new Date().toISOString(), progress }, null, 2);
  }, [me, runId]);

  // Replaces all of my progress. Returns the number of rows loaded and the unknown step IDs.
  const importProgress = useCallback((json: string) => {
    const rows = (JSON.parse(json) as { progress?: unknown })?.progress;
    if (!Array.isArray(rows)) throw new Error('The file has no "progress" list.');
    const next: ProgressMap = {};
    const unknown: string[] = [];
    for (const row of rows as Array<Partial<StepProgressRecord>>) {
      const flea = row?.step_id === FLEA_KEY && modeRef.current === 'seasonal';
      if (typeof row?.step_id !== 'string' || (!flea && !isKnownId(row.step_id))) { unknown.push(String(row?.step_id)); continue; }
      // Live raid state belongs to no mode and is kept as it is (replaceMode keeps it).
      if (row.step_id === LIVE_RAID_KEY) continue;
      next[row.step_id] = {
        run_id: runId, step_id: row.step_id,
        status: !flea && row.status && VALID_STATUSES.has(row.status) ? row.status : 'not_started',
        current_note: typeof row.current_note === 'string' ? row.current_note : '',
        updated_at: typeof row.updated_at === 'string' ? row.updated_at : flea ? '' : new Date().toISOString(),
        substeps: row.substeps && typeof row.substeps === 'object' ? row.substeps : undefined,
      };
    }
    replaceMine(next);
    const loadedFlea = Object.hasOwn(next, FLEA_KEY);
    return { loaded: Object.keys(next).length - Number(loadedFlea), loadedFlea, unknown };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [me, runId, session]);

  // Replaces my records in the current mode only. The Worker's "replace" clears all of a player's records, so
  // the other modes' records are sent along.
  function replaceMine(nextPlain: ProgressMap) {
    const next = replaceMode(ref.current[me] ?? {}, modeRef.current, nextPlain, (r, key) => ({ ...r, step_id: key }));
    const all = { ...ref.current, [me]: next };
    ref.current = all;
    setProgressByPlayer(all);
    if (!session) {
      writeLocalProgress(runId, next);
    } else if (!conn.current?.send({ t: 'replace', player: me, records: Object.fromEntries(Object.entries(next).map(([k, r]) => [k, toSync(r)])) })) {
      throw new Error('Not connected to the squad. Try again when the status shows Live.');
    }
    setLastSavedAt(new Date().toISOString());
    setError(null);
  }

  const selectRun = useCallback((id: string) => {
    const trimmed = id.trim() || DEFAULT_RUN_ID;
    writeLocalRunId(trimmed);
    setRunId(trimmed);
  }, []);

  // ---- Squad actions ----
  const startSquad = useCallback(async (name: string, uploadLocal: boolean) => {
    const local = readLocalProgress(runId);
    const { squad, player } = await createSquad(name);
    const s = { squad, me: player.id };
    writeSession(s);
    setPlayers([player]);
    setProgressByPlayer({ [player.id]: uploadLocal ? local : {} });
    setSession(s);
    if (uploadLocal && Object.keys(local).length) {
      // Upload once the connection is live.
      const started = Date.now();
      const tryUpload = () => {
        if (conn.current?.send({ t: 'replace', player: player.id, records: Object.fromEntries(Object.entries(local).map(([k, r]) => [k, toSync(r)])) })) return;
        if (Date.now() - started < 15000) window.setTimeout(tryUpload, 500);
        else setError('Could not upload your progress to the squad. Import it from the profile menu.');
      };
      window.setTimeout(tryUpload, 300);
    }
    return squad;
  }, [runId]);

  const openSquad = useCallback((squad: string) => {
    const existing = readSession();
    const s = { squad, me: existing?.squad === squad ? existing.me : null };
    writeSession(s);
    setPlayers(readCache(squad)?.players ?? []);
    setProgressByPlayer(readCache(squad)?.progress ?? {});
    setSession(s);
  }, []);

  const chooseMe = useCallback((playerId: string) => {
    if (!session) return;
    const s = { ...session, me: playerId };
    writeSession(s);
    setSession(s);
  }, [session]);

  const joinAs = useCallback((name: string) => new Promise<Player>((resolve, reject) => {
    pendingJoin.current = (p) => { if (session) { const s = { ...session, me: p.id }; writeSession(s); setSession(s); } resolve(p); };
    if (!conn.current?.send({ t: 'join', name })) { pendingJoin.current = null; reject(new Error('Not connected to the squad yet.')); }
  }), [session]);

  const leaveSquad = useCallback(() => {
    writeSession(null);
    setSession(null);
  }, []);

  // Every player's records in the current mode, with plain keys. All views read this.
  const modeProgress = useMemo(() => Object.fromEntries(Object.entries(progressByPlayer).map(([pid, recs]) =>
    [pid, withGameIds(modeView(recs, mode, (r, id) => ({ ...r, step_id: id })))])), [progressByPlayer, mode]);

  const setMode = useCallback((m: PlayMode) => {
    setModeState(m);
    try { window.localStorage.setItem(MODE_KEY, m); } catch { /* Keep the mode for this visit. */ }
    // Let the squad see which mode each player is on.
    if (session?.me) {
      const rec = ref.current[session.me]?.[PLAY_MODE_KEY] ?? createDefaultProgress(runId, PLAY_MODE_KEY);
      commit(session.me, { [PLAY_MODE_KEY]: { ...rec, current_note: m, updated_at: new Date().toISOString() } });
    }
  }, [commit, runId, session]);

  const { storyQuests, allSteps } = useMemo(() => {
    const list = players.length ? players : [{ id: me || SOLO_PLAYER, name: 'Me' }];
    return buildViews(list, modeProgress, me, runId);
  }, [players, modeProgress, me, runId]);

  // Each player's target ending in the current mode, and a setter for mine.
  const targets = useMemo(() => Object.fromEntries((players.length ? players : [{ id: me || SOLO_PLAYER, name: 'Me' }])
    .map((pl) => [pl.id, targetEndingOf(modeProgress[pl.id])])) as Record<string, Ending>, [players, modeProgress, me]);
  const setTargetEnding = useCallback((e: Ending) => updateStep(TARGET_ENDING_KEY, { current_note: e }), [updateStep]);

  return {
    allSteps, storyQuests, error, lastSavedAt, runId, targets, myEnding: targets[me] ?? targetEndingOf(modeProgress[me]), setTargetEnding,
    // progressByPlayer: the current mode's records. rawProgress: every mode, raw keys (for the squad panel).
    progressByPlayer: modeProgress, rawProgress: progressByPlayer, mode, setMode,
    run: { id: session ? (players.find((p) => p.id === me)?.name ?? 'Squad') : runId },
    session, players, me, sync, finishChapter, importQuests,
    setStatus, setStatusMany, openPrereqs, setSubstep, updateStep, updateRaw, setFleaLocked, exportProgress, importProgress, selectRun,
    startSquad, openSquad, chooseMe, joinAs, leaveSquad,
  };
}

type Cache = { players: Player[]; progress: Record<string, ProgressMap> };
function readCache(squad: string): Cache | null {
  try { return JSON.parse(window.localStorage.getItem(SQUAD_CACHE_PREFIX + squad) ?? 'null'); } catch { return null; }
}
function writeCache(squad: string, cache: Cache) {
  try { window.localStorage.setItem(SQUAD_CACHE_PREFIX + squad, JSON.stringify(cache)); } catch { /* quota: ignore */ }
}
