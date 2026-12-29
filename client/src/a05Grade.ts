import type { Building, ParkingLot, Vec2 } from "@wc/shared";
import type { Terrain } from "./terrain";
import { a05LotLevel, BLAIR_STREET, ELORA_STREET, GATE_LANDING, GATE_STREET, lesterX, REZ_COURT, site, toSite } from "./a05Site";

// Finished ground around Rez-One and along Phillip. The survey grid is 2 m
// wide, so pavement laid straight on it bends at every cell and tilts
// towards the lower lots. Pads, drives and the street get a designed level
// here instead. Lawns between them ease from one edge to the next.

/** A paved area with its own level, in site metres. Earlier zones win where two overlap. */
export interface GradeZone {
  ring: Vec2[];
  /** Finished level at a point, given the existing ground there. */
  level: (x: number, z: number, ground: number) => number;
  /** Set for neighbouring lots and buildings. They hold their ground this far beyond the ring, in metres. */
  holds?: number;
  /** The zone also finishes the upper banks of creeks inside it. With "bed" it refines the bed as well, whose level it must keep itself. */
  banks?: true | "bed";
}

const clamp = (t: number) => Math.max(0, Math.min(1, t));
const mix = (a: number, b: number, t: number) => a + (b - a) * clamp(t);
export function along(knots: [number, number][], x: number): number {
  const n = knots.length;
  if (n <= 8) {
    let i = 1;
    while (i < n - 1 && x > knots[i][0]) i++;
    const [a, h] = knots[i - 1], [b, k] = knots[i];
    return mix(h, k, (x - a) / (b - a));
  }
  let lo = 1, hi = n - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (x > knots[mid][0]) lo = mid + 1;
    else hi = mid;
  }
  const [a, h] = knots[lo - 1], [b, k] = knots[lo];
  return mix(h, k, (x - a) / (b - a));
}
/** The same profile with its bends rounded over a few metres. */
const eased = (knots: [number, number][], x: number, run: number) => {
  const n = knots.length;
  const step = run * 0.25;
  const x0 = x - run;
  let i = 1;
  if (n > 8) {
    let lo = 1, hi = n - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (x0 > knots[mid][0]) lo = mid + 1;
      else hi = mid;
    }
    i = lo;
  } else {
    while (i < n - 1 && x0 > knots[i][0]) i++;
  }
  let sum = 0;
  for (let k = 0; k < 9; k++) {
    const q = x0 + k * step;
    while (i < n - 1 && q > knots[i][0]) i++;
    const k0 = knots[i - 1], k1 = knots[i];
    const a = k0[0], h = k0[1], b = k1[0], v = k1[1];
    let t = (q - a) / (b - a);
    if (t < 0) t = 0; else if (t > 1) t = 1;
    sum += h + (v - h) * t;
  }
  return sum / 9;
};

// Phillip climbs evenly from Columbia to University. Both sidewalks, the
// trail and the roadway share one level at each station.
const street: [number, number][] = [
  [-430, 5.62], [-405, 5.72], [-350, 5.92], [-290, 5.98], [-250, 5.88], [-210, 5.75], [-180, 5.82], [-150, 5.93],
  [-105, 6.13], [-60, 6.35], [-30, 6.5], [0, 6.65], [25, 6.75], [62, 6.8], [88, 7.02], [113, 7.06], [135, 7.2], [152, 7.5], [166, 7.78],
];
export const phillipLevel = (z: number) => eased(street, z, 9);
// Outer edge of the trail and of the east sidewalk as [z, x].
const trailEdge: [number, number][] = [
  [-430, 581.6], [-350, 583.9], [-268, 586], [-208, 587.8], [-175, 588.9], [-129, 591.4], [-97, 592], [-40, 593.5],
  [21, 595.6], [60, 598], [85.6, 598.38], [109.6, 598.9], [113, 599], [139, 599.5], [155, 599.8], [160.7, 598.4],
];
const walkEdge: [number, number][] = [
  [-430, 604.9], [-413, 602.5], [-386, 603.3], [-299, 606.1], [-208, 608.8], [-129, 610.8], [-57, 614.1], [17, 615.9], [74, 617.8],
  [131, 619.9], [150, 620.7], [160.7, 624.3],
];
/** Wall along the trail where the plaza lot comes within 2 m of it. */
export const WALL_WEST: [Vec2, Vec2] = [[598.38, 85.6], [598.9, 109.6]];
const phillipZone: GradeZone = {
  ring: [...trailEdge.map(([z, x]): Vec2 => [x, z]), ...[...walkEdge].reverse().map(([z, x]): Vec2 => [x, z])],
  // Ease into both junctions over their last 25 m.
  level: (_x, z, ground) => {
    const t = clamp(Math.min((z + 430) / 25, (160.7 - z) / 25));
    return mix(ground, phillipLevel(z), t * t * (3 - 2 * t));
  },
};

