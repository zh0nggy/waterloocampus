import assert from "node:assert/strict";
import * as THREE from "three";
import type { Vec2, WorldData } from "@wc/shared";
import { site, toSite } from "../client/src/a05Site";
import { DIAMONDS as SEAGRAM_DIAMONDS, SOCCER } from "../client/src/a10Site";
import { DIAMONDS as PARK_DIAMONDS } from "../client/src/a12Site";
import { ZEBRAS } from "../client/src/a17Paint";
import { SOCCER_FIELD } from "../client/src/a17Site";
import { a21Fields } from "../client/src/a21Site";
import { pointInRing } from "../client/src/pavement";
import type { Terrain } from "../client/src/terrain";
import { ZONES } from "../client/src/zones";
import { mouthFaults } from "./field_checks";
import { crossedFaults, jointFaults } from "./fit_checks";

// Checks of the whole map in one go, for faults that the user asked to look for everywhere (A17, 2026-12-30): joints between
// pavings, open edges of ramps and landings, crossings that miss their sidewalk, and plants on sports fields. Positions are in plot metres.

type Layer = { layer: string; color?: unknown; rings: Vec2[][] };
const SOIL = 0x6a5746, ROADS = new Set([0x4b4f56, 0x54585f, 0x676a6f, 0x70757b]);
const areaOf = (x: number, z: number) => [...ZONES].find(([, ring]) => pointInRing(...site(x, z), ring))?.[0] ?? "outside";
const say = (x: number, z: number) => `${areaOf(x, z)} ${x.toFixed(1)},${z.toFixed(1)}`;

/** Joints that turn a corner because the paving does, with the reason. */
const SQUARE: [string, Vec2[]][] = [
  ["the square corner of a court, terrace or plaza", [[192.4, -505.7], [192.4, -494.1], [264.6, -302.4], [230.6, -176.6], [97.8, -48.5], [316.5, 46.4], [107.6, 225], [-55, 291.6], [175.3, -14.2], [-219.3, -278.9], [-257.7, 256.8], [-129, 333.7], [-112.9, 287.2], [-64, 119.3], [282.8, -175.5], [-420.6, -306.4], [-809.3, -325.7], [-55.5, 193.7], [84.5, -15.2], [-48.5, 1.1], [-107.3, 272.2], [352, 222.2], [161.9, -45.2]]],
  ["the walk reaches into the road or lot at a crossing, or ends in the tip between two drives", [[-159.8, 774.7], [1139.5, -334.4], [836.7, 218.8], [219.4, 347.9], [-417, -446.6], [213.2, 1049.9]]],
  ["the square corner of a lot, drive or lay-by beside a walk", [[605.2, 182.4], [597.7, -558.2], [1022.7, -369], [894.9, -454.8], [603.3, -515.3], [603.3, -507.9], [1019.3, -324.7], [603.6, -489.9], [600.9, -481.3], [1023.5, -258.2], [495.7, -288.5], [607.9, -142.1], [821.3, 37.3], [904, 113.1], [949.7, 166], [901.1, 189.6], [615.1, 74], [615.7, 91.2], [934, 432.1], [836.5, 468.5], [828.3, 470.4], [560.6, 901.8], [439.6, -105.7], [36.9, -440.6], [460.9, 25.8], [601, 115.6], [624.7, 131.2], [649.9, 609], [-225.2, 764.4], [860.1, 164.8], [-290.9, -379.3], [-376.2, 182.9], [-149.3, 74.8], [-203, -27.6], [781.7, -371.4], [-1164.1, 370.7], [-196.7, -856.6]]],
];
/** Crossings that end beside paving on purpose, with the reason. */
const MISSED: [number, number, string][] = [[-1037.7, 2.7, "A24 is not verified yet, and the lawn beside the road lies between this crossing and its walk"], [-1046.5, -7.7, "the other end of the same crossing in A24"]];
/** Edges that are open on purpose: place, reach and the reason. */
const OPEN: [number, number, number, string][] = [
  [-45.8, 470, 3, "the terrace of PAS lies on the roof of the floor below, which goes on beside it up to its railing"], [-42, 461.9, 4.5, "the same roof of PAS"], [-49.4, 479.6, 3, "the same roof of PAS"], [-48.1, 413.5, 3, "the same roof of PAS"],
  [62.2, 213.6, 4.6, "the terrace of the Dana Porter Library goes on beside its steps"], [87.5, 189, 4.6, "the same terrace, east side"],
  [-396.2, -279, 1, "the glass wall of the dining hall of Village 1 stands along this edge"],
  [168, 239, 1.6, "the wooden deck of the Graduate House goes on beside its steps"],
];
/** A lower edge beside a stair or a dock needs no railing, and neither does a gap of less than 90 cm. */
const MOST_DROP = 0.75;

