import type { TaskObjective, TraderTask, TraderTaskFile } from './traderTasks.ts';

// Quests that came with patch 1.4.0.0 (26 December 2026) and that the tarkov.dev feed does not have yet: the End of
// the Line chain (The Guiding Hand and its follow-ups), Christmas Dinner, and the Winter Drops 2027 quests (Seasonal
// only). This list is kept by hand. The IDs are ours, not game IDs. A feed quest with the same trader and name
// replaces ours. Read on 27 December 2026 from:
// - Escape from Tarkov Wiki (CC BY-NC-SA): the quests with a `wiki` link.
// - https://outputlag.com/guides/tarkov-guiding-hand-junction-station/ and /tarkov-end-of-the-line/
// - https://tarkov.help/en/trader/jaeger/quests (and the other traders): links between quests, and the quests with
//   xp 0. Its names are translations, so the game can use another name.
const PRAPOR = '54cb50c76803fa8b248b4571';
const THERAPIST = '54cb57776803fa99248b456e';
const PEACEKEEPER = '5935c25fb3acc3127c3d8cd9';
const RAGMAN = '5ac3b934156ae10c4430e83c';
const JAEGER = '5c0647fdd443bc2504c2d371';
const WIKI = 'https://escapefromtarkov.fandom.com/wiki/';
const EOL = 'End of the Line';
const KNIFE = "Killer's knife";
const LINE = 'End of the Line';
const DROPS = 'Twitch drops';

const slug = (name: string) => `p14-${name.toLowerCase().replace(/'/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}`;
const quest = (trader: string, name: string, line: string, xp: number, objectives: TaskObjective[], rest: Partial<TraderTask> = {}): TraderTask => ({
  id: slug(name), name, trader, minLevel: 0, tab: 1, xp, wiki: '', line, objectives,
  maps: [...new Set(objectives.flatMap((o) => o.maps ?? []))].sort(), ...rest,
});
const after = (...names: string[]): Pick<TraderTask, 'requires'> => ({ requires: names.map((n) => ({ task: slug(n), status: ['complete' as const] })) });
const unlockUnknown: Pick<TraderTask, 'gates'> = { gates: [{ kind: 'unpublished' }] };
const wiki = (page: string) => ({ wiki: WIKI + page });
const visit = (map: string, text: string): TaskObjective => ({ type: 'visit', maps: [map], text });
const find = (map: string, text: string): TaskObjective => ({ type: 'findQuestItem', maps: [map], text });
const kill = (maps: string[], count: number, text: string): TaskObjective => ({ type: 'shoot', count, maps, text });
const turnIn = (text: string): TaskObjective => ({ type: 'giveQuestItem', text });
const give = (count: number, text: string, fir = true): TaskObjective => ({ type: 'giveItem', count, ...(fir ? { fir } : {}), text });
const knifeAt = (map: string, where: string): TaskObjective => ({ type: 'plantItem', maps: [map], text: `Stash a Killer's knife ${where} on ${map}`, bring: [KNIFE] });
const night = (map: string) => kill([map], 3, `Eliminate any targets on ${map} between 22:00 and 06:00`);
const loot = (map: string, count: number, text: string): TaskObjective => ({ type: 'findItem', maps: [map], count, fir: true, text });

