import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { getRaidMapsForLabel, normalizeRaidMapLabel, seedBossIntelByMap, seedMapTelemetry } from '../components/dashboard/dashboardData';
import { seedQuestSteps, seedStoryQuests } from '../data/tasks';
import { evaluateSteps, linkedStepIds } from '../lib/dependencies';
import type {
  QuestStepDefinition,
  RunRecord,
  StepProgressRecord,
  StepStatus,
  StepView,
  StoryQuestDefinition,
  StoryQuestView,
} from '../types';

// Progress is local-only. Each run ID is a separate progress profile in this browser's localStorage.
const STORAGE_KEY = 'tarkov-savior-guide-run';
const STORAGE_PROGRESS_PREFIX = 'tarkov-savior-guide-progress:';
const DEFAULT_RUN_ID = 'shared-savior-run';
const DEFAULT_RUN_NAME = 'Savior Run';
const DEFAULT_MAP = 'Ground Zero';

type ForecastCategory = 'current' | 'next' | 'follow_on' | 'other_map' | 'excluded';
type MapPriorityPlan = {
  map: string;
  weightedScore: number;
  currentCount: number;
  immediateCount: number;
  followOnCount: number;
  otherMapCount: number;
  excludedCount: number;
  setupCount: number;
  currentSteps: StepView[];
  setupSteps: StepView[];
  immediateSteps: StepView[];
  followOnSteps: StepView[];
  otherMapSteps: StepView[];
  excludedSteps: StepView[];
};

const createDefaultProgress = (runId: string, stepId: string): StepProgressRecord => ({
  run_id: runId,
  step_id: stepId,
  status: 'not_started',
  current_note: '',
  updated_at: new Date().toISOString(),
});

const readLocalRunId = () => window.localStorage.getItem(STORAGE_KEY) ?? DEFAULT_RUN_ID;
const writeLocalRunId = (runId: string) => window.localStorage.setItem(STORAGE_KEY, runId);
const getLocalProgressKey = (runId: string) => `${STORAGE_PROGRESS_PREFIX}${runId}`;

function readLocalProgress(runId: string): Record<string, StepProgressRecord> {
  const raw = window.localStorage.getItem(getLocalProgressKey(runId));
  if (!raw) {
    return {};
  }

  try {
    const parsed: unknown = JSON.parse(raw);
    const rows = Array.isArray(parsed) ? (parsed as StepProgressRecord[]) : [];
    return Object.fromEntries(rows.filter((row) => typeof row?.step_id === 'string').map((row) => [row.step_id, row]));
  } catch {
    return {};
  }
}

function writeLocalProgress(runId: string, progressByStep: Record<string, StepProgressRecord>) {
  // Store only rows that differ from the default.
  const rows = Object.values(progressByStep).filter(
    (row) => row.status !== 'not_started' || row.current_note !== '' || Object.values(row.substeps ?? {}).some(Boolean),
  );
  window.localStorage.setItem(getLocalProgressKey(runId), JSON.stringify(rows));
}

const mapTelemetrySeedRows = Object.values(seedMapTelemetry);
const bossIntelSeedRows = Object.values(seedBossIntelByMap);
const normalizeQuestStep = (step: QuestStepDefinition): QuestStepDefinition => ({
  ...step,
  time_gate: step.time_gate ?? '',
  required_items: Array.isArray(step.required_items) ? step.required_items.filter((item): item is string => typeof item === 'string') : [],
  items_to_obtain: Array.isArray(step.items_to_obtain) ? step.items_to_obtain.filter((item): item is string => typeof item === 'string') : [],
  notes: step.notes ?? '',
});

const getStepRaidMaps = (step: Pick<QuestStepDefinition, 'map'>) => getRaidMapsForLabel(step.map);

function getStepVerb(step: Pick<QuestStepDefinition, 'title' | 'details'>) {
  const text = `${step.title} ${step.details}`.trim().toLowerCase();
  const match = text.match(/\b(locate|search|find|obtain|retrieve|collect|check|read|study|investigate|inspect|take|visit|activate|stash|plant|enter|use)\b/);
  return match?.[1] ?? 'unknown';
}

