import type { ParkingLot, Path, PathKind, PathSurface, Vec2, WorldData } from "@wc/shared";
import type { BayRow } from "./a02Lots";
import { site, toSite, type FlightSpec } from "./a05Site";
import { BRICKS, HERRINGBONE, inA14, LANE, SETTS, SLABS, type Court, type Facing } from "./a14Site";
import { A15_DATUM as D, a15Buildings, hall, SAIL, wing, type Box } from "./a15Plans";
import { insideRingRoad, isCampusSurface } from "./campusPaving";
import { pointInRing as inside, ringTest } from "./pavement";

// Ground plan of the student, mathematics and science quarter inside Ring Road
// (A15), in plot metres [x, z] along the campus grid like its buildings. Places
// round the Physical Activities Complex and the Student Life Centre are given
// in the turned frame of those two buildings.

/** Asphalt of the same shade as Ring Road, for bays along it. */
const STREET = 0x54585f;
const S = (points: Vec2[]): Vec2[] => points.map(p => site(...p));
const near = (a: Vec2, b: Vec2, reach = 0.35) => Math.hypot(a[0] - b[0], a[1] - b[1]) < reach;
const H = (points: Vec2[]): Vec2[] => points.map(p => hall(...p));
const rect = (a: number, b: number, c: number, d: number): Vec2[] => [[a, b], [c, b], [c, d], [a, d]];
const turned = (a: number, b: number, c: number, d: number): Vec2[] => H(rect(a, b, c, d));

/** The quarter up to and including Ring Road and the trail beside it. The Engineering quad takes the ground both plots share. */
export const A15_PLOT: Vec2[] = [[-215, -215], [-150, -290], [-45, -290], [-45, -262], [57, -190], [57, -177], [70, -146], [84, -128], [112, -128], [112, -106], [168, -100], [168, -24], [118, -24], [10, 112], [10, 184], [-92, 184], [-83, 139], [-78, 102], [-73.5, 60], [-70.5, 42], [-67.5, 12], [-65.6, -5], [-68, -18], [-77, -32], [-103, -58], [-158, -114], [-212, -170]];
export const A15_RING: Vec2[] = S(A15_PLOT);
/** The same ground in convex pieces, clockwise on the map. */
export const A15_PIECES: Vec2[][] = ([
  [[-212, -170], [-215, -215], [-150, -290], [-45, -290], [-45, -58], [-103, -58]], [[-45, -262], [57, -190], [57, -58], [-45, -58]], [[57, -177], [84, -128], [84, -58], [57, -58]], [[84, -128], [112, -128], [112, -58], [84, -58]],
  [[112, -106], [168, -100], [168, -24], [112, -24]], [[-103, -58], [118, -58], [118, -24], [96, 4], [-66, 4]], [[-67, 4], [96, 4], [10, 112], [10, 184], [-92, 184]],
] as Vec2[][]).map(S);
export const inA15 = (e: number, n: number): boolean => { const p = toSite(e, n); return inside(...p, A15_PLOT) && !inA14(e, n); };
/** Ground with a finished level of its own, and the wider rim over which it eases into the ground round it. */
export const GRADE_CORE: Vec2[] = [[-160, -110.5], [-175, -126], [-189, -141], [-186, -158], [-174, -176], [-172, -190], [-168, -201], [-153, -216], [-134, -234], [-112, -250], [-86, -259], [-70, -264], [-57, -272], [-36, -252], [-18, -236], [18, -226], [40, -205], [56, -194], [59.5, -182], [60, -171], [98, -170], [112, -142], [116, -114], [162, -108], [165.5, -100], [165.5, -27], [142, -26], [142, -19], [122, -19], [122, -13], [104, 6], [98, 16], [98, 56], [88, 66], [84, 92], [82, 124], [60, 138], [41, 139], [28, 148], [5, 150], [5, 184], [2, 190], [-60, 190], [-89, 184], [-83, 139], [-78, 102], [-73.6, 60], [-70.6, 42], [-68, 12], [-66, -5], [-68.4, -18], [-79.5, -30.5], [-86.5, -38.8], [-104, -56]];
export const GRADE_PLOT: Vec2[] = [[-182, -119], [-208, -142], [-222, -170], [-226, -204], [-206, -214], [-196, -232], [-184, -272], [-150, -290], [-118, -293], [-84, -296], [-45, -294], [-45, -266], [20, -246], [62, -212], [64, -178.8], [110, -178.8], [124, -146], [127, -124], [168, -118], [172, -98], [172, -23], [147, -22], [147, -15], [130, -14], [112, 14], [104, 22], [104, 58], [97, 74], [96, 98], [95, 130], [70, 152], [46, 152], [34, 160], [15, 158], [15, 186], [12, 212], [-60, 214], [-76, 200], [-94, 188], [-93, 139], [-88, 102], [-83, 60], [-79, 42], [-77, 12], [-76.5, -5], [-79, -18], [-91, -30], [-113, -57]];
/** Ring Road goes on level to this line and then eases into its old profile over the next stretch. */
export const RING_SOUTH: Vec2[] = [[-74.2, 151.2], [-89.9, 199], [-102.6, 235.2], [-114.6, 269.7], [-118.8, 281.6]];
/** Ways down from the trail over the creek: the line, its level at the start above the datum, and its fall. */
export const CREEK_WAYS: { line: Vec2[]; from: number; fall: number; half: number }[] = [
  { line: [[-68.9, 55.9], [-82.5, 52.9], [-93.2, 50], [-99.1, 46.3], [-111, 39.7], [-124.9, 32], [-136, 18]], from: 0, fall: 0.07, half: 2 },
  { line: [[-99.1, 46.3], [-107.1, 49.9], [-121.9, 55.4], [-139.9, 60.3]], from: -2.18, fall: 0.07, half: 1.8 },
  { line: [[-99.1, 46.3], [-107.4, 33.4], [-114, 21.9], [-119.8, 11.1]], from: -2.18, fall: 0.07, half: 1.8 },
  { line: [[-98.4, -56.5], [-99, -53.7], [-99.1, -50.3], [-99.4, -45.2], [-100, -32.6], [-104.5, -25.6], [-109.6, -20], [-115.6, -16.4], [-123.8, -15.3], [-134.7, -17]], from: 0, fall: 0.07, half: 1.8 },
];

// ---- Levels above sea ----
/** Floor under the sail east of the Student Life Centre, as far as the walk beside it. */
export const SAIL_FLOOR: Box = [-13.9, SAIL[1] - 0.3, SAIL[2] + 0.4, SAIL[3] + 0.3];
export const PAC_DOOR = 0.692 + D, PAC_TERRACE = -1.133 + D, PAC_LOW = -2.8 + D, DOCK = -2.8 + D, PATIO = -1.058 + D, SLC_FLOOR = 0.05 + D, C2_FLOOR = -2.592 + D, NH_ONE = 1.677 + D, NH_HALF = 0.839 + D, NH_RAMP = [1.05 + D, 0.56 + D], NH_ENTRY = 0.191 + D, NH_LOW = -1.933 + D, NH_TWO = 5.646 + D, WELL = -3.542 + D;

// ---- Courts ----
/** A walk of one width along a line, with whole corners at its bends. */
const strip = (line: Vec2[], width: number): Vec2[] => {
  const half = width / 2, left: Vec2[] = [], right: Vec2[] = [];
  line.forEach(([x, z], i) => {
    const way = (a: Vec2, b: Vec2): Vec2 => { const d = Math.hypot(b[0] - a[0], b[1] - a[1]); return [(b[0] - a[0]) / d, (b[1] - a[1]) / d]; };
    const u = way(line[Math.max(0, i - 1)], line[Math.max(1, i)]), v = way(line[Math.min(line.length - 2, i)], line[Math.min(line.length - 1, i + 1)]), s: Vec2 = [u[0] + v[0], u[1] + v[1]], d = Math.hypot(...s), k = half / (d / 2) / d;
    left.push([x + s[1] * k, z - s[0] * k]); right.push([x - s[1] * k, z + s[0] * k]);
  });
  return [...left, ...right.reverse()];
};
// Every edge that touches other paving runs on beneath it, so no gap, sliver or loose kerb is left between two of them. Roads cover
// walks, and the widest walk or court covers the others.
/** Lawns inside the paving south of the Physical Activities Complex, then those west of the Science Teaching Complex and along the winding walks. */
export const PAC_LAWNS: Vec2[][] = [turned(-223, -41.2, -210, -35.6), turned(-207.2, -41.1, -199.4, -35.5), H([[-181.9, -47.2], [-173.4, -47.2], [-173.4, -51.9], [-168.1, -51.9], [-168.1, -41.7], [-181.9, -41.7]])];
const STC_LAWNS: Vec2[][] = [[[-29, 40], [-29, 42.5], [-33.2, 42.2], [-37, 40.8], [-37, 39.5], [-33.8, 36.3], [-32.5, 36.3]], [[-46.2, 23.8], [-44.2, 24.3], [-35.5, 33.8], [-35.5, 34.8], [-39.5, 38.2], [-41, 38.2], [-43, 36.5], [-46.5, 26.2]],
  // Two strips below the row of stone seats, either side of the way down to the lane
  [[-43.9, 45.7], [-31, 51.4], [-32.25, 53.75], [-44.7, 48.3]], [[-27.6, 53.1], [-18.6, 57], [-18.6, 60], [-19.7, 59.4], [-28.3, 55.4]]];