const HAND = 'The Guiding Hand - ';
const guidingHand: TraderTask[] = [
  quest(JAEGER, `${HAND}Failed Retreat`, LINE, 28000, [
    visit('Reserve', 'Investigate the Woods transit area on Reserve'),
    visit('Reserve', 'Investigate the first guard barracks on Reserve'),
    visit('Reserve', 'Investigate the second guard barracks on Reserve'),
  ], {
    ...wiki('The_Guiding_Hand_-_Failed_Retreat'), tab: 2,
    gates: [{ kind: 'manual', text: 'Use the port intercom at the Terminal on Shoreline (Tour story chapter)' }],
    note: 'The three places are close together in the north-west of Reserve. Go into the barracks as far as the beds.',
  }),
  quest(JAEGER, `${HAND}Trails`, LINE, 28000, [
    find('Lighthouse', 'Find and read the note near the Shoreline transit on Lighthouse'),
    find('Woods', 'Find and read the note near the Lighthouse transit on Woods'),
    find('Customs', 'Find and read the note near the Reserve transit on Customs'),
  ], { ...wiki('The_Guiding_Hand_-_Trails'), ...after(`${HAND}Failed Retreat`), note: 'Each note is on a body near the transit. Pick it up, then open and read it.' }),
  quest(JAEGER, `${HAND}The Mark`, LINE, 28000, [
    knifeAt('Lighthouse', 'at the sandbags near the Mountain Pass exit'),
    knifeAt('Reserve', 'at the red sand container near the Cliff Descent exit'),
    knifeAt('Shoreline', "at the spruce tree next to the Climber's Trail exit"),
  ], { ...wiki('The_Guiding_Hand_-_The_Mark'), ...after(`${HAND}Trails`), note: "Trial 1 of 3. Jaeger trades one Killer's knife for a 6Kh5 Bayonet and 2 dogtags of level 15 or higher." }),
  quest(JAEGER, `${HAND}Blind Ones`, LINE, 28000, [
    kill(['Lighthouse', 'Reserve', 'Woods'], 2, 'Eliminate PMC operatives without dying on Woods, Lighthouse or Reserve'),
  ], { ...wiki('The_Guiding_Hand_-_Blind_Ones'), ...after(`${HAND}Trails`), note: 'Trial 2 of 3.' }),
  quest(JAEGER, `${HAND}Master of The Dark`, LINE, 28000, ['Woods', 'Interchange', 'Lighthouse', 'Customs'].map(night),
    { ...wiki('The_Guiding_Hand_-_Master_of_The_Dark'), ...after(`${HAND}Trails`), note: 'Trial 3 of 3. The hours are raid time.' }),
  quest(JAEGER, `${HAND}In Beast's Skin`, LINE, 0, [
    { type: 'taskStatus', text: "Complete Povodyr's three trials: The Mark, Blind Ones and Master of The Dark" },
  ], { ...wiki("The_Guiding_Hand_-_In_Beast's_Skin"), ...after(`${HAND}Trails`), note: 'Opens the transit from Woods to End of the Line. The wiki lists no XP for this quest.' }),
  quest(JAEGER, `${HAND}Invitation`, LINE, 65000, [
    visit('Woods', 'Use the transit from Woods to End of the Line'),
    visit(EOL, 'Follow the symbols and find Boris'),
    find(EOL, "Find Boris's last message"),
    { ...visit(EOL, 'Investigate the place where Povodyr held his prisoners'), optional: true },
    { ...visit(EOL, "Investigate Povodyr's torture room"), optional: true },
    find(EOL, 'Obtain the Rostekhnadzor report on the facility'),
    { ...find(EOL, 'Obtain a tunnel map (direct access to the bunker)'), optional: true },
    turnIn('Hand over the report'),
    find(EOL, "Obtain the internal TerraGroup data (A.P.'s order)"),
    turnIn('Hand over the data'),
  ], { ...wiki('The_Guiding_Hand_-_Invitation'), ...after(`${HAND}In Beast's Skin`), note: 'The transit is behind the marked door in the bunker at Sniper Rock on Woods. The report and the data are in the control room above the railway hall.' }),
  quest(JAEGER, `${HAND}Price of Scientific Discovery`, LINE, 65000, [
    kill([EOL], 5, "Eliminate Povodyr's Followers"),
    visit(EOL, 'Search the laboratory operating room'),
    visit(EOL, 'Search the laboratory lobby'),
    visit(EOL, 'Search the laboratory checkpoint'),
    find(EOL, 'Find the note by the body in the white coat, through the broken window of the operating room'),
    turnIn('Hand over the note'),
  ], { ...after(`${HAND}Invitation`), note: 'Phantoms do not count as kills.' }),
  quest(JAEGER, `${HAND}Last Trump Card`, LINE, 65000, [visit(EOL, 'Locate and search the lobby that leads to the nuclear reactor')],
    { ...after(`${HAND}Price of Scientific Discovery`), note: 'Nobody has confirmed the exact room.' }),
];

