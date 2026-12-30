import type * as THREE from "three";
import type { Vec2, WorldData } from "@wc/shared";
import { clearBays } from "../client/src/a02Lots";
import { site, toSite } from "../client/src/a05Site";
import { A19_BUILDINGS, A19_PLANS, A19_WALLS, at, BRIDGE_GATE, bridgeAt, DATUM, OVER_ARCH, REV_BRIDGE, ringAt, SHED } from "../client/src/a19Plans";
import { a19Flights, a19Paint, A19_CIRCLES, A19_LOT_IDS, A19_ROAD_LOTS, A19_ROWS, BOARDS, COURTS, COURT_SHIFTS, doorPoint, DOORS, FIELD_RING, inA19, onCourt, PLAY, RACKS, rackRing, TRAIL, WELL_WALLS, YARDS } from "../client/src/a19Site";
import { inA18 } from "../client/src/a18Site";
import { FootprintCollider, type Obstacle } from "../client/src/collision";
import { OPENINGS } from "../client/src/landmarks/a04Walls";
import { BENCHES, LAMPS, TABLES } from "../client/src/landmarks/a19Grounds";
import { BEDS, HEDGES, MEADOW_PLANTS, WILD } from "../client/src/landmarks/a19Planting";
import { lawnFaults, thinFaults } from "./wild_checks";
import { TRANSFORMERS } from "../client/src/landmarks/a19Rev";
import { CARTS, DUMPSTERS, FLOODS, HOOPS, HYDRANTS } from "../client/src/landmarks/a19Yards";
import { CROWNS } from "../client/src/landmarks/eastShared";
import { MASK_ALL_PATHS, PavementIndex, pointInRing } from "../client/src/pavement";
import { easeSteps } from "../client/src/sidewalkLine";
import type { Terrain } from "../client/src/terrain";
import { ZONES } from "../client/src/zones";
import { buriedFaults, curbFaults, hangFaults, openingFaults, overRoadFaults, parts, pavedGrid, wallStepFaults, type Part } from "./part_checks";
import { pavingFaults } from "./paving_checks";
import { chipFaults, curbScraps, curbSteps, Drawn, foldFaults, notchFaults, paleStubs, pointFaults, sidewalkFaults, strayRoutes, walksOverCourts, windowFaults } from "./structure_checks";
import { crownFaults, fightFaults, landingFaults, plantFaults, seamFaults, throughWallFaults, wallFootFaults } from "./fit_checks";
import { apronFaults, driveEndFaults, kinkFaults, paintFaults, standFaults, surfaceFaults } from "./place_checks";
import {
  assertAreaFaults, checkCampusStairs, checkCampusWalkEnds, checkDoorThresholds, checkEvenGrid, checkMappedRoutes,
  checkRingRoadPaving, checkRoadObstacles, checkRouteRipple, checkVolumeBuildings, findAreaFlights, inFlights,
  makeFurnitureClear, sayPlot as say,
} from "./area_check_helpers";

/** Places where a narrow strip or a steeper surface is meant to be. */
const MEANT: [number, number, number, string][] = [];
/** What is meant to fly. Crowns surround their trunks without touching them, and the neighbours check their own buildings. */
const FLYING = ({ name }: Part) => /foliage|wire/.test(name) || /landmarks|residence|college|village/.test(name) && !/residence-west/.test(name);
const OVER_LANES = (_: Part) => false;
/** Where paving ends in a point on purpose: position and reach. */
// The sidewalk by the culdesac and its last stretch before the drive have one colour, and a seam of 3 cm between them
const POINTS: [number, number, number][] = [[-540.6, -328.8, 0.5]];
/** The north wing of Mackenzie King Village stands over the walk into its courtyard. */
const ARCH = [ringAt("mkv", OVER_ARCH)];
/** Corners where one volume really stands in front of the next: two bays of the north wing of Mackenzie King Village. */
const OFFSETS: [number, number, number][] = [[-626.2, -365.3, 1], [-595.3, -378.2, 1]];

