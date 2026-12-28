import { addQuests, patchQuests } from './patchQuests.ts';
import { questId } from './questIds.ts';
import type { TraderTask, TraderTaskFile } from './traderTasks.ts';

// The Season 2 "UNTAR Control" quests (Seasonal mode only). The tarkov.dev feed does not have them yet, so this list
// is kept by hand. The IDs are ours, except for the game IDs in src/data/quest-game-ids.json. A feed quest with the same trader and name replaces ours.
// Goals, XP and links between quests: Escape from Tarkov Wiki (CC BY-NC-SA), read on 27 December 2026.
// Quests with only a name: https://tarkov-changes.com/season. Nobody has published their goals or XP.
const PEACEKEEPER = '5935c25fb3acc3127c3d8cd9';
const SKIER = '58330581ace78e27b8b10cee';
const WIKI = 'https://escapefromtarkov.fandom.com/wiki/';
const RADIO = 'UNTAR radio (special slot)';
const CABLE = 'Any Electronics or Energy item';
const PATROLLED = ['Customs', 'Ground Zero', 'Interchange', 'Lighthouse', 'Shoreline', 'Streets of Tarkov', 'Woods'];
const MAIN_LINE = 15;

const slug = (name: string) => questId(`untar-${name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}`);
const quest = (name: string, rest: Partial<TraderTask>): TraderTask => ({
  id: slug(name), name, trader: PEACEKEEPER, minLevel: 0, tab: 1, xp: 0, maps: [], objectives: [], wiki: '', season: true, line: 'UNTAR', ...rest,
});
const after = (name: string): Pick<TraderTask, 'requires'> => ({ requires: [{ task: slug(name), status: ['complete'] }] });
const peace = { type: 'taskStatus', text: 'Do not attack UNTAR officers', bring: [RADIO] };
const stash = (map: string, where: string) => ({ type: 'plantItem', maps: [map], text: `Stash any Electronics or Energy Elements item ${where} on ${map}`, bring: [CABLE] });
const handOver = (what: string) => ({ type: 'giveItem', count: 10, fir: true, text: `Hand over ${what}` });

