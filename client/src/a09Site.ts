import type { Building, ParkingLot, Path, PathKind, PathSurface, Vec2, WorldData } from "@wc/shared";
import type { BayRow } from "./a02Lots";
import type { Plot } from "./a04Site";
import { joinSidewalk } from "./a05Access";
import type { GradeZone } from "./a05Grade";
import { site, toSite } from "./a05Site";
import { pointInRing, ringTest } from "./pavement";
import type { Terrain } from "./terrain";

// The Seagram lots, the New Residence and the corner of University and Seagram
// (A09), in metres [u, v]: u runs north along University and v runs east along
// Seagram. Positions follow the 2026 satellite view, checked against Hanzpo.

const TURN = Math.atan2(13.01, 13.44), COS = Math.cos(TURN), SIN = Math.sin(TURN);
export const toPlan = (u: number, v: number): Vec2 => [123.82 + u * COS + v * SIN, 413.4 - u * SIN + v * COS];
/** Local east and north of a point on the plan. */
export const seagramPoint = (u: number, v: number): Vec2 => site(...toPlan(u, v));
export const onPlan = ([x, z]: Vec2): Vec2 => [(x - 123.82) * COS - (z - 413.4) * SIN, (x - 123.82) * SIN + (z - 413.4) * COS];
const planOf = (p: Vec2): Vec2 => onPlan(toSite(...p));
const placed = (ring: Vec2[]): Vec2[] => ring.map(p => seagramPoint(...p));

/** The residence in its own frame, with u away from University and v towards the lots. */
export const RESIDENCE: Plot = { x: 398.742879354, z: 282.971004344, angle: Math.atan2(-13.44, 13.01) };
const home = (u: number, v: number): Vec2 => [288.25 - v, 97.5 + u];
/** Ground floor and upper floor of the residence. */
export const HALL_FLOOR = -0.75, HALL_UPPER = 5.2;
/** The bridge from the residence to Pollock Hall, by its two ends and the level of its deck there. */
export const BRIDGE = { from: [287.7, 97] as Vec2, to: [290.05, 33.9] as Vec2, half: 1.27, deck: [HALL_UPPER, 5.5] as const };

/** Everything between University and the light rail, from the creek behind Lot C to the trail behind the residence. */
export const A09_PLAN: Vec2[] = [
  [-130, 48.5], [66.5, 48.5], [66.5, 7], [118, 16], [118, 46], [138, 47], [165, 51], [165, 94.5], [260, 94.5], [263, 90.6], [309, 90.6], [313, 97], [336, 97], [332, 107], [330, 122], [327, 130], [316, 155], [309.6, 175], [304, 185.5], [297.6, 192], [289.8, 213.5], [278, 244], [263, 289], [247.5, 342.6], [247, 362], [247, 370],
  [253, 379], [250, 391], [238, 396], [224, 387], [208, 377], [188, 369], [140, 353], [112, 347], [96, 362], [84, 380], [68, 380], [50, 356], [50, 330], [60, 312], [66, 290], [66, 268], [40, 267], [-30, 266], [-44, 260], [-58, 266], [-69, 262], [-74, 246], [-95, 226], [-118, 198], [-134, 174], [-134, 98],
];
export const A09_RING: Vec2[] = placed(A09_PLAN);
/** Where the ground starts from its survey and walkers stand on this area's paving. It stays 4 m inside the pieces
 *  below, since both reach further out, and short of the light rail crossing that A01 levels. */
export const A09_POLY: Vec2[] = placed([
  [-122, 58], [70, 58], [70, 0], [118, 0], [118, 58], [312, 58], [312, 145], [296, 184], [271, 258], [262, 288], [238, 334], [212, 350], [186, 365], [140, 353], [110, 344], [97, 338], [84, 332], [70, 326], [70, 258], [-122, 258],
]);
/** Convex clockwise pieces of the same ground, with the roads along its edges. */
export const A09_PIECES: Vec2[][] = ([
  [[316, 54], [316, 148], [300, 186], [274, 262], [-126, 262], [-126, 54]],
  [[274, 262], [250, 340], [244, 388], [224, 388], [66, 342], [66, 262]],
  [[119, 4], [119, 60], [66, 60], [66, -4]],
] as Vec2[][]).map(placed);
export const inA09 = ringTest(A09_RING);

/** Lamps and stops of its own: the streetscape lights only the outer curbs of University here. */
export const hasA09Lamps = (e: number, n: number): boolean => {
  const [u, v] = planOf([e, n]);
  return u > 74 && u < 110 && v > 14 && v < 100 || inA09(e, n) && (v > 62.5 && v < 85 || v > 97 || u > 74 && u < 112);
};
const stopAt = (u: number, v: number) => { const [e, n] = seagramPoint(u, v); return { e, n }; };
export const A09_STOPS = { east: stopAt(125, 92.6), west: stopAt(126, 61), south: stopAt(50, 58.4) };

// Streets

