import { addPrism } from "./a05Shell";
import { courtPoint, deckPoint, rezCourt, wcriDeck } from "../a05Access";
import { A05_SHRUBS, site } from "../a05Site";
import type { Obstacle } from "../collision";
import * as THREE from "three";
import type { Vec2 } from "@wc/shared";
import { MASK_ALL_PATHS, type PavementIndex } from "../pavement";
import type { Terrain } from "../terrain";
import {
  Accum,
  addDrapedCap,
  addDrapedStripe,
  addWallBox,
  distSqToRing,
  pointInRing,
  type EastBuckets,
} from "./eastShared";

// Area A05 (Phillip–Lester South) high-fidelity low-poly landmark builders.
// Placement references include Hanzpo revision 6ced499 and May 2025 Street View.

/** Exclude instanced lawn grass from the Rez-One central paved plaza & fenced REZBB court. */
export function onRezOneCourt(e: number, n: number): boolean {
  const dx = e - rezCourt.east, dn = n - rezCourt.north;
  if (dx * dx + dn * dn > 19 * 19) return false;
  const c = Math.cos(rezCourt.yaw), s = Math.sin(rezCourt.yaw);
  return Math.abs(dx * c + dn * s) <= rezCourt.halfLength + 0.2 &&
    Math.abs(-dx * s + dn * c) <= rezCourt.halfWidth + 0.2;
}

