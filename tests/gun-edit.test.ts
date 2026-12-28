import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { flat } from '../src/lib/gunBuild.ts';
import { Armory, META, planGun, type Access, type GunFile, type OfferFile } from '../src/lib/gunData.ts';
import { assemble, bill, closestPreset, fits, fitSight, places, sameBuild, sightsFor, swap } from '../src/lib/gunEdit.ts';

const json = <T,>(f: string) => JSON.parse(readFileSync(new URL(`../src/data/${f}.json`, import.meta.url), 'utf8')) as T;
const a = new Armory(json<GunFile>('gun-parts'), json<OfferFile>('gun-offers-seasonal'));
const guns = Object.keys(a.file.guns);
const named = (n: string) => guns.find((id) => a.name(id) === n)!;
const player = (level: number): Access => ({ ll: Object.fromEntries(a.shopFile.traderIds.map((t) => [t, level])), taskDone: () => false, flea: false, level: 20 });

test('every stock gun can be put together from its part list', () => {
  const failed = guns.filter((id) => {
    const parts = a.stock(id).parts;
    const tree = assemble(a, id, parts);
    return !tree || !fits(a, id, tree) || flat(tree).sort().join() !== [...parts].sort().join();
  });
  assert.deepEqual(failed.map(a.name), []);
});

test('any swap leaves a build that can exist, and says which parts came off', () => {
  let seed = 7;
  const r = (n: number) => { seed = (seed * 1103515245 + 12345) % 2147483648; return Math.floor((seed / 2147483648) * n); };
  let blocked = 0;
  for (const n of ['M4A1', 'AK-74N', 'MP5', 'SR-25', 'MDR']) {
    const id = named(n);
    let tree = assemble(a, id, a.stock(id).parts)!;
    for (let i = 0; i < 300; i++) {
      const all = places(a, id, tree);
      const p = all[r(all.length)];
      const pick = r(10) ? p.slot.allowed[r(p.slot.allowed.length)] : null;
      const s = swap(a, id, tree, p.path, pick);
      if (s.blocked) { blocked++; assert.deepEqual(s.tree, tree); continue; }
      assert.ok(fits(a, id, s.tree), `${n}: ${a.name(pick ?? '')} in ${p.path.join('/')}`);
      const before = [...flat(tree), ...(pick ? [pick] : [])].sort();
      const after = [...flat(s.tree), ...s.removed, ...(p.part ? [p.part.id] : [])].sort();
      assert.deepEqual(after, before);
      tree = s.tree;
    }
  }
  assert.ok(blocked < 200);
});

test('a swap keeps the parts that still fit', () => {
  const id = named('M4A1');
  const tree = assemble(a, id, a.stock(id).parts)!;
  const upper = places(a, id, tree).find((p) => p.slot.name === 'mod_reciever')!;
  const others = upper.slot.allowed.filter((x) => x !== upper.part!.id);
  const kept = others.map((x) => swap(a, id, tree, upper.path, x)).filter((s) => !s.blocked && s.tree.find((f) => f.slot === 'mod_reciever')!.children.some((c) => c.slot === 'mod_barrel'));
  assert.ok(kept.length > 0);
});

test('a swap and the swap back give the same build', () => {
  const id = named('M4A1');
  const tree = assemble(a, id, a.stock(id).parts)!;
  const muzzle = places(a, id, tree).find((p) => p.slot.name.startsWith('mod_muzzle') && p.part)!;
  const other = swap(a, id, tree, muzzle.path, muzzle.slot.allowed.find((x) => x !== muzzle.part!.id && !swap(a, id, tree, muzzle.path, x).blocked)!).tree;
  assert.equal(sameBuild(other, tree), false);
  assert.equal(sameBuild(swap(a, id, other, muzzle.path, muzzle.part!.id).tree, tree), true);
});

test('the bill is never more than the plan, and marks what is locked', () => {
  for (const n of ['M4A1', 'AK-74N', 'MP5', 'SR-25']) for (const who of [player(3), META]) {
    const plan = planGun(a, named(n), who, { sight: null, silenced: false, minErgo: 0 });
    if (!plan) continue;
    const b = bill(a, named(n), plan.build.parts, who);
    assert.equal(b.locked, 0, n);
    assert.ok(b.total <= plan.total, `${n}: ${b.total} and ${plan.total}`);
  }
  const meta = planGun(a, named('M4A1'), META, { sight: null, silenced: false, minErgo: 0 })!;
  assert.ok(bill(a, named('M4A1'), meta.build.parts, player(1)).locked > 0);
});

test('the picture of a stock build is its own preset', () => {
  for (const n of ['M4A1', 'AK-74N']) assert.deepEqual([closestPreset(a, named(n), a.stock(named(n)).parts)].map((p) => [p.id, p.exact]), [[a.file.guns[named(n)].d, true]]);
});

test('a picked sight goes on every stock gun, with a mount when it needs one', () => {
  let tried = 0;
  let failed = 0;
  for (const id of guns) {
    const tree = assemble(a, id, a.stock(id).parts)!;
    for (const sight of sightsFor(a, id).filter((_, i) => i % 9 === 0)) {
      tried++;
      const t = fitSight(a, id, tree, sight, META);
      if (!t) { failed++; continue; }
      assert.ok(fits(a, id, t));
      assert.deepEqual(flat(t).filter((x) => a.partOf(id)(x)!.sight), [sight]);
      const off = fitSight(a, id, t, null, META)!;
      assert.equal(flat(off).some((x) => a.partOf(id)(x)!.sight), false);
    }
  }
  assert.ok(tried > 500 && failed / tried < 0.15, `${failed} of ${tried}`);
  console.log(`sights: ${failed} of ${tried} do not fit the stock parts`);
});
