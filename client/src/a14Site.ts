import type { ParkingLot, Path, PathKind, PathSurface, Vec2, WorldData } from "@wc/shared";
import { site, toSite, type FlightSpec } from "./a05Site";
import type { BayRow } from "./a02Lots";
import { CAMPUS_PAVING, insideRingRoad, isCampusSurface } from "./campusPaving";
import { EAST_SPOTS } from "./a14Levels";
import { pointInRing as inside, ringTest } from "./pavement";
import { A14_DATUM, a14Buildings, LIBRARY_DATUM, HOUSE, HOUSE_TURN, house, type Box } from "./a14Plans";

// Ground plan between the Dana Porter Library, Ring Road and Davis Centre (A14),
// in plot metres [x, z] along the campus grid like the buildings in a14Plans.

const S = (points: Vec2[]): Vec2[] => points.map(p => site(...p));
const near = (a: Vec2, b: Vec2, reach = 0.6) => Math.hypot(a[0] - b[0], a[1] - b[1]) < reach;

/** The quarter up to and including Ring Road, convex and clockwise on the map. */
export const A14_PLOT: Vec2[] = [[10, 112], [118, -24], [312, -24], [342, 20], [402, 180], [402, 238], [330, 316], [250, 316], [10, 262]];
export const A14_RING: Vec2[] = S(A14_PLOT);
/** Ground graded with the quarter. On the west and south-west it eases into the next areas beyond the plot. */
export const GRADE_PLOT: Vec2[] = [[-8, 118], [118, -24], [312, -24], [342, 20], [402, 164], [410, 184], [410, 238], [335, 318], [250, 316], [60, 286], [-8, 286]];
/** The Laurel Trail beside Ring Road, from the north crossing to University Avenue. */
export const LAUREL_TRAIL: Vec2[] = [[318.6, -31.7], [331.7, 29.5], [335.3, 38], [346.9, 70.6], [356.4, 93.4], [370.6, 120.5], [384.7, 151.9], [394.9, 173.4], [398.6, 180.8], [410.3, 203], [414.5, 211.9], [415.7, 217.1], [415.7, 219.1]];
/** The trail where it crosses the north edge of the quarter. */
export const TRAIL_SEAM: Vec2[] = [[308.4, -77.7], [312.5, -57.2], [318.6, -31.7], [328, 12.3]];
/** Other border routes that keep a steady profile: the level half and the far edge of the slope beside it, in metres. */
export const EVEN_ROUTES: { line: Vec2[]; core: number; wide: number }[] = [
  { line: [[141.1, -20.7], [148, -20.7], [171.6, -20.9], [196.2, -21.3], [201.5, -21.4], [214.1, -21.7], [260.6, -22], [297.1, -21.8]], core: 6.3, wide: 8 },
  { line: [[214, -15.3], [216.9, -16.6], [221.8, -16.9], [260.6, -17], [298, -16.9]], core: 1.2, wide: 2.2 },
  { line: [[267, 308.6], [270, 306.6], [273.6, 305.4], [277.9, 305.4], [285.4, 304], [288.3, 302.5], [293.6, 299.8], [321.1, 284.8], [324.2, 283.2], [328.3, 281.1], [332.5, 278.5], [340.4, 272.6]], core: 1.2, wide: 2.6 },
  // Ring Road along Engineering 3 and Carl Pollock Hall
  { line: [[312.5, 4], [318.5, 24], [320.8, 31.5], [321.9, 34.3], [332.4, 62.5], [337.8, 77], [357.8, 124.7], [363.3, 135.9], [382.5, 176.7], [388.4, 191.8], [390.3, 199.5], [391.1, 205.5], [391, 210.4], [390, 220.5], [388, 230.2], [385.8, 234.8]], core: 4.3, wide: 5.2 },
];
export const inA14 = (e: number, n: number): boolean => inside(...toSite(e, n), A14_PLOT);

