import { useSyncExternalStore } from 'react';
import { THEME_COLOR, THEME_KEY, parseTheme, resolveTheme, type ThemeChoice } from '../lib/theme';

// One theme for the whole app: the root attribute data-theme="dark" or "light" (src/design/tokens.css).
// CSS variables carry every colour (charts and map markers too), so a change needs no remount.
const listeners = new Set<() => void>();
const light = () => window.matchMedia('(prefers-color-scheme: light)');
const read = (): ThemeChoice => {
  try { return parseTheme(window.localStorage.getItem(THEME_KEY)); } catch { return 'dark'; }
};
let choice: ThemeChoice = 'dark';

function apply() {
  const theme = resolveTheme(choice, light().matches);
  document.documentElement.dataset.theme = theme;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', THEME_COLOR[theme]);
}

export function initTheme() {
  choice = read();
  apply();
  light().addEventListener('change', () => { if (choice === 'system') apply(); });
  // Another tab changed the choice.
  window.addEventListener('storage', (e) => { if (e.key === THEME_KEY) { choice = read(); apply(); listeners.forEach((l) => l()); } });
}

export function setTheme(next: ThemeChoice) {
  choice = next;
  try { window.localStorage.setItem(THEME_KEY, next); } catch { /* private mode: the choice lasts until reload */ }
  apply();
  listeners.forEach((l) => l());
}

export function useTheme(): [ThemeChoice, (c: ThemeChoice) => void] {
  const value = useSyncExternalStore((l) => { listeners.add(l); return () => listeners.delete(l); }, () => choice);
  return [value, setTheme];
}
