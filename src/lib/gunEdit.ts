// Gun workbench: change one part of a build at a time. No runtime imports from the app, so the tests can load it directly.
import { flat, type Fitted, type GunSlot } from './gunBuild.ts';
import { META, type Access, type Armory, type Offer } from './gunData.ts';

// The slot names from the gun down to one slot.
export type Path = readonly string[];
export type Place = { path: Path; slot: GunSlot; part: Fitted | null; parent: string | null };

const must = (s: GunSlot, root: boolean) => s.required || (root && s.name === 'mod_magazine');

// Every slot of a build, empty slots too, each part directly before the slots on it.
export function places(a: Armory, gunId: string, tree: readonly Fitted[]): Place[] {
  const partOf = a.partOf(gunId);
  const walk = (slots: readonly GunSlot[], fitted: readonly Fitted[], path: Path, parent: string | null): Place[] => slots.filter((s) => s.allowed.length).flatMap((slot) => {
    const part = fitted.find((f) => f.slot === slot.name) ?? null;
    const here = [...path, slot.name];
    return [{ path: here, slot: { ...slot, required: must(slot, !parent) }, part, parent }, ...(part ? walk(partOf(part.id)?.slots ?? [], part.children, here, part.id) : [])];
  });
  return walk(a.gun(gunId).slots, tree, [], null);
}

// The tree with another part (or nothing) in one slot.
function put(tree: readonly Fitted[], [head, ...rest]: Path, part: Fitted | null): Fitted[] {
  if (!rest.length) return [...tree.filter((f) => f.slot !== head), ...(part ? [part] : [])];
  return tree.map((f) => (f.slot === head ? { ...f, children: put(f.children, rest, part) } : f));
}

export type Swap = { tree: Fitted[]; removed: string[]; blocked: string | null };

// Put a part in a slot, or empty it (id null). Parts on the old part move over where they fit. `removed`: the other parts
// that come off, because they do not fit the new part or conflict with it. `blocked`: the part that makes the swap impossible.
export function swap(a: Armory, gunId: string, tree: readonly Fitted[], path: Path, id: string | null): Swap {
  const partOf = a.partOf(gunId);
  const above: string[] = [];
  let level = tree;
  for (const name of path.slice(0, -1)) { const f = level.find((x) => x.slot === name)!; above.push(f.id); level = f.children; }
  const slot = path[path.length - 1];
  const old = level.find((f) => f.slot === slot);
  const removed: string[] = [];
  const children: Fitted[] = [];
  const open = [...(id ? partOf(id)?.slots ?? [] : [])];
  // The same slot name first, so a front sight does not take the place of another part.
  const waiting = (old?.children ?? []).filter((c) => {
    const n = open.findIndex((s) => s.name === c.slot && s.allowed.includes(c.id));
    if (n >= 0) { children.push(c); open.splice(n, 1); }
    return n < 0;
  });
  for (const c of waiting) {
    const n = open.findIndex((s) => s.allowed.includes(c.id));
    if (n >= 0) children.push({ ...c, slot: open.splice(n, 1)[0].name }); else removed.push(...flat([c]));
  }
  let next = put(tree, path, id ? { slot, id, children } : null);
  if (!id) return { tree: next, removed, blocked: null };

  const bad = new Set(partOf(id)?.conflicts);
  const stop = [gunId, ...above].find((x) => bad.has(x));
  if (stop) return { tree: [...tree], removed: [], blocked: stop };
  const clean = (rows: readonly Fitted[]): Fitted[] => rows.flatMap((f) => {
    if (bad.has(f.id)) { removed.push(...flat([f])); return []; }
    return [{ ...f, children: clean(f.children) }];
  });
  next = clean(next);
  return { tree: next, removed, blocked: null };
}

