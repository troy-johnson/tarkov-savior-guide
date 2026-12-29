// Gun builder data: turns src/data/gun-parts.json, gun-offers-<mode>.json (scripts/build_guns.py), and what a player has
// unlocked into builds. No runtime imports from the app, so the tests can load it directly.
import { bestBuild, flat, stats, type Found, type Goal, type GunBase, type GunPart, type GunSlot, type Shop, type Sight, type Stats } from './gunBuild.ts';

type SlotRow = [name: string, list: number, required?: 1];
type PartRow = { n: string; f: string; w: number; e?: number; r?: number; o?: 1 | 2 | 3; z?: number[]; q?: 1; c?: number; s?: SlotRow[] };
export type GunRow = {
  n: string; f: string; k: string; cal: string; w: number; e: number; v: number; h: number; rpm: number; auto: 0 | 1;
  s: SlotRow[]; a: string[]; aw: number; d: string; ss: [ergo: number, recoilV: number];
};
export type AmmoRow = [name: string, pen: number, damage: number, pellets: number, weight: number, recoil: number, armorDamage: number, penSpread: number];
export type ArmorRow = [name: string, durability: number, destructibility: number, blunt: number];
export type GunFile = {
  built_at: string; attribution: string; ids: string[]; guns: Record<string, GunRow>; parts: Record<string, PartRow>;
  presets: Record<string, [gun: string, name: string, parts: Array<[id: string, count: number]>]>;
  ammo: Record<string, AmmoRow>; armor: Record<'chest' | 'head', Record<string, ArmorRow>>; lists: number[][]; conflicts: number[][];
};
type CashRow = [trader: number, level: number, price: number, quest?: string];
export type OfferFile = {
  built_at: string; updated_at: string; traders: string[]; traderIds: string[]; quests: Record<string, string>;
  // t: trader cash offers, f: flea market price and player level, b: only from a barter or a craft (base price).
  offers: Record<string, { t?: CashRow[]; f?: [price: number, level: number]; b?: number }>;
};

// What a player can buy. `all`: everything, for the Meta build.
export type Access = { ll: Record<string, number>; taskDone: (id: string) => boolean; flea: boolean; level: number; all?: boolean };
export const META: Access = { ll: {}, taskDone: () => true, flea: true, level: 99, all: true };
export type Offer = { price: number; from: 'trader' | 'flea' | 'made'; trader?: string; level?: number; quest?: string };

const SIGHTS: Record<number, Sight> = { 1: 'red', 2: 'scope', 3: 'special' };

export class Armory {
  readonly file: GunFile;
  readonly shopFile: OfferFile;
  readonly sellers: Array<{ id: string; name: string }>; // The traders that sell guns, parts, or ammo.
  private parts = new Map<string, GunPart | undefined>();
  private lists: string[][];
  private against = new Map<string, string[]>();
  private presetsOf = new Map<string, string[]>();

  constructor(file: GunFile, shopFile: OfferFile) {
    this.file = file;
    this.shopFile = shopFile;
    const sells = new Set(Object.values(shopFile.offers).flatMap((o) => (o.t ?? []).map((c) => c[0])));
    this.sellers = shopFile.traderIds.map((id, i) => ({ id, name: shopFile.traders[i] })).filter((_, i) => sells.has(i));
    this.lists = file.lists.map((l) => l.map((n) => file.ids[n]));
    const add = (a: string, b: string) => { const l = this.against.get(a); if (l) l.push(b); else this.against.set(a, [b]); };
    for (const [a, ...bs] of file.conflicts) for (const b of bs) { add(file.ids[a], file.ids[b]); add(file.ids[b], file.ids[a]); }
    for (const [id, [gun]] of Object.entries(file.presets)) this.presetsOf.set(gun, [...(this.presetsOf.get(gun) ?? []), id]);
  }

  private slots = (rows?: SlotRow[]): GunSlot[] => (rows ?? []).map(([name, list, must]) => ({ name, required: must === 1, allowed: this.lists[list] }));
  name = (id: string) => this.file.parts[id]?.n ?? this.file.guns[id]?.n ?? this.file.ammo[id]?.[0] ?? id;
  fullName = (id: string) => this.file.parts[id]?.f ?? this.file.guns[id]?.f ?? this.file.presets[id]?.[1] ?? this.name(id);

  // The parts for one gun: a full magazine weighs more with that gun's rounds.
  partOf(gunId: string) {
    const round = this.file.guns[gunId].aw;
    return (id: string): GunPart | undefined => {
      const key = `${id} ${round}`;
      if (this.parts.has(key)) return this.parts.get(key);
      const p = this.file.parts[id];
      const out: GunPart | undefined = p && {
        id, ergo: p.e ?? 0, recoil: p.r ?? 0, weight: p.w + (p.c ?? 0) * round, slots: this.slots(p.s), conflicts: this.against.get(id) ?? [],
        sight: p.o && SIGHTS[p.o], silencer: p.q === 1, capacity: p.c,
      };
      this.parts.set(key, out);
      return out;
    };
  }

