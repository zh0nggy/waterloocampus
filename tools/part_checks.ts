import * as THREE from "three";
import type { Vec2 } from "@wc/shared";
import { site, toSite } from "../client/src/a05Site";
import { OPENINGS } from "../client/src/landmarks/a04Walls";
import { pointInRing } from "../client/src/pavement";
import type { Terrain } from "../client/src/terrain";
import type { PavingLayer } from "./paving_checks";
import type { Drawn } from "./structure_checks";

// Checks for loose parts, shared by every verified area. A rod in the air, a canopy without a wall behind it or a shelter in a lane
// is drawn without any error, so these look at the finished triangles. All positions are in plot metres.

type Fault = [string, string];
export interface Part { box: [number, number, number, number, number, number]; name: string; tris: number[] }

/** Triangles that share a corner form one part. */
export function parts(drawn: Drawn, inside: (x: number, z: number) => boolean): Part[] {
  const parent: number[] = [], find = (i: number): number => { while (parent[i] !== i) i = parent[i] = parent[parent[i]]; return i; }, corner = new Map<string, number>();
  drawn.tris.forEach(({ p }, t) => {
    parent[t] = t;
    for (let k = 0; k < 9; k += 3) { const key = `${Math.round(p[k] * 50)},${Math.round(p[k + 1] * 50)},${Math.round(p[k + 2] * 50)}`, other = corner.get(key); if (other === undefined) corner.set(key, t); else { const a = find(t), b = find(other); if (a !== b) parent[a] = b; } }
  });
  const found = new Map<number, Part>();
  drawn.tris.forEach(({ p, name }, t) => {
    const id = find(t), own = found.get(id) ?? { box: [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity] as Part["box"], name, tris: [] }; found.set(id, own); own.tris.push(t);
    for (let k = 0; k < 9; k++) { const a = k % 3; own.box[a] = Math.min(own.box[a], p[k]); own.box[a + 3] = Math.max(own.box[a + 3], p[k]); }
  });
  return [...found.values()].filter(({ box: [a, , c, d, , f] }) => inside((a + d) / 2, (c + f) / 2));
}

const REACH = 0.2;
const [A, B, C, P, Q, HIT] = Array.from({ length: 6 }, () => new THREE.Vector3()), FACE = new THREE.Triangle(A, B, C), RAY = new THREE.Ray();
/** Whether a corner or an edge of one triangle touches the other. */
function meets(p: Float64Array, q: Float64Array): boolean {
  for (let k = 0; k < 3; k++) if (Math.max(p[k], p[k + 3], p[k + 6]) + REACH < Math.min(q[k], q[k + 3], q[k + 6]) || Math.max(q[k], q[k + 3], q[k + 6]) + REACH < Math.min(p[k], p[k + 3], p[k + 6])) return false;
  for (const [s, t] of [[p, q], [q, p]]) {
    A.fromArray(t, 0); B.fromArray(t, 3); C.fromArray(t, 6);
    for (let k = 0; k < 9; k += 3) {
      P.fromArray(s, k); FACE.closestPointToPoint(P, HIT); if (HIT.distanceTo(P) < REACH) return true;
      Q.fromArray(s, (k + 3) % 9).sub(P); const long = Q.length(); if (long < 1e-6) continue;
      RAY.set(P, Q.divideScalar(long)); if (RAY.intersectTriangle(A, B, C, false, HIT) && HIT.distanceTo(P) <= long) return true;
    }
  }
  return false;
}

