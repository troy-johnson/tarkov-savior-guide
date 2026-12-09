// Checks the squad progress difference on the Journal. Run with `npm test`.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { squadDelta, stepDiffers } from '../src/lib/squadDelta.ts';
import type { StepView } from '../src/types.ts';

const mark = (playerId: string, isComplete: boolean, isApplicable = true) => ({ playerId, name: playerId, isMe: playerId === 'Troy', status: isComplete ? 'done' : 'not_started', isComplete, isAvailable: !isComplete, isApplicable });
const step = (id: string, troy: boolean, brendan: boolean, opts: { required?: boolean; brendanApplies?: boolean } = {}) =>
  ({ id, title: id, is_required: opts.required ?? true, squad: [mark('Troy', troy), mark('Brendan', brendan, opts.brendanApplies ?? true)] }) as unknown as StepView;

test('lists the steps each player has done that the other has not', () => {
  const rows = squadDelta([step('a', true, false), step('b', true, true), step('c', false, true), step('d', true, false)]);
  assert.deepEqual(rows.map((r) => [r.ahead, r.behind, r.steps.map((s) => s.id)]), [['Troy', 'Brendan', ['a', 'd']], ['Brendan', 'Troy', ['c']]]);
});

test('skips optional steps and steps that do not apply to both players', () => {
  assert.deepEqual(squadDelta([step('a', true, false, { required: false }), step('b', true, false, { brendanApplies: false })]), []);
  assert.equal(stepDiffers(step('b', true, false, { brendanApplies: false })), false);
  assert.equal(stepDiffers(step('a', true, false)), true);
});

test('a solo player has no difference', () => {
  assert.deepEqual(squadDelta([{ id: 'a', title: 'a', is_required: true, squad: [mark('Troy', true)] } as unknown as StepView]), []);
});
