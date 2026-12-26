// One fixed number per story step on a map. The numbers follow the story order and count every required step with a
// pin, done or not, so both players see the same number in the planner and In raid, before and after a tick.
export function pinNumbers<T extends { id: string; is_required: boolean; isApplicable: boolean }>(allSteps: T[], hasPin: (s: T) => boolean): Map<string, number> {
  return new Map(allSteps.filter((s) => s.is_required && s.isApplicable && hasPin(s)).map((s, i) => [s.id, i + 1]));
}

// The numbers of the steps in `shown` only: locked and done steps keep their own icon.
export function numbersFor(all: Map<string, number>, shown: Array<{ id: string }>): Map<string, number> {
  return new Map(shown.flatMap((s) => (all.has(s.id) ? [[s.id, all.get(s.id)!] as [string, number]] : [])));
}