// ---- Courts ----
export const LANE = 0x5c6168, SLABS = CAMPUS_PAVING.slabs, BRICKS = CAMPUS_PAVING.pavers, HERRINGBONE = CAMPUS_PAVING.herringbone, SETTS = CAMPUS_PAVING.setts, FLAGS = CAMPUS_PAVING.flags, /** Asphalt laid flush with the lawn, without a curb. Only for a whole walk, never beside slabs. */ TARMAC = CAMPUS_PAVING.tarmac;
export interface Court { ring: Vec2[]; lawns?: Vec2[][]; color?: number; road?: boolean; /** Laid in the asphalt of the street it opens into. */ street?: boolean }
/** Planted islands between the lecture hall and Engineering 2. */
export const ISLANDS: Vec2[][] = [
  [[223.7, 165.8], [228, 165], [231, 165.7], [234.7, 167.5], [237.9, 170.9], [240.8, 175.9], [235.4, 177.8], [233.8, 174.4], [230.4, 170.8], [226, 167.9]],
  [[236, 179.5], [241.3, 177.6], [242.8, 182.4], [243.8, 188.1], [244, 193.9], [243.3, 199.8], [235.3, 197.1], [236, 192.4], [236.3, 186]],
  [[234.8, 198.8], [243, 201.8], [241.5, 205.1], [238.4, 208.6], [234.2, 210.8], [230.1, 211.4], [225.3, 209], [229, 206.3], [232, 203]],
  [[231.8, 219.2], [235.2, 216.2], [238.3, 214.4], [240.1, 214.8], [242.3, 217.2], [245, 222.8], [244.8, 223.7], [238.1, 222.7], [233.4, 220.8]],
];
/** Lawns along the west side of the Engineering 2 wing. */
export const WING_BEDS: Vec2[][] = [[[248.7, 169], [254, 169], [254, 179.6], [248.7, 179.6]], [[251.8, 186.4], [257.9, 184.9], [257.9, 212.6], [251.4, 212.5], [251, 210.1], [251.1, 195.1]]];
/** Shallow pools in front of the glazed hall of Engineering 2. */
export const POOLS: Box[] = [[254.7, 158.7, 258.2, 162.2], [254.7, 166, 258.2, 183.9]];
export const POOL_WATER = -1.67 + A14_DATUM;
/** Lawns in the court between Engineering 2 and Pollock Hall. */
export const COURT_LAWNS: Vec2[][] = [
  [[271.6, 170.3], [273.9, 170.3], [275.4, 171.7], [276.2, 174.7], [276.8, 187.6], [277, 211.1], [277.1, 225], [271.6, 225]],
  [[280.1, 174.9], [280.8, 171.8], [282.5, 169.4], [284.4, 169.9], [285.3, 171.7], [285.7, 177.8], [286.8, 184.5], [288.2, 190.6], [289.6, 194.6], [291.4, 198.7], [294.4, 203.9], [297.5, 208.3], [300.4, 211.6], [304.9, 215.7], [304.9, 218.6], [303.9, 220.5], [300.4, 222.5], [297.4, 222.8], [283.1, 224.3], [280.8, 223.3], [280.2, 221.3], [279.8, 190.1]],
  [[305.4, 191.6], [305.4, 209.6], [304.1, 209.3], [301.6, 207.2], [298.8, 203.2], [296.8, 199.1], [296.1, 195.1], [296.4, 193.3], [297.6, 192.1], [299.5, 191.6]],
];
/** Rounded concrete islands at both ends of the bays west of Douglas Wright. */
const LOT_ISLANDS: Vec2[][] = [
  [[232.2, 281.2], [230.2, 281.4], [228.4, 282.5], [227.2, 284.4], [226.9, 286.8], [227.3, 289.2], [228.6, 291.1], [230.4, 292.2], [232.2, 292.4]],
  [[252.4, 281.2], [254.4, 281.4], [256.2, 282.5], [257.4, 284.4], [257.7, 286.8], [257.3, 289.2], [256, 291.1], [254.2, 292.2], [252.4, 292.4]],
];
/** The sidewalk on the campus side of Ring Road from Engineering 3 to the end of the quarter, and the middle of the street beside it. */
export const RING_WALK: Vec2[] = [[322.9, 50.2], [334.6, 84.4], [340.9, 98.3], [359, 139], [362.2, 146.1], [377.2, 180.3], [382.8, 193.3], [384.3, 202], [385.1, 211.5], [384.9, 213.6], [384.5, 218], [383.2, 224.2], [381.5, 229], [377.3, 238.2], [373.8, 244.4], [371.5, 247.6], [370.3, 248.9], [363.2, 255.3], [353.5, 262], [340.4, 272.6], [333.4, 276.1]];
const RING_MIDDLE: Vec2[] = [[326.8, 50.2], [331.4, 62.5], [336.8, 77], [356.8, 125.2], [362.3, 136.4], [381.5, 177.2], [387.4, 192.1], [389.3, 199.6], [390.1, 205.5], [390, 210.4], [389, 220.4], [387, 229.8], [384.8, 234.4], [382.1, 240.2], [379, 245.4], [375.6, 249.6], [372.7, 253.6], [365.5, 260.5], [355.2, 268.3], [343.8, 277.2], [336.4, 283]];
export const COURTS: Court[] = [
  // The way under the south end of Pollock Hall is paved in brick
  { color: BRICKS, ring: [[325, 210.2], [325.5, 210.2], [325.5, 216.2], [335, 216.2], [335, 217.3], [340.6, 217.3], [340.6, 215.6], [360.6, 215.6], [356.3, 221], [352, 222.2], [352, 227.5], [325, 227.5]] },
  { color: BRICKS, ring: [[30.5, 224.6], [57.9, 224.4], [57.9, 228.3], [30.5, 228.4]] },
  // Physics Walk, from the glazed hall of Physics to the paths across the lawn
  { color: SLABS, ring: [[95, 135.5], [99.4, 135.9], [103.6, 135], [105.8, 132], [107.2, 130.8], [112.6, 130.8], [112.6, 134.9], [108.6, 135.4], [107, 136.7], [106.4, 138.6], [106.5, 147.5], [108.7, 149.3], [117.1, 154.7], [122, 155.4], [126.9, 155], [129.9, 154.2], [142, 145.2], [142.4, 143.6], [142.3, 141.5], [139.3, 140.2], [139.3, 133.5], [148.8, 133.5], [148.8, 136.5], [149.9, 137.8], [150.8, 139.9], [152, 158], [154.8, 162.6], [148, 162.6], [146, 162.6], [142.3, 153], [141.4, 152.4], [140, 153], [131.6, 159.6], [133, 162.6], [95, 162.6], [95, 155.3], [102.4, 151.5], [103.5, 148.1], [98.7, 144.2], [95, 143.3]] },
  // Along the end wall of Physics and round the lecture hall to Douglas Wright
  { color: SLABS, ring: [[157, 163.6], [177.1, 163.6], [177.1, 162.6], [177.6, 162.6], [177.6, 151.3], [191.4, 151.3], [191.4, 110.4], [198.9, 110.4], [198.9, 155.2], [205.4, 155.2], [205.4, 171.4], [180, 171.4], [180, 208.6], [191.1, 208.6], [191.1, 211.7], [195.5, 211.7], [195.5, 216.7], [194.95, 216.7], [194.95, 219.4], [189.8, 219.9], [185.1, 220.8], [185.5, 233], [185.9, 235.4], [186.7, 237.1], [188.1, 239.1], [188.5, 242], [188.9, 242.9], [188.9, 247.8], [185.4, 248.2], [185.1, 253.4], [185.6, 257.5], [187.1, 261.6], [188.9, 264.6], [190.2, 265.3], [194.1, 268.4], [196.8, 270.1], [211.7, 270], [211.7, 272.6], [195.5, 272.7], [191.4, 274.6], [189.6, 275.7], [188.5, 276.9], [188.3, 279.4], [189.1, 283.6], [189.2, 293.4], [179.4, 293.4], [179.5, 273], [173, 273], [159.5, 270.1], [159.5, 268.6], [163, 267.3], [166.1, 267.45], [169.95, 267.65], [168.2, 264.1], [166.4, 260.75], [163.4, 256.5], [161.4, 254.3], [159.4, 252.9], [157.2, 252.5], [156.8, 249.4], [156.9, 245.8], [161.1, 246.5], [160.9, 249.1], [163.5, 251.6], [169.1, 259], [171.9, 264.1], [174.2, 268.2], [176, 268.5], [179.5, 268.7], [180, 265], [180, 247.1], [179.8, 239], [173.9, 238.7], [168.6, 238.4], [168.3, 236.3], [169.7, 235.9], [179.6, 236.4], [180.3, 234.5], [179.6, 214.1], [173.6, 202.7], [164.4, 188.6], [157, 175.3]], lawns: [[[190.5, 272.7], [190.1, 273.9], [188.8, 274.6], [187.3, 275.1], [186.1, 275.1], [185.2, 274.5], [184.5, 273.2], [184.1, 271.5], [183.9, 269.8], [184.1, 268.3], [184.6, 267.3], [185.7, 266.9], [187.2, 267.2], [188.6, 267.8], [190, 268.7], [191, 269.8], [191.6, 270.8], [191.8, 271.9]]] },
  // Round the north lawn of Engineering 2
  { color: SLABS, ring: [[198.9, 110.4], [253.3, 110.4], [253.3, 133.6], [245.9, 133.6], [245.9, 127.7], [238.5, 124.7], [229.8, 123.3], [219.5, 121.7], [210.3, 120.1], [204.8, 117.4], [202.7, 117.1], [200.3, 118.2], [199.3, 120.5], [199.3, 133.6], [198.9, 133.6]] },
  // Beside the sheds of Physics
  // The court behind Physics opens onto the drive to its yard door
  { color: SLABS, ring: [[177.7, 82.4], [183.7, 82.4], [183.7, 78.6], [191.4, 78.6], [191.4, 95.3], [184.1, 95.3], [184.1, 103.4], [177.7, 103.4]] },
  // The lower court down to the wing of Engineering 2, with the open undercroft of the lecture hall on its west side
  { color: SLABS, lawns: [...ISLANDS, ...WING_BEDS, ...POOLS.map(([a, b, c, d]): Vec2[] => [[a, b], [c, b], [c, d], [a, d]])],
    ring: [[206, 155.2], [258.3, 155.2], [260.2, 155.2], [260.2, 225.3], [269.1, 225.3], [269.1, 226.9], [271.4, 226.9], [271.4, 229.4], [286.6, 229.4], [286.6, 244], [279.3, 244], [279.3, 240], [271.3, 240], [271.3, 238.1], [268.2, 238.1], [268.2, 240], [265.9, 240], [265.9, 238.1], [264.4, 238.1], [264.4, 235.7], [231.4, 235.7], [232.9, 227.1], [214.8, 221.9], [204.1, 219.1], [204.1, 219], [203.6, 219], [203.6, 208.6], [210.3, 208.6], [210.3, 198.2], [216.4, 198.2], [221.2, 208.4], [226, 206], [226, 174.4], [221.2, 171.8], [216.4, 182], [210.3, 182], [210.3, 171.6], [205.3, 171.6], [205.3, 163.8], [206, 163.8]] },
  // The court between Engineering 2 and Pollock Hall
  { color: SLABS, lawns: COURT_LAWNS, ring: [[269, 159.9], [273.9, 160.1], [277.3, 162.6], [281.3, 163.1], [285, 163.9], [287.3, 165.4], [288.7, 169.1], [289.5, 178.2], [290.1, 181.4], [291.9, 184.7], [293.5, 185.9], [296.2, 186.4], [306.4, 186.9], [306.4, 186.4], [329, 186.4], [329, 193.8], [319.4, 193.8], [319.4, 209.4], [327.4, 209.4], [327.4, 216.2], [325.4, 216.2], [325.4, 234.6], [299, 234.6], [299, 244], [286.6, 244], [286.6, 229.4], [271.4, 229.4], [271.4, 226.8], [269, 226.8]] },
  { color: SLABS, ring: [[302.4, 186.9], [302, 179], [302, 175], [303.2, 170.3], [306.2, 170.3], [306.2, 186.9]] },
  // Under Pollock Hall beside the brick, and the two terraces at its south end
  { color: SLABS, ring: [[325.2, 216.2], [352, 216.2], [352, 235.4], [339, 235.4], [339, 234.6], [325.2, 234.6]] },
  { color: SLABS, ring: [[344.1, 235.3], [352, 235.3], [352, 236.9], [365.7, 236.9], [367.9, 239.2], [352, 239.2], [352, 242], [344.1, 242]] },
  // Foot of the steps to the side doors of Pollock Hall. Each pad runs on to the walk or the sidewalk in front of it
  { color: SLABS, ring: [[360.7, 202.05], [362.45, 202.05], [362.45, 204.15], [360.7, 204.15]] },
  { color: SLABS, ring: [[364.95, 202.05], [373, 202.05], [372, 204.15], [364.95, 204.15]] },
  { color: SLABS, ring: [[354.7, 157.7], [367.4, 157.7], [368.4, 160], [358.2, 160], [358.2, 160.9], [355.4, 160.9], [355.4, 160], [354.7, 160]] },
  // Loading court between the shops of Engineering 3 and Engineering 2, with the covered approach to Pollock Hall
  { color: SLABS, ring: [[272.9, 92.6], [286.5, 92.6], [286.5, 99.8], [304.3, 99.8], [304.3, 84.4], [310.4, 84.4], [310.4, 91.6], [325.2, 91.6], [325.2, 98.8], [333.5, 98.5], [337.5, 97], [339.8, 94.6], [343.6, 102.6], [338.6, 101.6], [335, 102.9], [325.2, 103.1], [325.2, 104], [322.2, 104], [322.2, 143], [316.5, 143], [316.5, 104], [286.4, 104], [286.4, 107.3], [287, 107.3], [287, 110.4], [272.9, 110.4]] },
  // Engineering 3 is paved from its walls to the sidewalk of Ring Road, with brick along its north side
  { color: SLABS, ring: [[293, -18.2], [297.5, -18], [301.2, -15.8], [303.4, -12.6], [306, -8], [307.2, -3], [310, 9.4], [313.8, 20.5], [316.9, 30], [317.9, 33.6], [317.2, 34.3], [315.4, 34.8], [312, 35.1], [309.1, 35.2], [308.6, 35.2], [308.6, 16.6], [304, 16.6], [304, 8], [299.3, 8], [299.3, -6.2], [295, -6.2], [295, -10], [293, -10]] },
  { color: SLABS, ring: [[312.2, 45], [316.5, 45], [316.5, 46.4], [312.2, 46.4]] },
  { color: SLABS, ring: [[312.2, 50.3], [316.4, 50.3], [322.4, 49.9], [324.4, 56], [328.7, 70], [332.6, 81.3], [331.5, 81.3], [331.3, 80.4], [327.8, 80.4], [327.8, 81.3], [325.7, 81.3], [325.7, 68], [321.7, 68], [321.7, 62.6], [312.2, 62.6]] },
  // Lay-by at the east doors of Engineering 3, open to Ring Road
  { color: LANE, road: true, ring: [[304.9, 35.2], [309.1, 35.2], [312, 35.1], [315.4, 34.8], [317.2, 34.3], [317.9, 33.6], [321, 32.6], [327, 49.6], [322.4, 49.9], [316.4, 50.3], [311.8, 50.3], [311.8, 46.4], [316.5, 46.4], [316.5, 45], [304.9, 45]] },
  { color: SETTS, ring: [[257.6, -16], [293, -16], [293, -10], [257.6, -10]] },
  // The drive runs from the lane up to the loading door of Engineering 3
  { color: LANE, road: true, ring: [[265.4, -18.2], [265.4, -17.95], [266.5, -17.3], [267.1, -16.2], [267.1, -9.6], [270.5, -9.6], [270.5, -16.2], [271.1, -17.3], [272.2, -17.95], [272.2, -18.2]] },
  // The drive on the north side, with a walk against both curbs. Its mouth widens in round corners up to the middle of Ring Road, whose edge carries on from them
  { color: LANE, road: true, ring: [[138.4, -24], [171, -24.5], [200, -25], [216, -25.4], [260, -25.6], [293.4, -25.8], [293.4, -17.95], [260, -17.95], [216, -17.9], [211.5, -17], [210.6, -14.4], [198.4, -14.4], [197.6, -16.2], [195.6, -17.2], [175, -17.1], [138.6, -17]] },
  { color: LANE, road: true, street: true, ring: [[293.4, -25.9], [294.6, -27.6], [296.1, -30.2], [297.3, -32.7], [298, -35], [303, -34], [308, -6], [305.5, -6], [302.5, -12.7], [300.6, -15.3], [298.3, -17.2], [295.5, -18.1], [294.6, -17.95], [293.4, -17.95]] },
  { color: HERRINGBONE, ring: [[147.4, -24.4], [147.6, -26.4], [149, -27.1], [164, -27.1], [171.7, -27.6], [175.3, -27.9], [196, -28.1], [260, -28.3], [283, -28.1], [293, -27.8], [295.4, -27.9], [294.2, -24.8], [149, -23.8]] },
  // The walk carries on round the corner of the lane beside Engineering 3, against its curb
  { color: HERRINGBONE, ring: [[210.6, -12.6], [210.6, -14.4], [211.5, -17], [216, -17.9], [219, -17.9], [219, -15.8], [216.9, -15.5], [214.8, -14.4], [212.7, -12.7], [211.2, -11.2]] },
  { color: HERRINGBONE, ring: [[218, -18.2], [222, -18.2], [222, -15.8], [218, -15.7]] },
  // South of Physics the walk opens out into the paving round the lecture hall, and the three walks beside the round bed meet on one piece
  { color: SLABS, ring: [[146, 162.4], [154.8, 162.4], [157.2, 163.5], [157.2, 167.2], [145, 167], [143.4, 165.6], [145.2, 164.4]] },
  { color: SLABS, ring: [[107.2, 167.6], [117.8, 171], [116.4, 174.2], [113.4, 179.6], [112.7, 185.4], [108.3, 184.5], [108.6, 177], [107.6, 173]] },
  // Over the trail side of Ring Road each crossing lands on one piece of concrete as wide as its bars, which opens out into the trail
  { ring: [[384.8, 173.9], [387.4, 173.9], [390.4, 172.7], [392.3, 170.4], [394.4, 171.6], [396.3, 176.4], [395.5, 177.4], [392.6, 176.2], [387.6, 177], [386.1, 177.2]] },
  { ring: [[391.6, 229], [394, 229.4], [403.9, 230.7], [408.6, 229.5], [410.2, 227.6], [413.1, 228.9], [411.3, 232.1], [403.8, 233.8], [393.7, 232.6], [391.3, 232.3]] },
  // At the north crossing broad steps climb from the curb to the trail
  { ring: [[303, -34], [306, -35.3], [312.2, -35.3], [312.2, -28.4], [308.5, -28.4], [304, -30]] }, { ring: [[315.8, -35.3], [318.6, -35.3], [319.8, -28.4], [315.8, -28.4]] },
  // Between both crossings beside Engineering 3 the sidewalk reaches the curb, with the bollards on it
  { ring: [[305.6, -31.5], [309.9, -30.6], [314.7, -17.9], [314.4, -15.4], [309.4, -14.9]] },
  // The sidewalk of Ring Road lies against its curb, without a strip of lawn between them
  { color: SLABS, ring: [...RING_WALK, ...[...RING_MIDDLE].reverse()] },
  // Where walks of two widths meet, up to the wall behind Engineering 2, and the corner by the lecture hall
  { color: SLABS, ring: [[174, 238], [181.5, 238], [181.5, 238.9], [174, 240.1]] }, { color: SLABS, ring: [[291.7, 247.1], [294.1, 247.1], [294.2, 251], [291.7, 251]] }, { color: SLABS, ring: [[150.4, 169], [156.6, 168], [160, 180.6], [157.4, 178.4]] },
  // Plain concrete along the far curb of Ring Road. The crossing leads over it to the trail
  { ring: [[320, 19.2], [321.6, 19.2], [324, 23], [326.4, 27.9], [328, 31.4], [331, 40], [334.5, 50], [337.9, 60.4], [343, 60.2], [344, 62.9], [339, 63.6], [336.9, 64], [335, 63.5], [330.5, 52], [327.5, 43], [323.5, 32]] },
  // Loading drive on the west side of EIT, and the asphalt under the path south of Physics
  { color: LANE, road: true, ring: [[126, -17], [135.4, -17], [135.2, -14], [136, -12.6], [139.85, -12.4], [139.7, 9], [134.2, 9], [133.2, 12.5], [132.9, 18.6], [126, 18.6], [126, -9.2], [129.2, -9.2], [129.2, -15.6], [126, -15.6]] },
  { color: SETTS, ring: [[123, -15.6], [129.2, -15.6], [129.2, -9.2], [123, -9.2]] },
  // North front of EIT, paved up to the wall and round the corner of the lane
  { color: SETTS, ring: [[167.7, -17.9], [175.3, -17.6], [175.3, -14.2], [167.7, -14.2]] },
  { color: HERRINGBONE, ring: [[175.3, -17], [195.6, -17.3], [197.8, -16.4], [198.7, -14.4], [199, -10], [194.1, -10], [194.1, -11.7], [166.5, -11.7], [166.5, -14.2], [175.3, -14.2]] },
  { color: SLABS, ring: [[88.6, 76.8], [91, 76.5], [92.9, 82], [94.4, 88], [94.4, 108], [92.75, 115.6], [89.9, 115.6], [89.7, 107], [89.6, 87]] },
  // Walks round the Graduate House
  { color: SLABS, ring: [[144, 239.8], [144.1, 241], [144.9, 241.1], [145.4, 242], [146, 245], [146.6, 247], [147.6, 248.8], [149, 250.4], [150.6, 251.6], [153, 252.4], [155.6, 252.7], [158.2, 252.6], [159.4, 252.9], [159.4, 248.6], [157.8, 248.8], [156.4, 249.8], [154.3, 250], [151.7, 249.1], [149.9, 247.4], [148.6, 244.5], [148, 241.2], [147.1, 239.4], [146.1, 238.7], [149.6, 238.2], [154.5, 238.2], [154.2, 236.6], [152.6, 235.9], [150.4, 236], [150.3, 235.4], [152.4, 235], [152.2, 233.7], [150.2, 234.1], [148.6, 234.9], [147.9, 236.2], [147.2, 236.5], [144.5, 236.8], [142.5, 238.1], [141.4, 240.7], [141.4, 243.2], [142.9, 253.7], [143.8, 256.5], [145.9, 255.8], [145.1, 253.2], [144, 246.3], [143.6, 241], [143.7, 240.2]] },
  // The two rounded islands in the car park of Douglas Wright
  ...LOT_ISLANDS.map((ring): Court => ({ ring })),
  // Foot of the library steps, and the square in front of them down to the lecture hall
  { color: SLABS, ring: [[88.3, 184.7], [108.3, 184.6], [108.9, 185.9], [107.7, 189.7], [106.2, 194.6], [104.4, 195.9], [103, 195.7], [90.3, 193.1]] },
  { color: SLABS, ring: [[88.3, 173.5], [91.2, 173.5], [91.2, 177.3], [88.3, 177.3]] },
  { color: SLABS, ring: [[57.9, 219.8], [66.4, 219.8], [69.1, 224.1], [94.8, 223.6], [117.3, 224.2], [118.2, 227.8], [108.6, 227.8], [107.6, 225], [98.6, 225], [91.5, 242], [81, 242], [77.7, 252], [77.7, 270.6], [21.5, 270.6], [21.5, 264.5], [30.5, 264.5], [30.5, 224.6], [57.9, 224.4]] },
  // A square of grey flags under the umbrellas east of the quad
  { color: FLAGS, ring: [[98.6, 225], [107.6, 225], [108.6, 227.8], [109.7, 230], [104.5, 244.4], [103.4, 244.9], [91.5, 242]] },
  // The open slot in the west side of Pollock Hall
  { color: SLABS, ring: [[322.6, 196.9], [327.6, 196.9], [327.6, 199.2], [322.6, 199.2]] },
  // Seats and the shaded walk at the lower doors of the library, and the pad for its bins
  { color: SLABS, ring: [[25.1, 186.4], [27.6, 186.3], [29.9, 185.8], [32.7, 185.8], [32.9, 183.4], [36.4, 183.4], [36.4, 203.4], [35.3, 202.8], [34.1, 201.3], [33.9, 189.2], [25.1, 189.4]] },
  { color: SLABS, ring: [[25.7, 168.3], [27.6, 168.3], [27.7, 171.7], [33.1, 171.7], [33.7, 174.9], [29.9, 175.2], [27.2, 174.7], [25.9, 172.9]] },
  { color: LANE, road: true, ring: [[23, 169.6], [25.8, 170], [26.2, 172.4], [26.8, 173.4], [27.7, 174.2], [28.8, 174.7], [30, 174.8], [36.4, 174.8], [36.4, 181.3], [29.6, 181.3], [28.5, 181.4], [27.2, 182], [26.3, 182.7], [25.7, 183.6], [25.4, 184.6], [25.3, 186.6], [23, 187]] },
  // The paving with five arms between Biology and the library. The map outlines it, so it is one area here and not a walk round its rim. The walks over it have the same slabs, or its edges would show as brown bands beside them
  { color: SLABS, ring: [[22.4, 142.9], [27.1, 144.2], [30.4, 144.4], [43.8, 134], [44, 133.3], [43.6, 132.6], [37, 129.2], [25.9, 122.7], [21.6, 122], [20.4, 114.4], [22.4, 114.1], [27.1, 118.9], [34.1, 123.8], [42.2, 128.9], [42.2, 118], [41.3, 112.4], [40.5, 112.2], [40.5, 94.5], [47.4, 94.4], [46.6, 99], [46.8, 111], [47.2, 130.5], [52, 131.6], [69.2, 131.2], [74, 129.5], [76.3, 128.2], [87.4, 116.7], [89.2, 113.6], [89.7, 109], [92, 109], [92, 116], [90.7, 117], [90.4, 122.6], [86.2, 126.6], [82.3, 130.8], [81.2, 132.7], [81.6, 135.7], [84.7, 136.4], [90.3, 139.2], [88.9, 141.7], [83.2, 139.4], [77.5, 137.5], [70.7, 136.6], [55.4, 136], [50.6, 136.9], [47.4, 138], [31.5, 148.9], [27.6, 153.3], [26, 155.1], [23, 155.1]] },
  // In front of the covered way of EIT, and on through it. It starts at the corner of the wall, so that no strip runs along the foot of that wall
  { color: HERRINGBONE, ring: [[136.5, 42.2], [152, 42.2], [152, 56.6], [145.2, 64], [141.2, 68.4], [135.65, 70.9], [133.05, 74.8], [129.55, 72.5], [131, 70.35], [133.3, 63.4], [136.5, 56.5]] },
  // Bays for bicycles under the upper floors of EIT
  // Along the lane beside EIT, from its corner to the racks
  { color: HERRINGBONE, ring: [[196.5, -10.2], [199, -10.2], [199.3, 0], [199.6, 15.7], [197.3, 15.7], [196.9, 0]] },
  { color: HERRINGBONE, ring: [[193.8, 15.5], [199.6, 15.5], [199.7, 24], [199.5, 30.7], [199.2, 48.6], [193.8, 48.6]] },
  // Slabs along the shops on the other side of the lane
  { color: SLABS, ring: [[206.6, 24.4], [205.4, 25.2], [204.9, 26.6], [204.4, 50], [204.3, 57], [204.7, 59], [206, 60.4], [206.6, 60.4]] },
  // Lane between EIT and Engineering 3. It ends at the paving north of Engineering 2, and reaches every garage door on both sides
  { color: LANE, road: true, ring: [[198.4, -14.4], [210.6, -14.4], [210.6, 17.2], [211.6, 18.9], [214, 19.6], [241.8, 19.6], [241.8, 24.4], [206.6, 24.4], [205.4, 25.2], [204.9, 26.6], [204.4, 50], [204.3, 57], [204.7, 59], [206, 60.4], [206.9, 60.4], [206.9, 60], [215.3, 60], [215.3, 70.9], [224.7, 70.9], [224.7, 77.4], [211.5, 77.4], [211.5, 83.8], [203.2, 83.8], [201.9, 84], [201.2, 85.2], [201, 87], [201, 110.5], [190.7, 110.5], [190.7, 103], [192.1, 103], [192.1, 100.4], [194.3, 99.7], [195.4, 98.5], [195.8, 96.8], [195.8, 81.6], [195.5, 80], [194.6, 79], [193, 78.6], [183.3, 78.6], [183.3, 71.3], [193.8, 71.3], [193.8, 63], [191.3, 63], [191.3, 48.6], [198.9, 48.6], [199.2, 30.7], [199.4, 24], [199.2, 9], [198.7, -10]] },
  // Loading dock of South Campus Hall, off the west end of that car park
  { color: LANE, road: true, ring: [[197.4, 293], [219.3, 293], [219.5, 300.8], [197.4, 300.8]] },
  // Strip along the wall between Douglas Wright and its car park
  { ring: [[210.4, 255.9], [266, 255.9], [266, 299.6], [262.9, 299.6], [261, 292], [261, 285.4], [262, 281], [262, 260.8], [258.2, 258.4], [210.4, 257.8]] },
  // Pads for the bins of South Campus Hall and on the lawn, on the south side of the same car park, and the walk down its drive
  { ring: [[222.9, 301], [230.6, 301], [230.6, 303.6], [222.9, 303.6]] }, { ring: [[230.6, 301.1], [232.8, 301.9], [234.1, 303.4], [234.6, 305.6], [235, 326.9], [232.6, 327.9], [232.2, 306], [230.6, 303.6]] }, { ring: [[252.8, 299.4], [256, 299.4], [256, 302], [252.8, 302]] },
  // Foot of the stair on the lawn between both wings
  { color: SLABS, ring: [[299, 265.2], [301.6, 265.2], [301.6, 266.7], [299, 266.7]] },
  // From the steps at the back of Douglas Wright to the lane
  { color: SLABS, ring: [[299.1, 263.5], [301.5, 263.5], [301.5, 269.8], [299.1, 269.8]] },
  { color: SLABS, ring: [[294.2, 272.6], [297, 272.6], [297, 275.2], [294.2, 275.2]] },
];
/** The ground stays even across the whole landing between the crossing by Engineering 3, the trail and the rails. */
export const LANDING_EAST: Vec2[] = [[320, 19.2], [323.4, 18.9], [326.4, 27.9], [328.6, 23.8], [332.3, 23.8], [334.3, 30], [336.5, 33.4], [339.6, 35.4], [340.3, 39.9], [338.3, 42.6], [334.6, 42.6], [331, 40], [334.5, 50], [339, 63.6], [335, 63.5], [330.5, 52], [327.5, 43], [323.5, 32]];
/** The yard behind the sheds of Physics meets its lawn without a raised curb. */
export const FLUSH: Vec2[][] = [S([[190.6, 45], [198.4, 45], [198.4, 60.4], [195.9, 78], [193, 78], [190.6, 66]]), /* The south end of the crossing by Engineering 3 */ S([[320.5, 49], [324.4, 49], [324.4, 51.2], [320.5, 51.2]]), /* The drive to the loading door of Engineering 3, which a walk crosses */ S([[265, -18.6], [272.6, -18.6], [272.6, -9.3], [265, -9.3]])];
/** Any planted island inside a court. */
export const LAWNS: Vec2[][] = [...ISLANDS, ...COURT_LAWNS];

