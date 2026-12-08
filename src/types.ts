export type StepStatus = 'not_started' | 'in_progress' | 'blocked' | 'done';
export type StepType = 'raid' | 'trader' | 'hideout' | 'handover' | 'wait' | 'intel';

export interface StoryQuestDefinition {
  id: string;
  title: string;
  storyline: string;
  sort_order: number;
  summary: string;
  source_urls: string[];
}

export interface QuestStepDefinition {
  id: string;
  quest_id: string;
  sort_order: number;
  title: string;
  details: string;
  step_type: StepType;
  map: string;
  is_required: boolean;
  time_gate: string;
  required_items: string[];
  items_to_obtain: string[];
  notes: string;
  // Dependency links. A step is available when every step in `requires` is satisfied
  // and, if set, at least `requires_min.min` of `requires_min.step_ids` are done.
  // A step is satisfied when it is done or does not apply.
  requires?: string[];
  requires_min?: { min: number; step_ids: string[] };
  // The step does not apply when any of these steps is done (branch choice).
  skip_if_done?: string[];
  // The step applies only when all of these steps are done (branch choice).
  only_if_done?: string[];
  // Steps that the game completes together. A status change is copied to them.
  linked_step_ids?: string[];
  major_evidence?: boolean;
}

export interface RunRecord {
  id: string;
  name: string;
  created_at: string;
}

export interface StepProgressRecord {
  run_id: string;
  step_id: string;
  status: StepStatus;
  current_note: string;
  updated_at: string;
  // Sub-step checkboxes, such as items to bring ("bring:<label>") and items to pick up ("get:<label>").
  substeps?: Record<string, boolean>;
}

export interface MapTelemetryRecord {
  map: string;
  coordinates: string;
  sector: string;
  area_label: string;
  signal_status: string;
  updated_at: string;
}

export interface BossIntelRecord {
  map: string;
  name: string;
  secondary: string;
  threat: string;
  spawn: string;
  activity: string;
  priority: string;
  updated_at: string;
}

export interface StoryQuestView extends StoryQuestDefinition {
  steps: StepView[];
  activeSteps: StepView[];
  availableSteps: StepView[];
  completedSteps: number;
  requiredSteps: number;
  isComplete: boolean;
}

export interface StepView extends QuestStepDefinition {
  quest: StoryQuestDefinition;
  progress: StepProgressRecord;
  // Available and required. The planner uses these.
  isActive: boolean;
  // Applies, is not done, and every requirement is satisfied.
  isAvailable: boolean;
  // False when a branch choice rules the step out.
  isApplicable: boolean;
  isComplete: boolean;
  // Titles of the unmet requirements, for display.
  waitingFor: string[];
}