/** The carriageways of University, from the crossing beside Lot C to the brick median north of the lights. */
const UNIVERSITY: Vec2[] = [
  [-118, 57.9], [-98, 60.2], [-80, 60.8], [-2, 61.3], [41, 62.4], [73.6, 63.5], [75.5, 63.3], [77, 63], [78.4, 62.3], [79.4, 61.3], [105.3, 61.3], [106, 62.3], [108.1, 63.7], [111, 64.3], [138.7, 65.2], [165, 64.4], [165, 78.2], [165.35, 78.2], [165.35, 79.98], [165, 79.98],
  [165, 90.4], [158.5, 89.7], [143.7, 89.5], [137, 88.5], [108.8, 88], [106.6, 88.2], [104.8, 88.8], [103.2, 89.9], [102, 91.3], [101, 93.1], [100.2, 95],
  [81.4, 95], [81.4, 94], [81, 92.2], [80.4, 90.6], [79.3, 89.1], [77.9, 88], [76.1, 87.1], [74, 86.5], [71.5, 86.3], [20, 84.8], [-80, 84.2], [-100, 83.7], [-118, 83.3],
];
export const GRASS_MEDIAN: Vec2[] = [[-98, 70.9], [-92, 70.2], [5, 70.1], [44.5, 70.9], [69, 71.5], [71.1, 71.7], [72.7, 72.8], [71.5, 73.8], [69.9, 74], [35.9, 73.2], [12.2, 72.8], [-92, 72.2], [-98, 71.6]];
/** The way in to Ring Road. */
const RING_LEG: Vec2[] = [
  [79.2, 61.6], [80.2, 60], [80.8, 58.4], [81.2, 56.2], [82.1, 39.8], [82.4, 22], [81.9, 18.5], [80.8, 14.2], [79.2, 10.6], [77.4, 7.8], [75.8, 6.12], [77.8, 2.56], [80.5, 3.1], [87.9, 5.2], [103.7, 10.6], [115.2, 15.5], [114.2, 19.4],
  [110.9, 21.3], [107.7, 23.2], [105.6, 26.5], [104.4, 31.4], [103.6, 38.7], [103.1, 50.2], [103.2, 55.4], [103.7, 58], [104.6, 60.4], [105.5, 61.6],
];
const SEAGRAM_SOUTH: Vec2[] = [
  [81.4, 95], [80.8, 103.8], [80.9, 109.8], [82.4, 114.1], [82.2, 134.3], [81.4, 139.9], [80.9, 177], [79.8, 211], [79.3, 270], [79.5, 283.5], [80.3, 290], [81.7, 296.2], [83.9, 301.4], [90, 312.1], [93.7, 317.5], [98.5, 323.1], [103.3, 327.3], [109.2, 330.9], [115.3, 334],
  [143.4, 342.8], [191.6, 358.5], [204.2, 363.2], [211.1, 366.7], [218, 371.7], [237.7, 381.5], [249.8, 389.3],
];
const SEAGRAM_NORTH: Vec2[] = [
  [100.2, 95], [99.8, 100.5], [99.6, 117], [100.4, 126], [100.3, 133.9], [99.8, 141], [99.6, 150], [99.5, 169.1], [98.2, 203], [98.1, 220], [97.1, 270], [97.9, 286.2], [98.8, 290.9], [101.5, 299.6], [103.3, 304.2], [109, 313.6], [111.7, 316.9], [115.7, 320.2], [120.3, 323], [125, 325],
  [195.2, 347.9], [208.7, 352.9], [216.8, 357], [226.2, 363.3], [241.4, 370.9], [254.1, 382.6],
];
/** Ring Road's lines stop at the zebras on both sides of the way in. */
const RING_MOUTH = placed([[71.4, -3.2], [89.0, 0.2], [105.8, 5.8], [119.2, 10.6], [116.0, 21.2], [115.0, 22.0], [71.4, 9.0]]);
export const inRingMouth = (e: number, n: number): boolean => pointInRing(e, n, RING_MOUTH);
/** The planted median, in two beds with the crosswalk between them. */
export const BEDS: Vec2[][] = [
  [[89.8, 236.6], [90.2, 225.1], [89.2, 221.9], [87.2, 221.3], [85.6, 223.4], [85.3, 225.5], [85.1, 236.6], [85, 239.5], [84.2, 269.5], [85.2, 272.2], [87.3, 272.7], [89, 271.2], [89.8, 239.5]],
];
/** Islands that stand 15 cm above the asphalt, paved in concrete or brick. */
export const ISLANDS: { ring: Vec2[]; brick?: boolean }[] = [
  { ring: [[89.1, 96.4], [89.3, 92.4], [89.5, 91.4], [89.9, 90.9], [90.5, 90.7], [91.1, 90.9], [91.6, 91.4], [91.7, 96.5], [91.4, 108.5], [91.8, 114.6], [93.4, 124.5], [93.6, 138.3], [93.3, 144.8], [91.8, 146.3], [90, 145.8], [89.3, 143.5], [89.5, 120.8], [88.7, 112.6]] },
  { ring: [[88.6, 210.5], [89.3, 212.9], [90.5, 211.9], [90.6, 210.6], [91.5, 192.2], [91.7, 170.6], [91.5, 156.9], [90.5, 154.5], [89.1, 155.2], [88.9, 176], [89.7, 192]] },
  { ring: [[108.1, 76.2], [108.8, 77], [110, 77.3], [114.9, 77.7], [135.2, 78], [159.4, 78.9], [159.6, 78.2], [156.5, 75.8], [117.4, 75.2], [110.2, 74.9], [108.8, 75.1]], brick: true },
  { ring: [[92, 59.6], [93, 60.3], [94.1, 59.8], [94.3, 59], [95.5, 35.7], [97.3, 21.4], [97.1, 20], [92.9, 20], [92.5, 21.4], [91.9, 58.9]], brick: true },
];

// Lots

const DROP_OFF: Vec2[] = [[102.8, 13.4], [66.4, 13.4], [66.3, 19.9], [34.1, 19.9], [33.5, 22], [30.3, 24.2], [27.2, 27.3], [25.3, 33.9], [26.3, 37.4], [29.9, 43.6], [90.5, 43.6], [90.5, 18.2], [102.8, 18.2]];
/** Rain gardens and the small lawn inside the loop, in the frame of the residence. The paved walk runs between the first two. */
export const GARDENS: Vec2[][] = [
  [[33.9, 29.3], [32.4, 30.1], [31.1, 31.3], [30.3, 32.9], [30.1, 34.9], [30.3, 36.9], [31.1, 38.5], [32.4, 39.7], [33.9, 40.5], [35.6, 40.8], [63.3, 40.8], [63.3, 29], [35.6, 29]],
  [[79.4, 31.3], [78.1, 30.1], [76.6, 29.3], [74.9, 29], [66.6, 29], [66.6, 40.8], [74.9, 40.8], [76.6, 40.5], [78.1, 39.7], [79.4, 38.5], [80.2, 36.9], [80.4, 34.9], [80.2, 32.9]],
  [[80.3, 20.1], [79.6, 19.8], [67.5, 19.8], [66.8, 20.1], [66.4, 21], [66.4, 21.7], [66.9, 22.6], [67.5, 22.8], [79.6, 22.8], [80.3, 22.6], [80.7, 21.7], [80.7, 21]],
];
const LOT_A: Vec2[] = [
  [128, 143], [128.4, 145.3], [128.4, 147], [127.1, 148.1], [105.1, 147.5], [102.4, 146.9], [101.4, 146.2], [100.2, 144.7], [99.4, 143.4], [96.4, 143.4], [96.4, 156.2], [99.5, 156.2], [101.5, 155], [103.3, 154.7], [121, 154.9], [127.1, 154.7], [129.1, 155.1], [129.7, 156.1], [130.5, 171.9], [133, 173.7], [215.8, 175.8], [216.9, 176.3], [217.2, 178], [216.6, 179.2], [215.9, 179.4], [132.4, 177.6], [129.4, 176.7], [128, 178.4],
  [128.2, 200.1], [127.6, 203.1], [126.3, 205.9], [124.6, 208.3], [122.5, 210.3], [120, 211.9], [117.4, 212.9], [114.7, 213.3], [104.2, 212.8], [101.7, 211.9], [98.4, 209.6], [95, 209.6], [95, 232], [97.7, 232], [98.6, 230.5], [99.4, 229.2], [100.5, 228.1], [101.8, 227.3], [103.2, 226.7], [106.8, 226.1], [120, 226.2], [119.4, 282.2], [247.6, 285.2], [248.2, 225.2], [243.4, 224.7], [242.7, 188.4], [245.6, 188], [245.6, 143],
];
const LOT_A_BED: Vec2[] = [[130.7, 214.9], [132.4, 209.6], [133.9, 198.5], [134.6, 196.1], [135.6, 194.1], [136.8, 192.5], [138.3, 191.1], [140.1, 190], [142.2, 189.4], [144.7, 189.1], [231.4, 191.2], [232.1, 191.5], [232.3, 192.1], [231.9, 193.8], [231.3, 194.1], [145.3, 192.3], [143, 192.5], [141.1, 193], [139.6, 194], [138.3, 195.4], [137.4, 197.1], [136.8, 199.4], [135.5, 211.5], [134.3, 215.9], [133.3, 216.5], [131.3, 216]];
const LOT_C: Vec2[] = [
  [-128.9, 172.4], [-125.7, 178.1], [-119.8, 186.3], [-90.4, 217.9], [-81.4, 228.1], [-76.4, 232.5], [-64.6, 241.6], [-57.6, 246], [-49.7, 250], [-41, 253.4], [-31.1, 256.2], [-29.8, 257.2], [-25.2, 259.3], [27.3, 260.7], [59.8, 261.2], [66.1, 252.6], [67, 228.8], [46, 228.3], [44.8, 227.4], [44.7, 224.4], [45.4, 222.2], [48.5, 221.4], [67.3, 221.7], [73.9, 221.6], [78.6, 223.2], [83, 223.6],
  [83, 201.5], [80.1, 201.5], [77.8, 203.9], [76.2, 204.7], [75.3, 205], [63.7, 204.8], [60.9, 204.4], [58.1, 203], [56.9, 201.7], [56, 200.1], [55.3, 196], [56.1, 163], [56.3, 160.8], [56.9, 159], [57.8, 157.5], [60.4, 155.4], [64.1, 154.7], [77, 154.9], [79, 154.4], [81, 153.4], [84.4, 153.4], [84.4, 135.3], [82.1, 135.3], [80.6, 136], [77.2, 138.3], [74.7, 139.3], [70.2, 139.5], [64.4, 139.4], [59.5, 139.8], [55.1, 141.2], [51.3, 143.4], [47.7, 146.7],
  [45.2, 150.5], [43.5, 155.1], [42.9, 160.5], [42.7, 170.8], [41.8, 174.8], [39.7, 177.6], [36.2, 179], [32.9, 179.1], [-108.4, 175.6], [-108.2, 172.4], [33.9, 175.9], [36.9, 175.4], [38.4, 174.3], [39.3, 172.2], [39.7, 160.2], [40.4, 154.3], [42.4, 149], [45.4, 144.5], [49.3, 140.8], [53.8, 138.2], [58.9, 136.7], [69.3, 136.3], [70.6, 110.5], [69.9, 107], [58, 103.5], [-94.8, 99.9], [-124, 99.6], [-127.4, 109.1], [-128.9, 152.7],
];
const LOT_C_BED: Vec2[] = [[-96.5, 191.6], [-96.7, 189.7], [-95.7, 188.7], [44.8, 191.6], [46.5, 192], [48.2, 193], [49.5, 194.4], [50.4, 196.4], [51.1, 200.1], [50.9, 215.3], [49.9, 216.2], [48.7, 216.2], [47.7, 215.2], [47.9, 202], [47.7, 198.7], [46.9, 196.2], [45.6, 195], [44.5, 194.8], [-95.8, 191.9]];

