import type { ParkingLot, Path, PathKind, PathSurface, Vec2, WorldData } from "@wc/shared";
import type { BayRow } from "./a02Lots";
import { site, toSite, type FlightSpec } from "./a05Site";
import { BRICKS, HERRINGBONE, inA14, LANE, SETTS, SLABS, type Court, type Facing } from "./a14Site";
import { A15_DATUM as D, a15Buildings, hall, wing, type Box } from "./a15Plans";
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
export const PAC_DOOR = 0.692 + D, PAC_TERRACE = -1.133 + D, PAC_LOW = -2.8 + D, DOCK = -2.8 + D, PATIO = -1.058 + D, SLC_FLOOR = 0.05 + D, C2_FLOOR = -2.592 + D, NH_ONE = 1.677 + D, NH_HALF = 0.839 + D, NH_RAMP = 0.722 + D, NH_ENTRY = 0.191 + D, NH_LOW = -1.933 + D, NH_TWO = 5.646 + D, WELL = -3.542 + D;

// ---- Courts ----
/** Lawns inside the paving south of the Physical Activities Complex, then those west of the Science Teaching Complex and along the winding walks. */
export const PAC_LAWNS: Vec2[][] = [turned(-223, -41.2, -210, -35.6), turned(-207.2, -41.1, -199.4, -35.5), H([[-181.7, -47.2], [-173.4, -47.2], [-173.4, -51.3], [-168.2, -51.3], [-168.2, -41.7], [-181.7, -41.7]])];
/** Lawn between the walk along the slanted front of the Science Teaching Complex and the turning loop. */
const LOOP_LAWN: Vec2[] = [[1.8, 76], [18.5, 87.3], [19.1, 88.3], [17.4, 90.1], [15, 90.3], [12.8, 88.3], [6.2, 80.2], [2.4, 77.7]];
const STC_LAWNS: Vec2[][] = [[[-29, 40], [-29, 42.5], [-33.2, 42.2], [-37, 40.8], [-37, 39.5], [-33.8, 36.3], [-32.5, 36.3]], [[-46.2, 23.8], [-44.2, 24.3], [-35.5, 33.8], [-35.5, 34.8], [-39.5, 38.2], [-41, 38.2], [-43, 36.5], [-46.5, 26.2]],
  // Two strips below the row of stone seats, either side of the way down to the lane
  [[-43.9, 45.7], [-31, 51.4], [-32.25, 53.75], [-44.7, 48.3]], [[-27.6, 53.1], [-18.6, 57], [-18.6, 60], [-19.7, 59.4], [-28.3, 55.4]]];
