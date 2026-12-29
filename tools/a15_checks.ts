import assert from "node:assert/strict";
import * as THREE from "three";
import type { Vec2, WorldData } from "@wc/shared";
import { clearBays } from "../client/src/a02Lots";
import { site, toSite } from "../client/src/a05Site";
import { A15_BUILDINGS, A15_DATUM, A15_PLANS, hall } from "../client/src/a15Plans";
import { a13Flights } from "../client/src/a13Site";
import { a14Flights } from "../client/src/a14Site";
import { a15Paint } from "../client/src/a15Paint";
import { a16Flights } from "../client/src/a16Site";
import { a15Flights, A15_LOTS, A15_RING, A15_ROWS, COURTS, doorAt, ENTRIES, BEDS, CLAY, MOUND, inA15, onCourt, RETAINING, SAIL_FLOOR, YARD_ROWS } from "../client/src/a15Site";
import { insideRingRoad, isCampusSurface } from "../client/src/campusPaving";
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
  for (const p of world.paths) if (p.kind === "footway" && !p.bridge && p.points.every(q => inA15(...q) && insideRingRoad(...toSite(...q)))) expect(p.surface !== undefined || p.court === true, "paving", `a walk without campus paving at ${say(p.points[0])}`);
  for (const p of world.paths) if (isCampusSurface(p.surface) && p.kind !== "sidewalk" && p.points.some(q => inA15(...q))) for (const q of p.points) expect(insideRingRoad(...toSite(...q)), "ring", `campus paving beyond Ring Road at ${say(q)}`);

  // Nothing stands on a road, a bike path or a crossing
  for (const w of world.paths) if (!w.bridge && ["road", "arterial", "cycleway", "crossing"].includes(w.kind)) for (const { p, u, end } of trace(w.points, 0.4)) if (inA15(...p) && end > 0.3) for (const side of w.kind === "road" ? [-3.4, -1.8, 0, 1.8, 3.4] : [-0.8, 0, 0.8]) {
    const q: Vec2 = [p[0] - u[1] * side, p[1] + u[0] * side]; expect(!collider.hit(...q, 0.1, surface(q) + 0.25), "road", `something stands on a ${w.kind} at ${say(q)}`);
  }

  const steps = terrain.a05Steps?.flights ?? [], first = steps.findIndex(f => { const [x, z] = toSite(...f.origin); return Math.hypot(x - a15Flights[0].x, z - a15Flights[0].z) < 0.05; });
  assert(first >= 0, "Missing A15 stairs");
  const own = steps.slice(first, first + a15Flights.length);
  // Paving beside the open side of a stair stays level right up to it, and does not climb with the treads
  for (const { origin: [e, n], dir: [u, v], half, top, foot, length, landing, ramp } of own) if (!ramp && length > 1) for (const way of [-1, 1]) for (let s = 0.2 - landing; s < length - 0.4; s += 0.3) {
    const [near, away] = [half + 0.1, half + 0.7].map((w): Vec2 => [e + u * s - v * w * way, n + v * s + u * w * way]), tread = s < 0 ? top : top - (top - foot) * s / length, rise = ground(near) - ground(away);
    if (rise > 0.12 && tread - ground(away) - terrain.parkingLift > 0.5 && paved(near) && paved(away) && !nearWall(near, 0.4) && !nearWall(away, 0.4)) { expect(false, "stair side", `paving climbs ${rise.toFixed(2)} m against the steps at ${toSite(...near).map(c => c.toFixed(1))}`); break; }
  }
  const onStairs = (p: Vec2, reach = 1) => own.some(({ origin: [x, y], dir: [u, v], half, length, landing }) => { const a = (p[0] - x) * u + (p[1] - y) * v, s = Math.abs(-(p[0] - x) * v + (p[1] - y) * u); return a > -landing - reach && a < length + reach && s < half + reach; });
  // Every walk runs on into other paving, a stair or a door
  for (const { kind, bridge, points } of world.paths) if ((kind === "footway" || kind === "sidewalk") && !bridge) for (const [p, q] of [[points[0], points[1]], [points[points.length - 1], points[points.length - 2]]]) {
    if (!inA15(...p)) continue;
    const len = Math.hypot(p[0] - q[0], p[1] - q[1]) || 1, on = (d: number, s = 0): Vec2 => [p[0] + (p[0] - q[0]) / len * d - (p[1] - q[1]) / len * s, p[1] + (p[1] - q[1]) / len * d + (p[0] - q[0]) / len * s];
    const [x, z] = toSite(...p), door = ENTRIES.some(entry => { const { p: [a, b] } = doorAt(entry); return Math.hypot(a - x, b - z) < 2.5; });
    const met = door || onStairs(p, 0.8) || [0.5, 1].some(d => paved(on(d)) || onStairs(on(d)) || collider.buildingAt(...on(d))) || [-1.7, 1.7].some(s => paved(on(0, s))) || world.paths.some(w => w.points !== points && w.points.some(o => Math.hypot(o[0] - p[0], o[1] - p[1]) < 0.3));
    expect(met, "end", `a ${kind} stops short at ${say(p)}`);
  }

  // The ground is level with every threshold, across the door and two metres out, and nothing stands there
  for (const entry of ENTRIES) {
    const { b, y, face, width, steps: raised } = entry, { p: [x, z], out: [u, v] } = doorAt(entry), name = `${world.buildings.find(q => q.id === b)?.name ?? b} ${face}`;
    for (const d of raised ? [0.3, 0.6] : [0.5, 1.2, 2]) for (const s of [-0.45, 0, 0.45]) {
      const p = site(x + u * d - v * s * width, z + v * d + u * s * width), h = surface(p);
      expect(Math.abs(h - y) < 0.08, "door", `${name} at ${say(p)} is ${(100 * (h - y)).toFixed(0)} cm off its threshold`);
      if (!raised) expect(paved(p), "door", `${name} opens onto grass at ${say(p)}`);
    }
    for (const d of raised ? [0.7] : [0.7, 1.3]) { const p = site(x + u * d, z + v * d); expect(!collider.hit(...p, 0.3, surface(p) + 0.25), "door", `${name} is blocked at ${say(p)}${what(p)}`); }
  }
  // Climb every stair on the middle and near both sides
  own.forEach(({ origin: [x, y], dir: [u, v], half, top, foot, length, landing, ramp }, i) => {
    if (length < 0.05) return;
    const at = (s: number, side: number): Vec2 => [x + s * u - side * v, y + s * v + side * u];
    for (const side of [0, 0.45 - half, half - 0.45]) {
      // Steps that turn a corner run up into the flight round it
      if ([0.2, 0.5, 0.8].some(t => { const h = surface(at(length * t, side)); return h > top - (top - foot) * t + 0.3 && h <= top + 0.02; })) { expect(paved(at(length / 2, side)) || onStairs(at(length / 2, side), 0), "stairs", `${i}: open corner at ${say(at(length / 2, side))}`); continue; }
      let last = surface(at(-Math.min(0.3, landing / 2), side)); expect(Math.abs(last - top) < 0.05, "stairs", `${i}: the landing is at ${last.toFixed(2)}, not ${top.toFixed(2)}, at ${say(at(0, side))}`);
      for (let s = 0; s < length + 1; s += 0.1) {
        const p = at(s, side), h = surface(p); if (s > length + 0.2 && ENTRIES.some(q => { const { p: [a, b], out: [m, n] } = doorAt(q), [c, d] = toSite(...p); return Math.abs((c - a) * m + (d - b) * n) < 0.8 && Math.abs((c - a) * n - (d - b) * m) < q.width / 2 + 1; })) break;
        expect(h <= last + 0.04 && last - h < 0.25, "stairs", `${i}: ${(100 * (h - last)).toFixed(0)} cm step at ${say(p)}`); expect(!collider.hit(...p, 0.25, h + 0.25), "stairs", `${i}: blocked at ${say(p)}${what(p)}`); if (s < length) expect(h >= ground(p) - 0.02, "stairs", `${i}: under the ground at ${say(p)}`);
        last = h;
      }
      expect(Math.abs(last - foot) < 0.22, "stairs", `${i}: ends ${(100 * (last - foot)).toFixed(0)} cm from its foot at ${say(at(length, side))}`);
    }
  });

  // Every route is open, level across and even
  let mapped = 0;
  for (const path of world.paths) {
    const drive = ["arterial", "road", "service"].includes(path.kind);
    for (const { p: [e, n], u, end } of trace(path.points)) {
      if (!inA15(e, n) || path.bridge) continue;
      mapped++;
      const r = Math.min((path.width ?? 2) * 0.45, 3), side = (s: number): Vec2 => [e - u[1] * s * r, n + u[0] * s * r];
      if (end > (drive ? 3 : 0.8)) expect([0, 0.7, -0.7].some(s => !collider.hit(...side(s), drive ? 0.9 : 0.35, surface(side(s)) + 0.25)), "blocked", `${path.kind} at ${say([e, n])}${what([e, n])}`);
      if (path.kind === "crossing" || end < 2 || onStairs([e, n], 2.2) || nearWall([e, n], r + 1.2)) continue;
      const lean = Math.abs(ground(side(1)) - ground(side(-1))) / (2 * r), climb = Math.abs(ground([e + u[0], n + u[1]]) - ground([e - u[0], n - u[1]])) / 2;
      expect(lean < (path.court ? 0.125 : drive ? 0.095 : 0.12), "lean", `${path.kind}${path.court ? " court" : ""} ${(100 * lean).toFixed(1)}% at ${say([e, n])}`);
      expect(climb < (drive ? 0.135 : 0.14), "climb", `${path.kind} ${(100 * climb).toFixed(1)}% at ${say([e, n])}`);
    }
  }
  // Ring Road and the trail beside it do not lean or ripple
  for (const w of world.paths) if (w.name === "Ring Road" || w.kind === "cycleway" && w.points.length > 30) for (const { p: [e, n], u, end } of trace(w.points)) {
    if (!inA15(e, n) || end < 14 || pointInRing(e, n, A15_RING) !== true) continue; const half = w.kind === "road" ? 3.2 : 1.2;
    const h = (along: number, over = 0) => ground([e + u[0] * along - u[1] * over, n + u[1] * along + u[0] * over]), lean = Math.abs(h(0, half) - h(0, -half)) / (2 * half), wave = Math.max(...[-half, 0, half].map(o => Math.abs(h(4, o) + h(-4, o) - 2 * h(0, o)) / 2));
    expect(lean < 0.03 && wave < 0.07, "ripple", `${w.kind} leans ${(100 * lean).toFixed(1)}% and waves ${(100 * wave).toFixed(1)} cm at ${say([e, n])}`);
  }
  // Courts and lots have no hollows, ridges or steep places
  let spots = 0;
  const inBuilding = (x: number, z: number) => Object.values(A15_PLANS).some(({ volumes }) => volumes.some(v => v.from < 0 && pointInRing(x, z, v.ring)));
  const even = (name: string, ring: Vec2[], keep: (x: number, z: number) => boolean, slope: number) => {
    const xs = ring.map(p => p[0]), zs = ring.map(p => p[1]);
    for (let x = Math.min(...xs) + 1; x < Math.max(...xs); x += 1.5) for (let z = Math.min(...zs) + 1; z < Math.max(...zs); z += 1.5) {
      if (!inA15(...site(x, z)) || ![[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]].every(([a, b]) => keep(x + a, z + b)) || onStairs(site(x, z), 1.6) || nearWall(site(x, z), 2.6)) continue;
      const h = (a: number, b: number) => ground(site(x + a, z + b)), tilt = Math.hypot(h(1, 0) - h(-1, 0), h(0, 1) - h(0, -1)) / 2, bend = Math.max(Math.abs(h(1, 0) + h(-1, 0) - 2 * h(0, 0)), Math.abs(h(0, 1) + h(0, -1) - 2 * h(0, 0)));
      expect(tilt < slope && bend < 0.13, name, `tilts ${(100 * tilt).toFixed(1)}% and bends ${(100 * bend).toFixed(1)} cm at ${x.toFixed(1)},${z.toFixed(1)}`); spots++;
    }
  };
  COURTS.forEach(({ ring, lawns }, i) => even(`court ${i}`, ring, (x, z) => pointInRing(x, z, ring) && !lawns?.some(l => pointInRing(x, z, l)) && !inBuilding(x, z), 0.15));
  for (const [id, ring] of Object.entries(A15_LOTS)) even(`lot ${id}`, ring.map(p => toSite(...p)), (x, z) => pointInRing(...site(x, z), ring), 0.06);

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
  const built = scene.getObjectByName("student-science-landmarks"), down = new THREE.Raycaster();
  if (!built) { expect(false, "building", "the A15 buildings are missing"); return { faults, summary: "ground only" }; }
  scene.updateMatrixWorld(true);
  let roofs = 0;
  for (const [id, { volumes, datum }] of Object.entries(A15_PLANS)) {
    expect(world.buildings.filter(b => b.id === id).length === 1, "building", `${id} does not appear once`);
    for (const { ring, to, from } of volumes) {
      const [x, z] = [0, 1].map(k => (Math.min(...ring.map(p => p[k])) + Math.max(...ring.map(p => p[k]))) / 2); if (!pointInRing(x, z, ring)) continue;
      const high = Math.max(...volumes.filter(v => pointInRing(x, z, v.ring)).map(v => v.to)); if (high !== to || to < 2) continue;
      const [e, n] = site(x, z); down.set(new THREE.Vector3(e, 200, -n), new THREE.Vector3(0, -1, 0));
      const top = down.intersectObject(built, true).find(h => h.point.y < to + datum + 6)?.point.y ?? -Infinity, want = to + datum;
      expect(top > want - 1.3, "roof", `${id} is ${top.toFixed(1)} m high at ${x.toFixed(0)},${z.toFixed(0)}, not ${want.toFixed(1)}`); roofs++;
      if (from < 0 && to > 2) expect(collider.hit(e, n, 0.25, ground([e, n]) + 0.4), "building", `${id} is not solid at ${x.toFixed(0)},${z.toFixed(0)}`);
    }
  }
  // Concrete walls round the dock and the sunken court, the lawn wall and the upright panels: solid, and as high as they should be [x, z, top above the entrances]
  const upright: [Vec2, number][] = [[hall(-176.1, -6), 0], [hall(-176.1, -25), 0], [hall(-170, -28.6), 0], [hall(-161.9, 4), 0], [[1.3, 148], 1.3], [[-3, 140.4], 1.3], [[-9, 140.4], 1.3], [[-12.2, 141.5], 1.3], [hall(-227.6, -40), -1.2], [[-54.15, 78.85], 3], [[-91.28, -146.25], 1], [[19.7, -81.3], 1.2], [[-21.8, -59.5], 0.7], [[-26.1, -63], 0.7], [[-29.8, -57.9], 7], [[-40, -79.85], 0], [[13, -145.65], 4], [[-9.2, -148.3], 4], [[107, -43.5], 0.4], [[-25.35, 129.8], 1.3], [[-37.75, 135.9], 1.3]];
  for (const [[x, z], top] of upright) { const [e, n] = site(x, z), high = Math.max(-99, ...obstacles.filter(o => pointInRing(e, n, o.footprint)).map(o => o.maxY ?? 99)) - A15_DATUM; expect(high > top - 0.1, "wall", `at ${x.toFixed(1)},${z.toFixed(1)} is ${high.toFixed(1)} m high, not ${top}`); }
  return { faults, summary: `${ENTRIES.length} doors, ${own.length} stairs, ${mapped} route points, ${spots} court and lot spots, ${marked.length + yard} bays, ${roofs} roofs, ${upright.length} walls and ${A15_BUILDINGS.size} buildings` };
}

export function checkScienceQuarter(scene: THREE.Object3D, world: WorldData, terrain: Terrain, obstacles: Obstacle[]): void {
  const { faults, summary } = scienceQuarterFaults(scene, world, terrain, obstacles);
  assert(!faults.length, `${faults.length} A15 faults:\n${faults.slice(0, 60).map(f => f.join(": ")).join("\n")}`);
  console.log(`A15: ${summary} passed.`);
}
