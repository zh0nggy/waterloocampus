import assert from "node:assert/strict";
import * as THREE from "three";
import type { Vec2, WorldData } from "@wc/shared";
import { clearBays } from "../client/src/a02Lots";
import { plotPoint } from "../client/src/a04Site";
import { site, toSite } from "../client/src/a05Site";
import { A09_LOT_IDS, A09_ROWS, BRIDGE, HALL_EAST, HALL_FLOOR, HALL_WEST, inA09, onPlan, onStreet, RESIDENCE, SEAGRAM_LONG, seagramAt, seagramPoint } from "../client/src/a09Site";
import { FootprintCollider, type Obstacle } from "../client/src/collision";
import { PavementIndex, pathHalfWidth, pointInRing } from "../client/src/pavement";
import type { Terrain } from "../client/src/terrain";
import { Walkways } from "../client/src/walkways";

const say = (p: Vec2) => p.map(v => v.toFixed(1)).join(","), plan = (p: Vec2) => say(onPlan(toSite(...p)));
/** Points every half metre along a line, with its direction and distance to the nearer end. */
function* trace(points: Vec2[]): Generator<{ p: Vec2; u: Vec2; end: number }> {
  const spans = points.slice(1).map((b, i) => Math.hypot(b[0] - points[i][0], b[1] - points[i][1])), total = spans.reduce((a, l) => a + l, 0);
  let past = 0;
  for (let i = 0; i < spans.length; past += spans[i++]) {
    const [a, b] = [points[i], points[i + 1]], u: Vec2 = [(b[0] - a[0]) / spans[i], (b[1] - a[1]) / spans[i]];
    for (let s = 0; s < spans[i]; s += 0.5) yield { p: [a[0] + u[0] * s, a[1] + u[1] * s], u, end: Math.min(past + s, total - past - s) };
  }
}

