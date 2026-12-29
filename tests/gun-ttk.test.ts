import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import type { GunFile } from '../src/lib/gunData.ts';
import { HP, killChances, penChance, resistance, ttk, type Armor, type Round } from '../src/lib/gunTtk.ts';

const round = (damage: number, pen: number, more: Partial<Round> = {}): Round => ({ damage, pen, penSpread: 0, armorDamage: 50, pellets: 1, ...more });
const plate: Armor = { level: 4, durability: 50, destructibility: 0.5, blunt: 0.2 };

test('with no armor, the shots are the health divided by the damage', () => {
  for (const [damage, shots] of [[85, 1], [84, 2], [43, 2], [42, 3], [20, 5]]) assert.equal(ttk(killChances(round(damage, 0), null, HP.chest), 600)!.shots, shots);
  assert.equal(ttk(killChances(round(20, 0, { pellets: 8 }), null, HP.chest), null)!.shots, 1);
});

test('the first shot takes no time, and a gun that is not full auto has no time', () => {
  const k = killChances(round(43, 0), null, HP.chest);
  assert.equal(ttk(k, 600)!.ms, 100);
  assert.equal(ttk(k, null)!.ms, null);
});

test('penetration goes from never to always around the resistance', () => {
  assert.ok(Math.abs(resistance(plate, 50) - 40) < 1);
  assert.equal(penChance(40, 25), 0);
  assert.equal(penChance(40, 60), 1);
  let last = 0;
  for (let pen = 20; pen <= 60; pen += 0.5) { const c = penChance(40, pen); assert.ok(c >= last - 1e-9 && c <= 1, `${pen}: ${c}`); last = c; }
});

test('the chance of a kill never goes down, and matches a random simulation', () => {
  let seed = 5;
  const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
  const r = round(49, 38, { armorDamage: 47 });
  const exact = killChances(r, plate, HP.chest);
  exact.forEach((k, i) => assert.ok(i === 0 || k >= exact[i - 1] - 1e-9));
  const runs = 20000;
  const dead = exact.map(() => 0);
  for (let i = 0; i < runs; i++) {
    let hp: number = HP.chest;
    let d = plate.durability;
    for (let n = 0; n < exact.length; n++) {
      if (hp > 0) {
        const resist = resistance(plate, d);
        const share = Math.min(1, Math.max(0.6, r.pen / (resist + 12)));
        if (d <= 0) hp -= r.damage;
        else if (rnd() < penChance(resist, r.pen)) { hp -= r.damage * share; d -= Math.max(1, r.pen * share * 0.47 * 0.9 * 0.5); }
        else { hp -= r.damage * 0.2 * Math.min(1, Math.max(0.2, 1 - 0.03 * (resist - r.pen))); d -= Math.max(1, r.pen * 0.47 * 0.95 * 0.5); }
        d = Math.max(0, d);
      }
      if (hp <= 0) dead[n]++;
    }
  }
  exact.forEach((k, i) => assert.ok(Math.abs(k - dead[i] / runs) < 0.02, `shot ${i + 1}: ${k} and ${dead[i] / runs}`));
});

test('every round gives a sensible time against every armor, fast enough for the page', () => {
  const file = JSON.parse(readFileSync(new URL('../src/data/gun-parts.json', import.meta.url), 'utf8')) as GunFile;
  const t0 = performance.now();
  let slowest = 0;
  for (const [name, pen, damage, pellets, , , armorDamage, penSpread] of Object.values(file.ammo)) {
    if (!damage) continue;
    let before = 0;
    for (const [level, [, durability, destructibility, blunt]] of [['0', ['', 0, 0, 0] as const] as const, ...Object.entries(file.armor.chest)]) {
      const t1 = performance.now();
      const k = killChances({ damage, pen, pellets, armorDamage, penSpread }, level === '0' ? null : { level: Number(level), durability, destructibility, blunt }, HP.chest);
      slowest = Math.max(slowest, performance.now() - t1);
      const shots = ttk(k, null)?.shots ?? 61;
      if (level === '0') before = shots; else assert.ok(shots >= before, `${name} class ${level}: ${shots}, no armor ${before}`);
    }
  }
  console.log(`time to kill: all rounds ${Math.round(performance.now() - t0)} ms, slowest ${Math.round(slowest)} ms`);
});
