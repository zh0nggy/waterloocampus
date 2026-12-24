import * as THREE from "three";
import type { Vec2 } from "@wc/shared";
import { toSite } from "../a05Site";
import { SHELL_CANOPY } from "../a11Plans";
import type { Obstacle } from "../collision";
import { MASK_ALL_PATHS, MASK_ANY_ROAD, type PavementIndex } from "../pavement";
import type { Terrain } from "../terrain";
import { addPrism, color } from "./a05Shell";
import { addRail } from "./a05Homes";
import { addBoardFence } from "./a05Lots";
import { addDrapedCap, addFlatCap, addLamppost, addRingWalls, buildGasStationCanopy, ensureCCW, type EastBuckets, type SurveyedTree } from "./eastShared";

// Grounds of Westmount and Bauer (A11): the forecourt of the gas station,
// fences, garden beds and street lights, and the fields and shelter in the
// west of Waterloo Park. In local metres [east, north].

const TIMBER = color(0x8a6749), DARK_TIMBER = color(0x5f4736), WHITE = color(0xeceae4), STEEL = color(0x6b7175), CONCRETE = color(0xc6c3bc), SEAT = color(0x9da3a8);
type P3 = [number, number, number];

/** A square bar between two points in the scene. */
function beam(b: EastBuckets, p: P3, q: P3, size: number, col: THREE.Color): void {
  const d = new THREE.Vector3(q[0] - p[0], q[1] - p[1], q[2] - p[2]).normalize();
  const s = new THREE.Vector3().crossVectors(d, Math.abs(d.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0)).normalize().multiplyScalar(size / 2), t = new THREE.Vector3().crossVectors(s, d).normalize().multiplyScalar(size / 2);
  const at = (o: P3, i: number, j: number): P3 => [o[0] + s.x * i + t.x * j, o[1] + s.y * i + t.y * j, o[2] + s.z * i + t.z * j];
  for (const [i, j, k, l] of [[-1, -1, 1, -1], [1, -1, 1, 1], [1, 1, -1, 1], [-1, 1, -1, -1]]) b.trim.quad(at(p, k, l), at(p, i, j), at(q, i, j), at(q, k, l), col);
}

const round = (e: number, n: number, r: number, sides = 8): Vec2[] => Array.from({ length: sides }, (_, i) => [e + Math.cos(i / sides * Math.PI * 2) * r, n + Math.sin(i / sides * Math.PI * 2) * r]);
const turned = (e: number, n: number, w: number, d: number, yaw: number): Vec2[] => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => [e + Math.cos(yaw) * i * w / 2 - Math.sin(yaw) * j * d / 2, n + Math.sin(yaw) * i * w / 2 + Math.cos(yaw) * j * d / 2]);

/** Street lights on Westmount, Bauer and University. */
export const A11_LAMPS: Vec2[] = [[168.4, -696.3], [199.5, -715.8], [230.1, -739.1], [258.6, -767.5], [280.8, -790.5], [300.4, -817.1], [316.3, -845.3], [330.6, -848.5], [356.1, -827.7], [389.7, -800.8], [420.4, -773.6], [445.1, -741.6], [472.4, -708.6], [104.2, -739], [93.8, -771.3], [98.6, -806], [92.4, -838], [353.2, -784]];

/** Each light on the nearest clear ground away from its street, turned to face it. */
export const lampSpots = (pavement: PavementIndex): { at: Vec2; turn: number }[] => A11_LAMPS.flatMap(([e, n]) => {
  const road = pavement.nearestPathMask(e, n, MASK_ANY_ROAD, 16);
  // The one between the lots has no street to face
  const turn = road ? Math.atan2(road.cy - n, road.cx - e) : 0.7;
  for (let s = 0; s < 8; s += 0.25) for (let k = 0; k < 12; k++) {
    const at: Vec2 = [e + Math.cos(turn + k * Math.PI / 6) * s, n + Math.sin(turn + k * Math.PI / 6) * s];
    if (!pavement.inPathMask(...at, MASK_ALL_PATHS, 0.3) && !pavement.inParking(...at)) return [{ at, turn }];
  }
  return [];
});

