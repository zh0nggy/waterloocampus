import type * as THREE from "three";
import type { Vec2, WorldData } from "@wc/shared";
import { clearBays } from "../client/src/a02Lots";
import { site, toSite } from "../client/src/a05Site";
import { A22_BUILDINGS, A22_PLANS, A22_WALLS, COURT_LEVEL, INNO_X, OPTOMETRY, SCHOOL_COURT, VALLEY } from "../client/src/a22Plans";
import { a22Flights, A22_LOT_IDS, a22Paint, A22_ROAD_LOTS, A22_ROWS, BOXES, COURTS, doorPoint, DOORS, HATCHES, inA22, INNO_ISLANDS, INNO_STRIP, LOOP_ISLAND, LOOP_RING, onCourt, onLot, OWN, RACKS, rackRing, ROUND_BEDS, WALLS, YARDS } from "../client/src/a22Site";
import { FootprintCollider, type Obstacle } from "../client/src/collision";
import { distToRing } from "../client/src/geom2d";
import { OPENINGS } from "../client/src/landmarks/a04Walls";
import { BENCHES, BLOCKS, DISC, GAZEBOS, HYDRANTS, LAMPS, RAILS, TOTEM } from "../client/src/landmarks/a22Grounds";
import { MEADOW_PLANTS, SHRUB_BEDS, WILD } from "../client/src/landmarks/a22Planting";
import { CROWNS } from "../client/src/landmarks/eastShared";
import { MASK_ALL_PATHS, PavementIndex, pointInRing } from "../client/src/pavement";
import { easeSteps } from "../client/src/sidewalkLine";
import type { Terrain } from "../client/src/terrain";
import {
  assertAreaFaults, checkCampusStairs, checkCampusWalkEnds, checkDoorThresholds, checkEvenGrid, checkMappedRoutes, checkRingRoadPaving, checkRoadObstacles, checkRouteRipple,
  checkVolumeBuildings, findAreaFlights, inFlights, makeFurnitureClear, sayPlot as say,
} from "./area_check_helpers";
import { crossedFaults, crownFaults, fightFaults, jointFaults, landingFaults, plantFaults, seamFaults, throughWallFaults, toothFaults, wallFootFaults } from "./fit_checks";
import { buriedFaults, curbFaults, hangFaults, openingFaults, overRoadFaults, parts, pavedGrid, wallStepFaults, type Part } from "./part_checks";
import { pavingFaults } from "./paving_checks";
import { sharpBends } from "./bend_checks";
import { apronFaults, kinkFaults, lineTurnFaults, railEndFaults, stairHeadFaults, paintFaults, standFaults } from "./place_checks";
import { chipFaults, curbScraps, curbSteps, Drawn, foldFaults, notchFaults, paleStubs, pointFaults, sidewalkFaults, strayRoutes, walksOverCourts, windowFaults } from "./structure_checks";
import { lawnFaults } from "./wild_checks";

/** Places where a narrow strip or a steeper surface is meant to be. */
/** Doors without a walk on the satellite picture: the south one on its slab in the lawn, and the one on the closed terrace. */
const NO_WALK: Vec2[] = [[118.9, -488.5], [154, -570.4]];
const MEANT: [number, number, number, string][] = [[257, -806, 2, "the gravel way ends at the wall of the dam"]];
const POINTS: [number, number, number][] = [];
/** Corners where one volume really stands in front of the next. */
const OFFSETS: [number, number, number][] = [];
/** Square corners of the walk over the island of the loop. */
const SQUARE: Vec2[] = [[192.4, -505.7], [192.4, -494.1]];
const SOIL = 0x6a5746, ROADS = new Set([0x4b4f56, 0x54585f, 0x676a6f, 0x70757b]);
/** What is meant to fly: crowns surround their trunks without touching them, and the neighbours check their own buildings. */
// The arms over the railway hang on masts that stand just past the border
const FLYING = ({ name, box }: Part) => /foliage|wire/.test(name) || /landmarks|columbia/.test(name) && !/optometry/.test(name) || !name && box[0] > 318 && box[4] - box[1] < 1;

