import assert from "node:assert/strict";
import * as THREE from "three";
import type { Vec2, WorldData } from "@wc/shared";
import { clearBays } from "../client/src/a02Lots";
import { COMPLEX_LOTS } from "../client/src/a12Grade";
import { A12_BUILDINGS, A12_OPEN, A12_PLANS, complex, COMPLEX_FLOOR, COMPLEX_STAIRS, HOMES_SOUTH, HOMES_WEST, PICNIC_POSTS, SERVERY_FRONT, SERVERY_POSTS, SERVERY_REAR, SERVICE_CENTRE, WASHROOM } from "../client/src/a12Plans";
import { A12_LOTS, BEDS, BORDERS, A12_MEDIANS, A12_ROAD_LOTS, A12_ROADS, A12_ROWS, COURT, DIAMONDS, inA12, LAKE_BRIDGE, TIMBER_BRIDGE } from "../client/src/a12Site";
import { A09_PADS, inA09 } from "../client/src/a09Site";
import { inA10, LOT_MOUTH, NARROWED } from "../client/src/a10Site";
import { clipWorldToBounds, computeMapBounds } from "../client/src/bounds";
import { FootprintCollider, type Obstacle } from "../client/src/collision";
import { MASK_ALL_PATHS, MASK_ANY_ROAD, PavementIndex, pointInRing } from "../client/src/pavement";
import type { Terrain } from "../client/src/terrain";

const say = (p: Vec2) => p.map(v => v.toFixed(1)).join(",");
const SOUTH = -855;
/** Points along a line, with its direction and distance to the nearer end. */
function* trace(points: Vec2[], step = 0.5): Generator<{ p: Vec2; u: Vec2; end: number }> {
  const spans = points.slice(1).map((b, i) => Math.hypot(b[0] - points[i][0], b[1] - points[i][1])), total = spans.reduce((a, l) => a + l, 0);
  let past = 0;
  for (let i = 0; i < spans.length; past += spans[i++]) {
    const [a, b] = [points[i], points[i + 1]], u: Vec2 = [(b[0] - a[0]) / spans[i], (b[1] - a[1]) / spans[i]];
    for (let s = 0; s < spans[i]; s += step) yield { p: [a[0] + u[0] * s, a[1] + u[1] * s], u, end: Math.min(past + s, total - past - s) };
  }
}

