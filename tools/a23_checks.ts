import * as THREE from "three";
import type { Vec2, WorldData } from "@wc/shared";
import { clearBays } from "../client/src/a02Lots";
import { site, toSite } from "../client/src/a05Site";
import { A23_PLANS, A23_BUILDINGS, A23_WALLS, at, DATUM, DECK, DECK_RING, LINK, LINK_FROM, OPENTEXT_LINK, OT1_RING, OT1_TOP, OT2_RING, OT2_TOP, RAMP, ringAt, TOWER_TOP, TOWERS, box } from "../client/src/a23Plans";
import { ACC_MEDIANS, A23_LANES, A23_LOT_IDS, A23_ROWS, a23Paint, COURTS, DECK_ROWS, DECK_TOWER, doorPoint, DOORS, GRAVEL, HATCHED, hatching, ISLAND_BED, inA23, LINED, onCourt, onLot, RACKS, rackRing, SOLAR_MEDIANS, TERRACE_BEDS, TERRACES, TRAIL } from "../client/src/a23Site";
import { FootprintCollider, type Obstacle } from "../client/src/collision";
import { OPENINGS } from "../client/src/landmarks/a04Walls";
import { DECK_LAMPS, PILLARS, PLANTERS } from "../client/src/landmarks/a23Deck";
import { ARCHES } from "../client/src/landmarks/a22Grounds";
import { ARROWS, BENCHES, BOXES, HATCHES, LAMPS, MONUMENT, PARASOLS, SIGN_WALL, TABLES, TANKS } from "../client/src/landmarks/a23Grounds";
import { MEADOW_PLANTS, SHRUB_BEDS, surveyedTrees, WILD } from "../client/src/landmarks/a23Planting";
import { feet, ROOF_SOUTH, ROOFS } from "../client/src/landmarks/a23Solar";
import { CROWNS } from "../client/src/landmarks/eastShared";
import { MASK_ALL_PATHS, PavementIndex, pointInRing } from "../client/src/pavement";
import { easeSteps } from "../client/src/sidewalkLine";
import type { Terrain } from "../client/src/terrain";
import { ZONES } from "../client/src/zones";
import {
  assertAreaFaults, checkCampusWalkEnds, checkDoorThresholds, checkEvenGrid, checkMappedRoutes, checkRingRoadPaving, checkRoadObstacles, checkRouteRipple,
  checkVolumeBuildings, makeFurnitureClear, sayPlot as say,
} from "./area_check_helpers";
import { crossedFaults, crownFaults, fightFaults, jointFaults, plantFaults, seamFaults, throughWallFaults, toothFaults, wallFootFaults } from "./fit_checks";
import { buriedFaults, curbFaults, hangFaults, openingFaults, overRoadFaults, parts, pavedGrid, wallStepFaults, type Part } from "./part_checks";
import { pavingFaults } from "./paving_checks";
import { apronFaults, kinkFaults, paintFaults, standFaults, lineTurnFaults } from "./place_checks";
import { chipFaults, curbScraps, curbSteps, Drawn, foldFaults, notchFaults, paleStubs, pointFaults, sidewalkFaults, strayRoutes, walksOverCourts, windowFaults } from "./structure_checks";
import { lawnFaults } from "./wild_checks";

/** Places where a narrow strip or a steeper surface is meant to be. */
/** Bare soil is no paving, and asphalt for cars may end square against a walk. */
const SOIL = 0x6a5746, ROADS = new Set([0x4b4f56, 0x54585f, 0x676a6f, 0x70757b]);
const MEANT: [number, number, number, string][] = [];
/** The asphalt trails run on without a break where short walks or a gravel drive meet them on both sides. */
const TRAIL_FIRST: Vec2[] = [[-178.5, -907], [-155.8, -772.3]];
/** Where the square corner of a lot or of a row of bays meets a walk beside a kerbed island. */
const SQUARE_ENDS: Vec2[] = [[-10.9, -846.7], [-94.4, -841], [-265.6, -851.6], [-230, -851.6], [-196.7, -851.6]];
/** The edge of the map cuts a trail at a flat angle. */
const POINTS: [number, number, number][] = [[-237, -1070.6, 2]];
const MOST_STEPS = 13;
/** Where drives and the steps of the walk round the hydrants reach Frank Tompa Drive, north (-1) and south (1) of it. */
const VERGES: [side: -1 | 1, gaps: [number, number][]][] = [[-1, [[-207, -179], [-178, -159], [-115, -90], [-43, -20]]], [1, [[-168, -144]]]];
/** Corners where one volume really stands in front of the next. */
const OFFSETS: [number, number, number][] = [];
/** What is meant to fly: crowns surround their trunks without touching them, and the neighbours check their own buildings. */
const FLYING = ({ name }: Part) => /foliage|wire/.test(name) || /landmarks|columbia/.test(name) && !/technology-park/.test(name);

