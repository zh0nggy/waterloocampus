import type { Building, ParkingLot, Path, PathKind, PathSurface, Vec2, WorldData } from "@wc/shared";
import type { BayRow } from "./a02Lots";
import { joinSidewalk } from "./a05Access";
import { toSite } from "./a05Site";
import { A11_ADDED, A11_APARTMENTS, A11_SOUTH, A11_TERRACES, ccw, doorsAlong, taper, trimSouth, WITH_GARAGES } from "./a11Plans";

// Westmount and Father David Bauer (A11): roads, lots, walks and marked bays,
// in local metres [east, north]. The map data stops at north -774, so all of
// the ground between there and the south edge of the map is laid out here. It
// follows OpenStreetMap, the satellite view (2026) and Street View (July 2025).

const near = (a: Vec2, b: Vec2, reach = 0.6) => Math.hypot(a[0] - b[0], a[1] - b[1]) < reach;
export const inA11 = (e: number, n: number): boolean => n < -478 && e < 495 && n > -861 && (n > -692 ? (e - 122) * 214 > (n + 692) * 90 : (e - 72) * 168 > (n + 860) * 50);

/** Full widths of the streets here. Each one has its own lane lines. */
export const A11_CARRIAGEWAY = 8.62, A11_EASTBOUND = 7.62, A11_WESTBOUND = 10.62, A11_WESTMOUNT = 14.42, A11_BAUER = 12.62, A11_BAUER_ONE_WAY = 6.82, A11_SLIP = 5.42, A11_JUNCTION = 10.4;
/** One side of Westmount west of here, as wide as the map draws it. */
export const WIDE_CARRIAGEWAY = 12.4;
/** A line as [metres to the left of the centreline, "solid" | "dash" | "yellow"], looking along the path. */
export type LaneLine = [number, "solid" | "dash" | "yellow"];
export const A11_LANES = new Map<number, LaneLine[]>([
  // Two lanes with a bike lane at the right curb
  [A11_CARRIAGEWAY, [[3.96, "solid"], [0.75, "dash"], [-2.45, "solid"]]],
  [WIDE_CARRIAGEWAY, [[5.85, "solid"], [0.95, "dash"], [-3.95, "solid"]]],
  [A11_EASTBOUND, [[3.46, "solid"], [0, "dash"], [-3.46, "solid"]]],
  [A11_WESTBOUND, [[4.96, "solid"], [1.65, "dash"], [-1.65, "dash"], [-4.96, "solid"]]],
  [A11_WESTMOUNT, [[6.86, "solid"], [3.5, "dash"], [0.14, "yellow"], [-0.14, "yellow"], [-3.5, "dash"], [-6.86, "solid"]]],
  // One lane east, a turning lane and one lane west between two bike lanes
  [A11_BAUER, [[4.75, "solid"], [1.6, "dash"], [-1.36, "yellow"], [-1.64, "yellow"], [-4.75, "solid"]]],
  [A11_BAUER_ONE_WAY, [[3.06, "solid"], [-1.55, "solid"]]],
  [A11_SLIP, [[2.36, "solid"], [-2.36, "solid"]]],
  // No lines inside the junction of University and Westmount
  [A11_JUNCTION, []],
]);

type Route = [kind: PathKind, width: number | undefined, points: Vec2[], surface?: PathSurface];
const UNIVERSITY = "University Avenue West", WESTMOUNT = "Westmount Road North", BAUER = "Father David Bauer Drive";

