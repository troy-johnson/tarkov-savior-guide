export type StepStatus = 'not_started' | 'in_progress' | 'blocked' | 'done';
export type StepType = 'raid' | 'trader' | 'hideout' | 'handover' | 'wait' | 'intel';
// The four story endings of The Ticket. Each player picks one as their target (src/lib/endings.ts).
export type Ending = 'savior' | 'fallen' | 'debtor' | 'survivor';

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
  // The endings whose path has this step. No field: every ending.
  endings?: Ending[];
  // Notes for a player whose target is that ending, in place of `notes`.
  notes_by_ending?: Partial<Record<Ending, string>>;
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

export interface StoryQuestView extends StoryQuestDefinition {
  steps: StepView[];
  activeSteps: StepView[];
  availableSteps: StepView[];
  // Merged over the squad: a step counts as done when every player who it applies to has done it.
  completedSteps: number;
  requiredSteps: number;
  // Each squad member's own count (required steps that apply to that player).
  perPlayer: Array<{ playerId: string; name: string; isMe: boolean; done: number; required: number; ending: Ending }>;
  isComplete: boolean;
}

// One player's state for a step (squad mode has one mark per player).
export interface SquadMark {
  playerId: string;
  name: string;
  isMe: boolean;
  status: StepStatus;
  isComplete: boolean;
  isAvailable: boolean;
  isApplicable: boolean;
  // The step is on this player's target path, and that target.
  onPath: boolean;
  ending: Ending;
}

// Fields below are merged over all players: available if anyone can do it, complete if everyone has.
// `me` and `progress` are this browser's player.
export interface StepView extends QuestStepDefinition {
  // `notes` are the notes for this player's target ending.
  me: { isComplete: boolean; isAvailable: boolean; isApplicable: boolean; onPath: boolean; ending: Ending };
  squad: SquadMark[];
  quest: StoryQuestDefinition;
  progress: StepProgressRecord;
  // Available and required. The planner uses these.
  isActive: boolean;
  // Applies, is not done, and every requirement is satisfied.
  isAvailable: boolean;
  // False when a branch choice or the target endings rule the step out for every player.
  isApplicable: boolean;
  // On the target path of at least one player. The Journal hides the other steps.
  onPath: boolean;
  isComplete: boolean;
  // Titles of the unmet requirements, for display.
  waitingFor: string[];
}
