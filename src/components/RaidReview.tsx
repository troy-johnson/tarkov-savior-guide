import { useEffect, useRef, useState } from 'react';
import { linkedStepIds } from '../lib/dependencies';
import { taskKey, type TraderTask } from '../lib/traderTasks';
import type { StepView } from '../types';
import { noteLevel } from './ui';

export function RaidReview({ map, savingTo, story, allSteps, quests, close, save }: {
  map: string; savingTo: string; story: StepView[]; allSteps: StepView[]; quests: TraderTask[];
  close: () => void; save: (ids: string[]) => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  const [selected, setSelected] = useState<string[]>([]);
  const [filter, setFilter] = useState('All');
  const groups = [
    { name: 'Story', rows: story.map(s => {
      const links = linkedStepIds(allSteps, s.id);
      return {
        id: s.id, title: `${s.quest.title} · ${s.title}`,
        details: [s, ...allSteps.filter(other => links.includes(other.id))]
          .flatMap(step => [step !== s ? `Also marks ${step.quest.title}: ${step.title}` : '', noteLevel(step.notes) === 'critical' ? `Point of no return: ${step.notes}` : '']).filter(Boolean),
      };
    }) },
    { name: 'Quests', rows: quests.map(t => ({
      id: taskKey(t.id), title: t.name, details: t.objectives.map(o => o.text),
    })) },
  ];
  const chosen = groups.flatMap(g => g.rows).filter(r => selected.includes(r.id));
  return <dialog ref={ref} aria-labelledby="review-title" onCancel={close} className="card pad"
    style={{ position: 'fixed', color: 'var(--text)', width: 'min(560px, 94vw)', maxHeight: '85dvh', margin: 'auto' }}>
    <h2 id="review-title" className="h2">Post-raid review · {map}</h2>
    <p>Saving to: <b>{savingTo}</b></p>
    <p>Check only what you completed in game. A quest mark completes the whole quest. Only your progress changes.</p>
    <div className="bringfilter">{['All', 'Story', 'Quests'].map(f =>
      <button key={f} className={filter === f ? 'btn primary' : 'btn'} aria-pressed={filter === f} onClick={() => setFilter(f)}>{f}</button>)}</div>
    {groups.filter(g => filter === 'All' || filter === g.name).map(g => <section key={g.name}>
      <h3 className="h3">{g.name} · {g.rows.length}</h3>
      {!g.rows.length && <p className="small muted">Nothing open here for you.</p>}
      {g.rows.map(r => <label key={r.id} style={{ display: 'block', paddingBlock: 8 }}>
        <input type="checkbox" checked={selected.includes(r.id)} onChange={e => setSelected(e.target.checked ? [...selected, r.id] : selected.filter(id => id !== r.id))} /> {r.title}
        {r.details.map((text, i) => <span key={i} style={{ display: 'block' }} className={text.startsWith('Point of no return') ? 'crit' : 'small muted'}>{text}</span>)}
      </label>)}
    </section>)}
    {chosen.length > 0 && <p className="small">Mark done: {chosen.map(r => r.title).join(' · ')}</p>}
    <div className="confirm__actions">
      <button className="btn" onClick={close}>Cancel</button>
      <button className="btn primary" disabled={!chosen.length} onClick={() => save(chosen.map(r => r.id))}>Mark {chosen.length} done and exit</button>
    </div>
  </dialog>;
}
