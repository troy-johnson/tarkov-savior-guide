import { useEffect, useMemo, useRef, useState } from 'react';
import { GameImage } from '../components/GameImage';
import { useImageData } from '../hooks/useGameImages';
import { wikiThumb } from '../lib/gameImages';
import { EndingPicker } from '../components/EndingPicker';
import { StepBody, StepChips, subObjectives, type StepActions } from '../components/StepDetail';
import { Checkbox, Chip, CriticalWarning, SquadTicks, noteLevel, stepCheckState } from '../components/ui';
import type { Route } from '../hooks/useRoute';
import { squadDelta, stepDiffers } from '../lib/squadDelta';
import { endingLabel } from '../lib/endings';
import { chapterChanges } from '../lib/chapter';
import type { Ending, StepView, StoryQuestView } from '../types';

type Stage = { key: string; steps: StepView[] };

// A stage is a run of steps with the same requirements: the game shows them together.
// Steps that are on nobody's target path (another ending) are left out.
function stagesOf(quest: StoryQuestView): Stage[] {
  const stages: Stage[] = [];
  let prev = '';
  for (const step of quest.steps.filter((s) => s.onPath)) {
    const key = JSON.stringify([step.requires ?? [], step.requires_min ?? null]);
    if (key !== prev || stages.length === 0) {
      stages.push({ key: `${quest.id}:${stages.length}`, steps: [] });
      prev = key;
    }
    stages[stages.length - 1].steps.push(step);
  }
  return stages;
}

const counted = (s: StepView) => s.is_required && s.isApplicable;
const mapsOf = (steps: StepView[]) => [...new Set(steps.map((s) => s.map).filter(Boolean))];

function JournalStep({ step, quest, allSteps, actions, open, onToggle, optional }: {
  step: StepView; quest: StoryQuestView; allSteps: StepView[]; actions: StepActions; open: boolean; onToggle: () => void; optional?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => { if (open) ref.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); }, [open]);
  const critical = noteLevel(step.notes) === 'critical' && !step.isComplete && step.isApplicable;
  return (
    <div ref={ref} id={`step-${step.id}`} className={`jstep${open ? ' open' : ''}${optional ? ' optional' : ''}${step.isComplete ? ' done' : ''}${critical ? ' critical' : ''}${stepDiffers(step) ? ' differs' : ''}`}>
      {critical && open ? <CriticalWarning notes={step.notes} step={step} /> : null}
      <div className="jstep__head">
        <Checkbox state={stepCheckState(step)} label={`Mark done: ${step.title}`} onChange={(c) => actions.setStatus(step, c ? 'done' : 'not_started')} />
        <button type="button" className="jstep__title" aria-expanded={open} onClick={onToggle}>
          <span className={open ? 'h3' : 't'}>{step.title.replace('(Optional) ', '')}</span>
        </button>
        <div className="jstep__chips">
          <SquadTicks step={step} onToggle={(p, d) => actions.setStatus(step, d ? 'done' : 'not_started', p)} />
          {critical && !open ? <Chip kind="crit">Point of no return</Chip> : null}
          {optional ? <Chip kind="na">Optional</Chip> : null}
          <StepChips step={step} />
        </div>
        <button type="button" className="chev" aria-label={open ? 'Collapse' : 'Expand'} onClick={onToggle}>{open ? '▾' : '▸'}</button>
      </div>
      {open ? <div className="jstep__body"><StepBody step={step} questSteps={quest.steps.filter((s) => s.onPath)} allSteps={allSteps} actions={actions} /></div> : null}
    </div>
  );
}

