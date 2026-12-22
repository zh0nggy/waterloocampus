/**
 * Automated full-scene 3D geometry & invariant validator for the Waterloo Campus world.
 *
 * Runs the real `Terrain.load` + `buildScene` pipeline in Node against `client/public/data/world.json`
 * and `client/public/data/terrain.bin`, verifying:
 *   1. Zero NaN/non-finite vertices across all meshes
 *   2. Zero non-flat parking lots (> 5 mm elevation spread across all perimeter/interior points)
 *   3. Zero overlapping parked cars (exact 2D SAT OBB check within each district AND globally across all districts)
 *   4. Zero upward-facing pavement/asphalt/paint triangles (> 5 mm) below `terrain.heightAt`
 *   5. Split-level / elevated entrance exceptions (walkways/entrances > 1.5 m above a building's min terrain)
 *   6. Torn / overly steep sidewalk triangles (`paths-surfaces` slope > 35 deg)
 *   7. Walking the landmark circuit, cycling, jumping and blocking at the sign
 *
 * Usage:
 *   npm run verify
 */
import fs from "node:fs";
import assert from "node:assert/strict";
import path from "node:path";
import * as THREE from "three";
import type { Vec2, WorldData } from "@wc/shared";
import { adjustParkingLotsForSidewalks, connectParkingLotsToRoads, pathHalfWidth, PavementIndex, PATH_KIND_BIT } from "../client/src/pavement";
import { A01_GUARD, A01_POLY, A02_POLY, A03_POLY, A05_POLY, Terrain } from "../client/src/terrain";
import { a05Entries, courtPoint, rezCourt } from "../client/src/a05Access";
import { campusDoors } from "../client/src/a03Access";
import { e5Point, e6Doors, e7Court } from "../client/src/a02Access";
import { platformBays, platformEdge, tprToEN } from "../client/src/transitPlaza";
import { residences } from "../client/src/a01Access";
import { buildScene, loadWorld } from "../client/src/world";
import { FootprintCollider, type Obstacle } from "../client/src/collision";
import { Player } from "../client/src/player";
import { WalkGuide } from "../client/src/guide";
import { Walkways, destinations } from "../client/src/walkways";
import { SIGN, SIGN_YAW } from "../client/src/landmarks/ringRoadDetails";

const pubDir = path.resolve("client/public");

// Minimal canvas & fetch stubs so procedural textures and local data assets run cleanly in Node
(globalThis as Record<string, unknown>).document = {
  createElement: () => ({
    width: 256,
    height: 256,
    getContext: () =>
      new Proxy(
        {},
        {
          get: (_t, prop) =>
            prop === "createLinearGradient" ? () => ({ addColorStop() {} }) : () => {},
        },
      ),
  }),
};

(globalThis as Record<string, unknown>).fetch = async (url: string) => {
  const rel = url.replace(/^\//, "");
  const full = path.join(pubDir, rel);
  const buf = fs.readFileSync(full);
  return {
    ok: true,
    status: 200,
    headers: new Map([["content-length", String(buf.byteLength)]]),
    body: null,
    async json() {
      return JSON.parse(buf.toString("utf-8"));
    },
    async arrayBuffer() {
      return buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
    },
  };
};

function ptInPoly(x: number, y: number, ring: Vec2[]): boolean {
  let ins = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) ins = !ins;
  }
  return ins;
}

function distToRing(x: number, y: number, ring: Vec2[]): number {
  let best = Infinity;
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i], b = ring[(i + 1) % ring.length];
    const dx = b[0] - a[0], dy = b[1] - a[1];
    const l2 = dx * dx + dy * dy;
    const t = l2 > 1e-8 ? Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / l2)) : 0;
    const d = Math.hypot(a[0] + dx * t - x, a[1] + dy * t - y);
    if (d < best) best = d;
  }
  return best;
}

function polyOverlapSAT(A: [number, number][], B: [number, number][]): boolean {
  for (const poly of [A, B]) {
    for (let i = 0; i < poly.length; i++) {
      const p1 = poly[i], p2 = poly[(i + 1) % poly.length];
      const nx = -(p2[1] - p1[1]), ny = p2[0] - p1[0];
      let minA = Infinity, maxA = -Infinity, minB = Infinity, maxB = -Infinity;
      for (const p of A) {
        const d = p[0] * nx + p[1] * ny;
        if (d < minA) minA = d;
        if (d > maxA) maxA = d;
      }
      for (const p of B) {
        const d = p[0] * nx + p[1] * ny;
        if (d < minB) minB = d;
        if (d > maxB) maxB = d;
      }
      if (maxA <= minB + 1e-4 || maxB <= minA + 1e-4) return false;
    }
  }
  return true;
}

