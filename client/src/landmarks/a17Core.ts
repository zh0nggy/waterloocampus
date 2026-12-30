import * as THREE from "three";
import type { ParkingLot, Vec2, WorldData } from "@wc/shared";
import { site, toSite } from "../a05Site";
import { A17_BUILDINGS, type College as Id } from "../a17Plans";
import { A17_LOT_IDS, A17_MARKED, A17_ROWS, inA17, inBed, onCourt, PAVILION, SAND_COURTS, SOCCER_FIELD } from "../a17Site";
import type { Obstacle } from "../collision";
import { pointInRing, type PavementIndex } from "../pavement";
import type { Terrain } from "../terrain";
import { liftWalls } from "./a07Kit";
import { buildGrebel } from "./a17Grebel";
import { buildA17Grounds, LAMPS } from "./a17Grounds";
import { buildHealth } from "./a17Health";
import { buildJerome } from "./a17Jerome";
import { College } from "./a17Kit";
import { buildA17Planting, parkTrees } from "./a17Planting";
import { buildRenison } from "./a17Renison";
import { A17_TREES } from "./a17Trees";
import { buildUnited } from "./a17United";
import { drawMarkedBays } from "./aCoreShared";
import { COLLEGES_SAT_TREES } from "./collegesTrees";
import { buildDistrictGrass, buildEastParkingLots, buildSurveyedTrees, finalizeEastBuckets, makeEastBuckets, type SurveyedTree, type TreeKind } from "./eastShared";

const BUILDERS: [Id, (m: College) => void][] = [["utd", buildUnited], ["cgr", buildGrebel], ["stj", buildJerome], ["ren", buildRenison], ["hs", buildHealth]];
const PLANTED: TreeKind[] = ["broad", "columnar", "spruce"], SEEN: TreeKind[] = ["broad", "pine", "spruce"];

/** The university colleges, Health Services and the ground between them (A17). */
export function buildA17Landmarks(world: WorldData, parking: ParkingLot[], pavement: PavementIndex, terrain: Terrain, maxAnisotropy = 8): { group: THREE.Group; handledIds: Set<string>; handledParkingIds: Set<string>; obstacles: Obstacle[] } {
  const group = new THREE.Group(), b = makeEastBuckets(), obstacles: Obstacle[] = []; group.name = "a17-landmarks";
  const near = world.buildings.filter(({ footprint }) => footprint.some(([e, n]) => e > -560 && e < 20 && n > -650 && n < 180)), lots = parking.filter(l => A17_LOT_IDS.has(l.id));
  for (const [id, build] of BUILDERS) {
    const m = new College(b, group, terrain, id); build(m); obstacles.push(...m.posts);
    for (const [p, q, r, s, top] of m.solids) obstacles.push({ footprint: [site(p, q), site(r, q), site(r, s), site(p, s)], maxY: m.floor + top });
  }
  liftWalls(b);
  buildEastParkingLots(lots, b, pavement, terrain, near, 1700611, [], A17_MARKED);
  drawMarkedBays(A17_ROWS, world, b, pavement, terrain);

  // Trees at the colleges, and those seen from above beside the creek and the trails, clear of the courts, beds and creek
  const far = (e: number, n: number, reach: number) => A17_TREES.every(([x, z]) => { const [u, v] = site(x, z); return Math.hypot(u - e, v - n) > reach; });
  const open = (x: number, z: number) => ![[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]].some(([u, v]) => onCourt(x + u, z + v)) && Math.hypot(x - PAVILION[0], z - PAVILION[1]) > 11 && ![...SAND_COURTS.map(c => c.ring), SOCCER_FIELD].some(r => pointInRing(x, z, r));
  const creek = (world.waterways ?? []).flatMap(w => w.points.slice(1).map((q, i): [Vec2, Vec2] => [w.points[i], q])).filter(([p]) => p[0] > -700 && p[0] < 200 && p[1] > -760 && p[1] < 250);
  const wet = (e: number, n: number, reach: number) => creek.some(([p, q]) => { const u = q[0] - p[0], v = q[1] - p[1], t = Math.max(0, Math.min(1, ((e - p[0]) * u + (n - p[1]) * v) / (u * u + v * v || 1))); return Math.hypot(p[0] + t * u - e, p[1] + t * v - n) < reach; });
  const trees: SurveyedTree[] = A17_TREES.filter(([x, z]) => open(x, z)).map(([x, z, k, h]) => { const [e, n] = site(x, z); return { e, n, kind: k === 0 && h < 4 ? "young" : PLANTED[k], h, note: "college" }; });
  trees.push(...COLLEGES_SAT_TREES.filter(([e, n]) => inA17(e, n) && far(e, n, 7) && open(...toSite(e, n)) && !inBed(...toSite(e, n)) && !wet(e, n, 3)).map(([e, n, k, h]): SurveyedTree => ({ e, n, kind: SEEN[k] ?? "broad", h, note: "satellite" })));
  const more = parkTrees(world, pavement, trees.map((t): Vec2 => [t.e, t.n])); trees.push(...more.surveyed);
  const trunks: Vec2[] = []; buildSurveyedTrees(trees, b, pavement, terrain, near, lots, 170533, trunks, true);
  for (const [e, n] of [...trunks, ...more.own.map(([x, z]) => site(x, z))]) obstacles.push({ footprint: [[e - 0.18, n - 0.18], [e + 0.18, n - 0.18], [e + 0.18, n + 0.18], [e - 0.18, n + 0.18]], maxY: terrain.heightAt(e, n) + 3 });
  obstacles.push(...buildA17Grounds(b, world, pavement, terrain));
  buildA17Planting(b, world, pavement, terrain, trunks, more.own, LAMPS);
  finalizeEastBuckets(b, group, "a17", maxAnisotropy);
  const grass = buildDistrictGrass("a17-lawn-grass", -560, 20, -650, 180, 2.6, 1700533, world, near, parking, pavement, terrain, (e, n) => { const [x, z] = toSite(e, n); return !inA17(e, n) || onCourt(x, z) || inBed(x, z) || wet(e, n, 9) || pointInRing(x, z, SOCCER_FIELD) || SAND_COURTS.some(c => pointInRing(x, z, c.ring)); });
  if (grass) group.add(grass);
  return { group, handledIds: new Set(A17_BUILDINGS), handledParkingIds: A17_LOT_IDS, obstacles };
}