type Found = { faults: [string, string][]; summary: string };
/** Every A22 fault as [kind, text], first of the ground, then of the paving and of everything drawn on it. Positions are in plot metres. */
export const PARTS = [groundFaults, pavingFound, structureFaults];
function setUp(world: WorldData, terrain: Terrain, obstacles: Obstacle[]) {
  const faults: [string, string][] = [], expect = (ok: boolean, kind: string, text: string) => { if (!ok) faults.push([kind, text]); };
  const ground = (p: Vec2) => terrain.heightAt(...p), surface = (p: Vec2) => terrain.surfaceHeightAt(...p, terrain.heightAt(...p) + 0.3);
  const collider = new FootprintCollider(world.buildings, terrain, world.entrances), pavement = new PavementIndex(world.paths, world.parking ?? []);
  collider.addObstacles(obstacles);
  const paved = (p: Vec2) => pavement.inPathMask(...p, MASK_ALL_PATHS) || onCourt(...toSite(...p)) || pavement.inParking(...p);
  const nearDoor = (x: number, z: number, reach = 2.5) => DOORS.some(d => { const [a, b] = doorPoint(d); return Math.hypot(a - x, b - z) < reach; }), inBuilding = (x: number, z: number) => A22_WALLS.some(r => pointInRing(x, z, r));
  const { own } = findAreaFlights(terrain, a22Flights, "A22"), onStairs = (p: Vec2, reach = 1) => inFlights(own, p, reach);
  const inside = (x: number, z: number) => pointInRing(x, z, OWN), lots = (world.parking ?? []).filter(l => A22_LOT_IDS.has(l.id));
  const pavedNear = (x: number, z: number, room: number) => pavement.inPathMask(...site(x, z), MASK_ALL_PATHS, room) || [[0, 0], [room, 0], [-room, 0], [0, room], [0, -room]].some(([u, v]) => onCourt(x + u, z + v) || pavement.inParking(...site(x + u, z + v)));
  return { faults, expect, ground, surface, collider, pavement, paved, pavedNear, nearDoor, own, onStairs, inBuilding, inside, lots };
}
const circle = ([x, z]: Vec2, r: number): Vec2[] => Array.from({ length: 24 }, (_, k): Vec2 => [x + r * Math.cos(k * Math.PI / 12), z + r * Math.sin(k * Math.PI / 12)]);
const BEDS = [...SHRUB_BEDS, ...INNO_ISLANDS, INNO_STRIP, LOOP_ISLAND, ...ROUND_BEDS.map(([x, z, r]) => circle([x, z], r + 0.4))];
/** Ground cover with junipers and large stones round the west end of innoTECH. */
const WEST_BED: Vec2[] = [[INNO_X - 53, -844], [INNO_X - 36, -844], [INNO_X - 36, -802], [INNO_X - 13, -802], [INNO_X - 13, -789], [INNO_X - 40, -789], [INNO_X - 53, -802]];
const block = ([x, z]: Vec2, a: number, b: number, [u, v]: Vec2 = [1, 0]): Vec2[] => { const l = Math.hypot(u, v), [p, q] = [u / l, v / l]; return ([[-a, -b], [a, -b], [a, b], [-a, b]] as Vec2[]).map(([s, t]): Vec2 => [x + p * s - q * t, z + q * s + p * t]); };