// ---- Entrances: threshold above sea level and the way the door faces ----
export type Facing = "N" | "E" | "S" | "W";
export interface Entry { b: string; at: Vec2; y: number; face: Facing; width: number; /** Reached by steps, so the ground outside keeps its own level. */ steps?: boolean }
const [E2_, DWE_, CPH_, E3_, PHY_, EIT_, RCH_, LIB_, HOUSE_] = ["w43250604", "w147379102", "w43250635", "w43250605", "w43250631", "w188703119", "w43250607", "w43250626", "w145890265"];
export const FLOOR = -1.68 + A14_DATUM, HALL = 1.34 + A14_DATUM, MAIN = 2.03 + A14_DATUM, PATIO = -0.925 + A14_DATUM, COURT = -2.58 + A14_DATUM, LOBBY = 1.51 + A14_DATUM, DOCK = 1.45 + A14_DATUM, /** Asphalt at the foot of the dock steps of EIT. */ DOCK_YARD = 0.13 + A14_DATUM, SHOP = 0.78 + A14_DATUM;
export const ENTRIES: Entry[] = [
  { b: E2_, at: [199, 153], y: 1.8, face: "W", width: 2 }, { b: E2_, at: [260, 164.3], y: FLOOR, face: "W", width: 2.6 }, { b: E2_, at: [269.2, 164.3], y: FLOOR, face: "E", width: 2.6 },
  { b: E2_, at: [267.7, 225.3], y: FLOOR, face: "S", width: 2 }, { b: E2_, at: [288.1, 104], y: FLOOR, face: "N", width: 1.7 },
  { b: DWE_, at: [227.2, 256], y: FLOOR, face: "S", width: 2, steps: true }, { b: DWE_, at: [263.7, 256], y: FLOOR, face: "S", width: 2, steps: true },
  { b: DWE_, at: [266, 296.9], y: FLOOR, face: "W", width: 2, steps: true }, { b: DWE_, at: [275.6, 300.1], y: FLOOR, face: "W", width: 1.1, steps: true },
  { b: DWE_, at: [267, 240], y: FLOOR, face: "N", width: 1.6, steps: true }, { b: DWE_, at: [281.5, 243.9], y: FLOOR, face: "N", width: 2, steps: true }, { b: DWE_, at: [293, 234.8], y: FLOOR, face: "N", width: 1.6, steps: true }, { b: DWE_, at: [295.6, 229.9], y: FLOOR, face: "W", width: 1.6, steps: true }, { b: DWE_, at: [300.3, 262.9], y: FLOOR, face: "S", width: 1.9, steps: true },
  { b: DWE_, at: [192.4, 245.9], y: MAIN, face: "W", width: 2, steps: true }, { b: DWE_, at: [192.4, 244.2], y: MAIN, face: "W", width: 1, steps: true },
  { b: CPH_, at: [337.8, 217.3], y: FLOOR, face: "S", width: 2.3, steps: true }, { b: CPH_, at: [340.6, 216.5], y: FLOOR, face: "E", width: 1.2, steps: true }, { b: CPH_, at: [327.4, 190], y: FLOOR, face: "W", width: 3 },
  { b: CPH_, at: [339, 231.7], y: FLOOR, face: "W", width: 1.9, steps: true }, { b: CPH_, at: [346.8, 235.4], y: FLOOR, face: "S", width: 1.2, steps: true },
  { b: CPH_, at: [361.5, 204.4], y: FLOOR, face: "N", width: 1.1, steps: true }, { b: CPH_, at: [350.5, 158.9], y: MAIN, face: "E", width: 1.1, steps: true }, { b: CPH_, at: [356.8, 165.1], y: MAIN, face: "N", width: 1.1, steps: true },
  { b: CPH_, at: [304.4, 177.1], y: FLOOR, face: "W", width: 1.8 }, { b: CPH_, at: [316.1, 203], y: PATIO, face: "W", width: 1.9, steps: true }, { b: CPH_, at: [322.8, 195.2], y: PATIO, face: "W", width: 1.9, steps: true },
  { b: RCH_, at: [193.9, 168.3], y: HALL, face: "N", width: 2.2, steps: true }, { b: RCH_, at: [193.9, 211.8], y: HALL, face: "S", width: 2.2 },
  { b: RCH_, at: [214.2, 181.9], y: COURT, face: "N", width: 1.9 }, { b: RCH_, at: [214.2, 198.3], y: COURT, face: "S", width: 1.9 },
  { b: PHY_, at: [108.8, 133], y: 1.6, face: "W", width: 1.2 }, { b: PHY_, at: [144, 135.4], y: 1.62, face: "S", width: 3 }, { b: PHY_, at: [179.3, 155.7], y: 1.95, face: "S", width: 1.8 },
  { b: EIT_, at: [171.2, -14.6], y: 0.34, face: "N", width: 2.1 }, { b: EIT_, at: [146.3, 51], y: LOBBY, face: "S", width: 1.9, steps: true }, { b: EIT_, at: [194.1, 43.6], y: DOCK, face: "E", width: 2.2, steps: true },
  { b: E3_, at: [216.5, 110.4], y: 1.86, face: "S", width: 1.6 }, { b: E3_, at: [206.4, 33.1], y: SHOP, face: "W", width: 1.1, steps: true }, { b: E3_, at: [325.7, 79], y: 3.17, face: "E", width: 1.6, steps: true }, { b: E3_, at: [332, 88], y: 3.17, face: "E", width: 1.1, steps: true },
  { b: HOUSE_, at: house(0, 7.8), y: HOUSE.floor + A14_DATUM, face: "W", width: 1.6 }, { b: HOUSE_, at: house(13.9, 14.95), y: HOUSE.floor + A14_DATUM, face: "E", width: 1.4, steps: true },
];
const OUT: Record<Facing, Vec2> = { N: [0, -1], E: [1, 0], S: [0, 1], W: [-1, 0] };
export const outward = (f: Facing): Vec2 => OUT[f];
// Every level door opens onto paving over its whole width. Courts that reach the wall already do that.
for (const { b, at: [x, z], face, width, steps } of ENTRIES) {
  if (steps) continue;
  const [u, v] = OUT[face], half = width / 2 + 0.6, at = (d: number, s: number): Vec2 => [x + u * d - v * s, z + v * d + u * s], ring = [at(-0.1, -half), at(2.3, -half), at(2.3, half), at(-0.1, half)];
  const under = COURTS.filter(c => inside(...at(1.2, 0), c.ring)), bare = [0.4, 1.3, 2.2].some(d => [-half + 0.1, 0, half - 0.1].some(s => !COURTS.some(c => inside(...at(d, s), c.ring))));
  if (bare) COURTS.push({ color: under[0]?.color ?? SLABS, ring: b === HOUSE_ ? [house(-2.3, 6.4), house(0.1, 6.4), house(0.1, 9.2), house(-2.3, 9.2)] : ring });
}

