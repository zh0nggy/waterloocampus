import { sharpBends } from "./bend_checks";
import type * as THREE from "three";
import type { Vec2, WorldData } from "@wc/shared";
import { clearBays } from "../client/src/a02Lots";
import { site, toSite } from "../client/src/a05Site";
import { A20_BUILDINGS, A20_PLANS, A20_WALLS, ANNEX, EAST } from "../client/src/a20Plans";
import { a20Paint, A20_LOT_IDS, A20_LOTS, A20_ROAD_LOTS, A20_ROWS, COURTS, doorLevel, doorPoint, DOORS, inA20, onCourt } from "../client/src/a20Site";
import { ISLAND, SHORES } from "../client/src/a20Shore";
import { FootprintCollider, type Obstacle } from "../client/src/collision";
import { OPENINGS } from "../client/src/landmarks/a04Walls";
import { BENCHES, LAMPS, OUTLETS, PADS, PICNIC, PITS, poles, POST_AT, RIPRAP, SIGNS, SPILLWAY, STUMPS, TABLES } from "../client/src/landmarks/a20Grounds";
import { BEDS, WILD, WILD_PLANTS } from "../client/src/landmarks/a20Planting";
import { CROWNS } from "../client/src/landmarks/eastShared";
import { MASK_ALL_PATHS, PavementIndex, pointInRing } from "../client/src/pavement";
import { easeSteps } from "../client/src/sidewalkLine";
import type { Terrain } from "../client/src/terrain";
import { ZONES } from "../client/src/zones";
import { buriedFaults, curbFaults, hangFaults, openingFaults, overRoadFaults, parts, pavedGrid, wallStepFaults, type Part } from "./part_checks";
import { pavingFaults } from "./paving_checks";
import { chipFaults, curbScraps, curbSteps, Drawn, foldFaults, notchFaults, paleStubs, pointFaults, sidewalkFaults, strayRoutes, walksOverCourts, windowFaults } from "./structure_checks";
import { crownFaults, fightFaults, jointFaults, plantFaults, seamFaults, throughWallFaults, wallFootFaults } from "./fit_checks";
import { apronFaults, kinkFaults, paintFaults, standFaults } from "./place_checks";
import { lawnFaults, thinFaults } from "./wild_checks";
import { assertAreaFaults, checkCampusWalkEnds, checkDoorThresholds, checkEvenGrid, checkMappedRoutes, checkRingRoadPaving, checkRoadObstacles, checkRouteRipple, checkVolumeBuildings, makeFurnitureClear, say } from "./area_check_helpers";

/** Places where a narrow strip or a steeper surface is meant to be. */
const MEANT: [number, number, number, string][] = [];
/** What is meant to fly. Crowns surround their trunks without touching them, and the neighbours check their own buildings. */
const FLYING = ({ name }: Part) => /foliage|wire/.test(name) || /landmarks|residence|college|village|columbia-north|opentext/.test(name) && !/columbia-lake/.test(name);
/** The east offices and the annex reach past the end of the map, where the checks don't look. The walls that carry these parts are partly out there. */
const away = (x: number, z: number, [a, b]: Vec2, [c, d]: Vec2): number => { const u = c - a, v = d - b, t = Math.max(0, Math.min(1, ((x - a) * u + (z - b) * v) / (u * u + v * v || 1))); return Math.hypot(a + t * u - x, b + t * v - z); };
const CUT = [EAST, ANNEX].map(id => A20_PLANS[id].ring);
const ON_CUT = ({ box: [a, , c, d, , f] }: Part) => { const x = (a + d) / 2, z = (c + f) / 2; return CUT.some(r => pointInRing(x, z, r) || r.some((p, i) => away(x, z, p, r[(i + 1) % r.length]) < 0.4)); };
/** Trails that end in the open on the satellite picture: the loop at its bench, the spur before the mown track, and the way to the outlet at the big pond. */
const ENDS: Vec2[] = [[-1058.3, 656.1], [-1047.3, 781], [-990.4, 757.6]];
/** The walk from the car park to the trail really makes a small double bend there. */
const BENDS: Vec2[] = [[-978.6, 844.6], [-980.5, 838.8]];
/** Soil is no paving, and roads of two tones may meet at any angle. */
const SOIL = 0x6a5746, ROADS = new Set([0x4b4f56, 0x54585f, 0x676a6f, 0x70757b]);
const NEVER = () => false;
/** North of this the map ends. */
const EDGE = 901;

