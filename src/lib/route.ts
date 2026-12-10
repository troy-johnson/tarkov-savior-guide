// Spawn-to-extract route: the order to visit this raid's objectives, from a PMC spawn to a PMC extract, with a cost
// penalty near high-chance boss spawns. Nearest neighbour, then 2-opt. Distances are in game metres on the x/z plane.
// No runtime imports, so the tests can load it directly.

export type Pt = { x: number; z: number };
// One place to go. `points` are alternatives ("mark any one of these"): the route uses one of them.
export type Stop = { id: string; label: string; sub?: string; kind: 'step' | 'quest'; points: Pt[] };
export type Danger = Pt & { name: string; chance: number };
// `season`: in Seasonal mode, what the squad saw of the extract in Season 2 (lib/seasonExtracts.ts).
export type SeasonState = 'open' | 'closed' | 'unconfirmed';
export type Extract = Pt & { name: string; needs?: string; season?: SeasonState; seasonNote?: string };
export type SpawnArea = { name: string; points: Pt[] };
export type RouteStop = { stop: Stop; point: Pt; nearBoss: string[] };
export type RoutePlan = { spawn: Pt; spawnName: string; stops: RouteStop[]; extract: Extract; cost: number; length: number; endNearBoss: string[] };

// Bosses below this chance do not make the route take a detour.
export const BOSS_CHANCE = 0.5;

const dist = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.z - b.z);

// Shortest distance from point p to the segment a-b.
export function segmentDistance(p: Pt, a: Pt, b: Pt): number {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const len2 = dx * dx + dz * dz;
  const t = len2 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / len2)) : 0;
  return Math.hypot(p.x - (a.x + t * dx), p.z - (a.z + t * dz));
}

// The radius around a boss spawn to avoid: 8% of the map's size, between 25 and 90 m.
export function dangerRadius(points: Pt[]): number {
  if (!points.length) return 50;
  const xs = points.map((p) => p.x);
  const zs = points.map((p) => p.z);
  const extent = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...zs) - Math.min(...zs));
  return Math.max(25, Math.min(90, extent * 0.08));
}

export type Coster = { cost: (a: Pt, b: Pt) => number; near: (a: Pt, b: Pt) => string[] };

// Leg cost: the distance, plus up to 3 radii for each boss spawn the leg passes close to (more for a higher chance).
export function makeCoster(dangers: Danger[], radius: number): Coster {
  const hot = dangers.filter((d) => d.chance >= BOSS_CHANCE);
  return {
    cost: (a, b) => {
      let c = dist(a, b);
      for (const d of hot) {
        const m = segmentDistance(d, a, b);
        if (m < radius) c += 3 * radius * d.chance * (1 - m / radius);
      }
      return c;
    },
    // A warning only for legs that pass well inside the radius, so a leg at its edge does not warn.
    near: (a, b) => [...new Set(hot.filter((d) => segmentDistance(d, a, b) < radius * 0.6).map((d) => d.name))],
  };
}

// Cost of an open path start -> order... -> end, where m[i][j] is the leg cost between stops.
function pathCost(order: number[], m: number[][], fromStart: number[], toEnd: number[]): number {
  if (!order.length) return 0;
  let c = fromStart[order[0]] + toEnd[order[order.length - 1]];
  for (let i = 1; i < order.length; i++) c += m[order[i - 1]][order[i]];
  return c;
}

// Order stops for a path with a fixed start and a fixed end: nearest neighbour, then 2-opt until no swap helps.
export function orderStops(m: number[][], fromStart: number[], toEnd: number[]): number[] {
  const n = fromStart.length;
  const left = new Set(Array.from({ length: n }, (_, i) => i));
  const order: number[] = [];
  let cur = -1;
  while (left.size) {
    let best = -1;
    let bestC = Infinity;
    for (const j of left) {
      const c = cur < 0 ? fromStart[j] : m[cur][j];
      if (c < bestC) { bestC = c; best = j; }
    }
    order.push(best);
    left.delete(best);
    cur = best;
  }
  // Leg costs are symmetric, so reversing order[i..k] changes only the two legs at its ends.
  const before = (i: number) => (i === 0 ? fromStart[order[0]] : m[order[i - 1]][order[i]]);
  const after = (k: number) => (k === n - 1 ? toEnd[order[k]] : m[order[k]][order[k + 1]]);
  let improved = true;
  for (let pass = 0; improved && pass < 50; pass++) {
    improved = false;
    for (let i = 0; i < n - 1; i++) {
      for (let k = i + 1; k < n; k++) {
        const old = before(i) + after(k);
        const inI = i === 0 ? fromStart[order[k]] : m[order[i - 1]][order[k]];
        const outK = k === n - 1 ? toEnd[order[i]] : m[order[i]][order[k + 1]];
        if (inI + outK < old - 1e-9) {
          for (let a = i, b = k; a < b; a++, b--) [order[a], order[b]] = [order[b], order[a]];
          improved = true;
        }
      }
    }
  }
  return order;
}

const centroid = (pts: Pt[]): Pt => ({ x: pts.reduce((a, p) => a + p.x, 0) / pts.length, z: pts.reduce((a, p) => a + p.z, 0) / pts.length });
const closest = (pts: Pt[], to: Pt) => pts.reduce((b, p) => (dist(p, to) < dist(b, to) ? p : b));

