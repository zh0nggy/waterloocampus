import assert from "node:assert/strict";
import * as THREE from "three";
import { a13Flights, onCourt as onSouthCourt } from "../client/src/a13Site";
import { a15Flights, onCourt as onWestCourt } from "../client/src/a15Site";
import { a16Flights } from "../client/src/a16Site";
import type { Vec2, WorldData } from "@wc/shared";
import { site, toSite } from "../client/src/a05Site";
import { A14_BUILDINGS, A14_DATUM, A14_PLANS } from "../client/src/a14Plans";
import { A14_LOTS, A14_ROWS, a14Flights, COURTS, ENTRIES, EVEN_ROUTES, inA14, ISLANDS, LAUREL_TRAIL, onCourt, onDriveA14, onQuadSteps, outward, POOLS, QUAD_BANDS, RETAINING, SPOTS, STAIR_SLOPES, TARMAC, TRAIL_SEAM, WING_BEDS } from "../client/src/a14Site";
import { RING_PROFILES } from "../client/src/a14Grade";
import { PLATES } from "../client/src/a14Paint";
import { clearBays } from "../client/src/a02Lots";
import { insideRingRoad, isCampusSurface, RING_ROAD } from "../client/src/campusPaving";
import { FootprintCollider, type Obstacle } from "../client/src/collision";
import { BENCHES, LAMPS, RACKS } from "../client/src/landmarks/a14Grounds";
import { SIGN, SIGN_YAW } from "../client/src/landmarks/ringRoadDetails";
import { MASK_ALL_PATHS, PavementIndex, pointInRing } from "../client/src/pavement";
import type { Terrain } from "../client/src/terrain";
import { ZONES } from "../client/src/zones";
import { OPENINGS } from "../client/src/landmarks/a04Walls";
import { hangFaults, openingFaults, overRoadFaults, type Part, parts, pavedGrid } from "./part_checks";
import { pavingFaults } from "./paving_checks";
import { curbScraps, Drawn, floatFaults, sidewalkFaults, strayRoutes, walksOverCourts, windowFaults } from "./structure_checks";

const say = (p: Vec2) => toSite(...p).map(v => v.toFixed(1)).join(",");
/** What stands in a lane on purpose, as in the reference: the low wall and the bridge column between both halves of the lane beside EIT, the bollards at the staff door of Engineering 3,
 *  and the leaf of the staff door beside the garage door of the library. */
const IN_LANE: [number, number, number, number][] = [[204.2, -5.8, 205.2, 13], [305.8, 35.3, 308.6, 36.2], [35.9, 179.4, 36.4, 180.6]];
/** Crowns surround their trunks without touching them, wires hang, and the neighbours check their own buildings. */
const NOT_OURS = ({ name }: Part) => /foliage|wire|south-campus|student-science/.test(name);
/** Points along a line, with its direction and distance to the nearer end. */
function* trace(points: Vec2[], step = 0.5): Generator<{ p: Vec2; u: Vec2; end: number }> {
  const spans = points.slice(1).map((b, i) => Math.hypot(b[0] - points[i][0], b[1] - points[i][1])), total = spans.reduce((a, l) => a + l, 0);
  let past = 0;
  for (let i = 0; i < spans.length; past += spans[i++]) {
    const [a, b] = [points[i], points[i + 1]], u: Vec2 = [(b[0] - a[0]) / spans[i], (b[1] - a[1]) / spans[i]];
    for (let s = 0; s < spans[i]; s += step) yield { p: [a[0] + u[0] * s, a[1] + u[1] * s], u, end: Math.min(past + s, total - past - s) };
  }
}