type Found = { faults: [string, string][]; summary: string };
/** Every A20 fault as [kind, text]. Positions are in local metres, or in plot metres where a shared check says so. */
export const PARTS = [groundFaults, waterFaults, pavingFound, structureFaults];
function setUp(world: WorldData, terrain: Terrain, obstacles: Obstacle[]) {
  const faults: [string, string][] = [], expect = (ok: boolean, kind: string, text: string) => { if (!ok) faults.push([kind, text]); };
  const ground = (p: Vec2) => terrain.heightAt(...p), surface = (p: Vec2) => terrain.surfaceHeightAt(...p);
  const collider = new FootprintCollider(world.buildings, terrain, world.entrances), pavement = new PavementIndex(world.paths, world.parking ?? []); collider.addObstacles(obstacles);
  const paved = (p: Vec2) => pavement.inPathMask(...p, MASK_ALL_PATHS) || onCourt(...toSite(...p)) || pavement.inParking(...p);
  const nearDoor = (x: number, z: number, reach = 2.5) => DOORS.some(d => { const [a, b] = toSite(...doorPoint(d)); return Math.hypot(a - x, b - z) < reach; });
  const inBuilding = (x: number, z: number) => A20_WALLS.some(r => pointInRing(x, z, r)), ring = ZONES.get("A20")!.map(p => toSite(...p)), here = (e: number, n: number) => inA20(e, n) && n < EDGE && e > -1091.5, inside = (x: number, z: number) => here(...site(x, z)), lots = (world.parking ?? []).filter(l => A20_LOT_IDS.has(l.id));
  const pavedNear = (x: number, z: number, room: number) => pavement.inPathMask(...site(x, z), MASK_ALL_PATHS, room) || [[0, 0], [room, 0], [-room, 0], [0, room], [0, -room]].some(([u, v]) => onCourt(x + u, z + v) || pavement.inParking(...site(x + u, z + v)));
  return { faults, expect, ground, surface, collider, pavement, paved, pavedNear, nearDoor, inBuilding, ring, here, inside, lots };
}
/** Outline of something in plot metres: its middle and long side in local metres, and half its size. */
const block = ([e, n]: Vec2, [u, v]: Vec2, a: number, b: number): Vec2[] => { const l = Math.hypot(u, v), [p, q] = [u / l, v / l]; return ([[-a, -b], [a, -b], [a, b], [-a, b]] as Vec2[]).map(([s, t]): Vec2 => toSite(e + p * s - q * t, n + q * s + p * t)); };