const WALK_LAWNS: Vec2[][] = [[[-86.2, -65.8], [-86, -67.2], [-83.5, -70.2], [-81.8, -71], [-77.3, -65.2], [-75.5, -56.5], [-77.5, -57.2]], [[-103, -82.3], [-103, -83.2], [-102, -83.2], [-94, -80.5], [-89.3, -77.5], [-86.5, -75], [-86.5, -74], [-89.3, -71.3], [-91.2, -70.8]]];
const GARDEN_LAWN: Vec2[] = [[48.8, -38.8], [48.8, -40], [65.5, -41], [65.5, -32.8], [63.5, -33.2], [62, -32.2], [62, -30.8], [58.8, -29], [57.8, -29]];
/** Beds of bark and clay: beside the Quantum-Nano Centre, in the rock garden and round the gathering place. */
export const BEDS: Vec2[][] = [
  [[-51.4, -29.4], [-43.1, -29.4], [-43.1, 0.9], [-48.4, 0.8], [-49.4, -13]], [[41.2, -35.2], [42.5, -35.2], [42.5, 5], [41.2, 5]],
  [[70, -42.7], [71, -41.7], [73.7, -41.2], [75.8, -41.2], [76, -44], [74.5, -44], [74.3, -46.8], [72.2, -47], [72.2, -44.8], [69.7, -44.8]], [[68.2, -50.8], [72.8, -50.8], [72.8, -49.5], [68.2, -49.5]], [[82.7, -45.5], [84.5, -45.5], [85.5, -44.8], [85.5, -42.7], [82.7, -42.7]],
  // Along the walk north of Chemistry 2
  [[113.6, -95.4], [117, -97.4], [121, -98.7], [141, -98.7], [145.5, -97], [148.4, -95.2], [148.4, -94.4], [113.6, -94.4]],
];
/** Bare bark along the foot of the Quantum-Nano Centre, and the grass at its south end. */
export const QNC_STRIP: Vec2[] = rect(-29.2, -29.3, -27.05, -7.6);
const QNC_GRASS: Vec2[] = rect(-29.2, -7.6, -26.9, 0.5);
/** Bark over the raised ground at the north-east corner of the rock garden. */
export const MOUND: Vec2[] = [[67.7, -49.6], [69.5, -50.9], [77, -51.1], [79.4, -50], [80.9, -46.4], [82.6, -43.6], [82.8, -40.4], [80.4, -37.8], [77.4, -36.8], [74.8, -38.6], [70.8, -42], [68.7, -45.8]];
/** Clay round the stones of the gathering place, and the pale walk that winds through it. */
export const CLAY: Vec2[] = [[-7, -210.4], [-5.4, -213.6], [-3, -216.4], [0.6, -212.8], [1.4, -209.6], [1.6, -203], [4.2, -200], [8, -199], [12, -199.8], [14.6, -201.4], [21.6, -195.2], [17.2, -191.2], [11.6, -187.8], [5, -187.2], [-0.8, -189.2], [-5, -193.2], [-7.2, -198.8], [-7.7, -205]];
export const CLAY_WALKS: Vec2[][] = [[[-6.6, -207.6], [-3.8, -205.6], [-2.8, -202.4], [0, -197.4], [5.4, -192.8], [10.6, -190.8]], [[-0.4, -197.8], [-3.4, -195.2]], [[5.4, -192.8], [3.9, -189.2]]];
/** Lane, yard and drives round the Science Teaching Complex, Needles Hall and the back of Biology. */
const LANES: Vec2[] = [[-55, 45.4], [-53.8, 46.3], [-48.8, 48.5], [-46.2, 50.8], [-20.3, 62], [-13, 70], [-6.5, 75.2], [-4.7, 75.7], [5.3, 85.5], [13.2, 95.2], [16.2, 96.5], [19.5, 96], [22.5, 93.2], [23.5, 89.5], [34, 89.5], [34, 96.5], [41, 96.5], [41, 117.6], [27.8, 116.7], [21.8, 107.7], [18.3, 104.3], [22.6, 114.2], [23.4, 116.4], [18.5, 117.5], [16, 110.8], [9.8, 99.8], [2.2, 97.8], [1.8, 101], [-4, 103], [-12.8, 113.3], [-13.8, 123], [-12, 140.3], [-13.2, 141.5], [-31.5, 123.8], [-31.7, 108], [-20.5, 107.7], [-17, 102.5], [-8.2, 102.5], [-4.5, 96], [-2.2, 95.7], [-4.5, 93.5], [-7.3, 89.8], [-7, 88], [-5, 89], [-1.8, 93.5], [-0.2, 93], [0, 91.3], [-6, 85], [-6, 84], [-12, 79], [-12, 78], [-24.2, 70.3], [-48.8, 59.3], [-50.5, 59.3], [-53.8, 61.5], [-55, 62.5]];
export const COURTS: Court[] = [
  // Drives: the lane, the way into the yard of the Quantum-Nano Centre, the yard south of Chemistry 2 and the lane down behind Earth Sciences
  { color: LANE, road: true, ring: LANES },
  { color: LANE, road: true, ring: [[-55, 8], [-50.8, 8], [-50.8, 11], [-14.8, 11], [-14.8, 15], [-48.5, 15], [-51.6, 36], [-55, 42.8]] },
  { color: LANE, road: true, ring: [[97.8, -48.5], [120.2, -48.5], [120.2, -52], [134, -52], [134, -46.5], [137.2, -45.2], [138, -44], [138, -42.5], [132.4, -39.5], [132.4, -36.8], [135, -35.2], [135.2, -27.7], [135.6, -13], [139.6, -12.6], [139.6, 9], [134.2, 9], [132.8, 14], [132.8, 18.5], [125.2, 18.5], [125.2, -9.2], [129.6, -9.2], [129.6, -14.8], [125.2, -14.8], [125.2, -35], [127.2, -36.5], [127.2, -38], [126, -39.5], [123.3, -39.7], [116.8, -38], [97.8, -38]] },
  // Lay-by of Ring Road in front of Needles Hall
  { color: STREET, road: true, ring: [[-98.45, -270.75], [-88.15, -281.05], [-85.9, -281.4], [-80.3, -280.7], [-94.4, -266.6]] },
  { color: STREET, road: true, ring: [[-71.6, 114], [-72.1, 117.1], [-73.6, 120.6], [-75.1, 124], [-75.6, 126.7], [-76.1, 129.9], [-76.8, 134.4], [-78, 139.2], [-79, 143], [-80.3, 147.1], [-81.7, 151.9], [-84.2, 159.9], [-85.6, 164.4], [-86.3, 167.9], [-86.5, 171.4], [-85.5, 172], [-79.2, 167.9], [-74.4, 151.9], [-71, 139.2], [-69, 126.7], [-67.8, 117.1]] },
  { color: STREET, road: true, ring: [[-67, 113], [-63.8, 117.1], [-64.2, 120.6], [-64.4, 124], [-64.1, 126.7], [-63.7, 129.9], [-64, 134.4], [-65, 139.2], [-66, 143], [-67.1, 147.1], [-68.6, 151.9], [-71.2, 159.9], [-72.8, 164.4], [-74.5, 167.9], [-76.3, 171.4], [-78, 174], [-80.5, 171.4], [-77.2, 159.9], [-73.4, 147.1], [-70.2, 134.4], [-68.2, 120.6]] },
  // Physical Activities Complex: bays and drive on the north side, the car park, and the dock of the Student Life Centre
  { color: LANE, road: true, ring: H([[-256, -131.2], [-231.4, -131.2], [-231.4, -122.9], [-230.6, -119.4], [-256, -119.4]]) },
  { color: LANE, road: true, ring: H([[-181.4, -20.2], [-175.9, -20.2], [-175.9, -13.8], [-181.4, -13.8]]) },
  { color: LANE, road: true, ring: H([[-176.1, 12.4], [-176.1, -28.6], [-163.4, -28.6], [-163.4, -20], [-151.3, -20], [-151.3, -8.3], [-144.5, -8.3], [-144.5, -2], [-162.1, -2], [-162.1, 12.4]]) },
  { color: SLABS, lawns: PAC_LAWNS, ring: H([[-227.5, -43.9], [-190.7, -43.9], [-190.7, -47.2], [-173.4, -47.2], [-173.4, -62.4], [-157, -62.4], [-157, -52.6], [-156.5, -52.6], [-156.5, -36.7], [-151.3, -36.7], [-151.3, -26.35], [-147.9, -26.35], [-147.9, -23.1], [-151.3, -23.1], [-151.3, -20], [-163.4, -20], [-163.4, -28.6], [-227.5, -28.6]]) },
  { color: SLABS, ring: turned(-245.8, -47.2, -232.4, -45.3) }, { color: SLABS, ring: turned(-237.5, -45.3, -232.4, -30.6) }, { color: SLABS, ring: turned(-251.4, -61.4, -245.8, -56.4) }, { color: SLABS, ring: turned(-251.4, -108.2, -245.8, -103.4) },
  { color: SLABS, ring: H([[-193.6, -161], [-189.4, -161], [-189.4, -140], [-183.9, -135.9], [-182.4, -135.9], [-182.4, -119.4], [-187.9, -119.4], [-187.9, -122.9], [-193.6, -122.9]]) }, { color: SLABS, ring: turned(-228.6, -162, -225.4, -122.9) },
  // Between both buildings: brick with concrete along its edges
  { color: SLABS, ring: [[-65, -142.1], [-74.5, -151.3], [-75.5, -151], [-86, -161], [-84.3, -164], [-82.7, -163.8], [-72.5, -154], [-62.6, -144.4]] },
  { color: BRICKS, ring: [[-70.5, -153.2], [-72.5, -154], [-62.6, -144.4], [-62.4, -145.2], [-55, -155.7], [-53.8, -155.7], [-51.2, -153.7], [-49.8, -153.7], [-40.2, -159.5], [-40, -162], [-41.2, -181.2], [-43.5, -182.2]] },
  { color: BRICKS, ring: [[-78.6, -146], [-71.2, -138.9], [-70.5, -138.9], [-66.4, -143.6], [-64.8, -141.7], [-74.5, -151.3]] },
  // Along the addition to the lower patio and the walk past it
  { color: BRICKS, ring: [[-50.6, -79.8], [-26.3, -79.8], [-26.5, -91.2], [-25, -91.2], [-25, -96.2], [-26.8, -96.2], [-26.8, -98.5], [-17.8, -98.5], [-11.5, -103.7], [-11.8, -108], [-16, -108], [-16.5, -141.5], [-13.5, -141.5], [-13.8, -149], [-14.2, -177.2], [-17.2, -211.5], [-22.2, -211.2], [-19, -176.2], [-20, -148], [-19.8, -106.4], [-27, -106.4], [-27, -101], [-32, -101], [-42.3, -93], [-45.6, -90.3]] },
  { color: SLABS, ring: [[-18.5, -98.5], [-16, -99.5], [-15.7, -80], [-15.7, -68.6], [-18, -68.6], [-18.2, -80]] }, { color: SLABS, ring: [[-24.8, -98.5], [-22.2, -98.5], [-22, -80], [-24.5, -80]] }, { color: HERRINGBONE, ring: rect(-26, -80, -21.9, -68.7) },
  // Sidewalk of Ring Road and the winding walks before the Student Life Centre
  { color: SETTS, ring: [[-216, -208.5], [-215, -208.5], [-209.2, -196.5], [-199.8, -183], [-193, -174.2], [-184.6, -166], [-176, -155.5], [-163.5, -143], [-160.5, -144.5], [-158.5, -142.5], [-160.8, -140.2], [-135.8, -115.3], [-126.8, -106], [-110, -89], [-93.2, -83.3], [-81.7, -73.3], [-80.2, -73.3], [-77, -69.8], [-73.5, -62.8], [-67.7, -61.2], [-68, -59], [-72.2, -59.2], [-73, -58], [-72.7, -53], [-69.5, -47.8], [-68.5, -47.8], [-59.5, -58.8], [-58.2, -58.8], [-57.5, -57], [-66.7, -45.5], [-66.5, -43.8], [-60.2, -38], [-58.2, -37.8], [-57.2, -40], [-54.8, -40], [-54.8, -36.8], [-27, -36.8], [-27, -29.5], [-51.5, -29.5], [-51.8, -26.5], [-49.2, -12.8], [-48.2, 1], [-48.2, 8], [-50.4, 8], [-51, -9.5], [-53.2, -18], [-56, -23.7], [-60.2, -31.7], [-65.3, -38.7], [-89.3, -63.7], [-137.5, -111.6], [-184.2, -158.5], [-197.4, -172], [-205, -183], [-211.6, -193.2], [-216, -202.7]], lawns: WALK_LAWNS },
  // North front of the Quantum-Nano Centre
  { color: HERRINGBONE, ring: [[-26, -68.8], [-49.5, -68.8], [-49.5, -66], [-2, -66], [6, -67], [17.5, -65.5], [21.8, -65.5], [21.8, -59], [23.5, -58.5], [23.5, -55], [34.2, -56.2], [34.2, -57.5], [33, -58], [33, -65.2], [28.8, -65.2], [28.8, -75.2], [23.2, -75.2], [23.2, -79.5], [21.2, -80.2], [19.8, -79.8], [17, -75.5], [9.8, -73], [4.5, -73.2], [2.8, -75.5], [-4, -75], [-4.2, -68.8]] },
  { color: SLABS, ring: [[-26, -66], [-26, -62.2], [-40.5, -62.2], [-40.5, -54.2], [-22, -54.2], [-22, -66]] }, { color: SLABS, ring: rect(28.6, -75.2, 42.8, -65.2) }, { color: SLABS, ring: rect(33, -65.2, 42.8, -57.2) },
  { color: SETTS, ring: [[23.5, -55], [23.5, -43.5], [33.2, -43.5], [33.4, -43.2], [37.5, -43.2], [37.5, -35.3], [43.8, -35.3], [43.8, -35.5], [46.2, -35.5], [46, -48.2], [48.8, -50.2], [50.2, -55.5], [40.8, -55.2], [38, -56.8], [35.5, -57], [34.2, -56.2]] },
  { color: HERRINGBONE, ring: [[38.5, -57.2], [42.8, -57.2], [46.5, -56.8], [46.5, -58.6], [61.2, -58.6], [61.2, -55.5], [40.8, -55.2], [38.5, -56.2]] },
  // West court of the Quantum-Nano Centre, and the paving on its other sides
  { color: SLABS, lawns: [QNC_GRASS], ring: [[-43, -29.5], [-26.9, -29.5], [-26.9, 2], [-14.4, 2], [-14.8, 11.2], [-50.5, 10.8], [-49.2, 1], [-43, 1]] },
  // Undercroft of Needles Hall
  { color: SLABS, ring: [[-41, 117.8], [-37.8, 117.8], [-37.8, 123.6], [-34.8, 123.6], [-34.8, 112], [-31.6, 112], [-31.5, 123.5], [-13, 141.3], [-12.9, 148], [-41, 148]] },
  { color: SLABS, ring: [[-15, 14.5], [-15, 12.9], [0.2, 12.9], [0.2, 8.75], [37.2, 8.75], [37.2, 8.2], [41, 8.2], [41, 5], [42.5, 5], [42.5, -35.5], [46.5, -35.5], [46.5, -24.2], [48.2, -24.2], [48, -21.5], [46.5, -21.5], [46.2, -0.5], [79.2, -1], [79.2, -2], [63.8, -20], [64.5, -20.8], [68.5, -17.2], [74, -17.8], [74, -19.5], [72, -19.5], [73, -21.8], [73.8, -21.8], [73, -25.5], [74.5, -26.2], [76.5, -22.5], [76.5, -17.5], [84.5, -16.5], [85.2, -25.5], [87.8, -25.5], [87, -15.2], [84.5, -15.2], [77, -15], [77.2, -7.5], [82, -3.5], [83.5, -12.2], [85.2, -9.5], [84.2, 0], [83.5, 2.5], [84, 20], [81.5, 20], [81.2, 1.5], [46.2, 2], [46.2, 8], [45.6, 9.6], [44.6, 10.7], [43.6, 11.25], [41.6, 11.4], [43, 14.8], [43.4, 17.5], [36.6, 17.5], [36.6, 14.6], [38.9, 13], [38.2, 11.3], [2.4, 11.3], [2.4, 14.5]] },
  // Between Mathematics & Computer, Chemistry 2 and Earth Sciences
  { color: SLABS, ring: [[46, -36.7], [47.5, -36.7], [51, -33], [51, -32], [49.2, -32], [49.2, -30.7], [50, -30], [51.2, -30], [51.5, -31.2], [52.5, -31.2], [59.8, -23], [61, -23], [61.5, -23.5], [61.5, -25], [60.5, -25.8], [60.2, -27.2], [64.2, -29.5], [66.5, -29.5], [68.2, -30.7], [69.2, -30.7], [71, -27.7], [72.8, -27.7], [72.8, -28.8], [71.2, -30.2], [68.8, -36.5], [68, -36.8], [68, -38.8], [65.5, -47.5], [65.5, -49.2], [66.5, -50.2], [69, -51], [80.5, -51], [80.5, -49.5], [81.5, -49.5], [81.8, -46.7], [82.5, -45.7], [84.5, -45.5], [84.5, -53.5], [98, -53.5], [98, -83.2], [97.5, -90.9], [96.4, -90.2], [95, -82.2], [93, -79.8], [90.4, -79.4], [90.4, -73.9], [88.2, -73.9], [88.2, -58.8], [85.5, -58.8], [85.5, -56], [65.8, -56], [65.8, -58.6], [61.4, -58.6], [61.4, -55.5], [50.5, -55.5], [50, -53.2], [63.2, -52.7], [65, -43.5], [46.2, -42.2]], lawns: [GARDEN_LAWN] },
  { color: 0xb8aa92, ring: [[84.2, -58.8], [65.8, -58.8], [65.8, -56], [85.5, -56], [85.5, -58.8], [88.2, -58.8], [88.2, -71.4], [84.2, -71.4]] },
  { color: SETTS, ring: [[70.5, -33.2], [71.2, -30.7], [72.5, -30.7], [76.8, -33], [76.8, -34.2], [81.5, -34.2], [81.8, -36.2], [85.2, -36.2], [86.5, -34.5], [87, -28.2], [85.5, -28], [85.2, -25.5], [89.5, -25.5], [90.5, -32], [91, -36.2], [92.8, -37.7], [97.8, -38], [97.8, -53.5], [92.5, -53.5], [92.5, -45.5], [85.5, -45.5], [85.7, -40.8], [84, -38.2], [80.7, -37.2]] },
  { color: SETTS, ring: [[96.2, -83.3], [97.5, -83.3], [97.5, -90], [99, -92.3], [100, -92.3], [103.4, -92.4], [103.4, -70.5], [98, -70.2], [98, -81.7], [96.2, -81.7]] }, { color: SETTS, ring: rect(137.8, -95.4, 151.9, -88) },
  { color: BRICKS, ring: [[51.2, -13.2], [51, -12], [53, -10], [54, -10], [66.8, -22.7], [67.2, -24.5], [65.2, -26.5], [64, -26.5]] },
  { color: SLABS, ring: [[-48, -187], [-45.1, -184.8], [-42.7, -182.5], [-44.9, -180.9], [-46.6, -182.7], [-48.8, -184.8]] }, { color: SETTS, ring: rect(77.8, 29.5, 95.3, 47.3) }, { color: SETTS, ring: rect(84.5, -15.2, 96.6, -9.5) }, { color: SETTS, ring: [[156.35, -58.9], [164, -58.9], [164, -47], [160.4, -46.6], [158.1, -47.4], [158.1, -49], [157.4, -50.4], [156.35, -51.4]] },
  // Along the east wall of Chemistry 2 and under the bridge, and before the east door of Earth Sciences
  { color: SETTS, ring: rect(163.2, -75.6, 168.9, -58.8) }, { color: SETTS, ring: [[170.5, -87.6], [164.3, -85.8], [160.5, -84.9], [156, -84.8], [156, -82], [163.2, -81.9], [164.3, -83.4], [170.5, -84.7]] }, { color: SETTS, ring: [[123.1, -15.6], [125.2, -15.6], [125.2, -14.8], [129.6, -14.8], [129.6, -9.2], [125.2, -9.2], [125.2, -9.5], [123.1, -9.5]] },
  { color: SLABS, ring: rect(42.9, -65, 46.7, -59) }, { color: SLABS, ring: rect(87.6, -73.9, 91.8, -71.6) },
  { color: SETTS, ring: [[30, -143], [34, -143], [34, -145.2], [38.8, -145.2], [38.8, -148.5], [30, -148.5]] },
  // Round the Science Teaching Complex
  { color: HERRINGBONE, lawns: STC_LAWNS, ring: [[-53.8, 42.8], [-53.8, 45.3], [-52.8, 47], [-48.2, 48.3], [-45, 51], [-21, 61.5], [-17.2, 64.8], [-17.2, 66], [-7.8, 73.8], [2, 80.8], [3.5, 81], [3.5, 80], [-0.5, 77.5], [1, 75.3], [1, 74.2], [-7.8, 68], [-18, 61.8], [-18.4, 51], [-20, 51], [-20, 46.3], [-18.4, 46.3], [-18.4, 40], [-28.2, 40], [-28.2, 26.5], [-26.2, 26.5], [-26.2, 25.4], [-37, 25.2], [-44.2, 18.5], [-45, 15], [-48.4, 15], [-50.2, 35.8], [-51.8, 38.8]] },
  { color: SLABS, lawns: [LOOP_LAWN], ring: [[1, 74.2], [1, 75.3], [-0.5, 77.5], [3.5, 80], [12, 91.5], [14.4, 93.4], [18.2, 92.8], [20.6, 89.4], [23.2, 89.3], [23.2, 86.1], [19.6, 86.1]] }, { color: SLABS, ring: rect(40.6, 93.8, 53.4, 95.8) },
  // Pale floor under the slanting front, the recess of the south door of Mathematics, and along the wall to the east door of Biology 1
  { color: 0xb8aa92, ring: [[10.4, 79.3], [13, 81.4], [16.7, 83.9], [18.9, 83.95], [19.1, 85.6], [19.6, 86.1], [23.4, 86.1], [23.4, 79.3]] }, { color: SLABS, ring: rect(61.4, -60.4, 65.5, -58.5) }, { color: SLABS, ring: rect(72.8, 17.9, 74.5, 25.7) },
  // Along the west front of Needles Hall
  // Walk along the west wall of Needles Hall, and the wide junction north of the Student Life Centre
  { color: SLABS, ring: [[-57.6, 151.9], [-55.3, 151.9], [-55.7, 172], [-56.1, 186], [-56.5, 192.8], [-58.6, 185.6], [-57.9, 172]] },
  { color: SLABS, ring: [[-22.3, -261.1], [-19.7, -260.5], [-18.7, -251.6], [-17.7, -245.4], [-20.4, -247.8], [-22, -242.1], [-23.7, -240.3], [-29.3, -245.6], [-30.6, -250.5], [-24.4, -257]] },
  { color: HERRINGBONE, ring: [[-72.2, 164.5], [-69.5, 165.3], [-58.8, 193.5], [-56.2, 193.8], [-59, 184], [-66.2, 166], [-65.2, 159.8], [-61.5, 152], [-55, 152], [-52.2, 147.8], [-45, 147.8], [-45, 143], [-51.1, 143], [-51.1, 117.4], [-37.8, 117.4], [-37.8, 112.4], [-51.4, 107.3], [-47.8, 103], [-49.8, 102.5], [-51.2, 99.8], [-54, 99.5], [-55.8, 96], [-57.8, 96], [-56.5, 88.5], [-55.2, 71], [-50.5, 67.8], [-47.8, 67], [-40.5, 67.5], [-36.5, 69.5], [-34, 69.3], [-8, 87.8], [-6.8, 87.8], [-6.2, 86.5], [-6, 84], [-11.5, 79.5], [-11.5, 78.2], [-24.2, 70.2], [-49.2, 59.2], [-51.8, 60], [-55, 63.2], [-57.5, 69.8], [-64, 119.2], [-63.8, 134.5], [-65.2, 139.5], [-68.2, 151.8], [-71.8, 162.5]] },
  { color: HERRINGBONE, ring: [[-85, 197.5], [-84.8, 200], [-82.2, 200], [-81.2, 197], [-74.8, 196], [-74.8, 193.5], [-79.5, 193], [-80.2, 191], [-74.8, 172.5], [-74.2, 169], [-75.2, 169]] },
  { color: SLABS, ring: [[15.6, 157], [18.6, 157], [18.6, 160.1], [15.6, 160.1]] }, { color: SLABS, ring: [[-13.2, 141.4], [-12, 140.1], [1.6, 140.1], [1.6, 154], [-6.9, 154], [-6.9, 148]] }, { color: SLABS, ring: rect(-3.7, 170.2, 1.7, 171.8) },
];
/** Any planted island inside a court. */
export const LAWNS: Vec2[][] = [...PAC_LAWNS, ...STC_LAWNS, ...WALK_LAWNS, QNC_GRASS, GARDEN_LAWN, LOOP_LAWN];

