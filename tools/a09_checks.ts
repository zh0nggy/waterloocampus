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
import { assertAreaFaults, checkMappedRoutes, checkRowBays, say } from "./area_check_helpers";

const plan = (p: Vec2) => say(onPlan(toSite(...p)));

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
  const metres = checkMappedRoutes(world, inA09, ground, (e, n) => h([e, n]), collider, expect, {
    defaultDriveWidth: 5, minDriveEnd: -1, minWalkEnd: -1, driveRadius: 0.75, walkRadius: 0.3, surfaceOffset: 0, countStep: 0.5,
    skipPoint: (_path, _p, end, drive) => end < (drive ? 5 : 1),
    extraCheck: (path, p, _u, _end, drive) => { if (drive && onPlan(toSite(...p))[0] > -117 && onPlan(toSite(...p))[1] > 18) expect(onStreet(...onPlan(toSite(...p))), "lane", `${path.name ?? path.kind} off the street at ${plan(p)}`); },
    skipGrade: (_path, _p, end) => end < 2.5,
    maxLean: () => 0.08,
    // The walk from Two Row Path down into the lot west of Ring Road has only 8 m to drop a metre
    maxClimb: (_path, p) => (onPlan(toSite(...p))[0] < 76 && onPlan(toSite(...p))[1] < 24 ? 0.145 : 0.1),
    maxBend: (_path, _p, _d, end) => (end > 4 ? 0.05 : undefined),
    pathName: path => path.name ?? path.kind,
    formatPoint: plan,
  });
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
  checkRowBays(A09_ROWS, bays, 0.7, expect, { label: (row, i) => `row ${i} at ${say(onPlan(row.first))}` });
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
    const p = seagramPoint(BRIDGE.from[0] + (BRIDGE.to[0] - BRIDGE.from[0]) * k, BRIDGE.from[1] + (BRIDGE.to[1] - BRIDGE.from[1]) * k), room = BRIDGE.deck[0] + (BRIDGE.deck[1] - BRIDGE.deck[0]) * k - 0.79 - h(p);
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
  assertAreaFaults("A09", seagramLotFaults(scene, world, terrain, obstacles), { groupMax: 14 });
}
