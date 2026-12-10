import type { Ending, QuestStepDefinition } from '../types';

export type StepState = {
  isApplicable: boolean;
  isDone: boolean;
  isAvailable: boolean;
  waitingFor: string[];
};

// True when the step is on the path to `ending` (a step without `endings` is on every path).
export const isOnPath = (step: Pick<QuestStepDefinition, 'endings'>, ending: Ending) => !step.endings || step.endings.includes(ending);

// Works out, for every step, whether it applies, whether it is done, and whether its requirements are met.
// `isDone` reads the saved status; a step that does not apply counts as satisfied for the steps that require it.
// `ending` is the player's target ending: steps of the other endings do not apply.
export function evaluateSteps(steps: QuestStepDefinition[], isDoneById: (stepId: string) => boolean, ending: Ending = 'savior'): Map<string, StepState> {
  const byId = new Map(steps.map((step) => [step.id, step]));
  const done = (id: string) => isDoneById(id);

  const applicable = (step: QuestStepDefinition) =>
    isOnPath(step, ending) && !(step.skip_if_done ?? []).some(done) && (step.only_if_done ?? []).every(done);

  const satisfied = (id: string) => {
    const step = byId.get(id);
    return done(id) || (step ? !applicable(step) : true);
  };

  const result = new Map<string, StepState>();
  for (const step of steps) {
    const isApplicable = applicable(step);
    const isDone = done(step.id);
    const waitingFor = (step.requires ?? []).filter((id) => !satisfied(id)).map((id) => byId.get(id)?.title ?? id);

    if (step.requires_min) {
      const count = step.requires_min.step_ids.filter(done).length;
      if (count < step.requires_min.min) {
        waitingFor.push(`${step.requires_min.min} of ${step.requires_min.step_ids.length} linked steps (${count} done)`);
      }
    }

    result.set(step.id, {
      isApplicable,
      isDone,
      isAvailable: isApplicable && !isDone && waitingFor.length === 0,
      waitingFor,
    });
  }

  return result;
}

// Step IDs whose status must change together with `stepId` (linked steps, both directions).
export function linkedStepIds(steps: QuestStepDefinition[], stepId: string): string[] {
  const ids = new Set<string>();
  for (const step of steps) {
    if (step.id === stepId) {
      (step.linked_step_ids ?? []).forEach((id) => ids.add(id));
    } else if ((step.linked_step_ids ?? []).includes(stepId)) {
      ids.add(step.id);
    }
  }
  ids.delete(stepId);
  return [...ids];
}

// Steps that must be done before `stepId` and are not done yet, following `requires` links back through the chain.
// Steps that do not apply (the other side of a branch choice) are left out. "Any N of" links (requires_min) are
// not followed, because the player chose which ones to do.
export function openPrerequisites(steps: QuestStepDefinition[], stepId: string, isDoneById: (stepId: string) => boolean, ending: Ending = 'savior'): string[] {
  const byId = new Map(steps.map((step) => [step.id, step]));
  const states = evaluateSteps(steps, isDoneById, ending);
  const out = new Set<string>();
  const visit = (id: string) => {
    for (const req of byId.get(id)?.requires ?? []) {
      const st = states.get(req);
      if (out.has(req) || !st || st.isDone || !st.isApplicable) continue;
      out.add(req);
      visit(req);
    }
  };
  visit(stepId);
  return [...out];
}