// ---- Entrances: threshold above sea level and the way the door faces, in the frame of its building ----
export interface HallEntry { b: string; at: Vec2; y: number; face: Facing; width: number; /** Reached by steps, or in the turned frame, so the ground outside has a level of its own. */ steps?: boolean; frame?: "hall" | "wing" }
export const [PAC_, SLC_, MC_, QNC_, B2_, B1_, STC_, NH_, ESC_, C2_] = ["w43250596", "w43250627", "w43250630", "w182091547", "w43250628", "w43250632", "w370204260", "w43250620", "w43250629", "w43250634"];
const turnedDoor = (b: string, u: number, v: number, y: number, face: Facing, width: number): HallEntry => ({ b, at: [u, v], y, face, width, steps: true, frame: "hall" });
/** Second and first floor of Mathematics & Computer. */
export const MC_TWO = 2.54 + D;
const MC_LOW = -1.25 + D;
export const ENTRIES: HallEntry[] = [
  turnedDoor(PAC_, -235, -47.2, PAC_DOOR, "S", 5), turnedDoor(PAC_, -185.8, -47.2, PAC_DOOR, "S", 4.9), turnedDoor(PAC_, -245.9, -105.8, PAC_DOOR, "W", 4.6), turnedDoor(PAC_, -245.9, -58.9, PAC_DOOR, "W", 4.6), turnedDoor(PAC_, -173.4, -55.2, PAC_DOOR, "E", 4.1), turnedDoor(PAC_, -234.8, -119.4, PAC_DOOR, "N", 4.6), turnedDoor(PAC_, -192.35, -132.9, PAC_DOOR, "N", 1.9), turnedDoor(PAC_, -184.1, -132.4, PAC_DOOR, "W", 4.2),
  turnedDoor(SLC_, -111.2, -1.7, SLC_FLOOR, "S", 3.6), turnedDoor(SLC_, -88.8, -7.37, PATIO, "E", 1.9), turnedDoor(SLC_, -147.9, -24.72, SLC_FLOOR, "W", 2), turnedDoor(SLC_, -144.65, -60.95, SLC_FLOOR, "W", 2), turnedDoor(SLC_, -90.4, -42.55, PATIO, "E", 3), turnedDoor(SLC_, -144.5, -5.25, DOCK, "W", 3.3), turnedDoor(SLC_, -157.74, -103.6, SLC_FLOOR, "S", 3.1),
  { b: SLC_, at: [-23.75, -106.4], y: SLC_FLOOR, face: "S", width: 4.2 }, { b: SLC_, at: [-17.7, -146.7], y: SLC_FLOOR, face: "E", width: 3.2 }, { b: SLC_, at: [-18, -175.8], y: SLC_FLOOR, face: "E", width: 3.6 }, { b: SLC_, at: [-21, -207.2], y: SLC_FLOOR, face: "E", width: 3.6 }, { b: SLC_, at: [-41.1, -175.3], y: SLC_FLOOR, face: "W", width: 3.3 }, { b: SLC_, at: [-41.25, -179.1], y: SLC_FLOOR, face: "W", width: 3.1 }, { b: SLC_, at: [-40.9, -171.4], y: SLC_FLOOR, face: "W", width: 3.1 },
  { b: MC_, at: [63.45, -60.3], y: D + 0.02, face: "S", width: 2 }, { b: MC_, at: [44.8, -65], y: MC_LOW, face: "S", width: 2.8, steps: true }, { b: MC_, at: [42.8, -68.05], y: MC_TWO, face: "W", width: 3.9, steps: true }, { b: MC_, at: [38.9, -144.24], y: MC_TWO, face: "W", width: 1.8, steps: true }, { b: MC_, at: [90.6, -84.4], y: D - 0.02, face: "E", width: 1.3, steps: true }, { b: MC_, at: [88.7, -73.9], y: WELL, face: "S", width: 1.2, steps: true },
  { b: QNC_, at: [-26.8, -33.4], y: D + 0.03, face: "W", width: 3.4 }, { b: QNC_, at: [-24, -54.2], y: D + 0.03, face: "N", width: 2.3 }, { b: QNC_, at: [35.35, -43.3], y: D + 0.03, face: "N", width: 2.1 }, { b: QNC_, at: [38.85, 8.2], y: D + 0.03, face: "S", width: 2.1 },
  { b: B2_, at: [-26.2, 27.4], y: D + 0.02, face: "W", width: 1.9 }, { b: B1_, at: [41.65, 17.5], y: D + 0.02, face: "N", width: 1.9 }, { b: B1_, at: [72.8, 19.1], y: D - 0.1, face: "E", width: 2, steps: true }, { b: B1_, at: [66.5, 85.8], y: D + 0.02, face: "E", width: 1.9 },
  { b: STC_, at: [-18.4, 43], y: D + 0.03, face: "W", width: 3.2 }, { b: STC_, at: [17.55, 79.4], y: D + 0.03, face: "S", width: 2.2 }, { b: STC_, at: [43.9, 93.8], y: D + 0.02, face: "S", width: 2.1 },
  { b: ESC_, at: [95.3, 40.2], y: D - 2.56, face: "W", width: 2.1 }, { b: ESC_, at: [96.6, -10.6], y: D - 2.54, face: "W", width: 2 }, { b: ESC_, at: [108.5, -38.3], y: D - 2.57, face: "N", width: 2 }, { b: ESC_, at: [123.1, -12.55], y: D - 2.45, face: "E", width: 2.1, steps: true },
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
  flight(-185.2, -45.34, "v", 6.8, 1.9, PAC_DOOR, 3.74, PAC_TERRACE, { paved: true }), flight(-176.335, -37.54, "v", 24.53, 0.3, PAC_TERRACE, 3.52, PAC_LOW, { paved: true }), flight(-164.07, -33.095, "-u", 8.89, 0.3, PAC_TERRACE, 3.52, PAC_LOW, { paved: true }), flight(-171.9, -55.2, "u", 6.8, 1.5, PAC_DOOR, 3.76, PAC_TERRACE, { paved: true }),
  flight(-234.95, -45.38, "v", 4.6, 1.8, PAC_DOOR, 3.71, -1.2 + D, { paved: true }), flight(-234.95, -37.72, "v", 4.6, 3.95, -1.2 + D, 3.28, PAC_LOW, { paved: true }), flight(-229.62, -126.3, "-v", 1.9, 3.3, PAC_DOOR, 5.6, -1.9 + D, { pale: true }),
  // Student Life Centre: from the upper court into the dock, and both ways down to the patio
  flight(-163.4, -24.3, "-u", 8.5, 0.3, SLC_FLOOR, 5.2, DOCK, { pale: true }), { x: 91.9, z: -84.4, dx: 1, dz: 0, width: 2, landing: 1.3, top: D - 0.02, run: 4.4, foot: D - 2.64 }, { x: -26.62, z: -93.77, dx: -1, dz: 0, width: 4.83, landing: 0.3, top: 0.02 + D, run: 2.1, foot: PATIO }, flight(-83.68, -7.37, "-u", 2.59, 0.2, 0.02 + D, 4.33, PATIO),
  // Mathematics & Computer: broad steps on the west side, the stair at the north corner and the way down from the rock garden
  { x: 33.47, z: -70.27, dx: -1, dz: 0, width: 9.9, landing: 9.33, top: MC_TWO, run: 4.73, foot: D, pale: true }, { x: 36.91, z: -144.5, dx: -1, dz: 0, width: 2.9, landing: 1.99, top: MC_TWO, run: 4.2, foot: D }, { x: 44.7, z: -56.6, dx: 0, dz: -1, width: 3.57, landing: 0.25, top: D + 0.02, run: 2.5, foot: MC_LOW, pale: true },
  // Its sunken door, Chemistry 2 and Earth Sciences
  { x: 91.77, z: -72.53, dx: -1, dz: 0, width: 1.88, landing: 0.3, top: -2.44 + D, run: 2.23, foot: WELL, pale: true }, { x: 155.95, z: -92.97, dx: -1, dz: 0, width: 3.57, landing: 0.4, top: -1.154 + D, run: 4.1, foot: C2_FLOOR, pale: true }, { x: 167.83, z: -57.31, dx: -1, dz: 0, width: 2.72, landing: 0.2, top: -0.721 + D, run: 3.9, foot: C2_FLOOR, pale: true }, { x: 74.7, z: 24.4, dx: 1, dz: 0, width: 2.6, landing: 0.3, top: -0.1 + D, run: 5.6, foot: -2.44 + D, paved: true }, { x: 124, z: -12.55, dx: 1, dz: 0, width: 2.6, landing: 0.9, top: -2.45 + D, run: 3.4, foot: -2.825 + D, ramp: true, pale: true },
  // Needles Hall: the west entrance, both ramps and the porch on Ring Road
  { x: -55.27, z: 145.43, dx: -1, dz: 0, width: 4.74, landing: 1.7, top: NH_HALF, run: 1.55, foot: D }, { x: -52.06, z: 145.43, dx: -1, dz: 0, width: 4.74, landing: 7.1, top: NH_ONE, run: 1.53, foot: NH_HALF },
  down([-45.16, 110.45], [-55.25, 113.5], 1.6, 0.05, NH_ENTRY, -0.13 + D, { ramp: true, pale: true }), down([-50.12, 113.75], [-45.16, 112.2], 1.5, 0.05, NH_RAMP, NH_ENTRY, { ramp: true, pale: true }), down([-41.27, 113.35], [-50.12, 115.6], 1.65, 0.05, NH_ONE, NH_RAMP, { ramp: true, pale: true }),
  deck([-52.12, 112.97, -50.1, 116.43], NH_RAMP), deck([-41.3, 112.3, -37.8, 115.7], NH_ONE), deck([-45.3, 109.8, -43.4, 112.9], NH_ENTRY), { ...down([-50.7, 104.78], [-52.2, 104.13], 4.2, 2.6, NH_ENTRY, -0.29 + D), pale: true },
  // Its long stair to the library bank, and the south porch
  ...[0, 1, 2, 3].map((i): FlightSpec => ({ x: NH_STAIR.x + i * (NH_STAIR.run + NH_STAIR.rest), z: NH_STAIR.z, dx: 1, dz: 0, width: NH_STAIR.width, landing: i ? NH_STAIR.rest : 6.4, top: NH_STAIR.top - i * stairFall, run: NH_STAIR.run, foot: NH_STAIR.top - (i + 1) * stairFall, pale: true })),
  deck([-3.64, 163.4, 1.64, 166.84], NH_ONE), { x: -2.58, z: 166.86, dx: 0, dz: 1, width: 2.05, landing: 0.3, top: NH_ONE, run: 3.4, foot: D, pale: true },
];

