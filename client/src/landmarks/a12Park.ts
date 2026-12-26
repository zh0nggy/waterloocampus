import * as THREE from "three";
import type { ParkingLot, Vec2, WorldData } from "@wc/shared";
import { clearBays, drawBays } from "../a02Lots";
import { A12_BUILDINGS } from "../a12Plans";
import { A12_LOT_IDS, A12_PADS, A12_ROAD_LOTS, A12_ROWS, inA12, SKATE_CENTRE } from "../a12Site";
import type { Obstacle } from "../collision";
import { MASK_ALL_PATHS, type PavementIndex, pointInRing as inside, ringTest } from "../pavement";
import type { Terrain } from "../terrain";
import { color } from "./a05Shell";
import { liftWalls } from "./a07Kit";
import { A11Builder } from "./a11Buildings";
import { buildParkBuildings } from "./a12Buildings";
import { buildComplex } from "./a12Complex";
import { buildA12Grounds, isPlanted } from "./a12Grounds";
import { addCar, addDrapedStripe, addTree, buildDistrictGrass, buildEastParkingLots, buildSurveyedTrees, finalizeEastBuckets, makeEastBuckets, type SurveyedTree, type TreeKind } from "./eastShared";
import { WP_SAT_TREES } from "./waterlooParkTrees";
import { WPS_TREES } from "./waterlooParkSouth";

export interface A12Result { group: THREE.Group; handledIds: Set<string>; handledParkingIds: Set<string>; obstacles: Obstacle[] }

/** Trees planted in rows, beds and islands: [east, north, kind, height]. */
const PLANTED: [number, number, TreeKind, number][] = [
  [727.2, -558.5, "broad", 7], [737.8, -553, "broad", 7.5], [723.2, -551.6, "young", 6], [733.8, -546.1, "young", 6], [731.3, -565.4, "broad", 7], [741.8, -559.8, "broad", 7.5], [737.8, -576.2, "young", 6], [741.8, -583.1, "broad", 7], [715, -584, "broad", 7], [722, -588.6, "broad", 7],
  [752.5, -577.2, "broad", 7.5], [748.5, -570.3, "young", 6], [745.9, -590, "broad", 7.5], [756.6, -584.1, "broad", 7.5], [764.4, -559.1, "young", 5], [762.6, -574.6, "young", 5],
  [765.6, -766.2, "young", 4.6], [769.9, -763.2, "young", 4.6], [778.9, -758.9, "young", 4.8], [783.9, -755.9, "young", 4.6], [806.4, -752.7, "young", 4.8], [817.1, -769.9, "broad", 8], [827.9, -788.9, "young", 5], [832, -797.4, "young", 4.6],
  [811.2, -620.5, "broad", 8], [821.1, -619.5, "broad", 8.5], [831.2, -618.2, "broad", 8.2], [842, -616.8, "broad", 7.4], [864.2, -614.1, "broad", 7.6], [875, -612.6, "broad", 7.4],
  [889.6, -646.6, "young", 5.4], [903.4, -640.5, "broad", 6.4], [903.9, -681, "young", 4.8], [909.7, -690.1, "young", 4.8], [934.5, -661, "young", 5.2], [942.6, -673.4, "young", 5.4], [956.2, -741.6, "young", 5.4],
  [817.4, -516.6, "young", 5], [826.4, -531.6, "young", 5], [833.2, -543, "young", 5], [839, -553, "young", 5], [845.4, -563.6, "young", 5],
  [776.4, -640.2, "broad", 8], [787.4, -647, "broad", 8.4], [779.6, -656.8, "broad", 8], [815.6, -645.4, "spruce", 9], [821.6, -642.6, "spruce", 8.4], [866.6, -806.6, "spruce", 8], [872.8, -803, "spruce", 8.6],
  [618, -690.6, "broad", 7.4], [624.4, -703.2, "broad", 7], [574, -690, "broad", 8], [588, -683.4, "broad", 8], [556, -697.6, "broad", 8], [569, -735.6, "young", 5.6], [581, -743.4, "broad", 7], [592.6, -757, "broad", 7.4], [585.4, -770.4, "young", 5.6],
  [686, -776.6, "young", 5.4], [667.6, -782, "young", 5.6], [640.4, -789.6, "broad", 7.6], [626.6, -801.4, "broad", 7.8], [616.6, -812.6, "broad", 7.6],
];