const LOTS: Record<string, { ring: Vec2[]; holes?: Vec2[][] }> = {
  w30689463: { ring: LOT_A, holes: [LOT_A_BED] },
  w232461252: { ring: LOT_C, holes: [LOT_C_BED] },
  "a09-drop-off": { ring: DROP_OFF.map(p => home(...p)), holes: GARDENS.map(ring => ring.map(p => home(...p))) },
  "a09-university": { ring: UNIVERSITY, holes: [GRASS_MEDIAN] },
  "a09-ring-road": { ring: RING_LEG },
  "a09-seagram": { ring: [...SEAGRAM_SOUTH, ...[...SEAGRAM_NORTH].reverse()], holes: BEDS },
};
export const A09_LOT_IDS = new Set(Object.keys(LOTS));
/** Outlines drawn as streets, with the colour of their asphalt. */
export const A09_ROAD_LOTS = new Map([["a09-university", 0x4b4f56], ["a09-ring-road", 0x54585f], ["a09-seagram", 0x54585f]]);
/** The lot that used to cover the ground of the residence. */
const REMOVED_LOT = "w1581001099";
export const onStreet = (u: number, v: number): boolean => [...A09_ROAD_LOTS.keys()].some(id => pointInRing(u, v, LOTS[id].ring) && !LOTS[id].holes?.some(h => pointInRing(u, v, h)));
const boxes = new Map<string, number[]>();
const inLot = (id: string, u: number, v: number): boolean => {
  const ring = LOTS[id].ring, us = () => ring.map(p => p[0]), vs = () => ring.map(p => p[1]);
  if (!boxes.has(id)) boxes.set(id, [Math.min(...us()), Math.max(...us()), Math.min(...vs()), Math.max(...vs())]);
  const [l, r, b, t] = boxes.get(id)!;
  return u >= l && u <= r && v >= b && v <= t && pointInRing(u, v, ring);
};

/** Bays about 2.7 m wide whose heads lie on the line from a to b, reaching to larger (1) or smaller (-1) v. */
const row = (a: Vec2, b: Vec2, side: 1 | -1, pitch: number, deep = 5.2): BayRow => {
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]), foot: Vec2 = [a[0] - (b[1] - a[1]) / len * deep * side, a[1] + (b[0] - a[0]) / len * deep * side];
  const [p, q, r] = [a, b, foot].map(c => toPlan(...c));
  return { first: p, last: q, bays: Math.round(len / pitch), depth: [r[0] - p[0], r[1] - p[1]] };
};
const pair = (a: Vec2, b: Vec2, pitch: number): BayRow[] => [row(a, b, -1, pitch), row(a, b, 1, pitch)];
export const A09_ROWS: BayRow[] = [
  // Lot C
  row([-124, 100.1], [59.9, 104.2], 1, 2.713), ...pair([-119.3, 119.6], [65.3, 123.7], 2.713), ...pair([-119.6, 137.2], [40.5, 140.8], 2.713), ...pair([-120.1, 154.7], [37.4, 158.2], 2.713), row([-113.3, 171.8], [37.3, 175], -1, 2.713),
  ...pair([-87.6, 204.3], [45.4, 207.2], 2.713), ...pair([-71.8, 221.5], [42.2, 224], 2.713), ...pair([-50.8, 239.8], [60.6, 242.2], 2.713), row([-24.8, 258.4], [59.2, 260.3], -1, 2.713),
  // The Seagram lot
  row([160.1, 143], [198.8, 144], 1, 2.61), ...pair([156.3, 161.8], [200.8, 162.8], 2.61), row([142.8, 192.7], [218.5, 194.4], 1, 2.61), ...pair([143.7, 211.1], [216.8, 212.7], 2.61), ...pair([137.7, 228.5], [208.2, 230], 2.61), ...pair([210.9, 229.9], [239.7, 230.5], 2.61),
  ...pair([127, 244.8], [244.7, 247.4], 2.61), ...pair([127, 265.9], [239.8, 268.5], 2.715), row([120.6, 282], [246.3, 284.8], -1, 2.61),
];

// Paths

