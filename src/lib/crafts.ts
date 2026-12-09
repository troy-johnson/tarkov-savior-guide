// Hideout crafts and barters: types for crafts-<mode>.json (scripts/build_crafts.py) and item-sources.json
// (scripts/build_sources.py), prices, the flea market fee, craft profit per hour, and what a player can do now.
// No runtime imports, so the tests can load it directly.

// [name, base price, flea 24 h average, flea last low, best trader sell price, trader index (-1 if none),
//  cheapest trader cash price (0 if none), trader index, loyalty level, 1 if it cannot be sold on the flea market]
export type CraftItem = [string, number, number, number, number, number, number, number, number, number];
// in: [item id, count, 1 if it is a tool (kept)]; out: [item id, count]; q: [task id, task name]; ed: needs a game edition.
export type Craft = { s: string; l: number; t: number; in: Array<[string, number, number?]>; out: [string, number]; q?: [string, string]; ed?: number };
export type CraftFile = {
  built_at: string;
  updated_at: string;
  attribution: string;
  fee: [number, number];
  traders: string[];
  traderIds: string[];
  stations: Record<string, string>;
  crafts: Craft[];
  items: Record<string, CraftItem>;
};

// How to get rows (item-sources.json).
export type SourceCost = { id: string; name: string; count: number; tool?: boolean };
export type Source =
  | { kind: 'barter'; trader: string; tid?: string; level: number; gives: number; cost: SourceCost[]; quest?: string; qid?: string }
  | { kind: 'craft'; station: string; sid?: string; level: number; hours: number; gives: number; cost: SourceCost[]; quest?: string; qid?: string };

// What a player has for these checks. ll: loyalty level per trader ID (only the traders the player set).
export type Maker = { levels: Record<string, number>; ll: Record<string, number>; taskDone: (taskId: string) => boolean; intel?: number };

// Flea market fee for selling `count` items at `price` each (tarkov.dev's formula, api.tarkov.dev fleaMarketFee).
// Intelligence Center level 3 takes 30% off. The Hideout Management skill is not counted.
export function fleaFee(basePrice: number, price: number, rates: [number, number], count = 1, intelLevel = 0): number {
  if (!basePrice || !price) return 0;
  const [ti, tr] = rates;
  let po = Math.log10(basePrice / price);
  if (price < basePrice) po = Math.pow(po, 1.08);
  let pr = Math.log10(price / basePrice);
  if (price >= basePrice) pr = Math.pow(pr, 1.08);
  let fee = basePrice * ti * Math.pow(4, po) * count + price * tr * Math.pow(4, pr) * count;
  if (intelLevel >= 3) fee *= 0.7;
  return Math.round(fee);
}

const fleaPrice = (it: CraftItem) => it[2] || it[3];

// Cheapest way to buy one: the flea 24 h average, or a trader's cash price (any loyalty level). 0 if no price.
export function buyPrice(it: CraftItem | undefined, traders: string[]): { price: number; where: string } {
  if (!it) return { price: 0, where: '' };
  const flea = it[9] ? 0 : fleaPrice(it);
  const trader = it[6];
  if (trader && (!flea || trader <= flea)) return { price: trader, where: `${traders[it[7]] ?? 'trader'} LL${it[8]}` };
  return flea ? { price: flea, where: 'flea' } : { price: 0, where: '' };
}

// Best money for selling one: the flea 24 h average after the fee, or the best trader price.
export function sellPrice(it: CraftItem | undefined, file: Pick<CraftFile, 'fee' | 'traders'>, intelLevel = 0): { price: number; where: string; fee: number } {
  if (!it) return { price: 0, where: '', fee: 0 };
  const flea = it[9] ? 0 : fleaPrice(it);
  const fee = flea ? fleaFee(it[1], flea, file.fee, 1, intelLevel) : 0;
  const net = flea - fee;
  if (flea && net > it[4]) return { price: net, where: 'flea', fee };
  return it[4] ? { price: it[4], where: file.traders[it[5]] ?? 'trader', fee: 0 } : { price: 0, where: '', fee: 0 };
}

