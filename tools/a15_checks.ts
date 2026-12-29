import type * as THREE from "three";
import type { Vec2, WorldData } from "@wc/shared";
import { clearBays } from "../client/src/a02Lots";
import { site, toSite } from "../client/src/a05Site";
import { A15_BUILDINGS, A15_DATUM, A15_PLANS, hall } from "../client/src/a15Plans";
import { a13Flights } from "../client/src/a13Site";
import { a14Flights } from "../client/src/a14Site";
import { a15Paint } from "../client/src/a15Paint";
import { a16Flights } from "../client/src/a16Site";
import { a15Flights, A15_LOTS, A15_RING, A15_ROWS, COURTS, doorAt, ENTRIES, BEDS, CLAY, MOUND, inA15, onCourt, RETAINING, SAIL_FLOOR, YARD_ROWS } from "../client/src/a15Site";
import { FootprintCollider, type Obstacle } from "../client/src/collision";
import { BENCHES, LAMPS, RACKS } from "../client/src/landmarks/a15Grounds";
import { SHELTER_POSTS, WALK_LIGHTS } from "../client/src/landmarks/a15Student";
import { SITE_FENCES } from "../client/src/landmarks/a16Grounds";
import { MASK_ALL_PATHS, PavementIndex, pointInRing } from "../client/src/pavement";
import type { Terrain } from "../client/src/terrain";
import { ZONES } from "../client/src/zones";
import { OPENINGS } from "../client/src/landmarks/a04Walls";
import { hangFaults, openingFaults, overRoadFaults, type Part, parts, pavedGrid } from "./part_checks";
import { pavingFaults } from "./paving_checks";
import { Drawn, sidewalkFaults, strayRoutes, walksOverCourts } from "./structure_checks";
import {
  assertAreaFaults, checkCampusStairs, checkCampusWalkEnds, checkDoorThresholds, checkEvenGrid, checkMappedRoutes,
  checkRingRoadPaving, checkRoadObstacles, checkRouteRipple, checkVolumeBuildings, findAreaFlights, inFlights,
  makeFurnitureClear, sayPlot as say,
} from "./area_check_helpers";

/** The neighbouring areas check their own parts. */
const OURS = ({ name }: Part) => name.startsWith("student-science") && !/foliage|wire/.test(name);
/** What stands on the asphalt of the lanes and yards on purpose, like in Hanzpo. */
const IN_LANE: [number, number, number, number][] = [
  // Canopy, bollards and doors of the docks at Chemistry 2, and the bins
  [105.5, -48.5, 111, -38], [118.5, -47.7, 122.2, -46.7], [127, -49.3, 130, -48.3], [130.5, -51.2, 133.2, -49],
  // Island with the pay machine beside the Science Teaching Complex, and the piers of Needles Hall
  [-37, 59.8, -29.4, 63.3], [-29.8, 123.6, -28.8, 124.6],
  // Walls and rails of the dock yard of the Student Life Centre
  [-135.5, -118.5, -111, -107],
];

/** Strips and slopes in the paving that are meant to be: [x, z, radius, why]. */
const PAVING_ALLOWED: [number, number, number, string][] = [[-59.3, -65.9, 1.5, "the foot of the steps at the south-west corner of the Student Life Centre"]];
/** Boxes round the lay-bys of Ring Road: at the Quantum-Nano Centre, at the Science Teaching Complex and on both sides before Needles Hall. */
const LAY_BYS = [[-78, -44, -52, -10], [-60, 14, -45, 40], [-95, 114, -58, 175]], LAY_BY_PAINT = 0xe0b43c;
/** Up the middle of the ramp before Needles Hall, run by run. */
const RAMP_WAY: Vec2[] = [[-54.4, 113.225], [-42.3, 113.225], [-42.3, 114.875], [-51.3, 114.875], [-51.3, 116.55], [-39.5, 116.55]];
/** Footbridges over the creek beside this quarter in east and north, with half their width. */
const CREEK_BRIDGES: [Vec2, Vec2, number][] = [[[-184.61, 39.76], [-189.71, 51.26], 1.55], [[-141.7, -30.66], [-130.83, -28.51], 1.7]];

