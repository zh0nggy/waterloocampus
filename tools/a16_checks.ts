import assert from "node:assert/strict";
import * as THREE from "three";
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
import { insideRingRoad, isCampusSurface } from "../client/src/campusPaving";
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

const say = (p: Vec2) => toSite(...p).map(v => v.toFixed(1)).join(",");
/** Points along a line, with its direction and distance to the nearer end. */
function* trace(points: Vec2[], step = 0.5): Generator<{ p: Vec2; u: Vec2; end: number }> {
  const spans = points.slice(1).map((b, i) => Math.hypot(b[0] - points[i][0], b[1] - points[i][1])), total = spans.reduce((a, l) => a + l, 0);
  let past = 0;
  for (let i = 0; i < spans.length; past += spans[i++]) {
    const [a, b] = [points[i], points[i + 1]], u: Vec2 = [(b[0] - a[0]) / spans[i], (b[1] - a[1]) / spans[i]];
    for (let s = 0; s < spans[i]; s += step) yield { p: [a[0] + u[0] * s, a[1] + u[1] * s], u, end: Math.min(past + s, total - past - s) };
  }
}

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
  for (const p of world.paths) if (p.kind === "footway" && !p.bridge && p.points.every(q => inA16(...q) && insideRingRoad(...toSite(...q)))) expect(p.surface !== undefined || p.court === true, "paving", `a walk without campus paving at ${say(p.points[0])}`);
  for (const p of world.paths) if (isCampusSurface(p.surface) && p.points.some(q => inA16(...q))) for (const q of p.points) expect(insideRingRoad(...toSite(...q)), "ring", `campus paving beyond Ring Road at ${say(q)}`);
  for (const { ring, color, road } of COURTS) if (!road && color !== undefined && color !== BIKE) for (const q of ring) expect(insideRingRoad(...q), "ring", `campus paving beyond Ring Road at ${q}`);
  // Nothing stands on a road, a bike path or a crossing
  for (const w of world.paths) if (!w.bridge && ["road", "arterial", "cycleway", "crossing"].includes(w.kind)) for (const { p, u, end } of trace(w.points, 0.4)) if (inA16(...p) && end > 0.3) for (const side of w.kind === "road" ? [-3.4, -1.8, 0, 1.8, 3.4] : [-0.8, 0, 0.8]) {
    const q: Vec2 = [p[0] - u[1] * side, p[1] + u[0] * side]; expect(!collider.hit(...q, 0.1, surface(q) + 0.25), "road", `something stands on a ${w.kind} at ${say(q)}`);
  }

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

  const steps = terrain.a05Steps?.flights ?? [], first = steps.findIndex(f => { const [x, z] = toSite(...f.origin); return Math.hypot(x - a16Flights[0].x, z - a16Flights[0].z) < 0.05; });
  assert(first >= 0, "Missing A16 stairs");
  const own = steps.slice(first, first + a16Flights.length);
  const onStairs = (p: Vec2, reach = 1) => own.some(({ origin: [x, y], dir: [u, v], half, length, landing }) => { const a = (p[0] - x) * u + (p[1] - y) * v, s = Math.abs(-(p[0] - x) * v + (p[1] - y) * u); return a > -landing - reach && a < length + reach && s < half + reach; });
  // Every walk runs on into other paving, a stair or a door
  for (const { kind, bridge, points } of world.paths) if ((kind === "footway" || kind === "sidewalk") && !bridge) for (const [p, q] of [[points[0], points[1]], [points[points.length - 1], points[points.length - 2]]]) {
    if (!inA16(...p)) continue;
    const len = Math.hypot(p[0] - q[0], p[1] - q[1]) || 1, on = (d: number, s = 0): Vec2 => [p[0] + (p[0] - q[0]) / len * d - (p[1] - q[1]) / len * s, p[1] + (p[1] - q[1]) / len * d + (p[0] - q[0]) / len * s];
    const [x, z] = toSite(...p), door = ENTRIES.some(({ at: [a, b] }) => Math.hypot(a - x, b - z) < 2.5);
    const met = door || onStairs(p, 0.8) || [0.5, 1].some(d => paved(on(d)) || onStairs(on(d)) || collider.buildingAt(...on(d))) || [-1.7, 1.7].some(s => paved(on(0, s))) || world.paths.some(w => w.points !== points && w.points.some(o => Math.hypot(o[0] - p[0], o[1] - p[1]) < 0.3));
    expect(met, "end", `a ${kind} stops short at ${say(p)}`);
  }

  // The ground is level with every threshold, across the door and two metres out, and nothing stands there
  for (const { b, at: [x, z], y, face, width, steps: raised } of ENTRIES) {
    const [u, v] = outward(face), name = `${world.buildings.find(q => q.id === b)?.name ?? b} ${face}`;
    for (const d of raised ? [0.4, 0.8] : [0.5, 1.2, 2]) for (const s of [-0.45, 0, 0.45]) {
      const p = site(x + u * d - v * s * width, z + v * d + u * s * width), h = surface(p);
      expect(Math.abs(h - y) < 0.07, "door", `${name} at ${say(p)} is ${(100 * (h - y)).toFixed(0)} cm off its threshold`);
      if (!raised) expect(paved(p), "door", `${name} opens onto grass at ${say(p)}`);
    }
    for (const d of raised ? [0.7] : [0.7, 1.3]) { const p = site(x + u * d, z + v * d); expect(!collider.hit(...p, 0.3, surface(p) + 0.25), "door", `${name} is blocked at ${say(p)}`); }
  }
  // Climb every stair on the middle and near both sides
  own.forEach(({ origin: [x, y], dir: [u, v], half, top, foot, length, landing, ramp }, i) => {
    const at = (s: number, side: number): Vec2 => [x + s * u - side * v, y + s * v + side * u];
    for (const side of [0, 0.4 - half, half - 0.4]) {
      let last = surface(at(-Math.min(0.3, landing / 2), side)); expect(Math.abs(last - top) < 0.04, "stairs", `${i}: the landing is at ${last.toFixed(2)}, not ${top.toFixed(2)}`);
      for (let s = 0; s < length + 1.2; s += 0.1) {
        const p = at(s, side), h = surface(p);
        expect(h <= last + 0.03 && last - h < 0.24, "stairs", `${i}: ${(100 * (h - last)).toFixed(0)} cm step at ${say(p)}`); expect(!collider.hit(...p, 0.25, h + 0.25), "stairs", `${i}: blocked at ${say(p)}`); if (!ramp || s < length) expect(h >= ground(p) - 0.02, "stairs", `${i}: under the ground at ${say(p)}`);
        last = h;
      }
      expect(Math.abs(last - foot) < 0.2, "stairs", `${i}: ends ${(100 * (last - foot)).toFixed(0)} cm from its foot`);
    }
  });

  // Every route is open, level across and even
  let mapped = 0;
  for (const path of world.paths) {
    const drive = ["arterial", "road", "service"].includes(path.kind);
    for (const { p: [e, n], u, end } of trace(path.points)) {
      if (!inA16(e, n) || path.bridge) continue;
      mapped++;
      const r = Math.min((path.width ?? 2) * 0.45, 3), side = (s: number): Vec2 => [e - u[1] * s * r, n + u[0] * s * r];
      if (end > (drive ? 3 : 0.8)) expect([0, 0.7, -0.7].some(s => !collider.hit(...side(s), drive ? 0.9 : 0.35, surface(side(s)) + 0.25)), "blocked", `${path.kind} at ${say([e, n])}`);
      if (path.kind === "crossing" || end < 2 || onStairs([e, n], 2.2)) continue;
      const lean = Math.abs(ground(side(1)) - ground(side(-1))) / (2 * r), climb = Math.abs(ground([e + u[0], n + u[1]]) - ground([e - u[0], n - u[1]])) / 2;
      const [px, pz] = toSite(e, n), falls = FALLS.some(({ box: [a, b, c, d] }) => px > a - 2 && px < c + 2 && pz > b - 2 && pz < d + 2); // A walk that crosses a sloping way leans with it
      expect(falls || lean < (path.court ? 0.11 : drive ? 0.08 : 0.13), "lean", `${path.kind}${path.court ? " court" : ""} ${(100 * lean).toFixed(1)}% at ${say([e, n])}`);
      expect(climb < (drive ? 0.1 : 0.145), "climb", `${path.kind} ${(100 * climb).toFixed(1)}% at ${say([e, n])}`);
    }
  }
  // Ring Road and the trail beside it do not lean or ripple
  for (const { line, half } of [{ line: LAUREL, half: 1.3 }, { line: [...RING_WEST, ...RING_NORTH, ...RING_BEND.slice(1), ...RING_EAST.slice(1)], half: 3.4 }]) for (const { p: [e, n], u } of [...trace(line.map(p => site(...p)))].filter(q => q.end > 14 && inA16(...q.p))) {
    const h = (along: number, over = 0) => ground([e + u[0] * along - u[1] * over, n + u[1] * along + u[0] * over]), lean = Math.abs(h(0, half) - h(0, -half)) / (2 * half), wave = Math.max(...[-half, 0, half].map(o => Math.abs(h(4, o) + h(-4, o) - 2 * h(0, o)) / 2));
    expect(lean < 0.03 && wave < 0.06, "ripple", `leans ${(100 * lean).toFixed(1)}% and waves ${(100 * wave).toFixed(1)} cm at ${say([e, n])}`);
  }
  // Courts and lots have no hollows, ridges or steep places
  let spots = 0;
  const inBuilding = (x: number, z: number) => Object.values(A16_PLANS).some(({ volumes }) => volumes.some(v => v.from < 0 && pointInRing(x, z, v.ring)));
  const even = (name: string, ring: Vec2[], keep: (x: number, z: number) => boolean, slope: number) => {
    const xs = ring.map(p => p[0]), zs = ring.map(p => p[1]);
    for (let x = Math.min(...xs) + 1; x < Math.max(...xs); x += 1.5) for (let z = Math.min(...zs) + 1; z < Math.max(...zs); z += 1.5) {
      if (!inA16(...site(x, z)) || ![[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]].every(([a, b]) => keep(x + a, z + b)) || onStairs(site(x, z), 1.6)) continue;
      const h = (a: number, b: number) => ground(site(x + a, z + b)), tilt = Math.hypot(h(1, 0) - h(-1, 0), h(0, 1) - h(0, -1)) / 2, bend = Math.max(Math.abs(h(1, 0) + h(-1, 0) - 2 * h(0, 0)), Math.abs(h(0, 1) + h(0, -1) - 2 * h(0, 0)));
      expect(tilt < slope && bend < 0.12, name, `tilts ${(100 * tilt).toFixed(1)}% and bends ${(100 * bend).toFixed(1)} cm at ${x.toFixed(1)},${z.toFixed(1)}`); spots++;
    }
  };
  COURTS.forEach(({ ring, lawns, color, road }, i) => { if ((road || color !== undefined) && color !== DIRT) even(`court ${i}`, ring, (x, z) => pointInRing(x, z, ring) && !lawns?.some(l => pointInRing(x, z, l)) && !inBuilding(x, z), 0.14); });
  for (const [id, ring] of Object.entries(A16_LOTS)) even(`lot ${id}`, ring.map(p => toSite(...p)), (x, z) => pointInRing(...site(x, z), ring), 0.06);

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
  const clear = (what: string, x: number, z: number, reach: number, walks: boolean) => {
    const p = site(x, z);
    for (const path of world.paths) if (!path.bridge && (walks && !path.court || ["road", "service", "arterial", "cycleway"].includes(path.kind))) for (let i = 1; i < path.points.length; i++) {
      const [a, b] = [path.points[i - 1], path.points[i]], u = b[0] - a[0], v = b[1] - a[1], t = Math.max(0, Math.min(1, ((p[0] - a[0]) * u + (p[1] - a[1]) * v) / (u * u + v * v || 1))), d = Math.hypot(p[0] - a[0] - t * u, p[1] - a[1] - t * v);
      expect(d > (path.court ? 0.9 : (path.width ?? 2) / 2) + reach, "furniture", `${what} at ${x},${z} stands ${d.toFixed(1)} m from the middle of a ${path.kind}`);
    }
    expect(!inBuilding(x, z) && !pavement.inParking(...p) && !onStairs(p, 0.3), "furniture", `${what} at ${x},${z} stands in a building, a lot or on a stair`);
    for (const { ring, road } of COURTS) if (road) expect(!pointInRing(x, z, ring), "furniture", `${what} at ${x},${z} stands in a lane`);
  };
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
  const built = scene.getObjectByName("north-campus-landmarks"), down = new THREE.Raycaster();
  if (!built) { expect(false, "building", "the A16 buildings are missing"); return { faults, summary: "ground only" }; }
  scene.updateMatrixWorld(true);
  let roofs = 0;
  for (const [id, { volumes, datum }] of Object.entries(A16_PLANS)) {
    expect(world.buildings.filter(b => b.id === id).length === 1, "building", `${id} does not appear once`);
    for (const { ring, to, from } of volumes) {
      const [x, z] = [0, 1].map(k => (Math.min(...ring.map(p => p[k])) + Math.max(...ring.map(p => p[k]))) / 2); if (!pointInRing(x, z, ring)) continue;
      const high = Math.max(...volumes.filter(v => pointInRing(x, z, v.ring)).map(v => v.to)); if (high !== to || to < 2 || to > 40) continue; // The stack is open at its top
      const [e, n] = site(x, z); down.set(new THREE.Vector3(e, 200, -n), new THREE.Vector3(0, -1, 0));
      const top = down.intersectObject(built, true).find(h => h.point.y < to + datum + 5)?.point.y ?? -Infinity, want = to + datum;
      expect(top > want - 1.2, "roof", `${id} is ${top.toFixed(1)} m high at ${x.toFixed(0)},${z.toFixed(0)}, not ${want.toFixed(1)}`); roofs++;
      if (from < 0 && to > 2) expect(collider.hit(e, n, 0.25, ground([e, n]) + 0.4), "building", `${id} is not solid at ${x.toFixed(0)},${z.toFixed(0)}`);
    }
  }
  return { faults, summary: `${ENTRIES.length} doors, ${own.length} stairs, ${mapped} route points, ${levels} measured levels, ${spots} court and lot spots, ${marked.length} bays, ${roofs} roofs and ${A16_BUILDINGS.size} buildings` };
}

export function checkNorthCampus(scene: THREE.Object3D, world: WorldData, terrain: Terrain, obstacles: Obstacle[]): void {
  const { faults, summary } = northCampusFaults(scene, world, terrain, obstacles);
  assert(!faults.length, `${faults.length} A16 faults:\n${faults.slice(0, 60).map(f => f.join(": ")).join("\n")}`);
  console.log(`A16: ${summary} passed.`);
}
