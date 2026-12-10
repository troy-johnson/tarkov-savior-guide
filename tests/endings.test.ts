// Checks the target-ending paths in src/data/quests.json and src/lib/endings.ts. Run with `npm test`.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { evaluateSteps, isOnPath } from '../src/lib/dependencies.ts';
import { ENDINGS, TARGET_ENDING_KEY, evidenceNeed, notesFor, parseEnding, pathVerdict } from '../src/lib/endings.ts';
import { rawKey } from '../src/lib/playMode.ts';
import type { Ending, QuestStepDefinition } from '../src/types.ts';

type Step = QuestStepDefinition;
const data = JSON.parse(readFileSync(new URL('../src/data/quests.json', import.meta.url), 'utf8'));
const steps: Step[] = data.quests.flatMap((q: { id: string; steps: Step[] }) => q.steps.map((s) => ({ ...s, quest_id: q.id })));
const byId = new Map(steps.map((s) => [s.id, s]));
const KEEP = 'falling-skies--keep-the-armored-case';
const GIVE = 'falling-skies--give-the-armored-case-to-prapor';
const T = 'the-ticket--';
const ALL: Ending[] = ENDINGS.map(([e]) => e);
const critical = (notes: string) => /POINT OF NO RETURN|ENDS the Savior/i.test(notes);

// Completes every available step until nothing changes, as a player with this target would. Returns the done set
// and how many steps opened in each pass.
function completeAll(ending: Ending, exclude: Set<string>) {
  const done = new Set<string>();
  const waves: number[] = [];
  for (;;) {
    const states = evaluateSteps(steps, (id) => done.has(id), ending);
    const open = steps.filter((s) => states.get(s.id)!.isAvailable && !exclude.has(s.id)).map((s) => s.id);
    if (!open.length) return { done, waves };
    open.forEach((id) => done.add(id));
    waves.push(open.length);
  }
}
const requiredPerQuest = (ending: Ending, choice: string) => {
  const st = evaluateSteps(steps, (id) => id === choice, ending);
  const out: Record<string, number> = {};
  for (const s of steps) if (s.is_required && st.get(s.id)!.isApplicable) out[s.quest_id] = (out[s.quest_id] ?? 0) + 1;
  return out;
};

// Savior numbers from main before the endings were added (2026-12-09). They must not change.
const SAVIOR_BEFORE = {
  [KEEP]: {
    waves: [12, 18, 25, 19, 11, 24, 15, 12, 13, 10, 9, 8, 19, 4, 3, 8, 3, 7, 3, 3, 2, 3, 6, 2, 3, 1, 1, 1, 1, 1, 1, 1, 1, 1, 3, 1, 1, 1, 1, 3, 1, 1, 1, 3, 7, 1, 1, 1, 1, 3, 2, 1, 1, 1, 1, 7, 1, 1, 1, 2, 1, 2, 1, 1, 13],
    req: { tour: 27, 'falling-skies': 18, 'accidental-witness': 20, batya: 38, 'blue-fire': 11, boreas: 22, 'the-unheard': 27, 'they-are-already-here': 29, 'the-labyrinth': 6, 'the-ticket': 45 },
    applicable: 317,
  },
  [GIVE]: {
    waves: [12, 18, 25, 19, 11, 24, 15, 12, 13, 10, 9, 8, 19, 4, 3, 8, 3, 7, 3, 3, 2, 3, 6, 2, 3, 1, 1, 1, 1, 1, 1, 4, 1, 1, 1, 3, 1, 1, 1, 1, 3, 1, 1, 1, 3, 7, 1, 1, 1, 1, 3, 2, 1, 1, 1, 1, 7, 1, 1, 1, 2, 1, 2, 1, 1, 13],
    req: { tour: 27, 'falling-skies': 17, 'accidental-witness': 20, batya: 38, 'blue-fire': 11, boreas: 22, 'the-unheard': 27, 'they-are-already-here': 29, 'the-labyrinth': 6, 'the-ticket': 49 },
    applicable: 321,
  },
};

