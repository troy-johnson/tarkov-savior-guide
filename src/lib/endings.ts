// Target ending: each player picks the story ending they work toward. The Ticket's steps carry `endings`
// (src/data/quests.json); steps of the other endings do not apply to that player (lib/dependencies.ts).
// Research and sources: docs/story-endings.md. No runtime imports, so the tests can load it directly.
import type { Ending } from '../types';

export const ENDINGS: Array<[Ending, string]> = [['savior', 'Savior'], ['fallen', 'Fallen'], ['debtor', 'Debtor'], ['survivor', 'Survivor']];
export const DEFAULT_ENDING: Ending = 'savior';
// Progress record per game mode (plain key in PvP, "pve--target-ending" in PvE). `current_note` holds the ending.
export const TARGET_ENDING_KEY = 'target-ending';

export const isEnding = (e: unknown): e is Ending => ENDINGS.some(([k]) => k === e);
export const endingLabel = (e: Ending) => ENDINGS.find(([k]) => k === e)?.[1] ?? 'Savior';
export const parseEnding = (note: string | undefined | null): Ending => (isEnding(note) ? note : DEFAULT_ENDING);

// One-line summary of each route after the case is open, for the picker.
export const ENDING_SUMMARY: Record<Ending, string> = {
  savior: "Accept Kerman's offer, agree to find dirt, hand in 8 of 9 major evidence, then Fence's assignments.",
  fallen: "Accept Kerman's offer, refuse to find dirt, then Prapor's tasks, the dangerous cargo case, and $1,000,000.",
  debtor: "Accept Kerman's offer, agree to find dirt, hand in only 2 major evidence, then Lightkeeper's tasks.",
  survivor: "Refuse Kerman's offer, then pay Prapor 300 or 500 million roubles (and his timed tasks if you kept the case).",
};

// Major evidence the route needs: Savior delivers 8 of 9, Debtor exactly 2, the others none.
export const evidenceNeed = (e: Ending) => (e === 'savior' ? 8 : e === 'debtor' ? 2 : 0);

type PathStep = { endings?: Ending[]; notes: string; notes_by_ending?: Partial<Record<Ending, string>> };

// The notes a player with this target sees.
export const notesFor = (step: PathStep, e: Ending) => step.notes_by_ending?.[e] ?? step.notes;

// What a point of no return means for the player's target. Null for a Savior target on the Savior path, so the
// Savior warnings stay as they were.
export function pathVerdict(step: Pick<PathStep, 'endings'>, e: Ending): { keeps: boolean; text: string } | null {
  const keeps = !step.endings || step.endings.includes(e);
  if (keeps && e === 'savior') return null;
  if (keeps) return { keeps, text: `Keeps your target ending: ${endingLabel(e)}.` };
  const on = (step.endings ?? []).map(endingLabel).join(', ');
  return { keeps, text: `Breaks your target ending: ${endingLabel(e)}. This step is on the path to ${on}.` };
}
