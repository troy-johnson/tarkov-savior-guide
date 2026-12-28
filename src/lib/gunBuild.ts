// Gun builder: the best valid set of parts for one gun. No runtime imports, so the tests can load it directly.

export type Sight = 'red' | 'scope' | 'special'; // Red dot or holographic, magnified, night or thermal.
export type GunSlot = { name: string; required: boolean; allowed: readonly string[] };
export type GunPart = {
  id: string; ergo: number; recoil: number; weight: number; slots: readonly GunSlot[];
  // Parts that cannot be on the same gun. List each pair on both parts.
  conflicts: readonly string[];
  sight?: Sight;
  silencer?: boolean;
  // Magazines: the rounds it holds. `weight` includes the rounds.
  capacity?: number;
};
export type GunBase = GunPart & { recoilV: number; recoilH: number };
export type Fitted = { slot: string; id: string; children: Fitted[] };
export type Stats = { ergo: number; recoilV: number; recoilH: number; weight: number };
export type Build = Stats & { parts: string[]; tree: Fitted[]; cost: number };
export type Shop = {
  // The price of a part that the player can get, or null when they cannot get it. A part they have costs 0.
  price: (id: string) => number | null;
  // How many of a part come with the gun, when the part cannot be bought. Undefined: no limit.
  limit?: (id: string) => number | undefined;
};
export type Goal = {
  sight: string | null; // Exactly one sight: this part, or a part of this kind. Null: no sight.
  silenced: boolean; // Exactly one silencer, or none.
  minCapacity: number;
  minErgo: number; // On top of the overswing rule.
  gear: number; // The share of ergonomics that armor and the backpack take away, 0 to 1.
};

// Aiming in swings past the target when weight x (1 - ergonomics / 100) is more than 3 kg. This is the rule that EFTForge
// and tarkov-weapon-optimizer use. Battlestate has not published it.
const SWING_KG = 3;
export const ergoNeeded = (weight: number, gear: number) => (weight <= SWING_KG ? 0 : (100 * (1 - SWING_KG / weight)) / (1 - gear));

// The game rounds for display. Recoil parts add up to one percentage; ergonomics and weight add up directly.
export function stats(gun: GunBase, parts: readonly GunPart[]): Stats {
  const sum = (f: (p: GunPart) => number) => parts.reduce((a, p) => a + f(p), 0);
  const r = 1 + sum((p) => p.recoil);
  return { ergo: gun.ergo + sum((p) => p.ergo), recoilV: gun.recoilV * r, recoilH: gun.recoilH * r, weight: gun.weight + sum((p) => p.weight) };
}

// How far a build is above (or below) the ergonomics that it must have.
export const margin = (s: Stats, g: Goal) => Math.min(s.ergo, 100) - Math.max(g.minErgo, ergoNeeded(s.weight, g.gear));

export const flat = (tree: readonly Fitted[]): string[] => tree.flatMap((f) => [f.id, ...flat(f.children)]);

// 200,000 roubles count as much as 1% of recoil, so the solver does not pay a fortune for nothing.
const COST_WEIGHT = 5e-6;
const EPS = 1e-9;

type Slot = { name: string; required: boolean; allowed: number[] };
// `has`: what the part brings, as bits: 1 a sight, 2 a silencer.
type Node = GunPart & { price: number; at: Slot[]; clash: Set<number>; has: number };
type Pick = { value: number; tree: Fitted[] };
const bits = (g: Goal) => (g.sight ? 1 : 0) | (g.silenced ? 2 : 0);
// What a solution is worth: percent of recoil, points of ergonomics, and kilograms.
export type Weights = { recoil: number; ergo: number; weight: number };