/** Verge between the corner shops' walk and the trail, which had a trough across it. */
const walkVerge = (x: number, z: number) => mix(6.85, along([[149, 6.99], [151, 6.96], [153.3, 6.95], [155.6, 6.98]], z), (x - 596.2) / 3.6);

/** Stretch of Lester with a level cross-section, by site z. */
export const LESTER_LEVEL: Vec2 = [-425, 160];

/** Blair's north drive, by its centreline and the level at each bend. */
const northDrive: [number, number, number][] = [
  [617, -41.4, phillipLevel(-41.4)], [621.77, -41.46, 6.6], [626.4, -44, 6.66], [631.13, -46.6, 7.2], [640, -47.4, 8.02], [651.69, -47.73, 9.03],
  [655.83, -47.23, 9.38], [659.55, -45.34, 9.7], [662.41, -42.3, 9.94], [664.06, -38.46, 10.07], [664.3, -34.3, REZ_COURT],
];
function driveLevel(x: number, z: number): number {
  let best = Infinity, level = 0;
  for (let i = 1; i < northDrive.length; i++) {
    const [a, b, h] = northDrive[i - 1], [c, d, k] = northDrive[i], u = c - a, v = d - b;
    const t = clamp(((x - a) * u + (z - b) * v) / (u * u + v * v)), gap = Math.hypot(x - a - t * u, z - b - t * v);
    if (gap < best) [best, level] = [gap, h + t * (k - h)];
  }
  return level;
}
// The plaza west of Phillip steps down from the street in three floors: the
// main lot, the stalls beside the east shops and the corner lot. Drives climb
// between them, so every row of stalls stays flat.
const PLAZA_FLOOR = 4.7812;
export const EAST_LEVEL = 5.85, CORNER_LEVEL = 6.55;
const westDrives: { z: number; half: number; knots: [number, number][] }[] = [
  { z: 60.6, half: 4.2, knots: [[566, PLAZA_FLOOR], [579, 5.7], [586.5, 5.95], [598.3, phillipLevel(60.6)]] },
  // It climbs before the corner shop, so that shop's whole front stands on the east floor.
  { z: 113, half: 3.4, knots: [[540, PLAZA_FLOOR], [557, EAST_LEVEL], [579, EAST_LEVEL], [589.5, 6], [599.2, phillipLevel(113)]] },
  { z: 130.6, half: 3, knots: [[592.6, CORNER_LEVEL], [599.3, phillipLevel(130.6)]] },
];
/** Level across the drive at a plaza entrance, by its site z. */
export const plazaRamp = (z: number, x: number) => eased(westDrives.find(q => q.z === z)!.knots, x, 2);
const southDrive: [number, number][] = [[618, phillipLevel(71)], [622, phillipLevel(71) + 0.08], [649, 9.98], [653.5, REZ_COURT]];
/** Level of the drive south of Elora, straight up from the sidewalk. */
export const southDriveLevel = (x: number) => eased(southDrive, x, 2.5);