type Route = [kind: PathKind, width: number | undefined, points: Vec2[], surface?: PathSurface];
const BACK_TRAIL: Vec2[] = ([[14.3, -39.1], [14.3, -16], [16.6, -13.3], [22.6, -11.2], [27, -12.3], [31.4, -10.9], [39.7, -9.9], [48.9, -11.9], [56, -12], [64, -12.6], [74, -13.6], [84, -15.7]] as Vec2[]).map(p => home(...p));
/** The corners of the crossing, where its four zebras meet the sidewalks. */
export const CORNERS = { southWest: [76.6, 61], southEast: [76.6, 89.9], northEast: [106.4, 89.4], northWest: [106.8, 61.6] } satisfies Record<string, Vec2>;
const { southWest, southEast, northEast, northWest } = CORNERS;
const UNIVERSITY_NAME = "University Avenue West", SEAGRAM_NAME = "Seagram Drive";
const STREETS: (Omit<Path, "points"> & { points: Vec2[] })[] = [
  { kind: "arterial", name: UNIVERSITY_NAME, width: 7, points: [[165, 70.56], [138, 70.4], [108, 69.6], [92, 68.8], [74, 67.6], [41, 66.6], [-2, 65.6], [-96, 65.4], [-118, 64.12]] },
  { kind: "arterial", name: UNIVERSITY_NAME, width: 9, points: [[-118, 77.1], [-96, 78.4], [20, 78.8], [74, 80.1], [92, 81.4], [108, 82.8], [138, 83.8], [165, 84.18]] },
  { kind: "road", name: "Ring Road", width: 7, points: [[87.9, 5.2], [87.4, 22], [87, 58], [87.4, 68.7]] },
  { kind: "road", name: "Ring Road", width: 7, points: [[99.2, 69.2], [99, 58], [99.4, 45], [100.8, 22], [103.7, 10.6]] },
  { kind: "road", name: SEAGRAM_NAME, width: 4.4, points: [[86.2, 81], [85.4, 96], [85.2, 112], [84.8, 150], [84.6, 212], [82.3, 224], [81.9, 270], [84.8, 288], [91, 303], [97, 312], [104.7, 318.6]] },
  { kind: "road", name: SEAGRAM_NAME, width: 4.4, points: [[104.7, 318.6], [98.6, 302], [95, 288], [93.5, 270], [93.8, 226], [95.2, 205], [96.3, 150], [96.5, 96], [97.4, 81.8]] },
  { kind: "road", name: SEAGRAM_NAME, width: 8, points: [[104.7, 318.6], [112.5, 325.3], [121, 329.8], [145.2, 337.4], [193.4, 353.2], [206.5, 358], [214, 361.9], [222, 367.5], [237.4, 376.6], [243.7, 380.8]] },
];
export const SEAGRAM_SOUTH_WALK: Vec2[] = [southEast, [78.4, 92.6], [79.5, 96.5], [79, 104], [79.2, 109.6], [80.5, 115], [80.4, 134.5], [79.5, 141], [79.1, 153], [79, 177], [78, 211], [77.6, 224], [77.5, 270], [77.7, 283.7], [78.8, 297.1], [81.3, 302.6], [87.5, 313.7], [91.4, 319.3], [96.4, 325.2], [101.5, 329.7], [107.8, 333.5], [114.2, 336.7], [142.5, 345.6], [190.6, 361.3], [203, 365.9], [209.6, 369.2], [213.1, 371.6], [225.6, 377.9], [230.9, 381.4], [240.7, 389.3], [247.7, 393.2], [259.8, 400.3]];
const ROUTES: Route[] = [
  // The south side of Seagram has one wide walk, the north side a narrow one along the curb
  ["sidewalk", 3.4, SEAGRAM_SOUTH_WALK],
  ["sidewalk", 2, [northEast, [103.9, 93.2], [102, 97.4], [101.3, 101], [101, 117], [101.6, 126], [101.5, 134], [101, 143], [100.7, 156], [100.6, 169.5], [99.4, 203], [99.2, 221], [98.2, 270], [98.6, 281.3], [99, 286], [100, 290.6], [102.1, 294.3], [105.4, 303.2], [107.8, 307.5], [110.9, 312.2], [113.4, 315.3], [117, 318.3], [121.3, 321], [125.8, 322.8], [134.2, 325.7], [147.4, 329.9], [195.8, 345.7], [209.5, 350.7], [218, 355], [222.5, 358.2], [227.3, 362.1], [234.1, 365.2], [241.4, 368.4]]],
  ["crossing", undefined, [southWest, southEast]], ["crossing", undefined, [northEast, northWest]], ["crossing", undefined, [southEast, northEast]], ["crossing", undefined, [northWest, southWest]],
  ["crossing", undefined, [[77.55, 238], [98.86, 238]]],
  // From the corners to both lots
  ["footway", 2.6, [[79, 103.6], [73.4, 105.8], [67.6, 108.4]]], ["footway", 2.2, [[104.2, 92.9], [112, 100.6], [122.4, 108.6], [128.4, 116.4], [131.4, 130], [132, 144]]],
  // To the park, and the loop of gravel south of the bend
  ["footway", 2.6, [[209, 283.2], [221.4, 309.6], [234.1, 335.2]]], ["footway", undefined, [[234.1, 335.2], [239.1, 349.6], [243.8, 360.9]], "asphalt"],
  ["footway", 1.6, [[69.8, 319.1], [66.8, 319.8], [64.2, 319], [61.6, 322.8], [60.6, 327], [59.2, 331.1], [56.6, 335], [55.8, 340], [55.8, 346], [58.3, 350], [66.5, 350.5], [74.6, 350.8]], "gravel"], ["footway", 1.9, [[69.8, 319.1], [73.6, 328.8], [77.8, 338.6], [79.6, 344], [79.4, 351.6], [74.2, 359]], "gravel"],
  // Behind the residence, up to the trail at both ends
  ["footway", 2.4, BACK_TRAIL, "asphalt"],
  // From the front of the residence to the lot
  ["footway", 2, ([[-3.1, 9], [14, 9], [45.4, 8.6]] as Vec2[]).map(p => home(...p))], ["footway", 2, ([[14, 9], [14.6, 24], [15, 40]] as Vec2[]).map(p => home(...p))],
  ["footway", 2.6, ([[15, 40], [16.6, 43.6], [21, 45.2], [30, 45.4], [47.4, 45.4]] as Vec2[]).map(p => home(...p))],
];
/** Paving without a line of its own: the corners, the bus stops, the gaps in the medians and the ground round the residence. */
const PADS: Vec2[][] = [
  [[70, 60.6], [70, 64], [77.5, 64], [81.4, 61], [81.4, 54.6], [79.4, 54.6], [77.4, 58.4], [74, 60.2]], [[102.8, 55], [102.8, 61], [106, 65], [113, 65], [113, 62], [109.6, 60.2], [107.2, 55]],
  [[71, 88.8], [71, 86], [78, 86], [82, 91], [82, 98], [77.8, 98], [76.2, 93], [73.4, 90.8]], [[113, 90.8], [113, 87.4], [105, 87.4], [99.8, 94], [99.8, 100], [102.4, 100], [103.6, 95.8], [106.2, 92.2], [109, 90.8]],
  [[85, 236.7], [89.9, 236.7], [89.9, 239.4], [85, 239.4]],
  // Both bus stops keep the width of the sidewalk
  [[40.9, 60.4], [59, 60.5], [70, 60.8], [70, 64], [59, 63], [40.9, 62.6]], [[113, 87.4], [113, 90.3], [119, 90.4], [131, 90.6], [137, 89.6], [137, 88.3], [131, 88], [119, 87.8]],
  ...([[-69.6, 170.4, -66.9, 176.4], [-1.6, 173.6, 1.1, 179.4], [-69.9, 188, -67.2, 193.8], [-1.9, 189.2, 0.8, 195], [168.7, 187.6, 170.6, 194.2], [169.2, 172.6, 171.1, 179.4]] as const).map(([a, c, b, d]): Vec2[] => [[a, c], [b, c], [b, d], [a, d]]),
  ...([
    // The forecourt, with the beds along its west edge, and the walk through the rain garden
    [[-2.6, 1.6], [6.3, 1.6], [6.3, 5.6], [47.5, 5.6], [47.5, 11.6], [102.8, 11.6], [102.8, 13.6], [66.3, 13.6], [66.3, 20], [34.1, 20], [33.7, 18.2], [32.7, 17.2], [31.5, 16.6], [30.2, 16.5], [28.9, 17], [25.7, 19], [21.6, 23.1], [20.3, 26.2], [19.3, 29.7], [18.4, 32.9], [18.4, 34.8], [18.6, 36], [17.8, 43.4], [15.2, 40.8], [15.6, 39], [14.7, 36.5], [13.3, 35.4], [11.8, 34.8], [13.2, 32.1], [12, 29.6], [14, 27.8], [14.4, 26.2], [13.6, 24], [11.6, 22.7], [10.9, 22], [12, 20.1], [12.1, 19.4], [11.4, 17.4], [8.9, 16.2], [7, 16.9], [4.1, 14.7], [-2.6, 15.1]],
    [[63.3, 26.4], [66.6, 26.4], [66.6, 43.8], [63.3, 43.8]], [[80, 19.9], [80, 19.2], [66.2, 19.2], [66.2, 20.1]],
    // The doors at the back and round the east end
    [[-2.6, -13], [1.7, -12.5], [2.4, -11.7], [15.3, -11.7], [15.3, -7], [-0.2, -7], [-0.2, 2], [-2.6, 2]], [[48.8, -7], [48.8, -13], [58.4, -13], [58.4, -7]], [[97.4, -3.1], [103.5, -3.1], [104, -2.6], [104, 0.6], [104, 3.5], [104, 4.2], [103.1, 11.9], [102.8, 12.4], [100.6, 12], [100.6, 6], [102.6, 6], [102.6, -1.2], [97.4, -1.2]],
  ] as Vec2[][]).map(ring => ring.map(p => home(...p))),
];
/** The round bed in the forecourt, cut out of its paving by a ring of edging. */
export const ROUND_BED: [number, number, number] = [21.3, 14, 3.2];
export const A09_PADS: Vec2[][] = PADS.map(placed);