type Found = { faults: [string, string][]; summary: string };
/** Every A23 fault as [kind, text], first of the ground, then of the paving and of everything drawn on it. Positions are in plot metres. */
export const PARTS = [groundFaults, deckFaults, pavingFound, structureFaults];
function setUp(world: WorldData, terrain: Terrain, obstacles: Obstacle[]) {
  const faults: [string, string][] = [], expect = (ok: boolean, kind: string, text: string) => { if (!ok) faults.push([kind, text]); };
  const ground = (p: Vec2) => terrain.heightAt(...p), surface = (p: Vec2) => terrain.surfaceHeightAt(...p, terrain.heightAt(...p) + 0.3);
  const collider = new FootprintCollider(world.buildings, terrain, world.entrances), pavement = new PavementIndex(world.paths, world.parking ?? []);
  collider.addObstacles(obstacles);
  const paved = (p: Vec2) => pavement.inPathMask(...p, MASK_ALL_PATHS) || onCourt(...toSite(...p)) || pavement.inParking(...p);
  const nearDoor = (x: number, z: number, reach = 2.5) => DOORS.some(d => { const [a, b] = doorPoint(d); return Math.hypot(a - x, b - z) < reach; }), inBuilding = (x: number, z: number) => A23_WALLS.some(r => pointInRing(x, z, r));
  const ring = ZONES.get("A23")!.map(p => toSite(...p)), inside = (x: number, z: number) => pointInRing(x, z, ring), lots = (world.parking ?? []).filter(l => A23_LOT_IDS.has(l.id));
  const pavedNear = (x: number, z: number, room: number) => pavement.inPathMask(...site(x, z), MASK_ALL_PATHS, room) || [[0, 0], [room, 0], [-room, 0], [0, room], [0, -room]].some(([u, v]) => onCourt(x + u, z + v) || pavement.inParking(...site(x + u, z + v)));
  return { faults, expect, ground, surface, collider, pavement, paved, pavedNear, nearDoor, inBuilding, ring, inside, lots };
}
const BEDS = [ISLAND_BED, ...SHRUB_BEDS, ...SOLAR_MEDIANS, ...ACC_MEDIANS];
const block = ([x, z]: Vec2, a: number, b: number, [u, v]: Vec2 = [1, 0]): Vec2[] => { const l = Math.hypot(u, v), [p, q] = [u / l, v / l]; return ([[-a, -b], [a, -b], [a, b], [-a, b]] as Vec2[]).map(([s, t]): Vec2 => [x + p * s - q * t, z + q * s + p * t]); };

