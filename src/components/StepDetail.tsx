import { stepField } from '../data/fieldData';
import { endingLabel } from '../lib/endings';
import type { StepStatus, StepView } from '../types';
import { Caution, Checkbox, Chip, CriticalWarning, ItemChecklist, PhotoGrid, SquadTicks, StatusSegmented, noteLevel, stepCheckState } from './ui';

export type StepActions = {
  setStatus: (step: StepView, status: StepStatus, playerId?: string) => void;
  setSubstep: (stepId: string, key: string, checked: boolean) => void;
  setNote: (stepId: string, note: string) => void;
};

// Optional steps right after a required step are its sub-objectives, as the game indents them.
// Steps on nobody's target path are skipped.
export function subObjectives(step: StepView, allQuestSteps: StepView[]) {
  const questSteps = allQuestSteps.filter((s) => s.onPath);
  const i = questSteps.findIndex((s) => s.id === step.id);
  const subs: StepView[] = [];
  for (let j = i + 1; j < questSteps.length && !questSteps[j].is_required && questSteps[j].title.startsWith('(Optional)'); j += 1) {
    subs.push(questSteps[j]);
  }
  return step.is_required ? subs : [];
}

export function StepChips({ step, showChapter }: { step: StepView; showChapter?: boolean }) {
  const pins = stepField(step.id).pins?.length ?? 0;
  return (
    <div className="chips">
      {step.map ? <Chip>{step.map}</Chip> : null}
      {showChapter ? <Chip>{step.quest.title}</Chip> : null}
      {step.major_evidence ? <Chip kind="ev">Major evidence</Chip> : null}
      {step.time_gate ? <Chip kind="wait">Wait {step.time_gate}</Chip> : null}
      {!step.me.onPath ? <Chip kind="na">Not on your path ({(step.endings ?? []).map(endingLabel).join(', ')})</Chip>
        : !step.me.isApplicable ? <Chip kind="na">Does not apply (branch choice)</Chip> : null}
      {step.isApplicable && step.progress.status === 'in_progress' ? <Chip kind="prog">In progress</Chip> : null}
      {step.isComplete ? <Chip kind="done">Done</Chip> : null}
      {step.isApplicable && !step.isComplete && !step.isAvailable ? <Chip kind="locked">Locked</Chip> : null}
      {step.linked_step_ids?.length ? <Chip>Linked step</Chip> : null}
      {!pins && step.map && !step.isComplete ? <Chip>no pin</Chip> : null}
    </div>
  );
}

// The body of a step: everything below the title row.
export function StepBody({ step, questSteps, allSteps, actions }: { step: StepView; questSteps: StepView[]; allSteps: StepView[]; actions: StepActions }) {
  const field = stepField(step.id);
  const subs = subObjectives(step, questSteps);
  const level = noteLevel(step.notes);
  const unlocks = allSteps.filter((s) => (s.requires ?? []).includes(step.id) && !s.isComplete).slice(0, 3);

  return (
    <div className="step-body">
      {subs.length ? (
        <div className="detail-block">
          <div className="label">Optional sub-objectives</div>
          <div className="subs">
            {subs.map((sub) => (
              <div key={sub.id} className={`subrow${sub.isComplete ? ' done' : ''}`}>
                <Checkbox small state={stepCheckState(sub)} label={sub.title} onChange={(c) => actions.setStatus(sub, c ? 'done' : 'not_started')} />
                <span>{sub.title.replace('(Optional) ', '')}</span>
              </div>
            ))}
          </div>
        </div>
      ) : null}

      <ItemChecklist step={step} kind="bring" onToggle={(key, c) => actions.setSubstep(step.id, key, c)} />
      <ItemChecklist step={step} kind="get" onToggle={(key, c) => actions.setSubstep(step.id, key, c)} />

      {step.notes && level === 'caution' ? <Caution notes={step.notes} /> : null}
      {step.notes && level === 'plain' ? <div className="note small">{step.notes}</div> : null}

      {step.isApplicable && !step.isComplete && step.waitingFor.length ? (
        <div className="detail-block">
          <div className="label">Waiting for</div>
          <ul className="waiting">{step.waitingFor.map((w) => <li key={w}>{w}</li>)}</ul>
        </div>
      ) : null}

      {field.guide ? (
        <div className="detail-block">
          <div className="label">Guide</div>
          <p className="guide">{field.guide.text}</p>
          <PhotoGrid images={field.guide.images} />
          <a className="small" href={field.guide.url} target="_blank" rel="noreferrer">Read this section on the wiki</a>
        </div>
      ) : null}

      <div className="detail-block">
        <div className="label">Status</div>
        <StatusSegmented value={step.progress.status} onChange={(s) => actions.setStatus(step, s)} />
      </div>
      <div className="detail-block">
        <label className="label" htmlFor={`note-${step.id}`}>Your note</label>
        <textarea
          id={`note-${step.id}`}
          className="notefield"
          rows={3}
          value={step.progress.current_note}
          placeholder="Saved as you type"
          onChange={(e) => actions.setNote(step.id, e.target.value)}
        />
      </div>
      {unlocks.length ? (
        <p className="small muted">Ticks save at once. This step helps unlock: {unlocks.map((s) => s.title).join(' · ')}.</p>
      ) : null}
    </div>
  );
}

// Full step detail with title row (used in the map side sheet).
export function StepDetail({ step, questSteps, allSteps, actions }: { step: StepView; questSteps: StepView[]; allSteps: StepView[]; actions: StepActions }) {
  const level = noteLevel(step.notes);
  return (
    <article className="step-detail">
      {level === 'critical' && !step.isComplete ? <CriticalWarning notes={step.notes} step={step} /> : null}
      <div className="step-title">
        <Checkbox state={stepCheckState(step)} label={`Mark done: ${step.title}`} onChange={(c) => actions.setStatus(step, c ? 'done' : 'not_started')} />
        <h2 className="h2">{step.title}</h2>
      </div>
      {step.squad.length > 1 ? <div className="squadline"><span className="label">Squad</span><SquadTicks step={step} onToggle={(p, d) => actions.setStatus(step, d ? 'done' : 'not_started', p)} /></div> : null}
      <StepChips step={step} showChapter />
      <StepBody step={step} questSteps={questSteps} allSteps={allSteps} actions={actions} />
    </article>
  );
}