/** The south of Waterloo Park, the recreation complex and the residence on Bauer. */
export function buildA12Landmarks(world: WorldData, parking: ParkingLot[], pavement: PavementIndex, terrain: Terrain, maxAnisotropy = 8): A12Result {
  const group = new THREE.Group(), b = makeEastBuckets(), kit = new A11Builder(b, group, terrain);
  group.name = "waterloo-park-bauer-landmarks";
  const near = world.buildings.filter(({ footprint }) => footprint.some(([e, n]) => e > 470 && n < -430));
  const lots = parking.filter(l => A12_LOT_IDS.has(l.id));
  buildComplex(kit); buildParkBuildings(kit);
  // Walls take a lighter tone here, before anything that keeps its own colour is added.
  liftWalls(b);
  pavement.concretePads.push(...A12_PADS);
  const obstacles = buildA12Grounds(b, pavement, terrain);
  buildEastParkingLots(lots.filter(l => !A12_ROAD_LOTS.has(l.id)), b, pavement, terrain, near, 1200411, [], A12_LOT_IDS);
  const cars = [0xd8dce0, 0x3a424c, 0x9c2e2e, 0x6b747e, 0xf0efe9, 0x2c4b6e, 0x22252b, 0xb8b2a6].map(color), white = color(0xeeeadd), blue = color(0x2f66b0), yellow = color(0xd9ab35);
  drawBays(clearBays(A12_ROWS, pavement, world.buildings), (p, q, half, accessible) =>
    addDrapedStripe(b.paint, ...p, ...q, half, terrain, terrain.parkingLift + (accessible ? 0.012 : 0.014), accessible ? blue : white, 3),
    ([e, n], heading, seed) => addCar(b.car, e, n, terrain.heightAt(e, n) + terrain.parkingLift + 0.005, heading, cars[(seed * 3) % 8]));
  for (const ring of HATCHED) hatch(ring, (p, q, half) => addDrapedStripe(b.paint, ...p, ...q, half, terrain, terrain.parkingLift + 0.014, yellow, 3));

  const clear = (e: number, n: number) => inA12(e, n) && n > -857 && e < 966 && !isPlanted(e, n) && !pavement.inPathMask(e, n, MASK_ALL_PATHS, 2.6) && Math.hypot(e - SKATE_CENTRE[0], n - SKATE_CENTRE[1]) > 23 && !A12_PADS.some(ring => inside(e, n, ring) || ring.some((p, i) => gap(e, n, p, ring[(i + 1) % ring.length]) < 2));
  const wild: SurveyedTree[] = WPS_TREES.filter(t => clear(t.e, t.n));
  for (const [e, n, kind, h] of WP_SAT_TREES) if (clear(e, n) && !wild.some(t => Math.hypot(t.e - e, t.n - n) < 7.5) && !PLANTED.some(t => Math.hypot(t[0] - e, t[1] - n) < 6)) wild.push({ e, n, kind: (["broad", "pine", "spruce"] as const)[kind] ?? "broad", h, note: "satellite" });
  const inWater = waterTest(world);
  buildSurveyedTrees(wild.filter(t => !inWater(t.e, t.n)), b, pavement, terrain, near, lots, 120533);
  PLANTED.forEach(([e, n, kind, h], i) => { if (!pavement.inPathMask(e, n, MASK_ALL_PATHS, 0.7) && !lots.some(l => inside(e, n, l.footprint) && !(l.holes ?? []).some(hole => inside(e, n, hole))) && !near.some(q => inside(e, n, q.footprint))) addTree(b, e, n, terrain.heightAt(e, n), kind, h, 120911 + i * 37); });
  addTree(b, ...SKATE_CENTRE, terrain.heightAt(...SKATE_CENTRE) + 0.9, "broad", 7.5, 120899);
  finalizeEastBuckets(b, group, "waterloo-park-bauer", maxAnisotropy);

  const grass = buildDistrictGrass("waterloo-park-bauer-lawn-grass", 496, 967, -858, -379, 1.45, 1200533, world, near, parking, pavement, terrain, (e, n) => !inA12(e, n) || isPlanted(e, n) || inWater(e, n));
  if (grass) group.add(grass);
  return { group, handledIds: A12_BUILDINGS, handledParkingIds: A12_LOT_IDS, obstacles };
}