/** Vehicle chute to Blair's garage as [west, north, east, south], and the bank it cuts through. */
export const CHUTE: [number, number, number, number] = [634, -40.3, 641.9, -36.2];
export const CHUTE_LEVEL = 6.62;
export const bankLevel = (x: number) => along([[626, 6.9], [634, 7.6], [645, REZ_COURT]], x);
/** Retaining walls in front of the court: where the ground steps up. */
export const COURT_EDGE = { stairs: 645.1, lobby: 641, gate: 633.6, lawn: 639.2, landing: [14.5, 18.7] as Vec2, top: 650 };
const box = (x0: number, z0: number, x1: number, z1: number): Vec2[] => [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];
const pad = (ring: Vec2[], level: number): GradeZone => ({ ring, level: () => level });
/** A shopfront meets the back of the sidewalk within its first few metres. */
const front = (ring: Vec2[], sill: number): GradeZone =>
  ({ ring, level: (x, z) => mix(phillipLevel(z), sill, (x - 616 - 0.024 * z) / 3.6) });

const { stairs, lobby, gate, lawn, landing, top } = COURT_EDGE;
const zones: GradeZone[] = [
  // Drives first, so their slope carries through the pads beside them.
  pad(box(CHUTE[0] - 8, CHUTE[1], CHUTE[2], CHUTE[3]), CHUTE_LEVEL),
  { ring: [[617.6, 67.7], [640.6, 67.3], [650, 66.8], [653.6, 66.4], [653.6, 76.6], [617.7, 76.6]], level: x => southDriveLevel(x) },
  { ring: [[615.5, -44.6], [621, -44.8], [629, -50.5], [632, -53.4], [652, -53.9], [659.5, -52.6], [665.8, -48.4], [668.9, -42.5], [669.5, -34], [660.6, -34], [660.6, -38], [658.7, -41], [655, -43.6], [651.4, -44.2], [632.6, -43.6], [627, -40.9], [624, -38.4], [615.5, -38.2]],
    level: driveLevel },
  { ring: box(630, -42.6, stairs, CHUTE[1]), level: x => bankLevel(x) },
  // Street terraces, with the ground under the stairs down at their foot.
  front([[613.4, CHUTE[3]], [stairs, CHUTE[3]], [stairs, -31.6], [lobby, -31.4], [lobby + 1, 7.4], [gate, 7.4], [614.2, 6.8]], BLAIR_STREET),
  front([[614.6, 26.8], [642, 26.8], [642.6, 66], [617.4, 66.4]], ELORA_STREET),
  pad(box(gate, landing[0], top, landing[1]), GATE_LANDING),
  pad(box(gate, landing[1], lawn, 26.8), GATE_LANDING),
  front([[614.2, 6.8], [gate, 7.4], [gate, 26.8], [614.6, 26.8]], GATE_STREET),
  // One level from the court side of the street towers to the rear parking.
  pad([[lobby, -40.3], [660.6, -40.3], [669.5, -39.4], [675.5, -43.3], [752.6, -43.3], [753.6, 53.8], [748.6, 75.2], [653.6, 76.6], [653.6, 66.1], [642, 66.1], [642, 26.6], [lawn, 26.6], [lawn, landing[1]], [gate, landing[1]], [gate, 7.4], [lobby, 7.4]], REZ_COURT),
  // Campus Court's two entrances from Phillip.
  { ring: box(618.2, 85.4, 623.2, 91.8), level: x => mix(phillipLevel(88.6), 7.8, (x - 618.2) / 4.8) },
  { ring: box(619.4, 129.7, 623.3, 132.7), level: x => mix(phillipLevel(131.2), 7.8, (x - 619.4) / 3.9) },
  // Where the trail and that walk climb together to University's sidewalk.
  { ring: box(594.6, 155.6, 602, 160.7), level: (x, z, ground) => {
    const start = mix(157.8, 155.6, (x - 594.6) / 2);
    const foot = mix(walkVerge(x, 155.6), along([[595, 7.09], [600, 7.26]], x), (z - start) / (160.9 - start));
    return mix(foot, phillipZone.level(x, z, ground), (x - 599.4) / 2.4);
  } },
  phillipZone,
  // The walk beside the corner shops and its two links to the trail.
  { ring: box(597.4, 137.6, 599.6, 141), level: x => mix(6.8, phillipLevel(139.3), (x - 597.4) / 2.1) },
  { ring: box(596.2, 150, 600, 155.6), level: walkVerge },
  { ring: [[595.2, 137.6], [598, 137.6], [598.2, 144], [596.9, 148], [596.8, 155.6], [594.3, 155.6], [594.3, 143], [595.2, 142.2]], level: (_x, z) => along([[139, 6.8], [150, 6.85]], z) },
  // Foot of the wall between the trail and the plaza's last row of stalls.
  { ring: [[596.4, 85.6], [WALL_WEST[0][0], 85.6], [WALL_WEST[1][0], 109.6], [578, 109.6], [578, 107.6], [596.4, 106.6]],
    level: (x, z) => PLAZA_FLOOR + rampRise(x, z) },
];

