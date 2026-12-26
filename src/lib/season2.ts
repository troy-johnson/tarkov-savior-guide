// Season 2 ("UNTAR Control") perk planner: types for src/data/season2.json (scripts/build_season2.py), the point
// math, and the saved picks. No runtime imports except playMode, so the tests can load it directly.
import { rawKey } from './playMode.ts';

export type ModifierKind = 'global' | 'positive' | 'negative';
// points: positive modifiers cost points (negative numbers), negative modifiers give points (positive numbers).
export type Modifier = { id: string; name: string; kind: ModifierKind; points: number; effect: string; note: string };
export type Season2File = { built_at: string; source: string; attribution: string; official: string; modifiers: Modifier[] };

// The budget rule, confirmed by the squad in game on 26 December 2026: there is no cap, but the points must be even.
// Net points must be exactly 0, so the negatives pay for the positives with nothing left over.

// Each player's picks are saved as JSON (a list of modifier ids) in the note of the Seasonal record "perks", so it
// syncs with the squad. The raw key is "seasonal--perks" in every game mode.
export const PERKS_KEY = 'perks';
export const PERKS_RAW_KEY = rawKey('seasonal', PERKS_KEY);

export function parsePerks(note: string | undefined, known?: ReadonlySet<string>): string[] {
  try {
    const v = JSON.parse(note || '[]');
    if (!Array.isArray(v)) return [];
    const out: string[] = [];
    for (const id of v) if (typeof id === 'string' && /^[a-z0-9-]{1,60}$/.test(id) && !out.includes(id) && (!known || known.has(id))) out.push(id);
    return out;
  } catch {
    return [];
  }
}

export type Balance = { cost: number; gain: number; net: number; picks: number };

// The point balance of a build. Global modifiers and unknown ids count for nothing.
export function balance(picks: readonly string[], mods: readonly Modifier[]): Balance {
  const byId = new Map(mods.map((m) => [m.id, m]));
  let cost = 0;
  let gain = 0;
  let n = 0;
  for (const id of new Set(picks)) {
    const m = byId.get(id);
    if (!m || m.kind === 'global') continue;
    n++;
    if (m.points < 0) cost += -m.points;
    else gain += m.points;
  }
  return { cost, gain, net: gain - cost, picks: n };
}

// What to change when a build is not even; null when it is.
export function unevenText(net: number): string | null {
  if (!net) return null;
  const n = Math.abs(net);
  const points = `${n} point${n === 1 ? '' : 's'}`;
  return net < 0 ? `${points} short. Add negative modifiers or remove positive ones.` : `${points} left over. Add positive modifiers or remove negative ones.`;
}

// Adds or removes one modifier. Global modifiers cannot be picked.
export function togglePick(picks: readonly string[], id: string, mods: readonly Modifier[]): string[] {
  if (picks.includes(id)) return picks.filter((p) => p !== id);
  const m = mods.find((x) => x.id === id);
  return m && m.kind !== 'global' ? [...picks, id] : [...picks];
}

// Search on name, effect, and note (all words must match, any order).
export function matchesSearch(m: Modifier, q: string): boolean {
  const hay = `${m.name} ${m.effect} ${m.note}`.toLowerCase();
  return q.toLowerCase().split(/\s+/).filter(Boolean).every((w) => hay.includes(w));
}

// Example builds for a two-player squad, in our own words. Each one nets to 0 points with the launch
// values of 2026-12-26; the planner shows the live total, so a changed value shows up at once.
export type Template = { id: string; name: string; why: string; picks: string[] };
export const TEMPLATES: Template[] = [
  {
    id: 'flea-scav-duo', name: 'Flea and Scav duo, few hours',
    why: 'For a duo with about 10 hours a week who use the flea market and Scav runs. The gains work while you are offline or protect quest items. The costs leave the flea market, Scav runs, and Fence reputation alone.',
    picks: ['advanced-hideout', 'enhanced-secure-container', 'street-tax', 'schizo', 'no-repairs', 'extrovert', 'third-leg', 'polydipsia', 'chronic-fatigue-syndrome'],
  },
  {
    id: 'keep-gear', name: 'Keep your gear',
    why: 'Insurance is off for everyone, so buy it back through Peacekeeper and keep FIR loot in a bigger secure container. A duo rarely plays solo, so Extrovert costs little.',
    picks: ['peacekeepers-insurance', 'enhanced-secure-container', 'lockpicker', 'extrovert', 'schizo', 'loose-tongue', 'third-leg'],
  },
  {
    id: 'hideout-money', name: 'Hideout and money',
    why: 'Start with a built hideout, weekly cash, and fast crafting. Pay with Scav runs and Fence standing: take it only if you plan to play PMC raids only.',
    picks: ['advanced-hideout', 'street-tax', 'fast-crafting', 'no-scav-runs', 'no-love-from-fence', 'extrovert', 'schizo'],
  },
  {
    id: 'fighter', name: 'PvP fighter',
    why: 'Move faster and longer and clear jams at once. The costs are mostly noise and small trade-offs, not combat stats.',
    picks: ['sprinter', 'marathon-runner', 'sturdy-bones', 'tap-rack-roll', 'extrovert', 'no-scav-runs', 'schizo', 'loose-tongue', 'no-repairs', 'unlucky', 'third-leg'],
  },
];

