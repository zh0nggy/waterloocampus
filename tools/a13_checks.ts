import assert from "node:assert/strict";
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
import { insideRingRoad, isCampusSurface } from "../client/src/campusPaving";
import { FootprintCollider, type Obstacle } from "../client/src/collision";
import { BENCHES, LAMPS, PLANTED } from "../client/src/landmarks/a13Grounds";
import { BEDS, BRIDGEHEAD, DOCK, dockAt, LAWNS, PAS_TERRACE, RACKS } from "../client/src/a13Site";
import { ZONES } from "../client/src/zones";
import { OPENINGS } from "../client/src/landmarks/a04Walls";
import { hangFaults, openingFaults, overRoadFaults, parts, pavedGrid, type Part } from "./part_checks";
import { pavingFaults } from "./paving_checks";
import { bridgeFaults, curbScraps, curbSteps, Drawn, floatFaults, foldFaults, paleStubs, reachFaults, sidewalkFaults, strayRoutes, windowFaults } from "./structure_checks";
import { MASK_ALL_PATHS, MASK_ANY_ROAD, PavementIndex, pointInRing } from "../client/src/pavement";
import type { Terrain } from "../client/src/terrain";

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

/** Narrow strips, ends and slopes that are meant to be there: [x, z, radius, why]. */
export const MEANT: [number, number, number, string][] = [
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
  for (const p of world.paths) if (p.kind === "footway" && !p.bridge && p.points.every(q => inA13(...q) && insideRingRoad(...toSite(...q)))) expect(p.surface !== undefined, "paving", `a walk without campus paving at ${say(p.points[0])}`);
  for (const p of world.paths) if (isCampusSurface(p.surface)) for (const q of p.points) expect(insideRingRoad(...toSite(...q)), "ring", `campus paving beyond Ring Road at ${say(q)}`);
  for (const { ring, color, road } of COURTS) if (!road && color !== undefined) for (const q of ring) expect(insideRingRoad(...q), "ring", `campus paving beyond Ring Road at ${q}`);
  // Nothing stands on a road, a bike path or a crossing
  for (const w of world.paths) if (!w.bridge && ["road", "arterial", "cycleway", "crossing"].includes(w.kind)) for (const { p, u, end } of trace(w.points, 0.4)) if (inA13(...p) && end > 0.3) for (const side of w.kind === "road" ? [-3.6, -1.8, 0, 1.8, 3.6] : [-0.8, 0, 0.8]) {
    const q: Vec2 = [p[0] - u[1] * side, p[1] + u[0] * side]; expect(!collider.hit(...q, 0.1, surface(q) + 0.25), "road", `something stands on a ${w.kind} at ${say(q)}`);
  }
  // Ground and slabs stay below the treads of every stair
  for (const { origin: [e, n], dir: [u, v], half, steps, ramp } of terrain.a05Steps?.flights ?? []) if ((inA13(e, n) || a13Flights.some(f => Math.hypot(site(f.x, f.z)[0] - e, site(f.x, f.z)[1] - n) < 0.05)) && !ramp) for (const { s0, s1, y } of steps.slice(1)) for (const w of [-half * 0.95, -half / 2, 0, half / 2, half * 0.95]) for (const s of [s0 + 0.04, (s0 + s1) / 2, s1 - 0.04]) {
    const p: Vec2 = [e + s * u - w * v, n + s * v + w * u]; expect(ground(p) <= y + 0.03, "tread", `the ground stands ${Math.round((ground(p) - y) * 100)} cm over a tread at ${say(p)}`);
  }
  // Levels measured in the reference
  for (const [x, z, y] of SPOTS) { const p = site(x, z), off = surface(p) - (y + A13_DATUM); if (inA13(...p) && !collider.buildingAt(...p)) expect(Math.abs(off) < 0.5, "level", `${off.toFixed(2)} m from its measured level at ${x},${z}`); }
  const paved = (p: Vec2) => pavement.inPathMask(...p, MASK_ALL_PATHS) || onCourt(...toSite(...p)) || onQuadCourt(...toSite(...p)) || pavement.inParking(...p);
  const steps = terrain.a05Steps?.flights ?? [], first = steps.findIndex(f => { const [x, z] = toSite(...f.origin); return Math.hypot(x - a13Flights[0].x, z - a13Flights[0].z) < 0.05; });
  assert(first >= 0, "Missing A13 stairs");
  const own = steps.slice(first, first + a13Flights.length);
  const onStairs = (p: Vec2, reach = 1) => own.some(({ origin: [x, y], dir: [u, v], half, length, landing }) => { const a = (p[0] - x) * u + (p[1] - y) * v, s = Math.abs(-(p[0] - x) * v + (p[1] - y) * u); return a > -landing - reach && a < length + reach && s < half + reach; });

  // Every walk on campus runs on into other paving, a stair or a door
  for (const { kind, bridge, points } of world.paths) if ((kind === "footway" || kind === "sidewalk") && !bridge) for (const [p, q] of [[points[0], points[1]], [points[points.length - 1], points[points.length - 2]]]) {
    if (!inA13(...p) || !insideRingRoad(...toSite(...p))) continue;
    const len = Math.hypot(p[0] - q[0], p[1] - q[1]) || 1, on = (d: number, s = 0): Vec2 => [p[0] + (p[0] - q[0]) / len * d - (p[1] - q[1]) / len * s, p[1] + (p[1] - q[1]) / len * d + (p[0] - q[0]) / len * s];
    const [x, z] = toSite(...p), door = ENTRIES.some(({ at: [a, b] }) => Math.hypot(a - x, b - z) < 2.5);
    // At a bend the next walk leaves to one side, so look all round the end but back along the walk itself
    const met = door || onStairs(p, 0.8) || [0.5, 1].some(d => paved(on(d)) || onStairs(on(d)) || collider.buildingAt(...on(d))) || [-1.7, 1.7].some(s => paved(on(0, s))) || world.paths.some(w => w.points !== points && w.points.some(o => Math.hypot(o[0] - p[0], o[1] - p[1]) < 0.3));
    expect(met, "end", `a ${kind} stops short at ${say(p)}`);
  }

  // The ground is level with every threshold, across the door and two metres out, and nothing stands there.
  for (const { b, at: [x, z], y: sill, face, width, steps: raised } of ENTRIES) {
    const y = sill + A13_DATUM;
    const [u, v] = outward(face), name = `${world.buildings.find(q => q.id === b)?.name ?? b} ${face}`;
    for (const d of raised ? [0.4, 0.8] : [0.5, 1.2, 2]) for (const s of [-0.45, 0, 0.45]) {
      const p = site(x + u * d - v * s * width, z + v * d + u * s * width), h = surface(p);
      expect(Math.abs(h - y) < 0.07, "door", `${name} at ${say(p)} is ${(100 * (h - y)).toFixed(0)} cm off its threshold`);
      if (!raised) expect(paved(p), "door", `${name} opens onto grass at ${say(p)}`);
    }
    for (const d of raised ? [0.7] : [0.7, 1.3]) { const p = site(x + u * d, z + v * d); expect(!collider.hit(...p, 0.3, surface(p) + 0.25), "door", `${name} is blocked at ${say(p)}`); }
  }
  // Walls that reach the ground. Upper floors stand out over some walks.
  const inBuilding = (x: number, z: number) => Object.values(A13_PLANS).some(({ volumes }) => volumes.some(v => v.from < 0 && pointInRing(x, z, v.ring)));
  // Climb every stair on the middle and near both sides, from the landing to the walk below.
  own.forEach(({ origin: [x, y], dir: [u, v], half, top, foot, length, landing }, i) => {
    if (top === foot) return; // A deck is level and ends at walls or at other decks
    const at = (s: number, side: number): Vec2 => [x + s * u - side * v, y + s * v + side * u];
    for (const side of [0, 0.4 - half, half - 0.4]) {
      let last = surface(at(-Math.min(0.3, landing / 2), side));
      expect(Math.abs(last - top) < 0.04, "stairs", `${i}: the landing is at ${last.toFixed(2)}, not ${top.toFixed(2)}`);
      for (let s = 0; s < length + 1.2; s += 0.1) {
        const p = at(s, side), h = surface(p);
        expect(h <= last + 0.03 && last - h < 0.24, "stairs", `${i}: ${(100 * (h - last)).toFixed(0)} cm step at ${say(p)}`);
        const [px, pz] = toSite(...p); if (s > length && inBuilding(px, pz)) break;
        expect(!collider.hit(...p, 0.25, h + 0.25) || s > length - 0.4, "stairs", `${i}: blocked at ${say(p)}`);
        expect(h >= ground(p) - 0.02, "stairs", `${i}: under the ground at ${say(p)}`);
        last = h;
      }
      expect(Math.abs(last - foot) < 0.2, "stairs", `${i}: ends ${(100 * (last - foot)).toFixed(0)} cm from its foot`);
    }
  });
  // How steep the measured ground is. Banks that Hanzpo has too may stay as steep as they are there.
  const { x: gx, z: gz, step: grid, rows } = GROUND, known = (x: number, z: number) => { const i = Math.max(0, Math.min(rows[0].length - 2, Math.floor((x - gx) / grid))), j = Math.max(0, Math.min(rows.length - 2, Math.floor((z - gz) / grid))), a = (x - gx) / grid - i, b = (z - gz) / grid - j; return (rows[j][i] * (1 - a) + rows[j][i + 1] * a) * (1 - b) + (rows[j + 1][i] * (1 - a) + rows[j + 1][i + 1] * a) * b; };
  const bank = (x: number, z: number) => Math.max(...[[0, 0], [1.5, 0], [-1.5, 0], [0, 1.5], [0, -1.5]].map(([a, b]) => Math.hypot(known(x + a + 1.5, z + b) - known(x + a - 1.5, z + b), known(x + a, z + b + 1.5) - known(x + a, z + b - 1.5)) / 3)) * 1.15 + 0.01;
  // Every route is open, level across and even.
  let mapped = 0;
  for (const path of world.paths) {
    const drive = ["arterial", "road", "service"].includes(path.kind);
    for (const { p: [e, n], u, end } of trace(path.points)) {
      if (!inA13(e, n) || path.bridge) continue;
      mapped++;
      const r = Math.min((path.width ?? 2) * 0.45, 3), side = (s: number): Vec2 => [e - u[1] * s * r, n + u[0] * s * r];
      // A walk under a footbridge has a floor of its own
      const deck = (p: Vec2) => FOOTBRIDGES.some(({ a, b, half }) => { const [x, z] = toSite(...p); return Math.abs(x - a[0]) < half + 1 && z > a[1] - 0.5 && z < b[1] + 0.5; });
      if (end > (drive ? 3 : 0.8) && !deck([e, n])) expect([0, 0.7, -0.7].some(s => !collider.hit(...side(s), drive ? 0.9 : 0.35, surface(side(s)) + 0.25)), "blocked", `${path.kind} at ${say([e, n])}`);
      if (path.kind === "crossing" || end < 2 || onStairs([e, n], 2.2)) continue;
      const lean = Math.abs(ground(side(1)) - ground(side(-1))) / (2 * r), climb = Math.abs(ground([e + u[0], n + u[1]]) - ground([e - u[0], n - u[1]])) / 2;
      expect(lean < (path.court ? 0.11 : drive ? 0.12 : 0.15), "lean", `${path.kind}${path.court ? " court" : ""} ${(100 * lean).toFixed(1)}% at ${say([e, n])}`);
      expect(climb < Math.max(drive ? 0.12 : 0.15, Math.min(0.2, bank(...toSite(e, n)))), "climb", `${path.kind} ${(100 * climb).toFixed(1)}% at ${say([e, n])}`);
    }
  }
  // The outline of a paved area is not a walk round its rim
  for (const { kind, court, points } of world.paths) if (kind === "footway" && !court && points.length > 3 && Math.hypot(points[0][0] - points[points.length - 1][0], points[0][1] - points[points.length - 1][1]) < 0.1 && points.some(p => inA13(...p)))
    expect(Math.abs(points.reduce((t, [e, n], i) => { const [u, v] = points[(i + 1) % points.length]; return t + e * v - u * n; }, 0) / 2) < 100, "outline", `a walk follows the rim of a paved area at ${say(points[0])}`);
  // Courts and lots have no hollows, ridges or steep places.
  let spots = 0;
  const even = (name: string, ring: Vec2[], keep: (x: number, z: number) => boolean, slope: number) => {
    const xs = ring.map(p => p[0]), zs = ring.map(p => p[1]);
    for (let x = Math.min(...xs) + 1; x < Math.max(...xs); x += 1.5) for (let z = Math.min(...zs) + 1; z < Math.max(...zs); z += 1.5) {
      if (![[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]].every(([a, b]) => keep(x + a, z + b)) || onStairs(site(x, z), 1.6) || RETAINING.some(([[a, b], [c, d]]) => x > Math.min(a, c) - 1.4 && x < Math.max(a, c) + 1.4 && z > Math.min(b, d) - 1.4 && z < Math.max(b, d) + 1.4)) continue;
      const h = (a: number, b: number) => ground(site(x + a, z + b)), tilt = Math.hypot(h(1, 0) - h(-1, 0), h(0, 1) - h(0, -1)) / 2, bend = Math.max(Math.abs(h(1, 0) + h(-1, 0) - 2 * h(0, 0)), Math.abs(h(0, 1) + h(0, -1) - 2 * h(0, 0)));
      expect(tilt < Math.max(slope, Math.min(slope * 1.6, bank(x, z))) && bend < 0.15, name, `tilts ${(100 * tilt).toFixed(1)}% and bends ${(100 * bend).toFixed(1)} cm at ${x.toFixed(1)},${z.toFixed(1)}`); spots++;
    }
  };
  COURTS.forEach(({ ring, lawns }, i) => even(`court ${i}`, ring, (x, z) => pointInRing(x, z, ring) && !lawns?.some(l => pointInRing(x, z, l)) && !inBuilding(x, z), 0.16));
  for (const [id, ring] of Object.entries(A13_LOTS)) even(`lot ${id}`, ring.map(p => toSite(...p)), (x, z) => pointInRing(...site(x, z), ring), A13_ROWS.some(r => pointInRing(...site(r.first[0], r.first[1]), ring)) ? 0.07 : 0.1);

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
  const clear = (what: string, x: number, z: number, reach: number, mask: number) => {
    const p = site(x, z);
    for (const path of world.paths) if (!path.bridge && (mask === MASK_ALL_PATHS || ["road", "service", "arterial"].includes(path.kind))) for (let i = 1; i < path.points.length; i++) {
      const [a, b] = [path.points[i - 1], path.points[i]], u = b[0] - a[0], v = b[1] - a[1], t = Math.max(0, Math.min(1, ((p[0] - a[0]) * u + (p[1] - a[1]) * v) / (u * u + v * v || 1))), d = Math.hypot(p[0] - a[0] - t * u, p[1] - a[1] - t * v);
      expect(d > (path.court ? 0.9 : (path.width ?? 2) / 2) + reach, "furniture", `${what} at ${x},${z} stands ${d.toFixed(1)} m from the middle of a ${path.kind}`);
    }
    expect(!inBuilding(x, z), "furniture", `${what} at ${x},${z} stands in a building`);
    expect(!pavement.inParking(...p) && !onStairs(p, 0.3), "furniture", `${what} at ${x},${z} stands in a lot or on a stair`);
    for (const { ring, road } of COURTS) if (road && what !== "rack") expect(!pointInRing(x, z, ring), "furniture", `${what} at ${x},${z} stands in a lane`);
  };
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
  const lawn = scene.getObjectByName("paths-millar-sides");
  if (!lawn) expect(false, "lawn edge", "the lawn beside the paving is missing");
  // Plain concrete pads keep a kerb
  else for (const { ring, road, color } of COURTS) if (!road && color !== undefined) ring.forEach(([x, z], i) => {
    const [u, v] = ring[(i + 1) % ring.length], long = Math.hypot(u - x, v - z); if (long < 1.5) return;
    const [mx, mz] = [(x + u) / 2, (z + v) / 2], way = pointInRing(mx + (v - z) / long * 0.05, mz - (u - x) / long * 0.05, ring) ? -1 : 1, at = (d: number): Vec2 => [mx + way * (v - z) / long * d, mz - way * (u - x) / long * d];
    if ([0.15, 0.5, 1, 1.6].some(d => paved(site(...at(d))) || inBuilding(...at(d)) || onStairs(site(...at(d)))) || !inA13(...site(...at(1)))) return;
    // Soil or other paving may lie level against it instead of lawn
    const floor = ground(site(...at(0.15))) + terrain.parkingLift; if (drawn.column(...at(0.15), "paths-surfaces").some(y => Math.abs(y - floor) < 0.05)) return;
    const p = site(...at(0.15)), low = ground(p) + terrain.parkingLift - Math.max(...[[0, 0], [0.03, 0.02], [-0.02, 0.03]].map(([e, n]) => topAt(lawn, [p[0] + e, p[1] + n]))); edges++;
    expect(low < 0.06, "lawn edge", `the paving stands ${(100 * low).toFixed(0)} cm over the grass at ${say(p)}`);
  });
  let roofs = 0;
  for (const [id, { volumes, datum }] of Object.entries(A13_PLANS)) {
    expect(world.buildings.filter(b => b.id === id).length === 1, "building", `${id} does not appear once`);
    for (const { ring, to, from } of volumes) {
      const [x, z] = [0, 1].map(k => (Math.min(...ring.map(p => p[k])) + Math.max(...ring.map(p => p[k]))) / 2);
      if (!pointInRing(x, z, ring)) continue;
      if (id === PAS_ID && pointInRing(x, z, PAS.court)) continue;
      const high = Math.max(...Object.values(A13_PLANS).flatMap(p => p.volumes).filter(v => pointInRing(x, z, v.ring)).map(v => v.to)); if (high !== to || to < 2) continue;
      const [e, n] = site(x, z); down.set(new THREE.Vector3(e, 200, -n), new THREE.Vector3(0, -1, 0));
      const top = down.intersectObject(built, true)[0]?.point.y ?? -Infinity, want = to + datum;
      expect(top > want - 1.2 && top < want + 5, "roof", `${id} is ${top.toFixed(1)} m high at ${x.toFixed(0)},${z.toFixed(0)}, not ${want.toFixed(1)}`); roofs++;
      if (from < 0 && to > 2) expect(collider.hit(e, n, 0.25, ground([e, n]) + 0.4), "building", `${id} is not solid at ${x.toFixed(0)},${z.toFixed(0)}`);
    }
  }
  return { faults, summary: `${ENTRIES.length} doors, ${own.length} stairs, ${mapped} route points, ${spots} court and lot spots, ${marked.length} bays, ${edges} lawn edges, ${roofs} roofs and ${A13_BUILDINGS.size} buildings` };
}

export function checkSouthCampus(scene: THREE.Object3D, world: WorldData, terrain: Terrain, obstacles: Obstacle[]): void {
  const { faults, summary } = southCampusFaults(scene, world, terrain, obstacles);
  assert(!faults.length, `${faults.length} A13 faults:\n${faults.slice(0, 60).map(f => f.join(": ")).join("\n")}`);
  console.log(`A13: ${summary} passed.`);
}