export const TIMBER_FENCES: Vec2[][] = [
  // Along the field beside Luther Village
  [[449.23, -804.07], [450.77, -802.94], [493.68, -774.98], [497.54, -773.53], [500.99, -772.01], [534.53, -739.93]], [[497.54, -773.53], [509.57, -790.98]],
  // Gardens of Westcourt Place towards University
  [[122.4, -792.6], [117.6, -797.4], [108.4, -835.6], [111.4, -837]], [[127.2, -768.4], [122.2, -780.6], [121.4, -792]],
];
const CHAIN_FENCES: Vec2[][] = [[[305.4, -811.6], [336.6, -786.4], [341.4, -790.2]], [[343.4, -787.4], [346.4, -785.2]]];

/** The dog run east of the park lane: its fence, from the gate past the bays and round. The far sides are estimated. */
export const DOG_RUN: Vec2[] = [[378.5, -716.6], [390.5, -689.1], [409.8, -697.5], [397.8, -725]];
const DOG_GATE: Vec2[] = [[379.8, -713.6], [382.55, -714.8], [381.25, -717.8]];

export function buildA11Grounds(b: EastBuckets, pavement: PavementIndex, terrain: Terrain): Obstacle[] {
  const obstacles: Obstacle[] = [], y = (e: number, n: number) => terrain.heightAt(e, n);
  const post = (e: number, n: number, r: number, top: number) => obstacles.push({ footprint: round(e, n, r), maxY: top });

  buildGasStationCanopy(SHELL_CANOPY, b, terrain, "shell");
  const ring = ensureCCW(SHELL_CANOPY), [ce, cn] = [0, 1].map(k => ring.reduce((sum, p) => sum + p[k], 0) / 4), long = Math.atan2(-822.3 + 830.33, 324.13 - 314.53);
  obstacles.push(...[-3.4, 3.4].map(s => ({ footprint: turned(ce + Math.cos(long) * s, cn + Math.sin(long) * s, 1.6, 1, long), maxY: y(ce, cn) + 2 })));
  // The price pylon shows its colours only
  {
    const [e, n] = [306.4, -822.2] as Vec2, g = y(e, n), yaw = 0.72;
    for (const s of [-0.85, 0.85]) b.trim.box(e + Math.cos(yaw) * s, g + 3, -(n + Math.sin(yaw) * s), 0.2, 6.6, 0.2, yaw, SEAT);
    b.panel.box(e, g + 5.35, -n, 2.1, 1.9, 0.32, yaw, color(0xf2c629), 3, 3);
    b.panel.box(e, g + 4.1, -n, 2.1, 0.45, 0.32, yaw, color(0xd42b24), 3, 3);
    b.panel.box(e, g + 2.95, -n, 2.1, 1.7, 0.3, yaw, WHITE, 3, 3);
    obstacles.push({ footprint: turned(e, n, 2.2, 0.5, yaw), maxY: g + 6.3 });
  }

  for (const line of TIMBER_FENCES) obstacles.push(...addBoardFence(b, terrain, line.map(p => toSite(...p)), 1.85));
  addDrapedCap(b.trim, DOG_RUN, terrain, 0.05, color(0xa08a6e));
  const mesh = color(0x2b2e30);
  for (const [line, col] of [...CHAIN_FENCES.map((q): [Vec2[], THREE.Color] => [q, STEEL]), [[...DOG_RUN, DOG_RUN[0]], mesh], [DOG_GATE, STEEL]] as [Vec2[], THREE.Color][]) for (let i = 1; i < line.length; i++) {
    const [p, q] = [line[i - 1], line[i]], n = Math.max(1, Math.round(Math.hypot(q[0] - p[0], q[1] - p[1]) / 2.6)), at = (k: number): Vec2 => [p[0] + (q[0] - p[0]) * k / n, p[1] + (q[1] - p[1]) * k / n];
    for (let k = 0; k < n; k++) addRail(b, at(k), at(k + 1), y(...at(k)), y(...at(k + 1)), 1.5, col, 2.6, 0.035);
    const len = Math.hypot(q[0] - p[0], q[1] - p[1]);
    obstacles.push({ footprint: turned((p[0] + q[0]) / 2, (p[1] + q[1]) / 2, len, 0.12, Math.atan2(q[1] - p[1], q[0] - p[0])), maxY: Math.max(y(...p), y(...q)) + 1.5 });
  }

  // Community garden behind the station: raised beds between mown paths
  const soil = color(0x6a4f3a), leaf = [0x5d8a3f, 0x7a9a48, 0x4f7a3c].map(color), yaw = Math.atan2(23, 28.9);
  for (let i = 0; i < 7; i++) for (let j = 0; j < 2; j++) {
    const s = 3.4 + i * 4.8, d = j * 2.9 - 1.45, e = 307.9 + Math.cos(yaw) * s - Math.sin(yaw) * d, n = -811.7 + Math.sin(yaw) * s + Math.cos(yaw) * d;
    if (pavement.inParking(e, n)) continue;
    const g = y(e, n);
    b.siding.box(e, g + 0.12, -n, 3.6, 0.5, 1.6, yaw, TIMBER, 2, 1);
    b.trim.box(e, g + 0.36, -n, 3.4, 0.06, 1.4, yaw, soil);
    for (const t of [-1.2, -0.4, 0.4, 1.2]) addPrism(b.foliage, e + Math.cos(yaw) * t, n + Math.sin(yaw) * t, g + 0.38, g + 0.72 + ((i + j) % 3) * 0.14, 0.32, 0.12, 6, leaf[(i + j) % 3]);
    obstacles.push({ footprint: turned(e, n, 3.6, 1.6, yaw), maxY: g + 0.5 });
  }

  for (const { at: [e, n], turn } of lampSpots(pavement)) {
    addLamppost(b, e, n, y(e, n), turn);
    post(e, n, 0.2, y(e, n) + 6);
  }
  obstacles.push(...fields(b, terrain), ...shelter(b, terrain));
  return obstacles;
}