// Builds that creators and guide sites have shown. Picks come from the source; `maybe` holds the picks the creator
// was not sure about. Each pick id must exist in season2.json (a test checks this).
export type CreatorBuild = { id: string; name: string; by: string; kind: 'streamer' | 'guide'; url: string; date: string; picks: string[]; maybe?: string[]; note?: string };
export const CREATOR_BUILDS: CreatorBuild[] = [
  {
    id: 'pestily', name: "Pestily's build", by: 'Pestily', kind: 'streamer', date: '2026-11-20',
    url: 'https://www.youtube.com/watch?v=8gPT6vnJL2U&t=1769s',
    picks: ['introvert', 'kleptomaniac', 'advanced-hideout', 'sprinter', 'prodigy',
      'schizo', 'no-repairs', 'loose-tongue', 'no-love-from-fence', 'no-scav-runs', 'deadline', 'polydipsia', 'chronic-fatigue-syndrome', 'allergic', 'third-leg', 'unlucky'],
    maybe: ['osteoporosis', 'coagulopathy'],
    note: 'From the "My picks" part of his Season 2 deep dive video, as written down by the squad.',
  },
  {
    id: 'timesaver-solo', name: 'Solo economy', by: 'timesaver.gg', kind: 'guide', date: '2026-12-02',
    url: 'https://timesaver.gg/blog/tarkov-season-2-modifiers-list',
    picks: ['introvert', 'kleptomaniac', 'fast-crafting', 'street-tax', 'schizo', 'loose-tongue', 'no-repairs', 'third-leg'],
  },
  {
    id: 'timesaver-hideout', name: 'Hideout rush', by: 'timesaver.gg', kind: 'guide', date: '2026-12-02',
    url: 'https://timesaver.gg/blog/tarkov-season-2-modifiers-list',
    picks: ['advanced-hideout', 'enhanced-secure-container', 'refs-builders', 'no-flea-market'],
  },
  {
    id: 'timesaver-pvp', name: 'PvP fighter', by: 'timesaver.gg', kind: 'guide', date: '2026-12-02',
    url: 'https://timesaver.gg/blog/tarkov-season-2-modifiers-list',
    picks: ['thrombophilia', 'sprinter', 'no-scav-runs', 'schizo', 'loose-tongue', 'no-love-from-fence', 'unlucky'],
  },
];

// Creator videos about the modifiers whose picks nobody has written down yet. Watch them for the picks.
export type CreatorVideo = { by: string; title: string; url: string; date: string; note?: string };
export const CREATOR_VIDEOS: CreatorVideo[] = [
  { by: 'Airwingmarine', title: "UNTAR Control Modifiers: What's New, What Changed, What to Avoid", url: 'https://www.youtube.com/watch?v=oK7Bw8oJEBE', date: '2026-11-23',
    note: 'Goes through every modifier on the official list of 19 November.' },
  { by: 'SheefGG', title: 'Nikita Revealed Season 2 Modifiers!', url: 'https://www.youtube.com/watch?v=5XCXIR2gIV4', date: '2026-11-13',
    note: 'Theory crafting from the first reveal, before the full list and point costs of 19 November.' },
  { by: 'LVNDMARK', title: 'Modifiers Picked (Twitch clip)', url: 'https://www.twitch.tv/lvndmark/clip/ObedientIncredulousCougarWholeWheat-1QQMU5QLqHMW7dNv', date: '2026-08-03',
    note: 'His Season 1 (Kord Breach) picks. He has not shown Season 2 picks yet.' },
];