const near = (a: Vec2, b: Vec2, reach = 0.6) => Math.hypot(a[0] - b[0], a[1] - b[1]) < reach;
/** Ground whose mapped lanes, walks and crossings the layout above replaces. */
const REPLACED: Vec2[][] = [
  [[-131, 92], [70, 92.6], [70, 64], [112, 60], [112, 92.4], [130, 95], [300, 98], [300, 170], [272, 262], [250, 286], [104, 286], [120, 318], [120, 336], [88, 316], [76, 291], [76, 264], [-60, 264], [-131, 190]],
];
/** Mapped walks inside that ground which stay as they are. */
const KEPT: Vec2[] = [[-54.4, 243.8], [74.9, 298.1], [54.3, 413.1]];

/** Walking routes only connect where two paths share a point, so redrawn walks take over the mapped points beside
 *  them, and a walk that ends on the side of another adds its end point there. */
function stitched(paths: Path[], mapped: Set<Path>): Path[] {
  const walk = (p: Path) => !p.bridge && (p.kind === "footway" || p.kind === "sidewalk" || p.kind === "crossing" || p.kind === "cycleway");
  const local = paths.filter(p => walk(p) && p.points.some(q => { const [u, v] = planOf(q); return u > -260 && u < 420 && v > -20 && v < 420; }));
  const nodes: Vec2[] = local.filter(p => mapped.has(p)).flatMap(p => p.points), span = (a: Vec2, b: Vec2) => Math.hypot(a[0] - b[0], a[1] - b[1]), moved = new Map<Path, Vec2[]>();
  for (const p of local) if (!mapped.has(p)) moved.set(p, p.points.map(q => { const node = nodes.filter(n => span(n, q) < 0.4).sort((a, b) => span(a, q) - span(b, q))[0]; if (!node) nodes.push(q); return node ?? q; }));
  const of = (p: Path) => moved.get(p) ?? p.points, ends = local.flatMap(p => { const pts = of(p); return [pts[0], pts[pts.length - 1]]; });
  for (const p of local) {
    const points: Vec2[] = [of(p)[0]];
    of(p).slice(1).forEach((b, i) => {
      const a = of(p)[i], len = span(a, b) || 1, along = (q: Vec2) => ((q[0] - a[0]) * (b[0] - a[0]) + (q[1] - a[1]) * (b[1] - a[1])) / len;
      const on = ends.filter(q => along(q) > 0.3 && along(q) < len - 0.3 && Math.abs((q[0] - a[0]) * (b[1] - a[1]) - (q[1] - a[1]) * (b[0] - a[0])) < 0.45 * len).sort((c, d) => along(c) - along(d));
      for (const q of [...on, b]) if (span(q, points[points.length - 1]) > 0.01) points.push(q);
    });
    if (points.length !== p.points.length || moved.has(p)) moved.set(p, points);
  }
  return paths.map(p => moved.has(p) ? { ...p, points: moved.get(p)! } : p);
}