/** Parts that hang in the air: nothing they touch leads down to the ground. `meant` leaves out what really flies, such as wires. */
export function hangFaults(drawn: Drawn, all: Part[], terrain: Terrain, meant: (part: Part) => boolean = () => false): Fault[] {
  // Triangles are kept by square metre. The ground itself carries everything, so its own triangles need no search
  const cells = new Map<number, number[]>(), owner = new Int32Array(drawn.tris.length).fill(-1);
  const over = (p: Float64Array, visit: (key: number) => void) => { for (let x = Math.floor(Math.min(p[0], p[3], p[6]) - REACH); x <= Math.max(p[0], p[3], p[6]) + REACH; x++) for (let z = Math.floor(Math.min(p[2], p[5], p[8]) - REACH); z <= Math.max(p[2], p[5], p[8]) + REACH; z++) visit((x + 2048) * 4096 + z + 2048); };
  const held = all.map(({ box: [a, b, c, d, , f] }) => { for (const x of [a, (a + d) / 2, d]) for (const z of [c, (c + f) / 2, f]) if (b < terrain.heightAt(...site(x, z)) + 0.45) return true; return false; });
  all.forEach(({ tris }, i) => { if (!held[i]) for (const t of tris) { owner[t] = i; over(drawn.tris[t].p, key => { const own = cells.get(key); if (own) own.push(t); else cells.set(key, [t]); }); } });
  const queue = held.flatMap((h, i) => h ? [i] : []);
  for (let q = 0; q < queue.length; q++) for (const t of all[queue[q]].tris) { const p = drawn.tris[t].p; over(p, key => { const own = cells.get(key); if (!own) return; for (const u of own) if (!held[owner[u]] && meets(p, drawn.tris[u].p)) { held[owner[u]] = true; queue.push(owner[u]); } const left = own.filter(u => !held[owner[u]]); if (left.length) cells.set(key, left); else cells.delete(key); }); }
  return all.flatMap((part, i): Fault[] => { if (held[i] || meant(part)) return []; const [a, b, c, d, e, f] = part.box, x = (a + d) / 2, z = (c + f) / 2; return [["loose", `a ${part.name || "part"} of ${(d - a).toFixed(1)} by ${(e - b).toFixed(1)} by ${(f - c).toFixed(1)} m hangs ${(b - terrain.heightAt(...site(x, z))).toFixed(1)} m up at ${x.toFixed(1)},${z.toFixed(1)}`]]; });
}

/** Nothing solid stands in a lane, a bus bay or a yard drive. `lane` says whether a place is one, with room to either side. Parts of an overhead door lie flat in the wall where a drive ends. */
export function overRoadFaults(all: Part[], terrain: Terrain, lane: (x: number, z: number) => boolean, meant: (part: Part) => boolean = () => false): Fault[] {
  return all.flatMap((part): Fault[] => {
    const [a, b, c, d, e, f] = part.box, x = (a + d) / 2, z = (c + f) / 2, inDoor = OPENINGS.some(({ kind, at, out, half }) => { const [u, v] = site(x, z), p = u - at[0], q = v - at[1]; return kind === "shutter" && Math.abs(p * out[0] + q * out[1]) < 0.35 && Math.abs(q * out[0] - p * out[1]) < half + 0.3; }); if (inDoor || d - a > 12 || f - c > 12 || part.name === "paths-curbs" || !lane(x, z) || meant(part)) return [];
    const ground = terrain.heightAt(...site(x, z)); return e < ground + 0.35 || b > ground + 4 ? [] : [["over road", `a ${part.name || "part"} ${(e - b).toFixed(1)} m high stands in a lane at ${x.toFixed(1)},${z.toFixed(1)}`]];
  });
}

