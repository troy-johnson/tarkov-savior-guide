import type { Route } from '../hooks/useRoute';
import type { PlayMode } from './playMode';

type PageView = Exclude<Route['view'], 'raid' | 'tray' | 'credits' | 'join'>;
type NavPage = { view: PageView; href: `#/${PageView}`; label: string; description: string };

export type NavGroup = {
  id: 'raid' | 'quests' | 'gear' | 'hideout' | 'seasonal';
  label: string;
  pages: readonly [NavPage, ...NavPage[]];
};

function page(view: PageView, label: string, description: string): NavPage {
  return { view, href: `#/${view}`, label, description };
}

const raid: NavGroup = {
  id: 'raid', label: 'Raid',
  pages: [
    page('planner', 'Planner', 'Pick a map and see what to do there.'),
    page('intel', 'Intel', 'Check bosses, events, and raid clocks.'),
  ],
};
const quests: NavGroup = {
  id: 'quests',
  label: 'Quests',
  pages: [
    page('quests', 'Quests', 'Find and track trader quests.'),
    page('journal', 'Story', 'Follow chapters and mark steps done.'),
    page('goals', 'Goals', 'Plan milestones and track achievements.'),
    page('overview', 'Overview', 'See your total Story and quest progress.'),
  ],
};
const gear: NavGroup = {
  id: 'gear', label: 'Gear',
  pages: [page('items', 'Items', 'Check what to keep or sell.'), page('guns', 'Guns', 'Compare and customize builds.')],
};
const hideout: NavGroup = {
  id: 'hideout', label: 'Hideout',
  pages: [
    page('hideout', 'Stations', 'Track upgrades, materials, and timers.'),
    page('profit', 'Profit', 'Compare craft profits.'),
    page('circle', 'Circle', 'Find items for a Cultist Circle ritual.'),
  ],
};
const seasonal = page('season', 'Seasonal', 'Read the rules and plan your perks.');
const questsWithSeason: NavGroup = { ...quests, pages: [...quests.pages, seasonal] };
const seasonGroup: NavGroup = { id: 'seasonal', label: seasonal.label, pages: [seasonal] };

export function navGroups(mode: PlayMode): readonly NavGroup[] {
  return mode === 'seasonal' ? [raid, quests, gear, hideout, seasonGroup] : [raid, questsWithSeason, gear, hideout];
}

export function currentGroup(route: Route, mode: PlayMode): NavGroup | undefined {
  return navGroups(mode).find(group => group.pages.some(p => p.view === route.view));
}
