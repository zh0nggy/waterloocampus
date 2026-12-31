import type { ParkingLot, Path, PathKind, PathSurface, Vec2, WorldData } from "@wc/shared";
import type { BayRow } from "./a02Lots";
import type { LaneLine } from "./a11Site";
import { site, toSite, type FlightSpec } from "./a05Site";
import type { Court } from "./a14Site";
import { a22Buildings, BLOCK, BRIGHT_FLOOR, BRIGHT_STARTS, INNO, INNO_X, INNOTECH, INNO_DATUM, NORTH_BLOCK, OPTOMETRY, VALLEY, WING } from "./a22Plans";
import { pointInRing as inside, ringTest } from "./pavement";
import { ZONES } from "./zones";

// Ground plan of the School of Optometry, Bright Starts, innoTECH and Lot X
// with Hagey Boulevard between Columbia Street and the north edge of the map
// (A22), in plot metres along the campus grid. Streets, kerbs and bays are traced
// from the satellite picture.

/** The area with the full width of Hagey Boulevard along its west side, in plot metres. The roundabout belongs to A23. */
export const OWN: Vec2[] = [[-5, -954.4], [357, -773.5], [320.4, -448.2], [25.5, -449.8], [25.4, -466], [-14, -466], [-14, -757], [23, -757], [24.4, -806], [-5, -806]];
export const inA22 = (e: number, n: number): boolean => inside(...toSite(e, n), OWN) || inside(e, n, ZONES.get("A22")!);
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
/** The map ends here in the north. */
const EDGE_NORTH = 901.9;
const onMap = (ring: Vec2[]): Vec2[] => ring.flatMap((p, i): Vec2[] => {
  const q = ring[(i + 1) % ring.length], a = site(...p)[1] - EDGE_NORTH, b = site(...q)[1] - EDGE_NORTH, t = a / (a - b), cut: Vec2 = [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
  return a <= 0 ? b <= 0 ? [p] : [p, cut] : b <= 0 ? [cut] : [];
});

// ---- Hagey Boulevard ----
/** Full widths of its two sides: south of the drive to the school, north of it, at the roundabout, where they widen again, and north of the roundabout. */
export const WIDTHS = { southbound: 11.42, northbound: 9.22, middleSouth: 9.02, middleNorth: 9.22, narrow: 6.02, widening: 5.98, upperNorth: 8.7, upperSouth: 8.8, tompa: 10.52, arm: 4.2, westbound: 8.6, turning: 10.82, narrowing: 8.5, eastbound: 8.64 };
export const A22_LANES = new Map<number, LaneLine[]>([
  [WIDTHS.southbound, [[5.3, "solid"], [2.6, "dash"], [-1.1, "dash"], [-4.6, "solid"]]], [WIDTHS.northbound, [[4.25, "solid"], [0.9, "dash"], [-3.5, "solid"]]],
  [WIDTHS.middleSouth, [[4.1, "solid"], [0.8, "dash"], [-3.4, "solid"]]],
  [WIDTHS.arm, []], [WIDTHS.narrow, []], [WIDTHS.widening, [[0, "dash"]]],
  [WIDTHS.upperNorth, [[3.95, "solid"], [0.95, "dash"], [-2.75, "solid"]]], [WIDTHS.upperSouth, [[4, "solid"], [0.9, "dash"], [-2.6, "solid"]]],
  // Columbia Street with a bicycle lane at each kerb, and a lane for turning before Hagey Boulevard
  [WIDTHS.westbound, [[3.9, "solid"], [0.7, "dash"], [-2.9, "solid"]]], [WIDTHS.turning, [[3.2, "solid"], [0.4, "dash"], [-3.1, "solid"]]], [WIDTHS.narrowing, [[0.55, "dash"], [-3, "solid"]]], [WIDTHS.eastbound, [[3.9, "solid"], [0.8, "dash"], [-2.7, "solid"]]],
]);
const HAGEY = "Hagey Boulevard";
/** Middle lines. The ends at the roundabout and at Columbia Street are points of the mapped network. */
const SOUTHBOUND = { gate: [[6.62, -767.07], [8.62, -762.63], [10.28, -758.17], [10.73, -751.2], [10.4, -738]] as Vec2[], widening: [[10.4, -738], [8.6, -705]] as Vec2[], middle: [[8.6, -705], [8.35, -680], [8.05, -640], [7.7, -607.9], [7.7, -585], [7.5, -560]] as Vec2[], south: [[6.3, -560], [5.9, -520], [5.7, -476.5], [5.3, -470], [4.3, -462.19]] as Vec2[] };
const NORTHBOUND = { south: [[23.62, -462.38], [22.4, -470], [21.8, -478], [21.8, -505], [22.3, -550], [22.6, -585], [22.4, -609.15]] as Vec2[], middle: [[22.4, -609.15], [22.4, -640], [22.4, -680], [22.4, -705]] as Vec2[], widening: [[22.4, -705], [21.3, -738]] as Vec2[], gate: [[21.3, -738], [20.92, -751.24], [21.63, -757.09], [22.64, -761.68], [25.77, -765.93]] as Vec2[] };
const UPPER_NORTH = { gate: [[25.4, -791.73], [22.9, -797.5], [21.8, -804], [21.75, -815]] as Vec2[], widening: [[21.75, -815], [23.1, -862]] as Vec2[], road: [[24.05, -862], [24.05, -917.31], [24.2, -931.75], [24.6, -984.15]] as Vec2[] };
const UPPER_SOUTH = { road: [[10.3, -987.42], [9.75, -917.5], [9.6, -880], [9.6, -862]] as Vec2[], widening: [[10.5, -862], [11.35, -815]] as Vec2[], gate: [[11.35, -815], [11.41, -805.97], [10.69, -799.95], [8.25, -791.54]] as Vec2[] };
/** The strip that carries a street from one width to the other, and a metre into the wide one. */
const taper = ([[a, b], [c, d]]: Vec2[], from: number, to: number): Vec2[] => { const s = Math.sign(d - b) * (from > to ? 1 : 0), t = Math.sign(d - b) * (to > from ? 1 : 0); return [[a - from / 2, b - s], [a + from / 2, b - s], ...(s ? [[a + from / 2, b] as Vec2] : []), [c + to / 2, d], ...(t ? [[c + to / 2, d + t], [c - to / 2, d + t]] as Vec2[] : []), [c - to / 2, d], ...(s ? [[a - from / 2, b] as Vec2] : [])]; };
const TAPERS: Record<string, Vec2[]> = {
  "a22-taper-south": taper(SOUTHBOUND.widening, WIDTHS.narrow, WIDTHS.middleSouth), "a22-taper-north": taper(NORTHBOUND.widening, WIDTHS.middleNorth, WIDTHS.narrow),
  "a22-taper-out": taper([UPPER_NORTH.widening[0], UPPER_NORTH.road[0]], WIDTHS.narrow, WIDTHS.upperNorth), "a22-taper-in": taper([UPPER_SOUTH.road[3], UPPER_SOUTH.widening[1]], WIDTHS.upperSouth, WIDTHS.narrow),
  // South of the drive to the school the west side of the street grows wider by a bicycle lane
  "a22-taper-west": [[3.2, -600], [7, -600], [7, -559], [0.59, -559], [0.59, -560]],
};
const round = (x: number, z: number, r: number, from: number, to: number): Vec2[] => Array.from({ length: 13 }, (_, i): Vec2 => { const t = (from + (to - from) * i / 12) * Math.PI / 180; return [x + r * 0.98 * Math.cos(t), z + r * Math.sin(t)]; });
const curve = (a: Vec2, corner: Vec2, b: Vec2, steps = 10): Vec2[] => Array.from({ length: steps + 1 }, (_, i): Vec2 => { const t = i / steps, w = 1 - t; return [w * w * a[0] + 2 * w * t * corner[0] + t * t * b[0], w * w * a[1] + 2 * w * t * corner[1] + t * t * b[1]]; });
/** The trail from the pond and its line curve into the trail beside the railway. */
export const TRAIL_BEND: Vec2[] = curve([327.6, -777.3], [339.26, -777.3], [337.78, -765.7], 14);
/** Columbia Street: middle lines of its carriageways up to the railway, and the paving that joins them. */
const WESTBOUND = { road: [[312, -458], [298.63, -458.4], [290, -458.7], [230, -460.5], [210, -461.15], [170, -461.6], [130, -461.85], [106, -462.3]] as Vec2[], narrowing: [[106, -462.3], [78, -462.05]] as Vec2[], turning: [[78, -462.05], [38.23, -462.1], [29.6, -462.2]] as Vec2[] };
const EASTBOUND: Vec2[] = [[28.86, -448.57], [38.31, -448.72], [130, -448.5], [219.67, -448.35], [240, -448.2], [298.35, -446.75], [312, -446.4]];
const COLUMBIA: Record<string, Vec2[]> = {
  "a22-columbia-west": [[107, -466.6], [78, -467.46], [77, -467.46], [77, -456.64], [78, -456.64], [106, -458], [107, -458]],
  // The openings of the median at Hagey Boulevard, at the lane to the school and at the railway, between round ends
  "a22-columbia-start": [[41.9, -457.5], [29, -457.5], [29, -452], [41.9, -452], ...round(41.9, -454.87, 1.86, 90, 270)],
  "a22-columbia-north": [[28.5, -468.441], [29.774, -468.401], [38, -467.48], [38, -466.5], [28.5, -466.5]],
  "a22-columbia-gap": [[210.3, -457.6], ...round(210.3, -454.78, 2.1, -90, 90), [210.3, -452], [227.2, -452], ...round(227.2, -454.46, 1.87, 90, 270), [227.2, -457.6]],
  "a22-columbia-end": [[299, -462.7], [312.5, -463.27], [313, -439.95], [299, -442.4], [299, -446.5], [306.5, -446.5], ...round(306.5, -452.36, 1.52, 90, -90), [306.5, -458], [299, -458]],
  // Kerb round the corner of the road into the north campus
  "a22-columbia-corner": [[28.4, -445], [38.2, -445], ...curve([38.2, -444.42], [29.7, -444.4], [29.3, -437.6]), [28.4, -437.6]],
};
/** Outlines that carry a street from one width to the next, below its own lines, and those of them that belong to Columbia Street. */
export const A22_TAPERS = new Set([...Object.keys(TAPERS), ...Object.keys(COLUMBIA)]), A22_MAIN = new Set(Object.keys(COLUMBIA));

// ---- Drop-off loop ----
/** Kerb round the drive, and round the island in it with the two noses and the walk across. */
export const LOOP_RING: Vec2[] = [[202.2, -512.2], [166, -512.2], ...Array.from({ length: 17 }, (_, i): Vec2 => { const t = (270 - 180 * (i + 1) / 18) * Math.PI / 180; return [166 + 15.4 * Math.cos(t), -496.8 + 15.4 * Math.sin(t)]; }), [166, -481.4], [209.5, -481.4], [208.4, -487], [205, -500]];
const nose = round;
/** Heads of the bays on both sides of the strip along the middle. */
const STRIP: [number, number] = [-499.7, -494.1], PAD: [number, number] = [192.4, 198.2];
export const LOOP_ISLAND: Vec2[] = [...nose(166, -496.9, 8.8, 90, 270), [166.4, STRIP[0]], [PAD[0], STRIP[0]], [PAD[0], -505.7], [PAD[1], -505.7], ...nose(PAD[1], -496.9, 8.8, -90, 90).map(([x, z]): Vec2 => [PAD[1] + (x - PAD[1]) * 0.58, z]).slice(1, -1), [PAD[1], -488.1], [PAD[0], -488.1], [PAD[0], STRIP[1]], [166.4, STRIP[1]]];

// ---- Car parks ----
interface Lot { ring: Vec2[]; holes?: Vec2[][]; road?: true }
const bed = (a: number, b: number, c: number, d: number, r = 1.6): Vec2[] => eased(rect(a, b, c, d), r);
/** Planted islands in the car park of innoTECH, and the strip between it and the bays east of the building. */
export const INNO_ISLANDS: Vec2[][] = [bed(78.8, -904.2, 85.8, -893.4), bed(78.2, -886.8, 85.8, -876), bed(78.6, -870, 85.8, -859.2), bed(131, -903.8, 138.2, -893), bed(130.9, -886.6, 138.2, -876), bed(131, -869.8, 138.2, -859)];
export const INNO_STRIP: Vec2[] = eased([[125.2, -845.5, 0], [159.2, -845.5, 0], [159.2, -850.4, 1.6], [162, -850.4, 2], [164.3, -846.5, 2.5], [164.3, -838.5, 2.5], [161.8, -835.2, 1.8], [159, -835.2, 1.2], [159, -840.7, 0.6], [125.2, -840.7, 0]], 1);
/** Curbed beds that reach into the lot north of innoTECH: between the bays and beside the door, from east to west. */
export const INNO_FRONT: [west: number, east: number][] = [[122.8, 124.3], [114.5, 116.4], [87.3, 91.2], [78.2, 82.2]];
const INNO_NIB: Vec2[] = eased([[159, -828.6, 1.6], [161.4, -828.6, 2], [164.3, -825.2, 2], [164.3, -818, 1.4], [159, -818, 1.4]], 1);
/** The strip opens to the lawn beside the building, so the edge of the lot runs round it. */
const withStrip = (ring: Vec2[]): Vec2[] => { const i = ring.findIndex(p => near(p, [125.2, -845.5], 0.05)); return [...ring.slice(0, i), ...[...INNO_STRIP].reverse(), ...ring.slice(i + 1)]; };
const FLARE_X = 163.8;
export const A22_LOTS: Record<string, Lot> = {
  // Lot X. Both halves meet in the lane between them.
  w133946121: { ring: eased([
    [48.8, -727.6, 5], [115, -727.6, 4.5], [123.8, -696.2, 3], [127.3, -687.2, 6.5], [142.6, -687.2, 8], [142.6, -707.5, 0], [150.8, -707.5, 0], [150.8, -687.2, 10], [FLARE_X, -687.2, 0],
    [FLARE_X, -676.4, 0], [131.4, -676.4, 7], [131.4, -667, 3], [136.6, -653, 3], [136.6, -641.4, 8], [92.6, -641.4, 5], [91.2, -634.5, 0], [83.3, -634.5, 0], [82.2, -641.4, 5], [48.8, -641.4, 8],
  ], 3) },
  w133946119: { ring: eased([
    [FLARE_X, -687.2, 0], [171.6, -687.2, 7], [170.2, -699.2, 3], [165, -721.3, 0], [156.2, -757.6, 10], [168.2, -758.8, 0], [168.2, -764.1, 0], [268.8, -763.9, 0], [268.8, -758.5, 0], [280, -758.3, 5], [292.8, -664.4, 3], [291.6, -659.8, 8],
    [180, -659.8, 7], [178.6, -668, 2], [176, -676.4, 5], [FLARE_X, -676.4, 0],
  ], 3) },
  w133946120: { ring: eased([[214.4, -591, 1], [300.3, -589.4, 1.5], [294.9, -539.6, 0.6], [289.7, -539.5, 0.6], [289.6, -533.6, 0.6], [227.3, -533.4, 0.8], [226.6, -540.6, 3], [212, -540.6, 0], [212, -549.4, 0], [222.6, -549.4, 4]], 1) },
  w133946118: { ring: eased([[231.4, -521.8, 0.8], [284, -521.5, 0.6], [284.1, -515.6, 0.6], [291.4, -515.4, 1], [288.3, -489.6, 0.8], [281.4, -489.6, 0.6], [281, -484, 0.6], [241.2, -484, 0.6], [239.4, -485.9, 1.5], [236.6, -491, 3], [235.6, -499.6, 5], [220, -499.6, 0], [220, -507.9, 0], [231.4, -507.9, 4]], 1) },
  // innoTECH, up to the north edge of the map and down to the turning circle at the end of the lane
  w270412007: { ring: onMap(withStrip(eased([
    [44, -916, 0.8], [173.4, -915.7, 0.6], [173.4, -909.7, 0.6], [178.2, -909.7, 0.6], [177.7, -811, 1], [172.6, -811, 1], [172.4, -798, 0], [164.3, -798, 0], [164.4, -811, 1], [161.6, -811, 1], [161.6, -805.7, 0.6], [128.7, -805.7, 0], [128.7, -828.6, 0], [125.2, -828.6, 0], [125.2, -845.5, 0],
    ...[INNO_FRONT[0], INNO_FRONT[1], [INNO_FRONT[3][0], INNO_FRONT[2][1]]].flatMap(([x0, x1]): [number, number, number][] => { const r = Math.min(0.8, (x1 - x0) / 2 - 0.05); return [...curve([x1 - r, -845.5], [x1, -845.5], [x1, -845.5 - r], 5).map(([x, z]): [number, number, number] => [x, z, 0]), [x1, -851.3, 0.85], [x0, -851.3, 0.85], ...curve([x0, -845.5 - r], [x0, -845.5], [x0 + r, -845.5], 5).map(([x, z]): [number, number, number] => [x, z, 0])]; }),
    [45, -845.5, 0], [45, -851.3, 0.6], [38, -851.4, 0], [38, -859.6, 0], [44, -859.6, 4],
  ], 1))), holes: [...INNO_ISLANDS, INNO_NIB] },
  // Bright Starts
  "a22-bright": { ring: eased([[198, -612, 0], [201.6, -612, 2], [204.6, -609.9, 2], [210, -609.8, 2], [214.2, -614.2, 1.6], [287.1, -614.2, 0.6], [287.1, -608.4, 0.4], [288.3, -608.4, 0.4], [288.3, -600.2, 0.6], [286.4, -597.4, 0.6], [213.9, -597.4, 0.6], [213.9, -604.1, 0.6], [198, -604.1, 0]], 1) },
  "a22-loop": { ring: LOOP_RING, holes: [LOOP_ISLAND], road: true },
  // End of Frank Tompa Drive
  "a22-bulb": { ring: eased([[155, -784.15, 0], [164.3, -784.15, 4.5], [164.3, -798, 0], [172.4, -798, 0], [173.4, -794.6, 2.5], [183, -795.8, 4], [190.6, -793.2, 4], [195.4, -786.4, 4], [195.2, -778.4, 4], [190.6, -772.4, 4], [183.4, -770.8, 4], [175.6, -773.6, 4], [155, -773.65, 0]], 3), road: true },
  ...Object.fromEntries(Object.entries({ ...TAPERS, ...COLUMBIA }).map(([id, ring]): [string, Lot] => [id, { ring, road: true }])),
};
/** Paved in one with the streets that open into them. */
export const A22_ROAD_LOTS = new Set(Object.keys(A22_LOTS).filter(id => A22_LOTS[id].road));
export const A22_LOT_IDS = new Set(Object.keys(A22_LOTS));
/** Small lots before the school that made way for the loop. */
const GONE_LOTS = new Set(["w421396863", "w421396864"]);
const lotTests = Object.values(A22_LOTS).map(({ ring, holes = [] }) => ({ on: ringTest(ring), holes: holes.map(h => ringTest(h)) }));
export const onLot = (x: number, z: number): boolean => lotTests.some(l => l.on(x, z) && !l.holes.some(h => h(x, z)));

const row = (first: Vec2, last: Vec2, bays: number, depth: Vec2, extra: Partial<BayRow> = {}): BayRow => ({ first, last, bays, depth, ...extra });
/** Rows on both sides of a line from west to east. */
const level = (z: number, a: number, b: number, bays: number, extra: Partial<BayRow> = {}, below = extra): BayRow[] => [row([a, z], [b, z], bays, [0, -5.3], extra), row([a, z], [b, z], bays, [0, 5.3], below)];
/** Rows measured on the painted lines of the satellite picture. On both sides of a line the rows can start and end one bay apart. */
export const A22_ROWS: BayRow[] = [
  // Lot X, west half
  row([54.55, -727.5], [109.05, -727.5], 21, [0, 5.3]), ...level(-708.9, 57.05, 109.05, 20, {}, { hatched: [12, 13] }), ...level(-690.6, 57.05, 116.85, 23), ...level(-672.4, 57.05, 119.45, 24), ...level(-653.9, 57.05, 124.65, 26),
  // Its east half, where each row leans with the lanes at its ends
  row([168.35, -763.9], [268.6, -763.8], 39, [0, 5.3]),
  row([165.25, -744.1], [271.85, -744.1], 41, [0, -5.3]), row([167.8, -744.1], [274.4, -744.1], 41, [0, 5.3]), row([170.35, -726], [274.35, -726], 40, [0, -5.3], { hatched: [21] }), row([172.9, -726], [276.9, -726], 40, [0, 5.3], { hatched: [20] }),
  row([175.5, -708.1], [276.9, -708.1], 39, [0, -5.3]), row([178.05, -708.1], [279.45, -708.1], 39, [0, 5.3]), row([180.65, -689.6], [279.45, -689.6], 38, [0, -5.3]), row([183.2, -689.6], [282, -689.6], 38, [0, 5.3]),
  row([185.75, -671.8], [281.95, -671.8], 37, [0, -5.3], { reserved: [0] }), row([188.3, -671.8], [281.9, -671.8], 36, [0, 5.3]),
  // South of Bright Starts and on Columbia Street
  row([231.2, -589.9], [288.4, -589.3], 22, [0, 5.2]), row([226.55, -572], [287.04, -572], 23, [0, -5.3]), row([229.18, -572], [287.04, -572], 22, [0, 5.3]), row([226.7, -553.8], [286.96, -553.8], 23, [0, -5.3]), row([229.32, -553.8], [286.96, -553.8], 22, [0, 5.3]), row([231.2, -533.9], [288.4, -533.9], 22, [0, -5.2]),
  row([233.1, -521.4], [283.45, -521.4], 19, [0, 5.2]), row([240.9, -503.7], [275.35, -503.7], 13, [0, -5.3]), row([243.45, -503.7], [275.25, -503.7], 12, [0, 5.3]), row([243.35, -484.4], [280.31, -484.4], 14, [0, -5.2]),
  // Bright Starts: two broad bays and one for wheelchairs before the entrance
  row([221.3, -614], [229.1, -614], 2, [0, 5.2]), row([229.1, -614], [233.1, -614], 1, [0, 5.2], { reserved: [0] }), row([233.1, -614], [284.97, -614], 19, [0, 5.2]), row([214.02, -597.7], [284.95, -597.7], 26, [0, -5.2]),
  row([166.6, STRIP[0] - 0.05], [192.1, STRIP[0] - 0.05], 10, [0, -5.2]), row([166.6, STRIP[1] + 0.05], [192.1, STRIP[1] + 0.05], 10, [0, 5.2]),
  // innoTECH: only what lies on the map
  row([44.2, -915.7], [74, -915.7], 11, [0, 5.3]), ...level(-899, 50.95, 78.4, 10), row([85.86, -899], [91.54, -899], 2, [0, -5.3]), row([85.86, -899], [102.9, -899], 6, [0, 5.3]),
  ...level(-881.9, 50.87, 78.2, 10), row([85.9, -881.9], [127.98, -881.9], 15, [0, -5.3]), row([85.84, -881.9], [130.8, -881.9], 16, [0, 5.3]),
  row([50.7, -864.7], [78, -864.7], 10, [0, -5.3]), row([85.9, -864.7], [130.7, -864.7], 16, [0, -5.3]), row([138.32, -864.7], [165.5, -864.7], 10, [0, -5.3]), row([138.32, -864.7], [165.45, -864.7], 10, [0, 5.3]), row([177.79, -860.33], [177.64, -813.92], 17, [-5.3, 0]),
  // Before its north door, with two broad bays and six for wheelchairs
  row([50.7, -864.7], [66.9, -864.7], 6, [0, 5.3]), row([66.9, -864.7], [74.1, -864.7], 2, [0, 5.3]), row([74.1, -864.7], [78.1, -864.7], 1, [0, 5.3], { reserved: [0] }), row([85.9, -864.7], [97, -864.7], 3, [0, 5.3], { reserved: [0, 1, 2] }), row([97, -864.7], [130.6, -864.7], 12, [0, 5.3]),
  row([47.4, -845.6], [74.4, -845.6], 8, [0, -5.3]), row([74.4, -845.6], [78.1, -845.6], 1, [0, -5.3], { reserved: [0] }), row([91.3, -845.6], [94.8, -845.6], 1, [0, -5.3], { reserved: [0] }), row([94.8, -845.6], [114.4, -845.6], 7, [0, -5.3]),
  row([124.4, -845.6], [158.9, -845.6], 12, [0, -5.1]), row([130.64, -840.5], [158.74, -840.5], 10, [0, 5.1]), ...level(-823.2, 128.75, 158.75, 12), row([128.7, -805.9], [161.2, -805.9], 13, [0, -5.1]),
];

// ---- Entrances ----
export interface Door { b: string; /** Middle of the doorway and the way out. */ at: Vec2; out: Vec2; width: number; /** Threshold above sea level. */ y: number; /** Slab in the lawn. */ slab?: true; /** How far the level ground reaches, 2 m if not given. */ landing?: number; kind: "glass" | "plain" }
const S = OPTOMETRY, B = BRIGHT_STARTS, low = VALLEY + 0.26, mid = VALLEY + 3.92;
export const UPPER = 13.65;
export const DOORS: Door[] = [
  // The school: towards Columbia Street, the west entrance, the one at the head of the stairs, north, the terrace in the north-east, and both at the loop
  { b: S, at: [118.89, WING.hall[3]], out: [0, 1], width: 2.3, y: low, kind: "glass" }, { b: S, at: [WING.limb[0], -513.51], out: [-1, 0], width: 2.24, y: mid, kind: "glass", landing: 1.6 }, { b: S, at: [BLOCK.over[0], -522.47], out: [-1, 0], width: 2.2, y: UPPER, kind: "glass" },
  { b: S, at: [110.92, NORTH_BLOCK.porch[3]], out: [0, -1], width: 1.94, y: mid, kind: "glass", landing: 4 }, { b: S, at: [154.02, NORTH_BLOCK.link[1]], out: [0, -1], width: 1.9, y: mid, kind: "plain", landing: 3.6 }, { b: S, at: [WING.hall[2], -513.84], out: [1, 0], width: 2.24, y: low, kind: "glass" }, { b: S, at: [168.93, -522.11], out: [0, 1], width: 4.4, y: low, kind: "glass", landing: 4 },
  // Bright Starts: the entrance, the doors north and south, and those to the yards
  { b: B, at: [232.84, -622.88], out: [0, 1], width: 2.14, y: VALLEY + BRIGHT_FLOOR, kind: "glass", landing: 5 }, { b: B, at: [203.9, -630.46], out: [0, 1], width: 1.1, y: VALLEY + BRIGHT_FLOOR, kind: "plain", landing: 2.6 }, { b: B, at: [233.49, -653.29], out: [0, -1], width: 2.1, y: VALLEY + BRIGHT_FLOOR, kind: "plain" }, { b: B, at: [241.52, -642.35], out: [0, -1], width: 1.24, y: VALLEY + BRIGHT_FLOOR, kind: "plain", slab: true }, { b: B, at: [264.62, -619.66], out: [0, 1], width: 1.26, y: VALLEY + BRIGHT_FLOOR, kind: "plain", slab: true },
  ...[-647.13, -639.47].map((z): Door => ({ b: B, at: [195.83, z], out: [-1, 0], width: 1.28, y: VALLEY + BRIGHT_FLOOR, kind: "plain" })), { b: B, at: [273.13, -635.73], out: [1, 0], width: 1.3, y: VALLEY + BRIGHT_FLOOR, kind: "plain" }, { b: B, at: [268.01, -623.4], out: [1, 0], width: 1.2, y: VALLEY + BRIGHT_FLOOR, kind: "plain" },
  // innoTECH: the porch, the west end, and the lower floor beside the bays in the east
  { b: INNOTECH, at: [INNO_X, INNO.core[1]], out: [0, -1], width: 3.2, y: INNO_DATUM, kind: "glass", landing: 5 }, { b: INNOTECH, at: [INNO.core[0], -825.2], out: [-1, 0], width: 2.2, y: INNO_DATUM, kind: "glass" }, { b: INNOTECH, at: [INNO.core[2], -815.2], out: [1, 0], width: 2, y: 11.95, kind: "plain" },
];
export const doorPoint = ({ at: [u, v], out: [p, q] }: Door, out = 0, along = 0): Vec2 => [u + p * out - q * along, v + q * out + p * along];
const doorRing = (d: Door, reach: number, half = d.width / 2 + 0.4): Vec2[] => [doorPoint(d, -0.15, -half), doorPoint(d, reach, -half), doorPoint(d, reach, half), doorPoint(d, -0.15, half)];

// ---- Stairs ----
/** Paving up to the landing of the stair at the corner, with a square end that runs 5 cm in under it. */
const HEAD_PAVING: Vec2[] = [[-0.5, -1.2], [-1.6, -1.2], [-1.6, 1.2], [-0.5, 1.2]].map(([s, w]): Vec2 => [43.3 - 0.786 * s - 0.618 * w, -481.8 + 0.618 * s - 0.786 * w]);
/** Middle of each flight along the wing, and the level below the flight with this number. */
export const WING_STEPS = [72.1, 76.1, 80, 84, 88, 92, 95.95], wingLevel = (i: number) => mid + (UPPER - mid) * i / WING_STEPS.length;
/** From the corner of Columbia Street up to the walk, and in seven short flights along the wing to the upper door. */
export const a22Flights: FlightSpec[] = [
  { x: 43.3, z: -481.8, dx: -0.786, dz: 0.618, width: 2.6, landing: 0.55, top: 9.01, foot: 8.05, run: 1.8 },
...WING_STEPS.map((x, i): FlightSpec => ({ x: x + 0.4, z: -521.32, dx: -1, dz: 0, width: 3.11, landing: 0.45, top: wingLevel(i + 1), foot: wingLevel(i), run: 0.8, risers: 3 })),
];
/** Walls that part the walk from lower ground: beside the stairs, and in the west down to the lawn on Columbia Street. */
export const STAIR_WALL: Vec2[] = [[71.4, -519.6], [103.61, -519.6], [103.61, -516.57]];
export const WEST_WALL: Vec2[] = [[71.25, -490.2], [59.4, -477.4]];
/** The upper walk ends at this wall above the sunken court. */
export const COURT_WALL: Vec2[] = [[103.61, -517.46], [108.78, -517.46]];
/** Sunken strip between the stairs and the wing, at the level of the west entrance. */
export const STRIP_YARD: Vec2[] = [[71.4, -518.2], [102.6, -518.2], [102.6, -516.57], [71.4, -516.57]];
export const WALLS: [Vec2, Vec2][] = [STAIR_WALL, WEST_WALL, COURT_WALL].flatMap(line => line.slice(1).map((b, i): [Vec2, Vec2] => [line[i], b]));

// ---- Courts ----
/** Fenced yards of Bright Starts with a green surface, and the track for tricycles in each. */
export const YARDS: Vec2[][] = [rect(176.64, -656.18, 195.83, -643.31), rect(176.64, -643.31, 195.83, -630.37), rect(273.13, -642.91, 289, -630.64), [[268.01, -628.25], [273.13, -628.25], [273.13, -630.64], [289, -630.64], [289, -618.43], [268.01, -618.43]]];
export const YARD_GREEN = 0x6f9a6d, TRACK = 0xc9b49a;
const oval = ([a, b, c, d]: readonly [number, number, number, number], by: number): Vec2[] => eased(rect(a + by, b + by, c - by, d - by), 3.2 - by * 0.7);
export const TRACKS: { ring: Vec2[]; lawn: Vec2[] }[] = ([[181.4, -654.2, 189.4, -644.9], [182.4, -642.2, 190.2, -631.4], [278.3, -641.7, 287.8, -632], [275.4, -629.2, 287.8, -619.8]] as const).map(r => ({ ring: oval(r, 0), lawn: oval(r, 1.5) }));
const loopWalk: Turn[] = [[166, -481.4, 0], [202, -481.4, 0], [206.4, -481.2, 2.5], [208.8, -476, 3], [208.8, -469.2, 0], [205.4, -469.2, 0], [205.4, -475, 2.5], [202.6, -478.3, 2], [166, -478.3, 0]];
/** Fence round the hut beside the light rail, clear of the trail. */
export const STATION_YARD: Vec2[] = [[309, -525.2], [315.4, -523.8], [312, -494.4], [306.4, -495.4]];
/** Boxes for electricity: middle, half width, half depth, height. */
export const BOXES: [x: number, z: number, w: number, d: number, h: number][] = [[68.4, -763, 0.9, 0.8, 1.2], [200, -769.5, 0.65, 0.65, 1.5], [271.75, -474.7, 0.7, 0.45, 1.5], [294.6, -468.25, 0.32, 0.3, 1.5], [294.6, -467.35, 0.42, 0.38, 1.7]];
/** Steel hatches on a low rim of concrete, and flat concrete covers in the lawn (Street View, 2025-05): middle, half width, half depth and height. */
export const HATCHES: [x: number, z: number, w: number, d: number, h: number][] = [[274.55, -473.15, 1.5, 1.6, 0.12], [280.15, -473.05, 1.45, 1.6, 0.12], [61.5, -789.95, 1.45, 1.35, 0.18], [277.65, -473.95, 0.35, 0.5, 0.04], [292.3, -468.3, 0.6, 0.6, 0.04], [56.4, -785.6, 0.8, 0.5, 0.04]];
/** Boards with the map of the trail on a wooden post, and which way each one spans. */
export const TRAIL_SIGNS: [at: Vec2, across: Vec2][] = [[[200.2, -774.4], [0, 1]], [[296.7, -470.5], [1, 0]]];
/** The Laurel Trail has one unbroken line here, from Columbia Street past the pond and beside the railway. */
export const onA22Trail = (e: number, n: number): boolean => { const [x, z] = toSite(e, n); return x > 44 && x < 345 && z > -800 && z < -461; };
/** Raised kerbs of the forecourt, round planting. */
export const PLANTERS: [x: number, z: number, r: number][] = [[182.86, -518.3, 2.2], [186.05, -518.34, 1.3], [152.6, -515.4, 1.1]];
export const COURTS: Court[] = [
  // Along the brick block and the Eye Institute, round the west side of the loop
  { ring: [[141.64, -517.46], [149.4, -517.46], [149.4, -520.43], [165.13, -520.43], [165.13, -522.11], [172.74, -522.11], [172.74, -520.43], [187.66, -520.43], [190.6, -523.6], [198.7, -523.6], [199.6, -521.4], [202.2, -512.2], ...LOOP_RING.slice(1, 20), ...eased(loopWalk, 0, true).slice(1), ...LOOP_RING.slice(3, 17).reverse().map(([x, z]): Vec2 => { const l = Math.hypot(x - 166, z + 496.8); return [166 + (x - 166) / l * 18.5, -496.8 + (z + 496.8) / l * 18.5]; }).filter(([, z]) => z > -506), [147.2, -511.2], [141.64, -511.2]] },
  // The walk over the island
  { ring: rect(PAD[0], -505.7, PAD[1], -488.1) },
  // The terrace in the north-east, and the paving before the north entrance
  { ring: rect(151, -573.41, 158.71, -569.19) }, { ring: [[106.6, -601.9], [107.3, -592.77], [107.3, -590.36], [113.88, -590.36], [113.88, -592.77], [114.6, -601.9]] },
  // Landings along the stairs to the upper door, and the paving at their foot
  { ring: rect(69.9, -522.88, 71.75, -519.76) }, { ring: HEAD_PAVING }, ...WING_STEPS.slice(1).map((x, i) => ({ ring: rect(WING_STEPS[i] + 0.8, -522.88, x - 0.35, -519.76) })),
  { ring: rect(66.87 - 4, -516.4, 66.87, -510.7) }, { ring: [[96.75, -522.88], ...curve([101.4, -522.88], [104.1, -522.88], [104.16, -525.7], 8), [105.4, -525.7], [105.4, -524], [108.78, -524], [108.78, -517.46], [103.75, -517.46], [103.75, -519.76], [96.75, -519.76]] },
  // The corner of Columbia Street and Hagey Boulevard
  { ring: eased([[26.3, -484.6, 0], [26.35, -480, 0], ...curve([26.35, -480], [27, -470.8], [36, -467.2]).map(([x, z]): Turn => [x, z, 0]), [46, -467.42, 0], [46, -470.95, 0], [43.6, -473.4, 1], [42.35, -480.05, 0], [41.2, -481.55, 0], [36.5, -481.6, 1.5], [32.2, -484.4, 0]], 1) },
  // Its west side up to the kerb, beside the paving of A21
  { ring: [[-4.3, -487], [0.05, -487], [0, -475.8], ...curve([0, -475.8], [-0.8, -470], [-6.9, -468.1]), [-7.6, -470], [-6, -471.8], [-4.3, -473.4]] },
  // Bus stops: before the shelter on Hagey Boulevard, across the verge, and on Columbia Street
  { ring: rect(26, -500.7, 33.4, -490.7) }, { ring: rect(175.6, -468.8, 185.1, -465.8) }, { ring: rect(45.6, -470.2, 52.2, -467.2) }, { ring: rect(60, -470.2, 67, -467.2) },
  // Before Bright Starts, with the racks, at its north doors, and the yard for the bins
  { ring: [[227.5, -622.88], [234.91, -622.88], [234.91, -619.66], [241, -619.66], [241, -616.4], [221.6, -616.4], [222.4, -619.2], [226.96, -619.66], [227.5, -619.66]] }, { ring: rect(214.4, -619.9, 219.4, -616.4) }, { ring: rect(238.6, -659.8, 264, -654.9) }, { ring: rect(232.3, -659.8, 234.7, -653.29) },
  ...YARDS.map((ring, i): Court => ({ ring, color: YARD_GREEN, lawns: [TRACKS[i].ring] })), ...TRACKS.map(({ ring, lawn }): Court => ({ ring, color: TRACK, lawns: [lawn] })), ...TRACKS.map(({ lawn }): Court => ({ ring: lawn, color: YARD_GREEN })),
  // Rounded corner between the trail from the pond and the one beside the railway
  { ring: [[327.6, -778.69], ...curve([331, -778.68], [337.95, -778.68], [338.45, -782.4], 8), [339.9, -782.4], [339.26, -777.3], ...[...TRAIL_BEND].reverse()], color: 0x5d666c },
  // Pad of the side door of Bright Starts, where the walk to the entrance begins
  { ring: rect(202.8, -630.5, 204.4, -628.25) },
  // innoTECH: the walk along the front and under the porch, the west door, and the slabs beside the bays in the east
  { ring: [[40, -845.3], [45, -845.5], [125.2, -845.5], [125.2, -842.8], [122.04, -842.8], [122.04, -838.45], [47.34, -838.45], [45, -843.3], [40, -843.3]] }, { ring: rect(INNO_FRONT[3][1], -851.35, INNO_FRONT[2][0], -845.4) }, { ring: rect(43, -827.4, 47.34, -823) }, { ring: rect(122.04, -828.6, 128.7, -805.7) }, { ring: [[125.1, -845.5], [159.2, -845.5], [163.9, -845.5], [164.32, -843.7], [125.1, -843.7]] },
  // Splayed paving before the door on Columbia Street
  { ring: [[107.9, WING.hall[3]], [106.9, -485.6], [117.3, -486.4], [121, -485.2], [120.9, WING.hall[3]]] },
  // Fenced gravel round the hut beside the light rail
  { ring: STATION_YARD, color: 0x9b958a },
];
for (const door of DOORS) if (door.slab) COURTS.push({ ring: doorRing(door, 3.1) });
/** Middle of the lane from the drive down to Columbia Street, and the place of its kerb: -1 for the west side, 1 for the east. */
const LANE = way(12, [188, -608.4], [189, -594], [192.6, -565], [200.4, -531], [204.8, -511.7], [213.4, -474], [214.2, -467.17], [215.58, -460.13], [219.67, -447.47]), LANE_WIDTH = 7, LANE_LINE = LANE.map(p => toSite(...p));
const kerb = (z: number, side: -1 | 1): number => { const i = LANE_LINE.findIndex(([, v], k) => k > 0 && v >= z), [a, b] = LANE_LINE[i - 1], [c, d] = LANE_LINE[i], l = Math.hypot(c - a, d - b); return a + (c - a) * (z - b) / (d - b) + side * (LANE_WIDTH / 2 - 0.015) * l / (d - b); };
/** Kerbed island in the east arm of the roundabout. */
const ISLAND = eased([[36.4, -781.7, 0.7], [41.9, -780, 0.3], [41.9, -779.4, 0.3], [36.4, -779, 0.7]], 0.4);
/** Curves of the kerb where two drives meet, as the corner and the end of the curve along each kerb. */
const mouth = (corner: Vec2, a: Vec2, b: Vec2, steps = 7): Court => { const p = (t: number): Vec2 => { const w = 1 - t; return [w * w * a[0] + 2 * w * t * corner[0] + t * t * b[0], w * w * a[1] + 2 * w * t * corner[1] + t * t * b[1]]; }, by: Vec2 = [Math.sign(corner[0] - (a[0] + b[0]) / 2) * 0.3, Math.sign(corner[1] - (a[1] + b[1]) / 2) * 0.3]; return { ring: [...Array.from({ length: steps + 1 }, (_, i) => p(i / steps)), [b[0] + (b[0] === corner[0] ? by[0] : 0), b[1] + (b[1] === corner[1] ? by[1] : 0)], [corner[0] + by[0], corner[1] + by[1]], [a[0] + (a[0] === corner[0] ? by[0] : 0), a[1] + (a[1] === corner[1] ? by[1] : 0)]], road: true }; };
/** The same where the corner is deeper than the kerbs: both ends, the corner between them, and a point on the paving behind. */
const flare = (a: Vec2, corner: Vec2, b: Vec2, deep: Vec2): Court => ({ ring: [...curve(a, corner, b, 6), deep], road: true });
COURTS.push(
  // The drive to the school at Hagey Boulevard, the side road to Lot X, and the drive to Columbia Street
  mouth([26.98, -613.05], [26.98, -620.6], [37, -613.05], 10), mouth([27, -605.25], [37, -605.25], [27.06, -598], 10), { ring: [...mouth([27, -605.25], [37, -605.25], [27.06, -598], 10).ring.slice(0, 11), [29.2, -597.2], [31.4, -600.6], [37, -603.2]] }, mouth([83.3, -613.1], [76, -613.1], [83.3, -620]), mouth([91.2, -613.1], [91.2, -620], [98, -613.1]), mouth([kerb(-604.7, -1), -604.7], [177, -605.3], [kerb(-597, -1), -597]), mouth([kerb(-604.25, 1), -604.25], [kerb(-597, 1), -597], [198.6, -604.1]),
  // The drives to the lots at the loop, and that of innoTECH
  mouth([kerb(-549.4, 1), -549.4], [kerb(-556, 1), -556], [207, -549.4]), mouth([kerb(-540.6, 1), -540.6], [209, -540.6], [kerb(-534, 1), -534]), mouth([kerb(-507.9, 1), -507.9], [kerb(-514, 1), -514], [215, -507.9]), mouth([kerb(-499.6, 1), -499.6], [217, -499.6], [kerb(-493.6, 1), -493.6]),
  mouth([28.22, -859.6], [28.38, -867], [30.3, -859.6], 8), mouth([27.58, -851.4], [30.3, -851.4], [27, -844], 8), mouth([5.3, -859.5], [3.2, -859.4], [5.6, -865]), mouth([5.8, -851.8], [6.7, -845.5], [3.2, -852.1]),
  // Where the drives of A21 meet its west side, and the lane to the school the kerb of Columbia Street
  mouth([0.1, -541.6], [0.9, -545.6], [-2, -541.45]), mouth([0.15, -536.85], [-0.9, -537], [0.75, -533.4]), mouth([3.1, -611.9], [3.7, -615], [2.4, -611.8]), mouth([3.05, -604], [0.9, -604.1], [3.6, -599.6]),
  // Corner of the walk at innoTECH with the island beside the last bay
  { ring: [[159.2, -845.4], [161, -845.4], ...curve([161, -845.5], [159.35, -845.55], [159.2, -847.3], 6)] },
  // The walk round the loop turns into the drive with a round corner
  flare([204.4, -481.45], [kerb(-481.45, -1), -481.45], [kerb(-477.6, -1), -477.6], [210, -482.2]),
  flare([206.5, -464.6], [kerb(-466.4, -1), -466.4], [kerb(-467.6, -1), -467.6], [211.6, -464.4]), flare([221.4, -464.3], [kerb(-466, 1), -466], [kerb(-467.4, 1), -467.4], [217.2, -464.2]),
  // The opening in the median of Hagey Boulevard, between its round ends
  { road: true, street: true, ring: [[11, -617.7], ...nose(15.05, -617.7, 2.8, 180, 0), [18.6, -617.7], [18.6, -600.3], ...nose(15.05, -600.3, 2.92, 0, -180), [11, -600.3]] },
  // Before Columbia Street the median ends in a curve, and the kerb goes round to it on both sides
  { road: true, street: true, ring: [[11, -480], ...nose(14.31, -480, 2.95, 180, 0), [17.6, -480], [18.3, -467], [10, -467]] }, { road: true, street: true, ring: [[26, -480], ...curve([26.35, -480], [27, -470.8], [36, -467.2]), [26, -467.1]] }, { road: true, street: true, ring: [[0.4, -475.8], ...curve([0, -475.8], [-0.8, -470], [-6.9, -468.1]), [0.4, -468.1]] },
  // Concrete end of the median beside the railway
  { ring: [[294.5, -454.2], [306.5, -453.86], ...round(306.5, -452.36, 1.5, -90, 90), [294.5, -451.12]] },
  // The street widens round a kerbed island before the roundabout
  { road: true, street: true, ring: [[42.55, -784.68], [40, -785.6], [36, -787.8], [32, -791.6], [29.2, -795.2], [26.6, -799.4], [24.7, -803.8], [22.5, -798], [26, -790], [29, -785], [29, -774], [26, -768], [22.5, -760], [24.5, -756.6], [27, -760.5], [29.8, -764.6], [32.4, -767.8], [36, -770.9], [40, -773.2], [42.1, -774.02], [42.55, -774.13]], lawns: [ISLAND] }, { ring: ISLAND },
  // Short ramps for bicycles between the street and the walks on both sides of it
  { ring: [[0.56, -749.04], [2.94, -748.76], [7.48, -742.6], [7.38, -739.8], ...curve([4.7, -742.45], [2.42, -744.7], [2.25, -741.4], 6), [1.2, -741.4], [1.2, -746.5]] }, { ring: [[24.35, -738.6], [24.25, -741.3], [29.6, -746.3], [29.6, -743.5]] }, { ring: [[7.85, -824.2], [8, -821.3], [2.6, -815.7], [2.6, -819]] }, { ring: [[24.92, -816.4], [24.8, -813.9], [30.4, -811.5], [30.4, -814.4]] },
  { ring: [[52.4, -774], [54.5, -774], [52.6, -771.2], [50.5, -771.2]] }, { ring: [[51.4, -786.4], [54.2, -786.4], [56.4, -784], [53.6, -784]] },
);

/** Round beds of soil with a small tree in each, between the wing and Columbia Street, as the satellite picture shows them: middle and radius. */
export const ROUND_BEDS: [x: number, z: number, r: number][] = [[51.1, -485.8, 1.9], [65.8, -479.2, 1.9], [67.9, -487.4, 1.7], [79.5, -484, 2.5], [95, -478.8, 2.4], [103.4, -484, 1.8], [109.6, -479.6, 1.9], [117.8, -482.3, 1.8], [125.5, -477.8, 2.5], [127.5, -484.1, 1.9], [140, -482, 2.2]];
export const A22_BEDS: Vec2[][] = ROUND_BEDS.map(([x, z, r]) => round(x, z, r, 0, 330));
const paving = COURTS.map(({ ring, lawns, road }) => { const has = ringTest(ring); return { road, on: (x: number, z: number) => has(x, z) && !lawns?.some(l => inside(x, z, l)) }; });
export const onCourt = (x: number, z: number): boolean => paving.some(c => c.on(x, z));
/** Bicycle racks: [place, way they face, loops]. Each stands on level ground. */
export const RACKS: [Vec2, Vec2, number][] = [[[216.9, -618.2], [0, 1], 5], [[189.95, -519], [1, 0], 5], [[106.2, -600.5], [0, 1], 4]];
export const rackRing = ([[x, z], [u, v], n]: (typeof RACKS)[number], by = 0): Vec2[] => { const w = n * 0.4 + by, d = 0.93 + by; return ([[-w, -d], [w, -d], [w, d], [-w, d]] as Vec2[]).map(([p, q]): Vec2 => [x - v * p + u * q, z + u * p + v * q]); };

// ---- Routes ----
type Options = { width?: number; surface?: PathSurface; court?: true; name?: string };
const asphalt = { surface: "asphalt" as const }, court = { court: true } as const, street = (width: number) => ({ width, name: HAGEY }), COLUMBIA_STREET = "Columbia Street West", TRAIL = "Laurel Trail (Trans-Canada Trail)";
const line = (points: Vec2[]) => points.map(([x, z]) => site(x, z)), door = (i: number, out = 1): Vec2 => site(...doorPoint(DOORS[i], out));
const ROUTES: [PathKind, Vec2[], Options?][] = [
  ["road", line(SOUTHBOUND.gate), street(WIDTHS.narrow)], ["road", line(SOUTHBOUND.widening), street(WIDTHS.widening)], ["road", line(SOUTHBOUND.middle), street(WIDTHS.middleSouth)], ["road", line(SOUTHBOUND.south), street(WIDTHS.southbound)],
  ["road", line(NORTHBOUND.south), street(WIDTHS.northbound)], ["road", line(NORTHBOUND.middle), street(WIDTHS.middleNorth)], ["road", line(NORTHBOUND.widening), street(WIDTHS.widening)], ["road", line(NORTHBOUND.gate), street(WIDTHS.narrow)],
  ["road", line(UPPER_NORTH.gate), street(WIDTHS.narrow)], ["road", line(UPPER_NORTH.widening), street(WIDTHS.widening)], ["road", line(UPPER_NORTH.road), street(WIDTHS.upperNorth)], ["road", line(UPPER_SOUTH.road), street(WIDTHS.upperSouth)], ["road", line(UPPER_SOUTH.widening), street(WIDTHS.widening)], ["road", line(UPPER_SOUTH.gate), street(WIDTHS.narrow)],
  ["road", line([[42, -779.4], [64, -778.9], [155.3, -778.9]]), { width: WIDTHS.tompa, name: "Frank Tompa Drive" }],
  // Its lanes round the island before the roundabout, and the zebra behind it
  ["road", line([[30.53, -771.51], [35.5, -774.9], [42.6, -776.9]]), { width: WIDTHS.arm, name: "Frank Tompa Drive" }], ["road", line([[42.6, -782.4], [36.5, -784.5], [29.43, -787.48]]), { width: WIDTHS.arm, name: "Frank Tompa Drive" }],
  ["footway", line([[44.36, -770.11], [44.3, -774.25]]), { width: 3 }], ["crossing", line([[44.3, -774.25], [44.1, -784.3]]), { width: 3 }], ["footway", line([[44.1, -784.3], [44.01, -787.18]]), { width: 3 }],
  // Columbia Street up to the railway, with the crossing of the trail
  ["arterial", line(WESTBOUND.road), { width: WIDTHS.westbound, name: COLUMBIA_STREET }], ["arterial", line(WESTBOUND.narrowing), { width: WIDTHS.narrowing, name: COLUMBIA_STREET }], ["arterial", line(WESTBOUND.turning), { width: WIDTHS.turning, name: COLUMBIA_STREET }], ["arterial", line(EASTBOUND), { width: WIDTHS.eastbound, name: COLUMBIA_STREET }],
  ["crossing", line([[298.47, -451.05], [298.35, -446.75], [298.26, -442.7]])],
  // Drives
  ["service", line([[22.4, -609.15], [34, -609.15], [87.25, -609.15], [173.6, -609.15], [178, -609.15], [188, -608.4], [198.2, -608.05]]), { width: 7.9 }], ["service", line([[87.25, -609.15], [87.25, -634.7]]), { width: 7.9 }],
  ["service", LANE, { width: LANE_WIDTH }],
  ["service", line([[197.2, -545], [212.2, -545]]), { width: 8.8 }], ["service", line([[206.7, -503.75], [220.2, -503.75]]), { width: 8.3 }], ["service", line([[146.7, -707.3], [146.89, -779.3]]), { width: 8.2 }], ["service", line([[23.4, -855.5], [38.2, -855.5]]), { width: 8.2 }],
  // Both sides of Hagey Boulevard. The walks round the roundabout are of concrete, and the trails that lead there of asphalt.
  ["footway", line([[30.24, -481.67], [29.8, -490.78], [29.68, -506]]), { width: 2.6 }], ["cycleway", line([[29.68, -506], [29.95, -527.12], [30.19, -548.59], [30.55, -600.13]])],
  ["cycleway", line([[31, -616.09], [31.01, -619.6], [30.81, -632.27], [30.32, -740.15], [30.3, -745.37], [30.44, -747.4]])], ["footway", line([[30.44, -747.4], [30.7, -750.94]]), { width: 2.6 }],
  ["footway", way(5, [30.7, -750.94, 0], [31.26, -758.92], [32.17, -762.19], [34.24, -765.39], [38.49, -768.27], [44.36, -770.11, 0]), { width: 2.6 }], ["footway", line([[44.36, -770.11], [46.8, -770.1]]), { width: 2.8 }],
  ["footway", way(5, [44.01, -787.18, 0], [39.67, -789.71], [34.27, -793.58], [32.07, -796.25], [31.25, -799.13], [30.89, -805.27, 0], [31.15, -809.2, 0]), { width: 2.4 }], ["cycleway", line([[31.15, -809.2], [31.39, -812.81], [31.42, -815.5], [31.84, -854.08], [32.55, -917.19], [32.72, -931.87], [33.15, -970.63], [33.46, -993.94], [32.86, -1011.99], [32.65, -1026.25], [33.04, -1039.91], [33.54, -1054.74]])],
  ["footway", line([[2.06, -751.44], [1.75, -748.9]]), { ...asphalt, width: 2.4 }], ["sidewalk", way(8, [1.75, -748.9, 0], [1.2, -741], [0.9, -720], [0.85, -700], [0.7, -645], [0.45, -614.8], [-0.5, -600], [-1.6, -578.7], [-1.72, -576.49, 0], [-2.34, -566.81, 0], [-2.9, -556.4], [-3.25, -545], [-3.7, -512], [-4.06, -482.15]), { width: 1.9 }], ["footway", way(4, [30.32, -740.15], [33.4, -736.9], [49.2, -721.2]), { ...asphalt, width: 2.2 }], ["footway", way(4, [31.01, -619.6], [35.6, -619.6], [41, -624.4], [52.6, -634.8], [60.6, -642.6]), { ...asphalt, width: 2.7 }],
  ["footway", way(6, [30.19, -548.59], [37, -551.9], [46.5, -555.4], [54, -556.3], [63, -556], [76, -556.4], [90, -556.7], [102.3, -556.8]), { ...asphalt, width: 2.2 }],
  // The school: along its drive, down the west side to the upper door, and from the corner of Columbia Street to the west entrance and the stairs
  ["sidewalk", way(5, [30.5, -600.14], [35.6, -603.72], [87.2, -603.72], [165, -603.72], [175, -603.3], [181, -601.4], [187, -599.4]), { width: 3 }],
  ["footway", way(8, [81.8, -603.6], [83, -597], [84.6, -588], [88.6, -580.5], [95.2, -570.8], [98.6, -564], [102.3, -556.8, 0], [104.6, -546], [105.2, -530], [105.4, -522.6]), { width: 2.4 }], ["footway", [site(105.4, -522.6), door(2)], court],
  ["footway", line([[37.9, -468.8], [40.6, -478.4], [41.9, -480.7]]), court], ["footway", line([[37.9, -468.8], [46, -469.9]]), court], ["sidewalk", line([[46, -469.9], [53, -470.25], [85, -470.05], [106, -469.5], [130, -469.05], [160, -468.9], [185, -468.75], [215, -468.4], [240, -467.65], [267, -466.7], [290, -465.8], [299.24, -465.34]]), { width: 1.8 }], ["footway", way(5, [44.09, -482.42], [45.3, -483.37], [47.2, -487.3], [50.4, -490.9], [59.6, -491.3], [64.4, -497.4], [64.6, -513.51, 0], [64.6, -518.6], [66.4, -521.32], [71.6, -521.32]), { width: 2.4 }], ["footway", [site(64.6, -513.51), door(1)], court],
  ["footway", line([[71.6, -521.32], [96.9, -521.32], [99.5, -521.32], [105.4, -522.6]]), court],
  ["footway", [site(110.9, -603.6), door(3)], court],
  // Round the loop, over its island, and past the Eye Institute
  ["footway", line([[195.3, -505.5], [195.3, -488.3]]), court], ["footway", line([[195.3, -520.4], [195.3, -512.4]]), court], ["footway", [site(195.3, -513.6), site(168.93, -513.6), door(6)], court], ["footway", [site(168.93, -513.6), site(146, -513.6), door(5)], court],
  ["footway", line([[146, -513.6], [150.4, -508.6], [149.3, -500], [149.4, -493], [152.4, -487.4], [160, -481.4], [168, -479.8], [195.3, -479.8], [203.6, -479.4], [207, -475], [207, -469.4]]), court], ["footway", line([[195.3, -481.2], [195.3, -479.8]]), court], ["footway", line([[207, -469.4], [207, -468.46]]), { width: 3.4 }],
  ["footway", way(8, [173.6, -603.2], [177.4, -590], [186, -567], [190.6, -557.5, 0], [190.4, -535], [193, -523.4]), { width: 2.2 }], ["footway", line([[193, -523.4], [195.3, -520.4]]), court],
  ["footway", way(3, [202.6, -527.6], [209.4, -523.6], [220, -515.6], [231.4, -510.4]), { width: 2 }], ["footway", way(3, [209.4, -523.6], [214.8, -530.6], [223, -540.6]), { width: 2 }],
  // Bright Starts
  ["footway", way(5, [173.6, -613.1], [173.6, -617.6], [173.1, -626], [172.5, -637], [172.5, -648.3], [173.2, -656.7], [175.6, -661.4], [178.9, -666.6]), { width: 3 }], ["crossing", line([[173.6, -613.1], [173.6, -605.1]]), { width: 3 }], ["sidewalk", way(4, [173.5, -615.5], [214, -615.4], [264.62, -615.4], [290.4, -615.4, 2.6], [290.4, -640.6], [293.6, -643], [300.4, -641.2], [308, -642.8], [322.18, -642.7]), { width: 2.4 }],
  ["footway", line([[203.9, -629.35], [206.2, -629.35], [222.6, -619.9], [225.2, -618.2]]), { width: 2.2 }], ["footway", [site(225.2, -618.2), site(232.84, -618.2), door(7)], court], ["footway", line([[232.84, -618.2], [232.84, -615.4]]), court], ["footway", [site(203.9, -629.4), door(8, 0.6)], { width: 2.2 }],
  ["footway", [door(9), site(233.49, -659.8)], court], ["footway", way(1.5, [237.9, -659.8], [237.9, -651.2], [239.2, -647.6], [239.7, -644.1]), { width: 1.8 }], ["footway", line([[239.7, -644.1], [241.52, -644.1], [288, -644.1], [293, -642.8]]), { width: 1.9 }], ["footway", [door(10), site(241.52, -644.1)], court], ["footway", [door(11), site(264.62, -616.3)], court],
  // The trail from the turning circle to the light rail
  ["cycleway", [...way(5, [46.8, -770.1], [146.94, -769.7], [178, -769.6], [187, -769], [193, -771.4], [200, -776.4], [207, -777.4], [322, -777.3]), ...TRAIL_BEND.map(p => site(...p))], { name: TRAIL }],
  ["sidewalk", way(2, [44.01, -787.18], [150, -787.1], [164.4, -787.7]), { width: 2 }],
  // innoTECH: from Hagey Boulevard along the front, to the door and round the corner to the west entrance
  ["footway", line([[31.8, -844.3], [40.2, -844.3]]), { width: 2 }], ["footway", line([[40.2, -844.3], [INNO_X, -844.3], [123.6, -844.1]]), court], ["footway", [site(INNO_X, -844.3), door(16)], court], ["footway", way(3, [41.2, -844.3], [41.8, -839.6], [43.4, -834], [43.6, -826.6], [44.4, -825.2]), { width: 1.8 }], ["footway", [site(44.4, -825.2), door(17)], court], ["footway", [site(128.6, -815.2), door(18)], court],
  // Out to the dam between the two ponds
  ["footway", way(4, [259.6, -777.38], [259.9, -785], [259.7, -794], [258.4, -806]), { width: 3.4, surface: "gravel" }],
];
/** Mapped paths that are drawn anew, by both ends. */
const REPLACED: [Vec2, Vec2][] = [
  // Walks and ramps for bicycles beside Hagey Boulevard
  [[30.24, -481.67], [30.55, -600.13]], [[31, -616.09], [30.7, -750.94]], [[30.7, -750.94], [44.36, -770.11]], [[44.01, -787.18], [33.54, -1054.74]], [[1.86, -747.99], [10.4, -738]], [[1.86, -747.99], [10.48, -737.53]], [[20.88, -735], [30.3, -745.37]], [[31.39, -812.81], [21.62, -816.75]], [[11.29, -826.25], [2.43, -815.78]],
  // Hagey Boulevard and Frank Tompa Drive
  [[6.62, -767.07], [8.88, -607.82]], [[23.62, -462.38], [25.77, -765.93]], [[8.88, -607.82], [4.3, -462.19]], [[25.4, -791.73], [37.65, -1077.54]], [[-2.49, -1079.22], [8.25, -791.54]], [[55.16, -778.04], [183.73, -779.84]], [[30.53, -771.51], [55.16, -778.04]], [[55.16, -778.04], [29.43, -787.48]], [[44.33, -773.44], [43.96, -785.08]], [[44.36, -770.11], [44.33, -773.44]], [[43.96, -785.08], [44.01, -787.18]], [[2.06, -751.44], [-4.06, -482.15]], [[44.36, -770.11], [198.99, -776]], [[44.01, -787.18], [168.58, -786.21]],
  // Columbia Street
  [[66.53, -468.49], [66.7, -467.52]], [[52.14, -468.56], [52.11, -467.67]],
  [[133.85, -460.98], [29.6, -462.2]], [[298.63, -457.52], [133.85, -460.98]], [[28.86, -448.57], [298.35, -446.52]], [[298.47, -450.98], [298.23, -441.86]],
  // Drives and aisles
  [[186.49, -607.46], [219.67, -447.47]], [[186.49, -607.46], [22.21, -608.07]], [[88.82, -645.71], [86.94, -608.63]], [[148.12, -682.13], [146.89, -779.3]], [[122.84, -678.74], [177.99, -685.72]], [[113.69, -716.54], [113.69, -716.54]], [[162.24, -750.55], [162.24, -750.55]], [[179.44, -679.45], [285.53, -680.92]], [[281.09, -716.86], [170.36, -717.11]], [[118, -698.74], [52.24, -699.72]],
  [[51.79, -663.22], [127.08, -661.39]], [[174.7, -699.23], [283.52, -697.25]], [[52.01, -681.22], [122.84, -678.74]], [[166.11, -734.6], [278.92, -734.51]], [[47.25, -854.14], [168.48, -779.62]], [[22.68, -853.82], [169.68, -854.66]], [[225.42, -563.05], [287.61, -561.88]], [[206.44, -503.34], [236.95, -503.27]], [[197.44, -544.81], [229.97, -544.11]], [[202.72, -521.63], [206.44, -503.34]], [[160.02, -552.92], [195.28, -554.12]], [[284.83, -604.82], [186.49, -607.46]],
  // Walks
  [[-0.97, -576.49], [0.72, -576.34]], [[29.8, -490.78], [27.73, -490.67]], [[184.99, -467.93], [185.02, -466.52]], [[176.22, -468.11], [176.27, -466.72]], [[31.03, -618.23], [64.07, -645.58]], [[183.32, -662.63], [175.73, -607.93]], [[86.94, -608.63], [100.57, -521.12]], [[322.18, -642.7], [238.16, -663.22]], [[30.19, -548.59], [101.02, -557.15]], [[150.91, -510.44], [213.96, -467.17]], [[201.45, -527.72], [235.81, -506.67]], [[206.56, -524.59], [229.97, -544.11]], [[293.5, -642.87], [174.95, -614.89]], [[52.47, -717.9], [30.32, -740.15]],
  [[40.52, -478.65], [34.25, -471.82]], [[43.85, -482.26], [40.52, -478.65]], [[71.25, -521.89], [43.85, -482.26]], [[100.57, -521.12], [71.25, -521.89]],
];
/** Points on both streets where others end, and their place on the new lines. */
const ENDS: [Vec2, Vec2][] = [[[-1.46, -566.81], [-2.34, -566.81]], [[-0.97, -576.49], [-1.72, -576.49]], [[298.63, -457.52], [312, -457.04]], [[298.35, -446.52], [312, -446.17]], [[298.23, -441.86], [298.26, -442.7]], [[298.77, -462.81], [298.77, -462.3]], [[38.36, -443.2], [38.36, -444.6]], [[8.88, -607.82], [7.7, -607.9]], [[5.14, -539.44], [6.1, -539.44]], [[7.49, -751.2], [7.72, -751.2]]];

export function withA22Access(world: WorldData): WorldData {
  const both = (p: Path, a: Vec2, b: Vec2) => { const u = toSite(...p.points[0]), v = toSite(...p.points[p.points.length - 1]); return near(u, a) && near(v, b) || near(u, b) && near(v, a); };
  const end = (q: Vec2): Vec2 => { const p = toSite(...q), to = ENDS.find(([old]) => near(p, old, 0.2)); return to ? site(...to[1]) : q; };
  const kept = world.paths.filter(p => !REPLACED.some(([a, b]) => both(p, a, b))).map((p): Path => ({ ...p, points: [end(p.points[0]), ...p.points.slice(1, -1), end(p.points[p.points.length - 1])] }));
  // One paving covers the corner of Columbia Street, also where the trail crosses it
  for (const p of kept) if (both(p, [30.24, -481.67], [38.15, -467.1]) || both(p, [31.78, -473.71], [28.16, -473.26])) p.court = true;
  // The trail passes the bike arch on the side of the street
  for (const p of kept) if (both(p, [30.24, -481.67], [38.15, -467.1])) p.points = p.points.flatMap((q): Vec2[] => near(toSite(...q), [30.24, -481.67], 0.2) ? [q, site(29.95, -478), site(30.1, -475.3)] : [q]);
  // The trail beside the railway runs on to the edge of the map, and the trail from the pond curves into it
  for (const p of kept) if (both(p, [339.12, -776.19], [298.77, -462.3]) || both(p, [339.12, -776.19], [298.77, -462.81])) p.points = [site(341.3, -797), site(339.26, -777.3), site(...TRAIL_BEND[TRAIL_BEND.length - 1]), ...p.points.filter(q => toSite(...q)[1] > -765)];
  // The sidewalk of Columbia Street is drawn anew up to the trail beside the railway
  for (const p of kept) if (p.kind === "sidewalk" && p.points.length > 10 && near(toSite(...p.points[0]), [37.9, -468.8], 0.2)) p.points = p.points.slice(p.points.findIndex(q => near(toSite(...q), [299.24, -465.34], 0.2)));
  // Paths join where they share a point, so rounded ends move onto the mapped points beside them
  const nodes = kept.flatMap(p => p.points).filter(([e, n]) => e > -500 && e < 40 && n > 440), snapped = (q: Vec2): Vec2 => nodes.reduce<[Vec2, number]>((best, n) => { const d = Math.hypot(n[0] - q[0], n[1] - q[1]); return d < best[1] ? [n, d] : best; }, [q, 0.2])[0];
  const routes = ROUTES.map(([kind, points, options = {}]): Path => ({ kind, ...options, points: points.map(snapped) } as Path));
  const lots = Object.entries(A22_LOTS).map(([id, { ring, holes, road }]): ParkingLot => ({ id, footprint: ring.map(p => site(...p)), ...(holes ? { holes: holes.map(h => h.map(p => site(...p))) } : {}), ...(road ? { road } : {}), surveyed: true }));
  return { ...world, buildings: a22Buildings(world), paths: [...kept, ...routes], parking: [...(world.parking ?? []).filter(l => !A22_LOT_IDS.has(l.id) && !GONE_LOTS.has(l.id)), ...lots] };
}

// ---- Paint ----
export function a22Paint(): { quads: [Vec2, Vec2, Vec2, Vec2][]; color: number; lift?: number }[] {
  type Quad = [Vec2, Vec2, Vec2, Vec2]; const white: Quad[] = [];
  const bar = ([a, b]: Vec2, [c, d]: Vec2, half: number) => { const l = Math.hypot(c - a, d - b), u = (c - a) / l * half, v = (d - b) / l * half; white.push([site(a - v, b + u), site(c - v, d + u), site(c + v, d - u), site(a + v, b - u)]); };
  // Zebra between the planted island and the porch of innoTECH, and the marks on the drive to the school at the side road
  for (let i = 0; i < 8; i++) { const x = 84.5, z = -858.65 + i * 0.94; bar([x - 1.1, z], [x + 1.1, z], 0.21); }
  for (let i = 0; i < 9; i++) { const x = 79.6 + i * 1.89; bar([x, -612.4], [x, -605.9], 0.45); }
  // Both crossings of the loop, before the forecourt and on the way to Columbia Street
  for (let i = 0; i < 6; i++) for (const z of [-511.65, -487.45]) bar([192.6, z + i * 1.1], [198, z + i * 1.1], 0.28);
  // Hatched ends of the rows: a triangle with its square corner first, then the corner along the row and the one across it
  const wedge = (c: Vec2, a: Vec2, d: Vec2) => { const at = (p: Vec2, q: Vec2, t: number): Vec2 => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]; bar(c, a, 0.06); bar(a, d, 0.06); for (const t of [0.14, 0.37, 0.6]) bar(at(c, d, t), at(a, d, t + 0.17), 0.06); };
  for (const [z, west, east] of [[-744.1, 167.8, 271.85], [-726, 172.9, 274.35], [-708.1, 178.05, 276.9], [-689.6, 183.2, 279.45], [-671.8, 188.3, 281.95]]) { wedge([west, z], [west - 2.6, z], [west, z + 5.3]); wedge([east, z], [east + 2.4, z], [east, z - 5.3]); }
  wedge([240.9, -509], [239.3, -509], [240.9, -503.7]); wedge([243.45, -503.7], [240.9, -503.7], [243.45, -498.4]); wedge([275.35, -509], [277.6, -509], [275.35, -503.7]); wedge([275.25, -503.7], [276.9, -503.7], [275.25, -498.4]);
  // In the west half of Lot X they are round
  const cap = (x: number, z: number, wide: number) => { const p = (t: number): Vec2 => [x + wide * Math.cos(t * Math.PI / 2), z + 5.3 * t]; for (let i = -8; i < 8; i++) bar(p(i / 8), p((i + 1) / 8), 0.06); for (const t of [-0.75, -0.45, -0.15, 0.15, 0.45]) bar([x, z + 5.3 * t], p(t + 0.2), 0.06); };
  for (const [z, east] of [[-708.9, 109.05], [-690.6, 116.85], [-672.4, 119.45], [-653.9, 124.65]]) { cap(57.05, z, -2.6); cap(east, z, 1.7); }
  // Short marks in the broad bays
  for (const [x, z] of [[68.5, -859.5], [72.3, -859.5], [222.1, -613.7], [226.5, -613.7]]) bar([x - 0.75, z], [x + 0.75, z], 0.09);
  // Lines where cars stop before Columbia Street, and on it before Hagey Boulevard
  bar([0.3, -477], [11.1, -477], 0.3); bar([40.6, -467.1], [40.6, -457], 0.3);
  // Yield teeth before every zebra at the roundabout, each pointing at the cars that come towards it
  const teeth = ([x, z]: Vec2, [u, v]: Vec2, n: number, gap: number) => { for (let i = 0; i < n; i++) { const a: Vec2 = [x + Math.abs(v) * i * gap, z + Math.abs(u) * i * gap], w = 0.34, l: Vec2 = [a[0] - v * w, a[1] + u * w], r: Vec2 = [a[0] + v * w, a[1] - u * w], tip: Vec2 = [a[0] + u * 0.75, a[1] + v * 0.75]; white.push([site(...l), site(...tip), site(...r), site(...l)]); } };
  teeth([8.3, -759.3], [0, -1], 5, 0.95); teeth([19.2, -743.7], [0, 1], 5, 0.95); teeth([10.3, -813.9], [0, -1], 4, 0.95); teeth([21, -799.5], [0, 1], 5, 0.95); teeth([51.5, -783.6], [1, 0], 4, 0.95); teeth([37, -777.2], [-1, 0], 5, 0.95);
  // Green lanes for bicycles across all four arms of Columbia Street and Hagey Boulevard, between dashed lines
  const green: Quad[] = [];
  for (const [x0, z0, x1, z1] of [[-2, -467.05, 34.4, -467.05], [34, -466.1, 34, -447.2], [-4.85, -465.5, -4.85, -447.2], [-6.4, -446.15, 30, -446.15]]) {
    const n = Math.round(Math.hypot(x1 - x0, z1 - z0) / 1.6), u = (x1 - x0) / n, v = (z1 - z0) / n, l = Math.hypot(u, v), across: Vec2 = [-v / l * 0.82, u / l * 0.82];
    for (let i = 0; i < n; i++) {
      const p: Vec2 = [x0 + u * i, z0 + v * i], q: Vec2 = [p[0] + u, p[1] + v];
      green.push([site(p[0] - across[0], p[1] - across[1]), site(q[0] - across[0], q[1] - across[1]), site(q[0] + across[0], q[1] + across[1]), site(p[0] + across[0], p[1] + across[1])]);
      for (const s of [-1, 1]) bar([p[0] + across[0] * s, p[1] + across[1] * s], [p[0] + across[0] * s + u * 0.55, p[1] + across[1] * s + v * 0.55], 0.06);
    }
  }
  return [{ quads: green, color: 0x62a07a, lift: 0.012 }, { quads: white, color: 0xe4e2da, lift: 0.014 }];
}
