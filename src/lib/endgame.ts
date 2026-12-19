import { evaluateTasks, LEVELS_KEY, parseLevels, taskKey, type TraderTaskFile } from './traderTasks.ts';
import type { StepProgressRecord } from '../types';

export const ACCESS = 'batya--gain-access-to-lightkeeper';

// These are manual milestones. The trader task feed omits the To the Light chain.
export const lightSteps = [
  ['lighthouse', 'Unlock Lighthouse through Tour', 'Check direct access on the map selection screen.'],
  ['mechanic', 'Ask Mechanic about Lightkeeper', 'Check the dialogue after progressing through Tour.'],
  ['trust', 'Trust but Verify', 'The Lab · Plant the drive and take the Ventilation Shaft exit in one raid.'],
  ['call', 'False Call', 'Customs · Complete the night kills, camera and yellow flare in one raid.'],
  ['called', 'Someone Called?', 'Return to the hideout after False Call.'],
  ['wings', 'Clip Their Wings', 'Plant four jammers in one transit run: Woods → Customs → Shoreline.'],
  ['bird', 'Fallen Bird', 'Return to the hideout.'],
  ['amulet', 'Dangerous Ambitions / Bite the Dust', 'Check the amulet handover with Mechanic and Peacekeeper.'],
  ['throw', 'A Time to Throw Stones', 'The Lab · Kill two PMCs in one raid.'],
  ['gather', 'A Time to Gather Stones', 'Hand over three level 30+ PMC dogtags.'],
  ['other', 'The Other Side', 'Stash Blue Folders in marked rooms on Reserve, Streets and Customs.'],
  ['acquainted', 'Getting Acquainted', 'Lighthouse · Find the V3 drive, reflash the DSP transmitter and visit Lightkeeper.'],
] as const;

export function endgame(data: TraderTaskFile, records: Record<string, StepProgressRecord>) {
  const levels = parseLevels(records[LEVELS_KEY]?.current_note);
  const status = (id: string) => records[taskKey(id)]?.status ?? 'not_started';
  const trader = (id: string) => data.traders[id]?.name ?? id;
  const states = evaluateTasks(data.tasks, status, trader, levels);
  const collector = data.tasks.find(t => t.name === 'Collector');
  const quests = data.tasks.filter(t => t.kappa && t !== collector && (!levels.side || !t.faction || t.faction === levels.side))
    .map(t => ({ task: t, state: states.get(t.id)!, trader: trader(t.trader) }));
  const key = collector ? taskKey(collector.id) : '';
  const items = (collector?.objectives ?? []).filter(o => !o.optional && o.type === 'giveItem').map(o => ({
    id: `fir:${o.items?.[0] ?? o.text}`, label: o.text.replace(/^Hand over the found in raid item:\s*/i, ''),
  }));
  const traders = Object.entries(data.traders).filter(([, t]) =>
    ['Prapor', 'Therapist', 'Skier', 'Peacekeeper', 'Mechanic', 'Ragman', 'Jaeger'].includes(t.name));
  const loyalty = (required: number) => traders.map(([id, t]) => ({
    name: t.name, current: levels.ll?.[id], required, met: (levels.ll?.[id] ?? 0) >= required,
  }));
  return {
    quests, collector, key, items, level: levels.level,
    kappaTraders: loyalty(4), lightTraders: loyalty(3),
    kappaDone: records[key]?.status === 'done', access: records[ACCESS]?.status === 'done',
    checked: (record: string, id: string) => Boolean(records[record]?.substeps?.[id]),
  };
}
