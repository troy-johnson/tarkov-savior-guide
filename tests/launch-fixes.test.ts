import assert from 'node:assert/strict';
import { test } from 'node:test';
import { packedKey } from '../src/lib/packed.ts';
import { numbersFor, pinNumbers } from '../src/lib/pinNumbers.ts';
import { advise } from '../src/lib/items.ts';

const step = (id: string, extra = {}) => ({ id, is_required: true, isApplicable: true, isComplete: false, pinned: true, ...extra });

test('a pin number does not change when a step is done or the list order changes', () => {
  const steps = [step('a'), step('b'), step('no-pin', { pinned: false }), step('optional', { is_required: false }), step('c')];
  const before = pinNumbers(steps, (s) => s.pinned);
  assert.deepEqual([...before], [['a', 1], ['b', 2], ['c', 3]]);
  const after = pinNumbers(steps.map((s) => (s.id === 'a' ? { ...s, isComplete: true } : s)), (s) => s.pinned);
  assert.deepEqual([...after], [...before]);
  assert.deepEqual([...numbersFor(after, [steps[4], steps[2], steps[1]])], [['c', 3], ['b', 2]]);
});

test('packed ticks: PvP keeps its old key, other modes are separate per player', () => {
  assert.equal(packedKey('run', 'Customs', 'regular', 'aaa'), 'tarkov-savior-guide-packed:run:Customs');
  const keys = ['regular', 'pve', 'seasonal'].flatMap((m) => ['aaa', 'bbb'].map((p) => packedKey('run', 'Customs', m, p)));
  assert.equal(new Set(keys).size, 5);
});

test('with the flea locked, advice names the trader even when the flea pays more', () => {
  const price: [number, number, number, number] = [90000, 80000, 20000, 0];
  assert.equal(advise([], price, 1, true, () => 'Therapist').verdict, 'sell-flea');
  const locked = advise([], price, 2, false, () => 'Therapist');
  assert.equal(locked.verdict, 'sell-trader');
  assert.equal(locked.perSlot, 10000);
  assert.doesNotMatch(locked.text, /flea/);
});
