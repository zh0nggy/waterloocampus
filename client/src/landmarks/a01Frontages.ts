import * as THREE from "three";
import type { Building, Vec2 } from "@wc/shared";
import { LESTER_RAMP } from "../a01Access";
import type { Terrain } from "../terrain";
import {
  addDrapedCap, addFlatCap, addRingWalls, addRoofCoping, addWallBox,
  ensureCCW, offsetRing, ringTerrainRange, type EastBuckets,
} from "./eastShared";

// A01 east and north edges. Door bearings intersect the real footprint, in campus metres.
// Storey counts include the lobby. Heights are estimates from the window spacing.
const FRONTAGES = {
  // University Ave, nbMKaUIGKOgWAGID5_HnlQ (2025-05)
  w675914969: { style: "blue", floors: 16, door: [680, 215.34] },
  // Lester at University, mOEwcePtHAx19557jb2h0Q / cTuzcll47LbSC8DVL75ZAQ (2025-05)
  w204016365: { style: "masonry", floors: 17, door: [753.9, 211.69] },
  // 201 Lester, eeHdkL_Z4WyHSdCaK3DG5Q / gGe_zBSMc3zdDzrpf_PpyA (2025-05)
  w204016364: { style: "buff", floors: 11, door: [802.6, 147.9] },
  // 181 Lester, oc01evA5p6j5DrO4swMupQ (2025-05), rear GSEstADxNc9YTCNVKpOCfQ (2018-10)
  w421343149: { style: "white", floors: 18, door: [848.05, 92.85] },
  // Tree-screened south elevation, HIDPwsFpGSQ6e9cG74qfPg (2018-10). No visible lobby.
  w102752973: { style: "slab", floors: 12, door: null },
} as const;

// Include the walk across the verge when testing grass and pole clearance.
const walks: [readonly [number, number], Vec2, number][] = [
  [FRONTAGES.w675914969.door, [673.8, 222.2], 2],
  [FRONTAGES.w204016365.door, [759.1, 215.2], 2],
  [FRONTAGES.w204016364.door, [808.3, 152.6], 2],
  [FRONTAGES.w421343149.door, [853.9, 97.5], 4.1],
];

export function onA01Approach(e: number, n: number): boolean {
  if (e < 665 || e > 870 || n < 40 || n > 226) return false;
  return walks.some(([[x, y], [a, b], radius]) => {
    const u = a - x, v = b - y;
    const t = Math.max(0, Math.min(1, ((e - x) * u + (n - y) * v) / (u * u + v * v)));
    return (e - x - t * u) ** 2 + (n - y - t * v) ** 2 < radius * radius;
  });
}

const ivory = new THREE.Color(0xede8de);
const stone = new THREE.Color(0xccc3b7);
const sandstone = new THREE.Color(0xe2c7ae);
const brick = new THREE.Color(0xc7866b);
const red = new THREE.Color(0xbd5849);
const graphite = new THREE.Color(0x414851);
const silver = new THREE.Color(0xd3d9df);
const blue = new THREE.Color(0x5687ae);
const sky = new THREE.Color(0x92aec1);
const smoke = new THREE.Color(0x7897ad);
const concrete = new THREE.Color(0xd1ccc2);
const olive = new THREE.Color(0x8a8171);

// Remove collinear survey splits so a single window grid continues through the middle of a wall.
function facadeRing(ring: Vec2[]): Vec2[] {
  return ensureCCW(ring).filter(([x, y], i, pts) => {
    const [ax, ay] = pts[(i + pts.length - 1) % pts.length];
    const [bx, by] = pts[(i + 1) % pts.length];
    return Math.abs((x - ax) * (by - ay) - (y - ay) * (bx - ax)) > 0.12 * Math.hypot(bx - ax, by - ay);
  });
}