/** Every A15 fault as [kind, text]. Positions are in plot metres. */
export function scienceQuarterFaults(scene: THREE.Object3D, world: WorldData, terrain: Terrain, obstacles: Obstacle[]): { faults: [string, string][]; summary: string } {
  const faults: [string, string][] = [], expect = (ok: boolean, kind: string, text: string) => { if (!ok) faults.push([kind, text]); };
  const ground = (p: Vec2) => terrain.heightAt(...p), surface = (p: Vec2) => terrain.surfaceHeightAt(...p);
  const collider = new FootprintCollider(world.buildings, terrain, world.entrances), pavement = new PavementIndex(world.paths, world.parking ?? []);
  collider.addObstacles(obstacles);
  const paved = (p: Vec2) => pavement.inPathMask(...p, MASK_ALL_PATHS) || onCourt(...toSite(...p)) || pavement.inParking(...p);
  const nearWall = (p: Vec2, reach = 1.6) => { const [x, z] = toSite(...p); return RETAINING.some(([a, b]) => { const u = b[0] - a[0], v = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * u + (z - a[1]) * v) / (u * u + v * v))); return Math.hypot(x - a[0] - t * u, z - a[1] - t * v) < reach; }); };

  /** What stands at a spot, for the message of a fault. */
  const what = (p: Vec2) => { const near = obstacles.filter(o => [[0, 0], [0.3, 0], [-0.3, 0], [0, 0.3], [0, -0.3]].some(([a, b]) => pointInRing(p[0] + a, p[1] + b, o.footprint))).map(o => `obstacle ${(o.minY ?? 0).toFixed(1)}..${(o.maxY ?? 0).toFixed(1)}`), b = collider.buildingAt(...p); return ` (${[b?.name ?? b?.id, ...near].filter(Boolean).join(", ") || "the edge of a building"})`; };

  // Campus paving on every walk inside Ring Road, and nowhere beyond it
  checkRingRoadPaving(world, inA15, COURTS, expect, { allowCourtFootway: true, scopeRingToArea: true, skipSidewalkRing: true, checkCourts: false });

  // Nothing stands on a road, a bike path or a crossing
  checkRoadObstacles(world, inA15, surface, collider, expect, 3.4);

  const { own } = findAreaFlights(terrain, a15Flights, "A15");
  // Paving beside the open side of a stair stays level right up to it, and does not climb with the treads
  for (const { origin: [e, n], dir: [u, v], half, top, foot, length, landing, ramp } of own) if (!ramp && length > 1) for (const way of [-1, 1]) for (let s = 0.2 - landing; s < length - 0.4; s += 0.3) {
    const [near, away] = [half + 0.1, half + 0.7].map((w): Vec2 => [e + u * s - v * w * way, n + v * s + u * w * way]), tread = s < 0 ? top : top - (top - foot) * s / length, rise = ground(near) - ground(away);
    if (rise > 0.12 && tread - ground(away) - terrain.parkingLift > 0.5 && paved(near) && paved(away) && !nearWall(near, 0.4) && !nearWall(away, 0.4)) { expect(false, "stair side", `paving climbs ${rise.toFixed(2)} m against the steps at ${toSite(...near).map(c => c.toFixed(1))}`); break; }
  }
  const onStairs = (p: Vec2, reach = 1) => inFlights(own, p, reach);
  // Every walk runs on into other paving, a stair or a door
  checkCampusWalkEnds(world, inA15, paved, onStairs, collider, (x, z) => ENTRIES.some(entry => { const { p: [a, b] } = doorAt(entry); return Math.hypot(a - x, b - z) < 2.5; }), expect);

  // The ground is level with every threshold, across the door and two metres out, and nothing stands there
  checkDoorThresholds(world, ENTRIES, entry => ({ ...doorAt(entry), y: entry.y }), surface, paved, collider, expect, { tol: 0.08, raisedDepths: [0.3, 0.6], blockedDetail: what });
  // Climb every stair on the middle and near both sides
  checkCampusStairs(own, surface, ground, collider, expect, {
    skipFlight: f => f.length < 0.05,
    edgeInset: 0.45,
    endPad: 1,
    tolLanding: 0.05,
    maxUp: 0.04,
    maxDown: 0.25,
    tolFoot: 0.22,
    includeSpotOnEndpoints: true,
    blockedDetail: what,
    cornerCheck: ({ top, foot, length }, i, side, at) => {
      if (![0.2, 0.5, 0.8].some(t => { const h = surface(at(length * t, side)); return h > top - (top - foot) * t + 0.3 && h <= top + 0.02; })) return false;
      expect(paved(at(length / 2, side)) || onStairs(at(length / 2, side), 0), "stairs", `${i}: open corner at ${say(at(length / 2, side))}`);
      return true;
    },
    stopWalk: (f, s, p) => s > f.length + 0.2 && ENTRIES.some(q => { const { p: [a, b], out: [m, n] } = doorAt(q), [c, d] = toSite(...p); return Math.abs((c - a) * m + (d - b) * n) < 0.8 && Math.abs((c - a) * n - (d - b) * m) < q.width / 2 + 1; }),
    checkGround: (f, s) => s < f.length,
  });

  // Every route is open, level across and even
  const mapped = checkMappedRoutes(world, inA15, (e, n) => ground([e, n]), (e, n) => surface([e, n]), collider, expect, {
    skipGrade: (_path, p, _end, _drive, r) => onStairs(p, 2.2) || nearWall(p, r + 1.2),
    maxLean: (path, _p, drive) => (path.court ? 0.125 : drive ? 0.095 : 0.12),
    maxClimb: (_path, _p, drive) => (drive ? 0.135 : 0.14),
    blockedDetail: what,
  });
  // Ring Road and the trail beside it do not lean or ripple
  checkRouteRipple(
    world.paths.filter(w => w.name === "Ring Road" || (w.kind === "cycleway" && w.points.length > 30)).map(w => ({
      line: w.points, half: w.kind === "road" ? 3.2 : 1.2, kind: w.kind, minEnd: -1,
      filter: ([e, n], end) => inA15(e, n) && end >= 14 && pointInRing(e, n, A15_RING) === true,
    })),
    ground, expect, { maxLean: 0.03, maxWave: 0.07, faultKind: "ripple" },
  );
  // Courts and lots have no hollows, ridges or steep places
  let spots = 0;
  const inBuilding = (x: number, z: number) => Object.values(A15_PLANS).some(({ volumes }) => volumes.some(v => v.from < 0 && pointInRing(x, z, v.ring)));
  const skipEven = (x: number, z: number) => !inA15(...site(x, z)) || onStairs(site(x, z), 1.6) || nearWall(site(x, z), 2.6);
  COURTS.forEach(({ ring, lawns }, i) => {
    spots += checkEvenGrid(`court ${i}`, ring, (x, z) => pointInRing(x, z, ring) && !lawns?.some(l => pointInRing(x, z, l)) && !inBuilding(x, z), ground, expect, { maxTilt: 0.15, maxBend: 0.13, skip: skipEven });
  });
  for (const [id, ring] of Object.entries(A15_LOTS)) {
    spots += checkEvenGrid(`lot ${id}`, ring.map(p => toSite(...p)), (x, z) => pointInRing(...site(x, z), ring), ground, expect, { maxTilt: 0.06, maxBend: 0.13, skip: skipEven });
  }

  // Furniture leaves the way free
  const clear = makeFurnitureClear(world, pavement, COURTS, inBuilding, onStairs, expect, "walks");
  for (const [x, z] of LAMPS) clear("lamp", x, z, 0.1, true);
  for (const [x, z] of WALK_LIGHTS) clear("low light", x, z, 0.1, true);
  for (const [x, z] of BENCHES) clear("bench", x, z, 0.2, false);
  for (const [x, z] of RACKS) clear("rack", x, z, 0.5, false);

  // The car park shows its marked bays on even ground, and cars in the yards stand level too
  const marked = clearBays(A15_ROWS, pavement, world.buildings), flat = (e: number, n: number) => { const ys = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([u, v]) => ground([e + u * 1.5, n + v * 1.5])); expect(Math.max(...ys) - Math.min(...ys) < 0.24, "bays", `a car stands on uneven ground at ${say([e, n])}`); };
  for (const [id, ring] of Object.entries(A15_LOTS)) expect(marked.filter(b => pointInRing(...b.centre, ring)).length >= 9, "bays", `${id} has ${marked.length} marked bays`);
  for (const b of marked) { expect(b.corners.every(p => pavement.inParking(...p)), "bays", `a bay leaves the asphalt at ${say(b.centre)}`); if (b.car) flat(...b.centre); }
  let yard = 0; for (const { row: { first, last, bays, depth }, cars } of YARD_ROWS) for (let i = 0; i < bays; i++) { const t = (i + 0.5) / bays, x = first[0] + (last[0] - first[0]) * t + depth[0] / 2, z = first[1] + (last[1] - first[1]) * t + depth[1] / 2; yard++; expect(onCourt(x, z), "bays", `a bay of a yard lies on grass at ${x.toFixed(1)},${z.toFixed(1)}`); if (cars.includes(i)) flat(...site(x, z)); }

  // ---- What the user corrected on the walk through A15 ----
  const zone = ZONES.get("A15")!.map(p => toSite(...p)), within = (x: number, z: number) => pointInRing(x, z, zone), drawn = new Drawn(scene, zone);
  // The concrete walls are up to a metre thick on their lower side
  const thickWalls = RETAINING.flatMap(([a, b]): [Vec2, Vec2][] => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, d: Vec2 = [-(b[1] - a[1]) / l * 0.5, (b[0] - a[0]) / l * 0.5]; return [[a, b], [[a[0] + d[0], a[1] + d[1]], [b[0] + d[0], b[1] + d[1]]], [[a[0] - d[0], a[1] - d[1]], [b[0] - d[0], b[1] - d[1]]]]; });
  // Every paving is one clean surface: no scraps of another one, thin strips, dead ends or lumps of the ground
  faults.push(...pavingFaults(scene.userData.paving, terrain, { ring: zone, stairs: [...a13Flights, ...a14Flights, ...a15Flights, ...a16Flights], walls: thickWalls, paths: world.paths, parking: world.parking ?? [],
    closed: (x, z) => collider.buildingAt(...site(x, z)) !== null || ENTRIES.some(e => { const { p: [a, b] } = doorAt(e); return Math.hypot(a - x, b - z) < 2; }), allow: PAVING_ALLOWED }));
  if (scene.userData.paving) faults.push(...sidewalkFaults(scene.userData.paving, world.paths, within).faults, ...walksOverCourts(scene.userData.paving, world.paths, (x, z) => [[0, 0], [20, 0], [-20, 0], [0, 20], [0, -20]].some(([a, b]) => within(x + a, z + b))), ...strayRoutes(scene.userData.paving, world.paths, within, p => onStairs(p, 0.6) || collider.buildingAt(...p) !== null || pavement.inParking(...p)));
  // Soil never hides a walk that runs through its bed. The strip of bark along the Quantum-Nano Centre lies on the edge of its court
  for (const bed of [...BEDS, ...CLAY, MOUND]) for (const { layer, rings } of scene.userData.paving ?? []) if (layer === "surface") {
    const plot = (rings as Vec2[][]).map(r => r.map(q => toSite(...q))), xs = bed.map(q => q[0]), zs = bed.map(q => q[1]), over: Vec2[] = [];
    if (!plot[0].some(([x, z]) => x > Math.min(...xs) - 60 && x < Math.max(...xs) + 60 && z > Math.min(...zs) - 60 && z < Math.max(...zs) + 60)) continue;
    for (let x = Math.min(...xs) + 0.2; x < Math.max(...xs); x += 0.4) for (let z = Math.min(...zs) + 0.2; z < Math.max(...zs); z += 0.4) if ([[0, 0], [0.2, 0], [-0.2, 0], [0, 0.2], [0, -0.2]].every(([u, v]) => pointInRing(x + u, z + v, bed) && plot.filter(r => pointInRing(x + u, z + v, r)).length % 2)) over.push([x, z]);
    expect(over.length < 3, "bed", `soil hides ${(over.length * 0.16).toFixed(1)} m2 of paving at ${over[0]?.map(v => v.toFixed(1)).join(",")}`);
  }
  // Nothing hangs in the air or stands in a lane, and every door leads onto paving that reaches a street
  {
    const atWall = (x: number, z: number) => [[0, 0], [0.8, 0], [-0.8, 0], [0, 0.8], [0, -0.8]].some(([u, v]) => collider.buildingAt(...site(x + u, z + v)) !== null);
    const all = parts(drawn, within), flights = [...a13Flights, ...a14Flights, ...a15Flights, ...a16Flights], grid = pavedGrid(scene.userData.paving ?? [], zone, (world.parking ?? []).map(l => l.footprint.map(p => toSite(...p))), flights);
    faults.push(...hangFaults(drawn, all, terrain, part => !OURS(part)), ...overRoadFaults(all, terrain, (x, z) => grid.lane(x, z) && !atWall(x, z), part => !OURS(part) || part.name.endsWith("-car") || IN_LANE.some(([a, b, c, d]) => { const [l, , t, r, , s] = part.box, x = (l + r) / 2, z = (t + s) / 2; return x > a && x < c && z > b && z < d; })), ...openingFaults(OPENINGS, drawn, terrain, { inside: within, ...grid, raised: (x, z) => onStairs(site(x, z), 0.5) }));
  }
  // The outline of a drive bends evenly and does not zigzag
  // The edge of a lane or yard and its kerb run on with the surface inside them. They bend only out of sight, below a wall, a stair or a building.
  for (const { ring, road } of COURTS) if (road) {
    const turn = Math.sign(ring.reduce((sum, a, i) => { const b = ring[(i + 1) % ring.length]; return sum + a[0] * b[1] - b[0] * a[1]; }, 0)), faults: Vec2[] = [];
    for (const [i, a] of ring.entries()) {
      const b = ring[(i + 1) % ring.length], long = Math.hypot(b[0] - a[0], b[1] - a[1]); if (long < 0.05) continue; const u = (b[0] - a[0]) / long, v = (b[1] - a[1]) / long;
      for (let s = Math.min(0.15, long / 2); s <= long; s += 0.4) {
        const at = (d: number): Vec2 => [a[0] + u * s + v * turn * d, a[1] + v * s - u * turn * d], y = (d: number) => ground(site(...at(d)));
        if (!pointInRing(...at(-1.6), ring) || !pointInRing(...at(-0.8), ring)) continue;
        const slope = (y(-0.8) - y(-1.6)) / 0.8, spans = [-0.4, -0.1, 0.15, 0.3], covered = spans.findIndex(d => onStairs(site(...at(d)), 0.1) || collider.buildingAt(...site(...at(d))) !== null || collider.hit(...site(...at(d)), 0.02, y(-0.8) + terrain.parkingLift + 0.02));
        // What lies beyond the face of a wall is out of sight
        const bend = spans.slice(0, covered < 0 ? 4 : covered).filter(d => Math.min(Math.abs(y(d) - y(-0.8)), Math.abs(y(d) - y(-0.8) - slope * (d + 0.8))) > 0.07);
        if (bend.length && !faults.some(f => Math.hypot(f[0] - at(0)[0], f[1] - at(0)[1]) < 4)) { faults.push(at(0)); expect(false, "kerb", `the edge of a lane bends by ${(y(bend[0]) - y(-0.8) - slope * (bend[0] + 0.8)).toFixed(2)} m at ${at(0).map(c => c.toFixed(1))}`); }
      }
    }
  }
  COURTS.forEach(({ ring, road }, i) => {
    if (!road) return;
    const turn = ring.map((p, k) => { const o = ring[(k + ring.length - 1) % ring.length], n = ring[(k + 1) % ring.length], a = Math.atan2(p[1] - o[1], p[0] - o[0]), b = Math.atan2(n[1] - p[1], n[0] - p[0]); return Math.atan2(Math.sin(b - a), Math.cos(b - a)); });
    ring.forEach((p, k) => { const m = (k + 1) % ring.length, l = Math.hypot(ring[m][0] - p[0], ring[m][1] - p[1]); expect(!(l < 2.5 && turn[k] * turn[m] < 0 && Math.min(Math.abs(turn[k]), Math.abs(turn[m])) > 0.6), "zigzag", `court ${i} jumps sideways by ${l.toFixed(1)} m at ${p[0].toFixed(1)},${p[1].toFixed(1)}`); });
  });
  // No edge line or stroke of a lay-by ends short of the others
  const strokes = a15Paint().filter(s => s.color === LAY_BY_PAINT).flatMap(s => s.quads.map(q => q.map(p => toSite(...p)))).filter(q => LAY_BYS.some(([a, b, c, d]) => q.every(([x, z]) => x > a && x < c && z > b && z < d)));
  const gap = (q: Vec2[], r: Vec2[]) => { let best = Infinity; for (const [s, t] of [[q, r], [r, q]]) for (const [x, z] of s) { if (pointInRing(x, z, t)) return 0; t.forEach(([a, b], i) => { const [c, d] = t[(i + 1) % t.length], u = c - a, v = d - b, k = Math.max(0, Math.min(1, ((x - a) * u + (z - b) * v) / (u * u + v * v || 1))); best = Math.min(best, Math.hypot(x - a - k * u, z - b - k * v)); }); } return best; };
  strokes.forEach((q, i) => expect(strokes.some((r, j) => i !== j && gap(q, r) < 0.02), "paint", `a yellow line of a lay-by touches no other at ${q[0].map(v => v.toFixed(1)).join(",")}`));
  // Nobody falls off a ramp or a raised landing: every drop beside one is railed
  const raised = a15Flights.filter(f => (f.ramp || f.top === f.foot) && f.landing + (f.run ?? 0) > 1.4);
  for (const f of raised) for (let s = -f.landing + 0.25; s < (f.run ?? 0); s += 0.25) for (const way of [-1, 1]) {
    const spot = (t: number, d = 0): Vec2 => site(f.x + f.dx * (s + d) - f.dz * t, f.z + f.dz * (s + d) + f.dx * t), y = surface(spot(way * (f.width / 2 - 0.3))), off = surface(spot(way * (f.width / 2 + 0.35)));
    if (y - off > 0.4) expect([0, 0.15, 0.3].some(d => collider.hit(...spot(way * (f.width / 2 - 0.1 + d)), 0.2, y + 0.3)), "rail", `an open edge ${(100 * (y - off)).toFixed(0)} cm high at ${say(spot(way * f.width / 2))}`);
  }
  // The ramp of Needles Hall is one piece from the ground to the door
  { let last = NaN; for (const [i, q] of RAMP_WAY.slice(1).entries()) { const p = RAMP_WAY[i], l = Math.hypot(q[0] - p[0], q[1] - p[1]); for (let s = 0; s < l; s += 0.1) { const at = site(p[0] + (q[0] - p[0]) * s / l, p[1] + (q[1] - p[1]) * s / l), y = surface(at); expect(!(Math.abs(y - last) > 0.04), "ramp", `a ${(100 * (y - last)).toFixed(0)} cm step at ${say(at)}`); expect(!collider.hit(...at, 0.3, y + 0.3), "ramp", `blocked at ${say(at)}${what(at)}`); last = y; } } }
  // The footbridge over the creek carries a rider from path to path, and rails keep them on it
  for (const [a, b, half] of CREEK_BRIDGES) {
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]), u: Vec2 = [(b[0] - a[0]) / l, (b[1] - a[1]) / l], at = (s: number, t = 0): Vec2 => [a[0] + u[0] * s - u[1] * t, a[1] + u[1] * s + u[0] * t];
    for (const t of [-half * 0.6, 0, half * 0.6]) { let last = NaN; for (let s = -2; s <= l + 2; s += 0.1) { const y = terrain.surfaceHeightAt(...at(s, t), Number.isNaN(last) ? undefined : last); expect(!(Math.abs(y - last) > 0.08), "bridge", `a ${(100 * (y - last)).toFixed(0)} cm step at ${say(at(s, t))}`); expect(!collider.hit(...at(s, t), 0.3, y + 0.25), "bridge", `blocked at ${say(at(s, t))}`); last = y; } }
    for (let s = 0.5; s < l; s += 0.5) { const [x, z] = toSite(...at(s)), y = terrain.surfaceHeightAt(...at(s), 99), ys = drawn.column(x, z); expect(ys.some(q => Math.abs(q - y) < 0.12), "bridge", `the deck drawn at ${say(at(s))} is not where one walks`); expect(ys.some(q => q < y - 0.45 && q > y - 1.4), "bridge", `the slab at ${say(at(s))} is too thin`); for (const w of [-1, 1]) expect(collider.hit(...at(s, w * half), 0.25, y + 0.3), "bridge", `no rail at ${say(at(s, w * half))}`); }
    // No path runs on below the deck
    for (const layer of scene.userData.paving ?? []) if (layer.layer === "surface") for (let s = 1; s < l - 1; s += 0.5) expect(!pointInRing(...at(s), layer.rings[0]) || layer.rings.slice(1).some((h: Vec2[]) => pointInRing(...at(s), h)), "bridge", `paving below the deck at ${say(at(s))}`);
  }
  // Tables and benches of the round shelter stand clear of its pillars, and the machine beside the building site clear of the fence
  for (const [x, z] of SHELTER_POSTS) for (let k = 0; k < 12; k++) { const p: Vec2 = [x + 0.24 * Math.cos(k * Math.PI / 6), z + 0.24 * Math.sin(k * Math.PI / 6)], y = ground(site(...p)); expect(!drawn.column(...p).some(h => h > y + 0.25 && h < y + 1.2), "overlap", `a bench runs into the pillar at ${x.toFixed(1)},${z.toFixed(1)}`); }
  for (const { line } of SITE_FENCES) line.slice(1).forEach(([c, d], i) => { const [a, b] = line[i], l = Math.hypot(c - a, d - b), n = Math.ceil(l / 0.3); for (let k = 2; k <= n - 2; k++) { const x = a + (c - a) * k / n, z = b + (d - b) * k / n; if (!within(x, z)) continue; const y = ground(site(x, z)), side: Vec2 = [-(d - b) / l * 0.2, (c - a) / l * 0.2]; expect(![1, -1].some(w => drawn.column(x + side[0] * w, z + side[1] * w).some(h => h > y + 0.3 && h < y + 2.4)), "overlap", `something stands in the fence at ${x.toFixed(1)},${z.toFixed(1)}`); } });
  // Under the sail there is a floor with tables on it
  { const [a, b, c, d] = SAIL_FLOOR, y = A15_DATUM + 0.1; for (const [x, z] of [[a + 0.5, b + 0.5], [c - 0.5, d - 0.5], [(a + c) / 2, b + 1]] as Vec2[]) expect(Math.abs(surface(site(x, z)) - y) < 0.03, "sail", `no floor at ${x.toFixed(1)},${z.toFixed(1)}`); let tables = 0; for (let x = a; x < c; x += 0.4) for (let z = b; z < d; z += 0.4) if (drawn.column(x, z).some(h => h > y + 0.6 && h < y + 0.9)) tables++; expect(tables > 20, "sail", "there are no tables under the sail"); }

  // Each building stands once, is solid and is closed on top at the height of its volumes
  const built = scene.getObjectByName("student-science-landmarks");
  if (!built) { expect(false, "building", "the A15 buildings are missing"); return { faults, summary: "ground only" }; }
  scene.updateMatrixWorld(true);
  const roofs = checkVolumeBuildings(built, world, A15_PLANS, collider, ground, expect, { tolLow: 1.3, capHitAbove: 6 });
  // Concrete walls round the dock and the sunken court, the lawn wall and the upright panels: solid, and as high as they should be [x, z, top above the entrances]
  const upright: [Vec2, number][] = [[hall(-176.1, -6), 0], [hall(-176.1, -25), 0], [hall(-170, -28.6), 0], [hall(-161.9, 4), 0], [[1.3, 148], 1.3], [[-3, 140.4], 1.3], [[-9, 140.4], 1.3], [[-12.2, 141.5], 1.3], [hall(-227.6, -40), -1.2], [[-54.15, 78.85], 3], [[-91.28, -146.25], 1], [[19.7, -81.3], 1.2], [[-21.8, -59.5], 0.7], [[-26.1, -63], 0.7], [[-29.8, -57.9], 7], [[-40, -79.85], 0], [[13, -145.65], 4], [[-9.2, -148.3], 4], [[107, -43.5], 0.4], [[-25.35, 129.8], 1.3], [[-37.75, 135.9], 1.3]];
  for (const [[x, z], top] of upright) { const [e, n] = site(x, z), high = Math.max(-99, ...obstacles.filter(o => pointInRing(e, n, o.footprint)).map(o => o.maxY ?? 99)) - A15_DATUM; expect(high > top - 0.1, "wall", `at ${x.toFixed(1)},${z.toFixed(1)} is ${high.toFixed(1)} m high, not ${top}`); }
  return { faults, summary: `${ENTRIES.length} doors, ${own.length} stairs, ${mapped} route points, ${spots} court and lot spots, ${marked.length + yard} bays, ${roofs} roofs, ${upright.length} walls and ${A15_BUILDINGS.size} buildings` };
}

export function checkScienceQuarter(scene: THREE.Object3D, world: WorldData, terrain: Terrain, obstacles: Obstacle[]): void {
  assertAreaFaults("A15", scienceQuarterFaults(scene, world, terrain, obstacles));
}
