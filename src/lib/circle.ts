// Cultist Circle (#/circle): types for circle-<mode>.json (scripts/build_circle.py), the buy cost of an item, base
// value per rouble, and the cheapest set of up to 5 items whose base values reach a target.
// Rules: EFT Wiki, page Hideout, section "Cultist Circle" (see docs/cultist-circle.md). No runtime imports, so the
// tests can load it directly.

// [name, base value, flea 24 h average (0 if none), cheapest trader cash price (0 if none), trader index (-1 if none),
//  loyalty level, width, height]
export type CircleItem = [string, number, number, number, number, number, number, number];
// [the items of the ritual, duration, outcome, 1 if it can be repeated]
export type Ritual = [string, string, string, number];
export type CircleFile = {
  built_at: string;
  updated_at: string;
  attribution: string;
  wiki_revid: number;
  traders: string[];
  special: Record<string, Ritual[]>;
  items: Record<string, CircleItem>;
};

export const SLOTS = 5;
export const GRID_W = 9;
export const GRID_H = 6;
export const GRID_CELLS = GRID_W * GRID_H;
// The Sacred Amulet adds 15% to the value of the sacrifice (wiki). The Hideout Management skill adds more; the
// wiki gives no number, so the app does not count it.
export const AMULET_BONUS = 0.15;

export type Target = { value: number; label: string; text: string };
export const TARGETS: Target[] = [
  { value: 400_000, label: '400,000 ₽', text: '25% chance of a 6 h ritual that gives items for your active quests and unbuilt hideout levels. Otherwise 14 h.' },
  { value: 350_001, label: '350,001 ₽', text: '14 h ritual with a higher chance of rare, high-value items.' },
];

export type Cost = { cost: number; from: 'flea' | 'trader' | null };

// The cheaper of the flea 24 h average and the trader cash price. With `flea` off, only the trader price counts.
export function buyCost(row: CircleItem, flea: boolean): Cost {
  const f = flea ? row[2] : 0;
  const t = row[3];
  if (f && (!t || f <= t)) return { cost: f, from: 'flea' };
  if (t) return { cost: t, from: 'trader' };
  return { cost: 0, from: null };
}

// An item fits the 9x6 circle grid when it fits in either direction.
export const fitsGrid = (w: number, h: number) => (w <= GRID_W && h <= GRID_H) || (h <= GRID_W && w <= GRID_H);

export type Candidate = { id: string; name: string; base: number; cost: number; from: 'flea' | 'trader'; area: number; perRub: number };
export type CandidateOpts = { flea: boolean; exclude?: Set<string>; allowRituals?: boolean };

// Items that can be bought and fit the grid, minus excluded items and (unless allowed) items with a special ritual.
export function candidates(file: CircleFile, opts: CandidateOpts): Candidate[] {
  const out: Candidate[] = [];
  for (const [id, row] of Object.entries(file.items)) {
    if (opts.exclude?.has(id) || (!opts.allowRituals && file.special[id]) || !fitsGrid(row[6], row[7])) continue;
    const { cost, from } = buyCost(row, opts.flea);
    if (!cost || !from) continue;
    out.push({ id, name: row[0], base: row[1], cost, from, area: row[6] * row[7], perRub: row[1] / cost });
  }
  return out;
}

// Base value per rouble, best first; ties go to the larger base value.
export const bestValue = (list: Candidate[], limit = 30): Candidate[] =>
  [...list].sort((a, b) => b.perRub - a.perRub || b.base - a.base).slice(0, limit);

// The base total that the items must reach so that the sacrifice value reaches `target`.
export const baseNeeded = (target: number, amulet: boolean): number => (amulet ? Math.ceil(target / (1 + AMULET_BONUS)) : target);
// The sacrifice value of a base total.
export const sacrificeValue = (base: number, amulet: boolean): number => (amulet ? Math.floor(base * (1 + AMULET_BONUS)) : base);

