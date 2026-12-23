import type { Building, ParkingLot, Vec2 } from "@wc/shared";
import type { Terrain } from "./terrain";
import type { GradeZone } from "./a05Grade";
import { along, CORNER_LEVEL, EAST_LEVEL, phillipLevel, plazaRamp } from "./a05Grade";
import { site, toSite } from "./a05Site";
import { pointInRing } from "./pavement";
import type { Wall } from "./landmarks/a05Forecourt";
import { tprToEN } from "./transitPlaza";

// Finished ground around the University Shops Plaza, E5, E6 and E7, in the
// site metres of a05Site. The campus walk behind the shops runs at E6's level,
// a wall and a short stair below the service lane. Draped on the survey, that
// step became one slope leaning across the whole walk.

const clamp = (t: number) => Math.max(0, Math.min(1, t));
export const eased = (knots: [number, number][], x: number, run: number) => {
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
const box = (x0: number, z0: number, x1: number, z1: number): Vec2[] => [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];

export const PLAZA_LEVEL = 4.7812;
export const LAB_LEVEL = 4.17;
/** Floor of Rooster's, and the ground hidden under its terrace slab as [west, north, east, south]. */
export const ROOSTERS_LEVEL = 5.95, ROOSTERS_TERRACE: [number, number, number, number] = [542.6, 155.2, 562.3, 159.4];
/** Walk along the south front of the corner shop, level with the east shops. The drive climbs past its west end. */
const CORNER_WALK = { west: 547.7, edge: 110.1, flush: 556.5 };
/** E7's court, levelled by Terrain.gradeForecourt. */
const COURT_LEVEL = 4.7715;
/** Walk and service drive from E7's court past E6, then one even climb to Phillip. */
const rear: [number, number][] = [[380, COURT_LEVEL], [447, COURT_LEVEL], [468, LAB_LEVEL], [541, LAB_LEVEL], [594, phillipLevel(21)]];
export const rearLevel = (x: number) => eased(rear, x, 8);
/** Centre of the retaining wall, just south of the walk, as [x, z]. */
const wallLine: [number, number][] = [[417.8, 34.8], [435, 34.15], [462, 33.25], [480, 32.35], [531.5, 30.35], [546, 29.8]];
export const rearWall = (x: number) => along(wallLine, x);
/** Notch in the lane for the stair: its west end, the last riser and the end of the top landing. */
export const REAR_STAIR = { start: 475.4, crest: 479.2, end: 481.4, depth: 2.2 };
const notch = (x: number) => rearWall(x) + REAR_STAIR.depth;

export const A02_WALLS: Wall[] = (() => {
  const { start, crest, end } = REAR_STAIR, top = PLAZA_LEVEL + 0.2;
  const face = (a: number, b: number): Wall =>
    ({ from: [a, rearWall(a)], to: [b, rearWall(b)], base: Math.min(rearLevel(a), rearLevel(b)), top: [top, top], rail: true });
  const stops = [444, 462, start];
  return [
    ...stops.slice(1).map((x, i) => face(stops[i], x)),
    face(crest, 500), face(500, 531.5), face(531.5, 546),
    { from: [start, rearWall(start) - 0.2], to: [start, notch(start) + 0.3], base: LAB_LEVEL, top: [top, top], rail: true, thick: 0.4 },
    { from: [start, notch(start)], to: [crest, notch(crest)], base: LAB_LEVEL, top: [top, top], rail: true, thick: 0.4 },
    // The walk climbs past the corner of the lab lot.
    { from: [546, 25.6], to: [557.8, 25.25], base: LAB_LEVEL - 0.1, top: [rearLevel(546) + 0.12, rearLevel(557.35) + 0.12], thick: 0.3 },
    // Edge of that raised walk, until the drive reaches its level.
    { from: [CORNER_WALK.west - 0.1, 108.2], to: [CORNER_WALK.west - 0.1, CORNER_WALK.edge + 0.25], base: PLAZA_LEVEL, top: [EAST_LEVEL + 0.2, EAST_LEVEL + 0.2], rail: true, thick: 0.5 },
    { from: [CORNER_WALK.west, CORNER_WALK.edge], to: [CORNER_WALK.flush, CORNER_WALK.edge], base: PLAZA_LEVEL, top: [EAST_LEVEL + 0.2, EAST_LEVEL + 0.2], rail: true, thick: 0.5 },
    { from: [557.8, 25.25], to: [557.6, 20.5], base: LAB_LEVEL - 0.1, top: [rearLevel(557.35) + 0.12, LAB_LEVEL + 0.2], thick: 0.3 },
  ];
})();

const outline = (ring: Vec2[]) => ring.map(p => site(...p));
/** Asphalt courts: the service lane between that wall and the shops, the accessible bays beside E6, and the yard's apron. */
export const A02_COURTS: Vec2[][] = [
  outline([[417.8, 35.3], [435, 34.65], [462, 33.75], [475.2, 33.1], [475.2, 34.9], [479.2, 34.8], [481.4, 34.8], [481.4, 32.9], [484.5, 32.8], [484.5, 40.5], [472, 40.7], [472, 38], [464.5, 38], [464.5, 41.2], [423.4, 42.4], [417.8, 42.4]]),
  outline([[447.4, -24.4], [453.7, -24.5], [454, -5.5], [447.6, -5.3]]),
  outline([[448, 15.8], [460.9, 15.5], [461, 26.3], [448, 26]]),
];
export const onA02Court = (e: number, n: number) => A02_COURTS.some(ring => pointInRing(e, n, ring));
/** Screened utility yard between E6 and E7 as [west, north, east, south]. */
export const UTILITY_YARD: [number, number, number, number] = [449.2, 6.9, 460.4, 15.2];
/** Refuse containers in the lane as [x, z]. */
export const LANE_BINS: Vec2[] = [[427, 40.6], [460.5, 39.4]];

/** Floors in front of the garage and loading doors north of E7. */
export const BAY_LEVEL = 4.29, DOCK_LEVEL = 3.3, GARAGE_LEVEL = 4.12;
const mix = (a: number, b: number, t: number) => a + (b - a) * clamp(t);
function serviceCourt(x: number, z: number): number {
  const lane = eased([[392, 3.96], [418, 3.945], [428, 3.89], [436, 3.79], [440, 3.74]], x, 4);
  const drive = eased([[-101.4, 3.74], [-88, 3.62], [-76, 3.75]], z, 4);
  // Level with E5's court along their shared edge.
  const foot = mix(-95.4, -100.4, (x - 392.3) / 6);
  return mix(mix(lane, BAY_LEVEL, (z - foot) / (-91 - foot)), drive, (x - 431.4) / 7.2);
}
const avrilWalk = (z: number) => eased([[-171, 4.37], [-165, 4.36], [-157, 4.17], [-148, 4.15], [-140, 4.14], [-131, 4.12]], z, 5);
/** The loop's two legs turn into the plaza entrance, which slopes across them. */
const joinRamp = (level: number, x: number, z: number, centre: number) =>
  level + (plazaRamp(60.6, x) - plazaRamp(60.6, centre)) * clamp((z - 44) / 12);
/** Its west leg dips to the end of the north shops, whose front stays level with the plaza. */
const westLeg = (x: number, z: number) =>
  eased([[33, 5.5], [47, 5.09], [52, 5.07], [57, plazaRamp(60.6, 572.7)]], z, 4)
  + (plazaRamp(60.6, x) - plazaRamp(60.6, 572.7)) * (0.75 * clamp((z - 38) / 8) + 0.25 * clamp((z - 53) / 4));
const { start, crest } = REAR_STAIR;
const drives: GradeZone[] = [
  // The stair notch, level with the walk.
  { ring: [[start, rearWall(start) - 0.4], [crest, rearWall(crest) - 0.4], [crest, notch(crest)], [start, notch(start)]], level: () => LAB_LEVEL },
  // West end of E7's court.
  { ring: box(384.8, 5.4, 392, 26.6), level: () => COURT_LEVEL },
  // Drive and walk side by side, then the walk alone from the lab lot.
  { ring: [[392, 26.4], [398, 26.8], [407, 26.4], [436, 25], [446, 24.4], [453, 25.2], [463, 24.6], [463, 13.4], [505, 13.4], [505, 21.6], [512, 21.4], [514, 27],
    [531.5, 26.6], [541, 26.3], [550.6, 26], [558.2, 25.85], [562.2, 23.5], [566.3, 20.8], [595.4, 18.7],
    [595.6, 23.1], [566.8, 24.8], [563, 27.3], [556.8, 29.9], [546, 29.8], ...[...wallLine].reverse().slice(1), [403, 35.4], [392, 35.6]], level: x => rearLevel(x) },
  // Between E6 and E7 the drive falls to the lab lot without leaning.
  { ring: box(442.4, -10, 450, 25.4), level: (_x, z) => eased([[-8, 4.07], [2, 4.1], [25, rearLevel(446)]], z, 5) },
  // Accessible bays and utility yard beside that drive.
  { ring: box(450, -25.4, 454.9, 26.4), level: (x, z) => eased([[-8, 4.07], [2, 4.1], [mix(25, 20, (x - 450) / 4.9), rearLevel(x)]], z, 5) },
  { ring: box(454.9, -1, 461.4, 26.4), level: (x, z) => eased([[-8, 4.07], [2, 4.1], [20, rearLevel(x)]], z, 5) },
  // Service lane behind the shops.
  { ring: [[417.8, 34.8], ...wallLine.slice(1, 4), [484.5, 32.3], [484.5, 41], [423.1, 42.5], [417.8, 42.5]], level: () => PLAZA_LEVEL },
  // Alley from that lane to the main lot, past the west end of the shops.
  { ring: box(413.4, 38, 426.4, 64), level: (x, z) => mix(4.9, PLAZA_LEVEL, Math.max((x - 413.4) / 4, (z - 42) / 14)) },
  // Loop around Molly Bloom's: behind the pub, then down each side.
  { ring: box(569.2, 29.6, 596, 35.7), level: (x, z) => mix(eased([[572.5, 5.5], [590, 5.98]], x, 3), westLeg(x, 35.7), clamp((z - 30) / 5.7) * clamp((579 - x) / 3)) },
  { ring: box(569.2, 35.7, 575.8, 56.5), level: westLeg },
  // Fronts and back doors at the end of the north shops, below that lane.
  { ring: box(558, 47, 569.2, 53), level: x => mix(PLAZA_LEVEL, westLeg(569.2, 50), (x - 565) / 4.2) },
  { ring: box(556, 30.8, 567, 36), level: () => PLAZA_LEVEL },
  { ring: box(563, 33.6, 569.2, 47), level: (x, z) => mix(PLAZA_LEVEL, westLeg(569.2, z), (x - 565) / 4.2) },
  { ring: [[588.9, 35.7], [596, 35.7], [596.4, 56.5], [589.1, 56.5]], level: (x, z) => joinRamp(eased([[35, 5.98], [48, 6], [58, plazaRamp(60.6, 592.3)]], z, 5), x, z, 592.3) },
  { ring: box(575.8, 35.7, 588.9, 50.6), level: () => 5.94 },
  // Corner lot with its shops, one floor above the plaza. The gap is its drive to Phillip.
  { ring: [[566.6, 122.2], [594.7, 122.2], [594.7, 127.6], [590.6, 127.6], [590.6, 133.6], [594.7, 133.6], [594.7, 142], [594.4, 143], [594.4, 156], [592, 158], [566.6, 158]],
    level: (x, z) => CORNER_LEVEL + 0.28 * mix(clamp((x - 592.2) / 2.2), clamp((x - 587) / 7.4), (z - 153.4) / 3.4) * clamp((z - 143) / 0.8) },
  // Yard behind the south-east shops, at the foot of the bank below that lot.
  { ring: box(557.5, 118.8, 565, 126.2), level: x => mix(5, 5.1, (x - 557.5) / 6) },
  { ring: box(562.5, 126.4, 565, 155.1), level: () => 5.1 },
  // Walks along the fronts of the east shops.
  { ring: box(576.6, 79.5, 578.6, 109.6), level: () => EAST_LEVEL },
  { ring: box(CORNER_WALK.west, 108.2, 576.6, CORNER_WALK.edge), level: () => EAST_LEVEL },
  // Each step lies under a wall or floor, just past the edge of the paving.
  { ring: box(541.4, 98.9, 548.6, 108.2), level: () => PLAZA_LEVEL },
  { ring: box(541.4, 108.2, CORNER_WALK.west, 109), level: () => PLAZA_LEVEL },
  // Aunty's Kitchen to Rooster's, along the west fronts, and the ground below Rooster's terrace.
  { ring: box(537.7, 118.2, 542, 157), level: () => PLAZA_LEVEL },
  { ring: box(...ROOSTERS_TERRACE), level: () => ROOSTERS_LEVEL - 0.3 },
  // Service court behind E7. The bay door and the bike shelter share one floor,
  // which falls to the lane on the north and the drive on the east.
  { ring: [[392.3, -101.4], [438.6, -101.4], [438.6, -76.2], [406.6, -75.9], [406.8, -68], [392.6, -68]], level: serviceCourt },
  // Court in front of E5's two overhead doors.
  { ring: box(376.4, -101.4, 392.3, -95.4), level: () => 3.97 },
  // Under E5's corner, so that the court beside it meets the wall evenly.
  { ring: box(388, -95.4, 392.3, -80), level: (_x, z) => serviceCourt(392.3, z) },
  // East Campus Hall's loading court and the walk down to it.
  { ring: box(472.6, -98.2, 483.8, -82), level: () => DOCK_LEVEL },
  { ring: [[479.8, -107.2], [483.2, -107.2], [488.8, -101], [488.8, -97.4], [477.6, -98.2]], level: (_x, z) => mix(3.73, DOCK_LEVEL, (z + 107) / 6.5) },
  { ring: box(460, -98, 472.6, -82), level: (x, _z, ground) => mix(ground, DOCK_LEVEL, (x - 460) / 11) },
  // Apron of the AVRIL garage, level at both doors and even across the walk.
  { ring: box(443.6, -162.4, 457, -147.4), level: (x, z) => mix(avrilWalk(z), GARAGE_LEVEL, (x - 447.6) / 4.4) },
  { ring: box(443.6, -168, 450.2, -131), level: (_x, z) => avrilWalk(z) },
  // Doorsteps at E6, E7 and East Campus Hall that would otherwise lean along the wall.
  { ring: box(497, -32.2, 499.4, -28.4), level: () => 4.12 },
  { ring: box(464.3, 12.1, 466.8, 15.9), level: () => 4.26 },
  { ring: box(438.6, -36.4, 441, -32.6), level: () => 4.11 },
  { ring: box(538.6, -46.5, 542.2, -44), level: () => 4.31 },
  // Short walk from the main lot up to University, as one even climb.
  { ring: [[533.3, 157.7], [536.1, 156.4], [539.1, 162.6], [536.3, 163.9]], level: (x, z) => eased([[157.6, PLAZA_LEVEL], [163.5, 5.55 + 0.025 * (x - 536.5)]], z, 0.6) },
  // Forecourt of the corner shops, rising evenly to University's sidewalk.
  { ring: box(568, 158, 594.6, 161.4), level: (x, z) => mix(CORNER_LEVEL + 0.28 * clamp((x - 587) / 7.4),
    eased([[568, 6.43], [578, 6.6], [586, 6.79], [595, 7.09]], x, 3), eased([[157.8, 0], [161.6, 1]], z, 0.8)) },
  // Foot of E5's west stair, clear of the rails.
  { ring: box(341.4, -36.2, 351.4, -28), level: x => eased([[341.4, 3.67], [349.6, 4.35]], x, 1) },
];

/** Walks that only need a level cross-section. Each keeps its own profile, eased over `run` metres.
 *  Strips side by side take one profile from a shared `line`, or the kerb between them would step. */
interface Strip { points: Vec2[]; line?: Vec2[]; half: number; run: number; ends?: [number?, number?] }
const university: Vec2[] = [[600, 163.7], [590, 164.5], [573, 164.6], [556, 165], [544, 166.2], [528, 168.8], [516, 171.6]];
const strips: Strip[] = [
  // North side of University: sidewalk, then the bike lane and its crossing.
  { points: [[600, 162.2], [591, 163], [573, 163], [556, 163], [544, 164.2], [528, 166.1], [516, 168.4]], line: university, half: 1.7, run: 10 },
  { points: [[599, 165.2], [589, 165.9], [565, 166.2], [553, 167.2], [543, 168.2], [530, 171.2], [520, 174.4]], line: university, half: 1.6, run: 10 },
  // South side, from the rail bridge up to the UWP lots.
  { points: [[444, 237.8], [453, 230.4], [463.2, 224], [476.4, 216.6], [491, 210], [505, 204.4]], half: 1.25, run: 12 },
  { points: [[444, 232.6], [455, 225], [465, 218.8], [479, 211], [496, 203.2], [507, 198]], half: 1.5, run: 12 },
  // Lane below the corner strip, its paths over the bank and the crossing.
  { points: [[484, 167.6], [478, 169.8], [473.6, 171.8], [468, 172.8], [436, 173.2], [418, 173.4]], half: 3, run: 10 },
  { points: [[437.6, 169.7], [440.8, 166.4], [443.6, 159.2]], half: 1.2, run: 7, ends: [3.08] },
  { points: [[443.6, 159.2], [445.8, 165.1], [449.3, 170]], half: 1.2, run: 7, ends: [undefined, 3.33] },
  { points: [[454.2, 197.6], [455.2, 187], [453.6, 179]], half: 1, run: 8 },
  { points: [[516, 168.4], [510.1, 169.6], [497.9, 174.2]], half: 1.5, run: 10, ends: [5.28] },
  // E5's west walks, starting at the foot of the stair.
  { points: [[349.4, -36.2], [349.4, -40.5], [352.4, -44.6], [359.6, -52]], half: 1.2, run: 6, ends: [4.35] },
  { points: [[349.6, -28], [351.4, -22.8], [354.4, -14], [357.4, -4.6], [360.2, 7.6], [361.9, 17]], half: 1.2, run: 6, ends: [4.35] },
  { points: [[361.9, 17], [362.2, 26], [361.4, 34]], half: 1.2, run: 6 },
];

export function levelStrip(terrain: Terrain, { points: edge, line: points = edge, half, run, ends }: Strip): GradeZone {
  const lengths = [0];
  points.slice(1).forEach(([x, z], i) => lengths.push(lengths[i] + Math.hypot(x - points[i][0], z - points[i][1])));
  const total = lengths[lengths.length - 1], count = Math.max(4, Math.ceil(total / 2));
  const at = (s: number): Vec2 => {
    let i = 1;
    while (i < points.length - 1 && s > lengths[i]) i++;
    const t = (s - lengths[i - 1]) / (lengths[i] - lengths[i - 1]);
    return [0, 1].map(k => points[i - 1][k] + t * (points[i][k] - points[i - 1][k])) as Vec2;
  };
  const groundVals = new Float64Array(count + 1);
  for (let i = 0; i <= count; i++) groundVals[i] = terrain.heightAt(...site(...at(total * i / count)));
  const invStepS = count / total;
  const sampleGround = (s: number): number => {
    const f = s * invStepS;
    if (f <= 0) return groundVals[0];
    if (f >= count) return groundVals[count];
    const idx = f | 0;
    return groundVals[idx] + (groundVals[idx + 1] - groundVals[idx]) * (f - idx);
  };
  // Both ends stay on the ground they join. A straight run in between absorbs the bends.
  const first = ends?.[0] ?? groundVals[0], last = ends?.[1] ?? groundVals[count];
  const minCap = Math.min(total, 14);
  const profile = (s: number) => {
    const near = clamp(Math.min(s, total - s) / run);
    const shift = (first - groundVals[0]) * clamp(1 - s / minCap) + (last - groundVals[count]) * clamp(1 - (total - s) / minCap);
    const r = Math.max(0.5, run * near) * 0.25;
    let sum = 0;
    for (let i = -4; i <= 4; i++) sum += sampleGround(s + i * r);
    return sum / 9 + shift;
  };
  const side = (i: number, w: number): Vec2 => {
    const [a, b, c] = [edge[Math.max(0, i - 1)], edge[i], edge[Math.min(edge.length - 1, i + 1)]];
    const unit = (p: Vec2, q: Vec2): Vec2 => { const d = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1; return [(q[0] - p[0]) / d, (q[1] - p[1]) / d]; };
    const [u, v] = [unit(a, b), unit(b, c)], [x, z] = unit([0, 0], [u[0] + v[0], u[1] + v[1]]);
    return [b[0] - w * z, b[1] + w * x];
  };
  const ring = [...edge.map((_, i) => side(i, half)), ...edge.map((_, i) => side(i, -half)).reverse()];
  return { ring, level: (x, z) => {
    let best = Infinity, s = 0;
    for (let i = 1; i < points.length; i++) {
      const [a, b] = points[i - 1], u = points[i][0] - a, v = points[i][1] - b, t = clamp(((x - a) * u + (z - b) * v) / (u * u + v * v));
      const gap = Math.hypot(x - a - t * u, z - b - t * v);
      if (gap < best) [best, s] = [gap, lengths[i - 1] + t * (lengths[i] - lengths[i - 1])];
    }
    return profile(s);
  } };
}

/** The bus station and AVRIL lots stay flat to their corners, where the lanes beside them fall away. */
const STATION_LOTS = new Set(["w133945881", "w175811073"]);
export function a02GradeZones(terrain: Terrain, lots: ParkingLot[] = []): GradeZone[] {
  const flat = lots.filter(l => STATION_LOTS.has(l.id)).map(({ footprint }): GradeZone => {
    const levels = footprint.map(p => terrain.heightAt(...p)).sort((a, b) => a - b), level = levels[levels.length >> 1];
    // Slightly larger than the lot, so that its corners fall inside.
    const ring = footprint.map(p => toSite(...p)), [cx, cz] = [0, 1].map(k => ring.reduce((sum, p) => sum + p[k], 0) / ring.length);
    const grown = ring.map(([x, z]): Vec2 => { const d = Math.hypot(x - cx, z - cz); return [x + 1.2 * (x - cx) / d, z + 1.2 * (z - cz) / d]; });
    return { ring: grown, holds: 0.5, level: () => level };
  });
  // The south bike lane between the two bus decks, clear of the lot below it.
  const top = terrain.heightAt(...tprToEN(45, 0));
  const lane: GradeZone = { ring: ([[77.5, -10.7], [95, -10.7], [95, -13.95], [77.5, -13.95]] as Vec2[]).map(([u, v]) => toSite(...tprToEN(u, v))), level: () => top };
  return [lane, ...flat, ...drives, ...strips.map(strip => levelStrip(terrain, strip))];
}

/** Plaza lots and buildings beside those zones hold their ground. */
export function a02Holds(lots: ParkingLot[], buildings: Building[]): GradeZone[] {
  const near = ([x, z]: Vec2) => x > 338 && x <= 570 && z > -60 && z < 236 || x > 436 && x < 490 && z > -180 && z < -130;
  const keep = (footprint: Vec2[], holds: number): GradeZone => ({ ring: footprint.map(p => toSite(...p)), holds, level: (_x, _z, ground) => ground });
  const station = ([x, z]: Vec2) => x > 338 && x < 572 && z > -184 && z < -100;
  return [...lots.map(l => keep(l.footprint, 4.3)).filter(({ ring }) => ring.some(p => near(p) || station(p))), ...buildings.map(b => keep(b.footprint, 2)).filter(({ ring }) => ring.some(near))]
    .filter(({ ring }) => !ring.some(([x]) => x > 575));
}

/** Verges that may ease between the zones. The track bed keeps its own grade. */
export function a02Eases(terrain: Terrain): (x: number, z: number) => boolean {
  const rails = terrain.railways.flatMap(r => r.points.slice(1).map((q, i): [Vec2, Vec2] => [toSite(...r.points[i]), toSite(...q)]))
    .filter(([p, q]) => [p, q].some(([x, z]) => x > 250 && x < 620 && z > -160 && z < 330));
  return (x, z) => (x > 338 && x <= 572 && z > -60 && z < 245 || x > 370 && x < 500 && z > -172 && z <= -60) && rails.every(([[a, b], [c, d]]) => {
    const u = c - a, v = d - b, t = clamp(((x - a) * u + (z - b) * v) / (u * u + v * v || 1));
    return Math.hypot(x - a - t * u, z - b - t * v) > 4.5;
  });
}