function groundFaults(_scene: THREE.Object3D, world: WorldData, terrain: Terrain, obstacles: Obstacle[]): Found {
  const { faults, expect, ground, surface, collider, pavement, paved, pavedNear, nearDoor, own, onStairs, inBuilding, inside, lots } = setUp(world, terrain, obstacles);
  // A22 lies beyond Ring Road, so it has no campus paving
  checkRingRoadPaving(world, inA22, COURTS.filter(c => c.color === undefined), expect, { allowCourtFootway: true, scopeRingToArea: true });
  checkRoadObstacles(world, inA22, surface, collider, expect, 2.4);
  checkCampusWalkEnds(world, inA22, paved, onStairs, collider, nearDoor, expect);
  // The ground is level with every threshold, across the door and in front of it, and nothing stands there
  checkDoorThresholds(world, DOORS.map(d => ({ ...d, face: d.at.join() })), d => { const p = doorPoint(d), q = doorPoint(d, 1); return { p, out: [q[0] - p[0], q[1] - p[1]] as Vec2, y: d.y }; }, surface, paved, collider, expect);
  checkCampusStairs(own, surface, ground, collider, expect, { checkGround: () => false });
  faults.push(...landingFaults(a22Flights.map(f => ({ ...f, run: f.run ?? 0 })), terrain, (x, z) => paved(site(x, z)), (x, z) => inBuilding(x, z) || onStairs(site(x, z), 0.05), inside));
  // A walk arrives flush at the head of its stair, and no railing runs past the next one
  faults.push(...stairHeadFaults(a22Flights.map(f => ({ ...f, landing: f.landing ?? 0 })), (x, z) => surface(site(x, z)), world.paths.filter(p => p.width && !p.court).flatMap(p => [p.points[0], p.points[p.points.length - 1]].map(q => ({ end: toSite(...q), width: p.width! })))), ...railEndFaults(RAILS));

  // Every route is open, level across and even, first of all the streets
  const mapped = checkMappedRoutes(world, inA22, (e, n) => ground([e, n]), (e, n) => surface([e, n]), collider, expect, { skipGrade: (_path, p) => onStairs(p, 2.2), maxLean: (path, _p, drive) => path.court ? 0.11 : drive ? 0.08 : 0.13, maxClimb: (_path, _p, drive) => drive ? 0.1 : 0.145 });
  checkRouteRipple(world.paths.filter(p => p.kind === "road" && /Hagey|Frank Tompa/.test(p.name ?? "")).map(p => ({ line: p.points, half: (p.width ?? 8) / 2 - 0.6, filter: (q: Vec2) => inA22(...q) })), ground, expect, { maxLean: 0.05, maxWave: 0.1, faultKind: "ripple" });
  // Courts and lots have no hollows, ridges or steep places
  let spots = 0; const skip = (x: number, z: number) => !inA22(...site(x, z)) || onStairs(site(x, z), 1.6);
  COURTS.forEach(({ ring, lawns }, i) => { spots += checkEvenGrid(`court ${i}`, ring, (x, z) => pointInRing(x, z, ring) && !lawns?.some(l => pointInRing(x, z, l)) && !inBuilding(x, z), ground, expect, { maxTilt: 0.14, maxBend: 0.12, skip }); });
  for (const { id, footprint } of lots) spots += checkEvenGrid(`lot ${id}`, footprint.map(p => toSite(...p)), onLot, ground, expect, { maxTilt: 0.075, maxBend: 0.12, skip: (x, z) => skip(x, z) || inBuilding(x, z) });

  // Furniture leaves the way free and stands on level ground
  const clear = makeFurnitureClear(world, pavement, COURTS, inBuilding, onStairs, expect, "walks"), bays = clearBays(A22_ROWS, pavement, world.buildings);
  for (const [x, z] of LAMPS) if (!onLot(x, z)) clear("lamp", x, z, 0.15, true); else expect(bays.some(b => Math.min(...b.corners.map(p => { const q = toSite(...p); return Math.hypot(q[0] - x, q[1] - z); })) < 1.6), "furniture", `the lamp at ${x},${z} stands in an aisle`);
  for (const [x, z] of BENCHES) clear("seat", x, z, 0.8, true); for (const [[x, z]] of RACKS) clear("rack", x, z, 0.5, true);
  const closed = (x: number, z: number) => inBuilding(x, z) || onCourt(x, z) || pavement.inParking(...site(x, z));
  faults.push(...standFaults([
    ...BENCHES.map(([x, z, u, v]) => ({ name: "bench", ring: block([x, z], 0.35, 0.85, [u, v]), on: onCourt })), ...HYDRANTS.map(p => ({ name: "hydrant", ring: block(p, 0.2, 0.2) })), ...BLOCKS.map(p => ({ name: "stone", ring: block(p, 0.62, 0.36) })),
    ...[...BOXES, ...HATCHES].map(([x, z, w, d]) => ({ name: "box", ring: block([x, z], w, d) })), { name: "board", ring: block(TOTEM, 0.16, 0.6), on: onCourt }, { name: "disc", ring: block(DISC, 1, 1) }, ...GAZEBOS.map(([x, z, h]) => ({ name: "roof", ring: block([x, z], h, h), on: onCourt })), ...RACKS.map(r => ({ name: "rack", ring: rackRing(r), on: onCourt })),
  ], world.paths, closed));
  // Every walk passes the buildings with its whole width and without a step
  faults.push(...throughWallFaults(world.paths, inBuilding, inside, (x, z) => nearDoor(x, z, 1.4)));
  const nodes = world.paths.filter(p => !p.court).flatMap(p => [p.points[0], p.points[p.points.length - 1]]).map(p => toSite(...p)); faults.push(...lineTurnFaults(world.paths, inside), ...sharpBends(world, inA22).bends.map(({ at, turn }): Fault => ["bend", `the line of a bike lane turns ${turn} degrees within 3 m at ${toSite(...at).map(v => v.toFixed(1))}`])); faults.push(...kinkFaults(world.paths, inside, (x, z) => nodes.some(([a, b]) => Math.hypot(a - x, b - z) < 0.6) || nearDoor(x, z, 6)));
  faults.push(...wallFootFaults(terrain, A22_WALLS.flatMap(r => r.map((p, i): [Vec2, Vec2] => [p, r[(i + 1) % r.length]])).filter(([p, q]) => Math.hypot(p[0] - q[0], p[1] - q[1]) > 0.8), (x, z) => paved(site(x, z)), inBuilding, (x, z) => inside(x, z) && !onStairs(site(x, z), 0.8)));
  faults.push(...toothFaults(terrain, A22_WALLS, (x, z) => paved(site(x, z)) || inBuilding(x, z) || onStairs(site(x, z), 0.3) || WALLS.some(line => distToRing(x, z, line) < 0.8), inside));
  // No ground covers the floor of the sunken court
  { const [a, b, c, d] = SCHOOL_COURT; for (let x = a + 0.1; x < c; x += 0.4) for (let z = b + 0.1; z < d; z += 0.4) if (x > 109.4 || z > b + 1.4) expect(terrain.heightAt(...site(x, z)) + terrain.parkingLift < VALLEY + COURT_LEVEL, "court", `the ground covers the floor of the sunken court at ${say(site(x, z))}`); }
  // The drop-off loop is open all the way round, over the crossing and into the lane
  { const way = LOOP_RING.map(([x, z]): Vec2 => [x + (175 - x) * 0.14, z + (-496.8 - z) * 0.16]); way.forEach((p, i) => { const q = way[(i + 1) % way.length], n = Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1])); for (let k = 0; k < n; k++) { const c = site(p[0] + (q[0] - p[0]) * k / n, p[1] + (q[1] - p[1]) * k / n); expect(!collider.hit(...c, 0.5, surface(c)), "loop", `the loop is blocked at ${say(c)}`); } }); }
  // Nobody falls from the upper walk: walls with rails close the edge above the strip and the court
  for (const [p, q] of WALLS.slice(0, 4).filter(([a]) => a[1] < -510)) { const n = Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / 0.8); for (let k = 1; k < n; k++) { const at = (by: number): Vec2 => { const l = Math.hypot(q[0] - p[0], q[1] - p[1]); return [p[0] + (q[0] - p[0]) * k / n + (q[1] - p[1]) / l * by, p[1] + (q[1] - p[1]) * k / n - (q[0] - p[0]) / l * by]; }; const up = Math.max(surface(site(...at(0.8))), surface(site(...at(-0.8)))); expect(collider.hit(...site(...at(0)), 0.4, up), "rail", `the edge is open at ${at(0).map(v => v.toFixed(1))}`); } }

  // Plants leave ways and doors free, and stand only in the outlines from the satellite picture
  faults.push(...plantFaults(MEADOW_PLANTS, (x, z, room) => pavedNear(x, z, Math.max(0, room - 0.35)), (x, z) => inBuilding(x, z) || nearDoor(x, z, 1) || onStairs(site(x, z), 0.2)));
  const water = (world.water ?? []).map(w => w.footprint.map(p => toSite(...p))); for (const [x, z] of MEADOW_PLANTS) expect(!water.some(r => pointInRing(x, z, r)), "plant", `a plant stands in the pond at ${x.toFixed(1)},${z.toFixed(1)}`);
  expect(MEADOW_PLANTS.length > 2500, "plant", `only ${MEADOW_PLANTS.length} plants grow here`);
  faults.push(...lawnFaults(MEADOW_PLANTS, [...Object.values(WILD).map(w => w.ring), ...BEDS, WEST_BED], []));

  // Every car park shows its marked bays on even ground, joined into rows
  const asked = A22_ROWS.reduce((n, r) => n + r.bays, 0);
  expect(bays.length > asked * 0.93, "bays", `only ${bays.length} of ${asked} bays are drawn`);
  for (const { id, footprint } of lots) { if (A22_ROAD_LOTS.has(id)) continue; const area = Math.abs(footprint.reduce((sum, p, i) => { const q = footprint[(i + 1) % footprint.length]; return sum + p[0] * q[1] - q[0] * p[1]; }, 0)) / 2, count = bays.filter(b => pointInRing(...b.centre, footprint)).length; expect(count >= area / 60, "bays", `${id} has only ${count} marked bays on ${area.toFixed(0)} m²`); }
  for (const b of bays) expect(b.corners.every(p => pavement.inParking(...p)), "bays", `a bay leaves the asphalt at ${say(b.centre)}`);
  return { faults, summary: `${DOORS.length} doors, ${own.length} stairs, ${mapped} route points, ${spots} court and lot spots, ${bays.length} of ${asked} bays and ${MEADOW_PLANTS.length} plants` };
}