// The parts that can be on this gun, without the parts that another part beats in every way.
function prepare(gun: GunBase, partOf: (id: string) => GunPart | undefined, shop: Shop, goal: Goal) {
  const nodes: Node[] = [];
  const index = new Map<string, number>();
  const lists = new Map<readonly string[], number[]>();
  const add = (id: string): number => {
    const known = index.get(id);
    if (known != null) return known;
    index.set(id, -1);
    const p = partOf(id);
    const price = p ? shop.price(id) : null;
    if (!p || price == null || (p.capacity != null && p.capacity < goal.minCapacity) || (p.sight && p.sight !== goal.sight && id !== goal.sight) || (p.silencer && !goal.silenced)) return -1;
    if (gun.conflicts.includes(id) || p.conflicts.includes(gun.id)) return -1;
    const n = nodes.push({ ...p, price, at: [], clash: new Set(), has: (p.sight ? 1 : 0) | (p.silencer ? 2 : 0) }) - 1;
    index.set(id, n);
    nodes[n].at = p.slots.map(slotOf);
    return n;
  };
  const slotOf = (s: GunSlot): Slot => {
    let allowed = lists.get(s.allowed);
    if (!allowed) {
      lists.set(s.allowed, (allowed = []));
      for (const id of new Set(s.allowed)) { const n = add(id); if (n >= 0) allowed.push(n); }
    }
    return { name: s.name, required: s.required || (s.name === 'mod_magazine' && goal.minCapacity > 0), allowed };
  };
  const root = gun.slots.map(slotOf);
  nodes.forEach((p, n) => { for (const c of p.conflicts) { const m = index.get(c); if (m != null && m >= 0 && m !== n) p.clash.add(m); } });

  // b can take the place of a on every gun: no worse stats, the same places for more parts, and no extra conflicts.
  const beats = (a: Node, b: Node) =>
    b.recoil <= a.recoil && b.ergo >= a.ergo && b.weight <= a.weight && b.price <= a.price && a.has === b.has && shop.limit?.(b.id) == null
    && [...b.clash].every((c) => a.clash.has(c))
    && a.at.every((s) => b.at.some((t) => t.allowed === s.allowed)) && new Set(a.at.map((s) => s.allowed)).size === a.at.length
    && b.at.every((t) => !t.required || a.at.some((s) => s.required && s.allowed === t.allowed));
  for (const allowed of lists.values()) {
    const keep = allowed.filter((a, i) => !allowed.some((b, j) => i !== j && beats(nodes[a], nodes[b]) && (j < i || !beats(nodes[b], nodes[a]))));
    allowed.splice(0, allowed.length, ...keep);
  }
  return { nodes, root, index };
}
type Ready = ReturnType<typeof prepare>;

// The best build for one trade-off when some parts are banned and conflicts do not count. The best part of each slot then
// does not depend on the other slots, so one pass finds it. Each part has a value for each set of things (see `has`) that it
// and the parts on it must bring: `need` is the set for the full gun.
function pass({ nodes, root }: Ready, w: Weights, banned: Uint8Array, need: number) {
  const NO = -Infinity;
  const sets = [0, 1, 2, 3].filter((m) => (m & ~need) === 0);
  const value = new Float64Array(nodes.length * 4).fill(NO);
  const seen = new Uint8Array(nodes.length);
  const own = (p: Node) => -p.recoil * 100 * w.recoil + p.ergo * w.ergo - p.weight * w.weight - p.price * COST_WEIGHT;
  // For each slot and each set: the part for it (-1: empty), and how much of the set this slot brings.
  type Filled = { sum: number[]; ids: number[][]; share: number[][] };
  const fill = (slots: readonly Slot[]): Filled => {
    const out: Filled = { sum: [0, NO, NO, NO], ids: [], share: [] };
    for (const s of slots) {
      const top = [NO, NO, NO, NO];
      const id = [-1, -1, -1, -1];
      for (const n of s.allowed) { visit(n); for (const m of sets) if (value[n * 4 + m] > top[m]) { top[m] = value[n * 4 + m]; id[m] = n; } }
      if (!s.required && top[0] <= 0) { top[0] = 0; id[0] = -1; }
      const sum = [NO, NO, NO, NO];
      const share = [0, 0, 0, 0];
      for (const m of sets) for (const here of sets) {
        if ((here & ~m) !== 0) continue;
        const v = out.sum[m ^ here] + top[here];
        if (v > sum[m]) { sum[m] = v; share[m] = here; }
      }
      out.sum = sum;
      out.ids.push(id);
      out.share.push(share);
    }
    return out;
  };
  // Keep the choices: a mount that was closed during a loop can look open afterwards.
  const chosen: Filled[] = [];
  const visit = (n: number) => {
    if (seen[n]) return;
    seen[n] = 1; // Some mounts can hold each other: a part cannot sit inside itself.
    if (banned[n]) return;
    const p = nodes[n];
    const f = (chosen[n] = fill(p.at));
    for (const m of sets) if ((p.has & ~m) === 0) value[n * 4 + m] = f.sum[m ^ p.has] + own(p);
  };
  const fit = (s: Slot, id: number, m: number): Fitted => ({ slot: s.name, id: nodes[id].id, children: treeOf(nodes[id].at, chosen[id], m ^ nodes[id].has) });
  const treeOf = (slots: readonly Slot[], f: Filled, m: number): Fitted[] => {
    const out: Fitted[] = [];
    for (let i = slots.length - 1; i >= 0; i--) {
      const here = f.share[i][m];
      if (f.ids[i][here] >= 0) out.push(fit(slots[i], f.ids[i][here], here));
      m ^= here;
    }
    return out.reverse();
  };
  const all = fill(root);
  return {
    pick: all.sum[need] > NO ? { value: all.sum[need], tree: treeOf(root, all, need) } : null,
    // The best subtree that starts with a part and brings a set.
    from: (s: Slot, n: number, m: number) => { visit(n); return value[n * 4 + m] > NO ? fit(s, n, m) : null; },
  };
}

