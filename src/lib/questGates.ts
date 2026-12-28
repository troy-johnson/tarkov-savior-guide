import type { TaskGate, TraderTask, TraderTaskFile } from './traderTasks.ts';

// Unlock rules that the tarkov.dev feed leaves out, from the Escape from Tarkov Wiki (read on 27 December 2026):
// what unlocks each trader, story steps that open a quest, and quest counts on a loyalty tab.
// The wiki's counts agree with the feed for 165 of the 168 quests that have both.

// Tour steps in story order. A later step that is done shows that the earlier ones are done too.
const TOUR = [
  'tour--tell-ragman-what-you-found-during-the-recon',
  'tour--talk-to-skier',
  'tour--survive-and-extract-from-customs-or-visit-it-3-times',
  'tour--hand-over-any-5-found-in-raid-building-materials-items-to-sk',
  'tour--talk-to-mechanic',
  'tour--survive-and-extract-from-factory-or-visit-it-3-times',
  'tour--hand-over-any-2-found-in-raid-weapons-to-mechanic',
  'tour--talk-to-skier-2',
  'tour--eliminate-any-3-targets-on-woods',
  'tour--survive-and-extract-from-woods-or-visit-it-3-times',
  'tour--locate-the-entrance-to-the-port-terminal',
  'tour--find-a-way-to-contact-the-soldiers-at-the-terminal',
  'tour--use-the-intercom-to-contact-the-port-garrison',
  'tour--learn-how-to-escape-tarkov',
  'tour--survive-and-extract-from-shoreline-or-visit-it-3-times',
  'tour--hand-over-5-pmc-dogtags-to-prapor',
  'tour--hand-over-8-000-usd-to-mechanic',
  'tour--access-the-secret-terragroup-facility',
];
const BOREAS = [
  'boreas--board-the-icebreaker',
  'boreas--talk-to-the-scientist-and-obtain-the-engine-room-keycard',
  'boreas--break-the-chain-on-the-engine-room-roof-door',
  'boreas--enter-the-superstructure-and-fight-wedge-s-squad-in-the-crew',
  'boreas--open-compartment-c-1',
  'boreas--obtain-the-3-hard-drives-from-compartment-c-1',
  'boreas--ask-mechanic-to-decode-the-hard-drives',
  'boreas--complete-hangover-and-eliminate-20-targets-on-icebreaker',
];
const from = (line: string[], step: string) => line.slice(line.indexOf(step));

type Quest = [trader: string, name: string];
type Rule = { steps?: string[]; quest?: Quest; text: string };

// How each trader opens. Therapist, Ragman and Fence have no published lock.
export const TRADER_UNLOCKS: Record<string, Rule> = {
  Skier: { steps: from(TOUR, 'tour--tell-ragman-what-you-found-during-the-recon'), text: 'Unlock Skier (Tour: tell Ragman about Interchange)' },
  Mechanic: { steps: from(TOUR, 'tour--hand-over-any-5-found-in-raid-building-materials-items-to-sk'), text: 'Unlock Mechanic (Tour: hand over building materials to Skier)' },
  Prapor: { steps: from(TOUR, 'tour--hand-over-any-2-found-in-raid-weapons-to-mechanic'), text: 'Unlock Prapor (Tour: hand over 2 weapons to Mechanic)' },
  Peacekeeper: { steps: from(TOUR, 'tour--survive-and-extract-from-woods-or-visit-it-3-times'), text: 'Unlock Peacekeeper (Tour: survive Woods)' },
  Jaeger: { quest: ['Mechanic', 'Introduction'], text: 'Unlock Jaeger (complete Introduction)' },
  'BTR Driver': { quest: ['Mechanic', 'A Helping Hand'], text: 'Unlock the BTR Driver (take A Helping Hand)' },
  Ref: { quest: ['Skier', 'Easy Money - Part 1'], text: 'Unlock Ref (complete Easy Money - Part 1)' },
  Lightkeeper: { steps: ['batya--gain-access-to-lightkeeper'], text: 'Gain access to Lightkeeper' },
};

const hardDrives: TaskGate = { kind: 'story', steps: from(BOREAS, 'boreas--ask-mechanic-to-decode-the-hard-drives'), text: 'Boreas: hand over the C-1 hard drives to Mechanic' };
const huntsman: Quest[] = [['Jaeger', 'The Huntsman Path - Justice'], ['Jaeger', 'The Huntsman Path - Trophy']];
type Extra = { gates?: TaskGate[]; anyOf?: Quest[]; status?: 'active' | 'complete' };
const count = (tab: number, min: number, bear = min): TaskGate => ({ kind: 'loyaltyTab', counter: 'wiki', tab, min, ...(bear === min ? {} : { bear }) });

