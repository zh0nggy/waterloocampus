import type * as THREE from "three";
import type { Vec2, WorldData } from "@wc/shared";
import { clearBays } from "../client/src/a02Lots";
import { site, toSite } from "../client/src/a05Site";
import { a21Paint, GRASS_LINES } from "../client/src/a21Paint";
import { A21_BUILDINGS, A21_PLANS, A21_WALLS, ARENA, DATUM, FIELD_HOUSE, ICEFIELD } from "../client/src/a21Plans";
import {
  A21_AREA, A21_GRAVEL_LOTS, A21_LOT_IDS, a21Flights, A21_ROWS, a21Fields, CLAY, COURTS, doorPoint, DOORS, GROUND_FLIGHTS, inA21, ISLAND_RING, LANE, NETS, onCourt, onLot, PITCH, PLATE, RACKS, rackRing, RAISED, SAND, SMALL_STAND, STAND, TURF, TURF_BOX,
} from "../client/src/a21Site";
import { FootprintCollider, type Obstacle } from "../client/src/collision";
import { OPENINGS } from "../client/src/landmarks/a04Walls";
import { GARDEN } from "../client/src/landmarks/a21Brubacher";
import { BENCHES, LAMPS, TABLES } from "../client/src/landmarks/a21Grounds";
import { FRONT_BED, MEADOW_PLANTS, TREES, WILD } from "../client/src/landmarks/a21Planting";
import { DIAMOND_FENCES, FENCES, HANDRAILS, MASTS } from "../client/src/landmarks/a21Stadium";
import { PARKED, POLES, UNITS } from "../client/src/landmarks/a21Yard";
import { CROWNS } from "../client/src/landmarks/eastShared";
import { straightTops } from "../client/src/landmarks/straightFence";
import { MASK_ALL_PATHS, PavementIndex, pointInRing } from "../client/src/pavement";
import { easeSteps } from "../client/src/sidewalkLine";
import type { Terrain } from "../client/src/terrain";
import {
  assertAreaFaults, checkCampusWalkEnds, checkDoorThresholds, checkEvenGrid, checkMappedRoutes, checkRingRoadPaving, checkRoadObstacles, checkRouteRipple,
  checkVolumeBuildings, makeFurnitureClear, sayPlot as say, trace,
} from "./area_check_helpers";
import { besideDrops, facesNear, flightEdges, openEdges } from "./campus_checks";
import { fenceTopFaults, fieldLineFaults, lotFillFaults, mouthFaults } from "./field_checks";
import { crownFaults, fightFaults, jointFaults, plantFaults, seamFaults, throughWallFaults, toothFaults, wallFootFaults } from "./fit_checks";
import { buriedFaults, curbFaults, hangFaults, openingFaults, overRoadFaults, parts, pavedGrid, wallStepFaults, type Part } from "./part_checks";
import { pavingFaults } from "./paving_checks";
import { apronFaults, kinkFaults, lineTurnFaults, paintFaults, railEndFaults, stairHeadFaults, standFaults } from "./place_checks";
import { chipFaults, curbScraps, curbSteps, Drawn, foldFaults, notchFaults, paleStubs, pointFaults, sidewalkFaults, strayRoutes, walksOverCourts, windowFaults } from "./structure_checks";
import { lawnFaults } from "./wild_checks";

/** Bare soil, which is no paving, and the colours of the streets. */
const SOIL = 0x6a5746, ROADS = new Set([0x4b4f56, 0x54585f, 0x676a6f, 0x70757b]);
/** Places where a narrow strip or a steeper surface is meant to be. */
const MEANT: [number, number, number, string][] = [];
const POINTS: [number, number, number][] = [];
/** Corners where one volume really stands in front of the next. */
const OFFSETS: [number, number, number][] = [];
/** What is meant to fly: crowns surround their trunks without touching them, and the neighbours check their own buildings. */
const FLYING = ({ name }: Part) => /foliage|wire/.test(name) || /landmarks|columbia/.test(name) && !/icefield/.test(name);

