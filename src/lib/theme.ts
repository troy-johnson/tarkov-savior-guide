// Colour theme: Dark (default), Light, or System (follows the operating system). The choice is saved in this browser.
// index.html sets the same root attribute before the app renders, so the page does not flash. Keep the two in step.
export type ThemeChoice = 'dark' | 'light' | 'system';
export type Theme = 'dark' | 'light';

export const THEME_KEY = 'tarkov-savior-guide-theme';
export const THEME_CHOICES: Array<[ThemeChoice, string]> = [['dark', 'Dark'], ['light', 'Light'], ['system', 'System']];

export const parseTheme = (value: unknown): ThemeChoice => (value === 'light' || value === 'system' ? value : 'dark');

export const resolveTheme = (choice: ThemeChoice, systemLight: boolean): Theme =>
  choice === 'system' ? (systemLight ? 'light' : 'dark') : choice;

// The browser bar colour for each theme: the canvas colour from src/design/tokens.css.
export const THEME_COLOR: Record<Theme, string> = { dark: '#1c1f1c', light: '#f2efe6' };
