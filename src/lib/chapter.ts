import type { StepView } from '../types';

export function chapterChanges(steps: StepView[], chapter: string) {
  const required = steps.filter(s => s.quest_id === chapter && s.is_required && s.me.isApplicable && !s.me.isComplete);
  const ids = new Set(required.map(s => s.id));
  const links = new Set(required.flatMap(s => s.linked_step_ids ?? []));
  return steps.filter(s => !s.me.isComplete && s.me.isApplicable &&
    (ids.has(s.id) || links.has(s.id) || s.linked_step_ids?.some(id => ids.has(id))));
}