function groundFaults(_scene: THREE.Object3D, world: WorldData, terrain: Terrain, obstacles: Obstacle[]): Found {
  const { faults, expect, ground, surface, collider, pavement, paved, pavedNear, nearDoor, inBuilding, inside, lots } = setUp(world, terrain, obstacles), never = () => false;
  // A23 lies beyond Ring Road, so it has no campus paving
  checkRingRoadPaving(world, inA23, COURTS.filter(c => c.color !== TRAIL && c.color !== GRAVEL), expect, { allowCourtFootway: true, scopeRingToArea: true });
  checkRoadObstacles(world, inA23, surface, collider, expect, 2.4);
  checkCampusWalkEnds(world, inA23, paved, never, collider, nearDoor, expect);
  // The ground is level with every threshold, across the door and in front of it, and nothing stands there
  checkDoorThresholds(world, DOORS.map(d => ({ ...d, face: d.at.join() })), d => { const p = doorPoint(d), q = doorPoint(d, 1); return { p, out: [q[0] - p[0], q[1] - p[1]] as Vec2, y: d.y === undefined ? surface(site(...doorPoint(d, 1.2))) : d.y + DATUM[d.f] }; }, surface, paved, collider, expect);

  // Every route is open, level across and even
  // The gravel drive into the wood climbs by a tenth, as in the survey
  const mapped = checkMappedRoutes(world, inA23, (e, n) => ground([e, n]), (e, n) => surface([e, n]), collider, expect, { maxLean: (path, _p, drive) => path.court ? 0.11 : drive ? 0.08 : 0.13, maxClimb: (path, _p, drive) => drive ? path.surface === "gravel" ? 0.11 : 0.1 : 0.145 });
  checkRouteRipple(world.paths.filter(p => p.kind === "road" && p.name === "Frank Tompa Drive").map(p => ({ line: p.points, half: 4, filter: (q: Vec2) => inA23(...q) })), ground, expect, { maxLean: 0.05, maxWave: 0.1, faultKind: "ripple" });
  // Courts and lots have no hollows, ridges or steep places
  let spots = 0; const skip = (x: number, z: number) => !inA23(...site(x, z));
  COURTS.forEach(({ ring, lawns }, i) => { spots += checkEvenGrid(`court ${i}`, ring, (x, z) => pointInRing(x, z, ring) && !lawns?.some(l => pointInRing(x, z, l)) && !inBuilding(x, z), ground, expect, { maxTilt: 0.14, maxBend: 0.12, skip }); });
  for (const { id, footprint } of lots) spots += checkEvenGrid(`lot ${id}`, footprint.map(p => toSite(...p)), onLot, ground, expect, { maxTilt: 0.075, maxBend: 0.12, skip: (x, z) => skip(x, z) || inBuilding(x, z) });

  // Furniture leaves the way free and stands on level ground
  const clear = makeFurnitureClear(world, pavement, COURTS, inBuilding, never, expect, "walks");
  for (const [x, z] of LAMPS) if (!onLot(x, z)) clear("lamp", x, z, 0.15, true); else expect(clearBays(A23_ROWS, pavement, world.buildings).some(b => Math.min(...b.corners.map(p => { const q = toSite(...p); return Math.hypot(q[0] - x, q[1] - z); })) < 1.6), "furniture", `the lamp at ${x},${z} stands in an aisle`); for (const [x, z] of [...BENCHES, ...TABLES, ...PARASOLS]) clear("seat", x, z, 0.8, true); for (const [[x, z]] of RACKS) clear("rack", x, z, 0.5, true);
  // The seats round every parasol stand on the terrace, not over its edge or in a bed
  for (const [x, z] of PARASOLS) for (let k = 0; k < 16; k++) { const p: Vec2 = [x + 1.2 * Math.cos(k * Math.PI / 8), z + 1.2 * Math.sin(k * Math.PI / 8)]; if (!TERRACES.some(r => pointInRing(p[0], p[1], r)) || TERRACE_BEDS.some(r => pointInRing(p[0], p[1], r))) { expect(false, "furniture", `the seats at ${x},${z} reach over the edge of the terrace`); break; } }
  const closed = (x: number, z: number) => inBuilding(x, z) || onCourt(x, z) || pavement.inParking(...site(x, z));
  faults.push(...standFaults([
    ...BENCHES.map(([x, z, u, v]) => ({ name: "bench", ring: block([x, z], 0.35, 0.95, [u, v]), on: onCourt })), ...TABLES.map(([x, z]) => ({ name: "picnic table", ring: block([x, z], 0.95, 0.85), on: onCourt })), ...ARROWS.map(([p]) => ({ name: "arrow sign", ring: block(p, 0.6, 0.6) })), { name: "sign wall", ring: block([(SIGN_WALL[0][0] + SIGN_WALL[2][0]) / 2, SIGN_WALL[0][1]], 7.9, 0.5) },
    ...[...BOXES, ...HATCHES].map(([x, z, w, d]) => ({ name: "box or hatch", ring: block([x, z], w, d), on: (a: number, b: number) => !inBuilding(a, b) })), { name: "monument", ring: block(MONUMENT, 0.4, 1.8) }, ...TANKS.map(p => ({ name: "tank", ring: block(p, 0.75, 0.75), on: onCourt })), ...RACKS.map(r => ({ name: "rack", ring: rackRing(r), on: onCourt })),
  ], world.paths, closed));
  // The slab under every utility box lies in the lawn, clear of walks, kerbs and lots
  for (const [x, z, w, d, rim] of [...BOXES.map(([x, z, w, d]) => [x, z, w, d, 0.25]), ...HATCHES.map(([x, z, w, d]) => [x, z, w, d, 0])]) for (let k = 0; k < 32; k++) { const t = k / 32 * 4, s = Math.floor(t), f = (t - s) * 2 - 1, [u, v] = [[f, -1], [1, f], [-f, 1], [-1, -f]][s]; if (pavedNear(x + u * (w + rim), z + v * (d + rim), rim ? 0.2 : 0.02)) { expect(false, "furniture", `the utility box at ${x},${z} stands on a walk or a kerb`); break; } }
  // Every walk passes the buildings with its whole width and without a step
  faults.push(...throughWallFaults(world.paths, inBuilding, (x, z) => inA23(...site(x, z)), (x, z) => nearDoor(x, z, 1.4)));
  const nodes = world.paths.filter(p => !p.court).flatMap(p => [p.points[0], p.points[p.points.length - 1]]).map(p => toSite(...p)); faults.push(...kinkFaults(world.paths, inside, (x, z) => nodes.some(([a, b]) => Math.hypot(a - x, b - z) < 0.6) || nearDoor(x, z, 6)));
  faults.push(...wallFootFaults(terrain, A23_WALLS.flatMap(r => r.map((p, i): [Vec2, Vec2] => [p, r[(i + 1) % r.length]])).filter(([p, q]) => Math.hypot(p[0] - q[0], p[1] - q[1]) > 0.8), (x, z) => paved(site(x, z)), inBuilding, (x, z) => inA23(...site(x, z))));
  // No court, lawn or lot has an outline that crosses itself, or a piece of it would vanish
  faults.push(...crossedFaults([...COURTS.flatMap(({ ring, lawns = [] }, i) => [ring, ...lawns].map((r, k): [string, Vec2[]] => [`court ${i}, ring ${k}`, r])), ...(world.parking ?? []).filter(l => A23_LOT_IDS.has(l.id)).flatMap(l => [l.footprint, ...l.holes ?? []].map((r, k): [string, Vec2[]] => [`lot ${l.id}, ring ${k}`, r.map(q => toSite(...q))]))]));
  // Nor is the ground jagged along a wall
  faults.push(...toothFaults(terrain, A23_WALLS, (x, z) => paved(site(x, z)) || inBuilding(x, z), (x, z) => inA23(...site(x, z))));
  // Plants leave ways and doors free, and stand only in the outlines from the satellite picture
  faults.push(...plantFaults(MEADOW_PLANTS, (x, z, room) => pavedNear(x, z, Math.max(0, room - 0.35)), (x, z) => inBuilding(x, z) || nearDoor(x, z, 1)));
  const water = (world.water ?? []).map(w => w.footprint.map(p => toSite(...p))); for (const [x, z] of MEADOW_PLANTS) expect(!water.some(r => pointInRing(x, z, r)), "plant", `a plant stands in the pond at ${x.toFixed(1)},${z.toFixed(1)}`);
  expect(MEADOW_PLANTS.length > 1500, "plant", `only ${MEADOW_PLANTS.length} plants grow here`);
  faults.push(...lawnFaults(MEADOW_PLANTS, [...Object.values(WILD).map(w => w.ring), ...BEDS], []));

  // Every car park shows its marked bays on even ground, joined into rows
  const marked = clearBays(A23_ROWS, pavement, world.buildings), asked = A23_ROWS.reduce((n, r) => n + r.bays, 0);
  expect(marked.length > asked * 0.93, "bays", `only ${marked.length} of ${asked} bays are drawn`);
  for (const { id, footprint } of lots) { const area = Math.abs(footprint.reduce((sum, p, i) => { const q = footprint[(i + 1) % footprint.length]; return sum + p[0] * q[1] - q[0] * p[1]; }, 0)) / 2, count = marked.filter(b => pointInRing(...b.centre, footprint)).length; expect(count >= area / 60, "bays", `${id} has only ${count} marked bays on ${area.toFixed(0)} m²`); }
  for (const b of marked) expect(b.corners.every(p => pavement.inParking(...p)), "bays", `a bay leaves the asphalt at ${say(b.centre)}`);
  return { faults, summary: `${DOORS.length} doors, ${mapped} route points, ${spots} court and lot spots, ${marked.length} of ${asked} bays and ${MEADOW_PLANTS.length} plants` };
}