// Include the door aprons added above before preparing these frequent queries.
const courts = COURTS.map(({ ring, lawns, color }) => {
  const contains = ringTest(ring);
  return { color, paved: (x: number, z: number) => contains(x, z) && !lawns?.some(l => inside(x, z, l)) };
});
const onUnits = (x: number, z: number): boolean => courts.some(c => c.color !== LANE && c.color !== TARMAC && c.paved(x, z));
/** On the asphalt of a lane or its mouth. */
export const onDriveA14 = (e: number, n: number): boolean => { const [x, z] = toSite(e, n); return drives.some(d => d(x, z)); };
const drives = COURTS.filter(c => c.road).map(c => ringTest(c.ring));
export const onCourt = (x: number, z: number): boolean => courts.some(c => c.paved(x, z));

/** Library steps rise from its plaza to the raised terrace. */
export const LIBRARY_PLAZA = LIBRARY_DATUM, TERRACE = 1.17 + LIBRARY_PLAZA;
const along = (way: number) => ({ dx: way * Math.cos(HOUSE_TURN), dz: way * Math.sin(HOUSE_TURN) });
/** A level deck between walls, from its box and height. */
const deck = ([a, b, c, d]: Box, top: number): FlightSpec => ({ x: c, z: (b + d) / 2, dx: 1, dz: 0, width: d - b, landing: c - a, top, foot: top, run: 0.01 });
/** The raised patio on the west side of Pollock Hall. */
/** Low brick walls round the patio. */
export const PATIO_WALLS: Box[] = [[310, 196.7, 310.3, 209.1], [310, 196.7, 312.3, 197], [312, 193, 312.3, 197], [312, 193, 320.1, 193.3], [319.8, 188.4, 320.1, 193.3], [319.8, 188.4, 322.8, 188.7], [310, 208.8, 312, 209.1], [318.8, 208.8, 322.4, 209.1]];
export const PATIO_DECK: Box[] = [[310.2, 196.85, 316, 208.8], [316, 205.5, 322.2, 208.8], [312.2, 193.2, 322.8, 196.7], [316, 196.7, 322.8, 199], [316, 199, 318.9, 200.2], [320, 188.6, 322.8, 193]];
/** Levels at the head and the foot of the steps from the north crossing to the trail. */
export const TRAIL_NORTH = 3.75, CURB_NORTH = 2.32;
/** Paving that climbs beside the south stair of the lecture hall. Each side is one even slab, clear of the ground, so that no bank shows in it. */
export const STAIR_SLOPES: FlightSpec[] = [
  { x: 196.6, z: 210.42, dx: 1, dz: 0, width: 3.16, landing: 0.05, top: HALL - (HALL - COURT) * 1.1 / 8.6, run: 7.5, foot: COURT, ramp: true, paved: true },
  { x: 195.5, z: 217.83, dx: 1, dz: 0, width: 2.46, landing: 0.6, top: HALL - 0.018, run: 8.6, foot: COURT, ramp: true, paved: true },
];
export const a14Flights: FlightSpec[] = [
  // Both sides of the lecture hall
  { x: 195.5, z: 214.3, dx: 1, dz: 0, width: 4.6, landing: 0.6, top: HALL, run: 8.6, foot: COURT }, { x: 205.2, z: 167.36, dx: 1, dz: 0, width: 7.1, landing: 0.6, top: 2.17, run: 4.9, foot: COURT }, { x: 193.8, z: 166.94, dx: 0, dz: -1, width: 3.2, landing: 1.4, top: HALL, run: 2.2 },
  // Douglas Wright: every door is a few steps above the paving
  { x: 189.9, z: 245.35, dx: -1, dz: 0, width: 4.9, landing: 2.5, top: MAIN }, { x: 227.2, z: 257.2, dx: 0, dz: 1, width: 2.7, landing: 1.2, top: FLOOR, run: 1.4 }, { x: 263.7, z: 257.2, dx: 0, dz: 1, width: 2.5, landing: 1.2, top: FLOOR, run: 1.4 },
  { x: 264.6, z: 296.9, dx: -1, dz: 0, width: 2.8, landing: 1.4, top: FLOOR, run: 1.1 }, { x: 274.4, z: 300.1, dx: -1, dz: 0, width: 1.7, landing: 1.2, top: FLOOR, run: 0.9 },
  { x: 267.05, z: 238.8, dx: 0, dz: -1, width: 2.3, landing: 1.2, top: FLOOR, run: 0.9 }, { x: 281.5, z: 242.7, dx: 0, dz: -1, width: 2.75, landing: 1.2, top: FLOOR, run: 0.9 }, { x: 293, z: 233.7, dx: 0, dz: -1, width: 1.9, landing: 1.1, top: FLOOR, run: 0.9 }, { x: 294.5, z: 229.9, dx: -1, dz: 0, width: 1.9, landing: 1.1, top: FLOOR, run: 1.1 }, { x: 300.3, z: 264.3, dx: 0, dz: 1, width: 2.7, landing: 1.4, top: FLOOR, run: 1.1, foot: -0.32 },
  // Pollock Hall: the broad steps with a ramp along the wall, the round stair, and the side doors
  { x: 340.4, z: 219.56, dx: 0, dz: 1, width: 10.8, landing: 4, top: FLOOR, run: 2.05 }, { x: 345.8, z: 216.6, dx: 1, dz: 0, width: 1.9, landing: 0.3, top: FLOOR, run: 8.2, ramp: true },
  { x: 337.5, z: 231.7, dx: -1, dz: 0, width: 2.7, landing: 1.6, top: FLOOR, run: 1.7 }, { x: 346.8, z: 236.4, dx: 0, dz: 1, width: 2.2, landing: 1, top: FLOOR, run: 1.3 },
  { x: 352, z: 158.9, dx: 1, dz: 0, width: 1.9, landing: 1.5, top: MAIN, run: 2.9 }, { x: 356.8, z: 163.4, dx: 0, dz: -1, width: 1.95, landing: 1.7, top: MAIN, run: 2.9 }, { x: 364.8, z: 203.1, dx: -1, dz: 0, width: 2.2, landing: 0.2, top: 1.17, run: 2.4 },
  { x: 315.4, z: 209.1, dx: 0, dz: 1, width: 6.8, landing: 3, top: PATIO, run: 3.4 }, ...PATIO_DECK.map(q => deck(q, PATIO)),
  // EIT: under the upper floors, down from its roof garden, and the two loading docks in the lane
  { x: 147.3, z: 53.3, dx: 0, dz: 1, width: 8.1, landing: 10, top: LOBBY, run: 1.1 }, { x: 140.85, z: 15.4, dx: 0, dz: -1, width: 3, landing: 0.6, top: 1.5 + A14_DATUM, run: 6.2 },
  // The yard in front of the dock climbs to the foot of its steps, held above the lane by a wall
  { x: 196.15, z: 46.1, dx: 0, dz: 1, width: 1.6, landing: 4.2, deck: 3.8, top: DOCK, run: 2.2, foot: DOCK_YARD, pale: true }, { x: 193.7, z: 46.1, dx: 0, dz: 1, width: 4.6, landing: 0.5, top: DOCK, run: 0.01, foot: DOCK, pale: true }, { x: 194.5, z: 48.4, dx: 0, dz: 1, width: 6.4, landing: 2.8, top: DOCK_YARD, run: 11.6, ramp: true, asphalt: true },
  // The other dock in the lane
  { x: 205.65, z: 34.1, dx: 0, dz: 1, width: 1.3, landing: 2, top: SHOP, run: 2.2 },
  // Two low stoops on the east side of Engineering 3
  { x: 327.1, z: 79, dx: 1, dz: 0, width: 2.8, landing: 1.4, top: 3.17, run: 0.6 }, { x: 333.2, z: 88, dx: 1, dz: 0, width: 2, landing: 1.2, top: 3.17, run: 0.95 },
  // Down the bank to the car park of Douglas Wright
  { x: 211.7, z: 271.3, dx: 1, dz: 0, width: 2.6, landing: 0.5, top: 2.25, run: 4.6 }, { x: 221.9, z: 271.6, dx: 0.66, dz: 0.75, width: 2.6, landing: 0.5, top: 1.2, run: 3.6 },
  // From the north crossing of Ring Road up to the trail
  { x: 315.9, z: -31.85, dx: -1, dz: 0, width: 6.6, landing: 0.3, top: TRAIL_NORTH, run: 3.9, foot: CURB_NORTH, pale: true },
  // Porch and outside stair of the Graduate House
  { x: house(16, 14.95)[0], z: house(16, 14.95)[1], ...along(1), width: 2.4, landing: 2.1, top: HOUSE.floor + A14_DATUM, timber: true }, { x: house(10.6, 20.95)[0], z: house(10.6, 20.95)[1], ...along(-1), width: 1.25, landing: 2.4, top: 7.27 + A14_DATUM, run: 6.4, timber: true },
  ...STAIR_SLOPES,
  // Library: a ramp in two legs beside the south steps, a narrow stair north of the east steps, and the broad steps last
  { x: 68.4, z: 216.86, dx: 1, dz: 0, width: 2.15, landing: 2.1, top: TERRACE, run: 7.05, foot: 0.59 + LIBRARY_PLAZA, ramp: true, paved: true }, { x: 76.5, z: 217.9, dx: 0, dz: 1, width: 2.2, landing: 2.2, top: 0.59 + LIBRARY_PLAZA, run: 7.7, ramp: true, paved: true },
  { x: 89.45, z: 184.5, dx: 0, dz: -1, width: 2.35, landing: 8.7, top: TERRACE, run: 7.2, rest: 2.6, paved: true },
  { x: 62.2, z: 215.7, dx: 0, dz: 1, width: 8.4, landing: 4.6, top: TERRACE, run: 4.1, paved: true }, { x: 90.6, z: 188.8, dx: 1, dz: 0, width: 8.7, landing: 7, top: TERRACE, run: 2.3, paved: true },
];
/** Ground dug down to the foot of a terrace: [box, level at most]. */
export const DUG: [Box, number][] = [[[112, -15, 133, 21], -0.82]];
/** Sides of the bank between Earth Sciences and EIT, and the drop under the porch and the south stair of the lecture hall. The buildings and the stair themselves hold the ground there. */
export const BUILDING_WALLS: [Vec2, Vec2][] = [[[122.4, 40.2], [130.3, 40.2]], [[130.3, 40.2], [130.3, 55.9]], [[195.45, 208.5], [195.45, 212.6]], [[195.45, 212.6], [204.2, 212.6]]];
/** A low concrete wall with a handrail at the north-east corner of the lecture hall. */
export const KERB_WALL: [Vec2, Vec2] = [[205.4, 155.4], [205.4, 163.8]];
/** Ground on two levels meets at these walls. */
export const RETAINING: [Vec2, Vec2][] = [
  ...BUILDING_WALLS, KERB_WALL,
  [[133.2, 15.4], [142.6, 15.4]], [[133.2, 15.4], [133.2, 21.3]], [[123.4, 21.3], [133.2, 21.3]],
  // Loading dock of South Campus Hall, below the lawn
  [[195.8, 292.6], [219.4, 292.6]],
];
/** Surfaces with a set level: landings above and below the steps, each as a box and its level above sea level. */
export const LEVELS: [Box, number][] = [
  [[195.6, 208, 209.6, 212.4], COURT], [[190.6, 209.2, 195.2, 219], HALL - 0.02], [[311.4, 212.8, 319.4, 214.8], -0.3], [[170, 235.6, 172.4, 239.4], 4.65], [[204.2, 209.4, 209.6, 219.1], COURT], [[199.4, 163.6, 205.1, 171.2], 2.17], [[210, 163.6, 214.8, 171.6], COURT], [[208, 172, 218, 208], COURT],
  [[191.4, 163.2, 196.4, 164.6], 2.18],
  [[360.6, 201.2, 362.2, 204.8], FLOOR], [[364.8, 201.6, 367, 204.3], 1.15], [[364, 200.4, 367, 201.8], 1.15], [[139, 6, 142.4, 9.6], -0.62],
  // The end of the lane beside that stair keeps its slight cross slope past the kerb
  ...Array.from({ length: 8 }, (_, i): [Box, number] => [[135 + i / 2, 8.2, 135.5 + i / 2, 10], -0.704 + i * 0.0103]),
  [[133.4, 15.6, 142.6, 42.5], 1.5 + A14_DATUM], [[142.6, 15.6, 143.4, 21.9], 1.5 + A14_DATUM], [[123.6, 21.5, 133.2, 40], 1.46 + A14_DATUM], [[143.8, 54.5, 151.6, 57], 2.76],
  [[209.4, 269.8, 211.6, 272.8], 2.25], [[216.8, 269.8, 221.6, 272.8], 1.2], [[223.6, 273.4, 226.4, 276], -0.42],
  [[52, 216, 78, 226], LIBRARY_PLAZA], [[92.6, 184, 95, 193.6], LIBRARY_PLAZA], [[88.4, 174, 90.8, 177.4], LIBRARY_PLAZA],
  [[185.4, 242, 188.2, 248.2], 3.36], [[191.6, 48.6, 198, 50.4], 1.72],
];

