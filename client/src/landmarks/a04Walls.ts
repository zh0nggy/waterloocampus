import * as THREE from "three";
import type { Vec2 } from "@wc/shared";
import { plotPoint, type Plot } from "../a04Site";
import { site } from "../a05Site";
import { addPrism, addRidgeRoof, addSoffit, color, type Side } from "./a05Shell";
import type { Terrain } from "../terrain";
import { addFlatCap, addRingWalls, addRoofCoping, type Accum, type EastBuckets } from "./eastShared";

// Elevations for the buildings north of Columbia. Every wall is laid out in
// metres from its left end as seen from outside, with heights above the floor.

export type Rect = [left: number, north: number, right: number, south: number];
type P3 = [number, number, number];
type Draw = (g: CanvasRenderingContext2D, w: number, h: number) => void;

export interface Glazing {
  /** Equal panes across, or the positions of the mullions. */
  panes?: number | number[];
  /** Transoms as heights above the floor. */
  bars?: number[];
  frame?: THREE.Color; glass?: THREE.Color;
  out?: number; rim?: number;
}
export const GLASS = color(0x46596a), DARK = color(0x33383d), STEEL = color(0x6b7175), WHITE = color(0xe9e8e3), CONCRETE = color(0xbdb8ae);

export class Mass {
  constructor(readonly b: EastBuckets, readonly group: THREE.Group, readonly terrain: Terrain, readonly plot: Plot, readonly floor: number) {}

  at(u: number, v: number): Vec2 { return site(...plotPoint(this.plot, u, v)); }
  p(u: number, y: number, v: number): P3 { const [e, n] = this.at(u, v); return [e, this.floor + y, -n]; }
  ring([l, t, r, b]: Rect): Vec2[] { return [this.at(l, b), this.at(r, b), this.at(r, t), this.at(l, t)]; }
  /** Bearing of the front wall, for boxes and boards. */
  get yaw(): number {
    const [a, b] = [this.at(0, 0), this.at(1, 0)];
    return Math.atan2(b[1] - a[1], b[0] - a[0]);
  }

  /** Four walls, optionally with a flat roof and a coping. */
  walls(acc: Accum, rect: Rect | Vec2[], y0: number, y1: number, col: THREE.Color, roof?: { col?: THREE.Color; coping?: THREE.Color; rise?: number }, skip = ""): void {
    const ring = typeof rect[0] === "number" ? this.ring(rect as Rect) : (rect as Vec2[]).map(([u, v]) => this.at(u, v));
    const out = this.outward(skip);
    addRingWalls(acc, ring, this.floor + y0, this.floor + y1, col, 4, 4, (_a, _b, nx, ny) => out.every(([x, y]) => nx * x + ny * y < 0.9));
    if (!roof) return;
    addFlatCap(this.b.roof, ring, this.floor + y1, roof.col ?? color(0x6d6f70));
    if (roof.coping) addRoofCoping(this.b.trim, ring, this.floor + y1, roof.rise ?? 0.25, 0.25, roof.coping);
  }
  private outward(sides: string): Vec2[] {
    const [o, e, s] = [this.at(0, 0), this.at(1, 0), this.at(0, 1)], x: Vec2 = [e[0] - o[0], e[1] - o[1]], y: Vec2 = [s[0] - o[0], s[1] - o[1]];
    return [...sides].map(side => side === "E" ? x : side === "W" ? [-x[0], -x[1]] : side === "S" ? y : [-y[0], -y[1]]);
  }

