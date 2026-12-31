import * as THREE from "three";
import type { Vec2 } from "@wc/shared";
import type { MapBounds } from "./bounds";
import type { Terrain } from "./terrain";

// The map ends in a straight side of earth. Whatever stands on it ends there too: walls, roofs, paving and plants are cut off flat
// along the line, and the cut through a building or a crown is closed, because in ghost view the campus is also seen from outside.

/** The ground and the water have their own ends. */
const KEEP = /^(terrain|water|ground)/, PLANT = /foliage|grass|shrub|hedge|(^|-)trees?($|-)/i, TREE_ROOM = 14, SMALL = 2.5, EPS = 0.004;
/** The filling of a wall or room that the line cuts open. */
const FILL = new THREE.Color(0xa59d90);

/** One side of the map: which axis it crosses (0 east, 1 north), where, and which way is out. */
export interface Side { axis: 0 | 1; at: number; out: 1 | -1 }
export const sidesOfMap = (b: MapBounds): Side[] => [
  { axis: 0, at: b.minE, out: -1 }, { axis: 0, at: b.maxE, out: 1 }, { axis: 1, at: b.minN, out: -1 }, { axis: 1, at: b.maxN, out: 1 },
];

/** Corners of triangles with everything that belongs to them, `width` numbers a corner. The first three are the position. */
class Soup {
  data: Float32Array;
  size = 0;
  constructor(readonly width: number, room = 1 << 14) { this.data = new Float32Array(room); }
  get count(): number { return this.size / this.width; }
  private room(more: number): void { if (this.size + more <= this.data.length) return; const wider = new Float32Array(Math.max(this.data.length * 2, this.size + more)); wider.set(this.data.subarray(0, this.size)); this.data = wider; }
  add(...corners: ArrayLike<number>[]): void { this.room(corners.length * this.width); for (const c of corners) { this.data.set(c, this.size); this.size += this.width; } }
  copy(from: Float32Array): void { this.room(from.length); this.data.set(from, this.size); this.size += from.length; }
}
/** Metres past the line, in the world. */
const past = (s: Side, x: number, z: number): number => ((s.axis ? -z : x) - s.at) * s.out;

function readSoup(geometry: THREE.BufferGeometry): { soup: Float32Array; width: number; names: string[]; sizes: number[] } {
  const names = Object.keys(geometry.attributes).sort((a, b) => Number(b === "position") - Number(a === "position"));
  const sizes = names.map(n => geometry.getAttribute(n).itemSize), width = sizes.reduce((a, b) => a + b, 0), count = geometry.getAttribute("position").count, soup = new Float32Array(count * width);
  let offset = 0;
  names.forEach((name, k) => { const a = geometry.getAttribute(name); for (let i = 0; i < count; i++) for (let c = 0; c < sizes[k]; c++) soup[i * width + offset + c] = a.getComponent(i, c); offset += sizes[k]; });
  return { soup, width, names, sizes };
}

/** Cuts one triangle along a side. Returns what stays inside, and the piece of the line where it was cut. */
function cutTriangle(corners: number[][], s: Side): { keep: number[][]; line: number[][] } {
  const keep: number[][] = [], line: number[][] = [];
  corners.forEach((p, i) => {
    const q = corners[(i + 1) % corners.length], a = past(s, p[0], p[2]), b = past(s, q[0], q[2]);
    if (a <= 0) keep.push(p);
    if (a <= 0 !== b <= 0) { const t = a / (a - b), mid = p.map((v, k) => v + (q[k] - v) * t); mid[s.axis ? 2 : 0] = s.axis ? -s.at : s.at; keep.push(mid); line.push(mid); }
  });
  return { keep, line };
}

/** Convex outline of points on the line, by metres along it and height. */
function hull(points: Vec2[]): Vec2[] {
  const p = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]), half = (list: Vec2[]) => { const out: Vec2[] = []; for (const q of list) { while (out.length > 1) { const [a, b] = out.slice(-2); if ((b[0] - a[0]) * (q[1] - a[1]) - (b[1] - a[1]) * (q[0] - a[0]) > 1e-9) break; out.pop(); } out.push(q); } return out.slice(0, -1); };
  return p.length < 3 ? [] : [...half(p), ...half(p.reverse())];
}