// Cost of the inputs. Tools are kept, so they cost nothing. missing: inputs with no price.
export function inputCost(inputs: Array<{ id: string; count: number; tool?: boolean }>, file: Pick<CraftFile, 'items' | 'traders'>): { cost: number; missing: string[] } {
  let cost = 0;
  const missing: string[] = [];
  for (const r of inputs) {
    if (r.tool) continue;
    const p = buyPrice(file.items[r.id], file.traders).price;
    if (p) cost += p * r.count;
    else missing.push(r.id);
  }
  return { cost: Math.round(cost), missing };
}

export type CraftProfit = { craft: Craft; cost: number; value: number; profit: number; perHour: number; sellWhere: string; fee: number; priced: boolean };

export function craftProfit(craft: Craft, file: CraftFile, intelLevel = 0): CraftProfit {
  const { cost, missing } = inputCost(craft.in.map(([id, count, tool]) => ({ id, count, tool: Boolean(tool) })), file);
  const sell = sellPrice(file.items[craft.out[0]], file, intelLevel);
  const value = sell.price * craft.out[1];
  const priced = !missing.length && sell.price > 0;
  const profit = value - cost;
  const hours = craft.t / 3600;
  return { craft, cost, value, profit, perHour: priced && hours > 0 ? Math.round(profit / hours) : 0, sellWhere: sell.where, fee: sell.fee * craft.out[1], priced };
}

// What the Profit page sorts by: profit per hour (keeps the station busy) or profit per craft (one run).
export type ProfitSort = 'hour' | 'total';
const metric = (r: CraftProfit, by: ProfitSort) => (by === 'total' ? r.profit : r.perHour);

// Crafts of each station, best first by `by`; crafts without full prices go last. Stations sort by their best craft.
export function rankCrafts(file: CraftFile, intelLevel = 0, by: ProfitSort = 'hour'): Array<{ station: string; name: string; rows: CraftProfit[] }> {
  const perStation = new Map<string, CraftProfit[]>();
  for (const c of file.crafts) {
    const rows = perStation.get(c.s) ?? [];
    rows.push(craftProfit(c, file, intelLevel));
    perStation.set(c.s, rows);
  }
  return [...perStation.entries()]
    .map(([station, rows]) => ({ station, name: file.stations[station] ?? station, rows: rows.sort((a, b) => Number(b.priced) - Number(a.priced) || metric(b, by) - metric(a, by)) }))
    .sort((a, b) => (b.rows[0] ? metric(b.rows[0], by) : 0) - (a.rows[0] ? metric(a.rows[0], by) : 0));
}

// Why a player cannot do a craft or barter now (empty: they can). A trader level the player did not set is "unknown".
export function blockers(src: { kind: 'craft'; sid?: string; level: number; qid?: string; quest?: string; station?: string } | { kind: 'barter'; tid?: string; level: number; qid?: string; quest?: string; trader?: string }, p: Maker): { ok: boolean; why: string[]; unknown: boolean } {
  const why: string[] = [];
  let unknown = false;
  if (src.kind === 'craft') {
    const have = src.sid ? p.levels[src.sid] ?? 0 : 0;
    if (have < src.level) why.push(`${src.station ?? 'Station'} ${src.level} (has ${have})`);
  } else {
    const ll = src.tid ? p.ll[src.tid] : undefined;
    if (ll == null) unknown = src.level > 1;
    else if (ll < src.level) why.push(`${src.trader ?? 'Trader'} LL${src.level} (has LL${ll})`);
  }
  if (src.qid && !p.taskDone(src.qid)) why.push(`quest ${src.quest ?? src.qid}`);
  return { ok: !why.length && !unknown, why, unknown: unknown && !why.length };
}

// Same check for a craft from crafts-<mode>.json.
export function craftBlockers(c: Craft, stationName: string, p: Maker) {
  return blockers({ kind: 'craft', sid: c.s, level: c.l, qid: c.q?.[0], quest: c.q?.[1], station: stationName }, p);
}

export const rub = (n: number) => `${Math.round(n).toLocaleString('en-US')} ₽`;
export const duration = (s: number) => (s >= 3600 ? `${Math.round((s / 3600) * 10) / 10} h` : `${Math.round(s / 60)} min`);
