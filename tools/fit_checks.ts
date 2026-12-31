import type { Path, Vec2, WorldData } from "@wc/shared";
import { site, toSite } from "../client/src/a05Site";
import { pathHalfWidth, pointInRing } from "../client/src/pavement";
import { bentJoints } from "../client/src/pavingJoints";
import type { Terrain } from "../client/src/terrain";
import type { Drawn } from "./structure_checks";

// Checks that trees, stairs, walls, ways and lawns fit each other. The user's pictures of A18 showed each of these faults
// (2026-12-29). They work for every area. All positions are in plot metres.

type Fault = [string, string];
type Inside = (x: number, z: number) => boolean;
const say = (x: number, z: number) => `${x.toFixed(1)},${z.toFixed(1)}`;
const away = (x: number, z: number, [a, b]: Vec2, [c, d]: Vec2): number => { const u = c - a, v = d - b, t = Math.max(0, Math.min(1, ((x - a) * u + (z - b) * v) / (u * u + v * v || 1))); return Math.hypot(a + t * u - x, b + t * v - z); };
const near = (world: WorldData, inside: Inside) => world.buildings.map(b => ({ b, ring: b.footprint.map(p => toSite(...p)) })).filter(({ ring }) => ring.some(([x, z]) => [[0, 0], [12, 0], [-12, 0], [0, 12], [0, -12]].some(([u, v]) => inside(x + u, z + v))));

/** No crown reaches into a wall, a gallery or a roof. `crowns` is what the tree builder has drawn: [east, north, foot, top, radius]. */
export function crownFaults(drawn: Drawn, crowns: [number, number, number, number, number][], inside: Inside, slack = 0.1): Fault[] {
  const faults: Fault[] = [], solid = /brick|panel|glass|window|frame|roof|wall|facade|concrete|sides|door/i;
  for (const [e, n, foot, top, r] of crowns) {
    const [x, z] = toSite(e, n); if (!inside(x, z)) continue; let deep = 0, what = "";
    for (const up of [0.2, 0.45, 0.7]) for (let k = 0; k < 16; k++) {
      const u = Math.cos(k * Math.PI / 8), v = Math.sin(k * Math.PI / 8), y = foot + (top - foot) * up, full = r * (up > 0.6 ? 0.8 : 1);
      for (let s = 0; s < full; s += 2) { const t = Math.min(full, s + 2), hit = drawn.hits([x + u * s, z + v * s], [x + u * t, z + v * t], y).find(h => solid.test(h.name) && !/foliage/i.test(h.name)); if (hit) { if (full - s - hit.d > deep) { deep = full - s - hit.d; what = hit.name; } break; } }
    }
    if (deep > slack) faults.push(["tree", `the crown of a tree at ${say(x, z)} reaches ${deep.toFixed(1)} m into a wall (${what})`]);
  }
  return faults;
}

/** The landing lies level with the top step and the way below with the last one, over the whole width of a stair, and both are paved. A ramp may begin at the landing. */
export function landingFaults(flights: { x: number; z: number; dx: number; dz: number; width: number; landing: number; run?: number; top: number; foot?: number }[], terrain: Terrain, paved: Inside, closed: Inside, inside: Inside): Fault[] {
  const faults: Fault[] = [], level = (x: number, z: number) => terrain.surfaceHeightAt(...site(x, z));
  for (const { x, z, dx, dz, width, landing, run = 0, top, foot = top } of flights) {
    if (run < 0.2 || !inside(x, z)) continue; const at = (s: number, w: number): Vec2 => [x + dx * s - dz * w, z + dz * s + dx * w];
    for (const [what, y, spots, most] of [["landing", top, [0.2, 0.6, 1], 0.04], ["way at the foot", foot, [0.25, 0.6, 1], 0.08]] as const) {
      let worst = 0, bare = 0, deep = 0, n = 0, where: Vec2 = [x, z];
      for (const s of spots) for (const k of [-0.42, -0.2, 0, 0.2, 0.42]) { const p = at(what === "landing" ? -landing - s : run + s, k * width); if (closed(...p)) continue; n++; if (!paved(...p)) bare++; if (y - level(...p) > 0.6) deep++; const over = level(...p) - y, slope = what === "landing" ? 0.13 * s : 0, d = Math.sign(over) * Math.max(0, Math.abs(over) - slope); if (Math.abs(d) > Math.abs(worst)) { worst = d; where = p; } }
      if (what === "landing" && deep > n / 2) continue; // The edge of a platform with a railing, which the next flight joins from the side
      if (Math.abs(worst) > most) faults.push(["landing", `the ${what} of the stair at ${say(x, z)} lies ${(100 * worst).toFixed(0)} cm off its step at ${say(...where)}`]);
      if (bare > 3) faults.push(["landing", `the stair at ${say(x, z)} ends on the lawn (${what})`]);
    }
  }
  return faults;
}

