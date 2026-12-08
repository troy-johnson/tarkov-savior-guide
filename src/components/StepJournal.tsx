import { useEffect, useMemo, useRef, useState } from 'react';
import { itemRefs, stepField, type StepImage } from '../data/fieldData';
import type { StepStatus, StepView, StoryQuestView } from '../types';
import { statusLabel } from './dashboard/dashboardData';

export type StepActions = {
  setStatus: (stepId: string, status: StepStatus) => Promise<void>;
  updateStep: (stepId: string, changes: { status?: StepStatus; current_note?: string }) => Promise<void>;
  setSubstep: (stepId: string, key: string, checked: boolean) => void;
};

type Stage = { key: string; steps: StepView[] };

// A stage is a run of steps with the same requirements: the game shows them together.
export function stagesOf(quest: StoryQuestView): Stage[] {
  const stages: Stage[] = [];
  let prevKey = '';
  for (const step of quest.steps) {
    const key = JSON.stringify([step.requires ?? [], step.requires_min ?? null]);
    if (key !== prevKey || stages.length === 0) {
      stages.push({ key: `${quest.id}:${stages.length}`, steps: [] });
      prevKey = key;
    }
    stages[stages.length - 1].steps.push(step);
  }
  return stages;
}

// Optional steps directly after a required step are its sub-objectives, as the game indents them.
function nest(steps: StepView[]) {
  const rows: Array<{ step: StepView; subs: StepView[] }> = [];
  for (const step of steps) {
    if (!step.is_required && rows.length > 0 && step.title.startsWith('(Optional)')) {
      rows[rows.length - 1].subs.push(step);
    } else {
      rows.push({ step, subs: [] });
    }
  }
  return rows;
}

function Lightbox({ image, onClose }: { image: StepImage | null; onClose: () => void }) {
  if (!image) return null;
  return (
    <div className="lightbox" role="dialog" aria-label={image.caption || 'Image'} onClick={onClose}>
      <figure>
        <img src={image.full} alt={image.caption} referrerPolicy="no-referrer" />
        {image.caption ? <figcaption>{image.caption}</figcaption> : null}
      </figure>
    </div>
  );
}