/** Every A14 fault as [kind, text]. Positions are in plot metres. */
export function engineeringQuadFaults(scene: THREE.Object3D, world: WorldData, terrain: Terrain, obstacles: Obstacle[]): { faults: [string, string][]; summary: string } {
  let edges = 0;
  const faults: [string, string][] = [], expect = (ok: boolean, kind: string, text: string) => { if (!ok) faults.push([kind, text]); };
  const ground = (p: Vec2) => terrain.heightAt(...p), surface = (p: Vec2) => terrain.surfaceHeightAt(...p);
  const collider = new FootprintCollider(world.buildings, terrain, world.entrances), pavement = new PavementIndex(world.paths, world.parking ?? []);
  collider.addObstacles(obstacles);
  // Walks on campus have a paving of their own: slabs, setts, bricks, planks or herringbone. Only the concrete and worn asphalt that were seen there stay plain
  for (const p of world.paths) if (p.kind === "footway" && !p.bridge && p.points.every(q => inA14(...q) && insideRingRoad(...toSite(...q)))) expect(p.surface !== undefined, "paving", `a walk without campus paving at ${say(p.points[0])}`);
  // Campus paving stays inside Ring Road, whose outline here follows the mapped road. Beyond it, and on every crossing over it, paths have the normal style
  const outline = RING_ROAD.map(p => site(...p)), offLine = (p: Vec2) => Math.min(...outline.map((a, i) => { const b = outline[(i + 1) % outline.length], u = b[0] - a[0], v = b[1] - a[1], t = Math.max(0, Math.min(1, ((p[0] - a[0]) * u + (p[1] - a[1]) * v) / (u * u + v * v))); return Math.hypot(p[0] - a[0] - u * t, p[1] - a[1] - v * t); }));
  for (const p of world.paths) if (p.kind === "road" && p.name === "Ring Road" && p.points.length > 8) for (const q of p.points) if (toSite(...q)[1] < 340) expect(offLine(q) < 1, "ring", `Ring Road leaves its outline at ${say(q)}`);
  for (const p of world.paths) if (isCampusSurface(p.surface)) for (const q of p.points) expect(insideRingRoad(...toSite(...q)), "ring", `campus paving beyond Ring Road at ${say(q)}`);
  for (const { ring, color, road } of COURTS) if (!road && color !== undefined) for (const q of ring) expect(insideRingRoad(...q), "ring", `campus paving beyond Ring Road at ${q}`);
  // The trail beside Ring Road is one bike path of one kind from end to end
  for (const { p } of trace(LAUREL_TRAIL.map(q => site(...q)), 1)) expect(world.paths.some(w => w.kind === "cycleway" && !w.surface && w.points.some((b, i) => { const a = w.points[i - 1]; if (!a) return false; const u = b[0] - a[0], v = b[1] - a[1], t = Math.max(0, Math.min(1, ((p[0] - a[0]) * u + (p[1] - a[1]) * v) / (u * u + v * v || 1))); return Math.hypot(p[0] - a[0] - u * t, p[1] - a[1] - v * t) < 0.4; })), "trail", `the bike path is broken at ${say(p)}`);
  // Nothing stands on a road, a bike path or a crossing
  for (const w of world.paths) if (!w.bridge && ["road", "arterial", "cycleway", "crossing"].includes(w.kind)) for (const { p, u, end } of trace(w.points, 0.4)) if (inA14(...p) && end > 0.3) for (const side of w.kind === "road" ? [-3.6, -1.8, 0, 1.8, 3.6] : [-0.8, 0, 0.8]) {
    const q: Vec2 = [p[0] - u[1] * side, p[1] + u[0] * side]; expect(!collider.hit(...q, 0.1, surface(q) + 0.25), "road", `something stands on a ${w.kind} at ${say(q)}`);
  }
  // Ground and slabs stay below the treads of every stair
  for (const { origin: [e, n], dir: [u, v], half, steps, ramp } of terrain.a05Steps?.flights ?? []) if (inA14(e, n) && !ramp) for (const { s0, s1, y } of steps.slice(1)) for (const w of [-half * 0.8, 0, half * 0.8]) {
    const p: Vec2 = [e + (s0 + s1) / 2 * u - w * v, n + (s0 + s1) / 2 * v + w * u]; expect(ground(p) <= y + 0.03, "tread", `the ground stands ${Math.round((ground(p) - y) * 100)} cm over a tread at ${say(p)}`);
  }
  // Levels measured in the reference. Beside Ring Road the banks give way to a level street and sidewalk
  const fromLine = ([x, z]: Vec2, line: Vec2[]) => Math.min(...line.slice(1).map((b, i) => { const a = line[i], u = b[0] - a[0], v = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * u + (z - a[1]) * v) / (u * u + v * v))); return Math.hypot(x - a[0] - u * t, z - a[1] - v * t); }));
  const nearStreet = (p: Vec2) => RING_PROFILES.some(({ line }) => fromLine(p, line) < 14);
  for (const [x, z, y] of SPOTS) { const p = site(x, z), off = surface(p) - (y + A14_DATUM); if (inA14(...p) && !collider.buildingAt(...p) && surface(p) - ground(p) < 1 /* not on the footbridge of South Campus Hall */) expect(Math.abs(off) < (nearStreet([x, z]) ? 0.6 : 0.5), "level", `${off.toFixed(2)} m from its measured level at ${x},${z}`); }
  const paved = (p: Vec2) => pavement.inPathMask(...p, MASK_ALL_PATHS) || onCourt(...toSite(...p)) || onSouthCourt(...toSite(...p)) || onWestCourt(...toSite(...p)) || pavement.inParking(...p);
  const steps = terrain.a05Steps?.flights ?? [], first = steps.findIndex(f => { const [x, z] = toSite(...f.origin); return Math.hypot(x - a14Flights[0].x, z - a14Flights[0].z) < 0.05; });
  assert(first >= 0, "Missing A14 stairs");
  const own = steps.slice(first, first + a14Flights.length);
  const onStairs = (p: Vec2, reach = 1) => steps.some(({ origin: [x, y], dir: [u, v], half, length, landing }) => { const a = (p[0] - x) * u + (p[1] - y) * v, s = Math.abs(-(p[0] - x) * v + (p[1] - y) * u); return a > -landing - reach && a < length + reach && s < half + reach; });

  // Every walk on campus runs on into other paving, a stair or a door
  for (const { kind, bridge, points } of world.paths) if ((kind === "footway" || kind === "sidewalk") && !bridge) for (const [p, q] of [[points[0], points[1]], [points[points.length - 1], points[points.length - 2]]]) {
    if (!inA14(...p) || !insideRingRoad(...toSite(...p))) continue;
    const len = Math.hypot(p[0] - q[0], p[1] - q[1]) || 1, on = (d: number, s = 0): Vec2 => [p[0] + (p[0] - q[0]) / len * d - (p[1] - q[1]) / len * s, p[1] + (p[1] - q[1]) / len * d + (p[0] - q[0]) / len * s];
    const [x, z] = toSite(...p), door = ENTRIES.some(({ at: [a, b] }) => Math.hypot(a - x, b - z) < 2.5);
    // At a bend the next walk leaves to one side, so look all round the end but back along the walk itself
    const met = door || onStairs(p, 0.8) || [0.5, 1].some(d => paved(on(d)) || onStairs(on(d)) || collider.buildingAt(...on(d))) || [-1.7, 1.7].some(s => paved(on(0, s))) || world.paths.some(w => w.points !== points && w.points.some(o => Math.hypot(o[0] - p[0], o[1] - p[1]) < 0.3));
    expect(met, "end", `a ${kind} stops short at ${say(p)}`);
  }

  // One full surface on every walk: no strip of plain asphalt along the slabs
  for (const { ring, color } of COURTS) expect(color !== TARMAC, "brown strip", `plain asphalt beside the paving at ${ring[0]}`);
  // Every court touches other paving, a stair or a building, so none is an island in the lawn
  for (const { ring, road } of COURTS) if (!road) {
    const inside = (x: number, z: number) => pointInRing(x, z, ring); let met = false;
    ring.forEach(([x, z], i) => { const [u, v] = ring[(i + 1) % ring.length], long = Math.hypot(u - x, v - z); for (let t = 0; t < long && !met; t += 0.5) for (const side of [-0.5, 0.5]) { const q: Vec2 = [x + (u - x) * t / long - (v - z) / long * side, z + (v - z) * t / long + (u - x) / long * side], w = site(...q); if (!inside(...q) && (paved(w) || onStairs(w, 0.4) || collider.buildingAt(...w))) met = true; } });
    expect(met, "island", `the paving at ${ring[0]} touches nothing`);
  }
  // A crossing runs on into paving at both ends, over its whole width and without a gap
  for (const w of world.paths) if (w.kind === "crossing") for (const [p, q] of [[w.points[0], w.points[1]], [w.points[w.points.length - 1], w.points[w.points.length - 2]]]) {
    // One that ends in the middle of the bike path has arrived
    if (!inA14(...p) || world.paths.some(o => o.kind === "cycleway" && o.points.some(c => Math.hypot(c[0] - p[0], c[1] - p[1]) < 0.5))) continue;
    const len = Math.hypot(p[0] - q[0], p[1] - q[1]) || 1, u: Vec2 = [(p[0] - q[0]) / len, (p[1] - q[1]) / len];
    for (const d of [0.3, 0.8, 1.3, 1.8]) for (const side of [-0.8, 0, 0.8]) { const o: Vec2 = [p[0] + u[0] * d - u[1] * side, p[1] + u[1] * d + u[0] * side]; expect(paved(o) || onStairs(o, 0.4), "landing", `a crossing ends on lawn at ${say(o)}`); }
  }
  // Ring Road lies level from curb to curb and climbs without waves
  for (const { line } of RING_PROFILES) {
    const stops = [...trace(line.map(q => site(...q)), 2)].filter(({ end }) => end > 8), mid = stops.map(({ p }) => surface(p));
    stops.forEach(({ p, u }, i) => {
      const at = (d: number) => surface([p[0] - u[1] * d, p[1] + u[0] * d]), lean = Math.abs(at(3.4) - at(-3.4)) / 6.8; expect(lean < 0.03, "lean", `Ring Road leans ${(100 * lean).toFixed(1)}% at ${say(p)}`);
      if (i > 1 && i < stops.length - 2) { const wave = Math.abs(mid[i] - (mid[i - 2] + mid[i + 2]) / 2); expect(wave < 0.05, "wave", `Ring Road waves ${(100 * wave).toFixed(0)} cm at ${say(p)}`); }
    });
  }
  // The whole top step of a stair leads to open ground, never into a wall
  own.forEach(({ origin: [x, y], dir: [u, v], half, top, foot, landing }, i) => {
    if (top - foot < 0.8 || landing > 1 || STAIR_SLOPES.includes(a14Flights[i])) return;
    for (const share of [-0.8, -0.4, 0, 0.4, 0.8]) { const p: Vec2 = [x - (landing + 0.6) * u - half * share * v, y - (landing + 0.6) * v + half * share * u]; expect(!collider.hit(...p, 0.25, top + 0.25), "stair head", `stair ${i} climbs into a wall at ${say(p)}`); }
  });
  // The paving beside a stair stays level instead of following the bank down
  for (const { x, z, dx, dz, width, top, run, foot, ramp } of a14Flights) if (!ramp && run && foot !== undefined && top - foot > 0.8) for (const side of [-1, 1]) for (const off of [0.9, 1.6]) {
    const on = (s: number): Vec2 => [x + dx * s - dz * side * (width / 2 + off), z + dz * s + dx * side * (width / 2 + off)]; let steep = 0;
    for (let s = 0.5; s < run - 1; s += 0.5) { const a = on(s), b = on(s + 1); if (onCourt(...a) && onCourt(...b)) steep = Math.max(steep, Math.abs(ground(site(...a)) - ground(site(...b)))); }
    expect(steep < 0.2, "stair bank", `the paving falls ${(100 * steep).toFixed(0)}% beside the stair at ${x},${z}`);
  }

  // The ground is level with every threshold, across the door and two metres out, and nothing stands there.
  for (const { b, at: [x, z], y, face, width, steps: raised } of ENTRIES) {
    const [u, v] = outward(face), name = `${world.buildings.find(q => q.id === b)?.name ?? b} ${face}`;
    for (const d of raised ? [0.4, 0.8] : [0.5, 1.2, 2]) for (const s of [-0.45, 0, 0.45]) {
      const p = site(x + u * d - v * s * width, z + v * d + u * s * width), h = surface(p);
      expect(Math.abs(h - y) < 0.07, "door", `${name} at ${say(p)} is ${(100 * (h - y)).toFixed(0)} cm off its threshold`);
      if (!raised) expect(paved(p), "door", `${name} opens onto grass at ${say(p)}`);
    }
    for (const d of raised ? [0.7] : [0.7, 1.3]) { const p = site(x + u * d, z + v * d); expect(!collider.hit(...p, 0.3, surface(p) + 0.25), "door", `${name} is blocked at ${say(p)}`); }
  }
  // Climb every stair on the middle and near both sides, from the landing to the walk below.
  own.forEach(({ origin: [x, y], dir: [u, v], half, top, foot, length, landing }, i) => {
    if (top === foot) return; // A deck is level and ends at walls or at other decks
    const at = (s: number, side: number): Vec2 => [x + s * u - side * v, y + s * v + side * u];
    for (const side of [0, 0.4 - half, half - 0.4]) {
      const start = landing < 0.1 && STAIR_SLOPES.includes(a14Flights[i]) ? 0.4 : 0; // The paving beside the lecture hall stair starts at a wall
      let last = surface(at(start || -Math.min(0.3, landing / 2), side));
      expect(Math.abs(last - top + (start && (top - foot) * start / length)) < (start ? 0.15 : 0.04), "stairs", `${i}: the landing is at ${last.toFixed(2)}, not ${top.toFixed(2)}`);
      for (let s = start; s < length + 1.2; s += 0.1) {
        const p = at(s, side), h = surface(p);
        expect(h <= last + 0.03 && last - h < 0.24, "stairs", `${i}: ${(100 * (h - last)).toFixed(0)} cm step at ${say(p)}`);
        expect(!collider.hit(...p, 0.25, h + 0.25), "stairs", `${i}: blocked at ${say(p)}`);
        expect(h >= ground(p) - 0.02, "stairs", `${i}: under the ground at ${say(p)}`);
        last = h;
      }
      expect(Math.abs(last - foot) < 0.2, "stairs", `${i}: ends ${(100 * (last - foot)).toFixed(0)} cm from its foot`);
    }
  });
  // Every route is open, level across and even.
  let mapped = 0;
  const under = (p: Vec2) => { const [x, z] = toSite(...p); return x < 60 && z < 112; };
  for (const path of world.paths) {
    const drive = ["arterial", "road", "service"].includes(path.kind);
    for (const { p: [e, n], u, end } of trace(path.points)) {
      if (!inA14(e, n) || path.bridge) continue;
      mapped++;
      const r = Math.min((path.width ?? 2) * 0.45, 3), side = (s: number): Vec2 => [e - u[1] * s * r, n + u[0] * s * r];
      // The way under Biology 1 belongs to the next area
      if (end > (drive ? 3 : 0.8) && !under([e, n]) && surface([e, n]) - ground([e, n]) < 1 /* the dock under the footbridge */) expect([0, 0.7, -0.7].some(s => !collider.hit(...side(s), drive ? 0.9 : 0.35, surface(side(s)) + 0.25)), "blocked", `${path.kind} at ${say([e, n])}`);
      if (path.kind === "crossing" || end < 2 || onStairs([e, n], 2.2) || onQuadSteps(...toSite(e, n), 1)) continue;
      const lean = Math.abs(ground(side(1)) - ground(side(-1))) / (2 * r), climb = Math.abs(ground([e + u[0], n + u[1]]) - ground([e - u[0], n - u[1]])) / 2;
      expect(lean < (path.court ? 0.11 : drive ? 0.12 : 0.15), "lean", `${path.kind}${path.court ? " court" : ""} ${(100 * lean).toFixed(1)}% at ${say([e, n])}`);
      expect(climb < (drive ? 0.12 : 0.15), "climb", `${path.kind} ${(100 * climb).toFixed(1)}% at ${say([e, n])}`);
    }
  }
  // The outline of a paved area is not a walk round its rim
  for (const { kind, court, points } of world.paths) if (kind === "footway" && !court && points.length > 3 && Math.hypot(points[0][0] - points[points.length - 1][0], points[0][1] - points[points.length - 1][1]) < 0.1 && points.some(p => inA14(...p)))
    expect(Math.abs(points.reduce((t, [e, n], i) => { const [u, v] = points[(i + 1) % points.length]; return t + e * v - u * n; }, 0) / 2) < 100, "outline", `a walk follows the rim of a paved area at ${say(points[0])}`);
  // The trail beside Ring Road and the other border routes are level across and do not ripple
  for (const { line, half } of [{ line: LAUREL_TRAIL, half: 1.3 }, { line: TRAIL_SEAM, half: 1.3 }, ...EVEN_ROUTES.map(r => ({ line: r.line, half: r.core - 0.4 }))]) for (const { p: [e, n], u } of [...trace(line.map(p => site(...p)))].filter(q => q.end > 9)) {
    const h = (along: number, over = 0) => ground([e + u[0] * along - u[1] * over, n + u[1] * along + u[0] * over]), lean = Math.abs(h(0, half) - h(0, -half)) / (2 * half), wave = Math.max(...[-half, 0, half].map(o => Math.abs(h(4, o) + h(-4, o) - 2 * h(0, o)) / 2));
    expect(lean < 0.03 && wave < 0.05, "trail", `leans ${(100 * lean).toFixed(1)}% and waves ${(100 * wave).toFixed(1)} cm at ${say([e, n])}`);
  }
  // The yellow plates of the crossings lie on paving, not on asphalt or across the bars of another crossing
  const ringRoad = world.paths.filter(p => p.kind === "road" && p.name === "Ring Road").flatMap(p => p.points.slice(1).map((b, i): [Vec2, Vec2] => [toSite(...p.points[i]), toSite(...b)]));
  for (const [[x, z], [u, v], long, wide] of PLATES) for (const [a, b] of [[0, 0], [0.45, 0.4], [0.45, -0.4], [-0.45, 0.4], [-0.45, -0.4]]) {
    const l = Math.hypot(u, v), q: Vec2 = [x + u / l * a * long - v / l * b * wide, z + v / l * a * long + u / l * b * wide];
    const off = Math.min(...ringRoad.map(([c, d]) => { const e = d[0] - c[0], f = d[1] - c[1], t = Math.max(0, Math.min(1, ((q[0] - c[0]) * e + (q[1] - c[1]) * f) / (e * e + f * f || 1))); return Math.hypot(q[0] - c[0] - e * t, q[1] - c[1] - f * t); }));
    expect(off > 3.75 && !onDriveA14(...site(...q)), "plate", `the plate at ${x},${z} lies on asphalt`);
  }
  // Courts and lots have no hollows, ridges or steep places.
  let spots = 0;
  const even = (name: string, ring: Vec2[], keep: (x: number, z: number) => boolean, slope: number) => {
    const xs = ring.map(p => p[0]), zs = ring.map(p => p[1]);
    for (let x = Math.min(...xs) + 1; x < Math.max(...xs); x += 1.5) for (let z = Math.min(...zs) + 1; z < Math.max(...zs); z += 1.5) {
      if (![[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]].every(([a, b]) => keep(x + a, z + b)) || onStairs(site(x, z), 1.6) || RETAINING.some(([[a, b], [c, d]]) => x > Math.min(a, c) - 1.4 && x < Math.max(a, c) + 1.4 && z > Math.min(b, d) - 1.4 && z < Math.max(b, d) + 1.4)) continue;
      const h = (a: number, b: number) => ground(site(x + a, z + b)), tilt = Math.hypot(h(1, 0) - h(-1, 0), h(0, 1) - h(0, -1)) / 2, bend = Math.max(Math.abs(h(1, 0) + h(-1, 0) - 2 * h(0, 0)), Math.abs(h(0, 1) + h(0, -1) - 2 * h(0, 0)));
      expect(tilt < slope && bend < 0.12, name, `tilts ${(100 * tilt).toFixed(1)}% and bends ${(100 * bend).toFixed(1)} cm at ${x.toFixed(1)},${z.toFixed(1)}`); spots++;
    }
  };
  // Walls that reach the ground. Upper floors stand out over some walks.
  const inBuilding = (x: number, z: number) => Object.values(A14_PLANS).some(({ volumes }) => volumes.some(v => v.from < 0 && pointInRing(x, z, v.ring)));
  // The lawn falls beside the south stair of the lecture hall, and the paving falls on the curved steps of the quad, and where the walk from Ring Road joins the sloping passage beside Pollock Hall
  COURTS.forEach(({ ring, lawns }, i) => even(`court ${i}`, ring, (x, z) => pointInRing(x, z, ring) && !lawns?.some(l => pointInRing(x, z, l)) && !inBuilding(x, z) && !onQuadSteps(x, z, 1.4) && !(x > 320 && x < 326 && z > 95 && z < 104) && !(x > 194 && x < 206 && z > 211.7 && z < 220), 0.16));
  for (const [id, ring] of Object.entries(A14_LOTS)) even(`lot ${id}`, ring.map(p => toSite(...p)), (x, z) => pointInRing(...site(x, z), ring), 0.06);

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
  for (const bed of [...ISLANDS, ...WING_BEDS]) for (const [x, z] of bed) expect(!inBuilding(x, z), "bed", `a bed reaches into a wall at ${x},${z}`);
  for (const [a, b, c, d] of POOLS) expect(onCourt(a - 0.5, (b + d) / 2) || onCourt((a + c) / 2, b - 0.5), "pool", `no paving beside the pool at ${a},${b}`);

  // Every car park shows its marked bays, about a third of them taken, on even ground.
  const marked = clearBays(A14_ROWS, pavement, world.buildings);
  for (const [id, ring] of Object.entries(A14_LOTS)) {
    const own = marked.filter(b => pointInRing(...b.centre, ring)), taken = own.filter(b => b.car);
    expect(own.length >= 3, "bays", `${id} has ${own.length} marked bays`);
    for (const b of own) expect(b.corners.every(p => pavement.inParking(...p)), "bays", `a bay of ${id} leaves the asphalt at ${toSite(...b.centre).map(v => v.toFixed(1))}`);
    for (const { centre: [e, n] } of taken) { const ys = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([u, v]) => ground([e + u * 1.5, n + v * 1.5])); expect(Math.max(...ys) - Math.min(...ys) < 0.24, "bays", `a car of ${id} stands on uneven ground`); }
  }
  { const share = marked.filter(b => b.car).length / marked.length; expect(share > 0.18 && share < 0.45, "bays", `${(100 * share).toFixed(0)}% of the bays are taken`); }

  // Each building stands once, is solid and is closed on top at the height of its volumes.
  const built = scene.getObjectByName("engineering-quad-landmarks"), down = new THREE.Raycaster();
  // Every paving in the quarter is one clean surface that joins the next one, without scraps, strips, dead ends or lumps
  faults.push(...pavingFaults(scene.userData.paving, terrain, { ring: ZONES.get("A14")!.map(p => toSite(...p)), stairs: [...a13Flights, ...a14Flights, ...a15Flights, ...a16Flights], walls: RETAINING, paths: world.paths, parking: world.parking ?? [],
    closed: (x, z) => collider.buildingAt(...site(x, z)) !== null || ENTRIES.some(({ at: [a, b] }) => Math.hypot(a - x, b - z) < 2), allow: [[210.4, 260, 1.5, "the lane behind Douglas Wright ends here in the reference too"]] }));
  if (!built) { expect(false, "building", "the A14 buildings are missing"); return { faults, summary: "ground only" }; }
  scene.updateMatrixWorld(true);
  // The WATERLOO sign has open letters on its wall in two lines, which read from the plaza side
  {
    const [c, s] = [Math.cos(SIGN_YAW), Math.sin(SIGN_YAW)], at = (u: number, v: number, y: number) => new THREE.Vector3(SIGN[0] + u * c + v * s, y, -(SIGN[1] + u * s - v * c));
    // Only the triangles around the sign, so that the many rays stay quick
    const near: number[] = [], p = new THREE.Vector3();
    scene.traverse(o => {
      const mesh = o as THREE.Mesh, pos = mesh.isMesh && !(o as THREE.InstancedMesh).isInstancedMesh ? mesh.geometry.getAttribute("position") : undefined; if (!pos) return;
      const index = mesh.geometry.index, n = index?.count ?? pos.count;
      for (let i = 0; i < n; i += 3) { const v = [0, 1, 2].map(k => index ? index.getX(i + k) : i + k); if (Math.hypot(pos.getX(v[0]) + o.position.x - SIGN[0], pos.getZ(v[0]) + o.position.z + SIGN[1]) < 6) for (const k of v) near.push(...p.fromBufferAttribute(pos, k).applyMatrix4(o.matrixWorld).toArray()); }
    });
    const part = new THREE.Mesh(new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(near, 3)), new THREE.MeshBasicMaterial());
    down.set(at(4.08, 0, 5), new THREE.Vector3(0, -1, 0)); const wall = down.intersectObject(part)[0]?.point.y ?? NaN;
    const row = (h: number) => { let marks = "", last = false; for (let u = -4; u <= 4; u += 0.02) { const ray = new THREE.Raycaster(at(u, 0.6, wall + h), new THREE.Vector3(-s, 0, -c), 0, 1.2), hit = ray.intersectObject(part).length > 0; if (hit && !last) marks += "|"; last = hit; } return marks.length; };
    // Strokes crossed half way up: W 4, A 2, T 1, E 1, R 2, L 1, O 2, O 2. The upper line has 12 letters.
    const [lower, upper, over] = [row(0.4), row(1.3), row(1.8)]; expect(lower >= 12 && lower <= 17 && upper >= 13 && upper <= 24 && over === 0, "sign", `the WATERLOO sign shows ${lower} and ${upper} strokes, ${over} above`);
  }
  // The curved steps are drawn over the gap in the paving
  // No gap in the glazed ground floor of Physics, seen from the lawn north of it
  for (let x = 108; x < 165; x += 0.5) for (const h of [0.5, 1.6, 2.7, 3.3]) for (const slant of [-6, 0, 6]) {
    if (inBuilding(x, 114) || inBuilding(x + slant * 0.4, 118) || x > 120 && x < 150) continue;
    const from = site(x, 114), to = site(x + slant, 124.5), way = new THREE.Vector3(to[0] - from[0], 0, from[1] - to[1]), far = way.length(), at = x + slant; if (at < 110 || at > 152 || at > 128 && at < 144) continue;
    down.set(new THREE.Vector3(from[0], 1.3 + h, -from[1]), way.normalize()); const hit = down.intersectObject(built!, true)[0]?.distance ?? Infinity; expect(hit < far * 1.25, "hole", `you can see through Physics at ${at}, ${h} m up`);
  }
  // Heights come from an index of the triangles by position. A ray through whole meshes took minutes.
  const indexes = new Map<THREE.Object3D, Drawn>(), quarter = ZONES.get("A14")!.map(p => toSite(...p));
  const topAt = (object: THREE.Object3D, p: Vec2) => { let drawn = indexes.get(object); if (!drawn) indexes.set(object, drawn = new Drawn(object, quarter, 20)); return drawn.column(...toSite(...p))[0] ?? -Infinity; };
  for (const band of QUAD_BANDS) { const half = band.length / 2; for (let i = 1; i < half - 1; i += 2) { const a = band[i], b = band[band.length - 1 - i], p: Vec2 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], off = topAt(built, p) - ground(p); expect(off > -0.05 && off < 1.6, "steps", `no curved step is drawn at ${say(p)}`); } }
  // No loose parts, nothing in a lane, and every door and garage door leads somewhere. The south edge belongs to Modern Languages, which its own checks cover
  { const near = (x: number, z: number) => inA14(...site(x, z)), drawn = new Drawn(scene, quarter, 20), all = parts(drawn, (x, z) => x > -24 && x < 448 && z > -72 && z < 348), ours = ({ box: [a, , c, d, , f] }: Part) => near((a + d) / 2, (c + f) / 2);
    // A drive runs in under the wall, so the frame of a garage door lies over its asphalt
    const atWall = (x: number, z: number) => [[0, 0], [0.35, 0], [-0.35, 0], [0, 0.35], [0, -0.35]].some(([a, c]) => inBuilding(x + a, z + c));
    const grid = pavedGrid(scene.userData.paving ?? [], quarter, (world.parking ?? []).map(l => l.footprint.map(p => toSite(...p))), [...a13Flights, ...a14Flights, ...a15Flights, ...a16Flights]);
    faults.push(...hangFaults(drawn, all, terrain, part => NOT_OURS(part) || !ours(part)), ...overRoadFaults(all.filter(ours), terrain, (x, z) => grid.lane(x, z) && !atWall(x, z), part => NOT_OURS(part) || IN_LANE.some(([a, b, c, d]) => { const [l, , t, r, , s] = part.box, x = (l + r) / 2, z = (t + s) / 2; return x > a && x < c && z > b && z < d; })),
      ...openingFaults(OPENINGS, drawn, terrain, { inside: (x, z) => near(x, z) && !(x < 200 && z > 286), ...grid, raised: (x, z) => onStairs(site(x, z), 0.5) }),
      // No glass below the ground, no wall that ends above it, sidewalks of one width, and no graded route without paving
      ...windowFaults(drawn, terrain, (x, z) => near(x, z) && !(x < 200 && z > 286)), ...floatFaults(drawn, terrain, world.buildings.filter(b => A14_BUILDINGS.has(b.id)).map(b => ({ name: b.name ?? b.id, ring: b.footprint.map(p => toSite(...p)) }))),
      ...sidewalkFaults(scene.userData.paving ?? [], world.paths, near).faults, ...walksOverCourts(scene.userData.paving ?? [], world.paths, near), ...curbScraps(scene.userData.paving ?? [], near), ...strayRoutes(scene.userData.paving ?? [], world.paths, near, p => onStairs(p, 0.6) || onQuadSteps(...toSite(...p), 1) || collider.buildingAt(...p) !== null || pavement.inParking(...p))); }
  // No raised curb runs across the sill of a garage door
  { const curbs = ((scene.userData.paving ?? []) as { rings: Vec2[][]; color: number; layer: string }[]).filter(l => l.layer === "border" && l.color === 0xcecabf);
    for (const { kind, at, out, half } of OPENINGS) if (kind === "shutter" && inA14(...at)) {
      const over = [-0.6, 0, 0.6].some(t => [0.08, 0.16, 0.24].some(d => { const p: Vec2 = [at[0] + out[0] * d - out[1] * half * t, at[1] + out[1] * d + out[0] * half * t]; return curbs.some(({ rings }) => pointInRing(...p, rings[0]) && !rings.slice(1).some(r => pointInRing(...p, r))); }));
      expect(!over, "sill", `a curb runs across the garage door at ${say(at)}`); } }
  // Lawn meets campus paving level: beside an open edge the drawn grass is no lower than a few centimetres
  const lawn = scene.getObjectByName("paths-millar-sides");
  if (!lawn) expect(false, "lawn edge", "the lawn beside the paving is missing");
  // Plain concrete pads keep a kerb
  else for (const { ring, road, color } of COURTS) if (!road && color !== undefined) ring.forEach(([x, z], i) => {
    const [u, v] = ring[(i + 1) % ring.length], long = Math.hypot(u - x, v - z); if (long < 1.5) return;
    const [mx, mz] = [(x + u) / 2, (z + v) / 2], way = pointInRing(mx + (v - z) / long * 0.05, mz - (u - x) / long * 0.05, ring) ? -1 : 1, at = (d: number): Vec2 => [mx + way * (v - z) / long * d, mz - way * (u - x) / long * d];
    if ([0.15, 0.5, 1, 1.6].some(d => paved(site(...at(d))) || inBuilding(...at(d)) || onStairs(site(...at(d))) || onQuadSteps(...at(d), 1)) || !inA14(...site(...at(1)))) return;
    const p = site(...at(0.15)), low = ground(p) + terrain.parkingLift - Math.max(...[[0, 0], [0.03, 0.02], [-0.02, 0.03]].map(([e, n]) => topAt(lawn, [p[0] + e, p[1] + n]))); edges++;
    expect(low < 0.06, "lawn edge", `the paving stands ${(100 * low).toFixed(0)} cm over the grass at ${say(p)}`);
  });
  // No tie of the tracks shows through a walk
  scene.traverse(object => {
    if (!(object instanceof THREE.InstancedMesh) || object.name !== "rail-ties") return;
    const m = new THREE.Matrix4(), c = new THREE.Vector3();
    for (let i = 0; i < object.count; i++) { object.getMatrixAt(i, m); c.setFromMatrixPosition(m); const p: Vec2 = [c.x, -c.z], [x, z] = toSite(...p); if (x > 335 && x < 362 && z > 25 && z < 45) expect(!pavement.inPathMask(...p, MASK_ALL_PATHS, -0.6), "tie", `a tie lies in the walk at ${say(p)}`); }
  });
  let roofs = 0;
  for (const [id, { volumes, datum }] of Object.entries(A14_PLANS)) {
    expect(world.buildings.filter(b => b.id === id).length === 1, "building", `${id} does not appear once`);
    for (const { ring, to, from } of volumes) {
      const [x, z] = [0, 1].map(k => (Math.min(...ring.map(p => p[k])) + Math.max(...ring.map(p => p[k]))) / 2);
      if (!pointInRing(x, z, ring)) continue;
      const high = Math.max(...volumes.filter(v => pointInRing(x, z, v.ring)).map(v => v.to)); if (high !== to || to < 2) continue;
      const [e, n] = site(x, z); down.set(new THREE.Vector3(e, 200, -n), new THREE.Vector3(0, -1, 0));
      const top = down.intersectObject(built, true)[0]?.point.y ?? -Infinity, want = to + datum;
      expect(top > want - 1.2 && top < want + 5, "roof", `${id} is ${top.toFixed(1)} m high at ${x.toFixed(0)},${z.toFixed(0)}, not ${want.toFixed(1)}`); roofs++;
      if (from < 0 && to > 2) expect(collider.hit(e, n, 0.25, ground([e, n]) + 0.4), "building", `${id} is not solid at ${x.toFixed(0)},${z.toFixed(0)}`);
    }
  }
  return { faults, summary: `${ENTRIES.length} doors, ${own.length} stairs, ${mapped} route points, ${spots} court and lot spots, ${marked.length} bays, ${edges} lawn edges, ${roofs} roofs and ${A14_BUILDINGS.size} buildings` };
}

export function checkEngineeringQuad(scene: THREE.Object3D, world: WorldData, terrain: Terrain, obstacles: Obstacle[]): void {
  const { faults, summary } = engineeringQuadFaults(scene, world, terrain, obstacles);
  assert(!faults.length, `${faults.length} A14 faults:\n${faults.slice(0, 60).map(f => f.join(": ")).join("\n")}`);
  console.log(`A14: ${summary} passed.`);
}