/** Beds of bark and clay: beside the Quantum-Nano Centre, in the rock garden and round the gathering place. */
export const BEDS: Vec2[][] = [
  [[-50.4, -29.4], [-43.1, -29.4], [-43.1, 0.9], [-47.2, 0.9], [-48.3, -13]], [[41.2, -35.2], [42.5, -35.2], [42.5, 5], [41.2, 5]],
  [[70, -42.7], [71, -41.7], [73.7, -41.2], [75.8, -41.2], [76, -44], [74.5, -44], [74.3, -46.8], [72.2, -47], [72.2, -44.8], [69.7, -44.8]], [[68.2, -50.8], [72.8, -50.8], [72.8, -49.5], [68.2, -49.5]],
  // Along the walk north of Chemistry 2
  [[113.6, -95.4], [117, -97.4], [121, -98.7], [141, -98.7], [145.5, -97], [148.4, -95.45], [143.8, -95.45], [137.7, -94.5], [113.6, -94.4]],
];
/** Bare bark along the foot of the Quantum-Nano Centre, and the grass at its south end. */
export const QNC_STRIP: Vec2[] = rect(-29.2, -29.3, -27.05, -7.6);
const QNC_GRASS: Vec2[] = rect(-29.2, -7.6, -26.9, 0.5);
/** Bark over the raised ground at the north-east corner of the rock garden. */
export const MOUND: Vec2[] = [[67.7, -49.6], [69.5, -50.9], [78.4, -50.95], [79.95, -49.95], [82.75, -45.55], [84.3, -45.4], [85.25, -44.75], [85.45, -42.7], [85.05, -40.5], [84.1, -39.1], [80.3, -37.4], [77.4, -36.8], [74.8, -38.6], [70.8, -42], [68.7, -45.8]];
/** Clay round the stones of the gathering place, and the pale walk that winds through it. */
export const CLAY: Vec2[][] = [
  [[-7.32, -210.25], [-7.57, -210.23], [-7.81, -210.06], [-8.13, -209.19], [-8.55, -206.93], [-8.6, -204.73], [-8.22, -202.36], [-7.48, -200.05], [-6.34, -197.74], [-5.02, -195.71], [-2.41, -192.92], [1.13, -190.69], [3.29, -189.93], [5.63, -189.51], [8.27, -189.6], [10.9, -190.07], [16.57, -191.98], [20.33, -192.7], [22.95, -193.11], [23.17, -193.24], [23.73, -193.81], [23.79, -194.14], [23.62, -194.44], [15.04, -201.7], [14.83, -201.81], [14.59, -201.8], [14.39, -201.69], [13.44, -200.56], [12.53, -199.77], [11.5, -199.14], [10.37, -198.67], [9.19, -198.39], [8, -198.3], [6.81, -198.39], [5.62, -198.68], [4.5, -199.14], [3.47, -199.77], [2.56, -200.56], [1.77, -201.47], [1.14, -202.51], [0.68, -203.62], [0.39, -204.81], [0.3, -206.01], [0.4, -207.2], [0.66, -208.37], [0.64, -208.56], [0.51, -208.76], [0.25, -208.88]],
  [[-3.02, -218.59], [-3.26, -218.6], [-3.43, -218.49], [-4.93, -216.22], [-6.24, -213.84], [-6.64, -212.98], [-6.66, -212.85], [-6.61, -212.69], [-6.52, -212.59], [-6.37, -212.52], [0.93, -211.2], [1.15, -211.24], [1.29, -211.38], [1.34, -211.57], [0.97, -213.64], [-2.55, -218.33], [-2.65, -218.42]],
];
/** The pale path that winds through the larger bed, with two ways out to the walk around it. */
export const CLAY_WALK: Vec2[] = [[-8.51, -207.8], [-7.61, -207.3], [-6.88, -206.72], [-6.28, -206.12], [-5.78, -205.37], [-5.54, -204.68], [-5.01, -202.75], [-4.34, -200.83], [-3.8, -199.47], [-3.81, -199.31], [-3.91, -199.14], [-6.31, -197.47], [-5.55, -196.3], [-3.25, -197.9], [-3.08, -197.94], [-2.92, -197.91], [-1.42, -196.17], [-0.66, -195.45], [0.21, -194.78], [1.68, -193.9], [1.78, -193.69], [1.74, -193.49], [0.21, -191.12], [1.07, -190.59], [1.44, -190.45], [3.17, -193.11], [3.3, -193.22], [3.46, -193.25], [3.97, -193.13], [6.91, -192.7], [7.69, -192.55], [8.34, -192.33], [9.05, -191.83], [9.65, -191.11], [10.32, -189.84], [10.94, -189.95], [11.79, -190.24], [11.46, -190.95], [10.88, -191.98], [10.08, -192.94], [9.06, -193.66], [8.05, -194.01], [6.21, -194.34], [4.23, -194.61], [3.24, -194.86], [2.51, -195.18], [1.75, -195.58], [1.01, -196.05], [0.32, -196.59], [-0.34, -197.21], [-0.99, -197.92], [-1.59, -198.69], [-2.11, -199.5], [-2.55, -200.38], [-2.94, -201.35], [-3.59, -203.24], [-4.1, -205.11], [-4.4, -205.96], [-5.11, -207.06], [-5.88, -207.84], [-6.7, -208.49], [-7.63, -209.05], [-8.22, -209.31]];
/** Lane, yard and drives round the Science Teaching Complex, Needles Hall and the back of Biology. */
const LANES: Vec2[] = [
  // North kerb from Ring Road, past the front of the Science Teaching Complex to its dock
  [-58, 47.2], [-54.3, 47.4], [-51.5, 48.2], [-46.2, 50.6], [-20.5, 61.8], [-16, 64.6], [-11, 69], [-5, 74.8], [0, 79.8], [5, 85.3], [9.5, 90.7], [13.2, 94.6], [16.3, 96.4], [19.6, 95.9], [22.4, 93.2], [23.4, 89.5],
  [34, 89.5], [34, 96.5], [41, 96.5], [41, 117.6], [28.5, 117.2], [24.6, 111.8], [22, 108.2], [20.6, 107.6], [20.5, 109.2], [22.6, 114.2], [23.4, 116.4], [18.5, 117.5],
  // Round the lawn to the court below Needles Hall
  [16, 110.8], [12.5, 104], [9.2, 100.2], [6, 98.6], [2.5, 98.6], [-1.5, 100.4], [-5.5, 104], [-10, 109.6], [-12.9, 115.5], [-13.9, 123], [-12, 140.3], [-13.2, 141.5], [-31.5, 123.8], [-31.7, 107.7],
  // Back along the walk beside its wall and round the corner to Ring Road
  [-16.8, 107.7], [-5.46, 91.1], [-3.7, 88.8], [-3.1, 87], [-4.2, 84.9], [-6.5, 82.6], [-11.5, 78.3], [-17, 74.3], [-24.2, 70.3], [-49.4, 59.3], [-52.6, 60.4], [-55, 62.2], [-56.6, 64.4], [-59.5, 66],
];
/** Middle of Ring Road past the area, from south to north, and the inner edge of the sidewalk beside it. */
const RING_LINE: Vec2[] = [[-54.7, 12.5], [-53.9, 3.6], [-54.3, -3.7], [-55.8, -12.6], [-58.5, -20.5], [-64.8, -32.2], [-71, -40.1], [-104.1, -72.7], [-201.4, -171.5], [-205.5, -175.9], [-211.6, -185.6], [-219.2, -198.6], [-223, -210.5]];
const RING_EDGE: Vec2[] = [[-216.6, -210.5], [-209.2, -196.5], [-199.8, -183], [-193, -174.2], [-184.6, -166], [-163.5, -143], [-135.8, -115.3], [-98.9, -77.9], [-65.5, -45], [-59.2, -36.8], [-27, -36.8], [-27, -29.5], [-50.6, -29.5], [-48.5, -13], [-47.4, 1.1], [-46.8, 1.1], [-46.8, 12.5]];
export const COURTS: Court[] = [
  // Drives: the lane, the way into the yard of the Quantum-Nano Centre, the yard south of Chemistry 2 and the lane down behind Earth Sciences
  { color: LANE, road: true, ring: LANES },
  { color: LANE, road: true, ring: [[-55, 11], [-14.8, 11], [-14.8, 15], [-48.5, 15], [-51.6, 36], [-55, 42.8]] },
  { color: LANE, road: true, ring: [[97.8, -48.5], [120.2, -48.5], [120.2, -52], [134, -52], [134, -47], [135.6, -45.4], [137.8, -44.6], [137.8, -41.2], [135.4, -40.2], [133.8, -38.4], [133.2, -36], [133.2, -29], [133.9, -26.2], [136, -24.4], [139.6, -23.8], [139.6, -17], [136.5, -16.6], [135, -15.4], [134.6, -14], [135.4, -12.9], [137, -12.4], [139.6, -12.4], [139.6, 9], [134.6, 9], [133.3, 11], [132.8, 14], [132.8, 18.5], [125.2, 18.5], [125.2, -9.2], [129.2, -9.2], [129.2, -15.6], [125.2, -15.6], [125.2, -36], [124.6, -37.4], [123.2, -38], [97.8, -38]] },
  // Lay-by of Ring Road in front of Needles Hall
  { color: STREET, road: true, ring: [[-98.95, -269.55], [-88.15, -281.05], [-85.9, -281.4], [-80.3, -280.7], [-94.4, -266.6]] },
  { color: STREET, road: true, ring: [[-71.2, 114], [-71.76, 116], [-73.6, 120.6], [-75.1, 124], [-75.6, 126.7], [-76.1, 129.9], [-76.8, 134.4], [-78, 139.2], [-79, 143], [-80.3, 147.1], [-81.7, 151.9], [-84.2, 159.9], [-85.6, 164.4], [-86.3, 167.9], [-86.5, 171.4], [-85.5, 172], [-79.2, 167.9], [-74.4, 151.9], [-71, 139.2], [-69, 126.7], [-67.8, 117.1]] },
  { color: STREET, road: true, ring: [[-67, 113], [-63.8, 117.1], [-64.2, 120.6], [-64.4, 124], [-64.1, 126.7], [-63.7, 129.9], [-64, 134.4], [-65, 139.2], [-66, 143], [-67.1, 147.1], [-68.6, 151.9], [-71.2, 159.9], [-72.8, 164.4], [-74.5, 167.9], [-76.3, 171.4], [-78, 174], [-80.5, 171.4], [-77.2, 159.9], [-73.4, 147.1], [-70.2, 134.4], [-68.2, 120.6]] },
  // Physical Activities Complex: bays and drive on the north side, the car park, and the dock of the Student Life Centre
  { color: LANE, road: true, ring: H([[-256, -131.2], [-231.4, -131.2], [-231.4, -122.9], [-230.6, -119.4], [-256, -119.4]]) },
  { color: LANE, road: true, ring: H([[-181.4, -20.2], [-175.9, -20.2], [-175.9, -13.8], [-181.4, -13.8]]) },
  { color: LANE, road: true, ring: H([[-176.1, 16], [-176.1, -28.6], [-163.4, -28.6], [-163.4, -20], [-151.3, -20], [-151.3, -8.3], [-144.5, -8.3], [-144.5, -2], [-162.1, -2], [-162.1, 16]]) },
  { color: SLABS, lawns: PAC_LAWNS, ring: H([[-227.5, -43.9], [-188.5, -43.9], [-188.5, -47.2], [-173.4, -47.2], [-173.4, -62.4], [-157, -62.4], [-157, -52.6], [-156.5, -52.6], [-156.5, -36.7], [-151.3, -36.7], [-151.3, -26.35], [-147.9, -26.35], [-147.9, -23.1], [-151.3, -23.1], [-151.3, -18], [-165, -18], [-165, -28.6], [-181.3, -28.6], [-181.3, -27], [-198.4, -27], [-198.4, -28.6], [-227.5, -28.6]]) },
  { color: SLABS, ring: turned(-237.2, -45.3, -232.7, -33) }, { color: SLABS, ring: turned(-237.2, -34.6, -227.4, -31.9) }, { color: SLABS, ring: turned(-254, -61.4, -245.8, -56.4) }, { color: SLABS, ring: turned(-254, -108.8, -245.8, -102.8) },
  { color: SLABS, ring: H([[-193.6, -161], [-189.4, -161], [-189.4, -140], [-183.9, -135.9], [-182.4, -135.9], [-182.4, -119.4], [-187.9, -119.4], [-187.9, -122.9], [-193.6, -122.9]]) }, { color: SLABS, ring: turned(-228.6, -160.4, -225.4, -122.9) },
  // Between both buildings: brick with concrete along its edges
  { color: SLABS, ring: [[-65, -142.1], [-74.5, -151.3], [-75.5, -151], [-86, -161], [-84.3, -164], [-82.7, -163.8], [-72.5, -154], [-62.6, -144.4]] },
  { color: BRICKS, ring: [[-70.5, -153.2], [-72.5, -154], [-62.6, -144.4], [-62.4, -145.2], [-55, -155.7], [-53.8, -155.7], [-51.2, -153.7], [-49.8, -153.7], [-40.2, -159.5], [-40, -162], [-41.2, -181.2], [-43.5, -182.2]] },
  { color: BRICKS, ring: [[-78.6, -146], [-71.2, -138.9], [-70.5, -138.9], [-66.4, -143.6], [-64.8, -141.7], [-74.5, -151.3]] },
  // Along the addition to the lower patio and the walk past it
  { color: BRICKS, ring: [[-50.6, -79.8], [-26.3, -79.8], [-26.5, -91.2], [-24, -91.2], [-24, -96.2], [-26.8, -96.2], [-26.8, -98.5], [-15.4, -98.5], [-12.4, -101], [-12.4, -106.4], [-13.9, -108], [-13.9, -149], [-14.2, -177.2], [-17.2, -211.5], [-22.2, -211.2], [-19, -176.2], [-20, -148], [-19.8, -106.4], [-27, -106.4], [-27, -101], [-32, -101], [-42.3, -93], [-45.6, -90.3]] },
  { color: SLABS, ring: strip([[-17, -100], [-17, -67]], 2.6) }, { color: SLABS, ring: strip([[-23.4, -100], [-23.4, -64]], 2.9) },
  // Sidewalk of Ring Road and the winding walks before the Student Life Centre
  { color: SETTS, ring: [...RING_EDGE, ...RING_LINE] },
  { color: SETTS, ring: strip([[-114, -90.4], [-104, -86], [-96.5, -82], [-89.5, -77.2], [-83.2, -71.2], [-78.5, -65], [-75.6, -58.6], [-74.4, -50]], 3) }, { color: SETTS, ring: strip([[-79.6, -77.7], [-90.2, -66.4]], 4.6) },
  // North front of the Quantum-Nano Centre
  { color: SLABS, ring: [[-57.2, -57.6], [-59, -55.7], [-57.9, -54.2], [-56.6, -54.2]] },
  { color: HERRINGBONE, ring: [[-50.2, -69], [-4, -69], [-4, -75], [16.5, -75], [19.6, -80], [23.2, -80], [23.2, -75.2], [28.8, -75.2], [28.8, -65.3], [34, -65.3], [34, -56], [21.8, -56], [21.8, -65.6], [-4, -65.6], [-4, -66], [-50.2, -66]] },
  { color: SLABS, ring: [[-26, -66], [-26, -62.2], [-40.5, -62.2], [-40.5, -54.2], [-22, -54.2], [-22, -66]] }, { color: SLABS, ring: rect(33, -65.3, 42.8, -57.2) },
  { color: SETTS, ring: [[23.4, -57.2], [46.5, -57.2], [50.2, -55.4], [49, -50.4], [46.2, -48], [46.2, -35.4], [37.5, -35.4], [37.5, -43.4], [23.4, -43.4]] },
  { color: HERRINGBONE, ring: [[46.5, -58.8], [61.4, -58.8], [61.4, -55.4], [50.2, -55.4], [46.5, -57.2]] },
  // West court of the Quantum-Nano Centre, and the paving on its other sides
  { color: SLABS, lawns: [QNC_GRASS], ring: [[-43, -31], [-26.9, -31], [-26.9, 2], [-14.4, 2], [-14.4, 13], [-48.5, 13], [-48.5, 1.1], [-43, 1.1]] },
  // Undercroft of Needles Hall
  { color: SLABS, ring: [[-41, 117.8], [-37.8, 117.8], [-37.8, 123.6], [-34.8, 123.6], [-34.8, 112], [-31.6, 112], [-31.5, 123.5], [-13, 141.3], [-12.9, 148], [-41, 148]] },
  { color: SLABS, ring: rect(-16, 12.7, 2.4, 14.4) }, { color: SLABS, ring: rect(0.2, 8.75, 2.4, 14.4) }, { color: SLABS, ring: rect(0.2, 8.75, 46.2, 11.4) }, { color: SLABS, ring: rect(36.4, 8.2, 41, 11.4) }, { color: SLABS, ring: rect(42.5, -37, 46.2, 11.4) }, { color: SLABS, ring: [[39, 10], [43.2, 10], [43.4, 17.5], [36.6, 17.5], [36.6, 14.6]] },
  // Walks through the rock garden, and down between Biology and Earth Sciences
  ...([[[[45, -41], [67.2, -42.6]], 2.9], [[[45, -40.2], [62.4, -22.4]], 2.8], [[[58, -27.4], [70, -34.4]], 2.4], [[[64.6, -54.4], [65.8, -45], [68.8, -35.6], [73.2, -27], [75.4, -21.6], [75.6, -15], [75.8, -8]], 3], [[[63.4, -21.4], [83, 0.4]], 3],
    [[[68.2, -16], [75.6, -16.6], [86, -14.8]], 2.6], [[[87.6, -27], [86.6, -16.6], [84, -6], [82.7, 1.6], [82.7, 20]], 2.6], [[[45, 0.3], [83, 0.1]], 2.9]] as [Vec2[], number][]).map(([line, width]): Court => ({ color: SLABS, ring: strip(line, width) })),
  // Between Mathematics & Computer, Chemistry 2 and Earth Sciences
  { color: SLABS, ring: [[49, -55.5], [61.4, -55.5], [61.4, -58.6], [65.8, -58.6], [65.8, -56], [85.5, -56], [85.5, -58.8], [88.2, -58.8], [88.2, -73.9], [90.4, -73.9], [90.4, -80], [94.4, -81.6], [96.2, -84], [96.4, -90.4], [98.4, -90.4], [98.4, -52.5], [84.4, -52.5], [84.4, -45.45], [82.8, -45.6], [80, -50], [78.5, -51], [66, -51], [63.4, -52.7], [49, -52.7]] },
  { color: 0xb8aa92, ring: [[84.2, -58.8], [65.8, -58.8], [65.8, -56], [85.5, -56], [85.5, -58.8], [88.2, -58.8], [88.2, -71.4], [84.2, -71.4]] },
  { color: SETTS, ring: strip([[70.6, -31.6], [86.6, -38.4]], 2.8) }, { color: BRICKS, ring: rect(84.4, -52.5, 92.5, -45.5) }, { color: SETTS, ring: [[84.4, -45.5], [92.5, -45.5], [92.5, -53.5], [99, -53.5], [99, -38], [93.5, -37.8], [91.2, -36.3], [90.4, -32], [89.3, -25.6], [86, -25.6], [86.6, -31], [86.2, -34.6], [83.6, -37], [84.2, -39], [85.1, -40.5], [85.5, -42.7], [85.3, -44.8]] },
  { color: SETTS, ring: [[97.8, -70.4], [97.8, -90], [98.8, -92.6], [101, -94], [106, -94], [106, -91.4], [104.2, -91], [103.4, -90], [103.4, -70.4]] }, { color: SETTS, ring: [[137.6, -94.5], [143.8, -95.4], [151.9, -95.4], [151.9, -88], [137.8, -88], [137.8, -92]] },
  { color: BRICKS, ring: [[51.2, -13.2], [51, -12], [53, -10], [54, -10], [66.8, -22.7], [67.2, -24.5], [65.2, -26.5], [64, -26.5]] },
  { color: SLABS, ring: [[-48, -187], [-45.1, -184.8], [-42.7, -182.5], [-44.9, -180.9], [-46.6, -182.7], [-48.8, -184.8]] }, { color: SETTS, ring: rect(77.8, 29.5, 95.3, 47.3) }, { color: SLABS, ring: rect(SAIL_FLOOR[0] + 0.15, SAIL_FLOOR[1] + 0.15, SAIL_FLOOR[2] - 0.15, SAIL_FLOOR[3] - 0.15) }, { color: SETTS, ring: rect(84.5, -15.2, 96.6, -9.5) }, { color: SETTS, ring: [[156.35, -58.9], [164, -58.9], [164, -47.2], [161.9, -45.2], [158.6, -46], [158.2, -49.4], [156.35, -51.4]] },
  // Along the east wall of Chemistry 2 and under the bridge, and before the east door of Earth Sciences
  { color: SETTS, ring: rect(163.2, -75.6, 168.9, -59.25) }, { color: SETTS, ring: strip([[156, -83.4], [163, -83.6], [172, -86.4]], 2.8) }, { color: SETTS, ring: rect(123.1, -15.6, 129.2, -9.2) },
  // Foot of the steps from the walk down to the south-west door of the Student Life Centre, and of the long stair of Needles Hall
  { color: SLABS, ring: turned(-88.9, -8.6, -87.8, -6.15) }, { color: SLABS, ring: rect(16.9, 157.1, 22, 162.5) },
  { color: SLABS, ring: rect(42.9, -65, 46.7, -59) }, { color: SLABS, ring: rect(87.6, -73.9, 91.8, -71.6) },
  { color: SETTS, ring: [[30, -143], [34, -143], [34, -145.2], [38.8, -145.2], [38.8, -148.5], [30, -148.5]] },
  // Round the Science Teaching Complex
  { color: HERRINGBONE, lawns: STC_LAWNS, ring: [[-56, 45], [-58, 49.5], [-46.8, 52.4], [-21.4, 63.6], [-12, 71], [-1, 81.4], [4, 86.6], [8.6, 92], [12.6, 96.2], [16.2, 98], [20.4, 97.4], [24, 94], [25, 89.6], [23.4, 89.6], [23.4, 86], [20.6, 86], [20.6, 89], [20, 91.4], [18.6, 92.9], [16.7, 93.2], [14.9, 92], [11.7, 88.7], [7.2, 83.4], [2.2, 77.9], [1.2, 73.9], [-4.6, 69.9], [-7.4, 67.6], [-18, 61.7], [-18.4, 51], [-20, 51], [-20, 46.3], [-18.4, 46.3], [-18.4, 40], [-28.2, 40], [-28.2, 29], [-26, 29], [-26, 25.2], [-37, 25.2], [-44.2, 18.4], [-45, 13], [-50, 13], [-53, 36]] },
  { color: SLABS, ring: rect(40.6, 93.8, 53.4, 95.8) },
  // Pale floor under the slanting front, the recess of the south door of Mathematics, and along the wall to the east door of Biology 1
  { color: 0xb8aa92, ring: [[10.4, 79.3], [13, 81.4], [16.7, 83.9], [18.9, 83.95], [19.1, 85.6], [19.6, 86.1], [23.4, 86.1], [23.4, 79.3]] }, { color: SLABS, ring: rect(61.4, -60.4, 65.5, -58.5) }, 
  // Walk along the west wall of Needles Hall, and the wide junction north of the Student Life Centre
  { color: SLABS, ring: strip([[-56.5, 150], [-56.6, 172], [-56.4, 195]], 2.2) },
  { color: SLABS, ring: [[-24.6, -263], [-18.6, -263], [-17.6, -249.5], [-19.4, -245.6], [-21.6, -243], [-24, -240.6], [-29.8, -246], [-30.8, -250.4]] },
  // Walk between the lane and Needles Hall, which turns the corner to the court below it, and the court before its west front
  { color: HERRINGBONE, ring: [[-60, 60], [-52, 57.4], [-48.6, 57.3], [-23.6, 68.3], [-16, 72.4], [-10, 76.6], [-4.4, 81.6], [-1.4, 85], [-1.4, 89], [-3.6, 92], [-14, 107.7], [-20.7, 107.7], [-7.4, 88], [-34.9, 69.4], [-37.6, 69], [-41.5, 67.6], [-46.5, 67], [-51, 68], [-53.4, 70.6], [-55.2, 84], [-57.6, 95.8], [-49.8, 95.8], [-47.4, 102.7], [-49.2, 107.7], [-37.8, 112.3], [-37.8, 117.4], [-51.1, 117.4], [-51.1, 147.7], [-52.2, 147.7], [-55, 152], [-61.5, 152], [-65.4, 160], [-68.4, 166], [-72.4, 174], [-79.45, 200.13], [-88, 197.23], [-80, 172], [-73, 158], [-68, 140], [-66, 122]] },
  { color: HERRINGBONE, ring: [[-67.7, 158.5], [-55.5, 193.7], [-58.45, 193.7], [-70.35, 159.4]] },
  { color: SLABS, ring: [[15.6, 157], [18.6, 157], [18.6, 160.1], [15.6, 160.1]] }, { color: SLABS, ring: [[-13.2, 141.4], [-12, 140.1], [1.6, 140.1], [1.6, 154], [-6.9, 154], [-6.9, 148]] },
];
/** Any planted island inside a court. */
export const LAWNS: Vec2[][] = [...PAC_LAWNS, ...STC_LAWNS, QNC_GRASS];

