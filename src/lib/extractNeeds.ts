// What an extract needs: items and fees to bring, and conditions (no armor vest, co-op with a player Scav, pull a
// lever). Built by scripts/build_map_intel.py. No runtime imports, so the tests can load it directly.
export type ExtractNeed = { extract: string; bring: string[]; conditions?: string[]; text: string };

// Season 2 (patch 1.4.0.0): in Seasonal mode, car extracts cost euros and give no Fence reputation. BSG gave no fees.
export const SEASON_CAR_FEE = 'Euros for the car fee (check the amount in game)';
export const seasonNeeds = (needs: ExtractNeed[] | undefined, seasonal: boolean): ExtractNeed[] =>
  (needs ?? []).map((n) => (seasonal && /\bV-Ex\b/i.test(n.extract)
    ? { ...n, bring: [SEASON_CAR_FEE], text: 'Car extract: pay in euros at the car. It gives no Fence reputation in Season 2.' } : n));

// tarkov.dev and the wiki name some extracts differently: "Scav Camp (Co-Op)" against "Scav Camp (Co-op)".
export const extractKey = (name: string) => name.toLowerCase().replace(/\s*\((co-?op|flare)\)/g, '').trim();

export const needFor = (needs: ExtractNeed[] | undefined, name: string) => (needs ?? []).find((n) => extractKey(n.extract) === extractKey(name)) ?? null;

const short = (item: string) => (/green signal flare/i.test(item) ? 'green flare' : item === SEASON_CAR_FEE ? 'euros for the car' : item.replace(/ per player \(wiki\)$/, ''));

// One short phrase per need: the items first, then the conditions. A flare condition is left out when the flare is
// already an item, and a car's player limit is left out (it rarely matters for a squad of two).
export function needParts(n: ExtractNeed): string[] {
  const bring = n.bring.map(short);
  const conds = (n.conditions ?? []).filter((c) => !(/flare/i.test(c) && bring.includes('green flare')) && !/^Up to \d+ players$/.test(c));
  return [...bring, ...conds.map((c, i) => (bring.length || i ? c.charAt(0).toLowerCase() + c.slice(1) : c))];
}

// Summary lines for a map, for example "Dorms V-Ex: 20,000 roubles".
export const mapNeedsSummary = (needs: ExtractNeed[] | undefined) =>
  (needs ?? []).map((n) => ({ extract: n.extract, parts: needParts(n) })).filter((n) => n.parts.length);

// Extracts with conditions but nothing to bring (they have no line in the bring list).
export const conditionsOnly = (needs: ExtractNeed[] | undefined) => (needs ?? []).filter((n) => !n.bring.length && n.conditions?.length);