  /** A solid block, closed on every side. */
  block(acc: Accum, [l, t, r, b]: Rect, y0: number, y1: number, col: THREE.Color): void {
    const [e, n] = this.at((l + r) / 2, (t + b) / 2);
    acc.box(e, this.floor + (y0 + y1) / 2, -n, r - l, y1 - y0, b - t, this.yaw, col, 4, 4);
  }
  cap(acc: Accum, rect: Rect, y: number, col: THREE.Color): void { addFlatCap(acc, this.ring(rect), this.floor + y, col); }
  soffit(acc: Accum, rect: Rect, y: number, col: THREE.Color): void { addSoffit(acc, this.ring(rect), this.floor + y, col); }
  post(u: number, v: number, y0: number, y1: number, r: number, col: THREE.Color, sides = 10): void {
    addPrism(this.b.trim, ...this.at(u, v), this.floor + y0, this.floor + y1, r, r, sides, col);
  }
  hip(rect: Rect, eave: number, ridge: number, col: THREE.Color, over = 0.5, fascia = WHITE, gable = false, wall?: THREE.Color): void {
    addRidgeRoof(this.b, this.ring(rect), this.floor + eave, this.floor + ridge, col, { over, fascia, gable, wall: this.b.brick, wallCol: wall });
  }
  /** A pitched roof whose ridge may also run across the short side. */
  roof(rect: Rect, eave: number, ridge: number, col: THREE.Color, { over = 0.5, gable = false, wall, across = false, fascia = WHITE, clad = "brick" }: { over?: number; gable?: boolean; wall?: THREE.Color; clad?: "brick" | "siding"; across?: boolean; fascia?: THREE.Color } = {}): void {
    const [l, t, r, b] = rect, long = (r - l >= b - t) !== across, [o, q] = [this.at(0, 0), long ? this.at(1, 0) : this.at(0, 1)];
    addRidgeRoof(this.b, this.ring(rect), this.floor + eave, this.floor + ridge, col, { over, fascia, gable, wall: this.b[clad], wallCol: wall, ridge: [q[0] - o[0], q[1] - o[1]] });
  }
  /** Rooftop units with a pair of fans. */
  units(top: number, list: [u: number, v: number, w: number, d: number, h: number][], col = color(0x8a8e8f)): void {
    for (const [u, v, w, d, h] of list) {
      this.block(this.b.panel, [u - w / 2, v - d / 2, u + w / 2, v + d / 2], top - 0.05, top + h, col);
      for (const s of [-1, 1]) this.post(u + s * w * 0.23, v, top + h, top + h + 0.05, Math.min(w, d) * 0.2, DARK, 8);
    }
  }
  /** A wall whose left end, seen from outside, is at `left` along the other axis. */
  wall(side: Side, line: number, left: number): Wall { return new Wall(this, side, line, left); }
}

/** Openings drawn past the end of a wall whose length is known, for the scene check. */
export const WALL_OVERRUNS: Vec2[] = [];
/** Every door and overhead door that is drawn, with the way out of it, for the scene check. */
export const OPENINGS: { kind: "door" | "shutter"; at: Vec2; out: Vec2; half: number; y: number }[] = [];

export class Wall {
  /** Length where the builder gives it. Openings must end within it. */
  len = Infinity;
  private readonly along: Vec2;
  private readonly out: Vec2;
  private readonly origin: Vec2;
  readonly yaw: number;

  constructor(readonly m: Mass, side: Side, line: number, left: number) {
    this.origin = side === "S" || side === "N" ? [left, line] : [line, left];
    this.along = side === "S" ? [1, 0] : side === "N" ? [-1, 0] : side === "E" ? [0, -1] : [0, 1];
    this.out = side === "S" ? [0, 1] : side === "N" ? [0, -1] : side === "E" ? [1, 0] : [-1, 0];
    const [a, b] = [this.at(0), this.at(1)];
    this.yaw = Math.atan2(b[1] - a[1], b[0] - a[0]);
  }
  /** The point t metres along and `out` metres in front of the wall. */
  at(t: number, out = 0): Vec2 {
    return this.m.at(this.origin[0] + this.along[0] * t + this.out[0] * out, this.origin[1] + this.along[1] * t + this.out[1] * out);
  }
  p(t: number, y: number, out = 0): P3 { const [e, n] = this.at(t, out); return [e, this.m.floor + y, -n]; }
  /** Paving in front of the wall, measured from the floor. */
  base(t: number, out = 0.6): number { return this.m.terrain.heightAt(...this.at(t, out)) + this.m.terrain.parkingLift - this.m.floor; }