type Found = { faults: [string, string][]; summary: string };
/** Every A21 fault as [kind, text], first of the ground, then of the fields, the paving and everything drawn. Positions are in plot metres. */
export const PARTS = [groundFaults, fieldFaults, pavingFound, structureFaults];
function setUp(world: WorldData, terrain: Terrain, obstacles: Obstacle[]) {
  const faults: [string, string][] = [], expect = (ok: boolean, kind: string, text: string) => { if (!ok) faults.push([kind, text]); };
  const ground = (p: Vec2) => terrain.heightAt(...p), surface = (p: Vec2) => terrain.surfaceHeightAt(...p, terrain.heightAt(...p) + 0.3);
  const collider = new FootprintCollider(world.buildings, terrain, world.entrances), pavement = new PavementIndex(world.paths, world.parking ?? []);
  collider.addObstacles(obstacles);
  const paved = (p: Vec2) => pavement.inPathMask(...p, MASK_ALL_PATHS) || onCourt(...toSite(...p)) || pavement.inParking(...p);
  const nearDoor = (x: number, z: number, reach = 2.5) => DOORS.some(d => { const [a, b] = doorPoint(d); return Math.hypot(a - x, b - z) < reach; }), inBuilding = (x: number, z: number) => A21_WALLS.some(r => pointInRing(x, z, r));
  const ring = A21_AREA, inside = (x: number, z: number) => pointInRing(x, z, ring), lots = (world.parking ?? []).filter(l => A21_LOT_IDS.has(l.id));
  const pavedNear = (x: number, z: number, room: number) => pavement.inPathMask(...site(x, z), MASK_ALL_PATHS, room) || [[0, 0], [room, 0], [-room, 0], [0, room], [0, -room]].some(([u, v]) => onCourt(x + u, z + v) || pavement.inParking(...site(x + u, z + v)));
  /** On a flight that meets the ground, with some room round it. */
  const onStairs = (p: Vec2, reach = 0.3) => { const [x, z] = toSite(...p); return GROUND_FLIGHTS.some(f => { const l = Math.hypot(f.dx, f.dz), t = ((x - f.x) * f.dx + (z - f.z) * f.dz) / l, s = Math.abs((x - f.x) * f.dz - (z - f.z) * f.dx) / l; return t > -(f.landing ?? 0) - reach && t < (f.run ?? 0) + reach && s < f.width / 2 + reach; }); };
  return { faults, expect, ground, surface, collider, pavement, paved, pavedNear, nearDoor, inBuilding, ring, inside, lots, onStairs };
}
const block = ([x, z]: Vec2, a: number, b: number, [u, v]: Vec2 = [1, 0]): Vec2[] => { const l = Math.hypot(u, v), [p, q] = [u / l, v / l]; return ([[-a, -b], [a, -b], [a, b], [-a, b]] as Vec2[]).map(([s, t]): Vec2 => [x + p * s - q * t, z + q * s + p * t]); };
const area = (ring: Vec2[]): number => Math.abs(ring.reduce((sum, p, i) => { const q = ring[(i + 1) % ring.length]; return sum + p[0] * q[1] - q[0] * p[1]; }, 0)) / 2;

