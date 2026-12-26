import * as THREE from "three";
import { Font } from "three/addons/loaders/FontLoader.js";
import helvetiker from "three/examples/fonts/helvetiker_bold.typeface.json";
import type { Vec2 } from "@wc/shared";
import type { Terrain } from "../terrain";
import { type Accum, type EastBuckets, orientedRectRing, ringTerrainRange } from "./eastShared";

// Local coordinates are right, up, forward (+Z faces the viewer). Bake into the district's
// vertex-coloured batches: the props don't need scene nodes, extra materials or texture loads.
type Point = [number, number, number];

export class DetailFrame {
  private c: number;
  private s: number;

  constructor(
    private acc: Accum, private e: number, private n: number, private y: number, private yaw: number,
  ) {
    this.c = Math.cos(yaw);
    this.s = Math.sin(yaw);
  }

  point(x: number, h: number, z: number): Point {
    return [this.e + x * this.c + z * this.s, this.y + h, -this.n - x * this.s + z * this.c];
  }

  box(x: number, h: number, z: number, w: number, height: number, d: number, colour: THREE.Color): void {
    this.acc.box(...this.point(x, h, z), w, height, d, this.yaw, colour);
  }

  geometry(g: THREE.BufferGeometry, colour: THREE.Color): void {
    const pos = g.getAttribute("position");
    const points: Point[] = [];
    for (let i = 0; i < pos.count; i++) points.push(this.point(pos.getX(i), pos.getY(i), pos.getZ(i)));
    const index = g.index;
    const vertex = (i: number) => points[index ? index.getX(i) : i];
    for (let i = 0; i < (index?.count ?? points.length); i += 3) {
      this.acc.tri(vertex(i), vertex(i + 1), vertex(i + 2), colour);
    }
  }
}

// OSM n11272277599, between Grad House and the Arts Quad. Face away from Dana Porter.
export const SIGN: Vec2 = [128, -106.5];
export const SIGN_YAW = 2.22;

/** Length, thickness and height above the wall, in metres. Used for collision too. */
export const SIGN_SIZE = [8.3, 0.47, 1.64] as const;

/** The only lettered sign on campus besides STOP signs: cut letters that show from both sides. */
function buildSign(buckets: EastBuckets, terrain: Terrain): void {
  const [length, thick] = SIGN_SIZE;
  const { minY, medY, maxY } = ringTerrainRange(orientedRectRing(...SIGN, length, thick, SIGN_YAW), terrain);
  const top = Math.max(medY + 0.68, maxY + 0.24), height = top - minY + 0.12;
  const frame = new DetailFrame(buckets.trim, ...SIGN, top, SIGN_YAW);
  frame.box(0, -height / 2, 0, length, height, thick, new THREE.Color(0xb3b1a7));
  frame.box(0, -0.045, 0, length + 0.03, 0.09, thick + 0.03, new THREE.Color(0xcecbbf));

  const ink = new THREE.Color(0x242225), font = new Font(helvetiker);
  /** A line of letters between two places on the wall. `gap` spreads them, and `first` enlarges the first one. */
  const line = (text: string, from: number, to: number, bottom: number, high: number, depth: number, gap = 0, first = 1) => {
    const cap = new THREE.ShapeGeometry(font.generateShapes("T", 1)); cap.computeBoundingBox();
    const unit = cap.boundingBox!.max.y, letters: THREE.BufferGeometry[] = [];
    let x = 0, start = Infinity, end = -Infinity;
    [...text].forEach((letter, i) => {
      if (letter === " ") { x += 0.45; return; }
      const size = i ? 1 : first, shape = new THREE.ExtrudeGeometry(font.generateShapes(letter, size), { depth, curveSegments: 5, bevelEnabled: false });
      shape.computeBoundingBox();
      const { min, max } = shape.boundingBox!;
      shape.translate(x - min.x, 0, -depth / 2);
      start = Math.min(start, x); end = Math.max(end, x + max.x - min.x);
      x += max.x - min.x + 0.09 + gap;
      letters.push(shape);
    });
    for (const shape of letters) {
      shape.translate(-start, 0, 0);
      shape.scale((to - from) / (end - start), high / unit, 1);
      shape.translate(from, bottom, 0);
      frame.geometry(shape, ink);
    }
  };
  line("WATERLOO", -3.95, 3.85, 0, 1.03, 0.11);
  // The upper line stands on a thin rail held by short pins
  frame.box(-0.17, 1.085, 0, 6.56, 0.03, 0.06, ink);
  for (const x of [-3.05, -1.7, 0.95, 2.2]) frame.box(x, 1.05, 0, 0.04, 0.06, 0.05, ink);
  line("UNIVERSITY OF", -3.43, 3.1, 1.1, 0.41, 0.07, 0.16, 1.3);
}

