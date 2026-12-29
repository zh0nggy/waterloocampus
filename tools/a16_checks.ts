import type * as THREE from "three";
import type { Vec2, WorldData } from "@wc/shared";
import { clearBays } from "../client/src/a02Lots";
import { site, toSite } from "../client/src/a05Site";
import { outward } from "../client/src/a14Site";
import { GROUND } from "../client/src/a16Levels";
import { A16_BUILDINGS, A16_PLANS, A16_WALLS } from "../client/src/a16Plans";
import { a16Flights, A16_LOTS, A16_ROWS, COURTS, DIRT, ENTRIES, FALLS, inA16, LAUREL, LEVELS, onCourt, BIKE, RING_BEND, RING_EAST, RING_NORTH, RING_WEST } from "../client/src/a16Site";
import { a13Flights, RETAINING as SOUTH_WALLS } from "../client/src/a13Site";
import { a14Flights, RETAINING as EAST_WALLS } from "../client/src/a14Site";
import { a15Flights, GRADE_PLOT as WEST, RETAINING as WEST_WALLS } from "../client/src/a15Site";
import { FootprintCollider, type Obstacle } from "../client/src/collision";
import { BENCHES, GATE_BEDS, LAMPS, RACKS, SITE_FENCES, TUBS } from "../client/src/landmarks/a16Grounds";
import { MASK_ALL_PATHS, PavementIndex, pointInRing } from "../client/src/pavement";
import type { Terrain } from "../client/src/terrain";
import { ZONES } from "../client/src/zones";
import { PLATES } from "../client/src/a16Paint";
import { OPENINGS } from "../client/src/landmarks/a04Walls";
import { easeSteps } from "../client/src/sidewalkLine";
import { buriedFaults, curbFaults, hangFaults, openingFaults, overRoadFaults, parts, pavedGrid, wallStepFaults, type Part } from "./part_checks";
import { pavingFaults } from "./paving_checks";
import { Drawn, walksOverCourts } from "./structure_checks";
import {
  assertAreaFaults, checkCampusStairs, checkCampusWalkEnds, checkDoorThresholds, checkEvenGrid, checkMappedRoutes,
  checkRingRoadPaving, checkRoadObstacles, checkRouteRipple, checkVolumeBuildings, findAreaFlights, inFlights,
  makeFurnitureClear, sayPlot as say, trace,
} from "./area_check_helpers";

/** Places where a narrow strip or a steeper surface is meant to be. */
const MEANT: [number, number, number, string][] = [];
/** What is meant to fly, and what is meant to stand in a lane. */
const FLYING = ({ name }: Part) => /foliage|wire|engineering-quad|student-science/.test(name); // Crowns surround their trunks without touching them, and the neighbours check their own buildings
const IN_YARD: [number, number, number, number][] = [[179, -292, 224, -214], [73, -332, 77, -330.5], [169, -254, 180, -245]]; // Canopies, posts and the shed of the service yard, the bins at the loading doors, and the stack with the shutter beside it
const OVER_LANES = ({ box: [a, , c, d, , f] }: Part) => IN_YARD.some(([p, q, r, s]) => (a + d) / 2 > p && (a + d) / 2 < r && (c + f) / 2 > q && (c + f) / 2 < s);
/** Corners where one volume really stands in front of the next: an entrance of ERC, the taller offices of General Services, and three corners of Matthews Hall and the AHS Expansion. */
const OFFSETS: [number, number, number][] = [[86.2, -258.8, 1], [211.2, -188.9, 1], [-9.6, -294.2, 1], [-21.4, -287, 1], [-37.2, -304.4, 1]];
/** The inner court of Matthews Hall is reached through the building. */
const INNER = (x: number, z: number) => x > -19 && x < 35 && z > -343 && z < -311;