/** What is paved, by kind of paving, on a grid. `linked` says whether a paved place belongs to a network that reaches a street. */
export function pavedGrid(layers: PavingLayer[], ring: Vec2[], lots: Vec2[][], stairs: { x: number; z: number; dx: number; dz: number; width: number; landing?: number; run?: number }[]) {
  const STEP = 0.4, xs = ring.map(p => p[0]), zs = ring.map(p => p[1]), X = Math.min(...xs) - 12, Z = Math.min(...zs) - 12, W = Math.ceil((Math.max(...xs) + 12 - X) / STEP), D = Math.ceil((Math.max(...zs) + 12 - Z) / STEP), kind = new Uint8Array(W * D);
  const paint = (rings: Vec2[][], value: number) => {
    const all = rings.flat().map(p => p[1]); let lo = Infinity, hi = -Infinity; for (const z of all) { lo = Math.min(lo, z); hi = Math.max(hi, z); }
    for (let j = Math.max(0, Math.ceil((lo - Z) / STEP)); j <= Math.min(D - 1, Math.floor((hi - Z) / STEP)); j++) {
      const z = Z + j * STEP, spans: number[] = [];
      for (const r of rings) for (let i = 0; i < r.length; i++) { const [a, b] = r[i], [c, d] = r[(i + 1) % r.length]; if (b > z !== d > z) spans.push(a + (z - b) / (d - b) * (c - a)); }
      spans.sort((a, b) => a - b); for (let s = 0; s + 1 < spans.length; s += 2) for (let i = Math.max(0, Math.ceil((spans[s] - X) / STEP)); i <= Math.min(W - 1, Math.floor((spans[s + 1] - X) / STEP)); i++) kind[j * W + i] = value;
    }
  };
  const WALK = 1, LANE = 2, LOT = 3, STAIR = 4;
  for (const { color, layer, rings } of layers) if (layer === "surface" && ![0xcecabf, 0xbcb9ae, 0x6b4a32].includes(color) && rings[0].some(p => { const [x, z] = toSite(...p); return x > X && x < X + W * STEP && z > Z && z < Z + D * STEP; })) paint(rings.map(r => r.map(p => toSite(...p))), [0x4b4f56, 0x54585f, 0x676a6f].includes(color) ? LANE : WALK);
  for (const lot of lots) paint([lot], LOT);
  for (const { x, z, dx, dz, width, landing = 0, run = 4 } of stairs) { const at = (s: number, t: number): Vec2 => [x + dx * s - dz * t, z + dz * s + dx * t], w = width / 2; paint([[at(-landing - 0.6, -w), at(run + 0.8, -w), at(run + 0.8, w), at(-landing - 0.6, w)]], STAIR); }
  // Spread from every lane. A kerb or an edging may lie between two kinds of paving
  const joined = new Uint8Array(W * D), queue: number[] = []; kind.forEach((k, i) => { if (k === LANE) { joined[i] = 1; queue.push(i); } });
  for (let q = 0; q < queue.length; q++) for (const d of [1, -1, W, -W, 2, -2, 2 * W, -2 * W]) { const k = queue[q] + d; if (kind[k] && !joined[k]) { joined[k] = 1; queue.push(k); } }
  const cell = (x: number, z: number) => Math.round((z - Z) / STEP) * W + Math.round((x - X) / STEP), near = (x: number, z: number, on: (k: number) => boolean) => [0, 1, -1, W, -W].some(d => on(cell(x, z) + d));
  return {
    paved: (x: number, z: number) => near(x, z, k => kind[k] > 0), drive: (x: number, z: number) => near(x, z, k => kind[k] === LANE || kind[k] === LOT),
    /** Well inside a lane, away from its kerbs. */
    lane: (x: number, z: number) => [[0, 0], [0.5, 0], [-0.5, 0], [0, 0.5], [0, -0.5]].every(([a, b]) => kind[cell(x + a, z + b)] === LANE), linked: (x: number, z: number) => near(x, z, k => joined[k] === 1),
  };
}

/** Every door and overhead door leads somewhere. The paving in front is part of the network, vehicles reach an overhead door on asphalt,
 *  the sill is level with the ground outside, and the wall is closed on both sides of the frame. */
