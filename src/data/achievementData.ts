import type { AchievementFile } from '../lib/goals';

export function loadAchievements() {
  return import('./achievements.json').then(m => m.default as unknown as AchievementFile);
}
