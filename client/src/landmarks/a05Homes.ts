import type { Building, Vec2 } from "@wc/shared";
import type * as THREE from "three";
import { a05Entries } from "../a05Access";
import {
  CLAYFIELD_DECK, GALLERY, rowPoint, site, WCRI_BAY, WCRI_ENDS, WCRI_FACE, WCRI_ROWS, WCRI_SHED,
} from "../a05Site";
import type { Obstacle } from "../collision";
import type { Terrain } from "../terrain";
import { addFlatCap, addRingWalls, addRoofCoping, ringTerrainRange, type Accum, type EastBuckets } from "./eastShared";
import { UNDERCROFTS } from "../a05Site";
import { addPrism, addRidgeRoof, addSoffit, clipRing, color, Shell, type Side, type Span } from "./a05Shell";
import { LESTER_HOMES, type Tone } from "./a05HomeSpecs";

const pane = color(0x807d72), teal = color(0x71969c), white = color(0xe9e5da), frame = color(0xcfc8ba), rail = color(0x9da3a4);
const iron = color(0x35373a), slate = color(0x47464c), shadow = color(0x3f403d);

const tones: Record<Tone, THREE.Color> = {
  brick: color(0x985747), clay: color(0xbd8a70), coral: color(0xb66350), buff: color(0xb9956f), pale: color(0xd2c9b5),
  cream: color(0xe0d9c5), sand: color(0xb9ab98), stone: color(0xb8aa98), sandy: color(0xc8baa0), tan: color(0xb2a48c),
  rear: color(0xc8bbaa), graphite: color(0x46494d), garage: color(0x77776f), white, grid: color(0x5a7182), arch: color(0x43535d), green: color(0x4e6e5f),
};

/** A short railing with one top bar, a low bar and slim posts. */
export function addRail(b: EastBuckets, a: Vec2, c: Vec2, y0: number, y1: number, height: number, col: THREE.Color, spacing = 1.1, post = 0.025): void {
  const dx = c[0] - a[0], dy = c[1] - a[1], length = Math.hypot(dx, dy);
  if (length < 0.1) return;
  const ox = -dy / length * 0.025, oy = dx / length * 0.025;
  for (const h of [height, height * 0.52]) {
    const p = (q: Vec2, y: number, side: number): [number, number, number] => [q[0] + ox * side, y, -(q[1] + oy * side)];
    const [lo0, lo1, hi0, hi1] = [y0 + h - 0.05, y1 + h - 0.05, y0 + h, y1 + h];
    b.trim.quad(p(a, lo0, -1), p(c, lo1, -1), p(c, hi1, -1), p(a, hi0, -1), col);
    b.trim.quad(p(c, lo1, 1), p(a, lo0, 1), p(a, hi0, 1), p(c, hi1, 1), col);
    b.trim.quad(p(a, hi0, -1), p(c, hi1, -1), p(c, hi1, 1), p(a, hi0, 1), col);
  }
  const count = Math.max(1, Math.round(length / spacing));
  for (let i = 0; i <= count; i++) {
    const t = i / count, y = y0 + (y1 - y0) * t;
    addPrism(b.trim, a[0] + dx * t, a[1] + dy * t, y - 0.08, y + height, post, post, 4, col, true);
  }
}

/** Raised door sill, including the outdoor steps where a home has them. */
function doorSill(id: string, terrain: Terrain): { door: Vec2; y: number } {
  const entry = a05Entries.find(e => e.id === id)!;
  return { door: entry.door, y: terrain.heightAt(...entry.door) + terrain.parkingLift + (entry.rise ?? 0) };
}

export function isLesterHome(id: string): boolean { return id in LESTER_HOMES; }

