import type { StepView } from '../types';

// Where squad members' story progress differs: for each pair of players, the required steps one has done and the
// other has not (only steps that apply to both, so a different branch choice does not count).
export type DeltaRow = { aheadId: string; ahead: string; behindId: string; behind: string; steps: StepView[] };

export function squadDelta(steps: StepView[]): DeltaRow[] {
  const players = steps[0]?.squad ?? [];
  const rows: DeltaRow[] = [];
  for (const a of players) {
    for (const b of players) {
      if (a.playerId === b.playerId) continue;
      const diff = steps.filter((s) => {
        if (!s.is_required) return false;
        const ma = s.squad.find((m) => m.playerId === a.playerId);
        const mb = s.squad.find((m) => m.playerId === b.playerId);
        return !!ma && !!mb && ma.isApplicable && mb.isApplicable && ma.isComplete && !mb.isComplete;
      });
      if (diff.length) rows.push({ aheadId: a.playerId, ahead: a.name, behindId: b.playerId, behind: b.name, steps: diff });
    }
  }
  return rows;
}

// True when the squad's marks for one step differ (someone done, someone not).
export const stepDiffers = (s: StepView) => {
  const marks = s.squad.filter((m) => m.isApplicable);
  return marks.length > 1 && marks.some((m) => m.isComplete) && marks.some((m) => !m.isComplete);
};
