import * as THREE from "three";
import type { Building, Vec2 } from "@wc/shared";
import { site } from "../a05Site";
import { MASK_WALKWAY, type PavementIndex } from "../pavement";
import type { Terrain } from "../terrain";
import { entrancePad } from "./a05Buildings";
import { addPrism, addRidgeRoof, addSoffit, color, Shell, type Side } from "./a05Shell";
import {
  addRingWalls, addWallBand, addWallBox, distSqToRing, ensureCCW, pointInRing, ringTerrainRange,
  Accum, type EastBuckets,
} from "./eastShared";

// Campus Court and University Arcade, the low plaza between Phillip and
// Lester. Shop walls follow the unit footprints. Each block has one roof
// that runs out over a brick colonnade, with sign panels along its edge.
// Site axes: x east along University, z south along Phillip.
type Rect = [x0: number, z0: number, x1: number, z1: number];
/** Fascia along one side: side, position of its face, start, end, colour. */
type Sign = [Side, number, number, number, number, number?];
/** Roof hip: plan of its eaves, ridge height above the floor. */
type Roof = [Rect, number];
/** Gable or dormer: roof index, side, position along the side, width, peak. */
type Gable = [number, Side, number, number, number];

interface Block {
  units: string[];
  eaves: [number, number][];
  signs: Sign[];
  roofs: Roof[];
  gables: Gable[];
  dormers: [number, Side, number][];
  roof: number;
  brick: number;
  frame: number;
  gable: number;
  /** Colonnade line set in from the fascia, omitting flush rear walls. */
  columns: [Side, number, number, number][];
  /** Wall face, positions along it, for service doors and wall vents. */
  /** Centre of the clock tower across the southwest corner. */
  tower?: [number, number];
  rear: { side: Side; at: number; doors: number[]; vents: number[]; col?: number; from: number; to: number };
}