function canChainSameRaid(previousStep: StepView, nextStep: StepView) {
  const previousMaps = new Set(getStepRaidMaps(previousStep));
  const sharedMaps = getStepRaidMaps(nextStep).filter((map) => previousMaps.has(map));
  if (sharedMaps.length === 0) {
    return false;
  }

  const previousVerb = getStepVerb(previousStep);
  const nextVerb = getStepVerb(nextStep);
  const sequentialPairs = new Set([
    'locate:search',
    'locate:find',
    'locate:check',
    'locate:read',
    'find:read',
    'find:check',
    'find:collect',
    'search:find',
    'search:collect',
    'search:obtain',
    'search:read',
    'check:find',
    'check:collect',
    'retrieve:read',
    'retrieve:obtain',
    'investigate:find',
    'investigate:search',
    'enter:find',
    'enter:search',
  ]);

  if (sequentialPairs.has(`${previousVerb}:${nextVerb}`)) {
    return true;
  }

  const previousText = `${previousStep.title} ${previousStep.details}`.toLowerCase();
  const nextText = `${nextStep.title} ${nextStep.details}`.toLowerCase();
  const sharedSubjects = ['apartment', 'camp', 'room', 'hideout', 'car', 'office', 'document', 'mailbox', 'note'];
  return sharedSubjects.some((subject) => previousText.includes(subject) && nextText.includes(subject));
}

function hydrateQuestViews(
  quests: StoryQuestDefinition[],
  steps: QuestStepDefinition[],
  progressByStep: Record<string, StepProgressRecord>,
  runId: string,
): { storyQuests: StoryQuestView[]; allSteps: StepView[] } {
  const questById = Object.fromEntries(quests.map((quest) => [quest.id, quest]));

  const progressFor = (stepId: string) => progressByStep[stepId] ?? createDefaultProgress(runId, stepId);
  const states = evaluateSteps(steps, (stepId) => progressFor(stepId).status === 'done');

  const stepsWithQuest = [...steps]
    .sort((left, right) => left.sort_order - right.sort_order)
    .map((step) => {
      const state = states.get(step.id)!;
      return {
        ...step,
        quest: questById[step.quest_id],
        progress: progressFor(step.id),
        isActive: state.isAvailable && step.is_required,
        isAvailable: state.isAvailable,
        isApplicable: state.isApplicable,
        isComplete: state.isDone,
        waitingFor: state.waitingFor,
      } satisfies StepView;
    });

  const stepsByQuest = stepsWithQuest.reduce<Record<string, StepView[]>>((acc, step) => {
    acc[step.quest_id] ??= [];
    acc[step.quest_id].push(step);
    return acc;
  }, {});

  const storyQuests = quests
    .map((quest) => {
      const questSteps = (stepsByQuest[quest.id] ?? []).sort((left, right) => left.sort_order - right.sort_order);
      const counted = questSteps.filter((step) => step.is_required && step.isApplicable);
      const requiredSteps = counted.length;
      const completedSteps = counted.filter((step) => step.isComplete).length;
      return {
        ...quest,
        steps: questSteps,
        activeSteps: questSteps.filter((step) => step.isActive),
        availableSteps: questSteps.filter((step) => step.isAvailable),
        completedSteps,
        requiredSteps,
        isComplete: requiredSteps > 0 && completedSteps === requiredSteps,
      } satisfies StoryQuestView;
    })
    .sort((left, right) => left.sort_order - right.sort_order);

  return { storyQuests, allSteps: storyQuests.flatMap((quest) => quest.steps) };
}

const quests: StoryQuestDefinition[] = seedStoryQuests;
const steps: QuestStepDefinition[] = seedQuestSteps.map(normalizeQuestStep);

