import type { ParkingLot, Path, PathKind, PathSurface, Vec2, WorldData } from "@wc/shared";
import type { BayRow } from "./a02Lots";
import { site, toSite, type FlightSpec } from "./a05Site";
import { a13Buildings, A13_DATUM, type Box } from "./a13Plans";
import { type Court as Paved, type Entry, FLAGS, inA14, LANE, outward, SETTS, SLABS, BRICKS, TARMAC } from "./a14Site";
import { insideRingRoad, isCampusSurface } from "./campusPaving";
import { pointInRing as inside, ringTest } from "./pavement";

// Ground plan of the arts, environment and south campus quarter (A13), in plot
// metres [x, z] along the campus grid like the buildings in a13Plans.

export type { Entry };
/** `street` is laid in the asphalt of Ring Road, other roads in that of the service drives. */
export interface Court extends Paved { street?: boolean }
const S = (points: Vec2[]): Vec2[] => points.map(p => site(...p));
const near = (a: Vec2, b: Vec2, reach = 0.6) => Math.hypot(a[0] - b[0], a[1] - b[1]) < reach;
const D = A13_DATUM;
const box = ([a, b, c, d]: Box): Vec2[] => [[a, b], [c, b], [c, d], [a, d]];

/** The quarter up to and including Ring Road, in convex parts that touch the Engineering quad. */
export const A13_PLOTS: Vec2[][] = [
  [[-112, 199], [10, 199], [10, 262], [10, 534], [-60, 545], [-128, 505], [-154, 470], [-167, 410], [-166, 370], [-144, 278]],
  [[10, 262], [250, 316], [250, 336], [210, 376], [10, 534]],
];
/** The ground is graded a little further out, so that it is finished up to the edges of the quarter. */
export const GRADE_PLOTS: Vec2[][] = [
  [[-108, 188], [14, 188], [14, 262], [14, 540], [-60, 556], [-134, 514], [-164, 474], [-177, 410], [-176, 370], [-153, 278], [-146, 240], [-134, 222]],
  [[14, 260], [21, 270], [31, 273], [62, 273], [84, 262], [88, 246], [108, 246], [112, 274], [250, 306], [262, 306], [262, 336], [214, 388], [14, 546]],
];
export const A13_PIECES: Vec2[][] = A13_PLOTS.map(S);
export const inPlotA13 = (x: number, z: number): boolean => A13_PLOTS.some(ring => inside(x, z, ring));
export const inA13 = (e: number, n: number): boolean => !inA14(e, n) && inPlotA13(...toSite(e, n));

// ---- Entrances: threshold above the datum and the way the door faces ----
const ML_ = "w43250621", AL_ = "w43250619", TC_ = "w130348900", EV1_ = "w48359807", EV2_ = "w48359806", EV3_ = "w167411346", PAS_ = "w43250606", HH_ = "w43250624", SCH_ = "w43250637";
const YARD = -2.77;
const door = (b: string, face: Entry["face"], x: number, z: number, y: number, width: number, steps = false): Entry => ({ b, at: [x, z], y, face, width, steps });
export const ENTRIES: Entry[] = [
  door(ML_, "E", 2.512, 243.5, 1.016, 1.83, true), door(ML_, "E", 2.512, 246.1, 1.016, 1.83, true), door(ML_, "W", -14.235, 225.565, YARD, 1.87), door(ML_, "W", -14.235, 263.819, YARD, 1.87),
  door(ML_, "W", -14.235, 272.387, YARD, 1.77, true), door(ML_, "N", -16.738, 240.174, YARD, 1.82), door(ML_, "S", -5.866, 273.908, YARD, 1.88, true),
  door(AL_, "W", 33.209, 289.64, 0.801, 1.83), door(AL_, "W", 33.209, 291.46, 0.801, 1.83), door(AL_, "N", 50.13, 273.187, 1.675, 1.77), door(AL_, "N", 51.94, 273.187, 1.675, 1.77), door(AL_, "S", 50.13, 307.914, 1.675, 1.77), door(AL_, "S", 51.94, 307.914, 1.675, 1.77),
  door(EV1_, "N", -20.619, 304.953, 1.246, 2.9, true), door(EV1_, "S", -20.619, 335.365, 1.246, 2.9, true), door(EV1_, "N", -31.6, 304.953, -2.5, 1.9), door(EV1_, "W", -60.6, 316.5, YARD, 1.9),
  door(EV2_, "W", -120.5, 331.357, YARD, 1.94), door(EV2_, "E", -75.4, 316.52, YARD, 1.86), door(EV2_, "N", -62.16, 324.3, YARD, 1.02), door(EV2_, "S", -64.01, 334.274, 1.02, 2.6, true),
  door(EV3_, "W", -105.899, 303.364, YARD, 1.85), door(EV3_, "E", -75.409, 303.232, YARD, 1.85), door(EV3_, "N", -97.24, 284.296, -2.8, 1.84), door(EV3_, "W", -76.974, 354.84, -2.72, 1.05),
  door(PAS_, "N", -66.338, 365.29, 2.4, 2.06, true), door(PAS_, "W", -78.154, 375.321, -0.08, 1.3), door(PAS_, "W", -78.154, 367.211, -0.12, 1.3), door(PAS_, "E", -35.01, 469.922, -1.75, 2.06), door(PAS_, "N", -82.532, 414.184, -1.8, 1),
  door(TC_, "N", 91.27, 294.349, 1.602, 1.95), door(TC_, "W", 92.69, 319.916, 1.602, 1.13), door(TC_, "W", 92.69, 339.115, 1.602, 1.12), door(TC_, "N", 97.669, 256.762, 1.602, 1.11), door(TC_, "E", 108.649, 313.435, 1.602, 1.94),
  door(HH_, "E", 75.522, 353.046, 2.135, 1.84), door(HH_, "N", 49.235, 326.45, 2.135, 1.86), door(HH_, "W", 36.677, 352.665, 2.135, 1.79), door(HH_, "N", 34.413, 365.091, 2.135, 1.9), door(HH_, "N", 31.774, 365.091, 2.135, 1.9), door(HH_, "N", 29.154, 365.091, 2.135, 1.9),
  door(HH_, "N", 15.884, 353.646, 2.135, 1.82), door(HH_, "N", 11.4, 356.574, 2.135, 1.82), door(HH_, "W", -22.88, 385.104, 2.135, 1.19), door(HH_, "S", 11.313, 429.529, 2.135, 1.92), door(HH_, "S", 13.56, 429.529, 2.135, 1.92), door(HH_, "S", 15.83, 429.529, 2.135, 1.92),
  door(HH_, "E", 53.244, 395.861, 2.1, 1.19),
  door(SCH_, "N", 180.553, 292.611, 1.02, 1.6), door(SCH_, "N", 183.097, 296.89, 1.02, 1.75), door(SCH_, "N", 184.927, 296.89, 1.02, 1.75), door(SCH_, "S", 183.097, 322.864, 1.02, 1.75), door(SCH_, "S", 184.927, 322.864, 1.02, 1.75),
  door(SCH_, "S", 201.207, 327.644, -2.638, 1.16), door(SCH_, "E", 214.5, 307.9, -2.638, 1.87), door(SCH_, "E", 179.438, 286.551, 1.02, 1.63), door(SCH_, "S", 166.491, 322.81, 1.06, 1.6),
  door(SCH_, "S", 166.472, 336.857, 1.859, 1.6, true), door(SCH_, "S", 173.432, 336.86, 1.02, 1.6, true),
];

// ---- Ring Road: its middle, the middle of the sidewalk beside it, and the kerbs of the three lay-bys for buses ----
const ROAD_WEST: Vec2[] = [[-118.8, 281.6], [-129.4, 314.1], [-135.2, 332.1], [-138.9, 350.4], [-141.1, 362.6], [-142.3, 373.8], [-141.9, 383.4], [-142.1, 405.1], [-138.2, 432.4], [-127.9, 460.7], [-120.8, 477.5]];
const WALK_WEST: Vec2[] = [[-128, 333.7], [-128.4, 343.6], [-130.4, 352.1], [-132.9, 366.6]], WALK_SOUTH_WEST: Vec2[] = [[-131.9, 390.2], [-131.8, 392.6], [-130.1, 414.4], [-130.4, 417.2], [-131.8, 421.6], [-126.8, 444.1], [-122.4, 455.2], [-117.1, 467], [-113.3, 475]];
export const LAYBYS: { kerb: Vec2[]; road: Vec2[]; line: [Vec2, Vec2][]; }[] = [
  { kerb: [[-121.4, 302], [-122.4, 305], [-124, 311.4], [-125, 316.4], [-126.2, 321], [-127.5, 325.5], [-128.6, 330], [-131.2, 337.5], [-133, 343], [-134.6, 348]], road: [[-137.6, 348], [-134.6, 334], [-128.6, 314.1], [-124, 302]], line: [[[-125.4, 306.2], [-126.6, 310]], [[-127.7, 315], [-133.3, 333.6]], [[-133.3, 333.6], [-135.6, 345]]] },
  { kerb: [[-137.4, 389], [-135.6, 391.5], [-134.3, 396], [-133.5, 405], [-132.9, 412], [-133.2, 417], [-135.3, 424.4]], road: [[-138.8, 424], [-141, 405.1], [-141, 389]], line: [[[-137.3, 393.6], [-136.7, 403]], [[-136.7, 403], [-134.9, 420.6]]] },
  { kerb: [[41.4, 487.7], [43.2, 484.4], [44.7, 481], [46.3, 477.9], [80.6, 445.5], [93.3, 435], [97.6, 432.4], [101.8, 429]], road: [[105, 430.6], [46.6, 485.4], [43, 488.6]], line: [[[45, 484], [79.2, 451.8]], [[79.2, 451.8], [97.4, 434.6]]] },
  { kerb: [[145.6, 388.2], [148, 383], [150, 379.5], [152, 377], [163, 366.8], [166, 365], [171, 363.4]], road: [[171.4, 366.8], [160, 376.6], [146, 389.6]], line: [[[148.4, 385], [169, 365.8]]] },
];

