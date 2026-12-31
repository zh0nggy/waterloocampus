import type { ParkingLot, Path, PathKind, PathSurface, Vec2, WorldData } from "@wc/shared";
import type { BayRow } from "./a02Lots";
import { site, toSite } from "./a05Site";
import type { LaneLine } from "./a11Site";
import type { Court } from "./a14Site";
import { a23Buildings, ACC_BASE, ACCELERATOR, at, DECK_EDGE, DECK_RING, HAGEY, OPENTEXT_1, OPENTEXT_2, OT1, OT1_LOWER, OT2, ringAt, SOUTH_BOW, TOWERS, WEST_BOW, type Frame } from "./a23Plans";
import { pointInRing as inside, ringTest } from "./pavement";
import { ZONES } from "./zones";

// Ground plan of the north end of the Research and Technology Park (A23), in
// plot metres along the campus grid. Lots, islands and walks are traced from the
// satellite picture, places beside a building in the axes of that building.

const OUTLINE = ZONES.get("A23")!;
export const inA23 = (e: number, n: number): boolean => inside(e, n, OUTLINE);
const near = (a: Vec2, b: Vec2, reach = 0.35) => Math.hypot(a[0] - b[0], a[1] - b[1]) < reach;
const rect = (a: number, b: number, c: number, d: number): Vec2[] => [[a, b], [c, b], [c, d], [a, d]];
/** Corner of an outline or line, with the radius of its curve. */
type Turn = [a: number, b: number, r?: number];
/** Points with a curve instead of each sharp corner. An open line keeps its ends. */
const eased = (points: Turn[], r: number, open = false): Vec2[] => points.flatMap(([a, b, own = r], i): Vec2[] => {
  const n = points.length, p = points[(i + n - 1) % n], q = points[(i + 1) % n]; if (own <= 0 || open && (!i || i === n - 1)) return [[a, b]];
  const cut = ([u, v]: Turn): Vec2 => { const l = Math.hypot(u - a, v - b), t = Math.min(own, l * 0.48) / l; return [a + (u - a) * t, b + (v - b) * t]; }, from = cut(p), to = cut(q);
  return Array.from({ length: 6 }, (_, k): Vec2 => { const t = k / 5, w = 1 - t; return [w * w * from[0] + 2 * w * t * a + t * t * to[0], w * w * from[1] + 2 * w * t * b + t * t * to[1]]; });
});
const way = (r: number, ...points: Turn[]): Vec2[] => eased(points, r, true).map(p => site(...p));