export function buildLesterHome(b: Building, buckets: EastBuckets, terrain: Terrain): void {
  const spec = LESTER_HOMES[b.id], s = new Shell(b.footprint);
  const { door, y: sill } = doorSill(b.id, terrain);
  const low = ringTerrainRange(s.ring, terrain).minY - 1.2, y = (h: number) => Math.max(low, sill + h);
  const brick = spec.wall === "brick" || spec.wall === "clay" || spec.wall === "buff";
  const walls = brick ? buckets.brick : buckets.panel;
  const wallCol = tones[spec.wall], roofCol = spec.roofCol ? tones[spec.roofCol] : slate;
  // An open ground floor sets the lower walls back below a soffit.
  const under = UNDERCROFTS[b.id], clear = under ? y(under[2]) : low;
  const lower = under ? new Shell(clipRing(s.ring, s.centre, s.normal(under[0]), s.half[under[0]] - under[1]), s) : s;
  if (under) {
    const [side, depth] = under, [nx, ny] = s.normal(side);
    addRingWalls(walls, lower.ring, low, clear, wallCol, 4, 3);
    addSoffit(buckets.trim, clipRing(s.ring, s.centre, [-nx, -ny], depth - s.half[side]), clear, tones.sand);
    const block = (u: number, out: number, y0: number, y1: number, w: number, d: number) =>
      s.box(buckets.panel, side, u, out, y0, y1, w, d, tones.sand);
    if (side === "W") {
      for (const z of [-22.1, -15.1, -7.4, -0.4, 6.9, 14.3, 21.8]) block(z, -0.23, low, clear, 0.85, 0.46);
      // Alternate bays are closed by a wall, tallest at the south end of the row.
      for (const [u, h] of [[-18.6, 0.83], [-3.9, 0.3], [10.6, 0.3]]) block(u, -0.15, low, y(h), 7, 0.3);
      for (const u of [-10.7, 13]) lower.rect(buckets.trim, side, [u - 0.6, u + 0.6], y(0), y(2.35), 0.1, iron);
      s.box(buckets.panel, "S", depth / 2 - s.half.W, -0.12, low, clear, depth, 0.24, tones.sand);
    } else block(13.7, -0.2, low, clear, 0.36, 0.36);
  }
  addRingWalls(walls, s.ring, clear, y(spec.eave), wallCol, 4, 3);

  // Openings sit clear of however many material layers the wall behind them has.
  const lift = (side: Side) => 0.012 * (spec.faces[side]?.walls.length ?? 0);
  const front = (acc: Accum, span: Span, y0: number, y1: number, off: number, col: THREE.Color) => s.rect(acc, "E", span, y0, y1, off + lift("E"), col);
  const width = (side: Side) => side === "E" || side === "W" ? s.half.N + s.half.S : s.half.E + s.half.W;
  for (const [side, face] of Object.entries(spec.faces) as [Side, NonNullable<(typeof spec.faces)[Side]>][]) {
    const k = width(side) / face.width;
    const span = (u0: number, u1: number): Span => [u0 * k, u1 * k];
    face.walls.forEach(([tone, u0, u1, y0, y1], i) => {
      const acc = tone === "brick" || tone === "clay" ? buckets.brick : tone === "garage" ? buckets.trim : buckets.panel;
      if (y(y1) > clear) s.rect(acc, side, span(u0, u1), Math.max(clear, y(y0)), y(y1), 0.025 + i * 0.012, tones[tone]);
      if (y(y0) < clear) lower.rect(acc, side, span(u0, u1), y(y0), Math.min(clear, y(y1)), 0.025 + i * 0.012, tones[tone]);
    });
    for (const { at, w, rows, h, c } of face.windows) for (const u of at) for (const r of rows) {
      if (under && y(r) < clear && lower.half[side] < s.half[side]) continue;
      const g = span(u - w / 2, u + w / 2), m = (g[0] + g[1]) / 2;
      const glass = c === "grid" || c === "arch" ? tones[c] : pane;
      s.window(buckets, side, g, y(r), y(r + h), glass, c ? white : frame, lift(side));
      if (c === "white" || c === "grid") {
        s.rect(buckets.trim, side, [m - 0.03, m + 0.03], y(r), y(r + h), 0.12 + lift(side), white);
        s.rect(buckets.trim, side, g, y(r + h * 0.6), y(r + h * 0.6 + 0.05), 0.12 + lift(side), white);
      }
    }
  }

  // Split an L-shaped house into its rear block and narrower front wing.
  const roofs: Vec2[][] = [];
  if (s.ring.length === 6) {
    const notch = s.ring.find((p, i) => {
      const a = s.ring[(i + 5) % 6], c = s.ring[(i + 1) % 6];
      return (p[0] - a[0]) * (c[1] - p[1]) - (p[1] - a[1]) * (c[0] - p[0]) < 0;
    })!;
    const [x, z] = s.normal("E"), at = (notch[0] - s.centre[0]) * x + (notch[1] - s.centre[1]) * z;
    roofs.push(clipRing(s.ring, s.centre, [x, z], at));
    // A front gable already covers the wing when the ridge runs along the street.
    if (spec.ridgeAxis !== "N") roofs.push(clipRing(s.ring, s.centre, [-x, -z], -at));
  } else roofs.push(s.ring);
  const deep = Math.max(...roofs.map(r => new Shell(r, s).half.N));
  for (const ring of roofs) {
    // Keep only the four outside corners of each block.
    const box = new Shell(ring);
    const corners: Vec2[] = [box.point("S", -box.half.W), box.point("S", box.half.E), box.point("N", -box.half.E), box.point("N", box.half.W)];
    if (spec.roof === "flat") {
      addFlatCap(buckets.roof, ring, y(spec.eave), color(0x6a6963), [], true, 10);
      addRoofCoping(buckets.trim, ring, y(spec.eave), 0.3, 0.3, iron);
    } else {
      const lower = roofs.length > 1 && box.half.N < deep - 0.5 ? 0.9 : 0;
      addRidgeRoof(buckets, corners, y(spec.eave), y(spec.ridge - lower), roofCol, {
        gable: spec.roof === "gable", ridge: spec.ridgeAxis && s.normal(spec.ridgeAxis), over: 0.6, end: 0.35,
        wall: walls, wallCol, fascia: white,
      });
    }
  }
  for (const [side, u0, u1, tone] of spec.gables ?? []) {
    const k = width(side) / (spec.faces[side]?.width ?? 1), half = (u1 - u0) * k / 2;
    s.gable(buckets, buckets.panel, side, [u0 * k, u1 * k], y(spec.eave - 0.02), y(spec.eave) + Math.min(2.1, half * 0.55), 0.12, 5, tones[tone], roofCol);
  }

  // Front door, surround and the porch that identifies each house.
  const u = s.along("E", door);
  const double = b.id === "w202840540" || b.id === "w204014209" || b.id === "w204014212" || b.id === "w204014203";
  const half = double ? 0.95 : 0.52;
  // The wide steps at 261 lead to a door on the left and a tall window.
  const leaf = b.id === "w204014209" ? u - 1.13 : u;
  if (leaf !== u) s.window(buckets, "E", [u + 0.25, u + 1.72], y(0.1), y(2.2), pane, frame, lift("E"));
  front(buckets.trim, [leaf - half - 0.12, leaf + half + 0.12], y(-0.1), y(2.3), 0.1, white);
  front(buckets.glass, [leaf - half, leaf + half], y(0.02), y(2.18), 0.14, teal);
  if (double) front(buckets.trim, [leaf - 0.04, leaf + 0.04], y(0.02), y(2.18), 0.17, white);
  const post = (at: number, out: number, y0: number, y1: number, r = 0.07, col = white) => {
    const [e, n] = s.point("E", at, out);
    addPrism(buckets.trim, e, n, y0, y1, r, r, 6, col, true);
  };
  const cover = (from: number, to: number, out: number, h: number, thick: number, col: THREE.Color) =>
    s.box(buckets.trim, "E", (from + to) / 2, out / 2, y(h), y(h + thick), to - from, out, col);
  const gabled = (halfWidth: number, h: number, peak: number, out: number, col: THREE.Color) => {
    s.gable(buckets, buckets.panel, "E", [u - halfWidth, u + halfWidth], y(h), y(peak), out, 0, col, roofCol, 0.18);
    s.box(buckets.trim, "E", u, out - 0.1, y(h - 0.22), y(h), halfWidth * 2, 0.2, white);
  };
  const ground = (at: number, out: number) => terrain.surfaceHeightAt(...s.point("E", at, out)) - 0.1;
  switch (b.id) {
    case "w202840540": {
      // Open balconies recede between the paired gables over a tall portal.
      s.box(buckets.panel, "E", u - 3.6, 0.3, low, y(6.1), 0.7, 0.6, tones.sand);
      s.box(buckets.panel, "E", u + 3.6, 0.3, low, y(6.1), 0.7, 0.6, tones.sand);
      s.box(buckets.panel, "E", u, 0.3, y(3.6), y(6.1), 6.6, 0.6, tones.sand);
      for (const at of [-1.75, 1.75]) s.window(buckets, "E", [u + at - 0.36, u + at + 0.36], y(0.85), y(1.85), pane, frame, lift("E"));
      for (const at of [-1.7, 1.7]) front(buckets.glass, [u + at - 0.95, u + at + 0.95], y(4), y(5.4), 0.68, pane);
      for (const h of [6.15, 9.05, 11.95, 14.9]) {
        front(buckets.trim, [u - 3.5, u + 3.5], y(h), y(h + 2.5), 0.09, shadow);
        for (const at of [-1.6, 1.6]) front(buckets.glass, [u + at - 0.7, u + at + 0.7], y(h + 0.1), y(h + 2.2), 0.12, pane);
        s.box(buckets.trim, "E", u, 0.45, y(h - 0.12), y(h + 0.04), 7.2, 0.9, white);
        addRail(buckets, s.point("E", u - 3.5, 0.84), s.point("E", u + 3.5, 0.84), y(h), y(h), 0.95, white, 0.9);
      }
      break;
    }
    case "w204014203":
      // Solid piers stand on both sides of the recessed doors.
      gabled(2.9, 2.75, 4.2, 1.2, tones.sand);
      for (const at of [-1.5, 1.5]) s.box(buckets.panel, "E", u + at, 0.45, low, y(2.6), 0.7, 0.9, tones.stone);
      for (const at of [-2.45, 2.45]) s.window(buckets, "E", [u + at - 0.4, u + at + 0.4], y(0.8), y(2.2), pane, frame, lift("E"));
      break;
    case "w204014205": cover(u - 1.85, u + 1.65, 1.7, 2.36, 0.12, tones.green); for (const at of [-1.75, 1.35]) post(u + at, 1.6, ground(u + at, 1.6), y(2.38)); break;
    case "w204014207":
      gabled(1.35, 2.45, 3.2, 1.5, white);
      for (const at of [-1.2, 1.2]) post(u + at, 1.4, ground(u + at, 1.4), y(2.3));
      break;
    case "w204014209": {
      // Thin curved steel canopy below the coral bay.
      const point = (i: number, out: number): [number, number, number] => {
        const t = i / 8 * 2 - 1, [e, n] = s.point("E", u + t * 2.9, out);
        return [e, y(3.65 - 0.65 * t * t), -n];
      };
      for (let i = 0; i < 8; i++) {
        buckets.trim.quad(point(i, 1.5), point(i + 1, 1.5), point(i + 1, 0.05), point(i, 0.05), iron);
        buckets.trim.quad(point(i, 0.05), point(i + 1, 0.05), point(i + 1, 1.5), point(i, 1.5), iron);
      }
      for (const at of [-2.8, 2.8]) post(u + at, 1.42, ground(u + at, 1.42), y(3.05), 0.05, iron);
      // The coral bay finishes in a shallow arch above the eave.
      const crest = (i: number, h: number): [number, number, number] => {
        const t = i / 8 * 2 - 1, [e, n] = s.point("E", -0.03 + t * 2.75, 0.7);
        return [e, y(13.35) + h * (1 - t * t), -n];
      };
      for (let i = 0; i < 8; i++) {
        buckets.panel.quad(crest(i, 0), crest(i + 1, 0), crest(i + 1, 1.05), crest(i, 1.05), tones.coral);
        buckets.trim.quad(crest(i, 1.05), crest(i + 1, 1.05), crest(i + 1, 1.22), crest(i, 1.22), white);
      }
      break;
    }
    case "w219954662": cover(-4.4, 0.6, 1.1, 2.55, 0.16, iron); break;
    case "w219954661": {
      const across: Span = [-s.half.S + 0.1, s.half.N - 0.1];
      s.gable(buckets, buckets.siding, "E", [across[0], across[1]], y(2.3), y(3.5), 2, 0.6, tones.buff, roofCol, 0.25);
      cover(...across, 2, 2.18, 0.12, white);
      for (const at of [across[0] + 0.1, u - 1.3, u + 1.3, across[1] - 0.1]) post(at, 1.85, terrain.heightAt(...s.point("E", at, 1.85)) - 0.2, y(2.2), 0.06, iron);
      for (const [from, to] of [[across[0], u - 1.05], [u + 1.05, across[1]]]) {
        s.box(buckets.trim, "E", (from + to) / 2, 0.95, terrain.heightAt(...s.point("E", (from + to) / 2, 1)) - 0.5, y(0), to - from, 1.9, tones.sand);
        addRail(buckets, s.point("E", from, 1.82), s.point("E", to, 1.82), y(0), y(0), 0.9, iron);
      }
      break;
    }
    case "w204014212":
      front(buckets.trim, [u - 1.75, u + 1.75], y(2.3), y(3.3), 0.09, white);
      front(buckets.glass, [u - 1.65, u + 1.65], y(2.4), y(3.2), 0.13, teal);
      cover(u - 1.95, u + 1.95, 1.05, 4.05, 0.18, white);
      addRail(buckets, s.point("E", u - 1.85, 0.98), s.point("E", u + 1.85, 0.98), y(4.2), y(4.2), 0.95, rail);
      break;
    case "w219954666": cover(u - 1.75, u + 1.45, 1.25, 2.4, 0.14, iron); break;
  }
  if (b.id === "w204014211") cover(-2, 5.6, 1.2, 2.45, 0.09, white);
  if (b.id === "w204014207") {
    // Covered side deck facing the drive.
    const out = 1.7, [from, to] = [-6.7, 1.9];
    s.box(buckets.trim, "S", (from + to) / 2, out / 2, y(2.75), y(2.93), to - from + 0.3, out + 0.2, slate);
    s.box(buckets.trim, "S", (from + to) / 2, out / 2, low, y(-0.1), to - from, out, tones.sand);
    for (const at of [from + 0.1, -2.6, -0.3, to - 0.1]) {
      const [e, n] = s.point("S", at, out - 0.1);
      addPrism(buckets.trim, e, n, y(-0.1), y(2.8), 0.06, 0.06, 4, white, true);
    }
    addRail(buckets, s.point("S", from, out - 0.1), s.point("S", -0.3, out - 0.1), y(-0.1), y(-0.1), 0.9, white);
    s.rect(buckets.trim, "S", [-0.5, 0.8], y(-0.1), y(2.2), 0.1 + lift("S"), white);
    s.rect(buckets.glass, "S", [-0.38, 0.68], y(0), y(2.1), 0.14 + lift("S"), teal);
  }
  if (b.id === "w204014211" || b.id === "w219954661") {
    const south = b.id === "w219954661";
    const [e, n] = s.point(south ? "S" : "W", south ? 0 : -1.4, south ? 0.05 : -4);
    buckets.brick.box(e, (y(0) + y(spec.ridge + 0.65)) / 2, -n, 0.8, spec.ridge + 0.65, 0.7, Math.atan2(s.normal("E")[1], s.normal("E")[0]), tones.brick, 2, 2);
  }
}