// ---- Courts ----
export const COURTS: Court[] = [
  // West of Environment 2 and 3, up to the sidewalk of Ring Road, and the strip beside the drive
  { color: BRICKS, ring: [[-110.8, 281.7], [-70.4, 281.7], [-69.6, 282.8], [-69.6, 284.4], [-110.8, 284.4], [-110.8, 294.8], [-116, 311.6], [-113.4, 311.6], [-113.4, 322.2], [-120.5, 322.2], [-120.5, 334], [-128, 333.7], [-131.6, 332], [-126.4, 314.1], [-117.2, 285.5], [-115.4, 281.7]],
    lawns: [[[-111.3, 287], [-112.6, 287.2], [-115, 293], [-111.2, 293.8]], [[-115.4, 295.8], [-112.3, 295.8], [-113.8, 301.6], [-116.9, 301.4]], [[-117, 305.2], [-117, 312.2], [-119.6, 312.2], [-117.8, 305.2]], [[-115, 313], [-115, 321.4], [-122.3, 321.4], [-119.9, 313]], [[-121.2, 323.2], [-121.2, 330], [-125.1, 330], [-122.9, 323.2]]] },
  // The sidewalk reaches the kerb of Ring Road, which steps back at the lay-bys
  { ring: [...WALK_WEST, [-139.2, 366.6], [-138, 352.1], [-134, 333.7]] }, { ring: [...WALK_SOUTH_WEST, ...ROAD_WEST.slice(6).reverse().map(([x, z]): Vec2 => [x + 1.5, z])] },
  { ring: [[20, 503.2], [34.4, 489.5], [37.7, 486.4], [42.7, 481.7], [43.7, 478.7], [79.4, 444.8], [93, 433], [97.2, 431], [103.5, 426.4], [107, 429], [40, 491.6], [22.6, 507.2], [21.7, 505.8]] }, { ring: [[173, 355.2], [170.9, 358.6], [165.6, 359.4], [164.8, 362], [153, 373.4], [150.3, 378], [146.5, 384.7], [140, 392.2], [142.6, 393.4], [161, 376], [176.6, 361.8], [177.8, 359.2]] },
  ...LAYBYS.map(({ kerb, road }): Court => ({ road: true, street: true, ring: [...kerb, ...road] })),
  // The shelter at South Campus Hall stands behind the sidewalk
  { ring: [[150.2, 374.6], [150.6, 370.6], [155.4, 366], [158.8, 365], [159.6, 367]] },
  // Between the crossing and the drive into the Environment yard, and at the foot of the stairs from the theatre and from PAS
  { ring: [[-111.6, 270.4], [-105.8, 270.2], [-103.8, 274.2], [-108, 275.4], [-112.8, 274]] }, { ring: [[0.8, 460.6], [-1.6, 456.6], [-4.8, 457.8], [-4.8, 462.4]] }, { ring: [[2.8, 516.2], [5.2, 513.9], [6.4, 514.5], [7.8, 513.9], [14.4, 507.2], [15.1, 507.3], [17.4, 510.5], [18, 511.4], [9.8, 520.6], [3.2, 526.2], [-1.2, 524.4]] },
  // The sidewalk round the south bend lies right behind the kerb
  { ring: [[1, 523.5], [-1.5, 526], [-10.6, 532.6], [-17, 536], [-26, 539], [-30.6, 540], [-39, 540], [-47.5, 539], [-56.5, 536.6], [-65.5, 532.5], [-79, 520.8], [-90, 508.5], [-101.9, 495], [-112.6, 475.4], [-117.8, 475.4], [-106.8, 493.6], [-93, 509.9], [-85.6, 517.6], [-71, 531.6], [-59.5, 538.2], [-52.8, 540.6], [-40.3, 542.5], [-33.8, 542.9], [-26, 541.2], [-18.2, 539.4], [-10.9, 536.1], [-4.6, 532.2], [3.2, 526.2]] },
  // Landings of the two stairs on the walk from PAS
  { color: SLABS, ring: [[-6.5, 503.5], [-4, 501.1], [-2.5, 502.7], [-5, 505.1]] }, { color: SLABS, ring: [[-4, 510.7], [-1, 507.8], [1.9, 510.7], [-1, 513.7]] },
  // In the recesses of the lecture hall's doors
  { color: SLABS, ring: box([46.6, 270.4, 55.8, 273.3]) }, { color: BRICKS, ring: box([46.6, 307.8, 55.8, 310.3]) },
  // Asphalt beside Environment 3, up to the racks
  { color: LANE, road: true, ring: [[-69.5, 275], [-60, 275], [-60, 288.9], [-69.5, 289]] },
  // A slab between two rails carries the walk from Ring Road over a hollow
  { ring: [[-129.3, 355.1], [-127.4, 353.3], [-124.2, 356.7], [-126.1, 358.5]] },
  // Under the canopy of Environment 3
  { color: FLAGS, ring: [[-110.8, 284.4], [-108.3, 284.4], [-108.3, 294], [-105.9, 294], [-105.9, 307.5], [-113.4, 307.5], [-113.4, 311.6], [-116, 311.6], [-110.8, 294.8]] },
  // The court between the three Environment buildings, and the walk past its garden
  { color: SLABS, ring: [[-69.6, 289], [-59.4, 288.7], [-58.2, 287], [-40, 287.3], [-36, 287.4], [-30.5, 285.8], [-26.5, 285.6], [-26.5, 292.8], [-36, 292.3], [-43, 291.4], [-53, 291], [-55, 291.6], [-58.6, 294.5], [-60.4, 298.5], [-60.5, 305.6], [-59.7, 305.9], [-59.7, 324.3], [-66.9, 324.3], [-66.9, 322.6], [-75.4, 322.6], [-75.4, 300.4], [-69.6, 300.4]] },
  // Cobbles north of Environment 1, narrowing towards the main walk
  { color: SETTS, ring: [[-26.5, 285.6], [-10, 285.6], [-6, 287.6], [1, 289.6], [22, 290.6], [22, 293.2], [2.5, 293], [-7, 294.7], [-13.5, 297.6], [-16.6, 299.7], [-23.6, 299.7], [-26.5, 293]] },
  // The main brick walk past the lecture hall to the forecourt of Hagey Hall
  { color: BRICKS, ring: [[22, 270.5], [25.2, 270.5], [25.2, 287], [30.8, 287], [30.8, 283.6], [33.2, 283.6], [33.2, 297.6], [30.8, 297.6], [30.8, 294.4], [25.2, 294.4], [25.2, 314], [26.2, 317.4], [28.2, 318.8], [31.5, 319.6], [47.4, 319.6], [47.4, 307.9], [54.4, 307.9], [54.4, 319.6], [77.4, 319.9], [77.4, 324.7], [60.4, 324.9],
    [51.2, 324.9], [51.2, 326.5], [47.2, 326.5], [47.2, 325.3], [35.6, 325.3], [31, 324.5], [28.2, 326.6], [27, 330], [27, 346], [29.6, 349.4], [32.6, 350.8], [36.7, 351], [36.7, 365.1], [26.8, 365.1], [26.2, 362], [24.4, 360.6], [21.4, 359.6], [18.6, 357], [18.6, 353.6], [13.2, 353.6], [13.2, 356.6], [9.2, 356.6], [9.2, 355.7], [7, 355.7], [7, 353.4], [10, 353.4], [22, 353.4], [22, 348.2], [14.4, 347.8], [14.4, 345.4], [22, 344.8]] },
  // Head of the stairs up from the lower court
  { color: BRICKS, ring: box([12.4, 351.4, 22.4, 353.7]) },
  // The pad at the end of the lane south of Environment 1
  { color: SLABS, ring: box([9.8, 345.2, 14.4, 347.8]) },
  // Terrace along the north side of Hagey Hall
  { color: SLABS, ring: [[-25.6, 353.4], [7, 353.4], [7, 355.7], [-18.2, 355.7], [-18.2, 358.6], [-22.9, 358.6], [-25.6, 358.6]] },
  // Yards beside the sunken ground floor of Modern Languages
  { color: SLABS, ring: [[-33.8, 240.1], [-34.4, 236.2], [-36.2, 232.4], [-31, 229.4], [-25, 226.6], [-22.4, 226.4], [-22.4, 213.6], [-17.3, 213.6], [-15.9, 215], [-14.3, 216.6], [-14.3, 240.1]] },
  { color: TARMAC, ring: [[-33.8, 249.5], [-14.3, 249.5], [-14.3, 273.8], [-16.5, 273.8], [-16.5, 269], [-20, 269], [-20.8, 267.6], [-24, 262], [-28, 257.6], [-32.4, 254]] },
  // Between the foot of the stairs from Hagey Hall and the sidewalk, and below a stoop of South Campus Hall
  { color: SLABS, ring: [[-32, 486.4], [-30, 486.4], [-29.9, 490.2], [-32.3, 490.2]] }, { color: SLABS, ring: [[35.9, 483.9], [38.3, 486.3], [35.7, 488.9], [33.3, 486.5]] }, { color: SLABS, ring: box([165.1, 338.4, 167.9, 340.6]) },
  // Below the steps from the lane to Hagey Hall
  { color: BRICKS, ring: box([-22.4, 344.9, -19.2, 347]) },
  // At the lower doors of PAS
  { color: SLABS, ring: box([-93.7, 468.6, -91.2, 471.2]) }, { color: SLABS, ring: box([-90.5, 471.8, -88, 474.4]) },
  { color: TARMAC, ring: box([-16.5, 273.7, -3.6, 276.7]) }, { color: SLABS, ring: [[30.4, 270], [47.4, 270], [47.4, 272.4], [46.6, 272.4], [46.6, 271.1], [30.4, 271.1]] },
  // Its forecourt on the east
  { color: SLABS, ring: [[4.3, 238.4], [10.6, 238.4], [11.8, 240.6], [21.6, 241.3], [21.6, 248.5], [11.8, 249], [11.7, 251.2], [10.4, 255.6], [5.7, 255.6], [5.7, 249.3], [4.3, 249.2]] },
  // Beside Hagey Hall and the car park of Environment 2
  { color: LANE, road: true, ring: [[-54.5, 360.2], [-56.2, 358.5], [-73.4, 358.5], [-73.4, 360.4], [-82, 360.4], [-87, 361.3], [-88.6, 362.6], [-91.6, 367.6], [-95.5, 371.8], [-95.5, 376.9], [-94, 377.4], [-95.5, 378.2], [-84.6, 378.2], [-84.6, 392], [-84.3, 414], [-81.5, 414], [-81.5, 404.7], [-78.3, 404.7], [-78.3, 365.2], [-54.5, 365.2]] },
  { color: LANE, road: true, ring: [[56.6, 387.1], [64.5, 387.3], [67.8, 389.6], [69.8, 393.6], [70.2, 402], [71.5, 407], [75, 410.3], [78, 411.6], [76, 416.6], [71.5, 420.2], [67.6, 422.2], [68, 418.5], [66.5, 415], [63, 414], [57.6, 413.9], [55.6, 413.8], [53.6, 411.2], [53.6, 399.6], [56.6, 399.6]] },
  // The raised walk to its white door
  { color: SLABS, ring: [[53.25, 382], [55.9, 382], [55.9, 397.4], [53.25, 397.4]] },
  { color: SLABS, ring: [[46.6, 370.2], [51.6, 370.2], [51.6, 378.2], [69, 378.2], [69, 380.7], [77.6, 380.7], [77.6, 384.6], [60.8, 384.6], [60.8, 382], [51.6, 382], [51.6, 385.6], [45.4, 385.6], [45.4, 370.2]] },
  // In front of the stair door of Environment 3
  { color: SLABS, ring: box([-80.7, 353.7, -76.9, 357.1]) },
  // West of the car park: a pad beside the walk from Ring Road
  { color: SLABS, ring: [[-122.6, 389.4], [-115, 389.4], [-115, 393.2], [-122.6, 393.8]] },
  // A crescent between two rows of stones
  { color: TARMAC, ring: [[-115.4, 359.8], [-111.8, 357.9], [-107.5, 357.4], [-103.6, 358.8], [-100.9, 361.1], [-99.8, 364.2], [-102.4, 364.6], [-103.8, 362.2], [-106.5, 360.7], [-110, 360.5], [-113.7, 361.8]] },
  // East side of the lecture hall
  { color: SLABS, ring: [[74.9, 270.5], [77.4, 270.5], [77.4, 310.2], [74.9, 310.2], [74.9, 292.5], [73.5, 292.5], [73.5, 287.3], [74.9, 287.3]] },
  // Tatham Centre: in front of the west porch and the east door
  { color: SLABS, ring: [[86.6, 287.2], [92.5, 287.2], [92.5, 294.4], [86.6, 294.4]] },
  { color: SLABS, ring: [[106.3, 309.6], [107.5, 309.3], [107.4, 308], [109.4, 305.4], [112.2, 307.9], [115.1, 310.6], [116.6, 310.4], [118.8, 322.4], [118.8, 325.9], [110, 325.9], [108.8, 325.4], [106.3, 325]] },
  // Hagey Hall: the east door, and the walk in front of the theatre
  { color: SLABS, ring: [[75.6, 351.2], [77.6, 351.2], [77.6, 354.2], [82.6, 354.2], [82.6, 356.8], [77.6, 356.8], [76.5, 355.2], [75.6, 355.2]] },
  { color: SLABS, ring: [[2.6, 433.4], [6.5, 430.6], [9.6, 430], [9.6, 429.6], [31, 429.6], [29.4, 431.6], [30.4, 434.2], [22.6, 434.8], [11.6, 435.6], [7.6, 435.8]] },
  // West of South Campus Hall
  { color: SLABS, ring: [[151.6, 326.6], [152.4, 323], [165.2, 323], [165.2, 334.5], [157.2, 334.8], [154.4, 337.4], [150.8, 334.2]] },
  // From its south door to Ring Road, and along its east side
  { color: SLABS, ring: [[181.9, 323], [186.5, 323], [186.5, 329.8], [196, 329.8], [202.2, 336.2], [214.2, 334.4], [214.4, 300.95], [218.2, 300.95], [218.6, 331.4], [216.6, 336.6], [216.4, 341.8], [205, 346.8], [190.6, 353.6], [183, 357.4], [177.8, 359.2], [173, 355.2], [181.9, 340.8]] },
  // Loading dock below the retaining wall
  { color: LANE, road: true, ring: [[195.6, 293.3], [219.1, 293.3], [219.4, 301.2], [195.6, 301.2]] },
  { color: SLABS, ring: [[179.4, 281.4], [189, 281.4], [189.2, 292.4], [186.4, 292.6], [186.4, 296.9], [181.7, 296.9], [181.7, 292.6], [179.4, 292.6]] },
];
/** Planted soil outside the courts. */
export const BEDS: Vec2[][] = [
  // Garden of the Environment court
  [[-26.9, 293.3], [-24.2, 299.8], [-26.5, 304.6], [-60.2, 304.6], [-60, 298.7], [-58.3, 294.9], [-54.9, 292], [-53, 291.4], [-43, 291.8], [-36, 292.7]],
  box([-60, 335.6, -24.2, 337]), box([-17.6, 335.6, 1.6, 337]),
  // Tatham Centre
  box([88.8, 264, 92.4, 283.8]), box([87.3, 321, 92.4, 338]), box([106.2, 260, 109.6, 301]), box([106.2, 331.4, 109.6, 343.2]),
  // Between the rows of stone seats
  [[130.6, 344.6], [134.2, 341.6], [137.4, 345.8], [132, 351.6], [130.6, 351.6]], [[132.4, 357.4], [139, 350.6], [142.4, 353], [136.6, 358.4]], [[139.4, 359.6], [146, 354.2], [147, 355.4], [140.6, 360.8]], [[141.8, 364], [149.4, 356.8], [151.4, 357.4], [143.6, 364.4]],
  [[142.4, 371], [146, 366.4], [154, 359], [159.6, 357.2], [156, 360.6], [143.6, 371.8]], [[146, 376], [147, 372.8], [152.6, 367.6], [160, 361.6], [163.4, 359.9], [153.2, 368.8], [149.2, 372.8], [146.2, 376.8]],
  [[120.6, 355.6], [127.8, 355.6], [126.2, 358.2], [122.8, 357.6]],
  Array.from({ length: 14 }, (_, i): Vec2 => [124.7 + 4.9 * Math.cos(i * Math.PI / 7), 393.6 + 5.4 * Math.sin(i * Math.PI / 7)]),
  // Island of the drive at the theatre
  [[14, 442], [15, 439.6], [17, 438.5], [26.8, 438.6], [28, 440], [27, 442.6], [20.6, 449.2], [17.2, 450.2], [14.8, 448.8], [13.9, 446]],
];
/** The wooden shed in the fenced yard west of PAS: its corners, and the fence round it. */
export const SHED: Vec2[] = [[-125.4, 408.3], [-122.3, 406.7], [-120.2, 410.5], [-123.3, 412.1]];
export const YARD_FENCE: Vec2[] = [[-107.5, 399.1], [-115, 395.4], [-123.8, 395.1], [-127.5, 395.8], [-128.9, 400], [-128.2, 413], [-128.5, 420.4], [-127.6, 426.7], [-125.1, 436.9], [-115.4, 436.1], [-107.5, 434.6]];
/** Stairs between walls or steep banks. The ground is cut a little further out, so it stays under the ends of the treads. */
export const SUNKEN: Vec2[] = [[45.2, 495.9], [0.7, 511.5], [-25.9, 353.4], [-92.45, 476.45], [-95.25, 472.85]];
/** Lawns left open inside courts. */
export const LAWNS: Vec2[][] = COURTS.flatMap(c => c.lawns ?? []);