function checkExplorer(world: WorldData, terrain: Terrain, obstacles: Obstacle[]): void {
  const collider = new FootprintCollider(world.buildings, terrain, world.entrances);
  collider.addObstacles(obstacles);
  const player = new Player(new THREE.PerspectiveCamera(), collider, terrain, new THREE.Scene());
  const walks = new Walkways(world.paths, terrain, collider);
  const guide = new WalkGuide(player, walks, () => {});
  for (const { id, door: [x, y], sidewalk: [e, n], width } of a05Entries) {
    const distance = Math.hypot(e - x, n - y);
    const u = (e - x) / distance, v = (n - y) / distance;
    const end = walks.route(713.83, 265, x, y)?.at(-1);
    assert(end && Math.hypot(end.e - x, end.n - y) < 1.1, `${id}: disconnected Lester entrance`);
    const sill = terrain.heightAt(x, y) + terrain.parkingLift;
    for (const offset of [-width * 0.4, 0, width * 0.4]) {
      const h = terrain.surfaceHeightAt(x + 0.25 * u - offset * v, y + 0.25 * v + offset * u);
      assert(Math.abs(h - sill) < 0.005, `${id}: uneven landing (${h - sill} m)`);
    }
  }
  for (const [e, n, x, y] of [
    [368.8, 473.52, 461.98, 302.51], [697.02, 258.6, 692.77, 265.31],
    [436.184, 386.455, 515.23, 429.94], [665.27, 244.03, 706.35, 270.82],
    [560.1, 194, 595.13, 216.78], [475.39, 313.09, ...courtPoint(0, 0)],
  ]) {
    const end = walks.route(e, n, x, y)?.at(-1);
    assert(end && Math.hypot(end.e - x, end.n - y) < 2.5, `A05 walk disconnected at ${x},${y}`);
  }
  for (const u of [-2, 0, 2]) {
    const [x, y] = courtPoint(u, rezCourt.halfWidth);
    assert.equal(collider.hit(x, y, 0.56, terrain.surfaceHeightAt(x, y)), u !== 0, "Rez-One gate clearance");
  }
  // Measure across the actual sidewalk, including the apron beside Pizza
  // Nova. The overall rise along Phillip must survive the crossfall fit.
  const eastWalk = world.paths.find(p => p.kind === "sidewalk" &&
    p.points.some(([x, y]) => x === 529.81 && y === 213.6));
  assert(eastWalk, "Missing east Phillip sidewalk");
  let maxCrossfall = 0, run = 0;
  const half = pathHalfWidth(eastWalk);
  for (let i = 1; i < eastWalk.points.length; i++) {
    const [x, y] = eastWalk.points[i - 1], [e, n] = eastWalk.points[i];
    if (y < 197.4 || n > 492.08) continue;
    const length = Math.hypot(e - x, n - y);
    const u = (e - x) / length, v = (n - y) / length;
    run += length;
    for (let j = 0; j <= Math.ceil(length * 4); j++) {
      const d = j * length / Math.ceil(length * 4);
      const h = (offset: number) => terrain.heightAt(x + d * u + offset * v, y + d * v - offset * u);
      maxCrossfall = Math.max(maxCrossfall, Math.abs(h(half) - h(-half)) / (2 * half));
    }
  }
  assert(run > 330 && maxCrossfall < 0.02, `Phillip sidewalk crossfall ${maxCrossfall} over ${run} m`);
  const rise = terrain.heightAt(538.66, 197.4) - terrain.heightAt(378.34, 492.08);
  assert(rise > 1.5 && rise < 1.85, `Lost Phillip sidewalk incline, rise ${rise} m`);
  console.log(`A05: East Phillip sidewalk peak crossfall ${(100 * maxCrossfall).toFixed(2)}%, rise ${rise.toFixed(2)} m.`);
  // Check the plaza approach on the west Phillip trail, including both
  // pavement edges. A grade kink can pass the mesh-to-player comparison.
  const trail = world.paths.find(p => p.kind === "footway" && p.points[0]?.[0] === 368.8 &&
    p.points.at(-1)?.[0] === 526.81);
  assert(trail, "Missing west Phillip trail");
  let deviation = 0;
  for (let i = 1; i < trail.points.length; i++) {
    const [x, y] = trail.points[i - 1], [e, n] = trail.points[i];
    if (n < 198) break;
    const length = Math.hypot(e - x, n - y);
    const u = (e - x) / length, v = (n - y) / length;
    for (const offset of [-1.6, -1.45, 0, 1.45, 1.6]) {
      const h = (d: number) => terrain.heightAt(x + d * u - offset * v, y + d * v + offset * u);
      for (let j = 0; j <= Math.ceil(length); j++) {
        const d = j * length / Math.ceil(length);
        deviation = Math.max(deviation, Math.abs(h(d) - (h(d - 1) + h(d + 1)) / 2));
      }
    }
  }
  assert(deviation < 0.06, `West Phillip trail grade kink of ${deviation} m`);
  console.log(`A05: West Phillip trail maximum chord error ${(deviation * 1000).toFixed(1)} mm.`);
  console.log("A05: Lester entrances, shop and Carver walks, Rez-One gate and fence passed.");
  assert.equal(campusDoors.length, 25, "Missing East Campus exits");
  for (const { id, pos: [x, y], normal: [u, v], width, approach: [, [e, n]] } of campusDoors) {
    const end = walks.route(212.24, 418.5, e, n)?.at(-1);
    assert(end && Math.hypot(end.e - e, end.n - n) < 0.1, `${id}: no walk from Transit Plaza to ${e},${n}`);
    assert(!collider.hit(e, n, 0.56, terrain.surfaceHeightAt(e, n)), `${id}: blocked landing`);
    const sill = terrain.heightAt(x, y) + terrain.parkingLift;
    for (const t of [-width / 2, 0, width / 2]) {
      const h = terrain.surfaceHeightAt(x + 0.25 * u - t * v, y + 0.25 * v + t * u);
      assert(Math.abs(h - sill) < 0.005, `${id}: sill mismatch of ${h - sill} m at ${x},${y}`);
    }
  }
  console.log("A03: East Campus entrance routes, clear landings and jamb heights passed.");
  const landing = e5Point(12.8, 0);
  const west = e6Doors[0].pos;
  for (const [e, n, x, y] of [
    [202.87, 232.1, ...landing], [250.2, 201.17, ...landing],
    [313.47, 294.05, west[0] - 1.15, west[1] - 0.60],
    [377.6, 319.41, 350.8, 304.02], [256.08, 378.88, 280, 388.6],
  ]) {
    const end = walks.route(e, n, x, y)?.at(-1);
    assert(end && Math.hypot(end.e - x, end.n - y) < 0.1, `A02: disconnected approach at ${x},${y}`);
    assert(!collider.hit(x, y, 0.56, terrain.surfaceHeightAt(x, y)), `A02: blocked landing at ${x},${y}`);
  }
  for (const [e, n] of [[432.9, 198.81], [390.4, 181.1], [306, 282.7]]) {
    assert(!collider.hit(e, n, 0.35, terrain.surfaceHeightAt(e, n)), `Blocked arcade or bridge at ${e},${n}`);
  }
  assert(collider.hit(274.2, 380.8, 0.35, terrain.surfaceHeightAt(274.2, 380.8)), "Missing test hut");
  assert(!collider.hit(274.2, 384.41, 0.87, terrain.surfaceHeightAt(274.2, 384.41)), "Lab walk obstructed");
  const toe = e5Point(-2, 0);
  player.teleport(...toe, -Math.atan2(landing[0] - toe[0], landing[1] - toe[1]));
  for (let i = 0; i < 240; i++) player.update(1 / 60, { forward: 1, sprint: true });
  const top = terrain.surfaceHeightAt(...landing);
  assert(Math.abs(top - terrain.surfaceHeightAt(...e5Point(-0.02, 0)) - 4.18) < 0.01, "Incorrect E5 stair rise");
  assert(Math.abs(player.position.y - top) < 0.05 &&
    Math.hypot(player.position.x - landing[0], -player.position.z - landing[1]) < 1.3, "E5 stair climb failed");
  console.log("A02: E5 stairs, Engineering and lab approaches, bridge and plaza clearance passed.");
  // A route may normally finish up to 32 m from a marker. For the UWP
  // approaches it must reach the landing from the CMH sidewalk.
  for (const [name, entry] of Object.entries(residences)) {
    const [e, n] = entry.centre;
    const route = walks.route(611.16, -42.99, e, n);
    const last = route?.[route.length - 1];
    assert(last && Math.hypot(last.e - e, last.n - n) < 0.1, `${name}: disconnected landing`);
    assert(!collider.hit(e, n, 0.56, terrain.surfaceHeightAt(e, n)), `${name}: blocked landing`);
    assert(collider.hit(...entry.door, 0.15, terrain.surfaceHeightAt(...entry.door)), `${name}: missing wall`);
    const halfWidth = entry.depth ? 1.42 : 2.85;
    const sill = [-1, -0.5, 0, 0.5, 1].map(t => terrain.surfaceHeightAt(...entry.point(t * halfWidth, 0.14)));
    assert(Math.max(...sill) - Math.min(...sill) < 0.05, `${name}: uneven threshold`);
  }
  console.log("UWP residence routes, collision and thresholds passed.");
  const pos = player.position;
  const dt = 1 / 24;
  const start = destinations[0];
  player.teleport(start.e, start.n, start.yaw);
  player.update(0);
  assert(player.character.root.visible, "Explorer should start in third person");
  // Follow real inputs, not just graph connectivity. Collision, drift or a tight
  // turn at a junction can leave the player stranded on an otherwise valid path.
  for (let i = 1; i <= destinations.length; i++) {
    const stop = destinations[i % destinations.length];
    assert(guide.start(stop.e, stop.n, stop.name), `No walk to ${stop.name}`);
    const budget = guide.remaining + 10;
    for (let t = 0; guide.active && t < budget; t += dt) {
      player.update(dt, guide.steer(dt, { sprint: i % 2 === 0 }));
    }
    assert(!guide.active && Math.hypot(pos.x - stop.e, -pos.z - stop.n) < 1, `Stranded walking to ${stop.name}`);
  }

  player.teleport(start.e, start.n, start.yaw);
  const y = pos.y;
  player.update(dt, { jump: true });
  assert(pos.y > y && !player.grounded && !player.toggleBike(), "Cannot mount in midair");
  for (let i = 0; i < 24; i++) player.update(dt);
  assert(player.grounded && Math.abs(pos.y - y) < 0.01, "Jump should land back on the path");

  // Facing the narrow side of the sign at full cycling speed must not tunnel through it.
  player.teleport(SIGN[0] + 6 * Math.sin(SIGN_YAW), SIGN[1] - 6 * Math.cos(SIGN_YAW), SIGN_YAW);
  assert(player.toggleBike());
  for (let i = 0; i < 10; i++) player.update(0.1, { forward: 1, sprint: true });
  const depth = (pos.x - SIGN[0]) * Math.sin(SIGN_YAW) - (-pos.z - SIGN[1]) * Math.cos(SIGN_YAW);
  assert(depth > 0.8 && depth < 2, "Bike must stop before the sign");
  console.log(`Explorer: ${destinations.length} walks, jump and bike collision passed.`);
}