/** Everything a corner carries: its place, a normal that looks out of the map, and a colour. */
type Corner = (along: number, y: number, col: ArrayLike<number>) => number[];
function cornerOn(s: Side, names: string[], sizes: number[]): Corner {
  return (along, y, col) => names.flatMap((name, k) => {
    if (name === "position") return s.axis ? [along, y, -s.at] : [s.at, y, -along];
    if (name === "normal") return s.axis ? [0, 0, -s.out] : [s.out, 0, 0];
    return Array.from({ length: sizes[k] }, (_, c) => name === "color" ? c < 3 ? col[c] : 1 : 0);
  });
}
/** A triangle that faces out of the map. */
function facing(soup: Soup, s: Side, a: number[], b: number[], c: number[]): void {
  const along = (p: number[]) => s.axis ? p[0] : -p[2], turn = (along(b) - along(a)) * (c[1] - a[1]) - (b[1] - a[1]) * (along(c) - along(a));
  // Seen from outside the metres run to the right on the south and the east side, and to the left on the other two
  const right = s.axis ? s.out < 0 : s.out > 0; if (turn > 0 === right) soup.add(a, b, c); else soup.add(a, c, b);
}

/** Outlines of the plants near a line: triangles that share corners belong together. */
function clumps(tris: number[][][]): number[] {
  const parent = tris.map((_, i) => i), find = (i: number): number => { while (parent[i] !== i) i = parent[i] = parent[parent[i]]; return i; }, seen = new Map<string, number>();
  tris.forEach((t, i) => { for (const p of t) { const k = `${Math.round(p[0] * 500)},${Math.round(p[1] * 500)},${Math.round(p[2] * 500)}`, had = seen.get(k); if (had === undefined) seen.set(k, i); else parent[find(i)] = find(had); } });
  return tris.map((_, i) => find(i));
}

/** The faces of most crowns look inwards, so a whole one shows the inside of its far half, and one that is cut open shows a hole.
 * This turns them outwards, and lights them as the far half was, so that the tree looks like the ones beside it. */
function outwards(tris: number[][][], normalAt: number): number[][][] {
  const points = tris.flat(), mid = [0, 1, 2].map(k => points.reduce((sum, p) => sum + p[k], 0) / points.length);
  const volume = tris.reduce((sum, [a, b, c]) => {
    const [u, v, w] = [a, b, c].map(p => [0, 1, 2].map(k => p[k] - mid[k]));
    return sum + u[0] * (v[1] * w[2] - v[2] * w[1]) + u[1] * (v[2] * w[0] - v[0] * w[2]) + u[2] * (v[0] * w[1] - v[1] * w[0]);
  }, 0);
  const lit = (p: number[]): number[] => normalAt < 0 ? p : p.map((v, k) => k === normalAt || k === normalAt + 2 ? -v : v);
  return volume >= 0 ? tris : tris.map(([a, b, c]) => [lit(a), lit(c), lit(b)]);
}

/** Pieces of the roofs of a building along a line, for the wall that closes it. */
type Ridge = [from: Vec2, to: Vec2];

