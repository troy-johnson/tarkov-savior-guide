import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { bestBuild, ergoNeeded, margin, solve, stats, type Goal, type GunBase, type GunPart, type GunSlot, type Weights } from '../src/lib/gunBuild.ts';
import { sightsFor } from '../src/lib/gunEdit.ts';
import { Armory, META, nextSteps, planGun, type Access, type GunFile, type OfferFile } from '../src/lib/gunData.ts';

// A small repeatable random generator, so a failure can be run again.
const rng = (seed: number) => () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
const slot = (name: string, allowed: string[], required = false): GunSlot => ({ name, allowed, required });
const part = (id: string, ergo: number, recoil: number, more: Partial<GunPart> = {}): GunPart => ({ id, ergo, recoil, weight: 0, slots: [], conflicts: [], ...more });
const gunOf = (slots: GunSlot[], ergo = 40, weight = 0): GunBase => ({ ...part('gun', ergo, 0, { slots, weight }), recoilV: 100, recoilH: 200 });
const free = { price: () => 0 };
const goal: Goal = { sight: null, silenced: false, minCapacity: 0, minErgo: 0, gear: 0 };

// Every way to fill the slots, conflicts included.
function every(slots: readonly GunSlot[], partOf: (id: string) => GunPart | undefined): string[][] {
  let out: string[][] = [[]];
  for (const s of slots) {
    const options: string[][] = s.required ? [] : [[]];
    for (const id of s.allowed) for (const inner of every(partOf(id)!.slots, partOf)) options.push([id, ...inner]);
    out = out.flatMap((a) => options.map((b) => [...a, ...b]));
  }
  return out;
}

function randomGun(seed: number) {
  const r = rng(seed);
  const parts = new Map<string, GunPart>();
  const add = (id: string, slots: GunSlot[] = []) => {
    parts.set(id, part(id, Math.round(r() * 20 - 10), Math.round(r() * 20 - 14) / 100, { slots, weight: Math.round(r() * 10) / 10, sight: r() < 0.2 ? 'red' : undefined, silencer: r() < 0.15 }));
    return id;
  };
  const leaves = (p: string, n: number) => Array.from({ length: n }, (_, i) => add(`${p}${i}`));
  const mounts = [0, 1, 2].map((i) => add(`m${i}`, [slot('x', leaves(`m${i}x`, 2), r() < 0.3), slot('y', leaves(`m${i}y`, 2))]));
  const gun = gunOf([slot('a', leaves('a', 3), true), slot('b', mounts), slot('c', leaves('c', 3))], 40, 2);
  const ids = [...parts.keys()];
  const pairs = new Map<string, Set<string>>();
  for (let i = 0; i < 9; i++) {
    const [a, b] = [ids[Math.floor(r() * ids.length)], ids[Math.floor(r() * ids.length)]];
    if (a === b) continue;
    pairs.set(a, (pairs.get(a) ?? new Set()).add(b));
    pairs.set(b, (pairs.get(b) ?? new Set()).add(a));
  }
  for (const [id, set] of pairs) parts.set(id, { ...parts.get(id)!, conflicts: [...set] });
  const partOf = (id: string) => parts.get(id);
  const sight = r() < 0.5 ? 'red' as const : null;
  const silenced = r() < 0.4;
  const valid = every(gun.slots, partOf).filter((b) => b.every((id) => !partOf(id)!.conflicts.some((c) => b.includes(c))) && b.filter((id) => partOf(id)!.sight).length === (sight ? 1 : 0)
    && b.filter((id) => partOf(id)!.silencer).length === (silenced ? 1 : 0));
  return { r, gun, partOf, sight, silenced, valid };
}

test('the solver finds the same best value as trying every build', () => {
  let checked = 0;
  for (let seed = 1; seed <= 300; seed++) {
    const { r, gun, partOf, sight, silenced, valid } = randomGun(seed);
    const t = r();
    const w: Weights = { recoil: 1 - t, ergo: t, weight: t * 5 };
    const value = (b: string[]) => b.reduce((a, id) => { const p = partOf(id)!; return a - p.recoil * 100 * w.recoil + p.ergo * w.ergo - p.weight * w.weight; }, 0);
    const got = solve(gun, partOf, free, w, { ...goal, sight, silenced });
    if (!valid.length) { assert.equal(got, null, `seed ${seed}`); continue; }
    assert.ok(got, `seed ${seed}: no build`);
    assert.ok(Math.abs(value(got) - Math.max(...valid.map(value))) < 1e-9, `seed ${seed}`);
    checked++;
  }
  assert.ok(checked > 200);
});

test('the best build keeps the ergonomics it needs, and is almost always the lowest recoil of all builds that do', () => {
  let checked = 0;
  let exact = 0;
  for (let seed = 1; seed <= 300; seed++) {
    const { gun, partOf, sight, silenced, valid } = randomGun(seed);
    const g: Goal = { ...goal, sight, silenced, gear: 0.15, minErgo: 35 };
    const all = valid.map((b) => stats(gun, b.map((id) => partOf(id)!)));
    const ok = all.filter((s) => margin(s, g) >= -1e-9);
    const got = bestBuild(gun, partOf, free, g);
    assert.equal(got != null, valid.length > 0, `seed ${seed}`);
    if (!got) continue;
    assert.equal(got.reached, ok.length > 0, `seed ${seed}`);
    if (!ok.length) continue;
    checked++;
    if (got.recoilV < Math.min(...ok.map((s) => s.recoilV)) + 1e-9) exact++;
  }
  assert.ok(checked > 100, `${checked}`);
  assert.ok(exact / checked > 0.97, `${exact} of ${checked}`);
});