const STREETS: Path[] = [
  { kind: "arterial", name: UNIVERSITY, width: A11_CARRIAGEWAY, points: [[80.03, -872.16], [81.6, -862.62], [82.83, -855.51], [85.13, -837.12], [86.77, -825.1], [89.63, -811.74], [93.15, -798.65]] },
  { kind: "arterial", name: WESTMOUNT, width: A11_WESTMOUNT, points: [[266, -789.92], [279.89, -807.86], [290.17, -822.54], [298.98, -836.92], [310.4, -861], [317.34, -879.42]] },
  { kind: "road", name: BAUER, width: A11_BAUER, points: [[317.34, -879.42], [323.14, -868.86], [326.3, -864.14], [331.76, -858.65], [345.89, -847.13], [366.69, -830.64], [387.82, -812.99]] },
  // The three right-turn lanes at University and Westmount
  { kind: "road", width: A11_SLIP, points: [[80.73, -683.7], [93.48, -695.25], [101.38, -703.27], [104.46, -708.09], [108.39, -715.54]] },
  { kind: "road", width: A11_SLIP, points: [[110.32, -747.75], [120.6, -738.6], [126.1, -728.7], [128.55, -725.85], [134.35, -718.74], [140.57, -714.54], [149.32, -710.92]] },
  { kind: "road", width: A11_SLIP, points: [[168.89, -707.3], [165.09, -698.69], [155.48, -691.67], [149.74, -686.27], [146.6, -682.71], [143.62, -678.37], [141.19, -672.03]] },
  // The middle of that junction, which the four mapped pieces around it leave open
  { kind: "arterial", name: WESTMOUNT, width: A11_JUNCTION, points: [[118.52, -691.34], [130.82, -696.45]] },
];

const OFF_MAP = -864;
/** Outlines of the lots. */
const LOTS: Record<string, Vec2[]> = {
  // The court of Westcourt Place, from its north arm down to the south edge of the map
  "a11-westcourt": [[141.2, -794.4], [136.5, -808.2], [131.2, -834.6], [130.6, -839.4], [176, -848.4], [190, -850.7], [205, -852.6], [214, -856.6], [218.6, OFF_MAP], [237.3, OFF_MAP], [234.17, -859.45], [233.27, -860.05], [229.75, -854.67], [230.65, -854.09],
    [227.07, -848.64], [226.17, -849.22], [222.55, -843.71], [222.24, -844.29], [218.15, -838.06], [216.33, -839.24], [211.84, -832.41], [210.2, -834.2], [203.4, -838.6], [196.9, -838.4], [195.57, -834.06], [180.74, -831.16], [180.92, -830.3], [171.12, -828.38], [170.85, -829.72], [163, -828.2], [163.26, -826.84], [151.92, -824.62], [149.8, -825.8], [152.3, -813.4], [157.3, -806], [157.6, -798.2]],
  // Beside 101 Westmount
  "a11-101-lot": [[231.4, -808.9], [238.8, -818.2], [253.4, -806.2], [246, -796.8]],
  // Behind the ambulance station, and the old lot beyond the gas station
  "a11-ems-north": [[322.3, -762.2], [321.7, -771.5], [324.1, -775.4], [327.6, -779.6], [331.5, -777.5], [337.4, -771.4], [343.8, -776.2], [351.7, -782.6], [359.2, -772], [347.3, -757], [337.5, -764.3], [331, -758.6]],
  "a11-ems-east": [[348.4, -789.8], [367.5, -813.6], [382.7, -802.4], [361.9, -778.6]],
  // One level yard round the pumps and the store
  "a11-shell": [[309.6, -815.6], [306.6, -822.6], [311.3, -831.2], [316.4, -840.4], [322.6, -845.2], [327, -843.6], [337.5, -835.4], [358.6, -818.7], [363.6, -813], [361.2, -810], [343.6, -788.6], [338.9, -792.3]],
  // East of Westmount Place, and the strip along the lane of Luther Village
  "a11-mall": [[393.4, -824.6], [388.4, -831], [394.2, -840.4], [393.6, -841.1], [410.2, -862.4], [425.4, -850.5], [434.9, OFF_MAP], [463.7, OFF_MAP], [417.7, -806]],
  // Bays off the park lane, in front of the dog run
  "w232081615": [[370.34, -711.2], [375.8, -712.8], [386.2, -686.3], [380.8, -684.2]],
  "a11-luther": [[423.66, -805.77], [454.25, -842.67], [458.55, -839.15], [463.4, -835], [461.6, -827.4], [443.1, -804.3], [439.3, -807.3], [432.24, -798.75]],
};
export const A11_LOTS: Record<string, Vec2[]> = Object.fromEntries(Object.entries(LOTS).map(([id, ring]) => [id, ccw(ring)]));
/** A point some metres from a towards b. */
const towards = (a: Vec2, b: Vec2, metres: number): Vec2 => { const t = metres / Math.hypot(b[0] - a[0], b[1] - a[1]); return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; };
/** Asphalt that eases University and Westmount to the width of their carriageways, where the streets drawn before are wider. */
const STREET_TAPERS: Record<string, Vec2[]> = {
  // Across both sides of University where they leave the junction with Seagram
  "a11-taper-seagram": [[230.44, -385.43], [254.29, -393.78], [253.29, -396.6], [229.48, -388.28]],
  "a11-taper-southbound": taper([[235.64, -389.36], [232.44, -397.72], towards([232.44, -397.72], [202.34, -476.76], 22)], WIDE_CARRIAGEWAY, A11_CARRIAGEWAY),
  "a11-taper-northbound": taper([[247.87, -393.65], [244.57, -402.35], towards([244.57, -402.35], [211.37, -490.57], 22)], WIDE_CARRIAGEWAY, A11_CARRIAGEWAY),
  "a11-taper-eastbound": taper([[39.76, -664.65], towards([39.76, -664.65], [80.73, -683.7], 26)], WIDE_CARRIAGEWAY, A11_CARRIAGEWAY),
  "a11-taper-westbound": taper([[40.21, -652.58], towards([40.21, -652.58], [113.6, -682.74], 26)], WIDE_CARRIAGEWAY, A11_CARRIAGEWAY),
};
/** Pieces of street, in the asphalt of the avenue. */
export const A11_ROAD_LOTS = new Set(Object.keys(STREET_TAPERS));
export const A11_LOT_IDS = new Set([...Object.keys(A11_LOTS), ...A11_ROAD_LOTS]);

