// Checks the theme choice: parse, resolve, and that index.html uses the same storage key. Run with `npm test`.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { THEME_CHOICES, THEME_KEY, parseTheme, resolveTheme } from '../src/lib/theme.ts';

test('parse: dark is the default; only light and system are kept', () => {
  assert.equal(parseTheme(null), 'dark');
  assert.equal(parseTheme('nonsense'), 'dark');
  assert.equal(parseTheme('dark'), 'dark');
  assert.equal(parseTheme('light'), 'light');
  assert.equal(parseTheme('system'), 'system');
  assert.deepEqual(THEME_CHOICES.map(([k]) => k), ['dark', 'light', 'system']);
});

test('resolve: system follows the operating system, the others ignore it', () => {
  assert.equal(resolveTheme('system', true), 'light');
  assert.equal(resolveTheme('system', false), 'dark');
  assert.equal(resolveTheme('dark', true), 'dark');
  assert.equal(resolveTheme('light', false), 'light');
});

test('index.html sets the theme before the app with the same key', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const script = html.indexOf(`localStorage.getItem('${THEME_KEY}')`);
  assert.ok(script > 0, 'index.html reads the theme key');
  assert.ok(script < html.indexOf('rel="stylesheet"') && script < html.indexOf('src="/src/main.tsx"'), 'the theme script runs before styles and the app');
});