// The best build for one trade-off, conflicts included, and the most value that a better build could still add.
function search(r: Ready, w: Weights, goal: Goal, shop: Shop, maxTries: number): (Pick & { gap: number }) | null {
  type Open = Pick & { banned: Uint8Array };
  const make = (from: Uint8Array | null, out: Iterable<number>): Open | null => {
    const banned = from ? from.slice() : new Uint8Array(r.nodes.length);
    for (const n of out) banned[n] = 1;
    const pick = pass(r, w, banned, bits(goal)).pick;
    return pick && { ...pick, banned };
  };
  // Every valid build leaves out all of one side: each part on one side conflicts with each part on the other side.
  const sides = (a: number, banned: Uint8Array): [number[], number[]] => {
    const far = [...r.nodes[a].clash].filter((n) => !banned[n]);
    const near = [...r.nodes[far[0]].clash].filter((n) => !banned[n] && far.every((f) => r.nodes[f].clash.has(n)));
    return [near, far];
  };
  const split = (o: Open): Open[] | null => {
    const ids = flat(o.tree).map((id) => r.index.get(id)!);
    const on = new Set(ids);
    for (const n of on) {
      const limit = shop.limit?.(r.nodes[n].id);
      if (limit != null && ids.filter((x) => x === n).length > limit) { const c = make(o.banned, [n]); return c ? [c] : []; }
    }
    let best: Open[] | null = null;
    let low = Infinity;
    let looked = 0;
    for (const a of on) {
      if (![...r.nodes[a].clash].some((b) => on.has(b))) continue;
      const next = sides(a, o.banned).map((s) => make(o.banned, s)).filter((x) => x != null);
      // Take the split that lowers the value of both sides most.
      const score = next.reduce((m, x) => m + x.value, 0) - (2 - next.length) * 1e6;
      if (score < low) { low = score; best = next; }
      if (++looked >= 6) break;
    }
    return best;
  };
  const start = make(null, []);
  if (!start) return null;
  const open = [start];
  let known: Open | null = null;
  // Follow the better side of each split first, until there is a valid build. Then take the highest value first.
  for (let tries = 0; open.length; tries++) {
    if (known) open.sort((x, y) => x.value - y.value);
    const o = open.pop()!;
    if (known && o.value <= known.value + EPS) { if (open.every((x) => x.value <= known!.value + EPS)) break; continue; }
    if (tries >= maxTries && known) return { ...known, gap: o.value - known.value };
    if (tries >= maxTries * 20) return null;
    const next = split(o);
    if (!next) known = o;
    else open.push(...next.sort((x, y) => x.value - y.value));
  }
  return known && { ...known, gap: 0 };
}

export function solve(gun: GunBase, partOf: (id: string) => GunPart | undefined, shop: Shop, w: Weights, goal: Goal): string[] | null {
  const got = search(prepare(gun, partOf, shop, goal), w, goal, shop, 5000);
  return got && flat(got.tree);
}

export type Found = Build & { reached: boolean };