/** Kershaw, Carver and Clayfield: four apartment modules stepping up the hill. */
export function buildWcriRow(b: Building, buckets: EastBuckets, terrain: Terrain): Obstacle[] {
  const row = WCRI_ROWS.find(r => r.id === b.id)!, clay = b.id === "w133945831";
  const lower = clay ? color(0xe2ded1) : b.id === "w133945830" ? color(0x9c5a44) : color(0xb8986b);
  const pale = color(0xe2ded1), plinth = color(0x8c806e), roofCol = color(0x45413d), red = color(0xa62a2b);
  const bay = clay ? color(0x87886a) : lower, niche = clay ? bay : color(0xb8986b);
  const [e0, n0] = site(...rowPoint(row, 0, 0)), [e1, n1] = site(...rowPoint(row, 1, 0));
  const axis: Vec2 = [e1 - e0, n1 - n0], span = Math.hypot(...axis);
  axis[0] /= span; axis[1] /= span;
  const low = ringTerrainRange(b.footprint, terrain).minY - 1.2;
  const obstacles: Obstacle[] = [];

  row.modules.forEach(([centre, floor, jog], i) => {
    const ends: Span = [WCRI_ENDS[i], WCRI_ENDS[i + 1]];
    const corner = (u: number, v: number) => site(...rowPoint(row, u, jog + v));
    const ring = [corner(ends[0], WCRI_FACE), corner(ends[1], WCRI_FACE), corner(ends[1], -WCRI_FACE), corner(ends[0], -WCRI_FACE)];
    const s = new Shell(ring, undefined, axis), y = (h: number) => floor + h;
    const rise = clay ? 1 : 0;
    addRingWalls(buckets.brick, s.ring, low, y(clay ? -0.6 : -0.9), plinth, 4, 3);
    addRingWalls(buckets.siding, s.ring, y(clay ? -0.6 : -0.9), y(4.1), lower, 4, 3);
    addRingWalls(buckets.siding, s.ring, y(4.1), y(9.1 + rise), pale, 4, 3);
    addRidgeRoof(buckets, s.ring, y(9.1 + rise), y(11.6 + rise), roofCol, { gable: true, ridge: axis, over: 0.8, end: i % 3 === 0 ? 0.45 : 0.2, wall: buckets.siding, wallCol: pale });

    for (const side of ["S", "N"] as const) {
      const at = (centre - (ends[0] + ends[1]) / 2) * (side === "S" ? 1 : -1);
      const S = (a: number, c: number): Span => [at + a, at + c];
      const door = !clay || side === "S", depth = WCRI_BAY - WCRI_FACE;
      if (!clay) s.rect(buckets.trim, side, [-11, 11], y(4.05), y(4.17), 0.025, slate);
      // Stair bay with its own gable, clear of the eave.
      const top = 9.4 + rise * 0.95;
      s.box(buckets.siding, side, at, depth / 2, low, y(top), 3.1, depth, bay);
      s.gable(buckets, buckets.siding, side, S(-1.55, 1.55), y(top), y(top + 1), depth, 2.4, bay, roofCol, 0.22);
      const rows = clay ? door ? [6.1, 8.7] : [3.4, 6.1, 8.7] : [5, 7.7];
      for (const h of rows) for (const u of [-0.63, 0.63]) {
        s.rect(buckets.glass, side, S(u - 0.5, u + 0.5), y(h), y(h + 1.02), depth + 0.05, pane);
      }
      const box = (u: number, out: number, y0: number, y1: number, w: number, d: number, col: THREE.Color) =>
        s.box(buckets.trim, side, at + u, out, y(y0), y(y1), w, d, col);
      if (door) {
        s.rect(buckets.trim, side, S(-1.3, 1.3), y(-0.02), y(2.2), depth + 0.04, white);
        s.rect(buckets.glass, side, clay ? S(-0.95, 0.95) : S(-0.95, -0.12), y(0.05), y(2.05), depth + 0.08, teal);
        if (clay) {
          box(0, depth + 0.1, 0, 2.05, 0.08, 0.06, white);
          for (const u of [-1.5, 1.5]) box(u, 1.35, -0.1, 2.3, 0.14, 0.14, bay);
          s.gable(buckets, buckets.siding, side, S(-1.62, 1.62), y(2.3), y(3.4), 1.45, 0, bay, roofCol, 0.15);
        } else {
          // Short red awning over each apartment entrance.
          const p = (u: number, out: number, h: number): [number, number, number] => {
            const [e, n] = s.point(side, at + u, out);
            return [e, y(h), -n];
          };
          buckets.trim.quad(p(-1.5, 1.35, 2.2), p(1.5, 1.35, 2.2), p(1.5, depth, 3), p(-1.5, depth, 3), red);
          buckets.trim.quad(p(-1.5, depth, 3), p(1.5, depth, 3), p(1.5, 1.35, 2.2), p(-1.5, 1.35, 2.2), red);
          buckets.trim.quad(p(-1.5, 1.35, 1.98), p(1.5, 1.35, 1.98), p(1.5, 1.35, 2.2), p(-1.5, 1.35, 2.2), red);
          for (const u of [-1.42, 1.42]) box(u, 1.28, -0.05, 2.1, 0.06, 0.06, iron);
        }
      }
      // Stacked recesses and projecting steel balconies flank the stairs.
      const levels = clay ? [0, 2.65, 5.3] : [-1, 1.7, 4.3];
      for (const flip of [-1, 1]) {
        const N = (a: number, c: number): Span => flip > 0 ? S(a, c) : S(-c, -a);
        s.rect(buckets.siding, side, N(1.6, 4.3), y(clay ? -0.6 : -1.1), y(clay ? 7.75 : 6.7), 0.05, niche);
        for (const h of levels) s.rect(buckets.trim, side, N(1.8, 4.12), y(h + 0.05), y(h + 2.08), 0.09, shadow);
        for (const h of clay ? [0, 2.65] : [1.6]) {
          box(flip * 3.8, 0.76, h - 0.12, h, 4.2, 1.5, rail);
          const corners = [[1.75, 0.08], [1.75, 1.45], [5.85, 1.45], [5.85, 0.08]].map(([u, o]) => s.point(side, at + flip * u, o));
          for (let k = 0; k < 3; k++) addRail(buckets, corners[k], corners[k + 1], y(h), y(h), 0.95, rail, 0.7);
        }
        // A shallow balcony closes the top recess.
        const h = levels[2];
        box(flip * 2.95, 0.5, h - 0.12, h, 2.7, 1, rail);
        const upper = [[1.6, 0.08], [1.6, 0.97], [4.27, 0.97], [4.27, 0.08]].map(([u, o]) => s.point(side, at + flip * u, o));
        for (let k = 0; k < 3; k++) addRail(buckets, upper[k], upper[k + 1], y(h), y(h), 0.95, rail, 0.7);
      }
      const base = clay ? 0.8 : -0.3;
      const single = (u: number, r: number) => s.window(buckets, side, S(u - 0.5, u + 0.5), y(base + r * 2.65), y(base + r * 2.65 + 1.02), pane, frame);
      for (const u of [-8.6, 8.75]) for (const r of [0, 1, 2, 3]) if (Math.abs(at + u) < 9.5) single(u, r);
      for (const [u, r] of [[-5.75, 1], [5.2, 1], [-5.75, 2], [5.2, 2], [-3, 3], [2.3, 3]]) single(u, r);
    }
    // Exposed end walls, including the higher part above a lower neighbour.
    for (const side of ["W", "E"] as const) {
      const end = side === "W" ? i === 0 : i === 3;
      if (!end) continue;
      const flip = side === "W" ? 1 : -1, base = clay ? 1.2 : 0;
      // Pale siding turns the corner and meets a tall masonry base.
      s.rect(buckets.siding, side, [-9, 9], y(-1), y(4.2), 0.03, pale);
      s.rect(buckets.brick, side, [-9, 9], low, y(clay ? 2 : 1.1), 0.05, plinth);
      for (const [u, h] of [[-3.2, 7.7], [3.2, 7.7], [-3.3, 5], [-0.7, 5], [2.9, 5], [-3.6, 2.4], [1.1, 2.4]]) {
        if (!clay && side === "E" && h < 3) continue;
        s.window(buckets, side, [flip * u - 0.5, flip * u + 0.5], y(h + base - 0.3), y(h + base + 0.75), pane, frame);
      }
    }
  });

  if (!clay) {
    // Bike store below the last bedroom windows.
    const [, floor] = row.modules[3], end = WCRI_ENDS[4], { length, half } = WCRI_SHED;
    const p = (u: number, v: number) => site(...rowPoint(row, u, v));
    const ring = [p(end, half), p(end + length, half), p(end + length, -half), p(end, -half)];
    addRingWalls(buckets.brick, ring, low, floor - 0.9, plinth, 4, 3);
    addRingWalls(buckets.siding, ring, floor - 0.9, floor + 2.7, lower, 4, 3);
    const s = new Shell(ring, undefined, axis);
    const q = (side: Side, u: number, out: number, h: number): [number, number, number] => {
      const [e, n] = s.point(side, u, out);
      return [e, floor + h, -n];
    };
    buckets.roof.quad(q("E", -half - 0.3, 0.4, 2.5), q("E", half + 0.3, 0.4, 2.5), q("W", -half - 0.3, 0, 4), q("W", half + 0.3, 0, 4), roofCol);
    for (const side of ["N", "S"] as const) {
      const outer = side === "S" ? length / 2 : -length / 2;
      const a = q(side, outer, 0, 2.7), c = q(side, -outer, 0, 2.7), t = q(side, -outer, 0, 3.95);
      if (side === "S") buckets.siding.tri(c, a, t, lower); else buckets.siding.tri(a, c, t, lower);
    }
    return obstacles;
  }

  // WCRI's office holds up the shared gallery. A red-roofed glass entrance
  // faces the boardwalk between two planted wings.
  const [west, north, east, south] = GALLERY;
  const office = new Shell([site(west, south), site(east, south), site(east, north), site(west, north)]);
  const base = terrain.heightAt(...office.point("W", 0, 2)) + terrain.parkingLift, moss = color(0x83856a);
  office.rect(buckets.siding, "W", [-8.6, 8.6], base - 1, CLAYFIELD_DECK - 0.12, 0.17, moss);
  for (const side of ["N", "S"] as const) office.rect(buckets.siding, side, [-4, 4], base - 1, CLAYFIELD_DECK - 0.12, 0.04, moss);
  for (const [u0, u1] of [[-5.6, -2.7], [2.7, 5.6]] as Span[]) {
    office.rect(buckets.trim, "W", [u0 - 0.07, u1 + 0.07], base + 0.68, base + 1.92, 0.2, frame);
    office.rect(buckets.glass, "W", [u0, u1], base + 0.75, base + 1.85, 0.23, pane);
  }
  const pavilion = [site(724, -91.2), site(west, -91.2), site(west, -95.9), site(724, -95.9)];
  const p = new Shell(pavilion), eave = base + 3.4;
  addRingWalls(buckets.siding, pavilion, base - 1, eave, moss, 3, 3);
  // Taupe boards around the door and one window. The sides are plain.
  p.rect(buckets.siding, "W", [-2.3, 2.3], base, eave - 0.1, 0.04, color(0x8a766a));
  p.window(buckets, "W", [-1.75, -0.8], base + 0.05, base + 2.25, teal, color(0x4a4640));
  p.window(buckets, "W", [0.6, 1.75], base + 0.85, base + 2.25, teal, color(0x4a4640));
  for (const u of [-1.15, 0, 1.15]) p.box(buckets.trim, "W", u, 0.08, eave, eave + 2.05 - Math.abs(u) * 0.95, 0.14, 0.12, moss);
  addRidgeRoof(buckets, pavilion, eave, eave + 2.3, red, { gable: true, ridge: p.normal("W"), over: 0.45, end: 0.5, wall: buckets.glass, wallCol: teal, fascia: roofCol });
  p.box(buckets.trim, "W", 0, 0.7, eave - 0.75, eave - 0.6, 4.7, 1.4, red);
  obstacles.push({ footprint: pavilion, maxY: eave + 2 });
  for (const u of [-6.1, 6.1]) {
    office.box(buckets.trim, "W", u, 0.55, base - 0.2, base + 0.35, 4.2, 0.9, plinth);
    for (let i = -2; i <= 2; i++) {
      const [e, n] = office.point("W", u + i * 0.82, 0.55);
      addPrism(buckets.foliage, e, n, base + 0.3, base + 0.85, 0.42, 0.24, 6, color(0x54763f), true);
    }
  }
  // The rail stays open at both stairs and in front of the two doors.
  const edge = (u0: number, u1: number, side: Side = "W") =>
    addRail(buckets, office.point(side, u0, -0.08), office.point(side, u1, -0.08), CLAYFIELD_DECK, CLAYFIELD_DECK, 1, rail);
  edge(-6.6, 6.6);
  for (const side of ["N", "S"] as const) edge(-2.65, 2.65, side);
  return obstacles;
}

