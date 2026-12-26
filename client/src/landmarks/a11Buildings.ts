import * as THREE from "three";
import type { Vec2 } from "@wc/shared";
import { toSite } from "../a05Site";
import { A11_BLOCKS, A11_SOUTH, A11_TERRACES, ccw, EMS_HALL, EMS_WING, LUTHER, MALL_EAST, MALL_WEST, SHELL_STORE, TOWER, type Terrace, WITH_GARAGES } from "../a11Plans";
import type { Terrain } from "../terrain";
import { DARK, Mass, WHITE, type Wall } from "./a04Walls";
import { addRidgeRoof, addSoffit, color } from "./a05Shell";
import { addFlatCap, addRingWalls, addRoofCoping, offsetRing, type Accum, type EastBuckets } from "./eastShared";

// Westmount's apartments, Westcourt Place, the ambulance station, the gas
// station store and the two buildings south of Bauer (A11). Each face is laid
// out in metres from its left end, as seen from outside. Buildings that cross
// the south edge of the map are drawn whole, cut there and closed with a wall.

const BRICK = color(0xb7a68d), MANSARD = color(0x4c4a49), STUCCO = color(0xc9bfae), TAUPE = color(0x9d9080), GREY = color(0x7b7d7e), DOOR = color(0x6b4b3a);

interface Face { a: Vec2; b: Vec2; len: number; out: Vec2; wall: Wall }
export class A11Builder {
  /** Closing walls along the south edge: the outline cut, its colour and the height of the building over a point. */
  private cuts: { ring: Vec2[]; floor: number; col: THREE.Color; top: (p: Vec2) => number }[] = [];
  constructor(readonly b: EastBuckets, readonly group: THREE.Group, readonly terrain: Terrain) {}

  /** Finished floor of a building: level with the highest paving or lawn along its walls. */
  floor(ring: Vec2[]): number {
    let top = -Infinity;
    ring.forEach((p, i) => {
      const q = ring[(i + 1) % ring.length], n = Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / 2);
      for (let k = 0; k < n; k++) {
        const e = p[0] + (q[0] - p[0]) * k / n, m = p[1] + (q[1] - p[1]) * k / n;
        if (m > -A11_SOUTH) top = Math.max(top, this.terrain.heightAt(e, m));
      }
    });
    return top + this.terrain.parkingLift;
  }
  face(a: Vec2, b: Vec2, floor: number): Face {
    // The site axes scale differently. Derive the wall in plot coordinates
    // from both endpoints so openings stay parallel to the masonry.
    const [x, z] = toSite(...a), [x1, z1] = toSite(...b);
    const m = new Mass(this.b, this.group, this.terrain, { x, z, angle: Math.atan2(z - z1, x1 - x) }, floor);
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const wall = m.wall("S", 0, 0);
    wall.len = Math.hypot(x1 - x, z1 - z);
    return { a, b, len: wall.len, out: [(b[1] - a[1]) / len, -(b[0] - a[0]) / len], wall };
  }
  faces(ring: Vec2[], floor: number): Face[] { return ring.map((a, i) => this.face(a, ring[(i + 1) % ring.length], floor)); }
  cut(ring: Vec2[], floor: number, col: THREE.Color, top: (p: Vec2) => number): void { if (ring.some(p => p[1] < -A11_SOUTH)) this.cuts.push({ ring, floor, col, top }); }

  /** Remove everything beyond the south edge and close the openings this leaves. */
  finish(): void {
    for (const acc of Object.values(this.b) as Accum[]) clipSouth(acc);
    const z = A11_SOUTH;
    for (const { ring, floor, col, top } of this.cuts) {
      const at = ring.flatMap((p, i) => { const q = ring[(i + 1) % ring.length]; return p[1] >= -z !== q[1] >= -z ? [p[0] + (q[0] - p[0]) * (-z - p[1]) / (q[1] - p[1])] : []; }).sort((p, q) => p - q);
      for (let k = 0; k + 1 < at.length; k += 2) {
        const n = Math.max(1, Math.ceil((at[k + 1] - at[k]) / 0.4));
        for (let i = 0; i < n; i++) {
          const e0 = at[k] + (at[k + 1] - at[k]) * i / n, e1 = at[k] + (at[k + 1] - at[k]) * (i + 1) / n;
          this.b.panel.quad([e0, floor - 2, z], [e1, floor - 2, z], [e1, floor + top([e1, -z]), z], [e0, floor + top([e0, -z]), z], col);
        }
      }
    }
  }
}