// The best route over every spawn point in `spawns` and every extract in `extracts`. Returns null when there is no
// spawn or no extract.
export function planRoute(stopsIn: Stop[], spawns: SpawnArea[], extracts: Extract[], dangers: Danger[], radius?: number): RoutePlan | null {
  const stops = stopsIn.filter((s) => s.points.length);
  const starts = spawns.flatMap((a) => a.points.map((p) => ({ p, name: a.name })));
  if (!starts.length || !extracts.length) return null;
  const r = radius ?? dangerRadius([...starts.map((s) => s.p), ...extracts, ...stops.flatMap((s) => s.points)]);
  const { cost, near } = makeCoster(dangers, r);

  // First guess for stops with alternatives: the one nearest the middle of all stops.
  const mid = stops.length ? centroid(stops.map((s) => centroid(s.points))) : starts[0].p;
  let pts = stops.map((s) => closest(s.points, mid));

  const solve = (pts: Pt[]) => {
    const m = pts.map((a) => pts.map((b) => cost(a, b)));
    const toEnd = extracts.map((e) => pts.map((p) => cost(p, e)));
    let best = { s: 0, e: 0, order: [] as number[], c: Infinity };
    for (let s = 0; s < starts.length; s++) {
      const fromStart = pts.map((p) => cost(starts[s].p, p));
      for (let e = 0; e < extracts.length; e++) {
        const order = pts.length ? orderStops(m, fromStart, toEnd[e]) : [];
        const c = pts.length ? pathCost(order, m, fromStart, toEnd[e]) : cost(starts[s].p, extracts[e]);
        if (c < best.c) best = { s, e, order, c };
      }
    }
    return best;
  };

  let best = solve(pts);
  // Then pick each stop's alternative that fits best between its neighbours, and order again.
  if (stops.some((s) => s.points.length > 1)) {
    const seq = best.order;
    const next = [...pts];
    seq.forEach((idx, k) => {
      const prev = k ? next[seq[k - 1]] : starts[best.s].p;
      const after = k < seq.length - 1 ? next[seq[k + 1]] : extracts[best.e];
      next[idx] = stops[idx].points.reduce((b, p) => (cost(prev, p) + cost(p, after) < cost(prev, b) + cost(b, after) ? p : b));
    });
    pts = next;
    best = solve(pts);
  }

  const spawn = starts[best.s].p;
  const extract = extracts[best.e];
  const seq = best.order.map((i) => ({ stop: stops[i], point: pts[i] }));
  const chain = [spawn, ...seq.map((s) => s.point), extract];
  let length = 0;
  for (let i = 1; i < chain.length; i++) length += dist(chain[i - 1], chain[i]);
  return {
    spawn,
    spawnName: starts[best.s].name,
    stops: seq.map((s, i) => ({ ...s, nearBoss: near(chain[i], s.point) })),
    extract,
    cost: best.c,
    length: Math.round(length),
    endNearBoss: near(chain[chain.length - 2], extract),
  };
}

// The extracts the route may end at. Extracts that need an item, a fee, or a player Scav ("restricted") are left out
// unless `allowNeeds` is on or nothing else is left. In Seasonal mode, extracts that the squad saw closed are left out,
// and extracts that the squad saw open come first: when one of them is left, the route uses only those.
// `basis` says which set the route used: 'open' (seen open in Season 2), 'unconfirmed', or null (not Seasonal).
export type ExtractChoice<T> = { extracts: T[]; basis: 'open' | 'unconfirmed' | null; allClosed: boolean };
export function chooseExtracts<T extends Extract & { restricted: boolean }>(all: T[], allowNeeds: boolean, seasonal: boolean): ExtractChoice<T> {
  let base = all;
  let allClosed = false;
  if (seasonal) {
    const notClosed = all.filter((e) => e.season !== 'closed');
    allClosed = all.length > 0 && !notClosed.length;
    if (notClosed.length) base = notClosed;
  }
  const free = base.filter((e) => !e.restricted);
  const pool = allowNeeds || !free.length ? base : free;
  if (!seasonal) return { extracts: pool, basis: null, allClosed };
  const open = pool.filter((e) => e.season === 'open');
  return open.length ? { extracts: open, basis: 'open', allClosed } : { extracts: pool, basis: 'unconfirmed', allClosed };
}

// Group spawn points by their nearest callout, so the user can pick "Near Dorms" instead of one of 120 points.
// Maps without callouts get numbered areas.
export function spawnAreas(spawns: Pt[], callouts: Array<Pt & { text: string }>): SpawnArea[] {
  if (!callouts.length) return spawns.map((p, i) => ({ name: `Spawn ${i + 1}`, points: [p] }));
  const groups = new Map<string, Pt[]>();
  for (const p of spawns) {
    const c = callouts.reduce((b, l) => (dist(l, p) < dist(b, p) ? l : b));
    groups.set(c.text, [...(groups.get(c.text) ?? []), p]);
  }
  return [...groups.entries()].map(([name, points]) => ({ name, points })).sort((a, b) => a.name.localeCompare(b.name));
}