/** Every A09 fault as [kind, text], with places as metres north and east on the plan. */
export function seagramLotFaults(scene: THREE.Object3D, world: WorldData, terrain: Terrain, obstacles: Obstacle[]): { faults: [string, string][]; summary: string } {
  const h = (p: Vec2) => terrain.surfaceHeightAt(...p), ground = (e: number, n: number) => terrain.heightAt(e, n), at = (u: number, v: number) => ground(...seagramPoint(u, v));
  const collider = new FootprintCollider(world.buildings, terrain, world.entrances);
  collider.addObstacles(obstacles);
  const faults: [string, string][] = [], expect = (ok: boolean, kind: string, text: string) => { if (!ok) faults.push([kind, text]); };
  const pavement = new PavementIndex(world.paths, world.parking ?? []);

  // The lots and streets are smooth and tilt gently.
  let spots = 0;
  const lots = (world.parking ?? []).filter(l => A09_LOT_IDS.has(l.id));
  expect(lots.length === A09_LOT_IDS.size, "lot", `${lots.length} of ${A09_LOT_IDS.size} outlines`);
  for (const { id, footprint, holes } of lots) {
    const pts = footprint.map(p => onPlan(toSite(...p))), gaps = (holes ?? []).map(r => r.map(p => onPlan(toSite(...p)))), [us, vs] = [0, 1].map(k => pts.map(p => p[k]));
    for (let u = Math.min(...us) + 1; u < Math.max(...us); u += 2) for (let v = Math.min(...vs) + 1; v < Math.max(...vs); v += 2) {
      if (v < 24 || ![[0, 0], [1.5, 0], [-1.5, 0], [0, 1.5], [0, -1.5]].every(([a, c]) => pointInRing(u + a, v + c, pts) && !gaps.some(r => pointInRing(u + a, v + c, r)))) continue;
      const tilt = Math.hypot(at(u + 1, v) - at(u - 1, v), at(u, v + 1) - at(u, v - 1)) / 2, bend = Math.max(Math.abs(at(u + 1, v) + at(u - 1, v) - 2 * at(u, v)), Math.abs(at(u, v + 1) + at(u, v - 1) - 2 * at(u, v)));
      expect(tilt < 0.065, "lot tilt", `${id} ${(100 * tilt).toFixed(1)}% at ${say([u, v])}`);
      expect(bend < 0.03, "lot bend", `${id} ${(100 * bend).toFixed(1)} cm at ${say([u, v])}`);
      spots++;
    }
  }
  // No paving drops off steeply at an edge, and no curb lies across a street.
  const faces = (name: string, seen: (corners: THREE.Vector3[], up: THREE.Vector3) => void) => {
    const geometry = (scene.getObjectByName(name) as THREE.Mesh).geometry, points = geometry.getAttribute("position"), index = geometry.getIndex();
    for (let i = 0, count = index?.count ?? points.count; i < count; i += 3) {
      const [a, b, c] = [0, 1, 2].map(k => new THREE.Vector3().fromBufferAttribute(points, index ? index.getX(i + k) : i + k));
      seen([a, b, c], b.clone().sub(a).cross(c.clone().sub(a)));
    }
  };
  const place = (corners: THREE.Vector3[]): Vec2 => [corners.reduce((sum, p) => sum + p.x, 0) / 3, -corners.reduce((sum, p) => sum + p.z, 0) / 3];
  let steep = 0, spot = "";
  faces("paths-surfaces", (corners, up) => {
    const p = place(corners);
    if (Math.hypot(up.x, up.z) > 0.6 * Math.abs(up.y) && inA09(...p)) { steep += up.length() / 2; spot ||= plan(p); }
  });
  expect(steep < 0.05, "steep paving", `${steep.toFixed(2)} m2 from ${spot}`);
  // The middle of the way in and both zebras of Ring Road
  const open: Vec2[] = [[71, 0], [80.5, 1], [104, 8.6], [117, 13.8], [115, 17.6], [104, 20], [86, 20], [81.6, 15], [79.2, 10], [76.2, 5.7], [72, 4]];
  faces("paths-curbs", (corners, up) => {
    const p = onPlan(toSite(...place(corners)));
    if (up.length() > 0.002 && pointInRing(...p, open)) expect(false, "curb on the street", say(p));
  });
  // Streets stand level from curb to curb.
  const across = (name: string, line: (k: number) => Vec2, points: number[]) => { const y = points.map(k => at(...line(k))), gap = Math.max(...y) - Math.min(...y); expect(gap < 0.05, "street", `${name} ${(100 * gap).toFixed(1)} cm from side to side`); };
  for (let u = -108; u < 152; u += 4) across(`University at ${u}`, v => [u, v], [61.5, 66, 72, 79, 84]);
  for (let s = 44; s < SEAGRAM_LONG - 14; s += 4) across(`Seagram at ${s} m`, side => seagramAt(s, side), [-6, -3, 0, 3, 6]);

  // Every path is level across, climbs steadily and is open. Lanes stay on the street.
  let metres = 0;
  for (const path of world.paths) {
    if (path.bridge) continue;
    const drive = ["arterial", "road", "service"].includes(path.kind), r = Math.min((path.width ?? (drive ? 5 : 2)) * 0.45, 3);
    for (const { p, u, end } of trace(path.points)) {
      const [e, n] = p;
      if (!inA09(e, n) || end < (drive ? 5 : 1)) continue;
      metres += 0.5;
      const name = path.name ?? path.kind;
      expect([0, 0.7, -0.7].some(s => { const q: Vec2 = [e - u[1] * s * r, n + u[0] * s * r]; return !collider.hit(...q, drive ? 0.75 : 0.3, h(q)); }), "blocked", `${name} at ${plan(p)}`);
      if (drive && onPlan(toSite(...p))[0] > -117 && onPlan(toSite(...p))[1] > 18) expect(onStreet(...onPlan(toSite(...p))), "lane", `${name} off the street at ${plan(p)}`);
      if (path.kind === "crossing" || end < 2.5) continue;
      const lean = Math.abs(ground(e - u[1] * r, n + u[0] * r) - ground(e + u[1] * r, n - u[0] * r)) / (2 * r), climb = Math.abs(ground(e + u[0], n + u[1]) - ground(e - u[0], n - u[1])) / 2, bend = Math.abs(ground(e + u[0], n + u[1]) + ground(e - u[0], n - u[1]) - 2 * ground(e, n));
      expect(lean < 0.08, "lean", `${name} ${(100 * lean).toFixed(1)}% at ${plan(p)}`);
      // The walk from Two Row Path down into the lot west of Ring Road has only 8 m to drop a metre
      expect(climb < (onPlan(toSite(...p))[0] < 76 && onPlan(toSite(...p))[1] < 24 ? 0.145 : 0.1), "climb", `${name} ${(100 * climb).toFixed(1)}% at ${plan(p)}`);
      if (end > 4) expect(bend < 0.05, "bend", `${name} ${(100 * bend).toFixed(1)} cm at ${plan(p)}`);
    }
  }
  // Nothing solid stands in a lane, nor on Seagram Bend road/bike asphalt or sidewalks.
  for (const { footprint, maxY } of obstacles) {
    const c = [0, 1].map(k => footprint.reduce((s, p) => s + p[k], 0) / footprint.length) as Vec2;
    if (!inA09(...c) || maxY <= ground(...c) + 0.3) continue;
    const [, cv] = onPlan(toSite(...c));
    for (const [e, n] of [c, ...footprint]) {
      for (const kind of world.paths) if ((kind.kind === "road" || kind.kind === "arterial") && kind.points.slice(1).some((q, i) => { const p = kind.points[i], l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, d: Vec2 = [(q[0] - p[0]) / l, (q[1] - p[1]) / l], s = (e - p[0]) * d[0] + (n - p[1]) * d[1]; return s > 0 && s < l && Math.abs((e - p[0]) * d[1] - (n - p[1]) * d[0]) < 1.4; })) { expect(false, "lane blocked", `${kind.name} at ${plan([e, n])}`); break; }
      if (cv > 275) {
        if (onStreet(...onPlan(toSite(e, n)))) { expect(false, "bend road blocked", `obstacle on street at ${plan([e, n])}`); break; }
        if (world.paths.some(p => p.kind === "sidewalk" && p.points.slice(1).some((q, i) => { const a = p.points[i], l = Math.hypot(q[0] - a[0], q[1] - a[1]) || 1, d: Vec2 = [(q[0] - a[0]) / l, (q[1] - a[1]) / l], s = Math.max(0, Math.min(l, (e - a[0]) * d[0] + (n - a[1]) * d[1])); return Math.hypot(e - (a[0] + d[0] * s), n - (a[1] + d[1] * s)) < pathHalfWidth(p); }))) { expect(false, "bend sidewalk blocked", `obstacle on sidewalk at ${plan([e, n])}`); break; }
      }
    }
  }
  // Most of the marked bays fit, and about a third of them hold a car.
  const bays = clearBays(A09_ROWS, pavement, world.buildings), planned = A09_ROWS.reduce((a, r) => a + r.bays, 0);
  A09_ROWS.forEach((row, i) => { const drawn = bays.filter(b => b.row === i).length; expect(drawn >= row.bays * 0.7, "bays", `row ${i} at ${say(onPlan(row.first))} keeps ${drawn} of ${row.bays}`); });
  for (const id of ["w30689463", "w232461252"]) { const own = bays.filter(b => pavement.parkingIdAt(...b.centre) === id), full = own.filter(b => b.car).length / own.length; expect(full > 0.22 && full < 0.4, "bays", `${id} is ${(100 * full).toFixed(0)}% full`); }

  // The residence stands once, is solid, and people walk in level from the paving.
  const built = scene.getObjectByName("seagram-lots-landmarks"), down = new THREE.Raycaster(), hall = (u: number, v: number) => site(...plotPoint(RESIDENCE, u, v));
  assert(built, "Missing A09 buildings");
  for (const id of ["w1581001101", "w1028284843"]) expect(world.buildings.filter(b => b.id === id).length === 1, "building", `${id} appears ${world.buildings.filter(b => b.id === id).length} times`);
  for (const [[l, t, r, s], top] of [[HALL_WEST, 43.2], [HALL_EAST, 39.7]] as const) for (const k of [0.1, 0.5, 0.9]) {
    const p = hall(l + (r - l) * k, t + (s - t) * 0.8);
    expect(collider.hit(...p, 0.25, HALL_FLOOR + 0.2), "building", `not solid at ${plan(p)}`);
    down.set(new THREE.Vector3(p[0], 200, -p[1]), new THREE.Vector3(0, -1, 0));
    const roof = (down.intersectObject(built, true)[0]?.point.y ?? -99) - HALL_FLOOR;
    expect(roof > top - 0.6 && roof < 45, "building", `roof at ${roof.toFixed(1)} m, not ${top}, at ${plan(p)}`);
  }
  for (const [u, v, name] of [[46, 8.4, "main door"], [2.7, 3.2, "west door"], [71, 12.8, "service door"], [77.4, 12.8, "staff door"], [100.7, -2.8, "north door"], [49.9, -8.8, "garden door"], [57.4, -8.8, "back door"], [6, -8.8, "bin door"]] as const) {
    const gap = h(hall(u, v)) - HALL_FLOOR;
    expect(gap > -0.12 && gap < 0.06, "door", `${name} opens ${gap.toFixed(2)} m from the ground`);
    expect(!collider.hit(...hall(u, v), 0.3, h(hall(u, v))), "door", `${name} is blocked`);
  }
  // Trucks and people pass under the bridge.
  for (let k = 0.04; k < 0.97; k += 0.02) {
    const p = seagramPoint(BRIDGE.from[0] + (BRIDGE.to[0] - BRIDGE.from[0]) * k, BRIDGE.from[1] + (BRIDGE.to[1] - BRIDGE.from[1]) * k), room = BRIDGE.deck[0] + (BRIDGE.deck[1] - BRIDGE.deck[0]) * k - 0.85 - h(p);
    expect(room > (pavement.inPathMask(...p, 0xffff, 0) ? 4.3 : 2.4), "bridge", `${room.toFixed(2)} m of room at ${plan(p)}`);
  }
  // Every walk belongs to one network, which leads out of the area on all sides.
  const { nodes } = new Walkways(world.paths, terrain, collider), reached = new Set([nodes.reduce((a, b) => Math.hypot(b.e - 611.16, b.n + 42.99) < Math.hypot(a.e - 611.16, a.n + 42.99) ? b : a)]);
  for (const node of reached) for (const next of node.links) reached.add(next);
  // The trail from Lot C starts in the lot and leaves over the creek
  for (const node of nodes) if (inA09(node.e, node.n) && onPlan(toSite(node.e, node.n))[0] > (onPlan(toSite(node.e, node.n))[1] > 230 ? -40 : -200)) expect(reached.has(node), "apart", `a walk near ${plan([node.e, node.n])}`);
  const kinds = new Set(faults.map(([kind]) => kind));
  return { faults, summary: `${spots} lot and street spots, ${Math.round(metres)} m of routes, ${bays.length}/${planned} bays, the residence and its bridge${kinds.size ? "" : " passed"}` };
}

export function checkSeagramLots(scene: THREE.Object3D, world: WorldData, terrain: Terrain, obstacles: Obstacle[]): void {
  const { faults, summary } = seagramLotFaults(scene, world, terrain, obstacles), kinds = new Map<string, string[]>();
  for (const [kind, text] of faults) kinds.set(kind, [...kinds.get(kind) ?? [], text]);
  for (const [kind, list] of kinds) console.log(`A09 ${kind}: ${list.length}\n  ${list.filter((_, i) => i % Math.ceil(list.length / 14) === 0).join("\n  ")}`);
  assert(!faults.length, `A09: ${faults.length} faults in ${summary}`);
  console.log(`A09: ${summary}.`);
}
