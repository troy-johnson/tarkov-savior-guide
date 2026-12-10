// Checks two-finger pinch zoom on the map. Run with `npm test`.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MAX_SCALE, pinchView } from '../src/lib/pinch.ts';

test('spreading the fingers to twice the distance doubles the zoom around their midpoint', () => {
  const v = pinchView({ scale: 1, x: 0, y: 0 }, { x: 90, y: 100 }, { x: 110, y: 100 }, { x: 80, y: 100 }, { x: 120, y: 100 });
  assert.equal(v.scale, 2);
  // The map point under the midpoint (100, 100) stays under it.
  assert.equal((100 - v.x) / v.scale, 100);
  assert.equal((100 - v.y) / v.scale, 100);
});

test('moving both fingers pans; zoom stays between 1 and 10', () => {
  const pan = pinchView({ scale: 2, x: -50, y: -50 }, { x: 0, y: 0 }, { x: 10, y: 0 }, { x: 30, y: 20 }, { x: 40, y: 20 });
  assert.deepEqual(pan, { scale: 2, x: -20, y: -30 });
  assert.equal(pinchView({ scale: 1, x: 0, y: 0 }, { x: 0, y: 0 }, { x: 100, y: 0 }, { x: 0, y: 0 }, { x: 10, y: 0 }).scale, 1);
  assert.equal(pinchView({ scale: 8, x: 0, y: 0 }, { x: 0, y: 0 }, { x: 10, y: 0 }, { x: 0, y: 0 }, { x: 100, y: 0 }).scale, MAX_SCALE);
});