/** Bays 2.7 m wide on the left of the line from a to b, which runs along their heads. */
const row = (a: Vec2, b: Vec2, deep = 5.2, extra: Partial<BayRow> = {}): BayRow => {
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]), c: Vec2 = [a[0] - (b[1] - a[1]) / len * deep, a[1] + (b[0] - a[0]) / len * deep];
  const [first, last, foot] = [toSite(...a), toSite(...b), toSite(...c)];
  return { first, last, bays: Math.max(1, Math.round(len / 2.72)), depth: [foot[0] - first[0], foot[1] - first[1]], ...extra };
};
export const A11_ROWS: BayRow[] = [
  // Westcourt Place
  row([135.7, -811.6], [131.9, -830.4]), row([157.1, -805.2], [157.4, -799.4]), row([150.4, -824.6], [152.2, -815.2]), row([140.4, -841], [172.6, -847.4]), row([180.4, -848.8], [201.6, -851.8]),
  row([232.2, -809.6], [238.4, -817.4]),
  // Behind and beside the station
  row([358.4, -771.9], [348.2, -759]), row([339, -772.8], [350.6, -782]), row([349, -790.8], [366.4, -812.4]), row([381.6, -801.8], [362.7, -780.2]),
  row([376, -712.2], [386, -686.8]),
  // Westmount Place and Luther Village
  row([460.4, -856.7], [418.6, -807.6]), row([406.8, -819.6], [425.4, -841.4]), row([424.6, -807.1], [453.6, -842]), row([459.8, -826], [444, -806.2]),
];

