import type * as THREE from "three";
import type { Vec2, WorldData } from "@wc/shared";
import { clearBays } from "../client/src/a02Lots";
import { site, toSite } from "../client/src/a05Site";
import { A18_BUILDINGS, A18_PARTS, A18_PLANS, A18_WALLS, CENTRAL, GALLERIES } from "../client/src/a18Plans";
import { A18_BEDS, a18Flights, A18_LOTS, A18_ROWS, COURTS, APRON, CLUB_ISLAND, CULDESAC, DOORS, GROUNDED, inA18 as onPlot, ISLAND, onCourt, RAMPS, SLOPES, WALLS, YARD_FLOOR, YARD_LEVEL } from "../client/src/a18Site";
import { a18Paint, PLATES } from "../client/src/a18Paint";
import { FootprintCollider, type Obstacle } from "../client/src/collision";
import { HOOPS } from "../client/src/landmarks/a18Central";
import { BENCHES, BINS, RACKS } from "../client/src/landmarks/a18Grounds";
import { BEDS, inMeadow, inWood, VILLAGE_PLANTS } from "../client/src/landmarks/a18Planting";
import { PARK_PLANTS } from "../client/src/landmarks/a17Planting";
import { MEADOW_PLANTS } from "../client/src/landmarks/a19Planting";
import { CROWNS } from "../client/src/landmarks/eastShared";
import { OPENINGS } from "../client/src/landmarks/a04Walls";
import { MASK_ALL_PATHS, PavementIndex, pointInRing } from "../client/src/pavement";
import { easeSteps } from "../client/src/sidewalkLine";
import type { Terrain } from "../client/src/terrain";
import { zoneBorders, ZONES } from "../client/src/zones";
import { borderFaults, emptyBeds, strayPlants, toRing } from "./plant_checks";
import { buriedFaults, curbFaults, hangFaults, openingFaults, overRoadFaults, parts, pavedGrid, wallStepFaults, type Part } from "./part_checks";
import { pavingFaults } from "./paving_checks";
import { chipFaults, curbScraps, curbSteps, Drawn, floatFaults, foldFaults, notchFaults, paleStubs, pointFaults, reachFaults, sidewalkFaults, strayRoutes, walksOverCourts, windowFaults } from "./structure_checks";
import { apronFaults, driveEndFaults, kinkFaults, paintFaults, standFaults, surfaceFaults } from "./place_checks";
import { crownFaults, evenWayFaults, fightFaults, landingFaults, plantFaults, seamFaults, throughWallFaults, wallFootFaults } from "./fit_checks";
import {
  assertAreaFaults, checkCampusStairs, checkCampusWalkEnds, checkDoorThresholds, checkEvenGrid, checkMappedRoutes, checkRoadObstacles,
  checkVolumeBuildings, findAreaFlights, inFlights, makeFurnitureClear, sayPlot as say,
} from "./area_check_helpers";

/** Seats, racks and bins with their whole outline. */
const block = (x: number, z: number, dx: number, dz: number, w: number, d: number): Vec2[] => { const l = Math.hypot(dx, dz), u = dx / l, v = dz / l; return ([[-w, -d], [w, -d], [w, d], [-w, d]] as Vec2[]).map(([p, q]): Vec2 => [x - v * p / 2 + u * q / 2, z + u * p / 2 + v * q / 2]); };
const FURNITURE = [...BENCHES.map(([x, z, dx, dz, w]) => ({ name: "bench", ring: block(x, z, dx, dz, w, 0.55) })), ...RACKS.map(([x, z, dx, dz, n]) => ({ name: "rack", ring: block(x, z, dx, dz, n * 0.8, 1.86), on: onCourt })), ...BINS.map(([x, z]) => ({ name: "bin", ring: block(x, z, 0, 1, 0.6, 0.6) }))];
/** Planted soil, where nobody sits. */
const SOIL = [...A18_BEDS, CLUB_ISLAND, ISLAND];