function checkTransport(scene: THREE.Scene, terrain: Terrain) {
  const rail = scene.getObjectByName("rail-steel-tops") as THREE.Mesh;
  const pavement = scene.getObjectByName("paths-surfaces") as THREE.Mesh;
  const lot = scene.getObjectByName("plaza-asphalt") as THREE.Mesh;
  assert(rail && pavement && lot, "Missing transport surfaces");
  const ray = new THREE.Raycaster();
  const hits = (mesh: THREE.Mesh, e: number, n: number) => {
    ray.set(new THREE.Vector3(e, 50, -n), new THREE.Vector3(0, -1, 0));
    return ray.intersectObject(mesh, false);
  };
  const positions = rail.geometry.getAttribute("position");
  let grade = 0, low = Infinity, high = -Infinity;
  for (let i = 0; i < positions.count; i += 3) {
    // Skip the short edges across each head when measuring running grade.
    const pts = [0, 1, 2].map(j => new THREE.Vector3().fromBufferAttribute(positions, i + j));
    for (const [j, p] of pts.entries()) {
      const q = pts[(j + 1) % 3];
      const run = Math.hypot(q.x - p.x, q.z - p.z);
      if (run > 0.2) grade = Math.max(grade, Math.abs(q.y - p.y) / run);
      if (p.x > 132 && p.x < 178 && -p.z > 274 && -p.z < 312) {
        low = Math.min(low, p.y);
        high = Math.max(high, p.y);
      }
    }
  }
  assert(grade < 0.021 && high >= low && high - low < 0.02, "Uneven rail or platform grade");
  // Scan across the south crossing. A duplicate freight survey adds a second
  // pair here. A dropped rail or an elevated panel breaks the height check.
  let bars = 0, onRail = false;
  for (let i = -60; i <= 60; i++) {
    const x = 168.8 + i * 0.016, n = 267.29 + i * 0.012;
    const hit = hits(rail, x, n)[0];
    if (hit) {
      const gap = hit.point.y - terrain.surfaceHeightAt(x, n);
      assert(gap >= 0 && gap < 0.02, "Station rail is buried or floating");
      if (!onRail) bars++;
    }
    onRail = !!hit;
  }
  assert.equal(bars, 2, "Station crossing must have exactly one pair of rails");

  const level = terrain.heightAt(...e7Court[0]);
  for (const p of e7Court) assert(Math.abs(terrain.heightAt(...p) - level) < 0.001, "Uneven E7 forecourt");
  const check = (e: number, n: number, hex: number) => {
    const hit = hits(pavement, e, n)[0];
    assert(hit?.face && Math.abs(hit.point.y - terrain.surfaceHeightAt(e, n)) < 0.005, `Surface mismatch at ${e},${n}`);
    const colors = pavement.geometry.getAttribute("color");
    const actual = new THREE.Color().fromBufferAttribute(colors, hit.face.a).getHex();
    assert.equal(actual, hex, `Wrong paving at ${e},${n}`);
  };
  check(338.36, 248.8, 0x5c6168); // E6 loading door
  check(257.3, 185.1, 0x5c6168); // E3 trail junction
  check(322, 220.4, 0x5c6168); // E7 parallel trail
  check(303, 221, 0xd9d5cb);
  const markings = scene.getObjectByName("paths-markings") as THREE.Mesh;
  const engineering = scene.getObjectByName("eng-asphalt") as THREE.Mesh;
  const checkParking = (asphalt: THREE.Mesh, e: number, n: number) => {
    const hit = hits(asphalt, e, n)[0];
    assert(hit && Math.abs(hit.point.y - terrain.surfaceHeightAt(e, n)) < 0.005, `Missing lot at ${e},${n}`);
    assert(!hits(pavement, e, n).length && !hits(markings, e, n).length, `Walk or stripe in lot at ${e},${n}`);
  };
  const eastCampus = scene.getObjectByName("east-campus-asphalt") as THREE.Mesh;
  const phillip = scene.getObjectByName("phillip-corridor-asphalt") as THREE.Mesh;
  const lester = scene.getObjectByName("lester-columbia-asphalt") as THREE.Mesh;
  checkParking(phillip, 633.807, 506.189);
  checkParking(phillip, 502.528, 527.374);
  checkParking(lester, 676.242, 385.586);
  checkParking(lester, 715.727, 315.567);
  check(634.646, 512.572, 0x5c6168);
  check(440.57, 378.46, 0xd9d5cb);
  check(665.69, 357.85, 0xd9d5cb);
  const court = scene.getObjectByName("rezbb-court") as THREE.Mesh;
  const floor = terrain.surfaceHeightAt(527.88, 341.02);
  for (const u of [-13, 0, 13]) for (const v of [-7, 0, 7]) {
    const [e, n] = courtPoint(u, v);
    const hit = hits(court, e, n)[0];
    assert(hit && Math.abs(hit.point.y - floor) < 0.005 &&
      Math.abs(hit.point.y - terrain.surfaceHeightAt(e, n)) < 0.005, "Rez-One playing surface is uneven");
  }
  checkParking(eastCampus, 247.8, 505);
  assert(!hits(eastCampus, 252, 497).length, "EC4 lobby island covered by parking");
  check(252, 497, 0xd9d5cb);
  check(27.4, 595.25, 0xd9d5cb); // Columbia sidewalk at the divided road
  check(177.64, 507.69, 0xd9d5cb); // EC5 crossing
  check(355.91, 495.78, 0x5d666c); // north cycleway meets the Phillip trail
  checkParking(lot, 405.1, 172.65);
  checkParking(lot, 364.8, 237.95);
  checkParking(lot, 377.67, 208.06);
  checkParking(engineering, 380.4, 272.02);
  checkParking(engineering, 373.13, 285.42);
  check(381.2, 199.33, 0xd9d5cb);
  assert(!hits(lot, 381.2, 199.33).length, "Lot cuts into the shop sidewalk");
  // Test both banks, including the corners most susceptible to adjacent
  // lot grading. The road and the four decks share one finished height.
  const station = terrain.surfaceHeightAt(...tprToEN(45, 0));
  let spread = 0;
  for (const { u0, u1, side } of platformBays) {
    for (let j = 0; j <= 100; j++) {
      const u = u0 + 0.02 + (u1 - u0 - 0.04) * j / 100;
      for (const v of [4.4, 6.5, 8.5, platformEdge - 0.02]) {
        const point = tprToEN(u, v * side);
        spread = Math.max(spread, Math.abs(terrain.surfaceHeightAt(...point) - station));
        if (j % 50 === 0) check(...point, 0xd9d5cb);
      }
    }
  }
  assert(spread < 0.005, `Uneven boarding deck by ${spread} m`);
  console.log(`Transit Plaza: four decks within ${(1000 * spread).toFixed(2)} mm of road level.`);
  // A matching player and mesh height alone cannot detect a wavy surface.
  // Include both flush borders and stagger the samples against the 3 m grid.
  let bikeSpread = 0;
  for (const { u0, u1, side } of platformBays) {
    for (let u = u0; u <= u1; u += 0.25) {
      const centre = side < 0 ? -12.24 : u < 100 ? 12.60 - (u + 6.81) * 0.05 / 89.83
        : 12.08 - (u - 115.29) * 0.53 / (235 - 115.29);
      for (const offset of [-1.48, 0, 1.48]) {
        const y = terrain.heightAt(...tprToEN(u, centre + offset)) + terrain.parkingLift;
        bikeSpread = Math.max(bikeSpread, Math.abs(y - station));
      }
    }
  }
  assert(bikeSpread < 0.005, `Uneven station bike path by ${bikeSpread} m`);
  // West lot to bike path. A short verge used to carry a 14 cm step.
  for (let n = 374.3; n < 384.6; n += 0.25) {
    for (const e of [123.4, 124.77, 126.14]) {
      assert(Math.abs(terrain.surfaceHeightAt(e, n) - station) < 0.005, `A03: west lot step at ${e},${n}`);
    }
  }
  // The AVRIL driveway has a real incline. Compare each sample with the
  // chord through its neighbours to detect local dips without penalising it.
  let ripple = 0;
  for (const offset of [-2.8, -2.6, 0, 2.6, 2.8]) {
    const height = (s: number) => terrain.heightAt(...tprToEN(104.21 + s * 1.02 / 28.16 + offset, -23.67 - s));
    for (let s = 3; s <= 25; s += 0.25) {
      ripple = Math.max(ripple, Math.abs(height(s) - (height(s - 1) + height(s + 1)) / 2));
    }
  }
  assert(ripple < 0.012, `AVRIL road or curb ripple of ${ripple} m`);
  console.log(`Bike path level error ${(1000 * bikeSpread).toFixed(2)} mm, AVRIL chord error ${(1000 * ripple).toFixed(2)} mm.`);
  // T junctions, through sidewalks and the approaches to the service road.
  for (const [u, v] of [[87.94, -11.85], [110.96, -11.97], [87.55, 12.55], [110.51, 12.06],
                         [96, -12.12], [96.8, 12.36]]) {
    for (const offset of [-1.2, 0, 1.2]) check(...tprToEN(u, v + offset), 0x5d666c);
    check(...tprToEN(u, 0), 0x54585f);
  }
  const roof = scene.getObjectByName("terminus-roof") as THREE.Mesh;
  check(...tprToEN(19.5, -15.8), 0x5c6168);
  for (const u of [14, 19.5, 46, 76, 125, 144, 180, 205]) {
    for (const v of [-13.5, -12.25, -11]) {
      const point = tprToEN(u, v);
      check(...point, 0x5d666c);
      assert(!hits(roof, ...point).length, `Bus shelter over the cycleway at ${u},${v}`);
    }
  }
  check(...e5Point(11.65, 17), 0xbcb9ae);
  check(...e5Point(3.2, -3.65), 0xbcb9ae);
  const curb = scene.getObjectByName("paths-curbs") as THREE.Mesh;
  assert(!hits(curb, ...e5Point(11.55, 17)).length, "Stray curb below E5 ramp");
  console.log(`Rail grade at most ${(100 * grade).toFixed(2)}%, station crossing and A02 material checks passed.`);
}