/** Cut triangles at the south edge of the map, keeping the part north of it. */
function clipSouth(acc: Accum): void {
  const { count, pos, norm, uv, col } = acc, z = A11_SOUTH;
  type V = [number, number, number, number, number, number, number, number, number, number, number];
  const at = (i: number): V => [pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2], norm[i * 3], norm[i * 3 + 1], norm[i * 3 + 2], uv[i * 2], uv[i * 2 + 1], col[i * 3], col[i * 3 + 1], col[i * 3 + 2]];
  const added: V[] = [];
  let kept = 0;
  const lift = acc.yOffset;
  for (let t = 0; t < count; t += 3) {
    const tri = [at(t), at(t + 1), at(t + 2)], out = tri.filter(v => v[2] > z + 1e-4).length;
    if (out === 3) continue;
    if (out === 0) {
      for (const v of tri) {
        pos.set(v.slice(0, 3), kept * 3); norm.set(v.slice(3, 6), kept * 3); uv.set(v.slice(6, 8), kept * 2); col.set(v.slice(8), kept * 3);
        kept++;
      }
      continue;
    }
    const poly: V[] = [];
    for (let i = 0; i < 3; i++) {
      const p = tri[i], q = tri[(i + 1) % 3];
      if (p[2] <= z) poly.push(p);
      if (p[2] <= z !== q[2] <= z) { const s = (z - p[2]) / (q[2] - p[2]); poly.push(p.map((v, k) => v + (q[k] - v) * s) as V); }
    }
    for (let i = 2; i < poly.length; i++) added.push(poly[0], poly[i - 1], poly[i]);
  }
  acc.count = kept;
  for (const [x, y, w, nx, ny, nz, u, v, r, g, bl] of added) acc.v(x, y - lift, w, nx, ny, nz, u, v, r, g, bl);
}