/** Places where a narrow strip or a steeper surface is meant to be. */
const MEANT: [number, number, number, string][] = [];
/** Where paving ends in a point on purpose: position and reach. */
const POINTS: [number, number, number][] = [];
/** Corners where a joint turns on purpose: Ring Road meets the drive of Federation Hall, and three dark ways end square in the mouth of a pale one. */
const SQUARE_ENDS: Vec2[] = [[-167.2, -365.1], [-338.4, -291.9], [-244.5, -279.7], [-310.2, -275.8]];
/** Ways west of this line belong to the residences beyond West Culdesac. */
const inA18 = (e: number, n: number) => e > -698 && onPlot(e, n);
/** What is meant to fly: crowns surround their trunks without touching them, and the neighbours check their own buildings. */
const FLYING = ({ name }: Part) => /foliage|wire|northCampus|student-science|west-residences/.test(name);
/** The loading canopy, its posts, and the roof and bin in the yard of Federation Hall stand over asphalt on purpose. */
const YARDS: [number, number, number, number][] = [[-421, -314, -402, -304], [-262, -406, -240, -376]];
const OVER_LANES = ({ box: [a, , c, d, , f] }: Part) => YARDS.some(([p, q, r, s]) => (a + d) / 2 > p && (a + d) / 2 < r && (c + f) / 2 > q && (c + f) / 2 < s);

/** Outlines of the galleries, which ways pass under. */
const HUNG = GALLERIES.map(g => A18_PLANS[g.id].ring);

type Found = { faults: [string, string][]; summary: string };
/** Every A18 fault as [kind, text], first of the ground and then of everything drawn on it. Positions are in plot metres. */
export const PARTS = [groundFaults, pavingFound, structureFaults];
function setUp(world: WorldData, terrain: Terrain, obstacles: Obstacle[]) {
  const faults: [string, string][] = [], expect = (ok: boolean, kind: string, text: string) => { if (!ok) faults.push([kind, text]); };
  const ground = (p: Vec2) => terrain.heightAt(...p), surface = (p: Vec2) => terrain.surfaceHeightAt(...p), zone = ZONES.get("A18")!.map(p => toSite(...p)), inside = (x: number, z: number) => pointInRing(x, z, zone);
  const collider = new FootprintCollider(world.buildings, terrain, world.entrances), pavement = new PavementIndex(world.paths, world.parking ?? []);
  collider.addObstacles(obstacles);
  const paved = (p: Vec2) => pavement.inPathMask(...p, MASK_ALL_PATHS) || onCourt(...toSite(...p)) || pavement.inParking(...p);
  const { own } = findAreaFlights(terrain, a18Flights, "A18"), stairs = own.filter((_, i) => a18Flights[i].run), onStairs = (p: Vec2, reach = 1) => inFlights(own, p, reach);
  const inBuilding = (x: number, z: number) => A18_WALLS.some(ring => pointInRing(x, z, ring));
  const doorAt = (x: number, z: number, reach = 2.2) => DOORS.some(({ at: [a, b] }) => Math.hypot(a - x, b - z) < reach);

  return { faults, expect, ground, surface, zone, inside, collider, pavement, paved, doorAt, stairs, onStairs, inBuilding };
}

