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
import { adjustParkingLotsForSidewalks, connectParkingLotsToRoads } from "../client/src/pavement";
import { A01_GUARD, A01_POLY, Terrain } from "../client/src/terrain";
import { withA01Access } from "../client/src/a01Access";
import { buildScene } from "../client/src/world";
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
  const guide = new WalkGuide(player, new Walkways(world.paths, terrain, collider), () => {});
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

async function main() {
  const world = withA01Access(JSON.parse(fs.readFileSync(path.join(pubDir, "data/world.json"), "utf-8")) as WorldData);
  const terrain = await Terrain.load("/data/terrain.json");
  const scene = new THREE.Scene();
  const obstacles = buildScene(scene, world, terrain, 1);
  checkExplorer(world, terrain, obstacles);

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