function groundFaults(_scene: THREE.Object3D, world: WorldData, terrain: Terrain, obstacles: Obstacle[]): Found {
  const { faults, expect, ground, surface, collider, pavement, paved, pavedNear, nearDoor, inBuilding, here, inside, lots } = setUp(world, terrain, obstacles);
  // A20 lies beyond Ring Road, so it has no campus paving
  checkRingRoadPaving(world, here, COURTS.filter(c => c.color === undefined), expect, { allowCourtFootway: true, scopeRingToArea: true });
  checkRoadObstacles(world, here, surface, collider, expect, 3.4);
  checkCampusWalkEnds(world, here, paved, NEVER, collider, nearDoor, expect);
  // The ground is level with every threshold, across the door and two metres out, and nothing stands there
  checkDoorThresholds(world, DOORS.map(d => ({ ...d, face: d.at.join() })), d => ({ p: toSite(...doorPoint(d)), out: ((p, q): Vec2 => [q[0] - p[0], q[1] - p[1]])(toSite(...doorPoint(d)), toSite(...doorPoint(d, 1))), y: doorLevel(d) }), surface, paved, collider, expect);

  // Every route is open, level across and even
  const mapped = checkMappedRoutes(world, here, (e, n) => ground([e, n]), (e, n) => surface([e, n]), collider, expect, { skipGrade: () => false, maxLean: (path, _p, drive) => path.court ? 0.11 : drive ? 0.08 : 0.13, maxClimb: (_path, _p, drive) => drive ? 0.1 : 0.13 });
  checkRouteRipple(world.paths.filter(p => (p.name === "Wes Graham Way" || p.name?.startsWith("Laurel") || p.width && p.width >= 2.8 && p.kind === "footway") && !p.bridge).map(p => ({ line: p.points, half: (p.width ?? 3) / 2 - 0.3, filter: (q: Vec2) => here(...q) })), ground, expect, { maxLean: 0.09, maxWave: 0.12, faultKind: "ripple" });
  let spots = 0; const skip = (x: number, z: number) => !inside(x, z);
  COURTS.forEach(({ ring, lawns }, i) => { spots += checkEvenGrid(`court ${i}`, ring, (x, z) => pointInRing(x, z, ring) && !lawns?.some(l => pointInRing(x, z, l)) && !inBuilding(x, z), ground, expect, { maxTilt: 0.12, maxBend: 0.12, skip }); });
  for (const { id, footprint, holes = [] } of lots) spots += checkEvenGrid(`lot ${id}`, footprint.map(p => toSite(...p)), (x, z) => pointInRing(...site(x, z), footprint) && !holes.some(h => pointInRing(...site(x, z), h)), ground, expect, { maxTilt: 0.05, maxBend: 0.08, skip });

  // Furniture stands on open ground and leaves the way free
  const clear = makeFurnitureClear(world, pavement, COURTS, inBuilding, NEVER, expect, "walks"), closed = (x: number, z: number) => inBuilding(x, z) || onCourt(x, z) || pavement.inParking(...site(x, z)), line = poles(world);
  for (const [e, n] of LAMPS) clear("lamp", ...toSite(e, n), 0.15, true);
  faults.push(...standFaults([
    ...PADS.map(({ at, half, way }) => ({ name: "seat", ring: block(at, way, ...half) })), ...BENCHES.map(([e, n, u, v]) => ({ name: "bench", ring: block([e, n], [-v, u], 0.95, 0.35), on: onCourt })), ...TABLES.map(p => ({ name: "table", ring: block(p, [1, 0], 0.9, 0.9), on: onCourt })),
    ...PICNIC.map(({ at, way }) => ({ name: "picnic table", ring: block(at, way, 0.95, 0.85) })), ...PITS.map(p => ({ name: "fire pit", ring: block(p, [1, 0], 1.1, 1.1) })), ...[...STUMPS, POST_AT].map(p => ({ name: "stump", ring: block(p, [1, 0], 0.24, 0.24) })),
    ...LAMPS.map(([e, n]) => ({ name: "lamp", ring: block([e, n], [1, 0], 0.2, 0.2) })), ...SIGNS.map(({ at, face: [u, v], width }) => ({ name: "sign", ring: block(at, [-v, u], width / 2, 0.1) })), ...line.map(p => ({ name: "pole", ring: block(p, [1, 0], 0.2, 0.2) })), ...OUTLETS.map(([e, n, r]) => ({ name: "outlet", ring: block([e, n], [1, 0], r, r) })),
  ], world.paths, closed));
  expect(line.length >= 9, "poles", `only ${line.length} poles stand along Columbia Street`);
  // Every walk passes the buildings with its whole width, and no trail turns a sharp corner between its joints
  faults.push(...throughWallFaults(world.paths, inBuilding, inside, (x, z) => nearDoor(x, z, 1.4)));
  const curve = sharpBends(world, here); expect(curve.checked > 80, "bend", `only ${curve.checked} points of the bike lane were checked`); for (const { at, turn } of curve.bends) faults.push(["bend", `the painted line turns ${turn} degrees within 3 m at ${say(at)}`]);
  // Nothing grows on or over the fire pits
  for (const [e, n] of PITS) expect(!CROWNS.some(([a, c, , , r]) => Math.hypot(a - e, c - n) < r + 1), "fire pit", `a tree stands over the fire pit at ${say([e, n])}`);
  const nodes = world.paths.filter(p => !p.court).flatMap(p => [p.points[0], p.points[p.points.length - 1]]).map(p => toSite(...p)); faults.push(...kinkFaults(world.paths, inside, (x, z) => nodes.some(([a, b]) => Math.hypot(a - x, b - z) < 0.6) || nearDoor(x, z, 6) || BENDS.some(p => ((q): boolean => Math.hypot(q[0] - x, q[1] - z) < 2.5)(toSite(...p)))));
  faults.push(...wallFootFaults(terrain, A20_WALLS.flatMap(r => r.map((p, i): [Vec2, Vec2] => [p, r[(i + 1) % r.length]])).filter(([p, q]) => Math.hypot(p[0] - q[0], p[1] - q[1]) > 0.8), (x, z) => paved(site(x, z)), inBuilding, inside));

  // Plants leave ways and doors free. Tall grass fills the wild ground on the satellite picture and stops there
  const plants = WILD_PLANTS.map(([e, n, r, h]): [number, number, number, number] => [...toSite(e, n), r, h]), wild = Object.values(WILD).map(r => r.map(p => toSite(...p))), water = (world.water ?? []).filter(w => SHORES[w.id]);
  faults.push(...plantFaults(plants, pavedNear, (x, z) => inBuilding(x, z) || nearDoor(x, z, 1)), ...lawnFaults(plants, wild, BEDS.map(([p, q]): [Vec2, Vec2] => [toSite(...p), toSite(...q)])));
  const wet = (e: number, n: number) => water.some(w => pointInRing(e, n, w.footprint) && !(w.holes ?? []).some(h => pointInRing(e, n, h))), around = (x: number, z: number, r: number) => Array.from({ length: 9 }, (_, k): Vec2 => k ? [x + r * Math.cos(k * Math.PI / 4), z + r * Math.sin(k * Math.PI / 4)] : [x, z]);
  const stones = [...PADS.map(p => p.at), ...OUTLETS.map(([e, n]): Vec2 => [e, n]), ...line].map(p => toSite(...p));
  const grown = thinFaults([...plants, ...CROWNS.map(([e, n]): [number, number, number, number] => [...toSite(e, n), 1, 1])], wild, (x, z) => { const [e, n] = site(x, z); return e < -1089 || e > -857 && n > 640 || n > 899 || pavedNear(x, z, 2) || around(x, z, 2.2).some(p => wet(...site(...p)) || inBuilding(...p)) || stones.some(([a, b]) => Math.hypot(a - x, b - z) < 3.4) || [...RIPRAP, SPILLWAY].some(([p, q, half]) => away(x, z, toSite(...p), toSite(...q)) < half + 2.4) || line.length > 1 && n < line[0][1] + (e - line[0][0]) * 0.46 + 3.4; }, 4.2);
  // Something grows on every bank, as the satellite picture shows. Only the open ground by the first fire pit goes down to the water
  const near = [...plants.map(([x, z]): Vec2 => [x, z]), ...CROWNS.map(([e, n]): Vec2 => toSite(e, n))].filter(([x, z]) => inside(x, z)), rings = water.flatMap(w => [w.footprint, ...(w.holes ?? [])]); let banks = 0;
  for (const ring of rings) ring.forEach((p, i) => {
    const q = ring[(i + 1) % ring.length], l = Math.hypot(q[0] - p[0], q[1] - p[1]); if (l < 0.5) return;
    for (let s = Math.min(2, l / 2); s < l; s += 4) for (const k of [2, -2]) {
      const e = p[0] + (q[0] - p[0]) / l * s - (q[1] - p[1]) / l * k, n = p[1] + (q[1] - p[1]) / l * s + (q[0] - p[0]) / l * k, [x, z] = toSite(e, n);
      if (!inside(x, z) || e < -1090.5 || wet(e, n) || Math.hypot(e + 857, n - 366) < 14 || pavedNear(x, z, 1.8) || [...RIPRAP, SPILLWAY].some(([a, b, half]) => away(x, z, toSite(...a), toSite(...b)) < half + 2.4) || stones.some(([a, b]) => Math.hypot(a - x, b - z) < 3.4)) continue;
      banks++; expect(near.some(([a, b]) => Math.hypot(a - x, b - z) < 4.4), "banks", `the bank is bare at ${say([x, z])}`);
    }
  });
  expect(banks > 300, "banks", `only ${banks} places on the banks were checked`);
  faults.push(...grown.faults); expect(grown.checked > 6000, "tall grass", `only ${grown.checked} spots of wild ground were checked`);

  // The car park shows its marked bays on even ground
  const marked = clearBays(A20_ROWS, pavement, world.buildings);
  expect(marked.length >= 20, "bays", `the car park has only ${marked.length} marked bays`);
  for (const b of marked) expect(b.corners.every(p => pavement.inParking(...p)), "bays", `a bay leaves the asphalt at ${say(b.centre)}`);
  return { faults, summary: `${DOORS.length} doors, ${mapped} route points, ${spots} court and lot spots, ${marked.length} bays and ${plants.length} plants` };
}