const CREAM = 0xf0eadc, DARK = 0x2b2c28, RED = 0xb8221e;
const BLOCKS: Block[] = [
  {
    units: ["w553610430", "w553610431", "w553610432", "w553610433", "w553610434", "w553610435",
      "w800167150", "w555850418", "w555850419", "w555850420", "w555850421", "w555850422", "w555850423"],
    eaves: [[628.3, 130.1], [641.1, 130.1], [641.1, 99.8], [665.8, 99.8], [665.8, 135.9], [688.7, 135.9], [688.7, 157.8], [632.8, 157.8], [628.3, 153.3]],
    signs: [
      ["S", 157.8, 631, 643, 0x328450], ["S", 157.8, 643, 648.6, 0x653368], ["S", 157.8, 648.6, 659, 0x201e1d],
      ["S", 157.8, 659, 664.8, CREAM], ["S", 157.8, 664.8, 670, 0x224389], ["S", 157.8, 670, 688.7, RED],
      ["E", 688.7, 135.9, 157.8, RED], ["N", 135.9, 665.8, 688.7, RED],
      ["E", 665.8, 99.8, 111.8, CREAM], ["E", 665.8, 111.8, 119, 0xbb2c24], ["E", 665.8, 119, 135.9, CREAM],
      ["N", 99.8, 641.1, 665.8, DARK], ["W", 641.1, 99.8, 111.8, 0x42241a], ["W", 641.1, 111.8, 125.8, 0xbb2c24],
      ["W", 641.1, 125.8, 130.1, 0x223026], ["N", 130.1, 628.3, 641.1, CREAM],
      ["W", 628.3, 130.1, 142.7, CREAM], ["W", 628.3, 142.7, 155.1, 0x328450],
    ],
    roofs: [[[628.3, 135.9, 688.7, 157.8], 8.85], [[641.1, 99.8, 665.8, 156.2], 9.3], [[628.3, 130.1, 643, 147], 7.1]],
    gables: [[0, "S", 656, 11, 8.6], [1, "E", 119, 13.8, 9.15], [1, "W", 119, 13.8, 9.15]],
    dormers: [[0, "S", 642.5], [0, "S", 648], [0, "S", 670], [0, "S", 675.5], [1, "E", 107], [1, "E", 128.5], [1, "W", 107], [1, "W", 128.5]],
    roof: 0x5f5245, brick: 0xc2a680, frame: 0x9e2c26, gable: 0xded8c8,
    columns: [["S", 157.65, 636, 688.5], ["E", 688.5, 136, 157.6], ["N", 136, 666.2, 688.5], ["E", 665.5, 100.1, 136],
      ["W", 641.25, 100.1, 130.4], ["N", 130.4, 628.5, 641.2], ["W", 628.5, 130.4, 150.5]],
    tower: [630.99, 155.14],
    rear: { side: "N", at: 102.2, doors: [646.8, 651.8, 658, 661.4], vents: [648.4, 653.6, 660, 663.4], from: 642.8, to: 664.2 },
  },
  {
    units: ["w553610427", "w553610428", "w553610429", "w555850424"],
    eaves: [[699.8, 97.1], [756.8, 97.1], [756.8, 122.6], [763.6, 122.6], [763.6, 139], [745.5, 139], [745.5, 143.7], [734, 143.7], [730.2, 139.9], [730.2, 121.7], [699.8, 121.7]],
    signs: [
      ["W", 699.8, 97.1, 121.7, 0xe4dfcf, 0xc23430], ["S", 121.7, 699.8, 710, 0xe4dfcf, 0xc23430], ["S", 121.7, 710, 721.2, 0xdfc856],
      ["S", 121.7, 721.2, 727.3, 0x222022], ["S", 121.7, 727.3, 730.2, 0x23619b], ["W", 730.2, 121.7, 141.5, 0x23619b],
      ["S", 143.7, 732.7, 745.5, 0x23619b], ["N", 97.1, 699.8, 756.8, DARK], ["E", 756.8, 97.1, 122.6, DARK],
      ["N", 122.6, 756.8, 763.6, DARK], ["E", 763.6, 122.6, 139, DARK],
    ],
    roofs: [[[699.8, 97.1, 756.8, 121.7], 7.75], [[730.2, 98, 756.8, 143.7], 7.75], [[745.5, 121, 763.6, 139], 6.7]],
    gables: [[0, "S", 715.6, 11, 8]],
    dormers: [[0, "S", 725], [0, "W", 108], [1, "W", 126.5]],
    roof: 0x5f5245, brick: 0xc2a680, frame: 0x4a4640, gable: 0xded8c8,
    columns: [["S", 121.4, 700.1, 730.4], ["W", 700.1, 97.4, 121.4], ["W", 730.4, 121.4, 137.5]],
    tower: [732.67, 141.48],
    rear: { side: "N", at: 97.8, doors: [706, 712.5, 720, 726, 740, 749.8], vents: [708, 714.4, 722, 728, 741.8, 751.6], col: 0xb0a67d, from: 702.4, to: 756.2 },
  },
  {
    units: ["w147349533", "w1286020912", "w1286020911"],
    eaves: [[743.2, 138.6], [802.1, 138.6], [802.1, 158.4], [743.2, 158.4]],
    signs: [
      ["W", 743.2, 138.6, 143, CREAM], ["W", 743.2, 143, 158.4, 0x24262a], ["S", 158.4, 743.2, 767, 0x24262a],
      ["S", 158.4, 767, 802.1, 0x185444], ["E", 802.1, 152.5, 158.4, 0x185444], ["E", 802.1, 138.6, 152.5, 0xd8c9a3],
      ["N", 138.6, 743.2, 802.1, 0xd8c9a3],
    ],
    roofs: [[[743.2, 138.6, 802.1, 158.4], 7.5]],
    gables: [[0, "S", 772.4, 11.6, 7.75]],
    dormers: [[0, "S", 757], [0, "S", 762.6], [0, "S", 784.5], [0, "S", 790], [0, "W", 147.5]],
    roof: 0x6a5a49, brick: 0xc4a478, frame: 0x2c3036, gable: 0x1c4a42,
    columns: [["S", 158, 743.6, 801.7], ["W", 743.45, 143.5, 158]],
    rear: { side: "N", at: 138.9, doors: [770, 796], vents: [776.8, 780.5, 785.8, 792.5], from: 763, to: 801.5 },
  },
];
export const PLAZA_UNITS = new Set(BLOCKS.flatMap(b => b.units));
const SOFFIT = 2.78, EAVE = 3.5;

