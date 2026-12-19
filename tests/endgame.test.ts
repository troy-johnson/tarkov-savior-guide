import test from 'node:test';
import assert from 'node:assert/strict';
import base from '../src/data/trader-tasks.json' with { type: 'json' };
import diff from '../src/data/trader-tasks-pve.json' with { type: 'json' };
import { applyTaskDiff, taskKey, type TraderTaskFile, type TraderTaskDiff } from '../src/lib/traderTasks.ts';
import { ACCESS, endgame, lightSteps } from '../src/lib/endgame.ts';
import type { StepProgressRecord } from '../src/types.ts';

const data = base as TraderTaskFile;
const row: StepProgressRecord = { step_id: '', status: 'not_started', run_id: 'test', current_note: '', updated_at: '' };
for (const mode of [data, applyTaskDiff(data, diff as TraderTaskDiff)]) {
  test(`${mode.mode}: Collector links to its prerequisites and distinct item checks`, () => {
    const plan = endgame(mode, {});
    assert.ok(plan.collector && plan.items.length && plan.quests.length);
    for (const r of plan.collector.requires ?? []) assert.ok(plan.quests.some(q => q.task.id === r.task));
    assert.equal(new Set(plan.items.map(i => i.id)).size, plan.items.length);
    assert.ok(plan.items.length + 1 <= 60);
    const first = plan.quests[0].task;
    const updated = endgame(mode, {
      [taskKey(first.id)]: { ...row, status: 'done' },
      [plan.key]: { ...row, substeps: { [plan.items[0].id]: true } },
    });
    assert.ok(updated.quests[0].state.isDone);
    assert.ok(updated.checked(plan.key, plan.items[0].id));
    assert.equal(updated.kappaDone, false);
  });
}
test('loyalty targets differ and manual Lightkeeper checks preserve story status', () => {
  const mechanic = Object.keys(data.traders).find(id => data.traders[id].name === 'Mechanic')!;
  const plan = endgame(data, {
    levels: { ...row, current_note: JSON.stringify({ ll: { [mechanic]: 3 } }) },
    [ACCESS]: { ...row, substeps: { lighthouse: true } },
  });
  assert.equal(plan.lightTraders.filter(t => t.met).length, 1);
  assert.equal(plan.kappaTraders.filter(t => t.met).length, 0);
  assert.equal(plan.access, false);
  assert.ok(plan.checked(ACCESS, lightSteps[0][0]));
  assert.equal(plan.lightTraders.length, 7);
});
