// Time to kill: the chance that a target is dead after each shot. No runtime imports, so the tests can load it directly.
//
// The armor rules are the ones that the community took from the game; Battlestate has not published them. Limits of this
// model: every shot hits the same place, at close range, through one piece of armor (no soft armor behind a plate).

export type Round = { damage: number; pen: number; penSpread: number; armorDamage: number; pellets: number };
export type Armor = { level: number; durability: number; destructibility: number; blunt: number };
export const HP = { chest: 85, head: 35 } as const;

const clamp = (v: number, low: number, high: number) => Math.min(Math.max(v, low), high);

// How much penetration armor stops now. It goes down with the durability.
export const resistance = (a: Armor, durability: number) => ((121 - 5000 / (45 + (200 * durability) / a.durability)) * a.level) / 10;

// The chance that a round goes through, 0 to 1.
export function penChance(resist: number, pen: number): number {
  if (resist >= pen + 15) return 0;
  if (resist >= pen) return 0.004 * (resist - pen - 15) ** 2;
  return resist > pen - 15 ? clamp(1 + pen / (0.9 * resist - pen) / 100, 0, 1) : 1;
}

// The penetration of each shot is a little different: [chance, share of the spread].
const SPREAD: ReadonlyArray<readonly [number, number]> = [[0.021, -5 / 6], [0.136, -0.5], [0.343, -1 / 6], [0.343, 1 / 6], [0.136, 0.5], [0.021, 5 / 6]];

// kill[n]: the chance that the target is dead after n + 1 shots.
export function killChances(r: Round, armor: Armor | null, hp: number, maxShots = 60): number[] {
  let alive = new Map<string, [hp: number, durability: number, chance: number]>([['', [hp, armor?.durability ?? 0, 1]]]);
  let dead = 0;
  const kill: number[] = [];
  const pellet = () => {
    const next: typeof alive = new Map();
    const add = (h: number, d: number, c: number) => {
      if (c < 1e-9) return;
      if (h <= 1e-9) { dead += c; return; }
      const [x, y] = [Math.round(h * 10) / 10, Math.round(d * 10) / 10];
      const key = `${x} ${y}`;
      const old = next.get(key);
      if (old) old[2] += c; else next.set(key, [x, y, c]);
    };
    for (const [h, d, c] of alive.values()) {
      if (!armor || d <= 0) { add(h - r.damage, d, c); continue; }
      const resist = resistance(armor, d);
      for (const [share, at] of r.penSpread ? SPREAD : [[1, 0] as const]) {
        const pen = r.pen + r.penSpread * at;
        const through = penChance(resist, pen);
        const keeps = clamp(pen / (resist + 12), 0.6, 1);
        const wear = (p: number, low: number, high: number) => Math.max(1, ((p * r.armorDamage) / 100) * clamp(pen / (armor.level * 10), low, high) * armor.destructibility);
        add(h - r.damage * keeps, Math.max(0, d - wear(pen * keeps, 0.5, 0.9)), c * share * through);
        add(h - r.damage * armor.blunt * clamp(1 - 0.03 * (resist - pen), 0.2, 1), Math.max(0, d - wear(pen, 0.6, 1.1)), c * share * (1 - through));
      }
    }
    alive = next;
  };
  while (kill.length < maxShots && dead < 0.995) {
    for (let i = 0; i < r.pellets && alive.size; i++) pellet();
    kill.push(Math.min(1, dead));
  }
  return kill;
}

export type Ttk = { shots: number; sure: number; ms: number | null };
// `shots`: at least a 50% chance of a kill. `sure`: at least 90%. `ms`: the first shot counts as 0, so one shot takes no
// time. Null when the gun is not full auto: then the time depends on the player. Null result: more than 60 shots.
export function ttk(kill: readonly number[], rpm: number | null): Ttk | null {
  const at = (c: number) => kill.findIndex((k) => k >= c) + 1;
  const shots = at(0.5);
  return shots ? { shots, sure: at(0.9), ms: rpm ? Math.round(((shots - 1) * 60000) / rpm) : null } : null;
}