/** Two timber bike shelters on the islands at the turns of the WCRI drive: [x, z, turn, half length, half depth]. */
const BIKE_SHELTERS: [number, number, number, number, number][] = [[709.7, -119.3, -0.081, 2.31, 1.26], [712.3, -66.5, 1.45, 1.58, 0.98]];
export function buildClayfieldShelters(buckets: EastBuckets, terrain: Terrain): Obstacle[] {
  const wood = color(0x9b7049), hoop = color(0x3b4d66);
  return BIKE_SHELTERS.map(([x, z, turn, l, d]) => {
    const c = Math.cos(turn), s = Math.sin(turn);
    const at = (u: number, v: number): Vec2 => site(x + c * u + s * v, z - s * u + c * v);
    const ring = [at(-l, d), at(l, d), at(l, -d), at(-l, -d)];
    const y = Math.max(...ring.map(p => terrain.heightAt(...p)));
    for (const p of [at(0.3 - l, d - 0.27), at(l - 0.3, d - 0.27), at(l - 0.3, 0.27 - d), at(0.3 - l, 0.27 - d)]) {
      addPrism(buckets.siding, ...p, terrain.heightAt(...p) - 0.2, y + 2.6, 0.09, 0.09, 4, wood, true);
    }
    addRidgeRoof(buckets, ring, y + 2.6, y + 3.45, color(0x45413d), { gable: true, over: 0.2, end: 0.2, wall: buckets.siding, wallCol: wood });
    for (const u of [-0.45, 0.45]) {
      const [a, b] = [at(u * l, 0.35), at(u * l, -0.35)];
      for (const p of [a, b]) addPrism(buckets.trim, ...p, terrain.heightAt(...p) - 0.05, y + 0.82, 0.035, 0.035, 5, hoop, true);
      buckets.trim.box((a[0] + b[0]) / 2, y + 0.82, -(a[1] + b[1]) / 2, 0.07, 0.07, 0.77, Math.atan2(b[1] - a[1], b[0] - a[0]) + Math.PI / 2, hoop);
    }
    return { footprint: [at(-l * 0.6, 0.4), at(l * 0.6, 0.4), at(l * 0.6, -0.4), at(-l * 0.6, -0.4)], maxY: y + 0.85 };
  });
}

