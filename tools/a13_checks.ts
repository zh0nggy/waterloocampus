import * as THREE from "three";
import type { Vec2, WorldData } from "@wc/shared";
import { site, toSite } from "../client/src/a05Site";
import { GROUND } from "../client/src/a13Levels";
import { A13_BUILDINGS, A13_DATUM, A13_PLANS, PAS } from "../client/src/a13Plans";
import { A13_LOTS, A13_ROWS, a13Flights, COURTS, ENTRIES, FOOTBRIDGES, inA13, LAYBYS, onCourt, RETAINING, SPOTS } from "../client/src/a13Site";
import { a14Flights, onCourt as onQuadCourt, onQuadSteps, outward, RETAINING as EAST_WALLS } from "../client/src/a14Site";
import { a15Flights, RETAINING as WEST_WALLS } from "../client/src/a15Site";
import { a16Flights } from "../client/src/a16Site";
import { clearBays } from "../client/src/a02Lots";
import { FootprintCollider, type Obstacle } from "../client/src/collision";
import { BENCHES, LAMPS, PLANTED } from "../client/src/landmarks/a13Grounds";
import { BEDS, BRIDGEHEAD, DOCK, dockAt, LAWNS, PAS_TERRACE, RACKS } from "../client/src/a13Site";
import { ZONES } from "../client/src/zones";
import { OPENINGS } from "../client/src/landmarks/a04Walls";
import { hangFaults, openingFaults, overRoadFaults, parts, pavedGrid, type Part } from "./part_checks";
import { pavingFaults } from "./paving_checks";
import { bridgeFaults, curbScraps, curbSteps, Drawn, floatFaults, foldFaults, paleStubs, reachFaults, sidewalkFaults, strayRoutes, windowFaults } from "./structure_checks";
import { MASK_ALL_PATHS, PavementIndex, pointInRing } from "../client/src/pavement";
import type { Terrain } from "../client/src/terrain";
import {
  assertAreaFaults, checkCampusStairs, checkCampusWalkEnds, checkDoorThresholds, checkEvenGrid, checkLawnEdges,
  checkMappedRoutes, checkNoRimLoopWalks, checkRingRoadPaving, checkRoadObstacles, checkVolumeBuildings,
  findAreaFlights, inFlights, makeFurnitureClear, sayPlot as say,
} from "./area_check_helpers";

/** Narrow strips, ends and slopes that are meant to be there: [x, z, radius, why]. */
const MEANT: [number, number, number, string][] = [
  [-112.5, 290.4, 3, "bricks between the planters and the sidewalk west of Environment 3"], [-120, 312, 5, "the same bricks further south"], [182, 334, 3, "the edge between a stair and the wall of South Campus Hall"],
  [-152.2, 599, 1.5, "the trail runs into the side of the drive at its corner"], [-61.6, 262.8, 2, "the yard drive ends level with the shed"], [44.9, 244, 2, "the seat steps of the quad"], [205.3, 285, 2, "the slab at the foot of the stair from the footbridge"],
];

/** Tree crowns surround their trunks without touching them, and the neighbours check their own buildings. */
const FLYING = ({ name }: Part) => /foliage|wire|engineering-quad|student-science|north-campus/.test(name);
/** The three posts at the raised sill of the loading door on the dock of South Campus Hall. */
const IN_LANE = ({ box: [a, , c, d, , f] }: Part) => a > 195.6 && d < 196.4 && c > 293 && f < 299;

const PAS_ID = "w43250606";