/** Goal mouths as [post, post, the same posts at the back of the net]. */
export const A11_GOALS: [Vec2, Vec2, Vec2, Vec2][] = [
  [[309.04, -544.82], [306.85, -539.82], [307.55, -545.48], [305.35, -540.47]], [[324.87, -579.69], [322.52, -574.75], [323.39, -580.38], [321.04, -575.45]],
  [[346.52, -522.53], [348.72, -527.54], [348.02, -521.88], [350.21, -526.89]], [[362.01, -556.08], [364.36, -561.01], [363.48, -555.38], [365.83, -560.31]],
  [[321.59, -505.64], [326.41, -503.08], [320.82, -504.21], [325.65, -501.65]], [[326.93, -502.98], [331.76, -500.41], [326.17, -501.54], [330.99, -498.98]],
];
/** Mown fields, by their corners. */
export const A11_FIELDS: Vec2[][] = [[[278, -530], [331, -502], [380, -590], [327, -618]], [[328, -623], [381, -593], [396, -620], [343, -650]]];
const STANDS: [Vec2, Vec2][] = [[[324.66, -513.55], [328.4, -511.92]], [[354.08, -587.82], [350.88, -589.3]], [[360.8, -528.6], [362.73, -532.44]], [[363.55, -535.6], [365.8, -539.26]], [[365.9, -542.42], [368.37, -545.94]]];
const TABLES: Vec2[] = [[473.14, -610.89], [475.87, -591.56], [419.88, -527.29], [457.87, -558.38], [484.5, -547.5]];

