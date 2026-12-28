import { evaluateTasks, playerLevels, taskKey, type TraderTask, type TraderTaskFile } from './traderTasks.ts';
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

const finale = 'The Price of Independence';
const skier = 'Choose Your Friends Wisely';
const btrGroups = [
  ['Getting started', ['A Helping Hand', 'Shipping Delay - Part 1', 'Shipping Delay - Part 2', 'Hot Wheels']],
  ['Lighthouse', ['Honest Review', "I'm Something of a BTR Myself"]],
  ['After Hot Wheels', ['Swift Retribution', "Hot Wheels - Let's Try Again", 'Inevitable Response', 'Building Foundations', 'Natural Exchange']],
  ['Prapor route', ['Forge a Friendship', 'Half-Empty', 'Stick in the Wheel', '6744a728352b4da8e003eda9']],
  ['Ragman route', ['Another Shipping Delay', 'Ask for Directions', 'Stabilize Business', '6744a9dfef61d56e020b5c4a']],
  ['Driver finale', ['Protect the Sky', 'Discombobulate', finale]],
  ['Skier alternative', ['The Higher They Fly', 'Route Deviation', 'Hindsight 20/20', 'Key Partner', 'Killer Argument', skier]],
  ['Other Driver quests', ['Stick to It', 'Saving Private Roman', 'A Bitter Victory', 'Hangover', 'Sensory Analysis - Part 1', 'Sensory Analysis - Part 2']],
] as const;

export function collectorTasks(tasks: TraderTask[], side?: TraderTask['faction']) {
  const collector = tasks.find(t => t.name === 'Collector');
  const prerequisites = tasks.filter(t => t.kappa && t !== collector && (!side || !t.faction || t.faction === side));
  return { collector, prerequisites };
}

export function endgame(data: TraderTaskFile, records: Record<string, StepProgressRecord>) {
  const levels = playerLevels(key => records[key]);
  const status = (id: string) => records[taskKey(id)]?.status ?? 'not_started';
  const trader = (id: string) => data.traders[id]?.name ?? id;
  const states = evaluateTasks(data.tasks, status, trader, levels);
  const byId = new Map(data.tasks.map(t => [t.id, t]));
  // Each finale points to a different Battery Change ID.
  const route = (task: TraderTaskFile['tasks'][number]) => {
    if (task.name !== finale) return '';
    const battery = task.requires?.map(r => byId.get(r.task)).find(t => t?.name === 'Battery Change');
    const prerequisite = battery?.requires?.[0];
    return prerequisite ? byId.get(prerequisite.task)?.name : undefined;
  };
  const btrRow = (task: TraderTaskFile['tasks'][number]) => ({
    task, trader: trader(task.trader), state: states.get(task.id)!, route: route(task),
  });
  const groups = btrGroups.map(([title, keys]) => ({
    title, rows: keys.flatMap(key => data.tasks.filter(t => t.id === key || t.name === key).map(btrRow)),
  }));
  const main = groups.flatMap(g => g.rows);
  const included = new Set(main.map(r => r.task.id));
  const extra = data.tasks.filter(t => !included.has(t.id) && trader(t.trader) === 'BTR Driver');
  groups.at(-1)!.rows.push(...extra.map(btrRow));
  const driverDone = main.some(r => r.task.name === finale && r.state.isDone);
  const skierDone = main.some(r => r.task.name === skier && r.state.isDone);
  const { collector, prerequisites } = collectorTasks(data.tasks, levels.side);
  const quests = prerequisites.map(t => ({ task: t, state: states.get(t.id)!, trader: trader(t.trader) }));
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
    btr: { groups, driverDone, skierDone },
    quests, collector, key, items, level: levels.level,
    kappaTraders: loyalty(4), lightTraders: loyalty(3),
    kappaDone: records[key]?.status === 'done', access: records[ACCESS]?.status === 'done',
    checked: (record: string, id: string) => Boolean(records[record]?.substeps?.[id]),
  };
}
