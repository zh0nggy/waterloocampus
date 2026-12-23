import assert from "node:assert/strict";
import * as THREE from "three";
import type { Vec2, WorldData } from "@wc/shared";
import { clearBays, EAST_CAMPUS_ROWS } from "../client/src/a02Lots";
import { campusDoors, eastPlans, ec5Point } from "../client/src/a03Access";
import { A03_MARKED_LOTS, A03_ROWS } from "../client/src/a03Lots";
import { FootprintCollider, type Obstacle } from "../client/src/collision";
import { EC5_YARDS } from "../client/src/landmarks/a03Courts";
import { EAST_FACADES } from "../client/src/landmarks/a03Offices";
import { MASK_ANY_ROAD, pathHalfWidth, PavementIndex, pointInRing } from "../client/src/pavement";
import { A03_POLY, type Terrain } from "../client/src/terrain";
import { parkedBuses, platformBays, platformEdge, tprToEN } from "../client/src/transitPlaza";

const ids = Object.keys(EAST_FACADES) as (keyof typeof EAST_FACADES)[];
const place = (e: number, n: number) => `${e.toFixed(1)},${n.toFixed(1)}`;

/** Drives, walks and bays around East Campus 1 to 5 and the bus station. */
export function checkEastCampusGround(world: WorldData, terrain: Terrain, obstacles: Obstacle[]): void {
  const h = (e: number, n: number) => terrain.heightAt(e, n);
  const inside = (e: number, n: number) => pointInRing(e, n, A03_POLY) || A03_POLY.some(([x, y], i) => {
    const [u, v] = A03_POLY[(i + 1) % A03_POLY.length], t = Math.max(0, Math.min(1, ((e - x) * (u - x) + (n - y) * (v - y)) / ((u - x) ** 2 + (v - y) ** 2 || 1)));
    return Math.hypot(x + t * (u - x) - e, y + t * (v - y) - n) < 8;
  });
  let samples = 0, tilt = 0, bump = 0, slope = 0;
  for (const path of world.paths) {
    if (path.bridge) continue;
    const half = (path.kind === "crossing" ? 1 : pathHalfWidth(path)) * 0.9;
    for (let i = 1; i < path.points.length; i++) {
      const [x, y] = path.points[i - 1], [u, v] = path.points[i], len = Math.hypot(u - x, v - y), dx = (u - x) / len, dy = (v - y) / len;
      for (let s = 0.25; s < len; s += 0.5) {
        const e = x + dx * s, n = y + dy * s;
        if (!inside(e, n)) continue;
        samples++;
        const lean = Math.abs(h(e - dy * half, n + dx * half) - h(e + dy * half, n - dx * half)) / (2 * half);
        assert(lean < 0.065, `A ${path.kind} leans ${(100 * lean).toFixed(1)}% at ${place(e, n)}`);
        tilt = Math.max(tilt, lean);
        if (s <= 2 || s >= len - 2) continue;
        const back = h(e - 2 * dx, n - 2 * dy), ahead = h(e + 2 * dx, n + 2 * dy), kink = Math.abs(h(e, n) - (back + ahead) / 2), run = Math.abs(ahead - back) / 4;
        assert(kink < 0.08, `A ${path.kind} bends ${(100 * kink).toFixed(1)} cm at ${place(e, n)}`);
        assert(run < 0.085, `A ${path.kind} climbs ${(100 * run).toFixed(1)}% at ${place(e, n)}`);
        bump = Math.max(bump, kink);
        slope = Math.max(slope, run);
      }
    }
  }
  assert(samples > 9000, `Only ${samples} A03 grade samples`);

  // Both boarding platforms are one level from end to end.
  const station = h(...tprToEN(45, 0));
  for (const { u0, u1, side } of platformBays) for (let u = u0; u < u1; u += 0.8) for (const v of [4.4, 7, platformEdge]) {
    const [e, n] = tprToEN(u, v * side);
    assert(Math.abs(h(e, n) - station) < 0.005, `The bus platform is ${(100 * (h(e, n) - station)).toFixed(1)} cm off level at ${place(e, n)}`);
  }

  // So are the bike lanes behind them, and the walk off the south lane is an even ramp into E5's lot.
  for (const { u0, u1, side } of platformBays) for (let u = u0; u < u1; u += 0.8) for (const v of [10.9, 12.24, 13.6]) {
    const [e, n] = tprToEN(u, v * side);
    assert(Math.abs(h(e, n) - station) < 0.006, `The station bike lane is ${(100 * (h(e, n) - station)).toFixed(1)} cm off level at ${place(e, n)}`);
  }
  for (let u = 104; u < 250; u += 0.5) {
    const lean = Math.abs(h(...tprToEN(u, -10.9)) - h(...tprToEN(u, -13.6))) / 2.7;
    assert(lean < 0.04, `The south station bike lane leans ${(100 * lean).toFixed(1)}% at ${place(...tprToEN(u, -12.24))}`);
  }
  for (const u of [18.2, 19.45, 20.7]) for (let v = -13.7; v > -21; v -= 0.25) {
    const fall = h(...tprToEN(u, v)) - h(...tprToEN(u, v - 1));
    assert(fall < 0.085 && fall > -0.01, `The walk to E5's lot falls ${(100 * fall).toFixed(1)}% at ${place(...tprToEN(u, v))}`);
  }

  // The lots are full of flat bays that keep clear of everything solid.
  const lots = new PavementIndex(world.paths, world.parking);
  assert.equal(world.parking.filter(p => A03_MARKED_LOTS.has(p.id)).length, A03_MARKED_LOTS.size, "A marked A03 lot is missing");
  const bays = clearBays([...EAST_CAMPUS_ROWS, ...A03_ROWS], lots, world.buildings).filter(b => b.row >= EAST_CAMPUS_ROWS.length);
  assert(bays.length > 350, `Only ${bays.length} bays around EC1, EC3 and EC5`);
  A03_ROWS.forEach((row, i) => assert(bays.some(b => b.row === i + EAST_CAMPUS_ROWS.length), `Bay row ${i} at ${row.first} is empty`));
  for (const { corners, centre } of bays) {
    const levels = corners.map(p => h(...p));
    assert(Math.max(...levels) - Math.min(...levels) < 0.1, `A bay is uneven at ${place(...centre)}`);
    for (const { footprint } of obstacles) {
      const [e, n] = [0, 1].map(k => footprint.reduce((sum, p) => sum + p[k], 0) / footprint.length);
      assert(!pointInRing(e, n, corners) && !pointInRing(...centre, footprint), `Something stands in the bay at ${place(...centre)}`);
    }
  }
  // Every door has a level landing and room to leave it past the new fixtures.
  const solid = new FootprintCollider(world.buildings, terrain, world.entrances);
  solid.addObstacles(obstacles);
  for (const { id, pos: [x, y], normal: [u, v], width, approach } of campusDoors) {
    const jambs = [-0.5, 0.5].map(t => h(x + u - t * width * v, y + v + t * width * u));
    assert(Math.abs(jambs[0] - jambs[1]) < 0.02, `${id}: the landing leans at ${place(x, y)}`);
    for (let i = 1; i < approach.length; i++) {
      const [a, b] = approach[i - 1], [c, d] = approach[i], len = Math.hypot(c - a, d - b);
      for (let s = i === 1 ? 0.9 : 0; s < len; s += 0.3) {
        const e = a + (c - a) * s / len, n = b + (d - b) * s / len;
        assert(!solid.hit(e, n, 0.4, terrain.surfaceHeightAt(e, n)), `${id}: the way out is blocked at ${place(e, n)}`);
      }
    }
  }
  // The condensers stand outside, under neither the wing nor its door.
  const wing = eastPlans.w59036407.upper;
  for (const [u0, v0, u1, v1] of EC5_YARDS) for (const p of [[u0, v0], [u1, v0], [u1, v1], [u0, v1]] as Vec2[]) {
    assert(!pointInRing(...ec5Point(...p), wing), `A condenser yard runs under EC5 at ${p}`);
  }
  console.log(`A03: ${samples} stations lean at most ${(100 * tilt).toFixed(1)}%, bend ${(100 * bump).toFixed(1)} cm and climb ${(100 * slope).toFixed(1)}%; ${bays.length} flat bays and 25 clear landings.`);
}