// ---- Entrances: threshold above sea level and the way the door faces, in the frame of its building ----
export interface HallEntry { b: string; at: Vec2; y: number; face: Facing; width: number; /** Reached by steps, or in the turned frame, so the ground outside has a level of its own. */ steps?: boolean; frame?: "hall" | "wing" }
export const [PAC_, SLC_, MC_, QNC_, B2_, B1_, STC_, NH_, ESC_, C2_] = ["w43250596", "w43250627", "w43250630", "w182091547", "w43250628", "w43250632", "w370204260", "w43250620", "w43250629", "w43250634"];
const turnedDoor = (b: string, u: number, v: number, y: number, face: Facing, width: number): HallEntry => ({ b, at: [u, v], y, face, width, steps: true, frame: "hall" });
/** Second and first floor of Mathematics & Computer. */
export const MC_TWO = 2.54 + D;
const MC_LOW = -1.25 + D;
export const ENTRIES: HallEntry[] = [
  turnedDoor(PAC_, -235, -47.2, PAC_DOOR, "S", 5), turnedDoor(PAC_, -185.8, -47.2, PAC_DOOR, "S", 4.9), turnedDoor(PAC_, -245.9, -105.8, PAC_DOOR, "W", 4.6), turnedDoor(PAC_, -245.9, -58.9, PAC_DOOR, "W", 4.6), turnedDoor(PAC_, -173.4, -55.2, PAC_DOOR, "E", 4.1), turnedDoor(PAC_, -234.8, -119.4, PAC_DOOR, "N", 4.6), { ...turnedDoor(PAC_, -229.62, -122.9, PAC_DOOR, "N", 1.9), steps: true }, turnedDoor(PAC_, -192.35, -132.9, PAC_DOOR, "N", 1.9), turnedDoor(PAC_, -184.1, -132.4, PAC_DOOR, "W", 4.2),
  turnedDoor(SLC_, -111.2, -1.7, SLC_FLOOR, "S", 3.6), turnedDoor(SLC_, -88.8, -7.37, PATIO, "E", 1.9), turnedDoor(SLC_, -147.9, -24.72, SLC_FLOOR, "W", 2), turnedDoor(SLC_, -144.65, -60.95, SLC_FLOOR, "W", 2), turnedDoor(SLC_, -90.4, -42.55, PATIO, "E", 3), turnedDoor(SLC_, -144.5, -5.25, DOCK, "W", 3.3), turnedDoor(SLC_, -157.74, -103.6, SLC_FLOOR, "S", 3.1),
  { b: SLC_, at: [-23.75, -106.4], y: SLC_FLOOR, face: "S", width: 4.2 }, { b: SLC_, at: [-17.7, -146.7], y: SLC_FLOOR, face: "E", width: 3.2 }, { b: SLC_, at: [-18, -175.8], y: SLC_FLOOR, face: "E", width: 3.6 }, { b: SLC_, at: [-21, -207.2], y: SLC_FLOOR, face: "E", width: 3.6 }, { b: SLC_, at: [-41.1, -175.3], y: SLC_FLOOR, face: "W", width: 3.3 }, { b: SLC_, at: [-41.25, -179.1], y: SLC_FLOOR, face: "W", width: 3.1 }, { b: SLC_, at: [-40.9, -171.4], y: SLC_FLOOR, face: "W", width: 3.1 },
  { b: MC_, at: [63.45, -60.3], y: D + 0.02, face: "S", width: 2 }, { b: MC_, at: [44.8, -65], y: MC_LOW, face: "S", width: 2.8, steps: true }, { b: MC_, at: [42.8, -68.05], y: MC_TWO, face: "W", width: 3.9, steps: true }, { b: MC_, at: [38.9, -144.24], y: MC_TWO, face: "W", width: 1.8, steps: true }, { b: MC_, at: [90.6, -84.4], y: D - 0.02, face: "E", width: 1.3, steps: true }, { b: MC_, at: [88.7, -73.9], y: WELL, face: "S", width: 1.2, steps: true },
  { b: QNC_, at: [-26.8, -33.4], y: D + 0.03, face: "W", width: 3.4 }, { b: QNC_, at: [-24, -54.2], y: D + 0.03, face: "N", width: 2.3 }, { b: QNC_, at: [35.35, -43.3], y: D + 0.03, face: "N", width: 2.1 }, { b: QNC_, at: [38.85, 8.2], y: D + 0.03, face: "S", width: 2.1 },
  { b: B2_, at: [-26.2, 27.4], y: D + 0.02, face: "W", width: 1.9 }, { b: B1_, at: [41.65, 17.5], y: D + 0.02, face: "N", width: 1.9 }, { b: B1_, at: [72.8, 19.1], y: D - 0.1, face: "E", width: 2, steps: true }, { b: B1_, at: [66.5, 85.8], y: D + 0.02, face: "E", width: 1.9 },
  { b: STC_, at: [-18.4, 43], y: D + 0.03, face: "W", width: 3.2 }, { b: STC_, at: [17.55, 79.4], y: D + 0.03, face: "S", width: 2.2 }, { b: STC_, at: [43.9, 93.8], y: D + 0.02, face: "S", width: 2.1 },
  { b: ESC_, at: [95.3, 40.2], y: D - 2.56, face: "W", width: 2.1 }, { b: ESC_, at: [77.8, 40.2], y: D - 2.56, face: "E", width: 2.1 }, { b: ESC_, at: [96.6, -10.6], y: D - 2.54, face: "W", width: 2 }, { b: ESC_, at: [108.5, -38.3], y: D - 2.57, face: "N", width: 2 }, { b: ESC_, at: [123.1, -12.55], y: D - 2.45, face: "E", width: 2.1, steps: true },
  { b: C2_, at: [144.6, -88.1], y: C2_FLOOR, face: "N", width: 2.4 }, { b: C2_, at: [156.35, -55.95], y: C2_FLOOR, face: "E", width: 2 }, { b: C2_, at: [107.75, -48.5], y: D - 2.57, face: "S", width: 1.7 }, { b: C2_, at: [157.1, -82], y: D - 1.08, face: "N", width: 1.3 },
  { b: NH_, at: [-45, 145.4], y: NH_ONE, face: "W", width: 2.4, steps: true }, { b: NH_, at: [-37.8, 114.1], y: NH_ONE, face: "W", width: 1.4, steps: true }, { b: NH_, at: [-2.6, 163.4], y: NH_ONE, face: "S", width: 1.7, steps: true }, { b: NH_, at: [-6.9, 158.45], y: NH_TWO, face: "E", width: 1.9, steps: true }, { b: NH_, at: [-36.3, 123.6], y: NH_LOW, face: "S", width: 1.9 },
];
/** Turned doors that open onto level ground, by their place in the frame. */
export const LEVEL_DOORS: Vec2[] = [[-192.35, -132.9], [-184.1, -132.4], [-90.4, -42.55], [-144.65, -60.95], [-157.74, -103.6]];

