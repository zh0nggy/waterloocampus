import * as THREE from "three";
import type { Vec2 } from "@wc/shared";
import { site } from "../a05Site";
import type { Obstacle } from "../collision";
import type { Terrain } from "../terrain";
import { addLeafyShrub } from "./a05Buildings";
import { addPrism, color } from "./a05Shell";
import { addDrapedStripe, addFlatCap, addRingWalls, type Accum, type EastBuckets } from "./eastShared";

// Petro-Canada at Columbia and Phillip. Its signs carry shapes and colours
// only, like the rest of the campus. Positions are in site metres and heights start at the paving.

const red = color(0xd3261d), white = color(0xecebe6), grey = color(0xb4b6b5), dark = color(0x2b2d30), steel = color(0xa7abac), island = color(0xc9c4b8), panel = color(0x59606a), amber = color(0xe2a72c);
const CANOPY = { x: 626.55, z: -427.32, w: 11.14, d: 16.16, clear: 4.5 };
const PUMPS = [-433.2, -427.7, -421.9], COLUMNS = [-430.48, -424.88];

/** Right half of a maple leaf, from its tip round to the stem. */
const LEAF: Vec2[] = [[0, 1], [0.13, 0.74], [0.3, 0.82], [0.24, 0.45], [0.44, 0.62], [0.5, 0.52], [0.72, 0.56], [0.62, 0.32], [0.72, 0.26], [0.36, -0.02], [0.4, -0.16], [0.04, -0.11], [0.04, -0.45]];
const mirrored = (half: Vec2[]): Vec2[] => [...half, ...half.slice(half[0][0] ? 0 : 1).reverse().map(([x, y]): Vec2 => [-x, y])];