export function openingFaults(openings: { kind: "door" | "shutter"; at: Vec2; out: Vec2; half: number; y: number }[], drawn: Drawn, terrain: Terrain, { inside, paved, drive, linked, raised }: {
  inside: (x: number, z: number) => boolean; paved: (x: number, z: number) => boolean; drive: (x: number, z: number) => boolean; linked: (x: number, z: number) => boolean; raised: (x: number, z: number) => boolean;
}): Fault[] {
  const faults: Fault[] = [];
  for (const { kind, at, out, half, y } of openings) {
    const [x, z] = toSite(...at); if (!inside(x, z)) continue;
    const spot = (over: number, away: number): Vec2 => toSite(at[0] + out[0] * away - out[1] * over, at[1] + out[1] * away + out[0] * over), [u, v] = spot(0, 1.2), ground = terrain.heightAt(...site(u, v)) + terrain.parkingLift, say = `${x.toFixed(1)},${z.toFixed(1)}`;
    for (const side of [-1, 1]) for (const up of [0.4, 1.6]) { const [a, b] = spot(side * (half + 0.12), 1), [c, d] = spot(side * (half + 0.12), -1.2); if (!drawn.blocked([a, b], [c, d], y + up)) { faults.push(["gap", `one can look past the ${kind} at ${say}`]); break; } }
    if (raised(u, v) || y - ground > 0.9) continue; // Reached by a stair, which has a check of its own
    if (Math.abs(y - ground) > (kind === "door" ? 0.32 : 0.2) && !drawn.column(...spot(0, 0.35)).some(top => y - top > -0.05 && y - top < 0.25 && top > ground + 0.05)) faults.push(["sill", `the ${kind} at ${say} is ${(100 * (y - ground)).toFixed(0)} cm above the ground`]);
    if (kind === "shutter" ? !drive(...spot(0, 2)) : !paved(u, v)) faults.push(["door", `no ${kind === "shutter" ? "drive" : "paving"} in front of the ${kind} at ${say}`]);
    else if (!linked(u, v)) faults.push(["door", `the paving at the ${kind} at ${say} leads nowhere`]);
  }
  return faults;
}

/** The level triangles of a part that face up, near the finished ground. */
const flats = (drawn: Drawn, part: Part): Float64Array[] => part.tris.map(t => drawn.tris[t].p).filter(p => { const nx = (p[4] - p[1]) * (p[8] - p[2]) - (p[5] - p[2]) * (p[7] - p[1]), ny = (p[5] - p[2]) * (p[6] - p[0]) - (p[3] - p[0]) * (p[8] - p[2]), nz = (p[3] - p[0]) * (p[7] - p[1]) - (p[4] - p[1]) * (p[6] - p[0]), n = Math.hypot(nx, ny, nz); return n > 0.4 && Math.abs(ny) > 0.995 * n && Math.max(p[1], p[4], p[7]) > part.box[4] - 0.03; });

/** A pad or slab shows its whole top: the ground covers no corner of one that is meant to be seen. */
export function buriedFaults(drawn: Drawn, all: Part[], terrain: Terrain, meant: (part: Part) => boolean = () => false): Fault[] {
  return all.flatMap((part): Fault[] => {
    const [a, , c, d, e, f] = part.box, x = (a + d) / 2, z = (c + f) / 2; if (d - a > 9 || f - c > 9 || Math.abs(e - terrain.heightAt(...site(x, z))) > 0.45 || /paving|paths|road|ground|terrain|lawn/.test(part.name) || meant(part)) return [];
    let clear = 0, under = 0, deep = 0;
    for (const p of flats(drawn, part)) for (const [u, v] of [[0.04, 0.04], [0.92, 0.04], [0.04, 0.92], [0.5, 0.04], [0.04, 0.5], [0.48, 0.48], [0.33, 0.33]]) {
      const w = 1 - u - v, at = (k: number) => p[k] * u + p[k + 3] * v + p[k + 6] * w, over = terrain.heightAt(...site(at(0), at(2))) + 0.005 - at(1); if (over > 0) { under++; deep = Math.max(deep, over); } else clear++;
    }
    return clear && under ? [["buried pad", `the ground covers part of a ${part.name || "part"} of ${(d - a).toFixed(1)} by ${(f - c).toFixed(1)} m, up to ${(100 * deep).toFixed(0)} cm deep, at ${x.toFixed(1)},${z.toFixed(1)}`]] : [];
  });
}

