// Draws a gun from the pictures of its parts. The game shows large parts in the same pose as on the gun, so each part
// needs only a size, an angle, and the points where it joins. scripts/gun-art/ works these out from the factory guns.
// No runtime imports, so the tests can load it directly.
import type { Fitted } from './gunBuild.ts';

type Point = [x: number, y: number];
export type ArtRow = {
  s: number; // Gun units for one pixel of the 512-pixel picture.
  w?: number; // The width of the picture when it is not 512.
  r?: number; // Degrees to turn the picture, for parts that the game shows at an angle.
  q?: Point; // Then make it narrower or lower: the game shows small parts from above.
  b: [number, number, number, number]; // The outline of the turned picture, in pixels: left, top, right, bottom.
  c?: number; // Everything right of this column is the recoil buffer, which a fitted stock hides.
  a?: Record<string, Point>; // Where this part is held, for each kind of slot (gun units from the picture corner).
  p?: Record<string, Point>; // Where each of its slots holds a part.
};
export type ArtFile = { built_at: string; art: Record<string, ArtRow> };
export type Piece = { id: string; path: string; x: number; y: number; width: number; turn: number; squash: Point; box: [number, number, number, number]; keep?: [from: number, to: number] }; // keep: the share of the width to show.
export type Mark = { path: string; x: number; y: number };
export type Drawing = { pieces: Piece[]; empty: Mark[]; view: { x: number; y: number; w: number; h: number }; missing: string[] };

export const slotKind = (slot: string) => slot.replace(/(_?\d+)+$/, '');
// From back to front.
const ORDER = ['mod_charge', 'mod_barrel', 'mod_magazine', 'mod_stock', 'mod_gas_block', 'mod_hammer', 'mod_trigger', 'mod_muzzle', 'gun', 'mod_pistol_grip', 'mod_reciever', 'mod_handguard', 'mod_sight_rear',
  'mod_sight_front', 'mod_mount', 'mod_scope', 'mod_foregrip', 'mod_bipod', 'mod_launcher', 'mod_tactical'];
const rank = (slot: string) => { const n = ORDER.indexOf(slotKind(slot)); return n < 0 ? ORDER.indexOf('mod_mount') : n; };

export function drawGun(file: ArtFile, gun: string, tree: readonly Fitted[], slotsOf: (id: string) => readonly string[]): Drawing | null {
  const root = file.art[gun];
  if (!root) return null;
  const pieces: Array<Piece & { rank: number }> = [];
  const empty: Mark[] = [];
  const missing: string[] = [];
  const add = (id: string, row: ArtRow, x: number, y: number, path: string, layer: number) => pieces.push({
    id, path, x, y, width: row.s * (row.w ?? 512), turn: row.r ?? 0, squash: row.q ?? [1, 1], box: [x + row.b[0] * row.s, y + row.b[1] * row.s, x + row.b[2] * row.s, y + row.b[3] * row.s], rank: layer,
  });
  const walk = (parent: string, row: ArtRow, fitted: readonly Fitted[], x: number, y: number, path: string) => {
    for (const slot of slotsOf(parent)) {
      const at = row.p?.[slot];
      const f = fitted.find((q) => q.slot === slot);
      const here = path ? `${path}/${slot}` : slot;
      if (!f) { if (at) empty.push({ path: here, x: x + at[0], y: y + at[1] }); continue; }
      const part = file.art[f.id];
      const hold = part?.a?.[slotKind(slot)];
      if (!at || !part || !hold) { missing.push(f.id); continue; }
      const [px, py] = [x + at[0] - hold[0], y + at[1] - hold[1]];
      add(f.id, part, px, py, here, rank(slot));
      walk(f.id, part, f.children, px, py, here);
    }
  };
  add(gun, root, 0, 0, '', ORDER.indexOf('gun'));
  walk(gun, root, tree, 0, 0, '');
  // A part that touches nothing outside its own branch moves until it touches the part that holds it.
  const within = (path: string, top: string) => path === top || path.startsWith(`${top}/`);
  for (const p of pieces) {
    const own = p.path && pieces.find((q) => q.path === p.path.split('/').slice(0, -1).join('/'));
    if (!own || pieces.some((q) => !within(q.path, p.path) && q.box[0] <= p.box[2] && p.box[0] <= q.box[2] && q.box[1] <= p.box[3] && p.box[1] <= q.box[3])) continue;
    const move = (n: 0 | 1) => Math.max(own.box[n] - p.box[n + 2], 0) - Math.max(p.box[n] - own.box[n + 2], 0);
    const [dx, dy] = [move(0), move(1)];
    for (const q of pieces) if (within(q.path, p.path)) Object.assign(q, { x: q.x + dx, y: q.y + dy, box: [q.box[0] + dx, q.box[1] + dy, q.box[2] + dx, q.box[3] + dy] });
    for (const e of empty) if (within(e.path, p.path)) Object.assign(e, { x: e.x + dx, y: e.y + dy });
  }
  if (root.c) {
    const cut = root.c / (root.w ?? 512);
    pieces[0].keep = [0, cut];
    if (!tree.some((f) => slotKind(f.slot) === 'mod_stock')) pieces.push({ ...pieces[0], keep: [cut, 1], rank: -1 });
  }
  const side = (n: 0 | 1 | 2 | 3) => pieces.map((p) => p.box[n]);
  const [left, top, right, bottom] = [Math.min(...side(0)), Math.min(...side(1)), Math.max(...side(2)), Math.max(...side(3))];
  const pad = (right - left) * 0.02;
  return {
    pieces: pieces.map((p, i) => ({ p, i })).sort((a, b) => a.p.rank - b.p.rank || a.i - b.i).map(({ p: { rank: _, ...p } }) => p), empty, missing,
    view: { x: left - pad, y: top - pad, w: right - left + 2 * pad, h: bottom - top + 2 * pad },
  };
}