/** Three storeys in mottled brick under a dark mansard, on a half basement. */
function apartment(k: A11Builder, outline: Vec2[]): void {
  const { b } = k, ring = ccw(outline), floor = k.floor(ring), eave = 6.5, top = 9.4, inner = offsetRing(ring, -0.75);
  addRingWalls(b.brick, ring, floor - 1.5, floor + eave, BRICK, 4, 3);
  addRingWalls(b.trim, offsetRing(ring, 0.14), floor + eave - 0.22, floor + eave, WHITE, 4, 1);
  addFlatCap(b.trim, offsetRing(ring, 0.14), floor + eave, WHITE);
  ring.forEach((p, i) => {
    const q = ring[(i + 1) % 4], r = inner[(i + 1) % 4], s = inner[i];
    b.roof.quad([p[0], floor + eave, -p[1]], [q[0], floor + eave, -q[1]], [r[0], floor + top, -r[1]], [s[0], floor + top, -s[1]], MANSARD, 4, 1);
  });
  addFlatCap(b.roof, inner, floor + top, GREY);
  addRoofCoping(b.trim, inner, floor + top, 0.14, 0.2, MANSARD);
  k.cut(ring, floor, BRICK, () => top - 0.4);
  const street: [Vec2, Vec2] = [outline[1], outline[0]], rear: [Vec2, Vec2] = [outline[3], outline[2]];
  const dormer = (w: Wall, t: number, width: number) => {
    w.box(b.siding, t, t + width, eave + 0.35, eave + 2.35, 0.1, WHITE, -0.75);
    w.glaze(t + 0.14, t + width - 0.14, eave + 0.75, eave + 2.05, { panes: 2, frame: WHITE, out: 0.1, rim: 0.04 });
    w.box(b.trim, t - 0.12, t + width + 0.12, eave + 2.35, eave + 2.5, 0.24, MANSARD, -0.75);
  };
  for (const [[a, c], front] of [[street, true], [rear, false]] as [[Vec2, Vec2], boolean][]) {
    const { wall: w, len } = k.face(a, c, floor), mid = len / 2, wide = 1.9;
    // Balconies are stacked at both corners, the way in is at the centre
    const bays = [3.05, len - 3.05 - wide];
    for (const t of bays) {
      w.glaze(t, t + wide, 0.15, 0.8, { panes: 2, frame: WHITE });
      for (const y of [1.75, 4.35]) w.glaze(t, t + wide, y, y + 1.35, { panes: 2, frame: WHITE });
      dormer(w, t, wide);
    }
    for (const t of [0.25, len - 2.55]) {
      for (const y of [1.1, 3.8]) {
        w.glaze(t + 0.35, t + 1.95, y + 0.05, y + 2.1, { panes: 2, frame: WHITE });
        w.box(b.panel, t, t + 2.3, y - 0.16, y, 1.25, color(0xcfcac0));
        w.box(b.siding, t, t + 2.3, y, y + 0.95, 1.25, WHITE, 1.19);
        for (const s of [t, t + 2.24]) w.box(b.siding, s, s + 0.06, y, y + 0.95, 1.2, WHITE);
      }
      w.glaze(t + 0.35, t + 1.95, 0.15, 0.7, { panes: 2, frame: WHITE });
      dormer(w, t + 0.3, 1.7);
    }
    if (front) {
      w.rect(b.panel, mid - 1.2, mid + 1.2, -0.1, eave - 0.3, color(0xd8d0c0), 0.03);
      w.door(mid - 0.75, mid + 0.75, 0.02, 2.15, DOOR, { glass: 0.6, double: true, frame: WHITE });
      w.glaze(mid - 0.75, mid + 0.75, 2.9, 5.7, { panes: 2, bars: [4.3], frame: WHITE });
      w.slope(b.panel, mid - 1.35, mid + 1.35, [[0, 2.4], [1.3, 2.4], [1.3, 2.6], [0, 2.65]], WHITE);
    } else {
      w.door(mid - 0.5, mid + 0.5, 0.02, 2.05, DOOR, { frame: WHITE });
      w.glaze(mid - 0.5, mid + 0.5, 3, 5.4, { bars: [4.2], frame: WHITE });
    }
    dormer(w, mid - 0.85, 1.7);
  }
  // The two gable-less ends have one column of small windows beside a blank wall
  for (const i of [1, 3]) {
    const { wall: w, len } = k.face(outline[i === 1 ? 2 : 0], outline[i === 1 ? 1 : 3], floor);
    for (const t of [len * 0.3 - 0.6, len * 0.7 - 0.6]) {
      w.glaze(t, t + 1.2, 0.15, 0.75, { frame: WHITE });
      for (const y of [1.75, 4.35]) w.glaze(t, t + 1.2, y, y + 1.3, { frame: WHITE });
      dormer(w, t - 0.1, 1.4);
    }
  }
}