/** Two pieces of one wall lie in one plane. A piece that stands a little in front of the wall it carries on looks misplaced. `meant` leaves out real piers and offsets: [x, z, radius]. */
export function wallStepFaults(drawn: Drawn, inside: (x: number, z: number) => boolean, meant: [number, number, number][] = [], least = 0.1, most = 0.6): Fault[] {
  type Wall = { side: string; at: number; from: number; to: number; low: number; high: number };
  const spans = new Map<string, Wall[]>();
  for (const { p, name } of drawn.tris) {
    if (!/brick/i.test(name)) continue;
    const nx = (p[4] - p[1]) * (p[8] - p[2]) - (p[5] - p[2]) * (p[7] - p[1]), ny = (p[5] - p[2]) * (p[6] - p[0]) - (p[3] - p[0]) * (p[8] - p[2]), nz = (p[3] - p[0]) * (p[7] - p[1]) - (p[4] - p[1]) * (p[6] - p[0]), n = Math.hypot(nx, ny, nz); if (n < 0.4 || Math.abs(ny) > 0.01 * n) continue;
    const across = Math.abs(nx) > 0.999 * n ? 0 : Math.abs(nz) > 0.999 * n ? 2 : -1; if (across < 0) continue;
    const along = 2 - across, side = (across ? "z" : "x") + ((across ? nz : nx) > 0 ? "+" : "-"), us = [p[along], p[along + 3], p[along + 6]], ys = [p[1], p[4], p[7]], at = Math.round(p[across] * 100) / 100, key = `${side}${at}`;
    spans.set(key, [...spans.get(key) ?? [], { side, at, from: Math.min(...us), to: Math.max(...us), low: Math.min(...ys), high: Math.max(...ys) }]);
  }
  // The triangles of one plane that touch make one piece
  const walls: Wall[] = [];
  for (const own of spans.values()) { let last: Wall | undefined; for (const w of own.sort((a, b) => a.from - b.from)) if (last && w.from < last.to + 0.05) { last.to = Math.max(last.to, w.to); last.low = Math.min(last.low, w.low); last.high = Math.max(last.high, w.high); } else walls.push(last = { ...w }); }
  const faults: Fault[] = [];
  walls.forEach((v, i) => walls.slice(i + 1).forEach(w => {
    const step = Math.abs(v.at - w.at); if (v.side !== w.side || step < least || step > most || Math.min(v.to - v.from, w.to - w.from) < 1.5 || Math.min(v.high, w.high) - Math.max(v.low, w.low) < 1.5) return;
    const gap = Math.max(v.from, w.from) - Math.min(v.to, w.to); if (gap > 0.4 || gap < -0.8) return;
    const u = Math.max(v.from, w.from), [x, z] = v.side[0] === "x" ? [v.at, u] : [u, v.at]; if (inside(x, z) && !meant.some(([a, b, r]) => Math.hypot(a - x, b - z) < r)) faults.push(["wall step", `a brick wall steps ${(100 * step).toFixed(0)} cm out of line at ${x.toFixed(1)},${z.toFixed(1)}`]);
  }));
  return faults;
}

/** No curb runs on inside a wall. It is drawn a little towards the viewer, so it shows through as a pale line along the foot of the wall, and across its doors. */
export function curbFaults(drawn: Drawn, walls: Vec2[][]): Fault[] {
  const found = new Map<string, [number, number]>(), deep = [[0, 0], [0.05, 0], [-0.05, 0], [0, 0.05], [0, -0.05]]; // Beside a wall it may touch
  for (const { p, name } of drawn.tris) {
    if (name !== "paths-curbs") continue;
    const x = (p[0] + p[3] + p[6]) / 3, z = (p[2] + p[5] + p[8]) / 3;
    if (walls.some(ring => deep.every(([u, v]) => pointInRing(x + u, z + v, ring)))) found.set(`${Math.round(x / 5)},${Math.round(z / 5)}`, [x, z]);
  }
  return [...found.values()].map(([x, z]): Fault => ["curb in a wall", `a curb runs inside a wall at ${x.toFixed(1)},${z.toFixed(1)}`]);
}