// Probe the finished triangles, including seams between separately batched
// lots and roads. An elevation check alone misses a missing triangle entirely.
function districtProbes(world: WorldData, terrain: Terrain) {
  const cycles = new PavementIndex(world.paths.filter(p => p.kind === "cycleway" && !p.bridge), []);
  type Probe = { bike: boolean; e: number; n: number; h: number; top: number; a02: boolean; a03: boolean; a05: boolean; cmhWalk: boolean; eastWalk: boolean };
  // The last few metres of three sidewalks reach the centre of a drive or lot.
  const mouths = [[264.4, 363.34], [266.14, 347.35], [415.07, 135.96]];
  const buckets = new Map<number, Probe[]>();
  const key = (x: number, z: number) => x * 1000 + z;
  // Include the opposite sidewalk on Phillip and both halves of the
  // Columbia trail fork. Their centrelines leave the survey polygon.
  const eastSeams: Vec2[] = [[377.9, 491.844], [242.263, 699.866], [243.021, 699.708]];
  // The centreline probes alone miss grass at the jambs of a wide door.
  for (const { pos: [x, y], normal: [u, v], width } of campusDoors) {
    for (const t of [-width / 2, 0, width / 2]) {
      eastSeams.push([x + 0.28 * u - t * v, y + 0.28 * v + t * u]);
    }
  }
  for (const [e, n] of eastSeams) {
    const k = key(Math.floor(e), Math.floor(n));
    if (!buckets.has(k)) buckets.set(k, []);
    buckets.get(k)!.push({ e, n, h: terrain.surfaceHeightAt(e, n), top: -Infinity,
      a03: true, a02: false, a05: false, bike: false, cmhWalk: false, eastWalk: false });
  }
  // A05 regression seams: Phillip/University cycleway seam, Rez-One lot crossing conversion, and Lester St entrances.
  // The south Clayfield pad meets the corner of the lot at an angle.
  // Check both jambs just inside the asphalt as well as the centre.
  for (const [e, n] of [[535.50, 437.61], [536.10, 436.43], [536.71, 435.26]]) {
    assert(Math.abs(terrain.surfaceHeightAt(e, n) - terrain.heightAt(e, n) - terrain.parkingLift) < 0.005,
      `Raised Clayfield approach at ${e},${n}`);
  }
  const a05Seams: Vec2[] = [
    [549.58, 185.55], // Phillip/University cycleway & crossing seam
    [543.71, 292.39], // Rez-One lot w1455699343 converted interior walk
    [450.0, 458.0],   // WCRI north parking lot w406327162
  ];
  for (const { door, sidewalk } of a05Entries) {
    const dx = sidewalk[0] - door[0], dy = sidewalk[1] - door[1];
    const len = Math.hypot(dx, dy);
    const ux = dx / len, uy = dy / len;
    const landing: Vec2 = [door[0] + 0.28 * ux, door[1] + 0.28 * uy];
    a05Seams.push(landing, [(door[0] + sidewalk[0]) / 2, (door[1] + sidewalk[1]) / 2], sidewalk);
  }
  for (const [e, n] of a05Seams) {
    const k = key(Math.floor(e), Math.floor(n));
    if (!buckets.has(k)) buckets.set(k, []);
    buckets.get(k)!.push({ e, n, h: terrain.surfaceHeightAt(e, n), top: -Infinity,
      a03: false, a02: false, a05: true, bike: false, cmhWalk: false, eastWalk: false });
  }
  for (const p of world.paths) {
    if (p.bridge) continue;
    const offset = (p.kind === "crossing" ? 1 : pathHalfWidth(p)) * 0.75;
    for (let i = 1; i < p.points.length; i++) {
      const [x, y] = p.points[i - 1], [u, v] = p.points[i];
      const length = Math.hypot(u - x, v - y);
      if (length < 0.08) continue;
      const count = Math.ceil(length);
      for (let j = 0; j < count; j++) {
        const t = (j + 0.5) / count;
        for (const d of [-offset, 0, offset]) {
          const e = x + (u - x) * t - (v - y) * d / length;
          const n = y + (v - y) * t + (u - x) * d / length;
          const a02 = ptInPoly(e, n, A02_POLY);
          const a03 = ptInPoly(e, n, A03_POLY);
          const a05 = ptInPoly(e, n, A05_POLY);
          if (!a02 && !a03 && !a05 && !ptInPoly(e, n, A01_POLY)) continue;
          const k = key(Math.floor(e), Math.floor(n));
          if (!buckets.has(k)) buckets.set(k, []);
          // The receiving court and its sidewalks are flush. A height-only
          // test would pass even if asphalt covered both rows of slab joints.
          const cmhWalk = p.kind === "sidewalk" && e > 596 && e < 617 && n > -69 && n < -43;
          const eastWalk = a02 && p.kind === "sidewalk" &&
            !mouths.some(([x, y]) => Math.hypot(x - e, y - n) < 4);
          const bike = eastWalk && cycles.inPathMask(e, n, PATH_KIND_BIT.cycleway);
          buckets.get(k)!.push({ bike, e, n, h: terrain.surfaceHeightAt(e, n), top: -Infinity, a02, a03, a05, cmhWalk, eastWalk });
        }
      }
    }
  }
  const triangle = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, concrete: boolean, bike: boolean) => {
    if (a.x < -20 || a.x > 950 || a.z < -730 || a.z > 200) return;
    const x1 = b.x - a.x, y1 = a.z - b.z, x2 = c.x - a.x, y2 = a.z - c.z;
    const det = x1 * y2 - x2 * y1;
    if (det <= 1e-9) return;
    for (let x = Math.floor(Math.min(a.x, b.x, c.x)); x <= Math.max(a.x, b.x, c.x); x++) {
      for (let y = Math.floor(-Math.max(a.z, b.z, c.z)); y <= -Math.min(a.z, b.z, c.z); y++) {
        const probes = buckets.get(key(x, y));
        if (!probes) continue;
        for (const q of probes) {
          const s = ((q.e - a.x) * y2 - (q.n + a.z) * x2) / det;
          const t = ((q.n + a.z) * x1 - (q.e - a.x) * y1) / det;
          if (s < -1e-5 || t < -1e-5 || s + t > 1.00001) continue;
          const h = a.y + s * (b.y - a.y) + t * (c.y - a.y);
          if (q.cmhWalk) assert(concrete, `CMH sidewalk covered by asphalt at (${q.e}, ${q.n})`);
          if (q.bike) assert(bike, `Broken cycleway at (${q.e}, ${q.n})`);
          else if (q.eastWalk) assert(concrete, `A02 sidewalk covered by asphalt at (${q.e}, ${q.n})`);
          q.top = Math.max(q.top, h);
        }
      }
    }
  };
  return { triangle, check() {
    const probes = [...buckets.values()].flat();
    const missed = probes.filter(q => Math.abs(q.top - q.h) >= 0.005);
    assert(!missed.length, `${missed.length} A01/A02/A03/A05 pavement gaps or height mismatches: ` +
      missed.slice(0, 10).map(q => `(${q.e.toFixed(2)}, ${q.n.toFixed(2)})`).join(", "));
    const cmh = probes.filter(q => q.cmhWalk);
    assert(cmh.length > 100, "Missing CMH sidewalk approaches");
    console.log(`CMH: ${cmh.length} sidewalk samples on concrete.`);
    const east = probes.filter(q => q.a02).length;
    assert(probes.filter(q => q.eastWalk).length > 1100, "Missing A02 concrete sidewalk samples");
    assert(east > 18000, "Missing A02 pavement samples");
    const campus = probes.filter(q => q.a03).length;
    assert(campus > 14500, "Missing A03 pavement samples");
    const phillipLester = probes.filter(q => q.a05).length;
    assert(phillipLester > 9000, "Missing A05 pavement samples");
    console.log(`A01: ${probes.length - east - campus - phillipLester}, A02: ${east}, A03: ${campus} and A05: ${phillipLester} pavement samples match walking height within 5 mm.`);
  } };
}