  gun(id: string): GunBase {
    const g = this.file.guns[id];
    return { id, ergo: g.e, recoil: 0, weight: g.w, slots: this.slots(g.s), conflicts: this.against.get(id) ?? [], recoilV: g.v, recoilH: g.h };
  }

  // The cheapest way to buy an item now, or null.
  offer(id: string, who: Access): Offer | null {
    const o = this.shopFile.offers[id];
    if (!o) return null;
    let best: Offer | null = null;
    for (const [t, level, price, quest] of o.t ?? []) {
      const trader = this.shopFile.traderIds[t];
      if (!who.all && (level > (who.ll[trader] ?? 1) || (quest && !who.taskDone(quest)))) continue;
      if (!best || price < best.price) best = { price, from: 'trader', trader, level, quest };
    }
    if (o.f && who.flea && who.level >= o.f[1] && (!best || o.f[0] < best.price)) best = { price: o.f[0], from: 'flea' };
    // Most items without a trader or the flea market come from a barter or a craft. Only the Meta build counts them.
    if (!best && who.all && o.b != null) best = { price: o.b, from: 'made' };
    return best;
  }

  presets = (gunId: string): readonly string[] => this.presetsOf.get(gunId) ?? [];
  // The parts that come with a preset (none for a bare gun), with their counts.
  contents = (id: string) => new Map<string, number>(this.file.presets[id]?.[2] ?? []);

  // Ways to get the gun: bare, or a preset whose parts come with it.
  starts(gunId: string, who: Access) {
    const rows = [gunId, ...this.presets(gunId)].map((id) => ({ id, offer: this.offer(id, who), have: this.contents(id) }))
      .flatMap((s) => (s.offer ? [{ ...s, offer: s.offer }] : [])).sort((a, b) => a.offer.price - b.offer.price);
    // Meta can buy every part, so only the cheapest way matters.
    return who.all ? rows.slice(0, 1) : rows;
  }

  stock(gunId: string): Stats & { parts: string[] } {
    const g = this.file.guns[gunId];
    const partOf = this.partOf(gunId);
    const parts = this.file.presets[g.d][2].flatMap(([id, n]) => Array<string>(n).fill(id));
    return { ...stats(this.gun(gunId), parts.map((id) => partOf(id)!)), ergo: g.ss[0], recoilV: g.ss[1], parts };
  }

  // Rounds that the player can buy, the one with the most penetration first.
  ammo(gunId: string, who: Access) {
    return this.file.guns[gunId].a.map((id) => ({ id, row: this.file.ammo[id], offer: this.offer(id, who) }))
      .filter((a): a is typeof a & { offer: Offer } => a.offer != null).sort((a, b) => b.row[1] - a.row[1] || b.row[2] - a.row[2]);
  }
}

// `sight`: the sight that the player picked, or null.
export type GunGoal = { sight: string | null; silenced: boolean; minErgo: number };
export const GEAR = 0.15;
export type Plan = {
  build: Found; start: { id: string; offer: Offer }; total: number; sight: string | null; silenced: boolean;
  // What to buy: the parts that do not come with the gun.
  buy: Array<{ id: string; count: number; offer: Offer | null }>;
  // Parts that come with the gun and are on the build.
  kept: string[];
};