function groundFaults(_scene: THREE.Object3D, world: WorldData, terrain: Terrain, obstacles: Obstacle[]): Found {
  const { faults, expect, ground, surface, collider, pavement, paved, pavedNear, nearDoor, inBuilding, inside, lots, onStairs } = setUp(world, terrain, obstacles);
  // A21 lies beyond Ring Road, so it has no campus paving
  checkRingRoadPaving(world, inA21, COURTS, expect, { allowCourtFootway: true, scopeRingToArea: true, checkCourts: false });
  checkRoadObstacles(world, inA21, surface, collider, expect, 2.4);
  checkCampusWalkEnds(world, inA21, paved, onStairs, collider, nearDoor, expect);
  // The ground is level with every threshold, across the door and in front of it, and nothing stands there
  checkDoorThresholds(world, DOORS.filter(d => !RAISED(d)).map(d => ({ ...d, face: d.kind })), d => { const p = doorPoint(d), q = doorPoint(d, 1); return { p, out: [q[0] - p[0], q[1] - p[1]] as Vec2, y: d.y + DATUM[d.f] }; }, surface, paved, collider, expect);

  // Every route is open, level across and even
  const mapped = checkMappedRoutes(world, inA21, (e, n) => ground([e, n]), (e, n) => surface([e, n]), collider, expect, { maxLean: (path, _p, drive) => path.court ? 0.11 : drive ? 0.08 : 0.13, maxClimb: (_path, _p, drive) => drive ? 0.105 : 0.15, skipPoint: (_path, p) => onStairs(p) });
  checkRouteRipple(world.paths.filter(p => p.kind === "arterial" && p.points.some(q => { const [x, z] = toSite(...q); return x > -480 && x < 10 && z > -475 && z < -445; })).map(p => ({ line: p.points, half: 3, filter: (q: Vec2) => { const [x] = toSite(...q); return x > -480 && x < 0; } })), ground, expect, { maxLean: 0.06, maxWave: 0.1, faultKind: "ripple" });
  // Courts and lots have no hollows, ridges or steep places
  let spots = 0; const skip = (x: number, z: number) => !inside(x, z);
  COURTS.forEach(({ ring, lawns }, i) => { spots += checkEvenGrid(`court ${i}`, ring, (x, z) => pointInRing(x, z, ring) && !lawns?.some(l => pointInRing(x, z, l)) && !inBuilding(x, z), ground, expect, { maxTilt: 0.14, maxBend: 0.12, skip }); });
  for (const { id, footprint } of lots) spots += checkEvenGrid(`lot ${id}`, footprint.map(p => toSite(...p)), onLot, ground, expect, { maxTilt: A21_GRAVEL_LOTS.has(id) ? 0.1 : 0.075, maxBend: 0.12, skip: (x, z) => skip(x, z) || inBuilding(x, z) });

  // Both stairs of Lot W and those of Brubacher House are open from the foot to the head
  for (const f of GROUND_FLIGHTS) {
    const l = Math.hypot(f.dx, f.dz), at = (t: number, s: number): Vec2 => site(f.x + f.dx / l * t - f.dz / l * s, f.z + f.dz / l * t + f.dx / l * s), run = f.run ?? 0, side = Math.max(0, f.width / 2 - 0.55);
    for (const s of [-side, 0, side]) { let y = surface(at(run + 1, s)); for (let t = run + 1; t > -Math.min(f.landing ?? 0, 1); t -= 0.1) { const p = at(t, s), next = terrain.surfaceHeightAt(...p, y + 0.45); expect(next - y < 0.32 && next - y > -0.32, "stair", `a step of ${(next - y).toFixed(2)} m at ${say(p)}`); expect(!collider.hit(...p, 0.3, next + 0.25), "stair", `the stair is blocked at ${say(p)}`); y = next; } expect(Math.abs(y - f.top!) < 0.12, "stair", `the stair ends ${(y - f.top!).toFixed(2)} m off at ${say(at(0, s))}`); }
  }

  // Furniture leaves the way free and stands on level ground
  const clear = makeFurnitureClear(world, pavement, COURTS, inBuilding, onStairs, expect, "walks");
  for (const [x, z] of LAMPS) if (!onLot(x, z)) clear("lamp", x, z, 0.15, true); for (const [x, z] of BENCHES) clear("bench", x, z, 0.3, true); for (const [x, z] of MASTS) clear("mast", x, z, 0.4, true); for (const [x, z] of POLES) clear("pole", x, z, 0.15, true);
  const closed = (x: number, z: number) => inBuilding(x, z) || onCourt(x, z) || pavement.inParking(...site(x, z));
  faults.push(...standFaults([
    ...BENCHES.map(([x, z, u, v]) => ({ name: "bench", ring: block([x, z], 0.35, 0.95, [u, v]), on: onCourt })), ...RACKS.map(r => ({ name: "rack", ring: rackRing(r), on: (a: number, b: number) => !inBuilding(a, b) })), ...GARDEN.map(p => ({ name: "garden bed", ring: block(p, 1.2, 1) })),
    ...UNITS.map(({ kind, x, z, w, d, lawn }) => ({ name: kind, ring: block([x, z], w, d), on: lawn ? () => true : onLot })), ...PARKED.map(([x, z, along]) => ({ name: "car", ring: block([x, z], 2.15, 0.91, along === "x" ? [1, 0] : [0, 1]), on: onLot })), ...TABLES.map(([x, z]) => ({ name: "picnic table", ring: block([x, z], 0.95, 0.85), on: onCourt })),
  ], world.paths, closed));
  // Every walk passes the buildings with its whole width and without a step
  faults.push(...throughWallFaults(world.paths, inBuilding, inside, (x, z) => nearDoor(x, z, 1.4)));
  faults.push(...lineTurnFaults(world.paths, inside), ...railEndFaults(HANDRAILS), /* The west stair starts at the door itself, so behind its landing lies the building */ ...GROUND_FLIGHTS.filter(f => !f.timber).flatMap(f => stairHeadFaults([{ ...f, landing: f.landing ?? 0 }], (x, z) => inBuilding(x, z) || collider.buildingAt(...site(x, z)) !== null ? f.top : surface(site(x, z)), world.paths.filter(p => p.width && !p.court).flatMap(p => [p.points[0], p.points[p.points.length - 1]].map(q => ({ end: toSite(...q), width: p.width! }))))));
  const nodes = world.paths.filter(p => !p.court).flatMap(p => [p.points[0], p.points[p.points.length - 1]]).map(p => toSite(...p)); faults.push(...kinkFaults(world.paths, inside, (x, z) => nodes.some(([a, b]) => Math.hypot(a - x, b - z) < 0.6) || nearDoor(x, z, 6) || onStairs(site(x, z), 1)));
  faults.push(...wallFootFaults(terrain, A21_WALLS.flatMap(r => r.map((p, i): [Vec2, Vec2] => [p, r[(i + 1) % r.length]])).filter(([p, q]) => Math.hypot(p[0] - q[0], p[1] - q[1]) > 0.8), (x, z) => paved(site(x, z)), inBuilding, inside));
  faults.push(...toothFaults(terrain, A21_WALLS, (x, z) => paved(site(x, z)) || inBuilding(x, z), inside));
  // Plants leave ways, fields and doors free, and stand only in the outlines from the satellite picture
  const fields = a21Fields().map(r => r.map(p => toSite(...p)));
  faults.push(...plantFaults(MEADOW_PLANTS, (x, z, room) => pavedNear(x, z, Math.max(0, room - 0.35)), (x, z) => inBuilding(x, z) || nearDoor(x, z, 1)));
  for (const [x, z] of [...MEADOW_PLANTS, ...TREES]) expect(!fields.some(r => pointInRing(x, z, r)), "plant", `something grows on a field at ${x.toFixed(1)},${z.toFixed(1)}`);
  expect(MEADOW_PLANTS.length > 900, "plant", `only ${MEADOW_PLANTS.length} plants grow here`);
  faults.push(...lawnFaults(MEADOW_PLANTS, [...Object.values(WILD).map(w => w.ring), ISLAND_RING, FRONT_BED], []));

  // Lot W shows its marked bays on even ground, joined into rows
  const marked = clearBays(A21_ROWS, pavement, world.buildings), asked = A21_ROWS.reduce((n, r) => n + r.bays, 0);
  expect(marked.length > asked * 0.93, "bays", `only ${marked.length} of ${asked} bays are drawn`);
  const lotW = lots.find(l => l.id === "w141718285"); expect(!!lotW, "bays", "Lot W is missing"); if (lotW) expect(marked.filter(b => pointInRing(...b.centre, lotW.footprint)).length >= area(lotW.footprint) / 40, "bays", "Lot W has too few bays");
  for (const b of marked) expect(b.corners.every(p => pavement.inParking(...p)), "bays", `a bay leaves the asphalt at ${say(b.centre)}`);
  return { faults, summary: `${DOORS.length} doors, ${mapped} route points, ${spots} court and lot spots, ${marked.length} of ${asked} bays and ${MEADOW_PLANTS.length} plants` };
}