// ---- Steps ----
const HU = hall(1, 0), HV = hall(0, 1);
/** Steps in the turned frame. `way` runs down along u or v. */
const flight = (u: number, v: number, way: "u" | "-u" | "v" | "-v", width: number, landing: number, top: number, run: number, foot: number, extra: Partial<FlightSpec> = {}): FlightSpec => {
  const [x, z] = hall(u, v), k = way[0] === "-" ? -1 : 1, [dx, dz] = way.endsWith("u") ? HU : HV;
  return { x, z, dx: dx * k, dz: dz * k, width, landing, top, run, foot, ...extra };
};
/** A slope or stair from its upper end down to its lower end. */
const down = (a: Vec2, b: Vec2, width: number, landing: number, top: number, foot: number, extra: Partial<FlightSpec> = {}): FlightSpec => { const run = Math.hypot(b[0] - a[0], b[1] - a[1]); return { x: a[0], z: a[1], dx: (b[0] - a[0]) / run, dz: (b[1] - a[1]) / run, width, landing, top, run, foot, ...extra }; };
const deck = ([a, b, c, d]: Box, top: number): FlightSpec => ({ x: c, z: (b + d) / 2, dx: 1, dz: 0, width: d - b, landing: c - a, top, foot: top, run: 0.01, pale: true });
/** The long outside stair at the back of Needles Hall falls in four equal flights. */
export const NH_STAIR = { x: -0.495, z: 158.56, run: 3.449, rest: 1.227, width: 2.914, top: NH_TWO, foot: -3.14 + D };
const stairFall = (NH_STAIR.top - NH_STAIR.foot) / 4;
export const a15Flights: FlightSpec[] = [
  // Physical Activities Complex: down from the south doors to the terrace and the lower court, and beside the west door.
  // The steps to the lower court turn the corner beside the dock, where both flights cross and the higher tread counts.
  flight(-185.2, -45.34, "v", 6.8, 1.9, PAC_DOOR, 3.74, PAC_TERRACE, { paved: true }), flight(-176.335, -37.54, "v", 24.53, 0.7, PAC_TERRACE, 3.52, PAC_LOW, { paved: true }), flight(-164.07, -33.095, "-u", 8.89, 0.7, PAC_TERRACE, 3.52, PAC_LOW, { paved: true }), flight(-171.9, -55.2, "u", 6.8, 1.5, PAC_DOOR, 3.76, PAC_TERRACE, { paved: true }),
  flight(-234.95, -45.38, "v", 4.6, 1.8, PAC_DOOR, 3.71, -1.2 + D, { paved: true }), flight(-234.95, -37.72, "v", 4.6, 3.95, -1.2 + D, 3.28, PAC_LOW, { paved: true }), flight(-229.62, -126.3, "-v", 1.9, 3.3, PAC_DOOR, 5.6, -1.9 + D, { pale: true }),
  // Student Life Centre: from the upper court into the dock, and both ways down to the patio
  flight(-163.4, -24.3, "-u", 8.5, 1, SLC_FLOOR, 5.2, DOCK, { pale: true }), { x: 91.9, z: -84.4, dx: 1, dz: 0, width: 2, landing: 1.3, top: D - 0.02, run: 4.4, foot: D - 2.64 }, { x: -26.62, z: -93.77, dx: -1, dz: 0, width: 4.83, landing: 0.3, top: 0.02 + D, run: 2.1, foot: PATIO }, flight(-83.68, -7.37, "-u", 2.59, 0.2, 0.02 + D, 4.33, PATIO),
  // Mathematics & Computer: broad steps on the west side, the stair at the north corner and the way down from the rock garden
  { x: 33.47, z: -70.27, dx: -1, dz: 0, width: 9.9, landing: 9.33, top: MC_TWO, run: 4.73, foot: D, pale: true }, { x: 36.91, z: -144.5, dx: -1, dz: 0, width: 2.9, landing: 1.99, top: MC_TWO, run: 4.2, foot: D }, { x: 44.7, z: -56.6, dx: 0, dz: -1, width: 3.57, landing: 0.25, top: D + 0.02, run: 2.5, foot: MC_LOW, pale: true },
  // Its sunken door, Chemistry 2 and Earth Sciences
  { x: 91.77, z: -72.53, dx: -1, dz: 0, width: 1.88, landing: 0.3, top: -2.44 + D, run: 2.23, foot: WELL, pale: true }, { x: 155.95, z: -92.97, dx: -1, dz: 0, width: 3.57, landing: 0.4, top: -1.154 + D, run: 4.1, foot: C2_FLOOR, pale: true }, { x: 167.83, z: -57.31, dx: -1, dz: 0, width: 2.72, landing: 0.2, top: -0.721 + D, run: 3.9, foot: C2_FLOOR, pale: true }, { x: 74.7, z: 24.4, dx: 1, dz: 0, width: 2.6, landing: 0.3, top: -0.1 + D, run: 5.6, foot: -2.44 + D, paved: true },
  // Its landing is a slab of its own at the level of the door and the top step. The floor under the sail east of the Student Life Centre is another.
  { ...deck([72.8, 17.8, 74.42, 25.7], -0.1 + D), paved: true }, deck(SAIL_FLOOR, D + 0.1), { x: 124, z: -12.55, dx: 1, dz: 0, width: 2.6, landing: 0.9, top: -2.45 + D, run: 3.4, foot: -2.825 + D, ramp: true, pale: true },
  // Needles Hall: the west entrance, both ramps and the porch on Ring Road
  { x: -55.27, z: 145.43, dx: -1, dz: 0, width: 4.74, landing: 1.7, top: NH_HALF, run: 1.55, foot: D }, { x: -52.06, z: 145.43, dx: -1, dz: 0, width: 4.74, landing: 7.1, top: NH_ONE, run: 1.53, foot: NH_HALF },
  // The accessible ramp: three runs side by side that share their edges with both turns, so that they make one solid block
  down([-41.3, 116.55], [-50.3, 116.55], 1.7, 0.05, NH_ONE, NH_RAMP[0], { ramp: true, pale: true }), down([-50.3, 114.875], [-43.3, 114.875], 1.65, 0.05, NH_RAMP[0], NH_RAMP[1], { ramp: true, pale: true }), down([-43.3, 113.225], [-53.5, 113.225], 1.65, 0.05, NH_RAMP[1], D - 0.1, { ramp: true, pale: true }),
  deck([-52.3, 114.05, -50.3, 117.4], NH_RAMP[0]), deck([-41.3, 112.4, -37.8, 117.4], NH_ONE), deck([-43.3, 112.4, -41.3, 115.7], NH_RAMP[1]), { ...down([-50.7, 104.78], [-52.2, 104.13], 4.2, 2.6, NH_ENTRY, -0.29 + D), pale: true },
  // Its long stair to the library bank, and the south porch
  ...[0, 1, 2, 3].map((i): FlightSpec => ({ x: NH_STAIR.x + i * (NH_STAIR.run + NH_STAIR.rest), z: NH_STAIR.z, dx: 1, dz: 0, width: NH_STAIR.width, landing: i ? NH_STAIR.rest : 6.4, top: NH_STAIR.top - i * stairFall, run: NH_STAIR.run, foot: NH_STAIR.top - (i + 1) * stairFall, pale: true })),
  deck([-3.64, 163.4, 1.64, 166.84], NH_ONE), { x: -2.58, z: 166.86, dx: 0, dz: 1, width: 2.05, landing: 0.3, top: NH_ONE, run: 3.4, foot: D, pale: true },
];