/** Every parked bus stands wholly on a road, down on its wheels, clear of the next one. */
export function checkParkedBuses(world: WorldData, scene: THREE.Object3D, terrain: Terrain): void {
  const roads = new PavementIndex(world.paths, []), body = scene.getObjectByName("terminus-vehicles") as THREE.Mesh, wheels = scene.getObjectByName("terminus-trim") as THREE.Mesh;
  assert(body && wheels, "Missing the bus meshes");
  let gap = 0;
  parkedBuses.forEach(({ e, n, yaw, len, wid, livery }, i) => {
    const c = Math.cos(yaw), s = Math.sin(yaw), name = `The ${livery} bus at ${place(e, n)}`;
    const within = (x: number, y: number) => Math.abs((x - e) * c + (y - n) * s) < len / 2 + 0.2 && Math.abs((y - n) * c - (x - e) * s) < wid / 2 + 0.1;
    // Read the finished mesh, so a wrong heading or position in the builder is caught too.
    let seen = 0, treads = 0;
    const at = body.geometry.getAttribute("position");
    for (let k = 0; k < at.count; k++) {
      const x = at.getX(k), y = -at.getZ(k);
      if (!within(x, y)) continue;
      assert(roads.inPathMask(x, y, MASK_ANY_ROAD), `${name} is off the road at ${place(x, y)}`);
      seen++;
    }
    const feet = wheels.geometry.getAttribute("position");
    for (let k = 0; k < feet.count; k++) {
      const x = feet.getX(k), y = -feet.getZ(k), up = feet.getY(k) - terrain.surfaceHeightAt(x, y);
      if (!within(x, y) || up > 0.2) continue;
      assert(Math.abs(up) < 0.03, `${name} has a wheel ${(100 * up).toFixed(1)} cm off the road at ${place(x, y)}`);
      gap = Math.max(gap, Math.abs(up));
      treads++;
    }
    assert(seen > 100 && treads >= (livery === "go" ? 24 : 16), `${name} is missing: ${seen} body and ${treads} wheel points`);
    for (const other of parkedBuses.slice(i + 1)) assert(Math.hypot(e - other.e, n - other.n) > (len + other.len) / 2 + 1 || Math.abs((other.n - n) * c - (other.e - e) * s) > wid + 0.5, `${name} touches the next one`);
  });
  console.log(`A03: ${parkedBuses.length} parked buses stand on the road, wheels within ${(100 * gap).toFixed(1)} cm of it.`);
}

