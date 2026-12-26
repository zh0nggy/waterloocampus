import type * as THREE from "three";
import type { Vec2 } from "@wc/shared";
import { A10_TRACKS, DIAMONDS, type Diamond, DOME_RING, FENCE, FIELD_HOUSE, FIELD_PAD, fieldPoint, onTrack, PLAYGROUND, SEAGRAM_CURB, SEAGRAM_LENGTH, seagram, SeagramStop, SHELTERS, SOCCER } from "../a10Site";
import type { Obstacle } from "../collision";
import { MASK_ANY_ROAD, type PavementIndex, pointInRing } from "../pavement";
import type { Terrain } from "../terrain";
import { addLeafyShrub } from "./a05Buildings";
import { addRail } from "./a05Homes";
import { addPrism, color } from "./a05Shell";
import { addDrapedCap, addDrapedStripe, addFlatCap, addLamppost, addRingWalls, addTree, type EastBuckets, type TreeKind } from "./eastShared";

// The ball diamonds, playground, fences, street paint and planting between
// Seagram and the light rail, in local east and north metres.

const clay = color(0xcfb193), turf = color(0x4f8648), pitch = color(0x67994f), chalk = color(0xf2f0e8), mesh = color(0x23272a), steel = color(0x8f979c), pale = color(0xc3c8ca), red = color(0xb8473c), gravel = color(0xb9ae9b);
const white = color(0xeeeadd), yellow = color(0xe0b13a), leaf = color(0x55803f), stone = color(0xa39b8c), timber = color(0x7a6148), rubber = color(0x4a4f52), concrete = color(0xb9b4a8), dirt = color(0xa08a6c);