// Every level door opens onto paving over its whole width.
for (const { at: [x, z], face, width, steps } of ENTRIES) {
  if (steps) continue;
  const [u, v] = outward(face), half = width / 2 + 0.4, at = (d: number, s: number): Vec2 => [x + u * d - v * s, z + v * d + u * s];
  const under = COURTS.filter(c => inside(...at(1.2, 0), c.ring)), bare = [0.4, 1.2, 2].some(d => [-half + 0.1, 0, half - 0.1].some(s => !COURTS.some(c => inside(...at(d, s), c.ring))));
  if (bare) COURTS.push({ color: under[0]?.color ?? SLABS, ring: [at(-0.1, -half), at(2.1, -half), at(2.1, half), at(-0.1, half)] });
}
const courts = COURTS.map(({ ring, lawns, color, road }) => { const contains = ringTest(ring); return { color, road, paved: (x: number, z: number) => contains(x, z) && !lawns?.some(l => inside(x, z, l)) }; });
export const onCourt = (x: number, z: number): boolean => courts.some(c => c.paved(x, z));
const onUnits = (x: number, z: number): boolean => courts.some(c => !c.road && c.paved(x, z));
export const isBedA13 = (x: number, z: number, reach = 0): boolean => [...BEDS, ...LAWNS].some(r => inside(x, z, r) || reach > 0 && [[reach, 0], [-reach, 0], [0, reach], [0, -reach]].some(([u, v]) => inside(x + u, z + v, r)));

