import { useState } from 'react';
import type { StoryQuestView } from '../../types';
import { StepJournal, type StepActions } from '../StepJournal';

interface QuestInformationViewProps {
  storyQuests: StoryQuestView[];
  actions: StepActions;
}

function stateLabel(quest: StoryQuestView) {
  if (quest.isComplete) return 'Complete';
  if (quest.activeSteps.length > 0) return `${quest.activeSteps.length} available`;
  return 'Locked';
}

// Journal view: pick a chapter on the left, read and tick its steps on the right, as in the game's task screen.
export function QuestInformationView({ storyQuests, actions }: QuestInformationViewProps) {
  const firstActive = storyQuests.find((q) => !q.isComplete) ?? storyQuests[0];
  const [selectedId, setSelectedId] = useState(firstActive?.id ?? '');
  const quest = storyQuests.find((q) => q.id === selectedId) ?? firstActive;

  if (!quest) {
    return <div className="panel empty-state">No quest records available.</div>;
  }

  return (
    <section className="journal-view">
      <nav className="chapter-rail" aria-label="Chapters">
        {storyQuests.map((q) => (
          <button key={q.id} type="button" className={`chapter-rail__item${q.id === quest.id ? ' is-selected' : ''}${q.isComplete ? ' is-complete' : ''}`} onClick={() => setSelectedId(q.id)}>
            <strong>{q.title}</strong>
            <span>{stateLabel(q)} · {q.completedSteps}/{q.requiredSteps}</span>
            <span className="chapter-rail__bar"><span style={{ width: `${q.requiredSteps ? (100 * q.completedSteps) / q.requiredSteps : 100}%` }} /></span>
          </button>
        ))}
      </nav>
      <StepJournal quest={quest} actions={actions} />
    </section>
  );
}