export function buildA06Station(b: EastBuckets, terrain: Terrain): Obstacle[] {
  const obstacles: Obstacle[] = [], paved = (x: number, z: number) => terrain.heightAt(...site(x, z)) + terrain.parkingLift;
  // Bearing of the site's east axis. A board with this yaw faces south.
  const [o, east] = [site(0, 0), site(1, 0)], yaw = Math.atan2(east[1] - o[1], east[0] - o[0]);
  const solid = (x: number, z: number, w: number, d: number, maxY: number) => obstacles.push({ footprint: rounded(x, z, w, d, 0), maxY });
  const part = (acc: Accum, x: number, z: number, w: number, d: number, y0: number, y1: number, col: THREE.Color): void => {
    const [e, n] = site(x, z);
    acc.box(e, (y0 + y1) / 2, -n, w, y1 - y0, d, yaw, col);
  };

  // The canopy: a soffit, a rounded red edge and a flat roof.
  const { x: cx, z: cz, w, d } = CANOPY, floor = paved(cx, cz), clear = floor + CANOPY.clear;
  const course = (inset: number, y: number) => rounded(cx, cz, w - 2 * inset, d - 2 * inset, 1 - inset).map(([e, n]): [number, number, number] => [e, y, -n]);
  const skin = [[0.3, 0, white], [0.14, 0.2, white], [0.06, 0.24, red], [0, 0.42, red], [0, 0.8, red], [0.08, 0.98, red], [0.26, 1.06, red]] as const;
  for (let k = 1; k < skin.length; k++) {
    const lower = course(skin[k - 1][0], clear + skin[k - 1][1]), upper = course(skin[k][0], clear + skin[k][1]);
    lower.forEach((p, i) => { const j = (i + 1) % lower.length; b.trim.quad(p, lower[j], upper[j], upper[i], skin[k][2]); });
  }
  addFlatCap(b.trim, rounded(cx, cz, w - 0.6, d - 0.6, 0.7), clear, white, [], false);
  addFlatCap(b.roof, rounded(cx, cz, w - 0.52, d - 0.52, 0.74), clear + 1.06, color(0xc6c8c6));
  for (const z of PUMPS) for (const x of [-3.1, 3.1]) part(b.glow, cx + x, z, 0.6, 0.6, clear - 0.05, clear + 0.02, color(0xfff6e2));

  // A plain white plate under a maple leaf on every side.
  for (let side = 0; side < 4; side++) {
    const face = side * Math.PI / 2, [u, v] = [Math.round(Math.sin(face)), Math.round(Math.cos(face))], out = (u ? w : d) / 2;
    const at = (s: number, t: number): Vec2 => [cx + u * t + v * s, cz + v * t - u * s];
    const [px, pz] = at(0, out);
    part(b.trim, px, pz, u ? 0.3 : 3.1, u ? 3.1 : 0.3, clear + 0.22, clear + 1.06, white);
    const crown = mirrored([...LEAF.slice(0, 9), [0.6, 0.1]]).map(([s, t]): Vec2 => [s * 1.9, clear + 1.02 + (t - 0.1) * 1.4]);
    const point = ([s, y]: Vec2, t: number): [number, number, number] => { const [e, n] = site(...at(s, out + t)); return [e, y, -n]; };
    for (let i = 0; i < crown.length; i++) {
      const p = crown[i], q = crown[(i + 1) % crown.length], hub: Vec2 = [0, clear + 1.02];
      b.trim.tri(point(q, 0.12), point(p, 0.12), point(hub, 0.12), white);
      b.trim.tri(point(p, -0.12), point(q, -0.12), point(hub, -0.12), white);
      b.trim.quad(point(p, 0.12), point(q, 0.12), point(q, -0.12), point(p, -0.12), grey);
    }
  }
  for (const z of COLUMNS) {
    const y = paved(cx, z);
    part(b.trim, cx, z, 0.64, 0.64, y - 0.3, clear + 0.05, white);
    part(b.trim, cx, z, 0.92, 0.92, clear - 0.45, clear + 0.02, white);
    solid(cx, z, 0.7, 0.7, clear);
  }
  for (const z of PUMPS) {
    const y = paved(cx, z), curb = rounded(cx, z, 1.1, 3.3, 0.5);
    addRingWalls(b.trim, curb, y - 0.3, y + 0.18, island);
    addFlatCap(b.trim, curb, y + 0.18, island);
    part(b.trim, cx, z, 0.62, 1.26, y + 0.18, y + 0.5, steel);
    part(b.trim, cx, z, 0.56, 1.2, y + 0.5, y + 1.62, white);
    part(b.trim, cx, z, 0.6, 1.26, y + 1.62, y + 2.02, red);
    part(b.trim, cx, z, 0.68, 1.34, y + 2.02, y + 2.14, dark);
    for (const s of [-1, 1]) {
      part(b.trim, cx + s * 0.285, z, 0.03, 0.66, y + 1.1, y + 1.5, panel);
      part(b.trim, cx, z + s * 0.64, 0.4, 0.08, y + 0.7, y + 1.55, dark);
      part(b.trim, cx, z + s * 0.72, 0.12, 0.12, y + 1, y + 1.3, amber);
      addPrism(b.trim, ...site(cx, z + s * 1.35), y + 0.1, y + 0.95, 0.09, 0.09, 8, steel);
    }
    solid(cx, z, 1.1, 3.3, y + 2.1);
  }
  // Sawn joints in the slab under the pumps.
  const [l, t, r, s] = [620.5, -435.4, 632.7, -418.8], cut = color(0x8b877e);
  for (const [p, q] of [
    ...[624.6, 628.6].map((x): [Vec2, Vec2] => [[x, t], [x, s]]), ...[-431.3, -427.1, -422.9].map((z): [Vec2, Vec2] => [[l, z], [r, z]]),
  ]) addDrapedStripe(b.paint, ...site(...p), ...site(...q), 0.02, terrain, terrain.parkingLift + 0.008, cut, 5);

  // Plain sign on the corner lawn. Its angle follows Hanzpo, facing traffic from the south and east.
  {
    const [x, z] = [610.9, -432.3], dir: Vec2 = [0.642, 0.767], y = terrain.heightAt(...site(x, z)), [e, n] = site(x, z), [f, m] = site(x + dir[0], z + dir[1]);
    const turn = Math.atan2(m - n, f - e);
    for (const s of [-1, 1]) {
      const p = site(x + s * dir[0], z + s * dir[1]);
      addPrism(b.trim, ...p, y - 0.4, y + 2.8, 0.11, 0.11, 8, steel);
      solid(x + s * dir[0], z + s * dir[1], 0.24, 0.24, y + 2.8);
    }
    b.trim.box(e, y + 3.97, -n, 3.48, 2.5, 0.32, turn, steel);
    // Plain red and black halves with a white leaf, the same on both faces.
    for (const s of [-1, 1]) {
      const point = (u: number, v: number, t: number): [number, number, number] =>
        [e + s * (u * Math.cos(turn) + t * Math.sin(turn)), y + 3.97 + v, -(n + s * (u * Math.sin(turn) - t * Math.cos(turn)))];
      const plate = (u0: number, u1: number, col: THREE.Color) =>
        b.trim.quad(point(u0, -1.17, 0.17), point(u1, -1.17, 0.17), point(u1, 1.17, 0.17), point(u0, 1.17, 0.17), col);
      plate(-1.66, 0, red);
      plate(0, 1.66, dark);
      const leaf = mirrored(LEAF).map(([u, v]) => point(-0.83 + u * 0.72, (v - 0.27) * 0.95, 0.18));
      leaf.forEach((p, i) => b.trim.tri(leaf[(i + 1) % leaf.length], p, point(-0.83, 0, 0.18), white));
    }
    for (const [u, v, h] of [[-1.5, -0.6, 0.6], [-0.7, 0.4, 0.75], [0.2, 1.3, 0.6], [0.9, 2.2, 0.7], [-1.2, 1.4, 0.55], [0.1, 3.1, 0.6]]) {
      const p = site(x + u * 0.8, z + v);
      addLeafyShrub(b, ...p, terrain.heightAt(...p) - 0.05, 0.5, h, color([0x4f7040, 0x5d7c48, 0x466638][Math.round(h * 20) % 3]));
    }
  }
  return obstacles;
}

/** A rectangle in site metres with rounded corners, as a ring on the map. */
function rounded(x: number, z: number, w: number, d: number, r: number): Vec2[] {
  const ring: Vec2[] = [];
  for (let k = 0; k < 4; k++) {
    const sx = k === 0 || k === 3 ? 1 : -1, sz = k < 2 ? -1 : 1, steps = r > 0 ? 4 : 0;
    for (let i = 0; i <= steps; i++) {
      const a = (k + (steps ? i / steps : 0)) * Math.PI / 2;
      ring.push(site(x + sx * (w / 2 - r) + r * Math.cos(a), z + sz * (d / 2 - r) - r * Math.sin(a)));
    }
  }
  return ring;
}