/** One face shows on every wall: no second wall lies in its plane, and nothing covers a door or a garage door. */
export function fightFaults(world: WorldData, terrain: Terrain, drawn: Drawn, openings: { kind: string; at: Vec2; out: Vec2; half: number; y: number }[], inside: Inside): { faults: Fault[]; checked: number } {
  const faults: Fault[] = []; let checked = 0;
  for (const { b, ring } of near(world, inside)) if (!b.minHeight) ring.forEach((p, i) => {
    const q = ring[(i + 1) % ring.length], l = Math.hypot(q[0] - p[0], q[1] - p[1]); if (l < 0.8) return; const u = (q[0] - p[0]) / l, v = (q[1] - p[1]) / l, side = pointInRing((p[0] + q[0]) / 2 - v * 0.05, (p[1] + q[1]) / 2 + u * 0.05, ring) ? -1 : 1;
    const twice: number[] = []; let pair = "";
    for (let s = 0.4; s < l - 0.2; s += 0.8) {
      const x = p[0] + u * s, z = p[1] + v * s, a: Vec2 = [x - v * side * 0.5, z + u * side * 0.5], c: Vec2 = [x + v * side * 0.35, z - u * side * 0.35]; if (!inside(...a)) continue; const ground = terrain.heightAt(...site(...a));
      for (const up of [0.7, 1.9, 3.3]) { checked++; const seen = drawn.hits(a, c, ground + up).filter(h => h.front && !/ground|terrain/.test(h.name)); if (seen.length > 1 && seen[1].d - seen[0].d < 0.0015 && seen[0].name !== seen[1].name) { twice.push(s); pair = `${seen[0].name} and ${seen[1].name}`; break; } }
    }
    if (twice.length > 1) faults.push(["two walls", `two walls (${pair}) lie in one plane over ${(twice.length * 0.8).toFixed(1)} m at ${say(p[0] + u * twice[0], p[1] + v * twice[0])}`]);
  });
  for (const { kind, at, out, half, y } of openings) {
    const [x, z] = toSite(...at); if (!inside(x, z)) continue; let covered = 0, n = 0, seenAs = "";
    for (const k of [-0.7, -0.35, 0, 0.35, 0.7]) for (const up of [0.5, 1.2, 1.8]) { n++; const spot = (d: number): Vec2 => toSite(at[0] + out[0] * d - out[1] * k * half, at[1] + out[1] * d + out[0] * k * half), first = drawn.hits(spot(0.8), spot(-0.6), y + up)[0]; if (first && (first.d < 0.68 && !/glass|trim/i.test(first.name) || /sides/i.test(first.name))) { covered++; seenAs = `${first.name} ${first.d.toFixed(2)}`; } }
    if (covered > n / 3) faults.push(["covered door", `a wall (${seenAs}) covers the ${kind} at ${say(x, z)}`]);
  }
  return { faults, checked };
}