/** The parking deck is open on both levels, the ramp joins them, and the bridge and the solar roofs leave room below. */
function deckFaults(_scene: THREE.Object3D, world: WorldData, terrain: Terrain, obstacles: Obstacle[]): Found {
  const { faults, expect, collider } = setUp(world, terrain, obstacles), top = DATUM.deck + DECK.top, place = (u: number, v: number): Vec2 => site(...at("deck", u, v)), plot = (u: number, v: number) => say(place(u, v)); let spots = 0;
  const ring = DECK_RING, solid = (u: number, v: number) => PLANTERS.some(r => pointInRing(u, v, grow(r, 0.5))) || DECK_LAMPS.some(p => Math.hypot(p[0] - u, p[1] - v) < 1) || towerNear(u, v), ramp = (u: number, v: number) => u > RAMP.left - 0.8 && u < RAMP.right + 0.8 && v > RAMP.foot - 1.6 && v < RAMP.crest + 0.6;
  for (let u = -43; u < 43; u += 1.5) for (let v = -51.5; v < 51.5; v += 1.5) {
    if (!pointInRing(u, v, ring) || [[0.8, 0], [-0.8, 0], [0, 0.8], [0, -0.8]].some(([a, b]) => !pointInRing(u + a, v + b, ring)) || ramp(u, v)) continue;
    const p = place(u, v), low = terrain.heightAt(...p) + terrain.parkingLift, up = terrain.surfaceHeightAt(...p, top + 0.2), under = terrain.surfaceHeightAt(...p, low + 0.2); spots++;
    if (!solid(u, v)) { expect(Math.abs(up - top) < 0.02, "deck", `the upper level is ${(up - top).toFixed(2)} m off at ${plot(u, v)}`); expect(!collider.hit(...p, 0.4, top), "deck", `the upper level is blocked at ${plot(u, v)}`); }
    expect(Math.abs(under - low) < 0.25, "deck", `one cannot stand below the deck at ${plot(u, v)}`); expect(DATUM.deck + DECK.beam - low > 2.2, "deck", `only ${(DATUM.deck + DECK.beam - low).toFixed(2)} m below the deck at ${plot(u, v)}`);
    if (!towerNear(u, v) && !PILLARS.some(q => Math.max(Math.abs(q[0] - u), Math.abs(q[1] - v)) < 0.9)) expect(!collider.hit(...p, 0.4, low), "deck", `the lower level is blocked at ${plot(u, v)}`);
  }
  // Along the ramp, from the lot to the upper level
  for (const u of [-4, 0, 4]) { let y = terrain.heightAt(...place(u, RAMP.foot - 3)) + terrain.parkingLift; for (let v = RAMP.foot - 3; v < RAMP.crest + 3; v += 0.25) { const p = place(u, v), next = terrain.surfaceHeightAt(...p, y + 0.3); expect(Math.abs(next - y) < 0.09, "ramp", `a step of ${(next - y).toFixed(2)} m at ${plot(u, v)}`); expect(!collider.hit(...p, 0.5, next), "ramp", `the ramp is blocked at ${plot(u, v)}`); y = next; } expect(Math.abs(y - top) < 0.03, "ramp", "the ramp does not reach the upper level"); }
  // Nobody falls off: parapets close every edge
  ring.forEach((a, i) => { const b = ring[(i + 1) % ring.length], n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1])); for (let k = 0; k <= n; k++) { const p = place(a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n); expect(collider.hit(...p, 0.4, top), "deck", `the edge of the upper level is open at ${say(p)}`); } });
  for (const u of [RAMP.left - 0.16, RAMP.right + 0.16]) for (let v = RAMP.foot; v < RAMP.crest; v += 1) expect(collider.hit(...place(u, v), 0.3, top), "deck", `the edge above the ramp is open at ${plot(u, v)}`);
  for (const r of DECK_ROWS) expect(pointInRing(r.from[0] + r.deep[0] / 2, r.from[1] + r.deep[1] / 2, ring), "deck", "a row of bays leaves the deck");
  // Below the bridge and the solar roofs
  const [a, , c] = LINK, bridge = world.buildings.find(q => q.id === OPENTEXT_LINK); expect(!!bridge?.minHeight, "bridge", "the bridge between the OpenText buildings is missing");
  for (const [u, v] of [[(a + c) / 2, 35], [(a + c) / 2, 42], [(a + c) / 2, 46]]) { const p = site(...at("ot1", u, v)), y = terrain.surfaceHeightAt(...p, terrain.heightAt(...p) + 0.3); expect(DATUM.ot1 + LINK_FROM - y > 4.5 && !collider.hit(...p, 0.5, y), "bridge", `the way below the bridge is closed at ${say(p)}`); }
  for (const roof of ROOFS) for (let x = roof.x0 + 1; x < roof.x1; x += 2) for (const z of [roof.z0 + 3, roof.z1 - 3]) { const p = site(x, z), y = terrain.heightAt(...p) + terrain.parkingLift; expect(!collider.hit(...p, 0.4, y), "solar roof", `closed below at ${say(p)}`); }
  for (const roof of ROOFS) expect(feet(roof).length >= 2 && ROOF_SOUTH > 3, "solar roof", "a solar roof has too few feet or is too low");
  return { faults, summary: `${spots} spots of the parking deck on both levels` };
}
const grow = (r: Vec2[], by: number): Vec2[] => { const u0 = Math.min(...r.map(p => p[0])) - by, u1 = Math.max(...r.map(p => p[0])) + by, v0 = Math.min(...r.map(p => p[1])) - by, v1 = Math.max(...r.map(p => p[1])) + by; return [[u0, v0], [u1, v0], [u1, v1], [u0, v1]]; };
const towerNear = (u: number, v: number): boolean => DOORS.some(d => d.b === DECK_TOWER) && ([[7.78, -51.91, 11.61, -45.47], [-43.4, 13.49, -37.08, 16.92], [36.86, 48.04, 43.18, 51.43]] as const).some(([a, b, c, d]) => u > a - 0.6 && u < c + 0.6 && v > b - 0.6 && v < d + 0.6);

