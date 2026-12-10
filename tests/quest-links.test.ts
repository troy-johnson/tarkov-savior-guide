// Checks the dependency links in src/data/quests.json. Run with `npm test` (Node 24 runs TypeScript directly).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { evaluateSteps, linkedStepIds, openPrerequisites } from '../src/lib/dependencies.ts';

type Step = {
  id: string;
  quest_id: string;
  title: string;
  is_required: boolean;
  requires?: string[];
  requires_min?: { min: number; step_ids: string[] };
  skip_if_done?: string[];
  only_if_done?: string[];
  linked_step_ids?: string[];
  major_evidence?: boolean;
};

const data = JSON.parse(readFileSync(new URL('../src/data/quests.json', import.meta.url), 'utf8'));
const steps: Step[] = data.quests.flatMap((q: { id: string; steps: Step[] }) => q.steps.map((s) => ({ ...s, quest_id: q.id })));
const ids = new Set(steps.map((s) => s.id));

const byTitle = (questId: string, title: string) => {
  const step = steps.find((s) => s.quest_id === questId && s.title === title);
  assert.ok(step, `missing step ${questId} / ${title}`);
  return step.id;
};
// The checks build StepView-like objects only from what evaluateSteps needs.
const evaluate = (done: Set<string>) => evaluateSteps(steps as never, (id) => done.has(id));
const keep = byTitle('falling-skies', 'Keep the armored case');
const give = byTitle('falling-skies', 'Give the armored case to Prapor');

// Completes every available step, again and again, until nothing changes. `exclude` steps are never completed.
function completeAll(exclude: Set<string>) {
  const done = new Set<string>();
  for (let changed = true; changed; ) {
    changed = false;
    const states = evaluate(done);
    for (const step of steps) {
      if (states.get(step.id)!.isAvailable && !exclude.has(step.id)) {
        done.add(step.id);
        changed = true;
      }
    }
  }
  return done;
}

test('step IDs are unique and every link points to a real step', () => {
  assert.equal(ids.size, steps.length);
  for (const step of steps) {
    const refs = [
      ...(step.requires ?? []),
      ...(step.requires_min?.step_ids ?? []),
      ...(step.skip_if_done ?? []),
      ...(step.only_if_done ?? []),
      ...(step.linked_step_ids ?? []),
    ];
    for (const ref of refs) assert.ok(ids.has(ref), `${step.id} links to missing step ${ref}`);
  }
});

test('a new profile can start Tour, but not Falling Skies or The Ticket', () => {
  const states = evaluate(new Set());
  const available = new Set(steps.filter((s) => states.get(s.id)!.isAvailable && s.is_required).map((s) => s.quest_id));
  assert.ok(available.has('tour'));
  assert.ok(!available.has('falling-skies'));
  assert.ok(!available.has('the-ticket'));
});

for (const [name, choice, other] of [['kept', keep, give], ['gave', give, keep]] as const) {
  test(`every required step can be reached when you ${name} the armored case`, () => {
    const done = completeAll(new Set([other]));
    assert.ok(done.has(choice));
    const states = evaluate(done);
    const stuck = steps.filter((s) => s.is_required && states.get(s.id)!.isApplicable && !done.has(s.id));
    assert.deepEqual(stuck.map((s) => `${s.quest_id} | ${s.title}`), []);
    assert.equal(states.get(other)!.isApplicable, false);
  });
}

test('the Prapor recovery steps apply only when you gave the case to Prapor', () => {
  const recovery = steps.filter((s) => s.only_if_done?.includes(give) && !(s as { endings?: string[] }).endings);
  assert.equal(recovery.length, 4);
  const kept = evaluate(new Set([keep]));
  const gave = evaluate(new Set([give]));
  for (const step of recovery) {
    assert.equal(kept.get(step.id)!.isApplicable, false);
    assert.equal(gave.get(step.id)!.isApplicable, true);
  }
});

test('evidence delivery needs any 8 of the 9 major evidence steps', () => {
  const deliver = byTitle('the-ticket', 'Deliver 8 of the 9 major TerraGroup evidence to Mr. Kerman');
  const evidence = steps.filter((s) => s.major_evidence).map((s) => s.id);
  assert.equal(evidence.length, 9);
  const others = steps.map((s) => s.id).filter((id) => id !== deliver && !evidence.includes(id));
  for (let skip = 0; skip < evidence.length; skip += 1) {
    const eight = new Set([...others, ...evidence.filter((_, i) => i !== skip)]);
    assert.equal(evaluate(eight).get(deliver)!.isAvailable, true, `fails without ${evidence[skip]}`);
    const seven = new Set([...others, ...evidence.filter((_, i) => i !== skip && i !== (skip + 1) % 9)]);
    assert.equal(evaluate(seven).get(deliver)!.isAvailable, false);
  }
});

test('the Lab hacking device stash is linked between Blue Fire and Boreas', () => {
  const blueFire = byTitle('blue-fire', 'Stash the local network hacking device in the server room in The Lab');
  const boreas = byTitle('boreas', 'Stash the local network hacking device in The Lab server room');
  assert.deepEqual(linkedStepIds(steps as never, blueFire), [boreas]);
  assert.deepEqual(linkedStepIds(steps as never, boreas), [blueFire]);
});

test('catching up: marking a step and its open earlier steps done makes the step reachable, without branch choices', () => {
  const branch = new Set(steps.filter((s) => s.skip_if_done || s.only_if_done).map((s) => s.id));
  for (const step of steps) {
    const pre = openPrerequisites(steps as never, step.id, () => false);
    assert.deepEqual(pre.filter((id) => branch.has(id)), [], `${step.id} pulls in a branch choice`);
    assert.ok(!pre.includes(step.id), `${step.id} lists itself`);
    const done = new Set(pre);
    // A step may still wait for a branch choice or an "any N of" group; it must not wait for a plain requirement.
    const plain = (step.requires ?? []).filter((id) => !done.has(id) && !branch.has(id) && evaluate(done).get(id)!.isApplicable);
    assert.deepEqual(plain, [], `${step.id} still waits for ${plain.join(', ')}`);
  }
  // Already-done steps are not listed again.
  const last = steps.filter((s) => s.quest_id === 'the-ticket').at(-1)!;
  const pre = openPrerequisites(steps as never, last.id, () => false);
  assert.ok(pre.length > 10);
  assert.deepEqual(openPrerequisites(steps as never, last.id, (id) => pre.includes(id)), []);
});