/** Drives, crossings, walks and trails that the map lacks. */
const ROUTES: Route[] = [
  ["service", 6, [[266, -789.92], [275.59, -782.92]]],
  ["service", 7.6, [[279.89, -807.86], [288.08, -801.58], [303.2, -789.9]]],
  ["service", 8.6, [[327.4, -757.4], [328, -764.2]]],
  ["service", 5.6, [[266, -789.92], [256.16, -797.51], [246.4, -805.6]]],
  ["service", 4.2, [[297.2, -834], [288.6, -843.6], [278.4, -849.3], [265.4, -856.3]]],
  // Gas station
  ["service", 7.4, [[298.98, -836.92], [306.4, -831], [314.6, -823.4]]], ["service", 8.4, [[345.89, -847.13], [339.46, -839.15], [335.4, -834]]], ["service", 7, [[366.69, -830.64], [360.32, -822.66], [355.6, -816.8]]], ["service", 5, [[361.4, -816], [370.4, -809]]],
  // Westmount Place and Luther Village
  ["service", 9.4, [[387.82, -812.99], [395.57, -822.26], [399.4, -826.8]]], ["service", 4.2, [[395.57, -822.26], [388.36, -828.56], [343.55, -864.93]]], ["service", 6.8, [[419.38, -787.28], [424.7, -793.83], [463.77, -841.93], [497.67, -883.71]]], ["service", 6, [[488.41, -815.55], [520.78, -866.64]]],
  // Westmount's east walk and the corner at Bauer
  ["sidewalk", undefined, [[274.67, -783.73], [288.08, -801.58], [303.43, -825.14], [306.08, -830.1], [313.24, -843.87], [317.21, -850.67]]],
  ["sidewalk", undefined, [[317.21, -850.67], [314.7, -854.4]]], ["crossing", undefined, [[314.7, -854.4], [310.4, -861], [303.46, -871.5]]],
  ["sidewalk", undefined, [[320.07, -850.4], [322, -857.4]]], ["crossing", undefined, [[322, -857.4], [325.09, -865.23], [328.79, -875.17]]],
  // Westcourt Place
  ["footway", 1.5, [[143.3, -785.98], [134.96, -808.56], [129.12, -835.24], [130.23, -837.8]]], ["footway", 1.5, [[143.3, -785.98], [161.7, -792.58], [168.64, -798.49], [185.15, -812.54], [194.5, -815.1], [198.5, -818.4], [198.6, -839.4]]],
  ["footway", 1.5, [[143.3, -785.98], [145.7, -778.4], [149.4, -767.4]]],
  ["footway", 1.4, [[156.6, -806.35], [161.17, -805.56], [164.26, -803.47], [168.64, -798.49]]],
  ["footway", 2.2, [[132, -836.9], [130.23, -837.8], [122.43, -843.96], [113.51, -841.68], [104.49, -841.45], [100.01, -843.29], [93.99, -842.83]]], ["footway", 4.2, [[122.43, -843.96], [122, -847.3], [122.49, -869.52]]],
  ["footway", 1.4, [[107.32, -841.53], [96.79, -827.49]], "dirt"],
  // Westmount Place and Luther Village
  ["footway", 1.4, [[392.4, -836.8], [384.65, -834.27], [343.16, -867.76]]], ["sidewalk", 1.6, [[432.01, -787.01], [466.72, -830.62]]], ["sidewalk", 1.6, [[460.6, -842.2], [459.6, -843.9], [472.4, -859.7], [540.18, -942.12]]],
  ["sidewalk", 1.5, [[505.94, -850.3], [490.25, -826.03], [487.18, -824.02], [485.79, -823.61], [483.9, -824.9], [482.2, -827.2], [473.83, -837.13], [472.48, -840.65], [472.42, -844], [473.26, -847.24], [474.92, -849.78], [486.82, -864.02]]],
  // Landings at the bus stops on University
  ["footway", 5.6, [[223.36, -483], [218.96, -481.35]]], ["footway", 5.2, [[133, -715.6], [127.9, -713.55]]],
  // The park
  ["footway", undefined, [[397.64, -776.64], [406.07, -780.05], [410.53, -781.22]], "gravel"], ["footway", undefined, [[400.76, -790.17], [400.4, -783.31], [397.64, -776.64]], "gravel"],
  ["footway", undefined, [[331.49, -660.4], [329.07, -660.92], [326.3, -660.58], [323.35, -658.76], [322.05, -654.12], [318.75, -647.83], [315.45, -645.6], [312.25, -644.48], [308.52, -645.69], [303.5, -651.45], [300.81, -653.51], [297.69, -657.39], [296.57, -661.26], [296.73, -665.13], [296.3, -668.06], [293.96, -671.42], [290.15, -676.67], [288.41, -681.15], [287.72, -685.36], [290.23, -689.76], [293.44, -690.79], [298.04, -690.53], [305.66, -691.47], [314.15, -693.72], [321.52, -696.29], [330.3, -699.75], [335.48, -700.43], [347.78, -700.77], [356.11, -699.56], [361.48, -700.43], [365.85, -703.01]], "dirt"],
];

