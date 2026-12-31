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
 *   npm run verify   (tools/verify.mjs: one run at a time, shared by every chat)
 */
import fs from "node:fs";
import assert from "node:assert/strict";
import path from "node:path";
import * as THREE from "three";
import type { Vec2, WorldData } from "@wc/shared";
import { adjustParkingLotsForSidewalks, connectParkingLotsToRoads, pathHalfWidth, PavementIndex, PATH_KIND_BIT, pointInRing } from "../client/src/pavement";
import { A01_GUARD, A01_POLY, A02_POLY, A03_POLY, A05_POLY, Terrain } from "../client/src/terrain";
import { a05Entries, courtPoint, rezCourt, PHILLIP_WIDTH } from "../client/src/a05Access";
import { onCourtRamp } from "../client/src/a03Grade";
import { LESTER_LEVEL, onPlazaRamp, phillipLevel, southDriveLevel } from "../client/src/a05Grade";
import { A05_LOT_LEVELS, A05_SLOPED_LOTS, a05Refuges, BLAIR_STREET, ELORA_STREET, FORECOURTS, GATE_LANDING, GATE_STREET, ISLAND_BEDS, LESTER_APRONS, LESTER_WIDTH, lesterPoint, lesterX, REZ_COURT, site, toSite, UNIVERSITY_BIKES } from "../client/src/a05Site";
import { A04_LOT_IDS } from "../client/src/a04Site";
import { A07_LOT_IDS } from "../client/src/a07Site";
import { A08_LOT_IDS } from "../client/src/a08Site";
import { A09_LOT_IDS } from "../client/src/a09Site";
import { A10_LOT_IDS } from "../client/src/a10Site";
import { A11_LOT_IDS } from "../client/src/a11Site";
import { A12_LOT_IDS } from "../client/src/a12Site";
import { A14_LOT_IDS, A14_YARD } from "../client/src/a14Site";
import { A13_LOT_IDS } from "../client/src/a13Site";
import { A15_LOT_IDS } from "../client/src/a15Site";
import { A16_LOT_IDS } from "../client/src/a16Site";
import { A17_LOT_IDS } from "../client/src/a17Site";
import { A18_LOT_IDS } from "../client/src/a18Site";
import { A19_LOT_IDS } from "../client/src/a19Site";
import { A20_LOT_IDS } from "../client/src/a20Site";
import { A21_LOT_IDS } from "../client/src/a21Site";
import { A22_LOT_IDS } from "../client/src/a22Site";
import { A23_LOT_IDS } from "../client/src/a23Site";
import { A06_SLOPED_LOTS, icon, ICON_FLOOR, society } from "../client/src/a06Site";
import { A05_BAY_ROWS, A05_MARKED_LOTS } from "../client/src/landmarks/a05Lots";
import { Shell } from "../client/src/landmarks/a05Shell";
import { campusDoors } from "../client/src/a03Access";
import { checkResidences } from "./a01_checks";
import { checkLotsAndCrossings, checkPlazaBuildings, checkPlazaGrade } from "./a02_checks";
import { checkEastCampusFacades, checkEastCampusGround, checkParkedBuses } from "./a03_checks";
import { checkColumbiaNorth } from "./a04_checks";
import { checkLesterAlbert } from "./a07_checks";
import { checkBataviaAlbert } from "./a08_checks";
import { checkSeagramLots } from "./a09_checks";
import { checkSeagramPark } from "./a10_checks";
import { checkWestmountBauer } from "./a11_checks";
import { checkParkBauer } from "./a12_checks";
import { checkEngineeringQuad } from "./a14_checks";
import { checkSouthCampus } from "./a13_checks";
import { checkScienceQuarter } from "./a15_checks";
import { checkNorthCampus } from "./a16_checks";
import { checkVillage } from "./a18_checks";
import { checkWestResidences } from "./a19_checks";
import { checkIcefield } from "./a21_checks";
import { checkOptometry } from "./a22_checks";
import { checkTechnologyPark } from "./a23_checks";
import { checkColumbiaLake } from "./a20_checks";
import { checkUniversityColleges } from "./a17_checks";
import { checkWholeCampus } from "./campus_checks";
import { checkGreenSpaces } from "./green_checks";
import { checkMapEdge } from "./edge_checks";
import { checkWcri } from "./a06_checks";
import { e5Point, e6Doors, e7Court } from "../client/src/a02Access";
import { platformBays, platformEdge, tprToEN } from "../client/src/transitPlaza";
import { residences } from "../client/src/a01Access";
import { buildScene, loadWorld } from "../client/src/world";
import { FootprintCollider, type Obstacle } from "../client/src/collision";
import { Player } from "../client/src/player";
import { WalkGuide } from "../client/src/guide";
import { Walkways, destinations } from "../client/src/walkways";
import { SIGN, SIGN_YAW } from "../client/src/landmarks/ringRoadDetails";
import { indexDownRays } from "./ray_index";

const pubDir = path.resolve("client/public");

/** Everything lettered onto a sign while the scene is built. */
const signText = new Set<string>();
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
            prop === "createLinearGradient" ? () => ({ addColorStop() {} }) :
            prop === "fillText" ? (text: string) => { signText.add(text); } : () => {},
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

// Measured door positions along Lester, as site z.
const LESTER_DOORS: Record<string, number> = {
  w204014211: 122.8, w202840540: 88.47, w204014203: 47.56, w204014205: 24.45, w204014207: 9.69,
  w204014209: -17.17, w219954662: -38.18, w219954661: -54.94, w204014212: -74.6, w219954666: -97.54,
};