// Bruce Watson's "Break" (MC Egg): centre and long edge of the basin from OSM w182450369.
// The split shell, plinth and water are stylised geometry, not a scan.
export const EGG: Vec2 = [-23.69, 138.01];
export const EGG_YAW = 0.433;

function buildEgg(buckets: EastBuckets, terrain: Terrain): void {
  const { minY, maxY } = ringTerrainRange(orientedRectRing(...EGG, 3.5, 3.04, EGG_YAW), terrain);
  const level = maxY + 0.18;
  const f = new DetailFrame(buckets.trim, ...EGG, level, EGG_YAW);
  const depth = level - minY + 0.12;
  f.box(0, -depth / 2, 0, 3.50, depth, 3.04, new THREE.Color(0x8c5342));
  f.box(0, 0, 0, 3.13, 0.018, 2.67, new THREE.Color(0x71a39e));

  const coping = [0xa9543d, 0xb2624c, 0x994b39].map(c => new THREE.Color(c));
  for (const side of [-1, 1]) {
    for (let i = 0; i < 16; i++) {
      f.box((i - 7.5) * 0.21875, 0.048, side * 1.42, 0.212, 0.10, 0.2, coping[i % 3]);
    }
    for (let i = 0; i < 12; i++) {
      f.box(side * 1.65, 0.048, (i - 5.5) * 0.22, 0.2, 0.10, 0.213, coping[i % 3]);
    }
  }
  f.geometry(new THREE.CylinderGeometry(0.66, 0.69, 0.16, 24).translate(0, 0.075, 0), new THREE.Color(0xb2a18b));

  // Loft two halves from front to back. Uneven edges expose a dark cleft and a narrow cascade.
  // [height above water, radius, lateral offset of split, half-gap]
  const profile = [
    [0.15, 0.41, 0.01, 0.012], [0.32, 0.59, 0.02, 0.02],
    [0.63, 0.74, -0.03, 0.037], [0.97, 0.84, 0.04, 0.06],
    [1.19, 0.88, -0.035, 0.11], [1.32, 0.89, 0.025, 0.08],
    [1.44, 0.9, -0.08, 0.17], [1.55, 0.9, 0.0, 0.12],
    [1.70, 0.89, -0.05, 0.19], [1.82, 0.88, 0.02, 0.2],
  ];
  const stone = new THREE.Color(0x867a6d);
  const cut = new THREE.Color(0x4c4139);
  const lip = new THREE.Color(0xb6aa97);
  const segments = 16;
  for (const side of [-1, 1]) {
    let previous: Point[] = [];
    for (const [h, radius, split, gap] of profile) {
      const rise = side > 0 ? Math.max(0, h - 1.32) * 0.59 : 0;
      const edge = split + side * gap;
      const arc = Array.from({ length: segments + 1 }, (_, i) => {
        const a = i * Math.PI / segments;
        const x = edge + (side * radius - edge) * Math.sin(a);
        return f.point(x, h + rise, radius * 0.88 * Math.cos(a));
      });
      if (side < 0) arc.reverse();
      if (previous.length) {
        for (let i = 0; i < segments; i++) {
          buckets.trim.quad(previous[i], previous[i + 1], arc[i + 1], arc[i], stone);
        }
        buckets.trim.quad(previous[segments], previous[0], arc[0], arc[segments], cut);
      }
      previous = arc;
    }
    for (let i = 1; i < segments; i++) {
      buckets.trim.tri(previous[0], previous[i], previous[i + 1], lip);
    }
  }

  // Recessed core and spillway tie the halves together behind the visible split.
  f.geometry(new THREE.CylinderGeometry(0.36, 0.25, 1.59, 12).translate(0, 0.94, 0), cut);
  const water = new THREE.Color(0xafe2ea);
  f.box(0.02, 1.74, 0.28, 0.24, 0.04, 0.49, new THREE.Color(0x629ca4));
  const stream = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.02, 1.74, 0.47), new THREE.Vector3(0.01, 1.65, 0.60),
    new THREE.Vector3(-0.04, 1.37, 0.70), new THREE.Vector3(0.04, 0.96, 0.79),
    new THREE.Vector3(0.014, 0, 0.81),
  ]);
  f.geometry(new THREE.TubeGeometry(stream, 16, 0.022, 5, false), water);
  for (const r of [0.09, 0.19, 0.32]) {
    const ripple = new THREE.RingGeometry(r, r + 0.012, 24).rotateX(-Math.PI / 2).translate(0.014, 0.013, 0.81);
    f.geometry(ripple, water);
  }
}

export function buildCoreDetails(buckets: EastBuckets, terrain: Terrain): void {
  buildSign(buckets, terrain);
  buildEgg(buckets, terrain);
}