// ---- Levels, slopes and walls ----
/** Set levels: an outline and its height above the sea. Later ones win. */
export const LEVELS: [Vec2[], number][] = [
  [turned(-227.7, -45.4, -188.7, -28.6), PAC_LOW], [turned(-198.6, -28.6, -179.8, -5.1), PAC_LOW], [turned(-188.5, -34, -167.6, -28.6), PAC_LOW], [turned(-181.2, -28.6, -176.2, -12.4), PAC_LOW],
  [turned(-188.5, -45.4, -164.2, -37.6), PAC_TERRACE], [turned(-181.9, -47.2, -173.4, -41.4), PAC_TERRACE], [turned(-168, -62.3, -164.2, -34), PAC_TERRACE], [turned(-188.5, -47.2, -181.9, -45.4), PAC_DOOR - 0.02], [turned(-174.4, -59.6, -171.9, -50.8), PAC_TERRACE],
  // Beside the lane behind Earth Sciences the walk stays level, then climbs gently to the foot of the stair
  [rect(139.6, 1, 142.1, 3.3), -2.82 + D], ...Array.from({ length: 8 }, (_, i): [Vec2[], number] => [rect(139.6, 3.3 + i / 2, 142.1, 3.8 + i / 2), -2.8 + i * 0.0225 + D]), [rect(139.6, 7.3, 142.1, 9.9), -2.62 + D],
  // The drive up from the car park north of the gym climbs at one grade
  ...Array.from({ length: 25 }, (_, i): [Vec2[], number] => [turned(-257, -131.5 - i / 2, -250.6, -131 - i / 2), 0.7 + 0.115 * Math.max(0, i / 2 - 0.75) + D]),
  [turned(-255.5, -131, -231.5, -119.5), 0.7 + D], [turned(-153.6, -62.4, -149.8, -20), D], [turned(-163.3, -28.5, -151.3, -20.1), D], [turned(-152, -27, -147.5, -22.5), D], [turned(-237.4, -34.4, -227.5, -30.6), PAC_LOW], [turned(-194, -136.6, -182, -119), PAC_DOOR - 0.02],
  // Dock of the Student Life Centre, its patio and the pit at its side door
  [H([[-176, -28.5], [-163.5, -28.5], [-163.5, -20.1], [-149.8, -20.1], [-149.8, -9.9], [-143, -9.9], [-143, -2.1], [-162.2, -2.1], [-162.2, -12.2], [-176, -12.2]]), DOCK],
  [[[-26.7, -99.7], [-26.4, -79.8], [-52, -79.8], [-46.5, -90.5], [-42, -94], [-33, -99.7]], PATIO], [turned(-90, -8.6, -84, -6.1), PATIO],
  // Sunken door of Mathematics & Computer
  [rect(87.6, -74.6, 90.3, -71.4), WELL], [rect(42.9, -65.2, 46.7, -58.9), MC_LOW], [rect(46.8, -60, 48.2, -56), D], [rect(41, -60, 42.6, -56), D],
  // Foot of the steps east of Chemistry 2
  [rect(155.2, -59.1, 164.1, -50.8), C2_FLOOR - 0.02], [rect(152, -98, 156, -95), -1.17 + D], [rect(152, -91, 156, -86.4), -1.17 + D], [[[155.4, -86], [164.6, -86], [164.6, -81], [155.4, -81]], -1.1 + D],
  // Court and doors of Needles Hall
  [[[-15, 140.6], [-12.4, 139.2], [-7.4, 139.2], [-7.2, 140.1], [1.6, 140.1], [1.6, 156.9], [-6.9, 156.9], [-6.9, 148.2]], NH_LOW], [rect(-31.6, 113, -28.6, 124), NH_LOW - 0.02], [[[-42.6, 117.7], [-37.8, 117.7], [-34.8, 112], [-31.6, 112], [-31.6, 123.6], [-12.9, 142.2], [-12.9, 148.2], [-42.6, 148.2]], NH_LOW], [rect(-43, 115.4, -37.9, 117.6), D], [rect(72.7, 17.7, 74.7, 25.8), D - 0.3],
  // Flat floors: under the bridge between Biology 1 and Earth Sciences, the yard of the Science Teaching Complex, below the steps north of the gym with their solid landing, and under the sail
  [rect(77.8, 29.5, 95.3, 47.4), D - 2.58], [[[23.4, 89.5], [41.2, 89.5], [41.2, 118.9], [36, 118.6], [28.1, 117.8], [24.1, 112]], D], [turned(-231.35, -133.6, -225.3, -121.4), -1.9 + D], [rect(...SAIL_FLOOR), D - 0.02],
  // Below landings that are solid blocks the ground stays as low as beside them, or it would climb their sides: at the top of the dock steps and at the west porch of Needles Hall
  [turned(-165, -21.2, -162.95, -19.9), DOCK], [[[-49.45, 101.4], [-52.31, 108], [-48.1, 109.83], [-45.24, 103.23]], -0.29 + D],
];
/** Even slopes with sharp edges: the outline, and the level at two points between which it falls. */
export const SLOPES: [Vec2[], Vec2, Vec2, number, number][] = [
  // From the terrace of the Physical Activities Complex up to the doors of the Student Life Centre
  [turned(-164.2, -66, -153.6, -28.6), hall(-164, -45), hall(-153.6, -45), PAC_TERRACE, D],
  // From the walk down to the north entrance of the Quantum-Nano Centre
  [rect(-26.6, -66.1, -21.9, -58.6), [-24, -66], [-24, -58.8], 0.6 + D, 0.04 + D],
  // The lawn beside the steps west of the gym, in the fall of their two flights
  [turned(-232, -45.6, -227.9, -41.6), hall(-230, -45.6), hall(-230, -41.6), 0.6 + D, -1.2 + D], [turned(-232, -41.7, -227.9, -37.7), hall(-230, -41.6), hall(-230, -37.7), -1.2 + D, -1.2 + D], [turned(-232, -37.7, -227.9, -34.2), hall(-230, -37.7), hall(-230, -34.4), -1.2 + D, PAC_LOW],
  // The lawn above the patio, level along its wall, and the lawn behind the wall beside the north entrance of the Quantum-Nano Centre
  ...([[-50, 0.05, 0.05], [-46, 0.05, 0.1], [-42, 0.06, 0.15], [-38, 0.07, 0.18], [-34, 0.07, 0.21], [-30, 0.08, 0.25]] as const).map(([x, low, high], i): [Vec2[], Vec2, Vec2, number, number] => [rect(x, -79.7, i === 5 ? -26.5 : x + 4, -75), [x, -79.3], [x, -75], low + D, high + D]),
  [rect(-21.6, -65.4, -19.5, -58.3), [-21, -65], [-21, -59], 0.59 + D, 0.76 + D], [rect(-19.5, -65.4, -18.5, -58.3), [-19, -65], [-19, -59], 0.56 + D, 0.66 + D],
  // Beside the steps down to the yard east of Chemistry 2, as far as its wall
  [rect(164, -59.2, 168, -58.4), [167.9, 0], [164, 0], -0.85 + D, C2_FLOOR - 0.04],
];
/** Banks that fall evenly, with soft edges, so that the walks over them stay gentle. */
export const BANKS: typeof SLOPES = [
  // From the rock garden down to Earth Sciences, and along the south side of Mathematics & Computer to the level court round the Egg
  [[[54, -51.5], [84, -51.5], [84, 12], [54, 12]], [56, 0], [84, 0], D, -2.24 + D], [[[84, -51.5], [94, -51.5], [94, 12], [84, 12]], [84, 0], [93, 0], -2.2 + D, -2.64 + D],
  [rect(70, 12, 84, 20), [71, 0], [83, 0], D, -2.35 + D], [rect(83.6, -58.6, 94, -44.5), [84, 0], [94, 0], -2.42 + D, -2.6 + D], [rect(83.6, -52.9, 90, -47.5), [83.4, 0], [90, 0], -2.2 + D, -2.53 + D], [rect(56, -49.4, 84, -47.8), [62.4, 0], [84, 0], D, -2.3 + D], [rect(56, -51, 84, -49.4), [64, 0], [84, 0], D, -2.36 + D], [rect(56, -52.6, 84, -51), [65.3, 0], [84.6, 0], D, -2.4 + D], [rect(60, -58.6, 86, -52.6), [66, 0], [86, 0], D, -2.45 + D],
  [rect(160.6, -80.4, 168.9, -58.8), [0, -80], [0, -59], -0.95 + D, -0.69 + D],
  [rect(87.5, -81.6, 97, -74), [91, 0], [97, 0], -2.42 + D, -2.66 + D],
  // Before the west front of Needles Hall
  [rect(-52.6, 114, -40, 154), [0, 0], [1, 0], D, D],
];
/** Hollows of paved ground that are laid shallower here, as a share of their depth, so that they do not lean. */
export const SHALLOW: [Vec2[], number][] = [[rect(-61, 40, -14.5, 80), 0.45], [rect(-61, 88, -47, 153), 0.4]];
/** Ways that climb evenly over uneven ground: the line, half its width, its level at every corner, the room beside it to ease out, and whether it also holds beside a neighbour's wall. */
export const EVEN: [Vec2[], number, number[], number?, (true | "open" | "wide")?][] = [
  [[[73, -52.1], [84, -52.1]], 0.7, [-0.93 + D, -2.27 + D], 1.1, "open"],
  // Drive on from the car park north of the gym up to the walk before the University Club
  [[[-95.5, -269.4], [-85, -280.4], [-83.6, -281.8]], 3, [0.71 + D, 1.98 + D, 2.14 + D], 1.6],
  // Beside the long stair of Needles Hall, from the walk below down to the lane
  [[[5, 167.6], [4.9, 164], [4.9, 161.5], [17.3, 161.5], [23.1, 161.3]], 1.1, [-0.94 + D, -1.2 + D, -1.4 + D, -3.08 + D, -3.24 + D], 1.6],
  // Past Needles Hall to the lane east of it, which lies in the neighbouring area
  [[[-1.6, 170.2], [22.9, 168.5]], 1.7, [D, -2.9 + D], 2.6, "wide"], [[[-1.6, 195.4], [3.8, 196], [8.1, 195.3], [11.9, 193.6], [16.4, 191.4], [22.3, 187.8]], 1.6, [-0.35 + D, -0.7 + D, -1.05 + D, -1.4 + D, -1.85 + D, -2.1 + D], 2.6, "wide"],
  // Down the bank behind the Science Teaching Complex: the lane and both walks
  [[[19.2, 113.4], [20.9, 116.3], [21.3, 122.4], [22.1, 127.3], [22.6, 134.4], [23.1, 143], [23.4, 148], [23.8, 151]], 2.9, [D, -0.38 + D, -1.01 + D, -1.58 + D, -2.39 + D, -3.35 + D, -3.68 + D, -3.77 + D], 2.4], [[[38, 141.3], [45.9, 136], [51, 134.3], [57, 134.3]], 1.7, [-3.77 + D, -2.95 + D, -2.85 + D, -3.17 + D], 3],
  [[[23.8, 118.5], [30.1, 123.1], [44.5, 131.3], [51, 134.3]], 1.7, [-0.64 + D, -1.33 + D, -2.6 + D, -2.85 + D], 2.4, "open"], [[[44.45, 112.2], [44.5, 131.3]], 2.3, [D, -2.6 + D], 3, "open"],
  [[[160, -44.5], [161, -48.4], [160.6, -51.4]], 3.4, [-1.95 + D, -2.3 + D, C2_FLOOR - 0.02]], [[[163.4, -46.2], [171.9, -50.7]], 1.1, [-1.95 + D, -0.97 + D], 1],
    // Up to the north campus: Ring Road with the walks beside it, the walk to the University Club and those north of the gym
  [[[-177.5, -147.2], [-188.9, -158.8], [-201.4, -171.5], [-211.6, -185.6], [-219.2, -198.6], [-223.6, -210]], 9, [D, 0.12 + D, 0.6 + D, 1.3 + D, 2.05 + D, 2.7 + D], 6],
  [[[-184.1, -242.4], [-183.7, -234], [-183.7, -219], [-184, -211.3], [-192, -194.2], [-195.7, -184.5], [-199.6, -177.6]], 1.7, [6 + D, 5.05 + D, 3.2 + D, 2.4 + D, 1.35 + D, 0.9 + D, 0.7 + D], 4, true],
  [[[-184, -211.3], [-166.2, -197.3]], 1.7, [2.4 + D, 0.3 + D], 4], [[[-175.1, -189.8], [-181.1, -186.2], [-194.3, -180.3], [-199.6, -177.6]], 2.6, [0.24 + D, 0.33 + D, 0.6 + D, 0.7 + D]],
  [[[-177.2, -273.1], [-161.4, -272.5], [-150.3, -271.4], [-138.2, -269.8], [-105.1, -278.2]], 1.7, [6.2 + D, 6.2 + D, 4.75 + D, 3.2 + D, 2.5 + D], 5, true],
  [[[-105.1, -278.2], [-96.3, -280.7], [-91.7, -281.5], [-85.9, -282.6], [-79.4, -281.8], [-73.2, -280.9], [-68.6, -279.9], [-65.6, -278.5], [-62.1, -276.9], [-56.2, -272.4], [-28.9, -247.3]], 1.7, [2.5 + D, 2.24 + D, 2.14 + D, 2.14 + D, 2.38 + D, 2.7 + D, 2.25 + D, 1.93 + D, 1.56 + D, 0.9 + D, 0.4 + D]],
  [[[-91.7, -281.5], [-84.4, -288.6], [-78.9, -289.7], [-73.6, -288.4]], 1.6, [2.14 + D, 2.9 + D, 3.33 + D, 3.5 + D], 2.6, true], [[[-73.7, -292.2], [-73.6, -288.4], [-73.2, -280.9]], 1.6, [4 + D, 3.5 + D, 2.7 + D], 2.6, true], [[[-73.6, -279.6], [-74.2, -269.6]], 4.5, [2.65 + D, 1.5 + D], 4], [[[-83.7, -258.6], [-65.6, -278.5]], 1.6, [0.72 + D, 1.9 + D], 1.2], [[hall(-230.3, -29.8), hall(-230.3, 8)], 1.6, [PAC_LOW, D], 5], [[hall(-214.2, -28.4), hall(-214.2, 8)], 1.6, [PAC_LOW, D], 5], [[hall(-230.3, -15.7), hall(-214.2, -15.4), hall(-200.6, -15.7)], 1.6, [-1.76 + D, -1.8 + D, PAC_LOW], 3],
  // From the walk west of the gym down to that one, in a long bend that keeps it gentle
  [[hall(-252.9, -30.3), hall(-246, -27.2), hall(-239, -22.5), hall(-233.5, -18.5), hall(-230.3, -15.7)], 1.6, [0.3 + D, -0.3 + D, -0.96 + D, -1.5 + D, -1.76 + D], 4],
  [[hall(-189, -143.4), hall(-189, -136.6)], 4.6, [0.4 + D, PAC_DOOR - 0.02], 1.4],
  // Drive down the north side of the gym
  [H([[-227, -160], [-227, -133.4]]), 1.6, [0.85 + D, -1.9 + D], 1.6],
];
/** Drives and walks that climb at one steady grade, by the middle line, the half width and the level at each end. */
export const GRADED: [Vec2[], number, number, number][] = [
  [H([[-169.1, 10.8], [-169.1, -12.2]]), 6.9, D, DOCK],
  [H([[-227, -133.6], [-227, -122.9]]), 1.6, -1.9 + D, -1.9 + D],
];
/** Ground on two levels meets at these walls. Each has a level it reaches above the higher side, and rails on top where that is the drop beside a walk. */
export const RETAINING: [Vec2, Vec2][] = ([
  [hall(-176.15, 10.8), hall(-176.15, -13.7)], [hall(-176.15, -20.3), hall(-176.15, -28.65)], [hall(-176.15, -28.65), hall(-163.4, -28.65)], [hall(-162.05, -2), hall(-162.05, 10.8)], [hall(-162.05, -2), hall(-143, -2)],
  [[1.7, 140], [1.7, 157]], [[-7, 140], [1.7, 140]], [hall(-227.8, -45.4), hall(-227.8, -37.7)], [hall(-227.8, -37.7), hall(-227.8, -34.75)],
  [[-21.7, -65.9], [-21.7, -58.4]], [[-52, -79.85], [-26.3, -79.85]], [[-42.6, 117.65], [-37.7, 117.65]],
  [hall(-163.4, -28.65), hall(-155, -28.65)], [hall(-163.4, -20), hall(-151.3, -20)], [hall(-162.1, -2), hall(-162.1, -12)],
  [hall(-188.6, -45.3), hall(-188.6, -34)], [hall(-237.75, -45.3), hall(-237.75, -34.4)], [hall(-231.4, -143.6), hall(-231.4, -125.2)],
  [[-26.55, -101.4], [-26.45, -96.3]], [[-26.4, -91.3], [-26.27, -79.65]], [hall(-88.8, -8.95), hall(-84, -8.95)], [hall(-88.8, -5.8), hall(-84, -5.8)],
  [[87.6, -71.35], [91.8, -71.35]], [[90.3, -73.55], [91.8, -73.55]], [[87.55, -73.9], [87.55, -71.55]], [[42.75, -65.2], [42.75, -56.7]], [[46.75, -65.2], [46.75, -56.7]],
  // Walls either side of the steps north of Chemistry 2
  [[151.9, -99], [151.9, -94.85]], [[151.9, -94.85], [155.9, -94.85]], [[151.9, -91.1], [155.9, -91.1]], [[151.9, -91.1], [151.9, -87.4]],
  [[160.6, -59.25], [168, -59.25]], [[164.2, -55.8], [164.2, -48.2]],
  // Along the yard of the Science Teaching Complex, where the walk beside it goes down. The wall is broad enough to cover the whole drop, so the yard and its kerb stay flat up to it.
  [[41.4, 112.1], [41.4, 118.5]],
  // Under the way from the car park north of the gym onto the landing of the steps, and on into the corner by the main doors
  [hall(-231.4, -125.2), hall(-231.4, -119.3)],
] as [Vec2, Vec2][]);