/** Places where the edge of a paving jumps sideways by 2 to 12 cm between two stretches that run on in the same direction. */
function edgeSteps(layers: { layer: string; rings: Vec2[][] }[], inside: (x: number, z: number) => boolean): Vec2[] {
  return layers.filter(l => l.layer === "surface").flatMap(l => l.rings).flatMap(ring => { const r = ring.map(p => toSite(...p)), n = r.length; return r.filter((b, i) => {
    const a = r[(i + n - 1) % n], c = r[(i + 1) % n], d = r[(i + 2) % n], u = [b[0] - a[0], b[1] - a[1]], v = [d[0] - c[0], d[1] - c[1]], lu = Math.hypot(...u), lv = Math.hypot(...v), long = Math.hypot(c[0] - b[0], c[1] - b[1]);
    return inside(...b) && long < 0.12 && lu > 0.2 && lv > 0.2 && (u[0] * v[0] + u[1] * v[1]) / lu / lv > 0.85 && Math.abs(u[0] * (c[1] - b[1]) - u[1] * (c[0] - b[0])) / lu > 0.02;
  }); });
}

function pavingFound(scene: THREE.Object3D, world: WorldData, terrain: Terrain, obstacles: Obstacle[]): Found {
  const { faults, collider, pavement, nearDoor, inBuilding, ring, inside } = setUp(world, terrain, obstacles), layers = scene.userData.paving ?? [];
  // One paving wins wherever ways meet, every way joins the next with its whole width, and the ground shows in none of them
  faults.push(...pavingFaults(layers, terrain, { ring, stairs: [], walls: [], paths: world.paths, parking: world.parking ?? [], closed: (x, z) => inBuilding(x, z) || collider.buildingAt(...site(x, z)) !== null || nearDoor(x, z), allow: MEANT }));
  faults.push(...walksOverCourts(layers, world.paths, (x, z) => inside(x, z) && !TRAIL_FIRST.some(([a, b]) => Math.hypot(a - x, b - z) < 4.5), 1));
  easeSteps(world.paths).forEach((p, i) => { if (p !== world.paths[i] && p.points.some(q => inA23(...q))) faults.push(["step", `a ${p.kind} steps sideways near ${say(p.points[0])}`]); });
  // Every walk is drawn at its whole width, the kerbs are whole, and no scrap, wedge or point of paving is left over
  faults.push(...sidewalkFaults(layers, world.paths, inside).faults, ...strayRoutes(layers, world.paths, inside, p => collider.buildingAt(...p) !== null || pavement.inParking(...p)), ...paleStubs(layers, world.paths, inside).faults, ...curbScraps(layers, inside), ...foldFaults(layers, inside), ...notchFaults(layers, inside), ...pointFaults(layers, inside, POINTS), ...chipFaults(layers, inside), ...curbSteps(layers, inside, 1.6), ...apronFaults(layers, world.paths, inside), ...jointFaults(layers, (x, z) => inside(x, z) && Math.hypot(x + 196.7, z + 856.6) > 1, [SOIL], ROADS), ...seamFaults(layers, (x, z) => inside(x, z) && !SQUARE_ENDS.some(([a, b]) => Math.hypot(a - x, b - z) < 0.6)));
  // A few joints between two widths may stay, but no curve ends in a step
  const steps = edgeSteps(layers, inside); if (steps.length > MOST_STEPS) faults.push(["edge step", `${steps.length} steps in the edges of the paving, such as at ${steps.slice(0, 6).map(p => p.map(v => v.toFixed(1)).join()).join(" and ")}`]);
  const paint = paintFaults(layers, a23Paint(), inside); faults.push(...paint.faults, ...lineTurnFaults(world.paths, inside));
  // Every hatched box is closed on four sides, its lines reach from side to side without a bare corner, and no car can park in it
  const bays = clearBays(A23_ROWS, pavement, world.buildings), size = ([a, b, d]: Vec2[]) => [Math.hypot(b[0] - a[0], b[1] - a[1]), Math.hypot(d[0] - a[0], d[1] - a[1])];
  for (const box of HATCHED) {
    const [a, b, d, step] = box, c: Vec2 = [b[0] + d[0] - a[0], b[1] + d[1] - a[1]], ring = [a, b, c, d], lines = hatching(box), where = a.map(v => v.toFixed(1)).join(), [wide, long] = size([a, b, d]);
    const drawn = (p: Vec2, q: Vec2) => lines.some(([u, v]) => Math.hypot(u[0] - p[0], u[1] - p[1]) + Math.hypot(v[0] - q[0], v[1] - q[1]) < 0.01);
    if (!ring.every((p, i) => drawn(p, ring[(i + 1) % 4]))) faults.push(["hatching", `the hatched box at ${where} is open`]);
    if (lines.length - 4 < Math.floor(long / step) - 1) faults.push(["hatching", `the hatched box at ${where} is not filled`]);
    for (let u = 0.15; u < wide; u += 0.3) for (let v = 0.15; v < long; v += 0.3) { const p: Vec2 = [a[0] + (b[0] - a[0]) * u / wide + (d[0] - a[0]) * v / long, a[1] + (b[1] - a[1]) * u / wide + (d[1] - a[1]) * v / long]; if (Math.min(...lines.map(([q, r]) => { const x = r[0] - q[0], z = r[1] - q[1], t = Math.max(0, Math.min(1, ((p[0] - q[0]) * x + (p[1] - q[1]) * z) / (x * x + z * z))); return Math.hypot(q[0] + t * x - p[0], q[1] + t * z - p[1]); })) > step * 0.62) faults.push(["hatching", `bare ground in the hatched box at ${where}`]); }
    for (const bay of bays) { const p = toSite(...bay.centre); if (pointInRing(p[0], p[1], ring)) faults.push(["hatching", `a bay lies in the hatched box at ${where}`]); }
  }
  // The trees on the island of the roundabout stand clear of the arches there
  for (const post of ARCHES.flat()) for (const [e, n, , , r] of CROWNS) { const [x, z] = toSite(e, n); if (Math.hypot(x - 16.6, z + 779) < 8 && Math.hypot(x - post[0], z - post[1]) < r) faults.push(["crown", `a tree at ${x.toFixed(1)},${z.toFixed(1)} grows through an arch`]); }
  // The trails that only the satellite picture shows are paved from the ditch to the edge of the map
  for (const [x, z] of [[-228, -1034.5], [-221.6, -1052], [-213, -1042], [-227, -1063], [-221.6, -1061]]) if (!pavement.inPathMask(...site(x, z), MASK_ALL_PATHS)) faults.push(["trail", `no trail at ${x},${z}`]);
  // Grass lies between Frank Tompa Drive and the ways beside it, and its lines are drawn all along
  const lined = world.paths.filter(p => p.name === "Frank Tompa Drive" && A23_LANES.get(p.width ?? 0)?.some(([, line]) => line === "yellow")).flatMap(p => p.points.map(q => toSite(...q)));
  for (const end of LINED) if (!lined.some(q => Math.hypot(q[0] - end[0], q[1] - end[1]) < 0.1)) faults.push(["paint", `the yellow line of Frank Tompa Drive does not reach ${end}`]);
  const drawn = layers.filter(l => l.layer === "surface").map(l => l.rings.map(r => r.map(p => toSite(...p)))), covered = (x: number, z: number) => drawn.some(rings => rings.filter(r => pointInRing(x, z, r)).length % 2 === 1);
  for (const [side, gaps] of VERGES) for (let x = LINED[0][0] + 4; x < LINED[1][0] - 4; x += 3) {
    if (gaps.some(([a, b]) => x > a && x < b)) continue;
    const middle = LINED[0][1] + (LINED[1][1] - LINED[0][1]) * (x - LINED[0][0]) / (LINED[1][0] - LINED[0][0]); let lawn = 0;
    for (let d = 4.6; d < 7.6; d += 0.1) if (!covered(x, middle + side * d)) lawn += 0.1;
    if (lawn < 0.8) faults.push(["verge", `only ${lawn.toFixed(1)} m of grass beside Frank Tompa Drive at ${x.toFixed(0)},${(middle + side * 6).toFixed(0)}`]);
  }
  // So does the walk behind the hedge from the bays south of it
  for (let x = -164; x < -14; x += 3) if (Math.abs(x + 51) > 5) { let lawn = 0; for (let z = -906.6; z < -904; z += 0.1) if (!covered(x, z)) lawn += 0.1; if (lawn < 0.6) faults.push(["verge", `only ${lawn.toFixed(1)} m of grass between the walk and the bays at ${x},-905`]); }
  return { faults, summary: `the paving with ${paint.checked} painted lines` };
}