  rect(acc: Accum, t0: number, t1: number, y0: number, y1: number, col: THREE.Color, out = 0.02, tile = 4): void {
    if (this.len < Infinity && (t0 < -0.2 || t1 > this.len + 0.2)) WALL_OVERRUNS.push(this.at((t0 + t1) / 2));
    acc.quad(this.p(t0, y0, out), this.p(t1, y0, out), this.p(t1, y1, out), this.p(t0, y1, out), col, (t1 - t0) / tile, (y1 - y0) / tile);
  }
  /** A box standing off the wall from `back` to `front`. */
  box(acc: Accum, t0: number, t1: number, y0: number, y1: number, front: number, col: THREE.Color, back = -0.02): void {
    const [e, n] = this.at((t0 + t1) / 2, (front + back) / 2);
    acc.box(e, this.m.floor + (y0 + y1) / 2, -n, t1 - t0, y1 - y0, front - back, this.yaw, col, 4, 4);
  }
  /** A canopy whose section runs from (out, y) to (out, y), closed at both ends. */
  slope(acc: Accum, t0: number, t1: number, section: [out: number, y: number][], col: THREE.Color, trim = [0, 0]): void {
    section.forEach(([o, y], i) => {
      const [q, h] = section[(i + 1) % section.length];
      acc.quad(this.p(t0 + trim[0] * o, y, o), this.p(t1 - trim[1] * o, y, o), this.p(t1 - trim[1] * q, h, q), this.p(t0 + trim[0] * q, h, q), col);
    });
    for (let i = 1; i + 1 < section.length; i++) {
      const [a, c, d] = [section[0], section[i], section[i + 1]];
      acc.tri(this.p(t0 + trim[0] * d[0], d[1], d[0]), this.p(t0 + trim[0] * c[0], c[1], c[0]), this.p(t0 + trim[0] * a[0], a[1], a[0]), col);
      acc.tri(this.p(t1 - trim[1] * a[0], a[1], a[0]), this.p(t1 - trim[1] * c[0], c[1], c[0]), this.p(t1 - trim[1] * d[0], d[1], d[0]), col);
    }
  }

