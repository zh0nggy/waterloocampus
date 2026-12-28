import { inA13 } from "../a13Site";
import { inA14 } from "../a14Site";
import { inA15 } from "../a15Site";
import { inA16 } from "../a16Site";
import * as THREE from "three";
import type { Building, Vec2, WorldData } from "@wc/shared";
import { MASK_ALL_PATHS, MASK_WALKWAY, type PavementIndex } from "../pavement";
import type { Terrain } from "../terrain";
import type { Obstacle } from "../collision";
import { distSqToRing, orientedRectRing, pointInRing, ringTerrainRange, type EastBuckets } from "./eastShared";
import { isInRingRoadCore } from "./ringRoadCoreShared";
import { DetailFrame, EGG, EGG_YAW, SIGN, SIGN_SIZE, SIGN_YAW } from "./ringRoadDetails";
import nodes from "./ringRoadNodes.json";

// Optional tags may be completely absent in a new extract.
interface Site {
  id: number;
  e: number;
  n: number;
  kind: string;
  seats?: number;
  colour?: string;
  back?: boolean;
  direction?: number;
  capacity?: number;
}
const sites: readonly Site[] = nodes;
type Disc = [east: number, north: number, radius: number];

const steel = new THREE.Color(0x393e42);
const cedar = new THREE.Color(0xb37645);
const aluminium = new THREE.Color(0xa7b2b6);

export function bench(f: DetailFrame, item: Pick<Site, "colour" | "back">, width: number): void {
  const slats = new THREE.Color(
    item.colour === "red" ? 0xb33f34 : item.colour === "maroon" ? 0x873b37 :
    item.colour === "grey" ? 0x989795 : 0xac7047,
  );
  for (const side of [-1, 1]) {
    const x = side * width * 0.35;
    f.box(x, 0.10, 0, 0.085, 0.57, 0.29, steel);
    f.box(x, 0.39, 0, 0.075, 0.065, 0.5, steel);
    if (item.back) f.box(x, 0.63, -0.235, 0.06, 0.51, 0.06, steel);
  }
  for (let i = 0; i < 4; i++) f.box(0, 0.45, i * 0.125 - 0.1875, width, 0.062, 0.112, slats);
  if (item.back) {
    for (let i = 0; i < 3; i++) f.box(0, 0.637 + i * 0.11, -0.18, width, 0.096, 0.054, slats);
  }
}

export function picnicTable(f: DetailFrame, wood = cedar): void {
  for (let i = -2; i <= 2; i++) f.box(0, 0.75, i * 0.15, 1.84, 0.065, 0.14, wood);
  for (const side of [-1, 1]) {
    const x = side * 0.62;
    f.box(x, 0.39, 0, 0.09, 0.095, 1.68, steel);
    f.box(x, 0.68, 0, 0.09, 0.085, 0.68, steel);
    for (const d of [-1, 1]) {
      rod(f, [x, -0.15, d * 0.68], [x, 0.69, d * 0.21], 0.053, steel);
    }
    for (const z of [0.64, 0.79]) f.box(0, 0.46, side * z, 1.84, 0.06, 0.14, wood);
  }
}

export function bin(f: DetailFrame): void {
  f.box(0, 0.28, 0, 0.52, 0.9, 0.52, steel);
  f.box(0, 0.74, 0, 0.55, 0.044, 0.55, new THREE.Color(0xe5b139));
  f.box(0, 0.85, 0, 0.41, 0.19, 0.39, new THREE.Color(0x151719));
  f.box(0, 0.96, 0, 0.56, 0.065, 0.56, steel);
}

function rod(f: DetailFrame, from: THREE.Vector3Tuple, to: THREE.Vector3Tuple, radius: number, colour: THREE.Color): void {
  const start = new THREE.Vector3(...from);
  const axis = new THREE.Vector3(...to).sub(start);
  const bar = new THREE.CylinderGeometry(radius, radius, axis.length(), 5);
  const centre = start.addScaledVector(axis, 0.5);
  bar.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), axis.normalize()));
  f.geometry(bar.translate(centre.x, centre.y, centre.z), colour);
}

function bicycle(f: DetailFrame, x: number, paint: THREE.Color): void {
  const tyre = new THREE.Color(0x1e2026);
  for (const z of [-0.52, 0.52]) {
    const wheel = new THREE.TorusGeometry(0.316, 0.026, 5, 20).rotateY(Math.PI / 2).translate(x, 0.34, z);
    f.geometry(wheel, tyre);
    for (let j = 0; j < 4; j++) {
      const dy = Math.cos(j * Math.PI / 4) * 0.31, dz = Math.sin(j * Math.PI / 4) * 0.31;
      rod(f, [x, 0.34 - dy, z - dz], [x, 0.34 + dy, z + dz], 0.006, aluminium);
    }
  }
  const rear: THREE.Vector3Tuple = [x, 0.34, -0.52], crank: THREE.Vector3Tuple = [x, 0.32, -0.09];
  const seat: THREE.Vector3Tuple = [x, 0.79, -0.2], head: THREE.Vector3Tuple = [x, 0.81, 0.37];
  rod(f, rear, crank, 0.018, paint);
  rod(f, rear, seat, 0.018, paint);
  rod(f, seat, crank, 0.022, paint);
  rod(f, seat, head, 0.022, paint);
  rod(f, crank, head, 0.026, paint);
  rod(f, [x, 0.34, 0.52], head, 0.022, paint);
  rod(f, seat, [x, 0.92, -0.23], 0.018, aluminium);
  f.box(x, 0.93, -0.23, 0.14, 0.055, 0.225, tyre);
  rod(f, head, [x, 0.98, 0.34], 0.018, aluminium);
  f.box(x, 0.99, 0.34, 0.49, 0.034, 0.04, steel);
}

