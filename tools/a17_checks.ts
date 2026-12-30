import type * as THREE from "three";
import type { Vec2, WorldData } from "@wc/shared";
import { clearBays } from "../client/src/a02Lots";
import { site, toSite } from "../client/src/a05Site";
import { DOORS } from "../client/src/a17Doors";
import { A17_BUILDINGS, A17_PLANS, A17_WALLS, DATUM, FRAMES } from "../client/src/a17Plans";
import { a17Flights, A17_LOT_IDS, A17_MARKED, A17_RING, A17_ROWS, BEDS, BENCHES, COURTS, doorOut, inA17, inPlot, onCourt, PLAY, RACKS, SEAT_PADS, TABLES, WALLS, PATIO_BED, GARDEN_BED, TAXI_BED, MOWN, SOCCER_FIELD } from "../client/src/a17Site";
import { FootprintCollider, type Obstacle } from "../client/src/collision";
import { OPENINGS } from "../client/src/landmarks/a04Walls";
import { BINS, RAIL_LINES } from "../client/src/landmarks/a17Grounds";
import { a17Paint } from "../client/src/a17Paint";
import { CROWNS } from "../client/src/landmarks/eastShared";
import { inGrown, inWood, PARK_PLANTS } from "../client/src/landmarks/a17Planting";
import { strayPlants, toRing } from "./plant_checks";
import { MASK_ALL_PATHS, PavementIndex, pointInRing } from "../client/src/pavement";
import { easeSteps } from "../client/src/sidewalkLine";
import type { Terrain } from "../client/src/terrain";
import { buriedFaults, curbFaults, hangFaults, openingFaults, overRoadFaults, parts, pavedGrid, wallStepFaults, type Part } from "./part_checks";
import { bareFaults, crownFaults, fightFaults, landingFaults, mownFaults, plantFaults, seamFaults, throughWallFaults, wallFootFaults } from "./fit_checks";
import { pavingFaults } from "./paving_checks";
import { apronFaults, kinkFaults, paintFaults, standFaults } from "./place_checks";
import { chipFaults, curbScraps, curbSteps, Drawn, floatFaults, foldFaults, notchFaults, paleStubs, pointFaults, sidewalkFaults, strayRoutes, walksOverCourts, windowFaults } from "./structure_checks";
import {
  assertAreaFaults, checkCampusStairs, checkCampusWalkEnds, checkDoorThresholds, checkEvenGrid, checkMappedRoutes,
  checkRingRoadPaving, checkRoadObstacles, checkRouteRipple, checkVolumeBuildings, findAreaFlights, inFlights,
  makeFurnitureClear, sayPlot as say,
} from "./area_check_helpers";

/** Places where a narrow strip or a steeper surface is meant to be. */
/** Joints that turn on purpose: the corner of a lot where its curb ends at a walk, and a bed that follows the curve of a walk. */
const SEAM_ENDS: Vec2[] = [[-162, 27.1], [-272.9, 39.8], [-265, 20.7], [-268.4, 471.8], [-297.3, 374.8], [-348, 256.6], [-159.9, -14.9], [-283, 391.6]];
const MEANT: [number, number, number, string][] = [[-191.8, 20.9, 1, "round end of the walk along the lot of Academic Centre 2"], [-320, 425.6, 1, "end of the yard of Conrad Grebel"], [-354.2, 127.6, 1.5, "landing between the ramps of Renison"], [-366.3, 122.6, 1.5, "landing between the ramps of Renison"], [-323.7, 64.9, 1.5, "landing where the ramp of Renison turns"], [-357.6, 126.6, 1.5, "landing between the ramps of Renison"], [-272.6, 95.4, 1.5, "the walk ends at the bicycle racks"]];
/** What is meant to fly. Crowns surround their trunks without touching them, and the neighbours check their own buildings. */
const FLYING = ({ name }: Part) => /foliage|wire/.test(name) || /landmarks|residence|village|science/.test(name) && !/a17/.test(name);
/** The walk beside the porch of United College falls as fast as on Hanzpo's map, and the trail north of the creek crosses a crest on the border. */
const STEEP: [number, number, number][] = [[-325.5, 259.5, 4], [-185, -209, 3]];
const OVER_LANES = (_: Part) => false;
/** Tips of paving that are meant to be there. */
const POINTS: [number, number, number][] = [];
/** Corners where one volume really stands in front of the next. */
const OFFSETS: [number, number, number][] = [[-295.4, 334.6, 1]]; // A bay of the Grebel apartments