function StageGroup({ stage, quest, allSteps, actions, openIds, toggle, kind }: {
  stage: Stage; quest: StoryQuestView; allSteps: StepView[]; actions: StepActions; openIds: Set<string>; toggle: (id: string) => void; kind: 'earlier' | 'later';
}) {
  const main = stage.steps.filter(counted);
  const shown = main.length ? main : stage.steps;
  const containsOpen = stage.steps.some((s) => openIds.has(s.id));
  const [expanded, setExpanded] = useState(containsOpen);
  useEffect(() => { if (containsOpen) setExpanded(true); }, [containsOpen]);
  const maps = mapsOf(shown);
  const waiting = kind === 'later' ? [...new Set(shown.flatMap((s) => s.waitingFor))] : [];
  const warn = shown.some((s) => noteLevel(s.notes) === 'caution');
  const crit = shown.some((s) => noteLevel(s.notes) === 'critical');
  const ev = shown.some((s) => s.major_evidence);
  const differs = shown.filter(stepDiffers).length;
  return (
    <div className={`entry ${kind}`}>
      <button type="button" className="sum" aria-expanded={expanded} onClick={() => setExpanded((e) => !e)}>
        {kind === 'earlier' ? <span className="cb on" aria-hidden="true"><svg width="16" height="16" viewBox="0 0 16 16"><path d="M3 8.5l3 3 7-7" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" /></svg></span> : <span className="cb na" aria-hidden="true" />}
        {kind === 'later' ? <span className="lock" aria-hidden="true">🔒</span> : null}
        <span className="sum__text">
          <span className={kind === 'earlier' ? 'struck' : 't'}>{shown.map((s) => s.title).join(' · ')}</span>
          {waiting.length ? <span className="s">Waiting for: {waiting.length > 2 ? `${waiting.length} steps, including ${waiting[0]}` : waiting.join(' · ')}</span> : null}
        </span>
        <span className="sum__chips">
          {crit ? <Chip kind="crit">Point of no return</Chip> : null}
          {warn ? <Chip kind="wait">⚠ Warning: order matters</Chip> : null}
          {ev ? <Chip kind="ev">Major evidence</Chip> : null}
          {differs ? <Chip kind="wait">Squad differs: {differs}</Chip> : null}
          <span className="small muted">{maps.slice(0, 2).join(' · ')}{shown.length > 1 ? ` · ${shown.length} steps` : ''}</span>
        </span>
        <span className="chev" aria-hidden="true">{expanded ? '▾' : '▸'}</span>
      </button>
      {expanded ? (
        <div className="entry__body">
          {stage.steps.map((s) => (
            <JournalStep key={s.id} step={s} quest={quest} allSteps={allSteps} actions={actions} open={openIds.has(s.id)} onToggle={() => toggle(s.id)} optional={!s.is_required} />
          ))}
        </div>
      ) : null}
    </div>
  );
}

export function JournalView({ storyQuests, allSteps, chapterParam, stepParam, actions, ending, onEnding, finishChapter, go }: {
  finishChapter: (changes: StepView[]) => () => boolean;
  storyQuests: StoryQuestView[]; allSteps: StepView[]; chapterParam?: string; stepParam?: string; go: (r: Route) => void; actions: StepActions;
  ending: Ending; onEnding: (e: Ending) => void;
}) {
  const fallback = storyQuests.find((q) => !q.isComplete && q.activeSteps.length) ?? storyQuests[0];
  const quest = storyQuests.find((q) => q.id === chapterParam) ?? fallback;
  const [preview, setPreview] = useState('');
  const [undo, setUndo] = useState<{ title: string; restore: () => boolean } | null>(null);
  const [message, setMessage] = useState('');
  const imgData = useImageData();
  const [openIds, setOpenIds] = useState<Set<string>>(new Set(stepParam ? [stepParam] : []));
  const [allEarlier, setAllEarlier] = useState(false);
  useEffect(() => { setOpenIds(new Set(stepParam ? [stepParam] : [])); }, [stepParam, quest?.id]);
  const toggle = (id: string) => setOpenIds((prev) => { const n = new Set(prev); if (n.has(id)) n.delete(id); else n.add(id); return n; });

  const stages = useMemo(() => (quest ? stagesOf(quest) : []), [quest]);
  if (!quest) return <main className="page"><p>No chapters.</p></main>;
  const changes = chapterChanges(allSteps, quest.id);
  const signature = JSON.stringify([quest.id, ...changes.map(s => s.id)]);
  const critical = changes.some(s => noteLevel(s.notes) === 'critical');

  const isOpenStage = (st: Stage) => st.steps.some((s) => s.isAvailable);
  const isDoneStage = (st: Stage) => st.steps.every((s) => s.isComplete || !counted(s));
  const earlier = stages.filter((st) => !isOpenStage(st) && isDoneStage(st) && st.steps.some((s) => s.isComplete));
  const current = stages.filter(isOpenStage);
  const later = stages.filter((st) => !isOpenStage(st) && !isDoneStage(st));

  // Current stage steps: required ones first; optional steps nested under a required step are shown inside it.
  const pathSteps = quest.steps.filter((s) => s.onPath);
  const nested = new Set(current.flatMap((st) => st.steps.filter((s) => s.is_required).flatMap((s) => subObjectives(s, pathSteps).map((x) => x.id))));
  const currentMain = current.flatMap((st) => st.steps.filter((s) => s.is_required));
  const currentOptional = current.flatMap((st) => st.steps.filter((s) => !s.is_required && !nested.has(s.id) && s.isApplicable));
  const delta = squadDelta(quest.steps);
  const pct = quest.requiredSteps ? Math.round((100 * quest.completedSteps) / quest.requiredSteps) : 100;

  return (
    <main className="page journal" data-domain="story">
      <nav className="rail" aria-label="Chapters">
        <div className="label">Chapters · done / required{storyQuests[0]?.perPlayer.length > 1 ? ' per player' : ''}</div>
        {storyQuests.map((q) => {
          const p = q.requiredSteps ? q.completedSteps / q.requiredSteps : 1;
          return (
            <a key={q.id} href={`#/journal/${q.id}`} aria-current={q.id === quest.id ? 'page' : undefined} className={q.isComplete ? 'complete' : ''}>
              <span className={`ring${q.isComplete ? ' full' : p > 0 ? ' half' : ''}`} aria-hidden="true" />
              <span className="rail__name">{q.title}</span>
              {q.perPlayer.length > 1 ? null : <span className="mono small">{q.completedSteps}/{q.requiredSteps}</span>}
              {q.perPlayer.length > 1 ? (
                <span className="rail__squad">
                  {(() => { const n = q.steps.filter((s) => s.is_required && stepDiffers(s)).length; return n ? <span className="rail__delta" title={`${n} required step${n === 1 ? '' : 's'} where the squad's marks differ`}>Δ {n}</span> : null; })()}
                  {q.perPlayer.map((pp) => (
                    <span key={pp.playerId} className={`rail__pp${pp.done === pp.required && pp.required ? ' full' : ''}`}>
                      <span className="rail__ppname">{pp.name}</span>
                      <span className="bar"><i style={{ width: `${pp.required ? (100 * pp.done) / pp.required : 100}%` }} /></span>
                      <span className="mono small">{pp.done}/{pp.required}</span>
                    </span>
                  ))}
                </span>
              ) : !q.isComplete ? <span className="bar rail__bar"><i style={{ width: `${p * 100}%` }} /></span> : null}
            </a>
          );
        })}
      </nav>

      <div className="journal-main">
        <header className="banner">
          <div className="banner__lead">
            <GameImage src={wikiThumb(imgData?.chapters[quest.id], 640)} slot="chapter" whenOff={null} eager />
            <div className="banner__text">
              <div className="banner__meta"><span className={`chip ${quest.isComplete ? 'done' : 'avail'}`}>{quest.isComplete ? 'Complete' : 'Active'}</span><span className="small">Chapter {quest.sort_order} of {storyQuests.length}</span></div>
              <h1 className="display">{quest.title}</h1>
              <p>{quest.summary}</p>
            </div>
          </div>
          {quest.steps.some((s) => s.endings) ? (
            <div className="banner__ending">
              <span className="label">Your target ending</span>
              <EndingPicker value={ending} onChange={onEnding} />
            </div>
          ) : null}
          {quest.perPlayer.length > 1 ? (
            <div className="banner__squad">
              {quest.perPlayer.map((pp) => (
                <div key={pp.playerId} className="banner__prog">
                  <span className="banner__who">{pp.name}{pp.isMe ? ' (you)' : ''}{quest.perPlayer.some((x) => x.ending !== 'savior') ? <span className="small muted"> · {endingLabel(pp.ending)}</span> : null}</span>
                  <span className="bar"><i style={{ width: `${pp.required ? (100 * pp.done) / pp.required : 100}%` }} /></span>
                  <b>{pp.done} of {pp.required} required done</b>
                </div>
              ))}
              {delta.length ? (
                <div className="delta">
                  <div className="label">Where your progress differs</div>
                  {delta.map((d) => (
                    <details key={`${d.aheadId}-${d.behindId}`} className="delta__row">
                      <summary><b>{d.ahead}</b> has done {d.steps.length} required step{d.steps.length === 1 ? '' : 's'} that <b>{d.behind}</b> has not</summary>
                      <ul>
                        {d.steps.map((s) => <li key={s.id}><a href={`#/journal/${quest.id}/${s.id}`}>{s.title}</a>{s.map ? <span className="small muted"> · {s.map}</span> : null}</li>)}
                      </ul>
                    </details>
                  ))}
                </div>
              ) : quest.perPlayer.some((p) => p.done) ? <div className="small muted">Your squad's marks match in this chapter.</div> : null}
              <div className="banner__prog small">
                <span>Squad: {quest.completedSteps} of {quest.requiredSteps} done by everyone</span>
                {quest.activeSteps.length ? <span className="avail-text">{quest.activeSteps.length} available now</span> : null}
              </div>
            </div>
          ) : (
            <div className="banner__prog">
              <span className="bar"><i style={{ width: `${pct}%` }} /></span>
              <b>{quest.completedSteps} of {quest.requiredSteps} required done</b>
              {quest.activeSteps.length ? <span className="avail-text">{quest.activeSteps.length} available now</span> : null}
            </div>
          )}
        </header>
        <section className="card pad" data-domain="story">
          {undo && <p role="status">{undo.title}: marked done. <button className="btn" onClick={() => {
            setMessage(undo.restore() ? 'Restored your previous marks.' : 'Progress changed since completion. Undo cancelled.');
            setUndo(null);
          }}>Undo</button></p>}
          {message && <p role="status">{message}</p>}
          {changes.length === 0 ? <span className="small">Your required steps are complete.</span>
            : preview !== signature ? <button className="btn" onClick={() => setPreview(signature)}>Complete chapter</button>
            : <>
              <h2 className="h3">{quest.title} · {changes.length} changes for you</h2>
              <p>Check each step against the game. This includes locked steps on your path and any linked steps below.</p>
              <ol>{changes.map(s => <li key={s.id}>
                {s.quest_id !== quest.id && <b>Linked: {s.quest.title} · </b>}{s.title}
                {noteLevel(s.notes) === 'critical' && <p className="crit">Point of no return: {s.notes}</p>}
              </li>)}</ol>
              <div className="confirm__actions">
                <button className="btn" onClick={() => setPreview('')}>Cancel</button>
                <button className={critical ? 'btn danger' : 'btn primary'} onClick={() => {
                  go({ view: 'journal', chapter: quest.id });
                  setUndo({ title: quest.title, restore: finishChapter(changes) });
                  setMessage('');
                  setPreview('');
                }}>I completed all {changes.length} in game</button>
              </div>
            </>}
        </section>

        {earlier.length ? (
          <section className="jsection">
            <div className="sectionhead"><h2 className="h2">Earlier entries</h2><span className="count">{earlier.length}</span><span className="small muted">Open one to read it again.</span></div>
            {earlier.length > 3 ? (
              <button type="button" className="btn wide center" onClick={() => setAllEarlier((v) => !v)}>
                {allEarlier ? 'Show only the latest 3 entries' : `Show all ${earlier.length} earlier entries`}
              </button>
            ) : null}
            <div className="entries">
              {(allEarlier || earlier.some((st) => st.steps.some((s) => openIds.has(s.id))) ? earlier : earlier.slice(-3)).map((st) => (
                <StageGroup key={st.key} stage={st} quest={quest} allSteps={allSteps} actions={actions} openIds={openIds} toggle={toggle} kind="earlier" />
              ))}
            </div>
          </section>
        ) : null}

        {currentMain.length ? (
          <section className="jsection">
            <div className="sectionhead"><h2 className="h2">Current objectives</h2><span className="count">{currentMain.filter((s) => !s.isComplete).length}</span></div>
            <div className="jlist">
              {currentMain.map((s) => <JournalStep key={s.id} step={s} quest={quest} allSteps={allSteps} actions={actions} open={openIds.has(s.id)} onToggle={() => toggle(s.id)} />)}
            </div>
            {currentOptional.length ? (
              <>
                <div className="label sub">Optional</div>
                <div className="jlist">
                  {currentOptional.map((s) => <JournalStep key={s.id} step={s} quest={quest} allSteps={allSteps} actions={actions} open={openIds.has(s.id)} onToggle={() => toggle(s.id)} optional />)}
                </div>
              </>
            ) : null}
          </section>
        ) : null}

        {later.length ? (
          <section className="jsection">
            <div className="sectionhead"><h2 className="h2">Later</h2><span className="count">{later.reduce((n, st) => n + st.steps.filter(counted).length, 0)} locked</span></div>
            <div className="entries">{later.map((st) => <StageGroup key={st.key} stage={st} quest={quest} allSteps={allSteps} actions={actions} openIds={openIds} toggle={toggle} kind="later" />)}</div>
          </section>
        ) : null}
      </div>
    </main>
  );
}