/** What sets the first of these walls apart: a fixed height above the entrances, no rail, shorter pieces where the ground falls, a wall that is drawn elsewhere, a sill to walk over, or how far it reaches on its higher side. `crown` gives the top of a solid parapet by the distance from its start. */
const DOCK_WALL = { top: 0.14 }, PARAPET = { top: 1.4 }, LAWN_WALL = { bare: true, piece: 0.8 };
export const WALL_RULES: { top?: number; bare?: boolean; piece?: number; thin?: boolean; sill?: boolean; near?: number; crown?: (s: number) => number }[] = [DOCK_WALL, DOCK_WALL, DOCK_WALL, DOCK_WALL, DOCK_WALL, PARAPET, PARAPET, LAWN_WALL, { bare: true, piece: 0.55 }, { thin: true }, { bare: true }, { thin: true }];
// Those beside the steps north of Chemistry 2 carry no rail
for (let i = 27; i < 31; i++) WALL_RULES[i] = { bare: true };
// The one between the north car park and the steps has one level top along its whole length
WALL_RULES[17] = { top: 0.86 };
WALL_RULES[RETAINING.length - 2] = { near: 1.12 };
WALL_RULES[RETAINING.length - 1] = { bare: true, sill: true };

// ---- Routes ----
type Options = { width?: number; surface?: PathSurface; court?: true };
const court = { court: true } as const;
export const ROUTES: [PathKind, Vec2[], Options?][] = [
  // Physical Activities Complex: from the Ring Road walks to the car park, the west steps and the pool door
  ["footway", [[-145.7, -157.7], [-163.4, -139.6]], { width: 2.4 }], 
  ["footway", [[-163.6, -195.2], hall(-246, -27.2), hall(-239, -22.5), hall(-233.5, -18.5), [-157.2, -169.1]], { width: 2.4 }], ["footway", [hall(-235, -33.2), hall(-226, -33.2)], court],
  ["footway", [hall(-230.4, -33.2), hall(-235, -33.2), hall(-235, -47.2)], court], ["footway", [[-133.9, -169], hall(-214.2, -30.4), hall(-187, -30.8), hall(-185.6, -47.2)], court],
  ["footway", [[-28.9, -247.3], hall(-191.3, -139), hall(-191.3, -133.6)], court], ["footway", [hall(-191.3, -135), hall(-184.8, -132.4)], court],
  // Down through the dock and up its steps
  ["footway", [[-126.8, -104.3], hall(-168.3, 9), hall(-169.8, -16), hall(-169.8, -23), hall(-168, -24.3), hall(-160, -24.3), hall(-157, -26)], court], ["footway", [hall(-168.5, -14), hall(-159.5, -14), hall(-155, -6.4), hall(-145.2, -5.25)], court], ["footway", [hall(-157, -26), hall(-153.4, -27.2), hall(-153.8, -31.8), hall(-159, -39), hall(-164.4, -55.2), hall(-173.4, -55.2)], court], ["footway", [[-102.2, -137.6], hall(-163.8, -31.3), hall(-159, -39)], court],
  ["service", [[129.3, 17.69], [130.4, 8], [131.6, -5], [131.6, -18], [130.2, -24], [129.94, -42.69]], court], ["service", [[-95.41, -268.87], [-84.4, -280.5]], court], ["service", [[-113.9, -130], hall(-172.6, -4), [-133.4, -110.3], [-137.4, -106.3]], court], ["service", [hall(-190, -9), hall(-190, -17), hall(-172.6, -17), [-113.9, -130]], court],
  // Walks that cross on the lawn south-west of the complex
  ["footway", [[172, -86.2], [166, -84.9], [162, -83.2]], court], ["footway", [[-157.2, -169.1], hall(-230.3, 8)], { width: 2.4 }], ["footway", [[-145.7, -157.7], hall(-214.2, -29.5)], { width: 2.4 }],
  // North of Mathematics & Computer
  ["footway", [[37, -214.7], [40.6, -196], [41, -176]], { width: 2.4 }], ["footway", [[4.8, -229], [3.34, -227.56], [1.28, -225.53], [-0.6, -223.6], [-2.66, -221.36], [-4.4, -219.2], [-5.96, -216.83], [-7.3, -214.4], [-8.45, -211.96], [-9.3, -209.5], [-9.75, -207.06], [-9.8, -204.6], [-9.39, -202.08], [-8.6, -199.6], [-7.4, -197.17], [-6, -195], [-3.2, -192], [0.6, -189.6], [2.99, -188.76], [5.6, -188.3], [8.36, -188.4], [11.2, -188.9], [13.93, -189.81], [16.8, -190.8], [20.55, -191.52], [23.6, -192]], { width: 2.4 }], ["footway", [[41, -176], [40.8, -164], [38.4, -154], [34.4, -147.6], [31.6, -146], [31.6, -144.5]], { width: 2.4 }],
  ["footway", [[24, -70.3], [28.7, -70.3], [33.5, -69.4], [42.8, -68.05]], court], ["footway", [[44.8, -65], [44.6, -58], [44.4, -55]], court], ["footway", [[92.3, -73.1], [88.7, -72.6]], court], ["footway", [[96.4, -84.4], [99.5, -84.4]], court],
  ["footway", [[80.4, 24.4], [82.9, 24.4]], { width: 2.4, surface: "slabs" }], ["footway", [[72.8, 19.1], [73.8, 19.9], [73.9, 23.6], [75.2, 24.4], [80.4, 24.4]], court], ["footway", [[163.9, -57.3], [162.2, -55.9], [156.4, -55.95]], court], ["footway", [[162.2, -55.9], [161.6, -48.6]], court],
  // Science Teaching Complex and Needles Hall
  ["footway", [[-47.1, 15.6], [-47.4, 26], [-49, 38], [-51.6, 46.9]], court],
  ["footway", [[-0.5, 158.56], [17.6, 158.56]], { ...court, surface: "slabs" }], ["footway", [[17.6, 158.56], [23.1, 161.1]], { ...court, surface: "slabs" }], ["footway", [[5.2, 169.8], [4.9, 164], [4.9, 161.5], [17.3, 161.5], [23.1, 161.3]], { width: 2, surface: "slabs" }], ["footway", [[-60.5, 148], [-55, 145.4], [-45, 145.4]], court], ["footway", [[-57, 113.2], [-53.5, 113.2], [-42.3, 113.2], [-42.3, 114.9], [-51.3, 114.9], [-51.3, 116.5], [-39.5, 116.5], [-38, 114.1]], court], ["footway", [[-59.5, 138.1], [-57, 113.2], [-54.2, 103.4], [-51.1, 104.6]], court],
  ["footway", [[-19.6, 120.8], [-28, 122], [-33.6, 127], [-36.3, 127], [-36.3, 123.6]], court],
];
/** Mapped lines inside the buildings, outlines of courts, doubled lines and routes drawn again above, by their two ends. */
const REPLACED: [Vec2, Vec2][] = [
  // Its own strip of asphalt cut into the pad at the east door of Earth Sciences
  [[129.3, 17.69], [129.94, -42.69]],
  [[-185, -162.7], [-145.7, -157.7]], [[26.3, -144.5], [86.8, -181.4]], [[51, -176.3], [71, -166]], [[90.6, -85.2], [103.5, -85.2]], [[89.4, -85.2], [86.5, -85.2]], [[90.6, -85.2], [89.4, -85.2]], [[106.4, -101.1], [106.4, -101.1]], [[92.3, -73.1], [89.2, -73.9]], [[63.4, -64.6], [63.2, -72]],
  [[32.9, -71.4], [35.6, -71.4]], [[32.9, -71.4], [32.9, -77.3]], [[28.7, -71.4], [32.9, -71.4]], [[33.1, -75.3], [35.1, -53.3]], [[109.6, -48.5], [109.6, -38.2]], [[-18.4, -145.2], [32.7, -145.3]], [[-6, 66.4], [-16.5, 82.9]], [[95.3, 39], [72.1, 38.9]],
  [[-47.1, 15.6], [-47.1, 15.6]], [[-47.6, 30.6], [-47.6, 30.6]], [[-5.3, 146.8], [4.6, 156.2]], [[4.6, 156.2], [4.8, 164.2]], [[4.8, 164.2], [5.2, 169.5]], [[-3.9, 159.7], [1.8, 160.1]], [[1.8, 160.1], [14.3, 160.5]], [[14.3, 160.5], [23.1, 161.1]],
  [[-107.1, -164.1], [-118.1, -152.5]], [[-93.5, -140.9], [-109.6, -156]], [[-93.5, -140.9], [-102.2, -137.6]], [[-126.8, -104.3], [-102.2, -137.6]], [[-120.1, -114.3], [-101.1, -103.2]], [[-77.4, -80.8], [-76.3, -82.1]], [[-129, -145], [-116.8, -127]], [[-116.8, -127], [-103.4, -114.5]], [[-116.8, -127], [-137.4, -106.3]],
  [[-163.6, -195.2], [-153.8, -187.6]], [[-153.8, -187.6], [-146.4, -180.8]], [[-147.1, -184.3], [-139, -193.5]], [[-148.5, -182.7], [-147.1, -184.3]], [[-115.6, -149.8], [-111.1, -154.5]], [[-111.1, -154.5], [-107.6, -158.1]], [[-107.6, -158.1], [-104.3, -161.5]], [[-146.4, -180.8], [-102.2, -137.6]], [[-51.3, 140.2], [-55, 146.4]], [[-51.3, 140.2], [-54.7, 139.4]], [[-54.7, 139.4], [-59.5, 138.1]], [[-55, 146.4], [-60.5, 148]],
  [[-35.6, -67.3], [-22.8, -60.5]], [[-4, 164.8], [-3.1, 176.2]], [[-40.2, -170.2], [-69.8, -148.3]],
  [[4.8, -229], [22.5, -190.9]], [[-50.7, 40.4], [-28.2, 46.9]],
  [[72.2, 24.6], [82.9, 24.4]],
  [[-28.9, -247.3], [-59.1, -215.4]], [[-61.6, -134.9], [-58.6, -130.8]],
  // Two mapped crossings that fan out from one point of the trail have no paint or dropped kerb
  [[-57.5, -34.7], [-72.7, -31.2]], [[-69.7, -46.3], [-72.7, -31.2]],
];
ROUTES.push(["footway", [[-146.4, -180.8], hall(-230.4, -33.2), hall(-226, -33.2), [-133.9, -169]], court], ["footway", [[-133.9, -169], [-124.8, -160.2]], court], ["footway", [[-2.6, 169.9], [-2.7, 172], [-3.1, 176.2]], { width: 2.4 }], ["footway", [[-41.1, -175.3], [-46, -166], [-53, -163.4], [-59.3, -158.9], [-64.2, -153.7], [-69.8, -148.3]], court], ["footway", [[-56.4, 151], [-56.6, 172], [-57.1, 186], [-57.3, 190]], court], ["footway", [[-44.2, -183.4], [-44.3, -178], [-46, -166]], court], ["footway", [[-41.3, -179.1], [-44.3, -178]], court], ["footway", [[-41, -171.4], [-46, -166]], court], ["footway", [[-93.5, -140.9], hall(-162.9, -31.4), hall(-168.7, -31.4)], court], ["footway", [[-50.7, 40.4], [-42, 42.4]], court], ["footway", [[-42, 42.4], [-37.6, 41.5], [-33, 43.2], [-30, 45.4], [-28.2, 46.9]], court]);
const MOVED: [Vec2, Vec2][] = [
  // Between the seats of the brick court round the Egg, clear of the bed beside it
  [[81.12, -49.35], [84.9, -51.3]], [[83.31, -45.03], [85.8, -46.9]], [[85.88, -42.7], [86.9, -44.4]],
  // The walk south of the lane keeps clear of its kerb
  [[7.54, 86.29], [9, 85.4]], [[-6.91, 72], [-5.9, 71.2]],
  // To the door at the end of the passage beside Biology 2
  [[40.4, 19.7], [41.65, 17.5]],
  // Past the racks beside Mathematics & Computer and the Science Teaching Complex
  [[34.7, -56], [31.9, -55.6]], [[-31, 46], [-30, 45.4]],
  // Clear of the east wall of the Student Life Centre, up to the north door of the gym and clear of the wall behind Chemistry 2
  [[-18.7, -175.8], [-15.6, -175.8]], [[-63.4, -142.3], [-65, -144]], [[-18.1, -145.1], [-15.4, -145.1]], [[-90.1, -244.7], [-88.6, -248.6]], [[162.4, -48.4], [161.6, -48.4]], [[163.8, -52.1], [162.5, -52.1]],
  // In the middle of the walk to the west entrance of the Student Life Centre
  [[-107.52, -85.25], [-107.5, -86.2]], [[-97.13, -83.12], [-97, -82.4]], [[-89.95, -79.13], [-89.8, -77.4]], [[-82.93, -74.38], [-83.4, -73.6]],
  // In the middle of the walk to the plaza and of the one beside Needles Hall, not along their edges
  [[-79.22, -68.8], [-80.2, -68.8]], [[-75.46, -62.12], [-76.5, -61.9]], [[-74.52, -59.53], [-75.6, -59.5]], [[-72.84, -52.64], [-74.2, -52.6]],
  // The lane beside the Science Teaching Complex keeps to its straight kerb
  [[-41.3, 55.1], [-41.5, 55.6]], [[-35.5, 57.4], [-35.8, 58]], [[-32.7, 58.6], [-33, 59.3]], [[-41, 60.6], [-40.6, 59.7]], [[-36.9, 62.8], [-36.5, 61.8]], [[-33.7, 64.5], [-33.2, 63.4]],
  // Straight crossings over Ring Road and the lane of the Science Teaching Complex, which meet at both corners
  [[-50.2, 47.2], [-51.6, 46.9]], [[-51.8, 52.2], [-52.55, 52.2]], [[-52.8, 58.2], [-53.6, 58.2]], [[-55.2, 70.5], [-55.3, 67.8]],
];