/** What the satellite picture shows at places along both streets: medians and verges, their openings and round corners, and the pavings beside them. */
const SEEN: Record<"lawn" | "street" | "walk", [string, Vec2[]]> = {
  lawn: ["grass", [[120, -455.2], [260, -453.6], [14.3, -482], [16.9, -830], [2.9, -690], [2.6, -640], [130, -467.2], [240, -465.8], [4.2, -875], [29.3, -875], [160, -500], [160, -493.6], [202, -497]]],
  street: ["asphalt", [[219, -454.8], [34, -454.8], [14.3, -470], [15, -609], [28, -470.4], [5.8, -880], [28, -880], [105, -463]]],
  walk: ["paving", [[31, -474], [-2, -480], [39, -780.4], [300, -452.5], [112, -487.5], [140, -844.5]]],
};
function seenFaults(layers: { layer: string; color?: unknown; rings: Vec2[][] }[]): Fault[] {
  const surfaces = layers.filter(l => l.layer === "surface" && l.color !== SOIL);
  return (Object.keys(SEEN) as (keyof typeof SEEN)[]).flatMap(kind => SEEN[kind][1].flatMap((q): Fault[] => {
    const p = site(...q), on = surfaces.find(l => pointInRing(...p, l.rings[0]) && !l.rings.slice(1).some(hole => pointInRing(...p, hole))), found = !on ? "lawn" : ROADS.has(on.color as number) ? "street" : "walk";
    return found === kind ? [] : [["seen", `${SEEN[found][0]} lies at ${say(p)}, where the satellite picture shows ${SEEN[kind][0]}`]];
  }));
}