/** The lake and the ponds are level, lie below their banks everywhere, and no trail runs into them. */
function waterFaults(scene: THREE.Object3D, world: WorldData, terrain: Terrain, obstacles: Obstacle[]): Found {
  const { faults, expect, ground, pavement, here } = setUp(world, terrain, obstacles); let checked = 0;
  const bodies = (world.water ?? []).filter(w => SHORES[w.id]); expect(bodies.length === Object.keys(SHORES).length, "water", "a pond or the lake is missing");
  scene.updateMatrixWorld(true);
  const wet = (w: typeof bodies[number], e: number, n: number) => pointInRing(e, n, w.footprint) && !(w.holes ?? []).some(h => pointInRing(e, n, h));
  for (const w of bodies) {
    const level = w.level! + 0.06, [a, b, c, d] = [Math.min(...w.footprint.map(p => p[0])), Math.min(...w.footprint.map(p => p[1])), Math.max(...w.footprint.map(p => p[0])), Math.max(...w.footprint.map(p => p[1]))];
    for (let e = Math.ceil(a) - 6; e < c + 6; e += 1.5) for (let n = Math.ceil(b) - 6; n < d + 6; n += 1.5) {
      if (!here(e, n)) continue; checked++; const y = ground([e, n]), around = (r: number) => Array.from({ length: 8 }, (_, k): Vec2 => [e + r * Math.cos(k * Math.PI / 4), n + r * Math.sin(k * Math.PI / 4)]), ring = around(2.4);
      if (wet(w, e, n) && ring.every(p => wet(w, ...p))) { expect(y < level - 0.1, "water", `the ground breaks through ${w.id} at ${say([e, n])}, ${(y - level).toFixed(2)} m`); expect(!pavement.inPathMask(e, n, MASK_ALL_PATHS), "water", `a path runs into ${w.id} at ${say([e, n])}`); }
      // The ground beside the water stands higher, unless it already falls to a lower pond within one cell of the ground (3 m)
      if (!wet(w, e, n) && ring.some(p => wet(w, ...p)) && !around(1).some(p => wet(w, ...p)) && !bodies.some(o => o !== w && [[e, n] as Vec2, ...ring, ...around(3.2)].some(p => wet(o, ...p)))) expect(y > level - 0.06, "water", `the bank of ${w.id} lies under water at ${say([e, n])}, ${(y - level).toFixed(2)} m`);
    }
  }
  expect(ISLAND.length > 10, "water", "the island of Columbia Lake is missing");
  return { faults, summary: `${checked} spots of water and bank` };
}

