import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FLEA_KEY, FLEA_RAW_KEY, fleaIsLocked, fleaMarkTime, newestFleaMark } from '../src/lib/fleaMarket.ts';
import { modeView, replaceMode } from '../src/lib/playMode.ts';

const hour = 3_600_000;
const now = Date.parse('2026-12-29T08:00:00Z');
const iso = (at: number) => new Date(at).toISOString();

test('the newest valid mark wins across players, including when a clock is behind', () => {
  const players = [{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }];
  const progress = {
    a: { [FLEA_RAW_KEY]: { current_note: 'open', updated_at: iso(now) } },
    b: { [FLEA_RAW_KEY]: { current_note: 'locked', updated_at: iso(now - hour) } },
  };
  const mark = newestFleaMark(players, progress);
  assert.equal(mark?.player.id, 'a');
  assert.equal(fleaIsLocked(mark, '1'), false);
  progress.b[FLEA_RAW_KEY].updated_at = fleaMarkTime(mark, now - hour);
  assert.equal(fleaIsLocked(newestFleaMark(players, progress), '0'), true);
  progress.b[FLEA_RAW_KEY].updated_at = iso(now);
  assert.equal(newestFleaMark([...players].reverse(), progress)?.player.id, 'b');
  progress.b[FLEA_RAW_KEY].current_note = '{"locked":true}';
  assert.equal(newestFleaMark(players, progress)?.player.id, 'a');
  progress.a[FLEA_RAW_KEY].updated_at = 'invalid';
  assert.equal(newestFleaMark(players, progress), null);
});

test('legacy value is a fallback only, and the mark round trips with Seasonal records', () => {
  assert.equal(fleaIsLocked(null, null), true);
  assert.equal(fleaIsLocked(null, '1'), true);
  assert.equal(fleaIsLocked(null, '0'), false);
  assert.match(FLEA_RAW_KEY, /^[a-z0-9-]{1,160}$/);
  const record = { status: 'not_started', current_note: 'open', updated_at: iso(now) };
  const raw = { [FLEA_RAW_KEY]: record };
  assert.deepEqual(modeView(raw, 'seasonal'), { [FLEA_KEY]: record });
  assert.deepEqual(replaceMode({}, 'seasonal', modeView(raw, 'seasonal')), raw);
  assert.deepEqual(modeView(raw, 'regular'), {});
  assert.deepEqual(modeView(raw, 'pve'), {});
  assert.deepEqual(replaceMode(raw, 'regular', {}), raw);
});
