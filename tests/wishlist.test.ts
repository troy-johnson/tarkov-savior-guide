import test from 'node:test';
import assert from 'node:assert/strict';
import { wishes, wishKey } from '../src/lib/wishlist.ts';

test('wishlist keeps separate counts and ignores cleared, invalid and other mode records', () => {
  const id = '5448ba0b4bdc2d02308b456c';
  const key = wishKey(id);
  const players = ['a', 'b'].map(id => ({ id, name: id }));
  const progress = { a: { [key]: { current_note: '2' } }, b: { [key]: { current_note: '3' }, ['pve--' + key]: { current_note: '4' } } };
  assert.deepEqual(wishes(players, progress).get(id)?.map(p => p.count), [2, 3]);
  progress.a[key].current_note = '';
  assert.equal(wishes(players, progress).get(id)?.[0].id, 'b');
  progress.b[key].current_note = '-1';
  assert.equal(wishes(players, progress).size, 0);
});
