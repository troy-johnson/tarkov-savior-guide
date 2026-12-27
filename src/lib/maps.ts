// Raid map names, as used in quest data, field data, and routes.
export const RAID_MAPS = [
  'Streets of Tarkov', 'Woods', 'Shoreline', 'Lighthouse', 'Reserve', 'Customs', 'Interchange', 'Factory',
  'Ground Zero', 'Icebreaker', 'End of the Line', 'Terminal', 'The Lab', 'The Labyrinth',
] as const;

const ALIASES: Array<[RegExp, string]> = [
  [/\bthe lab\b|\blabs\b/i, 'The Lab'],
  [/\blabyrinth\b/i, 'The Labyrinth'],
  [/\bstreets\b/i, 'Streets of Tarkov'],
  [/\bground zero\b/i, 'Ground Zero'],
  [/\bicebreaker\b/i, 'Icebreaker'],
  [/\bend of the line\b/i, 'End of the Line'],
  [/\bterminal\b/i, 'Terminal'],
  [/\bwoods\b/i, 'Woods'],
  [/\bshoreline\b/i, 'Shoreline'],
  [/\blighthouse\b/i, 'Lighthouse'],
  [/\breserve\b/i, 'Reserve'],
  [/\bcustoms\b/i, 'Customs'],
  [/\binterchange\b/i, 'Interchange'],
  [/\bfactory\b/i, 'Factory'],
];

// Raid maps named in a step's map label, for example "Shoreline, Woods, Customs, or Reserve".
export function mapsForLabel(label: string): string[] {
  // "The Labyrinth" also matches the "The Lab" rule; check it first and remove it.
  let rest = label;
  const found = new Set<string>();
  if (/\blabyrinth\b/i.test(rest)) {
    found.add('The Labyrinth');
    rest = rest.replace(/the labyrinth|labyrinth/gi, '');
  }
  for (const [pattern, name] of ALIASES) {
    if (pattern.test(rest)) found.add(name);
  }
  return RAID_MAPS.filter((m) => found.has(m));
}

// Raid maps of a story step: the maps in its label, plus the raid maps where it has a pin. A trader step ("Prapor")
// with a pin where you get the item, or a step with a pin on a map that its label does not name, then also shows there.
export function stepRaidMaps(label: string, pinMaps: string[] = []): string[] {
  const found = new Set([...mapsForLabel(label), ...pinMaps]);
  return RAID_MAPS.filter((m) => found.has(m));
}

export const mapSlug = (map: string) => map.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
export const mapFromSlug = (slug: string) => RAID_MAPS.find((m) => mapSlug(m) === slug) ?? null;