const SQUARES = 2;
export const square = (e: number, n: number) => (Math.floor(e / SQUARES) + 4096) * 8192 + Math.floor(n / SQUARES) + 4096;
/** Triangles that cross the wanted squares of 2 m, nine numbers each. */
export function facesNear(scene: THREE.Object3D, wanted: Set<number>): Map<number, number[]> {
  const cells = new Map<number, number[]>([...wanted].map(key => [key, []])), v = new THREE.Vector3(), p = new Float64Array(9); scene.updateMatrixWorld(true);
  scene.traverse(o => {
    const mesh = o as THREE.Mesh; if (!mesh.isMesh || (mesh as unknown as THREE.InstancedMesh).isInstancedMesh) return;
    const at = mesh.geometry.getAttribute("position"), index = mesh.geometry.getIndex(), n = index?.count ?? at.count;
    for (let t = 0; t + 2 < n; t += 3) {
      for (let k = 0; k < 3; k++) { v.fromBufferAttribute(at, index ? index.getX(t + k) : t + k).applyMatrix4(mesh.matrixWorld); p[k * 3] = v.x; p[k * 3 + 1] = v.y; p[k * 3 + 2] = -v.z; }
      const [a, b, c, d] = [Math.min(p[0], p[3], p[6]), Math.max(p[0], p[3], p[6]), Math.min(p[2], p[5], p[8]), Math.max(p[2], p[5], p[8])]; if (b - a > 80 || d - c > 80) continue;
      for (let e = Math.floor(a / SQUARES); e <= Math.floor(b / SQUARES); e++) for (let f = Math.floor(c / SQUARES); f <= Math.floor(d / SQUARES); f++) cells.get((e + 4096) * 8192 + f + 4096)?.push(...p);
    }
  });
  return cells;
}

type Edge = { a: Vec2; b: Vec2; y: number; down: number };
/** The edges of every stair, ramp and landing in steps of 30 cm, each from just inside to beside it, with the drop there. */
export function flightEdges(terrain: Terrain): Edge[][] {
  const steps = terrain.a05Steps, rows: Edge[][] = [], surface = (e: number, n: number) => Math.max(terrain.heightAt(e, n) + terrain.parkingLift, steps?.height(e, n) ?? -Infinity);
  for (const { origin: [e, n], dir: [u, v], half: stair, landing, length, steps: treads } of steps?.flights ?? []) {
    // The deck at the top is often wider than the stair, and open in front on both sides of it
    const deck = treads[0].half, spot = (s: number, w: number): Vec2 => [e + u * s - v * w, n + v * s + u * w], sides: Edge[][] = [[], [], [], [], []];
    const add = (row: Edge[], a: Vec2, b: Vec2) => { const y = surface(...a); row.push({ a, b, y, down: y - surface(...b) }); };
    for (let s = -landing + 0.15; s < length - 0.1; s += 0.3) [-1, 1].forEach((k, i) => { const half = s < 0 ? deck : stair; add(sides[i], spot(s, k * (half - 0.2)), spot(s, k * (half + 0.45))); });
    for (let w = -deck + 0.2; w <= deck - 0.2; w += 0.3) add(sides[2], spot(-landing + 0.2, w), spot(-landing - 0.45, w));
    for (let w = stair + 0.15; w <= deck - 0.2; w += 0.3) [-1, 1].forEach((k, i) => add(sides[3 + i], spot(-0.2, k * w), spot(0.45, k * w)));
    rows.push(...sides);
  }
  return rows;
}
/** Every edge of a stair, ramp or landing with a drop beside it has a railing or a wall, which may stand up to a metre out where the deck is wider. */
export function openEdges(rows: Edge[][], cells: Map<number, number[]>, most = MOST_DROP): { faults: string[]; checked: number; runs: { from: Edge; to: Edge; drop: number }[] } {
  const ray = new THREE.Ray(), [A, B, C, H] = [0, 1, 2, 3].map(() => new THREE.Vector3()), faults: string[] = [], runs: { from: Edge; to: Edge; drop: number }[] = []; let checked = 0;
  const met = (a: Vec2, b: Vec2, y: number) => {
    const long = Math.hypot(b[0] - a[0], b[1] - a[1]); ray.origin.set(a[0], y, a[1]); ray.direction.set((b[0] - a[0]) / long, 0, (b[1] - a[1]) / long);
    for (const key of new Set([square(...a), square((a[0] + b[0]) / 2, (a[1] + b[1]) / 2), square(...b)])) { const p = cells.get(key) ?? []; for (let i = 0; i < p.length; i += 9) { if (Math.min(p[i + 1], p[i + 4], p[i + 7]) > y || Math.max(p[i + 1], p[i + 4], p[i + 7]) < y) continue; A.fromArray(p, i); B.fromArray(p, i + 3); C.fromArray(p, i + 6); if (ray.intersectTriangle(A, B, C, false, H) && H.distanceTo(ray.origin) <= long) return true; } }
    return false;
  };
  for (const row of rows) {
    let run: Edge[] = [];
    const end = () => { if (run.length > 2) { const drop = Math.max(...run.map(r => r.down)), [x, z] = toSite(...run[run.length >> 1].a); if (!OPEN.some(([a, b, r]) => Math.hypot(a - x, b - z) < r)) { runs.push({ from: run[0], to: run[run.length - 1], drop }); faults.push(`a drop of ${drop.toFixed(1)} m has no railing for ${(run.length * 0.3).toFixed(1)} m at ${say(x, z)}`); } } run = []; };
    for (const edge of row) {
      const { a, b, y, down } = edge, far: Vec2 = [a[0] + (b[0] - a[0]) * 1.9, a[1] + (b[1] - a[1]) * 1.9];
      checked++; let safe = down < most; const near: Vec2 = [a[0] - (b[0] - a[0]) * 0.9, a[1] - (b[1] - a[1]) * 0.9]; for (let h = 0.3; h < 1.25 && !safe; h += 0.04) safe = met(near, far, y + h); // walls may stand on the deck, just inside its edge
      if (safe) end(); else run.push(edge);
    }
    end();
  }
  return { faults, checked, runs };
}