// ---- Levels, slopes and walls ----
/** Set levels: an outline and its height above the sea. Later ones win. */
export const LEVELS: [Vec2[], number][] = [
  [turned(-227.7, -45.4, -188.7, -28.6), PAC_LOW], [turned(-198.6, -28.6, -179.8, -5.1), PAC_LOW], [turned(-188.5, -34, -167.6, -28.6), PAC_LOW], [turned(-181.2, -28.6, -176.2, -12.4), PAC_LOW],
  [turned(-188.5, -45.4, -164.2, -37.6), PAC_TERRACE], [turned(-181.9, -47.2, -173.4, -41.4), PAC_TERRACE], [turned(-168, -62.3, -164.2, -34), PAC_TERRACE], [turned(-188.5, -47.2, -181.9, -45.4), PAC_DOOR - 0.02], [turned(-173.4, -58.6, -172, -51.8), PAC_DOOR - 0.02],
  [turned(-153.6, -62.4, -149.8, -20), D], [turned(-163.3, -28.5, -151.3, -20.1), D], [turned(-152, -27, -147.5, -22.5), D], [turned(-237.4, -34.4, -227.5, -30.6), PAC_LOW], [turned(-194, -136.6, -182, -119), PAC_DOOR - 0.02],
  // Dock of the Student Life Centre, its patio and the pit at its side door
  [H([[-176, -28.5], [-163.5, -28.5], [-163.5, -20.1], [-149.8, -20.1], [-149.8, -9.9], [-143, -9.9], [-143, -2.1], [-162.2, -2.1], [-162.2, -12.2], [-176, -12.2]]), DOCK],
  [[[-26.7, -99.7], [-26.4, -79.8], [-52, -79.8], [-46.5, -90.5], [-42, -94], [-33, -99.7]], PATIO], [turned(-90, -8.6, -84, -6.1), PATIO],
  // Sunken door of Mathematics & Computer
  [rect(87.6, -74.6, 90.4, -71.6), WELL], [rect(42.9, -65.2, 46.7, -58.9), MC_LOW], [rect(46.8, -60, 48.2, -56), D], [rect(41, -60, 42.6, -56), D],
  // Foot of the steps east of Chemistry 2
  [rect(155.2, -60, 164.1, -50.8), C2_FLOOR - 0.02], [rect(152, -98, 156, -95), -1.17 + D], [rect(152, -91, 156, -86.4), -1.17 + D], [[[155.4, -86], [164.6, -86], [164.6, -81], [155.4, -81]], -1.1 + D],
  // Court and doors of Needles Hall
  [[[-15, 140.6], [-12.4, 139.2], [-7.4, 139.2], [-7.2, 140.1], [1.6, 140.1], [1.6, 156.9], [-6.9, 156.9], [-6.9, 148.2]], NH_LOW], [rect(-31.6, 113, -28.6, 124), NH_LOW - 0.02], [[[-42.6, 117.7], [-37.8, 117.7], [-34.8, 112], [-31.6, 112], [-31.6, 123.6], [-12.9, 142.2], [-12.9, 148.2], [-42.6, 148.2]], NH_LOW], [rect(-43, 115.4, -37.9, 117.6), D], [rect(72.7, 17.7, 74.7, 25.8), D - 0.12],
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
  [[[-97.2, -267.7], [-87.3, -277.8], [-84, -281.2]], 3, [1.19 + D, 2.45 + D, 2.62 + D], 1.6],
  // Beside the long stair of Needles Hall, from the walk below down to the lane
  [[[5, 167.6], [4.9, 164], [4.9, 161.5], [17.3, 161.5], [23.1, 161.3]], 1.1, [-0.94 + D, -1.2 + D, -1.4 + D, -3.08 + D, -3.24 + D], 1.6],
  // Past Needles Hall to the lane east of it, which lies in the neighbouring area
  [[[-1.6, 170.2], [22.9, 168.5]], 1.7, [D, -2.9 + D], 2.6, "wide"], [[[-1.6, 195.4], [3.8, 196], [8.1, 195.3], [11.9, 193.6], [16.4, 191.4], [22.3, 187.8]], 1.6, [-0.35 + D, -0.7 + D, -1.05 + D, -1.4 + D, -1.85 + D, -2.1 + D], 2.6, "wide"],
  // Down the bank behind the Science Teaching Complex: the lane and both walks
  [[[19.2, 113.4], [20.9, 116.3], [21.3, 122.4], [22.1, 127.3], [22.6, 134.4], [23.1, 143], [23.4, 148], [23.8, 151]], 2.9, [D, -0.38 + D, -1.01 + D, -1.58 + D, -2.39 + D, -3.35 + D, -3.68 + D, -3.77 + D], 5], [[[38, 141.3], [45.9, 136], [51, 134.3], [57, 134.3]], 1.7, [-3.77 + D, -2.95 + D, -2.85 + D, -3.17 + D], 3],
  [[[23.8, 118.5], [30.1, 123.1], [44.5, 131.3], [51, 134.3]], 1.7, [-0.64 + D, -1.33 + D, -2.6 + D, -2.85 + D], 2.4, "open"], [[[44.45, 112.2], [44.5, 131.3]], 2.3, [D, -2.6 + D], 3, "open"],
  [[[160, -44.5], [161, -48.4], [160.6, -51.4]], 3.4, [-1.95 + D, -2.3 + D, C2_FLOOR - 0.02]], [[[162.4, -45.7], [171.9, -50.7]], 1.1, [-2 + D, -0.95 + D], 1.4],
    // Up to the north campus: Ring Road with the walks beside it, the walk to the University Club and those north of the gym
  [[[-177.5, -147.2], [-188.9, -158.8], [-201.4, -171.5], [-211.6, -185.6], [-219.2, -198.6], [-223.6, -210]], 9, [D, 0.12 + D, 0.6 + D, 1.3 + D, 2.05 + D, 2.7 + D], 6],
  [[[-184.1, -242.4], [-183.7, -234], [-183.7, -219], [-184, -211.3], [-192, -194.2], [-195.7, -184.5], [-199.6, -177.6]], 1.7, [6 + D, 5.05 + D, 3.2 + D, 2.4 + D, 1.35 + D, 0.95 + D, 0.8 + D], 4, true],
  [[[-184, -211.3], [-166.2, -197.3]], 1.7, [2.4 + D, 0.3 + D], 4], [[[-175.1, -189.8], [-181.1, -186.2], [-194.3, -180.3], [-199.6, -177.6]], 2.6, [0.24 + D, 0.33 + D, 0.68 + D, 0.8 + D]],
  [[[-177.2, -273.1], [-161.4, -272.5], [-150.3, -271.4], [-138.2, -269.8], [-105.1, -278.2]], 1.7, [6.2 + D, 6.2 + D, 4.75 + D, 3.2 + D, 2.5 + D], 5, true],
  [[[-105.1, -278.2], [-96.3, -280.7], [-91.7, -281.5], [-85.9, -282.6], [-79.4, -281.8], [-73.2, -280.9], [-68.6, -279.9], [-65.6, -278.5], [-62.1, -276.9], [-56.2, -272.4], [-28.9, -247.3]], 1.7, [2.5 + D, 2.55 + D, 2.6 + D, 2.65 + D, 2.7 + D, 2.7 + D, 2.4 + D, 2.13 + D, 1.78 + D, 1.2 + D, 0.4 + D]],
  [[[-91.7, -281.5], [-84.4, -288.6], [-78.9, -289.7], [-73.6, -288.4]], 1.6, [2.6 + D, 3.15 + D, 3.4 + D, 3.5 + D], 2.6, true], [[[-73.7, -292.2], [-73.6, -288.4], [-73.2, -280.9]], 1.6, [4 + D, 3.5 + D, 2.7 + D], 2.6, true], [[[-73.6, -279.6], [-74.2, -269.6]], 4.5, [2.65 + D, 1.5 + D], 4], [[[-83.7, -258.6], [-65.6, -278.5]], 1.6, [0.72 + D, 2.15 + D]], [[hall(-230.3, -15.7), hall(-230.3, 8)], 1.6, [-2.58 + D, D], 5],
  [[hall(-189, -143.4), hall(-189, -136.6)], 4.6, [0.4 + D, PAC_DOOR - 0.02], 1.4],
  // Drive down the north side of the gym
  [H([[-227, -158], [-227, -132.8]]), 1.6, [1.2 + D, -1.86 + D], 1.6],
];
/** Drives and walks that climb at one steady grade, by the middle line, the half width and the level at each end. */
export const GRADED: [Vec2[], number, number, number][] = [
  [H([[-169.1, 10.8], [-169.1, -12.2]]), 6.9, D, DOCK], [H([[-253.4, -31.2], [-240, -32.4], [-229, -33]]), 2.4, 0.3 + D, PAC_LOW], [H([[-230.4, -16.5], [-230.4, 4]]), 1.8, PAC_LOW + 0.1, D], [H([[-214.2, -16.5], [-214.2, 4]]), 1.8, PAC_LOW + 0.1, D],
  [H([[-227, -132.8], [-227, -122.9]]), 1.6, -1.9 + D, -2.2 + D],
];
/** Ground on two levels meets at these walls. Each has a level it reaches above the higher side, and rails on top where that is the drop beside a walk. */
export const RETAINING: [Vec2, Vec2][] = ([
  [hall(-176.15, 10.8), hall(-176.15, -13.7)], [hall(-176.15, -20.3), hall(-176.15, -28.65)], [hall(-176.15, -28.65), hall(-163.4, -28.65)], [hall(-162.05, -2), hall(-162.05, 10.8)], [hall(-162.05, -2), hall(-143, -2)],
  [[1.7, 140], [1.7, 157]], [[-7, 140], [1.7, 140]], [hall(-227.8, -45.4), hall(-227.8, -37.7)], [hall(-227.8, -37.7), hall(-227.8, -34.4)],
  [[-21.7, -65.9], [-21.7, -58.4]], [[-52, -79.85], [-26.3, -79.85]], [[-42.6, 117.65], [-37.7, 117.65]],
  [hall(-163.4, -28.65), hall(-155, -28.65)], [hall(-163.4, -20), hall(-151.3, -20)], [hall(-162.1, -2), hall(-162.1, -6)],
  [hall(-188.6, -45.3), hall(-188.6, -34)], [hall(-237.75, -45.3), hall(-237.75, -34.4)], [hall(-231.4, -143.6), hall(-231.4, -125.2)],
  [[-26.5, -99.8], [-26.45, -96.3]], [[-26.4, -91.3], [-26.27, -79.65]], [hall(-88.8, -8.95), hall(-84, -8.95)], [hall(-88.8, -5.8), hall(-84, -5.8)],
  [[87.6, -71.35], [91.8, -71.35]], [[90.3, -73.55], [91.8, -73.55]], [[87.55, -73.9], [87.55, -71.55]], [[42.75, -65.2], [42.75, -56.7]], [[46.75, -65.2], [46.75, -56.7]],
  // Walls either side of the steps north of Chemistry 2
  [[151.9, -98], [151.9, -94.85]], [[151.9, -94.85], [155.9, -94.85]], [[151.9, -91.1], [155.9, -91.1]], [[151.9, -91.1], [151.9, -88.1]],
  [[160.6, -58.95], [168, -58.95]], [[164.2, -55.8], [164.2, -49.5]],
] as [Vec2, Vec2][]);