function pavingFound(scene: THREE.Object3D, world: WorldData, terrain: Terrain, obstacles: Obstacle[]): Found {
  const { faults, collider, pavement, nearDoor, onStairs, inBuilding, inside } = setUp(world, terrain, obstacles), layers = scene.userData.paving ?? [];
  // One paving wins wherever ways meet, every way joins the next with its whole width, and the ground shows in none of them
  faults.push(...pavingFaults(layers, terrain, { ring: OWN, stairs: a22Flights, walls: WALLS, paths: world.paths, parking: world.parking ?? [], closed: (x, z) => inBuilding(x, z) || collider.buildingAt(...site(x, z)) !== null || nearDoor(x, z), allow: MEANT }));
  faults.push(...crossedFaults(COURTS.flatMap(({ ring, lawns = [] }, i) => [ring, ...lawns].map((r, k): [string, Vec2[]] => [k ? `lawn ${k} in court ${i}` : `court ${i}`, r]))), ...seenFaults(layers), ...walksOverCourts(layers, world.paths, inside, 1));
  easeSteps(world.paths).forEach((p, i) => { if (p !== world.paths[i] && p.points.some(q => inA22(...q))) faults.push(["step", `a ${p.kind} steps sideways near ${say(p.points[0])}`]); });
  const plain = (x: number, z: number) => inside(x, z) && !SQUARE.some(([a, b]) => Math.hypot(a - x, b - z) < 1.5);
  // Every walk is drawn at its whole width, the kerbs are whole, and no scrap, wedge or point of paving is left over
  faults.push(...sidewalkFaults(layers, world.paths, inside).faults, ...strayRoutes(layers, world.paths, inside, p => onStairs(p, 0.6) || collider.buildingAt(...p) !== null || pavement.inParking(...p)), ...paleStubs(layers, world.paths, inside).faults, ...curbScraps(layers, inside), ...foldFaults(layers, inside), ...notchFaults(layers, inside), ...pointFaults(layers, inside, POINTS), ...chipFaults(layers, inside), ...curbSteps(layers, inside, 1.6), ...apronFaults(layers, world.paths, inside), ...seamFaults(layers, plain), ...jointFaults(layers, plain, [SOIL], ROADS));
  const paint = paintFaults(layers, a22Paint(), inside); faults.push(...paint.faults);
  return { faults, summary: `the paving with ${paint.checked} painted lines` };
}

