// Items tab: types for items-index.json and prices-<mode>.json (scripts/build_items.py), search, what a player still
// needs, and keep-or-sell advice. No runtime imports, so the tests can load it directly.

// [name, short name, inventory slots, 1 if it can be sold on the flea market]
export type IndexItem = [string, string, number, number];
// `only`: a quest need that exists in one game mode only ('regular' = PvP, 'pve').
export type Need = { task?: string; station?: string; level?: number; name: string; count: number; fir: boolean; only?: 'regular' | 'pve' };
export type ItemsIndex = { built_at: string; items: Record<string, IndexItem>; needed: Record<string, Need[]> };
// [flea 24 h average, flea last low, best trader price, index into traders (-1 if none)]
export type PriceRow = [number, number, number, number];
export type PriceFile = { built_at: string; updated_at: string; traders: string[]; prices: Record<string, PriceRow> };

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

// Items whose name or short name matches every word of the query. Exact short-name matches and name starts rank
// first; items that quests or the hideout need rank before others.
export function searchItems(index: ItemsIndex, query: string, limit = 30): string[] {
  const words = norm(query).split(' ').filter(Boolean);
  if (!words.length) return [];
  const q = words.join(' ');
  const hits: Array<[string, number]> = [];
  for (const [id, [name, short]] of Object.entries(index.items)) {
    const n = norm(name);
    const sh = norm(short);
    const hay = `${n} ${sh}`;
    if (!words.every((w) => hay.includes(w))) continue;
    const score = (sh === q ? 0 : n === q ? 1 : n.startsWith(q) || sh.startsWith(q) ? 2 : 3) * 2 + (index.needed[id] ? 0 : 1);
    hits.push([id, score * 1000 + name.length]);
  }
  return hits.sort((a, b) => a[1] - b[1]).slice(0, limit).map(([id]) => id);
}

// The needs of one game mode's quest list (Seasonal uses the PvP list: pass 'regular').
export const needsInMode = (needs: Need[], mode: 'regular' | 'pve'): Need[] => needs.filter((n) => !n.only || n.only === mode);

// The needs a player has not met yet: quests not done and hideout levels not built.
export function openNeeds(needs: Need[], taskDone: (taskId: string) => boolean, stationLevel: (stationId: string) => number): Need[] {
  return needs.filter((n) => (n.task ? !taskDone(n.task) : n.station ? stationLevel(n.station) < (n.level ?? 1) : true));
}

export function isCloseNeed(need: Need, player: Pick<NeedPlayer, 'taskActive' | 'level'>): boolean {
  if (need.task) return player.taskActive(need.task);
  return Boolean(need.station && player.level(need.station) + 1 === (need.level ?? 1));
}

export function itemsToKeep<Player extends NeedPlayer>(index: ItemsIndex, squad: Player[], mode: 'regular' | 'pve') {
  return Object.entries(index.needed).flatMap(([id, needs]) => {
    if (!index.items[id]) return [];
    const inMode = needsInMode(needs, mode);
    const per = squad.map((p) => ({ p, open: openNeeds(inMode, p.taskDone, p.level) }));
    const open = per.flatMap(({ p, open }) => open.map((need) => ({ p, need })));
    if (!open.length) return [];
    const close = open.some(({ p, need }) => isCloseNeed(need, p));
    return [{ id, per, close, fir: open.some(({ need }) => need.fir) }];
  }).sort((a, b) => Number(b.close) - Number(a.close) || Number(b.fir) - Number(a.fir)
    || index.items[a.id][0].localeCompare(index.items[b.id][0]));
}

export type Advice = { verdict: 'keep' | 'sell-flea' | 'sell-trader' | 'no-price'; text: string; perSlot: number };