/** Lanes in courts that climb at one steady grade, by the middle line, the half width and the level at each end. */
export const GRADED: [Vec2[], number, number, number][] = [
  [[[44.2, 94], [44.2, 118]], 3.8, -0.285, -0.055], [[[44.2, 118], [44.2, 131]], 3.8, -0.055, -1], [[[71.3, 134.3], [80.3, 129.1]], 3.8, -0.42, 0.38], [[[80.3, 129.1], [88.2, 119], [91.7, 114.1]], 3.6, 0.38, 1.82],
  [[[319.6, 90], [319.6, 95]], 3.6, 2.5, 2.1], [[[319.4, 95], [319.4, 103]], 2.6, 2.1, 1.54], [[[319.6, 103], [319.6, 110]], 3.6, 1.54, 1.05], [[[319.6, 110], [319.6, 120.5]], 3.6, 1.05, 0.95], [[[319.6, 120.5], [319.6, 134]], 3.6, 0.95, 0.45], [[[141.8, 42.5], [141.8, 56], [139.3, 68]], 11, 3.34, 2.1], [[[132.6, -12], [132.6, 18.4]], 10, -0.82, -0.87],
  // The short stub of the lane beside Engineering 3 climbs to the level of its loading doors
  [[[206.6, 22], [215.5, 22]], 2.5, 1.24, 1.98], [[[215.5, 22], [241.8, 22]], 2.5, 1.98, 2],
  // From the porch of the Graduate House down to the paving, and that paving along the lecture hall
  [[[172.4, 237.4], [183, 237.4]], 2.1, 4.6, 3.47], [[[183.6, 276], [183.6, 294]], 6.3, 3.09, 3.04],
  // Down into the loading dock of South Campus Hall
  [[[196, 297], [204, 297]], 4.2, -1.53, -1.5], [[[204, 297], [219.4, 297]], 4.2, -1.5, -0.6],
  // To the steps down the bank west of Douglas Wright
  [[[198.1, 271.3], [209.6, 271.3]], 1.6, 3.1, 2.25],
  // From the passage beside Pollock Hall up to Ring Road
  [[[322.2, 101.7], [327, 100.8]], 2.2, 1.63, 1.88], [[[327, 100.8], [333, 100.2]], 2.2, 1.88, 2.25],
  // From Engineering 2 down to the foot of the steps north of the lecture hall
  [[[209.6, 155.5], [209.6, 163.5]], 3.8, 0.15, -0.55],
  // The lawn falls beside the south stair of the lecture hall, just under the edge of the paving there
  [[[195.5, 215.3], [204.1, 215.3]], 8.2, HALL - 0.05, COURT - 0.03],
];
/** Levels read at single places, relative to the datum. The ground between them follows the survey. */
export const SPOTS: [x: number, z: number, y: number][] = [
  ...EAST_SPOTS,
  // Lawn over the loading dock of South Campus Hall
  [198, 290, 1.14], [198, 292, 1.06], [204, 290, 1.77], [204, 292, 1.18], [208, 290, 1.69], [208, 292, 1.17], [212, 290, 1.22], [212, 292, 1.08], [216, 290, -0.88], [216, 292, -0.64],
  // Court between Engineering 2 and Pollock Hall
  [271, 160, -1.81], [280, 164.3, -1.92], [287, 167, -1.75], [274, 177, -1.7], [280, 177, -1.7], [288.5, 177, -1.5], [292, 190, -1.6], [302, 187.5, -1.72], [316, 188.5, -1.75], [326, 190, -1.78], [278.5, 197, -1.9], [294, 201, -1.76], [308, 205, -2], [278.5, 207, -2], [303, 212.5, -2.2], [315.4, 213.5, -2.28], [323, 213, -2.3], [280, 157, -1.9], [300, 157, -1.8],
  // Under Pollock Hall and north of Douglas Wright
  [274, 226, -2.1], [280, 226, -2.2], [292, 226.5, -2.27], [302, 225, -2.4], [316, 222, -2.32], [330, 222.5, -2.27], [342, 222.5, -2.28], [353, 220, -2.24], [348, 227, -2.25], [330, 232, -2.25], [346.8, 238.5, -2.3], [355, 239, -2.3], [280, 235, -2.15], [284, 241, -2.16], [293.4, 232, -2.21], [267, 236, -2.13], [252, 231, -2.2],
  // East of Pollock Hall
  [359, 218, -2.1], [364, 217, -1.98], [369, 219.5, -1.89], [376, 219.5, -0.85], [364, 238, -2.2], [368, 232, -2.1], [345, 130, -0.6], [353, 150, 0.6], [359, 158, 0.78], [359, 166, 0.79], [364, 175, 0.25], [364, 190, -0.2], [364, 198, -0.5], [368, 205.6, -1.2], [364, 210, -1.87], [376, 205, -0.5], [355, 158.9, 0.79],
  // Round the lecture hall
  [246, 226, -2.38], [234, 224, -2.4], [219, 224.5, -2.27], [210, 224, -2.3], [219, 213, -2.5], [234, 214, -2.45], [246, 200, -2.23], [251, 190, -2], [246, 175, -2.24], [234, 163, -2.38], [219, 163, -2.4], [246, 157, -2.1], [253, 157, -1.9], [219, 176, -2.6], [219, 204, -2.6],
  [180, 164, 0.06], [165, 168, 0.1], [165, 182, 0.69], [176, 175, 0.4], [176, 192, 0.85], [180, 190, 0.9], [180, 205, 1.34], [180, 220, 1.35], [182, 232, 1.44], [198, 224, 0.26], [201.8, 224, -1.1], [198.2, 230, 0.36], [201.8, 230, -0.9], [195, 130, -0.35], [195, 150, -0.23],
  // Loading court
  [319, 93, 0.56], [300, 102, -1.7], [280, 106, -1.92], [280, 95, -1.75], [280, 120, -1.79], [330, 100, 0.3], [340, 99, 0.95],
  // North: Physics, EIT and Engineering 3
  [116, -10, -2.8], [204, -4, -1.17], [210, -2, -1.17], [222, -8, -0.02], [232, -10, -0.02], [240, -8, -0.02], [246, -8, -0.02], [118, 2, -2.82], [118, 14, -2.82], [204, 10, -0.97], [210, 10, -1.03], [214, 22, -0.25], [218, 10, -0.02], [218, 2, -0.02],
  [220, 20, 0.01], [222, 22, 0], [230, 4, -0.02], [234, 18, -0.02], [236, 22, 0], [246, 18, -0.02], [248, 6, -0.02], [254, 6, -0.02], [206, 66, -0.47], [104, 82, -1.31], [110, 82, -1.61], [126, 92, -0.95], [186, 90, -0.33], [190, 74, -0.05], [192, 92, -0.02], [198, 86, 0.01],
  [308, 38, 1.13], [314, 34, 1.13], [312, 28, 1.13], [314, 48, 1.13], [315, 58, 1.13], [324, 65, 1.13], [328.5, 79, 0.94], [335, 88, 0.77],
  // Ring Road past Engineering 3 and Carl Pollock Hall, and the walk and trail beside it
  [309, 8, 0.85], [311, 15, 1.04], [313, 21, 1.12], [314.3, 25.5, 1.13], [339.5, 37.5, 1.76], [313.7, 8, 0.83], [315.5, 14, 1.0], [317.3, 20, 1.11], [322, 21, 1.16], [324, 24, 1.13], [325.5, 28, 1.13], [328, 29.5, 1.13], [330.5, 26, 1.13], [329.5, 33, 1.11], [332, 33, 1.13], [334, 36, 1.22], [336.5, 38, 1.52], [330, 45, 1.16], [333.5, 55, 1.15], [340.4, 110.6, 0.3], [344.8, 113.2, 0.46], [347.4, 113.4, 0.45], [332.3, 42.3, 1.09], [336.1, 40.9, 1.4], [335.1, 49.8, 1.1], [338.9, 48.4, 1.37], [337.9, 57.3, 1.08], [341.7, 55.9, 1.24], [340.7, 64.8, 1.09], [344.5, 63.4, 1.25], [343.5, 72.3, 1.11], [347.3, 70.9, 1.23], [346.4, 79.4, 1.09], [350.1, 77.9, 1.18], [349.5, 86.8, 1.03], [353.2, 85.3, 1.08], [352.6, 94.2, 0.83], [356.3, 92.7, 0.96], [355.7, 101.6, 0.71], [359.4, 100.0, 0.83], [358.8, 109.0, 0.6], [362.5, 107.4, 0.77], [361.9, 116.3, 0.53], [365.6, 114.8, 0.74], [364.9, 123.3, 0.42], [368.5, 121.5, 0.64], [368.4, 130.5, 0.17], [372.0, 128.7, 0.58], [371.9, 137.8, 0.13], [375.5, 136.1, 0.49], [375.3, 145.0, 0.2], [379.0, 143.3, 0.38], [378.7, 152.3, 0.17], [382.4, 150.6, 0.34], [382.1, 159.5, 0.15], [385.8, 157.8, 0.27], [385.6, 166.7, 0.1], [389.2, 165.0, 0.18], [389.1, 174.4, 0.09], [392.8, 172.9, 0.11],
  [320.3, 29.7, 1.11], [323.0, 37.2, 1.12], [315.0, 40.2, 1.13], [325.8, 44.7, 1.11], [317.8, 47.7, 1.13], [328.6, 52.2, 1.11], [320.6, 55.2, 1.13], [331.4, 59.7, 1.11], [323.4, 62.7, 1.13], [334.2, 67.2, 1.1], [326.2, 70.2, 1.08], [337.0, 74.7, 1.08], [329.0, 77.7, 0.98], [340.0, 82.1, 0.99], [332.1, 85.4, 0.78], [343.1, 89.5, 0.84], [335.2, 92.8, 0.55], [346.1, 96.9, 0.66], [338.3, 100.2, 0.39], [349.2, 104.3, 0.49], [352.3, 111.7, 0.36], [355.4, 119.0, 0.19], [358.6, 126.4, 0.01], [351.0, 130.1, -0.02], [362.1, 133.5, 0.12], [354.5, 137.3, 0.42], [365.6, 140.8, 0.06], [357.9, 144.4, 0.42], [369.0, 148.0, 0.02], [361.3, 151.6, 0.46], [372.4, 155.2, 0.05], [364.7, 158.9, 0.31], [375.8, 162.5, 0.06], [368.1, 166.1, -0.01], [379.2, 169.7, 0.06], [371.5, 173.3, -0.0], [382.6, 177.0, 0.03],
  [204, 72, 0.01], [132, 74, -0.3], [137, 74, -0.22], [126, 84, -1.1], [134, 86, -0.77], [336, 92, 0.61], [106, 104, -1.16], [112, 118, -0.62], [122, 108, -0.72], [150, 96, -0.5], [150, 114, -0.5], [198, 104, 0.01], [220, 116, 0.2], [280, 112, -1.89], [334, 100, 0.28], [204, 120, -0.19],
  [216, 124, -0.78], [218, 130, -0.79], [236, 122, 0.68], [354, 126, 0.1], [354, 136, 0.35],
  // The bank beside Pollock Hall
  [342, 94, 0.7], [340, 104, 0.26], [345, 109, 0.09],
  // The mound between Douglas Wright and the lecture hall
  [208, 282, 3], [208, 288, 2.6], [204, 291, 1.8], [214, 284, 0.5], [214, 291, 0.1], [218, 283, -0.57], [202, 264, 0.95], [206, 266, 0.4],
  // South: the lecture hall, Engineering 2 and Douglas Wright
  [120, 142, -0.02], [144, 140, -0.5], [134, 156, -0.34], [186, 166, 0.13], [220, 160, -2.04], [226, 166, -2.54], [238, 160, -2.01], [238, 166, -2.39], [256, 164, -1.82], [356, 156, 0.77], [172, 178, 0.53], [232, 172, -2.5], [236, 180, -2.43], [238, 176, -2.4], [244, 178, -2.28], [250, 178, -2.05],
  [256, 178, -1.67], [288, 170, -1.64], [290, 186, -1.55], [364, 180, 0.26], [186, 214, 1.33], [228, 212, -2.49], [230, 208, -2.48], [236, 198, -2.41], [254, 198, -1.93], [254, 214, -1.93], [274, 196, -1.72], [274, 212, -1.8], [300, 198, -1.8], [306, 198, -1.56], [188, 236, 1.44], [192, 228, 1.35],
  [208, 228, -2.17], [210, 220, -2.36], [224, 222, -2.38], [238, 216, -2.38], [282, 232, -2.16], [292, 220, -2.26], [304, 230, -2.29], [310, 218, -2.29], [324, 222, -2.29], [358, 230, -2.28], [180, 240, 1.46], [210, 260, -2.37], [230, 262, -2.59], [204, 284, 3.04], [234, 268, -1.85], [242, 270, -2.09],
  [242, 264, -2.72], [244, 278, -2.68], [298, 270, -2.33], [318, 280, -2.63], [258, 298, -2.4], [306, 288, -2.28],
];