const followUps: TraderTask[] = [
  quest(RAGMAN, 'Junction Station', LINE, 28000, [
    find(EOL, 'Find the NODE-3 logistics hub invoices on a locomotive in the railway hall'),
    turnIn('Hand over the invoices'),
  ], { ...wiki('Junction_Station'), ...after(`${HAND}Invitation`), note: 'Lets you choose End of the Line on the map screen. You need a Tunnel map for that.' }),
  quest(RAGMAN, 'Next-Gen Gear', LINE, 28000, [loot(EOL, 4, 'Find HM-v2 suit kits at the station and in the laboratory'), give(4, 'Hand over the HM-v2 suit kits')],
    { ...after('Junction Station'), note: 'One kit takes 4×4 slots, so plan more than one raid.' }),
  quest(PEACEKEEPER, 'Risk Management', LINE, 28000, [loot(EOL, 2, 'Find NODE-3 facility servers in the laboratory'), give(2, 'Hand over the servers')],
    { ...after(`${HAND}Invitation`), note: 'One server takes 4×4 slots.' }),
  quest(THERAPIST, 'Suspicious Med History', LINE, 28000, [loot(EOL, 6, 'Find NODE-3 patient medical records in the medical block'), give(6, 'Hand over the records')],
    after(`${HAND}Invitation`)),
  quest(PRAPOR, 'Strategic Reserve - Reconnaissance', LINE, 28000, [loot(EOL, 3, 'Find Tunnel maps'), give(3, 'Hand over the Tunnel maps')],
    { ...after(`${HAND}Invitation`), note: 'One known place is the control room. Povodyr also carries one.' }),
  quest(PRAPOR, 'Strategic Reserve - Bunker', LINE, 28000, [
    visit(EOL, 'Inspect the RUAF checkpoint'),
    find(EOL, 'Find the garrison report (RSC-1) on the desk at the top of the tower in the truck hall'),
    turnIn('Hand over the report'),
  ], after('Strategic Reserve - Reconnaissance')),
  quest(PRAPOR, 'Strategic Reserve - Securing The Perimeter', LINE, 65000, [kill([EOL], 10, 'Eliminate PMC operatives on End of the Line')],
    after('Strategic Reserve - Bunker')),
  quest(PRAPOR, 'Clear Your Head', LINE, 28000, [kill([EOL], 10, "Eliminate Povodyr's Followers with a light machine gun")], unlockUnknown),
  quest(JAEGER, 'Break the Leash', LINE, 65000, [kill([EOL], 1, 'Eliminate Povodyr')], unlockUnknown),
  quest(JAEGER, 'Enter Without Knocking', LINE, 0, [{ type: 'extract', maps: [EOL], text: "Extract through Povodyr's Path on End of the Line" }],
    { ...after('Break the Leash'), note: "The extract needs Povodyr's map, which he carries." }),
  quest(JAEGER, 'Invisible String', LINE, 0, [find(EOL, 'Find the motion sensors on End of the Line')],
    { ...after('Enter Without Knocking'), note: 'Only a short summary is published.' }),
  quest(JAEGER, `${HAND}Badlands`, LINE, 0, [find(EOL, 'Explore the mine and pick up the cases')],
    { ...after('Invisible String'), note: 'Only a short summary is published. One guide calls this quest "Dead Land".' }),
  quest(THERAPIST, 'Dangerous Prototype', LINE, 0, [find(EOL, "Find the case with injectors in Povodyr's living quarters")],
    { ...unlockUnknown, note: 'Only a short summary is published.' }),
  quest(RAGMAN, 'No One Walks Away from This Business', 'Patch 1.4', 0, [
    { type: 'mark', maps: ['Shoreline'], text: 'Mark the Road to Customs exit on Shoreline' },
    { type: 'mark', maps: ['Customs'], text: 'Mark the Trailer Park exit on Customs' },
    find('Shoreline', 'Find the case in the locked cottage on Shoreline'),
    turnIn('Hand over the case'),
    kill(['Shoreline'], 10, 'Eliminate Scavs in the village area on Shoreline'),
  ], { tab: 2, keys: [{ map: 'Shoreline', names: ['Cottage back door key'] }], note: 'From one guide (tarkov.help). The game can use another name.' }),
];