// Keep it if an open need asks for it. Otherwise sell where it pays more. Found-in-raid matters only for keeping.
export function advise(open: Need[], price: PriceRow | undefined, slots: number, fleaOk: boolean, traderName: (i: number) => string): Advice {
  const flea = fleaOk && price ? price[0] || price[1] : 0;
  const trader = price?.[2] ?? 0;
  const best = Math.max(flea, trader);
  const perSlot = best ? Math.round(best / Math.max(1, slots)) : 0;
  if (open.length) {
    const total = open.reduce((a, n) => a + n.count, 0);
    const fir = open.some((n) => n.fir);
    return { verdict: 'keep', text: `Keep ${total}${fir ? ' found in raid' : ''}: ${[...new Set(open.map((n) => n.name))].slice(0, 3).join(', ')}${open.length > 3 ? ' and more' : ''}.`, perSlot };
  }
  if (!best) return { verdict: 'no-price', text: 'Not needed. No price data.', perSlot };
  if (flea > trader * 1.1) return { verdict: 'sell-flea', text: `Not needed. Sell on the flea market (about ${flea.toLocaleString()} ₽).`, perSlot };
  return { verdict: 'sell-trader', text: `Not needed. Sell to ${traderName(price![3])} for ${trader.toLocaleString()} ₽.`, perSlot };
}

// The raid screen's loot list: items that an open quest, an unbuilt hideout level, or the wishlist of a squad member
// still needs. `soon` marks needs that are close: an active quest, the next level of a station, or a wish.
export type LootNeed = Need & { who: string; soon: boolean };
export type DontSellRow = { id: string; name: string; short: string; total: number; needs: LootNeed[]; soon: number; people: number };
export type NeedPlayer = { name: string; taskDone: (taskId: string) => boolean; taskActive: (taskId: string) => boolean; level: (stationId: string) => number; wishes?: Map<string, number> };

// Rows with a close need first, then items more people need, then the larger counts.
export function dontSellList(index: ItemsIndex, players: NeedPlayer[], mode: 'regular' | 'pve' = 'regular'): DontSellRow[] {
  const rows: DontSellRow[] = [];
  const ids = new Set([...Object.keys(index.needed), ...players.flatMap((p) => [...(p.wishes?.keys() ?? [])])]);
  for (const id of ids) {
    if (!index.items[id]) continue;
    const needs = needsInMode(index.needed[id] ?? [], mode);
    const open: LootNeed[] = players.flatMap((p) => {
      const list: LootNeed[] = openNeeds(needs, p.taskDone, p.level).map((n) => ({
        ...n, who: p.name, soon: isCloseNeed(n, p),
      }));
      const wish = p.wishes?.get(id);
      return wish ? [...list, { name: 'Wishlist', count: wish, fir: false, who: p.name, soon: true }] : list;
    });
    if (!open.length) continue;
    rows.push({
      id, name: index.items[id][0], short: index.items[id][1], needs: open,
      total: open.reduce((a, n) => a + n.count, 0), soon: open.filter((n) => n.soon).length, people: new Set(open.map((n) => n.who)).size,
    });
  }
  return rows.sort((a, b) => Number(b.soon > 0) - Number(a.soon > 0) || b.people - a.people || b.total - a.total || a.name.localeCompare(b.name));
}

// Rows whose item name, short name, or need names contain every word of the query.
export function filterDontSell(rows: DontSellRow[], query: string): DontSellRow[] {
  const words = norm(query).split(' ').filter(Boolean);
  if (!words.length) return rows;
  return rows.filter((r) => {
    const hay = norm(`${r.name} ${r.short} ${r.needs.map((n) => n.name).join(' ')}`);
    return words.every((w) => hay.includes(w));
  });
}

// Items that match the query by name but have no row: nobody in the squad has a tracked need for them.
export function notNeeded(index: ItemsIndex, rows: DontSellRow[], query: string, limit = 5): string[] {
  const kept = new Set(rows.map((r) => r.id));
  return searchItems(index, query, Object.keys(index.items).length).filter((id) => !kept.has(id)).slice(0, limit);
}