// ---- Stairs, ramps and footbridges ----
const deck = ([a, b, c, d]: Box, top: number): FlightSpec => ({ x: c, z: (b + d) / 2, dx: 1, dz: 0, width: d - b, landing: c - a, top: top + D, foot: top + D, run: 0.01 });
const R = Math.SQRT1_2;
/** Middle of the landing at the lawn end of the footbridge into South Campus Hall. */
export const BRIDGEHEAD = 285;
/** The raised roof over the lower floor of PAS, with a stair down to the lawn. */
export const PAS_TERRACE: Box[] = [[-54.4, 387.2, -38.3, 403.1], [-46, 461.7, -38.2, 482], [-43.9, 473.7, -29.3, 482], [-50.6, 478.6, -45.9, 482], [-38.3, 471.3, -29.3, 473.8]];
export const a13Flights: FlightSpec[] = [
  // Modern Languages: the porch with its steps and ramp, and over the rise on the west
  deck([2.5, 240.4, 6, 249.2], 1.016), deck([4.2, 238.4, 10.4, 241.6], 1.016), { x: 5.9, z: 244.7, dx: 1, dz: 0, width: 6, landing: 0.2, top: 1.016 + D, run: 1.8, foot: 0.1 + D, pale: true },
  { x: 9.35, z: 238.5, dx: 0, dz: -1, width: 1.95, landing: 0.2, top: 1.016 + D, run: 12.5, foot: -0.12 + D, ramp: true, pale: true },
  { x: -18.2, z: 277.1, dx: 0, dz: -1, width: 3, landing: 0.6, top: D, run: 8, foot: YARD + D, rest: 2.4, pale: true }, { x: -18.2, z: 277.6, dx: 0, dz: 1, width: 3, landing: 0.6, top: D, run: 3.4, foot: -1.22 + D, pale: true },
  // Down the bank north of the lecture theatre
  { x: -30.3, z: 204.2, dx: 0, dz: 1, width: 2.4, landing: 0.3, top: -0.5 + D, run: 7, foot: -2.85 + D },
  // Environment 1: the broad steps on both sides
  { x: -20.62, z: 302.8, dx: 0, dz: -1, width: 4.6, landing: 2.2, top: 1.246 + D, run: 3.1, foot: -0.45 + D, flare: 1.7 }, { x: -20.9, z: 337.6, dx: 0, dz: 1, width: 4.6, landing: 2.3, top: 1.246 + D, run: 4.1, foot: -0.56 + D, flare: 1.4 },
  // Hagey Hall: up to the terrace, up to the court, and down to Ring Road
  { x: -20.8, z: 353.2, dx: 0, dz: -1, width: 2.7, landing: 0.5, top: 2.05 + D, run: 6.6, foot: -0.53 + D, rest: 1.8 }, { x: 15.5, z: 351.5, dx: 0, dz: -1, width: 5.8, landing: 0.3, top: 2.08 + D, run: 3.1, foot: 0.02 + D, paved: true }, { x: 21.9, z: 346.5, dx: -1, dz: 0, width: 3, landing: 0.3, top: 1.74 + D, run: 3.2, foot: 0.02 + D, paved: true },
  // From the lawn beside PAS up to the walk along the west side, down to the stair door of Environment 3, and from Ring Road down to the car parks south of it
  { x: -25.9, z: 353.4, dx: -1, dz: 0, width: 2.2, landing: 0.3, top: 2.05 + D, run: 3.6, foot: D }, { x: -78.9, z: 360.2, dx: 0, dz: -1, width: 2.4, landing: 0.3, top: -0.85 + D, run: 3.4, foot: -2.72 + D },
  { x: 111.8, z: 434.1, dx: 0.64, dz: 0.768, width: 2.2, landing: 0.3, top: -3.58 + D, run: 3.4, foot: -5.6 + D }, { x: 45.2, z: 495.9, dx: R, dz: R, width: 2.6, landing: 0.3, top: -3.98 + D, run: 3.6, foot: -5.52 + D },
  { x: 5.8, z: 454.9, dx: -0.86, dz: 0.51, width: 3.04, landing: 0.8, top: 1.5 + D, run: 7.2, foot: -1.35 + D, rest: 1 }, { x: 21.2, z: 470.6, dx: R, dz: R, width: 3.2, landing: 1, top: 0.8 + D, run: 5, foot: -0.64 + D }, { x: 29.6, z: 480.2, dx: R, dz: R, width: 3.2, landing: 1, top: -1.2 + D, run: 8, foot: -3.66 + D, rest: 1.4 },
  { x: 54.55, z: 397.4, dx: 0, dz: 1, width: 2.5, landing: 0.3, top: 2.1 + D, run: 2.2, foot: 0.86 + D },
  { x: 90.4, z: 414.4, dx: 0.69, dz: 0.724, width: 3, landing: 1, top: -1.25 + D, run: 9.6, foot: -3.13 + D, rest: 5.6 },
  { x: -7.1, z: 500.4, dx: R, dz: R, width: 2.7, landing: 0.4, top: -0.35 + D, run: 2.7, foot: -1.28 + D },
  { x: 0.7, z: 511.5, dx: R, dz: R, width: 3.2, landing: 1.6, top: -1.78 + D, run: 4.8, foot: -3.9 + D },
  // Both ways down to the lower door of PAS
  { x: -95.25, z: 472.85, dx: R, dz: -R, width: 1.7, landing: 0.99, top: 0.3 + D, run: 3.2, foot: -1.8 + D, paved: true }, { x: -92.45, z: 476.45, dx: R, dz: -R, width: 1.7, landing: 0.43, top: 0.3 + D, run: 3.2, foot: -1.8 + D, paved: true },
  // The level apron in front of them, and between them up to the tower
  { x: -94.353, z: 475.15, dx: R, dz: -R, width: 6.23, landing: 1.4, top: 0.3 + D, foot: 0.3 + D, run: 0.01, paved: true }, { x: -92.727, z: 473.525, dx: R, dz: -R, width: 2.83, landing: 2.3, top: 0.3 + D, foot: 0.3 + D, run: 0.01, paved: true },
  ...PAS_TERRACE.map(b => deck(b, 2.425)), { x: -31, z: 482.1, dx: 0, dz: 1, width: 1.9, landing: 0.3, top: 2.425 + D, run: 4.4, foot: 0.12 + D },
  // South Campus Hall: from the south door to Ring Road, and two stoops
  { x: 184.2, z: 330.8, dx: 0, dz: 1, width: 4.4, landing: 0.6, top: 1.02 + D, run: 7.2, foot: -2.4 + D, rest: 1.2 }, { x: 166.47, z: 338, dx: 0, dz: 1, width: 2.3, landing: 1.2, top: 1.859 + D, run: 0.9, foot: 1.2 + D }, { x: 173.43, z: 338, dx: 0, dz: 1, width: 2.3, landing: 1.1, top: 1.02 + D, run: 0.6, foot: 0.7 + D },
  // From the footbridge over its loading dock down to the lawn
  { x: 207.5, z: BRIDGEHEAD, dx: -1, dz: 0, width: 1.9, landing: 1.9, top: 3.98 + D, run: 1.7, foot: 3 + D },
];
/** Footbridges as [from, to, half width, level at both ends above the datum]. */
export const FOOTBRIDGES: { a: Vec2; b: Vec2; half: number; y0: number; y1: number }[] = [
  { a: [-65.7, 334.2], b: [-65.7, 346], half: 2.95, y0: 1.02, y1: 1.02 }, { a: [-65.7, 346], b: [-65.7, 365.4], half: 2.95, y0: 1.02, y1: 2.4 }, { a: [5.1, 343], b: [5.1, 353.6], half: 1.75, y0: 2.12, y1: 2.06 },
  { a: [208.45, BRIDGEHEAD + 0.95], b: [208.45, 301.9], half: 0.95, y0: 3.98, y1: 4.22 },
];