/** What sets the first of these walls apart: a fixed height above the entrances, no rail, shorter pieces where the ground falls, or a wall that is drawn elsewhere. `crown` gives the top of a solid parapet by the distance from its start. */
const DOCK_WALL = { top: 0.14 }, PARAPET = { top: 1.4 }, LAWN_WALL = { bare: true, piece: 0.8 };
export const WALL_RULES: { top?: number; bare?: boolean; piece?: number; thin?: boolean; crown?: (s: number) => number }[] = [DOCK_WALL, DOCK_WALL, DOCK_WALL, DOCK_WALL, DOCK_WALL, PARAPET, PARAPET, LAWN_WALL, { bare: true, piece: 0.55 }, { thin: true }, { bare: true }, { thin: true }];
// Those beside the steps north of Chemistry 2 carry no rail
for (let i = 27; i < 31; i++) WALL_RULES[i] = { bare: true };
// The one between the north car park and the steps climbs along the walk, then stays level
WALL_RULES[17] = { piece: 1.2, crown: s => Math.min(1.35, 0.03 + s * 0.127) };

// ---- Routes ----
type Options = { width?: number; surface?: PathSurface; court?: true };
const court = { court: true } as const;
export const ROUTES: [PathKind, Vec2[], Options?][] = [
  // Physical Activities Complex: from the Ring Road walks to the car park, the west steps and the pool door
  ["footway", [[-145.7, -157.7], [-148.4, -158], [-159.4, -144.4]], { width: 2 }], ["footway", [[-135.6, -148.7], [-148.6, -134.4]], { width: 1.8 }],
  ["footway", [[-163.6, -195.2], hall(-240, -32.4), hall(-229, -33)], { width: 2.4 }], ["footway", [hall(-229, -33), hall(-226, -31.4), [-133.9, -169]], court],
  ["footway", [hall(-229, -33), hall(-235, -33), hall(-235, -47.2)], court], ["footway", [[-133.9, -169], hall(-214.2, -30.4), hall(-187, -30.8), hall(-185.6, -47.2)], court],
  ["footway", [[-28.9, -247.3], hall(-191.3, -139), hall(-191.3, -133.6)], court], ["footway", [hall(-191.3, -135), hall(-184.8, -132.4)], court],
  // Down through the dock and up its steps
  ["footway", [[-126.8, -104.3], hall(-168.3, 9), hall(-169.8, -16), hall(-169.8, -23), hall(-168, -24.3), hall(-160, -24.3), hall(-157, -26)], court], ["footway", [hall(-168.5, -8.1), hall(-161.5, -8.1), hall(-156, -4.4), hall(-145.2, -5.25)], court], ["footway", [hall(-157, -26), hall(-153.4, -27.2), hall(-153.8, -31.8), hall(-159, -39), hall(-164.4, -55.2), hall(-173.4, -55.2)], court], ["footway", [[-102.2, -137.6], hall(-163.8, -31.3), hall(-159, -39)], court],
  ["service", [[-95.8, -269.1], [-84.4, -280.5]], court], ["service", [[-113.9, -130], hall(-172.6, -4), [-133.4, -110.3], [-137.4, -106.3]], court], ["service", [hall(-190, -9), hall(-190, -17), hall(-172.6, -17), [-113.9, -130]], court],
  // Walks that cross on the lawn south-west of the complex
  ["footway", [[172, -86.2], [166, -84.9], [162, -83.2]], court], ["footway", [[-157.2, -169.1], hall(-230.3, 8)], { width: 2.4 }], ["footway", [[-145.7, -157.7], hall(-214.2, -29.5)], { width: 2.4 }],
  // North of Mathematics & Computer
  ["footway", [[37, -214.7], [40.6, -196], [41, -176]], { width: 2.4 }], ["footway", [[4.8, -229], [-1.4, -222.9], [-5.2, -217.3], [-7.5, -211.5], [-9.2, -205.1], [-8.9, -198.6], [-6.5, -192.4], [-1.7, -187.6], [4.8, -185.5], [11.2, -186], [17.6, -188.6], [22.5, -190.9]], { width: 2.4 }], ["footway", [[41, -176], [40.8, -164], [38.4, -154], [34.4, -147.6], [31.6, -146], [31.6, -144.5]], { width: 2.4 }],
  ["footway", [[24, -70.3], [28.7, -70.3], [33.5, -69.4], [42.8, -68.05]], court], ["footway", [[44.8, -65], [44.6, -58], [44.4, -55]], court], ["footway", [[92.3, -73.1], [88.7, -72.6]], court], ["footway", [[96.4, -84.4], [99.5, -84.4]], court],
  ["footway", [[80.4, 24.4], [82.9, 24.4]], { width: 2.4, surface: "slabs" }], ["footway", [[72.8, 19.1], [73.8, 19.9], [73.9, 23.6], [75.2, 24.4], [80.4, 24.4]], court], ["footway", [[163.9, -57.3], [162.2, -55.9], [156.4, -55.95]], court], ["footway", [[162.2, -55.9], [161.6, -48.6]], court],
  // Science Teaching Complex and Needles Hall
  ["footway", [[-47.1, 15.6], [-46, 26], [-49, 38], [-51.6, 46.9]], court],
  ["footway", [[-0.5, 158.56], [17.6, 158.56]], court], ["footway", [[17.6, 158.56], [23.1, 161.1]], { width: 2.4, surface: "slabs" }], ["footway", [[5.2, 169.8], [4.9, 164], [4.9, 161.5], [17.3, 161.5], [23.1, 161.3]], { width: 2, surface: "slabs" }], ["footway", [[-60.5, 148], [-55, 145.4], [-45, 145.4]], court], ["footway", [[-57, 114.2], [-50.8, 114.4], [-41, 113.4], [-37.8, 114.1]], court], ["footway", [[-59.5, 138.1], [-57, 114.2], [-54.2, 103.4], [-51.1, 104.6]], court],
  ["footway", [[-19.6, 120.8], [-28, 122], [-33.6, 127], [-36.3, 127], [-36.3, 123.6]], court],
];
/** Mapped lines inside the buildings, outlines of courts, doubled lines and routes drawn again above, by their two ends. */
const REPLACED: [Vec2, Vec2][] = [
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
ROUTES.push(["footway", [[-146.4, -180.8], [-133.9, -169]], { width: 2.4 }], ["footway", [[-133.9, -169], [-124.8, -160.2]], court], ["footway", [[-2.6, 166.8], [-2.6, 170.4], [-3.1, 176.2]], { width: 2.4 }], ["footway", [[-41.1, -175.3], [-46, -166], [-53, -163.4], [-59.3, -158.9], [-64.2, -153.7], [-69.8, -148.3]], court], ["footway", [[-56.4, 151], [-56.6, 172], [-57.1, 186], [-57.3, 190]], court], ["footway", [[-44.2, -183.4], [-44.3, -178], [-46, -166]], court], ["footway", [[-41.3, -179.1], [-44.3, -178]], court], ["footway", [[-41, -171.4], [-46, -166]], court], ["footway", [[-93.5, -140.9], hall(-162.9, -31.4), hall(-168.7, -31.4)], court], ["footway", [[-50.7, 40.4], [-42, 42.4]], court], ["footway", [[-42, 42.4], [-37.6, 41.5], [-33, 43.2], [-30, 45.4], [-28.2, 46.9]], court]);
const MOVED: [Vec2, Vec2][] = [
  // To the door at the end of the passage beside Biology 2
  [[40.4, 19.7], [41.65, 17.5]],
  // Past the racks beside Mathematics & Computer and the Science Teaching Complex
  [[34.7, -56], [31.9, -55.6]], [[-31, 46], [-30, 45.4]],
  // Clear of the east wall of the Student Life Centre, up to the north door of the gym and clear of the wall behind Chemistry 2
  [[-18.7, -175.8], [-15.6, -175.8]], [[-63.4, -142.3], [-65, -144]], [[-18.1, -145.1], [-15.4, -145.1]], [[-90.1, -244.7], [-88.6, -248.6]], [[162.4, -48.4], [161.6, -48.4]], [[163.8, -52.1], [162.5, -52.1]],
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
  if (entry.steps && entry.b !== SLC_) continue;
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
    if (p.kind !== "footway" && p.kind !== "sidewalk" && p.kind !== "service" || p.bridge || p.court) return p;
    const line = p.points.map(q => toSite(...q));
    // The walk south of Needles Hall carries the paving on to Ring Road
    if (line.some(q => near(q, [-46.4, 195.1], 0.3)) && p.surface === "asphalt" && line.every(q => insideRingRoad(...q))) return { ...p, surface: "slabs", width: 2.6 };
    if (line.filter(q => inside(...q, A15_PLOT)).length < line.length * 0.5 || p.points.every(q => inA14(...q))) return p;
    const spots = line.slice(1).flatMap(([x, z], i) => { const [a, b] = line[i], n = Math.max(1, Math.ceil(Math.hypot(x - a, z - b) / 0.5)); return Array.from({ length: n + 1 }, (_, k): Vec2 => [a + (x - a) * k / n, b + (z - b) * k / n]); });
    if (p.kind === "service") return spots.filter(q => onCourt(...q)).length > spots.length * 0.9 ? { ...p, court: true } : p;
    if (line.filter(q => insideRingRoad(...q)).length < line.length * (p.kind === "sidewalk" ? 0.7 : 1)) return p;
    if (spots.filter(([x, z]) => [[0, 0], [0.5, 0], [-0.5, 0], [0, 0.5], [0, -0.5]].some(([u, v]) => onUnits(x + u, z + v))).length > spots.length * 0.96) return { ...p, court: true, surface: "slabs" };
    if (p.surface === "dirt" || isCampusSurface(p.surface)) return p;
    if (p.kind === "sidewalk") return { ...p, surface: line[0][1] < 5 && line[line.length - 1][1] < 5 ? "setts" : "herringbone", width: 3 };
    return { ...p, surface: line.some(q => near(q, [156, -92.9])) ? "setts" : "slabs", width: p.width ?? 2.4 };
  };
  const kept = world.paths.filter(p => !gone(p)).map(p => p.points.some(q => moved.some(([a]) => near(q, a, 0.3))) ? { ...p, points: p.points.map(q => moved.find(([a]) => near(q, a, 0.3))?.[1] ?? q) } : p);
  // Paths join where they share a point, so the ends given in decimetres move onto the mapped points beside them
  // The long sidewalk of Ring Road takes the finish of each quarter it runs through, and the walk from Needles Hall is paved as far as that sidewalk
  const cut = site(-77.3, 186.5), verge = site(-79.1, 195.3), pieces = kept.flatMap((p): Path[] => { const i = p.kind === "sidewalk" ? p.points.findIndex(q => near(q, cut)) : p.kind === "footway" ? p.points.findIndex(q => near(q, verge)) : -1; return i > 0 && i < p.points.length - 1 ? [{ ...p, points: p.points.slice(0, i + 1) }, { ...p, points: p.points.slice(i) }] : [p]; });
  const nodes = kept.flatMap(p => p.points).filter(q => inside(...toSite(...q), A15_PLOT)), snapped = (q: Vec2): Vec2 => nodes.reduce<[Vec2, number]>((best, n) => { const d = Math.hypot(n[0] - q[0], n[1] - q[1]); return d < best[1] ? [n, d] : best; }, [q, 0.25])[0];
  const routes = ROUTES.map(([kind, points, options = {}]): Path => finished({ kind, ...options, points: S(points).map(snapped) } as Path));
  return { ...world, buildings: a15Buildings(world), paths: [...pieces.map(finished), ...routes], parking: (world.parking ?? []).filter(l => !PAINTED_LOTS.has(l.id)).map((l): ParkingLot => A15_LOTS[l.id] ? { ...l, footprint: A15_LOTS[l.id], holes: undefined, surveyed: true } : l) };
}

/** Lamps here have places of their own. */
export const hasA15Lamps = (e: number, n: number): boolean => inA15(e, n);