// Every sight that can go on a gun, on a mount too.
export function sightsFor(a: Armory, gunId: string): string[] {
  const partOf = a.partOf(gunId);
  const seen = new Set<string>();
  const walk = (slots: readonly GunSlot[]) => { for (const s of slots) for (const id of s.allowed) if (!seen.has(id)) { seen.add(id); walk(partOf(id)?.slots ?? []); } };
  walk(a.gun(gunId).slots);
  return [...seen].filter((id) => partOf(id)?.sight);
}

// Put one sight on a build in place of the sights on it (id null: take them off). Finds the place, and the cheapest mount
// when it needs one. Takes off as few other parts as possible. Null: the sight does not fit this build.
export function fitSight(a: Armory, gunId: string, tree: readonly Fitted[], id: string | null, who: Access): Fitted[] | null {
  const partOf = a.partOf(gunId);
  const bare = (rows: readonly Fitted[]): Fitted[] => rows.filter((f) => !partOf(f.id)?.sight).map((f) => ({ ...f, children: bare(f.children) }));
  const from = bare(tree);
  if (!id) return from;
  type Chain = { ids: Array<{ slot: string; id: string }>; cost: number };
  const price = (p: string) => a.offer(p, who)?.price ?? 1e6 + (a.offer(p, META)?.price ?? 1e6);
  const known = new Map<string, Chain | null>();
  // The cheapest mounts that lead from a slot to the sight.
  const chain = (s: GunSlot, deep: number): Chain | null => {
    if (s.allowed.includes(id)) return { ids: [{ slot: s.name, id }], cost: 0 };
    let best: Chain | null = null;
    if (deep) for (const m of s.allowed) {
      if (partOf(m)?.sight) continue; // Some scopes can hold a second sight.
      const on = through(m, deep - 1);
      if (on && (!best || on.cost + price(m) < best.cost)) best = { ids: [{ slot: s.name, id: m }, ...on.ids], cost: on.cost + price(m) };
    }
    return best;
  };
  const through = (m: string, deep: number): Chain | null => {
    const key = `${m} ${deep}`;
    if (!known.has(key)) {
      known.set(key, null);
      const all = (partOf(m)?.slots ?? []).map((s) => chain(s, deep)).filter((c) => c != null);
      known.set(key, all.sort((x, y) => x.cost - y.cost)[0] ?? null);
    }
    return known.get(key)!;
  };
  const gaps = (t: readonly Fitted[]) => places(a, gunId, t).filter((p) => p.slot.required && !p.part).length;
  let best: { tree: Fitted[]; score: number } | null = null;
  for (const p of places(a, gunId, from)) {
    const c = chain(p.slot, 2);
    if (!c) continue;
    let now = from;
    let path = [...p.path];
    let ok = true;
    c.ids.forEach((x, i) => {
      if (!ok) return;
      if (i) path = [...path, x.slot];
      const s = swap(a, gunId, now, path, x.id);
      if (s.blocked) ok = false;
      now = s.tree;
    });
    if (!ok || !fits(a, gunId, now)) continue;
    const lost = flat(from).length + c.ids.length - flat(now).length;
    const score = gaps(now) * 1e10 + lost * 1e8 + c.cost;
    if (!best || score < best.score) best = { tree: now, score };
  }
  return best && best.tree;
}

// Presets list their parts without the slots. Find a place for each part, or null when they do not all fit.
export function assemble(a: Armory, gunId: string, parts: readonly string[]): Fitted[] | null {
  const partOf = a.partOf(gunId);
  let steps = 0;
  const place = (left: readonly string[], tree: Fitted[]): Fitted[] | null => {
    if (!left.length) return tree;
    if (++steps > 20000) return null;
    const open = places(a, gunId, tree).filter((p) => !p.part);
    const fits = [...new Set(left)].map((id) => ({ id, at: open.filter((p) => p.slot.allowed.includes(id)) })).filter((x) => x.at.length)
      .sort((x, y) => x.at.length - y.at.length || (partOf(y.id)?.slots.length ?? 0) - (partOf(x.id)?.slots.length ?? 0));
    // Fill a slot that must have a part first.
    const need = fits.find((x) => x.at.some((p) => p.slot.required));
    for (const { id, at } of need ? [need, ...fits.filter((x) => x !== need)] : fits) {
      const n = left.indexOf(id);
      for (const p of [...at].sort((x, y) => Number(y.slot.required) - Number(x.slot.required))) {
        const got = place([...left.slice(0, n), ...left.slice(n + 1)], put(tree, p.path, { slot: p.slot.name, id, children: [] }));
        if (got) return got;
      }
    }
    return null;
  };
  return place(parts, []);
}