/** Every A13 fault as [kind, text]. Positions are in plot metres. */
export function southCampusFaults(scene: THREE.Object3D, world: WorldData, terrain: Terrain, obstacles: Obstacle[]): { faults: [string, string][]; summary: string } {
  let edges = 0;
  const faults: [string, string][] = [], expect = (ok: boolean, kind: string, text: string) => { if (!ok) faults.push([kind, text]); };
  const ground = (p: Vec2) => terrain.heightAt(...p), surface = (p: Vec2) => terrain.surfaceHeightAt(...p);
  const collider = new FootprintCollider(world.buildings, terrain, world.entrances), pavement = new PavementIndex(world.paths, world.parking ?? []);
  collider.addObstacles(obstacles);
  // Walks on campus have a paving of their own: slabs, setts, bricks, planks or herringbone. Only the concrete and worn asphalt that were seen there stay plain
  checkRingRoadPaving(world, inA13, COURTS, expect);
  // Nothing stands on a road, a bike path or a crossing
  checkRoadObstacles(world, inA13, surface, collider, expect, 3.6);
  // Ground and slabs stay below the treads of every stair
  for (const { origin: [e, n], dir: [u, v], half, steps, ramp } of terrain.a05Steps?.flights ?? []) if ((inA13(e, n) || a13Flights.some(f => Math.hypot(site(f.x, f.z)[0] - e, site(f.x, f.z)[1] - n) < 0.05)) && !ramp) for (const { s0, s1, y } of steps.slice(1)) for (const w of [-half * 0.95, -half / 2, 0, half / 2, half * 0.95]) for (const s of [s0 + 0.04, (s0 + s1) / 2, s1 - 0.04]) {
    const p: Vec2 = [e + s * u - w * v, n + s * v + w * u]; expect(ground(p) <= y + 0.03, "tread", `the ground stands ${Math.round((ground(p) - y) * 100)} cm over a tread at ${say(p)}`);
  }
  // Levels measured in the reference
  for (const [x, z, y] of SPOTS) { const p = site(x, z), off = surface(p) - (y + A13_DATUM); if (inA13(...p) && !collider.buildingAt(...p)) expect(Math.abs(off) < 0.5, "level", `${off.toFixed(2)} m from its measured level at ${x},${z}`); }
  const paved = (p: Vec2) => pavement.inPathMask(...p, MASK_ALL_PATHS) || onCourt(...toSite(...p)) || onQuadCourt(...toSite(...p)) || pavement.inParking(...p);
  const { own } = findAreaFlights(terrain, a13Flights, "A13");
  const onStairs = (p: Vec2, reach = 1) => inFlights(own, p, reach);

  // Every walk on campus runs on into other paving, a stair or a door
  checkCampusWalkEnds(world, inA13, paved, onStairs, collider, (x, z) => ENTRIES.some(({ at: [a, b] }) => Math.hypot(a - x, b - z) < 2.5), expect, true);

  // The ground is level with every threshold, across the door and two metres out, and nothing stands there.
  checkDoorThresholds(world, ENTRIES, ({ at, y, face }) => ({ p: at, out: outward(face), y: y + A13_DATUM }), surface, paved, collider, expect);
  // Walls that reach the ground. Upper floors stand out over some walks.
  const inBuilding = (x: number, z: number) => Object.values(A13_PLANS).some(({ volumes }) => volumes.some(v => v.from < 0 && pointInRing(x, z, v.ring)));
  // Climb every stair on the middle and near both sides, from the landing to the walk below.
  checkCampusStairs(own, surface, ground, collider, expect, {
    skipFlight: f => f.top === f.foot,
    stopWalk: (f, s, p) => s > f.length && inBuilding(...toSite(...p)),
    allowBlocked: (f, s) => s > f.length - 0.4,
  });
  // How steep the measured ground is. Banks that Hanzpo has too may stay as steep as they are there.
  const { x: gx, z: gz, step: grid, rows } = GROUND, known = (x: number, z: number) => { const i = Math.max(0, Math.min(rows[0].length - 2, Math.floor((x - gx) / grid))), j = Math.max(0, Math.min(rows.length - 2, Math.floor((z - gz) / grid))), a = (x - gx) / grid - i, b = (z - gz) / grid - j; return (rows[j][i] * (1 - a) + rows[j][i + 1] * a) * (1 - b) + (rows[j + 1][i] * (1 - a) + rows[j + 1][i + 1] * a) * b; };
  const bank = (x: number, z: number) => Math.max(...[[0, 0], [1.5, 0], [-1.5, 0], [0, 1.5], [0, -1.5]].map(([a, b]) => Math.hypot(known(x + a + 1.5, z + b) - known(x + a - 1.5, z + b), known(x + a, z + b + 1.5) - known(x + a, z + b - 1.5)) / 3)) * 1.15 + 0.01;
  // Every route is open, level across and even.
  const deck = (p: Vec2) => FOOTBRIDGES.some(({ a, b, half }) => { const [x, z] = toSite(...p); return Math.abs(x - a[0]) < half + 1 && z > a[1] - 0.5 && z < b[1] + 0.5; });
  const mapped = checkMappedRoutes(world, inA13, (e, n) => ground([e, n]), (e, n) => surface([e, n]), collider, expect, {
    skipBlock: (_path, p) => deck(p),
    skipGrade: (_path, p) => onStairs(p, 2.2),
    maxLean: (path, _p, drive) => (path.court ? 0.11 : drive ? 0.12 : 0.15),
    maxClimb: (_path, p, drive) => Math.max(drive ? 0.12 : 0.15, Math.min(0.2, bank(...toSite(...p)))),
  });
  // The outline of a paved area is not a walk round its rim
  checkNoRimLoopWalks(world, inA13, expect);
  // Courts and lots have no hollows, ridges or steep places.
  let spots = 0;
  const skipEven = (x: number, z: number) => onStairs(site(x, z), 1.6) || RETAINING.some(([[a, b], [c, d]]) => x > Math.min(a, c) - 1.4 && x < Math.max(a, c) + 1.4 && z > Math.min(b, d) - 1.4 && z < Math.max(b, d) + 1.4);
  COURTS.forEach(({ ring, lawns }, i) => {
    spots += checkEvenGrid(`court ${i}`, ring, (x, z) => pointInRing(x, z, ring) && !lawns?.some(l => pointInRing(x, z, l)) && !inBuilding(x, z), ground, expect, { maxTilt: (x, z) => Math.max(0.16, Math.min(0.16 * 1.6, bank(x, z))), maxBend: 0.15, skip: skipEven });
  });
  for (const [id, ring] of Object.entries(A13_LOTS)) {
    const slope = A13_ROWS.some(r => pointInRing(...site(r.first[0], r.first[1]), ring)) ? 0.07 : 0.1;
    spots += checkEvenGrid(`lot ${id}`, ring.map(p => toSite(...p)), (x, z) => pointInRing(...site(x, z), ring), ground, expect, { maxTilt: (x, z) => Math.max(slope, Math.min(slope * 1.6, bank(x, z))), maxBend: 0.15, skip: skipEven });
  }

  // One paving wins wherever ways meet, and no lump of the ground shows in any of them, in the whole quarter as the game draws it
  faults.push(...pavingFaults(scene.userData.paving, terrain, { ring: ZONES.get("A13")!.map(p => toSite(...p)), stairs: [...a13Flights, ...a14Flights, ...a15Flights, ...a16Flights], walls: [...RETAINING, ...EAST_WALLS, ...WEST_WALLS], paths: world.paths, parking: world.parking ?? [], closed: (x, z) => FOOTBRIDGES.some(({ a, b, half }) => Math.abs(x - a[0]) < half + 1 && z > a[1] - 1 && z < b[1] + 1) || collider.buildingAt(...site(x, z)) !== null || ENTRIES.some(({ at: [a, b] }) => Math.hypot(a - x, b - z) < 2), allow: MEANT }));
  // Racks stand on level ground, and shrubs with their whole spread on soil
  for (const [x, z, dx, dz, n] of RACKS) { const ys: number[] = []; for (const u of [-1, 0, 1]) for (const v of [-0.9, 0, 0.9]) ys.push(ground(site(x - dz * u * n * 0.4 + dx * v, z + dx * u * n * 0.4 + dz * v))); expect(Math.max(...ys) - Math.min(...ys) < 0.06, "rack", `the rack at ${x},${z} stands on ground that falls ${(100 * (Math.max(...ys) - Math.min(...ys))).toFixed(0)} cm`); }
  expect(PLANTED.length > 100, "shrub", `only ${PLANTED.length} shrubs are planted`);
  // Two flights that start at one spot are taken for each other, and one of them would lose its rails
  a13Flights.forEach((f, i) => a13Flights.slice(0, i).forEach(g => expect(Math.hypot(f.x - g.x, f.z - g.z) > 0.02 || Math.abs(f.top - g.top) > 0.01, "rails", `two flights start at ${f.x.toFixed(1)},${f.z.toFixed(1)}`)));
  // No bed is left as bare soil: each one has a shrub for every few square metres
  for (const bed of BEDS) { const area = Math.abs(bed.reduce((sum, [x, z], i) => { const [u, v] = bed[(i + 1) % bed.length]; return sum + x * v - u * z; }, 0)) / 2, n = PLANTED.filter(([x, z]) => pointInRing(x, z, bed)).length; expect(area < 6 || n >= area / 12, "bed", `the bed of ${area.toFixed(0)} m2 at ${bed[0].map(v => v.toFixed(1)).join(",")} has ${n} shrubs`); }
  // A car or a small truck fits through the garage below the terrace of Minota Hagey, all the way in from the lane
  for (const d of [5.8, 7, 9, 11]) for (const side of [-1.6, 0, 1.6]) { const high = DOCK.top + A13_DATUM - 0.42 - ground(site(...dockAt((DOCK.from + DOCK.to) / 2 + side, d))); expect(high > 2.6, "garage", `the garage of Minota Hagey is ${high.toFixed(2)} m high seen from ${d} m`); }
  for (const [x, z, r] of PLANTED) expect([0, 1, 2, 3, 4, 5, 6, 7].every(i => { const u = x + r * Math.cos(i * Math.PI / 4), v = z + r * Math.sin(i * Math.PI / 4); return [...BEDS, ...LAWNS].some(b => pointInRing(u, v, b)) && !onCourt(u, v); }), "shrub", `a shrub at ${x.toFixed(1)},${z.toFixed(1)} leaves its bed`);

  // Lamps and seats leave the way free. Trees stay out of the paving, the lots and the walls.
  const clear = makeFurnitureClear(world, pavement, COURTS, inBuilding, onStairs, expect, "mask");
  for (const [x, z] of LAMPS) clear("lamp", x, z, 0.15, MASK_ALL_PATHS);
  for (const [x, z] of BENCHES) clear("bench", x, z, 0.2, MASK_ALL_PATHS);
  for (const [x, z] of RACKS) clear("rack", x, z, 0.5, MASK_ALL_PATHS);
  // Every car park shows its marked bays, about a third of them taken, on even ground.
  const marked = clearBays(A13_ROWS, pavement, world.buildings);
  for (const [id, ring] of Object.entries(A13_LOTS)) {
    const own = marked.filter(b => pointInRing(...b.centre, ring)), taken = own.filter(b => b.car);
    if (!A13_ROWS.some(r => pointInRing(...site((r.first[0] + r.last[0]) / 2 + r.depth[0] / 2, (r.first[1] + r.last[1]) / 2 + r.depth[1] / 2), ring))) continue; // The drive up to PAS is mapped as a car park
    expect(own.length >= 3, "bays", `${id} has ${own.length} marked bays`);
    for (const b of own) expect(b.corners.every(p => pavement.inParking(...p)), "bays", `a bay of ${id} leaves the asphalt at ${toSite(...b.centre).map(v => v.toFixed(1))}`);
    for (const { centre: [e, n] } of taken) { const ys = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([u, v]) => ground([e + u * 1.5, n + v * 1.5])); expect(Math.max(...ys) - Math.min(...ys) < 0.24, "bays", `a car of ${id} stands on uneven ground`); }
  }
  { const share = marked.filter(b => b.car).length / marked.length; expect(share > 0.18 && share < 0.45, "bays", `${(100 * share).toFixed(0)}% of the bays are taken`); }

  // The lay-bys for buses beside Ring Road are asphalt up to their kerb, and both crossings by the Environment buildings run over the road
  for (const { line } of LAYBYS) for (const [a, b] of line) { const p = site((a[0] + b[0]) / 2, (a[1] + b[1]) / 2); expect(paved(p), "lay-by", `no asphalt in the lay-by at ${say(p)}`); }
  for (const [x, z] of [[-114.6, 269.7], [-120.6, 281.6]]) expect(world.paths.some(p => p.kind === "crossing" && p.points.some((b, i) => { const a = p.points[i - 1]; if (!a) return false; const q = site(x, z), u = b[0] - a[0], v = b[1] - a[1], t = Math.max(0, Math.min(1, ((q[0] - a[0]) * u + (q[1] - a[1]) * v) / (u * u + v * v || 1))); return Math.hypot(q[0] - a[0] - t * u, q[1] - a[1] - t * v) < 2; })), "crossing", `no crossing over Ring Road at ${x},${z}`);
  // Shrubs stay off the banks
  for (const [x, z] of PLANTED) { const ys = [[0.7, 0], [-0.7, 0], [0, 0.7], [0, -0.7]].map(([u, v]) => ground(site(x + u, z + v))); expect(Math.max(...ys) - Math.min(...ys) < 0.45, "shrub", `a shrub at ${x.toFixed(1)},${z.toFixed(1)} climbs a bank`); }
  // Buildings, bridges and platforms, with the checks that every area shares
  const zone = ZONES.get("A13")!.map(p => toSite(...p)), drawn = new Drawn(scene, zone, 20);
  { const within = (x: number, z: number) => pointInRing(x, z, zone);
    faults.push(...windowFaults(drawn, terrain, within), ...sidewalkFaults(scene.userData.paving, world.paths, within).faults,
      ...floatFaults(drawn, terrain, world.buildings.filter(b => !((b.minHeight ?? 0) > 1) && b.footprint.every(p => inA13(...p))).map(b => ({ name: b.name ?? b.id, ring: b.footprint.map(p => toSite(...p)) }))),
      ...bridgeFaults(drawn, terrain, collider, FOOTBRIDGES.map(f => ({ ...f, y0: f.y0 + A13_DATUM, y1: f.y1 + A13_DATUM })), world.paths, [...ENTRIES.map(e => e.at), ...FOOTBRIDGES.flatMap(f => [f.a, f.b].filter(p => FOOTBRIDGES.some(o => o !== f && [o.a, o.b].some(q => Math.hypot(p[0] - q[0], p[1] - q[1]) < 0.1)))), [207.5, BRIDGEHEAD], [5.1, 343], [208.45, 301.9]]),
      ...reachFaults(terrain, collider, [-28, 392], PAS_TERRACE.slice(0, 1).concat(PAS_TERRACE.slice(5)).map(([a, b, c, d]): [number, number, number, string] => [(a + c) / 2, (b + d) / 2, 2.425 + A13_DATUM, "the roof of PAS"])),
      ...reachFaults(terrain, collider, [-31, 488.5], PAS_TERRACE.slice(1, 5).map(([a, b, c, d]): [number, number, number, string] => [(a + c) / 2, (b + d) / 2, 2.425 + A13_DATUM, "the south roof of PAS"])),
      ...reachFaults(terrain, collider, dockAt(18.6, 2.8), [[...dockAt(8, 2.5), DOCK.top + A13_DATUM, "the terrace on the dock of Minota Hagey"]])); }
  const zoneBox = [Math.min(...zone.map(p => p[0])) - 15, Math.min(...zone.map(p => p[1])) - 15, Math.max(...zone.map(p => p[0])) + 15, Math.max(...zone.map(p => p[1])) + 15];
  // Footbridges carry their own rails and posts over a lane, and the frame of a garage door lies over the asphalt that runs in under it
  const beside = (x: number, z: number) => FOOTBRIDGES.some(({ a, b, half }) => { const u = b[0] - a[0], v = b[1] - a[1], l = Math.hypot(u, v), s = ((x - a[0]) * u + (z - a[1]) * v) / l; return s > -4 && s < l + 4 && Math.abs((x - a[0]) * v - (z - a[1]) * u) / l < half + 0.6; }) || [[0, 0], [0.7, 0], [-0.7, 0], [0, 0.7], [0, -0.7]].some(([a, c]) => inBuilding(x + a, z + c));
  // Nothing hangs in the air or stands in a lane, every door leads onto paving that reaches a street, and no wall beside one is open
  { const inside = (x: number, z: number) => pointInRing(x, z, zone), all = parts(drawn, (x, z) => x > zoneBox[0] && x < zoneBox[2] && z > zoneBox[1] && z < zoneBox[3]), ours = ({ box: [a, , c, d, , f] }: Part) => inside((a + d) / 2, (c + f) / 2), grid = pavedGrid(scene.userData.paving ?? [], zone, (world.parking ?? []).map(l => l.footprint.map(p => toSite(...p))), [...a13Flights, ...a14Flights, ...a15Flights, ...a16Flights]);
    faults.push(...hangFaults(drawn, all, terrain, part => !ours(part) || FLYING(part)), ...overRoadFaults(all.filter(ours), terrain, (x, z) => grid.lane(x, z) && !beside(x, z), part => FLYING(part) || IN_LANE(part)), ...openingFaults(OPENINGS, drawn, terrain, { inside, ...grid, raised: (x, z) => onStairs(site(x, z), 0.5) || inBuilding(x, z) }), // A door over the ground floor opens onto a roof
      ...curbScraps(scene.userData.paving ?? [], inside), ...foldFaults(scene.userData.paving ?? [], inside), ...curbSteps(scene.userData.paving ?? [], inside),
      ...paleStubs(scene.userData.paving ?? [], world.paths, inside).faults,
      ...strayRoutes(scene.userData.paving ?? [], world.paths, inside, p => onStairs(p, 0.6) || onQuadSteps(...toSite(...p), 1) || collider.buildingAt(...p) !== null || pavement.inParking(...p))); }
  // Footbridges carry people from end to end, with room to walk or drive below them
  for (const { a, b, y0, y1 } of FOOTBRIDGES) { const len = Math.hypot(b[0] - a[0], b[1] - a[1]); for (let s = 0.6; s < len - 0.6; s += 0.5) { const p = site(a[0] + (b[0] - a[0]) * s / len, a[1] + (b[1] - a[1]) * s / len), y = y0 + (y1 - y0) * s / len + A13_DATUM; expect(!collider.hit(...p, 0.3, y + 0.25), "bridge", `blocked at ${say(p)}`); } }

  // Each building stands once, is solid and is closed on top at the height of its volumes.
  const built = scene.getObjectByName("south-campus-landmarks"), down = new THREE.Raycaster();
  if (!built) { expect(false, "building", "the A13 buildings are missing"); return { faults, summary: "ground only" }; }
  scene.updateMatrixWorld(true);
  const topAt = (object: THREE.Object3D, [e, n]: Vec2) => { down.set(new THREE.Vector3(e, 60, -n), new THREE.Vector3(0, -1, 0)); return down.intersectObject(object, true)[0]?.point.y ?? -Infinity; };
  // Every door shows on the outside of its wall
  for (const { b, at: [x, z], y: sill, face } of ENTRIES) {
    const y = sill + A13_DATUM;
    const [u, v] = outward(face), p = site(x + u * 1.5, z + v * 1.5), q = site(x, z), way = new THREE.Vector3(q[0] - p[0], 0, p[1] - q[1]).normalize();
    const hit = new THREE.Raycaster(new THREE.Vector3(p[0], y + 1.2, -p[1]), way, 0, 3).intersectObject(built, true)[0];
    expect(hit !== undefined && /trim|glass|metal/.test(hit.object.name) && Math.abs(hit.distance - 1.5) < 0.4, "door", `${b} ${face} at ${x},${z} is hidden behind ${hit?.object.name ?? "nothing"} at ${hit?.distance.toFixed(2)} m`);
  }
  // The shelter at South Campus Hall stands behind the sidewalk
  { const p = site(154, 369); let top = -Infinity; scene.traverse(o => { if (/street|bus|grt/i.test(o.name) && (o as THREE.Mesh).isMesh) top = Math.max(top, ...[[0, 0], [0.4, 0], [0, 0.4], [-0.4, 0], [0, -0.4]].map(([a, c]) => topAt(o, [p[0] + a, p[1] + c]))); }); expect(top > ground(p) + 1.8 && top < ground(p) + 4, "shelter", `nothing covers the stop at South Campus Hall (${(top - ground(p)).toFixed(1)} m)`); }
  // Lawn meets campus paving level: beside an open edge the drawn grass is no lower than a few centimetres
  edges = checkLawnEdges(scene, terrain, COURTS, inA13, paved, inBuilding, onStairs, topAt, expect, {
    skipEdge: at => {
      const floor = ground(site(...at(0.15))) + terrain.parkingLift;
      return drawn.column(...at(0.15), "paths-surfaces").some(y => Math.abs(y - floor) < 0.05);
    },
  });
  const roofs = checkVolumeBuildings(built, world, A13_PLANS, collider, ground, expect, {
    skipVolume: (id, x, z) => id === PAS_ID && pointInRing(x, z, PAS.court),
    highestOf: (_id, _vols, x, z) => Math.max(...Object.values(A13_PLANS).flatMap(p => p.volumes).filter(v => pointInRing(x, z, v.ring)).map(v => v.to)),
    maxRoofOver: 5,
  });
  return { faults, summary: `${ENTRIES.length} doors, ${own.length} stairs, ${mapped} route points, ${spots} court and lot spots, ${marked.length} bays, ${edges} lawn edges, ${roofs} roofs and ${A13_BUILDINGS.size} buildings` };
}

export function checkSouthCampus(scene: THREE.Object3D, world: WorldData, terrain: Terrain, obstacles: Obstacle[]): void {
  assertAreaFaults("A13", southCampusFaults(scene, world, terrain, obstacles));
}