// ---- Finished levels, above the datum ----
/** Walls that hold one level above another. */
export const RETAINING: [Vec2, Vec2][] = [
  [[195.6, 292.9], [219.5, 292.9]], [[-16.55, 276.95], [2.6, 276.95]], [[-16.55, 276.95], [-16.55, 269.2]], [[181.7, 330.6], [181.7, 341]], [[186.7, 330], [186.7, 338.4]], [[56.05, 385.3], [56.05, 399.55]],
];
/** Level places. The third number is how far the ground round one takes to join it, where that has to be short. */
export const LEVELS: [Box, number, number?][] = [
  [[-16.4, 216.6, -14.3, 240], YARD], [[-16.4, 249.6, -14.3, 276], YARD], [[-16.4, 274, -3.6, 276.6], YARD, 3], [[-93.7, 468.6, -91.2, 471.2], -1.86, 1], [[-90.5, 471.8, -88, 474.4], -1.86, 1],
  [[-4.4, 456.6, 0.6, 461.6], -1.35, 1.5], [[-20, 268.4, -16.6, 270], YARD, 2], [[12.2, 351.6, 22.4, 353.7], 2.06, 1.5], [[-80.8, 353.8, -77, 357.2], -2.74, 1],
  [[195, 293.8, 205, 301.2], -3.5, 3], [[53, 381, 56, 397], 2.08, 1], [[53, 400, 58, 402], 0.84, 1.5], [[171.9, 336.2, 175, 338], 0.93, 1], [[57, 382, 68, 385], 2, 1.6], [[-122.4, 389.6, -115.2, 393.4], -0.3, 6],
  [[1, 238, 6.4, 249.2], 0.08], [[7, 354, 13, 356.4], 2.08], [[-24, 354.4, 6.8, 355.6], 2.05], [[9.2, 429.8, 17.8, 431.4], 2.02, 4], [[182.2, 323, 186.3, 330.3], 1],
];
/** Steady slopes: [line, half width, level at each of its points, width over which the ground beside it joins]. */
export const GRADED: [Vec2[], number, number[], number?][] = [
  // Along the west side of Hagey Hall, past the yard of PAS, and down to the sidewalk below South Campus Hall
  [[[-24.6, 352.4], [-24.6, 385], [-24.6, 420]], 1.6, [2.05, 1.97, 1.9]], [[[-81.3, 379], [-81.3, 390], [-81.3, 413.6]], 3.4, [-0.04, -0.04, -1.8], 1], [[[184.2, 338.4], [184.2, 343]], 2.2, [-2.42, -2.85], 1.9],
  // The main walk past Environment 1, higher than the court beside it
  [[[24.4, 296], [24.4, 308], [24.4, 320], [24.4, 328], [24.4, 336], [24.4, 344], [24.4, 351]], 2.7, [0.45, 0.5, 0.8, 1.1, 1.3, 1.65, 1.95]],
  // At the foot of the stairs to Ring Road, and of the stoops of South Campus Hall
  [[[35.2, 485.8], [37.4, 488]], 1.9, [-3.63, -3.93], 1], [[[96.8, 421.1], [99.5, 423.4], [103.5, 426.4]], 1.8, [-3.13, -3.3, -3.55], 1], [[[47.6, 498.3], [50, 500.7]], 1.6, [-5.54, -5.6], 1], [[[173.2, 340], [166.5, 340], [163.2, 338.4], [161, 334]], 1.6, [0.7, 1.21, 1.14, 1.05], 1.6],
  // From the main walk to the north door of Tatham
  [[[91.6, 252.6], [97.7, 252.6]], 1.2, [1.2, 1.42], 3],
  // In the yard of the Environment buildings
  [[[-72, 278.3], [-61.6, 278.3]], 2.2, [-2.88, -2.62], 2.4], [[[-61.6, 262.8], [-61.6, 265], [-61.6, 276.4]], 2.3, [-0.3, -0.62, -2.52], 2.6],
  // Drives: into the car park, round the corner of PAS, up to PAS from the south, and in the yard of Hagey Hall
  [[[-133, 374.1], [-120, 374.5], [-96, 374.5]], 2.5, [-1.35, -1.05, -0.6]], [[[-136.6, 379.5], [-132.3, 379.6], [-127.5, 380.6]], 2.5, [-1.1, -0.93, -0.6], 1.2], [[[116.4, 353.6], [116.4, 365], [116.4, 377], [116.4, 389], [116.4, 400.4], [116.5, 403.4]], 3.2, [0.52, -0.27, -1.16, -2.08, -2.9, -2.98], 1], [[[-55, 361.8], [-73.5, 362.2], [-80, 363], [-86.6, 366], [-90, 371], [-90, 376], [-90, 377.6]], 3.2, [-0.45, -0.72, -0.92, -1.12, -0.72, -0.2, -0.17], 3],
  [[[-6.6, 454], [-5.2, 463], [-3.6, 471.6]], 3.2, [-1, -1.55, -1.97]], [[[59.6, 391], [60.4, 393], [62.6, 402]], 4.6, [1.18, 1.08, 0.75], 4.4], [[[219.4, 297.4], [212, 297.4], [205, 297.4]], 3.4, [-2.54, -2.9, -3.42], 0.8], [[[216.3, 301.2], [216.3, 307]], 2.1, [-2.7, -2.64], 0.6], [[[62.6, 402], [66.6, 410.4], [69, 412.3]], 2.6, [0.72, 0.32, 0.12], 4], [[[8, 433.4], [29, 432.8]], 1.8, [1.9, 1.85]],
  // The sidewalk of Ring Road past both drives, and in front of the shelter at South Campus Hall
  [[[-133.4, 364], [-132.7, 372], [-132.3, 380], [-131.9, 390.2], [-131, 402]], 1.6, [-2.3, -1.6, -0.93, -0.7, -0.8], 1.6], [[[151, 375], [164, 362.6]], 3.6, [-3.05, -3.05], 1.4], [[[165.8, 357.4], [159, 360.4], [152, 365.6], [146, 371.2]], 1.3, [-2.7, -2.25, -1.95, -1.8], 1.4],
  [[[-80, 213.7], [-74, 215.4], [-62, 215.1]], 1.4, [-0.2, -1, -2.4]],
  // Walks: to the corner of PAS, up from Ring Road beside Modern Languages, and to the car park across from South Campus Hall
  [[[-17.5, 479.8], [-17.8, 475], [-19, 467.7]], 1.4, [0, -0.75, -1.5]], [[[-12, 494], [-9.2, 498.2], [-7.1, 500.4]], 1.5, [0.02, -0.18, -0.35], 1.2], [[[3.1, 516.6], [5.8, 513.9]], 0.6, [-3.9, -3.9], 1.2], [[[-97.3, 474], [-93.2, 478.1]], 0.4, [0.24, 0.24], 1.2], [[[-5, 502.5], [-4.2, 506], [-2.6, 508.7], [0.5, 511.3]], 1.9, [-1.28, -1.42, -1.7, -1.8], 1.4], [[[-113.3, 475], [-104, 474], [-99.4, 475.3], [-97.2, 475.1]], 1.2, [-1.88, -0.6, -0.05, 0.28]], [[[-98, 474.3], [-95.7, 476.6]], 0.3, [0.27, 0.27], 0.9],
  [[[-100, 366.9], [-94.6, 365], [-90.5, 363.8]], 1.3, [-1.9, -1.58, -1.28], 1.2], [[[188.7, 373.4], [183.9, 379.25], [181.6, 382]], 1.2, [-3.41, -4.285, -4.575]],
];
/** Slopes laid over the ground of the next quarters too: the walk from Ring Road down to the trail, and the quad in front of the lecture hall. */
export const OVERLAID: typeof GRADED = [
  [[[-132, 234.8], [-130.4, 233.3], [-118.5, 223.4], [-111.7, 217], [-108.4, 213.9], [-99.3, 205.2]], 2.2, [-4.7, -4.4, -2.35, -1.1, -0.5, 0], 3],
  [[[47.4, 271.6], [54.9, 271.6]], 1.9, [1.655, 1.655], 6.5],
  // Ring Road meets the ground of the Seagram quarter at its junction with University Avenue
  [[[214, 346.7], [216.5, 345.2], [218.2, 344.1], [219.6, 343.1], [224.5, 348]], 0.8, [-3.295, -3.275, -3.285, -3.24, -3.23], 6],
];
/** Places where the measured ground breaks off, left to the ground round them. */
export const SMOOTHED: Box[] = [[-31, 357, -22, 424], [-128, 384, -79, 392], [-83, 362, -77, 389], [-22, 268, -16, 282], [-97, 468, -88, 478], [181, 330, 187.5, 341], [8, 349, 22, 353.6], [-6, 449, 8, 463]];
/** Ground made even, following its measured slope. */
export const PLANES: Vec2[][] = [
  [[187.4, 330.4], [196, 330.4], [202.2, 336.2], [216, 334.6], [217.6, 341.6], [205, 346.8], [190.6, 353.6], [183, 357.4], [177.8, 359.2], [174, 356], [180.4, 344.2], [181.6, 342.6], [187.4, 342]],
];
/** Where a walk leads into a car park of the next quarter, the ground is graded up to its edge. */
export const JOINED: Box[] = [[110, 432, 116, 438.6], [43, 493.6, 50, 501], [179, 372, 190.4, 384], [146, 358, 168, 378]];
/** Single levels: [x, z, level]. */
export const SPOTS: [number, number, number][] = [[-96, 474, 0.24], [-95, 475, 0.24], [-94, 476, 0.24], [-93, 477, 0.24], [-93, 474, 0.1], [-94, 474, 0.1], [-29.6, 372, 1.6], [-29.6, 388, 1.95], [-29.6, 402, 1.8], [-29.6, 416, 1.1], [-94, 389, -0.05], [-104, 386, -0.1], [-100, 380.4, -0.2]];

