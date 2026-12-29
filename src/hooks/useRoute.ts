import { useCallback, useEffect, useState } from 'react';
import { goalsTab, type GoalsTab } from '../lib/goalsTabs.ts';

// Hash routes: #/planner[/<map-slug>[/<step-id>]], #/raid/<map-slug>[/<step-id>], #/journal[/<chapter-id>[/<step-id>]], #/quests[/<map-slug>[/<task-id>]], #/intel, #/season, #/profit, #/guns[/<gun-id>], #/circle, #/goals, #/overview, #/tray, #/credits
export type Route =
  | { view: 'planner'; map?: string; step?: string }
  | { view: 'raid'; map: string; step?: string }
  | { view: 'journal'; chapter?: string; step?: string }
  | { view: 'quests'; map?: string; task?: string }
  | { view: 'intel' }
  | { view: 'season' }
  | { view: 'hideout' }
  | { view: 'items'; query?: string }
  | { view: 'profit' }
  | { view: 'guns'; gun?: string }
  | { view: 'circle' }
  | { view: 'goals'; tab?: GoalsTab }
  | { view: 'overview'; section?: 'warnings' }
  | { view: 'tray' }
  | { view: 'credits' }
  | { view: 'join'; squad: string };

export function parseRoute(hash: string): Route {
  const parts = hash.replace(/^#\/?/, '').split('/').filter(Boolean).map(decodeURIComponent);
  if (parts[0] === 'journal') return { view: 'journal', chapter: parts[1], step: parts[2] };
  if (parts[0] === 'quests') return { view: 'quests', map: parts[1], task: parts[2] };
  if (parts[0] === 'intel') return { view: 'intel' };
  if (parts[0] === 'season') return { view: 'season' };
  if (parts[0] === 'overview') return parts[1] === 'warnings' ? { view: 'overview', section: 'warnings' } : { view: 'overview' };
  if (parts[0] === 'hideout') return { view: 'hideout' };
  if (parts[0] === 'raid' && parts[1]) return { view: 'raid', map: parts[1], step: parts[2] };
  if (parts[0] === 'items') return { view: 'items', query: parts[1] };
  if (parts[0] === 'profit') return { view: 'profit' };
  if (parts[0] === 'guns') return { view: 'guns', gun: parts[1] };
  if (parts[0] === 'circle') return { view: 'circle' };
  if (parts[0] === 'goals') return parts[1] ? { view: 'goals', tab: goalsTab(parts[1]) } : { view: 'goals' };
  if (parts[0] === 'tray') return { view: 'tray' };
  if (parts[0] === 'credits') return { view: 'credits' };
  if (parts[0] === 'join' && parts[1]) return { view: 'join', squad: parts[1] };
  return { view: 'planner', map: parts[1], step: parts[2] };
}

export function routeHash(route: Route): string {
  const enc = (s?: string) => (s ? `/${encodeURIComponent(s)}` : '');
  if (route.view === 'journal') return `#/journal${enc(route.chapter)}${route.chapter ? enc(route.step) : ''}`;
  if (route.view === 'quests') return `#/quests${enc(route.map)}${route.map ? enc(route.task) : ''}`;
  if (route.view === 'intel') return '#/intel';
  if (route.view === 'season') return '#/season';
  if (route.view === 'overview') return `#/overview${enc(route.section)}`;
  if (route.view === 'hideout') return '#/hideout';
  if (route.view === 'raid') return `#/raid${enc(route.map)}${enc(route.step)}`;
  if (route.view === 'items') return `#/items${enc(route.query)}`;
  if (route.view === 'profit') return '#/profit';
  if (route.view === 'guns') return `#/guns${enc(route.gun)}`;
  if (route.view === 'circle') return '#/circle';
  if (route.view === 'goals') return `#/goals${enc(route.tab)}`;
  if (route.view === 'tray') return '#/tray';
  if (route.view === 'credits') return '#/credits';
  if (route.view === 'join') return `#/join/${encodeURIComponent(route.squad)}`;
  return `#/planner${enc(route.map)}${route.map ? enc(route.step) : ''}`;
}

export function useRoute() {
  const [route, setRoute] = useState<Route>(() => parseRoute(window.location.hash));
  useEffect(() => {
    const onHash = () => setRoute(parseRoute(window.location.hash));
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);
  const go = useCallback((next: Route) => {
    const hash = routeHash(next);
    if (window.location.hash !== hash) window.location.hash = hash;
  }, []);
  return { route, go };
}