/** A crossing runs straight from the end of one walk to the end of the next, and is as wide as both. */
export function crossingFaults(layers: Layer[], world: WorldData): { faults: string[]; checked: number } {
  const flat = layers.filter(l => l.layer === "surface" && l.color !== SOIL).map(l => { let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity; for (const [x, y] of l.rings[0]) { a = Math.min(a, x); b = Math.min(b, y); c = Math.max(c, x); d = Math.max(d, y); } return { ...l, box: [a, b, c, d] }; });
  const tone = ([x, y]: Vec2) => flat.find(({ rings, box: [a, b, c, d] }) => x > a && x < c && y > b && y < d && rings.filter(r => pointInRing(x, y, r)).length % 2)?.color as number | undefined;
  const road = (p: Vec2) => { const t = tone(p); return t !== undefined && ROADS.has(t); }, walk = (p: Vec2) => { const t = tone(p); return t !== undefined && !ROADS.has(t); };
  const faults: string[] = []; let checked = 0;
  for (const { from, to } of ZEBRAS) {
    checked++; const [a, b, c, d] = [...from, ...to].map(p => site(...p)) as Vec2[], mid = (p: Vec2, q: Vec2): Vec2 => [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2], m = mid(a, b), k = mid(c, d), long = Math.hypot(k[0] - m[0], k[1] - m[1]), way: Vec2 = [(k[0] - m[0]) / long, (k[1] - m[1]) / long];
    for (const [p, q, s] of [[a, b, -1], [c, d, 1]] as const) {
      const wide = Math.hypot(q[0] - p[0], q[1] - p[1]), lean = Math.abs((q[0] - p[0]) * way[0] + (q[1] - p[1]) * way[1]) / wide, at = (t: number, o: number): Vec2 => [p[0] + (q[0] - p[0]) * t + way[0] * o * s, p[1] + (q[1] - p[1]) * t + way[1] * o * s], where = say(...toSite(...mid(p, q)));
      if (lean > 0.09) faults.push(`the crossing meets the walk askew at ${where}`);
      if ([0.06, 0.3, 0.5, 0.7, 0.94].some(t => !walk(at(t, 0.15)) || !road(at(t, -0.15)))) faults.push(`the crossing doesn't end at the edge of the walk at ${where}`);
      if ([-0.08, 1.08].some(t => walk(at(t, 0.15)) && walk(at(t < 0 ? t - 0.1 : t + 0.1, 0.15)))) faults.push(`the crossing is narrower than the walk at ${where}`);
    }
  }
  // Mapped crossings: beyond each edge of the road the walk goes on around the middle of the bars, which are a little wider than most walks
  for (const { kind, points } of world.paths) {
    if (kind !== "crossing" || points.length < 2) continue;
    for (const line of [points, [...points].reverse()]) {
      // From the middle of the crossing out to the first point off the road
      const total = line.slice(1).reduce((s, q, i) => s + Math.hypot(q[0] - line[i][0], q[1] - line[i][1]), 0), at = (s: number): [Vec2, Vec2] => { let left = s; for (let i = 1; i < line.length; i++) { const a = line[i - 1], b = line[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (left <= l || i === line.length - 1) return [[a[0] + (b[0] - a[0]) * left / l, a[1] + (b[1] - a[1]) * left / l], [(b[0] - a[0]) / l, (b[1] - a[1]) / l]]; left -= l; } return [line[0], [1, 0]]; };
      let s = total / 2; while (s < total + 3 && road(at(s)[0])) s += 0.1; if (s === total / 2 || s >= total + 3) continue; checked++;
      const [p, [u, v]] = at(s + 0.35), covered = (w: number) => tone([p[0] - v * w, p[1] + u * w]) !== undefined, room = (side: number) => { let w = 0; while (w < 1.2 && covered(w * side)) w += 0.1; return w; }, [left, right] = [room(1), room(-1)], where = say(...toSite(...p));
      if (MISSED.some(([a, b]) => { const [x, z] = toSite(...p); return Math.hypot(a - x, b - z) < 1; })) continue;
      if (!covered(0)) faults.push(`a crossing ends at the lawn at ${where}`); else if (Math.min(left, right) < 0.55) faults.push(`a crossing runs past the side of its walk by ${(1.35 - Math.min(left, right)).toFixed(1)} m at ${where}`);
    }
  }
  return { faults, checked };
}

/** Bushes, tall grass and trees stay off the fields. */
export function fieldFaults(scene: THREE.Object3D, terrain: Terrain): { faults: string[]; checked: number } {
  const fields: [string, Vec2[]][] = [["soccer field on V1 Green", SOCCER_FIELD.map(p => site(...p))], ["soccer field by Seagram", SOCCER], ...a21Fields().map((ring, i): [string, Vec2[]] => [`field ${i} north of Columbia`, ring]), ...PARK_DIAMONDS.map((d, i): [string, Vec2[]] => [`ball field ${i} in the park`, d.grass]), ...SEAGRAM_DIAMONDS.map(({ home, way }, i): [string, Vec2[]] => [`ball field ${i} by Seagram`, [[0, 4], [28, 32], [0, 60], [-28, 32]].map(([a, b]): Vec2 => [home[0] + way[1] * a + way[0] * b, home[1] - way[0] * a + way[1] * b])])];
  const count = new Map<string, { n: number; at: Set<string> }>(), v = new THREE.Vector3(), m = new THREE.Matrix4(); let checked = 0;
  const see = (name: string, e: number, y: number, n: number) => { for (const [field, ring] of fields) if (pointInRing(e, n, ring) && y > terrain.heightAt(e, n) + 0.12 && y < terrain.heightAt(e, n) + 2.4) { const key = `${field}: ${name}`, own = count.get(key) ?? { n: 0, at: new Set<string>() }; own.n++; if (own.at.size < 400) own.at.add(toSite(e, n).map(q => Math.round(q)).join()); count.set(key, own); } };
  scene.traverse(o => {
    const mesh = o as THREE.InstancedMesh; if (!mesh.isMesh || !/tree|foliage|shrub|bush|plant|grass|reed|flower|tuft|leaf|leaves|green/i.test(`${mesh.name} ${mesh.parent?.name}`)) return; checked++;
    if (mesh.isInstancedMesh) for (let i = 0; i < mesh.count; i++) { mesh.getMatrixAt(i, m); m.premultiply(mesh.matrixWorld); v.setFromMatrixPosition(m); see(mesh.name, v.x, terrain.heightAt(v.x, -v.z) + 1, -v.z); }
    else { const at = mesh.geometry.getAttribute("position"); for (let i = 0; i < at.count; i++) { v.fromBufferAttribute(at, i).applyMatrix4(mesh.matrixWorld); see(mesh.name, v.x, v.y, -v.z); } }
  });
  return { faults: [...count].map(([what, { n, at }]) => `${n} points of plants stand on the ${what}, such as at ${[...at].filter((_, i) => i % Math.ceil(at.size / 6) === 0).join(" and ")}`), checked };
}

/** Squares that hold an edge with a drop, and what could stand on it. */
export const besideDrops = (rows: Edge[][]) => new Set(rows.flat().filter(r => r.down >= MOST_DROP).flatMap(({ a, b }) => [-0.7, 0, 0.6, 1, 1.9].map(t => square(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t))));

/** Painted lines that face the ground. They are there, but nobody sees them (yield teeth of A23, ovals of A19). */
export function paintDown(scene: THREE.Object3D): { faults: string[]; checked: number } {
  const faults = new Set<string>(); let checked = 0;
  scene.traverse(o => {
    if (!(o instanceof THREE.Mesh) || !o.name.startsWith("paths-markings")) return; const at = o.geometry.getAttribute("position"), index = o.geometry.index, n = index ? index.count : at.count;
    for (let i = 0; i < n; i += 3) {
      const [a, b, c] = [0, 1, 2].map(k => index ? index.getX(i + k) : i + k), area = (at.getZ(b) - at.getZ(a)) * (at.getX(c) - at.getX(a)) - (at.getX(b) - at.getX(a)) * (at.getZ(c) - at.getZ(a)); checked++;
      // Rounding leaves slivers thinner than a millimetre that nobody can see
      const longest = Math.max(...[[a, b], [b, c], [c, a]].map(([p, q]) => Math.hypot(at.getX(p) - at.getX(q), at.getZ(p) - at.getZ(q))));
      if (area < -1e-3 * longest) faults.add(`paint faces down at ${say(...toSite(at.getX(a), -at.getZ(a)))}`);
    }
  });
  return { faults: [...faults], checked };
}

/** An upright kerb face with a depth bias shows through the paving in front of it as a dark slit when it is seen edge-on. */
function slitFaults(scene: THREE.Object3D): string[] {
  const kerbs = scene.getObjectByName("paths-curbs"); if (!(kerbs instanceof THREE.Mesh)) return ["the kerbs are missing"];
  const normal = kerbs.geometry.getAttribute("normal"), finishes = [kerbs.material].flat() as THREE.Material[], groups = kerbs.geometry.groups.length ? kerbs.geometry.groups : [{ start: 0, count: normal.count, materialIndex: 0 }];
  let slits = 0; for (const { start, count, materialIndex = 0 } of groups) if (finishes[materialIndex].polygonOffset) for (let i = start; i < start + count; i += 3) if (Math.abs(normal.getY(i)) < 0.5) slits++;
  return slits ? [`${slits} upright kerb faces are drawn with a depth bias`] : [];
}

/** Drives that meet a slanted edge of a lot. They join it with a small cut corner, without a wedge of lawn between (viewed on 2026-12-30). */
const SLANTED: Vec2[] = [[485.6, -610.6], [898.4, 283], [1212.6, -243], [-255.6, 27.4]];

export function checkWholeCampus(scene: THREE.Object3D, world: WorldData, terrain: Terrain): void {
  const layers = (scene.userData.paving ?? []) as Layer[];
  const joints = jointFaults(layers, (x, z) => !SQUARE.some(([, places]) => places.some(([a, b]) => Math.hypot(a - x, b - z) < 1.5)), [SOIL], ROADS).map(([, text]) => { const [x, z] = text.split(" at ")[1].split(",").map(Number); return `${text} (${areaOf(x, z)})`; });
  const rows = flightEdges(terrain), edges = openEdges(rows, facesNear(scene, besideDrops(rows))), crossings = crossingFaults(layers, world), fields = fieldFaults(scene, terrain), paint = paintDown(scene), mouths = mouthFaults(world.paths, world.parking ?? [], (x, z) => !SLANTED.some(([a, b]) => Math.hypot(a - x, b - z) < 0.5)), faults = [...mouths.faults.map(f => f[1]), ...slitFaults(scene), ...crossedFaults((world.parking ?? []).flatMap(l => [l.footprint, ...(l.holes ?? [])].map((ring, i): [string, Vec2[]] => [i ? `island ${i} in lot ${l.id}` : `lot ${l.id}`, ring]))).map(f => f[1]), ...paint.faults, ...joints, ...edges.faults, ...crossings.faults, ...fields.faults];
  assert(layers.length > 100 && edges.checked > 500 && crossings.checked > 80 && fields.checked > 3 && paint.checked > 1000 && mouths.checked > 40, `The campus checks saw too little: ${[layers.length, edges.checked, crossings.checked, fields.checked, paint.checked, mouths.checked]}`);
  assert(!faults.length, `${faults.length} faults across the campus:\n  ${faults.join("\n  ")}`);
  console.log(`Campus: straight joints in ${layers.length} pieces of paving, rails at ${edges.checked} edges, ${crossings.checked} ends of crossings, ${mouths.checked} drives that meet lots at full width, and no plants on sports fields.`);
}