/** Every A12 fault as [kind, text]. */
export function parkBauerFaults(scene: THREE.Object3D, world: WorldData, terrain: Terrain, obstacles: Obstacle[]): { faults: [string, string][]; summary: string } {
  const ground = (e: number, n: number) => terrain.heightAt(e, n), faults: [string, string][] = [];
  const expect = (ok: boolean, kind: string, text: string) => { if (!ok) faults.push([kind, text]); };
  const collider = new FootprintCollider(world.buildings, terrain, world.entrances), pavement = new PavementIndex(world.paths, world.parking ?? []);
  collider.addObstacles(obstacles);

  // Lots are even planes, the pull-off by the picnic shelter among them. The yard's edge climbs with the park lane.
  const lane = A12_ROADS.filter(r => r.ease).flatMap(r => [...trace(r.line, 1)].map(({ p }) => p));
  let spots = 0;
  const pullOff = world.parking?.find(l => l.id === "w87329207")?.footprint;
  assert(pullOff, "Missing the pull-off lot");
  for (const [id, ring] of [...Object.entries(A12_LOTS).filter(([id]) => !A12_ROAD_LOTS.has(id)), ["w87329207", pullOff] as [string, Vec2[]]]) for (let e = Math.min(...ring.map(p => p[0])); e < Math.max(...ring.map(p => p[0])); e += 2) for (let n = Math.max(SOUTH, Math.min(...ring.map(p => p[1]))); n < Math.max(...ring.map(p => p[1])); n += 2) {
    if (![[0, 0], [1.5, 0], [-1.5, 0], [0, 1.5], [0, -1.5]].every(([u, v]) => pointInRing(e + u, n + v, ring) && !BEDS[id]?.some(b => pointInRing(e + u, n + v, b.ring)))) continue;
    const tilt = Math.hypot(ground(e + 1, n) - ground(e - 1, n), ground(e, n + 1) - ground(e, n - 1)) / 2, bend = Math.max(Math.abs(ground(e + 1, n) + ground(e - 1, n) - 2 * ground(e, n)), Math.abs(ground(e, n + 1) + ground(e, n - 1) - 2 * ground(e, n)));
    expect(tilt < (id === "w34732728" && lane.some(p => Math.hypot(p[0] - e, p[1] - n) < 9) ? 0.135 : 0.08) && bend < 0.08, "lot", `${id} tilts ${(100 * tilt).toFixed(1)}% and bends ${(100 * bend).toFixed(1)} cm at ${say([e, n])}`);
    spots++;
  }
  // The interior grid above misses every outside corner. Check the exact
  // vertices and curb runs, including the far side against the map border.
  let curbPoints = 0;
  for (const id of COMPLEX_LOTS) {
    const ring = A12_LOTS[id];
    for (const { p } of trace([...ring, ring[0]], 0.25)) {
      const delta = ground(...p) + terrain.parkingLift - COMPLEX_FLOOR;
      expect(Math.abs(delta) < 0.005, "lot curb", `${id} is ${(delta * 100).toFixed(1)} cm off level at ${say(p)}`);
      curbPoints++;
    }
  }
  // Bauer is level from curb to curb and climbs steadily. The drives lean gently.
  for (const { line, half, street, firm } of A12_ROADS) for (const { p: [e, n], u, end } of trace(line, 2)) {
    if (end < 12 || n < SOUTH || e < 505 || e > 960) continue;
    const r = street ? 6 : half - 0.9, name = street ? "street" : firm ? "walk" : "drive", lean = Math.abs(ground(e - u[1] * r, n + u[0] * r) - ground(e + u[1] * r, n - u[0] * r)) / (2 * r), bend = Math.abs(ground(e + 3 * u[0], n + 3 * u[1]) + ground(e - 3 * u[0], n - 3 * u[1]) - 2 * ground(e, n));
    expect(lean < (street ? 0.02 : 0.085), `${name} lean`, `${(100 * lean).toFixed(1)}% at ${say([e, n])}`);
    expect(bend < (street ? 0.05 : firm ? 0.2 : 0.17), `${name} bend`, `${(100 * bend).toFixed(1)} cm at ${say([e, n])}`);
  }
  // Every mapped route is open, level across and even.
  let mapped = 0;
  for (const path of world.paths) {
    const drive = ["arterial", "road", "service"].includes(path.kind);
    for (const { p: [e, n], u, end } of trace(path.points)) {
      if (!inA12(e, n) || n < SOUTH || path.bridge) continue;
      mapped++;
      const r = Math.min((path.width ?? 2) * 0.45, 3), open = [0, 0.7, -0.7].some(s => !collider.hit(e - u[1] * s * r, n + u[0] * s * r, drive ? 0.9 : 0.35, ground(e, n) + 0.2));
      if (end > (drive ? 3 : 0.8)) expect(open, "blocked", `${path.kind} at ${say([e, n])}`);
      if (path.kind === "crossing" || end < 2) continue;
      const lean = Math.abs(ground(e - u[1] * r, n + u[0] * r) - ground(e + u[1] * r, n - u[0] * r)) / (2 * r), climb = Math.abs(ground(e + u[0], n + u[1]) - ground(e - u[0], n - u[1])) / 2;
      expect(lean < (path.surface ? 0.15 : 0.11), "lean", `${path.name ?? path.kind} ${(100 * lean).toFixed(1)}% at ${say([e, n])}`);
      expect(climb < (path.surface ? 0.23 : 0.13), "climb", `${path.name ?? path.kind} ${(100 * climb).toFixed(1)}% at ${say([e, n])}`);
    }
  }
  // Follow both links from the residence aisle into the Pavilion lot.
  // The finished footprint catches grass gaps hidden by round path masks.
  const aisle: Vec2 = [734.53, -769.5], junction: Vec2 = [735.06, -768.92];
  expect(pavement.inPathMask(...aisle, MASK_ANY_ROAD), "route", "missing residence parking aisle");
  for (const link of [[aisle, junction, [728.22, -756.48], [737, -751.1]], [aisle, junction, [744, -763.9]]] as Vec2[][]) {
    expect(pavement.parkingIdAt(...link[link.length - 1]) === "w141723098", "route", "walk misses Pavilion lot");
    for (const { p } of trace(link, 0.2)) {
      const y = terrain.surfaceHeightAt(...p);
      expect(y >= ground(...p) + terrain.parkingLift - 0.005, "route", `grass on Pavilion link at ${say(p)}`);
      expect(!collider.hit(...p, 0.35, y + 0.2), "route", `blocked Pavilion link at ${say(p)}`);
    }
  }
  // The ground lies level in front of every home.
  let doors = 0;
  const homeRows: [typeof HOMES_WEST, number, number][] = [[HOMES_WEST, 6, 0], [HOMES_SOUTH[0], 4, 1], [HOMES_SOUTH[1], 4, 0]];
  for (const [row, count] of homeRows) {
    const { a, b } = row, len = Math.hypot(b[0] - a[0], b[1] - a[1]), u: Vec2 = [(b[0] - a[0]) / len, (b[1] - a[1]) / len], at = (s: number, out: number): Vec2 => [a[0] + u[0] * s + u[1] * out, a[1] + u[1] * s - u[0] * out];
    for (let i = 0; i < count; i++) {
      const t = len * (i + 0.5) / count, sink = ground(...at(t, 0.3)) - ground(...at(t, 2)), slope = Math.abs(ground(...at(t - 1, 1)) - ground(...at(t + 1, 1)));
      if (at(t, 2)[1] < SOUTH) continue;
      doors++;
      expect(slope < 0.12 && Math.abs(sink) < 0.3, "door", `a home has ${(100 * slope).toFixed(0)} cm across and ${(100 * sink).toFixed(0)} cm in front at ${say(at(t, 1))}`);
    }
  }
  // A player can walk up to each door of the residence and of the complex.
  for (const [name, p, out] of [["front", [605.45, -740], [-0.87, -0.5]], ["rear", [633.55, -724.2], [0.87, 0.5]], ["awning", [656.9, -723.35], [-0.51, 0.86]], ["court", [684.9, -751.8], [0.86, 0.51]], ["south", [685.15, -768.85], [0.51, -0.86]]] as [string, Vec2, Vec2][]) {
    doors++;
    for (const d of [0.6, 1.5, 3]) { const e = p[0] + out[0] * d, n = p[1] + out[1] * d; expect(!collider.hit(e, n, 0.3, ground(e, n) + 0.2), "door", `the ${name} door is blocked at ${say([e, n])}`); }
  }
  for (const { at: [u, v], dir: [p, q], landing, rise } of COMPLEX_STAIRS) {
    doors++;
    const [e, n] = complex(u - p * landing / 2, v - q * landing / 2), y = COMPLEX_FLOOR + rise;
    expect(y > ground(e, n) - 0.05, "stairs", `the landing at ${say([e, n])} is ${(ground(e, n) - y).toFixed(2)} m underground`);
  }
  // Medians stand in the carriageway, and the bridges meet the ground at both ends.
  for (const [a, b] of A12_MEDIANS) expect(pavement.inPathMask((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, MASK_ANY_ROAD), "median", `off the road at ${say(a)}`);
  for (const [a, b] of [LAKE_BRIDGE, TIMBER_BRIDGE]) for (const [p, q] of [[a, b], [b, a]] as [Vec2, Vec2][]) {
    const len = Math.hypot(q[0] - p[0], q[1] - p[1]), at = (d: number): Vec2 => [p[0] + (q[0] - p[0]) * d / len, p[1] + (q[1] - p[1]) * d / len], step = Math.abs(ground(...at(0.8)) - ground(...at(-0.8)));
    expect(step < 0.35, "bridge", `${(100 * step).toFixed(0)} cm step at ${say(p)}`);
  }
  // Both diamonds are even from home plate to the outfield.
  for (const { plate, left, right, foul } of DIAMONDS) for (const [dir, reach] of [[left, foul[0]], [right, foul[1]]] as [Vec2, number][]) for (let d = 3; d < reach - 6; d += 3) {
    const p = (t: number): Vec2 => [plate[0] + dir[0] * t, plate[1] + dir[1] * t], bend = Math.abs(ground(...p(d + 3)) + ground(...p(d - 3)) - 2 * ground(...p(d)));
    expect(bend < 0.12, "diamond", `${(100 * bend).toFixed(0)} cm bend at ${say(p(d))}`);
  }
  { const [c, s] = [Math.cos(COURT.yaw), Math.sin(COURT.yaw)], hs = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, z]) => ground(COURT.centre[0] + x * COURT.half[0] * c - z * COURT.half[1] * s, COURT.centre[1] + x * COURT.half[0] * s + z * COURT.half[1] * c)); expect(Math.max(...hs) - Math.min(...hs) < 0.45, "court", "the ball court is not even"); }
  // A through drive can fill a hole in a joined lot. Check the whole
  // planted perimeter against the drive widths, including the end caps.
  const beds = Object.values(BEDS).flat().filter(b => b.kind === "mulch").map(b => b.ring);
  for (const ring of [...BORDERS, ...beds]) {
    for (const { p } of trace([...ring, ring[0]], 0.25)) {
      expect(!pavement.inPathMask(...p, MASK_ANY_ROAD), "planting", `drive enters planting at ${say(p)}`);
    }
  }
  // Bays are drawn in every planned row.
  const bays = clearBays(A12_ROWS, pavement, world.buildings);
  A12_ROWS.forEach((row, i) => { const drawn = bays.filter(b => b.row === i).length; expect(drawn >= row.bays * 0.5, "bays", `row ${i} keeps ${drawn} of ${row.bays}`); });

  // Each building stands once, is solid and is closed on top.
  const built = scene.getObjectByName("waterloo-park-bauer-landmarks"), down = new THREE.Raycaster();
  assert(built, "Missing A12 buildings");
  scene.updateMatrixWorld(true);
  for (const id of A12_BUILDINGS) expect(world.buildings.filter(b => b.id === id).length === 1, "building", `${id} does not appear once`);
  // Shoot inward from the exposed wall, below the roof overhang. Checking
  // both the bays and their piers catches a continuous panel or a mirrored wall.
  const facade = new THREE.Raycaster(undefined, undefined, 0, 0.65);
  const wallPoint = (ring: Vec2[], edge: number, t: number, out: number): Vec2 => {
    const [x, z] = ring[edge], [u, v] = ring[(edge + 1) % ring.length], len = Math.hypot(u - x, v - z);
    return [x + ((u - x) * t + (v - z) * out) / len, z + ((v - z) * t - (u - x) * out) / len];
  };
  const face = (ring: Vec2[], edge: number, t: number, h: number, material: string) => {
    const [e, n] = wallPoint(ring, edge, t, 0.5), [x, z] = wallPoint(ring, edge, t, 0);
    facade.set(new THREE.Vector3(e, ground(x, z) + terrain.parkingLift + h, -n), new THREE.Vector3(x - e, 0, n - z).normalize());
    const first = facade.intersectObject(built, true)[0], hit = first?.object.name;
    expect(hit === "waterloo-park-bauer-" + material, "facade", `expected ${material} at ${say([x, z])} +${h} m, found ${hit}`);
    return first ? 0.5 - first.distance : -Infinity;
  };
  // Check from the actual brick line, independent of the builder's plot
  // transform. A skewed wall can hide only the far end of a garage row.
  let garages = 0;
  for (const [{ a, b }, count, seed] of homeRows) {
    const width = Math.hypot(b[0] - a[0], b[1] - a[1]) / count;
    for (let i = 0; i < count; i++) {
      const at = (offset: number) => i * width + ((i + seed) % 2 ? width - offset : offset);
      for (const t of [0.68, 1.85, 3.02]) {
        const depth = face([a, b], 0, at(t), 1.25, "trim");
        expect(depth > 0.045 && depth < 0.075, "garage", `panel off the brick face at ${say(wallPoint([a, b], 0, at(t), 0))}`);
      }
      face([a, b], 0, at(4.15), 1, "trim");
      face([a, b], 0, at(5.46), 1.25, "glass");
      garages++;
    }
  }
  for (const t of [4.74, 8.98, 13.24, 17.44, 21.63, 25.81, 30.03]) face(SERVICE_CENTRE, 1, t, 3.7, "trim");
  for (const t of [1, 6.86, 11.11, 15.34, 19.54, 23.72, 27.92, 32.4]) face(SERVICE_CENTRE, 1, t, 2, "brick");
  for (const t of [2, 4.5, 8.5, 14.4, 20.6, 23.5, 28.3, 33.3]) face(SERVICE_CENTRE, 3, t, 2.2, "glass");
  for (const t of [5, 7.2]) face(SERVICE_CENTRE, 2, t, 2.2, "glass");
  face(SERVICE_CENTRE, 0, 5, 2, "brick");
  for (const [ring, edge, centre] of [
    [SERVICE_CENTRE, 1, 33.46], [SERVICE_CENTRE, 2, 2.89],
    [SERVERY_REAR, 1, 8.4], [SERVERY_FRONT, 2, 5.19], [SERVERY_FRONT, 3, 2.8],
    [WASHROOM, 1, 1.4], [WASHROOM, 1, 3.97], [WASHROOM, 3, 4.11],
  ] as [Vec2[], number, number][]) {
    face(ring, edge, centre, 1, "trim");
    const floor = ground(...wallPoint(ring, edge, centre, 0));
    for (const t of [centre - 0.5, centre, centre + 0.5]) for (const out of [0.5, 1.2]) {
      const p = wallPoint(ring, edge, t, out);
      expect(Math.abs(ground(...p) - floor) < 0.05, "door", `uneven landing at ${say(p)}`);
      expect(!collider.hit(...p, 0.3, floor + 0.2), "door", `blocked landing at ${say(p)}`);
    }
    doors++;
  }
  for (const p of [...PICNIC_POSTS.flat(), ...SERVERY_POSTS]) {
    expect(collider.hit(...p, 0.1, ground(...p) + 1), "post", `missing column collision at ${say(p)}`);
  }
  for (const [id, { ring, height }] of Object.entries(A12_PLANS)) {
    const inner = ring.map((p): Vec2 => { const c = [0, 1].map(k => ring.reduce((s, q) => s + q[k], 0) / ring.length); return [(p[0] * 3 + c[0]) / 4, (p[1] * 3 + c[1]) / 4]; }).find(p => pointInRing(...p, ring));
    if (!inner) continue;
    const [e, n] = inner;
    if (!A12_OPEN.has(id) && !id.startsWith("w1158581702")) expect(collider.hit(e, n, 0.25, ground(e, n) + 0.4), "building", `${id} is not solid at ${say(inner)}`);
    down.set(new THREE.Vector3(e, 200, -n), new THREE.Vector3(0, -1, 0));
    const top = down.intersectObject(built, true)[0]?.point.y ?? -Infinity;
    expect(top > ground(e, n) + height * 0.4 && top < ground(e, n) + height + 7, "building", `${id} is ${(top - ground(e, n)).toFixed(1)} m high, not ${height}`);
  }
  const edge = computeMapBounds(world, terrain).minN;
  expect(Math.abs(edge + 860.05) < 0.02, "edge", `the map ends at ${edge.toFixed(1)}`);
  // Every path that the border cuts off ends along it
  const bounds = computeMapBounds(world, terrain);
  let cut = 0;
  for (const path of clipWorldToBounds(world, bounds).paths) for (const [k, [e, n]] of [path.points[0], path.points[path.points.length - 1]].entries()) {
    const along = Math.min(Math.abs(e - bounds.minE), Math.abs(e - bounds.maxE)) < 1e-3 ? "north" : Math.min(Math.abs(n - bounds.minN), Math.abs(n - bounds.maxN)) < 1e-3 ? "east" : undefined;
    if (along) cut++;
    expect(path.cut?.[k] === along, "edge", `${path.kind} has the wrong end at ${say([e, n])}`);
  }
  expect(cut > 20, "edge", `only ${cut} paths reach the border`);
  // No path stops just short of the border, and none changes its width where it runs on into another.
  const here = (p: Vec2) => inA09(...p) || inA10(...p) || inA12(...p), flat = clipWorldToBounds(world, bounds).paths.filter(p => !p.bridge && p.points.length > 1);
  const nodes = new Map<string, { width: number; kind: string; at: Vec2; end: boolean }[]>();
  for (const { kind, width, surface, points } of flat) points.forEach((at, i) => nodes.set(at.join("/"), [...nodes.get(at.join("/")) ?? [], { width: width ?? 0, kind: `${kind} ${surface ?? ""}`, at, end: i === 0 || i === points.length - 1 }]));
  for (const list of nodes.values()) {
    const [{ at, kind, width, end }, other] = list, gap = Math.min(at[0] - bounds.minE, bounds.maxE - at[0], at[1] - bounds.minN, bounds.maxN - at[1]);
    if (list.length === 1 && end && gap > 1e-3 && gap < 3.5 && (here(at) || at[0] > 500 && at[1] < 120)) expect(false, "edge", `${kind} stops ${gap.toFixed(2)} m short at ${say(at)}`);
    if (list.length === 2 && end && other.end && here(at) && kind.startsWith("footway") && kind === other.kind && width && other.width) expect(Math.abs(width - other.width) < 0.3 || NARROWED.some(([q]) => Math.hypot(q[0] - at[0], q[1] - at[1]) < 0.05) || A09_PADS.some(ring => pointInRing(...at, ring)), "width", `${kind} steps from ${width} to ${other.width} m at ${say(at)}`);
  }
  expect(flat.some(p => p.kind === "sidewalk" && p.points.some((q, i) => i > 0 && [q, p.points[i - 1]].every(r => LOT_MOUTH.some(m => Math.hypot(m[0] - r[0], m[1] - r[1]) < 0.05)))), "walk", "the south sidewalk of Seagram has no point at the lot's mouth");
  // Fences and light poles of the diamonds stand clear of every path. A path may only end at a fence.
  const clear = (p: Vec2) => Math.min(...flat.flatMap(({ kind, width = 2, points }) => kind === "crossing" || points.every(q => Math.hypot(q[0] - p[0], q[1] - p[1]) > 90) ? [] : points.slice(1).map((b, i) => {
    const a = points[i], u = b[0] - a[0], v = b[1] - a[1], t = Math.max(0, Math.min(1, ((p[0] - a[0]) * u + (p[1] - a[1]) * v) / (u * u + v * v || 1)));
    const atEnd = [points[0], points[points.length - 1]].some(q => Math.hypot(q[0] - p[0], q[1] - p[1]) < 1.5);
    return atEnd ? Infinity : Math.hypot(p[0] - a[0] - t * u, p[1] - a[1] - t * v) - width / 2;
  })));
  for (const { fence, stop, lights, stands, plate } of DIAMONDS) {
    // The rows of a stand reach 1.4 m back from the line that faces the field.
    for (const [a, b] of stands) {
      const u = b[0] - a[0], v = b[1] - a[1], len = Math.hypot(u, v), side = (plate[0] - a[0]) * -v + (plate[1] - a[1]) * u > 0 ? -1 : 1;
      for (const { p } of trace([a, b])) { const back: Vec2 = [p[0] - v / len * side * 1.4, p[1] + u / len * side * 1.4]; expect(Math.min(clear(p), clear(back)) > 0.2 && ![p, back].some(q => pavement.nearestParkingEdge(...q, 0.4) || pavement.inParking(...q)), "diamond stand", `on or beside paving at ${say(p)}`); }
    }
    for (const line of [fence, stop]) for (const { p } of trace(line)) expect(clear(p) > 0.2, "diamond fence", `${(100 * clear(p)).toFixed(0)} cm from a path at ${say(p)}`);
    for (const p of lights) expect(clear(p) > 0.5, "diamond light", `${(100 * clear(p)).toFixed(0)} cm from a path at ${say(p)}`);
  }
  // The ground stays below the timber bridge from end to end
  {
    const [a, b] = TIMBER_BRIDGE, len = Math.hypot(b[0] - a[0], b[1] - a[1]), deck = ground(...a);
    for (let s = 2.2; s < len - 1; s += 0.5) for (const w of [-1.4, 0, 1.4]) {
      const p: Vec2 = [a[0] + (b[0] - a[0]) * s / len - (b[1] - a[1]) * w / len, a[1] + (b[1] - a[1]) * s / len + (b[0] - a[0]) * w / len];
      expect(ground(...p) < deck - 0.15, "bridge", `the bank reaches the deck at ${say(p)}`);
    }
  }
  // Paths that meet share their point exactly
  const joints = world.paths.filter(p => !p.bridge).flatMap(p => [p.points[0], p.points[p.points.length - 1]]).filter(p => inA12(...p)), all = world.paths.flatMap(p => p.points).filter(p => inA12(...p));
  for (const p of joints) { const miss = all.find(q => { const gap = Math.hypot(p[0] - q[0], p[1] - q[1]); return gap > 0.01 && gap < 0.1; }); expect(!miss, "route", `two paths just miss each other at ${say(p)}`); }
  expect(pavement.inPathMask(697.4, -576.2, MASK_ALL_PATHS), "route", "the picnic walk stops short of the drive");
  return { faults, summary: `${spots} lot spots, ${curbPoints} curb points, ${mapped} route points, ${doors} doors, ${garages} garages, ${bays.length} bays and ${A12_BUILDINGS.size} buildings` };
}

export function checkParkBauer(scene: THREE.Object3D, world: WorldData, terrain: Terrain, obstacles: Obstacle[]): void {
  const { faults, summary } = parkBauerFaults(scene, world, terrain, obstacles);
  assert(!faults.length, `${faults.length} A12 faults:\n${faults.slice(0, 60).map(f => f.join(": ")).join("\n")}`);
  console.log(`A12: ${summary} passed.`);
}
