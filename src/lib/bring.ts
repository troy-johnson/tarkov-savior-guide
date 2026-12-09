// What to carry into a raid: keys and special equipment for the story steps and the active trader quests on a map.
// No runtime imports, so the tests can load it directly.
import type { ExtractNeed } from './extractNeeds';
// `from` lists each story step or trader quest that needs the item, so the list can be filtered by source.
export type BringSource = 'story' | 'quest' | 'extract';
export type BringLine = { item: string; kind: 'key' | 'gear'; from: Array<{ src: BringSource; name: string; count?: number }> };
type Step = { title: string; notes: string; required_items: string[] };
type Quest = {
  name: string;
  keys?: Array<{ map: string | null; names: string[] }>;
  objectives: Array<{ bring?: string[]; count?: number; optional?: boolean; maps?: string[]; zones?: Array<{ map: string }> }>;
};

export const isKeyItem = (item: string) => /\bkey(card|s)?\b/i.test(item);

// Equipment that the step text asks for but its item list does not name. Ordinary loadout (ammo, meds, backpack
// space) is left out on purpose.
const IMPLIED: Array<{ test: RegExp; covered: RegExp; item: string }> = [
  { test: /\bflare\b/i, covered: /flare/i, item: 'Signal flare (colour as the step says)' },
  { test: /\btoolset\b/i, covered: /toolset/i, item: 'Toolset' },
  { test: /21:00|\bat night\b|\bnight-?time\b/i, covered: /night/i, item: 'Night vision or a flashlight' },
  { test: /SZ-1|explosive charge/i, covered: /explosive charge/i, item: 'SZ-1 explosive charge' },
  { test: /\btransit\b/i, covered: /roubles|euros|usd/i, item: 'Cash for the transit fee' },
];
// Hideout levels are requirements, not items.
const NOT_AN_ITEM = /\blevel \d/i;

const onMap = (o: Quest['objectives'][number], map: string) => (o.maps?.length ? o.maps.includes(map) : o.zones?.length ? o.zones.some((z) => z.map === map) : true);
export const questKeys = (q: Quest, map: string) => (q.keys ?? []).filter((k) => !k.map || k.map === map).map((k) => k.names.join(' or '));
export const stepKeys = (s: Step) => s.required_items.filter(isKeyItem);

// `extracts`: what each extract on the map needs (optional; you pick one extract, so these lines come last).
// Extract conditions are not items: the bring card shows them from the same ExtractNeed list.
export function bringList(steps: Step[], quests: Quest[], map: string, extracts: ExtractNeed[] = []): BringLine[] {
  const lines = new Map<string, BringLine>();
  const add = (item: string, src: BringSource, name: string, count?: number) => {
    const id = item.toLowerCase();
    const line = lines.get(id) ?? { item, kind: isKeyItem(item) ? 'key' as const : 'gear' as const, from: [] };
    const seen = line.from.find((f) => f.src === src && f.name === name);
    if (seen) { if (count) seen.count = (seen.count ?? 0) + count; } else line.from.push(count ? { src, name, count } : { src, name });
    lines.set(id, line);
  };
  for (const s of steps) {
    s.required_items.filter((i) => !NOT_AN_ITEM.test(i)).forEach((i) => add(i, 'story', s.title));
    const text = `${s.title} ${s.notes}`;
    for (const r of IMPLIED) if (r.test.test(text) && !s.required_items.some((i) => r.covered.test(i))) add(r.item, 'story', s.title);
  }
  for (const q of quests) {
    questKeys(q, map).forEach((k) => add(k, 'quest', q.name));
    for (const o of q.objectives) if (o.bring?.length && !o.optional && onMap(o, map)) add(o.bring.join(' or '), 'quest', q.name, o.count ?? 1);
  }
  for (const e of extracts) e.bring.forEach((b) => add(b, 'extract', e.extract));
  const onlyExtract = (l: BringLine) => l.from.every((f) => f.src === 'extract');
  return [...lines.values()].sort((a, b) => Number(onlyExtract(a)) - Number(onlyExtract(b)) || Number(b.kind === 'key') - Number(a.kind === 'key'));
}

// The lines that the chosen sources need, with only those sources kept.
export function filterBring(lines: BringLine[], show: Record<BringSource, boolean>): BringLine[] {
  return lines.map((l) => ({ ...l, from: l.from.filter((f) => show[f.src]) })).filter((l) => l.from.length);
}
