import type { StepView } from '../types';

// Suggested baseline loadouts. These are general suggestions, not checked against current prices or balance.
type Profile = 'close' | 'mixed' | 'long';
const MAP_PROFILE: Record<string, Profile> = {
  Factory: 'close', 'The Lab': 'close', 'The Labyrinth': 'close', Icebreaker: 'close',
  Customs: 'mixed', Interchange: 'mixed', 'Streets of Tarkov': 'mixed', Reserve: 'mixed', 'Ground Zero': 'mixed', Terminal: 'mixed',
  Woods: 'long', Lighthouse: 'long', Shoreline: 'long',
};

const BASE: Record<Profile, Array<{ slot: string; pick: string }>> = {
  close: [
    { slot: 'Primary', pick: 'Short SMG or compact 5.56/5.45 rifle with a suppressor and a red-dot sight' },
    { slot: 'Ammo', pick: 'High-penetration rounds; 3 or more spare magazines' },
    { slot: 'Armor', pick: 'Class 5 or 6 plate carrier or vest' },
    { slot: 'Helmet', pick: 'Helmet with ear protection (headset)' },
  ],
  mixed: [
    { slot: 'Primary', pick: 'Assault rifle (5.56 or 7.62x39) with a 1x-4x optic and a suppressor' },
    { slot: 'Ammo', pick: 'Mid-to-high penetration rounds; 4 or more spare magazines' },
    { slot: 'Armor', pick: 'Class 4 or 5 armor' },
    { slot: 'Helmet', pick: 'Helmet with headset' },
  ],
  long: [
    { slot: 'Primary', pick: 'DMR or bolt-action rifle with a 4x or variable scope; pistol or SMG as backup' },
    { slot: 'Ammo', pick: 'High-penetration full-power rounds' },
    { slot: 'Armor', pick: 'Class 4 armor (lighter, for long runs)' },
    { slot: 'Helmet', pick: 'Headset; light helmet' },
  ],
};

const COMMON = [
  { slot: 'Rig', pick: 'Chest rig with room for magazines, meds, and a flare' },
  { slot: 'Backpack', pick: 'Medium backpack with free space for quest items' },
  { slot: 'Meds', pick: 'IFAK or AFAK, 2 tourniquets, CMS or Surv12, painkillers' },
  { slot: 'Stims', pick: 'Propital (healing) and a stamina stim for long walks' },
  { slot: 'Container', pick: 'Keep a free slot in the secure container for found-in-raid quest items' },
];

export function baselineKit(map: string) {
  return [...BASE[MAP_PROFILE[map] ?? 'mixed'], ...COMMON];
}

// Special equipment from the steps of this raid: items to bring, plus gear the step text implies.
const IMPLIED: Array<{ test: RegExp; item: string; why: string }> = [
  { test: /\bflare\b/i, item: 'Signal flare (colour as the step says)', why: 'The step fires a flare' },
  { test: /\btoolset\b/i, item: 'Toolset', why: 'Repair objective (the toolset is consumed)' },
  { test: /21:00|night/i, item: 'Night-vision device or thermal scope; flashlight', why: 'Night objective' },
  { test: /SZ-1|explosive charge/i, item: 'SZ-1 explosive charge', why: 'Breaching objective' },
  { test: /eliminate|neutralize|kill/i, item: 'Extra ammo and meds', why: 'Kill objective' },
  { test: /transit/i, item: 'Roubles or euros for the transit fee', why: 'Transit between maps' },
  { test: /found in raid|FIR/i, item: 'Free backpack space for found-in-raid items', why: 'Pick-up objective' },
];

export type KitLine = { item: string; why: string; label?: string };

export function specialKit(steps: StepView[]): KitLine[] {
  const lines: KitLine[] = [];
  const seen = new Set<string>();
  for (const step of steps) {
    for (const label of step.required_items) {
      const key = label.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        lines.push({ item: label, label, why: step.title });
      }
    }
    const text = `${step.title} ${step.notes} ${step.required_items.join(' ')}`;
    for (const rule of IMPLIED) {
      const firstWord = rule.item.split(' ')[0].toLowerCase();
      const covered = [...seen].some((s) => s.includes(firstWord));
      if (rule.test.test(text) && !covered) {
        seen.add(rule.item.toLowerCase());
        lines.push({ item: rule.item, why: `${rule.why}: ${step.title}` });
      }
    }
  }
  return lines;
}
