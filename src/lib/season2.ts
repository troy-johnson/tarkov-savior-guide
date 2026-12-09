// Season 2 ("UNTAR Control") perk planner: types for src/data/season2.json (scripts/build_season2.py), the point
// math, and the saved picks. No runtime imports except playMode, so the tests can load it directly.
import { rawKey } from './playMode.ts';

export type ModifierKind = 'global' | 'positive' | 'negative';
// points: positive modifiers cost points (negative numbers), negative modifiers give points (positive numbers).
export type Modifier = { id: string; name: string; kind: ModifierKind; points: number; effect: string; note: string };
export type Season2File = { built_at: string; source: string; attribution: string; official: string; modifiers: Modifier[] };

// ASSUMPTION: BSG has not published a point cap or a pick limit for Season 2. The planner assumes that the net points
// must not go below MIN_NET_POINTS (0: the positives must be paid for by negatives). Change it here when BSG says more.
export const MIN_NET_POINTS = 0;
// No pick limit is known. Set a number to warn when a build has more personal modifiers than that.
export const MAX_PICKS: number | null = null;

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

export type Balance = { cost: number; gain: number; net: number; picks: number; over: boolean; tooMany: boolean };

// The point balance of a build. Global modifiers and unknown ids count for nothing.
export function balance(picks: readonly string[], mods: readonly Modifier[], minNet = MIN_NET_POINTS, maxPicks = MAX_PICKS): Balance {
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
  const net = gain - cost;
  return { cost, gain, net, picks: n, over: net < minNet, tooMany: maxPicks != null && n > maxPicks };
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

// Example builds for a two-player squad, in our own words. Each one nets to 0 points with the values of
// 2026-12-09; the planner shows the live total, so a changed value shows up at once.
export type Template = { id: string; name: string; why: string; picks: string[] };
export const TEMPLATES: Template[] = [
  {
    id: 'keep-gear', name: 'Keep your gear',
    why: 'Insurance is off for everyone, so buy it back through Peacekeeper and keep FIR loot in a bigger secure container. A duo rarely plays solo, so Extrovert costs little.',
    picks: ['peacekeepers-insurance', 'enhanced-secure-container', 'lockpicker', 'extrovert', 'schizo', 'loose-tongue'],
  },
  {
    id: 'hideout-money', name: 'Hideout and money',
    why: 'Start with a built hideout, weekly cash, and fast crafting. Pay with Scav runs and Fence standing: take it only if you plan to play PMC raids only.',
    picks: ['advanced-hideout', 'street-tax', 'fast-crafting', 'no-scav-runs', 'no-love-from-fence', 'extrovert'],
  },
  {
    id: 'fighter', name: 'PvP fighter',
    why: 'Move faster and longer and clear jams at once. The costs are mostly noise and small trade-offs, not combat stats.',
    picks: ['sprinter', 'marathon-runner', 'sturdy-bones', 'tap-rack-roll', 'extrovert', 'no-scav-runs', 'schizo', 'loose-tongue', 'unlucky', 'third-leg'],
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