// ---- Car parks ----
export const PAC_LOT = "w130348913";
/** Mapped as car parks: the bays along the creek side of Ring Road and the yard south of the Science Teaching Complex, which are part of the street and the lane. */
const PAINTED_LOTS = new Set(["w1544714396", "w556547010"]);
export const A15_LOTS: Record<string, Vec2[]> = { [PAC_LOT]: S(H([[-198.4, -28.4], [-198.4, -6.6], [-181.3, -6.6], [-181.3, -28.4]])) };
export const A15_LOT_IDS = new Set(Object.keys(A15_LOTS));
const bays = (first: Vec2, last: Vec2, count: number, depth: Vec2, extra: Partial<BayRow> = {}): BayRow => ({ first, last, bays: count, depth, ...extra });
const across = (u: number): Vec2 => [HU[0] * u, HU[1] * u];
export const A15_ROWS: BayRow[] = [
  bays(hall(-198.2, -27.9), hall(-198.2, -7.5), 7, across(4.71)), bays(hall(-181.5, -27.9), hall(-181.5, -21.9), 2, across(-4.85), { reserved: [0] }), bays(hall(-181.5, -12.6), hall(-181.5, -6.9), 2, across(-4.85)),
];
/** Bays painted on the paving of yards, with the places where cars stand. */
export const YARD_ROWS: { row: BayRow; cars: number[] }[] = [
  // Yard west of the Quantum-Nano Centre, the dock of the Student Life Centre, the north side of the Physical Activities Complex and the yard south of the Science Teaching Complex
  { row: bays([-42.8, -25.2], [-42.8, -2.9], 8, [5.2, 0]), cars: [0, 2, 3, 5, 7] }, { row: bays(hall(-175.9, -28.2), hall(-175.9, -20.6), 3, across(4.8)), cars: [1] }, { row: bays(hall(-249.6, -131), hall(-235.2, -131), 5, [HV[0] * 5, HV[1] * 5]), cars: [3] },
  { row: bays([40.9, 101.5], [40.9, 109.6], 3, [-5.5, 0]), cars: [1] },
];