const NORMAL: Record<Side, Vec2> = (() => {
  const [e, n] = site(0, 0), [x, y] = site(1, 0), [u, v] = site(0, 1);
  const unit = (a: number, b: number): Vec2 => [a / Math.hypot(a, b), b / Math.hypot(a, b)];
  const E = unit(x - e, y - n), S = unit(u - e, v - n);
  return { E, S, W: [-E[0], -E[1]], N: [-S[0], -S[1]] };
})();
const onSide = (side: Side, face: number, along: number): Vec2 =>
  side === "N" || side === "S" ? site(along, face) : site(face, along);
const rectRing = ([x0, z0, x1, z1]: Rect): Vec2[] => ensureCCW([site(x0, z0), site(x1, z0), site(x1, z1), site(x0, z1)]);

// Fractions along each counterclockwise wall, starting at the left jamb
// as seen from outside. An empty list is a display window. Unlisted returns
// and loading walls stay brick. Preserve both entrances on the noodle shop.
const shopFronts: Record<string, Record<number, number[]>> = {
  w553610430: { 2: [0.1], 3: [0.16] },
  w553610431: { 0: [0.76] },
  w553610432: { 0: [0.62, 0.88] },
  w553610433: { 0: [0.21] },
  w553610434: { 0: [0.74], 2: [0.74] },
  w553610435: { 0: [0.27, 0.41], 1: [0.14], 2: [] },
  w800167150: { 2: [], 3: [0.17, 0.7] },
  w555850418: { 5: [0.3] },
  w555850423: { 3: [0.61] },
  w555850422: { 2: [0.52] },
  w555850419: { 0: [0], 2: [1], 3: [], 6: [] },
  w555850420: { 2: [0.37] },
  w555850421: { 2: [0.28] },
  w553610427: { 2: [], 3: [0.7] },
  w553610428: { 0: [0.82] },
  w553610429: { 0: [0.47] },
  w555850424: { 0: [0.48], 1: [0.12, 0.9], 2: [] },
  // Parcel divisions differ from the shop partitions. The claw arcade
  // starts on the tea shop parcel and the arched dining room occupies
  // the next frontage, with the pub and terrace continuing east.
  w147349533: { 1: [0.84], 2: [0.48, 0.86] },
  w1286020912: { 0: [0.38, 0.62, 0.9] },
  w1286020911: { 1: [] },
};

/** One floor level per block, clear of the ground around all its units. */
function floorLevel(block: Block, buildings: Building[], terrain: Terrain): { floor: number; low: number } {
  let floor = -Infinity, low = Infinity;
  for (const b of buildings) {
    if (!block.units.includes(b.id)) continue;
    const { minY, maxY } = ringTerrainRange(b.footprint, terrain);
    floor = Math.max(floor, maxY + 0.04);
    low = Math.min(low, minY - 2.4);
  }
  return { floor, low };
}

export function buildPlaza(buildings: Building[], b: EastBuckets, terrain: Terrain, pavement: PavementIndex): void {
  const units = buildings.filter(u => PLAZA_UNITS.has(u.id));
  for (const block of BLOCKS) {
    const { floor, low } = floorLevel(block, units, terrain);
    if (floor === -Infinity) continue;
    const doors: Vec2[] = [];
    for (const unit of units) if (block.units.includes(unit.id)) buildUnit(unit, block, floor, low, b, terrain, units, pavement, doors);
    buildRoof(block, floor, b);
    buildColonnade(block, floor, low, doors, b, pavement);
    buildRear(block, floor, b, terrain);
  }
  buildClockTower(BLOCKS[0].tower!, 0x328450, true, floorLevel(BLOCKS[0], units, terrain).floor, b, terrain);
  buildClockTower(BLOCKS[1].tower!, 0x23619b, false, floorLevel(BLOCKS[1], units, terrain).floor, b, terrain);
  buildLamp(b, terrain);
}