// ---- Routes ----
type Route = [kind: PathKind, points: Vec2[], options?: { width?: number; surface?: PathSurface; court?: true; sharedWalk?: true }];
const court = { court: true } as const;
export const ROUTES: Route[] = [
  // The two broad walks across the lawn east of the library are laid in long planks of stone, and end in pale bricks
  ["footway", [[110.3, 185.6], [107.7, 189.7], [96.6, 224], [96.2, 225.4], [95.8, 227.3], [90.8, 242]], { width: 4.6, surface: "planks" }], ["footway", [[90.8, 242], [86.7, 255.8], [86.1, 263.6]], { width: 4.6, surface: "herringbone" }],
  ["footway", [[110.3, 185.6], [111.1, 189.7], [118.3, 225], [118.5, 226.3], [121.3, 242]], { width: 4.6, surface: "planks" }], ["footway", [[121.3, 242], [124.1, 257.9]], { width: 4.6, surface: "herringbone" }],
  // From EIT and Physics down to the walk along the creek
  ["footway", [[91.8, 97.5], [95, 95.2], [103.7, 93.4], [111.9, 90.1], [120.6, 85.1], [127.6, 79.2], [131.5, 73.35]], { width: 4.2 }], ["footway", [[131.5, 73.35], [133, 71.1], [137.4, 63.4], [139.7, 58.6]], court],
  ["footway", [[107, 133], [104.4, 138.4], [104.8, 146], [104.8, 151.6]], court],
  ["footway", [[95.5, 136.9], [101, 137.4], [107, 133]], court],
  ["footway", [[144, 135.4], [145.4, 141.6], [142, 148.8], [134, 155.4], [126.1, 160.2]], court],
  ["footway", [[145.4, 141.6], [147.4, 149.3], [149.7, 160.6]], court], ["footway", [[149.7, 160.6], [150.4, 167.4]], { width: 2.6 }],
  ["footway", [[141.1, -20.7], [141, -11.3], [140.8, 9.2]], { width: 2.4, surface: "herringbone" }],
  ["footway", [[62.3, 221], [62.2, 225.9]], court],
  // Up the steps, along the planted terrace of EIT and through its covered way
  ["footway", [[140.8, 9.2], [140.8, 39]], { width: 2.6, surface: "herringbone" }], ["footway", [[140.8, 39], [139.7, 47], [139.7, 58.6]], court],
  // Lane
  ["service", [[201.5, -21.4], [201.7, -12.2], [202, 18.5], [201.8, 60], [199.4, 78], [198.4, 109.6]], { width: 5 }],
  ["footway", [[198.4, 109.6], [200, 113.4], [205, 114], [220, 116], [249, 120]], court],
  ["footway", [[198.4, 109.6], [195.8, 118], [195.4, 155.5]], court],
  ["footway", [[195.4, 155.5], [193.9, 160.2], [193.9, 168.3]], court],
  ["footway", [[193.9, 160.2], [204.6, 167.4], [212.6, 167.4], [220, 164], [229, 163.3], [237.5, 167]], court],
  ["footway", [[179.3, 167.1], [193.9, 160.2]], court],
    ["footway", [[71.3, 134.3], [80.3, 129.1], [88.2, 119], [91.7, 114.1]], { width: 3 }],
    // Lower court
  ["footway", [[237.5, 167], [245, 177], [246.6, 190], [245.6, 207.9], [247, 222.2], [252, 228.8]], court],
  ["footway", [[237.5, 167], [246, 163.8], [260, 164.3]], court], ["footway", [[214.2, 181.9], [214.8, 180.4], [216.6, 177], [216.8, 172], [214.4, 168]], court], ["footway", [[214.2, 198.3], [214.8, 199.8], [216.6, 203.2], [216.8, 208.2], [213, 217]], court],
  ["footway", [[180.1, 213.9], [193.9, 213.6], [204.8, 213.6], [213, 217], [228, 224.4], [252, 228.8], [265.4, 231], [280, 231.4], [285, 227.8], [300, 227.4], [312.7, 224.2], [315.4, 220.1]], court],
  ["footway", [[213, 217], [228, 215], [240, 211.6], [245.6, 207.9]], court], ["footway", [[193.9, 211.8], [193.9, 213.6]], court],
  ["footway", [[267.7, 225.3], [267.4, 228.6], [265.4, 231], [267, 238]], court], ["footway", [[280, 231.4], [281.6, 243.9]], court],
  // Between Engineering 2 and Pollock Hall
  ["footway", [[269.2, 164.3], [278.4, 166], [282.6, 166.4], [287, 170.6], [288, 181], [290.4, 189.6], [294.6, 199.2], [303, 210.6], [315.4, 220.1]], court],
  ["footway", [[278.4, 166], [278.6, 228], [280, 231.4]], court], ["footway", [[290.4, 189.6], [316.5, 189.4], [318.4, 187.45], [323.8, 187.45], [325.2, 189.7], [327.4, 190]], court],
  ["footway", [[315.4, 220.1], [337.8, 220.6], [355.5, 220.7]], court], ["footway", [[337.8, 220.6], [337.8, 217]], court],
  ["footway", [[340.9, 98.3], [331.8, 100.6], [319.2, 102.4], [288.1, 102], [280, 105.4], [278, 110.2]], court],
  ["footway", [[288.1, 103], [288.1, 104]], court], ["footway", [[319.2, 102.4], [319.2, 137]], court],
  // East side of Pollock Hall
    ["footway", [[366.6, 237.9], [347, 238.4], [347, 235.4]], court], ["footway", [[367.7, 158.9], [355.6, 158.9]], court], ["footway", [[365.2, 203.1], [372.3, 203.1]], court],
  // The sidewalk north of EIT is concrete up to both sides of the drive
  ["footway", [[175.3, -26.5], [171.7, -26.3]], { width: 2 }], ["footway", [[171.7, -26.3], [164.1, -25.9]], { width: 2.1 }],
  // Across the asphalt between Biology and the library
  ["footway", [[23.8, 150.9], [31.7, 145.6], [45.9, 136], [51, 134.3], [71.3, 134.3], [77.3, 135.8], [89.5, 140.4]], { width: 3.8 }], ["footway", [[51, 134.3], [44.5, 131.3], [30.1, 123.1], [23.8, 118.5]], { width: 3.4 }], ["footway", [[44.5, 131.3], [44.4, 95]], { width: 4.6 }],
  // The path past Pollock Hall ends at the sidewalk, which carries on to the crossing
  ["footway", [[355.5, 220.7], [362, 218.4], [364.1, 216.6], [366.2, 213.7], [370.6, 207], [375, 196.6], [376.9, 189.1], [377.2, 180.3], [378.5, 178.3]], { width: 2.6 }],
  // Side doors and the loading yard of Engineering 3
  ["footway", [[305.3, 39.6], [319.3, 39.6]], court], ["footway", [[326.5, 79], [331.8, 79]], court], ["footway", [[334, 88], [336.4, 88]], { width: 2 }],
  // Over the lay-by of Engineering 3, between both ends of the sidewalk
  ["footway", [[316.9, 32.2], [317.8, 35], [322.9, 50.2]], court],
  // From the winding walk to the garden door of the Graduate House
  ["footway", [house(-1.6, 7.8), [145.2, 237.8], [142, 239.4]], {}],
  // Two walks wind past its lawn. The outer one turns to concrete on the way down
  ["footway", [[142, 239.4], [142.1, 243], [143.2, 248.4], [144.7, 256]], { width: 2.2 }], ["footway", [[144.7, 256], [146.2, 262.8], [144.7, 267.9]], { width: 2.4 }],
  ["footway", [[145.2, 237.8], [145.7, 240.4], [147.2, 246.4], [150, 250.3], [154.6, 251.4], [157.4, 250.8]], court],
  ["footway", [[182.1, 269.3], [173, 269.6], [166, 269.1]], {}], ["footway", [[166, 269.1], [156.3, 268.3], [150.1, 267.6], [144.7, 267.9]], { width: 3.2 }],
  // South of Douglas Wright Engineering
  ["footway", [[227.2, 258.6], [227.2, 256]], court], ["footway", [[182, 245.4], [188.4, 245.4]], court],
  ["footway", [[181.8, 261.1], [184.6, 261.6], [187, 264], [190.3, 267.4], [193.9, 269.6], [198.1, 271.3], [211.7, 271.3]], court], ["footway", [[211.7, 271.3], [219.8, 271.3], [221.9, 271.6], [224.8, 274.8], [225.7, 279.8]], { width: 2.6 }],
  ["footway", [[182.6, 279.3], [186.6, 277], [193.6, 273.2], [198.1, 271.3]], court],
  ["footway", [[274.2, 300.4], [271.4, 301.2], [267.6, 303.5]], {}], ["footway", [[263.6, 298.6], [267.6, 303.5], [270, 306.6]], {}],
];
/** Mapped lines under the buildings, doubled edges of plazas and routes drawn again above, by their two ends. */
const REPLACED: [Vec2, Vec2][] = [
  [[110.3, 185.6], [86.1, 263.6]], [[110.3, 185.6], [124.1, 257.9]],
  [[175.3, -26.5], [164.1, -25.9]],
  [[36.9, 129.8], [36.9, 129.8]], [[23.8, 150.9], [89.5, 140.4]], [[51, 134.3], [20.9, 116.3]], [[44.5, 131.3], [44.6, 94.5]],
  [[355.5, 220.7], [378.5, 178.3]], [[153.5, 247.4], [152.2, 239.6]], [[71.3, 134.3], [91.7, 114.1]], [[87.5, 188.8], [87.5, 188.8]], [[60, 214.6], [60, 216]], [[63.8, 214.6], [64, 216]], [[60, 216], [60, 219.8]], [[64, 216], [64, 219.9]], [[60, 225.7], [60, 219.8]], [[64, 219.9], [64.2, 226.1]], [[92.9, 188.8], [87.5, 188.8]], [[64, 216], [76.4, 227]], [[88.6, 184.4], [88.7, 177.3]],
  [[204.7, 155.6], [204.7, 171.3]], [[231.4, 198.6], [245.2, 207.9]], [[288, 100], [288.1, 103.2]], [[251.6, 15.8], [255.9, 15.8]], [[255.9, 15.8], [257.7, 15.8]], [[257.7, 95.1], [257.7, 103.2]], [[260.9, 95.6], [260.9, 102.2]],
  [[260.7, 0.8], [260.7, 3.6]], [[260.7, 9.5], [260.7, 12.8]], [[345, 215.9], [345, 218.1]], [[87.1, 80.8], [87.1, 80.8]], [[136.5, 56.8], [136.5, 56.8]], [[141.2, 13.6], [141.2, 11.1]], [[141.2, 8.8], [141.1, -20.7]], [[318.6, 102.1], [318.5, 134.4]],
  [[189.9, 246.6], [192.1, 246.2]], [[195.5, 214.8], [204.1, 215]], [[205.2, 168], [213.3, 168]], [[340.9, 98.3], [272.9, 112.8]], [[204.7, 164], [213.6, 164.1]], [[330.3, 189.1], [327.3, 189.2]], [[201, 116.7], [201, 116.7]], [[245.2, 207.9], [252, 228.8]],
  [[204.7, 164], [179.3, 167.1]], [[252.9, 164], [245, 164.3]], [[278.1, 164.6], [282.6, 242.7]], [[213, 217], [213.6, 164.1]], [[195.7, 167.7], [195.4, 155.5]], [[204.1, 215], [315.4, 220.1]], [[124.7, 162.5], [148.9, 135.4]], [[213, 217], [212.7, 208.9]], [[247.8, 174.1], [252.9, 164]],
  [[110.1, 151.6], [136.5, 151.6]], [[116.1, 145.9], [115.5, 141.2]], [[120, 143.6], [120.5, 140.3]], [[127.5, 144.2], [130.6, 141.5]], [[157.4, 250.8], [173, 269.6]], [[144.7, 267.9], [153.5, 247.4]], [[182.1, 269.3], [144.7, 267.9]], [[26.4, 183.5], [35.7, 188]], [[26.3, 187.7], [26.4, 183.5]],
  [[213.3, 168], [225, 165.1]], [[205.2, 168], [179.3, 167.1]], [[290.3, 189.1], [327.3, 189.2]], [[176.8, 154.5], [197.6, 154.6]], [[91.8, 97.5], [140.5, 60.8]], [[277.3, 107.4], [290.6, 131.3]], [[203.7, 271.1], [198.1, 271]], [[195.9, 270.6], [181.8, 261.1]], [[198.1, 271], [195.9, 270.6]], [[195.5, 214.8], [180.1, 213.9]],
  [[195.9, 270.6], [182.6, 279.3]], [[193.8, 235.2], [193.1, 212]], [[217, 171.3], [217.1, 164.4]], [[179.3, 167.1], [189.8, 170.3]], [[345, 219.8], [345, 220.8]], [[345, 217.2], [355.5, 220.7]], [[218.6, 271.6], [225.7, 279.8]], [[215.6, 271.1], [218.6, 271.6]], [[345, 218.1], [345, 219.8]], [[266.8, 226.6], [266.8, 240.4]],
  [[141.5, 39], [140.7, 56.8]], [[258.6, 293], [270, 306.6]], [[189.4, 210.5], [186.6, 214.2]], [[189.4, 210.5], [193.1, 210.5]], [[269.5, 226.6], [269.5, 228.7]], [[267.3, 228.8], [267.5, 240.4]], [[338.5, 233.8], [338.5, 220.5]], [[274.4, 299.4], [267.6, 303.5]], [[189.9, 246.6], [181.9, 246.7]], [[148.6, 136.5], [98.3, 143.2]],
  [[204.7, 155.6], [204.7, 145.7]], [[200, 145.8], [200, 153]], [[201.3, 153], [201.4, 145.6]], [[193.8, 235.2], [192.1, 246.2]], [[108.1, 133.2], [108.1, 136.5]], [[366.6, 237.9], [348.5, 236]], [[238, 22.9], [238, 21.3]], [[234.1, 22.9], [234.1, 21.3]], [[202.4, 22.9], [240.7, 22.9]], [[255.9, 14.6], [254.7, 14.6]],
  [[141.5, 39], [141.2, 13.6]], [[140.7, 56.8], [140.5, 60.8]], [[108.4, 109.1], [108.4, 109.1]], [[109.1, 93.7], [107.2, 133]], [[195.4, 155.5], [195.2, 150.3]], [[195.2, 150.3], [198.4, 106.7]], [[345, 220.8], [355.5, 220.7]], [[315.4, 220.1], [345, 220.8]], [[258.2, 164], [252.9, 164]], [[245, 164.3], [235.1, 165.3]],
  [[197.9, 13.1], [202.3, 18.5]], [[141.2, 11.1], [141.2, 8.8]], [[140.5, 60.8], [142, 56.8]], [[139.9, 62.8], [143.9, 58.6]], [[143.9, 58.6], [144.9, 56.8]], [[200.1, 145.6], [200, 152.9]], [[201.3, 152.9], [201.3, 145]], [[270.7, 164], [315.4, 220.1]], [[243.9, 117.8], [201.5, -21.4]], [[203.7, 271.1], [215.6, 271.1]], [[151.1, 170.9], [141.1, 135.9]],
];
/** Three bands of low steps that curve through the quad south of the library, by their middle lines from north to south. */
export const QUAD_STEPS: Vec2[][] = ([
  [[36.5, 229], [45, 236], [45.4, 250], [37.5, 260], [37.5, 264.5]], [[41, 229], [49, 236], [49.3, 249], [41.3, 260], [41.3, 264.5]], [[49, 228.5], [53.6, 233], [53.6, 249], [45.5, 259], [45.5, 264.5]],
] as Vec2[][]).map(line => {
  let c = line;
  for (let pass = 0; pass < 3; pass++) c = [c[0], ...c.slice(1).flatMap(([x, z], i): Vec2[] => { const [a, b] = c[i]; return [[a + (x - a) / 4, b + (z - b) / 4], [a + (x - a) * 3 / 4, b + (z - b) * 3 / 4]]; }), c[c.length - 1]];
  return c;
});
/** Metres east of a band of steps. */
export const eastOf = (x: number, z: number, line: Vec2[]): number => {
  let best = Infinity, side = 1;
  for (let i = 1; i < line.length; i++) {
    const [a, b] = line[i - 1], [c, d] = line[i], u = c - a, v = d - b, t = Math.max(0, Math.min(1, ((x - a) * u + (z - b) * v) / (u * u + v * v))), r = Math.hypot(x - a - u * t, z - b - v * t);
    if (r < best) { best = r; side = Math.sign((x - a) * v - (z - b) * u) || 1; }
  }
  return best * side;
};
export const STEP_BAND = 0.7;
/** The point beside a band of steps, so many metres east of its middle line. */
export const besideSteps = (line: Vec2[], i: number, off: number): Vec2 => { const a = line[Math.max(0, i - 1)], c = line[Math.min(line.length - 1, i + 1)], l = Math.hypot(c[0] - a[0], c[1] - a[1]); return [line[i][0] + (c[1] - a[1]) / l * off, line[i][1] - (c[0] - a[0]) / l * off]; };
/** Outlines of the bands on the map. The steps are drawn there, and the paving stops just under their edges. */
export const QUAD_BANDS: Vec2[][] = QUAD_STEPS.map(line => S([...line.map((_, i) => besideSteps(line, i, 0.12 - STEP_BAND)), ...line.map((_, i) => besideSteps(line, i, STEP_BAND - 0.12)).reverse()]));
/** The quad climbs 0.4 m over each band, and rises to the street on its south. */
export const quadLevel = (x: number, z: number): number => { const s = Math.max(0, Math.min(1, (z - 246) / 23)), foot = 1.1 + 0.5 * Math.max(0, Math.min(1, (x - 34) / 14)), level = QUAD_STEPS.reduce((y, line) => y + 0.4 * Math.max(0, Math.min(1, (eastOf(x, z, line) + STEP_BAND) / (2 * STEP_BAND))), -1.15); return level + (foot - level) * s * s * (3 - 2 * s); };
export const onQuadSteps = (x: number, z: number, reach = 0): boolean => x > 30 && x < 58 && z > 227 && z < 266 && QUAD_STEPS.some(line => Math.abs(eastOf(x, z, line)) < STEP_BAND + reach);