export function buildRezOneCourtyard(
  buckets: EastBuckets,
  terrain: Terrain,
  parentGroup: THREE.Group,
): Obstacle[] {
  const obstacles: Obstacle[] = [];
  const { yaw, halfLength: fHw, halfWidth: fHh, halfGate } = rezCourt;
  const c = Math.cos(yaw), s = Math.sin(yaw);
  const pt = courtPoint;
  const hw = 14.14, hh = 7.49;
  const baseLift = terrain.parkingLift;
  const courtRing = [pt(-hw, -hh), pt(hw, -hh), pt(hw, hh), pt(-hw, hh)];
  const borderCol = new THREE.Color(0xd6d2c8);
  const courtCol = new THREE.Color(0x6e7882);
  const keyCol = new THREE.Color(0xc24436);
  const lineCol = new THREE.Color(0xf8f6f0);
  const fenceCol = new THREE.Color(0x22262b);
  const boardCol = new THREE.Color(0xf4f2ec);
  const rimCol = new THREE.Color(0xdc5628);

  const courtAcc = new Accum();
  // The border surrounds the court; stacked layers would flicker from a distance.
  for (const [u0, v0, u1, v1] of [[-15.3, -8.33, 15.3, -hh], [-15.3, hh, 15.3, 8.33], [-15.3, -hh, -hw, hh], [hw, -hh, 15.3, hh]]) {
    addDrapedCap(courtAcc, [pt(u0, v0), pt(u1, v0), pt(u1, v1), pt(u0, v1)], terrain, baseLift + 0.002, borderCol, 2.0);
  }
  addDrapedCap(courtAcc, courtRing, terrain, baseLift + 0.002, courtCol, 2.0);
  {
    const geo = courtAcc.toGeometry();
    if (geo) {
      const mat = new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.90,
        metalness: 0.0,
        polygonOffset: true,
        polygonOffsetFactor: -6,
        polygonOffsetUnits: -6,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.name = "rezbb-court";
      mesh.receiveShadow = true;
      parentGroup.add(mesh);
    }
  }

  // Two bold terracotta-red painted keys at both ends
  for (const side of [-1, 1]) {
    const x0 = side > 0 ? hw - 5.6 : -hw + 0.4;
    const x1 = side > 0 ? hw - 0.4 : -hw + 5.6;
    addDrapedCap(buckets.paint, [pt(x0, -2.4), pt(x1, -2.4), pt(x1, 2.4), pt(x0, 2.4)], terrain, baseLift + 0.003, keyCol, 1.8);
  }

  // Conformal court perimeter, half-court line, key borders, center circle, and 3-point arcs
  const drawLine = (u0: number, v0: number, u1: number, v1: number, w = 0.16) => {
    const p0 = pt(u0, v0), p1 = pt(u1, v1);
    addDrapedStripe(buckets.paint, p0[0], p0[1], p1[0], p1[1], w * 0.5, terrain, baseLift + 0.004, lineCol);
  };
  drawLine(-hw + 0.4, -hh + 0.4, hw - 0.4, -hh + 0.4);
  drawLine(-hw + 0.4, hh - 0.4, hw - 0.4, hh - 0.4);
  drawLine(-hw + 0.4, -hh + 0.4, -hw + 0.4, hh - 0.4);
  drawLine(hw - 0.4, -hh + 0.4, hw - 0.4, hh - 0.4);
  drawLine(0, -hh + 0.4, 0, hh - 0.4);
  // Center circle
  const ccSegs = 14, ccR = 1.8;
  for (let i = 0; i < ccSegs; i++) {
    const a0 = (i / ccSegs) * Math.PI * 2, a1 = ((i + 1) / ccSegs) * Math.PI * 2;
    drawLine(Math.cos(a0) * ccR, Math.sin(a0) * ccR, Math.cos(a1) * ccR, Math.sin(a1) * ccR, 0.12);
  }
  // 3-point arcs at both ends
  for (const side of [-1, 1]) {
    const cx = side * (hw - 1.55);
    const arcR = 6.2;
    const steps = 10;
    for (let i = 0; i < steps; i++) {
      const t0 = -Math.PI * 0.44 + (i / steps) * Math.PI * 0.88;
      const t1 = -Math.PI * 0.44 + ((i + 1) / steps) * Math.PI * 0.88;
      drawLine(cx - side * Math.cos(t0) * arcR, Math.sin(t0) * arcR, cx - side * Math.cos(t1) * arcR, Math.sin(t1) * arcR, 0.12);
    }
  }

  const fH = 2.35;
  const buildFenceRun = (u0: number, v0: number, u1: number, v1: number) => {
    const p0 = pt(u0, v0), p1 = pt(u1, v1);
    const dx = p1[0] - p0[0], dy = p1[1] - p0[1];
    const len = Math.hypot(dx, dy);
    if (len < 0.3) return;
    const nx = dy / len, ny = -dx / len;
    const me = (p0[0] + p1[0]) * 0.5, mn = (p0[1] + p1[1]) * 0.5;
    const gy = terrain.heightAt(me, mn) + baseLift;
    const corner = ([e, n]: Vec2, d: number): Vec2 => [e + nx * d, n + ny * d];
    obstacles.push({
      footprint: [corner(p0, -0.05), corner(p1, -0.05), corner(p1, 0.05), corner(p0, 0.05)],
      maxY: gy + fH,
    });
    // Top, mid, and bottom horizontal rails
    for (const ry of [0.12, fH - 0.22, fH - 0.06]) {
      addWallBox(buckets.trim, me, mn, nx, ny, gy + ry, gy + ry + 0.07, len, 0.07, fenceCol);
    }
    // Sturdy vertical posts every ~3.4 m + slim pickets every ~0.85 m
    const nPickets = Math.max(2, Math.round(len / 0.85));
    for (let k = 0; k <= nPickets; k++) {
      const t = k / nPickets;
      const pe = p0[0] + dx * t, pn = p0[1] + dy * t;
      const py = terrain.heightAt(pe, pn) + baseLift;
      const isPost = k === 0 || k === nPickets || k % 4 === 0;
      const r = isPost ? 0.055 : 0.022;
      addPrism(buckets.trim, pe, pn, py, py + fH, r, r, 4, fenceCol, true);
    }
  };
  // Leave the west gate open onto the walk from Phillip.
  buildFenceRun(-fHw, -fHh, fHw, -fHh);
  for (const side of [-1, 1]) {
    buildFenceRun(side * fHw, -fHh, side * fHw, fHh);
    buildFenceRun(side * fHw, fHh, side * halfGate, fHh);
  }

  // Twin black basketball hoop stanchions at both ends inside the fence
  for (const side of [-1, 1]) {
    const [pe, pn] = pt(side * (hw - 0.55), 0);
    const gy = terrain.heightAt(pe, pn) + baseLift;
    addPrism(buckets.trim, pe, pn, gy, gy + 3.65, 0.09, 0.09, 6, fenceCol, true);
    const [be, bn] = pt(side * (hw - 1.35), 0);
    addWallBox(buckets.trim, be, bn, -side * c, -side * s, gy + 2.95, gy + 4.00, 1.75, 0.08, boardCol);
    const [re, rn] = pt(side * (hw - 1.72), 0);
    addPrism(buckets.trim, re, rn, gy + 3.10, gy + 3.18, 0.25, 0.25, 8, rimCol, false);
  }

  // The lawn runs up to the fence on either side of the gate.
  return obstacles;
}