/** Trees as [east, north, height, kind], from the satellite view. */
export const A10_TREES: [number, number, number, TreeKind?][] = [
  // Seagram and the lots
  [713, -113.4, 5.4, "young"], [706.6, -119.6, 5, "young"], [731.4, -108.8, 7.6, "spruce"], [699, -146.4, 11, "spruce"], [708.4, -150.4, 10.4, "spruce"], [717, -160, 8.6], [696.4, -153.4, 9.4], [711.4, -168.6, 9], [723.6, -172.4, 8], [752.4, -130.2, 5, "young"],
  [835, -27.6, 5.6], [862, 7.6, 5.2, "young"], [884, 26, 6], [886.6, 15.4, 6.6], [893.4, 1, 6.4], [899.4, -5.4, 7.4], [907, -10.8, 7], [914.4, -8, 7.8], [922.4, -4.4, 8.4], [930.2, 3.6, 7.2], [938.6, 11.4, 6.8], [946.8, 19.6, 7.4], [956, 26, 8], [962.6, 30.4, 7.6],
  [912.4, 46.2, 11.4], [926.8, 60.6, 9.6], [930.6, 49.4, 11], [964.6, 71, 8.4],
  // Between the club and the dome
  [909.6, -63.4, 9.6], [915, -71.4, 11.2], [905.4, -56.6, 7.6], [920.4, -79.6, 9.8], [912.8, -80, 8.4], [927, -92, 6.4],
  // The wood south of the club's lot
  [799.6, -128, 10.4], [808, -121.4, 9.6], [816.4, -128.4, 11], [806.4, -137.4, 12], [797, -144.4, 11.4], [789.4, -150.4, 9.4], [811.6, -145.4, 10.6], [820, -142, 8.8], [804.6, -157, 11.6], [794.4, -162.8, 10], [786.6, -171.4, 11.8, "spruce"], [806.8, -172.4, 9], [796, -178.4, 8.4], [788, -186.4, 8.6], [780.8, -193, 10.4, "spruce"], [813.6, -160.4, 8.6], [822.6, -155.4, 7.4], [785, -160.4, 9.6],
  [758.4, -163.8, 6.4], [764.4, -170, 7], [766.4, -157.8, 6], [751.4, -183.8, 7.4], [745.6, -184.8, 6.8],
  // South of the south diamond, and along the twin trail
  [797.4, -211, 4.4, "young"], [789.4, -211.6, 4.6, "young"], [808.6, -211.6, 12.4, "spruce"], [796.4, -232.4, 8.6, "spruce"], [803.6, -238.4, 8], [811, -246, 9], [818, -252.6, 8.8], [835.6, -262.4, 10.4], [846.6, -264, 11.4], [856, -265.6, 10.8], [837.4, -272, 9.6], [863.6, -272, 9.4], [858, -258.8, 7.8],
  [789.6, -250, 5.4, "young"], [805.6, -266.4, 5.8, "young"], [823.6, -285.4, 6], [856.6, -291, 9.4], [866, -297.4, 9.8], [872.6, -307.4, 9], [868, -317.4, 8.6], [878.6, -290.6, 10.6], [879, -326, 8.8], [886.8, -334.4, 9],
  // The wood beside the wide trail
  [884.4, -266, 10.6], [879.4, -276, 9.8], [892.6, -262.4, 9.4], [903, -270, 9], [896.6, -283.6, 10.6], [888, -297, 11.4], [885.6, -311, 11], [898.6, -299.6, 10], [902, -322, 7.8], [918.4, -283, 10.8, "spruce"], [917.6, -297, 10.4, "spruce"], [921.4, -311.4, 11.4, "spruce"], [913.4, -331.4, 8.8], [923.6, -339.6, 9.4],
  [917.6, -240.4, 10.4, "spruce"], [909.4, -247, 8.6], [919.6, -252.4, 8.8], [917.6, -262.4, 8],
  [941.6, -238.4, 9.8], [950.4, -229.4, 11], [960.6, -236, 10.6], [942, -253.6, 11.4], [953, -249, 12.4], [964, -253, 10.8], [938.4, -268.4, 9.6], [949.6, -266.4, 11.8], [961.4, -269.8, 11], [943.6, -283, 10.4], [955.6, -285.4, 11.6], [964.6, -290.4, 10], [941, -299, 9.8], [952.4, -302.6, 10.8], [962, -310, 11.2], [946.4, -317.4, 9.6], [957.6, -325.4, 11], [965.6, -334.4, 9.4], [952.6, -336.4, 8.8],
  [960.6, -219.8, 10.8], [965.4, -209.4, 9.6],
  // Eby Farm
  [933.4, -362, 10.6], [935.4, -372.6, 9.4], [918.6, -379, 9.8], [925.4, -346.4, 7.8], [941.8, -363, 10.4], [943, -374, 9.8], [945.6, -391.6, 10.8], [952.8, -390, 9.6], [943.2, -401.6, 11.4, "spruce"], [952, -404.4, 11], [951.4, -416, 9.4], [959.4, -423.4, 8.8], [956.6, -434.6, 8.4], [965.4, -446, 8.6], [906.8, -369, 6],
  // Young trees round the diamonds
  ...([[896.6, -225.6], [892.6, -229.4], [888.4, -234.4], [884.6, -239], [881.2, -243.4], [911, -221.6], [903.6, -231], [920.4, -217.8], [933, -212.4], [940, -207.8], [948, -201.4], [840.6, -152.6], [833.6, -146.4], [842.4, -160.6], [856, -88.4], [835.6, -103.4], [842.6, -113.2]] as Vec2[]).map(([e, n]): [number, number, number, TreeKind] => [e, n, 4.4, "young"]),
];
/** Street lamps in metres along Seagram. */
const LAMPS = [44, 84, 124, 164, 208, 240, 270, 330, 366];

const inPad = (d: Diamond, e: number, n: number): boolean => pointInRing(e, n, FIELD_PAD.map(p => fieldPoint(d, ...p)));
/** Ground without grass: the diamonds, the pitch, the playground and the dome. */
export const bareGround = (e: number, n: number): boolean => DIAMONDS.some(d => inPad(d, e, n)) || pointInRing(e, n, SOCCER) || pointInRing(e, n, PLAYGROUND) || pointInRing(e, n, DOME_RING) || onTrack(e, n) || SHELTERS.some(([x, y]) => Math.hypot(x - e, y - n) < 3.6);