/** Mapped walks whose ends stop short of the new network: move the first point to the second. */
const MOVED: [Vec2, Vec2][] = [[[304.4, -23.1], [304.6, -23.1]], [[216.9, -16.1], [216.9, -16.6]], [[221.8, -16.4], [221.8, -16.9]], [[260.6, -15.5], [260.6, -17]], [[298.5, -14.6], [298, -16.9]], [[354.6, 164.3], [354.4, 157.2]], [[210.4, 258.2], [210.4, 260]], [[258.1, 259.7], [257.4, 260.4]], [[259.5, 260.1], [259.2, 261]], [[245, 164.3], [246, 163.8]], [[37.6, 188.1], [36.2, 188.1]]];

/** Where the crossings of Ring Road reach its far side. */
const LANDINGS: Vec2[] = S([[386.9, 174.9], [392.6, 230.8]]), STEPS_NORTH: Vec2 = site(315.3, -31.7);

/** Mapped walks are slabs. Along the service drive north of EIT and Engineering 3 they are plain concrete. */
const SLAB_WALKS: Vec2[] = [[10, 112], [71, 0], [148.2, -30.4], [297.2, -30.4], [301, -33.6], [320.5, -33.6], [318, -20], [345, 20], [410, 170], [420, 240], [330, 316], [250, 316], [10, 275]];