test('a heavier gun needs more ergonomics, and gear raises the need', () => {
  assert.equal(ergoNeeded(3, 0), 0);
  assert.equal(ergoNeeded(5, 0), 40);
  assert.equal(ergoNeeded(6, 0), 50);
  assert.ok(Math.abs(ergoNeeded(5, 0.15) - 47.06) < 0.01);
});

test('a part that the player cannot get is never used', () => {
  const parts = new Map([part('good', 10, -0.2), part('ok', 1, -0.05)].map((p) => [p.id, p]));
  assert.deepEqual(solve(gunOf([slot('a', ['good', 'ok'], true)]), (id) => parts.get(id), { price: (id) => (id === 'good' ? null : 0) }, { recoil: 0.5, ergo: 0.5, weight: 0 }, goal), ['ok']);
});

test('the build keeps the ergonomics minimum, and says when no build can', () => {
  const parts = new Map([part('heavy', -10, -0.3), part('light', 10, -0.1)].map((p) => [p.id, p]));
  const run = (minErgo: number) => bestBuild(gunOf([slot('a', ['heavy', 'light'])]), (id) => parts.get(id), free, { ...goal, minErgo })!;
  assert.deepEqual([run(20).parts, run(20).reached], [['heavy'], true]);
  assert.deepEqual([run(45).parts, run(45).reached], [['light'], true]);
  assert.deepEqual([run(60).parts, run(60).reached], [['light'], false]);
});

test('mounts that can hold each other do not loop', () => {
  const parts = new Map([part('m1', 1, 0, { slots: [slot('x', ['m2'])] }), part('m2', 1, 0, { slots: [slot('x', ['m1'])] })].map((p) => [p.id, p]));
  assert.ok(solve(gunOf([slot('a', ['m1'])]), (id) => parts.get(id), free, { recoil: 0, ergo: 1, weight: 0 }, goal));
});

// The real data.
const json = <T,>(f: string) => JSON.parse(readFileSync(new URL(`../src/data/${f}.json`, import.meta.url), 'utf8')) as T;
const armory = new Armory(json<GunFile>('gun-parts'), json<OfferFile>('gun-offers-seasonal'));
const player = (level: number): Access => ({ ll: Object.fromEntries(armory.shopFile.traderIds.map((t) => [t, level])), taskDone: () => false, flea: false, level: 20 });
const gunNamed = (n: string) => Object.entries(armory.file.guns).find(([, g]) => g.n === n)![0];

test('every real build is valid, and only uses what the player can buy', () => {
  for (const id of Object.keys(armory.file.guns)) for (const who of [player(3), META]) {
    const p = planGun(armory, id, who, { sight: null, silenced: false, minErgo: 0 });
    if (!p) continue;
    const label = armory.name(id);
    const partOf = armory.partOf(id);
    const { parts, tree } = p.build;
    const walk = (slots: readonly GunSlot[], fitted: typeof tree) => {
      for (const f of fitted) {
        assert.ok(slots.some((s) => s.name === f.slot && s.allowed.includes(f.id)), `${label}: ${armory.name(f.id)} does not fit ${f.slot}`);
        walk(partOf(f.id)!.slots, f.children);
      }
      for (const s of slots) if (s.required) assert.ok(fitted.some((f) => f.slot === s.name), `${label}: ${s.name} is empty`);
    };
    walk(armory.gun(id).slots, tree);
    for (const a of parts) assert.ok(!partOf(a)!.conflicts.some((c) => c === id || (c !== a && parts.includes(c))), `${label}: ${armory.name(a)} conflicts`);
    assert.equal(parts.filter((x) => partOf(x)!.sight).length, 0, `${label}: a sight that nobody picked`);
    assert.equal(parts.filter((x) => partOf(x)!.silencer).length, p.silenced ? 1 : 0, label);
    assert.equal(p.kept.length + p.buy.reduce((n, b) => n + b.count, 0), parts.length, label);
    for (const b of p.buy) assert.ok(armory.offer(b.id, who), `${label}: cannot buy ${armory.name(b.id)}`);
  }
});

test('the build has the sight that the player picked, locked or not, and one silencer when they want it', () => {
  for (const n of ['M4A1', 'AK-74N', 'MP5']) for (const who of [player(1), player(3), META]) for (const silenced of [false, true]) {
    const id = gunNamed(n);
    for (const sight of sightsFor(armory, id).filter((_, i) => i % 25 === 0)) {
      const p = planGun(armory, id, who, { sight, silenced, minErgo: 0 });
      if (!p?.sight) continue;
      assert.deepEqual(p.build.parts.filter((x) => armory.partOf(id)(x)!.sight), [sight]);
      assert.equal(p.build.parts.some((x) => armory.partOf(id)(x)!.silencer), p.silenced);
      if (who === META) assert.equal(p.silenced, silenced, n);
    }
  }
});

test('more unlocks never make a build worse', () => {
  for (const n of ['M4A1', 'AK-74N', 'MP5']) for (const minErgo of [0, 60]) {
    const id = gunNamed(n);
    const at = [player(3), player(4)].map((who) => planGun(armory, id, who, { sight: null, silenced: false, minErgo })!);
    assert.ok(at[1].build.recoilV <= at[0].build.recoilV + 0.5, `${n}: ${at[0].build.recoilV} to ${at[1].build.recoilV}`);
  }
});

test('the next steps open one thing at a time', () => {
  const steps = nextSteps(armory, gunNamed('AK-74N'), player(2));
  assert.ok(steps.some((s) => s.step.kind === 'level' && s.step.level === 3));
  assert.ok(steps.some((s) => s.step.kind === 'flea'));
  assert.ok(steps.every((s) => s.step.kind !== 'level' || s.step.level === 3));
});
