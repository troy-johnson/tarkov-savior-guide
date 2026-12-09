// Checks the spawn-to-extract route. Run with `npm test`.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { makeCoster, orderStops, planRoute, segmentDistance, spawnAreas, type Stop } from '../src/lib/route.ts';

const stop = (id: string, ...points: Array<[number, number]>): Stop => ({ id, label: id, kind: 'step', points: points.map(([x, z]) => ({ x, z })) });

test('segment distance', () => {
  assert.equal(segmentDistance({ x: 5, z: 3 }, { x: 0, z: 0 }, { x: 10, z: 0 }), 3);
  assert.equal(segmentDistance({ x: -4, z: 3 }, { x: 0, z: 0 }, { x: 10, z: 0 }), 5);
  assert.equal(segmentDistance({ x: 3, z: 4 }, { x: 0, z: 0 }, { x: 0, z: 0 }), 5);
});

test('stops on a line are visited in order, ending at the nearer extract', () => {
  const stops = [stop('c', [30, 0]), stop('a', [10, 0]), stop('d', [40, 0]), stop('b', [20, 0])];
  const plan = planRoute(stops, [{ name: 'West', points: [{ x: 0, z: 0 }] }], [{ name: 'Far', x: -100, z: 0 }, { name: 'East', x: 50, z: 0 }], [], 5)!;
  assert.deepEqual(plan.stops.map((s) => s.stop.id), ['a', 'b', 'c', 'd']);
  assert.equal(plan.extract.name, 'East');
  assert.equal(plan.length, 50);
});

test('2-opt removes a crossing that nearest neighbour makes', () => {
  // Start at 0, end at 10. Nearest neighbour goes 1, -2, 5 (cost 16); the best path is -2, 1, 5 (cost 14).
  const pts = [{ x: 1, z: 0 }, { x: -2, z: 0 }, { x: 5, z: 0 }];
  const d = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);
  const m = pts.map((a) => pts.map((b) => d(a, b)));
  const order = orderStops(m, pts.map((p) => d({ x: 0, z: 0 }, p)), pts.map((p) => d(p, { x: 10, z: 0 })));
  assert.deepEqual(order, [1, 0, 2]);
});

test('"nearest" picks the spawn closest to the work', () => {
  const plan = planRoute([stop('a', [100, 100])], [{ name: 'Near', points: [{ x: 90, z: 100 }] }, { name: 'Far', points: [{ x: -500, z: 0 }] }], [{ name: 'X', x: 120, z: 100 }], [], 30)!;
  assert.equal(plan.spawnName, 'Near');
});

test('a stop with alternatives uses the one on the way', () => {
  const plan = planRoute([stop('any', [0, 500], [50, 0], [-300, -300])], [{ name: 'S', points: [{ x: 0, z: 0 }] }], [{ name: 'X', x: 100, z: 0 }], [], 10)!;
  assert.deepEqual(plan.stops[0].point, { x: 50, z: 0 });
});

test('the route goes around a high-chance boss, and ignores a low-chance one', () => {
  const stops = [stop('north', [0, 100]), stop('south', [0, -100])];
  const spawn = [{ name: 'S', points: [{ x: -100, z: 0 }] }];
  const extracts = [{ name: 'X', x: 100, z: 0 }];
  // Without bosses either order costs the same. A boss near the north stop's leg to the extract pushes north first.
  const boss = [{ name: 'Reshala', chance: 0.6, x: 60, z: 60 }];
  const plan = planRoute(stops, spawn, extracts, boss, 50)!;
  assert.deepEqual(plan.stops.map((s) => s.stop.id), ['north', 'south']);
  assert.deepEqual(plan.endNearBoss, []);
  const lowBoss = makeCoster([{ name: 'Rogue', chance: 0.3, x: 0, z: 0 }], 50);
  assert.equal(lowBoss.cost({ x: -10, z: 0 }, { x: 10, z: 0 }), 20);
  const highBoss = makeCoster([{ name: 'Killa', chance: 0.6, x: 0, z: 0 }], 50);
  assert.ok(highBoss.cost({ x: -10, z: 0 }, { x: 10, z: 0 }) > 100);
  assert.deepEqual(highBoss.near({ x: -10, z: 0 }, { x: 10, z: 0 }), ['Killa']);
});

test('no spawn or no extract gives no route; no stops goes straight out', () => {
  assert.equal(planRoute([stop('a', [0, 0])], [], [{ name: 'X', x: 0, z: 0 }], []), null);
  assert.equal(planRoute([stop('a', [0, 0])], [{ name: 'S', points: [{ x: 0, z: 0 }] }], [], []), null);
  const plan = planRoute([], [{ name: 'S', points: [{ x: 0, z: 0 }] }], [{ name: 'A', x: 50, z: 0 }, { name: 'B', x: 10, z: 0 }], [])!;
  assert.equal(plan.extract.name, 'B');
  assert.equal(plan.stops.length, 0);
});

test('spawn areas group points by nearest callout', () => {
  const areas = spawnAreas([{ x: 0, z: 0 }, { x: 5, z: 0 }, { x: 100, z: 0 }], [{ text: 'Dorms', x: 0, z: 1 }, { text: 'Crossroads', x: 99, z: 0 }]);
  assert.deepEqual(areas.map((a) => [a.name, a.points.length]), [['Crossroads', 1], ['Dorms', 2]]);
  assert.deepEqual(spawnAreas([{ x: 1, z: 1 }], []).map((a) => a.name), ['Spawn 1']);
});

test('real data: a Streets route with every spawn is fast', () => {
  const intel = JSON.parse(readFileSync(new URL('../src/data/map-intel.json', import.meta.url), 'utf8')).maps['Streets of Tarkov'];
  const extracts = intel.extracts.filter((e: { faction?: string }) => e.faction !== 'scav');
  const spawns = [{ name: 'all', points: intel.pmcSpawns }];
  const stops = intel.labels.slice(0, 14).map((l: { x: number; z: number; text: string }, i: number) => stop(`s${i}`, [l.x, l.z]));
  const t = performance.now();
  const plan = planRoute(stops, spawns, extracts, [])!;
  assert.equal(plan.stops.length, 14);
  assert.ok(performance.now() - t < 2000, 'route took too long');
});