// Season 2 starter checklist: what to do in the first days, in our own words, from the global modifiers. Each player
// ticks their own items. The ticks are saved as JSON (a list of item ids) in the note of the Seasonal record
// "s2-start" (raw key "seasonal--s2-start"), so they sync with the squad. The page lets you tick only in Seasonal mode.
export type ChecklistItem = { id: string; title: string; text: string; rule: string };
export const CHECKLIST_KEY = 's2-start';
export const CHECKLIST_RAW_KEY = rawKey('seasonal', CHECKLIST_KEY);
export const STARTER_CHECKLIST: ChecklistItem[] = [
  { id: 'pick-perks', rule: 'Personal modifiers', title: 'Pick your perks before the first raid',
    text: 'Use the perk planner on this page. Agree on a build with your squad, so you do not both pay for the same thing.' },
  { id: 'un-radio', rule: 'UNTAR Control', title: 'Get the UN radio first',
    text: 'You get the radio at the start of the UNTAR Control task line. Without it, any kill makes the UN hostile to you for the rest of the raid. With it equipped, the UN checks each kill, and forgives you if the target was a Scav or attacked first. Until the check ends, you count as an enemy.' },
  { id: 'keep-fir', rule: 'Peace Market', title: 'Keep found-in-raid items',
    text: 'The flea market stays closed until the new global task is done. Quest and hideout items must come from raids, so do not sell FIR items that you still need.' },
  { id: 'fuel-task', rule: 'Peace Market', title: 'Gather fuel for Peacekeeper',
    text: 'The global task asks all players to gather fuel for Peacekeeper. More fuel opens the flea market sooner and gives better trading conditions. BSG has not said which fuel items count, so read the task before you hand anything in.' },
  { id: 'save-euros', rule: 'Peace Market', title: 'Save your euros',
    text: 'The seasonal flea market uses only euros, and Peacekeeper sells for euros in every game mode. Car extracts cost euros too, and they no longer raise Fence reputation. Keep the euros that you find.' },
  { id: 'buy-traders', rule: 'Peace Market', title: 'Buy from traders',
    text: 'Without the flea market, traders are the only shop. Buy ammo, armor, and meds at each restock, and check barters.' },
  { id: 'cheap-kits', rule: 'No Insurance', title: 'Run cheap kits',
    text: 'Insurance is off, so gear that you lose does not come back. Take kits that you can lose until your stash can pay for better ones.' },
  { id: 'stock-meds', rule: 'Supply Shortage', title: 'Stock meds and food',
    text: 'Food, meds, large backpacks, and explosives are scarce. Most traders no longer sell the valuable ones, but Peacekeeper has some of them. Keep spare meds, food, and water, and do not sell them early.' },
  { id: 'scav-cooldown', rule: 'Tough Times', title: 'Plan for a long Scav cooldown',
    text: 'At the start of the season, the player Scav cooldown is much longer. Do not count on Scav runs for money or loot in the first days.' },
  { id: 'check-extracts', rule: 'Tough Times', title: 'Check extracts in every raid',
    text: 'The rules changed on Ground Zero, Interchange, Customs, Woods, Shoreline, Lighthouse, and Streets. Some extracts open late, or need a skill level or certain gear. Check the list before you move out. A GPS navigator (from the introductory raid, or Ragman) shows the way to an extract, but it does not work on every map. After a raid, mark each extract that you saw open or closed (raid planner, Prepare tab, in Seasonal mode). The squad sees your marks.' },
  { id: 'squad-extracts', rule: 'Tough Times', title: 'Do not plan on solo extracts in a squad',
    text: 'Some new extracts are for solo players only. They do not work for anyone who queued in a group, so agree on an extract that your whole squad can use.' },
  { id: 'un-troops', rule: 'UNTAR Control', title: 'Follow the UN rules',
    text: 'At a UN checkpoint, do not run, aim, or stay long, and do not fire near the troops. Obey a warning at once. Do not enter areas marked "Sealed by UNTAR", and do not open UN crates. If you do, the UN is hostile for the rest of the raid and its extracts are closed to you.' },
];
export const CHECKLIST_IDS = new Set(STARTER_CHECKLIST.map((c) => c.id));

// Adds or removes one checklist item. Unknown ids are dropped.
export function toggleChecked(list: readonly string[], id: string): string[] {
  const clean = list.filter((x) => CHECKLIST_IDS.has(x));
  if (clean.includes(id)) return clean.filter((x) => x !== id);
  return CHECKLIST_IDS.has(id) ? [...clean, id] : clean;
}
