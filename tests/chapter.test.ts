import test from 'node:test';
import assert from 'node:assert/strict';
import { chapterChanges } from '../src/lib/chapter.ts';
import type { StepView } from '../src/types.ts';

test('chapter preview excludes completed, optional and other paths but includes linked steps', () => {
  const steps = ['required', 'optional', 'done', 'other', 'linked', 'unrelated'].map(id => ({
    id, quest_id: ['linked', 'unrelated'].includes(id) ? 'b' : 'a',
    is_required: id !== 'optional', linked_step_ids: id === 'linked' ? ['required'] : [],
    me: { isApplicable: id !== 'other', isComplete: id === 'done' },
  })) as StepView[];
  assert.deepEqual(chapterChanges(steps, 'a').map(s => s.id), ['required', 'linked']);
});