function cutMesh(mesh: THREE.Mesh, sides: Side[], ridges: Map<Side, Ridge[]>): boolean {
  const from = mesh.geometry; if (!from.boundingBox) from.computeBoundingBox();
  const box = from.boundingBox!.clone().applyMatrix4(mesh.matrixWorld), near = sides.filter(s => (s.axis ? s.out > 0 ? -box.min.z - s.at : s.at + box.max.z : s.out > 0 ? box.max.x - s.at : s.at - box.min.x) > EPS);
  if (!near.length) return false;
  if (!mesh.matrixWorld.equals(IDENTITY)) { console.warn(`${mesh.name} is moved, so it is not cut at the edge of the map`); return false; }
  const geometry = from.index ? from.toNonIndexed() : from;
  const { soup, width, names, sizes } = readSoup(geometry), plant = PLANT.test(mesh.name), groups = geometry.groups.length ? geometry.groups : [{ start: 0, count: soup.length / width, materialIndex: 0 }];
  const [colourAt, normalAt] = ["color", "normal"].map(n => names.indexOf(n) < 0 ? -1 : sizes.slice(0, names.indexOf(n)).reduce((a, b) => a + b, 0));
  const out = new Soup(width, soup.length), kept: { start: number; count: number; materialIndex?: number }[] = []; let changed = false;
  const reachOf = (i: number): number => { let most = -Infinity; for (let k = 0; k < 3; k++) for (const s of near) most = Math.max(most, past(s, soup[(i + k) * width], soup[(i + k) * width + 2])); return most; };
  const read = (i: number): number[][] => [0, 1, 2].map(k => Array.from(soup.subarray((i + k) * width, (i + k + 1) * width)));
  for (const group of groups) {
    const start = out.count, end = Math.min(group.start + group.count, soup.length / width);
    // Plants near the line are cut clump by clump
    const close: number[][][] = [];
    for (let i = group.start; i + 2 < end; i += 3) {
      const reach = reachOf(i); if (reach <= EPS && !(plant && reach > -TREE_ROOM)) { out.copy(soup.subarray(i * width, (i + 3) * width)); continue; }
      const t = read(i); if (plant) { close.push(t); continue; }
      changed = true; let left = t;
      for (const s of near) {
        if (left.length < 3) break; const { keep, line } = cutTriangle(left, s); left = keep;
        if (line.length === 2 && Math.hypot(line[0][0] - line[1][0], line[0][2] - line[1][2]) > 1e-4) { const at = (p: number[]): Vec2 => [s.axis ? p[0] : -p[2], p[1]]; (ridges.get(s) ?? ridges.set(s, []).get(s)!).push([at(line[0]), at(line[1])]); }
      }
      for (let k = 2; k < left.length; k++) out.add(left[0], left[k - 1], left[k]);
    }
    const of = clumps(close), all = new Map<number, number[][][]>(); close.forEach((t, i) => { const list = all.get(of[i]); if (list) list.push(t); else all.set(of[i], [t]); });
    // Parts of one crown overlap, and the largest of them decides for all, so that no crown is left with holes
    const parts = [...all.values()].map(tris => { const points = tris.flat(), lo = [0, 1, 2].map(k => Math.min(...points.map(p => p[k]))), hi = [0, 1, 2].map(k => Math.max(...points.map(p => p[k]))); return { tris, points, lo, hi, wide: Math.max(hi[0] - lo[0], hi[2] - lo[2]), gone: false }; }).sort((a, b) => b.wide - a.wide);
    parts.forEach((part, i) => {
      const { tris, points, lo, hi, wide } = part, over = near.filter(s => points.some(p => past(s, p[0], p[2]) > EPS));
      const whole = parts.slice(0, i).find(o => [0, 1, 2].every(k => Math.min(hi[k], o.hi[k]) - Math.max(lo[k], o.lo[k]) > 0.2));
      // A bush at the line is left out. A tree that stands inside loses only what reaches past it
      part.gone = whole ? whole.gone && [0, 2].every(k => (lo[k] + hi[k]) / 2 > whole.lo[k] && (lo[k] + hi[k]) / 2 < whole.hi[k]) : over.length > 0 && (wide < SMALL || near.some(s => past(s, (lo[0] + hi[0]) / 2, (lo[2] + hi[2]) / 2) > 0));
      if (over.length) changed = true; if (part.gone) return;
      if (!over.length) { for (const t of tris) out.add(...t); return; }
      let left = outwards(tris, normalAt);
      for (const s of over) {
        const rim: Vec2[] = []; left = left.flatMap(t => { const { keep, line } = cutTriangle(t, s); for (const p of line) rim.push([s.axis ? p[0] : -p[2], p[1]]); return Array.from({ length: Math.max(0, keep.length - 2) }, (_, k) => [keep[0], keep[k + 1], keep[k + 2]]); });
        const shape = hull(rim), corner = cornerOn(s, names, sizes), col = colourAt < 0 ? [1, 1, 1] : [0, 1, 2].map(c => points.reduce((sum, p) => sum + p[colourAt + c], 0) / points.length * 0.9);
        for (let k = 2; k < shape.length; k++) facing(out, s, corner(...shape[0], col), corner(...shape[k - 1], col), corner(...shape[k], col));
      }
      for (const t of left) out.add(...t);
    });
    kept.push({ start, count: out.count - start, materialIndex: group.materialIndex });
  }
  if (changed) write(mesh, out, names, sizes, geometry.groups.length ? kept : []);
  return changed;
}
const IDENTITY = new THREE.Matrix4();

function write(mesh: THREE.Mesh, { data, width, count }: Soup, names: string[], sizes: number[], groups: { start: number; count: number; materialIndex?: number }[]): void {
  const made = new THREE.BufferGeometry(); let offset = 0;
  names.forEach((name, k) => { const a = new Float32Array(count * sizes[k]); for (let i = 0; i < count; i++) for (let c = 0; c < sizes[k]; c++) a[i * sizes[k] + c] = data[i * width + offset + c]; made.setAttribute(name, new THREE.BufferAttribute(a, sizes[k])); offset += sizes[k]; });
  for (const g of groups) made.addGroup(g.start, g.count, g.materialIndex);
  mesh.geometry.dispose(); mesh.geometry = made;
}