/** Warrior Field is level, its gates and stands are open, and every fence is closed between its ends. */
function fieldFaults(_scene: THREE.Object3D, world: WorldData, terrain: Terrain, obstacles: Obstacle[]): Found {
  const { faults, expect, collider, surface, inBuilding } = setUp(world, terrain, obstacles); let spots = 0;
  for (let x = TURF_BOX[0] + 1; x < TURF_BOX[2]; x += 3) for (let z = TURF_BOX[1] + 1; z < TURF_BOX[3]; z += 3) if (pointInRing(x, z, TURF)) { spots++; const y = surface(site(x, z)); expect(Math.abs(y - PLATE) < 0.05, "field", `the turf is ${(y - PLATE).toFixed(2)} m off at ${x},${z}`); }
  // From the lane up every stair of the grandstand, along its front and up every aisle to the last row
  const climb = (from: Vec2, to: Vec2, y: number, name: string): number => { const l = Math.hypot(to[0] - from[0], to[1] - from[1]); for (let d = 0; d <= l; d += 0.1) { const p = site(from[0] + (to[0] - from[0]) * d / l, from[1] + (to[1] - from[1]) * d / l), next = terrain.surfaceHeightAt(...p, y + 0.45); expect(Math.abs(next - y) < 0.32, "stand", `a step of ${(next - y).toFixed(2)} m on the ${name} at ${say(p)}`); expect(!collider.hit(...p, 0.28, next + 0.25), "stand", `the ${name} is blocked at ${say(p)}`); y = next; spots++; } return y; };
  const walk = (STAND.front + STAND.back) / 2;
  for (const x of STAND.stairs) { const y = climb([x, STAND.front + 2.2], [x, walk], surface(site(x, STAND.front + 2.2)), "stair of the grandstand"); expect(Math.abs(y - STAND.deck) < 0.08, "stand", `the stair at ${x} ends ${(y - STAND.deck).toFixed(2)} m off the walk`); }
  climb([STAND.x0 + 0.5, walk], [STAND.x0 + 7 * STAND.bay - 0.5, walk], STAND.deck, "walk of the grandstand");
  STAND.aisles.forEach((x, i) => { const rows = STAND.rows[i], y = climb([x, walk], [x, STAND.back - (rows - 0.5) * STAND.deep], STAND.deck, "aisle"); expect(Math.abs(y - STAND.deck - rows * STAND.rise) < 0.1, "stand", `the aisle at ${x} ends ${(y - STAND.deck - rows * STAND.rise).toFixed(2)} m off the last row`); });
  climb([SMALL_STAND.x0 + 0.7, SMALL_STAND.front + 1], [SMALL_STAND.x0 + 0.7, SMALL_STAND.front - (SMALL_STAND.rows - 1) * SMALL_STAND.deep], surface(site(SMALL_STAND.x0 + 0.7, SMALL_STAND.front + 1)), "small stand");
  // Nobody walks under the grandstand or falls off its ends
  for (let i = 0; i < 7; i++) { const x = STAND.x0 + (i + 0.5) * STAND.bay, end = STAND.back - STAND.rows[i] * STAND.deep, y = surface(site(x, end - 1)); expect(collider.hit(...site(x, end), 0.3, y + 0.25), "stand", `one can walk under the grandstand at ${x.toFixed(1)}`); expect(collider.hit(...site(x, end), 0.3, STAND.deck + STAND.rows[i] * STAND.rise + 0.25), "stand", `the last row is open behind at ${x.toFixed(1)}`); }
  for (const x of [STAND.x0, STAND.x0 + 7 * STAND.bay]) for (let r = 0; r < 10; r++) expect(collider.hit(...site(x, STAND.back - (r + 0.5) * STAND.deep), 0.3, STAND.deck + (r + 1) * STAND.rise + 0.25), "stand", `row ${r} is open at its end at ${x.toFixed(1)}`);
  // Nets stand on the sand, goals and posts on the field, and the goal lines carry the uprights
  for (const [p, q] of NETS) for (const r of [p, q]) expect(pointInRing(...r, SAND), "net", `a post stands beside the sand at ${r}`);
  for (const s of [-1, 1]) expect(pointInRing(PITCH.x + s * PITCH.goal, PITCH.z, TURF) && collider.hit(...site(PITCH.x + s * (PITCH.goal + 1.9), PITCH.z), 0.3, PLATE + 0.25), "goal", "a goalpost is missing");
  for (const [x, z] of MASTS) { expect(!pointInRing(x, z, LANE) && !inBuilding(x, z), "mast", `a mast stands on the lane at ${x},${z}`); expect(collider.hit(...site(x, z), 0.3, surface(site(x, z)) + 0.25), "mast", `a mast is missing at ${x},${z}`); }
  // Fences stop a walker along their whole length, and none crosses a walk, a drive or a field
  for (const { line } of FENCES) for (const { p } of trace(line.map(q => site(...q)), 1)) { spots++; const y = surface(p); expect(collider.hit(...p, 0.3, y + 0.25), "fence", `a gap in the fence at ${say(p)}`); }
  for (const w of world.paths) if (!w.court && !w.bridge) for (const { p } of trace(w.points, 0.5)) if (inA21(...p)) { const [x, z] = toSite(...p), half = (w.width ?? 2) / 2 - 0.15; for (const { line } of FENCES) line.slice(1).forEach((b, i) => { const a = line[i], u = b[0] - a[0], v = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * u + (z - a[1]) * v) / (u * u + v * v))); expect(Math.hypot(x - a[0] - t * u, z - a[1] - t * v) > half, "fence", `a fence crosses a ${w.kind} at ${say(p)}`); }); }
  // Each fence has one straight top edge, and the lines of one field stay clear of the next
  let bends = 0; [...FENCES, ...DIAMOND_FENCES].forEach(({ line, h }, i) => { const top = fenceTopFaults(`fence ${i}`, straightTops(line, h, (x, z) => terrain.heightAt(...site(x, z))), h, h > 2 ? 0.5 : h > 1.3 ? 0.3 : 0.2); bends += top.bends; faults.push(...top.faults); });
  faults.push(...fieldLineFaults(GRASS_LINES));
  // Both names stand in their end zones, and the crest in the middle of the field
  const paint = a21Paint(), gold = paint.find(p => p.color === 0xd98f3c)?.quads.map(q => toSite(...q[0])) ?? [], navy = paint.find(p => p.color === 0x27436b)?.quads.map(q => toSite(...q[0])) ?? [], from = PITCH.goal + 3, to = PITCH.end - 3;
  for (const s of [-1, 1]) { const own = gold.filter(([x]) => s * (x - PITCH.x) > from), z = own.map(p => p[1]); expect(own.length > 60 && own.every(([x]) => s * (x - PITCH.x) < to) && Math.max(...z) - Math.min(...z) > 48, "lettering", `the ${s < 0 ? "west" : "east"} end zone lacks its name`); }
  expect(navy.filter(([x, z]) => Math.hypot(x - PITCH.x, z - PITCH.z) < 8).length > 40, "lettering", "the crest is missing in the middle of the field");
  return { faults, summary: `${bends} bends in ${FENCES.length + DIAMOND_FENCES.length} fences, ${spots} places on the field, its stands and fences` };
}