export const QUEST_RULES: Array<[...Quest, Extra]> = [
  ['Prapor', 'The Punisher - Part 1', { gates: [count(2, 1)] }],
  ['Therapist', 'Health Care Privacy - Part 1', { gates: [count(1, 3)] }],
  ['Jaeger', 'The Huntsman Path - Sellout', { gates: [count(2, 5, 4)] }],
  ['Jaeger', 'The Huntsman Path - Factory Chief', { gates: [count(2, 4, 0)] }],
  ['Jaeger', 'The Huntsman Path - Big Game', { gates: [count(2, 0, 2)], anyOf: huntsman, status: 'active' }],
  ['Jaeger', 'The Huntsman Path - Crooked Cop', { gates: [count(2, 2, 5)], anyOf: huntsman, status: 'active' }],
  ['Skier', 'Consolation Prize', { anyOf: [['Skier', 'Profit Retention'], ['Skier', 'Get a Foothold']], status: 'complete' }],
  ['Therapist', 'War Never Changes', { gates: [hardDrives] }],
  ['Prapor', 'Oil Change', { gates: [hardDrives] }],
  ['Ragman', 'Fresh Stock', { gates: [hardDrives] }],
  ['Jaeger', 'A Wedge Between Us', { gates: [hardDrives] }],
  ['BTR Driver', 'Stick to It', { gates: [
    { kind: 'story', steps: BOREAS, text: 'Boreas: board the Icebreaker' },
    { kind: 'manual', text: 'On Icebreaker, talk to the scientist by intercom on level 1 and reach the damaged door on level 3' },
  ] }],
  ['Jaeger', 'The Guiding Hand - Failed Retreat', { gates: [
    { kind: 'story', steps: ['tour--use-the-intercom-to-contact-the-port-garrison'], text: 'Tour: use the port intercom at the Terminal' },
  ] }],
  ['Prapor', 'The Good Times - Part 1', { gates: [{ kind: 'manual', text: 'Only for accounts with the Edge of Darkness edition' }] }],
];

export function withQuestGates(data: TraderTaskFile): TraderTaskFile {
  const nameOf = (id: string) => data.traders[id]?.name ?? '';
  // Arena quests have " [PVP ZONE]" or " [PVE ZONE]" after the name.
  const find = ([trader, name]: Quest) => data.tasks.filter((t) => t.name.replace(/ \[PV[PE] ZONE\]$/, '') === name && nameOf(t.trader) === trader);
  const byId = new Map(data.tasks.map((t) => [t.id, t]));
  const extra = new Map<string, TaskGate[]>();
  const add = (t: TraderTask, ...gates: TaskGate[]) => extra.set(t.id, [...(extra.get(t.id) ?? []), ...gates]);

  for (const t of data.tasks) {
    const rule = TRADER_UNLOCKS[nameOf(t.trader)];
    // An earlier quest of the same trader already shows that the trader is open.
    const later = t.requires?.some((r) => byId.get(r.task)?.trader === t.trader) || t.gates?.some((g) => g.kind === 'loyaltyTab');
    if (rule && !later) add(t, { kind: 'trader', text: rule.text, steps: rule.steps ?? [], quests: rule.quest ? find(rule.quest).map((q) => q.id) : [], status: nameOf(t.trader) === 'BTR Driver' ? 'active' : 'complete' });
  }
  for (const [trader, name, { gates = [], anyOf, status = 'complete' }] of QUEST_RULES) {
    for (const t of find([trader, name])) {
      // When the feed gains its own count or prerequisite, the feed's rule is the one to use.
      add(t, ...gates.filter((g) => g.kind !== 'loyaltyTab' || !t.gates?.some((x) => x.kind === 'loyaltyTab')));
      if (anyOf && !t.requires?.length) add(t, { kind: 'anyQuest', quests: anyOf.flatMap(find).map((q) => q.id), status });
    }
  }
  return { ...data, tasks: data.tasks.map((t) => (extra.has(t.id) ? { ...t, gates: [...(t.gates ?? []), ...extra.get(t.id)!] } : t)) };
}