/** The part of an outline that lies on the map. */
export const ringOnMap = (ring: Vec2[], bounds: MapBounds): Vec2[] => sidesOfMap(bounds).reduce((left, s) => left.flatMap((p, i): Vec2[] => {
  const q = left[(i + 1) % left.length], a = (p[s.axis] - s.at) * s.out, b = (q[s.axis] - s.at) * s.out, t = a / (a - b), mid: Vec2 = [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
  return a <= 0 ? b <= 0 ? [p] : [p, mid] : b <= 0 ? [mid] : [];
}), ring);

/** Where a side of the map runs through a building: from and to, in metres along the side. */
export function roomsOnSide(ring: Vec2[], s: Side): [number, number][] {
  const other = s.axis ? 0 : 1, hits = ring.flatMap((p, i): number[] => { const q = ring[(i + 1) % ring.length], a = p[s.axis] - s.at, b = q[s.axis] - s.at; return a <= 0 !== b <= 0 ? [p[other] + (q[other] - p[other]) * a / (a - b)] : []; }).sort((a, b) => a - b);
  return hits.flatMap((h, i): [number, number][] => i % 2 ? [] : [[h, hits[i + 1]]]).filter(([a, b]) => b - a > 0.05);
}

/** Closes the cut through each building with a plain wall from the ground up to its roof. It becomes part of the trim of that district. */
function closeRooms(trim: THREE.Mesh, s: Side, rooms: [number, number][], ridges: Ridge[], terrain: Terrain): void {
  const { soup, width, names, sizes } = readSoup(trim.geometry.index ? trim.geometry.toNonIndexed() : trim.geometry), add = new Soup(width), corner = cornerOn(s, names, sizes), fill = [FILL.r, FILL.g, FILL.b], ground = (t: number) => { const inside = s.at - s.out * 0.02; return s.axis ? terrain.heightAt(t, inside) : terrain.heightAt(inside, t); };
  for (const [from, to] of rooms) {
    const mine = ridges.map(([a, b]): Ridge => a[0] < b[0] ? [a, b] : [b, a]).filter(([a, b]) => b[0] - a[0] > 0.01 && b[0] > from - 0.01 && a[0] < to + 0.01);
    const stops = [from, to, ...mine.flatMap(r => [r[0][0], r[1][0]]), ...Array.from({ length: Math.floor((to - from) / 1.5) }, (_, k) => from + (k + 1) * 1.5)].filter(t => t >= from && t <= to).sort((a, b) => a - b);
    for (let i = 1; i < stops.length; i++) {
      const [a, b] = [stops[i - 1], stops[i]]; if (b - a < 1e-3) continue;
      const mid = (a + b) / 2, height = ([p, q]: Ridge, t: number) => p[1] + (q[1] - p[1]) * (t - p[0]) / (q[0] - p[0]);
      // The highest surface over this piece, which is the roof
      const top = mine.filter(([p, q]) => p[0] <= mid && q[0] >= mid).reduce<Ridge | null>((best, r) => !best || height(r, mid) > height(best, mid) ? r : best, null); if (!top) continue;
      const quad = [corner(a, ground(a) - 0.4, fill), corner(b, ground(b) - 0.4, fill), corner(b, height(top, b), fill), corner(a, height(top, a), fill)]; if (quad[2][1] < quad[1][1] + 0.5) continue;
      facing(add, s, quad[0], quad[1], quad[2]); facing(add, s, quad[0], quad[2], quad[3]);
    }
  }
  if (!add.size) return;
  const whole = new Soup(width); whole.copy(soup); whole.copy(add.data.subarray(0, add.size)); write(trim, whole, names, sizes, []);
}

/** Cuts a finished campus off along all four sides of the map. */
export function cutAtMapEdge(scene: THREE.Object3D, buildings: { footprint: Vec2[] }[], terrain: Terrain): void {
  if (terrain.isFlat) return;
  scene.updateMatrixWorld(true);
  const sides = sidesOfMap(terrain.meta), districts = new Map<THREE.Object3D, Map<Side, Ridge[]>>();
  scene.traverse(object => {
    const mesh = object as THREE.Mesh; if (!mesh.isMesh || (mesh as THREE.InstancedMesh).isInstancedMesh || KEEP.test(mesh.name)) return;
    const group = mesh.parent ?? scene, ridges = districts.get(group) ?? new Map<Side, Ridge[]>(); if (cutMesh(mesh, sides, ridges)) districts.set(group, ridges);
  });
  for (const [group, ridges] of districts) for (const [s, lines] of ridges) {
    const trim = group.children.find(c => /-trim$/.test(c.name)) as THREE.Mesh | undefined; if (!trim) continue;
    // Only the district whose own walls were cut there closes the building
    const rooms = buildings.flatMap(b => roomsOnSide(b.footprint, s)).filter(([a, b]) => lines.some(([p, q]) => Math.abs(q[0] - p[0]) > 0.5 && (p[0] + q[0]) / 2 > a && (p[0] + q[0]) / 2 < b)); if (rooms.length) closeRooms(trim, s, rooms, lines, terrain);
  }
}