export function withA09Access(source: WorldData): WorldData {
  const world = { ...source }, joins: Vec2[] = [];
  const point = (p: Vec2) => seagramPoint(...p);
  const paths = world.paths.flatMap((p): Path[] => {
    const pts = p.points.map(planOf), has = (q: Vec2) => pts.some(c => near(c, q)), with_ = (points: Vec2[]): Path[] => [{ ...p, points: points.map(point) }];
    const keep = (pred: (q: Vec2) => boolean): Vec2[] => p.points.filter((_, i) => pred(pts[i]));
    if (pts.length < 2 || !pts.some(([u, v]) => u > -260 && u < 420 && v > -20 && v < 420) || p.bridge) return [p];
    if (p.kind !== "service" && KEPT.some(has)) return [has([84.6, 288.1]) ? { ...p, surface: "gravel", points: [p.points[0], point([78.2, 291.6])] } : p];
    if (p.kind === "arterial") {
      // The mapped carriageways end where the outline of the street begins
      if (has([138.1, 70]) && has([277.3, 72.9])) return [{ ...p, points: [...keep(([u]) => u > 166), point([165, 70.56])] }];
      if (has([152, 83.9]) && has([276, 86.6])) return [{ ...p, points: [point([165, 84.18]), ...keep(([u]) => u > 166)] }];
      if (has([138.1, 70]) && has([107.1, 69.6])) return [];
      if (has([152, 83.9]) && has([106.4, 83])) return [];
      if (has([46.7, 68.2])) return [{ ...p, points: [point([-118, 64.12]), ...keep(([u]) => u < -119)] }];
      if (has([73.9, 81.1])) return [{ ...p, points: [...keep(([u]) => u < -119), point([-118, 77.1])] }];
    }
    if (p.kind === "road" && has([243.7, 380.8]) && has([207.2, 361.3])) return [{ ...p, points: p.points.slice(pts.findIndex(q => near(q, [243.7, 380.8]))) }];
    if (p.kind === "road" && (has([87.9, 5.2]) || has([103.7, 10.6])) && (has([86, 69.2]) || has([98.2, 69.4]))) return [];
    if (p.kind === "sidewalk") {
      if (has([55.6, 61.3])) return [{ ...p, points: [...([southWest, [74.4, 61.4], [62, 61.4], [41, 61.2], [-2, 60.2], [-80, 59.7], [-98, 59.1], [-116, 57]] as Vec2[]).map(point), ...keep(([u]) => u < -120)] }];
      if (has([73.5, 90])) return [{ ...p, points: [...keep(([u]) => u < 74), point(southEast)] }];
      if (has([113.2, 63])) return [{ ...p, points: [...keep(([u]) => u > 270), ...([[264.6, 65.2], [242.9, 64.8], [204.5, 63.9], [188.5, 63.6], [165, 63.2], [113.2, 62.6], [109, 62.2], northWest] as Vec2[]).map(point)] }];
      if (has([195.9, 92])) return [{ ...p, points: [point(northEast), ...keep(([u]) => u > 107)] }];
      if (has([107.3, 64.5]) && has([113.8, 19.5])) return with_([[113.8, 19.5], northWest]);
      if (has([73.9, 58.7])) return [{ ...p, points: [point([75.05, 6.4]), ...keep(([, v]) => v > 8 && v < 59), point([74.4, 61.4])] }];
      if (has([98.2, 218.7])) return [{ ...p, points: p.points.slice(pts.findIndex(q => near(q, [241.4, 368.4]))) }];
    }
    if (p.kind === "cycleway") {
      if (has([78.6, 227.3])) return [];
      if (has([138.1, 70]) && has([143.1, 66.8])) return [{ ...p, points: [...keep(([u]) => u > 166), point([165, 67.3])] }];
      if (has([152, 83.9]) && has([158.5, 87.2])) return [{ ...p, points: [point([165, 87.4]), ...keep(([u]) => u > 166)] }];
    }
    // One crossing on each side of the junction, full curb-to-curb at Ring Road SW, and one where the median starts
    if (p.kind === "crossing" && has([105.9, 63.3])) return [];
    if (p.kind === "crossing" && has([75.0, 2.0]) && has([75.1, 4.8])) return with_([[74.83, -2.78], [74.98, 2.01], [75.05, 6.4]]);
    if (p.kind === "crossing" && has([-127.5, 82.1])) return with_([[-127.6, 85.53], [-127.35, 76.88], [-127.08, 66.92]]);
    // The footpath from the lot to the park is laid out above
    if (has([211.8, 288.1])) return [];
    // Lanes inside the lots are part of their asphalt
    if (p.kind === "service" && pts.every(([u, v]) => u > -140 && u < 262 && v > 90 && v < 292)) return [];
    if (p.kind !== "cycleway" || !p.name) if (pts.every(([u, v]) => REPLACED.some(ring => pointInRing(u, v, ring)))) return [];
    return [p];
  });
  const extra: Path[] = [...STREETS.map(p => ({ ...p, points: p.points.map(point) })), ...ROUTES.map(([kind, width, points, surface]): Path => ({ kind, points: points.map(point), ...(width ? { width } : {}), ...(surface ? { surface } : {}) }))];
  for (const p of extra) if (p.kind === "footway" || p.kind === "crossing") joins.push(p.points[0], p.points[p.points.length - 1]);

  const rect = ([l, t, r, b]: readonly [number, number, number, number]) => ([[l, t], [l, b], [r, b], [r, t]] as Vec2[]).map(p => point(home(...p)));
  const [s, t] = [point(BRIDGE.from), point(BRIDGE.to)], len = Math.hypot(t[0] - s[0], t[1] - s[1]), side: Vec2 = [-(t[1] - s[1]) / len * BRIDGE.half, (t[0] - s[0]) / len * BRIDGE.half];
  const deck: Vec2[] = [[s[0] + side[0], s[1] + side[1]], [t[0] + side[0], t[1] + side[1]], [t[0] - side[0], t[1] - side[1]], [s[0] - side[0], s[1] - side[1]]];
  const buildings = world.buildings.map((b): Building => {
    if (b.id === "w1581001101") return { ...b, footprint: HALL_OUTLINE.map(p => point(home(...p))), holes: undefined, height: 43.2, parts: [{ footprint: rect(HALL_WEST), minHeight: 0, height: 43.2 }, { footprint: rect(HALL_EAST), minHeight: 0, height: 39.7 }, { footprint: rect([-0.36, -7.4, 6.07, 1.9]), minHeight: 0, height: 9.4 }, { footprint: rect([64.2, -1.53, 102.8, 6.19]), minHeight: 0, height: 9.4 }] };
    if (b.id === "w1028284843") return { ...b, footprint: deck, holes: undefined, minHeight: 4.2, height: 8.4, parts: undefined };
    return b;
  });
  const parking: ParkingLot[] = (world.parking ?? []).filter(l => !A09_LOT_IDS.has(l.id) && l.id !== REMOVED_LOT);
  for (const [id, { ring, holes }] of Object.entries(LOTS)) parking.push({ ...(world.parking ?? []).find(l => l.id === id), id, footprint: placed(ring), holes: holes?.map(placed), surveyed: true, ...(A09_ROAD_LOTS.has(id) ? { road: true } : {}) } as ParkingLot);
  return { ...world, buildings, parking, paths: stitched([...paths, ...extra].map(p => p.kind === "sidewalk" ? joinSidewalk(p, joins) : p), new Set(source.paths)) };
}
/** The residence: its podium, and the two slabs above it as [left, back, right, front]. */
export const HALL_OUTLINE: Vec2[] = [[-0.36, -7.4], [-0.36, 1.9], [6.07, 1.9], [6.07, 5.73], [47.3, 5.73], [47.3, 11.58], [100.77, 11.58], [100.77, 6.19], [102.8, 6.19], [102.8, -1.53], [64.2, -1.53], [64.2, -7.4]];
export const HALL_WEST = [3.3, -7.4, 64.2, 5.73] as const, HALL_EAST = [47.3, -1.53, 100.77, 11.58] as const;