type Found = { faults: [string, string][]; summary: string };
/** Every A19 fault as [kind, text], first of the ground, then of the paving and of everything drawn on it. Positions are in plot metres. */
export const PARTS = [groundFaults, pavingFound, structureFaults];
function setUp(world: WorldData, terrain: Terrain, obstacles: Obstacle[]) {
  const faults: [string, string][] = [], expect = (ok: boolean, kind: string, text: string) => { if (!ok) faults.push([kind, text]); };
  const ground = (p: Vec2) => terrain.heightAt(...p), surface = (p: Vec2) => terrain.surfaceHeightAt(...p);
  const collider = new FootprintCollider(world.buildings, terrain, world.entrances), pavement = new PavementIndex(world.paths, world.parking ?? []);
  collider.addObstacles(obstacles);
  const paved = (p: Vec2) => pavement.inPathMask(...p, MASK_ALL_PATHS) || onCourt(...toSite(...p)) || pavement.inParking(...p);
  const nearDoor = (x: number, z: number, reach = 2.5) => DOORS.some(d => { const [a, b] = doorPoint(d); return Math.hypot(a - x, b - z) < reach; });
  const { own } = findAreaFlights(terrain, a19Flights, "A19"), onStairs = (p: Vec2, reach = 1) => inFlights(own, p, reach);
  const shed = world.buildings.filter(b => b.id === SHED).map(b => b.footprint.map(p => toSite(...p))), inBuilding = (x: number, z: number) => [...A19_WALLS, ...shed].some(r => pointInRing(x, z, r));
  const ring = ZONES.get("A19")!.map(p => toSite(...p)), inside = (x: number, z: number) => pointInRing(x, z, ring), lots = (world.parking ?? []).filter(l => A19_LOT_IDS.has(l.id));
  const pavedNear = (x: number, z: number, room: number) => pavement.inPathMask(...site(x, z), MASK_ALL_PATHS, room) || [[0, 0], [room, 0], [-room, 0], [0, room], [0, -room]].some(([u, v]) => onCourt(x + u, z + v) || pavement.inParking(...site(x + u, z + v)));
  return { faults, expect, ground, surface, collider, pavement, paved, pavedNear, nearDoor, own, onStairs, inBuilding, ring, inside, lots };
}
/** Outline of something that stands in the axes of a place: its middle, the way of its long side, and half its size. */
const block = ([x, z]: Vec2, [u, v]: Vec2, a: number, b: number): Vec2[] => { const l = Math.hypot(u, v), [p, q] = [u / l, v / l]; return ([[-a, -b], [a, -b], [a, b], [-a, b]] as Vec2[]).map(([s, t]): Vec2 => [x + p * s - q * t, z + q * s + p * t]); };