/** Points that lie beside a street's centreline, so its carriageways keep their curbs where they merge or part. */
const beside = ([a, b]: [Vec2, Vec2], along: number, left: number): Vec2 => {
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]), u: Vec2 = [(b[0] - a[0]) / len, (b[1] - a[1]) / len];
  return [a[0] + u[0] * along - u[1] * left, a[1] + u[1] * along + u[0] * left];
};
/** A line moved sideways to its left. */
const shifted = (line: Vec2[], left: number): Vec2[] => line.map((p, i) => beside([line[Math.max(0, i - 1)], line[Math.min(line.length - 1, i + 1)]], 0, left).map((v, k) => v - line[Math.max(0, i - 1)][k] + p[k]) as Vec2);
const fork: [Vec2, Vec2] = [[201.78, -730.87], [221.13, -745.24]], split: [Vec2, Vec2] = [[444.7, -758.51], [438.7, -766.51]];

/** Westmount away from University: the junction, the end of the taper and the end of the mapped piece. */
const WESTBOUND: Vec2[] = [[120.89, -685.65], [40.21, -652.58], [-181.26, -515.48]];

/** The mapped pieces of the streets, by their first point, with the width or line they take here. */
const RESHAPED: { at: Vec2; to?: Vec2; kind: PathKind; width: number; points?: Vec2[] }[] = [
  // Between Seagram and Westmount each side of University has two lanes and a bike lane, on both sides of a grass median
  { at: [235.64, -389.36], kind: "arterial", width: A11_CARRIAGEWAY }, { at: [157.95, -592.12], kind: "arterial", width: A11_CARRIAGEWAY },
  { at: [133.35, -691.04], to: [141.19, -672.03], kind: "arterial", width: A11_CARRIAGEWAY }, { at: [141.19, -672.03], kind: "arterial", width: A11_CARRIAGEWAY },
  // So has Westmount on the other side of the junction
  { at: [-192.44, -526.84], to: [39.76, -664.65], kind: "arterial", width: WIDE_CARRIAGEWAY }, { at: [39.76, -664.65], kind: "arterial", width: A11_CARRIAGEWAY }, { at: [80.73, -683.7], kind: "arterial", width: A11_CARRIAGEWAY },
  // The southbound bike lane is paint on the road, along its right curb
  { at: [107.57, -717.37], kind: "cycleway", width: 1.4, points: shifted([[107.57, -717.37], [97.96, -741.72], [86.8, -774.1], [80.63, -793.85], [75.75, -814.15], [71.87, -837.4], [69.84, -854.19], [69.37, -860.91]], -3.2) },
  { at: [110.32, -747.75], kind: "arterial", width: A11_CARRIAGEWAY }, { at: [93.15, -798.65], kind: "arterial", width: A11_CARRIAGEWAY },
  { at: [107.57, -717.37], kind: "arterial", width: A11_CARRIAGEWAY }, { at: [108.39, -715.54], kind: "arterial", width: A11_CARRIAGEWAY }, { at: [116.16, -697.04], to: [108.39, -715.54], kind: "arterial", width: A11_CARRIAGEWAY },
  { at: [149.32, -710.92], kind: "arterial", width: A11_EASTBOUND, points: [[149.32, -710.92], [168.65, -718.58], [182.98, -726.24], beside(fork, 0, -3.4), beside(fork, 12, -3.4)] },
  { at: [201.78, -730.87], to: [168.89, -707.3], kind: "arterial", width: A11_WESTBOUND, points: [beside(fork, 12, 1.9), beside(fork, 1, 1.9), [189.03, -717.04], [168.89, -707.3]] },
  { at: [168.89, -707.3], kind: "arterial", width: A11_WESTBOUND },
  { at: [128.28, -701.86], to: [149.32, -710.92], kind: "arterial", width: A11_EASTBOUND }, { at: [116.16, -697.04], to: [128.28, -701.86], kind: "arterial", width: A11_JUNCTION },
  { at: [128.28, -701.86], to: [133.35, -691.04], kind: "arterial", width: A11_JUNCTION }, { at: [133.35, -691.04], to: [120.89, -685.65], kind: "arterial", width: A11_JUNCTION }, { at: [120.89, -685.65], to: [116.16, -697.04], kind: "arterial", width: A11_JUNCTION },
  { at: [201.78, -730.87], to: [243.67, -766.22], kind: "arterial", width: A11_WESTMOUNT }, { at: [243.67, -766.22], kind: "arterial", width: A11_WESTMOUNT },
  { at: [387.82, -812.99], kind: "road", width: A11_BAUER },
  { at: [508.67, -688.09], to: [444.7, -758.51], kind: "road", width: A11_BAUER_ONE_WAY, points: [[508.67, -688.09], [501.82, -688.39], [499.59, -689.68], [474.51, -711.21], [455.65, -733.81], [444, -749.4], beside(split, 0, -2.9), beside(split, 9, -2.9)] },
  { at: [444.7, -758.51], kind: "road", width: A11_BAUER_ONE_WAY, points: [beside(split, 9, 2.9), beside(split, 0, 2.9), [454.6, -751.6], [469.74, -730.15], [483.82, -713.8], [497.7, -702.34], [504.81, -696.48], [505.71, -695.73], [508.67, -688.09]] },
];
/** First points of mapped lanes that a lot above takes the place of. */
const REPLACED: Vec2[] = [[330.8, -756.44]];
/** First and last points of the short walks that the paving of two bus stops takes the place of. */
const STOP_WALKS: [Vec2, Vec2][] = [[[222.75, -484.62], [221.4, -481.71]], [[129.74, -713.45], [132.53, -711.83]]];
/** The gravel trails of the park run on through their junctions. */
const TRAILS: Vec2[] = [[416, -636.09], [275.59, -782.92]];