// Finished ground. Streets are level from side to side, each lot is one even
// surface, and the ground between them settles to the survey.
const U0 = -136, U1 = 338, V0 = 2, V1 = 398;
const blend = (t: number) => { const s = Math.max(0, Math.min(1, t)); return s * s * (3 - 2 * s); };
/** The middle of Seagram, from the lights to the rail crossing. */
export const SEAGRAM_LINE: Vec2[] = [[90.6, 88], [90.5, 150], [89.4, 205], [88.2, 270], [88.8, 284.8], [90.2, 293.5], [93.5, 302.8], [99.5, 312.8], [104.7, 318.6], [112.5, 325.3], [121, 329.8], [145.2, 337.4], [193.4, 353.2], [206.5, 358], [214, 361.9], [222, 367.5], [239.5, 376.2], [251.9, 386]];
const spans = SEAGRAM_LINE.slice(1).map((b, i) => { const a = SEAGRAM_LINE[i], len = Math.hypot(b[0] - a[0], b[1] - a[1]); return { a, len, d: [(b[0] - a[0]) / len, (b[1] - a[1]) / len] as Vec2 }; });
export const SEAGRAM_LONG = spans.reduce((sum, { len }) => sum + len, 0);
/** A point by metres along Seagram and metres to its north side. */
export function seagramAt(s: number, side = 0): Vec2 {
  let i = 0;
  while (i < spans.length - 1 && s > spans[i].len) s -= spans[i++].len;
  const { a, d } = spans[i];
  return [a[0] + d[0] * s + d[1] * side, a[1] + d[1] * s - d[0] * side];
}
export function onSeagramLine(u: number, v: number): Vec2 {
  let past = 0, best = Infinity, out: Vec2 = [0, 0];
  for (const { a, len, d } of spans) {
    const x = u - a[0], y = v - a[1], s = Math.max(0, Math.min(len, x * d[0] + y * d[1])), gap = Math.hypot(x - d[0] * s, y - d[1] * s);
    if (gap < best) [best, out] = [gap, [past + s, x * d[1] - y * d[0] < 0 ? -gap : gap]];
    past += len;
  }
  return out;
}
const rolling = (raw: number[], reach: number): number[] => raw.map((_, i) => { let sum = 0, n = 0; for (let k = -reach; k <= reach; k++) { const w = reach + 1 - Math.abs(k); sum += w * raw[Math.max(0, Math.min(raw.length - 1, i + k))]; n += w; } return sum / n; });
const along = (levels: number[], s: number): number => { const t = Math.max(0, Math.min(levels.length - 1.001, s)), i = Math.floor(t); return levels[i] + (levels[i + 1] - levels[i]) * (t - i); };

/** The gently curved surface that fits the survey of a lot best. */
function fitted(survey: (u: number, v: number) => number, inside: (u: number, v: number) => boolean, [u0, v0, u1, v1]: [number, number, number, number]): (u: number, v: number) => number {
  const terms = (u: number, v: number) => { const x = (u - u0) / (u1 - u0) * 2 - 1, y = (v - v0) / (v1 - v0) * 2 - 1; return [1, x, y, x * x, x * y, y * y]; };
  const m = Array.from({ length: 6 }, () => new Array<number>(7).fill(0));
  for (let u = u0; u <= u1; u += 3) for (let v = v0; v <= v1; v += 3) {
    if (!inside(u, v)) continue;
    const t = terms(u, v), h = survey(u, v);
    for (let i = 0; i < 6; i++) { for (let j = 0; j < 6; j++) m[i][j] += t[i] * t[j]; m[i][6] += t[i] * h; }
  }
  for (let i = 0; i < 6; i++) {
    const p = m.slice(i).reduce((best, r, k) => Math.abs(r[i]) > Math.abs(m[best][i]) ? i + k : best, i);
    [m[i], m[p]] = [m[p], m[i]];
    for (let r = 0; r < 6; r++) if (r !== i) { const f = m[r][i] / m[i][i]; for (let c = i; c < 7; c++) m[r][c] -= f * m[i][c]; }
  }
  const k = m.map((r, i) => r[6] / r[i]);
  return (u, v) => terms(u, v).reduce((sum, t, i) => sum + t * k[i], 0);
}