// ---- Walks and drives ----
type Options = { width?: number; surface?: PathSurface; court?: boolean };
const court: Options = { court: true }, brick = (width: number): Options => ({ width, surface: "pavers" }), slab = (width: number): Options => ({ width, surface: "slabs" }), tar = (width: number): Options => ({ width, surface: "asphalt" });
export const ROUTES: [PathKind, Vec2[], Options?][] = [
  // Into the Environment yard from Ring Road, with a walk on its north side
  ["service", [[-116.6, 275.6], [-108, 278.2], [-90, 278.3], [-61.6, 278.3]], { width: 6.8 }], ["service", [[-61.6, 262.8], [-61.6, 278.3], [-61.6, 288.9]], { width: 4.2 }],
  ["footway", [[-105.8, 270.9], [-103.4, 273.8], [-100, 274], [-64, 274]], slab(1.6)],
  // Through the court and its garden, and on along the cobbles to the main walk
  ["footway", [[-61.6, 288.9], [-45, 289.4], [-26, 289], [-18.2, 288.4], [-6, 291], [22, 291.9], [23.6, 292]], court], ["footway", [[-61.6, 288.9], [-64.6, 290.4], [-66.5, 303.2], [-75.4, 303.2]], court], ["footway", [[-66.5, 303.2], [-66.8, 316.5], [-75.5, 316.5]], court], ["footway", [[-66.8, 316.5], [-60.6, 316.5]], court], ["footway", [[-66.8, 316.5], [-62.2, 321], [-62.2, 324.4]], court],
  ["footway", [[-66.5, 303.2], [-61.5, 302.1], [-57.2, 299.6], [-55.6, 296.5], [-55.4, 289.1]], { width: 1.5, surface: "gravel" }], ["footway", [[-57.2, 299.6], [-49.4, 301.2], [-43.6, 299.3], [-34, 301.4]], { width: 1.5, surface: "gravel" }],
  ["footway", [[-105.8, 270.9], [-108.6, 278.6]], court], ["footway", [[-113.4, 285.5], [-110.8, 283], [-97.2, 283], [-97.2, 284.3]], court], ["footway", [[-118.7, 299.6], [-110, 303.4], [-105.9, 303.4]], court], ["footway", [[-128, 333.7], [-122.5, 331.4], [-120.9, 331.4]], court],
  ["crossing", [[-105.8, 270.9], [-114.6, 269.7], [-122.4, 266.7]]], ["footway", [[-122.4, 266.7], [-134.7, 270.9]], tar(2.4)],
  // Modern Languages
  ["footway", [[-82.8, 206.2], [-79.6, 213.8], [-74, 215.4], [-60, 215.1], [-40, 214.9], [-22, 214.6], [-19, 216]], slab(2)], ["footway", [[-30.4, 195.1], [-30.4, 203], [-30.3, 204.2]], slab(2.3)], ["footway", [[-30.3, 204.2], [-30.3, 211.2]], court], ["footway", [[-30.3, 210.9], [-30.3, 214.8]], slab(2.3)], ["footway", [[-19, 216], [-17.6, 225.6], [-14.3, 225.6]], court], ["footway", [[-17.6, 225.6], [-16.7, 240.2]], court],
  ["footway", [[-14.3, 263.8], [-17.4, 263.8], [-18.2, 268.6]], court], ["footway", [[-18.2, 268.6], [-18.2, 277.3], [-18.2, 281.2]], court], ["footway", [[-18.2, 280.7], [-18.2, 288.4]], brick(3.1)], ["footway", [[-33.4, 267.6], [-35.8, 272.6], [-37.4, 279], [-38, 289.2]], slab(2.3)],
  ["footway", [[8.3, 199.1], [7.4, 206], [7.3, 217], [7.3, 238.4]], slab(1.8)], ["footway", [[7.3, 226], [9.35, 225.4], [9.35, 238.5], [9.35, 240], [5, 244.7], [2.5, 244.7]], court], ["footway", [[5, 244.7], [9.8, 244.7], [22.5, 244.6]], court], ["footway", [[9.8, 244.7], [8.6, 254], [7, 262], [6.8, 291.4]], slab(2.7)],
  // The main walk, the lecture hall and the court of Hagey Hall
  ["footway", [[23.6, 270.4], [23.6, 292], [23.6, 322], [24.4, 334], [24.4, 346.6], [28, 354], [31.8, 365.1]], court], ["footway", [[23.6, 291], [33.2, 290.6]], court], ["footway", [[23.6, 322], [50.9, 322.3], [77.4, 322.3]], court], ["footway", [[51, 322.3], [51, 307.9]], court], ["footway", [[50.9, 322.3], [49.2, 326.4]], court],
  ["footway", [[28, 354], [36.6, 352.7]], court], ["footway", [[24.4, 346.6], [21.9, 346.5], [14.2, 346.5]], court], ["footway", [[17.4, 348.4], [17.4, 352.6], [15.9, 353.6]], court], ["footway", [[17.4, 352.6], [12.7, 352.6], [11.6, 354.6], [5.1, 354.4], [-20.8, 354.5], [-24.4, 356]], court], ["footway", [[17.4, 346.5], [17.4, 348.4]], court],
  // The lane south of Environment 1 and the footbridge over it
  ["service", [[-62.2, 343.4], [-36, 343.4], [-22, 343.4], [-10, 343.8], [0, 345], [6, 346], [10, 346.2]], { width: 3.4 }], ["service", [[-36, 343.4], [-39.4, 347.6], [-44.6, 353.6], [-49.4, 358.4], [-55.4, 361.8]], { width: 2.9 }], ["footway", [[10, 346.2], [14.2, 346.5]], court],
  ["footway", [[-20.9, 341.8], [-20.9, 335.4]], court], ["footway", [[-20.6, 299.6], [-20.6, 305]], court], ["footway", [[-18.2, 288.4], [-20.6, 299.6]], court], ["footway", [[-22, 343.4], [-20.8, 346.4], [-20.8, 354.5]], court],
  // The lawn between PAS and Hagey Hall
  ["footway", [[-53, 362.2], [-44, 364.4], [-34, 364], [-32.6, 360], [-31.8, 356], [-30.4, 353.4], [-29.5, 353.4]], slab(2)], ["footway", [[-29.5, 353.4], [-25.9, 353.4], [-24.6, 353.4]], court], ["footway", [[-24.6, 353.4], [-24.6, 356]], slab(2)], ["footway", [[-46.2, 354.2], [-44, 364.4], [-45.2, 387.2]], slab(3)], ["footway", [[-46.2, 354.2], [-44.9, 353.4]], slab(3)],
  ["footway", [[-24.4, 356], [-24.6, 385], [-24.6, 420.3], [-17, 420.6], [-10.2, 428.8], [2.2, 434], [8, 433.2]], slab(2.1)], ["footway", [[-24.6, 385.1], [-22.9, 385.1]], court], ["footway", [[-24.6, 389.6], [-29, 394.6], [-32.4, 398.8]], slab(2)],
  // Car park and yard of PAS
  ["service", [[-142.3, 373.8], [-132.8, 374.1], [-120, 374.5], [-95, 374.5]], { width: 4.7 }], ["service", [[-142.1, 379.3], [-132.5, 379.6], [-127.4, 380.4]], { width: 4.8 }],
  ["footway", [[-130.4, 352.1], [-125.4, 357.4], [-121.2, 361.4], [-118, 364.4], [-113, 367], [-106, 367.8], [-100, 366.9], [-93.6, 364.6], [-88, 363]], brick(2.4)], ["footway", [[-114.6, 361], [-116, 363.2], [-115.4, 366]], brick(1.4)], ["footway", [[-101.2, 363.6], [-100.2, 366.9]], brick(1.3)],
  ["footway", [[-124.6, 358.2], [-122.2, 356.2], [-118.4, 354.8], [-110, 355.5], [-103, 355.2], [-98.6, 354.6]], brick(1.2)], ["footway", [[-131.8, 392.6], [-126, 392.9], [-121, 392.2]], brick(1.6)], ["footway", [[-85, 367.2], [-78.2, 367.2]], court], ["footway", [[-85, 375.3], [-78.2, 375.3]], court], ["footway", [[-82.6, 411], [-82.6, 414.2]], court],
  // South of PAS, and the drive that leads up to it
  ["footway", [[-117.1, 467], [-115.4, 459.6], [-114.4, 447.6], [-112.6, 444.4], [-106.4, 444.2]], brick(2.6)], ["footway", [[-113.3, 475], [-104, 474], [-99.4, 475.3], [-96, 475.2]], slab(2)], ["footway", [[-96, 475.2], [-95.4, 472.8]], { width: 1.7, surface: "slabs" }], ["footway", [[-96, 475.2], [-93.2, 476.2]], { width: 1.7, surface: "slabs" }],
  ["service", [[-5.2, 463.1], [-7.2, 456.8], [-11.4, 452.2], [-17, 450.8]], { width: 6 }], ["footway", [[-35, 469.9], [-29.6, 468.9], [-26, 468.2], [-19, 467.7], [-13, 466.6], [-8.6, 464.8]], brick(2.2)], ["footway", [[-8.6, 464.8], [-1.8, 459.4]], court], ["footway", [[-1.8, 459.4], [-0.4, 458.6], [5.8, 454.9], [6.6, 452.6]], court],
  ["footway", [[5.6, 435], [5.9, 446], [6.6, 452.6], [9.6, 457], [20.4, 469.8]], { width: 2.9, surface: "herringbone" }], ["footway", [[20.4, 469.8], [24.8, 474.2]], court], ["footway", [[24.4, 473.8], [29.6, 480.2]], { width: 2.9, surface: "herringbone" }], ["footway", [[29.6, 480.2], [35.2, 485.8], [36.6, 487.4]], court],
  ["footway", [[9.8, 460.7], [6.6, 452.6]], court], ["footway", [[13.6, 429.6], [13.6, 433.4], [8, 433.2], [5.6, 435]], court], ["footway", [[13.6, 433.4], [29, 432.6]], court],
  // The drive in front of the theatre goes round a planted island, and the walk from PAS goes down to Ring Road
  ["service", [[123.8, 413.4], [120.1, 409.3], [118.2, 407.4], [116.6, 405.7], [111.9, 405.1], [109, 405.5], [101, 405.8], [94.3, 407.7], [84.7, 411.1], [77.9, 414.6], [74.7, 416.3], [71.5, 418.9], [62.9, 427.1], [57.1, 431.3], [51.4, 433.9], [45.9, 436], [38, 439.4], [33, 443], [30, 446], [26.8, 449.4], [23, 452.7], [19, 454.2], [15.6, 453.9], [12.7, 452], [11, 449], [10.6, 445], [10.7, 440.6], [11.7, 437.6]], { width: 5.8 }],
  ["service", [[11.7, 437.6], [13.8, 436.5], [18, 436.3], [24, 436.3], [31, 436.9], [38, 439.4]], { width: 3.6 }],
  ["footway", [[-17.5, 479.8], [-16.6, 481.8], [-12, 494], [-9.2, 498.2], [-7.1, 500.4]], { width: 2.8, surface: "herringbone" }], ["footway", [[-7.1, 500.4], [-4.7, 502.8]], court], ["footway", [[-4.7, 502.8], [-4.2, 506], [-2.6, 508.7], [0.7, 511.5]], { width: 2.8, surface: "herringbone" }], ["footway", [[0.7, 511.5], [4.2, 515], [5.4, 518.3]], court],
  // East of Hagey Hall
  ["footway", [[75.5, 353], [77.4, 355.6], [84.4, 355.5]], court], ["footway", [[73.4, 334], [77.2, 334.8], [79.6, 338.4], [82.6, 340.4]], slab(1.8)], ["footway", [[77.2, 341.4], [79.6, 338.4]], slab(1.8)], ["footway", [[48.8, 372], [48.8, 380.2], [66, 380.2], [70, 382.6], [77.4, 382.6]], court], ["footway", [[77.2, 382.6], [84.2, 382.6]], slab(3.6)], ["service", [[60, 392], [62.6, 402], [66.6, 410.4], [74.7, 416.3]], { width: 5 }], ["footway", [[54.55, 380.2], [54.55, 395.9], [53.3, 395.9]], court], ["footway", [[54.55, 395.9], [54.55, 402.4]], court],
  // Round Tatham Centre
  ["footway", [[86.1, 263.6], [85.5, 284.5], [84.6, 315], [84.2, 323.2], [84.2, 340.4], [84.2, 351.4]], { width: 5.2, surface: "flags" }], ["footway", [[84.2, 351.4], [84.4, 355.5], [84.4, 380], [83.6, 398.8], [84.7, 404.9], [84.7, 411.1]], slab(3.6)],
  ["footway", [[85.5, 284.5], [76.2, 284.5]], slab(2.4)], ["footway", [[84.2, 323.2], [77.4, 322.3]], slab(2.6)], ["footway", [[85.5, 290.8], [91.3, 290.8], [91.3, 294.3]], court], ["footway", [[84.6, 319.9], [92.7, 319.9]], slab(1.5)], ["footway", [[84.4, 339.1], [92.7, 339.1]], slab(1.6)], ["footway", [[86.1, 263.6], [90.8, 252.6], [97.7, 252.6], [97.7, 256.8]], slab(1.8)],
  ["footway", [[108.6, 313.4], [111.6, 313.6], [111.6, 324.2]], court], ["footway", [[111.6, 324.2], [111.6, 353.7], [111.6, 399.3], [111.9, 405.1]], slab(3.1)], ["footway", [[84.4, 353.7], [97.6, 353.7], [111.6, 353.7]], slab(2.4)], ["footway", [[86, 344.4], [97.6, 353.7]], slab(2)],
  ["crossing", [[111.6, 353.7], [120.4, 353.7]]], ["footway", [[120.4, 353.7], [130.6, 353.7], [138.9, 346.9]], slab(2.4)], ["service", [[116.4, 350.6], [116.4, 390], [116.6, 405.7]], { width: 6.1 }], ["footway", [[84.7, 404.9], [92.1, 402.9], [101.1, 401], [111.6, 399.3]], slab(3.2)],
  // The broad walk of planks from the Arts Quad to Ring Road, and those that cross it
  ["footway", [[124.1, 257.9], [125.3, 270], [127.7, 286], [128.4, 290], [132.1, 310], [134.6, 324.4], [136.6, 335], [138.9, 341.2], [143.6, 347], [149.8, 351.2], [156, 353], [162.6, 353.6], [167.6, 355.2], [171.2, 357.6]], { width: 6.2, surface: "planks" }],
  ["footway", [[144.7, 267.9], [131.6, 285.4]], slab(3.3)], ["footway", [[131.6, 285.4], [128, 290.2], [125, 294.2]], court], ["footway", [[125, 294.2], [113.4, 309.4], [111.6, 313.6]], slab(3.3)], ["footway", [[111.6, 324.2], [131.4, 324.2]], slab(2.9)], ["footway", [[131.4, 324.2], [137.8, 324.4]], court], ["footway", [[137.8, 324.4], [152, 324.6]], slab(2.9)],
  ["footway", [[142.4, 343.6], [153.6, 332.2]], slab(3.4)], ["footway", [[138.9, 346.9], [142.4, 343.6]], court], ["footway", [[153.6, 332.2], [158, 328], [166.4, 326], [166.5, 322.9]], court], ["footway", [[152, 324.6], [158, 328]], court],
  ["footway", [[165.8, 357.4], [159, 360.4], [152, 365.6], [146, 371.2], [141, 376], [136, 378.8], [131, 378.6], [126, 375.6], [123.3, 371], [122.6, 366.4], [124, 361.6], [127.4, 357.4], [130.6, 353.7]], slab(2.4)], ["footway", [[171.2, 357.6], [173.3, 357.5]], court],
  // Down from Ring Road's drive to its sidewalk
  ["footway", [[84.7, 411.1], [89.6, 413.6]], slab(3)], ["footway", [[89.6, 413.6], [98.2, 422.6]], court], ["footway", [[96.6, 420.9], [97.6, 422], [103.5, 426.4]], slab(3.2)],
  // South Campus Hall
  ["footway", [[183.2, 293.2], [184, 296.9]], court], ["footway", [[184, 322.8], [184.2, 330.8], [184.2, 338.2], [184.1, 345.2]], court], ["footway", [[184.1, 345.2], [181.3, 353.2]], court], ["footway", [[214.4, 337.5], [216.3, 333], [216.3, 307.7], [214.4, 307.7]], court], ["footway", [[184.1, 345.2], [199.3, 341], [214.4, 337.5]], court], ["footway", [[201.2, 327.6], [201.2, 336], [199.3, 341]], slab(1.8)],
  ["footway", [[216.3, 307.7], [216.3, 301.4]], court], ["service", [[219.4, 297.4], [198, 297.4]], { width: 7 }], ["footway", [[180.6, 292.6], [181.6, 288]], court], ["footway", [[179.4, 286.6], [181.6, 288], [183.2, 293.2]], court],
  ["footway", [[173.4, 338.6], [173.3, 340], [166.5, 340]], slab(1.8)], ["footway", [[166.5, 338.8], [166.5, 340], [163.2, 338.4], [161, 334]], slab(1.8)],
];
/** Old walks and drives south of this line are drawn again above. */
const NORTH: Vec2[] = [[-150, 210], [-24, 210], [0, 212], [3, 240], [23, 262], [31, 268], [62, 268], [84, 266], [120, 254], [130, 262], [150, 272], [178, 284], [192, 290], [215, 298], [260, 330]];
const southOf = (x: number, z: number): boolean => { let i = 1; while (i < NORTH.length - 1 && x > NORTH[i][0]) i++; const [[a, b], [c, d]] = [NORTH[i - 1], NORTH[i]]; return z > b + (d - b) * (x - a) / (c - a); };
/** The part of the quarter where every old footway, drive and marked crossing goes. */
const RENEWED: Vec2[] = [[-117.3, 274], [-104.6, 270], [-83.6, 205], [21, 210], [100, 250], [250, 300], [219.7, 337], [181.4, 353.4], [173.4, 357.7], [150, 379], [112, 411.8], [103.6, 426.6], [80, 449], [36.6, 487.6], [15, 500], [-6, 470], [-17.6, 467], [-29, 467], [-60, 485], [-100, 485], [-114, 475.4], [-120, 463], [-131, 420], [-142.6, 384], [-142.6, 373.4], [-133.4, 366], [-131, 352], [-128.4, 334], [-119.4, 300]];
/** Kept as they are: the drive to the theatre and the walks from Ring Road into the drive of PAS. */
const KEPT: [Vec2, Vec2][] = [];
/** Lines beside the main walks that hold no path. */
const GONE_LINES: [Vec2, Vec2][] = [[[35.3, 485.4], [41.5, 492.1]], [[123.8, 413.4], [35.5, 440.1]], [[-105.8, 270.9], [-134.7, 270.9]], [[11.2, 522.8], [4.1, 516.2]], [[4.1, 516.2], [-0.4, 511.1]], [[-0.4, 511.1], [-5.1, 504.1]], [[-5.1, 504.1], [-8.8, 498.5]], [[-8.8, 498.5], [-17.5, 479.8]], [[-60.6, 287.1], [-59.3, 260.5]], [[-116.6, 275.6], [-55.2, 289]], [[-30.4, 195.1], [-17.3, 240.2]], [[-68, 272.3], [-68.1, 276]], [[130.1, 288.1], [144.7, 267.9]], [[130.1, 288.1], [124.1, 257.9]], [[136.8, 323.5], [124.1, 257.9]], [[-5.2, 463.1], [30, 480.3]], [[30, 480.3], [2.7, 435.1]], [[-19.8, 468], [-5.2, 463.1]], [[-34, 469], [-5.2, 463.1]], [[-31.1, 483.3], [-31.4, 479.2]], [[-31.4, 479.2], [-45.7, 465.2]], [[-93.7, 470.6], [-92.3, 469.4]]];