function buildUnit(b: Building, block: Block, baseY: number, foundY: number, buckets: EastBuckets, terrain: Terrain,
  units: Building[], pavement: PavementIndex, doorways: Vec2[]): void {
  const ccw = ensureCCW(b.footprint);
  const brick = color(block.brick), frame = color(b.id === "w1286020911" ? 0x1e4a3c : block.frame), glass = color(0x9aa79f);
  const arcade = b.id === "w1286020912", terraceUnit = b.id === "w1286020911";
  const lowRow = arcade || terraceUnit || b.id === "w147349533";
  addRingWalls(buckets.brick, ccw, foundY, baseY + EAVE, brick, 4, 3);

  ccw.forEach((a, i) => {
    const c = ccw[(i + 1) % ccw.length];
    const dx = c[0] - a[0], dy = c[1] - a[1], len = Math.hypot(dx, dy);
    const nx = dy / len, ny = -dx / len, mid: Vec2 = [(a[0] + c[0]) / 2, (a[1] + c[1]) / 2];
    if (len < 3.4 || units.some(u => u !== b && (distSqToRing(...mid, u.footprint) < 0.49 || pointInRing(...mid, u.footprint)))) return;
    const doors = shopFronts[b.id]?.[i];
    if (!doors) return;
    const pad = Math.min(0.65 / len, 0.09);
    // The tea shop's end of the arcade front is red brick.
    if (b.id === "w147349533" && nx * NORMAL.S[0] + ny * NORMAL.S[1] > 0.9) {
      addWallBand(buckets.brick, a, c, 0, 0.52, foundY, baseY + SOFFIT, 0.03, color(0x945243), 4, 3);
    }
    for (const t of doors) {
      const e = a[0] + t * dx, n = a[1] + t * dy;
      const y = terrain.heightAt(e, n) + terrain.parkingLift;
      const double = (arcade && t > 0.85) || (b.id === "w147349533" && i === 2 && t < 0.5);
      const width = double ? 1.92 : 1.1;
      doorways.push([e, n]);
      entrancePad(pavement, e, n, nx, ny, width / 2 + 0.42);
      addWallBox(buckets.trim, e + nx * 0.15, n + ny * 0.15, nx, ny, y - 0.15, y + 2.48, width + 0.22, 0.16, frame);
      addWallBox(buckets.glass, e + nx * 0.24, n + ny * 0.24, nx, ny, y + 0.08, y + 2.16, width, 0.06, glass);
      addWallBox(buckets.trim, e + nx * 0.29, n + ny * 0.29, nx, ny, y + 0.9, y + 0.97, width, 0.05, frame);
    }
    // Window groups fill the bays between brick piers.
    const sill = lowRow ? 0.18 : b.id === "w553610432" ? 0.61 : 0.47, head = 2.51;
    const glazed = terraceUnit ? 0.4 : 1; // The pub's east end is blank.
    const bays = arcade ? 1 : Math.max(1, Math.round(len * glazed / 5.6));
    for (let k = 0; k < bays; k++) {
      let t0 = k ? k / bays * glazed + 0.32 / len : pad, t1 = k < bays - 1 ? (k + 1) / bays * glazed - 0.32 / len : glazed - pad;
      // Move a pier aside where it would cross a door.
      if (doors.some(d => Math.abs(d - k / bays) * len < 1.05)) t0 = Math.max(pad, k / bays);
      if (doors.some(d => Math.abs(d - (k + 1) / bays) * len < 1.05)) t1 = Math.min(1 - pad, (k + 1) / bays);
      addWallBand(buckets.trim, a, c, t0 - 0.06 / len, t1 + 0.06 / len, baseY + sill - 0.06, baseY + head + 0.06, 0.05, frame, 3, 3);
      addWallBand(buckets.glass, a, c, t0, t1, baseY + sill, baseY + head, 0.1, glass, 3, 2.6);
      const panes = Math.max(2, Math.round((t1 - t0) * len / 1.5));
      for (let m = 1; m < panes; m++) {
        const t = t0 + (t1 - t0) * m / panes;
        if (doors.some(d => Math.abs(d - t) * len < 0.65)) continue;
        addWallBox(buckets.trim, a[0] + dx * t + nx * 0.11, a[1] + dy * t + ny * 0.11, nx, ny, baseY + sill, baseY + head, 0.06, 0.05, frame);
      }
    }
    if (arcade) {
      buildArches(buckets, (u, h, d) => [a[0] + dx / len * u + nx * d, baseY + h, -(a[1] + dy / len * u + ny * d)], [nx, ny], len, baseY, foundY, brick);
    }
  });
}