/** A walk passes every building with its whole width, and does not run half through a wall. */
export function throughWallFaults(paths: Path[], blocked: Inside, inside: Inside, open: Inside = () => false): Fault[] {
  const faults: Fault[] = [];
  for (const path of paths) {
    if (path.court || path.bridge || path.kind === "crossing") continue; const line = path.points.map(p => toSite(...p)), half = pathHalfWidth(path) - 0.12; if (!line.some(p => inside(...p))) continue;
    const ends = [line[0], line[line.length - 1]]; let run = 0, first: Vec2 | undefined;
    line.slice(1).forEach((q, i) => {
      const p = line[i], l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, u = (q[0] - p[0]) / l, v = (q[1] - p[1]) / l;
      for (let s = 0; s < l; s += 0.25) { const x = p[0] + u * s, z = p[1] + v * s; if (!inside(x, z) || open(x, z) || ends.some(([a, b]) => Math.hypot(a - x, b - z) < half + 0.4)) continue; if ([-half, 0, half].some(k => blocked(x - v * k, z + u * k))) { run += 0.25; first ??= [x, z]; } }
    });
    if (first && run > 0.5) faults.push(["through a wall", `a ${path.kind} of ${(2 * half).toFixed(1)} m runs into a wall for ${run.toFixed(1)} m at ${say(...first)}`]);
  }
  return faults;
}

/** Paving stays flat up to a wall. The bank behind the wall does not come through its foot as spikes. */
export function wallFootFaults(terrain: Terrain, faces: [Vec2, Vec2][], paved: Inside, closed: Inside, inside: Inside, most = 0.1): Fault[] {
  const faults: Fault[] = [];
  for (const [p, q] of faces) {
    const l = Math.hypot(q[0] - p[0], q[1] - p[1]), u = (q[0] - p[0]) / l, v = (q[1] - p[1]) / l; let run = 0, worst = 0, where: Vec2 | undefined;
    for (const side of [-1, 1]) for (let s = 0.3; s < l - 0.2; s += 0.25) {
      const at = (d: number): Vec2 => [p[0] + u * s - v * d * side, p[1] + v * s + u * d * side], a = at(0.03), b = at(0.6), c = at(1.2); if (!inside(...b) || ![a, b, c].every(r => paved(...r) && !closed(...r))) continue;
      const [y, y1, y2] = [a, b, c].map(r => terrain.heightAt(...site(...r))), rise = y - y1 - (y1 - y2) * 0.95; if (Math.abs(rise) > most) { run++; if (Math.abs(rise) > Math.abs(worst)) { worst = rise; where = b; } }
    }
    if (run > 1 && where) faults.push(["wall foot", `the paving ${worst > 0 ? "climbs" : "drops"} ${(100 * Math.abs(worst)).toFixed(0)} cm at the foot of a wall at ${say(...where)}`]);
  }
  return faults;
}

/** Lawn meets a wall in an even line. Where the ground below a building is much higher than the lawn beside it, its triangles come through the wall as teeth. `covered` is paving, stairs and the inside of buildings. */
export function toothFaults(terrain: Terrain, rings: Vec2[][], covered: Inside, inside: Inside, most = 0.12): Fault[] {
  const faults: Fault[] = [];
  for (const ring of rings) for (const side of [-1, 1]) {
    // Just beside the wall, one point every 10 cm
    const spots: Vec2[] = ring.flatMap((p, i) => { const q = ring[(i + 1) % ring.length], l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, u = (q[0] - p[0]) / l, v = (q[1] - p[1]) / l; return Array.from({ length: Math.max(1, Math.round(l / 0.1)) }, (_, k): Vec2 => [p[0] + u * k * 0.1 - v * 0.05 * side, p[1] + v * k * 0.1 + u * 0.05 * side]); });
    const n = spots.length, ys = spots.map(r => !inside(...r) || covered(...r) ? NaN : terrain.heightAt(...site(...r))); let worst = 0, where = spots[0], last = -99;
    const close = () => { if (worst) faults.push(["tooth", `the ground is jagged by ${(100 * worst).toFixed(0)} cm along a wall at ${say(...where)}`]); worst = 0; };
    for (let k = 0; k < n; k++) { const tooth = Math.abs(ys[k] - (ys[(k + n - 4) % n] + ys[(k + 4) % n]) / 2); if (tooth <= most || Number.isNaN(tooth)) continue; if (k - last > 60) close(); last = k; if (tooth > worst) { worst = tooth; where = spots[k]; } }
    close();
  }
  return faults;
}