export const A14_LOTS: Record<string, Vec2[]> = {
  w182469611: S([[242.5, 273.9], [230.1, 274.4], [227.2, 274.9], [225.6, 275.6], [222, 278.9], [219.9, 282.6], [219, 287.3], [219.4, 301.1], [230.6, 301.1], [232.8, 301.9], [234.1, 303.4], [234.6, 305.6], [239.3, 305.6], [239.9, 302.9], [241.4, 300.8], [244.2, 299.5], [262.9, 299.6], [261, 292], [261, 285.4], [262, 281], [262, 274.6], [257.3, 274.4]]),
  w182399002: S([[24.4, 217.2], [24.4, 241.05], [26.2, 241.47], [30.9, 241.9], [30.8, 231.7], [30.8, 224], [31.1, 217.8]]),
  w309783312: S([[296.3, 269.4], [295.7, 284.1], [307.1, 284.5], [307.7, 271.4], [302.8, 271.2], [302.9, 269.7]]),
};
/** Marked bays: dividers along the first two points, from the head of the bays towards the third. */
const bays = (first: Vec2, last: Vec2, count: number, depth: Vec2, extra: Partial<BayRow> = {}): BayRow => ({ first, last, bays: count, depth, ...extra });
export const A14_ROWS: BayRow[] = [
  // West of Douglas Wright: two rows head to head between the islands
  bays([233, 286.8], [251.6, 286.8], 7, [0, -5.4], { reserved: [6] }), bays([233, 286.8], [251.6, 286.8], 7, [0, 5.4], { reserved: [0, 1, 6] }),
  // Behind Douglas Wright, and beside the drive of the library
  bays([296.4, 275.6], [296.1, 283.6], 3, [5, 0.2]),
  bays([30.6, 218.6], [30.5, 223.8], 2, [-5, 0], { reserved: [0] }), bays([30.4, 228.4], [30.5, 241.2], 5, [-5, 0]),
];

/** The yard behind Biology 1 belongs to the next area, and slopes evenly with the drive and walk beside it. */
export const A14_YARD = "w556547010";
export const A14_LOT_IDS = new Set(Object.keys(A14_LOTS));

/** The bend of Ring Road beside Pollock Hall and Douglas Wright, as the least and greatest x and z. */
const BEND = [360, 178, 393, 263];
/** One even curve through a line, with points 4 to 7 m apart. Closer ones would hide the paint of a road from itself. */
function curved(line: Vec2[]): Vec2[] {
  const last = line[line.length - 1];
  let knots = line.reduce<Vec2[]>((out, q) => { if (!out.length || Math.hypot(q[0] - out[out.length - 1][0], q[1] - out[out.length - 1][1]) > 4) out.push(q); return out; }, []);
  if (knots[knots.length - 1] !== last) knots[knots.length - 1] = last;
  for (let pass = 0; pass < 2; pass++) knots = knots.map((q, i) => i && i < knots.length - 1 ? [0, 1].map(k => q[k] / 2 + (knots[i - 1][k] + knots[i + 1][k]) / 4) as Vec2 : q);
  return knots.flatMap((b, i): Vec2[] => {
    if (i === knots.length - 1) return [b];
    const a = knots[i - 1] ?? b, c = knots[i + 1], d = knots[i + 2] ?? c, n = Math.max(1, Math.floor(Math.hypot(c[0] - b[0], c[1] - b[1]) / 4.5));
    return Array.from({ length: n }, (_, j) => { const t = j / n; return [0, 1].map(k => (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t ** 3) / 2) as Vec2; });
  });
}
/** Ring Road and its sidewalk follow an even curve round the bend, and Laurel Trail ends at the sidewalk of University Avenue. */
function rounded(p: Path): Path {
  const line = p.points.map(q => toSite(...q)), end = line[line.length - 1];
  if (p.kind === "cycleway" && near(end, [410.6, 230.6], 0.4)) return { ...p, points: [...p.points.slice(0, -1), site(411.6, 228.4)] };
  if (!(p.kind === "road" && p.name === "Ring Road" || p.kind === "sidewalk" && p.surface === "slabs")) return p;
  const on = line.map(([x, z]) => x > BEND[0] && x < BEND[2] && z > BEND[1] && z < BEND[3]), from = on.indexOf(true), to = on.lastIndexOf(true);
  return from < 0 || to - from < 4 ? p : { ...p, points: [...p.points.slice(0, from), ...S(curved(line.slice(from, to + 1))), ...p.points.slice(to + 1)] };
}

/** At the north corner of Pollock Hall the sidewalk of Ring Road passes between the wall and the curb. That stretch is a walk of its own, which keeps its line. */
function pastCorner(p: Path): Path[] {
  const spot = (q: Vec2) => p.kind === "sidewalk" ? p.points.findIndex(o => near(toSite(...o), q)) : -1, from = spot([340.9, 98.3]), to = spot([359, 139]), door = spot([348.1, 114.3]);
  if (from < 0 || door <= from || to <= door) return [p];
  return [{ ...p, points: p.points.slice(0, from + 1) }, { ...p, kind: "footway", points: [p.points[from], p.points[door], ...S([[349.5, 116.2], [352, 122]]), p.points[to]] }, { ...p, points: p.points.slice(to) }];
}

export function withA14Access(world: WorldData): WorldData {
  const ends = REPLACED.map(([a, b]): [Vec2, Vec2] => [site(...a), site(...b)]);
  const gone = (p: Path) => (p.kind === "footway" || p.kind === "service" || p.kind === "crossing") && ends.some(([a, b]) => {
    const u = p.points[0], v = p.points[p.points.length - 1];
    return near(u, a, 0.35) && near(v, b, 0.35) || near(u, b, 0.35) && near(v, a, 0.35);
  });
  const moved = MOVED.map(([a, b]): [Vec2, Vec2] => [site(...a), site(...b)]);
  const finished = (p: Path): Path => {
    if (p.kind !== "footway" && p.kind !== "sidewalk" && p.kind !== "crossing" || p.bridge) return p;
    // The short links from the crossings of Ring Road to the trail are part of the concrete there
    if (p.kind === "footway" && p.surface === "asphalt" && LANDINGS.some(a => p.points.some(q => near(q, a, 0.4)))) return { ...p, surface: undefined, width: 3, court: true };
    if (p.kind === "footway" && [p.points[0], p.points[p.points.length - 1]].some(q => near(q, STEPS_NORTH, 0.4))) return { ...p, surface: undefined, court: true };
    const line = p.points.map(q => toSite(...q)), within = line.filter(q => inside(...q, SLAB_WALKS)).length;
    // Two walks from Biology to the library drive are slabs all the way
    if (p.surface === "asphalt" && line.some(q => near(q, [22.3, 187.8], 0.3) || near(q, [22.9, 168.5], 0.3))) return { ...p, surface: "slabs", width: 2.6 };
    // Beyond Ring Road, and on the crossings over it, paths keep the normal style of the map
    if (within < line.length / 2 || !line.every(q => insideRingRoad(...q))) return p;
    if (p.kind === "crossing") return { ...p, surface: "slabs" };
    if (p.kind === "sidewalk") {
      // The sidewalk of Ring Road is laid in the same slabs. It stops at the lay-by of Engineering 3
      const [a, c] = line, cut = near(a, [316.9, 32.2], 0.4) && near(c, [320.9, 44.4], 0.4);
      return { ...p, surface: "slabs", width: 2.4, points: cut ? [site(322.9, 50.2), ...p.points.slice(2)] : p.points };
    }
    // Below the Graduate House the walks are plain concrete
    if (line.every(([x, z]) => x > 120 && x < 166.5 && z > 255.5)) return { ...p, surface: "concrete" };
    // The walk along the south curb of the drive is laid in herringbone
    if (line.every(([, z]) => z > -18.6 && z < -9) && line.filter(([, z]) => z < -15.6).length > 2 && Math.abs(line[0][0] - line[line.length - 1][0]) > 20) return { ...p, surface: "herringbone", width: 2.2 };
    // Across the drive on the north side a walk is only worn asphalt
    if (line.every(([, z]) => z < -11.8) && line.some(([, z]) => z < -20) && Math.abs(line[0][0] - line[line.length - 1][0]) < 2) return { ...p, surface: "asphalt" };
    // A walk that never leaves a paved court needs no strip of its own. Across asphalt its slabs go on
    const spots = line.slice(1).flatMap(([x, z], i) => { const [a, b] = line[i], n = Math.max(1, Math.ceil(Math.hypot(x - a, z - b) / 0.5)); return Array.from({ length: n + 1 }, (_, k): Vec2 => [a + (x - a) * k / n, b + (z - b) * k / n]); });
    if (p.court || spots.every(q => [[0, 0], [0.4, 0], [-0.4, 0], [0, 0.4], [0, -0.4]].some(([u, v]) => onUnits(q[0] + u, q[1] + v)))) return { ...p, court: true, surface: "slabs" };
    // South of the planks the walks across the lawn go on in pale bricks
    if (line.every(([x, z]) => z > 240 && x > 84 && x < 126)) return { ...p, surface: "herringbone", width: p.width ?? 2.6 };
    return { ...p, surface: isCampusSurface(p.surface) ? p.surface : "slabs", width: p.width ?? 2.4 };
  };
  const kept = world.paths.filter(p => !gone(p)).map(p => p.points.some(q => moved.some(([a]) => near(q, a, 0.3))) ? { ...p, points: p.points.map(q => moved.find(([a]) => near(q, a, 0.3))?.[1] ?? q) } : p);
  // Paths join where they share a point. The table is in decimetres, so its ends move onto the mapped points beside them.
  const nodes = kept.flatMap(p => p.points).filter(q => inA14(...q) || near(q, site(200, -21), 12));
  const snapped = (q: Vec2): Vec2 => nodes.reduce<[Vec2, number]>((best, n) => { const d = Math.hypot(n[0] - q[0], n[1] - q[1]); return d < best[1] ? [n, d] : best; }, [q, 0.3])[0];
  const routes = ROUTES.map(([kind, points, options = {}]): Path => finished({ kind, ...options, points: S(points).map(snapped) }));
  return { ...world, buildings: a14Buildings(world), paths: [...kept.flatMap(p => pastCorner(rounded(finished(p)))), ...routes], parking: (world.parking ?? []).map((l): ParkingLot => A14_LOTS[l.id] ? { ...l, footprint: A14_LOTS[l.id], holes: l.id === "w182469611" ? LOT_ISLANDS.map(S) : undefined, surveyed: true } : l) };
}

/** Lamps here have places of their own. */
export const hasA14Lamps = (e: number, n: number): boolean => inA14(e, n);