export function useProgress() {
  const [run, setRun] = useState<RunRecord>(() => ({ id: readLocalRunId(), name: DEFAULT_RUN_NAME, created_at: new Date().toISOString() }));
  const [progressByStep, setProgressByStep] = useState<Record<string, StepProgressRecord>>(() => readLocalProgress(readLocalRunId()));
  const progressByStepRef = useRef(progressByStep);
  const [error, setError] = useState<string | null>(null);
  const [lastSavedAt, setLastSavedAt] = useState<string | null>(null);

  useEffect(() => {
    const loaded = readLocalProgress(run.id);
    progressByStepRef.current = loaded;
    setProgressByStep(loaded);
  }, [run.id]);

  const updateStep = useCallback(
    async (stepId: string, changes: Partial<Pick<StepProgressRecord, 'status' | 'current_note'>>) => {
      const now = new Date().toISOString();
      const current = progressByStepRef.current[stepId] ?? createDefaultProgress(run.id, stepId);
      const next = { ...current, ...changes, updated_at: now };
      const nextProgressByStep = { ...progressByStepRef.current, [stepId]: next };
      // The game completes linked steps together, so copy a status change to them.
      if (changes.status) {
        for (const linkedId of linkedStepIds(steps, stepId)) {
          const linked = nextProgressByStep[linkedId] ?? createDefaultProgress(run.id, linkedId);
          nextProgressByStep[linkedId] = { ...linked, status: changes.status, updated_at: now };
        }
      }

      progressByStepRef.current = nextProgressByStep;
      setProgressByStep(nextProgressByStep);

      try {
        writeLocalProgress(run.id, nextProgressByStep);
        setError(null);
        setLastSavedAt(next.updated_at);
      } catch (saveError) {
        setError(saveError instanceof Error ? saveError.message : 'Unable to save progress in this browser');
      }
    },
    [run.id],
  );

  const setStatus = useCallback(async (stepId: string, status: StepStatus) => {
    await updateStep(stepId, { status });
  }, [updateStep]);

  const setSubstep = useCallback(
    (stepId: string, key: string, checked: boolean) => {
      const current = progressByStepRef.current[stepId] ?? createDefaultProgress(run.id, stepId);
      const next = { ...current, substeps: { ...(current.substeps ?? {}), [key]: checked }, updated_at: new Date().toISOString() };
      const nextProgressByStep = { ...progressByStepRef.current, [stepId]: next };
      progressByStepRef.current = nextProgressByStep;
      setProgressByStep(nextProgressByStep);
      writeLocalProgress(run.id, nextProgressByStep);
      setLastSavedAt(next.updated_at);
    },
    [run.id],
  );

  // Export format: { run_id, exported_at, progress: [{ step_id, status, current_note, updated_at }] }.
  const exportProgress = useCallback(() => {
    const progress = Object.values(progressByStepRef.current)
      .filter((row) => row.status !== 'not_started' || row.current_note !== '' || Object.values(row.substeps ?? {}).some(Boolean))
      .map(({ step_id, status, current_note, updated_at, substeps }) => ({ step_id, status, current_note, updated_at, substeps }));
    return JSON.stringify({ run_id: run.id, exported_at: new Date().toISOString(), progress }, null, 2);
  }, [run.id]);

  // Replaces all progress for the current run. Returns the number of rows loaded and the unknown step IDs.
  const importProgress = useCallback(
    (json: string) => {
      const parsed: unknown = JSON.parse(json);
      const rows = (parsed as { progress?: unknown })?.progress;
      if (!Array.isArray(rows)) {
        throw new Error('The file has no "progress" list.');
      }

      const knownIds = new Set(steps.map((step) => step.id));
      const validStatuses = new Set<StepStatus>(['not_started', 'in_progress', 'blocked', 'done']);
      const next: Record<string, StepProgressRecord> = {};
      const unknown: string[] = [];

      for (const row of rows as Array<Partial<StepProgressRecord>>) {
        if (typeof row?.step_id !== 'string' || !knownIds.has(row.step_id)) {
          unknown.push(String(row?.step_id));
          continue;
        }
        next[row.step_id] = {
          run_id: run.id,
          step_id: row.step_id,
          status: row.status && validStatuses.has(row.status) ? row.status : 'not_started',
          current_note: typeof row.current_note === 'string' ? row.current_note : '',
          updated_at: typeof row.updated_at === 'string' ? row.updated_at : new Date().toISOString(),
          substeps: row.substeps && typeof row.substeps === 'object' ? row.substeps : undefined,
        };
      }

      progressByStepRef.current = next;
      setProgressByStep(next);
      writeLocalProgress(run.id, next);
      setLastSavedAt(new Date().toISOString());
      setError(null);
      return { loaded: Object.keys(next).length, unknown };
    },
    [run.id],
  );

  const selectRun = useCallback(async (runId: string, runName?: string) => {
    const trimmed = runId.trim() || DEFAULT_RUN_ID;
    writeLocalRunId(trimmed);
    setRun({ id: trimmed, name: runName?.trim() || DEFAULT_RUN_NAME, created_at: new Date().toISOString() });
  }, []);

  const { storyQuests, allSteps } = useMemo(() => hydrateQuestViews(quests, steps, progressByStep, run.id), [progressByStep, run.id]);

  const activeSteps = useMemo(() => storyQuests.flatMap((quest) => quest.activeSteps), [storyQuests]);

  const mapPriorityPlans = useMemo<MapPriorityPlan[]>(() => {
    const LOOKAHEAD_LIMIT = 5;
    const MAX_SETUP_DEPTH = 2;
    const planByMap = new Map<string, {
      map: string;
      weightedScore: number;
      currentStepIds: Set<string>;
      immediateStepIds: Set<string>;
      followOnStepIds: Set<string>;
      otherMapStepIds: Set<string>;
      excludedStepIds: Set<string>;
      setupStepIds: Set<string>;
      currentSteps: StepView[];
      setupSteps: StepView[];
      immediateSteps: StepView[];
      followOnSteps: StepView[];
      otherMapSteps: StepView[];
      excludedSteps: StepView[];
    }>();

    const getPlan = (map: string) => {
      const canonicalMap = normalizeRaidMapLabel(map);
      let plan = planByMap.get(canonicalMap);
      if (!plan) {
        plan = {
          map: canonicalMap,
          weightedScore: 0,
          currentStepIds: new Set<string>(),
          immediateStepIds: new Set<string>(),
          followOnStepIds: new Set<string>(),
          otherMapStepIds: new Set<string>(),
          excludedStepIds: new Set<string>(),
          setupStepIds: new Set<string>(),
          currentSteps: [],
          setupSteps: [],
          immediateSteps: [],
          followOnSteps: [],
          otherMapSteps: [],
          excludedSteps: [],
        };
        planByMap.set(canonicalMap, plan);
      }
      return plan;
    };

    const addStepToPlan = (
      map: string,
      category: ForecastCategory,
      step: StepView,
      setupSteps: StepView[],
      score: number,
    ) => {
      const plan = getPlan(map);
      let added = false;

      if (category === 'current') {
        if (!plan.currentStepIds.has(step.id)) {
          plan.currentStepIds.add(step.id);
          plan.currentSteps.push(step);
          added = true;
        }
        if (!plan.immediateStepIds.has(step.id)) {
          plan.immediateStepIds.add(step.id);
          plan.immediateSteps.push(step);
          added = true;
        }
      } else if (category === 'next') {
        if (!plan.immediateStepIds.has(step.id)) {
          plan.immediateStepIds.add(step.id);
          plan.immediateSteps.push(step);
          added = true;
        }
      } else if (category === 'follow_on') {
        if (!plan.followOnStepIds.has(step.id)) {
          plan.followOnStepIds.add(step.id);
          plan.followOnSteps.push(step);
          added = true;
        }
      } else if (category === 'other_map' && !plan.otherMapStepIds.has(step.id)) {
        plan.otherMapStepIds.add(step.id);
        plan.otherMapSteps.push(step);
        added = true;
      } else if (category === 'excluded' && !plan.excludedStepIds.has(step.id)) {
        plan.excludedStepIds.add(step.id);
        plan.excludedSteps.push(step);
      }

      if (added && category !== 'excluded') {
        plan.weightedScore += score;
      }

      for (const setupStep of setupSteps) {
        if (!plan.setupStepIds.has(setupStep.id)) {
          plan.setupStepIds.add(setupStep.id);
          plan.setupSteps.push(setupStep);
        }
      }
    };

    for (const quest of storyQuests) {
      const pending = quest.steps.filter((step) => step.is_required && step.isApplicable && !step.isComplete);
      if (pending.length === 0) {
        continue;
      }

      // Steps you can do now. Raid steps are "current"; the others are setup for the next raid.
      const activeRaidSteps = pending.filter((step) => step.isActive && getStepRaidMaps(step).length > 0);
      const activeSetupSteps = pending.filter((step) => step.isActive && getStepRaidMaps(step).length === 0);
      for (const step of activeRaidSteps) {
        for (const map of getStepRaidMaps(step)) {
          addStepToPlan(map, 'current', step, [], 8);
        }
      }

      // Steps that unlock soon. Count how many pending steps come before each one in this chapter.
      const upcoming = pending.filter((step) => !step.isActive).slice(0, LOOKAHEAD_LIMIT);
      let firstUpcomingRaid = true;
      upcoming.forEach((step, index) => {
        const raidMaps = getStepRaidMaps(step);
        if (raidMaps.length === 0) {
          return;
        }
        const depth = index + 1;
        if (activeRaidSteps.length === 0 && firstUpcomingRaid) {
          // Nothing to raid for in this chapter yet: the first raid step after the setup steps is "next".
          for (const map of raidMaps) {
            addStepToPlan(map, 'next', step, activeSetupSteps, 5);
          }
        } else if (depth <= MAX_SETUP_DEPTH) {
          const chainsFrom = activeRaidSteps.find((active) => canChainSameRaid(active, step));
          for (const map of raidMaps) {
            if (chainsFrom && getStepRaidMaps(chainsFrom).includes(map)) {
              addStepToPlan(map, 'follow_on', step, activeSetupSteps, 2);
            } else {
              addStepToPlan(map, 'other_map', step, activeSetupSteps.slice(0, MAX_SETUP_DEPTH), 1);
            }
          }
        } else {
          for (const map of raidMaps) {
            addStepToPlan(map, 'excluded', step, [], 0);
          }
        }
        firstUpcomingRaid = false;
      });
    }

    return [...planByMap.values()]
      .map((plan) => ({
        map: plan.map,
        weightedScore: plan.weightedScore,
        currentCount: plan.currentStepIds.size,
        immediateCount: plan.immediateStepIds.size,
        followOnCount: plan.followOnStepIds.size,
        otherMapCount: plan.otherMapStepIds.size,
        excludedCount: plan.excludedStepIds.size,
        setupCount: plan.setupStepIds.size,
        currentSteps: plan.currentSteps.sort((left, right) => left.sort_order - right.sort_order),
        setupSteps: plan.setupSteps.sort((left, right) => left.sort_order - right.sort_order),
        immediateSteps: plan.immediateSteps.sort((left, right) => left.sort_order - right.sort_order),
        followOnSteps: plan.followOnSteps.sort((left, right) => left.sort_order - right.sort_order),
        otherMapSteps: plan.otherMapSteps.sort((left, right) => left.sort_order - right.sort_order),
        excludedSteps: plan.excludedSteps.sort((left, right) => left.sort_order - right.sort_order),
      }))
      .sort(
        (left, right) =>
          right.weightedScore - left.weightedScore ||
          right.immediateCount - left.immediateCount ||
          right.followOnCount - left.followOnCount ||
          right.currentCount - left.currentCount ||
          left.setupCount - right.setupCount ||
          left.map.localeCompare(right.map),
      );
  }, [storyQuests]);

  const activeMapBreakdown = useMemo(
    () =>
      mapPriorityPlans.map((plan) => ({
        map: plan.map,
        currentCount: plan.currentCount,
        immediateCount: plan.immediateCount,
        followOnCount: plan.followOnCount,
        otherMapCount: plan.otherMapCount,
        excludedCount: plan.excludedCount,
        setupCount: plan.setupCount,
      })),
    [mapPriorityPlans],
  );

  const priorityMap = mapPriorityPlans[0]?.map ?? DEFAULT_MAP;
  const prioritySteps = mapPriorityPlans[0]?.currentSteps ?? [];
  const nextNonRaidSteps = activeSteps.filter((step) => getStepRaidMaps(step).length === 0);
  const prioritySetupSteps = mapPriorityPlans[0]?.setupSteps ?? [];
  const mapTelemetry = seedMapTelemetry[priorityMap] ?? seedMapTelemetry[DEFAULT_MAP] ?? mapTelemetrySeedRows[0];
  const bossIntel = seedBossIntelByMap[priorityMap] ?? seedBossIntelByMap[DEFAULT_MAP] ?? bossIntelSeedRows[0];

  const completion = useMemo(() => {
    const requiredSteps = allSteps.filter((step) => step.is_required && step.isApplicable);
    if (requiredSteps.length === 0) {
      return 0;
    }
    const completed = requiredSteps.filter((step) => step.progress.status === 'done').length;
    return Math.round((completed / requiredSteps.length) * 100);
  }, [allSteps]);

  return {
    activeMapBreakdown,
    activeSteps,
    allSteps,
    bossIntel,
    bossIntelByMap: seedBossIntelByMap,
    completion,
    error,
    exportProgress,
    importProgress,
    lastSavedAt,
    mapPriorityPlans,
    mapTelemetry,
    mapTelemetryByMap: seedMapTelemetry,
    nextNonRaidSteps,
    priorityMap,
    prioritySetupSteps,
    prioritySteps,
    run,
    selectRun,
    setStatus,
    setSubstep,
    storyQuests,
    updateStep,
  };
}
