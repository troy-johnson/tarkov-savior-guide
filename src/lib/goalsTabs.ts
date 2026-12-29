export const GOALS_TABS = [
  ['plans', 'Plans'],
  ['prestige', 'Prestige'],
  ['achievements', 'Achievements'],
] as const;

export type GoalsTab = typeof GOALS_TABS[number][0];

export function goalsTab(segment?: string): GoalsTab {
  return GOALS_TABS.find(([id]) => id === segment)?.[0] ?? 'plans';
}