function pavingFound(scene: THREE.Object3D, world: WorldData, terrain: Terrain, obstacles: Obstacle[]): Found {
  const { faults, collider, pavement, paved, nearDoor, inBuilding, ring, inside, onStairs } = setUp(world, terrain, obstacles), layers = scene.userData.paving ?? [];
  // One paving wins wherever ways meet, every way joins the next with its whole width, and the ground shows in none of them
  faults.push(...pavingFaults(layers, terrain, { ring, stairs: GROUND_FLIGHTS, walls: [], paths: world.paths, parking: world.parking ?? [], closed: (x, z) => inBuilding(x, z) || collider.buildingAt(...site(x, z)) !== null || nearDoor(x, z), allow: MEANT }));
  faults.push(...walksOverCourts(layers, world.paths, inside, 1));
  easeSteps(world.paths).forEach((p, i) => { if (p !== world.paths[i] && p.points.some(q => inA21(...q))) faults.push(["step", `a ${p.kind} steps sideways near ${say(p.points[0])}`]); });
  // Every walk is drawn at its whole width, the kerbs are whole, and no scrap, wedge or point of paving is left over
  faults.push(...sidewalkFaults(layers, world.paths, inside).faults, ...strayRoutes(layers, world.paths, inside, p => collider.buildingAt(...p) !== null || pavement.inParking(...p) || onStairs(p)), ...paleStubs(layers, world.paths, inside).faults, ...curbScraps(layers, inside), ...foldFaults(layers, inside), ...notchFaults(layers, inside), ...pointFaults(layers, inside, POINTS), ...chipFaults(layers, inside), ...curbSteps(layers, inside), ...seamFaults(layers, inside), ...apronFaults(layers, world.paths, inside));
  // Drives join the lots at their ends with their whole width, and the gravel lots hold cars and trailers that leave each other room
  const mouths = mouthFaults(world.paths, world.parking ?? [], inside, (e, n) => onCourt(...toSite(e, n))); faults.push(...mouths.faults);
  faults.push(...lotFillFaults((world.parking ?? []).filter(l => A21_GRAVEL_LOTS.has(l.id) && l.id !== "w141711586").map(l => ({ name: `lot ${l.id}`, ring: l.footprint.map(p => toSite(...p)) })), PARKED.map(([x, z, along]) => block([x, z], 2.15, 0.91, along === "x" ? [1, 0] : [0, 1])), UNITS.map(({ x, z, w, d }) => block([x, z], w, d))));
  // Where two pavings meet, the joint is straight, and every open edge of a stair or deck has a rail
  faults.push(...jointFaults(layers, inside, [SOIL], ROADS));
  const rows = flightEdges(terrain).filter(row => row.length && inside(...toSite(...row[0].a))), edges = openEdges(rows, facesNear(scene, besideDrops(rows))); faults.push(...edges.faults.map((text): [string, string] => ["open edge", text]));
  // Lines on the turf stay on it, and those on the lawns run over mown grass
  const lines = a21Paint(), paint = paintFaults(layers, lines.filter(l => !((l.lift ?? 0) < 0)), inside); faults.push(...paint.faults);
  for (const { quads, lift = 0 } of lines) if (lift < 0) for (const quad of quads) for (const p of quad) if (paved(p) && !pointInRing(...toSite(...p), CLAY) || Object.values(WILD).some(w => pointInRing(...toSite(...p), w.ring))) { faults.push(["paint", `a line on the lawn leaves its field at ${say(p)}`]); break; }
  return { faults, summary: `the paving with ${mouths.checked} drives into lots, ${paint.checked} painted lines and ${edges.checked} edges of stairs` };
}