const smooth = (t: number) => clamp(t) ** 2 * (3 - 2 * clamp(t));
/** Height of the plaza lots above their lowest floor on the way up to Phillip. */
export function rampRise(x: number, z: number): number {
  const rise = (drive: number) => Math.max(0, plazaRamp(drive, x) - PLAZA_FLOOR);
  if (z > 127 && z < 134.2) return x > 590.6 ? plazaRamp(130.6, x) - CORNER_LEVEL : 0;
  if (z > 81.5 && x < 577.5) return z >= 108.2 && z <= 118.6 ? rise(113) : 0;
  if (z > 109.6) return z <= 116.4 ? rise(113) : 0;
  if (z < 44 || x < 564) return 0;
  if (z <= 64.8) return rise(60.6) * smooth((z - 44) / 12.4);
  // One flat floor for the stalls beside the east shops. The approach along
  // the north shops climbs to it, and only the aisle bends into the drives.
  const floor = EAST_LEVEL - PLAZA_FLOOR;
  if (x < 577.5) return mix(rise(60.6), eased([[564, 0], [577.5, floor]], x, 1), smooth((z - 64.8) / 3));
  const aisle = clamp((591.6 - x) / 1.6);
  if (z < 72) return mix(rise(60.6), floor, 1 - aisle * (1 - smooth((z - 64.8) / (x < 583.8 ? 2.6 : 5.2))));
  return mix(rise(113), floor, 1 - aisle * (1 - smooth((109.6 - z) / 2.2)));
}
/** Whether the slope at a plaza entrance reaches this point or the grid square around it. */
export const onPlazaRamp = (e: number, n: number) =>
  [-2, 0, 2].some(de => [-2, 0, 2].some(dn => rampRise(...toSite(e + de, n + dn)) > 0.005));