function structureFaults(scene: THREE.Object3D, world: WorldData, terrain: Terrain, obstacles: Obstacle[]): Found {
  const { faults, expect, ground, collider, onStairs, inside } = setUp(world, terrain, obstacles);
  // Nothing hangs in the air or stands in a lane, every door leads onto paving that reaches a street, and no wall beside one is open
  const drawn = new Drawn(scene, OWN, 10), all = parts(drawn, inside), grid = pavedGrid(scene.userData.paving ?? [], OWN, (world.parking ?? []).map(l => l.footprint.map(p => toSite(...p))), a22Flights);
  // The fenced yards of the childcare centre are closed.
  faults.push(...hangFaults(drawn, all, terrain, FLYING), ...overRoadFaults(all, terrain, grid.lane, () => false), ...openingFaults(OPENINGS.filter(o => inside(...toSite(...o.at))), drawn, terrain, { inside, ...grid, linked: (x: number, z: number) => YARDS.some(r => pointInRing(x, z, r)) || NO_WALK.some(([u, v]) => Math.hypot(x - u, z - v) < 2.5) || grid.linked(x, z), raised: (x, z) => onStairs(site(x, z), 0.5) }));
  faults.push(...buriedFaults(drawn, all, terrain), ...wallStepFaults(drawn, inside, OFFSETS), ...curbFaults(drawn, A22_WALLS));
  // No crown reaches into a wall, one wall shows on each side of a house, and no window hangs beside its wall
  faults.push(...crownFaults(drawn, CROWNS.filter(([e, n]) => inA22(e, n)), inside), ...fightFaults(world, terrain, drawn, OPENINGS, inside).faults, ...windowFaults(drawn, terrain, inside));
  // Each building stands once, is solid but for the sunken court, and is closed on top at the height of its volumes
  const built = scene.getObjectByName("optometry-landmarks"); if (!built) { expect(false, "building", "the A22 buildings are missing"); return { faults, summary: "ground only" }; }
  scene.updateMatrixWorld(true);
  const roofs = checkVolumeBuildings(built, world, A22_PLANS, collider, ground, expect, { skipVolume: (id, _x, _z, to) => id === OPTOMETRY && to === COURT_LEVEL });
  return { faults, summary: `${CROWNS.filter(([e, n]) => inA22(e, n)).length} crowns, ${roofs} roofs and ${A22_BUILDINGS.size} buildings` };
}

export function checkOptometry(scene: THREE.Object3D, world: WorldData, terrain: Terrain, obstacles: Obstacle[]): void {
  const found = PARTS.map(part => part(scene, world, terrain, obstacles));
  assertAreaFaults("A22", { faults: found.flatMap(f => f.faults), summary: found.map(f => f.summary).join(", ") });
}