// Do two builds have the same parts in the same slots?
export function sameBuild(a: readonly Fitted[], b: readonly Fitted[]): boolean {
  return a.length === b.length && a.every((f) => { const g = b.find((x) => x.slot === f.slot); return g != null && g.id === f.id && sameBuild(f.children, g.children); });
}

// Is a saved build still possible with today's data?
export function fits(a: Armory, gunId: string, tree: readonly Fitted[]): boolean {
  const partOf = a.partOf(gunId);
  const ids = flat(tree);
  const ok = (slots: readonly GunSlot[], rows: readonly Fitted[]): boolean => new Set(rows.map((f) => f.slot)).size === rows.length
    && rows.every((f) => slots.some((s) => s.name === f.slot && s.allowed.includes(f.id)) && ok(partOf(f.id)?.slots ?? [], f.children));
  return ok(a.gun(gunId).slots, tree) && ids.every((id) => !partOf(id)?.conflicts.some((c) => c === gunId || (c !== id && ids.includes(c))));
}

export type BillRow = { id: string; count: number; offer: Offer | null; locked: boolean };
// What a build costs. `locked`: the player cannot buy it yet, so the price is the one after the unlock. No offer: find it in raid.
export type Bill = { rows: BillRow[]; kept: string[]; total: number; locked: number };

// The cheapest way to buy a set of parts: the bare gun, or a preset that has some of them.
export function bill(a: Armory, gunId: string, parts: readonly string[], who: Access): Bill {
  const row = (id: string, count: number): BillRow => {
    const now = a.offer(id, who);
    return { id, count, offer: now ?? a.offer(id, META), locked: !now };
  };
  let best: Bill | null = null;
  const ways = a.starts(gunId, who);
  const any = [gunId, ...a.presets(gunId)].filter((id) => a.offer(id, META)).map((id) => ({ id, have: a.contents(id) }));
  for (const w of ways.length ? ways : any.length ? any : [{ id: gunId, have: new Map<string, number>() }]) {
    const left = new Map(w.have);
    const kept: string[] = [];
    const need = new Map<string, number>();
    for (const p of parts) {
      const n = left.get(p) ?? 0;
      if (n > 0) { left.set(p, n - 1); kept.push(p); } else need.set(p, (need.get(p) ?? 0) + 1);
    }
    const rows = [row(w.id, 1), ...[...need].map(([id, count]) => row(id, count))];
    const b = { rows, kept, total: rows.reduce((s, r) => s + (r.offer?.price ?? 0) * r.count, 0), locked: rows.filter((r) => r.locked).length };
    if (!best || b.locked < best.locked || (b.locked === best.locked && b.total < best.total)) best = b;
  }
  return best!;
}

// The factory preset that shares the most parts with a build, for its picture.
export function closestPreset(a: Armory, gunId: string, parts: readonly string[]): { id: string; exact: boolean } {
  const on = new Set(parts);
  let best = { id: a.file.guns[gunId].d, score: -Infinity, exact: false };
  for (const id of new Set([a.file.guns[gunId].d, ...a.presets(gunId)])) {
    const inside = [...a.contents(id).keys()];
    const same = inside.filter((p) => on.has(p)).length;
    const score = same * 2 - inside.length;
    if (score > best.score) best = { id, score, exact: same === on.size && inside.length === on.size };
  }
  return best;
}