/** The map ends here in the north, across the lot with the solar roofs. */
const EDGE_NORTH = 901.9;
const northOf = ([x, z]: Vec2, most: number): number => site(x, z)[1] - most;
/** The part of an outline that lies on the map. */
export const onMap = (ring: Vec2[], most = EDGE_NORTH): Vec2[] => ring.flatMap((p, i): Vec2[] => {
  const q = ring[(i + 1) % ring.length], a = northOf(p, most), b = northOf(q, most), t = a / (a - b), cut: Vec2 = [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
  return a <= 0 ? b <= 0 ? [p] : [p, cut] : b <= 0 ? [cut] : [];
});

// ---- Car parks ----
/** Islands with a kerb round them. */
const nose = (a: number, b: number, c: number, d: number, r = 1.5): Vec2[] => eased(rect(a, b, c, d), r);
/** A planted median that ends in an island across the row, with the island on its left or right, or with one across its middle from a to b. */
const median = (from: number, to: number, z: number, half: number, ends: { left?: [w: number, up: number, down: number]; right?: [w: number, up: number, down: number]; middle?: [a: number, b: number, up: number, down: number] }): Vec2[] => {
  const { left, right, middle } = ends, line: Turn[] = [];
  if (left) line.push([from + left[0], z - half, 0], [from + left[0], z - left[1]], [from, z - left[1]], [from, z + left[2]], [from + left[0], z + left[2]], [from + left[0], z + half, 0]); else line.push([from, z - half, 0], [from, z + half, 0]);
  if (middle) line.push([middle[0], z + half, 0], [middle[0], z + middle[3]], [middle[1], z + middle[3]], [middle[1], z + half, 0]);
  if (right) line.push([to - right[0], z + half, 0], [to - right[0], z + right[2]], [to, z + right[2]], [to, z - right[1]], [to - right[0], z - right[1]], [to - right[0], z - half, 0]); else line.push([to, z + half, 0], [to, z - half, 0]);
  if (middle) line.push([middle[1], z - half, 0], [middle[1], z - middle[2]], [middle[0], z - middle[2]], [middle[0], z - half, 0]);
  return eased(line.reverse(), 1.2);
};
/** Middles of the double rows west and east of the lane through the lot of the Accelerator Centre. */
const ACC_WEST = [-887, -867.5, -846.4, -826.4], ACC_EAST = [-887, -867.5];
export const ACC_MEDIANS: Vec2[][] = [
  ...ACC_WEST.map(z => median(-163.5, -106, z, 1.3, { right: [2.7, 6.3, 6.5] })),
  // The walk to the porch runs between two planted strips across both of them
  ...ACC_EAST.map((z, i) => median(-98, -18, z, 1.2, { left: [2.6, 6.4, 6.4], right: [3, 6.4, 6.4], middle: [-53.4, -49.2, 6.4, i ? 7.6 : 7.2] })),
];
/** Rock beds with low shrubs, south and east of the Accelerator Centre. */
export const ROCK_BEDS: Vec2[][] = [
  [[-92.6, -800], [-13.2, -800], [-11, -802], [-10.6, -809.1], [-4.2, -809.1], [-2, -804], [-2.4, -798.6], [-6, -794.8], [-12, -794.4], [-20, -795.2], [-28, -792.8], [-37, -791.8], [-46, -791.8], [-50, -793.4], [-54, -796], [-58, -793.4], [-62, -791.6], [-72, -792], [-80, -791.4], [-88, -791.6], [-91, -794], [-92.6, -796.4]],
  [[-10.6, -843.4], [-1.4, -843.4], [-1, -838], [-2.2, -833.6], [-3.9, -829.4], [-5.2, -826.4], [-5.6, -822.3], [-6.9, -817.9], [-8, -814.4], [-8, -811.7], [-7, -809], [-10.6, -809]],
];
/** Curved bed on the island of the roundabout. Its south edge is a row of stones. */
export const STONE_ROW: Vec2[] = [[10.4, -777.2], [13, -776.7], [15, -775.6], [17.4, -774.9], [19.2, -775.5], [20.2, -776.6]];
export const ISLAND_BED: Vec2[] = [...STONE_ROW, [20.4, -777.9], [22.7, -778], [22.8, -779.6], [20.2, -778.9], [18.8, -777.3], [16.8, -776.9], [14.4, -777.7], [12.4, -779], [9.6, -779.4]];
/** Planted island between the fenced yard behind OpenText 1 and the lot. */
export const YARD_BED: Vec2[] = [[-308.6, -938.6], [-306.8, -941.8], [-303.5, -942], [-294.2, -940], [-293.4, -933.2], [-299.6, -933.2], [-299.6, -920.6], [-302.6, -920.6], [-302.6, -926.2]];
/** The planted strips on both sides of that walk. They are too narrow for lawn, which would be paved over. They reach under the walk, so its edge stays straight. */
export const A23_BEDS: Vec2[][] = [[-894.4, -878.8], [-874.9, -858.9]].flatMap(([a, b]) => [[-53.4, -51.4], [-50.9, -49.2]].map(([l, r]): Vec2[] => [[l, a], [r, a], [r, b], [l, b]]));
/** All ground there that is bare earth and stones between the plants, as the satellite picture shows it. */
export const A23_SOIL: Vec2[][] = [...A23_BEDS, ...ROCK_BEDS, ISLAND_BED, YARD_BED, [[-92.6, -806], [-11, -806], [-11, -799.9], [-92.6, -799.9]]];
const soilTests = A23_SOIL.map(ring => ringTest(ring));
/** The earth of a bed lies as high as a walk, above the lawn. */
export const onSoil = (x: number, z: number): boolean => soilTests.some(on => on(x, z));
export const SOLAR_MEDIANS: Vec2[][] = [
  // The first one runs on to the edge of the map
  onMap(median(-162, -60, -995.6, 1.85, { left: [3.6, 7, 5.2] })), median(-161, -66.6, -975.7, 1.75, {}), median(-161.5, -66.6, -955.4, 2.05, {}), median(-162, -66, -934.8, 2.05, { left: [3.8, 7, 5.6], right: [3.6, 6.2, 5.8] }),
];
/** Everything OpenText paves is one surface that runs on under the deck. OpenText 2 stands on an island in it. */
const OT_RING: Turn[] = [
  // North kerb to the lane along the hedge, then south to the mouth on Frank Tompa Drive
  [-344.8, -965.4, 2], [-264.8, -991.2, 0], [-193.4, -1015, 1.5], [-190.7, -1007.6, 0], [-184.4, -1007.6, 1.5], [-184.6, -805.8, 1], [-190.3, -805.6, 0], [-190.3, -802, 0], [-196.7, -802, 0], [-196.7, -806, 1.2], [-199.6, -806, 1.2], [-199.8, -801.2, 0],
  [-274.3, -800.9, 0], [-274.3, -806.8, 1.2], [-279.6, -806.8, 1.2], [-279.6, -801.2, 0], [-336.4, -801.2, 0], [-336.6, -806.9, 1.2], [-341.4, -806.9, 0], [-341.4, -802, 0], [-349.4, -802, 0],
  // West kerb of the drive, up to the forecourt of OpenText 1
  [-349.9, -815, 8], [-350, -835, 8], [-349, -845, 6], [-346.6, -853, 6], [-343.5, -862, 6], [-341, -869.8, 0], [-343.6, -874, 4], [-344.2, -879.5, 4], [-342.6, -885, 4], [-339, -889.6, 4], [-334.6, -893.4, 4], [-329.5, -896, 2], [-326, -897.6, 0],
  // The court behind it, the yards at its edge and the bed beside them
  [-311, -897.6, 0], [-311, -899.4, 0], [-316.6, -899.4, 0], [-316.6, -918.6, 0], [-310.9, -918.6, 0], [-310.9, -921.6, 0], [-299.7, -922.2, 0], [-299.7, -933.2, 0], [-293.7, -933.2, 1], [-294.6, -939, 2.4], [-303.8, -940.8, 1], [-306.5, -940.7, 0], [-311.3, -942.3, 0], [-313.4, -944.9, 0], [-329.8, -938.5, 0], [-326.7, -947.4, 0], [-327.7, -950.9, 0],
  [-324.1, -952.6, 0], [-325.7, -959.2, 0.9], [-327.7, -958.6, 0.9], [-326.3, -953.8, 0], [-328.4, -953.2, 0], [-339.6, -949.3, 0],
];
/** Kerb round OpenText 2, with its beds and walks. */
export const OT2_PLOT: Vec2[] = eased([
  [-275.7, -815.6, 1.5], [-276.9, -813.5, 1], [-280.2, -813.5, 1], [-280.4, -818.6, 0], [-329.6, -818.6, 0], [-330, -813.7, 1], [-341, -813.7, 2], [-343.5, -816.4, 2], [-343.6, -823.6, 1.2], [-338, -823.6, 0], [-337.8, -838, 6], [-336.5, -848, 6], [-333.4, -857, 6], [-329.2, -866, 5], [-325.8, -872, 3], [-322.8, -876.5, 1],
  [-327, -880, 1.6], [-326.2, -883.2, 2], [-319.5, -887.4, 4], [-313.5, -889.1, 3], [-290.5, -889, 4], [-283, -887.4, 4], [-278, -885.8, 3], [-275.8, -881.5, 3],
], 2);
/** Beds along the south and west wall of the deck, cut by nothing but the stair at its south-west corner. */
const DECK_GARDEN: Vec2[] = (([[a, b], [c, d], [e, f]]) => eased([[-270, -891.6, 1.4], [a, -891.6, 0], [a, b, 0], [c, d, 0], [-196.7, f, 0], [-196.7, -852.4, 0], [-196.7, -847, 1.2], [-199.4, -847, 1.2], [-199.4, -852.4, 0], [-230, -852.4, 0], [-230, -847, 1.4], [-234.4, -847, 1.4], [-234.4, -852.4, 0], [-265.6, -852.4, 0], [-265.6, -847.2, 1.4], [-270, -847.2, 1.4]], 1))([at("deck", DECK_EDGE.notchU, DECK_EDGE.notchV), at("deck", DECK_EDGE.notchU, DECK_EDGE.south), at("deck", DECK_EDGE.right, DECK_EDGE.south)]);
const ROWS_SOUTH = [[-840.6, -829.8], [-823.6, -812.8]];
/** Planted islands north of the deck. */
const NORTH_ISLANDS: Vec2[][] = ([
  [[-195, -981.2, 1], [-200.4, -981, 1], [-200.4, -991.6, 1.4], [-198.4, -991.2, 2], [-195.4, -986, 3]], [[-218.1, -992.5, 0.6], [-217.4, -994.3, 1.4], [-207.6, -994.3, 1.4], [-206.9, -992.5, 0.6]],
  [[-230.1, -983.5, 0.6], [-235.6, -983.3, 1], [-235.4, -988.8, 1.4], [-225.9, -991.7, 1], [-224.9, -989.8, 0.8], [-230.2, -989.5, 0.5]], [[-247.3, -978.8, 0.6], [-247.2, -981.5, 0.5], [-252.8, -981.8, 0.8], [-243, -985.9, 1.4], [-241.9, -984, 1.2], [-242, -978.7, 0.8]],
  [[-259, -975.7, 0.6], [-270, -975.9, 0.8], [-259.6, -980.5, 1.4]], [[-276, -970.2, 0.6], [-287.2, -969.2, 1], [-287, -971, 1], [-276.3, -974.8, 1.4]],
] as Turn[][]).map(r => eased(r, 1));
/** Island in the court under the bridge. */
const COURT_ISLAND: Vec2[] = eased([[-305.2, -896, 0.8], [-297.8, -896, 1.5], [-294.6, -899.2, 1.8], [-294.4, -902.4, 1], [-300.2, -902.4, 2], [-305.2, -898.6, 1.5]], 1);
export const OT_ISLANDS: Vec2[][] = [
  OT2_PLOT, DECK_GARDEN, ...NORTH_ISLANDS, COURT_ISLAND, ...ROWS_SOUTH.flatMap(([a, b]) => [nose(-270, a, -265.6, b), nose(-234.6, a, -230.2, b), nose(-199.3, a, -196.6, b)]),
  // A kerb between two rows of bays at the hedge
  eased([[-184.55, -893.9, 0], [-189.4, -893.9, 1], [-189.4, -891.5, 1], [-184.55, -891.5, 0]], 1),
];
const map = (ring: Vec2[]) => ring.map(p => site(...p));
export const A23_LOTS: Record<string, { ring: Vec2[]; holes: Vec2[][] }> = {
  w28196790: { ring: eased([
    [-175.3, -898.6, 1], [-167, -898.7, 0], [-167, -904.7, 0], [-10.2, -904.2, 0], [-10.2, -865.5, 4], [-6.8, -860, 3], [-2.6, -860, 0], [-2.6, -852, 0], [-9.6, -852, 1.2], [-10.9, -850.6, 0], [-10.9, -846, 0], [-35.3, -846, 0], [-35.3, -851.4, 1.2], [-61.4, -851.4, 1.2], [-61.4, -846, 0], [-90.8, -846, 0], [-90.9, -850.9, 1.2],
    [-94.6, -850.9, 2], [-98.2, -846.4, 1.5], [-98.3, -841, 0], [-93.65, -841, 0], [-93.65, -831.4, 0], [-97.7, -828.6, 1.6], [-97.7, -814.6, 1.6], [-93.65, -811.8, 0], [-93.65, -802.4, 0], [-99.2, -802.2, 0], [-99.2, -797, 0], [-106.4, -797, 0], [-106.4, -811.4, 1.2], [-109.5, -811.6, 1.2], [-109.6, -806.4, 0], [-168.4, -807.4, 0], [-168.4, -813.6, 0], [-175.2, -814, 1],
  ], 1), holes: ACC_MEDIANS },
  w302977200: { ring: onMap(eased([
    [-175, -1010.4, 1], [-168, -1010.4, 0], [-167.6, -1016.2, 1], [-100, -1016, 0], [-90, -1010, 0], [-49.9, -996, 0], [-56, -990.4, 3], [-57.4, -983.4, 1], [-52.1, -983.4, 0], [-52.1, -921.2, 0], [-58, -921, 0], [-58.2, -914.4, 0], [-168.6, -914.6, 0], [-168.8, -921, 0], [-175, -921, 1],
  ], 1)), holes: SOLAR_MEDIANS },
  w306589236: { ring: eased(OT_RING, 1), holes: OT_ISLANDS },
};
/** The separate court north of the deck is part of the surface round it. */
const JOINED_LOT = "r1946461";
export const A23_LOT_IDS = new Set(Object.keys(A23_LOTS));
const lotTests = Object.values(A23_LOTS).map(({ ring, holes }) => ({ on: ringTest(ring), holes: holes.map(h => ringTest(h)) }));
export const onLot = (x: number, z: number): boolean => lotTests.some(l => l.on(x, z) && !l.holes.some(h => h(x, z)));

const row = (first: Vec2, last: Vec2, bays: number, depth: Vec2, extra: Partial<BayRow> = {}): BayRow => ({ first, last, bays, depth, ...extra });
/** Rows on both sides of a line from north to south, and from west to east. */
const upright = (x: number, a: number, b: number, bays: number, gap = 0, extra: Partial<BayRow> = {}): BayRow[] => [row([x - gap, a], [x - gap, b], bays, [-5.3, 0], extra), row([x + gap, a], [x + gap, b], bays, [5.3, 0], extra)];
const level = (z: number, a: number, b: number, bays: number, gap = 0, extra: Partial<BayRow> = {}): BayRow[] => [row([a, z - gap], [b, z - gap], bays, [0, -5.1], extra), row([a, z + gap], [b, z + gap], bays, [0, 5.1], extra)];
const D = (u: number, v: number): Vec2 => at("deck", u, v);
/** Bays on the deck and below it, in its axes: first and last head, bays, and the way to the aisle. */
export const DECK_ROWS: { from: Vec2; to: Vec2; bays: number; deep: Vec2; low?: false; high?: false; hatched?: number[] }[] = [
  { from: [-42.9, -45.6], to: [-42.9, 3.4], bays: 18, deep: [5.2, 0] }, { from: [-36.8, -51.6], to: [6.6, -51.6], bays: 16, deep: [0, 5.2] }, { from: [12.4, -51.6], to: [36.4, -51.6], bays: 9, deep: [0, 5.2], hatched: [0] },
  { from: [-26.26, -45], to: [-26.26, -20.7], bays: 9, deep: [-5.2, 0] }, { from: [-26.26, -45], to: [-26.26, -20.7], bays: 9, deep: [5.2, 0] }, { from: [-26.26, -16.2], to: [-26.26, 13.5], bays: 11, deep: [-5.2, 0] }, { from: [-26.26, -16.2], to: [-26.26, 13.5], bays: 11, deep: [5.2, 0] },
  { from: [-9.3, -38], to: [-9.3, 13.7], bays: 19, deep: [-5.2, 0], low: false }, { from: [9.1, -38], to: [9.1, 13.7], bays: 19, deep: [5.2, 0], low: false },
  { from: [25.89, -45], to: [25.89, -20.7], bays: 9, deep: [-5.2, 0] }, { from: [25.89, -45], to: [25.89, -20.7], bays: 9, deep: [5.2, 0] }, { from: [25.89, -16.2], to: [25.89, 13], bays: 11, deep: [-5.2, 0] }, { from: [25.89, -16.2], to: [25.89, 13], bays: 11, deep: [5.2, 0] },
  { from: [42.8, -45.6], to: [42.8, 45.4], bays: 33, deep: [-5.2, 0] },
  { from: [-8.9, 18], to: [-8.9, 45], bays: 10, deep: [-5.2, 0] }, { from: [-8.9, 18], to: [-8.9, 45], bays: 10, deep: [5.2, 0] }, { from: [25.89, 17.4], to: [25.89, 45], bays: 10, deep: [-5.2, 0] }, { from: [25.89, 17.4], to: [25.89, 45], bays: 10, deep: [5.2, 0] },
  { from: [-19.2, 51.2], to: [36, 51.2], bays: 20, deep: [0, -5.2] },
];
/** Accessible bays before the deck, from the west: a bay and then a hatched aisle, eight times. The last two have orange signs. */
const DECK_BAYS = Array.from({ length: 8 }, (_, i): Vec2 => [i ? -265.4 + 4 * i : -265.2, i < 7 ? -262.7 + 4 * i : -234.8]);
/** The slanted bays at the forecourt of OpenText 1, each with a hatched aisle south of it: the kerb at a distance along it, and the way to the lane. */
const FORECOURT = (s: number): Vec2 => [-331.95 + s * 0.434, -861.35 - s * 0.901], FORECOURT_BAYS = [0, 1, 2, 3].map((i): Vec2 => [i * 4.22 - 1.4, i * 4.22 + 1.4]), TO_LANE: Vec2 = [-4.5, -2.17];
type Box = [a: Vec2, b: Vec2, d: Vec2, step: number, slope: number];
/** Ground where nobody parks: a painted box from corner a across to b and along to d, filled with slanted lines. Traced from the satellite picture (2026). */
export const HATCHED: Box[] = [
  // Before the porch of the Accelerator Centre, from the planted strips to the kerb
  [[-54.4, -859.55], [-48.3, -859.55], [-54.4, -851.75], 0.7, 0.55],
  // Aisles beside its accessible bays, and where the walk comes in from the north
  ...([[-59, -57.9, -1], [-54.5, -53.55, 1], [-49.05, -48.2, -1], [-44.7, -43.6, 1]] as const).map(([a, b, way]): Box => [[a, -866.15], [b, -866.15], [a, -860.25], 0.95, 0.7 * way]), [[-52.2, -904.1], [-49.4, -904.1], [-52.2, -898.8], 0.95, -0.6],
  // Beside the last bay along the building, and at the west end of the rows
  [[-19.1, -846.2], [-15.2, -846.2], [-19.1, -851.4], 1, -0.85], ...ACC_WEST.flatMap((z, i) => (i ? [-1, 1] : [1]).map((way): Box => [[-163.6, z + way * 1.45], [-162.2, z + way * 1.45], [-163.6, z + way * 6.55], 1.25, way * 0.7])),
  // Under the solar roofs, at the ramp through the median
  [[-96.7, -993.6], [-93.8, -993.6], [-96.7, -988.2], 1.15, 0.8],
  // Beside the accessible bays of OpenText
  ...DECK_BAYS.slice(1).map(([a], i): Box => [[DECK_BAYS[i][1], -852.2], [a, -852.2], [DECK_BAYS[i][1], -846.8], 1.05, 0.6]),
  ...FORECOURT_BAYS.map(([a]): Box => { const [p, q] = [FORECOURT(a - 1.42), FORECOURT(a)]; return [p, q, [p[0] + TO_LANE[0], p[1] + TO_LANE[1]], 0.95, 0.7]; }),
];
/** The lines of such a box: its four sides, and the slanted lines between them from side to side. */
export const hatching = ([a, b, d, step, slope]: Box): [Vec2, Vec2][] => {
  const wide = Math.hypot(b[0] - a[0], b[1] - a[1]), long = Math.hypot(d[0] - a[0], d[1] - a[1]), rise = slope * wide, c: Vec2 = [b[0] + d[0] - a[0], b[1] + d[1] - a[1]], out: [Vec2, Vec2][] = [[a, b], [b, c], [c, d], [d, a]];
  const at = (s: number, t: number): Vec2 => [a[0] + (b[0] - a[0]) * s + (d[0] - a[0]) * t / long, a[1] + (b[1] - a[1]) * s + (d[1] - a[1]) * t / long];
  const room = long + Math.abs(rise), n = Math.round(room / step);
  for (let i = 1; i < n; i++) { const t = Math.min(0, -rise) + i * room / n, cuts = [(0 - t) / rise, (long - t) / rise].sort((p, q) => p - q), [s0, s1] = [Math.max(0, cuts[0]), Math.min(1, cuts[1])]; if ((s1 - s0) * Math.hypot(wide, rise) > 0.3) out.push([at(s0, t + rise * s0), at(s1, t + rise * s1)]); }
  return out;
};
export const A23_ROWS: BayRow[] = [
  // Lot of the Accelerator Centre
  row([-166.8, -904.4], [-52.6, -904.1], 42, [0, 5.3]), row([-49.4, -904.1], [-10.8, -904], 14, [0, 5.3]), row([-175, -898.2], [-175, -814.4], 31, [5.3, 0]),
  ...ACC_WEST.flatMap(z => level(z, -162.2, -109.1, 19, 1.45)), ...level(ACC_EAST[0], -95.2, -53.6, 15, 1.35), ...level(ACC_EAST[0], -49, -21.2, 10, 1.35), row([-95.2, -868.85], [-53.6, -868.85], 15, [0, -5.1]), row([-49, -868.85], [-21.2, -868.85], 10, [0, -5.1]),
  // Before the porch, with an accessible bay on each side of the walk
  row([-95.2, -866.15], [-59, -866.15], 13, [0, 5.9]), row([-57.9, -866.15], [-54.5, -866.15], 1, [0, 5.9], { reserved: [0] }), row([-48.2, -866.15], [-44.7, -866.15], 1, [0, 5.9], { reserved: [0] }), row([-43.6, -866.15], [-21.2, -866.15], 8, [0, 5.9]),
  row([-167.8, -807.8], [-110, -806.8], 21, [0, -5.2]), row([-93.9, -840.4], [-93.9, -831.8], 3, [-5, 0]), row([-93.9, -811.4], [-93.9, -802.9], 3, [-5, 0]), row([-90.4, -846.5], [-61.9, -846.4], 10, [0, -5]), row([-35, -846.2], [-19.1, -846.2], 6, [0, -5.2]),
  // Under and round the solar roofs
  row([-174.7, -1009.8], [-174.7, -929.4], 29, [5.2, 0]), row([-167.2, -1015.8], [-134.6, -1015.7], 12, [0, 5.2]), row([-158, -997.7], [-102.3, -997.7], 20, [0, -4.9], { reserved: [17, 18, 19] }), row([-158, -993.6], [-96.7, -993.6], 22, [0, 5.4]), row([-93.8, -993.6], [-85.4, -993.6], 3, [0, 5.4]), ...level(-975.7, -160.6, -67, 34, 1.9), ...level(-955.4, -161, -67.4, 34, 2.2), ...level(-934.8, -157.8, -70, 32, 2.2),
  row([-52.4, -983], [-52.4, -921.8], 22, [-5.2, 0]), row([-168.2, -914.9], [-58.8, -914.7], 40, [0, 5.2]),
  // North of the deck
  row([-342, -966.1], [-265.6, -990.7], 29, [1.62, 5.02]), row([-264.2, -991.2], [-194.8, -1014.2], 26, [1.66, 5]), row([-339.1, -949.75], [-329.7, -953.1], 4, [-1.62, -5.02]), row([-324, -952.8], [-325.4, -958.1], 2, [5.2, -1.6]),
  ...upright(-264.6, -975.4, -967.2, 3), ...upright(-247.4, -978.3, -967.3, 4), ...upright(-230.6, -983, -966.6, 6), ...upright(-212.8, -992, -967.4, 9),
  row([-282.8, -967.4], [-282.8, -921.2], 17, [-5.1, 0]), row([-282.8, -920], [-282.8, -901], 7, [-5.1, 0], { reserved: [0, 1, 4, 5] }), row([-299.4, -932.9], [-299.4, -922.4], 4, [5.2, 0]), ...upright(-299.6, -919.6, -911.4, 3),
  // Along the hedge
  row([-184.8, -1006.8], [-184.8, -908.4], 36, [-5.2, 0]), row([-184.8, -905.4], [-184.8, -894.4], 4, [-5.2, 0]), row([-184.8, -891], [-184.8, -808], 30, [-5.2, 0]),
  // South of the deck
  ...DECK_BAYS.map(([a, b], i) => row([a, -852.2], [b, -852.2], 1, [0, 5.4], i < 6 ? { reserved: [0] } : {})), row([-229.7, -852.2], [-199.8, -852.2], 11, [0, 5.1]), ...[-835.2, -818.2].flatMap(z => [...level(z, -265.2, -235, 11), ...level(z, -229.8, -199.7, 11)]), row([-273.4, -801.2], [-200.2, -801.5], 27, [0, -5.1]),
  row([-329.2, -818.3], [-280.9, -818.3], 17, [0, 5.1]), row([-335.9, -801.5], [-280, -801.5], 20, [0, -5.1]),
  // Beside the drive to OpenText 1
  row([-338.2, -829.6], [-337.2, -845.8], 6, [-5, -0.3]), row([-336.6, -848.6], [-333.6, -857.2], 3, [-4.72, -1.65]), ...FORECOURT_BAYS.map(([a, b]) => row(FORECOURT(a), FORECOURT(b), 1, TO_LANE, { reserved: [0] })),
  // Below the deck
  ...DECK_ROWS.filter(r => r.low !== false).map(({ from, to, bays, deep, hatched }): BayRow => { const o = D(0, 0), q = D(...deep); return row(D(...from), D(...to), bays, [q[0] - o[0], q[1] - o[1]], { hatched }); }),
];

// ---- Entrances ----
export interface Door { b: string; f: Frame; /** Middle of the doorway and the way out, in the axes of the building. */ at: Vec2; out: Vec2; width: number; /** Threshold above the datum. Without it the door stands on the ground as it is. */ y?: number; /** Slab in the lawn. */ slab?: true; /** How far the level ground reaches, 2 m if not given. */ landing?: number; kind?: "plain" | "garage" | "glass"; h?: number }
const paneOf = (line: Vec2[], i: number, back = 0): { at: Vec2; out: Vec2 } => { const [a, b] = [line[i], line[i + 1]], l = Math.hypot(b[0] - a[0], b[1] - a[1]), out: Vec2 = [(b[1] - a[1]) / l, -(b[0] - a[0]) / l]; return { at: [(a[0] + b[0]) / 2 - out[0] * back, (a[1] + b[1]) / 2 - out[1] * back], out }; };
const tower = ({ box: [a, b, c, d], low }: (typeof TOWERS)[number]): { at: Vec2; out: Vec2 } => low === "N" ? { at: [(a + c) / 2, b], out: [0, -1] } : low === "S" ? { at: [(a + c) / 2, d], out: [0, 1] } : low === "E" ? { at: [c, (b + d) / 2], out: [1, 0] } : { at: [a, (b + d) / 2], out: [-1, 0] };
export const DECK_TOWER = "a23-deck";
export const DOORS: Door[] = [
  // OpenText 1: the glazed hall in the south, the service side in the east, and the lower floor on both terraces and at the walk in the north
  { b: OPENTEXT_1, f: "ot1", ...paneOf(SOUTH_BOW, 5, 0.86), width: 3.4, y: 0.2, kind: "glass", landing: 3 }, { b: OPENTEXT_1, f: "ot1", at: [OT1[2], -15.5], out: [1, 0], width: 1.1, kind: "plain" }, { b: OPENTEXT_1, f: "ot1", at: [OT1[2], -4.5], out: [1, 0], width: 3, kind: "garage", h: 3 },
  ...[5, 7].map((i): Door => ({ b: OPENTEXT_1, f: "ot1", ...paneOf(WEST_BOW, i), width: 1.9, y: OT1_LOWER, kind: "glass" })), { b: OPENTEXT_1, f: "ot1", at: [OT1[0], 23.4], out: [-1, 0], width: 1.9, y: OT1_LOWER, kind: "glass" },
  // OpenText 2: the entrance in the east and the way out to the lot in the south
  { b: OPENTEXT_2, f: "ot2", at: [20.02, 0.2], out: [1, 0], width: 2.4, y: 0, kind: "glass" }, { b: OPENTEXT_2, f: "ot2", at: [0, OT2[3]], out: [0, 1], width: 1.9, y: -0.3, kind: "glass" },
  // The Accelerator Centre: under the porch, beside it for deliveries, in the west, and the glazed corner on Hagey Boulevard
  { b: ACCELERATOR, f: "acc", at: [0, ACC_BASE[1]], out: [0, -1], width: 3.9, y: 0, kind: "glass", landing: 3 }, { b: ACCELERATOR, f: "acc", at: [12.8, ACC_BASE[1]], out: [0, -1], width: 2.8, y: 0, kind: "garage", h: 2.7 }, { b: ACCELERATOR, f: "acc", at: [ACC_BASE[0], 0], out: [-1, 0], width: 1.9, y: 0, kind: "glass" },
  // The stair towers of the deck, on the lower level
  ...TOWERS.map((t, i): Door => ({ b: DECK_TOWER, f: "deck", ...tower(t), width: 1.1, kind: "plain", landing: 1.4, ...(i === 2 ? { slab: true } : {}) })),
];
export const doorPoint = ({ f, at: [u, v], out: [p, q] }: Door, out = 0, along = 0): Vec2 => at(f, u + p * out - q * along, v + q * out + p * along);
const doorRing = (d: Door, reach: number, half = d.width / 2 + 0.4): Vec2[] => [doorPoint(d, -0.15, -half), doorPoint(d, reach, -half), doorPoint(d, reach, half), doorPoint(d, -0.15, half)];

// ---- Courts ----
/** Asphalt of the trails, and gravel. */
export const TRAIL = 0x5c6168, GRAVEL = 0xb6aea0;
/** Beds in the paving round the buildings. */
export const TERRACE_BEDS: Vec2[][] = [[[-391.2, -914.4], [-385.6, -912.6], [-385.4, -909.8], [-390, -910.3]], [[-385.2, -902.4], [-381, -902.8], [-378.4, -899.6], [-382.4, -897.4]]];
export const PORCH_BEDS: Vec2[][] = [nose(-60.6, -850.5, -54.4, -846.6, 0.7), nose(-48.8, -850.5, -42.4, -846.6, 0.7)];
const ACC_NORTH = at("acc", 0, ACC_BASE[1])[1];
const acc = (u: number, v: number): Vec2 => at("acc", u, v), ot1 = (u: number, v: number): Vec2 => at("ot1", u, v), ot2 = (u: number, v: number): Vec2 => at("ot2", u, v);
/** The two terraces by the pond, with parasols. */
export const TERRACES: Vec2[][] = [
  [[-394.6, -916.4], [-385.4, -918], ot1(-24.2, -7), ot1(-24, 12.2), [-376.4, -899.6], [-383, -892.2], [-390, -899.5], [-396.6, -908]],
  [[-376.4, -889.4], ot1(OT1[0] + 0.2, 17.2), ot1(OT1[0] + 0.2, 25.4), [-366.2, -885.6], [-372.8, -881.6]],
];
/** The fenced yard with the plant behind OpenText 1, and the walk along its fence. */
export const YARD: Vec2[] = [[-329.8, -938.5], [-313.4, -944.9], [-311.3, -942.3], [-306.5, -940.7], [-308.2, -938.7], [-304.1, -930.5], [-301.9, -926], [-301.9, -922.1], [-304.6, -921.95], [-304.2, -926.6], [-318, -920.2], [-321.9, -920.2]];
export const COURTS: Court[] = [
  // OpenText 1: forecourt with the oval drive before it
  { ring: [ot1(-7, 28), [-349.2, -888.2], [-349.2, -883.2], [-345.6, -879.8], [-344.8, -870.2], [-341, -869.8], ...eased([[-341, -869.8], [-343.6, -874, 4], [-344.2, -879.5, 4], [-342.6, -885, 4], [-339, -889.6, 4], [-334.6, -893.4, 4], [-329.5, -896, 2], [-326, -897.6]] as Turn[], 2, true).slice(1), [-325.2, -899.4], [-327.8, -900.8], ot1(13.4, 28)] },
  ...TERRACES.map((ring, i): Court => i ? { ring } : { ring, lawns: TERRACE_BEDS }),
  // Slab under the tanks, and the service yard between them, the building and the fenced plant
  { ring: [[-339.6, -949.3], [-328.4, -953.2], [-327.7, -950.9], [-338.8, -947]] },
  { road: true, ring: [[-338.8, -947], [-327.7, -950.9], [-326.7, -947.4], [-329.8, -938.5], [-321.9, -920.2], ot1(OT1[2] - 0.2, 2), ot1(OT1[2] - 0.2, -18)] },
  { ring: YARD },
  // OpenText 2: along the lane in the east, up to the entrance and on to the lot in the south
  { ring: [...eased([[-280.4, -818.6], [-280.2, -813.5, 1], [-276.9, -813.5, 1], [-275.7, -815.6, 1.5], [-275.8, -881.5, 3], [-278, -885.8, 3], [-283, -887.4], [-281.4, -884], [-281.4, -860]] as Turn[], 2, true), ot2(20.6, -6), ot2(18.8, -6), ot2(18.8, 6.4), ot2(20.6, 6.4), [-280.6, -843.6]] },
  // The Accelerator Centre: under the porch and at the west door
  { ring: [...eased([[-61.4, -844], [-61.4, -851.4, 1.2], [-41, -851.4]] as Turn[], 1, true), [-41, ACC_NORTH + 0.2], acc(-8.4, ACC_BASE[1] + 0.2), acc(-8.4, ACC_BASE[1] - 3.4), [-61.4, -841]], lawns: PORCH_BEDS },
  // Its deliveries come in beside the porch, on asphalt up to the sill
  { road: true, ring: [...eased([[-41, -851.4], [-35.3, -851.4, 1.2], [-35.3, -844]] as Turn[], 1, true), [-36.4, -841], [-36.4, ACC_NORTH + 0.2], [-41, ACC_NORTH + 0.2]] },
  { ring: eased([[-93.65, -831.4, 0], [-97.7, -828.6, 1.6], [-97.7, -814.6, 1.6], [-93.65, -811.8, 0], [-91.7, -811.8, 0], [-91.7, -817.4, 0], [...acc(ACC_BASE[0] + 0.2, 3.3), 0], [...acc(ACC_BASE[0] + 0.2, -3.3), 0], [-91.75, -824, 0], [-91.75, -831.4, 0]], 1) },
  // Foot of the stair in the south-west corner of the deck
  { ring: [[-265, -857.2], [-261.2, -857.2], [-261.2, -852.4], [-265, -852.4]] },
];
// Ramp through the median below the solar roofs
COURTS.push({ ring: [[-95.6, -997.45], [-93.8, -997.45], [-93.8, -993.75], [-95.6, -993.75]] });
/** The drives open up in a curve towards Frank Tompa Drive: the kerb on one side, and how far the asphalt reaches into the lane. */
const MOUTHS: [kerb: Vec2[], lane: number][] = [
  [[[-341.45, -799.4], [-341, -796.6], [-340.1, -793.4], [-338.7, -790.2], [-336.8, -787]], -342.2], [[[-349.1, -790.9], [-349.6, -789.2], [-350.4, -788.1], [-351.9, -787]], -348.2],
  [[[-190.4, -805], [-189.6, -801.8], [-188.4, -798.4], [-186.6, -794.6], [-184.6, -791.2], [-182.6, -788.4], [-180.3, -785.8]], -191.2], [[[-196.6, -791], [-196.9, -789.2], [-197.5, -787.5], [-198.2, -785.8]], -195.8],
  [[[-99.3, -793.6], [-98.9, -792], [-98, -790], [-96.7, -788], [-94.2, -785.3]], -100], [[[-106.25, -793.6], [-106.65, -792], [-107.5, -790], [-109, -788], [-111.6, -785.3]], -105.4],
];
for (const [kerb, lane] of MOUTHS) COURTS.push({ road: true, ring: [...eased(kerb.map((p): Turn => [...p]), 3, true), [lane, kerb[kerb.length - 1][1]], [lane, kerb[0][1]]] });
for (const door of DOORS) if (door.slab) COURTS.push({ ring: doorRing(door, 3) });
/** Kerbed apron between the central island of the roundabout and its lane, for long trucks. */
export const ROUNDABOUT: { x: number; z: number; island: number; apron: number } = { x: 16.6, z: -779, island: 7.9, apron: 10.7 };
const disc = (r: number): Vec2[] => Array.from({ length: 48 }, (_, i): Vec2 => { const t = i / 48 * Math.PI * 2; return [ROUNDABOUT.x + r * Math.cos(t), ROUNDABOUT.z + r * Math.sin(t)]; });
COURTS.push({ road: true, street: true, ring: disc(13), lawns: [disc(ROUNDABOUT.apron)] }, { ring: disc(ROUNDABOUT.apron), lawns: [disc(ROUNDABOUT.island)] });
/** The west arm of the roundabout widens round a kerbed splitter island. */
const SPLITTER: Vec2[] = eased([[-11.3, -780.3, 0.4], [-4.6, -780.5, 1.6], [-2.7, -778.6, 1], [-3.2, -776.9, 0.8], [-11.3, -778.8, 0.4]], 1);
COURTS.push({ road: true, street: true, ring: [[-18.6, -785.29], [-13, -785.35], [-9, -785.9], [-5.8, -786.7], [-0.3, -789], [1.15, -790.95], [4, -791], [3, -784], [3, -774], [8, -764], [5.45, -762.1], [2.85, -764.75], [-0.3, -768.5], [-6.2, -772.2], [-11, -774.3], [-13, -774.8], [-18.6, -774.89]], lawns: [SPLITTER] }, { ring: SPLITTER });
// Short ramps for bicycles between the street and the walks on both sides of it
COURTS.push({ ring: [[-21.3, -785.1], [-18.3, -785.1], [-16.4, -786.9], [-19.4, -786.9]] }, { ring: [[-24.9, -774.9], [-22.4, -774.9], [-19.5, -771.8], [-22, -771.8]] });
// The trail in the north-east of OpenText 1 widens up to the edge of the lot and runs on into the yard
COURTS.push({ color: TRAIL, ring: [[-349.4, -960.9], [-346, -961.7], [-343.5, -961.4], [-339.6, -949.3], [-338.8, -947], [-341.9, -945.9], [-342.8, -950], [-344.2, -953.2], [-345.6, -957.4]] });
// The trails from the north widen where they meet, and round their corners at the trail along the ditch
for (const ring of [
  [[-228.5, -1063.7], [-227, -1061.5], [-225.5, -1059], [-224.5, -1056], [-223.8, -1053], [-223.5, -1050.5], [-223.2, -1048], [-220.4, -1047.4], [-219.4, -1048.6], [-217.8, -1050.3], [-219.2, -1053.5], [-219.9, -1056.5], [-220.4, -1060], [-220.5, -1063.6], [-223, -1064.6], [-224.1, -1063.6], [-226.5, -1065.3]],
  [[-237, -1022.2], [-234.6, -1026], [-232.4, -1029], [-230.2, -1032.2], [-228.6, -1031.2], [-228, -1029.4], [-226.6, -1028.4], [-223.5, -1028.6], [-226, -1027], [-232, -1025]],
  [[-213.4, -1032.5], [-211.4, -1034.6], [-210.6, -1036.8], [-208.4, -1038.2], [-206.8, -1037], [-204.6, -1036.1], [-201.5, -1035.5], [-203, -1034.2], [-208, -1033.6]],
] as Vec2[][]) COURTS.push({ color: TRAIL, ring: eased(ring, 1) });
// The trail runs on to the edge of the street at the mouth of the gravel drive
COURTS.push({ color: TRAIL, ring: [[-159.66, -776.2], [-151.66, -776.2], [-151.8, -773], [-159.8, -773]] });
// Frank Tompa Drive ends as wide as the trail that meets it from the north, so that their joint is straight. West of it lies gravel
COURTS.push({ road: true, street: true, ring: [[-355.6, -787.75], [-358.2, -787.815], [-358.15, -785.5], [-356.5, -777.314], [-355.6, -777.292]] });
COURTS.push({ color: GRAVEL, ring: [[-356.5, -787.2], [-361, -785.6], [-366, -781.4], [-362, -778.4], [-360, -774.7], [-356.4, -774.7], [-356.5, -777.3]] });

const paving = COURTS.map(({ ring, lawns, road }) => { const has = ringTest(ring); return { road, on: (x: number, z: number) => has(x, z) && !lawns?.some(l => inside(x, z, l)) }; });
export const onCourt = (x: number, z: number): boolean => paving.some(c => c.on(x, z));
/** Bicycle racks: [place, way they face in plot metres, loops]. */
export const RACKS: [Vec2, Vec2, number][] = [[[-56.4, -840.8], [0, -1], 5], [[-280.3, -866], [1, 0], 5]];
export const rackRing = ([[x, z], [u, v], n]: (typeof RACKS)[number], by = 0): Vec2[] => { const w = n * 0.4 + by, d = 0.93 + by; return ([[-w, -d], [w, -d], [w, d], [-w, d]] as Vec2[]).map(([p, q]): Vec2 => [x - v * p + u * q, z + u * p + v * q]); };

// ---- Routes ----
/** Full widths of the one-way lanes at the splitter island, of the roundabout and of the ends of Frank Tompa Drive. None has painted lines. */
const ONE_WAY = 4.02, CIRCLE = 8.02, STREET = 10.41, STREET_END = 10.4101;
/** Between its ends the street has a yellow line in the middle and a white one beside each kerb. */
export const A23_LANES = new Map<number, LaneLine[]>([[ONE_WAY, []], [CIRCLE, []], [STREET_END, []], [STREET, [[3.6, "solid"], [0, "yellow"], [-3.6, "solid"]]]]);
/** The part with lines: from the drive in the west to the splitter island. */
export const LINED: [Vec2, Vec2] = [[-330, -782.09], [-26.5, -780]];
type Options = { width?: number; surface?: PathSurface; court?: true; name?: string };
const walk = { width: 1.9 }, court = { court: true } as const, TOMPA = { name: "Frank Tompa Drive", width: STREET };
const door = (i: number, out = 1): Vec2 => site(...doorPoint(DOORS[i], out));
/** Where two trails from the north join the one along the ditch, and where they meet at the edge of the map. */
const WEST_LEG: Vec2 = [-232.5, -1025.8], EAST_LEG: Vec2 = [-207, -1034], MEET: Vec2 = [-221.6, -1052.5];
const FORKED = { width: 2.4, surface: "asphalt" } as const;
const ROUTES: [PathKind, Vec2[], Options?][] = [
  ["road", way(0, [-356.5, -782.5], [-344.3, -782.2], LINED[0]), { ...TOMPA, width: STREET_END }], ["road", way(0, LINED[0], [-193.4, -781], [-155.5, -780.9], [-102.7, -780.5], [-63.2, -779.9], LINED[1]), TOMPA], ["road", way(0, LINED[1], [-18, -780.1]), { ...TOMPA, width: STREET_END }],
  // Its lanes round the splitter island, the crosswalk before it, and what leads there
  ["road", way(0, [3.2, -785.9], [-1.5, -785.4], [-5, -784.1], [-11, -783.1], [-13.3, -782.8], [-18, -780.1]), { ...TOMPA, width: ONE_WAY }], ["road", way(0, [-18, -780.1], [-13.3, -776.9], [-11, -776.4], [-5, -774.5], [-1, -772], [3.8, -770.3]), { ...TOMPA, width: ONE_WAY }],
  ["crossing", way(0, [-13.3, -785.25], [-13.3, -782.8], [-13.3, -776.9], [-13.3, -774.75])], ["footway", way(0, [-13.3, -787.55], [-13.3, -785.25])], ["footway", way(0, [-15.8, -787.5], [-13.3, -787.55], [-12.5, -787.6]), { width: 2 }], ["footway", way(0, [-13.3, -774.75], [-13.2, -770.3]), { surface: "asphalt" }],
  ["footway", way(0, [-343.2, -775.9], [-357, -775.9]), { width: 2.4 }],
  // Lanes to the lots, up to the seam with their asphalt
  ["service", [[-193.4, -781], [-193.5, -802.5]].map(([x, z]) => site(x, z)), { width: 6.4 }], ["service", [[-102.7, -780.5], [-102.8, -797.5]].map(([x, z]) => site(x, z)), { width: 7.2 }], ["service", way(0, [-344.3, -782.2], [-345.2, -789], [-345.4, -802.5]), { width: 8 }],
  ["service", way(0, [-3.1, -856], [1.2, -856], [10.7, -854.9]), { width: 8 }],
  // North sidewalk of Frank Tompa Drive. It steps back round two places for hydrants and boxes
  ["sidewalk", way(0, [-356.8, -789], [-344.4, -789.4], [-333, -789.75], [-276.8, -789.5], [-196.8, -789.05], [-184.4, -789], [-175, -788.9], [-170.4, -787.6], [-165.3, -787.6], [-160.8, -788.95], [-139.4, -789], [-102.7, -788.7], [-54.2, -788.3], [-40.4, -788.1], [-36.6, -786.9], [-31.8, -786.9], [-28.6, -788], [-15.8, -787.5])],
  // To the lot of the Accelerator Centre and along the building
  ["footway", way(0, [-94.4, -788.65], [-92.9, -797], [-92.7, -811.8]), walk], ["footway", way(2.4, [-92.7, -831.4], [-92.7, -845.05], [-61, -845.05]), walk], ["footway", way(0, [-35.8, -845.05], [-3, -845.05], [1.9, -844.3]), walk],
  ["footway", [site(-51, -903.4), site(-51, -893.4), site(-51.3, -859.9), site(-51.6, -848.6), door(8)], { width: 1.5 }], ["footway", way(0, [-59.2, -984.5], [-50.85, -984.2], [-50.85, -914.2]), { width: 2.5 }], ["footway", way(0, [-50.85, -914.2], [-51.2, -910.5], [-51, -906.5], [-51, -903.4]), { surface: "asphalt" }],
  ["footway", [site(-51.6, -843.4), door(9)], court], ["footway", [site(-92.7, -821), door(10)], court], ["footway", way(0, [-92.7, -811.8], [-92.7, -821], [-92.7, -831.4]), court],
  // Two trails from the north meet at the edge of the map and part again to the trail along the ditch
  ["footway", way(8, WEST_LEG, [-229.2, -1032.2], [-227.3, -1036], [-224.8, -1040.5], [-222.7, -1044.6], [-221.8, -1048], MEET), FORKED], ["footway", way(8, EAST_LEG, [-210.4, -1039], [-213.2, -1042.2], [-216, -1045.5], [-218.4, -1048.6], MEET), FORKED],
  ["footway", way(8, MEET, [-222.4, -1056.5], [-226.4, -1062.4], [-231, -1067.5], [-236, -1071.2], [-243, -1076]), FORKED], ["footway", way(8, MEET, [-221.8, -1058], [-221.7, -1062.5], [-221.2, -1067.5], [-219.6, -1073], [-217, -1079]), FORKED],
  // Short cuts from the trail behind the hedge to the lots on both sides
  ["footway", way(0, [-179, -907], [-172, -920.95])], ["footway", way(0, [-179, -907], [-170.6, -898.6])],
  // Round OpenText 2
  ["footway", way(2, [-324.6, -877.6], [-326.9, -872], [-330.3, -865.6], [-334.4, -856.6], [-337.4, -848], [-338.6, -838, 6], [-338.7, -829.5]).map(p => { const [x, z] = toSite(...p); return site(x + 2.05, z + 0.35); }), walk],
  ["footway", way(2, [-336.65, -829.2], [-336, -827.4], [-330.6, -821], [-328, -819.7], [-280.6, -819.6]), walk], ["footway", [door(7, 4.8), door(7, 0.05)], walk], ["footway", way(0, [-278.2, -884], [-278.2, -852.2], [-278, -815]), court], ["footway", [site(-278.2, -852.2), door(6)], court],
  ["footway", way(0, [-276.95, -806.8], [-276.8, -789.5]), { width: 2.6 }], ["footway", way(0, [-270, -853.35], [-196.7, -853.35]), walk],
  // OpenText 1: from the forecourt to the hall, between the terraces, and to the doors there
  ["footway", [site(-343, -870), site(-345.4, -884), site(-339.4, -892.4), door(0)], court], ["footway", way(1.4, [-378.8, -896.6], [-374.8, -892.6], [-372.6, -888]), { width: 1.8 }], ["footway", [site(-386, -904.8), door(3)], court], ["footway", [site(-386, -904.8), door(4)], court], ["footway", [site(-372.6, -888), door(5)], court], ["footway", way(1, [-386, -904.8], [-386.6, -900.4], [-382.2, -895.2], [-378.8, -896.6]), court],
  // From the trail to the service door in the north-east
  ["footway", way(2, [-343.4, -952.2], [-341.4, -947.8], [...doorPoint(DOORS[1], 1.6)]), { ...walk, surface: "asphalt" }], ["footway", [site(...doorPoint(DOORS[1], 1.6)), site(...doorPoint(DOORS[2], 2.4)), door(2)], court],
];
/** Mapped paths that are drawn anew, by both ends in plot metres. */
const REPLACED: [Vec2, Vec2][] = [
  [[-102.7, -780.5], [-102.5, -814.7]], [[-102.5, -814.7], [-102.5, -814.7]], [[-344.3, -782.2], [-318.9, -891]], [[-167.7, -837], [-101.9, -835.9]], [[-14.8, -875.6], [-168.1, -876.7]], [[-167.4, -858.7], [-101.5, -895.7]], [[-14.9, -855.2], [10.7, -854.9]], [[-345.1, -808.8], [-273.3, -808.1]], [[-272.7, -886.3], [-318.9, -891]],
  [[-59.2, -984.5], [-51.6, -848.9]], [[-165.7, -923.9], [-168.3, -896.3]], [[-340.3, -869.2], [-323.4, -895.8]], [[-58.9, -994.8], [-58.9, -994.8]], [[-60.4, -943.5], [-164.8, -945.2]], [[-273.3, -808.1], [-193.2, -808.2]], [[-272.7, -886.3], [-273.3, -808.1]], [[-272.7, -827], [-193.1, -825.4]], [[-272.3, -843.9], [-192.9, -842]], [[-189.9, -780.1], [-341.2, -956.7]],
  [[-238.4, -990.9], [-239, -963.3]], [[-254.7, -985.3], [-255.4, -963.5]], [[-272.9, -979.6], [-273, -964.1]], [[-219.7, -997.2], [-220.3, -963.6]], [[-203.2, -1002.9], [-204.2, -963.3]], [[-340.1, -782.1], [-20, -779.1]], [[-356.5, -782.5], [-340.1, -782.1]], [[-20, -779.1], [3.8, -770.3]], [[3.2, -785.9], [-20, -779.1]], [[-12.4, -785.2], [-12.8, -774]], [[-12.8, -774], [-13.2, -770.3]], [[-12.5, -787.6], [-12.4, -785.2]], [[-15.8, -787.5], [-12.5, -787.6]], [[-15.8, -787.5], [-26.5, -779.4]], [[-26.5, -779.4], [-19.4, -770.4]], [[-344.6, -955.7], [-341.2, -956.7]], [[-308.1, -890.9], [-307.4, -919.6]], [[-290.7, -890.4], [-291.3, -973.8]],
  [[-275.9, -808.1], [-276.8, -788.5]], [[-356.8, -789], [-15.8, -787.5]], [[-61.3, -845], [-101.9, -845.1]], [[-36.3, -855.4], [1.9, -844.3]], [[-93.5, -787.5], [-92.1, -845.1]],
];
/** Paths that keep their place in the network on a better line: both ends in plot metres and the new points. */
const MOVED: [Vec2, Vec2, Vec2[]][] = [
  // The trail along the ditch, as the satellite picture shows it (2026)
  [[-323.2, -993.2], [-33.2, -1094.8], way(6, [-321.97, -995.92], [-316.51, -994.59], [-311.42, -994.91], [-306.22, -995.12], [-301.4, -995.4], [-290.9, -996.4], [-284.3, -998], [-277.1, -1000.9], [-264.3, -1006.9], [-249.3, -1014.3], [-241, -1020.2], [...WEST_LEG, 0], [-220, -1029.5], [...EAST_LEG, 0], [-200, -1034.6], [-190.5, -1035.1], [-180, -1036], [-172, -1037.2], [-166, -1039], [-150, -1045], [-134, -1050.8],
    [-116.8, -1055.8, 0], [-111.4, -1057.9, 0], [-103.6, -1060.4, 0], [-96.1, -1062.5, 0], [-92.4, -1063.4, 0], [-68.4, -1069.3, 0], [-55.7, -1072.1, 0], [-49.4, -1073.7, 0], [-44, -1075.6, 0], [-42.2, -1076.7, 0], [-41, -1078.1, 0], [-39, -1081.1, 0], [-35.8, -1087.9, 0], [-33.2, -1094.8, 0])],
  [[-323.2, -993.2], [-386.7, -961.7], way(6, [-321.97, -995.92], [-328.17, -989.96], [-333.9, -986], [-339.3, -982.5], [-344.3, -980], [-350, -977.4], [-357.1, -975], [-371.4, -969.2], [-379.5, -965.5], [-386.7, -961.7])],
  // Up to the row of bays beside the hedge
  [[-192.6, -892.7], [2.6, -905.4], way(1.2, [-185.3, -907.12], [-179, -907.1], [-167.5, -907.05], [-100, -906.85], [-51, -906.5], [-6, -906.2], [2.4, -905.9])],
  // The trail south of the street starts at the drive beside it
  [[-340.1, -782.1], [-13.2, -770.3], way(0, [-338.2, -776.1], [-335.6, -773.75], [-332.5, -773.05], [-155.5, -771.9], [-150.5, -771.85], [-19.4, -770.4], [-13.2, -770.3])],
];

export function withA23Access(world: WorldData): WorldData {
  const both = (p: Path, a: Vec2, b: Vec2) => { const u = toSite(...p.points[0]), v = toSite(...p.points[p.points.length - 1]); return near(u, a) && near(v, b) || near(u, b) && near(v, a); };
  const gone = (p: Path) => REPLACED.some(([a, b]) => both(p, a, b));
  const moved = (p: Path): Path => { const to = MOVED.find(([a, b]) => both(p, a, b)); return to ? { ...p, points: near(toSite(...p.points[0]), to[0]) ? to[2] : [...to[2]].reverse() } : p; };
  const circle = (p: Path) => p.kind === "road" && p.points.every(q => { const [x, z] = toSite(...q); return Math.abs(Math.hypot(x - ROUNDABOUT.x, z - ROUNDABOUT.z) - 15.5) < 1; });
  // The Laurel Trail bends smoothly on its way down to the street, and so does the line along its middle
  const curved = (p: Path): Path => { const n = p.points.length, [first, last] = [p.points[0], p.points[n - 1]]; if (p.kind !== "cycleway" || ![first, last].some(q => near(toSite(...q), [-356.5, -782.5]))) return p; return { ...p, points: [first, ...eased(p.points.map((q): Turn => toSite(...q)), 9, true).slice(1, -1).map(q => site(...q)), last] }; };
  const kept = world.paths.filter(p => !gone(p)).map(moved).map(curved).map(p => circle(p) ? { ...p, width: CIRCLE } : p);
  // Paths join where they share a point, so rounded ends move onto the mapped points beside them
  const nodes = kept.flatMap(p => p.points).filter(([e, n]) => e > -900 && e < -300 && n > 560 && n < 950), snapped = (q: Vec2): Vec2 => nodes.reduce<[Vec2, number]>((best, n) => { const d = Math.hypot(n[0] - q[0], n[1] - q[1]); return d < best[1] ? [n, d] : best; }, [q, 0.2])[0];
  const routes = ROUTES.map(([kind, points, options = {}]): Path => ({ kind, ...options, points: points.map(snapped) } as Path));
  return {
    ...world, buildings: a23Buildings(world), paths: [...kept, ...routes],
    parking: (world.parking ?? []).filter(l => l.id !== JOINED_LOT).map((l): ParkingLot => { const own = A23_LOTS[l.id]; return own ? { ...l, footprint: map(own.ring), holes: own.holes.map(map), surveyed: true } : l; }),
  };
}

/** Stop signs where a lane meets a street: place, and the way towards that street. */
export const A23_STOPS: { at: Vec2; to: Vec2 }[] = [{ at: [-198.9, -787.2], to: [0, 1] }, { at: [-111.9, -786.9], to: [0, 1] }, { at: [-1, -862], to: [1, 0] }];

// ---- Paint ----
export function a23Paint(): { quads: [Vec2, Vec2, Vec2, Vec2][]; color: number; lift?: number }[] {
  type Quad = [Vec2, Vec2, Vec2, Vec2]; const white: Quad[] = [], yellow: Quad[] = [], orange: Quad[] = [];
  const line = (into: Quad[], [a, b]: Vec2, [c, d]: Vec2, half: number) => { const l = Math.hypot(c - a, d - b), u = (c - a) / l * half, v = (d - b) / l * half; into.push([site(a - v, b + u), site(c - v, d + u), site(c + v, d - u), site(a + v, b - u)]); };
  // Zebra from the forecourt of OpenText 1 to OpenText 2
  for (let i = 0; i < 11; i++) { const x = -335.4 + i * 0.95; line(white, [x, -892 + i * 0.12], [x, -889.2 + i * 0.12], 0.22); }
  // Middle of the zebra before the splitter island, where the two lanes part
  for (const i of [0, 4, 5, 6, 7]) { const z = -784.8 + i * 0.92; line(white, [-14.65, z], [-11.95, z], 0.22); }
  // The yellow line of the street goes on to the nose of that island
  line(yellow, LINED[1], [-18.6, -780.1], 0.06);
  // Every hatched box is closed, and its lines run from side to side
  // The one before the porch is yellow, like the paint beside that building
  HATCHED.forEach((spot, i) => { for (const [p, q] of hatching(spot)) line(i ? white : yellow, p, q, 0.055); });
  // The curved end of the first row west of the lane through the lot of the Accelerator Centre
  const bow = eased([[-163.6, -888.45], [-163.5, -890.6, 4], [-162.2, -893.55]], 4, true); for (let i = 1; i < bow.length; i++) line(white, bow[i - 1], bow[i], 0.055);
  // Stop line of the drive beside OpenText 2, and the edge of the bays along it
  line(white, [-342.5, -862.6], [-337.5, -860.7], 0.17);
  for (const [p, q] of [[[-343.2, -829.9], [-342.2, -846.1]], [[-341.3, -850.25], [-338.3, -858.85]]] as [Vec2, Vec2][]) line(white, p, q, 0.055);
  // Orange signs of the two bays at the east end of the accessible row
  for (const [a, b] of DECK_BAYS.slice(6)) line(orange, [(a + b) / 2, -849.9], [(a + b) / 2, -848.4], 0.72);
  // Teeth before the zebra, each pointing at the cars that come up to it, and the dashed lines where they enter the roundabout
  const tooth = (x: number, z: number, way: number) => { const half = 0.32 * way; white.push([site(x + 0.8 * way, z), site(x, z - half), site(x, z + half), site(x, z + half)]); };
  for (let i = 0; i < 4; i++) tooth(-20.8, -779.2 + i * 0.88, -1);
  for (let i = 0; i < 6; i++) tooth(-5.5 + i * 0.1, -785.9 + i * 0.88, 1);
  for (const [from, to] of [[139, 173], [51, 80], [-36, -5], [-140, -103]]) for (let t = from; t + 2.9 <= to; t += 5.8) { const at = (d: number): Vec2 => [ROUNDABOUT.x + 18.6 * Math.cos(d * Math.PI / 180), ROUNDABOUT.z + 18.6 * Math.sin(d * Math.PI / 180)]; line(white, at(t), at(t + 2.9), 0.1); }
  return [{ quads: white, color: 0xe4e2da, lift: 0.014 }, { quads: yellow, color: 0xd9b23a, lift: 0.014 }, { quads: orange, color: 0xc8764a, lift: 0.014 }];
}
export { DECK_RING, HAGEY, ringAt };