// Merge each landing with the district paving so the sill, walking surface
// and edging follow the same triangles. Stop at the first paved frontage.
export function entrancePad(pavement: PavementIndex, e: number, n: number, nx: number, ny: number, half: number): void {
  let reach = 1.75;
  for (let d = reach; d <= 10; d += 0.25) {
    const x = e + d * nx, y = n + d * ny;
    if (pavement.inPathMask(x, y, MASK_ALL_PATHS, 0) || pavement.inParking(x, y)) {
      reach = d + 0.25;
      break;
    }
  }
  // The southern Clayfield entrance faces the corner of the lot. Turn
  // the approach into the paved area where the normal misses its edge.
  const corner = reach === 1.75 && pavement.nearestParkingEdge(e, n, 6);
  let shift = 0;
  if (corner && !corner.inside) {
    const dx = corner.cx - e, dy = corner.cy - n;
    // Overlap the lot on both axes so the outer jamb clears its curb.
    reach = Math.max(reach, dx * nx + dy * ny + 1.5);
    const lateral = -dx * ny + dy * nx;
    shift = lateral + Math.sign(lateral) * (half + 0.65);
  }
  const at = (d: number, w: number): Vec2 => {
    const offset = w + shift * d / reach;
    return [e + d * nx - offset * ny, n + d * ny + offset * nx];
  };
  pavement.concretePads.push([at(0, -half), at(reach, -half), at(reach, half), at(0, half)]);
}

/** Exclude instanced lawn grass from the WCRI central wooden boardwalk deck. */
export function onWcriBoardwalk(e: number, n: number): boolean {
  if (Math.abs(e - 472) > 22 || Math.abs(n - 435) > 16) return false;
  return pointInRing(e, n, wcriDeck) || distSqToRing(e, n, wcriDeck) < 0.25;
}

/** Organic multi-puff low-poly leafy shrub (replaces harsh trapezoid cones). */
export function addLeafyShrub(
  buckets: EastBuckets,
  e: number,
  n: number,
  baseY: number,
  r: number,
  h: number,
  col: THREE.Color,
): void {
  const darkCol = col.clone().multiplyScalar(0.86);
  const lightCol = col.clone().multiplyScalar(1.10);
  // Central rounded foliage crown + 3 flanking offset lobes for a natural bush silhouette
  addPrism(buckets.foliage, e, n, baseY + h * 0.10, baseY + h * 0.72, r * 0.92, r * 0.72, 7, darkCol, true);
  addPrism(buckets.foliage, e, n, baseY + h * 0.64, baseY + h, r * 0.72, r * 0.22, 7, lightCol, true);
  for (let k = 0; k < 3; k++) {
    const a = (k / 3) * Math.PI * 2 + 0.4;
    const oe = e + Math.cos(a) * r * 0.45;
    const on = n + Math.sin(a) * r * 0.45;
    addPrism(buckets.foliage, oe, on, baseY, baseY + h * 0.68, r * 0.58, r * 0.34, 6, k === 0 ? lightCol : col, true);
  }
}

/**
 * WCRI central courtyard timber boardwalk deck, black lampposts, and green monument sign
 * along the shared pedestrian spine.
 */