function groundFaults(_scene: THREE.Object3D, world: WorldData, terrain: Terrain, obstacles: Obstacle[]): Found {
  const { faults, expect, ground, surface, zone, collider, pavement, paved, doorAt, stairs, onStairs, inBuilding } = setUp(world, terrain, obstacles);
  // The merged outlines on the map do not stand inside the houses a second time
  expect(!world.buildings.some(b => A18_PARTS.has(b.id)), "building", "an outline that repeats a house is still drawn");
  checkRoadObstacles(world, inA18, surface, collider, expect, 3.2);
  checkCampusWalkEnds(world, inA18, paved, onStairs, collider, (x, z) => doorAt(x, z, 2.5), expect);
  // The ground is level with every threshold, across the door and two metres out, and nothing stands there
  checkDoorThresholds(world, DOORS.map(d => ({ ...d, face: d.look })), ({ at, y, out }) => ({ p: at, out, y }), surface, paved, collider, expect);
  checkCampusStairs(stairs, surface, ground, collider, expect, { checkGround: (f, s) => s < f.length });
  // The roof of the dining hall is a terrace that every one of its three stairs reaches
  { const deck = CENTRAL.deck + 7.2; for (const [x, z] of [[-430, -270], [-414, -295], [-405, -285], [-396, -270], [-406, -256], [-372, -300], [-374, -284]]) expect(Math.abs(surface(site(x, z)) - deck) < 0.05, "terrace", `the terrace has no floor at ${x},${z}`); }

  const mapped = checkMappedRoutes(world, inA18, (e, n) => ground([e, n]), (e, n) => surface([e, n]), collider, expect, {
    skipGrade: (_path, p) => onStairs(p, 2.2) || RAMPS.some(({ ring }) => pointInRing(...toSite(...p), ring)),
    // The drive of Federation Hall goes down sideways into its yard
    maxLean: (path, p, drive) => path.court || Math.hypot(toSite(...p)[0] + 257, toSite(...p)[1] + 366) < 6 ? 0.125 : drive ? 0.08 : 0.13, maxClimb: (_path, _p, drive) => drive ? 0.1 : 0.145,
  });
  let spots = 0; const skipEven = (x: number, z: number) => !inA18(...site(x, z)) || onStairs(site(x, z), 1.6);
  COURTS.forEach(({ ring, road, color }, i) => { if (road || color !== undefined) spots += checkEvenGrid(`court ${i}`, ring, (x, z) => pointInRing(x, z, ring) && !inBuilding(x, z), ground, expect, { maxTilt: 0.1, maxBend: 0.12, skip: skipEven }); });
  for (const [id, ring] of Object.entries(A18_LOTS)) spots += checkEvenGrid(`lot ${id}`, ring.map(p => toSite(...p)), (x, z) => pointInRing(...site(x, z), ring), ground, expect, { maxTilt: 0.07, maxBend: 0.12, skip: skipEven });

  // From the trail a player walks to every house, the terrace and both halls
  faults.push(...reachFaults(terrain, collider, [-385, -211.5], [[-430, -262, 12.73, "the terrace"], [-411.2, -249.5, 7.97, "the dining hall"], [-452.2, -247.6, 6.76, "house S6"], [-541.4, -230.4, 3.16, "house S7"]], 170));

  // The landing of a stair is level with its top step and the way below with its last, and both are joined to it
  const pavedAt = (x: number, z: number) => paved(site(x, z));
  faults.push(...landingFaults(GROUNDED, terrain, pavedAt, (x, z) => inBuilding(x, z) || onStairs(site(x, z), 0.05), (x, z) => inA18(...site(x, z))));
  // The fenced yard of Federation Hall is flat from its wall to the brick, and paving stays flat up to every other wall
  for (let x = -265; x < -238; x += 0.5) for (let z = -406; z < -360; z += 0.5) if (pointInRing(x, z, APRON) && pointInRing(x, z, YARD_FLOOR) && !SLOPES.some(({ ring }) => [[0, 0], [0.7, 0], [-0.7, 0], [0, 0.7], [0, -0.7]].some(([u, v]) => pointInRing(x + u, z + v, ring)))) expect(Math.abs(surface(site(x, z)) - YARD_LEVEL) < 0.03, "yard", `the yard of Federation Hall is not flat at ${x},${z}`);
  const faces = [...WALLS.flatMap(({ line, thick }) => line.slice(1).flatMap((q, i): [Vec2, Vec2][] => { const p = line[i], l = Math.hypot(q[0] - p[0], q[1] - p[1]), u = (q[0] - p[0]) / l * thick / 2, v = (q[1] - p[1]) / l * thick / 2; return [-1, 1].map((k): [Vec2, Vec2] => [[p[0] - v * k, p[1] + u * k], [q[0] - v * k, q[1] + u * k]]); })), ...A18_WALLS.flatMap(ring => ring.map((p, i): [Vec2, Vec2] => [p, ring[(i + 1) % ring.length]]))];
  const inWall = (x: number, z: number) => inBuilding(x, z) || WALLS.some(({ line, thick }) => line.slice(1).some((q, i) => { const p = line[i], u = q[0] - p[0], v = q[1] - p[1], t = Math.max(0, Math.min(1, ((x - p[0]) * u + (z - p[1]) * v) / (u * u + v * v))); return Math.hypot(p[0] + t * u - x, p[1] + t * v - z) < thick / 2 - 0.001; }));
  faults.push(...wallFootFaults(terrain, faces.filter(([p, q]) => Math.hypot(p[0] - q[0], p[1] - q[1]) > 0.8), pavedAt, inWall, (x, z) => inA18(...site(x, z)) && !onStairs(site(x, z), 0.8)));
  // The walk to the University Club runs straight and falls evenly
  faults.push(...evenWayFaults("the walk to the University Club", [[-184, -234.5], [-184, -213]], 1.1, terrain));
  // Every way passes the houses with its whole width
  faults.push(...throughWallFaults(world.paths, inBuilding, (x, z) => inA18(...site(x, z)), (x, z) => doorAt(x, z, 1.2) || HUNG.some(ring => pointInRing(x, z, ring))));

  const clear = makeFurnitureClear(world, pavement, COURTS, inBuilding, onStairs, expect, "walks");
  for (const [x, z] of BENCHES) clear("bench", x, z, 0.2, true);
  for (const [x, z] of RACKS) clear("rack", x, z, 0.5, true);
  // Seats, racks and bins leave the ways and beds free with their whole outline. Racks may stand on a court of their own
  faults.push(...standFaults(FURNITURE, world.paths, (x, z) => inBuilding(x, z) || SOIL.some(ring => pointInRing(x, z, ring)) || onCourt(x, z) || pavement.inParking(...site(x, z))));
  // The hoops of the ball court stand on it
  faults.push(...surfaceFaults("the ball court", COURTS.find(({ ring }) => pointInRing(-426, -290, ring))!.ring, HOOPS));
  // The culdesac and both yards end at a door or a walk, and no walk makes a sharp corner or a step
  faults.push(...driveEndFaults([{ name: "West Culdesac", ring: CULDESAC }, { name: "yard of Federation Hall", ring: APRON }], DOORS.map(d => d.at)));
  const nodes = world.paths.filter(p => !p.court).flatMap(p => [p.points[0], p.points[p.points.length - 1]]).map(p => toSite(...p));
  faults.push(...kinkFaults(world.paths, (x, z) => inA18(...site(x, z)) || pointInRing(x, z, zone), (x, z) => nodes.filter(([a, b]) => Math.hypot(a - x, b - z) < 0.6).length > 1 || doorAt(x, z, 6) || onStairs(site(x, z), 2.5)));
  // Both car parks show their marked bays, about a third of them taken, on even ground
  const marked = clearBays(A18_ROWS, pavement, world.buildings);
  for (const [id, ring] of Object.entries(A18_LOTS)) { const mine = marked.filter(b => pointInRing(...b.centre, ring)); expect(mine.length >= 9, "bays", `${id} has ${mine.length} marked bays`); for (const b of mine) expect(b.corners.every(p => pavement.inParking(...p)), "bays", `a bay of ${id} leaves the asphalt at ${say(b.centre)}`); }
  { const share = marked.filter(b => b.car).length / marked.length; expect(share > 0.2 && share < 0.4, "bays", `${(100 * share).toFixed(0)}% of the bays are taken`); }

  return { faults, summary: `${DOORS.length} doors, ${stairs.length} stairs, ${mapped} route points, ${spots} court and lot spots, ${marked.length} bays` };
}