/** Glazing sits where it was measured, clear of the doors, and nothing covers it. */
export function checkEastCampusFacades(scene: THREE.Object3D, terrain: Terrain): void {
  const layers = ["panel", "trim", "glass"].map(k => {
    const found = scene.getObjectByName(`east-campus-${k}`) as THREE.Mesh;
    assert(found, `Missing east-campus-${k}`);
    return found;
  });
  const ray = new THREE.Raycaster();
  let seen = 0;
  for (const id of ids) {
    const { base, upper } = eastPlans[id], face = EAST_FACADES[id], doors = campusDoors.filter(d => d.id === id);
    const datum = terrain.heightAt(...doors.find(d => d.main)!.pos) + terrain.parkingLift;
    const rows = [{ ring: base, spans: face.low, floor: 0, y: face.window }, { ring: base, spans: face.shallow, floor: 0, y: face.clerestory },
      ...Array.from({ length: face.floors - 1 }, (_, i) => ({ ring: upper, spans: face.high, floor: i + 1, y: face.window }))];
    for (const { ring, spans, floor, y } of rows) for (const [key, list] of Object.entries(spans)) {
      const i = +key, b = ring[i], a = ring[(i + 1) % ring.length], len = Math.hypot(b[0] - a[0], b[1] - a[1]), dx = (b[0] - a[0]) / len, dy = (b[1] - a[1]) / len;
      list.forEach(([from, to], k) => {
        const name = `${id} wall ${i}, floor ${floor}`;
        assert(from >= 0 && from < to && from < len && to < len + 0.6 && (!k || from > list[k - 1][1]), `${name}: a window runs off the wall`);
        const end = Math.min(to, len), panes = Math.max(1, Math.round((end - from) / face.pane)), s = from + (end - from) * (Math.floor(panes / 2) + 0.5) / panes;
        if (!floor) for (const { pos, width } of doors) {
          const u = (pos[0] - a[0]) * dx + (pos[1] - a[1]) * dy, off = Math.abs((pos[0] - a[0]) * dy - (pos[1] - a[1]) * dx);
          assert(off > 0.2 || u + width / 2 < from || u - width / 2 > end, `${name}: a window crosses the door at ${place(...pos)}`);
        }
        const e = a[0] + dx * s + dy * 1.6, n = a[1] + dy * s - dx * 1.6;
        ray.set(new THREE.Vector3(e, datum + floor * face.step + (y[0] + y[1]) / 2, -n), new THREE.Vector3(-dy, 0, -dx));
        ray.far = 3;
        const hit = ray.intersectObjects(layers, false)[0];
        assert(hit && Math.abs(hit.distance - 1.6) < 0.35, `${name}: no window ${hit ? `but something ${hit.distance.toFixed(2)} m out` : ""} at ${place(e, n)}`);
        const tint = (hit.object as THREE.Mesh).geometry.getAttribute("color"), want = new THREE.Color(face.glass);
        assert(Math.abs(tint.getX(hit.face!.a) - want.r) + Math.abs(tint.getY(hit.face!.a) - want.g) + Math.abs(tint.getZ(hit.face!.a) - want.b) < 0.02, `${name}: the glass is covered at ${place(e, n)}`);
        seen++;
      });
    }
  }
  console.log(`A03: ${seen} window bands on EC1, EC2, EC4 and EC5 are open and clear of the doors.`);
}