export function bikeRack(f: DetailFrame, count: number, id: number, depth: number): void {
  f.box(0, -depth / 2, 0, count * 0.8, depth, 1.86, new THREE.Color(0xcac4b8));
  for (let i = 0; i < count; i++) {
    const x = (i - (count - 1) / 2) * 0.8;
    const hoop = new THREE.CatmullRomCurve3([
      new THREE.Vector3(x, 0, -0.38), new THREE.Vector3(x, 0.72, -0.38),
      new THREE.Vector3(x, 0.83, -0.27), new THREE.Vector3(x, 0.83, 0.27),
      new THREE.Vector3(x, 0.72, 0.38), new THREE.Vector3(x, 0, 0.38),
    ]);
    f.geometry(new THREE.TubeGeometry(hoop, 18, 0.025, 6, false), aluminium);
    // Deterministic scene dressing; OSM capacity is not a live occupancy count.
    if ((i + id) % 2 === 0) {
      const paints = [0xdaa525, 0x3e8b98, 0xad3a27, 0x50739b, 0xd6d4cd];
      bicycle(f, x + 0.13, new THREE.Color(paints[(id + i) % paints.length]));
    }
  }
}

/** Use the mapped centres, dropping obstructed sites instead of relocating them across paths. */
export function buildCoreFurniture(
  world: WorldData,
  buildings: Building[],
  pavement: PavementIndex,
  terrain: Terrain,
  buckets: EastBuckets,
  trunks: Vec2[],
  obstacles: Obstacle[] = [],
): Disc[] {
  const block = (e: number, n: number, w: number, d: number, yaw: number, height: number) => {
    obstacles.push({ footprint: orientedRectRing(e, n, w, d, yaw), maxY: terrain.heightAt(e, n) + height });
  };
  block(...SIGN, SIGN_SIZE[0], SIGN_SIZE[1], SIGN_YAW, 2.35);
  block(...EGG, 3.5, 3.04, EGG_YAW, 2.6);
  for (const [e, n] of trunks) block(e, n, 0.35, 0.35, 0, 3);
  const occupied: Disc[] = [[...SIGN, 4.7], [...EGG, 2.36], [-165.6, 242.5, 16.5]];
  for (const [e, n] of trunks) occupied.push([e, n, 0.55]);
  for (const { pos } of world.entrances ?? []) occupied.push([...pos, 1.7]);
  const footprints = [...buildings, ...(world.water ?? [])].map(b => b.footprint);
  const clear = (e: number, n: number, r: number) => {
    if (pavement.inPathMask(e, n, MASK_ALL_PATHS, r + 0.3) || pavement.nearestParkingEdge(e, n, r + 0.3)) return false;
    if (occupied.some(([x, y, s]) => (x - e) ** 2 + (y - n) ** 2 < (r + s) ** 2)) return false;
    return !footprints.some(ring => pointInRing(e, n, ring) || distSqToRing(e, n, ring) < (r + 0.4) ** 2);
  };

  const clearGrass: Disc[] = [[...SIGN, 4.7]];
  for (const item of sites) {
    const { e, n, kind } = item;
    // The south campus (A13), the Engineering quad (A14), the quarter west of it (A15) and the north campus (A16) have their own seats, racks and bins
    if (!isInRingRoadCore(e, n) || inA13(e, n) || inA14(e, n) || inA15(e, n) || inA16(e, n)) continue;
    const path = pavement.nearestPathMask(e, n, MASK_WALKWAY, 20);
    // Compass headings are clockwise from north; local +Z faces south at yaw 0.
    const yaw = item.direction != null ? Math.PI - item.direction * Math.PI / 180 :
      path ? Math.atan2(path.cx - e, n - path.cy) : 0;

    // One representative row of at most four stands. Shorten only if the full row won't fit.
    const stands = Math.min(4, Math.max(1, Math.ceil((item.capacity ?? 6) / 2)));
    for (let count = kind === "rack" ? stands : 1; count > 0; count--) {
      const [w, d] = kind === "rack" ? [count * 0.8, 1.86] :
        kind === "table" ? [1.84, 1.72] : kind === "bin" ? [0.56, 0.56] : [(item.seats ?? 3) * 0.6, 0.54];
      const radius = Math.hypot(w, d) / 2;
      if (!clear(e, n, radius)) continue;
      const { minY, maxY } = ringTerrainRange(orientedRectRing(e, n, w, d, yaw), terrain);
      if (maxY - minY > 0.24) continue;
      const base = kind === "rack" ? maxY + 0.07 : (minY + maxY) / 2 + 0.025;
      const f = new DetailFrame(buckets.trim, e, n, base, yaw);
      if (kind === "rack") bikeRack(f, count, item.id, base - minY + 0.08);
      else if (kind === "table") picnicTable(f);
      else if (kind === "bin") bin(f);
      else bench(f, item, w);
      block(e, n, w, d, yaw, 1.15);
      const disc: Disc = [e, n, radius];
      occupied.push(disc);
      clearGrass.push(disc);
      break;
    }
  }
  return clearGrass;
}