export function buildA10Grounds(b: EastBuckets, buildings: Vec2[][], pavement: PavementIndex, terrain: Terrain): Obstacle[] {
  const obstacles: Obstacle[] = [], lift = terrain.parkingLift, ground = (p: Vec2) => terrain.heightAt(...p);
  const solid = (acc: EastBuckets["trim"], ring: Vec2[], y0: number, y1: number, col: THREE.Color, stops = true) => { addRingWalls(acc, ring, y0, y1, col); addFlatCap(acc, ring, y1, col); if (stops) obstacles.push({ footprint: ring, maxY: y1 }); };
  /** A box from p to q, `half` metres to each side. */
  const bar = (p: Vec2, q: Vec2, half: number): Vec2[] => { const len = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, d: Vec2 = [-(q[1] - p[1]) / len * half, (q[0] - p[0]) / len * half]; return [[p[0] + d[0], p[1] + d[1]], [q[0] + d[0], q[1] + d[1]], [q[0] - d[0], q[1] - d[1]], [p[0] - d[0], p[1] - d[1]]]; };
  const mix = (p: Vec2, q: Vec2, t: number): Vec2 => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
  const disc = ([e, n]: Vec2, r: number, k = 16): Vec2[] => Array.from({ length: k }, (_, i) => [e + r * Math.cos(i / k * 2 * Math.PI), n + r * Math.sin(i / k * 2 * Math.PI)]);
  const along = (line: Vec2[], step: number, run: (p: Vec2, q: Vec2) => void) => line.slice(1).forEach((c, i) => { const n = Math.max(1, Math.round(Math.hypot(c[0] - line[i][0], c[1] - line[i][1]) / step)); for (let k = 0; k < n; k++) run(mix(line[i], c, k / n), mix(line[i], c, (k + 1) / n)); });
  const wire = (line: Vec2[], h: number, col = mesh, step = 3, skip = false) => along(line, step, (p, q) => {
    if (skip && [0.1, 0.5, 0.9].some(t => pavement.inPathMask(...mix(p, q, t), 0xffff, 0.2))) return;
    addRail(b, p, q, ground(p), ground(q), h, col, 1.5, 0.03); obstacles.push({ footprint: bar(p, q, 0.06), maxY: Math.min(ground(p), ground(q)) + h });
  });
  /** A mesh screen with a post at each end. */
  const screen = (p: Vec2, q: Vec2, y0: number, y1: number, col = mesh, rows = 5) => {
    for (const c of [p, q]) addPrism(b.trim, ...c, y0 - 0.3, y1, 0.06, 0.06, 5, col);
    const len = Math.hypot(q[0] - p[0], q[1] - p[1]);
    for (let i = 0; i <= rows; i++) { const y = y0 + (y1 - y0) * i / rows; solid(b.trim, bar(p, q, 0.02), y - 0.025, y + 0.025, col, false); }
    for (let k = 1; k < len / 0.6; k++) { const c = mix(p, q, k * 0.6 / len); addPrism(b.trim, ...c, y0, y1, 0.014, 0.014, 3, col, false); }
    obstacles.push({ footprint: bar(p, q, 0.08), maxY: y1 });
  };
  const boulder = (p: Vec2, r: number) => { const y = ground(p); addPrism(b.brick, ...p, y - 0.2, y + r * 0.8, r, r * 0.6, 7, stone); obstacles.push({ footprint: disc(p, r * 0.9, 7), maxY: y + r * 0.8 }); };
  const bench = (p: Vec2, yaw: number) => { const y = ground(p) + 0.05, d: Vec2 = [Math.cos(yaw) * 0.9, Math.sin(yaw) * 0.9], a: Vec2 = [p[0] - d[0], p[1] - d[1]], c: Vec2 = [p[0] + d[0], p[1] + d[1]]; solid(b.siding, bar(a, c, 0.25), y + 0.38, y + 0.47, timber); for (const t of [0.12, 0.88]) solid(b.trim, bar(mix(a, c, t - 0.03), mix(a, c, t + 0.03), 0.2), y - 0.15, y + 0.38, mesh, false); };

  for (const d of DIAMONDS) {
    const at = (u: number, v: number) => fieldPoint(d, u, v), y = d.level, cap = (ring: Vec2[], up: number, col: THREE.Color) => addDrapedCap(b.trim, ring.map(p => at(...p)), terrain, up, col);
    // Clay all round, then the outfield between the foul lines and the skinned infield
    cap(FIELD_PAD, 0.04, gravel); cap(FENCE, 0.09, clay);
    const arc = Array.from({ length: 19 }, (_, i): Vec2 => { const a = (20.3 + 139.4 * i / 18) * Math.PI / 180; return [24 * Math.cos(a), 14.2 + 24 * Math.sin(a)]; });
    const track = FENCE.slice(2, 11).map(([u, v]): Vec2 => { const l = Math.hypot(u, v - 14); return [u * (1 - 5 / l), 14 + (v - 14) * (1 - 5 / l)]; });
    cap([[-22.5, 22.5], [-42, 42], ...track, [44, 44], ...arc], 0.15, turf);
    for (const s of [-1, 1]) {
      addDrapedStripe(b.paint, ...at(s * 0.6, 0.6), ...at(s * 43, 43), 0.06, terrain, 0.18, chalk, 12);
      cap(disc([s * 12.9, 12.9], 0.3, 4), 0.13, chalk);
      // Dugouts in line with the bases, then the stands
      const c: Vec2 = [s * (s > 0 ? 15.8 : 14.8), 4.2], ends = [-4, 4].map((k): Vec2 => [c[0] + s * k * 0.707, c[1] + k * 0.707]), out: Vec2 = [s * 0.707, -0.707], back = ends.map(([u, v]): Vec2 => [u + out[0] * 1.4, v + out[1] * 1.4]), front = ends.map(([u, v]): Vec2 => [u - out[0] * 1.4, v - out[1] * 1.4]);
      const ring = [front[0], front[1], back[1], back[0]].map(p => at(...p));
      addDrapedCap(b.trim, ring, terrain, 0.1, concrete);
      for (const [p, q] of [[back[0], back[1]], [front[0], back[0]], [front[1], back[1]]]) screen(at(...p), at(...q), y, y + 2.2, mesh, 4);
      solid(b.panel, ring, y + 2.25, y + 2.42, red, false); solid(b.siding, bar(at(...mix(ends[0], back[0], 0.6)), at(...mix(ends[1], back[1], 0.6)), 0.2), y + 0.4, y + 0.48, timber);
      const turn: Vec2 = [s * 0.618, 0.786], off: Vec2 = [s * 0.786, -0.618], foot: Vec2 = [s * 8.6, -3.4];
      for (let r = 0; r < 5; r++) {
        const p = ([-3, 3] as const).map((k): Vec2 => at(foot[0] + turn[0] * k + off[0] * (r * 0.62 - 1.2), foot[1] + turn[1] * k + off[1] * (r * 0.62 - 1.2)));
        solid(b.panel, bar(p[0], p[1], 0.26), y + 0.32 + r * 0.3, y + 0.4 + r * 0.3, pale, false);
        for (const t of [0.04, 0.5, 0.96]) addPrism(b.trim, ...mix(p[0], p[1], t), y - 0.1, y + 0.33 + r * 0.3, 0.035, 0.035, 4, steel, false);
        if (r === 4) addRail(b, p[0], p[1], y + 1.6, y + 1.6, 0.9, steel, 1.5, 0.02);
      }
      obstacles.push({ footprint: ([[-3, -1.5], [3, -1.5], [3, 1.6], [-3, 1.6]] as Vec2[]).map(([k, o]) => at(foot[0] + turn[0] * k + off[0] * o, foot[1] + turn[1] * k + off[1] * o)), maxY: y + 1.6 });
    }
    cap(disc([0, 25.8], 0.3, 4), 0.13, chalk); cap(disc([0, 0], 0.32, 5), 0.13, chalk); cap(disc([0, 14.2], 1.5, 12), 0.11, color(0xbd9c7c));
    wire(FENCE.map(p => at(...p)), 1.25);
    // The backstop leans over the plate at its top
    const stop: Vec2[] = [FENCE[0], [-10, 3], [-4.6, -4], [4.6, -4], [10.4, 2.4], FENCE[FENCE.length - 1]];
    stop.slice(1).forEach((q, i) => {
      const p = stop[i], tall = i > 0 && i < 4;
      along([p, q], 3.2, (r, s) => {
        screen(at(...r), at(...s), y, y + (tall ? 4.6 : 2.4), mesh, tall ? 8 : 4);
        if (!tall) return;
        const lean = (c: Vec2): Vec2 => { const l = Math.hypot(c[0], c[1] - 3) || 1; return [c[0] - c[0] / l * 0.95, c[1] - (c[1] - 3) / l * 0.95]; }, [r1, s1] = [at(...r), at(...s)], [r2, s2] = [at(...lean(r)), at(...lean(s))];
        for (let k = 0; k < 4; k++) { const [m0, m1] = [mix(r1, r2, k / 3), mix(s1, s2, k / 3)]; solid(b.trim, bar(m0, m1, 0.02), y + 4.6 + k * 0.33, y + 4.65 + k * 0.33, mesh, false); }
      });
    });
    for (const [u, v] of [[-37, 25], [37.6, 23], [-29, 69], [37, 67]]) {
      const p = at(u, v), h = ground(p), way = Math.atan2(d.home[1] - p[1], d.home[0] - p[0]);
      addPrism(b.trim, ...p, h - 0.4, h + 15.5, 0.2, 0.11, 6, steel); b.panel.box(p[0], h + 15.4, -p[1], 0.35, 1.1, 2.6, way, pale, 2, 1); obstacles.push({ footprint: disc(p, 0.24, 6), maxY: h + 15 });
    }
  }

  /** A pyramid over a square with half side r. */
  const tent = (acc: EastBuckets["trim"], [e, n]: Vec2, r: number, y0: number, y1: number, col: THREE.Color) => {
    const c = [[-r, -r], [r, -r], [r, r], [-r, r]].map(([x, z]): [number, number, number] => [e + x, y0, -(n + z)]);
    c.forEach((p, i) => acc.tri(p, c[(i + 1) % 4], [e, y1, -n], col));
    addFlatCap(acc, c.map(([x, , z]): Vec2 => [x, -z]), y0, col, [], false);
  };
  // Paths worn into the grass, with round corners
  for (const [half, ...line] of A10_TRACKS) {
    for (let i = 1; i < line.length; i++) addDrapedCap(b.trim, bar(line[i - 1], line[i], half), terrain, 0.045, dirt);
    for (const p of line) addDrapedCap(b.trim, disc(p, half, 12), terrain, 0.045, dirt);
  }
  // The platform between the tracks: a buff deck with yellow edges and a ramp at each end
  const stop = terrain.seagramStop;
  if (stop) {
    const { half, ramp, top, toe } = SeagramStop, p = (at: number, v: number, up = 0): [number, number, number] => { const s = at < top ? toe(v) : at, [e, n] = stop.at(s, v); return [e, stop.level(s, v) + up, -n]; };
    const quad = (acc: EastBuckets["trim"], s0: number, s1: number, v0: number, v1: number, up: number, col: THREE.Color) => acc.quad(p(s0, v0, up), p(s1, v0, up), p(s1, v1, up), p(s0, v1, up), col);
    const cuts = [-ramp, top, ...Array.from({ length: 12 }, (_, i) => stop.length * (i + 1) / 12), stop.length + ramp];
    cuts.slice(1).forEach((s1, i) => {
      const s0 = cuts[i];
      quad(b.trim, s0, s1, -half, half, 0, color(0xcfc6b0));
      if (s0 >= 0 && s1 <= stop.length + 0.01) for (const [v0, v1] of [[-half, 0.45 - half], [half - 0.45, half]]) quad(b.paint, s0, s1, v0, v1, 0.012, yellow);
      for (const v of [-half, half]) { const [q, r] = v < 0 ? [s0, s1] : [s1, s0]; b.trim.quad(p(q, v, -0.9), p(r, v, -0.9), p(r, v), p(q, v), color(0x9a988f)); }
    });
  }

  // The pitch between the tracks and the club's west lot
  addDrapedCap(b.trim, SOCCER, terrain, 0.05, pitch);
  for (const [p, q] of [[[640.6, -210.4], [636.4, -216]], [[699, -249.6], [694.8, -255.2]]] as [Vec2, Vec2][]) {
    const y = Math.max(ground(p), ground(q)); for (const c of [p, q]) addPrism(b.trim, ...c, y - 0.3, y + 2.1, 0.06, 0.06, 6, white); solid(b.trim, bar(p, q, 0.06), y + 2, y + 2.12, white, false);
  }

  // The playground at Eby Farm
  addDrapedCap(b.trim, PLAYGROUND, terrain, 0.06, rubber); addDrapedCap(b.trim, disc([963.4, -372.4], 3.8), terrain, 0.09, color(0xd3bd92));
  for (const [e, n, r, h] of [[954.4, -366.6, 2.6, 0.8], [957.6, -374.8, 2.1, 0.6]]) { const y = ground([e, n]); addPrism(b.trim, e, n, y, y + h, r, r * 0.45, 14, color(0x5d9a55)); obstacles.push({ footprint: disc([e, n], r * 0.6, 8), maxY: y + h }); }
  ([[960.4, -363.8, red], [965.4, -367, color(0x3f6fa8)], [952.4, -373.6, color(0x4f8f5a)]] as [number, number, THREE.Color][]).forEach(([e, n, col]) => {
    const y = ground([e, n]) + 0.05, box = (r: number): Vec2[] => [[e - r, n - r], [e + r, n - r], [e + r, n + r], [e - r, n + r]];
    solid(b.siding, box(0.95), y - 0.2, y + 1.5, col); tent(b.siding, [e, n], 1.15, y + 1.5, y + 2.4, color(0xe7e0cc)); solid(b.trim, [[e - 0.35, n - 0.98], [e + 0.35, n - 0.98], [e + 0.35, n - 0.9], [e - 0.35, n - 0.9]], y, y + 1.1, mesh, false);
  });
  { // A wooden tractor to climb on
    const [e, n] = [958.4, -369.4], y = ground([e, n]) + 0.06;
    solid(b.siding, [[e - 1.5, n - 0.45], [e + 1.5, n - 0.45], [e + 1.5, n + 0.45], [e - 1.5, n + 0.45]], y + 0.45, y + 1.15, timber); solid(b.siding, [[e - 1.5, n - 0.5], [e - 0.5, n - 0.5], [e - 0.5, n + 0.5], [e - 1.5, n + 0.5]], y + 1.15, y + 1.9, red, false);
    for (const [x, r] of [[-1, 0.62], [1.1, 0.42]]) for (const s of [-0.62, 0.62]) b.trim.box(e + x, y + r, -(n + s), r * 1.8, r * 1.8, 0.24, 0, mesh);
  }
  for (const [e, n, yaw] of [[949.6, -368, 1.2], [956, -379.4, 0.1], [943, -380, 0], [930, -350.4, 0.1], [906, -353.6, 0.6], [929.6, -231.4, 0.5], [851, -291, 1]]) if (!pavement.inPathMask(e, n, 0xffff, 0.3)) bench([e, n], yaw);
  for (const [e, n, r] of [[951, -360, 0.6], [948.6, -375.4, 0.7], [959.4, -379.6, 0.55], [846.6, -96.6, 0.6], [851.8, -101, 0.7], [842, -92.6, 0.5]]) if (!pavement.inPathMask(e, n, 0xffff, 0.8)) boulder([e, n], r);

  // Two open shelters beside the trail
  for (const [e, n] of SHELTERS) {
    const y = ground([e, n]) + 0.04, box = (r: number): Vec2[] => [[e - r, n - r], [e + r, n - r], [e + r, n + r], [e - r, n + r]];
    solid(b.trim, box(2.7), y - 0.6, y + 0.06, concrete, false); for (const p of box(2.2)) { addPrism(b.siding, ...p, y, y + 2.5, 0.1, 0.1, 4, timber); obstacles.push({ footprint: disc(p, 0.14, 5), maxY: y + 2.5 }); }
    solid(b.siding, box(2.75), y + 2.5, y + 2.66, timber, false); tent(b.panel, [e, n], 2.9, y + 2.64, y + 3.7, color(0x74787b)); solid(b.siding, bar([e - 1, n], [e + 1, n], 0.4), y + 0.68, y + 0.78, timber);
  }

  // Fences beside the light rail, the stadium and the dome
  wire([[674.6, -155.4], [696.4, -172.8], [727.4, -197.6]], 1.2, mesh, 2.6, true); wire([[739.8, -207.8], [755, -219.8], [781.6, -242.4]], 1.2, mesh, 2.6, true);
  along([[930.6, -29.4], [940.4, -26.2], [957.4, -18.2]], 2.4, (p, q) => { const y = Math.min(ground(p), ground(q)); solid(b.panel, bar(p, q, 0.05), y - 0.2, y + 2.3, color(0x33383f)); });
  { // The way in to the stadium, without its lettering
    const y = ground([963, -24]) + lift; solid(b.panel, FIELD_HOUSE, y - 1, y + 4.6, color(0x4b3a78)); const [w, s, , e] = FIELD_HOUSE, p = (a: Vec2, c: Vec2) => solid(b.trim, bar(mix(a, c, 0.02), mix(a, c, 0.98), 0.08), y + 3.4, y + 3.9, color(0xd8a93c), false);
    p(w, s); p(e, w); solid(b.trim, bar(mix(e, w, 0.3), mix(e, w, 0.7), 0.1), y - 0.3, y + 2.5, mesh, false);
  }
  wire([[905.4, -40.6], [907.8, -45], [957, -146]], 1.8, steel, 3, true);
  for (let i = 0; i < 6; i++) { const p = mix([939.4, -26.2], [950.4, -21.2], i / 5), y = ground(p); addPrism(b.trim, p[0] + 0.7, p[1] + 1.6, y - 0.2, y + 1.1, 0.11, 0.11, 8, yellow); obstacles.push({ footprint: disc([p[0] + 0.7, p[1] + 1.6], 0.13, 6), maxY: y + 1.1 }); }

  // Seagram: a solid yellow line between two lanes, and a buffered bike lane along each curb
  const line = (s0: number, v0: number, s1: number, v1: number, half: number, col = white) => { const [p, q] = [seagram(s0, v0), seagram(s1, v1)]; if (Math.max(p[0], q[0]) < 968.4) addDrapedStripe(b.paint, ...p, ...q, half, terrain, lift + 0.016, col, 2); };
  const open = (s: number, side: number) => { const p = seagram(s, side < 0 ? -5.4 : SEAGRAM_CURB + 1.1); return !pavement.inPathMask(...p, MASK_ANY_ROAD, 0.4) && !pavement.inParking(...p); };
  const middle = (s: number) => { const t = Math.max(0, Math.min(1, (s - 5) / 28)); return 1.48 * t * t * (3 - 2 * t); }, crossed = (s: number) => pavement.inPathMask(...seagram(s, 1.5), 64, 1.2);
  for (let s = 7; s < SEAGRAM_LENGTH - 1; s++) {
    if (crossed(s) || crossed(s + 1)) continue;
    if (open(s, -1) || s < 280) line(s, middle(s), s + 1, middle(s + 1), 0.06, yellow);
    if (s < 40) continue;
    for (const [side, near, far] of [[-1, -2.3, -1.75], [1, 5.26, 4.71]]) {
      if (!open(s, side) || !open(s + 1, side)) { if (s % 2) line(s, near, s + 1, near, 0.06); continue; }
      line(s, near, s + 1, near, 0.05); line(s, far, s + 1, far, 0.05); if (s % 4 === 0) line(s, near, s + 0.7, far, 0.05);
    }
  }
  /** A bicycle in five strokes, facing the way the lane runs. */
  const bike = (s: number, v: number, way: number) => {
    for (const k of [0, 1.15]) for (let i = 0; i < 8; i++) { const [a, c] = [i, i + 1].map(j => j / 8 * 2 * Math.PI); line(s + way * k + 0.36 * Math.cos(a), v + 0.36 * Math.sin(a), s + way * k + 0.36 * Math.cos(c), v + 0.36 * Math.sin(c), 0.045); }
    line(s, v, s + way * 0.5, v + 0.34, 0.045); line(s + way * 0.5, v + 0.34, s + way * 1.15, v, 0.045); line(s, v, s + way * 0.62, v - 0.1, 0.045);
    for (const k of [2, 2.6]) for (const o of [-0.4, 0.4]) line(s + way * k, v + o, s + way * (k + 0.45), v, 0.06);
  };
  for (const s of [52, 112, 178, 226, 268, 340]) { if (open(s, 1)) bike(s, 6.1, 1); if (open(s, -1)) bike(s + 6, -3.15, -1); }
  // Before the tracks: a cross in the lane and a stop line
  for (const o of [-1, 1]) line(58 + o * 2.4, 2, 58 - o * 2.4, 4.4, 0.12);
  for (const s of [55, 61]) line(s, 1.8, s, 4.6, 0.12);
  line(6.4, 0.2, 6.4, 3.7, 0.2);

  for (const s of LAMPS) {
    const [e, n] = seagram(s, -5.1), [f, m] = seagram(s, 0);
    if (e > 966 || pavement.inPathMask(e, n, 0xffff, 0.15) || pavement.inParking(e, n)) continue;
    addLamppost(b, e, n, ground([e, n]), Math.atan2(m - n, f - e)); obstacles.push({ footprint: disc([e, n], 0.16, 6), maxY: ground([e, n]) + 6 });
  }
  const clear = (e: number, n: number, pad: number) => !pavement.inPathMask(e, n, 0xffff, pad) && !pavement.inParking(e, n) && !bareGround(e, n) && !buildings.some(r => pointInRing(e, n, r));
  A10_TREES.forEach(([e, n, h, kind = "broad"], i) => {
    if (!clear(e, n, 0.5)) return;
    const y = ground([e, n]); addTree(b, e, n, y, kind, h, 100211 + i * 17); obstacles.push({ footprint: disc([e, n], Math.max(0.14, h * 0.022), 6), maxY: y + h * 0.4 });
  });
  // Undergrowth in the wood and along the twin trail
  for (let i = 0; i < 90; i++) { const e = 783 + (i * 37.7) % 42, n = -121 - (i * 23.3) % 72; if (clear(e, n, 0.9)) addLeafyShrub(b, e, n, ground([e, n]) - 0.05, 0.6 + i % 3 * 0.2, 0.9 + i % 4 * 0.25, i % 3 ? leaf : color(0x7d8a52)); }
  for (const [p, q] of [[[846, -301], [962, -440]], [[790, -238], [826, -278]]] as [Vec2, Vec2][]) for (let i = 0; i < 26; i++) { const [e, n] = mix(p, q, (i + 0.5) / 26); for (const o of [-6.4, 9.2]) if (clear(e + o * 0.77, n + o * 0.64, 0.8)) addLeafyShrub(b, e + o * 0.77, n + o * 0.64, ground([e + o * 0.77, n + o * 0.64]) - 0.05, 0.55, 0.9 + i % 3 * 0.2, leaf); }
  return obstacles;
}
