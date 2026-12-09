// "Goons last seen": player reports of where the Goons (Knight, Big Pipe, Birdeye) were, from tarkov.dev.
// No runtime imports, so the tests can load it directly.

export type GoonReport = { map: string; at: number };
export const GOONS = ['Knight', 'Big Pipe', 'Birdeye'];

// Map ids in the tarkov.dev JSON feed (the GraphQL API gives the name itself).
export const MAP_NAMES: Record<string, string> = {
  '55f2d3fd4bdc2d5f408b4567': 'Factory',
  '56f40101d2720b2a4d8b45d6': 'Customs',
  '5704e3c2d2720bac5b8b4567': 'Woods',
  '5704e4dad2720bb55b8b4567': 'Lighthouse',
  '5704e554d2720bac5b8b456e': 'Shoreline',
  '5704e5fad2720bc05b8b4567': 'Reserve',
  '5714dbc024597771384a510d': 'Interchange',
  '5714dc692459777137212e12': 'Streets of Tarkov',
  '59fc81d786f774390775787e': 'Night Factory',
  '5b0fc42d86f7744a585f9105': 'The Lab',
  '653e6760052c01c1c805532f': 'Ground Zero',
  '65b8d6f5cdde2479cb2a3125': 'Ground Zero 21+',
  '65cc8f81a9aac3e77d0cfd3e': 'Terminal',
  '6733700029c367a3d40b02af': 'The Labyrinth',
  '69af492a4819ea4ba10a69c5': 'Icebreaker',
};

type RawReport = { map?: string | { id?: string; name?: string } | null; timestamp?: string | number | null };

// Reports from either source (GraphQL `map { id name }` or the JSON feed's map id), newest first.
// Reports with no map or no valid time are dropped.
export function parseGoonReports(raw: unknown): GoonReport[] {
  if (!Array.isArray(raw)) return [];
  const out: GoonReport[] = [];
  for (const r of raw as RawReport[]) {
    if (!r || typeof r !== 'object') continue;
    const at = Number(r.timestamp);
    const m = r.map;
    const name = typeof m === 'string' ? MAP_NAMES[m] : m ? m.name || (m.id ? MAP_NAMES[m.id] : undefined) : undefined;
    if (!name || !Number.isFinite(at) || at <= 0) continue;
    out.push({ map: name, at });
  }
  return out.sort((a, b) => b.at - a.at);
}

const plural = (n: number, unit: string) => `${n} ${unit}${n === 1 ? '' : 's'} ago`;

// "just now", "5 minutes ago", "1 hour ago", "3 days ago". A time in the future (clock skew) counts as now.
export function timeAgo(at: number, now: number): string {
  const min = Math.floor(Math.max(0, now - at) / 60000);
  if (min < 1) return 'just now';
  if (min < 60) return plural(min, 'minute');
  const h = Math.floor(min / 60);
  if (h < 48) return plural(h, 'hour');
  return plural(Math.floor(h / 24), 'day');
}

// The latest report and up to `count - 1` earlier ones, each with its "N minutes ago" text.
export function goonsLastSeen(reports: GoonReport[], now: number, count = 5) {
  const list = reports.slice(0, count).map((r) => ({ ...r, ago: timeAgo(r.at, now) }));
  return { latest: list[0] ?? null, earlier: list.slice(1) };
}