function pavingFound(scene: THREE.Object3D, world: WorldData, terrain: Terrain, obstacles: Obstacle[]): Found {
  const { faults, collider, pavement, nearDoor, inBuilding, ring, inside } = setUp(world, terrain, obstacles), layers = scene.userData.paving ?? [];
  faults.push(...pavingFaults(layers, terrain, { ring, stairs: [], walls: [], paths: world.paths, parking: world.parking ?? [], closed: (x, z) => !inside(x, z) || ENDS.some(p => ((q): boolean => Math.hypot(q[0] - x, q[1] - z) < 2)(toSite(...p))) || inBuilding(x, z) || collider.buildingAt(...site(x, z)) !== null || nearDoor(x, z), allow: MEANT }));
  faults.push(...walksOverCourts(layers, world.paths, inside, 1));
  easeSteps(world.paths).forEach((p, i) => { if (p !== world.paths[i] && p.points.some(q => inA20(...q))) faults.push(["step", `a ${p.kind} steps sideways near ${say(p.points[0])}`]); });
  faults.push(...sidewalkFaults(layers, world.paths, inside).faults, ...strayRoutes(layers, world.paths, inside, p => collider.buildingAt(...p) !== null || pavement.inParking(...p)), ...paleStubs(layers, world.paths, inside).faults, ...curbScraps(layers, inside), ...foldFaults(layers, inside),
    ...notchFaults(layers, inside), ...pointFaults(layers, inside, []), ...chipFaults(layers, inside), ...curbSteps(layers, inside, 1.6), ...apronFaults(layers, world.paths, inside), ...seamFaults(layers, inside), ...jointFaults(layers, inside, [SOIL], ROADS));
  const paint = paintFaults(layers, a20Paint(), inside); faults.push(...paint.faults);
  return { faults, summary: `the paving with ${paint.checked} painted lines` };
}

