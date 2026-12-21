import type { TraderTask, TraderTaskFile } from './traderTasks.ts';

// The feed omits these quests. Keep manual IDs distinct from game IDs used by the tray.
// https://tarkov.help/en/quest/honest-review
// https://tarkov.help/en/quest/self-btr
const common = { trader: '656f0f98d80a697f855d34b1', minLevel: 0, tab: 1, maps: ['Lighthouse'] };
const review: TraderTask = {
  ...common, id: 'btr-honest-review', name: 'Honest Review', xp: 15000,
  wiki: 'https://escapefromtarkov.fandom.com/wiki/Honest_Review',
  objectives: [
    { type: 'visit', maps: common.maps, text: 'Scout Village Crossroads on Lighthouse.' },
    { type: 'visit', maps: common.maps, text: 'Scout the UN checkpoint on the main road on Lighthouse.' },
    { type: 'visit', maps: common.maps, text: 'Scout the parking area between the main buildings at the water treatment plant on Lighthouse (WTP Building 2 Parking).' },
    { type: 'globalVariable', text: 'Return to the Hideout.' },
    { type: 'globalVariable', text: 'Share your feedback with the BTR Driver.' },
  ],
};
const followUp: TraderTask = {
  ...common, id: 'btr-myself', name: "I'm Something of a BTR Myself", xp: 30000,
  wiki: 'https://escapefromtarkov.fandom.com/wiki/I%27m_Something_of_a_BTR_Myself',
  objectives: [
    { type: 'shoot', maps: common.maps, count: 15, text: 'Eliminate Scavs with a 7.62x54R weapon on Lighthouse.' },
    { type: 'globalVariable', text: 'Report back to the BTR Driver.' },
  ],
};

export function withLighthouseBtr(data: TraderTaskFile): TraderTaskFile {
  const tasks = [...data.tasks];
  const match = (quest: TraderTask) => tasks.find(t => t.trader === quest.trader && t.name === quest.name);
  const first = match(review);
  if (!first) tasks.push(review);
  if (!match(followUp)) tasks.push({ ...followUp, requires: [{ task: first?.id ?? review.id, status: ['complete'] }] });
  tasks.sort((a, b) => a.minLevel - b.minLevel || a.name.localeCompare(b.name));
  return { ...data, tasks };
}