function groundFaults(_scene: THREE.Object3D, world: WorldData, terrain: Terrain, obstacles: Obstacle[]): Found {
  const { faults, expect, ground, surface, collider, pavement, paved, pavedNear, nearDoor, own, onStairs, inBuilding, inside, lots } = setUp(world, terrain, obstacles);

  // A19 lies beyond Ring Road, so it has no campus paving
  checkRingRoadPaving(world, inA19, COURTS.filter(c => c.color !== TRAIL), expect, { allowCourtFootway: true, scopeRingToArea: true, skipCourtColor: PLAY });
  checkRoadObstacles(world, inA19, surface, collider, expect, 2.4);

  checkCampusWalkEnds(world, inA19, paved, onStairs, collider, nearDoor, expect);
  // The ground is level with every threshold, across the door and two metres out, and nothing stands there
  checkDoorThresholds(world, DOORS.map(d => ({ ...d, face: d.at.join() })), d => {
    const p = doorPoint(d), q = doorPoint(d, 1); return { p, out: [q[0] - p[0], q[1] - p[1]] as Vec2, y: d.y === undefined ? surface(site(...doorPoint(d, 1.2))) : d.y + DATUM[d.f] };
  }, surface, paved, collider, expect);
  checkCampusStairs(own, surface, ground, collider, expect, { checkGround: () => false, /* closed glass doors stand 1.4 m behind the last step */ endPad: 0.7 });

  // Every route is open, level across and even
  const mapped = checkMappedRoutes(world, inA19, (e, n) => ground([e, n]), (e, n) => surface([e, n]), collider, expect, {
    skipGrade: (_path, p) => onStairs(p, 2.2), maxLean: (path, _p, drive) => path.court ? 0.11 : drive ? 0.08 : 0.13, maxClimb: (_path, _p, drive) => drive ? 0.1 : 0.145,
  });
  checkRouteRipple(world.paths.filter(p => p.kind === "service" && p.name === "Rev Road" && !p.bridge).map(p => ({ line: p.points, half: 2, filter: (q: Vec2) => inA19(...q) })), ground, expect, { maxLean: 0.05, maxWave: 0.1, faultKind: "ripple" });
  // Courts, lots and turning circles have no hollows, ridges or steep places
  let spots = 0;
  const skip = (x: number, z: number) => !inA19(...site(x, z)) || onStairs(site(x, z), 1.6);
  COURTS.forEach(({ ring, lawns }, i) => { spots += checkEvenGrid(`court ${i}`, ring, (x, z) => pointInRing(x, z, ring) && !lawns?.some(l => pointInRing(x, z, l)) && !inBuilding(x, z), ground, expect, { maxTilt: 0.14, maxBend: 0.12, skip }); });
  spots += checkEvenGrid("playing court", FIELD_RING, (x, z) => pointInRing(x, z, FIELD_RING), ground, expect, { maxTilt: 0.02, maxBend: 0.04 });
  for (const { id, footprint } of [...lots, ...A19_CIRCLES.filter(c => !lots.some(l => l.id === c.id))]) spots += checkEvenGrid(`lot ${id}`, footprint.map(p => toSite(...p)), (x, z) => pointInRing(...site(x, z), footprint), ground, expect, { maxTilt: 0.06, maxBend: 0.12, skip });

  // The creek walk leads through the covered bridge at its own level
  { const { u, v } = bridgeAt((BRIDGE_GATE[0] + BRIDGE_GATE[1]) / 2), p = site(...at("rev", u, v)), y = surface(p); expect(Math.abs(y - DATUM.rev) < 0.1 && !collider.hit(...p, 0.4, y), "bridge", `the way through the covered bridge is closed or uneven, ${(y - DATUM.rev).toFixed(2)} m`); }

  // Furniture leaves the way free
  const clear = makeFurnitureClear(world, pavement, COURTS, inBuilding, onStairs, expect, "walks");
  for (const [x, z] of LAMPS) clear("lamp", x, z, 0.15, true);
  for (const [e, n] of [...BENCHES, ...TABLES]) clear("seat", ...toSite(e, n), 0.8, true);
  const way = (e: number, n: number, a: number): Vec2 => { const p = toSite(e, n), q = toSite(e + Math.cos(a), n + Math.sin(a)); return [q[0] - p[0], q[1] - p[1]]; }, rev = (u: number, v: number) => at("rev", u, v), closed = (x: number, z: number) => inBuilding(x, z) || onCourt(x, z) || pavement.inParking(...site(x, z)), yard = (x: number, z: number) => A19_CIRCLES.some(l => pointInRing(...site(x, z), l.footprint));
  faults.push(...standFaults([
    ...BENCHES.map(([e, n, u, v]) => ({ name: "bench", ring: block(toSite(e, n), way(e, n, Math.atan2(v, u) + Math.PI / 2), 0.95, 0.35) })), ...TABLES.map(([e, n, yaw]) => ({ name: "picnic table", ring: block(toSite(e, n), way(e, n, yaw), 0.95, 0.85) })),
    ...TRANSFORMERS.map(u => ({ name: "transformer", ring: [rev(u, -66.9), rev(u + 1.9, -66.9), rev(u + 1.9, -65.6), rev(u, -65.6)] })), ...LAMPS.map(([x, z]) => ({ name: "lamp", ring: block([x, z], [1, 0], 0.2, 0.2) })), ...FLOODS.map(p => ({ name: "floodlight", ring: block(p, [1, 0], 0.2, 0.2) })),
    ...DUMPSTERS.map(([u, v, du, dv]) => { const p = rev(u, v), q = rev(u + du, v + dv); return { name: "dumpster", ring: block(p, [q[0] - p[0], q[1] - p[1]], 0.95, 0.75), on: yard }; }), ...[...CARTS, ...HYDRANTS].map(([u, v]) => ({ name: "cart or hydrant", ring: block(rev(u, v), [1, 0], 0.32, 0.32) })),
    ...RACKS.map(r => ({ name: "rack", ring: rackRing(r), on: onCourt })),
  ], world.paths, closed));
  // Hoops and boards stand on the playing surface
  faults.push(...surfaceFaults("the playing courts", FIELD_RING, [...HOOPS, ...BOARDS.flat()])); expect(COURT_SHIFTS.length === 3 && HOOPS.length === 6, "court edge", "there are not three courts side by side");
  // Every drive ends at a door, and every walk passes the buildings with its whole width and without a step
  faults.push(...driveEndFaults(A19_CIRCLES.map(c => ({ name: c.id, ring: c.footprint.map(p => toSite(...p)) })), DOORS.map(d => doorPoint(d))));
  faults.push(...throughWallFaults(world.paths, inBuilding, (x, z) => inA19(...site(x, z)), (x, z) => nearDoor(x, z, 1.4) || ARCH.some(r => pointInRing(x, z, r))));
  const nodes = world.paths.filter(p => !p.court).flatMap(p => [p.points[0], p.points[p.points.length - 1]]).map(p => toSite(...p)); faults.push(...kinkFaults(world.paths, inside, (x, z) => nodes.filter(([a, b]) => Math.hypot(a - x, b - z) < 0.6).length > 0 || nearDoor(x, z, 6)));
  faults.push(...landingFaults(a19Flights.map(f => ({ ...f, run: f.run ?? 0 })), terrain, (x, z) => paved(site(x, z)), (x, z) => inBuilding(x, z) || onStairs(site(x, z), 0.05), inside));
  faults.push(...wallFootFaults(terrain, A19_WALLS.flatMap(r => r.map((p, i): [Vec2, Vec2] => [p, r[(i + 1) % r.length]])).filter(([p, q]) => Math.hypot(p[0] - q[0], p[1] - q[1]) > 0.8), (x, z) => paved(site(x, z)), inBuilding, (x, z) => inA19(...site(x, z)) && !onStairs(site(x, z), 0.8)));
  // Plants leave ways and doors free. Tall grass fills the wild ground on the satellite picture, past the border too, and stops there
  faults.push(...plantFaults(MEADOW_PLANTS, pavedNear, (x, z) => inBuilding(x, z) || nearDoor(x, z, 1) || onStairs(site(x, z), 0.2)));
  const wild = Object.values(WILD), beds = [...HEDGES.map(([p, q]): [Vec2, Vec2] => [p, q]), ...BEDS], stream = (world.waterways ?? []).flatMap(w => { const c = w.points.map(p => toSite(...p)); return c.slice(1).map((q, i): [Vec2, Vec2] => [c[i], q]); }).filter(([[x, z]]) => x > -1000 && x < -480 && z > -480 && z < -80);
  const dry = (x: number, z: number) => stream.every(([[a, b], [c, d]]) => { const u = c - a, v = d - b, t = Math.max(0, Math.min(1, ((x - a) * u + (z - b) * v) / (u * u + v * v || 1))); return Math.hypot(a + t * u - x, b + t * v - z) > 3.2; });
  const roofed = world.buildings.filter(b => b.footprint.some(p => inA19(...p))).map(b => b.footprint.map(p => toSite(...p)));
  const grown = thinFaults([...MEADOW_PLANTS, ...CROWNS.map(([e, n]): [number, number, number, number] => [...toSite(e, n), 1, 1])], wild, (x, z) => x < -899 || !dry(x, z) || pavedNear(x, z, 1.5) || Array.from({ length: 9 }, (_, k): Vec2 => k ? [x + 2.3 * Math.cos(k * Math.PI / 4), z + 2.3 * Math.sin(k * Math.PI / 4)] : [x, z]).some(p => inBuilding(...p) || roofed.some(r => pointInRing(...p, r))));
  faults.push(...lawnFaults(MEADOW_PLANTS, wild, beds), ...grown.faults); expect(grown.checked > 2000, "tall grass", `only ${grown.checked} spots of wild ground were checked`);
  for (const [[x, z]] of RACKS) clear("rack", x, z, 0.5, true);

  // Every car park shows its marked bays on even ground
  const marked = clearBays(A19_ROWS, pavement, world.buildings);
  for (const { id, footprint } of lots) {
    if (A19_ROAD_LOTS.has(id)) continue;
    const area = Math.abs(footprint.reduce((sum, p, i) => { const q = footprint[(i + 1) % footprint.length]; return sum + p[0] * q[1] - q[0] * p[1]; }, 0)) / 2, count = marked.filter(b => pointInRing(...b.centre, footprint)).length;
    expect(count >= area / 45, "bays", `${id} has only ${count} marked bays on ${area.toFixed(0)} m²`);
  }
  for (const b of marked) expect(b.corners.every(p => pavement.inParking(...p)), "bays", `a bay leaves the asphalt at ${say(b.centre)}`);

  return { faults, summary: `${DOORS.length} doors, ${own.length} stair, ${mapped} route points, ${spots} court and lot spots, ${marked.length} bays and ${MEADOW_PLANTS.length} plants` };
}