export function buildA01Frontage(b: Building, buckets: EastBuckets, terrain: Terrain): boolean {
  const spec = FRONTAGES[b.id as keyof typeof FRONTAGES];
  if (!spec) return false;
  if (spec.style === "white") buildGarage(buckets, terrain);
  const ring = facadeRing(b.footprint);
  const { minY, maxY } = ringTerrainRange([...ring, ...offsetRing(ring, 3.5)], terrain);
  const base = maxY + 0.04;
  const { style, floors, door } = spec;
  // UniversityResidences.glb and LesterTowers.glb (hanzpo/waterloo c237f94).
  // Use the curtain-wall, slab and recessed balcony repeats from the models.
  const floorH = { blue: 2.93, slab: 2.78, masonry: 2.93, buff: 3.05, white: 3.12 }[style];
  const lobby = base + (style === "white" ? 5.5 : 4.25);
  const roof = lobby + (floors - 1) * floorH;
  const masonry = style === "buff" || style === "masonry";
  const wall = masonry ? sandstone : style === "slab" ? olive : ivory;
  const podium = style === "masonry" ? lobby + 2 * floorH : lobby;
  addRingWalls(buckets.panel, ring, minY - 2.4, podium, masonry ? stone : graphite);
  addRingWalls(masonry ? buckets.brick : buckets.panel, ring, podium, roof, wall);
  addFlatCap(buckets.roof, ring, roof, graphite);
  addRoofCoping(buckets.trim, ring, roof, 0.35, 0.26, wall);

  for (let i = 0; i < ring.length; i++) {
    const [x, y] = ring[i], [ex, ey] = ring[(i + 1) % ring.length];
    const length = Math.hypot(ex - x, ey - y);
    if (length < 2.8) continue;
    const u = (ex - x) / length, v = (ey - y) / length;
    const at = (s: number, d: number): Vec2 => [x + u * s + v * d, y + v * s - u * d];
    const block = (s: number, w: number, lo: number, hi: number, start: number, end: number, color: THREE.Color) => {
      const [e, n] = at(s, (start + end) / 2);
      addWallBox(buckets.trim, e, n, v, -u, lo, hi, w, end - start, color);
    };
    const pane = (s: number, w: number, lo: number, hi: number, d: number, color: THREE.Color, frame: THREE.Color, cols = 1) => {
      const pt = (a: number, h: number): [number, number, number] => {
        const [e, n] = at(a, d + 0.025);
        return [e, h, -n];
      };
      block(s, w, lo, hi, d - 0.035, d, frame);
      const l = s - w / 2 + 0.065, r = s + w / 2 - 0.065;
      buckets.glass.quad(pt(l, lo + 0.06), pt(r, lo + 0.06), pt(r, hi - 0.06), pt(l, hi - 0.06), color);
      for (let j = 1; j < cols; j++) block(l + (r - l) * j / cols, 0.055, lo, hi, d, d + 0.055, frame);
    };
    const balcony = (s: number, width: number, h: number) => {
      block(s, width, h, h + 0.17, 0, 1.14, concrete);
      pane(s, width - 0.14, h + 0.18, h + 1.15, 1.08, sky, silver, Math.ceil(width / 1.5));
      for (const side of [-1, 1]) block(s + side * (width / 2 - 0.05), 0.08, h + 0.16, h + 1.15, 0, 1.13, silver);
    };
    const entry = door && Math.abs((door[0] - x) * v - (door[1] - y) * u) < 0.3
      ? (door[0] - x) * u + (door[1] - y) * v : -1;
    const front = entry > 0 && entry < length;
    const count = Math.max(1, Math.round(length / (style === "slab" ? 5.2 : style === "white" ? 2.65 : 3.0)));
    const step = (length - 0.5) / count;
    const curtain = style === "blue" || style === "white";
    for (let j = 0; j < count; j++) {
      const s = 0.25 + (j + 0.5) * step;
      const fraction = (j + 0.5) / count;
      const ground = terrain.heightAt(...at(s, 0.15));
      if (!front || Math.abs(s - entry) > step / 2 + 1.9) {
        if (curtain) {
          pane(s, step, ground + 0.18, lobby - 0.22, 0.1, sky, graphite, 2);
          block(s, step, lobby - 1.25, lobby - 1.17, 0.1, 0.16, graphite);
        }
        else if (length > 7) pane(s, step * 0.53, base + 1, lobby - 0.68, 0.09, sky, silver, 2);
      }
      const fin = style === "white" && (j % 9 === 3 || j % 9 === 5);
      const glazed = style === "white" && (j % 9 === 2 || j % 9 === 6);
      if (fin) block(s, step, lobby, roof, 0, 0.22, red);
      if (style === "masonry" && j % 3 === 1) block(s, step * 0.92, podium, roof, 0, 0.045, brick);
      if (style === "buff" && length > 25 && (j === 7 || j === 8)) {
        block(s, step, lobby + 2 * floorH, lobby + 5 * floorH, 0, 0.12, red);
      }
      for (let f = 1; f < floors; f++) {
        const h = lobby + (f - 1) * floorH;
        if (style === "blue") {
          pane(s, step, h, h + floorH, 0.11, blue, silver, 2);
          if (f === 4) block(s, step, h + floorH - 0.65, h + floorH, 0.12, 1.18, red);
          if ((f >= 5 || fraction > 0.72) && length > 6) balcony(s, step, h);
        } else if (style === "white") {
          const d = fin ? 0.29 : 0.09;
          pane(s, glazed ? step : step * 0.65, h + (glazed ? 0 : 0.45), h + floorH - (glazed ? 0 : 0.38),
            d, glazed ? smoke : sky, graphite, 2);
          if (glazed) block(s, step, h + 0.9, h + 0.97, d, d + 0.06, graphite);
        } else if (style === "slab") {
          const open = length > 25 && [0, 2, 5, 6, 9, 11].includes(j);
          if (f < 8) block(s, step, h, h + floorH, 0, 0.04, ivory);
          pane(s, open ? step - 0.2 : 1.65, h + (open ? 0.15 : 0.85), h + 2.6, 0.09, sky, silver, open ? 3 : 2);
          if (open) balcony(s, step, h);
        } else {
          const width = Math.min(1.54, step * 0.57);
          const lo = h + (h < podium ? 0.15 : 0.82);
          pane(s, width, lo, h + 2.57, 0.18, j % 3 ? sky : smoke, silver);
          block(s, width, h + 1.38, h + 1.45, 0.18, 0.24, silver);
          block(s, width + 0.13, lo - 0.09, lo, 0, 0.28, ivory);
        }
      }
    }
    if (style === "masonry") {
      for (let f = 3; f < floors; f += 3) {
        const y0 = lobby + (f - 1) * floorH;
        block(length / 2, length, y0, y0 + 0.14, 0, 0.09, stone);
      }
    }
    if (curtain) block(length / 2, length, lobby - 0.32, lobby, 0, 0.4, style === "blue" ? red : ivory);
    if (!front) continue;

    // Ground the threshold at both jambs. The raised glass lobby at 181 has a full-width stair.
    const grade = Math.min(...[-1.65, 0, 1.65].map(ds => terrain.heightAt(...at(entry + ds, 0.24))));
    const steps = style === "white" ? 6 : 0;
    const sill = grade + 0.18 + steps * 0.155;
    pane(entry, 3.3, sill, lobby - 0.4, 0.26, sky, silver, 4);
    block(entry, 3.3, sill + 2.26, sill + 2.35, 0.26, 0.33, silver);
    for (const side of [-1, 1]) block(entry + side * 0.12, 0.04, sill + 0.85, sill + 1.35, 0.3, 0.38, silver);
    if (style === "buff") {
      block(entry, 13, lobby - 0.43, lobby + 0.05, 0, 2.7, stone);
      for (const ds of [-6, -1.9, 1.9, 6]) block(entry + ds, 0.32, minY - 0.2, lobby - 0.43, 2.12, 2.48, stone);
    }
    if (steps) {
      for (const off of [-2.25, 2.25]) {
        block(entry + off, 0.34, minY - 0.4, lobby - 0.22, 0, 0.64, graphite);
      }
      for (const off of [-3.45, 0, 3.45]) {
        for (const k of [0, 3, 6]) {
          const reach = 0.38 + k * 0.35;
          block(entry + off, 0.05, sill - k * 0.155 - 0.18, sill - k * 0.155 + 0.88, reach - 0.025, reach + 0.025, graphite);
        }
        const point = (k: number, side: number, lift: number): [number, number, number] => {
          const [e, n] = at(entry + off + side, 0.38 + k * 0.35);
          return [e, sill - k * 0.155 + 0.88 + lift, -n];
        };
        const section = (k: number) => [point(k, -0.03, 0), point(k, 0.03, 0), point(k, 0.03, 0.06), point(k, -0.03, 0.06)];
        const a = section(0), b = section(6);
        for (let j = 0; j < 4; j++) buckets.trim.quad(a[j], b[j], b[(j + 1) % 4], a[(j + 1) % 4], graphite);
      }
      for (let k = 0; k < steps; k++) {
        block(entry, 7.6, minY - 0.2, sill - k * 0.155, k * 0.35, (k + 1) * 0.35 + 0.42, concrete);
      }
    }
    const half = steps ? 3.8 : 1.75;
    const reach = style === "blue" ? 9 : style === "masonry" ? 6 : 7;
    addDrapedCap(buckets.trim, [at(entry - half, 0), at(entry + half, 0),
      at(entry + half, reach), at(entry - half, reach)], terrain, 0.18, concrete);
  }
  return true;
}