function table(b: EastBuckets, e: number, n: number, y: number, yaw: number, top = TIMBER): Obstacle {
  const at = (s: number, d: number): Vec2 => [e + Math.cos(yaw) * s - Math.sin(yaw) * d, n + Math.sin(yaw) * s + Math.cos(yaw) * d];
  b.siding.box(e, y + 0.75, -n, 1.9, 0.07, 0.76, yaw, top, 2, 1);
  for (const d of [-0.68, 0.68]) { const [p, q] = at(0, d); b.siding.box(p, y + 0.45, -q, 1.9, 0.06, 0.28, yaw, top, 2, 1); }
  for (const s of [-0.68, 0.68]) for (const side of [-1, 1]) {
    const [p, q] = [at(s, side * 0.74), at(s, side * 0.22)];
    beam(b, [p[0], y, -p[1]], [q[0], y + 0.72, -q[1]], 0.07, WHITE);
  }
  for (const s of [-0.68, 0.68]) { const [p, q] = [at(s, -0.72), at(s, 0.72)]; beam(b, [p[0], y + 0.4, -p[1]], [q[0], y + 0.4, -q[1]], 0.06, WHITE); }
  return { footprint: turned(e, n, 1.9, 1.6, yaw), maxY: y + 0.8 };
}

function fields(b: EastBuckets, terrain: Terrain): Obstacle[] {
  const obstacles: Obstacle[] = [], y = (p: Vec2) => terrain.heightAt(...p), chalk = color(0xe3e8d6);
  for (const ring of A11_FIELDS) ring.forEach((p, i) => {
    // Faint broken touchlines, inset from the edge of the mown grass
    const c: Vec2 = [ring.reduce((s, q) => s + q[0], 0) / 4, ring.reduce((s, q) => s + q[1], 0) / 4], inset = (q: Vec2): Vec2 => { const d = Math.hypot(q[0] - c[0], q[1] - c[1]); return [q[0] + (c[0] - q[0]) * 4 / d, q[1] + (c[1] - q[1]) * 4 / d]; };
    const [a, d] = [inset(p), inset(ring[(i + 1) % 4])], len = Math.hypot(d[0] - a[0], d[1] - a[1]), u: Vec2 = [(d[0] - a[0]) / len, (d[1] - a[1]) / len];
    for (let s = 0; s + 1.6 < len; s += 2.6) {
      const at = (t: number, side: number): P3 => { const q: Vec2 = [a[0] + u[0] * t - u[1] * side, a[1] + u[1] * t + u[0] * side]; return [q[0], y(q) + 0.05, -q[1]]; };
      b.paint.quad(at(s, -0.05), at(s + 1.6, -0.05), at(s + 1.6, 0.05), at(s, 0.05), chalk);
    }
  });
  for (const [p, q, r, s] of A11_GOALS) {
    const g = Math.max(y(p), y(q)), at = ([e, n]: Vec2, h: number): P3 => [e, g + h, -n], mid = (a: P3, c: P3, t: number): P3 => [a[0] + (c[0] - a[0]) * t, a[1] + (c[1] - a[1]) * t, a[2] + (c[2] - a[2]) * t];
    beam(b, at(p, -0.3), at(p, 2.4), 0.12, WHITE); beam(b, at(q, -0.3), at(q, 2.4), 0.12, WHITE); beam(b, at(p, 2.4), at(q, 2.4), 0.12, WHITE);
    for (const [front, back] of [[p, r], [q, s]]) { beam(b, at(front, 2.36), at(back, 0.05), 0.05, WHITE); beam(b, at(front, 0.05), at(back, 0.05), 0.05, WHITE); }
    beam(b, at(r, 0.05), at(s, 0.05), 0.05, WHITE);
    for (let k = 1; k < 8; k++) beam(b, mid(at(p, 2.36), at(q, 2.36), k / 8), mid(at(r, 0.05), at(s, 0.05), k / 8), 0.02, WHITE);
    for (let k = 1; k < 5; k++) beam(b, mid(at(p, 2.36), at(r, 0.05), k / 5), mid(at(q, 2.36), at(s, 0.05), k / 5), 0.02, WHITE);
    for (const e of [p, q]) obstacles.push({ footprint: round(...e, 0.08), maxY: g + 2.4 });
    obstacles.push({ footprint: turned((r[0] + s[0]) / 2, (r[1] + s[1]) / 2, Math.hypot(s[0] - r[0], s[1] - r[1]), 0.1, Math.atan2(s[1] - r[1], s[0] - r[0])), maxY: g + 1 });
  }
  for (const [p, q] of STANDS) {
    const len = Math.hypot(q[0] - p[0], q[1] - p[1]), u: Vec2 = [(q[0] - p[0]) / len, (q[1] - p[1]) / len], yaw = Math.atan2(u[1], u[0]), mid: Vec2 = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
    // The rows climb away from the nearer field
    const c: Vec2 = [330, -558], side = (c[0] - mid[0]) * -u[1] + (c[1] - mid[1]) * u[0] > 0 ? -1 : 1, g = y(mid);
    for (let row = 0; row < 3; row++) {
      const d = side * row * 0.62, [e, n] = [mid[0] - u[1] * d, mid[1] + u[0] * d], h = 0.42 + row * 0.34;
      b.panel.box(e, g + h, -n, len, 0.07, 0.3, yaw, row === 2 ? TIMBER : SEAT, 2, 1);
      for (const s of [-0.42, 0, 0.42]) b.trim.box(e + u[0] * len * s, g + h / 2 - 0.1, -(n + u[1] * len * s), 0.07, h + 0.12, 0.07, yaw, STEEL);
    }
    obstacles.push({ footprint: turned(mid[0] - u[1] * side * 0.62, mid[1] + u[0] * side * 0.62, len, 1.6, yaw), maxY: g + 1.2 });
  }
  TABLES.forEach((p, i) => obstacles.push(table(b, ...p, y(p), i * 0.7)));
  return obstacles;
}