function ItemChecks({ step, kind, actions }: { step: StepView; kind: 'bring' | 'get'; actions: StepActions }) {
  const labels = kind === 'bring' ? step.required_items : step.items_to_obtain;
  if (labels.length === 0) return null;
  return (
    <div className="item-checks">
      <span className="meta-label">{kind === 'bring' ? 'Bring' : 'Pick up / read'}</span>
      <ul>
        {labels.map((label) => {
          const key = `${kind}:${label}`;
          const checked = Boolean(step.progress.substeps?.[key]);
          const refs = itemRefs(label);
          const icon = refs.find((ref) => ref.icon)?.icon;
          return (
            <li key={key} className={checked ? 'is-checked' : ''}>
              <label>
                <input type="checkbox" checked={checked} onChange={(event) => actions.setSubstep(step.id, key, event.target.checked)} />
                {icon ? <img className="item-icon" src={icon} alt="" referrerPolicy="no-referrer" loading="lazy" /> : <span className="item-icon item-icon--blank" />}
                <span>{label}</span>
              </label>
              {refs[0] ? (
                <a className="item-wiki" href={refs[0].wiki} target="_blank" rel="noreferrer" title="Open on the wiki">wiki</a>
              ) : null}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function Objective({ step, subs, actions, selected, onImage, compact }: {
  step: StepView;
  subs: StepView[];
  actions: StepActions;
  selected: boolean;
  onImage: (image: StepImage) => void;
  compact?: boolean;
}) {
  const field = stepField(step.id);
  const done = step.progress.status === 'done';
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (selected) ref.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [selected]);

  return (
    <div ref={ref} className={`objective${done ? ' is-done' : ''}${step.isAvailable ? ' is-available' : ''}${step.isApplicable ? '' : ' is-na'}${selected ? ' is-selected' : ''}`}>
      <label className="objective__head">
        <input type="checkbox" checked={done} onChange={(event) => void actions.setStatus(step.id, event.target.checked ? 'done' : 'not_started')} />
        <span className="objective__title">{step.title}</span>
      </label>
      <div className="objective__chips">
        {step.map ? <span className="chip">{step.map}</span> : null}
        {step.major_evidence ? <span className="chip chip--ev">Major evidence</span> : null}
        {step.time_gate ? <span className="chip chip--wait">Wait {step.time_gate}</span> : null}
        {!step.isApplicable ? <span className="chip">Does not apply (branch choice)</span> : null}
        {step.progress.status === 'in_progress' ? <span className="chip chip--prog">In progress</span> : null}
        {field.pins?.length ? <span className="chip">Map pin</span> : null}
      </div>
      {step.isApplicable && !done && step.waitingFor.length > 0 ? <p className="objective__waiting">Waiting for: {step.waitingFor.join(' · ')}</p> : null}

      {subs.length > 0 ? (
        <ul className="objective__subs">
          {subs.map((sub) => (
            <li key={sub.id}>
              <label>
                <input type="checkbox" checked={sub.progress.status === 'done'} onChange={(event) => void actions.setStatus(sub.id, event.target.checked ? 'done' : 'not_started')} />
                <span>{sub.title.replace('(Optional) ', '')}</span>
                <em>optional</em>
              </label>
            </li>
          ))}
        </ul>
      ) : null}

      {!compact ? (
        <>
          <ItemChecks step={step} kind="bring" actions={actions} />
          <ItemChecks step={step} kind="get" actions={actions} />
          {step.notes ? <p className="objective__notes">{step.notes}</p> : null}
          {field.guide ? (
            <details className="objective__guide">
              <summary>Guide: {field.guide.section}</summary>
              <p>{field.guide.text}</p>
              <a href={field.guide.url} target="_blank" rel="noreferrer">Read on the wiki</a>
            </details>
          ) : null}
          {field.guide?.images.length ? (
            <div className="objective__images">
              {field.guide.images.map((image) => (
                <button key={image.thumb} type="button" onClick={() => onImage(image)} title={image.caption}>
                  <img src={image.thumb} alt={image.caption} referrerPolicy="no-referrer" loading="lazy" />
                  {image.caption ? <span>{image.caption}</span> : null}
                </button>
              ))}
            </div>
          ) : null}
          <div className="objective__controls">
            <select value={step.progress.status} onChange={(event) => void actions.setStatus(step.id, event.target.value as StepStatus)} aria-label="Step state">
              {(['not_started', 'in_progress', 'blocked', 'done'] as StepStatus[]).map((status) => (
                <option key={status} value={status}>{statusLabel[status]}</option>
              ))}
            </select>
            <textarea
              rows={1}
              value={step.progress.current_note}
              placeholder="Your note"
              onChange={(event) => void actions.updateStep(step.id, { current_note: event.target.value })}
            />
          </div>
        </>
      ) : null}
    </div>
  );
}

export function StepJournal({ quest, actions, selectedStepId }: { quest: StoryQuestView; actions: StepActions; selectedStepId?: string | null }) {
  const [image, setImage] = useState<StepImage | null>(null);
  const stages = useMemo(() => stagesOf(quest), [quest]);
  const isStageDone = (stage: Stage) => stage.steps.every((s) => s.isComplete || !s.isApplicable || !s.is_required);
  const isStageOpen = (stage: Stage) => stage.steps.some((s) => s.isAvailable);
  const done = stages.filter((stage) => isStageDone(stage) && !isStageOpen(stage));
  const current = stages.filter((stage) => isStageOpen(stage));
  const locked = stages.filter((stage) => !isStageDone(stage) && !isStageOpen(stage));
  const hasSelected = (stage: Stage) => stage.steps.some((s) => s.id === selectedStepId);

  return (
    <article className="journal">
      <header className="journal__head">
        <div>
          <p className="meta-label">Chapter {quest.sort_order}</p>
          <h2>{quest.title}</h2>
          <p className="journal__summary">{quest.summary}</p>
        </div>
        <div className={`journal__state${quest.isComplete ? ' is-complete' : ''}`}>
          {quest.isComplete ? 'COMPLETE' : 'ACTIVE'}
          <span>{quest.completedSteps}/{quest.requiredSteps} required</span>
        </div>
      </header>

      {done.length > 0 ? (
        <section className="journal__section">
          <h3>Journal: earlier entries</h3>
          {done.map((stage) => (
            <details key={stage.key} className="journal__entry" open={hasSelected(stage)}>
              <summary>
                <span className="tick">✓</span>
                {stage.steps.filter((s) => s.is_required).map((s) => s.title).join(' · ') || stage.steps[0].title}
              </summary>
              {nest(stage.steps).map(({ step, subs }) => (
                <Objective key={step.id} step={step} subs={subs} actions={actions} selected={step.id === selectedStepId} onImage={setImage} />
              ))}
            </details>
          ))}
        </section>
      ) : null}

      {current.length > 0 ? (
        <section className="journal__section journal__section--current">
          <h3>Current objectives</h3>
          {current.map((stage) => (
            <div key={stage.key} className="journal__stage">
              {nest(stage.steps).map(({ step, subs }) => (
                <Objective key={step.id} step={step} subs={subs} actions={actions} selected={step.id === selectedStepId} onImage={setImage} />
              ))}
            </div>
          ))}
        </section>
      ) : null}

      {locked.length > 0 ? (
        <section className="journal__section">
          <h3>Later ({locked.reduce((n, s) => n + s.steps.filter((x) => x.is_required && x.isApplicable).length, 0)} required steps locked)</h3>
          {locked.map((stage) => (
            <details key={stage.key} className="journal__entry journal__entry--locked" open={hasSelected(stage)}>
              <summary>
                <span className="tick tick--lock">🔒</span>
                {stage.steps.filter((s) => s.is_required && s.isApplicable).map((s) => s.title).join(' · ') || stage.steps[0].title}
              </summary>
              {nest(stage.steps).map(({ step, subs }) => (
                <Objective key={step.id} step={step} subs={subs} actions={actions} selected={step.id === selectedStepId} onImage={setImage} />
              ))}
            </details>
          ))}
        </section>
      ) : null}

      <Lightbox image={image} onClose={() => setImage(null)} />
    </article>
  );
}