/** Yellow hatching that keeps cars off the ways across the lots. */
const HATCHED: Vec2[][] = [
  [[782.1, -807], [784.4, -810.8], [811.7, -794.6], [809.4, -790.9]], [[820.6, -809.6], [793.2, -825.7], [795.5, -829.5], [822.8, -813.3]], [[798.2, -772], [770.9, -788.2], [773.1, -791.9], [800.4, -775.7]],
  [[900.4, -732], [900.4, -729.4], [908.2, -724.6], [921, -717], [928, -716.4], [929, -718.6], [921.6, -719.6]].slice(1, 6) as Vec2[], [[869.9, -626.5], [884.5, -623.8], [880.6, -628.8], [872.2, -630.3]],
];
/** Diagonal stripes 0.9 m apart inside an outline, drawn with its edge. */
function hatch(ring: Vec2[], draw: (p: Vec2, q: Vec2, half: number) => void): void {
  ring.forEach((p, i) => draw(p, ring[(i + 1) % ring.length], 0.06));
  const [a, b] = [ring[0], ring[ring.length - 1]], turn = Math.atan2(b[1] - a[1], b[0] - a[0]) + Math.PI / 4, u: Vec2 = [Math.cos(turn), Math.sin(turn)], v: Vec2 = [-u[1], u[0]], at = ring.map(p => p[0] * v[0] + p[1] * v[1]);
  for (let s = Math.min(...at) + 0.6; s < Math.max(...at); s += 1.1) {
    const hits = ring.flatMap((p, i) => { const q = ring[(i + 1) % ring.length], c = p[0] * v[0] + p[1] * v[1] - s, d = q[0] * v[0] + q[1] * v[1] - s; if (c > 0 === d > 0) return []; const t = c / (c - d); return [(p[0] + (q[0] - p[0]) * t) * u[0] + (p[1] + (q[1] - p[1]) * t) * u[1]]; }).sort((x, y) => x - y);
    for (let i = 0; i + 1 < hits.length; i += 2) if (hits[i + 1] - hits[i] > 0.3) draw([u[0] * hits[i] + v[0] * s, u[1] * hits[i] + v[1] * s], [u[0] * hits[i + 1] + v[0] * s, u[1] * hits[i + 1] + v[1] * s], 0.06);
  }
}
const gap = (e: number, n: number, [a, b]: Vec2, [c, d]: Vec2): number => { const u = c - a, v = d - b, t = Math.max(0, Math.min(1, ((e - a) * u + (n - b) * v) / (u * u + v * v || 1))); return Math.hypot(a + u * t - e, b + v * t - n); };

/** Index banks by northing so each tuft only tests edges within planting distance. */
function waterTest(world: WorldData) {
  type Bank = { p: Vec2; q: Vec2; min: number; max: number; reach: number };
  const rows = new Map<number, Bank[]>();
  const add = (p: Vec2, q: Vec2, reach: number) => {
    const bank = { p, q, min: Math.min(p[0], q[0]) - reach, max: Math.max(p[0], q[0]) + reach, reach };
    const first = Math.floor(Math.min(p[1], q[1]) - reach), last = Math.floor(Math.max(p[1], q[1]) + reach);
    for (let row = first; row <= last; row++) {
      const list = rows.get(row);
      if (list) list.push(bank);
      else rows.set(row, [bank]);
    }
  };
  for (const { points, tunnel } of world.waterways ?? []) {
    if (!tunnel) for (let i = 1; i < points.length; i++) add(points[i - 1], points[i], 4.9);
  }
  const lakes = (world.water ?? []).map(({ footprint: ring }) => {
    ring.forEach((p, i) => add(p, ring[(i + 1) % ring.length], 4.9 - 3));
    return ringTest(ring);
  });
  return (e: number, n: number) => lakes.some(contains => contains(e, n)) ||
    !!rows.get(Math.floor(n))?.some(b => e >= b.min && e <= b.max && gap(e, n, b.p, b.q) < b.reach);
}