/** No lawn is left empty: a tree or a shrub stands within `reach` of every spot. `open` is what stays bare on purpose, as a playing field. */
export function bareFaults(boxes: [number, number, number, number][], stands: Vec2[], lawn: Inside, open: Inside = () => false, reach = 13): { faults: Fault[]; checked: number } {
  const cells = new Map<string, Vec2[]>(), key = (x: number, z: number) => `${Math.floor(x / reach)},${Math.floor(z / reach)}`; for (const p of stands) cells.set(key(...p), [...cells.get(key(...p)) ?? [], p]);
  const bare: Vec2[] = []; let checked = 0;
  for (const [x0, z0, x1, z1] of boxes) for (let x = x0 + 1.5; x < x1; x += 3) for (let z = z0 + 1.5; z < z1; z += 3) {
    if (!lawn(x, z) || open(x, z)) continue; checked++; let full = false; for (let i = -1; i < 2 && !full; i++) for (let j = -1; j < 2 && !full; j++) full = (cells.get(key(x + i * reach, z + j * reach)) ?? []).some(([a, b]) => Math.hypot(a - x, b - z) < reach);
    if (!full && !bare.some(([a, b]) => Math.hypot(a - x, b - z) < 12)) bare.push([x, z]);
  }
  return { faults: bare.map(([x, z]): Fault => ["bare lawn", `nothing grows within ${reach} m of ${say(x, z)}`]), checked };
}

/** Plants stand on the lawn, clear of paving, walls and doors. */
export function plantFaults(plants: [number, number, number, number][], pavedNear: (x: number, z: number, room: number) => boolean, closed: Inside): Fault[] {
  return plants.filter(([x, z, r]) => pavedNear(x, z, r) || closed(x, z)).map(([x, z]): Fault => ["plant", `a plant stands on paving, before a door or in a wall at ${say(x, z)}`]);
}

/** Shrubs, wild flowers and tall grass end where the satellite picture shows a mown lawn, a field or a court. `plants` begin with place and radius. */
export function mownFaults(plants: number[][], lawns: Vec2[][]): Fault[] {
  return plants.filter(([x, z, r]) => lawns.some(l => pointInRing(x, z, l) || l.some((p, i) => away(x, z, p, l[(i + 1) % l.length]) < r - 0.05))).map(([x, z]): Fault => ["mown lawn", `a plant stands on a mown lawn or a playing field at ${say(x, z)}`]);
}

/** A straight way keeps to its line and falls evenly, and lies level across: points of its middle line, and half its width. */
export function evenWayFaults(name: string, [p, q]: [Vec2, Vec2], half: number, terrain: Terrain, bend = 0.05, lean = 0.05): Fault[] {
  const l = Math.hypot(q[0] - p[0], q[1] - p[1]), u = (q[0] - p[0]) / l, v = (q[1] - p[1]) / l, y = (s: number, k: number) => terrain.heightAt(...site(p[0] + u * s - v * k, p[1] + v * s + u * k)), faults: Fault[] = [];
  for (let s = 1; s < l - 1; s += 0.5) {
    const over = (y(s - 1, 0) + y(s + 1, 0)) / 2 - y(s, 0), tilt = (y(s, half - 0.15) - y(s, 0.15 - half)) / (2 * half - 0.3); if (Math.abs(over) > bend) { faults.push(["bump", `${name} bends ${(100 * over).toFixed(0)} cm at ${say(p[0] + u * s, p[1] + v * s)}`]); break; }
    if (Math.abs(tilt) > lean) { faults.push(["lean", `${name} leans ${(100 * tilt).toFixed(0)} % at ${say(p[0] + u * s, p[1] + v * s)}`]); break; }
  }
  return faults;
}