/** Points of the sidewalk along Ring Road that move away from the kerb: [from, to]. */
const MOVED: [Vec2, Vec2][] = [[[79.9, 445.3], [79.4, 444.8]], [[44.2, 479.2], [43.7, 478.7]], [[43.2, 482.1], [42.7, 481.7]]];

/** Mapped walks that ran through the tables and boards in the quad: [ends, new line]. */
const DETOURS: [[Vec2, Vec2], Vec2[]][] = [
  [[[87, 227.2], [75.3, 263.3]], [[87, 227.2], [84.8, 234.6], [81, 239.2], [75.6, 256], [75.3, 263.3]]],
  [[[54.3, 244.1], [62.7, 252.4]], [[54.3, 244.1], [54.3, 242.8], [62.7, 242.8], [62.7, 252.4]]],
];

export const A13_LOTS: Record<string, Vec2[]> = {
  w55991157: S([[-129, 378.2], [-84.6, 378.2], [-84.6, 392], [-88, 394], [-104.4, 393.6], [-109, 392], [-109, 389], [-122.6, 389], [-123.4, 386], [-125, 383.8], [-127, 382.9], [-129, 382.8]]),
  w55991158: S([[-38.1, 425], [-34.3, 425], [-34.3, 446.9], [-26, 446.2], [-16, 446.2], [-11, 447.2], [-7, 449.6], [-3.6, 454.6], [-2.2, 462.8], [-8.2, 464.4], [-9.6, 460.8], [-13, 457.4], [-19, 455.3], [-25.6, 457.2], [-29.6, 461.6], [-32.5, 468.4], [-34.3, 468.4], [-34.3, 464.9], [-38.1, 464.9]]),
  w130345787: S([[113.2, 326.1], [127, 326.1], [127, 331.4], [128.4, 331.8], [129.6, 333.2], [129.6, 352.3], [113.2, 352.3]]),
};
/** Drives mapped as car parks. */
const NO_LOTS = new Set(["w1531128666", "w1285185219"]);
export const A13_LOT_IDS = new Set(Object.keys(A13_LOTS));
const bays = (first: Vec2, last: Vec2, count: number, depth: Vec2, extra: Partial<BayRow> = {}): BayRow => ({ first, last, bays: count, depth, ...extra });
export const A13_ROWS: BayRow[] = [
  bays([113.5, 326.3], [126.9, 326.3], 5, [0, 5.2], { reserved: [0, 2], hatched: [1] }), bays([119.7, 352.1], [129.5, 352.1], 4, [0, -5.2]),
  bays([-108.8, 389], [-84.9, 389], 9, [0, -4.8]),
];