/** Three arches on brick bases frame the dining room doors. */
function buildArches(b: EastBuckets, vertex: (u: number, h: number, depth: number) => [number, number, number],
  [nx, ny]: Vec2, len: number, baseY: number, foundY: number, brick: THREE.Color): void {
  const span = len * 0.12, green = color(0x1c4a42);
  for (let i = 0; i <= 3; i++) {
    const [e, , z] = vertex(len * 0.32 + i * span, 0, 0.62);
    addWallBox(b.brick, e, -z, nx, ny, foundY, baseY + 0.6, 0.78, 0.78, color(0xa6503a));
    addWallBox(b.brick, e, -z, nx, ny, baseY + 0.6, baseY + SOFFIT, 0.6, 0.6, brick);
    if (i === 3) break;
    const centre = len * 0.32 + (i + 0.5) * span;
    const curve = (k: number, depth: number) =>
      vertex(centre - (span / 2 - 0.3) * Math.cos(k * Math.PI / 10), 1.62 + 1.02 * Math.sin(k * Math.PI / 10), depth);
    for (let k = 0; k < 10; k++) {
      const l = curve(k, 0.92), r = curve(k + 1, 0.92);
      b.brick.quad(l, r, [r[0], baseY + SOFFIT, r[2]], [l[0], baseY + SOFFIT, l[2]], brick);
      b.trim.quad(l, curve(k, 0.32), curve(k + 1, 0.32), r, green);
    }
  }
}

/** Copy triangles, keeping the part with dot(p - centre, normal) <= limit. */
function clipInto(to: Accum, from: Accum, centre: Vec2, normal: Vec2, limit: number): void {
  type Point = { p: number[]; n: number[]; t: number[]; c: number[] };
  const side = ({ p }: Point) => (p[0] - centre[0]) * normal[0] + (-p[2] - centre[1]) * normal[1] - limit;
  const mix = (a: number[], b: number[], t: number) => a.map((v, i) => v + (b[i] - v) * t);
  const fPos = from.pos, fNorm = from.norm, fUv = from.uv, fCol = from.col;
  for (let i = 0; i < from.count; i += 3) {
    const tri = [i, i + 1, i + 2].map((k): Point => ({
      p: [fPos[3 * k], fPos[3 * k + 1], fPos[3 * k + 2]],
      n: [fNorm[3 * k], fNorm[3 * k + 1], fNorm[3 * k + 2]],
      t: [fUv[2 * k], fUv[2 * k + 1]],
      c: [fCol[3 * k], fCol[3 * k + 1], fCol[3 * k + 2]],
    }));
    const kept: Point[] = [];
    tri.forEach((q, k) => {
      const r = tri[(k + 1) % 3], a = side(q), d = side(r);
      if (a <= 0) kept.push(q);
      if (a * d < 0) { const f = a / (a - d); kept.push({ p: mix(q.p, r.p, f), n: q.n, t: mix(q.t, r.t, f), c: q.c }); }
    });
    for (let k = 1; k < kept.length - 1; k++) for (const q of [kept[0], kept[k], kept[k + 1]]) {
      to.v(q.p[0], q.p[1], q.p[2], q.n[0], q.n[1], q.n[2], q.t[0], q.t[1], q.c[0], q.c[1], q.c[2]);
    }
  }
}