/** Two kinds of paving meet along one even line. A seam that turns left and right again within about a metre is a zigzag. */
export function seamFaults(layers: { layer: string; color?: unknown; rings: Vec2[][] }[], inside: (x: number, z: number) => boolean, sharp = 25, within = 1.2): [string, string][] {
  const faults: [string, string][] = [], surfaces = layers.filter(l => l.layer === "surface").map(l => ({ ...l, box: [Math.min(...l.rings[0].map(p => p[0])), Math.min(...l.rings[0].map(p => p[1])), Math.max(...l.rings[0].map(p => p[0])), Math.max(...l.rings[0].map(p => p[1]))] }));
  const tone = (s: { color?: unknown }) => JSON.stringify(s.color);
  const other = (own: { color?: unknown }, e: number, n: number) => surfaces.some(s => s !== own && tone(s) !== tone(own) && e > s.box[0] && e < s.box[2] && n > s.box[1] && n < s.box[3] && pointInRing(e, n, s.rings[0]) && !s.rings.slice(1).some(r => pointInRing(e, n, r)));
  for (const s of surfaces) for (const raw of s.rings) {
    const ring = raw.filter((p, i) => { const q = raw[(i + 1) % raw.length]; return Math.hypot(p[0] - q[0], p[1] - q[1]) > 0.12; }), n = ring.length; if (n < 4) continue;
    const seam = ring.map((p, i) => { const q = ring[(i + 1) % n], l = Math.hypot(q[0] - p[0], q[1] - p[1]), m: Vec2 = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2], u = (q[1] - p[1]) / l * 0.08, v = -(q[0] - p[0]) / l * 0.08; return other(s, m[0] + u, m[1] + v) || other(s, m[0] - u, m[1] - v); });
    const turn = ring.map((p, i) => { const a = ring[(i + n - 1) % n], c = ring[(i + 1) % n], t = Math.atan2(c[1] - p[1], c[0] - p[0]) - Math.atan2(p[1] - a[1], p[0] - a[0]); return seam[(i + n - 1) % n] && seam[i] ? Math.atan2(Math.sin(t), Math.cos(t)) * 180 / Math.PI : 0; });
    for (let i = 0; i < n; i++) {
      if (Math.abs(turn[i]) < sharp || !inside(...toSite(...ring[i]))) continue; let run = 0;
      for (let k = 1; k < n && seam[(i + k - 1) % n]; k++) { const a = ring[(i + k - 1) % n], b = ring[(i + k) % n]; run += Math.hypot(a[0] - b[0], a[1] - b[1]); if (run > within) break; if (Math.abs(turn[(i + k) % n]) >= sharp) { if (Math.sign(turn[(i + k) % n]) !== Math.sign(turn[i])) { const [x, z] = toSite(...ring[i]); faults.push(["seam", `the joint between two pavings zigzags at ${x.toFixed(1)},${z.toFixed(1)}`]); } break; } }
    }
  }
  return faults;
}

/** Where a path of one paving ends at another, the joint runs in one straight line from lawn to lawn. `skip` are colours that are no paving. */
export function jointFaults(layers: { layer: string; color?: unknown; rings: Vec2[][] }[], inside: Inside, skip: number[], roads: ReadonlySet<number>): Fault[] {
  return bentJoints(layers, skip, roads).map(j => toSite(...j.at)).filter(p => inside(...p)).map((p): Fault => ["bent joint", `the joint between two pavings bends at ${say(...p)}`]);
}

/** Outlines that cross themselves: one side of such a ring is drawn inside out, so an island or a lot loses a piece. `rings` is by name. */
export function crossedFaults(rings: Iterable<readonly [string, Vec2[]]>): Fault[] {
  const side = (a: Vec2, b: Vec2, p: Vec2) => (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]), faults: Fault[] = [];
  for (const [name, all] of rings) {
    const ring = all.filter((p, i) => { const q = all[(i + 1) % all.length]; return Math.hypot(p[0] - q[0], p[1] - q[1]) > 1e-3; }), n = ring.length;
    // Tiny loops at a shared corner change nothing that one can see
    const at = ring.flatMap((a, i) => ring.slice(i + 2, i ? n : n - 1).flatMap((c, k): Vec2[] => { const b = ring[(i + 1) % n], d = ring[(i + 3 + k) % n], s = side(a, b, c), t = side(a, b, d), u = side(c, d, a), v = side(c, d, b); if (s * t >= 0 || u * v >= 0) return []; const f = u / (u - v), p: Vec2 = [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]; return [a, b, c, d].some(q => Math.hypot(q[0] - p[0], q[1] - p[1]) < 0.05) ? [] : [p]; }));
    if (at.length) faults.push(["crossed", `the outline of ${name} crosses itself at ${at[0].map(v => v.toFixed(1)).join(",")}`]);
  }
  return faults;
}