const paving = COURTS.map(({ ring, lawns, road }) => { const has = ringTest(ring); return { units: !road, on: (x: number, z: number) => has(x, z) && !lawns?.some(l => inside(x, z, l)) }; });
export const onCourt = (x: number, z: number): boolean => paving.some(c => c.on(x, z));
/** On the asphalt of a lane, yard or lay-by laid out as a court, by its place on the map. */
export const onDriveA15 = (e: number, n: number): boolean => { const [x, z] = toSite(e, n); return COURTS.some(c => c.road && inside(x, z, c.ring)); };
const onUnits = (x: number, z: number): boolean => paving.some(c => c.units && c.on(x, z));
const OUT: Record<Facing, Vec2> = { N: [0, -1], E: [1, 0], S: [0, 1], W: [-1, 0] };
/** A door in plot metres and the way out of it. */
export const doorAt = ({ at: [u, v], face, frame }: HallEntry): { p: Vec2; out: Vec2 } => {
  const to = frame === "hall" ? hall : frame === "wing" ? wing : (x: number, z: number): Vec2 => [x, z], p = to(u, v), q = to(u + OUT[face][0], v + OUT[face][1]);
  return { p, out: [q[0] - p[0], q[1] - p[1]] };
};
// Every door opens onto paving over its whole width
for (const entry of ENTRIES) {
  if (entry.steps && (entry.b !== SLC_ || entry.at[0] === -88.8)) continue;
  const { p: [x, z], out: [u, v] } = doorAt(entry), half = entry.width / 2 + 0.6, at = (d: number, s: number): Vec2 => [x + u * d - v * s, z + v * d + u * s];
  if ([0.4, 1.3, 2.2].some(d => [-half + 0.1, 0, half - 0.1].some(s => !COURTS.some(c => inside(...at(d, s), c.ring))))) { COURTS.push({ color: SLABS, ring: [at(-0.1, -half), at(2.3, -half), at(2.3, half), at(-0.1, half)] }); const has = ringTest(COURTS[COURTS.length - 1].ring); paving.push({ units: true, on: has }); }
}

export function withA15Access(world: WorldData): WorldData {
  const ends = REPLACED.map(([a, b]): [Vec2, Vec2] => [site(...a), site(...b)]), moved = MOVED.map(([a, b]): [Vec2, Vec2] => [site(...a), site(...b)]);
  const gone = (p: Path) => {
    if (p.kind !== "footway" && p.kind !== "service" && p.kind !== "crossing") return false;
    const u = p.points[0], v = p.points[p.points.length - 1];
    return ends.some(([a, b]) => near(u, a) && near(v, b) || near(u, b) && near(v, a));
  };
  const finished = (p: Path): Path => {
    if (p.kind !== "footway" && p.kind !== "sidewalk" && p.kind !== "service" && p.kind !== "crossing" || p.bridge || p.court) return p;
    const line = p.points.map(q => toSite(...q));
    // A crossing takes the paving of the walk that it leaves
    if (p.kind === "crossing") return line.every(q => insideRingRoad(...q) && inside(...q, A15_PLOT)) && !p.points.every(q => inA14(...q)) ? { ...p, surface: line[0][1] < 12 ? "setts" : "herringbone" } : p;
    // The walk south of Needles Hall carries the paving on to Ring Road
    if (line.some(q => near(q, [-46.4, 195.1], 0.3)) && p.surface === "asphalt" && line.every(q => insideRingRoad(...q))) return { ...p, surface: "slabs", width: 2.6 };
    if (line.filter(q => inside(...q, A15_PLOT)).length < line.length * 0.5 || p.points.every(q => inA14(...q))) return p;
    const spots = line.slice(1).flatMap(([x, z], i) => { const [a, b] = line[i], n = Math.max(1, Math.ceil(Math.hypot(x - a, z - b) / 0.5)); return Array.from({ length: n + 1 }, (_, k): Vec2 => [a + (x - a) * k / n, b + (z - b) * k / n]); });
    // The long sidewalk of Ring Road lies in the courts beside it
    if (p.kind === "sidewalk" && line.every(q => insideRingRoad(...q)) && spots.filter(q => onUnits(...q)).length > spots.length * 0.5) return { ...p, court: true, surface: line[0][1] < 12 ? "setts" : "herringbone" };
    if (p.kind === "service") return spots.filter(q => onCourt(...q)).length > spots.length * 0.9 ? { ...p, court: true } : p;
    if (line.filter(q => insideRingRoad(...q)).length < line.length * (p.kind === "sidewalk" ? 0.7 : 1)) return p;
    if (spots.filter(([x, z]) => [[0, 0], [0.5, 0], [-0.5, 0], [0, 0.5], [0, -0.5]].some(([u, v]) => onUnits(x + u, z + v))).length > spots.length * 0.96) return { ...p, court: true, surface: "slabs" };
    if (p.surface === "dirt" || isCampusSurface(p.surface)) return p;
    if (p.kind === "sidewalk") return { ...p, surface: line[0][1] + line[line.length - 1][1] < 24 ? "setts" : "herringbone", width: 3 };
    return { ...p, surface: line.every(([x, z]) => x > 96 && z < -77) ? "setts" : "slabs", width: p.width ?? 2.4 };
  };
  const kept = world.paths.filter(p => !gone(p)).map(p => p.points.some(q => moved.some(([a]) => near(q, a, 0.3))) ? { ...p, points: p.points.map(q => moved.find(([a]) => near(q, a, 0.3))?.[1] ?? q) } : p);
  // Paths join where they share a point, so the ends given in decimetres move onto the mapped points beside them
  // The long sidewalk of Ring Road takes the finish of each quarter it runs through, and the walk from Needles Hall is paved as far as that sidewalk
  const verge = site(-79.1, 195.3), edge = site(-80.59, 199.74), pieces = kept.flatMap((p): Path[] => {
    const i = p.kind === "sidewalk" || p.kind === "footway" ? p.points.findIndex(q => near(q, verge)) : -1; if (i <= 0 || i === p.points.length - 1) return [p];
    // The pale sidewalk ends square where the bricks beside the road begin
    return p.kind === "sidewalk" ? [{ ...p, points: [...p.points.slice(0, i), edge] }, { ...p, points: [edge, ...p.points.slice(i)] }] : [{ ...p, points: p.points.slice(0, i + 1) }, { ...p, points: p.points.slice(i) }];
  });
  const nodes = kept.flatMap(p => p.points).filter(q => inside(...toSite(...q), A15_PLOT)), snapped = (q: Vec2): Vec2 => nodes.reduce<[Vec2, number]>((best, n) => { const d = Math.hypot(n[0] - q[0], n[1] - q[1]); return d < best[1] ? [n, d] : best; }, [q, 0.25])[0];
  const routes = ROUTES.map(([kind, points, options = {}]): Path => finished({ kind, ...options, points: S(points).map(snapped) } as Path));
  return { ...world, buildings: a15Buildings(world), paths: [...pieces.map(finished), ...routes], parking: (world.parking ?? []).filter(l => !PAINTED_LOTS.has(l.id)).map((l): ParkingLot => A15_LOTS[l.id] ? { ...l, footprint: A15_LOTS[l.id], holes: undefined, surveyed: true } : l) };
}

/** Lamps here have places of their own. */
export const hasA15Lamps = (e: number, n: number): boolean => inA15(e, n);