/** Pads, drives and the street in order, then every neighbour that keeps its ground. */
export function a05GradeZones(lots: ParkingLot[], buildings: Building[], terrain: Terrain, beside: GradeZone[] = []): GradeZone[] {
  const near = (ring: Vec2[]) => ring.some(([x, z]) => (x > 570 && x < 775 && z > -445 && z < 175) || (x > 770 && x < 860 && z > -445 && z < 170));
  const ground = (x: number, z: number) => terrain.heightAt(...site(x, z)), lester = lesterZone(ground);
  const kept: GradeZone[] = [];
  const keep = (footprint: Vec2[], reach: number, floor?: number) => {
    const ring = footprint.map(p => toSite(...p));
    if (near(ring)) kept.push({ ring, holds: reach, level: (x, z, ground) => (floor ?? ground) + (x < 600 ? rampRise(x, z) : 0) });
  };
  // A lot stays level out to the grid square around it. The short front lawns
  // on Lester instead slope from the houses to the sidewalk.
  // The corner lot stands above the plaza, so its banks start at the kerb.
  for (const lot of lots) {
    if (lot.id === "w39606000") keep(lot.footprint, 0.5, CORNER_LEVEL);
    else keep(lot.footprint, 4.3);
  }
  for (const b of buildings) keep(b.footprint, b.footprint.some(p => toSite(...p)[0] > 780) ? 1 : 3);
  const ramps = westDrives.map(({ z, half, knots }): GradeZone =>
    ({ ring: box(knots[0][0], z - half, knots[knots.length - 1][0] + 0.6, z + half), level: x => plazaRamp(z, x) }));
  return [...zones, lester, ...frontWalks(ground, lester), ...beside, ...kept, ...ramps];
}
/** Front walks and drives on Lester as [z, half width, inner end], each one even slope down from the sidewalk. */
const LESTER_FRONTS: [number, number, number][] = [
  [-104.5, 1.5, 794], [-88, 3, 790], [-74.6, 1.7, 795], [-54.94, 1.2, 794], [-49.4, 2.7, 794], [-38.18, 1.2, 796.5], [-33.6, 2.2, 795], [-17.17, 2.3, 797.5],
  [-4.8, 2.9, 797], [9.69, 1, 798], [15.6, 2.6, 795.5], [24.45, 1.1, 796], [47.56, 1.3, 798.4], [62.7, 3, 793], [88.5, 3.3, 801.5], [129, 2.9, 801], [136, 1.5, 795],
];
function frontWalks(ground: (x: number, z: number) => number, lester: GradeZone): GradeZone[] {
  return LESTER_FRONTS.map(([z, half, inner]) => {
    const low = ground(inner, z), edge = (at: number) => lesterX(at) - 9.4;
    // The street end follows the hill, so the walk meets the sidewalk across its full width.
    return { ring: box(inner, z - half, edge(z) + 0.3, z + half),
      level: (x, at) => mix(low, lester.level(edge(at), at, ground(edge(at), at)), (x - inner) / (edge(at) - inner)) };
  });
}
/** Lester Street with both sidewalks. It keeps the hill but no longer leans to one side. */
export function lesterZone(ground: (x: number, z: number) => number): GradeZone {
  const [north, south] = LESTER_LEVEL, step = 4, z0 = north - 40;
  const vals: number[] = [];
  for (let z = z0; z <= south + 40; z += step) {
    vals.push([-9, -7, -3.5, 0, 3.5].reduce((sum, off) => sum + ground(lesterX(z) + off, z), 0) / 5);
  }
  const maxIdx = vals.length - 1;
  const sampleUniform = (z: number): number => {
    const f = (z - z0) * 0.25;
    if (f <= 0) return vals[0];
    if (f >= maxIdx) return vals[maxIdx];
    const i = f | 0;
    return vals[i] + (vals[i + 1] - vals[i]) * (f - i);
  };
  const ends = Array.from({ length: 36 }, (_, i) => north + (south - north) * i / 35);
  return {
    ring: [...ends.map((z): Vec2 => [lesterX(z) - 9.4, z]), ...ends.reverse().map((z): Vec2 => [lesterX(z) + 9.4, z])],
    level: (_x, z, h) => {
      const t = clamp(Math.min((z - north) / 25, (south - z) / 25));
      let sum = 0;
      for (let i = -4; i <= 4; i++) sum += sampleUniform(z + i * 4);
      return mix(h, sum / 9, t * t * (3 - 2 * t));
    },
  };
}
/** Lawns that may ease between zones. The bank to Lester and the WCRI aisles keep their survey. */
export const a05Eases = (x: number, z: number) =>
  (x > 780 && z > -430 && z < 162) || x > 560 && x < 757 && !(x > 625 && z < -52 && a05LotLevel(...site(x, z)) !== undefined);