const TERRACE_BRICK = [0xcfc0a4, 0xc6b69b, 0xd3c7b0].map(color), SHINGLE = [0x727b86, 0x7c8590, 0x69727d].map(color), RED_SHINGLE = color(0x8d5f52);
/** Brick rows under gable roofs that step from one part to the next. */
function terrace(k: A11Builder, { storeys, rows, id }: Terrace, seed: number): void {
  const { b } = k, garages = WITH_GARAGES.has(id);
  rows.forEach(([p, q, depth], j) => {
    const front = Math.hypot(q[0] - p[0], q[1] - p[1]), out: Vec2 = [(q[1] - p[1]) / front, -(q[0] - p[0]) / front], back = (s: Vec2): Vec2 => [s[0] - out[0] * depth, s[1] - out[1] * depth];
    const rect = [p, q, back(q), back(p)], floor = k.floor(rect), { wall: w, len } = k.face(p, q, floor), brick = TERRACE_BRICK[(j + seed) % 3], eave = storeys * 2.75 + 0.2 + (j % 2) * 0.35, ridge = eave + depth * 0.235;
    const shingle = id === "a11-westcourt-west" && j === 2 ? RED_SHINGLE : SHINGLE[(j + seed) % 3], along: Vec2 = [q[0] - p[0], q[1] - p[1]];
    addRingWalls(b.brick, rect, floor - 1.5, floor + eave, brick, 4, 3);
    addRidgeRoof(b, rect, floor + eave, floor + ridge, shingle, { gable: true, over: 0.4, end: 0.12, ridge: along, fascia: WHITE, wall: b.brick, wallCol: brick });
    k.cut(rect, floor, brick, r => { const d = (p[0] - r[0]) * out[0] + (p[1] - r[1]) * out[1]; return eave + (ridge - eave) * (1 - Math.abs(d / (depth / 2) - 1)); });
    const units = Math.max(1, Math.round(len / 5.7)), wide = len / units, rear = k.face(back(q), back(p), floor).wall;
    for (let u = 0; u < units; u++) {
      const t = u * wide, flip = (u + j) % 2 === 1, x = (from: number, width: number): [number, number] => flip ? [t + wide - from - width, t + wide - from] : [t + from, t + from + width];
      // Garage or window beside the door, with a small roof over both
      if (garages) w.shutter(...x(0.5, 2.45), 0.02, 2.15, color(0xe4e0d6), 4);
      else w.glaze(...x(0.6, 2.2), 0.75, 2.1, { panes: 3, frame: WHITE });
      const [d0, d1] = x(3.55, 0.95);
      w.door(d0, d1, 0.02, 2.1, [color(0x5a3b32), color(0x3e4f60), color(0x4d5a48)][(u + j) % 3], { frame: WHITE });
      const [r0, r1] = x(0.3, 4.45);
      w.slope(b.roof, r0, r1, [[0, 2.42], [0.9, 2.42], [0.9, 2.52], [0, 2.95]], shingle);
      for (let s = 1; s < storeys; s++) {
        const y = s * 2.75 + 0.75;
        w.glaze(...x(0.75, 1.9), y, y + 1.3, { panes: 2, frame: WHITE });
        w.glaze(...x(3.45, 1.15), y, y + 1.3, { frame: WHITE });
        rear.glaze(t + 0.7, t + 2.3, y, y + 1.3, { panes: 2, frame: WHITE });
        rear.glaze(t + wide - 2, t + wide - 0.8, y, y + 1.3, { frame: WHITE });
      }
      rear.glaze(t + 0.7, t + 2.8, 0.1, 2.1, { panes: 2, frame: WHITE });
      rear.glaze(t + wide - 2, t + wide - 0.8, 0.95, 2.05, { frame: WHITE });
      if (u) w.rect(b.trim, t - 0.06, t + 0.06, 0, eave - 0.05, brick.clone().multiplyScalar(0.8), 0.03);
    }
    // Chimneys on the ridge
    const mid = back([(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]), c: Vec2 = [mid[0] + out[0] * depth * 0.36, mid[1] + out[1] * depth * 0.36];
    b.brick.box(c[0], floor + ridge - 0.3, -c[1], 0.75, 2, 0.6, Math.atan2(along[1], along[0]), brick, 2, 2);
    b.trim.box(c[0], floor + ridge + 0.74, -c[1], 0.9, 0.1, 0.75, Math.atan2(along[1], along[0]), GREY, 1, 1);
  });
}

/** Six storeys with projecting bays, over a glazed ground floor behind posts. */
function tower(k: A11Builder): void {
  const { b } = k, ring = ccw(TOWER), floor = k.floor(ring), top = 18.9, level = 3.15, RED = color(0x8d5a49), WARM = color(0xd8cfc0);
  addRingWalls(b.brick, ring, floor - 1.5, floor + level * 2, RED, 4, 3);
  addRingWalls(b.panel, ring, floor + level * 2, floor + top, STUCCO, 5, 3);
  addFlatCap(b.roof, ring, floor + top, GREY);
  addRoofCoping(b.trim, ring, floor + top, 0.7, 0.35, WHITE);
  k.cut(ring, floor, STUCCO, () => top);
  for (const { wall: w, len, out } of k.faces(ring, floor)) {
    if (out[1] < -0.9) continue;
    const bays = Math.max(1, Math.round(len / 6.4)), wide = len / bays;
    for (let i = 0; i < bays; i++) {
      const t = i * wide, mid = t + wide / 2, x0 = mid - 1.75, x1 = mid + 1.75;
      w.box(b.panel, x0, x1, level, top + 0.35, 0.75, TAUPE);
      for (let s = 1; s < 6; s++) {
        const y = s * level + 0.8;
        w.glaze(mid - 1.3, mid + 1.3, y, y + 1.6, { panes: 2, frame: WHITE, out: 0.75 });
        w.box(b.trim, x0, x1, s * level - 0.1, s * level + 0.08, 0.82, WARM);
        for (const at of [t + 0.35, t + wide - 1.05]) if (wide > 5.4) w.glaze(at, at + 0.7, y, y + 1.6, { frame: WHITE });
      }
      w.glaze(t + 0.5, t + wide - 0.5, 0.1, 2.6, { panes: Math.max(2, Math.round(wide / 1.4)), frame: DARK });
      for (const at of [x0 + 0.2, x1 - 0.2]) w.box(b.panel, at - 0.2, at + 0.2, -0.6, level, 0.75, WARM, 0.35);
    }
    if (out[1] > 0.9) {
      const mid = len * 0.24;
      w.door(mid - 0.95, mid + 0.95, 0.02, 2.4, DARK, { glass: 0.85, double: true });
      w.box(b.panel, mid - 2.2, mid + 2.2, 2.85, 3.15, 2.6, WHITE);
      for (const at of [mid - 2, mid + 2]) w.box(b.panel, at - 0.14, at + 0.14, -0.6, 2.85, 2.5, WARM, 2.2);
    }
  }
}

/** Blue metal walls, a pale section and rows of solar panels on the roof. */
function mall(k: A11Builder): void {
  const { b } = k, BLUE = color(0x5f7488), PALE = color(0xd6ccb9), top = 7.1, rings = [MALL_WEST, MALL_EAST].map(ccw);
  const floor = Math.max(...rings.map(r => k.floor(r)));
  rings.forEach((ring, part) => {
    addRingWalls(b.siding, ring, floor - 1.5, floor + top, BLUE, 3, 7);
    addFlatCap(b.roof, ring, floor + top, color(0xb9babb));
    addRoofCoping(b.trim, ring, floor + top, 0.35, 0.3, color(0x4a5a69));
    k.cut(ring, floor, BLUE, () => top);
    for (const { wall: w, len, out, a, b: c } of k.faces(ring, floor)) {
      if (Math.max(a[1], c[1]) < -A11_SOUTH + 1) continue;
      w.rect(b.panel, 0, len, -0.5, 0.75, color(0x8d8f8e), 0.03);
      // The long wall on Bauer faces the north-west
      if (part === 0 && out[0] < -0.4 && len > 30) {
        w.rect(b.panel, 5.5, 19, 0.75, top - 0.35, PALE, 0.05);
        for (const t of [8.2, 11.6, 15]) w.rect(b.trim, t, t + 0.05, 0.75, top - 0.35, color(0xb4a994), 0.07);
        w.door(3.2, 4.2, 0.02, 2.1, color(0x4a5a69));
        w.door(25, 26, 0.02, 2.1, color(0x4a5a69));
      } else if (part === 0 && out[0] > 0.4 && len > 20) {
        // Loading dock
        for (const t of [6, 11, 16]) { w.shutter(t, t + 3.2, 1.1, 4.4, color(0xc9ccd0), 6); w.box(b.panel, t - 0.25, t + 3.45, 0.55, 1.08, 0.22, DARK); }
        w.door(21.4, 22.4, 0.02, 2.1, color(0x4a5a69));
        w.slope(b.panel, 5, 20.2, [[0, 5], [1.6, 4.85], [1.6, 5.05], [0, 5.3]], color(0x4a5a69));
      } else if (part === 1 && out[0] < 0) for (const t of [3, 8.5]) if (t + 3 < len) w.shutter(t, t + 2.8, 0.05, 3.4, color(0xc9ccd0), 6);
    }
  });
  // Solar panels in rows, tipped towards the south
  const yaw = Math.atan2(-837.43 + 869.56, 383.5 - 346.09), u: Vec2 = [Math.cos(yaw), Math.sin(yaw)], v: Vec2 = [u[1], -u[0]], y = floor + top;
  for (let row = 0; row < 4; row++) for (let i = 0; i < 6; i++) {
    const e = 383 - u[0] * (4 + i * 4.6) + v[0] * (4.5 + row * 3.6), n = -838.5 - u[1] * (4 + i * 4.6) + v[1] * (4.5 + row * 3.6);
    if (n < -A11_SOUTH + 2 || e > 402 || n > -843) continue;
    const at = (s: number, d: number, h: number): [number, number, number] => [e + u[0] * s + v[0] * d, y + h, -(n + u[1] * s + v[1] * d)], navy = color(0x26364f);
    b.panel.quad(at(-2.1, 1, 0.28), at(2.1, 1, 0.28), at(2.1, -1, 0.85), at(-2.1, -1, 0.85), navy);
    b.panel.quad(at(2.1, 1, 0.24), at(-2.1, 1, 0.24), at(-2.1, -1, 0.81), at(2.1, -1, 0.81), GREY);
    for (const s of [-1.9, 1.9]) for (const [d, h] of [[0.9, 0.3], [-0.9, 0.82]]) { const [x, , z] = at(s, d, 0); b.trim.box(x, y + h / 2, z, 0.07, h, 0.07, yaw, GREY); }
  }
}

/** One storey under tan hip roofs with white gables, like the rest of Luther Village. */
function luther(k: A11Builder): void {
  const { b } = k, ring = ccw(LUTHER), floor = k.floor(ring), WALL = color(0xe2d9c8), TAN = color(0xa9744d), eave = 2.9;
  addRingWalls(b.siding, ring, floor - 1.5, floor + eave, WALL, 3, 3);
  addSoffit(b.trim, ring, floor + eave, WHITE);
  // Metres along the field side from the north corner, and in towards the gardens
  const o: Vec2 = [499.25, -781.57], u: Vec2 = [-0.8614, -0.5081], v: Vec2 = [0.5081, -0.8614];
  const at = (t: number, d: number): Vec2 => [o[0] + u[0] * t + v[0] * d, o[1] + u[1] * t + v[1] * d];
  const rect = (t0: number, t1: number, d0: number, d1: number) => [at(t0, d0), at(t1, d0), at(t1, d1), at(t0, d1)];
  addRidgeRoof(b, rect(0, 47.84, 0, 9.5), floor + eave, floor + 6.6, TAN, { over: 0.55, ridge: u, fascia: WHITE });
  for (const [t0, t1] of [[5.3, 19.3], [27.3, 41.4]]) {
    addRidgeRoof(b, rect(t0, t1, 3, 13), floor + eave, floor + 6.9, TAN, { over: 0.5, ridge: v, fascia: WHITE });
    addRidgeRoof(b, rect(t0 + 3, t1 - 2.7, 6, 15.7), floor + eave, floor + 5.6, TAN, { over: 0.45, gable: true, end: 0.4, ridge: v, fascia: WHITE, wall: b.siding, wallCol: WHITE });
  }
  // White gables over the doors on the field side
  for (const t of [4.5, 13.5, 22.5, 31.5, 40.5]) addRidgeRoof(b, rect(t - 1.7, t + 1.7, -0.7, 4.2), floor + eave, floor + 4.6, TAN, { over: 0.25, gable: true, end: 0.15, ridge: v, fascia: WHITE, wall: b.siding, wallCol: WHITE });
  for (const { wall: w, len, out } of k.faces(ring, floor)) {
    if (out[0] < -0.4 && len > 40) {
      const back = (t: number) => len - t;
      for (const t of [4.5, 13.5, 22.5, 31.5, 40.5]) {
        const at = back(t);
        w.door(at - 1.3, at - 0.35, 0.02, 2.1, color(0x7c4f3a), { glass: 0.35, frame: WHITE });
        w.glaze(at + 0.1, at + 1.4, 0.85, 2.15, { panes: 2, frame: WHITE });
        for (const x of [at - 1.5, at + 1.5]) w.box(b.trim, x - 0.08, x + 0.08, -0.4, eave, 0.7, WHITE, 0.54);
        for (const x of [at - 4, at + 2.7]) if (x > 0.4 && x + 1.6 < len) w.glaze(x, x + 1.6, 0.85, 2.15, { panes: 2, frame: WHITE });
      }
    } else if (len > 6) for (let t = 0.8, i = 0; t + 2.2 < len; t += 3.4, i++) w.glaze(t, t + (i % 2 ? 1.5 : 2.1), i % 2 ? 0.85 : 0.1, 2.15, { panes: 2, frame: WHITE });
    else if (len > 2.4) w.glaze(len / 2 - 0.7, len / 2 + 0.7, 0.85, 2.15, { panes: 2, frame: WHITE });
  }
}

/** A tall hall with a pale ribbed band and a low brick wing. */
function station(k: A11Builder): void {
  const { b } = k, hall = ccw(EMS_HALL), wing = ccw(EMS_WING), floor = Math.max(k.floor(hall), k.floor(wing)), brown = color(0x74594b), pale = color(0xd5cfbf), rib = color(0xb8b1a0);
  const band = 3.7, top = 6.3, low = 3.6;
  addRingWalls(b.brick, wing, floor - 1.5, floor + low, brown, 4, 3);
  addFlatCap(b.roof, wing, floor + low, GREY);
  addRoofCoping(b.trim, wing, floor + low, 0.3, 0.3, pale);
  addRingWalls(b.brick, hall, floor - 1.5, floor + band, brown, 4, 3);
  addRingWalls(b.siding, offsetRing(hall, 0.12), floor + band, floor + top, pale, 3, 3);
  addSoffit(b.trim, offsetRing(hall, 0.12), floor + band, rib);
  addFlatCap(b.roof, offsetRing(hall, 0.12), floor + top, GREY);
  addRoofCoping(b.trim, offsetRing(hall, 0.12), floor + top, 0.3, 0.3, color(0x8b8475));
  for (const { wall: w, len, out } of k.faces(hall, floor)) {
    // The bay on Westmount takes most of that end
    const bay = out[0] < -0.7 && len < 12;
    for (let t = 0.6; t < len; t += 0.6) if (!bay || t < 1.2 || t > len - 1.2) w.rect(b.trim, t - 0.03, t + 0.03, band, top, rib, 0.14);
    if (bay) {
      w.rect(b.trim, 1.3, len - 1.3, -0.1, 4.95, color(0x5b564e), 0.15);
      for (const t of [1.55, len / 2 + 0.12]) w.shutter(t, t + len / 2 - 1.67, 0.02, 4.7, color(0xeceae4), 6, [2, 3], 0.15);
    } else if (out[1] > 0.4 && len > 20) {
      for (const t of [3, 8.4, 13.8]) w.glaze(t, t + 2.6, 1, 2.7, { panes: 3 });
      w.door(18.6, 19.6, 0.02, 2.15, DARK, { glass: 0.5 });
      w.slope(b.panel, 18.1, 20.1, [[0, 2.5], [1.2, 2.5], [1.2, 2.65], [0, 2.7]], pale);
    } else if (out[0] > 0.7) w.glaze(2, 4.6, 1, 2.7, { panes: 2 });
  }
  for (const { wall: w, len, out } of k.faces(wing, floor)) {
    if (len < 4) continue;
    if (out[1] < -0.4 && len > 20) {
      for (const t of [2, 7, 15.5, 20.5]) w.glaze(t, t + 2.4, 1, 2.5, { panes: 2 });
      w.door(11.6, 12.6, 0.02, 2.1, DARK);
    } else w.glaze(len / 2 - 0.9, len / 2 + 0.9, 1, 2.5, { panes: 2 });
  }
  const [e, n] = [313.2, -783.6];
  b.siding.box(e, floor + top + 0.95, -n, 4.2, 1.9, 3.2, Math.atan2(15.1, 18.9), pale, 3, 2);
}

/** White store with a yellow and red band, turned to face the pumps. */
function store(k: A11Builder): void {
  const { b } = k, ring = ccw(SHELL_STORE), floor = k.floor(ring), top = 4.1, yellow = color(0xf2c629), red = color(0xd42b24), white = color(0xeceae4);
  addRingWalls(b.panel, ring, floor - 1.5, floor + top, white, 5, 4);
  addRingWalls(b.trim, offsetRing(ring, 0.14), floor + 3.25, floor + top, yellow, 6, 1);
  addRingWalls(b.trim, offsetRing(ring, 0.15), floor + 3.05, floor + 3.25, red, 6, 1);
  addSoffit(b.trim, offsetRing(ring, 0.15), floor + 3.05, white);
  addFlatCap(b.roof, offsetRing(ring, 0.14), floor + top, GREY);
  addRoofCoping(b.trim, offsetRing(ring, 0.14), floor + top, 0.25, 0.3, white);
  for (const { wall: w, len, out } of k.faces(ring, floor)) {
    if (out[0] < -0.6) {
      w.glaze(1, len / 2 - 1.3, 0.35, 2.8, { panes: 4 });
      w.glaze(len / 2 + 1.3, len - 1, 0.35, 2.8, { panes: 4 });
      w.door(len / 2 - 0.95, len / 2 + 0.95, 0.02, 2.3, DARK, { glass: 0.86, double: true });
    } else if (out[1] < -0.6) w.glaze(1.2, 6.2, 0.6, 2.7, { panes: 3 });
    else if (out[0] > 0.6) w.door(len - 3, len - 2, 0.02, 2.1, GREY);
    else w.glaze(len - 5.6, len - 1.2, 0.6, 2.7, { panes: 3 });
  }
  k.face(ring[0], ring[1], floor).wall.m.units(top, [[4, -5, 2.2, 1.6, 1]]);
}

export function buildA11Buildings(k: A11Builder): void {
  for (const { ring } of Object.values(A11_BLOCKS)) apartment(k, ring);
  A11_TERRACES.forEach((t, i) => terrace(k, t, i));
  tower(k);
  mall(k);
  luther(k);
  station(k);
  store(k);
}