// 181 Lester, M3cpOE1GPyIu1zIiAVhXFQ, May 2025. The rear lot is above this garage.
function buildGarage(buckets: EastBuckets, terrain: Terrain): void {
  const [[x, y], [ex, ey]] = LESTER_RAMP;
  const len = Math.hypot(ex - x, ey - y);
  const u = (x - ex) / len, v = (y - ey) / len;
  const sill = terrain.heightAt(ex, ey);
  const top = sill + 3.35;
  const wall = (s: number, d: number, width: number, depth: number, lo: number, hi: number, col: THREE.Color) =>
    addWallBox(buckets.trim, ex + d * u - s * v, ey + d * v + s * u, u, v, lo, hi, width, depth, col);
  wall(0, -2.5, 6.2, 5, sill - 1, top, stone);
  wall(0, 0.04, 5.25, 0.1, sill - 0.15, top - 0.42, graphite);
  for (let k = 0; k < 6; k++) wall(0, 0.11, 5.1, 0.06, sill + k * 0.47, sill + k * 0.47 + 0.43, k === 4 ? smoke : silver);
  wall(0, -2.45, 6.4, 5.35, top - 0.18, top, concrete);
  const street = terrain.heightAt(x, y);
  for (const side of [-1, 1]) {
    const h = side > 0 ? top : street + 0.6;
    const run = side > 0 ? len - 2 : len - 4;
    wall(side * 2.91, run / 2, 0.32, run, sill - 1, h, stone);
    wall(side * 2.91, run / 2, 0.38, run, h, h + 0.12, concrete);
  }
}