function pavingFound(scene: THREE.Object3D, world: WorldData, terrain: Terrain, obstacles: Obstacle[]): Found {
  const { faults, expect, zone, inside, collider, doorAt, onStairs, pavement } = setUp(world, terrain, obstacles);
  // One paving wins wherever ways meet, every way joins the next with its whole width, and the ground shows in none of them
  faults.push(...pavingFaults(scene.userData.paving, terrain, { ring: zone, stairs: GROUNDED, walls: WALLS.flatMap(({ line }) => line.slice(1).map((q, i): [Vec2, Vec2] => [line[i], q])), paths: world.paths, parking: world.parking ?? [], closed: (x, z) => collider.buildingAt(...site(x, z)) !== null || doorAt(x, z, 2), allow: MEANT }));
  {
    const grid = pavedGrid(scene.userData.paving ?? [], zone, (world.parking ?? []).map(l => l.footprint.map(p => toSite(...p))), GROUNDED);
    // Warning plates lie on the sidewalk, clear of the kerb and the lane
    for (const [[a, b], [c, d]] of PLATES) { const long = Math.hypot(c - a, d - b), u = (c - a) / long * 0.35, v = (d - b) / long * 0.35; expect([[a - v, b + u], [a + v, b - u], [c - v, d + u], [c + v, d - u]].every(([x, z]) => grid.paved(x, z) && !grid.lane(x, z)), "plate", `the plate at ${a},${b} leaves the sidewalk`); }
    faults.push(...walksOverCourts(scene.userData.paving ?? [], world.paths, inside, 1), ...sidewalkFaults(scene.userData.paving ?? [], world.paths, inside).faults);
    // Every mapped walk is drawn, the kerbs are whole, and no scrap of pale paving is left over
    faults.push(...strayRoutes(scene.userData.paving ?? [], world.paths, inside, p => onStairs(p, 0.6) || collider.buildingAt(...p) !== null || pavement.inParking(...p)), ...paleStubs(scene.userData.paving ?? [], world.paths, inside).faults,
      ...curbScraps(scene.userData.paving ?? [], inside), ...foldFaults(scene.userData.paving ?? [], inside), ...notchFaults(scene.userData.paving ?? [], inside), ...pointFaults(scene.userData.paving ?? [], inside, POINTS),
      ...chipFaults(scene.userData.paving ?? [], (x, z) => inside(x, z) && Math.hypot(x + 417, z + 445.9) > 1), // There the median of Villages Road ends in a point
      ...curbSteps(scene.userData.paving ?? [], (x, z) => inside(x, z) && x < -130, 1.6), // Farther east is the kerb of the Icefield car park
      ...apronFaults(scene.userData.paving ?? [], world.paths, inside), ...seamFaults(scene.userData.paving ?? [], (x, z) => inside(x, z) && !SQUARE_ENDS.some(([a, b]) => Math.hypot(a - x, b - z) < 0.6)));
    // Every painted line keeps to one paving
    faults.push(...paintFaults(scene.userData.paving ?? [], a18Paint(), inside).faults);
    // No street is crossed twice at one place, or two sets of white bars lie over each other
    const over = world.paths.filter(p => p.kind === "crossing").map(p => { const l = p.points.map(q => toSite(...q)); return l.slice(1).flatMap((b, i) => { const n = Math.ceil(Math.hypot(b[0] - l[i][0], b[1] - l[i][1]) / 0.5); return Array.from({ length: n }, (_, k): Vec2 => [l[i][0] + (b[0] - l[i][0]) * (k + 0.5) / n, l[i][1] + (b[1] - l[i][1]) * (k + 0.5) / n]); }); }).filter(l => l.some(q => inside(...q)));
    over.forEach((l, i) => over.slice(i + 1).forEach(m => { const both = l.filter(p => m.some(q => Math.hypot(p[0] - q[0], p[1] - q[1]) < 1.5)); if (both.length > 5) faults.push(["double", `two crossings lie over each other for ${(both.length / 2).toFixed(1)} m at ${both[0].map(v => v.toFixed(1))}`]); }));
    easeSteps(world.paths).forEach((p, i) => { if (p !== world.paths[i] && p.points.some(q => inA18(...q))) faults.push(["step", `a ${p.kind} steps sideways near ${say(p.points[0])}`]); });
  }
  return { faults, summary: "the paving" };
}