function buildRoof(block: Block, floor: number, b: EastBuckets): void {
  const roof = color(block.roof), strip = color(0xd8c9a3), face = color(block.gable), lines = color(0xb9b3a4);
  const [tx, tz] = block.tower ?? [0, 0], cut: Vec2 = [(NORMAL.S[0] + NORMAL.W[0]) * Math.SQRT1_2, (NORMAL.S[1] + NORMAL.W[1]) * Math.SQRT1_2];
  addSoffit(b.panel, ensureCCW(block.eaves.map(p => site(...p))), floor + SOFFIT + 0.02, color(0x7a7a5c));
  for (const [side, plane, from, to, col, stripe] of block.signs) {
    const [nx, ny] = NORMAL[side], p = onSide(side, plane, (from + to) / 2), width = to - from;
    // Trim stops inside the board so the two backs never share a plane.
    const slab = (acc: Accum, y0: number, y1: number, out: number, c: THREE.Color) => {
      const back = out ? -0.18 : -0.24, mid = (out + back) / 2;
      addWallBox(acc, p[0] + nx * mid, p[1] + ny * mid, nx, ny, floor + y0, floor + y1, width - (out ? 0.02 : 0), out - back, c);
    };
    slab(b.panel, SOFFIT, EAVE - 0.08, 0, color(col));
    slab(b.trim, SOFFIT - 0.05, SOFFIT + 0.05, 0.05, strip);
    slab(b.trim, EAVE - 0.09, EAVE + 0.02, 0.09, strip);
    if (stripe) slab(b.trim, SOFFIT + 0.28, SOFFIT + 0.42, 0.03, color(stripe));
  }
  const shells = block.roofs.map(([rect, ridge]) => {
    const roofing = { ...b, roof: new Accum(), trim: new Accum() };
    addRidgeRoof(roofing, rectRing(rect), floor + EAVE, floor + ridge, roof, { over: 0.14 });
    // The corner under a clock tower stops at its walls.
    const limit = Math.hypot(rect[0] - tx, rect[3] - tz) < 6 ? 0.6 : Infinity;
    clipInto(b.roof, roofing.roof, site(tx, tz), cut, limit);
    clipInto(b.trim, roofing.trim, site(tx, tz), cut, limit);
    return new Shell(rectRing(rect));
  });
  const along = (shell: Shell, side: Side, at: number) => {
    const [x0, z0, x1, z1] = block.roofs[shells.indexOf(shell)][0];
    return shell.along(side, onSide(side, side === "N" ? z0 : side === "S" ? z1 : side === "E" ? x1 : x0, at));
  };
  for (const [i, side, at, width, peak] of block.gables) {
    const shell = shells[i], u = along(shell, side, at), half = width / 2;
    shell.gable(b, b.siding, side, [u - half, u + half], floor + EAVE, floor + peak, 0.06, 9.5, face, roof, 0.22);
    // Lapped boards, narrower towards the peak.
    for (let y = EAVE + 0.7; y < peak - 0.6; y += 0.7) {
      const w = width * (1 - (y - EAVE) / (peak - EAVE)) - 0.3;
      if (w > 0.5) shell.box(b.trim, side, u, 0.08, floor + y, floor + y + 0.05, w, 0.04, block.gable === 0x1c4a42 ? color(0x2b6257) : lines);
    }
  }
  for (const [i, side, at] of block.dormers) {
    const shell = shells[i], u = along(shell, side, at);
    const [rect, ridge] = block.roofs[i], run = Math.min(rect[2] - rect[0], rect[3] - rect[1]) / 2;
    const back = 0.85 * run / (ridge - EAVE), y = floor + EAVE + 0.7;
    shell.box(b.siding, side, u, -back - 1.3, y, y + 1.55, 1.62, 2.6, color(0xe2dccb));
    shell.gable(b, b.siding, side, [u - 0.81, u + 0.81], y + 1.55, y + 2.25, 0.01 - back, back + 2.9, color(0xe2dccb), roof, 0.14);
    shell.box(b.trim, side, u, 0.02 - back, y + 0.22, y + 1.44, 1.16, 0.06, color(0xf0ece2));
    for (const du of [-0.27, 0.27]) for (const dy of [0.3, 0.86]) {
      shell.box(b.glass, side, u + du, 0.06 - back, y + dy, y + dy + 0.5, 0.48, 0.04, color(0x5c625c));
    }
  }
}