function pavingFound(scene: THREE.Object3D, world: WorldData, terrain: Terrain, obstacles: Obstacle[]): Found {
  const { faults, expect, collider, pavement, nearDoor, onStairs, inBuilding, ring, inside } = setUp(world, terrain, obstacles), layers = scene.userData.paving ?? [];
  // One paving wins wherever ways meet, every way joins the next with its whole width, and the ground shows in none of them
  faults.push(...pavingFaults(scene.userData.paving, terrain, { ring, stairs: a19Flights, walls: WELL_WALLS, paths: world.paths, parking: world.parking ?? [], closed: (x, z) => inBuilding(x, z) || collider.buildingAt(...site(x, z)) !== null || nearDoor(x, z), allow: MEANT }));
  faults.push(...walksOverCourts(scene.userData.paving ?? [], world.paths, inside, 1));
  easeSteps(world.paths).forEach((p, i) => { if (p !== world.paths[i] && p.points.some(q => inA19(...q))) faults.push(["step", `a ${p.kind} steps sideways near ${say(p.points[0])}`]); });
  // No curb crosses the lane at the ends of the bridge of Rev Road
  for (const p of world.paths) if (p.bridge && p.kind === "service" && p.points.some(q => inA19(...q))) for (const [e, n] of [p.points[0], p.points[p.points.length - 1]]) for (const { layer, rings } of scene.userData.paving ?? []) if (layer === "border")
    expect((rings as Vec2[][]).filter(r => pointInRing(e, n, r)).length % 2 === 0, "curb", `a curb crosses the lane at the bridge at ${say([e, n])}`);
  // Every walk is drawn at its whole width, the kerbs are whole, and no scrap, wedge or point of paving is left over
  faults.push(...sidewalkFaults(layers, world.paths, inside).faults, ...strayRoutes(layers, world.paths, inside, p => onStairs(p, 0.6) || collider.buildingAt(...p) !== null || pavement.inParking(...p)), ...paleStubs(layers, world.paths, inside).faults,
    ...curbScraps(layers, (x, z) => inside(x, z) && Math.hypot(x + 716.2, z + 460.8) > 2), ...foldFaults(layers, inside), ...notchFaults(layers, inside), ...pointFaults(layers, inside, POINTS), ...chipFaults(layers, inside), ...curbSteps(layers, inside, 1.6), ...apronFaults(layers, world.paths, inside), ...seamFaults(layers, inside)); // The median of Columbia Street begins as a thread at -716,-461
  const paint = paintFaults(layers, a19Paint(), inside); faults.push(...paint.faults);
  return { faults, summary: `the paving with ${paint.checked} painted lines` };
}