function settled(terrain: Terrain, paths: Path[]): (u: number, v: number) => number {
  const w = U1 - U0 + 1, d = V1 - V0 + 1, h = new Float32Array(w * d), aim = new Float32Array(w * d), pull = new Float32Array(w * d).fill(0.05), lift = terrain.parkingLift;
  const ground = (u: number, v: number) => terrain.heightAt(...seagramPoint(u, v)), survey = (u: number, v: number) => terrain.surveyAt(...seagramPoint(u, v)) - lift;
  // University by metres north, the leg to Ring Road by metres east, and Seagram along its middle
  const avenue = rolling(Array.from({ length: 300 }, (_, i) => [64, 68, 80, 86].reduce((sum, v) => sum + ground(-134 + i, v), 0) / 4), 8), university = (u: number) => along(avenue, u + 134);
  const legRaw = Array.from({ length: 50 }, (_, i) => [84, 88, 98, 102].reduce((sum, u) => sum + ground(u, 12 + i), 0) / 4), leg = rolling(legRaw, 6);
  const drive = rolling(Array.from({ length: Math.ceil(SEAGRAM_LONG) + 1 }, (_, s) => [-6, -3, 0, 3, 6].reduce((sum, side) => sum + survey(...seagramAt(s, side)), 0) / 5), 12);
  const inA = (u: number, v: number) => inLot("w30689463", u, v), inC = (u: number, v: number) => inLot("w232461252", u, v);
  /** Just past the edge of a lot, where the ground still follows it. */
  const beside = (test: (u: number, v: number) => boolean, u: number, v: number) => test(u - 1.6, v) || test(u + 1.6, v) || test(u, v - 1.6) || test(u, v + 1.6);
  const lotA = fitted(survey, inA, [104, 143, 246, 285]), lotC = fitted(survey, inC, [-128, 100, 78, 261]), floor = HALL_FLOOR - lift - 0.02, rails = ground(242, 398) + 0.01;
  /** Levels that hold: [height, pull], where a pull of 1 never moves. */
  const held = (u: number, v: number): [number, number] | undefined => {
    if (v >= 58.4 - 2.8 * blend((-86 - u) / 28) && v <= 91 && u <= 164) return [blend((u + 132) / 12) * blend((164 - u) / 10) * (university(u) - ground(u, v)) + ground(u, v), 1];
    if (u >= 78 && u <= 107.4 && v < 58.4) { const t = blend((v - 14) / 8), level = along(leg, v - 12), far = university(u); return [ground(u, v) * (1 - t) + t * (level + (far - level) * blend((v - 30) / 28)), 1]; }
    const [s, side] = onSeagramLine(u, v);
    if (side > -13.6 && side < 12.2 && (s > 0.5 || v > 91)) {
      const flat = university(u) + (along(drive, s) - university(u)) * blend((s - 2) / 34);
      return [rails + (flat - rails) * blend((SEAGRAM_LONG - 17 - s) / 38), 1];
    }
    // The residence and its doors stand level. The forecourt falls evenly to the lot.
    const x = v - 97.5, y = 288.25 - u;
    const curb = ground(u, 90), far = lotA(245, Math.max(143, v)), t = (y - 14) / 29.4, fall = floor + (far - floor) * (t * 0.9 + 0.1 * blend(t));
    if (x > -7 && y > -20 && y <= 14 && x < (y < -13.4 ? -1 : y < -7.4 ? 4.6 : y < 1.8 ? 1.4 : 13)) {
      // One even slope runs from University's curb to a flat landing at the west door, along the forecourt behind it and round to the service doors
      const apron = y < -7.4 ? 0.5 * blend((y + 20) / 7) : Math.min(0.5 + 0.5 * blend((y + 7.4) / 9.2), 1 - blend((y - 6.5) / 7.5));
      const landing = apron * Math.max(0, Math.min(1, (x + 6.8) / 6.8)) + (y < -7.4 ? 0.5 * Math.max(0, x) / 4.6 : 0);
      return [curb + (floor - curb) * Math.max(landing, y > 1.8 ? blend(x / 13) : 0), 0.8];
    }
    if (x > 0.4 && x < 13 && y > -13.4 && y < 0) return [floor, 0.8];
    if (x > 97 && x < 105.6 && y > -4.6 && y <= 14) return [floor, 0.8];
    // The bank east of the residence rises evenly to the trail
    if (x >= 105.6 && x < 118 && y > -2 && y < 34) return [floor + (0.4 - floor) * Math.min(1, (x - 105.6) / 11) * Math.min(1, (34 - y) / 16), 0.4];
    if (x > 0.4 && x < 104 && y > (x > 62 ? -4.6 : -10.4) && y <= 14) return [floor, 0.8];
    if (x > (y < 22 ? 24 : 10) && x < 104 && y > 14 && y < 43.4) return [fall, 0.8];
    // The lawn between the two lies flat instead of keeping its old bank
    if (x > -1 && x < 24 && y > 14 && y < 43.4) return [curb + (fall - curb) * blend((x + 1) / 11), 0.8];
    // Mouths run on from the level of the street
    for (const [inside, fit] of [[inA, lotA], [inC, lotC]] as const) if (inside(u, v) || beside(inside, u, v)) {
      const t = blend((Math.abs(side) - 10) / 24), flat = along(drive, s);
      return [flat + (fit(u, v) - flat) * t, 0.8];
    }
    return undefined;
  };
  // The survey once per cell, inside the area and two metres around it
  const area = new Uint8Array(w * d), scan = new Float32Array(w * d), near = (k: number) => !!(area[k] || area[k - 2] || area[k + 2] || area[k - 2 * w] || area[k + 2 * w] || area[k - 1 - w] || area[k + 1 - w] || area[k - 1 + w] || area[k + 1 + w]);
  for (let k = 0; k < w * d; k++) area[k] = pointInRing(U0 + k % w, V0 + Math.floor(k / w), A09_PLAN) ? 1 : 0;
  for (let k = 0; k < w * d; k++) if (near(k)) scan[k] = survey(U0 + k % w, V0 + Math.floor(k / w));
  const cells: number[] = [];
  for (let j = 0; j < d; j++) for (let i = 0; i < w; i++) {
    const u = U0 + i, v = V0 + j, k = j * w + i, crossing = v > 360 && u > 215 && onSeagramLine(u, v)[0] > SEAGRAM_LONG - 17, inside = i > 1 && j > 1 && i < w - 2 && j < d - 2 && !!area[k], hold = inside ? held(u, v) : undefined;
    aim[k] = h[k] = crossing ? rails : hold ? hold[0] : inside ? (scan[k] * 2 + scan[k - 2] + scan[k + 2] + scan[k - 2 * w] + scan[k + 2 * w]) / 6 : near(k) ? ground(u, v) : 0;
    if (hold) pull[k] = hold[1];
    if (inside && !crossing && (!hold || hold[1] < 1)) cells.push(k);
  }
  const relax = (passes: number) => {
    for (let pass = 0; pass < passes; pass++) for (const k of cells) {
      const mean = (h[k - 1] + h[k + 1] + h[k - w] + h[k + w]) / 4, p = pull[k];
      if (p < 1) h[k] += (p > 0.1 ? 1.1 : 1.4) * (mean + p * (aim[k] - mean) - h[k]);
    }
  };
  relax(80);
  const read = (u: number, v: number) => { const i = Math.round(u - U0), j = Math.round(v - V0); return i < 1 || j < 1 || i > w - 2 || j > d - 2 || !area[j * w + i] ? ground(u, v) : h[j * w + i]; };
  // Every walk and trail is level from side to side and climbs evenly. Where two meet they settle on one level.
  const free = new Uint8Array(w * d), firm = new Uint8Array(w * d);
  for (const k of cells) { free[k] = pull[k] < 0.6 ? 1 : 0; firm[k] = pull[k] > 0.1 ? 1 : 0; }
  const walks = paths.flatMap(path => {
    if (path.bridge || path.kind !== "sidewalk" && path.kind !== "footway" && path.kind !== "cycleway") return [];
    const pts = path.points.map(planOf), half = (path.width ?? (path.kind === "cycleway" ? 2.8 : 2.1)) / 2 + (path.kind === "cycleway" ? 2.4 : 0.9);
    if (!pts.some(([u, v]) => pointInRing(u, v, A09_PLAN))) return [];
    const line: Vec2[] = [], found = new Map<number, [gap: number, i: number]>();
    pts.slice(1).forEach((b, i) => { const a = pts[i], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]))); for (let k = 0; k < n; k++) line.push([a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n]); });
    line.push(pts[pts.length - 1]);
    line.forEach(([u, v], i) => {
      for (let y = Math.max(V0 + 1, Math.ceil(v - half)); y <= Math.min(V1 - 1, v + half); y++) for (let x = Math.max(U0 + 1, Math.ceil(u - half)); x <= Math.min(U1 - 1, u + half); x++) {
        const gap = Math.hypot(x - u, y - v), k = (y - V0) * w + x - U0;
        if (gap <= half && free[k] && gap < (found.get(k)?.[0] ?? 9)) found.set(k, [gap, i]);
      }
    });
    const own = BACK_TRAIL.slice(2, 5).every(([x, y]) => pts.some(([u, v]) => Math.hypot(u - x, v - y) < 0.1));
    // Its two ends and the parts beyond this area stay put, and the rest evens out between them
    const loose = line.map(([u, v], i) => !own && i > 0 && i < line.length - 1 && !!free[(Math.round(v) - V0) * w + Math.round(u) - U0]);
    return found.size ? [{ line, own, loose, found }] : [];
  });
  for (let round = 0; round < 6; round++) {
    const sum = new Map<number, [level: number, count: number, own: boolean]>();
    for (const { line, own, loose, found } of walks) {
      const raw = line.map(([u, v]) => read(u, v)), last = raw.length - 1;
      // The trail behind the residence is cut into the bank, down to the level of its doors
      const level = raw.map((y, i) => own ? i < 37 ? raw[0] + (floor - raw[0]) * Math.max(0, i - 3) / 34 : floor + (raw[last] - floor) * Math.max(0, 1 - Math.max(0, last - 9 - i) / 30) : y);
      for (let pass = 0; pass < (own ? 8 : 40); pass++) for (let i = 1; i < last; i++) if (own || loose[i]) level[i] += 0.8 * ((level[i - 1] + level[i + 1]) / 2 - level[i]);
      for (const [k, [, i]] of found) if (!(own && i < 3) && !(firm[k] && level[i] > floor + 0.05)) { const s = sum.get(k); if (!s || own) sum.set(k, [level[i], 1, own]); else if (!s[2]) { s[0] += level[i]; s[1]++; } }
    }
    for (const [k, [level, count, own]] of sum) { aim[k] = level / count; pull[k] = own ? 0.96 : 0.75; }
    relax(round < 5 ? 12 : 30);
  }
  return (u, v) => {
    const x = Math.max(0, Math.min(w - 1.001, u - U0)), y = Math.max(0, Math.min(d - 1.001, v - V0)), i = Math.floor(x), j = Math.floor(y), k = j * w + i, s = x - i, t = y - j;
    return (h[k] * (1 - s) + h[k + 1] * s) * (1 - t) + (h[k + w] * (1 - s) + h[k + w + 1] * s) * t;
  };
}

export function a09Grades(terrain: Terrain, paths: Path[]): GradeZone[] {
  if (terrain.isFlat) return [];
  const level = settled(terrain, paths);
  return [{ ring: A09_PLAN.map(p => toPlan(...p)), level: (x, z) => level(...onPlan([x, z])) }];
}