function buildColonnade(block: Block, floor: number, low: number, doors: Vec2[], b: EastBuckets, pavement: PavementIndex): void {
  const brick = color(block.brick), cap = color(block.brick).multiplyScalar(1.08);
  const placed: Vec2[] = [];
  for (const [side, plane, from, to] of block.columns) {
    const [nx, ny] = NORMAL[side], count = Math.max(1, Math.round((to - from) / 6));
    for (let k = 0; k <= count; k++) {
      // Leave clear space in front of every door and along the walk.
      const p = [0, 0.7, -0.7, 1.4, -1.4].map(d => onSide(side, plane, Math.max(from, Math.min(to, from + (to - from) * k / count + d))))
        .find(([e, n]) => doors.every(([x, y]) => Math.abs((x - e) * ny - (y - n) * nx) > 0.95 || Math.hypot(x - e, y - n) > 5) &&
          (pavement.nearestPathMask(e, n, MASK_WALKWAY, 2)?.dist ?? 9) > 0.47);
      if (!p || placed.some(q => Math.hypot(q[0] - p[0], q[1] - p[1]) < 2)) continue;
      placed.push(p);
      addWallBox(b.brick, ...p, nx, ny, low + 1.5, floor + 2.35, 0.44, 0.44, brick);
      addWallBox(b.trim, ...p, nx, ny, floor + 2.35, floor + 2.56, 0.56, 0.56, cap);
      addWallBox(b.trim, ...p, nx, ny, floor + 2.56, floor + SOFFIT, 0.68, 0.68, cap);
    }
  }
}

function buildRear(block: Block, floor: number, b: EastBuckets, terrain: Terrain): void {
  const { side, at, doors, vents, col, from, to } = block.rear, [nx, ny] = NORMAL[side];
  const wall = (along: number, out: number): Vec2 => {
    const [e, n] = onSide(side, at, along);
    return [e + nx * out, n + ny * out];
  };
  if (col) {
    const step = (to - from) / Math.ceil((to - from) / 6);
    for (let x = from; x < to - 0.1; x += step) {
      addWallBox(b.panel, ...wall(x + step / 2, 0.02), nx, ny, floor - 1.2, floor + SOFFIT, step, 0.24, color(col));
    }
  }
  for (const x of doors) {
    const y = terrain.heightAt(...wall(x, 0.4)) + terrain.parkingLift;
    addWallBox(b.trim, ...wall(x, 0.14), nx, ny, y - 0.1, y + 2.2, 1.14, 0.16, color(0x5a534c));
    addWallBox(b.trim, ...wall(x, 0.2), nx, ny, y, y + 2.1, 0.96, 0.12, color(0x8d8278));
    addWallBox(b.trim, ...wall(x, 0.35), nx, ny, y + 2.36, y + 2.42, 1.4, 0.5, color(0x2f302e));
  }
  for (const x of vents) {
    addWallBox(b.trim, ...wall(x, 0.16), nx, ny, floor + 1.55, floor + 2.02, 0.86, 0.14, color(0xcfc8b4));
    for (const h of [1.65, 1.8]) addWallBox(b.trim, ...wall(x, 0.2), nx, ny, floor + h, floor + h + 0.06, 0.66, 0.1, color(0x4c4a44));
  }
}