const WEST_WALK: Vec2 = [138.04, -722.3];
/** From a door straight out to the nearest of some lines, or nothing if they are further than `reach`. */
function straightOut(door: Vec2, out: Vec2, lines: Vec2[][], reach: number): Vec2 | undefined {
  let best = reach;
  for (const line of lines) for (let i = 1; i < line.length; i++) {
    const [p, q] = [line[i - 1], line[i]], u: Vec2 = [q[0] - p[0], q[1] - p[1]], det = u[0] * out[1] - u[1] * out[0], d: Vec2 = [p[0] - door[0], p[1] - door[1]];
    if (Math.abs(det) < 1e-6) continue;
    const s = (u[0] * d[1] - u[1] * d[0]) / det, t = (out[0] * d[1] - out[1] * d[0]) / det;
    if (s > 0.4 && s < best && t >= 0 && t <= 1) best = s;
  }
  return best < reach ? [door[0] + out[0] * best, door[1] + out[1] * best] : undefined;
}
const outward = (a: Vec2, b: Vec2): Vec2 => { const len = Math.hypot(b[0] - a[0], b[1] - a[1]); return [(b[1] - a[1]) / len, -(b[0] - a[0]) / len]; };
/** Front walks: one for each apartment block, and one for each door of the terraces without garages. */
function frontWalks(paths: Path[]): Path[] {
  const street = paths.find(p => p.kind === "sidewalk" && near(p.points[0], WEST_WALK) && p.points.length > 9)?.points ?? [];
  const lines = [...ROUTES.filter(([kind, , points]) => kind === "footway" && points[0][0] < 210).map(r => r[2]), [...A11_LOTS["a11-westcourt"], A11_LOTS["a11-westcourt"][0]]], walks: Path[] = [];
  const add = (door: Vec2, out: Vec2, to: Vec2[][], reach: number, width: number) => {
    const end = straightOut(door, out, to, reach);
    if (end && door[1] > -A11_SOUTH + 2) walks.push({ kind: "footway", width, points: [door, end] });
  };
  for (const [a, b] of Object.values(A11_APARTMENTS)) { const out = outward(a, b); add([(a[0] + b[0]) / 2 + out[0] * 0.05, (a[1] + b[1]) / 2 + out[1] * 0.05], out, [street], 25, 1.6); }
  for (const { id, rows } of A11_TERRACES) if (!WITH_GARAGES.has(id)) rows.forEach((row, j) => {
    const [a, b] = row, len = Math.hypot(b[0] - a[0], b[1] - a[1]), out = outward(a, b);
    for (const t of doorsAlong(row, j)) add([a[0] + (b[0] - a[0]) * t / len + out[0] * 0.05, a[1] + (b[1] - a[1]) * t / len + out[1] * 0.05], out, lines, 12, 1.2);
  });
  return walks;
}