function structureFaults(scene: THREE.Object3D, world: WorldData, terrain: Terrain, obstacles: Obstacle[]): Found {
  const { faults, expect, ground, collider, onStairs, ring, inside } = setUp(world, terrain, obstacles);
  // Nothing hangs in the air or stands in a lane, every door leads onto paving that reaches a street, and no wall beside one is open
  const drawn = new Drawn(scene, ring, 10), all = parts(drawn, inside), grid = pavedGrid(scene.userData.paving ?? [], ring, (world.parking ?? []).map(l => l.footprint.map(p => toSite(...p))), a19Flights);
  faults.push(...hangFaults(drawn, all, terrain, FLYING), ...overRoadFaults(all, terrain, grid.lane, OVER_LANES), ...openingFaults(OPENINGS.filter(o => inside(...toSite(...o.at))), drawn, terrain, { inside, ...grid, /* The fenced yards of the Tutor's Houses are private and closed. */ linked: (x, z) => YARDS.some(r => pointInRing(x, z, r)) || grid.linked(x, z), raised: (x, z) => onStairs(site(x, z), 0.5) }));
  faults.push(...buriedFaults(drawn, all, terrain), ...wallStepFaults(drawn, inside, OFFSETS), ...curbFaults(drawn, A19_WALLS));

  // No crown reaches into a wall, one wall shows on each side of a house, and no window hangs beside its wall
  faults.push(...crownFaults(drawn, CROWNS.filter(([e, n]) => inA19(e, n) && !inA18(e, n)), inside), ...fightFaults(world, terrain, drawn, OPENINGS, inside).faults, ...windowFaults(drawn, terrain, inside));

  // Each building stands once, is solid and is closed on top at the height of its volumes
  const built = scene.getObjectByName("residence-west-landmarks");
  if (!built) { expect(false, "building", "the A19 buildings are missing"); return { faults, summary: "ground only" }; }
  scene.updateMatrixWorld(true);
  const roofs = checkVolumeBuildings(built, world, Object.fromEntries(Object.entries(A19_PLANS).filter(([id]) => id !== REV_BRIDGE)), collider, ground, expect);
  return { faults, summary: `${CROWNS.length} crowns, ${roofs} roofs and ${A19_BUILDINGS.size} buildings` };
}

export function checkWestResidences(scene: THREE.Object3D, world: WorldData, terrain: Terrain, obstacles: Obstacle[]): void {
  const found = PARTS.map(part => part(scene, world, terrain, obstacles));
  assertAreaFaults("A19", { faults: found.flatMap(f => f.faults), summary: found.map(f => f.summary).join(", ") });
}