function structureFaults(scene: THREE.Object3D, world: WorldData, terrain: Terrain, obstacles: Obstacle[]): Found {
  const { faults, expect, ground, collider, ring, inside } = setUp(world, terrain, obstacles);
  // Nothing hangs in the air or stands in a lane, every door leads onto paving that reaches a street, and no wall beside one is open
  const drawn = new Drawn(scene, ring, 10), all = parts(drawn, inside), grid = pavedGrid(scene.userData.paving ?? [], ring, (world.parking ?? []).map(l => l.footprint.map(p => toSite(...p))), a21Flights);
  faults.push(...hangFaults(drawn, all, terrain, FLYING), ...overRoadFaults(all, terrain, grid.lane, () => false), ...openingFaults(OPENINGS.filter(o => inside(...toSite(...o.at))), drawn, terrain, { inside, ...grid, raised: (x, z) => DOORS.some(d => { const [a, b] = doorPoint(d); return RAISED(d) && Math.hypot(a - x, b - z) < 3; }) }));
  faults.push(...buriedFaults(drawn, all, terrain), ...wallStepFaults(drawn, inside, OFFSETS), ...curbFaults(drawn, A21_WALLS));
  // No crown reaches into a wall, one wall shows on each side of a house, and no window hangs beside its wall
  const own = CROWNS.filter(([e, n]) => inA21(e, n));
  faults.push(...crownFaults(drawn, own, inside), ...fightFaults(world, terrain, drawn, OPENINGS, inside).faults, ...windowFaults(drawn, terrain, inside));
  // Each building stands once, is solid and is closed on top at the height of its volumes
  const built = scene.getObjectByName("icefield-landmarks"); if (!built) { expect(false, "building", "the A21 buildings are missing"); return { faults, summary: "ground only" }; }
  scene.updateMatrixWorld(true);
  const roofs = checkVolumeBuildings(built, world, A21_PLANS, collider, ground, expect);
  for (const id of [ICEFIELD, FIELD_HOUSE]) expect(A21_BUILDINGS.has(id), "building", `${id} is missing`); void ARENA;
  return { faults, summary: `${own.length} crowns, ${roofs} roofs and ${A21_BUILDINGS.size} buildings` };
}

export function checkIcefield(scene: THREE.Object3D, world: WorldData, terrain: Terrain, obstacles: Obstacle[]): void {
  const found = PARTS.map(part => part(scene, world, terrain, obstacles));
  assertAreaFaults("A21", { faults: found.flatMap(f => f.faults), summary: found.map(f => f.summary).join(", ") });
}