/** Shelter in the park: six timber posts under a red hip roof on a round pad. */
function shelter(b: EastBuckets, terrain: Terrain): Obstacle[] {
  const [e, n] = [457.1, -653.1] as Vec2, posts: Vec2[] = [[459.8, -652.7], [458.5, -655.8], [455.1, -656.2], [453.1, -653.5], [454.4, -650.4], [457.8, -650]];
  const c: Vec2 = [posts.reduce((s, p) => s + p[0], 0) / 6, posts.reduce((s, p) => s + p[1], 0) / 6], pad = round(...c, 5.6, 24), top = Math.max(...pad.map(p => terrain.heightAt(...p))) + 0.06, red = color(0x9a4a3f), OAK = color(0x7d4f34), eave = top + 2.75;
  void e; void n;
  addRingWalls(b.panel, pad, top - 0.8, top, CONCRETE, 4, 1);
  addFlatCap(b.panel, pad, top, CONCRETE);
  const out = (p: Vec2, r: number): P3 => { const d = Math.hypot(p[0] - c[0], p[1] - c[1]); return [c[0] + (p[0] - c[0]) * r / d, 0, -(c[1] + (p[1] - c[1]) * r / d)]; };
  const order = [...posts].sort((p, q) => Math.atan2(p[1] - c[1], p[0] - c[0]) - Math.atan2(q[1] - c[1], q[0] - c[0]));
  order.forEach((p, i) => {
    const q = order[(i + 1) % 6], up = ([x, , z]: P3, h: number): P3 => [x, h, z], [a, d] = [out(p, 4.5), out(q, 4.5)], [f, g] = [out(p, 0.7), out(q, 0.7)];
    b.trim.box(p[0], top + 1.4, -p[1], 0.22, 2.8, 0.22, Math.atan2(p[1] - c[1], p[0] - c[0]), OAK);
    b.trim.box(p[0], top + 0.1, -p[1], 0.34, 0.2, 0.34, Math.atan2(p[1] - c[1], p[0] - c[0]), color(0x2e3133));
    beam(b, [p[0], eave - 0.12, -p[1]], [q[0], eave - 0.12, -q[1]], 0.2, OAK);
    for (const [s, t] of [[p, q], [q, p]]) beam(b, [s[0], eave - 0.95, -s[1]], [s[0] + (t[0] - s[0]) * 0.24, eave - 0.18, -(s[1] + (t[1] - s[1]) * 0.24)], 0.11, OAK);
    b.roof.quad(up(a, eave - 0.2), up(d, eave - 0.2), up(g, eave + 1.85), up(f, eave + 1.85), red);
    b.trim.quad(up(d, eave - 0.24), up(a, eave - 0.24), up(f, eave + 1.8), up(g, eave + 1.8), TIMBER);
    b.trim.quad(up(a, eave - 0.38), up(d, eave - 0.38), up(d, eave - 0.18), up(a, eave - 0.18), WHITE);
    b.trim.quad(up(d, eave - 0.38), up(a, eave - 0.38), up(a, eave - 0.18), up(d, eave - 0.18), WHITE);
  });
  addPrism(b.roof, ...c, eave + 1.8, eave + 2.3, 0.8, 0.22, 6, color(0x7c3a32));
  addPrism(b.roof, ...c, eave + 2.3, eave + 2.95, 0.12, 0.08, 6, red);
  const obstacles = order.map((p): Obstacle => ({ footprint: round(...p, 0.18), maxY: eave }));
  for (const [i, p] of ([[458.16, -651.98], [456.87, -654.95], [454.93, -652.35]] as Vec2[]).entries()) obstacles.push(table(b, ...p, top, i * 1.05, color(0x9a7a58)));
  return obstacles;
}