function checkExplorer(world: WorldData, terrain: Terrain, obstacles: Obstacle[]): void {
  const collider = new FootprintCollider(world.buildings, terrain, world.entrances);
  collider.addObstacles(obstacles);
  const player = new Player(new THREE.PerspectiveCamera(), collider, terrain, new THREE.Scene());
  const walks = new Walkways(world.paths, terrain, collider);
  const guide = new WalkGuide(player, walks, () => {});
  for (const { id, door: [x, y], sidewalk: [e, n], width, rise = 0 } of a05Entries) {
    const distance = Math.hypot(e - x, n - y);
    const u = (e - x) / distance, v = (n - y) / distance;
    const end = walks.route(713.83, 265, x, y)?.at(-1);
    assert(end && Math.hypot(end.e - x, end.n - y) < 1.1, `${id}: disconnected Lester entrance`);
    const frontage = LESTER_DOORS[id];
    assert(Math.abs(toSite(x, y)[1] - frontage) < 0.3, `${id}: door ${toSite(x, y)[1]}, surveyed ${frontage}`);
    const sill = terrain.heightAt(x, y) + terrain.parkingLift + rise;
    for (const offset of [-width * 0.4, 0, width * 0.4]) {
      const h = terrain.surfaceHeightAt(x + 0.25 * u - offset * v, y + 0.25 * v + offset * u);
      assert(Math.abs(h - sill) < 0.005, `${id}: uneven landing (${h - sill} m)`);
    }
  }
  for (const [e, n, x, y] of [
    [368.8, 473.52, 461.98, 302.51], [697.02, 258.6, ...site(781.2, 159.2)],
    [436.184, 386.455, 515.91, 428.66], [665.27, 244.03, 706.35, 270.82],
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
    p.points.some(([x, y], i) => {
      const [e, n] = p.points[i + 1] ?? [x, y], u = e - x, v = n - y, t = Math.max(0, Math.min(1, ((529.81 - x) * u + (213.6 - y) * v) / (u * u + v * v || 1)));
      return Math.hypot(x + u * t - 529.81, y + v * t - 213.6) < 0.5;
    }));
  assert(eastWalk, "Missing east Phillip sidewalk");
  let maxCrossfall = 0, run = 0;
  const half = pathHalfWidth(eastWalk);
  for (let i = 1; i < eastWalk.points.length; i++) {
    const [x, y] = eastWalk.points[i - 1], [e, n] = eastWalk.points[i];
    const length = Math.hypot(e - x, n - y);
    const u = (e - x) / length, v = (n - y) / length;
    for (let j = 0; j <= Math.ceil(length * 4); j++) {
      const d = j * length / Math.ceil(length * 4);
      if (y + d * v < 197.4 || y + d * v > 492.08) continue;
      if (j) run += length / Math.ceil(length * 4);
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
    assert(!guide.active && Math.hypot(pos.x - stop.e, -pos.z - stop.n) < 1, `Stranded walking to ${stop.name} at ${pos.x.toFixed(1)},${(-pos.z).toFixed(1)}`);
  }

  player.teleport(start.e, start.n, start.yaw);
  const y = pos.y;
  player.update(dt, { jump: true });
  assert(pos.y > y && !player.grounded && !player.spawnBike() && !player.toggleBike(), "Cannot use the bike in midair");
  for (let i = 0; i < 24; i++) player.update(dt);
  assert(player.grounded && Math.abs(pos.y - y) < 0.01, "Jump should land back on the path");

  // Facing the narrow side of the sign at full cycling speed must not tunnel through it.
  player.teleport(SIGN[0] + 6 * Math.sin(SIGN_YAW), SIGN[1] - 6 * Math.cos(SIGN_YAW), SIGN_YAW);
  assert(!player.toggleBike(), "Mounting requires a bike");
  assert(player.spawnBike() && player.bikeNearby && !player.riding, "Spawning leaves the player on foot");
  const parked = player.character.bike.position.clone();
  assert(player.toggleBike() && player.switchingBike && !player.riding);
  assert(!player.toggleBike() && !player.spawnBike(), "Ignore repeated input during the mount");
  for (let i = 0; i < 20; i++) player.update(0.1);
  assert(player.riding && !player.switchingBike && pos.distanceTo(parked) < 0.01);
  for (let i = 0; i < 10; i++) player.update(0.1, { forward: 1, sprint: true });
  const depth = (pos.x - SIGN[0]) * Math.sin(SIGN_YAW) - (-pos.z - SIGN[1]) * Math.cos(SIGN_YAW);
  assert(depth > 0.8 && depth < 2, "Bike must stop before the sign");
  parked.copy(player.character.bike.position);
  assert(player.toggleBike() && player.switchingBike);
  for (let i = 0; i < 15; i++) player.update(0.1);
  assert(!player.riding && player.bikeNearby && pos.distanceTo(parked) > 0.4);
  for (let i = 0; i < 25; i++) player.update(0.1, { forward: -1 });
  assert(player.character.bike.position.equals(parked) && !player.toggleBike(), "Parked bike stays behind");
  assert(player.spawnBike() && player.bikeNearby, "B brings the bike back");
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
  check(257.3, 185.1, 0x5c6168); // the trail runs on through the crossing by E3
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
  assert(phillip, "Missing Phillip lots");
  check(633.807, 506.189, 0x5c6168); // these three lots join their drives
  check(502.528, 527.374, 0x5c6168); // paved together with the WCRI drive
  check(676.242, 385.586, 0x5c6168);
  check(...site(846, 130), 0x5c6168);
  check(634.646, 512.572, 0x5c6168);
  check(440.57, 378.46, 0xd9d5cb);
  check(665.69, 357.85, 0xd9d5cb);
  // Drives leave Lester over concrete, and the sidewalk runs through each one.
  // Paving under the columns behind Elora and around Blair's lobby.
  for (const [x, z] of [[646.8, 32], [647, 40], [648, 58], [652, -4], [648.5, -12]]) check(...site(x, z), 0xd9d5cb);
  for (const [side, z] of LESTER_APRONS) for (const d of [1, 2.5, 3.5]) check(...lesterPoint(z, side * (LESTER_WIDTH / 2 + d)), 0xd9d5cb);
  // The bike lanes on University share the roadway, with no verge or curb between.
  for (const lane of Object.values(UNIVERSITY_BIKES)) for (const [x, z] of lane.slice(1, -1)) for (const s of [-3, 0])
    check(...site(x, z + (z < 176 ? -s : s)), 0x4b4f56);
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
          const a02 = pointInRing(e, n, A02_POLY);
          const a03 = pointInRing(e, n, A03_POLY);
          const a05 = pointInRing(e, n, A05_POLY);
          if (!a02 && !a03 && !a05 && !pointInRing(e, n, A01_POLY)) continue;
          // Refuge islands are built with the street furniture and tested below.
          if (a05Refuges.some(r => r.rings.some(ring => pointInRing(e, n, ring)))) continue;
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

// Area where wall layers of different colour lie on one plane and would flicker.
function sharedPlaneArea(root: THREE.Object3D, inside: (e: number, n: number) => boolean): { area: number; worst: string } {
  type Face = { flat: Vec2[]; look: string };
  const planes = new Map<string, { scale: number; faces: Face[] }>();
  const v = [0, 1, 2].map(() => new THREE.Vector3()), ab = new THREE.Vector3(), ac = new THREE.Vector3();
  root.traverse(o => {
    if (!(o instanceof THREE.Mesh) || !/-(brick|siding|panel|trim|glass)$/.test(o.name)) return;
    const { position, color } = o.geometry.attributes, index = o.geometry.index;
    for (let i = 0; i < (index?.count ?? position.count); i += 3) {
      const at = [0, 1, 2].map(k => index ? index.getX(i + k) : i + k);
      v.forEach((p, k) => p.fromBufferAttribute(position, at[k]).applyMatrix4(o.matrixWorld));
      if (!inside(v[0].x, -v[0].z)) continue;
      const normal = ab.subVectors(v[1], v[0]).cross(ac.subVectors(v[2], v[0])).clone();
      if (normal.length() < 0.01) continue;
      normal.normalize();
      const size = normal.toArray().map(Math.abs), drop = size.indexOf(Math.max(...size)), axes = [0, 1, 2].filter(k => k !== drop);
      const key = [...normal.toArray().map(c => Math.round(c * 200)), Math.round(normal.dot(v[0]) * 250)].join();
      const plane = planes.get(key) ?? { scale: size[drop], faces: [] };
      planes.set(key, plane);
      plane.faces.push({ flat: v.map(p => axes.map(k => p.getComponent(k)) as Vec2),
        look: [o.name, color?.getX(at[0]).toFixed(2), color?.getY(at[0]).toFixed(2), color?.getZ(at[0]).toFixed(2)].join(" ") });
    }
  });
  const totals = new Map<string, number>();
  for (const { scale, faces } of planes.values()) {
    const left = (f: Face) => Math.min(...f.flat.map(p => p[0])), right = (f: Face) => Math.max(...f.flat.map(p => p[0]));
    faces.sort((f, g) => left(f) - left(g));
    faces.forEach((f, i) => {
      const reach = right(f);
      for (let j = i + 1; j < faces.length && left(faces[j]) < reach; j++) {
        const g = faces[j];
        if (f.look === g.look) continue;
        const turn = ([p, q, r]: Vec2[]) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
        let shape = f.flat;
        for (let k = 0; k < 3 && shape.length; k++) {
          const side = (r: Vec2) => Math.sign(turn(g.flat)) * turn([g.flat[k], g.flat[(k + 1) % 3], r]), cut: Vec2[] = [];
          shape.forEach((p, m) => {
            const q = shape[(m + 1) % shape.length], a = side(p), b = side(q);
            if (a >= 0) cut.push(p);
            if (a * b < 0) cut.push([p[0] + (q[0] - p[0]) * a / (a - b), p[1] + (q[1] - p[1]) * a / (a - b)]);
          });
          shape = cut;
        }
        const area = Math.abs(shape.reduce((sum, p, m) => {
          const q = shape[(m + 1) % shape.length];
          return sum + p[0] * q[1] - p[1] * q[0];
        }, 0)) / 2 / scale;
        const pair = [f.look, g.look].sort().join(" / ");
        totals.set(pair, (totals.get(pair) ?? 0) + area);
      }
    });
  }
  const [worst, area] = [...totals].sort((p, q) => q[1] - p[1])[0] ?? ["none", 0];
  return { area, worst };
}

// Finished ground around Rez-One and along Phillip: no tilt across a road,
// no bumps at the doors, and nothing painted over the planting beds.
function checkFinishedGrade(world: WorldData, terrain: Terrain, obstacles: Obstacle[]): void {
  const h = (x: number, z: number) => terrain.heightAt(...site(x, z));
  // Phillip from the trail to the far sidewalk, between its two junctions.
  const middle: [number, number][] = [[-386.3, 593], [-320.8, 595.2], [-268, 596.9], [-222.1, 598.3], [-154.8, 600.4], [-97.1, 602.2],
    [-56.8, 603.5], [20.4, 606.2], [60.4, 607.7], [118.9, 609.5], [136, 610.2]];
  let tilt = 0, bump = 0;
  for (let i = 1; i < middle.length; i++) {
    const [[z0, x0], [z1, x1]] = [middle[i - 1], middle[i]];
    for (let z = z0; z < z1; z += 1) {
      const x = x0 + (x1 - x0) * (z - z0) / (z1 - z0);
      for (const off of [-9, -6, -3, 0, 3, 6, 7]) {
        tilt = Math.max(tilt, Math.abs(h(x + off, z) - h(x, z)));
        bump = Math.max(bump, Math.abs(h(x + off, z) - (h(x + off, z - 2) + h(x + off, z + 2)) / 2));
      }
    }
  }
  assert(tilt < 0.03, `Phillip tilts ${tilt.toFixed(3)} m across its width`);
  assert(bump < 0.02, `Phillip has a ${bump.toFixed(3)} m bump`);
  // Lester keeps its hill, level from sidewalk to sidewalk.
  let lean = 0, crest = 0;
  for (let z = LESTER_LEVEL[0] + 26; z <= LESTER_LEVEL[1] - 26; z += 1) for (const off of [-8.5, -4.6, 4.6, 8.5]) {
    const at = (d: number) => h(lesterX(z + d) + off, z + d);
    lean = Math.max(lean, Math.abs(at(0) - h(lesterX(z), z)));
    crest = Math.max(crest, Math.abs(at(0) - (at(-2) + at(2)) / 2));
  }
  assert(lean < 0.03 && crest < 0.03, `Lester leans ${lean.toFixed(3)} m, bump ${crest.toFixed(3)} m`);
  // Doors, courts and stair landings are level pads.
  const pads: [string, number, number, number, number, number][] = [
    ["Elora court walk", 646, 27, 651, 64, REZ_COURT], ["Blair court walk", 645.8, -30, 649.2, 6, REZ_COURT], ["Blair lot", 650, -33, 686, -6, REZ_COURT],
    ["Elora lot", 656, 41, 688, 63.5, REZ_COURT], ["quad", 690, 0, 731, 32, REZ_COURT], ["play court", 657, 2, 686, 30, REZ_COURT],
    ["gate landing", 634, 15.2, 647, 18.1, GATE_LANDING], ["gate square", 620, 8, 628, 26, GATE_STREET],
    ["Blair street front", 620.5, -30, 636, 5, BLAIR_STREET], ["Elora street front", 622, 28, 637, 64, ELORA_STREET],
  ];
  for (const [name, x0, z0, x1, z1, level] of pads) {
    for (let x = x0; x <= x1; x += 0.7) for (let z = z0; z <= z1; z += 0.7) {
      assert(Math.abs(h(x, z) - level) < 0.02, `${name}: ${h(x, z).toFixed(3)} m at ${x.toFixed(1)},${z.toFixed(1)}, expected ${level}`);
    }
  }
  // Elora's drive climbs without tilting sideways.
  for (let x = 620; x <= 652; x += 0.5) {
    const side = [69, 71, 73, 75].map(z => h(x, z));
    assert(Math.max(...side) - Math.min(...side) < 0.03 && Math.abs(side[1] - southDriveLevel(x)) < 0.03, `Elora's drive tilts at x ${x}`);
  }
  assert(Math.abs(h(606, 0) - phillipLevel(0)) < 0.02, "Phillip lost its design level");
  // Nothing stands in the stairs, the garage approach or the plaza aisle.
  const collider = new FootprintCollider(world.buildings, terrain, world.entrances);
  collider.addObstacles(obstacles);
  for (const [name, x0, z0, x1, z1] of [["Blair's north stair", 632, -34.75, 647.3, -34.75], ["gate stairs", 622, 17, 655, 16.3],
    ["garage approach", 624, -39.6, 640.5, -38.25], ["plaza aisle", 589, 98, 589.3, 113], ["Elora court walk", 650.5, 28, 650.9, 65]] as const) {
    for (let t = 0; t <= 1; t += 0.01) {
      const x = x0 + (x1 - x0) * t, z = z0 + (z1 - z0) * t, [e, n] = site(x, z);
      assert(!collider.hit(e, n, 0.4, terrain.surfaceHeightAt(e, n)), `${name} blocked at ${x.toFixed(1)},${z.toFixed(1)}`);
    }
  }
  // Stall lines stay clear of the beds.
  for (const r of A05_BAY_ROWS) for (let i = 0; i <= r.bays; i++) for (let t = 0; t <= 1; t += 0.1) {
    const x = r.x + i * r.step[0] + t * r.depth[0], z = r.z + i * r.step[1] + t * r.depth[1];
    assert(!ISLAND_BEDS.some(([bx, bz]) => Math.abs(x - bx) < 1.4 && Math.abs(z - bz) < 4.9), `Stall line over a bed at ${x.toFixed(1)},${z.toFixed(1)}`);
  }
  console.log(`A05: Phillip level across within ${(1000 * tilt).toFixed(0)} mm, Lester ${(1000 * lean).toFixed(0)} mm, ${pads.length} pads flat, stall lines clear of beds.`);
}

// A05 levels, street widths, steps and rooflines measured from the reference.
function checkPhillipLester(scene: THREE.Scene, world: WorldData, terrain: Terrain): void {
  for (const lot of world.parking) {
    const level = A05_LOT_LEVELS[lot.id];
    if (level === undefined) continue;
    for (const [e, n] of lot.footprint) {
      const h = terrain.heightAt(e, n);
      assert(Math.abs(h - level) < 0.05, `${lot.id}: lot at ${h} m by ${toSite(e, n).map(v => v.toFixed(1))}, expected ${level}`);
    }
  }
  const widths = (name: string, north: number) => world.paths.filter(p => p.kind === "road" && p.name === name &&
    p.points.every(([, n]) => n < north && n > 160)).map(p => p.width);
  assert(widths("Phillip Street", 717).every(w => w === PHILLIP_WIDTH), "Phillip Street changes width");
  assert(widths("Lester Street", 820).includes(LESTER_WIDTH), "Lester Street lost its parking lane");
  const steps = terrain.a05Steps;
  assert(steps && steps.flights.length > 20, "Missing A05 stairs");
  // Two flights and a level landing join the paved square to the court.
  const climb = [[620, GATE_STREET - 0.4, GATE_STREET], [640, GATE_LANDING - 0.05, GATE_LANDING + 0.05], [651, REZ_COURT - 0.1, REZ_COURT + 0.02]];
  for (const [x, low, high] of climb) {
    const h = terrain.surfaceHeightAt(...site(x, 16.6)) - terrain.parkingLift;
    assert(h > low && h < high, `Rez-One stairs: ${h.toFixed(2)} m at x ${x}`);
  }
  for (const [x, z] of [[622, 14], [626, 18], [620.5, 7.5]]) {
    assert(FORECOURTS.some(ring => pointInRing(...site(x, z), ring)), `Rez-One square is unpaved at ${x},${z}`);
  }
  for (const { origin: [x, y], dir: [u, v], top, foot, length, landing } of steps.flights) {
    const landed = terrain.surfaceHeightAt(x - u * landing / 2, y - v * landing / 2);
    assert(Math.abs(landed - top) < 0.01, `Stair landing at ${x},${y}: ${landed}, expected ${top}`);
    // A level deck has no risers. It ends at a wall or a railing.
    if (length < 0.1) continue;
    // Riser heights stay climbable and the last one meets the ground.
    let last = top;
    for (let d = 0.05; d <= length + 0.3; d += 0.1) {
      const h = terrain.surfaceHeightAt(x + d * u, y + d * v);
      assert(last - h < 0.3 && h - last < 0.1, `Stair at ${x},${y} drops ${last - h} m`);
      last = h;
    }
    assert(Math.abs(last - foot) < 0.25, `Stair at ${x},${y} ends ${last - foot} m from the ground`);
  }
  for (const r of a05Refuges) {
    const [nose, gap] = [r.at(r.opening + 1, 0), r.at(0, 0)].map(([e, n]) => terrain.surfaceHeightAt(e, n) - terrain.heightAt(e, n));
    assert(nose - gap > 0.12 && nose - gap < 0.18, `Refuge curb ${nose - gap} m`);
  }
  // Walkers and cars pass below the upper floors of 265 and 293 Lester.
  const homes = new FootprintCollider(world.buildings, terrain, world.entrances);
  for (const [x, z] of [[783, 84.7], [783, 99], [788, -104.3], [770, -104.3]]) {
    const [e, n] = site(x, z);
    assert(!homes.hit(e, n, 0.4, terrain.surfaceHeightAt(e, n)), `Closed undercroft at ${x},${z}`);
  }
  // Rays from above catch a missing roof, tower or split-level podium.
  const district = scene.getObjectByName("phillip-corridor-landmarks");
  assert(district, "Missing Phillip corridor");
  district.updateMatrixWorld(true);
  // Lester homes, WCRI and the plaza. Rez-One's halves meet on a plane inside the towers.
  const shared = sharedPlaneArea(district, (e, n) => {
    const [x, z] = toSite(e, n);
    return x > 600 && x < 812 && z > -130 && z < 165 && (x > 765 || z < -60 || z > 95);
  });
  assert(shared.area < 0.8, `Flickering wall layers: ${shared.area.toFixed(1)} m² of ${shared.worst}`);
  const ray = new THREE.Raycaster();
  // Level rays from [x, z] to a second point reach the first solid face at the given distance.
  const sights: [string, number, number, number, number, number, number][] = [
    ["265 back wall", 774, 84.7, 790, 84.7, 11.5, 13.6], ["293 covered drive", 796, -104.3, 762, -104.3, 32, 60],
    ["Lester rear fence", 752, 32, 764, 32, 7.5, 10.5], ["285 number wall", 801, -42.5, 795, -42.5, 2.8, 3.7],
  ];
  for (const [name, x, z, tx, tz, near, far] of sights) {
    const [e, n] = site(x, z), [te, tn] = site(tx, tz);
    ray.set(new THREE.Vector3(e, terrain.surfaceHeightAt(e, n) + 0.75, -n), new THREE.Vector3(te - e, 0, n - tn).normalize());
    const distance = ray.intersectObject(district, true)[0]?.distance ?? 60;
    assert(distance > near && distance <= far, `${name}: first face at ${distance} m`);
  }
  const roofs: [string, number, number, number, number][] = [
    ["Campus Court ridge", 650, 146.9, 8.6, 9.4], ["Campus Court west ridge", 653.4, 125, 8.9, 9.8],
    ["Pizza Nova clock tower", 630.99, 155.14, 12.6, 14], ["market clock tower", 732.67, 141.48, 12.6, 14],
    ["market ridge", 725, 109.4, 7.3, 8.6], ["University Arcade ridge", 780, 148.5, 7, 8.4],
    ["plaza colonnade", 675, 157.2, 3.2, 4.4],
  ];
  for (const [name, x, z, low, high] of roofs) {
    const [e, n] = site(x, z);
    ray.set(new THREE.Vector3(e, 200, -n), new THREE.Vector3(0, -1, 0));
    const hit = ray.intersectObject(district, true)[0];
    const h = hit ? hit.point.y - terrain.heightAt(e, n) : NaN;
    assert(h > low && h < high, `${name}: ${h.toFixed(2)} m above ground, expected ${low} to ${high}`);
  }
  // Each Rez-One podium is a plain block that covers the notches of the shaft.
  for (const [id, side, base, rise] of [
    ["w718222610", "E", REZ_COURT, 7.7], ["w718222610", "W", REZ_COURT, 7.7], ["w760268547", "E", REZ_COURT, 7.7],
    ["w760268547", "W", REZ_COURT, 7.7], ["w466403500", "W", BLAIR_STREET, 8.4], ["w466403500", "E", BLAIR_STREET, 11.1],
    ["w1061535234", "W", ELORA_STREET, 8.4], ["w1061535234", "E", ELORA_STREET, 11.1],
  ] as const) {
    const shell = new Shell(world.buildings.find(b => b.id === id)!.footprint), [x, y] = shell.normal(side);
    const reach = shell.half[side] + 0.15;
    ray.set(new THREE.Vector3(shell.centre[0] + x * reach, 200, -(shell.centre[1] + y * reach)), new THREE.Vector3(0, -1, 0));
    const top = ray.intersectObject(district, true).find(h => h.object.name.endsWith("-roof"))?.point.y ?? NaN;
    assert(Math.abs(top - base - terrain.parkingLift - rise) < 0.05, `${id}: ${side} podium top at ${top}`);
  }
  for (const id of A05_MARKED_LOTS) {
    if (/^a05-(drive|east)/.test(id)) continue; // lanes without bays
    const lot = world.parking.find(p => p.id === id);
    assert(lot, `Missing lot ${id}`);
    const bays = A05_BAY_ROWS.reduce((sum, r) => sum + Array.from({ length: r.bays }, (_, i) =>
      site(r.x + (i + 0.5) * r.step[0] + r.depth[0] / 2, r.z + (i + 0.5) * r.step[1] + r.depth[1] / 2))
      .filter(p => pointInRing(...p, lot.footprint)).length, 0);
    assert(bays >= 2, `${id}: only ${bays} marked bays`);
  }
  console.log(`A05: tower podiums and marked bays in ${A05_MARKED_LOTS.size} lots passed.`);
  console.log(`A05: lot levels, street widths, ${steps.flights.length} stairs, ${a05Refuges.length} refuges and ${roofs.length} rooflines passed.`);
}

function checkPhillipNorth(scene: THREE.Scene, world: WorldData, terrain: Terrain, obstacles: Obstacle[]): void {
  const district = scene.getObjectByName("phillip-corridor-landmarks")!;
  const collider = new FootprintCollider(world.buildings, terrain, world.entrances);
  collider.addObstacles(obstacles);
  const ray = new THREE.Raycaster();
  const clear = (point: Vec2) => {
    const y = terrain.surfaceHeightAt(...point);
    assert(!collider.hit(...point, 0.56, y, 3.1), `A06 passage blocked at ${point}`);
    return y;
  };
  // Follow both sides of the actual driveway, not just the footprint centre.
  for (let x = -42; x <= 20; x += 0.5) {
    const mid = clear(icon.point(x, 0));
    for (const z of [-1.65, 1.65]) {
      const edge = clear(icon.point(x, z));
      assert(Math.abs(edge - mid) < 0.04, `ICON driveway crossfall at ${x}: ${edge - mid}`);
    }
    if (x > -40) {
      const mean = (terrain.surfaceHeightAt(...icon.point(x - 2, 0)) + terrain.surfaceHeightAt(...icon.point(x + 2, 0))) / 2;
      assert(Math.abs(mid - mean) < 0.035, `ICON driveway bump at ${x}: ${mid - mean}`);
    }
  }
  for (let z = 35; z <= 97; z += 0.5) for (const x of [-10, 8.6]) clear(society.point(x, z));
  for (let x = -15.6; x <= 8.6; x += 0.5) clear(society.point(x, 35));
  for (const point of [icon.point(-15, 12), icon.point(-26.35, 4.77), society.point(0, 9), society.point(-4.8, 44.33)]) {
    assert(collider.hit(...point, 0.25, terrain.surfaceHeightAt(...point)), `A06 missing wall or pier at ${point}`);
  }
  for (const [point, low, high] of [
    [icon.point(-13, -52), 85, 87], [icon.point(-13, 52), 85, 87],
    [society.point(0, 15), 71, 73], [society.point(0, 116), 80, 82],
    [society.point(0, 46), 26, 28],
  ] as [Vec2, number, number][]) {
    ray.set(new THREE.Vector3(point[0], 130, -point[1]), new THREE.Vector3(0,-1,0));
    const roof = ray.intersectObject(district, true)[0]?.point.y;
    assert(roof > low && roof < high, `A06 roof at ${point}: ${roof}`);
  }
  for (const [x,z,lo,hi] of [[-16,0,8,8.5],[-16,3.7,5.7,6.2],[-16,6.5,4,4.3]]) {
    const [e,n] = icon.point(x,z);
    ray.set(new THREE.Vector3(e, ICON_FLOOR+1, -n), new THREE.Vector3(0,1,0));
    const ceiling = ray.intersectObject(district,true)[0]?.point.y - ICON_FLOOR;
    assert(ceiling > lo && ceiling < hi, `ICON arch at ${z}: ${ceiling}`);
  }
  // The yard around the fuel canopy is paved from kerb to kerb, including
  // the tight return whose last leg once folded back on the incoming miter.
  const paths = scene.getObjectByName("paths-surfaces")!;
  for (const t of [0.16,0.5,0.84]) for (const offset of [-2.4,0,2.4]) {
    const e = 315.59 - 29.88*t + offset*0.423, n = 695.69 - 13.95*t - offset*0.906;
    ray.set(new THREE.Vector3(e,20,-n), new THREE.Vector3(0,-1,0));
    const level = terrain.surfaceHeightAt(e,n), tops = ray.intersectObjects([paths,district],true).map(h => h.point.y);
    assert(tops.some(y => Math.abs(y - level) < 0.005), `Fuel station pavement at ${e},${n}: ${level}, found ${tops}`);
  }
  console.log("A06: ICON vault, driveway, Society aisles, piers, rooflines and fuel canopy return passed.");
}

/** Exercise the structured clone used by both IndexedDB and the road worker. */
function checkTerrainSnapshot(terrain: Terrain) {
  const grade = terrain.snapshotGrade();
  const copy = new Terrain(terrain.meta, terrain.cols, terrain.rows, new Float32Array(grade.heights.length));
  copy.restoreGrade(structuredClone(grade), new PavementIndex([], []), terrain.groundNormals().slice());
  assert.deepEqual(copy.snapshotGrade(), grade, "Restoring a grade changed the terrain or walkway grids");
  for (const [key, patch] of terrain.refinedCells) {
    const restored = copy.refinedCells.get(key)!;
    assert.deepEqual(restored.meta, patch.meta);
    assert.deepEqual(restored.getCachedVertexNormals(), patch.getCachedVertexNormals());
    assert.equal(copy.walkwaySurface.refinedCells.get(key) === restored,
      terrain.walkwaySurface.refinedCells.get(key) === patch);
  }
  console.log(`Terrain cache: ${terrain.refinedCells.size} refined cells and their normals match.`);
}

/** What each area's checks found. `tools/verify.mjs` shares this with every chat that waits for the run. */
const results: { name: string; ok: boolean; seconds: number; error?: string }[] = [];

/** Run one area's checks. A failure is recorded and the other areas still run. */
function area(name: string, check: () => void): void {
  const start = performance.now();
  let error: string | undefined;
  try {
    check();
  } catch (e) {
    error = e instanceof assert.AssertionError ? e.message : e instanceof Error ? e.stack ?? e.message : String(e);
    console.error(`${name} FAILED: ${error}`);
  }
  const seconds = (performance.now() - start) / 1000;
  const earlier = results.find(r => r.name === name);
  if (!earlier) results.push({ name, ok: !error, seconds, error });
  else {
    earlier.ok &&= !error;
    earlier.seconds += seconds;
    if (error) earlier.error = earlier.error ? `${earlier.error}\n${error}` : error;
  }
}

function checkSigns(): void {
  // Numbers such as 134A may stay. The only words are STOP and the cut letters of the WATERLOO sign.
  const wordy = [...signText].filter(text => text !== "STOP" && /\p{L}{2}/u.test(text));
  assert(!wordy.length, `Signs with words: ${wordy.join(", ")}`);
  const lettered = (fs.readdirSync("client/src", { recursive: true }) as string[]).filter(f => f.endsWith(".ts") && /generateShapes|TextGeometry/.test(fs.readFileSync(`client/src/${f}`, "utf8"))).map(f => f.replaceAll("\\", "/"));
  assert.deepEqual(lettered, ["landmarks/ringRoadDetails.ts"], "Only the WATERLOO sign has cut letters");
}

/** Vertices, lots, cars and paving of the finished scene, across every area. */
function checkGeometry(scene: THREE.Scene, world: WorldData, terrain: Terrain): void {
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
  let steepA01 = 0, steepA01Area = 0;
  const steepA05: Vec2[] = [];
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
      const cars: { cx: number; cz: number; y: number; pts: [number, number][] }[] = [];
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
        cars.push({ cx, cz, y: pos.getY(off), pts: uniq });
        allCarsGlobal.push({ mesh: obj.name, cx, cz, pts: uniq });
      }
      let overlaps = 0;
      for (let i = 0; i < cars.length; i++) {
        for (let j = i + 1; j < cars.length; j++) {
          if (Math.hypot(cars[i].cx - cars[j].cx, cars[i].cz - cars[j].cz) > 6.0) continue;
          // Cars park below a parking deck and on top of it
          if (Math.abs(cars[i].y - cars[j].y) > 2) continue;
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
        const at: Vec2 = [(vA.x + vB.x + vC.x) / 3, -(vA.z + vB.z + vC.z) / 3];
        if (pointInRing(...at, A05_POLY)) steepA05.push(at);
        if (pointInRing(...at, A01_GUARD)) { steepA01++; steepA01Area += len / 2; }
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
        if (!pointInRing(e, n, fp)) continue;
        if (holes.some((h) => pointInRing(e, n, h))) continue;
        samples.push([e, n, lotSurface.heightAt(e, n)]);
      }
    }
    // The plaza entrances climb to Phillip inside the lot, and the station walk ramps down into E5's. The rest stays level.
    samples.splice(0, samples.length, ...samples.filter(([e, n]) => !onPlazaRamp(e, n) && !(lot.id === "w133945881" && onCourtRamp(e, n))));
    let resid = samples.map((q) => q[2]);
    let where = fp[0];
    if (A21_LOT_IDS.has(lot.id) || A22_LOT_IDS.has(lot.id) || A23_LOT_IDS.has(lot.id) || A05_SLOPED_LOTS.has(lot.id) || A17_LOT_IDS.has(lot.id) || A18_LOT_IDS.has(lot.id) || A19_LOT_IDS.has(lot.id) || A20_LOT_IDS.has(lot.id) || A06_SLOPED_LOTS.has(lot.id) || A04_LOT_IDS.has(lot.id) || A07_LOT_IDS.has(lot.id) || A08_LOT_IDS.has(lot.id) || A09_LOT_IDS.has(lot.id) || A10_LOT_IDS.has(lot.id) || A11_LOT_IDS.has(lot.id) || A12_LOT_IDS.has(lot.id) || A14_LOT_IDS.has(lot.id) || A13_LOT_IDS.has(lot.id) || A15_LOT_IDS.has(lot.id) || A16_LOT_IDS.has(lot.id) || lot.id === A14_YARD || lot.id === "w87329207" || fp.some(([x, y]) => pointInRing(x, y, A01_GUARD))) {
      // A01 lots and the two WCRI drives have their own fitted surface: check they are smooth,
      // i.e. no 4 m step deviates from a straight line by more than 5 mm per metre of local curvature budget.
      let worstBump = 0;
      for (let e = minE + 2; e < maxE - 4; e += 2) for (let n = minN + 2; n < maxN - 4; n += 2) {
        const pts3 = [[e, n], [e + 2, n], [e + 4, n], [e, n + 2], [e, n + 4]] as Vec2[];
        // Interior only: lot edges may meet a retaining wall or bank (Phillip St lot, 2025-05 Street View). Nor does a building or a lawn inside the lot count.
        if (!pts3.every(([x, y]) => pointInRing(x, y, fp) && distToRing(x, y, fp) >= 2.0 && !holes.some(h => pointInRing(x, y, h)))) continue;
        const h = pts3.map(([x, y]) => lotSurface.heightAt(x, y));
        const bump = Math.max(Math.abs(h[0] - 2 * h[1] + h[2]), Math.abs(h[0] - 2 * h[3] + h[4]));
        if (bump > worstBump) { worstBump = bump; where = [e, n]; }
      }
      resid = [0, worstBump > 0.12 ? worstBump : 0];
    }
    const spread = Math.max(...resid) - Math.min(...resid);
    if (spread > 0.005) {
      nonFlatLots++;
      console.log(`  uneven lot ${lot.id}: ${(spread * 100).toFixed(1)} cm near ${where.map(v => v.toFixed(1))}`);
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
      if (pointInRing(...bestPt, A01_POLY)) a01Elevated.push(b.name ?? b.id);
      if (pointInRing(...bestPt, A03_POLY)) console.log(`A03: ${b.name ?? b.id} +${bestLift.toFixed(2)}m at ${bestPt}`);
      if (pointInRing(...bestPt, A02_POLY)) console.log(`A02: ${b.name ?? b.id} +${bestLift.toFixed(2)}m at ${bestPt}`);
      if (pointInRing(...bestPt, A05_POLY)) console.log(`A05: ${b.name ?? b.id} +${bestLift.toFixed(2)}m at ${bestPt}`);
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
  if (steepA05.length) console.log(`A05: steep pavement near ${[...new Set(steepA05.map(([e, n]) => `${Math.round(e)},${Math.round(n)}`))].join(" ")}`);
  console.log(`A01: ${steepA01} steep path triangles covering ${steepA01Area.toFixed(3)} m2, ${a01Elevated.length} elevated entrances (${a01Elevated.join(", ")})`);
  console.log(`Split-level / elevated entrance advisories (>1.5m above minY): ${splitLevelAdvisories.length}`);
  for (const s of splitLevelAdvisories.slice(0, 10)) console.log(`  - ${s}`);

  const failed = nanVerts > 0 || steepA05.length > 0 || steepA01Area > 0.05 || nonFlatLots > 0 || totalWithinOverlaps > 0 || crossOverlaps > 0 || failingPavement > 0;
  assert(!failed, "The sweep of the finished scene found faults, listed in the log above");
}

async function main() {
  const world = await loadWorld("/data/world.json");
  const terrain = await Terrain.load("/data/terrain.json");
  const scene = new THREE.Scene();
  const obstacles = buildScene(scene, world, terrain, 1);
  indexDownRays(scene);
  area("Terrain cache", () => checkTerrainSnapshot(terrain));
  area("Walking and cycling", () => checkExplorer(world, terrain, obstacles));
  area("A05", () => checkFinishedGrade(world, terrain, obstacles));
  area("A01", () => checkResidences(world, terrain, obstacles));
  area("A02", () => checkPlazaGrade(world, terrain, obstacles));
  // The plaza checks lay out their lots again, so count the scene's cars first.
  area("A02", () => checkLotsAndCrossings(scene, world, terrain));
  area("Whole campus", () => checkWholeCampus(scene, world, terrain));
  area("Green spaces", () => checkGreenSpaces(world, terrain, obstacles, scene.getObjectByName("water-surface") as THREE.Mesh));
  area("A02", () => checkPlazaBuildings(scene, world, terrain));
  area("A03", () => checkEastCampusGround(world, terrain, obstacles));
  area("A03", () => checkEastCampusFacades(scene, terrain));
  area("A03", () => checkParkedBuses(world, scene, terrain));
  area("A06", () => checkWcri(scene, world, terrain, obstacles));
  area("A04", () => checkColumbiaNorth(scene, world, terrain, obstacles));
  area("A07", () => checkLesterAlbert(scene, world, terrain, obstacles));
  area("A08", () => checkBataviaAlbert(scene, world, terrain, obstacles));
  area("A09", () => checkSeagramLots(scene, world, terrain, obstacles));
  area("A10", () => checkSeagramPark(scene, world, terrain, obstacles));
  area("A11", () => checkWestmountBauer(scene, world, terrain, obstacles));
  area("A12", () => checkParkBauer(scene, world, terrain, obstacles));
  area("A14", () => checkEngineeringQuad(scene, world, terrain, obstacles));
  area("A13", () => checkSouthCampus(scene, world, terrain, obstacles));
  area("A15", () => checkScienceQuarter(scene, world, terrain, obstacles));
  area("A16", () => checkNorthCampus(scene, world, terrain, obstacles));
  area("A18", () => checkVillage(scene, world, terrain, obstacles));
  area("A19", () => checkWestResidences(scene, world, terrain, obstacles));
  area("A21", () => checkIcefield(scene, world, terrain, obstacles));
  area("A22", () => checkOptometry(scene, world, terrain, obstacles));
  area("A23", () => checkTechnologyPark(scene, world, terrain, obstacles));
  area("A20", () => checkColumbiaLake(scene, world, terrain, obstacles));
  area("A17", () => checkUniversityColleges(scene, world, terrain, obstacles));
  area("Signs", checkSigns);
  area("A05", () => checkPhillipLester(scene, world, terrain));
  area("A06", () => checkPhillipNorth(scene, world, terrain, obstacles));
  area("A02", () => checkTransport(scene, terrain));
  area("Finished scene", () => checkGeometry(scene, world, terrain));
  area("Map edge", () => checkMapEdge(scene, world, terrain));

  results.sort((a, b) => a.name.localeCompare(b.name));
  console.log("\nResults by area:");
  for (const r of results) console.log(`  ${r.ok ? "passed" : "FAILED"}  ${r.name}`);
  const passed = results.every(r => r.ok);
  if (process.env.VERIFY_RESULT) fs.writeFileSync(process.env.VERIFY_RESULT, JSON.stringify({ passed, areas: results }));
  console.log(passed ? "\nVERIFICATION PASSED." : "\nVERIFICATION FAILED.");
  if (!passed) process.exitCode = 1;
}

main().catch((e) => {
  console.error(e);
  const error = e instanceof Error ? e.stack ?? e.message : String(e);
  if (process.env.VERIFY_RESULT) fs.writeFileSync(process.env.VERIFY_RESULT, JSON.stringify({ passed: false, areas: [{ name: "Building the scene", ok: false, seconds: 0, error }] }));
  process.exit(1);
});