function structureFaults(scene: THREE.Object3D, world: WorldData, terrain: Terrain, obstacles: Obstacle[]): Found {
  const { faults, expect, ground, collider, ring, inside } = setUp(world, terrain, obstacles);
  const drawn = new Drawn(scene, ring, 10), all = parts(drawn, inside), grid = pavedGrid(scene.userData.paving ?? [], ring, (world.parking ?? []).map(l => l.footprint.map(p => toSite(...p))), []);
  // Nothing hangs in the air or stands in a lane, every door leads onto paving that reaches a street, and no wall beside one is open
  faults.push(...hangFaults(drawn, all, terrain, p => FLYING(p) || ON_CUT(p)), ...overRoadFaults(all, terrain, grid.lane, NEVER), ...openingFaults(OPENINGS.filter(o => inside(...toSite(...o.at))), drawn, terrain, { inside, ...grid, raised: NEVER }));
  faults.push(...buriedFaults(drawn, all, terrain), ...wallStepFaults(drawn, inside, []), ...curbFaults(drawn, A20_WALLS));
  faults.push(...crownFaults(drawn, CROWNS.filter(([e, n]) => inA20(e, n)), inside), ...fightFaults(world, terrain, drawn, OPENINGS, inside).faults, ...windowFaults(drawn, terrain, inside));
  const built = scene.getObjectByName("columbia-lake-landmarks");
  if (!built) { expect(false, "building", "the A20 buildings are missing"); return { faults, summary: "ground only" }; }
  scene.updateMatrixWorld(true);
  const roofs = checkVolumeBuildings(built, world, A20_PLANS, collider, ground, expect);
  expect(A20_LOTS.every(l => A20_ROAD_LOTS.has(l.id) || (world.parking ?? []).some(p => p.id === l.id)), "lots", "the car park of the offices is missing");
  return { faults, summary: `${CROWNS.filter(([e, n]) => inA20(e, n)).length} crowns, ${roofs} roofs and ${A20_BUILDINGS.size} buildings` };
}

export function checkColumbiaLake(scene: THREE.Object3D, world: WorldData, terrain: Terrain, obstacles: Obstacle[]): void {
  const found = PARTS.map(part => part(scene, world, terrain, obstacles));
  assertAreaFaults("A20", { faults: found.flatMap(f => f.faults), summary: found.map(f => f.summary).join(", ") });
}
