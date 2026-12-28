import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { drawGun, slotKind, type ArtFile } from '../src/lib/gunArt.ts';
import { flat, type Fitted } from '../src/lib/gunBuild.ts';
import { Armory, META, planGun, type GunFile, type OfferFile } from '../src/lib/gunData.ts';
import { assemble } from '../src/lib/gunEdit.ts';

test('parts sit on each other by their joining points, and the back parts come first', () => {
  const art: ArtFile = { built_at: '', art: {
    gun: { s: 1, b: [0, 0, 100, 50], p: { mod_barrel: [0, 20], mod_scope_000: [50, 0] } },
    barrel: { s: 0.5, b: [0, 0, 200, 20], a: { mod_barrel: [100, 5] }, p: { mod_muzzle: [0, 5] } },
    brake: { s: 0.1, w: 300, r: 45, b: [0, 0, 100, 100], a: { mod_muzzle: [10, 5] } },
  } };
  const slots: Record<string, string[]> = { gun: ['mod_barrel', 'mod_scope_000'], barrel: ['mod_muzzle'], brake: [] };
  const d = drawGun(art, 'gun', [{ slot: 'mod_barrel', id: 'barrel', children: [{ slot: 'mod_muzzle', id: 'brake', children: [] }] }], (id) => slots[id])!;
  const at = Object.fromEntries(d.pieces.map((p) => [p.id, p]));
  assert.deepEqual([at.barrel.x, at.barrel.y, at.barrel.width], [-100, 15, 256]);
  assert.deepEqual([at.brake.x, at.brake.y, at.brake.width, at.brake.turn], [-110, 15, 30, 45]);
  assert.deepEqual(d.pieces.map((p) => p.id), ['barrel', 'brake', 'gun']);
  assert.deepEqual(d.empty, [{ path: 'mod_scope_000', x: 50, y: 0 }]);
  assert.ok(d.view.x < -110 && d.view.x + d.view.w > 100);
});

test('a part that touches nothing moves to the part that holds it, with everything on it', () => {
  const art: ArtFile = { built_at: '', art: {
    gun: { s: 1, b: [0, 0, 100, 50], p: { mod_muzzle: [-30, 20] } },
    brake: { s: 1, b: [0, 0, 10, 10], a: { mod_muzzle: [10, 5] }, p: { mod_muzzle: [0, 5] } },
    can: { s: 1, b: [0, 0, 40, 10], a: { mod_muzzle: [40, 5] }, p: { mod_scope: [20, 0] } },
  } };
  const slots: Record<string, string[]> = { gun: ['mod_muzzle'], brake: ['mod_muzzle'], can: ['mod_scope'] };
  const d = drawGun(art, 'gun', [{ slot: 'mod_muzzle', id: 'brake', children: [{ slot: 'mod_muzzle', id: 'can', children: [] }] }], (id) => slots[id])!;
  const at = Object.fromEntries(d.pieces.map((p) => [p.id, p]));
  assert.deepEqual([at.brake.box[2], at.can.box[2]], [0, -10]);
  assert.deepEqual(d.empty, [{ path: 'mod_muzzle/mod_muzzle/mod_scope', x: -30, y: 15 }]);
});

test('a fitted stock hides the recoil buffer in the picture of a bare gun', () => {
  const art: ArtFile = { built_at: '', art: {
    gun: { s: 1, b: [0, 0, 512, 50], c: 384, p: { mod_stock: [384, 20] } },
    stock: { s: 1, b: [0, 0, 200, 40], a: { mod_stock: [0, 20] } },
  } };
  const shown = (tree: Fitted[]) => drawGun(art, 'gun', tree, (id) => (id === 'gun' ? ['mod_stock'] : []))!.pieces.map((p) => [p.id, p.keep]);
  assert.deepEqual(shown([{ slot: 'mod_stock', id: 'stock', children: [] }]), [['stock', undefined], ['gun', [0, 0.75]]]);
  assert.deepEqual(shown([]), [['gun', [0.75, 1]], ['gun', [0, 0.75]]]);
});

test('slots with a number are the same kind of slot', () => {
  assert.deepEqual(['mod_scope_000', 'mod_stock', 'mod_pistol_grip_001', 'mod_mount_01_02'].map(slotKind), ['mod_scope', 'mod_stock', 'mod_pistol_grip', 'mod_mount']);
});

test('every gun can be drawn with almost all of its parts, and no part floats far away', () => {
  const json = <T,>(f: string) => JSON.parse(readFileSync(new URL(`../src/data/${f}.json`, import.meta.url), 'utf8')) as T;
  const a = new Armory(json<GunFile>('gun-parts'), json<OfferFile>('gun-offers-seasonal'));
  const art = json<ArtFile>('gun-art');
  let all = 0;
  let missing = 0;
  const loose: string[] = [];
  for (const id of Object.keys(a.file.guns)) for (const tree of [assemble(a, id, a.stock(id).parts), planGun(a, id, META, { sight: null, silenced: false, minErgo: 0 })?.build.tree]) {
    if (!tree) continue;
    const d = drawGun(art, id, tree, (x) => (x === id ? a.gun(id).slots : a.partOf(id)(x)!.slots).filter((s) => s.allowed.length).map((s) => s.name));
    assert.ok(d, `${a.name(id)} has no picture`);
    all += flat(tree).length;
    missing += d.missing.length;
    const gun = d.pieces.find((p) => p.id === id)!.box;
    const size = gun[2] - gun[0];
    for (const p of d.pieces) {
      // Far: more than a third of the gun's length from every other part.
      const gap = Math.min(...d.pieces.filter((q) => q !== p).map((q) => Math.max(q.box[0] - p.box[2], p.box[0] - q.box[2], q.box[1] - p.box[3], p.box[1] - q.box[3])));
      if (d.pieces.length > 1 && gap > size / 3) loose.push(`${a.name(id)}: ${a.name(p.id)}`);
    }
  }
  assert.ok(missing / all < 0.02, `${missing} of ${all} parts have no picture`);
  assert.ok(loose.length < 5, loose.join('\n'));
});