/** Every A17 fault as [kind, text]. Positions are in plot metres. */
/** Rows with bays left out on purpose: a lane enters the lot of the classrooms there, and a bed takes the last bay by Renison. */
const MOUTHS: Record<number, number> = { 14: 2, 21: 1 };

export function universityCollegeFaults(scene: THREE.Object3D, world: WorldData, terrain: Terrain, obstacles: Obstacle[]): { faults: [string, string][]; summary: string } {
  const faults: [string, string][] = [], expect = (ok: boolean, kind: string, text: string) => { if (!ok) faults.push([kind, text]); };
  const ground = (p: Vec2) => terrain.heightAt(...p), surface = (p: Vec2) => terrain.surfaceHeightAt(...p);
  const collider = new FootprintCollider(world.buildings, terrain, world.entrances), pavement = new PavementIndex(world.paths, world.parking ?? []);
  collider.addObstacles(obstacles);
  const paved = (p: Vec2) => pavement.inPathMask(...p, MASK_ALL_PATHS) || onCourt(...toSite(...p)) || pavement.inParking(...p);
  const nearDoor = (x: number, z: number) => DOORS.some(d => { const [a, b] = doorOut(d, 0); return Math.hypot(a - x, b - z) < 2.5; });
  const inBuilding = (x: number, z: number) => A17_WALLS.some(r => pointInRing(x, z, r));

  // The colleges lie beyond Ring Road, so they have no campus paving
  checkRingRoadPaving(world, inA17, COURTS, expect, { allowCourtFootway: true, scopeRingToArea: true, checkCourts: false });
  checkRoadObstacles(world, inA17, surface, collider, expect, 2.4);

  const { own } = findAreaFlights(terrain, a17Flights, "A17"), onStairs = (p: Vec2, reach = 1) => inFlights(own, p, reach);
  checkCampusWalkEnds(world, inA17, paved, onStairs, collider, nearDoor, expect);
  // The ground is level with every threshold, across the door and two metres out, and nothing stands there
  checkDoorThresholds(world, DOORS.map(d => ({ ...d, face: d.at.join() })), d => {
    const p = doorOut(d, 0), q = doorOut(d, 1); return { p, out: [q[0] - p[0], q[1] - p[1]] as Vec2, y: d.y === undefined ? surface(site(...doorOut(d, 1.2))) : d.y + DATUM[d.c] };
  }, surface, paved, collider, expect);
  checkCampusStairs(own, surface, ground, collider, expect, { checkGround: () => false, skipFlight: f => f.length < 0.15 }); // A deck without treads ends at a rail

  // Every route is open, level across and even
  const mapped = checkMappedRoutes(world, inA17, (e, n) => ground([e, n]), (e, n) => surface([e, n]), collider, expect, {
    skipGrade: (_path, p) => onStairs(p, 2.2) || STEEP.some(([x, z, r]) => { const [a, b] = toSite(...p); return Math.hypot(a - x, b - z) < r; }), maxLean: (path, _p, drive) => path.court ? 0.11 : drive ? 0.095 : 0.13, maxClimb: (_path, _p, drive) => drive ? 0.14 : 0.16, // University Campus Lane climbs 14% on Hanzpo's map too
  });
  checkRouteRipple(world.paths.filter(p => ["cycleway", "arterial"].includes(p.kind) && !p.bridge).map(p => ({ line: p.points, half: 1.2, filter: (q: Vec2) => inA17(...q) })), ground, expect, { maxLean: 0.062, maxWave: 0.12, faultKind: "ripple" });
  // The lawn leaves the ground of the neighbours gently, all round the area
  const shores = [...(world.waterways ?? []).map(w => w.points), ...(world.water ?? []).map(w => [...w.footprint, w.footprint[0]])].flatMap(line => line.slice(1).map((q, k): [Vec2, Vec2] => [toSite(...line[k]), toSite(...q)]));
  A17_RING.forEach((a, i) => {
    const b = A17_RING[(i + 1) % A17_RING.length], long = Math.hypot(b[0] - a[0], b[1] - a[1]), u = (b[0] - a[0]) / long, v = (b[1] - a[1]) / long;
    for (let s = 1; s < long; s += 3) for (const d of [-3, 0, 3, 6, 9]) {
      const x = a[0] + u * s - v * d, z = a[1] + v * s + u * d, drop = Math.abs(ground(site(x - v, z + u)) - ground(site(x + v, z - u))) / 2;
      // The creek, its pools and the bank below the trail on the campus edge were there before
      if (!shores.some(([p, q]) => { const m = q[0] - p[0], n = q[1] - p[1], t = Math.max(0, Math.min(1, ((x - p[0]) * m + (z - p[1]) * n) / (m * m + n * n || 1))); return Math.hypot(p[0] + m * t - x, p[1] + n * t - z) < 16; }) && !(z < -130 && x > -200)) expect(drop < 0.32 || inBuilding(x, z), "border", `the ground falls ${(100 * drop).toFixed(0)}% at the border at ${x.toFixed(0)},${z.toFixed(0)}`);
    }
  });

  // Courts and lots have no hollows, ridges or steep places
  let spots = 0;
  const skip = (x: number, z: number) => !inPlot(x, z) || onStairs(site(x, z), 1.6) || inBuilding(x, z);
  COURTS.forEach(({ ring, lawns }, i) => { spots += checkEvenGrid(`court ${i}`, ring, (x, z) => pointInRing(x, z, ring) && !lawns?.some(l => pointInRing(x, z, l)) && !inBuilding(x, z), ground, expect, { maxTilt: 0.15, maxBend: 0.12, skip }); });
  spots += checkEvenGrid("playground", PLAY, (x, z) => pointInRing(x, z, PLAY), ground, expect, { maxTilt: 0.03, maxBend: 0.05 });
  const lots = (world.parking ?? []).filter(l => A17_LOT_IDS.has(l.id));
  for (const { id, footprint } of lots) spots += checkEvenGrid(`lot ${id}`, footprint.map(p => toSite(...p)), (x, z) => pointInRing(...site(x, z), footprint), ground, expect, { maxTilt: 0.08, maxBend: 0.12, skip });

  // One paving wins wherever ways meet, every way joins the next with its whole width, and the ground shows in none of them
  const walls = WALLS.flatMap(({ line }) => line.slice(1).map((q, i): [Vec2, Vec2] => [line[i], q])), layers = scene.userData.paving ?? [];
  faults.push(...pavingFaults(scene.userData.paving, terrain, { ring: A17_RING, stairs: a17Flights, walls, paths: world.paths, parking: world.parking ?? [], closed: (x, z) => inBuilding(x, z) || collider.buildingAt(...site(x, z)) !== null || nearDoor(x, z), allow: MEANT }));
  faults.push(...walksOverCourts(layers, world.paths, (x, z) => inPlot(x, z) && Math.hypot(x + 251, z - 29.5) > 4, 1));
  easeSteps(world.paths).forEach((p, i) => { if (p !== world.paths[i] && p.points.some(q => inA17(...q))) faults.push(["step", `a ${p.kind} steps sideways near ${say(p.points[0])}`]); });

  // Nothing hangs in the air or stands in a lane, every door leads onto paving that reaches a street, and no wall beside one is open
  const drawn = new Drawn(scene, A17_RING, 10), all = parts(drawn, inPlot), grid = pavedGrid(layers, A17_RING, (world.parking ?? []).map(l => l.footprint.map(p => toSite(...p))), a17Flights);
  faults.push(...hangFaults(drawn, all, terrain, FLYING), ...overRoadFaults(all, terrain, grid.lane, OVER_LANES), ...openingFaults(OPENINGS.filter(o => inPlot(...toSite(...o.at))), drawn, terrain, { inside: inPlot, ...grid, raised: (x, z) => onStairs(site(x, z), 0.5) }));
  // Kerbs run on evenly, every walk is drawn whole, and no scrap or slit is left in the paving
  faults.push(...chipFaults(layers, inPlot), ...curbScraps(layers, inPlot), ...curbSteps(layers, inPlot), ...foldFaults(layers, inPlot), ...notchFaults(layers, inPlot), ...pointFaults(layers, inPlot, POINTS), ...paleStubs(layers, world.paths, inPlot).faults, ...sidewalkFaults(layers, world.paths, inPlot).faults);
  faults.push(...strayRoutes(layers, world.paths, inPlot, p => onStairs(p, 0.6) || collider.buildingAt(...p) !== null || pavement.inParking(...p)));
  faults.push(...windowFaults(drawn, terrain, inPlot), ...floatFaults(drawn, terrain, A17_WALLS.map((ring, i) => ({ name: `wall ${i}`, ring }))));
  faults.push(...buriedFaults(drawn, all.filter(p => !/^colleges/.test(p.name)), terrain), ...wallStepFaults(drawn, inPlot, OFFSETS), ...curbFaults(drawn, A17_WALLS));
  // A door is really drawn on its wall. One that lies behind the wall leaves the entrance blank
  for (const d of DOORS) { const y = (d.y ?? surface(site(...doorOut(d, 1.2))) - DATUM[d.c]) + DATUM[d.c]; expect(drawn.blocked(doorOut(d, 0.45), doorOut(d, -0.35), y + 1), "leaf", `no door is drawn at ${FRAMES[d.c] && doorOut(d, 0).map(q => q.toFixed(1))}`); }

  // The faults that the user found in A18 and A19: crowns in walls, two walls in one plane, ways through walls, landings off their stair, ground at the foot of walls, kinks, and paint off its paving
  {
    // Places that look as they should, with the reason
    const meant: [string, number, number, string][] = [["landing", -356.8, 124.9, "the long landing of the lower ramp of Renison ends at the wall of its pad, and the ramp beside it starts there"], ["kink", -162.4, 255.3, "the walk turns onto the bridge over the creek"], ["apron", -320, 425.6, "the yard of Conrad Grebel ends square, and a walk leaves from its corner"], ["apron", -318.3, 38, "University Campus Lane opens in a curve into the turning court of Renison"]], known = faults.length;
    const inWall = (x: number, z: number) => inBuilding(x, z) || WALLS.some(({ line, thick }) => line.slice(1).some((q, i) => { const p = line[i], u = q[0] - p[0], v = q[1] - p[1], t = Math.max(0, Math.min(1, ((x - p[0]) * u + (z - p[1]) * v) / (u * u + v * v))); return Math.hypot(p[0] + t * u - x, p[1] + t * v - z) < thick / 2 - 0.001; })), pavedAt = (x: number, z: number) => paved(site(x, z));
    faults.push(...crownFaults(drawn, CROWNS, inPlot), ...fightFaults(world, terrain, drawn, OPENINGS, inPlot).faults, ...throughWallFaults(world.paths, inWall, inPlot, (x, z) => nearDoor(x, z) || onStairs(site(x, z), 0.3)));
    faults.push(...landingFaults(a17Flights.map(f => ({ ...f, run: f.run ?? 0 })), terrain, pavedAt, (x, z) => inWall(x, z) || onStairs(site(x, z), 0.05), inPlot));
    const faces = [...WALLS.flatMap(({ line, thick }) => line.slice(1).flatMap((q, i): [Vec2, Vec2][] => { const p = line[i], l = Math.hypot(q[0] - p[0], q[1] - p[1]), u = (q[0] - p[0]) / l * thick / 2, v = (q[1] - p[1]) / l * thick / 2; return [-1, 1].map((k): [Vec2, Vec2] => [[p[0] - v * k, p[1] + u * k], [q[0] - v * k, q[1] + u * k]]); })), ...A17_WALLS.flatMap(ring => ring.map((p, i): [Vec2, Vec2] => [p, ring[(i + 1) % ring.length]]))];
    faults.push(...wallFootFaults(terrain, faces.filter(([p, q]) => Math.hypot(p[0] - q[0], p[1] - q[1]) > 0.8), pavedAt, inWall, (x, z) => inPlot(x, z) && !onStairs(site(x, z), 0.8)));
    const nodes = world.paths.filter(p => !p.court).flatMap(p => [p.points[0], p.points[p.points.length - 1]]).map(p => toSite(...p)); faults.push(...kinkFaults(world.paths, inPlot, (x, z) => nodes.some(([a, b]) => Math.hypot(a - x, b - z) < 0.6) || DOORS.some(d => { const [a, b] = doorOut(d, 0); return Math.hypot(a - x, b - z) < 6; })));
    faults.push(...paintFaults(layers, a17Paint(), inPlot).faults, ...apronFaults(layers, world.paths, inPlot), ...seamFaults(layers, (x, z) => inPlot(x, z) && !SEAM_ENDS.some(([a, b]) => Math.hypot(a - x, b - z) < 0.7)));
    // Seats, tables, bins and racks leave every walk free with their whole outline
    const block = ([x, z]: Vec2, u: number, v: number, a: number, b: number): Vec2[] => { const l = Math.hypot(u, v), [p, q] = [u / l, v / l]; return ([[-a, -b], [a, -b], [a, b], [-a, b]] as Vec2[]).map(([s, t]): Vec2 => [x + p * s - q * t, z + q * s + p * t]); };
    const soil = [...BEDS, PATIO_BED, GARDEN_BED, TAXI_BED], inBed = (x: number, z: number) => soil.some(r => pointInRing(x, z, r)), onSlab = (x: number, z: number) => onCourt(x, z) && !inBed(x, z);
    faults.push(...standFaults([...BENCHES.map(([x, z, dx, dz]) => ({ name: "bench", ring: block([x, z], -dz, dx, 0.95, 0.35), on: onSlab })), ...TABLES.map(([x, z, turn]) => ({ name: "picnic table", ring: block([x, z], Math.cos(turn), -Math.sin(turn), 0.95, 0.85), on: onSlab })), ...BINS.map(p => ({ name: "bin", ring: block(p, 1, 0, 0.32, 0.32), on: onSlab })), /* Racks stand at the end of a walk of their own. */].filter(({ ring }) => inPlot(...ring[0])), world.paths, (x, z) => inWall(x, z) || inBed(x, z) || onCourt(x, z) || pavement.inParking(...site(x, z))));
    // Plants grow only where the satellite picture shows them, and ways, doors and stairs stay free. The A18 checks compare both sides of the border between the areas
    const pavedNear = (x: number, z: number, room: number) => pavement.inPathMask(...site(x, z), MASK_ALL_PATHS, room) || [[0, 0], [room, 0], [-room, 0], [0, room], [0, -room]].some(([u, v]) => onCourt(x + u, z + v) || pavement.inParking(...site(x + u, z + v)));
    const banks = [...(world.water ?? []).map(w => w.footprint), ...(world.waterways ?? []).flatMap(w => w.points.slice(1).map((q, i): Vec2[] => [w.points[i], q]))].map(r => r.map(p => toSite(...p))).filter(r => r.some(([x, z]) => x > -500 && x < -60 && z > -140 && z < 520));
    faults.push(...strayPlants(PARK_PLANTS, (x, z) => inWood(x, z) || inGrown(x, z) || banks.some(r => toRing(x, z, r) < 11.3)));
    faults.push(...mownFaults(PARK_PLANTS, MOWN), ...mownFaults(CROWNS.map(([e, n]) => { const [x, z] = toSite(e, n); return [x, z, 0.3]; }), [SOCCER_FIELD])); faults.push(...plantFaults(PARK_PLANTS, pavedNear, (x, z) => inWall(x, z) || nearDoor(x, z) && DOORS.some(d => { const [a, b] = doorOut(d, 0.6); return Math.hypot(a - x, b - z) < 1; }) || onStairs(site(x, z), 0.2)));
    faults.push(...faults.splice(known).filter(([kind, text]) => !meant.some(([k, x, z]) => k === kind && text.includes(`${x.toFixed(1)},${z.toFixed(1)}`))));
  }

  // Furniture leaves the way free
  const clear = makeFurnitureClear(world, pavement, COURTS, inBuilding, onStairs, expect, "walks");
  for (const [x, z] of BENCHES) clear("bench", x, z, 0.2, false);
  for (const [x, z] of TABLES) clear("table", x, z, 0.8, false);
  // Each seat stands level, on dry land, and a bench by the water faces it
  const ponds = (world.water ?? []).map(w => w.footprint.map(p => toSite(...p)));
  [...BENCHES, ...TABLES].forEach(([x, z], i) => {
    const ys = SEAT_PADS[i].map(([u, v]) => ground(site(x + (u - x) * 0.7, z + (v - z) * 0.7))); if (inPlot(x, z)) expect(Math.max(...ys) - Math.min(...ys) < 0.12, "seat", `the ground under a seat at ${x},${z} differs by ${(Math.max(...ys) - Math.min(...ys)).toFixed(2)} m`);
    expect(!ponds.some(p => SEAT_PADS[i].some(q => pointInRing(...q, p))), "seat", `a seat stands in the water at ${x},${z}`);
  });
  for (const [x, z, dx, dz] of BENCHES) { const l = Math.hypot(dx, dz), sees = (way: number) => [2, 4, 6, 8].some(s => ponds.some(p => pointInRing(x + dx / l * s * way, z + dz / l * s * way, p))); expect(!sees(-1) || sees(1), "seat", `a bench has its back to the water at ${x},${z}`); }
  // No rail bars a way that goes on level behind it
  for (const [p, q, y] of RAIL_LINES) {
    const mid: Vec2 = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2], l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, side = (k: number): Vec2 => [mid[0] - (q[1] - p[1]) / l * k, mid[1] + (q[0] - p[0]) / l * k], both = [side(0.5), side(-0.5)].map(s => site(...s));
    if (inPlot(...mid)) expect(!both.every(s => (paved(s) || onStairs(s, 0)) && Math.abs(surface(s) - y) < 0.15), "rail", `a rail bars the way at ${mid.map(v => v.toFixed(1))}`);
  }
  // Shrubs and flowers grow in the lawn
  for (const [x, z, r] of PARK_PLANTS) expect(!paved(site(x, z)) && !pavement.inPathMask(...site(x, z), MASK_ALL_PATHS, r) && !inBuilding(x, z) && !ponds.some(p => pointInRing(x, z, p)), "plant", `a plant stands on paving, in a wall or in the water at ${x.toFixed(1)},${z.toFixed(1)}`);
  expect(PARK_PLANTS.length > 300, "plant", `the park has only ${PARK_PLANTS.length} plants`);
  for (const [x, z] of BINS) clear("bin", x, z, 0.3, false);
  for (const [x, z] of RACKS) clear("rack", x, z, 0.5, true);
  // Beds lie on the lawn or in a court, never on a walk or in a building
  BEDS.forEach((ring, i) => { const x = ring.reduce((s, p) => s + p[0], 0) / ring.length, z = ring.reduce((s, p) => s + p[1], 0) / ring.length; if (pointInRing(x, z, ring)) expect(!pavement.inPathMask(...site(x, z), MASK_ALL_PATHS), "bed", `bed ${i} lies on a way at ${x.toFixed(1)},${z.toFixed(1)}`); });

  // Every car park shows its marked bays on even ground, and about a third of them are taken
  const marked = clearBays(A17_ROWS, pavement, world.buildings);
  for (const { id, footprint } of lots) if (A17_MARKED.has(id)) { const count = marked.filter(b => pointInRing(...b.centre, footprint)).length; expect(count >= 3, "bays", `${id} has only ${count} marked bays`); }
  A17_ROWS.forEach((row, i) => { const drawn = marked.filter(b => b.row === i).length + (row.hatched?.length ?? 0), open = MOUTHS[i] ?? 0; expect(drawn >= row.bays - open, "bays", `row ${i} at ${row.first} shows ${drawn} of ${row.bays} bays`); });
  for (const b of marked) expect(b.corners.every(p => pavement.inParking(...p)), "bays", `a bay leaves the asphalt at ${say(b.centre)}`);
  for (const { car, centre: [e, n] } of marked) if (car) { const ys = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([u, v]) => ground([e + u * 1.5, n + v * 1.5])); expect(Math.max(...ys) - Math.min(...ys) < 0.24, "bays", `a car stands on uneven ground at ${say([e, n])}`); }
  { const share = marked.filter(b => b.car).length / marked.length; expect(share > 0.2 && share < 0.4, "bays", `${(100 * share).toFixed(0)}% of the bays are taken`); }

  // Each building stands once, is solid and is closed on top at the height of its volumes
  const built = scene.getObjectByName("a17-landmarks");
  if (!built) { expect(false, "building", "the A17 buildings are missing"); return { faults, summary: "ground only" }; }
  scene.updateMatrixWorld(true);
  const roofs = checkVolumeBuildings(built, world, A17_PLANS, collider, ground, expect, { skipVolume: (_id, x, z) => Math.hypot(x + 325, z - 199) < 4 || a17Flights.some(f => !f.run && Math.hypot(f.x - f.dx * f.landing / 2 - x, f.z - f.dz * f.landing / 2 - z) < 3) }); // One walks on the decks
  return { faults, summary: `${DOORS.length} doors, ${own.length} stairs and ramps, ${mapped} route points, ${spots} court and lot spots, ${marked.length} bays, ${roofs} roofs and ${A17_BUILDINGS.size} buildings` };
}

export function checkUniversityColleges(scene: THREE.Object3D, world: WorldData, terrain: Terrain, obstacles: Obstacle[]): void {
  assertAreaFaults("A17", universityCollegeFaults(scene, world, terrain, obstacles));
}