for (const [choice, other] of [[KEEP, GIVE], [GIVE, KEEP]] as const) {
  test(`Savior: counts and unlock order are unchanged (${choice === KEEP ? 'kept' : 'gave'} the case)`, () => {
    const before = SAVIOR_BEFORE[choice];
    assert.deepEqual(completeAll('savior', new Set([other])).waves, before.waves);
    assert.deepEqual(requiredPerQuest('savior', choice), before.req);
    const st = evaluateSteps(steps, (id) => id === choice, 'savior');
    assert.equal(steps.filter((s) => st.get(s.id)!.isApplicable).length, before.applicable);
    assert.equal(steps.filter((s) => st.get(s.id)!.isApplicable && critical(notesFor(s, 'savior'))).length, 3);
    // The default target is Savior.
    assert.deepEqual(completeAll(parseEnding(undefined), new Set([other])).waves, before.waves);
  });
}

test('only The Ticket has ending-specific steps, and every step id follows the Worker key rule', () => {
  for (const s of steps) {
    if (s.endings) assert.equal(s.quest_id, 'the-ticket', s.id);
    for (const e of s.endings ?? []) assert.ok(ALL.includes(e), `${s.id}: unknown ending ${e}`);
    assert.match(s.id, /^[a-z0-9-]{1,160}$/);
  }
  assert.ok(steps.filter((s) => s.quest_id === 'the-ticket').length > 120);
});

const FINAL: Record<Ending, string> = {
  savior: `${T}craft-the-reprogrammed-rfid-keycard-with-mr-kerman-s-hash-co`,
  fallen: `${T}fallen-craft-the-reprogrammed-rfid-keycard-with-prapor-s-hash-codes`,
  debtor: `${T}debtor-report-to-lightkeeper`,
  survivor: `${T}survivor-report-to-prapor`,
};
const ESCAPE = `${T}escape-from-tarkov`;

for (const ending of ALL) {
  for (const [choice, other] of [[KEEP, GIVE], [GIVE, KEEP]] as const) {
    test(`${ending}: the whole path can be done, with no step of another ending (${choice === KEEP ? 'kept' : 'gave'} the case)`, () => {
      const { done } = completeAll(ending, new Set([other]));
      const st = evaluateSteps(steps, (id) => done.has(id), ending);
      const stuck = steps.filter((s) => s.is_required && st.get(s.id)!.isApplicable && !done.has(s.id));
      assert.deepEqual(stuck.map((s) => s.id), []);
      for (const id of done) assert.ok(isOnPath(byId.get(id)!, ending), `${id} is not on the ${ending} path`);
      assert.ok(done.has(FINAL[ending]) && done.has(ESCAPE));
    });
  }
  test(`${ending}: the Terminal escape waits for the last step of the path`, () => {
    const { done } = completeAll(ending, new Set([GIVE, FINAL[ending]]));
    assert.ok(!done.has(ESCAPE));
    assert.ok(!done.has(`${T}arrive-at-the-entrance-pathway-to-the-port-terminal-2`));
  });
  test(`${ending}: a new profile has the same open steps as a Savior profile`, () => {
    const open = (e: Ending) => { const st = evaluateSteps(steps, () => false, e); return steps.filter((s) => st.get(s.id)!.isAvailable).map((s) => s.id); };
    assert.deepEqual(open(ending), open('savior'));
    assert.ok(!open(ending).some((id) => id.startsWith(T)));
  });
}

test('each path has its own points of no return', () => {
  const crit = (ending: Ending) => {
    const st = evaluateSteps(steps, (id) => id === KEEP, ending);
    return steps.filter((s) => st.get(s.id)!.isApplicable && critical(notesFor(s, ending))).map((s) => s.id.replace(T, ''));
  };
  assert.deepEqual(crit('survivor'), ['refuse-mr-kerman-s-offer']);
  assert.deepEqual(crit('fallen'), ['accept-mr-kerman-s-offer', 'refuse-to-find-dirt-on-terragroup-for-mr-kerman']);
  assert.deepEqual(crit('debtor'), ['accept-mr-kerman-s-offer', 'agree-to-find-dirt-on-terragroup-for-mr-kerman',
    'debtor-deliver-2-major-evidence-then-refuse-to-hand-in-more']);
});