function structureFaults(scene: THREE.Object3D, world: WorldData, terrain: Terrain, obstacles: Obstacle[]): Found {
  const { faults, expect, ground, collider, ring, inside } = setUp(world, terrain, obstacles), deck = ringAt("deck", DECK_RING), onDeck = (x: number, z: number) => pointInRing(x, z, deck);
  // The terraces by the pond open only onto the lawn.
  // Nothing hangs in the air or stands in a lane, every door leads onto paving that reaches a street, and no wall beside one is open
  const drawn = new Drawn(scene, ring, 10), all = parts(drawn, inside), grid = pavedGrid(scene.userData.paving ?? [], ring, (world.parking ?? []).map(l => l.footprint.map(p => toSite(...p))), []);
  faults.push(...hangFaults(drawn, all, terrain, FLYING), ...overRoadFaults(all, terrain, grid.lane, () => false), ...openingFaults(OPENINGS.filter(o => inside(...toSite(...o.at))), drawn, terrain, { inside, ...grid, linked: (x: number, z: number) => TERRACES.some(r => pointInRing(x, z, r)) || grid.linked(x, z), raised: onDeck }));
  faults.push(...buriedFaults(drawn, all, terrain), ...wallStepFaults(drawn, inside, OFFSETS), ...curbFaults(drawn, A23_WALLS));
  // No crown reaches into a wall, one wall shows on each side of a house, and no window hangs beside its wall
  faults.push(...crownFaults(drawn, CROWNS.filter(([e, n]) => inA23(e, n)), inside), ...fightFaults(world, terrain, drawn, OPENINGS, inside).faults, ...windowFaults(drawn, terrain, inside));
  // Each building stands once, is solid and is closed on top at the height of its volumes
  const built = scene.getObjectByName("technology-park-landmarks"); if (!built) { expect(false, "building", "the A23 buildings are missing"); return { faults, summary: "ground only" }; }
  scene.updateMatrixWorld(true);
  const roofs = checkVolumeBuildings(built, world, Object.fromEntries(Object.entries(A23_PLANS).filter(([id]) => id !== OPENTEXT_LINK)), collider, ground, expect);
  // From below no sky shows between a wall and the roof edge that stands out from it
  const up = new THREE.Raycaster(); up.far = 1.2; let edges = 0;
  for (const [f, outline, top] of [...TOWERS.map(t => ["deck", box(t.box), TOWER_TOP] as const), ["ot1", OT1_RING, OT1_TOP] as const, ["ot2", OT2_RING, OT2_TOP] as const]) {
    const r = ringAt(f, outline).map(p => site(...p)), [ce, cn] = [0, 1].map(k => r.reduce((sum, p) => sum + p[k], 0) / r.length);
    r.forEach((a, i) => { const b = r[(i + 1) % r.length], long = Math.hypot(b[0] - a[0], b[1] - a[1]); if (long < 1) return; const e = (a[0] + b[0]) / 2, n = (a[1] + b[1]) / 2; let [p, q] = [(b[1] - a[1]) / long, (a[0] - b[0]) / long]; if ((e - ce) * p + (n - cn) * q < 0) [p, q] = [-p, -q];
      up.set(new THREE.Vector3(e + p * 0.05, DATUM[f] + top - 0.7, -(n + q * 0.05)), new THREE.Vector3(0, 1, 0)); edges++;
      if (!up.intersectObject(built, true).length) faults.push(["roof edge", `the sky shows below the roof edge at ${say(a)}`]); });
  }
  expect(edges > 30, "roof edge", `only ${edges} roof edges were looked at`);
  // Every tree of the survey is planted, or at most a few steps back from a wall or a path
  for (const { e, n } of surveyedTrees()) if (!CROWNS.some(([u, v]) => Math.hypot(u - e, v - n) < 4)) { const [x, z] = toSite(e, n); faults.push(["tree", `the tree at ${x.toFixed(1)},${z.toFixed(1)} is missing`]); }
  return { faults, summary: `${CROWNS.filter(([e, n]) => inA23(e, n)).length} crowns, ${roofs} roofs and ${A23_BUILDINGS.size} buildings` };
}

export function checkTechnologyPark(scene: THREE.Object3D, world: WorldData, terrain: Terrain, obstacles: Obstacle[]): void {
  const found = PARTS.map(part => part(scene, world, terrain, obstacles));
  assertAreaFaults("A23", { faults: found.flatMap(f => f.faults), summary: found.map(f => f.summary).join(", ") });
}
