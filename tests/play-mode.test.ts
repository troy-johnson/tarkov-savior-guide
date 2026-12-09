// Checks the per-mode progress keys. Run with `npm test`.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PLAY_MODE_KEY, modeView, rawKey, replaceMode, splitKey } from '../src/lib/playMode.ts';

const STEP_ID = /^[a-z0-9-]{1,160}$/; // the Worker's key rule (worker/src/index.ts)

test('keys: PvP stays plain, PvE and Seasonal get a prefix the Worker accepts', () => {
  assert.equal(rawKey('regular', 'tour--x'), 'tour--x');
  assert.equal(rawKey('pve', 'task-0123456789abcdef01234567'), 'pve--task-0123456789abcdef01234567');
  for (const k of [rawKey('pve', 'levels'), rawKey('seasonal', 'hideout'), PLAY_MODE_KEY]) assert.match(k, STEP_ID);
  assert.deepEqual(splitKey('seasonal--levels'), { mode: 'seasonal', id: 'levels' });
  assert.equal(splitKey(PLAY_MODE_KEY), null);
});

test('views and replace keep the other modes', () => {
  const raw = { a: 1, 'pve--a': 2, 'pve--b': 3, 'seasonal--a': 4, [PLAY_MODE_KEY]: 9 };
  assert.deepEqual(modeView(raw, 'regular'), { a: 1 });
  assert.deepEqual(modeView(raw, 'pve'), { a: 2, b: 3 });
  assert.deepEqual(replaceMode(raw, 'pve', { c: 5 }), { a: 1, 'seasonal--a': 4, [PLAY_MODE_KEY]: 9, 'pve--c': 5 });
  assert.deepEqual(replaceMode(raw, 'regular', {}), { 'pve--a': 2, 'pve--b': 3, 'seasonal--a': 4, [PLAY_MODE_KEY]: 9 });
});
