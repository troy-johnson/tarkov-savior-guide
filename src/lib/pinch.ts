// Two-finger pinch zoom for the map. Pure, so the tests can load it.
export type View = { scale: number; x: number; y: number };
export type Pt = { x: number; y: number };

export const MIN_SCALE = 1;
export const MAX_SCALE = 10;

const mid = (a: Pt, b: Pt): Pt => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
const dist = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.y - b.y) || 1;

// The view after a pinch that started at fingers `a0`, `b0` with view `v0` and is now at `a`, `b` (frame
// coordinates). The map point under the first midpoint stays under the current midpoint, so a pinch also pans.
export function pinchView(v0: View, a0: Pt, b0: Pt, a: Pt, b: Pt): View {
  const scale = Math.min(MAX_SCALE, Math.max(MIN_SCALE, v0.scale * (dist(a, b) / dist(a0, b0))));
  const m0 = mid(a0, b0), m = mid(a, b);
  const k = scale / v0.scale;
  return { scale, x: m.x - (m0.x - v0.x) * k, y: m.y - (m0.y - v0.y) * k };
}