/** The end of the retaining wall beside the slope into the yard of Federation Hall. The drive above it and the slope below are one asphalt, so the wall has a lane on both sides. */
const atYardMouth = (part: Part): boolean => { const [a, , c, d, , f] = part.box; return Math.hypot((a + d) / 2 + 253.4, (c + f) / 2 + 366.9) < 2.2; };

function structureFaults(scene: THREE.Object3D, world: WorldData, terrain: Terrain, obstacles: Obstacle[]): Found {
  const { faults, expect, ground, zone, inside, collider, onStairs, pavement, inBuilding, doorAt } = setUp(world, terrain, obstacles);
  // No tree grows into a wall, something grows on every lawn, and the plants leave ways, doors and stairs free
  {
    const pavedNear = (x: number, z: number, room: number) => pavement.inPathMask(...site(x, z), MASK_ALL_PATHS, room) || [[0, 0], [room, 0], [-room, 0], [0, room], [0, -room]].some(([u, v]) => onCourt(x + u, z + v) || pavement.inParking(...site(x + u, z + v)));
    faults.push(...plantFaults(VILLAGE_PLANTS, pavedNear, (x, z) => inBuilding(x, z) || doorAt(x, z, 1.2) || onStairs(site(x, z), 0.2)));
    for (const [e, n] of CROWNS) if (onPlot(e, n) && pavedNear(...toSite(e, n), 0.4)) faults.push(["tree", `a tree stands on paving at ${say([e, n])}`]);
    for (const { name, ring } of FURNITURE) for (const [x, z, r] of VILLAGE_PLANTS) if (pointInRing(x, z, ring) || ring.some(([a, b], i) => { const [c, d] = ring[(i + 1) % ring.length], u = c - a, v = d - b, t = Math.max(0, Math.min(1, ((x - a) * u + (z - b) * v) / (u * u + v * v))); return Math.hypot(a + t * u - x, b + t * v - z) < r; })) faults.push(["plant", `a plant at ${say(site(x, z))} grows into a ${name}`]);
    // Plants grow only in the beds, the meadow and the wood of the satellite picture, and along the brick of the houses
    const walls = [...A18_WALLS, ...Object.values(A18_PLANS).map(p => p.ring)];
    faults.push(...strayPlants(VILLAGE_PLANTS, (x, z) => inMeadow(x, z) || inWood(x, z) || BEDS.some(r => pointInRing(x, z, r)) || walls.some(r => toRing(x, z, r) < 1.6)), ...emptyBeds(VILLAGE_PLANTS, BEDS, (x, z) => !pavedNear(x, z, 0.9)));
    const lawns = VILLAGE_PLANTS.filter(([x, z]) => !inMeadow(x, z) && !inWood(x, z)).length; expect(lawns > 150 && lawns < 700, "plant", `${lawns} plants stand round the houses`);
    // The meadow runs on across the border with A19, and the wood across the one with A17
    const corners = (id: string) => new Set(ZONES.get(id)!.map(p => p.join())), own = corners("A18"), grown = [...VILLAGE_PLANTS, ...MEADOW_PLANTS, ...PARK_PLANTS];
    for (const id of ["A17", "A19"]) {
      const next = corners(id), shared = zoneBorders().filter(([p, q]) => [p, q].every(c => own.has(c.join()) && next.has(c.join()))); let along = 0;
      expect(shared.length > 0, "border", `no border with ${id} found`);
      for (const [p, q] of shared) { const found = borderFaults(grown, [toSite(...p), toSite(...q)], (x, z) => pavedNear(x, z, 4) /* A trail ends the meadow there */); faults.push(...found.faults); along += found.checked; }
      expect(along > 5, "border", `only ${along} overgrown places on the border with ${id}`);
    }
  }
  {
    const drawn = new Drawn(scene, zone, 10), all = parts(drawn, inside), grid = pavedGrid(scene.userData.paving ?? [], zone, (world.parking ?? []).map(l => l.footprint.map(p => toSite(...p))), GROUNDED);
    faults.push(...hangFaults(drawn, all, terrain, FLYING), ...overRoadFaults(all, terrain, grid.lane, part => OVER_LANES(part) || atYardMouth(part)), ...openingFaults(OPENINGS, drawn, terrain, { inside, ...grid, raised: (x, z) => onStairs(site(x, z), 0.5) }));
    // One wall shows on each side of a house, and nothing covers a door or a garage door
    faults.push(...crownFaults(drawn, CROWNS, inside), ...fightFaults(world, terrain, drawn, OPENINGS, inside).faults);
    faults.push(...buriedFaults(drawn, all, terrain), ...wallStepFaults(drawn, inside), ...curbFaults(drawn, A18_WALLS), ...windowFaults(drawn, terrain, inside));
    // No window stands off its wall in the open air
    const rings = world.buildings.map(b => b.footprint.map(q => toSite(...q))).filter(r => r.some(q => inside(...q))), astray = new Set<string>();
    for (const { p, name } of drawn.tris) {
      if (!/glass|window/i.test(name)) continue; const x = (p[0] + p[3] + p[6]) / 3, z = (p[2] + p[5] + p[8]) / 3; if (!inside(x, z) || Math.min(p[1], p[4], p[7]) < ground(site(x, z)) + 4) continue;
      if (!rings.some(r => pointInRing(x, z, r) || r.some((a, i) => { const c = r[(i + 1) % r.length], u = c[0] - a[0], v = c[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * u + (z - a[1]) * v) / (u * u + v * v || 1))); return Math.hypot(a[0] + t * u - x, a[1] + t * v - z) < 1; }))) astray.add(`${Math.round(x / 4) * 4},${Math.round(z / 4) * 4}`);
    }
    for (const spot of astray) faults.push(["window", `glass without a wall near ${spot}`]);
    faults.push(...floatFaults(drawn, terrain, Object.entries(A18_PLANS).filter(([, p]) => p.volumes.every(v => v.from < 0 && v.from >= -5)).map(([name, p]) => ({ name, ring: p.ring }))));
  }
  const built = scene.getObjectByName("village-landmarks");
  if (!built) { expect(false, "building", "the A18 buildings are missing"); return { faults, summary: "ground only" }; }
  scene.updateMatrixWorld(true);
  // The galleries hang over the ground, also where the floor of one lies below the level of the village
  const hung = Object.fromEntries(Object.entries(A18_PLANS).map(([id, p]) => [id, GALLERIES.some(g => g.id === id) ? { ...p, volumes: p.volumes.map(v => ({ ...v, from: 0 })) } : p]));
  const roofs = checkVolumeBuildings(built, world, hung, collider, ground, expect, { capHitAbove: 1.5, tolLow: 0.4 });
  return { faults, summary: `${roofs} roofs and ${A18_BUILDINGS.size} buildings` };
}
export function checkVillage(scene: THREE.Object3D, world: WorldData, terrain: Terrain, obstacles: Obstacle[]): void {
  const found = PARTS.map(part => part(scene, world, terrain, obstacles));
  assertAreaFaults("A18", { faults: found.flatMap(f => f.faults), summary: found.map(f => f.summary).join(", ") });
}