const christmas = (counts: number[], xp: number) => quest(PRAPOR, 'Christmas Dinner (2026)', 'Christmas', xp,
  ['Salty Dog beef sausage', 'Can of green peas', 'Jar of DevilDog mayo', 'Bottle of Tarkovskaya vodka', 'Bottle of Dan Jackiel whiskey', 'Jar of pickles']
    .map((item, i) => give(counts[i], `Hand over ${item}`)), wiki('Christmas_Dinner_(2026)'));

const drop = (trader: string, name: string, objectives: TaskObjective[], rest: Partial<TraderTask> = {}) =>
  quest(trader, name, DROPS, 3000, objectives, { season: true, ...after('Undesirable Elements'), ...rest });
const winterDrops: TraderTask[] = [
  drop(PEACEKEEPER, 'Undesirable Elements', [{ type: 'shoot', count: 30, text: 'Eliminate Scavs with a 5.56x45 weapon' }], {
    requires: [{ task: 'untar-peace-begins-with-me', status: ['complete'] }],
    gates: [{ kind: 'manual', text: 'Watch Escape from Tarkov on Twitch for 15 minutes (drops run from 27 December 2026 to 5 January 2027)' }],
    note: 'Link your Twitch account first, and claim the drop on Twitch.',
  }),
  drop(PEACEKEEPER, 'Package for Good People', [
    give(1, 'Hand over an HK G36 with a SilencerCo Hybrid 46 suppressor, a Walther MRS sight and a black Magpul RVG foregrip', false),
    give(1, 'Hand over any UNTAR helmet', false),
    give(1, 'Hand over any UNTAR body armor', false),
  ]),
  drop(JAEGER, 'Winter Supplies', [give(5, 'Hand over any canned goods')]),
  drop(RAGMAN, 'Deficit', [give(7, 'Hand over any backpacks')]),
  drop(THERAPIST, 'Empty Shelves', [give(10, 'Hand over any medical items')]),
  drop(PRAPOR, 'Supply Disruptions', [give(5, 'Hand over any ammo packs of 5.45x39, 7.62x39 or 7.62x54R', false)]),
];

const everyMode = [...guidingHand, ...followUps];
// Christmas Dinner asks for fewer items and gives less XP on a Seasonal character.
export const patchQuests = (seasonal: boolean): TraderTask[] => (seasonal
  ? [...everyMode, christmas([2, 2, 1, 1, 1, 1], 3000), ...winterDrops]
  : [...everyMode, christmas([5, 5, 5, 1, 1, 3], 10000)]);

// The list plus the hand-kept quests that it does not have. Links between quests follow the feed's ID when the feed
// has the quest.
export function addQuests(data: TraderTaskFile, quests: readonly TraderTask[]): TraderTaskFile {
  const feedId = new Map<string, string>();
  for (const q of quests) {
    const same = data.tasks.find((t) => t.trader === q.trader && t.name.toLowerCase() === q.name.toLowerCase());
    if (same) feedId.set(q.id, same.id);
  }
  const added = quests.filter((q) => !feedId.has(q.id))
    .map((q) => (q.requires ? { ...q, requires: q.requires.map((r) => ({ ...r, task: feedId.get(r.task) ?? r.task })) } : q));
  const tasks = [...data.tasks, ...added].sort((a, b) => a.minLevel - b.minLevel || a.name.localeCompare(b.name));
  return { ...data, tasks };
}