/** Streets and drives with the half width that is graded level across. */
export const A11_ROADS: { line: Vec2[]; half: number; street: boolean; firm?: number }[] = [
  // The walk on the park side of Bauer, which stands well back from the curb
  { line: [[514, -666.5], [507.2, -668.2], [501.5, -671.8], [489.7, -682.7], [483.6, -689.3], [476.9, -702.3], [473, -706.6], [466.1, -711.9], [461.3, -715.4], [454.1, -725.9], [435.7, -752.4]], half: 2, street: false, firm: 0.9 },
  // Westmount's west walk past the drive of the apartments
  { line: [[224.2, -764.2], [240.3, -779], [256.2, -797.5]], half: 2, street: false, firm: 0.7 },
  { line: [[484.9, -687.9], [494.1, -687.9], [499.6, -683.5], [501.5, -671.8]], half: 2, street: false, firm: 0.9 },
  { line: [[168.89, -707.3], [186, -721.5], [211.45, -738.05], [221.13, -745.24], [233.7, -756.94], [243.67, -766.22], ...STREETS[1].points], half: 13.2, street: true },
  { line: [...STREETS[2].points, [419.38, -787.28], [427.03, -780.72], [432.54, -773.61], [444.7, -758.51]], half: 13.6, street: true },
  { line: [[444.7, -758.51], [462, -735], [474, -719], [490, -704.6], [508.67, -688.09]], half: 9.4, street: true },
  { line: [...STREETS[0].points, [105.77, -760.21], [110.32, -747.75], [116.29, -731.79]], half: 8.4, street: true },
  ...ROUTES.filter(([kind]) => kind === "service").map(([, width = 5.2, line]) => ({ line, half: width / 2 + 1, street: false })),
  ...ROUTES.filter(([kind, , , surface]) => (kind === "footway" || kind === "sidewalk") && !surface).map(([, width = 2, line]) => ({ line, half: width / 2 + 0.8, street: false, firm: 0.7 })),
];
/** Clair Creek runs in the open between Westcourt Place and the apartments. */
export const A11_CREEK: Vec2[][] = [[[204.6, -836.4], [219, -810], [238.3, -787.4]], [[256, -751], [263, -733], [241, -682]]];