const row = (a: Vec2, b: Vec2, count: number, kind: SurveyedTree["kind"], h: number): SurveyedTree[] => Array.from({ length: count }, (_, i) => {
  const t = count === 1 ? 0.5 : i / (count - 1);
  return { e: a[0] + (b[0] - a[0]) * t + ((i * 7) % 5 - 2) * 0.35, n: a[1] + (b[1] - a[1]) * t + ((i * 3) % 5 - 2) * 0.35, kind, h: h * (0.86 + ((i * 5) % 7) * 0.045), note: "satellite 2026, Street View 2025-07" };
});
export const A11_TREES: SurveyedTree[] = [
  // Big maples on the lawns along Westmount, and spruces behind the apartments
  ...row([166, -733], [262, -806], 9, "broad", 12.5), ...row([269, -818], [289, -845], 3, "broad", 11.5),
  // Maples between the bays and the dog run
  ...row([379.9, -709.4], [386.4, -694.4], 3, "broad", 10),
  ...row([196.6, -789], [205, -801], 3, "spruce", 12), ...row([212, -805], [232, -826], 4, "spruce", 12.5), ...row([246, -841], [255, -853], 3, "spruce", 11.5),
  ...row([143, -757], [178, -778], 4, "broad", 9.5), ...row([112, -760], [101, -806], 5, "broad", 11.5), ...row([102.6, -816], [98.4, -836], 3, "pine", 12),
  ...row([140, -797], [134.6, -823], 3, "young", 5), ...row([164, -811.4], [184, -815], 3, "young", 5), ...row([106, -843.8], [116, -844.6], 4, "columnar", 4),
  // Between the station and the park, and along Bauer
  ...row([296, -775], [313, -764], 3, "broad", 9), ...row([297, -806], [303, -816], 2, "young", 5.5), ...row([336, -845], [384, -806.4], 6, "young", 5.5),
  ...row([383, -834], [350, -861], 7, "young", 5), ...row([412, -800], [452, -765], 5, "broad", 9), ...row([462, -793], [488, -776.6], 4, "young", 6), ...row([471, -833], [490, -856], 3, "broad", 8),
];