const known: TraderTask[] = [
  quest('Peace Begins with Me', {
    xp: 8000, maps: PATROLLED, wiki: `${WIKI}Peace_Begins_with_Me`,
    objectives: [{ type: 'shoot', count: 5, maps: PATROLLED, text: 'Eliminate Scavs' }, peace],
    note: 'Main line, quest 1 of 15. Equip the UNTAR radio first. Without it, any kill makes the UN hostile for the rest of the raid.',
  }),
  quest('Lay the Cable', {
    xp: 13000, maps: ['Customs', 'Interchange'], wiki: `${WIKI}Lay_the_Cable`, ...after('Peace Begins with Me'),
    canFail: true, restartable: true,
    objectives: [
      stash('Interchange', 'at the tables near the Ural truck, by the Customs transit,'),
      stash('Interchange', 'in the storage area of the UNTAR camp south of the mall, by the south-east corner of OLI,'),
      stash('Customs', 'in the shack at the UN Checkpoint extract (the old Crossroads, east of Big Red)'),
      stash('Customs', 'in the shack at the UNTAR observation post, on the hill south-west of the new gas station,'),
      peace,
    ],
    note: 'Main line, quest 2 of 15. If you attack UNTAR, the quest fails and starts again.',
  }),
  quest('Rerouting...', {
    xp: 14000, maps: ['Woods'], wiki: `${WIKI}Rerouting...`, ...after('Lay the Cable'),
    objectives: [
      { type: 'findQuestItem', maps: ['Woods'], text: "Locate and obtain the UNTAR mobile unit's intelligence reports in the Scav bunker by the radio tower, in the north of Woods" },
      { type: 'giveQuestItem', text: 'Hand over the intelligence reports' },
      { type: 'shoot', count: 10, maps: ['Woods'], text: 'Eliminate any targets on Woods' },
      peace,
    ],
    note: 'Main line, quest 3 of 15.',
  }),
  quest('Decapitate the Hydra', {
    xp: 35000, wiki: `${WIKI}Decapitate_the_Hydra`, ...after('Rerouting...'),
    objectives: [{ type: 'shoot', count: 3, text: 'Locate and neutralize any bosses' }],
    note: 'Main line, quest 4 of 15.',
  }),
  quest('Full Disclosure', {
    xp: 35000, wiki: `${WIKI}Full_Disclosure`, ...after('Decapitate the Hydra'),
    objectives: [
      handOver('Scav weapons not associated with UNTAR'),
      handOver('Scav body armors not associated with UNTAR'),
      handOver('Scav backpacks not associated with UNTAR'),
      handOver('Scav chest rigs or plate carriers not associated with UNTAR'),
      handOver('face masks'),
    ],
    note: 'Main line, quest 5 of 15.',
  }),
  quest('In and Out', {
    trader: SKIER,
    xp: 35000, maps: ['Reserve'], wiki: `${WIKI}In_and_Out_(UNTAR_Control)`, ...after('Rerouting...'),
    objectives: [
      { type: 'plantItem', maps: ['Reserve'], text: 'Stash an RB-PSP1 key or RB-PSP2 key in the lockers between the PSP warehouses on Reserve', bring: ['RB-PSP1 key', 'RB-PSP2 key'] },
      { type: 'plantItem', maps: ['Reserve'], text: 'Stash an RB-PSV1 key or RB-PSV2 key in the yellow forklift near the PSV2 warehouse on Reserve', bring: ['RB-PSV1 key', 'RB-PSV2 key'] },
      { type: 'extract', maps: ['Reserve'], text: 'Survive and extract from Reserve through the Exit to Woods' },
    ],
    note: 'Side quest. tarkov.help lists Skier, and the quest text reads like Skier. The wiki lists Peacekeeper. The exit needs the Minefield map (Reserve), found in the same raid.',
  }),
  quest('Reshaping the Market', {
    objectives: [
      { type: 'giveItem', text: 'Hand over Expeditionary fuel tanks (100% full)' },
      { type: 'giveItem', text: 'Hand over Metal fuel tanks (100% full)' },
    ],
    note: 'A goal for all players together: 1,000,000 tanks of each type open the seasonal Flea Market. One tank is enough to take part, and it does not have to be found in raid. No XP is listed.',
  }),
];

// Names only. The main-line order is from tarkov-changes.com; no player has confirmed it.
const LATER_MAIN = ['Vanguard', 'Radio Silence', 'Roll Call', 'Battlefield Grapevine - Part 1', 'Battlefield Grapevine - Part 2',
  'Crisis of Confidence', 'Counterattack', 'Winter Fishing', 'Field Tribunal', 'Damage Control'];
const SIDE = ['A Contribution to a Worthy Cause', '"Quiet Shift!"', 'A Second Life', 'Catch Me If You Can',
  'A Market of Our Own', 'Cash in Circulation', 'Unjustified Risk', 'Hardware Plant', 'The Powers That Be'];
const nameOnly = (name: string, rest: Partial<TraderTask>) => quest(name, { gates: [{ kind: 'unpublished' }], ...rest });
const unknown: TraderTask[] = [
  ...LATER_MAIN.map((name, i) => nameOnly(name, {
    ...after(i ? LATER_MAIN[i - 1] : 'Full Disclosure'),
    note: `Main line, quest ${MAIN_LINE - LATER_MAIN.length + 1 + i} of ${MAIN_LINE}. Only the name and the order are known, and no player has confirmed the order.`,
  })),
  ...SIDE.map((name) => nameOnly(name, { note: 'Side quest. Only the name is known. The trader may not be Peacekeeper.' })),
];

export const untarQuests: readonly TraderTask[] = [...known, ...unknown];

// The Seasonal list: the PvP list plus the quests of patch 1.4.0.0 and the UNTAR Control quests that the feed does not have.
export const withUntarQuests = (data: TraderTaskFile): TraderTaskFile =>
  ({ ...addQuests(data, [...untarQuests, ...patchQuests(true)]), mode: 'seasonal' });