// Items that no other item beats: another item with at least the base value, no higher cost, and no more grid cells
// makes an item useless for the search, because the search may take the same item more than once.
export function paretoFront(list: Candidate[]): Candidate[] {
  const sorted = [...list].sort((a, b) => a.cost - b.cost || b.base - a.base || a.area - b.area);
  const kept: Candidate[] = [];
  for (const c of sorted) {
    if (!kept.some((k) => k.base >= c.base && k.area <= c.area && k.cost <= c.cost)) kept.push(c);
  }
  return kept;
}

export type Combo = { items: Candidate[]; base: number; cost: number; area: number };

// The cheapest set of at most `slots` items (the same item may repeat) whose base values add up to `need` or more,
// with at most `cells` grid cells in total. Branch and bound over the Pareto front; exact for these rules.
// The cell count is a quick check only: items that fit by area can still fail to fit by shape.
export function cheapestCombo(list: Candidate[], need: number, slots = SLOTS, cells = GRID_CELLS): Combo | null {
  if (need <= 0) return { items: [], base: 0, cost: 0, area: 0 };
  const c = paretoFront(list).sort((a, b) => b.base - a.base || a.cost - b.cost);
  if (!c.length) return null;
  // Best base per rouble from index i to the end: no set of items from there can cost less than need / that ratio.
  const ratio = new Array<number>(c.length + 1).fill(0);
  for (let i = c.length - 1; i >= 0; i--) ratio[i] = Math.max(ratio[i + 1], c[i].perRub);
  let best: Combo | null = null;
  const pick: Candidate[] = [];
  const walk = (start: number, left: number, rest: number, cost: number, area: number) => {
    for (let i = start; i < c.length; i++) {
      const it = c[i];
      if (it.base * left < rest) break;
      if (best && cost + rest / ratio[i] >= best.cost) break;
      if (area + it.area > cells) continue;
      if (best && cost + it.cost >= best.cost) continue;
      pick.push(it);
      if (it.base >= rest) {
        const items = [...pick];
        best = { items, base: items.reduce((a, x) => a + x.base, 0), cost: cost + it.cost, area: area + it.area };
      } else if (left > 1) {
        walk(i, left - 1, rest - it.base, cost + it.cost, area + it.area);
      }
      pick.pop();
    }
  };
  walk(0, slots, need, 0, 0);
  return best;
}

// Same items next to each other with a count, for display.
export function groupItems(items: Array<{ id: string }>): Array<{ id: string; count: number }> {
  const out: Array<{ id: string; count: number }> = [];
  for (const it of items) {
    const last = out.find((o) => o.id === it.id);
    if (last) last.count++;
    else out.push({ id: it.id, count: 1 });
  }
  return out;
}

export type Tally = { base: number; value: number; cost: number; unpriced: number; cells: number; count: number };

// The manual builder's running totals. Items with no buy price add 0 to the cost and count as unpriced.
export function tally(file: CircleFile, ids: string[], flea: boolean, amulet: boolean): Tally {
  let base = 0, cost = 0, unpriced = 0, cells = 0;
  for (const id of ids) {
    const row = file.items[id];
    if (!row) continue;
    base += row[1];
    cells += row[6] * row[7];
    const c = buyCost(row, flea).cost;
    if (c) cost += c;
    else unpriced++;
  }
  return { base, value: sacrificeValue(base, amulet), cost, unpriced, cells, count: ids.length };
}

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

// Items whose name has every word of the query; names that start with the query first, then the larger base value.
export function searchCircle(file: CircleFile, query: string, limit = 12): string[] {
  const words = norm(query).split(' ').filter(Boolean);
  if (!words.length) return [];
  const q = words.join(' ');
  const hits: Array<[string, number, number]> = [];
  for (const [id, row] of Object.entries(file.items)) {
    const n = norm(row[0]);
    if (!words.every((w) => n.includes(w))) continue;
    hits.push([id, n.startsWith(q) ? 0 : 1, row[1]]);
  }
  return hits.sort((a, b) => a[1] - b[1] || b[2] - a[2]).slice(0, limit).map(([id]) => id);
}