export function withA13Access(world: WorldData): WorldData {
  const same = (p: Path, [a, b]: [Vec2, Vec2]) => { const u = toSite(...p.points[0]), v = toSite(...p.points[p.points.length - 1]); return near(u, a, 0.4) && near(v, b, 0.4) || near(u, b, 0.4) && near(v, a, 0.4); };
  const gone = (p: Path): boolean => {
    if (p.kind !== "footway" && p.kind !== "service" && p.kind !== "crossing" || KEPT.some(q => same(p, q))) return false;
    if (GONE_LINES.some(q => same(p, q))) return true;
    const line = p.points.map(q => toSite(...q));
    return line.every(([x, z]) => southOf(x, z) && inside(x, z, RENEWED)) || p.bridge === true && p.kind === "footway" && line.every(([x, z]) => southOf(x, z) && inPlotA13(x, z));
  };
  const finished = (p: Path): Path => {
    const detour = DETOURS.find(([a, b]) => p.kind === "footway" && same(p, [a[0], a[a.length - 1]]) && b.length > 1); if (detour) p = { ...p, points: S(detour[1]) };
    // The drive up to PAS keeps one width, and the sidewalk stands clear of the lay-by below Hagey Hall
    if (p.kind === "service" && same(p, [[22.2, 511.4], [-5.2, 463.1]])) return { ...p, width: 6 };
    if (p.kind === "sidewalk") p = { ...p, points: p.points.map(q => { const at = toSite(...q), to = MOVED.find(([from]) => near(at, from, 0.4)); return to ? site(...to[1]) : q; }) };
    if (p.kind !== "footway" && p.kind !== "sidewalk" && p.kind !== "crossing" || p.bridge) return p;
    const line = p.points.map(q => toSite(...q));
    // Beyond Ring Road, and on the crossings over it, paths keep the normal style of the map
    if (!line.every(q => insideRingRoad(...q)) || !line.every(q => inPlotA13(...q)) || p.points.some(q => inA14(...q)) && isCampusSurface(p.surface)) return p;
    if (p.kind === "crossing" || p.kind === "sidewalk") return { ...p, surface: "slabs", ...p.kind === "sidewalk" ? { width: p.width ?? 2.4 } : {} };
    const spots = line.slice(1).flatMap(([x, z], i) => { const [a, b] = line[i], n = Math.max(1, Math.ceil(Math.hypot(x - a, z - b) / 0.5)); return Array.from({ length: n + 1 }, (_, k): Vec2 => [a + (x - a) * k / n, b + (z - b) * k / n]); });
    if (p.court || spots.every(q => [[0, 0], [0.4, 0], [-0.4, 0], [0, 0.4], [0, -0.4]].some(([u, v]) => onUnits(q[0] + u, q[1] + v)))) return { ...p, court: true, surface: "slabs" };
    if (p.surface === "gravel") return p;
    return { ...p, surface: isCampusSurface(p.surface) ? p.surface : "slabs", width: p.width ?? 2.2 };
  };
  const kept = world.paths.filter(p => !gone(p));
  // Paths join where they share a point, so new ends move onto the mapped points beside them
  const nodes = kept.flatMap(p => p.points).filter(q => { const [x, z] = toSite(...q); return x > -150 && x < 265 && z > 190 && z < 545; });
  const snapped = (q: Vec2): Vec2 => nodes.reduce<[Vec2, number]>((best, n) => { const d = Math.hypot(n[0] - q[0], n[1] - q[1]); return d < best[1] ? [n, d] : best; }, [q, 0.3])[0];
  const routes = ROUTES.map(([kind, points, options = {}]): Path => finished({ kind, ...options.court ? { surface: "slabs" as const } : {}, ...options, points: S(points).map(snapped) }));
  return {
    ...world, buildings: a13Buildings(world), paths: [...kept.map(finished), ...routes],
    parking: (world.parking ?? []).filter(l => !NO_LOTS.has(l.id)).map((l): ParkingLot => A13_LOTS[l.id] ? { ...l, footprint: A13_LOTS[l.id], holes: undefined, surveyed: true } : l),
  };
}

/** Lamps here have places of their own. */
export const hasA13Lamps = (e: number, n: number): boolean => inA13(e, n);