export function withA11Access(world: WorldData): WorldData {
  const paths = world.paths.flatMap((p): Path[] => {
    const first = p.points[0], last = p.points[p.points.length - 1];
    if (REPLACED.some(q => near(first, q)) && p.kind === "service") return [];
    if (p.kind === "footway" && STOP_WALKS.some(([a, b]) => near(first, a) && near(last, b) || near(first, b) && near(last, a))) return [];
    // The link from the trail to the park lane is as firm as the trail
    if (p.surface === "dirt" && near(first, [416, -636.09]) && near(last, [416.33, -640.91])) return [{ ...p, surface: "gravel" }];
    if (p.surface === "gravel" && TRAILS.some(q => near(first, q) || near(last, q))) return [{ ...p, through: true }];
    if (p.kind === "arterial" && near(first, WESTBOUND[0]) && near(last, WESTBOUND[2])) {
      const turn = p.points.findIndex(q => near(q, WESTBOUND[1]));
      return [{ ...p, width: A11_CARRIAGEWAY, points: p.points.slice(0, turn + 1) }, { ...p, width: WIDE_CARRIAGEWAY, points: p.points.slice(turn) }];
    }
    const change = RESHAPED.find(r => r.kind === p.kind && near(first, r.at) && (!r.to || near(last, r.to)));
    return [change ? { ...p, width: change.width, points: change.points ?? p.points } : p];
  });
  const walks = frontWalks(paths), joins = walks.map(p => p.points[1]);
  // The new walks and drives meet the mapped sidewalks at shared points.
  for (const [, , points] of ROUTES) joins.push(points[0], points[points.length - 1]);
  const routes = ROUTES.map(([kind, width, points, surface]): Path => ({ kind, points, ...(width === undefined ? {} : { width }), ...(surface ? { surface } : {}) }));
  const joined = [...paths, ...STREETS, ...routes].map(p => p.kind === "sidewalk" || p.kind === "footway" && near(p.points[0], [132.53, -711.83]) ? joinSidewalk(p, joins) : p);
  const lots: ParkingLot[] = [...(world.parking ?? []).filter(l => !A11_LOT_IDS.has(l.id)), ...Object.entries(A11_LOTS).map(([id, footprint]): ParkingLot => ({ id, footprint, surveyed: true })), ...Object.entries(STREET_TAPERS).map(([id, footprint]): ParkingLot => ({ id, footprint, surveyed: true, road: true }))];
  const added = Object.entries(A11_ADDED).map(([id, { ring, height, name }]): Building => ({ id, name: name ?? null, kind: "other", height, footprint: trimSouth(ring) }));
  // The creek ends at the curb of the court, where it goes underground
  // Only a puddle of it would show again at the edge of the map
  const waterways = world.waterways?.filter(w => !near(w.points[0], [91.6, -956.5], 2)).map(w => { const [a] = w.points, b = w.points[w.points.length - 1], mouth: Vec2 = [202, -842]; return near(a, mouth, 2) ? { ...w, points: [A11_CREEK[0][0], ...w.points.slice(1)] } : near(b, mouth, 2) ? { ...w, points: [...w.points.slice(0, -1), A11_CREEK[0][0]] } : w; });
  return { ...world, waterways, buildings: [...world.buildings, ...added], paths: [...joined, ...walks], parking: lots };
}

/** The area drawn here, clockwise and convex. The south side is the edge of the map. */
export const A11_RING: Vec2[] = [[212, -478], [495, -482], [495, -861], [72, -861], [122, -692]];
/** Convex pieces beside the area whose paving joins on to it: the southbound side of University with its walk, the
 *  approaches to the junction with Westmount, and the corner where the Laurel Trail crosses University. */
export const A11_SEAMS: Vec2[][] = [
  [[186, -466], [212, -478], [122, -692], [96, -681]],
  [[41.5, -643], [124, -684], [104, -745], [41.5, -692]],
  [[380, 38], [396, 38], [396, 24], [380, 24]],
  // Two joints of paths beside A09, so that both paths of each are joined
  [[314.5, -80.1], [316, -80.1], [316, -81.6], [314.5, -81.6]],
  [[576.2, -305.5], [577.7, -305.5], [577.7, -307], [576.2, -307]],
];
/** Westmount west of here, where its curbs run on beyond the joined paving. */
export const A11_CONTINUATIONS: Vec2[][] = [
  [[37.15, -670.27], [43.4, -656.8], [35, -652.6], [28.7, -666]],
  [[37.6, -658.2], [42.82, -646.96], [33.6, -642.4], [28.4, -653.6]],
];
/** Gravel between the trail and the park lane, where the two run too close for a verge. */
export const A11_GRAVEL: Vec2[] = [[404, -644.1], [408.6, -640.5], [416, -636.5], [416.4, -640.9], [409.3, -645.3], [404.6, -648.7]];
/** The walk along University is laid up to the curb until there is room for a verge. */
export const A11_CURB_WALK: Vec2[] = [[231.68, -377.43], [235.07, -378.62], [225.31, -406.31], [221.17, -404.85]];
/** Street lights in and beside the area have surveyed places. */
export const hasA11Lamps = (e: number, n: number): boolean => A11_RING.every((a, i) => {
  const b = A11_RING[(i + 1) % A11_RING.length], u = b[0] - a[0], v = b[1] - a[1];
  return ((n - a[1]) * u - (e - a[0]) * v) / Math.hypot(u, v) < 14;
});
