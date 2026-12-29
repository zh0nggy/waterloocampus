import * as THREE from "three";
import type { Vec2 } from "@wc/shared";
import type { Obstacle } from "../collision";
import { ENTRIES } from "../a16Site";
import type { Entry } from "../a14Site";
import { DARK, STEEL, type Glazing } from "./a04Walls";
import { color } from "./a05Shell";
import { Block, type Face } from "./a14Kit";
import type { Accum } from "./eastShared";

// Building parts shared between Columbia Street and Davis Centre (A16), laid
// out in plot metres like the buildings of the Engineering quad.

export const RED = color(0xc43c32), TEAL = color(0x34706f), CREAM = color(0xdcd8cd), GREY = color(0x9b9c98), STONE = color(0xbcb5a6), SLATE = color(0x4d5256);

export class North extends Block {
  /** Posts that stand on the ground, which stop a player. */
  readonly posts: Obstacle[] = [];
  /** Walls and stairs that stand apart from the building, as boxes with their top. */
  readonly solids: [x0: number, z0: number, x1: number, z1: number, top: number][] = [];
  override post(...args: Parameters<Block["post"]>): void {
    super.post(...args);
    const [x, z, y0, y1, r] = args;
    if (y0 <= 0 && y1 > 1) this.posts.push({ footprint: ([[-r, -r], [r, -r], [r, r], [-r, r]] as Vec2[]).map(([u, v]) => this.at(x + u, z + v)), maxY: this.floor + y1 });
  }
  override doors(id: string, draw: (f: Face, at: number, y: number, entry: Entry) => void): void {
    for (const entry of ENTRIES) if (entry.b === id) {
      const along = entry.face === "N" || entry.face === "S", f = this.face(entry.face, along ? entry.at[1] : entry.at[0]), at = along ? entry.at[0] : entry.at[1];
      draw(f, at, entry.steps ? entry.y - this.floor : Math.max(entry.y - this.floor, f.base(at)), entry);
    }
  }
  /** A round duct or pole through a run of points [x, height, z]. */
  tube(points: [number, number, number][], r: number, col: THREE.Color, sides = 8, acc: Accum = this.b.trim): void {
    const at = points.map(([x, y, z]) => new THREE.Vector3(...this.p(x, y, z)));
    const rings = at.map((p, i) => {
      const t = new THREE.Vector3().subVectors(at[Math.min(at.length - 1, i + 1)], at[Math.max(0, i - 1)]).normalize(), up = Math.abs(t.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
      // One reference for the whole run keeps the tube from twisting
      const flat = new THREE.Vector3().subVectors(at[at.length - 1], at[0]).setY(0), side = flat.length() > 0.2 && points.length > 2 ? new THREE.Vector3(-flat.z, 0, flat.x).normalize() : new THREE.Vector3().crossVectors(t, up).normalize(), other = new THREE.Vector3().crossVectors(side, t).normalize();
      return Array.from({ length: sides }, (_, k) => { const a = k / sides * Math.PI * 2; return p.clone().addScaledVector(side, Math.cos(a) * r).addScaledVector(other, Math.sin(a) * r); });
    });
    const xyz = (v: THREE.Vector3): [number, number, number] => [v.x, v.y, v.z];
    for (let i = 1; i < rings.length; i++) for (let k = 0; k < sides; k++) { const q = (k + 1) % sides; acc.quad(xyz(rings[i - 1][k]), xyz(rings[i - 1][q]), xyz(rings[i][q]), xyz(rings[i][k]), col); }
    for (const [ring, flip] of [[rings[0], true], [rings[rings.length - 1], false]] as const) for (let k = 1; k + 1 < sides; k++) { const [a, c] = flip ? [ring[k + 1], ring[k]] : [ring[k], ring[k + 1]]; acc.tri(xyz(ring[0]), xyz(a), xyz(c), col); }
  }
  /** Equipment on a roof. */
  plant([a, b, c, d]: [number, number, number, number], y0: number, y1: number, col = GREY): void { this.box(this.b.panel, [a, b, c, d], y0, y1, col, { roof: col }); }
}

/** A row of light panels, some of them glazed: every number gives a glazed run as [from, to]. */
export function mixed(f: Face, a: number, b: number, y0: number, y1: number, panel: THREE.Color, runs: [number, number][], glazing: Glazing = {}): void {
  f.rect(f.m.b.panel, a, b, y0, y1, panel, 0.015);
  for (const y of [y0, y1]) f.rect(f.m.b.trim, a, b, y - 0.035, y + 0.035, STEEL, 0.025);
  for (const [p, q] of runs) f.glaze(p, q, y0 + 0.08, y1 - 0.08, { panes: Math.max(1, Math.round(Math.abs(q - p) / 1.25)), rim: 0.04, frame: STEEL, ...glazing });
}
/** Runs of the same width with a steady pitch between two ends. */
export const runs = (from: number, to: number, pitch: number, width: number, start = 0.8): [number, number][] => { const out: [number, number][] = []; for (let x = from + start; x + width < to - 0.3; x += pitch) out.push([x, x + width]); return out; };
/** A dark framed entrance with glass doors and lights above them. */
export function portal(f: Face, at: number, y: number, width: number, { h = 2.5, frame = DARK, deep = 0.35, over = 0.5 }: { h?: number; frame?: THREE.Color; deep?: number; over?: number } = {}): void {
  const { b } = f.m, half = width / 2;
  f.rect(b.trim, at - half, at + half, y - 0.05, y + h + over, frame, 0.09);
  const leaves = Math.max(2, Math.round(width / 1.05)), w = (width - 0.2) / leaves;
  for (let i = 0; i < leaves; i++) f.glaze(at - half + 0.1 + i * w + 0.06, at - half + 0.1 + (i + 1) * w - 0.06, y + 0.12, y + h - 0.08, { frame, rim: 0, out: 0.05 });
  if (over > 0.3) f.glaze(at - half + 0.14, at + half - 0.14, y + h + 0.06, y + h + over - 0.08, { frame, rim: 0, out: 0.05 });
  if (deep) f.box(b.trim, at - half - 0.12, at + half + 0.12, y + h + over, y + h + over + 0.14, deep, frame);
}
/** Cross bracing between two uprights, seen from both sides: [x, height, z] of the corners. */
export function brace(m: North, a: [number, number, number], b: [number, number, number], col = RED, r = 0.035): void { m.tube([a, b], r, col, 4); }
export const ringOf = ([a, b, c, d]: [number, number, number, number]): Vec2[] => [[a, d], [c, d], [c, b], [a, b]];
/** A wall at any angle, from its left to its right end as seen from outside. Positions run from 0 at the left. */
export function edge(m: North, left: Vec2, right: Vec2): Face {
  const dx = right[0] - left[0], dz = right[1] - left[1];
  return new North(m.b, m.group, m.terrain, m.floor, { x: left[0], z: left[1], angle: Math.atan2(-dz, dx) }).face("S", 0);
}
export const span = (p: Vec2, q: Vec2): number => Math.hypot(q[0] - p[0], q[1] - p[1]);
/** A continuous band of windows. */
export const ribbon = (f: Face, a: number, b: number, y0: number, y1: number, step = 1.25, glazing: Glazing = {}): void => f.glaze(a, b, y0, y1, { panes: Math.max(1, Math.round((b - a) / step)), rim: 0.05, frame: DARK, ...glazing });