export function buildWcriCourtyard(buckets: EastBuckets, terrain: Terrain): void {
  const timberCol = new THREE.Color(0x9a7756);
  const postCol = new THREE.Color(0x282c30);
  const glowCol = new THREE.Color(0xfff4d6);
  // Open timber pergola on the Kershaw side of the walk.
  const beam = (u: number, v: number, h: number, w: number, height: number, depth: number) => {
    const [e, n] = deckPoint(u, v);
    const y = terrain.heightAt(e, n) + terrain.parkingLift;
    buckets.siding.box(e, y + h, -n, w, height, depth, 0.462, timberCol);
  };
  for (const v of [1.85, 4.4]) {
    for (const u of [-8.6, -4.3, 0]) beam(u, v, 1.22, 0.16, 2.46, 0.16);
    beam(-4.3, v, 2.36, 9.4, 0.19, 0.16);
  }
  for (let i = 0; i < 21; i++) beam(-8.8 + i * 0.45, 3.1, 2.51, 0.095, 0.15, 3.32);
  // Globe lamps between the deck and the twin walkways.
  for (const [x, z] of [[632.7, -99.3], [645.9, -99], [659.7, -98.95], [678.7, -98.7], [691.3, -98.5],
    [702, -89.1], [687.7, -88.7], [664.2, -88.2], [642.2, -87.6], [624.5, -87.1]]) {
    const [e, n] = site(x, z), y = terrain.heightAt(e, n);
    addPrism(buckets.trim, e, n, y - 0.1, y + 2.45, 0.05, 0.04, 6, postCol, true);
    addPrism(buckets.glow, e, n, y + 2.45, y + 2.86, 0.14, 0.16, 8, glowCol, true);
  }
  // Low timber seats along the south edge.
  const [p, q] = [site(0, 0), site(1, 0)], yaw = Math.atan2(q[1] - p[1], q[0] - p[0]);
  for (const x of [649.8, 657.6, 671.5, 678.1, 684]) {
    const [e, n] = site(x, -89.4);
    buckets.siding.box(e, terrain.surfaceHeightAt(e, n) + 0.21, -n, 3.72, 0.46, 0.7, yaw, timberCol);
  }
  // Pride, WCRI and Canadian flags in front of the office.
  const white = 0xefede6, red = 0xc32626;
  const flags: [number, number, number[], boolean][] = [
    [720.9, -96.9, [0xbf252b, 0xdc7625, 0xeece3e, 0x2a7554, 0x2a5184, 0x644585], false],
    [722.1, -96.4, [white, 0x762932, white], false], [720.9, -90.4, [red, white, white, red], true],
  ];
  for (const [x, z, colours, upright] of flags) {
    const [e, n] = site(x, z), y = terrain.heightAt(e, n);
    addPrism(buckets.trim, e, n, y - 0.1, y + 7.4, 0.05, 0.035, 6, new THREE.Color(0xbfc2bf), true);
    colours.forEach((c, i) => {
      const s = 1 / colours.length, [fe, fn] = site(x - (upright ? 1.5 * (i + 0.5) * s : 0.75), z);
      const h = upright ? 0.9 : 0.9 * s, top = y + 7.3 - (upright ? 0 : 0.9 * i * s);
      buckets.trim.box(fe, top - h / 2, -fn, upright ? 1.5 * s : 1.5, h, 0.03, yaw, new THREE.Color(c));
    });
  }
}

/** Picnic tables in the WCRI court and shrubs on the lawns of A05. */
export function buildA05Streetscape(
  buckets: EastBuckets,
  pavement: PavementIndex,
  terrain: Terrain,
): void {
  const woodCol = new THREE.Color(0x9a7248);
  const darkMetal = new THREE.Color(0x282c32);
  const shrubPal = [
    new THREE.Color(0x3a6a30),
    new THREE.Color(0x467a38),
    new THREE.Color(0x325e2a),
  ];

  const addPicnicTable = (e: number, n: number, yaw: number) => {
    const gy = terrain.surfaceHeightAt(e, n) + 0.01;
    const c = Math.cos(yaw), s = Math.sin(yaw);
    buckets.siding.box(e, gy + 0.74, -n, 1.85, 0.07, 0.78, yaw, woodCol, 2, 2);
    for (const side of [-0.66, 0.66]) {
      buckets.siding.box(e - s * side, gy + 0.44, -(n + c * side), 1.85, 0.06, 0.28, yaw, woodCol, 2, 2);
    }
    for (const ls of [-0.62, 0.62]) {
      buckets.trim.box(e + c * ls, gy + 0.36, -(n + s * ls), 0.07, 0.72, 1.38, yaw, darkMetal, 1, 1);
    }
  };

  // 1. WCRI courtyard picnic tables along the timber boardwalk
  for (const [x, z, turn] of [[651, -96.3, 0], [664.6, -91.8, 0], [682.1, -93.6, 1], [693.3, -97.6, 1], [696.1, -97.5, 1], [697.8, -90, 0]]) {
    addPicnicTable(...site(x, z), 0.462 + turn * Math.PI / 2);
  }

  // 2. Shrubs stand where the survey shows them. Beds along Phillip are planted with their planters.
  A05_SHRUBS.forEach(([x, z, spread, height], i) => {
    const [e, n] = site(x, z);
    if (pavement.inPathMask(e, n, MASK_ALL_PATHS, 0.1) || pavement.inParking(e, n)) return;
    addLeafyShrub(buckets, e, n, terrain.heightAt(e, n) - 0.05, spread * 0.45, height, shrubPal[i % shrubPal.length]);
  });
}