/** Every A16 fault as [kind, text]. Positions are in plot metres. */
export function northCampusFaults(scene: THREE.Object3D, world: WorldData, terrain: Terrain, obstacles: Obstacle[]): { faults: [string, string][]; summary: string } {
  const faults: [string, string][] = [], expect = (ok: boolean, kind: string, text: string) => { if (!ok) faults.push([kind, text]); };
  const ground = (p: Vec2) => terrain.heightAt(...p), surface = (p: Vec2) => terrain.surfaceHeightAt(...p);
  const collider = new FootprintCollider(world.buildings, terrain, world.entrances), pavement = new PavementIndex(world.paths, world.parking ?? []);
  collider.addObstacles(obstacles);
  const paved = (p: Vec2) => pavement.inPathMask(...p, MASK_ALL_PATHS) || onCourt(...toSite(...p)) || pavement.inParking(...p);

  // Campus paving on every walk inside Ring Road, and nowhere beyond it
  checkRingRoadPaving(world, inA16, COURTS, expect, { allowCourtFootway: true, scopeRingToArea: true, skipCourtColor: BIKE });
  // Nothing stands on a road, a bike path or a crossing
  checkRoadObstacles(world, inA16, surface, collider, expect, 3.4);

  // Lawns, courts, streets and lots keep the levels measured in the reference
  let levels = 0;
  // The lower lawn, the falls given for paved ways and the ground of the student centre next door have levels of their own
  const special = (x: number, z: number) => pointInRing(x, z, WEST) || [...LEVELS.map(l => l[0]), ...FALLS.map(f => f.box)].some(([a, b, c, d]) => x > a - 7 && x < c + 7 && z > b - 7 && z < d + 7);
  const { x: gx, z: gz, step, rows } = GROUND;
  for (let j = 1; j < rows.length - 1; j++) for (let i = 1; i < rows[0].length - 1; i++) {
    const p = site(gx + i * step, gz + j * step), near = [rows[j][i], rows[j - 1][i], rows[j + 1][i], rows[j][i - 1], rows[j][i + 1]];
    if (![[0, 0], [12, 0], [-12, 0], [0, 12], [0, -12]].every(([a, b]) => inA16(p[0] + a, p[1] + b)) || Math.max(...near) - Math.min(...near) > 0.6 || collider.buildingAt(...p) || special(gx + i * step, gz + j * step)) continue;
    levels++; const off = ground(p) + terrain.parkingLift - rows[j][i]; expect(Math.abs(off) < 0.7, "level", `${off.toFixed(2)} m from its measured level at ${say(p)}`);
  }

  const { own } = findAreaFlights(terrain, a16Flights, "A16");
  const onStairs = (p: Vec2, reach = 1) => inFlights(own, p, reach);
  // Every walk runs on into other paving, a stair or a door
  checkCampusWalkEnds(world, inA16, paved, onStairs, collider, (x, z) => ENTRIES.some(({ at: [a, b] }) => Math.hypot(a - x, b - z) < 2.5), expect);

  // The ground is level with every threshold, across the door and two metres out, and nothing stands there
  checkDoorThresholds(world, ENTRIES, ({ at, y, face }) => ({ p: at, out: outward(face), y }), surface, paved, collider, expect);
  // Climb every stair on the middle and near both sides
  checkCampusStairs(own, surface, ground, collider, expect, { checkGround: (f, s) => !f.ramp || s < f.length });

  // Every route is open, level across and even
  const mapped = checkMappedRoutes(world, inA16, (e, n) => ground([e, n]), (e, n) => surface([e, n]), collider, expect, {
    skipGrade: (_path, p) => onStairs(p, 2.2),
    maxLean: (path, p, drive) => {
      const [px, pz] = toSite(...p);
      return FALLS.some(({ box: [a, b, c, d] }) => px > a - 2 && px < c + 2 && pz > b - 2 && pz < d + 2)
        ? undefined : (path.court ? 0.11 : drive ? 0.08 : 0.13);
    },
    maxClimb: (_path, _p, drive) => (drive ? 0.1 : 0.145),
  });
  // Ring Road and the trail beside it do not lean or ripple
  checkRouteRipple(
    [
      { line: LAUREL.map(p => site(...p)), half: 1.3, filter: p => inA16(...p) },
      { line: [...RING_WEST, ...RING_NORTH, ...RING_BEND.slice(1), ...RING_EAST.slice(1)].map(p => site(...p)), half: 3.4, filter: p => inA16(...p) },
    ],
    ground, expect, { maxLean: 0.03, maxWave: 0.06, faultKind: "ripple" },
  );
  // Courts and lots have no hollows, ridges or steep places
  let spots = 0;
  const inBuilding = (x: number, z: number) => Object.values(A16_PLANS).some(({ volumes }) => volumes.some(v => v.from < 0 && pointInRing(x, z, v.ring)));
  const skipEven = (x: number, z: number) => !inA16(...site(x, z)) || onStairs(site(x, z), 1.6);
  COURTS.forEach(({ ring, lawns, color, road }, i) => {
    if ((road || color !== undefined) && color !== DIRT) {
      spots += checkEvenGrid(`court ${i}`, ring, (x, z) => pointInRing(x, z, ring) && !lawns?.some(l => pointInRing(x, z, l)) && !inBuilding(x, z), ground, expect, { maxTilt: 0.14, maxBend: 0.12, skip: skipEven });
    }
  });
  for (const [id, ring] of Object.entries(A16_LOTS)) {
    spots += checkEvenGrid(`lot ${id}`, ring.map(p => toSite(...p)), (x, z) => pointInRing(...site(x, z), ring), ground, expect, { maxTilt: 0.06, maxBend: 0.12, skip: skipEven });
  }

  // One paving wins wherever ways meet, every way joins the next with its whole width, and the ground shows in none of them
  faults.push(...pavingFaults(scene.userData.paving, terrain, { ring: ZONES.get("A16")!.map(p => toSite(...p)), stairs: [...a13Flights, ...a14Flights, ...a15Flights, ...a16Flights], walls: [...SOUTH_WALLS, ...EAST_WALLS, ...WEST_WALLS], paths: world.paths, parking: world.parking ?? [], closed: (x, z) => collider.buildingAt(...site(x, z)) !== null || ENTRIES.some(({ at: [a, b] }) => Math.hypot(a - x, b - z) < 2), allow: MEANT }));

  // Nothing hangs in the air or stands in a lane, every door leads onto paving that reaches a street, and no wall beside one is open
  {
    const ring = ZONES.get("A16")!.map(p => toSite(...p)), inside = (x: number, z: number) => pointInRing(x, z, ring), drawn = new Drawn(scene, ring, 10), all = parts(drawn, inside);
    const flights = [...a13Flights, ...a14Flights, ...a15Flights, ...a16Flights], grid = pavedGrid(scene.userData.paving ?? [], ring, (world.parking ?? []).map(l => l.footprint.map(p => toSite(...p))), flights);
    faults.push(...hangFaults(drawn, all, terrain, FLYING), ...overRoadFaults(all, terrain, grid.lane, OVER_LANES), ...openingFaults(OPENINGS.filter(o => toSite(...o.at)[1] < -14), drawn, terrain, { inside, ...grid, linked: (x, z) => INNER(x, z) || grid.linked(x, z), raised: (x, z) => onStairs(site(x, z), 0.5) }));
    // The ground covers no part of a pad, and no piece of a wall stands a little in front of the rest
    faults.push(...buriedFaults(drawn, all, terrain), ...wallStepFaults(drawn, inside, OFFSETS), ...curbFaults(drawn, A16_WALLS));
    // Warning plates lie on the sidewalk, clear of the kerb and the lane
    for (const [[a, b], [c, d]] of PLATES) { const long = Math.hypot(c - a, d - b), u = (c - a) / long * 0.35, v = (d - b) / long * 0.35; expect([[a - v, b + u], [a + v, b - u], [c - v, d + u], [c + v, d - u]].every(([x, z]) => grid.paved(x, z) && !grid.lane(x, z)), "plate", `the plate at ${a},${b} leaves the sidewalk`); }
    // No walk pokes into a court or a walk of another paving. It ends flush at the edge
    faults.push(...walksOverCourts(scene.userData.paving ?? [], world.paths, inside, 1));
    // Two sidewalks never meet in a square step
    easeSteps(world.paths).forEach((p, i) => { if (p !== world.paths[i] && p.points.some(q => inA16(...q))) faults.push(["step", `a ${p.kind} steps sideways near ${say(p.points[0])}`]); });
  }

  // Furniture leaves the way free
  const clear = makeFurnitureClear(world, pavement, COURTS, inBuilding, onStairs, expect, "walks");
  for (const [x, z] of LAMPS) clear("lamp", x, z, 0.15, true);
  for (const [x, z] of BENCHES) clear("bench", x, z, 0.2, false);
  for (const [x, z] of RACKS) clear("rack", x, z, 0.5, true);
  for (const [x, z] of TUBS) clear("tub", x, z, 0.4, true);
  for (const [a, b, c, d] of GATE_BEDS) for (const x of [a, (a + c) / 2, c]) for (let z = b; z <= d; z += 1) expect(!paved(site(x, z)), "bed", `a bed reaches into paving at ${x},${z}`);
  // Bark never hides paving that is drawn below it
  for (const { layer, rings } of scene.userData.paving ?? []) if (layer === "surface") {
    const plot = (rings as Vec2[][]).map(r => r.map(q => toSite(...q)));
    for (const [a, b, c, d] of GATE_BEDS) { let over = 0; for (let x = a + 0.2; x < c; x += 0.4) for (let z = b + 0.2; z < d; z += 0.4) if (plot.filter(r => pointInRing(x, z, r)).length % 2) over++; expect(over < 3, "bed", `bark hides ${(over * 0.16).toFixed(1)} m2 of paving in the bed at ${a},${b}`); }
  }
  // Fences join from end to end and stay off every way
  SITE_FENCES.slice(0, 3).forEach(({ line }, i, all) => { if (i) expect(Math.hypot(line[0][0] - all[i - 1].line.at(-1)![0], line[0][1] - all[i - 1].line.at(-1)![1]) < 0.1, "fence", `a gap at ${line[0]}`); });
  for (const { line } of SITE_FENCES) for (const { p } of trace(line.map(q => site(...q)))) { const [x, z] = toSite(...p); expect(!pavement.inPathMask(...p, MASK_ALL_PATHS, 0.1) && !COURTS.some(c => c.road && pointInRing(x, z, c.ring)), "fence", `a fence stands on a way at ${say(p)}`); }

  // Every car park shows its marked bays, about a third of them taken, on even ground
  const marked = clearBays(A16_ROWS, pavement, world.buildings);
  for (const [id, ring] of Object.entries(A16_LOTS)) {
    const mine = marked.filter(b => pointInRing(...b.centre, ring)); expect(mine.length >= 3 || id === "w182090041", "bays", `${id} has ${mine.length} marked bays`);
    for (const b of mine) expect(b.corners.every(p => pavement.inParking(...p)), "bays", `a bay of ${id} leaves the asphalt at ${say(b.centre)}`);
  }
  for (const { car, centre: [e, n] } of marked) if (car) { const ys = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([u, v]) => ground([e + u * 1.5, n + v * 1.5])); expect(Math.max(...ys) - Math.min(...ys) < 0.24, "bays", `a car stands on uneven ground at ${say([e, n])}`); }
  { const share = marked.filter(b => b.car).length / marked.length; expect(share > 0.2 && share < 0.4, "bays", `${(100 * share).toFixed(0)}% of the bays are taken`); }

  // Each building stands once, is solid and is closed on top at the height of its volumes
  const built = scene.getObjectByName("north-campus-landmarks");
  if (!built) { expect(false, "building", "the A16 buildings are missing"); return { faults, summary: "ground only" }; }
  scene.updateMatrixWorld(true);
  const roofs = checkVolumeBuildings(built, world, A16_PLANS, collider, ground, expect, { skipVolume: (_id, _x, _z, to) => to > 40, capHitAbove: 5 });
  return { faults, summary: `${ENTRIES.length} doors, ${own.length} stairs, ${mapped} route points, ${levels} measured levels, ${spots} court and lot spots, ${marked.length} bays, ${roofs} roofs and ${A16_BUILDINGS.size} buildings` };
}

export function checkNorthCampus(scene: THREE.Object3D, world: WorldData, terrain: Terrain, obstacles: Obstacle[]): void {
  assertAreaFaults("A16", northCampusFaults(scene, world, terrain, obstacles));
}