/** Clock tower set diagonally across a corner, open at its arched base. */
function buildClockTower([x, z]: [number, number], sign: number, clock: boolean, floor: number, b: EastBuckets, terrain: Terrain): void {
  const brick = color(0xc2a680), red = color(0x9a5138), half = 2.15, pier = 0.8, spring = 1.75, crown = 2.95, top = 11.05;
  const [ce, cn] = site(x, z), root = Math.SQRT1_2;
  const across = (p: Vec2, q: Vec2): Vec2 => [(p[0] + q[0]) * root, (p[1] + q[1]) * root];
  const { N, E, S, W } = NORMAL, front = across(S, W), sides = [front, across(S, E), across(N, E), across(N, W)];
  const corner = (r: number): Vec2[] => ensureCCW([S, E, N, W].map(([u, v]): Vec2 => [ce + u * r / root, cn + v * r / root]));
  for (const [e, n] of corner(half - pier / 2)) {
    addWallBox(b.brick, e, n, ...front, terrain.heightAt(e, n) - 0.6, floor + 3.2, pier, pier, brick);
  }
  addRingWalls(b.brick, corner(half), floor + 3.15, floor + top, brick, 4, 3);
  addSoffit(b.panel, corner(half), floor + 3.15, color(0x8c7657));
  sides.forEach(([nx, ny], i) => {
    const e = ce + nx * half, n = cn + ny * half, open = half - pier;
    const at = (u: number, y: number, out: number): [number, number, number] =>
      [e - ny * u + nx * out, floor + y, -(n + nx * u + ny * out)];
    const arc = (k: number, r = 1): [number, number] =>
      [-open * r * Math.cos(k * Math.PI / 10), spring + (crown - spring) * r * Math.sin(k * Math.PI / 10)];
    for (let k = 0; k < 10; k++) {
      const [u, y] = arc(k), [v, w] = arc(k + 1), [s, h] = arc(k, 1.14), [t, g] = arc(k + 1, 1.14);
      b.brick.quad(at(u, y, 0), at(v, w, 0), at(v, 3.2, 0), at(u, 3.2, 0), brick);
      b.brick.quad(at(u, 3.2, -pier), at(v, 3.2, -pier), at(v, w, -pier), at(u, y, -pier), brick);
      b.brick.quad(at(v, w, 0), at(u, y, 0), at(u, y, -pier), at(v, w, -pier), brick);
      b.trim.quad(at(u, y, 0.03), at(v, w, 0.03), at(t, Math.min(g, 3.18), 0.03), at(s, Math.min(h, 3.18), 0.03), red);
    }
    for (const y of [3.3, 6.5, 9.15]) addWallBox(b.trim, e + nx * 0.02, n + ny * 0.02, nx, ny, floor + y, floor + y + 0.17, 2 * half + 0.08, 0.08, red);
    if (i) return;
    // Sign panel and clock face the corner. The market keeps an empty ring.
    addWallBox(b.trim, e + nx * 0.03, n + ny * 0.03, nx, ny, floor + 3.68, floor + 5.56, 1.8, 0.1, color(0x3f4038));
    addWallBox(b.panel, e + nx * 0.07, n + ny * 0.07, nx, ny, floor + 3.76, floor + 5.48, 1.64, 0.1, color(sign));
    const disc = (r: number, out: number, col: THREE.Color) => {
      const rim = (k: number) => at(r * Math.cos(k * Math.PI / 6), 9.25 + r * Math.sin(k * Math.PI / 6), out);
      for (let k = 0; k < 12; k++) b.trim.tri(at(0, 9.25, out), rim(k), rim(k + 1), col);
    };
    disc(0.74, 0.14, red);
    disc(0.6, 0.16, clock ? color(0xf2ede0) : brick);
    if (clock) for (const [u, y0, y1, w] of [[0, 9.25, 9.72, 0.07], [0.14, 9.2, 9.27, 0.34]]) {
      const [he, , hz] = at(u, 0, 0.17);
      addWallBox(b.trim, he, -hz, nx, ny, floor + y0, floor + y1, w, 0.03, color(0x2a2a28));
    }
  });
  addRidgeRoof(b, corner(half + 0.2), floor + top, floor + 13.2, color(0x5f5245), { over: 0, fascia: color(0xd8d2c0) });
}

/** Green three-globe lamp beside the pub terrace. */
function buildLamp(b: EastBuckets, terrain: Terrain): void {
  const [e, n] = site(778.2, 160.9), y = terrain.heightAt(e, n), green = color(0x1e4a3c);
  addPrism(b.trim, e, n, y - 0.1, y + 0.5, 0.17, 0.1, 6, green);
  addPrism(b.trim, e, n, y + 0.5, y + 3.3, 0.06, 0.05, 6, green);
  addWallBox(b.trim, e, n, ...NORMAL.S, y + 2.85, y + 2.92, 1.1, 0.06, green);
  for (const [d, h] of [[-0.52, 2.92], [0.52, 2.92], [0, 3.3]]) {
    const p: Vec2 = [e + NORMAL.E[0] * d, n + NORMAL.E[1] * d];
    addPrism(b.glow, ...p, y + h, y + h + 0.32, 0.11, 0.17, 7, color(0xf5efdc));
  }
}