test('required steps per ending in The Ticket', () => {
  const ticket = (ending: Ending, choice: string) => requiredPerQuest(ending, choice)['the-ticket'];
  assert.deepEqual(ALL.map((e) => [e, ticket(e, KEEP), ticket(e, GIVE)]),
    [['savior', 45, 49], ['fallen', 44, 44], ['debtor', 56, 60], ['survivor', 31, 27]]);
  // The other chapters are the same for every target.
  for (const e of ALL) {
    const { 'the-ticket': _a, ...rest } = requiredPerQuest(e, KEEP);
    const { 'the-ticket': _b, ...savior } = requiredPerQuest('savior', KEEP);
    assert.deepEqual(rest, savior);
  }
});

test('the case choice picks the Survivor price and the Fallen tasks', () => {
  const applies = (ending: Ending, choice: string, id: string) => evaluateSteps(steps, (x) => x === choice, ending).get(T + id)!.isApplicable;
  assert.equal(applies('survivor', GIVE, 'survivor-hand-over-300-000-000-roubles-to-prapor'), true);
  assert.equal(applies('survivor', KEEP, 'survivor-hand-over-300-000-000-roubles-to-prapor'), false);
  assert.equal(applies('survivor', KEEP, 'survivor-hand-over-500-000-000-roubles-to-prapor'), true);
  assert.equal(applies('survivor', GIVE, 'survivor-eliminate-any-50-targets-on-streets-of-tarkov'), false);
  assert.equal(applies('fallen', KEEP, 'fallen-hand-over-40-repair-kits-to-prapor'), true);
  assert.equal(applies('fallen', GIVE, 'fallen-hand-over-40-repair-kits-to-prapor'), false);
  assert.equal(applies('fallen', GIVE, 'fallen-hand-over-case-with-dangerous-cargo-to-prapor'), true);
});

test('Debtor hands in 2 major evidence, Savior 8', () => {
  const debtor = byId.get(`${T}debtor-deliver-2-major-evidence-then-refuse-to-hand-in-more`)!;
  const savior = byId.get(`${T}deliver-8-of-the-9-major-terragroup-evidence-to-mr-kerman`)!;
  assert.deepEqual(debtor.requires_min, { ...savior.requires_min, min: 2 });
  assert.deepEqual(ALL.map(evidenceNeed), [8, 0, 2, 0]);
});

test('warnings say whether a choice keeps or breaks the target', () => {
  const refuseDirt = byId.get(`${T}refuse-to-find-dirt-on-terragroup-for-mr-kerman`)!;
  const agreeDirt = byId.get(`${T}agree-to-find-dirt-on-terragroup-for-mr-kerman`)!;
  assert.equal(pathVerdict(agreeDirt, 'savior'), null);
  assert.deepEqual(pathVerdict(refuseDirt, 'fallen'), { keeps: true, text: 'Keeps your target ending: Fallen.' });
  assert.equal(pathVerdict(agreeDirt, 'fallen')!.keeps, false);
  assert.match(pathVerdict(refuseDirt, 'savior')!.text, /^Breaks your target ending: Savior\. This step is on the path to Fallen\.$/);
  assert.equal(pathVerdict(byId.get(`${T}accept-mr-kerman-s-offer`)!, 'debtor')!.keeps, true);
  // The talk before the choice tells a Fallen player to say no.
  const talk = byId.get(`${T}talk-to-mr-kerman-4`)!;
  assert.match(notesFor(talk, 'savior'), /MUST say yes/);
  assert.match(notesFor(talk, 'fallen'), /Say NO/);
});

test('the target is one record per game mode, with a key the Worker accepts', () => {
  for (const m of ['regular', 'pve', 'seasonal'] as const) assert.match(rawKey(m, TARGET_ENDING_KEY), /^[a-z0-9-]{1,160}$/);
  assert.equal(rawKey('regular', TARGET_ENDING_KEY), 'target-ending');
  assert.equal(parseEnding('fallen'), 'fallen');
  assert.equal(parseEnding('nonsense'), 'savior');
  assert.equal(parseEnding(''), 'savior');
});