// The best build that a player can get for a gun, or null when they cannot get the gun.
export function planGun(a: Armory, gunId: string, who: Access, goal: GunGoal, maxTries?: number): Plan | null {
  const gun = a.gun(gunId);
  const partOf = a.partOf(gunId);
  let best: Plan | null = null;
  for (const { id, offer, have } of a.starts(gunId, who)) {
    const cash = (p: string) => a.offer(p, who);
    // The player picked the sight, so it counts even when they cannot buy it yet.
    const later = (p: string) => (p === goal.sight ? a.offer(p, META)?.price ?? 0 : null);
    const shop: Shop = { price: (p) => (have.has(p) ? 0 : cash(p)?.price ?? later(p)), limit: (p) => (have.has(p) && !cash(p) && p !== goal.sight ? have.get(p) : undefined) };
    const mags = gun.slots.find((s) => s.name === 'mod_magazine')?.allowed ?? [];
    // 30 rounds, or the biggest magazine below that.
    const minCapacity = Math.min(30, Math.max(0, ...mags.filter((m) => shop.price(m) != null).map((m) => partOf(m)?.capacity ?? 0)));
    const full: Goal = { ...goal, minCapacity, gear: GEAR };
    // When no build has everything that the player asked for: some guns always have a silencer, and some can never have one.
    const ways = (goal.sight ? [goal.sight, null] : [null]).flatMap((sight) => [goal.silenced, !goal.silenced].map((silenced) => ({ sight, silenced })));
    for (const { sight, silenced } of ways) {
      const build = bestBuild(gun, partOf, shop, { ...full, sight, silenced }, maxTries);
      if (!build) continue;
      const left = new Map(have);
      const kept: string[] = [];
      const need = new Map<string, number>();
      for (const p of build.parts) {
        const n = left.get(p) ?? 0;
        if (n > 0) { left.set(p, n - 1); kept.push(p); } else need.set(p, (need.get(p) ?? 0) + 1);
      }
      const buy = [...need].map(([p, count]) => ({ id: p, count, offer: cash(p) ?? a.offer(p, META) }));
      const total = offer.price + buy.reduce((s, b) => s + (b.offer?.price ?? 0) * b.count, 0);
      const plan: Plan = { build, start: { id, offer }, total, sight, silenced, buy, kept };
      if (!best || beats(plan, best, goal.silenced)) best = plan;
      break;
    }
  }
  return best;
}

// Better: has the sight, is silenced or not as asked, keeps enough ergonomics, then less recoil. Money decides near ties (200,000 roubles for 1 point).
export function beats(a: Plan, b: Plan, silenced: boolean): boolean {
  if ((a.sight != null) !== (b.sight != null)) return a.sight != null;
  if (a.silenced !== b.silenced) return a.silenced === silenced;
  if (a.build.reached !== b.build.reached) return a.build.reached;
  const points = (p: Plan) => (p.build.reached ? p.build.recoilV : -p.build.ergo) + p.total * 5e-6;
  return points(a) < points(b) - 1e-9;
}

// The easiest way to unlock an item that the player cannot buy yet. For a gun, its presets count too.
export function howToUnlock(a: Armory, id: string, who: Access): { trader?: string; level?: number; quest?: string; flea?: number } | null {
  const ways = [id, ...a.presets(id)];
  const rows = ways.flatMap((w) => a.shopFile.offers[w]?.t ?? []);
  const effort = ([t, level, , quest]: CashRow) => Math.max(0, level - (who.ll[a.shopFile.traderIds[t]] ?? 1)) * 2 + (quest && !who.taskDone(quest) ? 1 : 0);
  rows.sort((x, y) => effort(x) - effort(y) || x[2] - y[2]);
  if (rows[0]) {
    const [t, level, , quest] = rows[0];
    return { trader: a.shopFile.traderIds[t], level, quest: quest && !who.taskDone(quest) ? quest : undefined };
  }
  const flea = ways.map((w) => a.shopFile.offers[w]?.f?.[1]).filter((x) => x != null);
  return flea.length ? { flea: Math.min(...flea) } : null;
}

export type Step = { kind: 'level'; trader: string; level: number } | { kind: 'quest'; quest: string } | { kind: 'flea' };

// Each single unlock that gives new parts for this gun: the next level of a trader, a quest, or the flea market.
export function nextSteps(a: Armory, gunId: string, who: Access): Array<{ step: Step; who: Access }> {
  const partOf = a.partOf(gunId);
  const seen = new Set<string>([gunId, ...a.presets(gunId)]);
  const walk = (slots: readonly GunSlot[]) => { for (const s of slots) for (const id of s.allowed) if (!seen.has(id)) { seen.add(id); walk(partOf(id)?.slots ?? []); } };
  walk(a.gun(gunId).slots);
  const levels = new Map<string, number>();
  const quests = new Set<string>();
  let flea = false;
  for (const id of seen) {
    if (a.offer(id, who)) continue;
    const o = a.shopFile.offers[id];
    for (const [t, level, , quest] of o?.t ?? []) {
      const trader = a.shopFile.traderIds[t];
      const have = who.ll[trader] ?? 1;
      const open = !quest || who.taskDone(quest);
      if (level === have + 1 && open) levels.set(trader, level);
      if (level <= have && quest && !open) quests.add(quest);
    }
    if (o?.f && !who.flea && who.level >= o.f[1]) flea = true;
  }
  return [
    ...[...levels].map(([trader, level]) => ({ step: { kind: 'level' as const, trader, level }, who: { ...who, ll: { ...who.ll, [trader]: level } } })),
    ...[...quests].map((quest) => ({ step: { kind: 'quest' as const, quest }, who: { ...who, taskDone: (id: string) => id === quest || who.taskDone(id) } })),
    ...(flea ? [{ step: { kind: 'flea' as const }, who: { ...who, flea: true } }] : []),
  ];
}

export { flat };