// The lowest recoil that keeps the ergonomics that the goal asks for. If no build does: the build that comes closest.
export function bestBuild(gun: GunBase, partOf: (id: string) => GunPart | undefined, shop: Shop, goal: Goal, maxTries = 60): Found | null {
  const r = prepare(gun, partOf, shop, goal);
  const node = (id: string) => r.nodes[r.index.get(id)!];
  const judge = (tree: Fitted[]): Found => {
    const parts = flat(tree);
    const s = stats(gun, parts.map(node));
    return { ...s, parts, tree, cost: parts.reduce((a, id) => a + node(id).price, 0), reached: margin(s, goal) >= -EPS };
  };
  const score = (b: Found) => (b.recoilV / gun.recoilV) * 100 + b.cost * COST_WEIGHT;
  const better = (a: Found, b: Found | null) => !b || (a.reached !== b.reached ? a.reached
    : a.reached ? score(a) < score(b) - EPS : margin(a, goal) > margin(b, goal) + EPS || (margin(a, goal) > margin(b, goal) - EPS && score(a) < score(b) - EPS));
  let best: Found | null = null;
  const found: Found[] = [];
  const at = (w: Weights) => {
    const got = search(r, w, goal, shop, maxTries);
    if (!got) return null;
    const b = judge(got.tree);
    found.push(b);
    if (better(b, best)) best = b;
    return b;
  };
  // How many points of ergonomics one kilogram costs near a weight.
  const perKg = (weight: number) => (weight <= SWING_KG ? 0 : (100 * SWING_KG) / weight ** 2 / (1 - goal.gear));
  const mix = (t: number, kg: number): Weights => ({ recoil: 1 - t, ergo: t, weight: t * kg });
  let kg = 0;
  let low = 0;
  let high = 1;
  const first = at(mix(0, 0));
  if (!first || first.reached) return first && polish(first);
  kg = ergoNeeded(first.weight, goal.gear) > goal.minErgo ? perKg(first.weight) : 0;
  at(mix(1, kg));
  // More weight on ergonomics gives more ergonomics and more recoil, so close in on the lowest weight that is enough.
  for (let i = 0; i < 7; i++) {
    const mid = (low + high) / 2;
    const b = at(mix(mid, kg));
    if (!b) break;
    if (b.reached) high = mid; else low = mid;
    kg = ergoNeeded(b.weight, goal.gear) > goal.minErgo ? perKg(b.weight) : 0;
  }
  // The trade-offs skip some builds. Improve the nearest ones part by part.
  const near = found.sort((a, b) => Math.abs(margin(a, goal)) - Math.abs(margin(b, goal))).slice(0, 3);
  for (const b of [best!, ...near]) { const p = polish(b); if (better(p, best)) best = p; }
  return best;

  // Swap one part, with everything on it, for as long as that makes the build better.
  function polish(from: Found): Found {
    const none = new Uint8Array(r.nodes.length);
    const need = bits(goal);
    const brings = (tree: Fitted[]) => flat(tree).reduce((m, id) => m | node(id).has, 0);
    const passes = [mix(0, 0), mix(0.15, kg), mix(high, kg), mix(0.6, kg), mix(1, kg)].map((w) => pass(r, w, none, need));
    const valid = (tree: Fitted[]) => {
      const ids = flat(tree);
      const on = new Set(ids.map((id) => r.index.get(id)!));
      if ([1, 2].some((b) => ids.filter((id) => node(id).has & b).length !== (need & b ? 1 : 0))) return false;
      if (shop.limit && ids.some((id) => { const l = shop.limit!(id); return l != null && ids.filter((x) => x === id).length > l; })) return false;
      return [...on].every((n) => ![...r.nodes[n].clash].some((c) => on.has(c)));
    };
    let now = from;
    for (let round = 0; round < 12; round++) {
      let next: Found | null = null;
      const seen = new Set<string>();
      const walk = (slots: readonly Slot[], tree: Fitted[], wrap: (t: Fitted[]) => Fitted[]) => {
        slots.forEach((s) => {
          const rest = tree.filter((f) => f.slot !== s.name);
          const cur = tree.find((f) => f.slot === s.name);
          const has = cur ? brings([cur]) : 0;
          const sets = [0, 1, 2, 3].filter((m) => (m & ~need) === 0 && (has & ~m) === 0);
          const options: Fitted[][] = s.required ? [] : [rest];
          for (const n of s.allowed) for (const p of passes) for (const m of sets) {
            const f = p.from(s, n, m);
            if (f) options.push([...rest, f]);
          }
          for (const o of options) {
            const t = wrap(o);
            const key = flat(t).sort().join();
            if (seen.has(key)) continue;
            seen.add(key);
            const b = judge(t);
            if (better(b, next ?? now) && valid(t)) next = b;
          }
          if (cur) walk(node(cur.id).at, cur.children, (c) => wrap([...rest, { ...cur, children: c }]));
        });
      };
      walk(r.root, now.tree, (t) => t);
      if (!next) break;
      now = next;
    }
    return now;
  }
}