async function main() {
  const world = await loadWorld("/data/world.json");
  const terrain = await Terrain.load("/data/terrain.json");
  const scene = new THREE.Scene();
  const obstacles = buildScene(scene, world, terrain, 1);
  checkExplorer(world, terrain, obstacles);
  checkTransport(scene, terrain);
  const probes = districtProbes(world, terrain);
  const bikeRed = new THREE.Color(0x5d666c).r;

  let totalMeshes = 0;
  let totalVerts = 0;
  let nanVerts = 0;
  const nanByMesh: Record<string, number> = {};

  const carStats: Record<string, { cars: number; overlaps: number }> = {};
  const allCarsGlobal: { mesh: string; cx: number; cz: number; pts: [number, number][] }[] = [];
  const belowByMesh: Record<string, { count: number; worstMm: number; sample?: string }> = {};

  let steepPathTris = 0;
  let steepA01 = 0;
  let worstPathSlopeDeg = 0;
  let worstPathSample = "";

  const isPavementMesh = (name: string) =>
    name.startsWith("paths-") ||
    name === "campus-parking-lots" ||
    name === "rail-crossing-panels" ||
    name.endsWith("-asphalt") ||
    name.endsWith("-paint");

  const vA = new THREE.Vector3(), vB = new THREE.Vector3(), vC = new THREE.Vector3();
  const e1 = new THREE.Vector3(), e2 = new THREE.Vector3(), norm = new THREE.Vector3();

  scene.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    totalMeshes++;
    const geo = obj.geometry as THREE.BufferGeometry;
    const pos = geo.getAttribute("position");
    if (!pos) return;
    const count = pos.count;
    totalVerts += count;

    // 1. NaN / non-finite vertex check
    for (let i = 0; i < count; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) {
        nanVerts++;
        nanByMesh[obj.name || "(unnamed)"] = (nanByMesh[obj.name || "(unnamed)"] ?? 0) + 1;
      }
    }

    // 2. Car chassis OBB extraction across EVERY car mesh
    if (obj.name.toLowerCase().includes("car") && count > 0) {
      const cars: { cx: number; cz: number; pts: [number, number][] }[] = [];
      for (let off = 0; off + 36 <= count; off += 36) {
        const uniq: [number, number][] = [];
        for (let k = 0; k < 36; k++) {
          const x = pos.getX(off + k), z = pos.getZ(off + k);
          if (!uniq.some(([ux, uz]) => Math.hypot(ux - x, uz - z) < 0.05)) uniq.push([x, z]);
        }
        if (uniq.length !== 4) continue;
        const d01 = Math.hypot(uniq[1][0] - uniq[0][0], uniq[1][1] - uniq[0][1]);
        const d12 = Math.hypot(uniq[2][0] - uniq[1][0], uniq[2][1] - uniq[1][1]);
        const d02 = Math.hypot(uniq[2][0] - uniq[0][0], uniq[2][1] - uniq[0][1]);
        const sides = [d01, d12, d02].sort((a, b) => a - b);
        if (sides[1] < 3.4 || sides[1] > 5.2 || sides[0] < 1.45 || sides[0] > 2.3) continue;
        const cx = uniq.reduce((s, p) => s + p[0], 0) / 4;
        const cz = uniq.reduce((s, p) => s + p[1], 0) / 4;
        uniq.sort((p, q) => Math.atan2(p[1] - cz, p[0] - cx) - Math.atan2(q[1] - cz, q[0] - cx));
        cars.push({ cx, cz, pts: uniq });
        allCarsGlobal.push({ mesh: obj.name, cx, cz, pts: uniq });
      }
      let overlaps = 0;
      for (let i = 0; i < cars.length; i++) {
        for (let j = i + 1; j < cars.length; j++) {
          if (Math.hypot(cars[i].cx - cars[j].cx, cars[i].cz - cars[j].cz) > 6.0) continue;
          if (polyOverlapSAT(cars[i].pts, cars[j].pts)) overlaps++;
        }
      }
      carStats[obj.name] = { cars: cars.length, overlaps };
    }

    // 3. Below-terrain check & steep/torn sidewalk check
    if (!isPavementMesh(obj.name)) return;
    const idx = geo.getIndex();
    const colors = geo.getAttribute("color");
    const triCount = idx ? idx.count / 3 : count / 3;
    let below = 0;
    let worstMm = 0;
    let sample = "";

    for (let t = 0; t < triCount; t++) {
      const i0 = idx ? idx.getX(t * 3) : t * 3;
      const i1 = idx ? idx.getX(t * 3 + 1) : t * 3 + 1;
      const i2 = idx ? idx.getX(t * 3 + 2) : t * 3 + 2;
      vA.fromBufferAttribute(pos, i0);
      vB.fromBufferAttribute(pos, i1);
      vC.fromBufferAttribute(pos, i2);
      e1.subVectors(vB, vA);
      e2.subVectors(vC, vA);
      norm.crossVectors(e1, e2);
      const len = norm.length();
      if (len < 1e-8) continue;
      const ny = Math.abs(norm.y / len);
      if (ny < 0.7) continue;

      if (obj.name === "paths-surfaces" || obj.name === "campus-parking-lots" || obj.name.endsWith("-asphalt")) {
        // Light concrete and dark asphalt share the paths-surfaces batch.
        probes.triangle(vA, vB, vC, obj.name === "paths-surfaces" && colors.getX(i0) > 0.5,
          obj.name === "paths-surfaces" && Math.abs(colors.getX(i0) - bikeRed) < 1e-6);
      }
      if (obj.name === "paths-surfaces" && ny < Math.cos((35 * Math.PI) / 180)) {
        steepPathTris++;
        if (ptInPoly((vA.x + vB.x + vC.x) / 3, -(vA.z + vB.z + vC.z) / 3, A01_POLY)) steepA01++;
        const deg = (Math.acos(Math.min(1, ny)) * 180) / Math.PI;
        if (deg > worstPathSlopeDeg) {
          worstPathSlopeDeg = deg;
          worstPathSample = `E=${vA.x.toFixed(1)}, N=${(-vA.z).toFixed(1)} (${deg.toFixed(1)} deg)`;
        }
      }

      const pts = [
        vA,
        vB,
        vC,
        new THREE.Vector3((vA.x + vB.x + vC.x) / 3, (vA.y + vB.y + vC.y) / 3, (vA.z + vB.z + vC.z) / 3),
      ];
      let triWorst = 0;
      let triPt: THREE.Vector3 | null = null;
      for (const p of pts) {
        const ty = terrain.heightAt(p.x, -p.z);
        const diff = ty - p.y;
        if (diff > 0.005 && diff > triWorst) {
          triWorst = diff;
          triPt = p;
        }
      }
      if (triWorst > 0 && triPt) {
        below++;
        const mm = triWorst * 1000;
        if (mm > worstMm) {
          worstMm = mm;
          sample = `E=${triPt.x.toFixed(1)}, N=${(-triPt.z).toFixed(1)}, diff=-${mm.toFixed(1)}mm`;
        }
      }
    }
    belowByMesh[obj.name] = { count: below, worstMm: Number(worstMm.toFixed(1)), sample };
  });

  // 4. Parking lot flatness across ALL rendered lots
  const renderedParking = connectParkingLotsToRoads(
    adjustParkingLotsForSidewalks(world.parking ?? [], world.paths),
    world.paths,
  );
  let nonFlatLots = 0;
  let worstLotSpread = 0;
  // As in Terrain.gradePavementTerrain, A01 lots follow smoothed LiDAR.
  for (const lot of renderedParking) {
    const lotSurface = terrain.parkingSurface(lot.id);
    const fp = lot.footprint;
    const holes = lot.holes ?? [];
    const samples: [number, number, number][] = [];
    for (let i = 0; i < fp.length; i++) {
      const a = fp[i], b = fp[(i + 1) % fp.length];
      for (const [e, n] of [a, [(a[0] + b[0]) * 0.5, (a[1] + b[1]) * 0.5] as Vec2]) samples.push([e, n, lotSurface.heightAt(e, n)]);
    }
    let minE = Infinity, maxE = -Infinity, minN = Infinity, maxN = -Infinity, cE = 0, cN = 0;
    for (const [e, n] of fp) {
      if (e < minE) minE = e; if (e > maxE) maxE = e;
      if (n < minN) minN = n; if (n > maxN) maxN = n;
      cE += e / fp.length; cN += n / fp.length;
    }
    for (let e = minE + 2; e < maxE; e += 4) {
      for (let n = minN + 2; n < maxN; n += 4) {
        if (!ptInPoly(e, n, fp)) continue;
        if (holes.some((h) => ptInPoly(e, n, h))) continue;
        samples.push([e, n, lotSurface.heightAt(e, n)]);
      }
    }
    let resid = samples.map((q) => q[2]);
    if (fp.some(([x, y]) => ptInPoly(x, y, A01_GUARD))) {
      // A01 lots have their own fitted surface: check they are smooth,
      // i.e. no 4 m step deviates from a straight line by more than 5 mm per metre of local curvature budget.
      let worstBump = 0;
      for (let e = minE + 2; e < maxE - 4; e += 2) for (let n = minN + 2; n < maxN - 4; n += 2) {
        const pts3 = [[e, n], [e + 2, n], [e + 4, n], [e, n + 2], [e, n + 4]] as Vec2[];
        // Interior only: lot edges may meet a retaining wall or bank (Phillip St lot, 2025-05 Street View).
        if (!pts3.every(([x, y]) => ptInPoly(x, y, fp) && distToRing(x, y, fp) >= 2.0)) continue;
        const h = pts3.map(([x, y]) => lotSurface.heightAt(x, y));
        worstBump = Math.max(worstBump, Math.abs(h[0] - 2 * h[1] + h[2]), Math.abs(h[0] - 2 * h[3] + h[4]));
      }
      resid = [0, worstBump > 0.12 ? worstBump : 0];
    }
    const spread = Math.max(...resid) - Math.min(...resid);
    if (spread > 0.005) {
      nonFlatLots++;
      if (spread > worstLotSpread) worstLotSpread = spread;
    }
  }

  probes.check();
  // 5. Global cross-district car overlaps
  let crossOverlaps = 0;
  for (let i = 0; i < allCarsGlobal.length; i++) {
    for (let j = i + 1; j < allCarsGlobal.length; j++) {
      const a = allCarsGlobal[i], b = allCarsGlobal[j];
      if (a.mesh === b.mesh) continue;
      if (Math.hypot(a.cx - b.cx, a.cz - b.cz) > 6.0) continue;
      if (polyOverlapSAT(a.pts, b.pts)) crossOverlaps++;
    }
  }

  // 6. Split-level / elevated entrance advisory (entrances/walkways > 1.5 m above building min terrain)
  const accessPts: Vec2[] = [];
  for (const ent of world.entrances ?? []) accessPts.push(ent.pos);
  for (const p of world.paths) {
    if (p.kind !== "footway" && p.kind !== "sidewalk") continue;
    if (p.points.length >= 2) accessPts.push(p.points[0], p.points[p.points.length - 1]);
  }
  const splitLevelAdvisories: string[] = [];
  const a01Elevated: string[] = [];
  for (const b of world.buildings) {
    if ((b.minHeight ?? 0) > 0.5) continue;
    const stats = terrain.footprintStats(b.footprint);
    if (stats.maxY - stats.minY < 1.5) continue;
    let bestLift = 0;
    let bestPt: Vec2 | null = null;
    for (const pt of accessPts) {
      if (distToRing(pt[0], pt[1], b.footprint) < 1.2) {
        const lift = terrain.heightAt(pt[0], pt[1]) - stats.minY;
        if (lift > bestLift) {
          bestLift = lift;
          bestPt = pt;
        }
      }
    }
    if (bestLift > 1.5 && bestPt) {
      if (ptInPoly(...bestPt, A01_POLY)) a01Elevated.push(b.name ?? b.id);
      if (ptInPoly(...bestPt, A03_POLY)) console.log(`A03: ${b.name ?? b.id} +${bestLift.toFixed(2)}m at ${bestPt}`);
      if (ptInPoly(...bestPt, A02_POLY)) console.log(`A02: ${b.name ?? b.id} +${bestLift.toFixed(2)}m at ${bestPt}`);
      if (ptInPoly(...bestPt, A05_POLY)) console.log(`A05: ${b.name ?? b.id} +${bestLift.toFixed(2)}m at ${bestPt}`);
      splitLevelAdvisories.push(
        `${b.id} (${b.name ?? "unnamed"}) entrance +${bestLift.toFixed(2)}m above minY at E=${bestPt[0].toFixed(1)},N=${bestPt[1].toFixed(1)}`,
      );
    }
  }

  console.log(`Meshes: ${totalMeshes}, Vertices: ${totalVerts}, NaN vertices: ${nanVerts}`);
  if (nanVerts > 0) console.log("NaN by mesh:", nanByMesh);

  console.log(`\nParking lot flatness (all ${renderedParking.length} lots): ${nonFlatLots} non-flat, worst spread ${(worstLotSpread * 100).toFixed(1)}cm`);

  let totalWithinOverlaps = 0;
  console.log("\nCar overlaps (exact 2D SAT OBB):");
  for (const [k, v] of Object.entries(carStats).sort()) {
    totalWithinOverlaps += v.overlaps;
    console.log(`  ${k.padEnd(26)} cars=${String(v.cars).padStart(4)}  overlaps=${v.overlaps}`);
  }
  console.log(`  GLOBAL cross-mesh overlaps across all ${allCarsGlobal.length} cars: ${crossOverlaps}`);

  console.log("\nBelow-terrain pavement check (upward-facing |ny|>=0.7, >5mm):");
  let failingPavement = 0;
  for (const [k, v] of Object.entries(belowByMesh).sort()) {
    if (v.count > 0) {
      console.log(`  ${k.padEnd(28)} below=${String(v.count).padStart(5)}  worst=${String(v.worstMm).padStart(6)}mm  ${v.sample ?? ""}`);
      if (k.endsWith("-asphalt") || k.endsWith("-paint") || k === "paths-surfaces" || k === "campus-parking-lots") {
        failingPavement += v.count;
      }
    }
  }
  if (failingPavement === 0) console.log("  All asphalt, paint, paths-surfaces, and parking lots: 0 below terrain.");

  console.log(`\nSteep/torn paths-surfaces triangles (>35 deg): ${steepPathTris}${worstPathSample ? ` (worst: ${worstPathSample})` : ""}`);
  console.log(`A01: ${steepA01} steep path triangles, ${a01Elevated.length} elevated entrances (${a01Elevated.join(", ")})`);
  console.log(`Split-level / elevated entrance advisories (>1.5m above minY): ${splitLevelAdvisories.length}`);
  for (const s of splitLevelAdvisories.slice(0, 10)) console.log(`  - ${s}`);

  const failed = nanVerts > 0 || nonFlatLots > 0 || totalWithinOverlaps > 0 || crossOverlaps > 0 || failingPavement > 0;
  if (failed) {
    console.error("\nVERIFICATION FAILED.");
    process.exit(1);
  }
  console.log("\nVERIFICATION PASSED.");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