  glaze(t0: number, t1: number, y0: number, y1: number, { panes = 1, bars = [], frame = DARK, glass = GLASS, out = 0, rim = 0.07 }: Glazing = {}): void {
    const { b } = this.m, at = Array.isArray(panes) ? panes : Array.from({ length: panes - 1 }, (_, i) => t0 + (t1 - t0) * (i + 1) / panes);
    if (rim) this.rect(b.trim, t0 - rim, t1 + rim, y0 - rim, y1 + rim, frame, out + 0.04);
    this.rect(b.glass, t0, t1, y0, y1, glass, out + 0.07, 5);
    for (const t of at) this.rect(b.trim, t - 0.035, t + 0.035, y0, y1, frame, out + 0.1);
    for (const y of bars) this.rect(b.trim, t0, t1, y - 0.03, y + 0.03, frame, out + 0.1);
  }
  /** The same window at several positions. */
  repeat(starts: number[], width: number, y0: number, y1: number, options?: Glazing): void {
    for (const t of starts) this.glaze(t, t + width, y0, y1, options);
  }
  /** Remember an opening for the scene check. */
  private listed(kind: "door" | "shutter", t0: number, t1: number, y: number): void {
    const at = this.at((t0 + t1) / 2), [e, n] = this.at((t0 + t1) / 2, 1);
    OPENINGS.push({ kind, at, out: [e - at[0], n - at[1]], half: (t1 - t0) / 2, y: this.m.floor + y });
  }
  door(t0: number, t1: number, y: number, h: number, col: THREE.Color, { glass = 0, double = false, frame = DARK, out = 0 } = {}): void {
    this.listed("door", t0, t1, y);
    const { b } = this.m, leaves = double ? [[t0, (t0 + t1) / 2], [(t0 + t1) / 2, t1]] : [[t0, t1]];
    this.rect(b.trim, t0 - 0.08, t1 + 0.08, y, y + h + 0.08, frame, out + 0.04);
    for (const [a, c] of leaves) {
      this.rect(b.trim, a + 0.02, c - 0.02, y + 0.02, y + h, col, out + 0.07);
      if (glass) this.rect(b.glass, a + 0.16, c - 0.16, y + h * (1 - glass), y + h - 0.16, GLASS, out + 0.09, 5);
      this.box(b.trim, c - 0.16, c - 0.11, y + 0.95, y + 1.2, out + 0.13, STEEL, out + 0.07);
    }
  }
  /** An overhead door in level sections, with optional rows of lights. */
  shutter(t0: number, t1: number, y0: number, y1: number, col: THREE.Color, sections = 6, lights: number[] = [], out = 0): void {
    this.listed("shutter", t0, t1, y0);
    const { b } = this.m, h = (y1 - y0) / sections, line = col.clone().multiplyScalar(0.72);
    this.rect(b.trim, t0 - 0.09, t1 + 0.09, y0, y1 + 0.09, DARK, out + 0.03);
    this.rect(b.trim, t0, t1, y0, y1, col, out + 0.06);
    for (let i = 1; i < sections; i++) this.rect(b.trim, t0, t1, y0 + h * i - 0.02, y0 + h * i + 0.02, line, out + 0.08);
    for (const i of lights) for (let k = 0; k < 4; k++) {
      const w = (t1 - t0) / 4;
      this.rect(b.glass, t0 + w * k + w * 0.12, t0 + w * (k + 1) - w * 0.12, y0 + h * i + h * 0.18, y0 + h * (i + 1) - h * 0.18, GLASS, out + 0.09, 5);
    }
  }
  louver(t0: number, t1: number, y0: number, y1: number): void {
    const { b } = this.m;
    this.rect(b.trim, t0, t1, y0, y1, color(0x565b5e), 0.04);
    for (let y = y0 + 0.12; y < y1 - 0.05; y += 0.14) this.rect(b.trim, t0 + 0.05, t1 - 0.05, y, y + 0.04, DARK, 0.06);
  }
  /** Joints between panels, upright at `ts` and level at `ys`. */
  joints(ts: number[], ys: number[], t0: number, t1: number, y0: number, y1: number, col: THREE.Color): void {
    for (const t of ts) this.rect(this.m.b.trim, t - 0.025, t + 0.025, y0, y1, col, 0.02);
    for (const y of ys) this.rect(this.m.b.trim, t0, t1, y - 0.025, y + 0.025, col, 0.02);
  }
  board(t: number, y: number, w: number, h: number, draw: Draw, out = 0.08): void {
    this.m.group.add(board(this.at(t, out), this.m.floor + y, w, h, this.yaw, draw));
  }
}

/** A lettered board centred on a point and facing away from the wall behind it. */
export function board([e, n]: Vec2, y: number, w: number, h: number, yaw: number, draw: Draw): THREE.Mesh {
  const canvas = document.createElement("canvas"), dots = Math.min(150, 1024 / w);
  canvas.width = Math.round(w * dots);
  canvas.height = Math.round(h * dots);
  draw(canvas.getContext("2d")!, canvas.width, canvas.height);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map, roughness: 0.7 }));
  mesh.position.set(e, y, -n);
  mesh.rotation.y = yaw;
  mesh.receiveShadow = true;
  mesh.name = "a04-board";
  return mesh;
}
/** House numbers and parking marks only: signs on campus carry no words. Rows are [text, height as a share of the board, colour?, font?], on one ground colour. */
export const sign = (ground: string, rows: [string, number, string?, string?][], ink = "#f2f1ec", font = "bold $ sans-serif"): Draw => (g, w, h) => {
  g.fillStyle = ground;
  g.fillRect(0, 0, w, h);
  g.textAlign = "center";
  g.textBaseline = "middle";
  let y = (1 - rows.reduce((sum, r) => sum + r[1], 0)) / 2;
  for (const [text, share, col = ink, face = font] of rows) {
    g.font = face.replace("$", `${h * share * 0.86}px`);
    g.fillStyle = col;
    g.fillText(text, w / 2, h * (y + share / 2), w * 0.92);
    y += share;
  }
};
