import type { QuestStepDefinition, StoryQuestDefinition } from '../types';
import questData from './quests.json';

// quests.json is the single source of quest data.
// Step IDs in that file are stable keys for saved progress. Do not change an existing ID.
type QuestFile = {
  verified_on: string;
  game_patch: string;
  quests: Array<StoryQuestDefinition & { steps: Array<Omit<QuestStepDefinition, 'quest_id'>> }>;
};

const data = questData as QuestFile;

export const questDataVerifiedOn = data.verified_on;
export const questDataGamePatch = data.game_patch;

export const seedStoryQuests: StoryQuestDefinition[] = data.quests.map(({ steps: _steps, ...quest }) => quest);

export const seedQuestSteps: QuestStepDefinition[] = data.quests.flatMap((quest) =>
  quest.steps.map((step) => ({ ...step, quest_id: quest.id })),
);
