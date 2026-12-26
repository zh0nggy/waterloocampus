import type { Building, BuildingPart, ParkingLot, Path, Vec2, WorldData } from "@wc/shared";
import type { BayRow } from "./a02Lots";
import { plotPoint, type Volume } from "./a04Site";
import { joinSidewalk } from "./a05Access";
import { along, lesterZone, type GradeZone } from "./a05Grade";
import { lesterX, site, toSite, type FlightSpec, UNIVERSITY_LANE, UNIVERSITY_WIDTH } from "./a05Site";
import { A07_HOMES, A07_PLANS, facePoint } from "./a07Plans";
import type { Terrain } from "./terrain";

// Lester–Albert South (A07): lots, drives, walks, stairs and ground levels, in
// site metres. x runs east along University and z runs south along Albert.
// Positions follow the 2026 satellite view, checked against the Hanzpo map.

type Rect = [left: number, north: number, right: number, south: number];
const box = ([l, t, r, b]: Rect): Vec2[] => [[l, t], [l, b], [r, b], [r, t]];
/** Blocks with lamps of their own in a07Grounds, and forecourts on Lester where a lamp would stand before a front door. */
export const hasA07Lamps = (e: number, n: number): boolean => {
  const [x, z] = toSite(e, n);
  return inA07(e, n) && (x > 835 ? z < 158 || z > 190 : z > -64 && z < -42 || z > 136 && z < 162);
};
/** The map ends along this line, which runs off to the west as it goes south. */
export const edgeX = (z: number) => 1258 - 298 * (z + 164) / 597;
export const inA07 = (e: number, n: number): boolean => {
  const [x, z] = toSite(e, n);
  return z > -181.5 && z < 452 && x < edgeX(z) + 2 && x > (z < 170 ? 810 : 818 + 0.205 * (z - 170));
};

const LOTS: Record<string, Vec2[]> = {
  // Lester
  w556551470: [[844, -153], [844.4, -85], [857.6, -84.6], [858.6, -92.5], [857.3, -122.4], [855.9, -142.2], [855.3, -153]],
  "a07-268-rear": [[854.6, -71.6], [861.6, -71.6], [862, -47], [855, -47]],
  w1583730156: [[821.3, 37.3], [856.8, 36.2], [856.4, 14.4], [862.6, 14.3], [863.5, 51.2], [830, 51.7], [822.9, 50]],
  w1583730157: [[852, 50.6], [863.7, 50.6], [864.9, 84], [860, 88.6], [851.2, 88.8], [851.2, 76.2], [852, 73.4]],
  w556537852: [[834.5, 124], [834.5, 134], [843, 136], [843.1, 142.9], [856, 143.2], [856.6, 124]],
  // Sunview
  w1255802513: [[866.6, -82], [866.6, -71.2], [902.6, -71.2], [902.6, -80.4], [893, -81.8]],
  w556551479: [[865.2, 13], [865.6, 64.8], [877, 64.8], [876.8, 57.6], [876.9, 13]],
  "a07-617": [[891, 112.7], [891, 118.9], [904, 118.9], [904, 112.7]],
  "a07-262": [[958.2, -35.2], [958.4, -4.4], [969.4, -4.4], [969.2, -35.2]],
  w451913525: [[958.9, 1.9], [959, 117.6], [956, 124.6], [955.4, 132.2], [949.4, 132.4], [949.4, 142.2], [972.6, 142.1], [972.6, 131.2], [1012.8, 130.6], [1012.7, 118.2], [980.6, 118], [979.4, 41], [973.2, 41.2], [973.6, 104], [971.8, 104], [970.8, 1.9]],
  w627465176: [[971, -105.4], [972.6, -9.3], [983.6, -9.6], [989.4, -14.6], [988.6, -99], [988.4, -105.8]],
  "a07-206": [[964.3, 202.4], [972.6, 198], [977.4, 217], [983.2, 243.4], [975, 250.2], [957, 254.4], [945.8, 249.2], [944, 243.6], [951.6, 241.8], [953.3, 247.4], [973.4, 242.6]],
  "a07-203": [[980.8, 210.8], [988.2, 243.5], [994, 249.5], [1019.4, 244], [1020.8, 229.7], [996, 235.3], [990.3, 210.6]],
  "a07-195-rear": [[1001, 273.7], [1010.4, 271.8], [1012.8, 283.6], [1003.4, 285.7]],
  "a07-red-lot": [[946, 303.4], [953.4, 329], [968.5, 326], [963.6, 305], [959.4, 302.6]],
  "a07-84": [[956.6, 381], [957.6, 396.6], [962.4, 399.4], [968.6, 398], [969.6, 392.6], [966.6, 380.4]],
  // Albert, east side
  w1383473303: [[1057, -28.6], [1066.6, -28.6], [1067.7, 53], [1059.4, 53.2], [1058.6, 16.4]],
  w1383473302: [[1060.4, 54.6], [1068.3, 54.5], [1070.7, 152], [1064.8, 152], [1065, 122.4], [1039.5, 122.4], [1039.5, 105.2], [1060.5, 105]],
  // Hemlock
  w1383473305: [[1070.5, -99.4], [1081.8, -99.4], [1082.4, -40.8], [1082.6, -33.8], [1071.8, -33.8]],
  w627465182: [[1071.5, -27.5], [1082.8, -27.5], [1087.6, -26], [1088.6, 23], [1082.8, 23.4], [1084.2, 84.7], [1097.5, 84.7], [1097.5, 91], [1074.6, 91]],
  // South of University
  // 214 Lester's lot wraps round the north and east sides of the tower
  w421343148: [[835.8, 210.4], [852.4, 209], [856.9, 205.2], [867, 205.2], [870.8, 212.5], [875.1, 213.1], [889.7, 274.3], [874.7, 278.2], [872.2, 267.4], [876.4, 264.4], [866.9, 219], [845.8, 223.4], [838.9, 221.2], [836.8, 219.4]],
  "a07-yard": [[891.4, 189.8], [902.8, 189.6], [902.8, 202.2], [898.7, 202.4], [898.8, 205.2], [891.3, 205.4]],
  w1533352028: [[858.8, 285], [874.6, 281.6], [876.4, 289.6], [885.4, 287.4], [883.8, 279.6], [893.4, 277.4], [903.6, 290], [898.4, 295.8], [885.6, 298.2], [862, 303]],
  w421343147: [[913.7, 351.7], [872, 361.2], [873, 377], [882.5, 376.3], [918.4, 367.8]],
};
/** Mapped lots that the layout above covers or that the satellite view does not show. */
const DROPPED = new Set(["w309843460", "w556537851", "w556551467"]);
export const A07_LOTS: Record<string, Vec2[]> = Object.fromEntries(Object.entries(LOTS).map(([id, ring]) => [id, ring.map(p => site(...p))]));
export const A07_LOT_IDS = new Set([...Object.keys(LOTS), "w1383473359"]);

/** Bays to the right of a line running from a to b on the plan. */
const row = (a: Vec2, b: Vec2, extra: Partial<BayRow> = {}, deep = 5.2): BayRow => {
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]), ux = (b[0] - a[0]) / len, uz = (b[1] - a[1]) / len, bays = Math.max(1, Math.floor(len / 2.72)), slack = (len - bays * 2.72) / 2;
  const at = (s: number, d: number): Vec2 => [a[0] + ux * s - uz * d, a[1] + uz * s + ux * d], first = at(slack, 0.25), foot = at(slack, 0.25 + deep);
  return { first, last: at(len - slack, 0.25), bays, depth: [foot[0] - first[0], foot[1] - first[1]], ...extra };
};
export const A07_ROWS: BayRow[] = [
  row([855.2, -150], [857.8, -122]), row([857.6, -121], [858.4, -93]), row([861.3, -70.6], [861.6, -48]),
  row([852, 50.8], [825, 51.2]), row([862.6, 15], [862.8, 34]), row([863.6, 53], [864.3, 82]),
  row([855.4, 142.8], [844, 142.6]),
  row([867.4, -81.6], [893, -81.6], { reserved: [8] }), row([865.4, 56.5], [865.2, 13.6]),
  row([969, -34.6], [969.2, -5]), row([970.6, 2.4], [970.8, 53.6]), row([971, 64], [971.6, 103.8]), row([959.2, 52], [959.2, 8]), row([959.2, 104.5], [959.2, 64]),
  row([973.8, 103], [973.5, 42]), row([1010.6, 130.2], [975, 131]),
  row([972.5, -10.4], [971.2, -104]),
  row([976.8, 217.4], [981.4, 241.4]), row([973.7, 204.4], [976.4, 215.6]),
  row([988, 242], [981.6, 213]), row([1016.6, 244.6], [996.4, 249]),
  row([1003.6, 285], [1001.5, 274.6]), row([953.4, 328], [947, 305.4]), row([966.8, 317.4], [968.4, 325.4]),
  row([1066.4, -27.8], [1067.5, 52]), row([1068.2, 55.4], [1069.5, 104]), row([1069.8, 107], [1070.4, 151]), row([1058.6, 122], [1041, 122]), row([1041, 105.6], [1058.6, 105.4]),
  row([1071.6, -36.6], [1070.6, -98.4]), row([1074.3, 83.6], [1071.8, -26.8]), row([1087.5, -25], [1088.4, 22]),
  row([875.9, 218.1], [885.5, 263.7]), row([862.4, 284.4], [873.6, 282]), row([894.6, 279.2], [902.8, 289.4]),
  row([885.6, 358.6], [912.6, 352.3]), row([917, 367.8], [884.4, 375.6]),
].flatMap(r => r);

/** Private drives and lanes as [width, ...points], from the street inwards. */
export const A07_DRIVES: [number, ...Vec2[]][] = [
  // Lester
  [5.6, [817, -86.9], [851, -88.4]], [5, [821.6, 40.2], [847, 40]], [5.4, [824.6, 126.3], [838, 127]], [4.2, [816.4, 140.6], [830, 140.4]],
  [7.4, [832.4, 215.8], [842, 214]], [5.4, [845.4, 295.4], [862, 292.4]], [6, [862.1, 372.8], [876, 369.4]],
  // Sunview, west side
  [3, [917.4, -119.4], [886.6, -119.2]], [3, [917.9, -86], [889, -85.7]], [6.4, [918, -75.6], [901, -75.6]], [3.2, [918.5, -47.4], [893, -47]], [5.4, [918.9, -17.7], [884.4, -17.7]],
  [5.4, [920.7, 60.7], [912.7, 62], [874, 62.1]], [4.6, [921.2, 81.9], [884, 82.2]], [3.4, [921.9, 114.8], [902, 114.8]], [2.9, [910.4, 175], [910.4, 146.4]],
  // Sunview, east side
  [3, [917.4, -120.8], [935, -120.6]], [3.8, [917.5, -109.6], [932.8, -109.4]], [3, [917.8, -89.4], [941, -89.2]], [3, [918.1, -72], [946, -71.6]], [3.2, [918.4, -55], [939, -54.7]], [3.8, [918.8, -34.6], [954, -33.4]],
  [6.4, [920.7, 60.7], [928.5, 59.9], [964, 57.8]], [5, [922.3, 120.2], [960, 120.2]],
  // Hickory, with the gravel way in to the building site
  [5, [1047.2, -187.8], [1046.8, -176], [1046.4, -160]],
  [3.4, [945, -187.1], [945, -168.2]], [3.3, [964.3, -187.1], [964, -171.6]], [3.2, [980.8, -187.2], [980.8, -168.9]], [3, [1069.6, -188.8], [1069.4, -163]],
  // University
  [4, [951.8, 176.3], [951.6, 140.4]], [3.2, [858.9, 177], [857.6, 141]], [6, [1085.4, 174], [1085.4, 152.6]], [7, [859, 177], [859.1, 207]], [4.4, [877.2, 177.2], [877.3, 208]], [7.4, [897.4, 177.3], [897.4, 191]],
  // The lane from the lot by Seagram up past the lot at 214 Lester, which ends short of Sunview
  [4.6, [898.4, 283], [885.4, 224.6], [912.5, 218.3]],
  // Albert, west side
  [2.8, [1017.8, -159.4], [986.4, -159]], [2.6, [1018.2, -145], [998.4, -144.9]], [3.2, [1019.2, -109.4], [986, -109.6]], [6.4, [1019.5, -102.6], [979.4, -101.9]], [6, [1024.7, 73.7], [1010, 74], [979, 74.4]], [6, [1026.2, 125.4], [1009, 125.4]],
  [5.8, [1040.4, 231], [1019, 235.6]],
  // Albert, east side
  [3.8, [1021, -59.8], [1044.4, -59.8]], [3.6, [1021.3, -47], [1038.6, -47]], [6.4, [1023.1, 20.4], [1060, 20.2]], [6.4, [1024, 52.2], [1034, 51.6], [1062, 50.9]], [6, [1025.4, 108.6], [1043, 108.6]],
  // Hemlock
  [6, [1120.7, -37], [1110.8, -36.8], [1080, -36.6]], [6, [1123.2, 87.6], [1095, 87.9]], [3.6, [1118, -105.8], [1099, -105.6]], [3.4, [1117.2, -132.8], [1096.8, -132.8]],
  [4.8, [1123.4, 97.8], [1103.2, 98]], [4, [1123.8, 112.9], [1094, 112.9]], [4.2, [1112, 131.7], [1093, 131.9]],
  // Sunview south of University, on past its turning circle
  [6, [953.6, 280.4], [958.6, 286], [963.4, 298], [968.6, 314], [973.4, 333], [980, 352], [987, 372], [990.4, 383]],
  [5.6, [938.8, 245.2], [950, 246]], [5, [968.4, 314], [958, 317]], [5, [972, 205], [966.4, 188.2], [966, 176]],
  // The oval in front of Waterloo College Hall, and the lane beside 84 Seagram
  [4.4, [904.6, 443.4], [902.6, 434.4], [908, 429.8], [929, 425], [934.4, 427.4], [938.2, 436.4]], [5, [971.6, 429.6], [968.4, 417], [963.6, 396]],
];

/** Front walks of the homes, from the foot of their steps. */
const HOME_WALKS: Record<string, Vec2[]> = {
  w219954652: [[825.4, -34]], w219954651: [[825.6, -20.6]], w219954650: [[826.4, -7]],
  w219955604: [[901.6, -109.2], [901.6, -118]], w219955605: [[901.2, -92.6], [901.2, -87.4]], w219955608: [[900, -38.6], [900, -45.9]], w219955609: [[899.8, -25.2], [899.8, -20.2]], w219955610: [[902, -6.5], [902, -15.2]],
  w219955615: [[903.4, 73.4], [903.4, 79.8]], w219955616: [[905, 89.4], [905, 84]], w219955617: [[904.4, 105.8], [904.4, 113.3]],
  w219962490: [[925, -159.4]], w219962488: [[932.6, -129.2], [932.6, -122.1]], w219962489: [[932, -112.9], [932, -111.2]], w219962487: [[933.6, -98], [933.6, -90.7]], w219962485: [[936.6, -80.6], [936.6, -73.3]], w219962486: [[937.8, -61.8], [937.8, -56.4]], w219962484: [[936.8, -42.7], [936.8, -36.3]],
  w219962491: [[957.7, -179.4]], w219962455: [[1077.2, -181.6]], w219962502: [[1010.6, -166]], w219962492: [[1011, -151.7]], w219962493: [[1001.6, -138], [1001.6, -143.8]], w219962495: [[1001.4, -116.6], [1001.4, -110.9]],
  w219962470: [[1006.6, 12.8], [1007.6, 20]], w219962461: [[1037, -64.2], [1037, -61.6]], w219962453: [],
  w219960300: [[1108.6, -166.3]], w219960299: [[1100.4, -130.2], [1100.4, -131.4]], w219960298: [[1102, -110.4], [1102, -107.3]], "a07-241": [[1115.8, 105.2]], "a07-243": [[1106, 121], [1106, 114.8]],
  w204014210: [[850.7, 164]], w219955621: [[902.7, 165.8]], w760622228: [[914, 193], [913.8, 188]], w760622229: [[892.8, 198.6], [892.8, 187.9]], w760622230: [[873.4, 187.9]], w760622231: [[852.9, 188.2]],
  "a07-195": [[1035.6, 272.6]], "a07-84": [[960.8, 417.2], [966, 416.4]],
};
const STEP = 0.166, TREAD = 0.3, LANDING = 1.15;
/** Rough rise at a door, for the length of the stairs. The stairs themselves measure the ground. */
const TWIN: [string, number, Vec2] = ["w760622230", 11.07, [863.9, 187.9]]; // the second front door of the double house on University
const homeFlights: FlightSpec[] = [...Object.values(A07_HOMES).filter(h => h.entry), { ...A07_HOMES[TWIN[0]], entry: [TWIN[1], 1.7] as [number, number] }].map(home => {
  const face = home.side ?? home.front, [t, width] = home.entry!, [x, z] = facePoint(home, face, t, LANDING), [a, b] = facePoint(home, face, t, LANDING + 1);
  const sill = Math.max(0, ...home.faces[face]!.filter(o => o[0] === "door" && Math.abs(o[1] + o[2] / 2 - t) < 0.1).map(o => o[3]));
  return { x, z, dx: a - x, dz: b - z, width, landing: LANDING, top: home.plan.floor + sill, tread: TREAD };
});
const homeWalks: [number, ...Vec2[]][] = [[1.2, facePoint(A07_HOMES[TWIN[0]], "N", TWIN[1], LANDING + 0.9), TWIN[2]], ...Object.entries(HOME_WALKS).filter(([, to]) => to.length).map(([id, to]) => {
  const home = A07_HOMES[id];
  return [1.2, facePoint(home, home.side ?? home.front, home.entry![0], LANDING + 0.9), ...to] as [number, ...Vec2[]];
})];

/** Points in the frame of a building. */
const at = (id: string, ...uv: Vec2[]) => uv.map(([u, v]) => plotPoint(A07_PLANS[id].plot, u, v));
/** Walks as [width, ...points]. Ends beside a public sidewalk join it. */
export const A07_WALKS: [number, ...Vec2[]][] = [
  // Shop fronts and forecourts along Lester
  [4.8, [816.6, -176], [818.9, -98.6]], [1.9, [815, -178.3], [861.4, -177.6]], [2.6, [816.8, -54.2], [820.2, -54.2]], [6, [821.9, 5], [822.8, 33]], [2.4, [823.6, 24], [825.3, 23.9]], [2, [823.4, 9.9], [825, 9.8]], [2.6, [820.9, 69.4], [824.6, 69.4]], [1.8, [822.2, 59], [827.4, 59.4], [827.6, 67.8]],
  [2.4, [825.3, 91], [825.5, 116]], [2, [825.5, 116], [851, 116]], [3, [822.2, 96.4], [825.6, 96.4]], [3, [825.2, 99.2], [827.4, 99.2]], [1.6, [825.4, 104.4], [827.4, 104.4]], [1.6, [824, 152.6], [830, 152.6]], [1.7, [822.6, 157.8], [828.6, 157.8], [828.6, 164.6]],
  [6, [840.9, 247.6], [850.6, 245.6]], [1.6, [845.2, 223.9], [854.4, 267.8]], [1.3, [903.4, 190], [911.2, 189.8]], [1.7, [854.4, 307.4], [861.8, 310.6], [870.6, 330.4], [879.2, 330.6]], [1.6, [860, 329.6], [870.6, 330.4]],
  // Sunview, west side
  [3, [910.6, -62.4], [903.4, -62.2]], [1.5, [904.6, -54.4], [904.6, -70.6]], ...([[8, 3.4], [25.2, 3.6], [44, 2.2]] as const).map(([z, w]): [number, ...Vec2[]] => [w, [911.8, z], [908.2, z]]),
  // Sunview, east side
  [4.4, [929.8, -30], [930.4, -4]], [3, [927.5, 0.4], [958, 0]], [3, [969.4, -2.2], [1008.4, -2.8]], [3, [1010.6, -2.8], [1015.8, -3.1]], [3, [931.6, 5], [932.4, 52.4]], [3, [933, 67], [933.8, 115]], [1.5, [929.6, 125.6], [938.2, 125.6]], [1.6, [930, 143.6], [935.4, 143.4]],
  // University
  [7.4, [875, 163], [875, 158.4]], [4.4, [875, 158.4], [875, 153.2]], [1.8, [964.4, 164], [964.4, 159.4]], [2, [1012.4, 161], [1005.8, 155.6]], [1.8, [941.8, 165], [941.8, 159.8]],
  // Albert, west side
  ...[-84, -66.4, -48.8, -31.2, -13.6].map((z): [number, ...Vec2[]] => [1.8, [1013 + (z + 100) * 0.03, z], [1008.2 + (z + 50) * 0.017, z]]), 
  [5.2, [1012.6, 37], [1013.2, 70.6]], [5, [1013.4, 77.6], [1014, 110]], [6.4, [983.6, 192.6], [1010, 192.4]], [5.6, [1018.2, 199.4], [1024.2, 226.4]], [2.4, [1035.4, 256.2], [1026.6, 257.8]],
  // Albert, east side
  [2, [1030.6, -27.6], [1031.4, 15.6]], [1.8, [1032.8, 30], [1033.2, 47.4]], [1.8, [1033.8, 63.4], [1034.3, 103.6]], [1.8, [1036.6, 124.6], [1037.4, 149]], [2.4, [1037.9, 147], [1039.2, 147]], [5, [1042, 156.2], [1064.4, 156]], [2, [1063.8, 143.8], [1065.2, 143.8]], [3.5, [1030.2, -31.7], [1063.8, -32]], [2.4, [1063.8, -32], [1067.4, -30.9]], [2.4, [1071.6, -30.9], [1086, -30.6], [1110.9, -30.6]],
  // Hemlock
  [2.6, [1112, 28.4], [1110, 28.4]], [4, [1109, 34], [1109.6, 84]], [2.6, [1111, -45.6], [1106.6, -45.6]],
  [2, [1126.8, -96.4], [1129.2, -96.4]], [2, [1127, -107], [1129, -107]],
  // Sunview Park
  [2.6, [889.2, -177.6], [893.4, -174.4], [895.2, -168], [894.4, -158], [895.6, -151], [899.4, -146.6], [909.1, -143.4]], [1.5, [881, -179], [876.4, -172], [874.9, -160], [872.8, -153], [873.4, -146.6], [877.6, -141.6]],
  // Waterloo College Hall
  [4.4, [908, 369], [911, 382], [909.4, 397]], [2.6, [919.6, 427.6], [919, 422.6]], [1.8, [879.2, 414.4], [884, 412.8]], [1.6, [891, 353.4], [891.8, 357.4]],
  [1.8, [1007.6, 23.4], [1009.2, 27.4], [1016.4, 30.6]],
  ...homeWalks,
];

/** Steps up to the raised entrances. */
const blockFlights: FlightSpec[] = [
  ...([["w556537849", -16.35, 0, -1, 4, 1.5, 14.65], ["w553423732", -10.8, 6.2, -1, 2.8, 3, 11.2], ["w553423730", 13.4, -6.8, 1, 3.4, 2.4, 14.6], ["w553423730", 13.4, 12, 1, 2, 2, 14.6],
    ["w760090115", 11.7, -17, 1, 1.6, 1, 11.1], ["w760090115", 11.7, 8, 1, 1.6, 1, 11.6], ["w760090115", 11.7, 18, 1, 1.6, 1, 11.75]] as const).map(([id, u, v, out, width, landing, top]): FlightSpec => {
    const [[x, z], [a, b]] = at(id, [u + out * landing, v], [u + out * (landing + 1), v]);
    return { x, z, dx: a - x, dz: b - z, width, landing, top, tread: id === "w760090115" ? 0.25 : 0.32 };
  }),
  ...[-84, -66.4, -48.8, -31.2, -13.6].map((z): FlightSpec => ({ x: 1006.3 + (z + 50) * 0.017, z, dx: 1, dz: 0, width: 1.8, landing: 1.3, top: 15.15 })),
  // The lane beside Ivytown Terrace and the walk to Chabad House step down to Albert
  { x: 1008.4, z: -2.8, dx: 1, dz: 0, width: 3, landing: 1.4, top: 15.35 }, { x: 1068.2, z: -30.9, dx: 1, dz: 0, width: 2.4, landing: 1.3, top: 15.05 }, { x: 1007.6, z: 20.4, dx: 0, dz: 1, width: 2.2, landing: 1.2, top: 14.55 },
  // The terrace along Hickory in front of the block at Hemlock, with its stairs down to the west
  ...[at("w729397108", [-4.6, -27.85], [11.3, -27.85])].map(([a, c]): FlightSpec => ({ x: a[0], z: a[1], dx: (a[0] - c[0]) / 15.9, dz: (a[1] - c[1]) / 15.9, width: 2.4, landing: 15.9, top: 8.65, tread: 0.32 })),
];
export const a07Flights: FlightSpec[] = [...blockFlights, ...homeFlights];
export const A07_HOME_FLIGHTS = homeFlights.length, A07_BLOCK_FLIGHTS = blockFlights.length;

const near = (a: Vec2, b: Vec2, reach: number) => Math.hypot(a[0] - b[0], a[1] - b[1]) < reach;
/** Mapped lanes and paths that the layout above replaces. */
function replaced(p: Path): boolean {
  if (p.kind !== "service" && p.kind !== "footway") return false;
  const pts = p.points.map(q => toSite(...q));
  // Lester's own aprons and everything west of it stay.
  if (pts.every(([x]) => x < 830) || pts.some(([x, z]) => x < 812 && z < 180)) return near(pts[0], [816.4, 140.6], 1);
  if (pts.some(([x, z]) => near([x, z], [863.5, -155.5], 1) || near([x, z], [826.1, 288], 1) || near([x, z], [825.5, 280], 1) || near([x, z], [846.8, 423.4], 1))) return pts.some(q => near(q, [873.1, 417.7], 1));
  if (pts.some(q => near(q, [839.3, -91.9], 1) || near(q, [884.6, 166.9], 1) || near(q, [899.7, 167], 1) || near(q, [935.1, 185.6], 1) || near(q, [946.9, 185.5], 1) || near(q, [923.5, 317.5], 1))) return false;
  if (pts.some(q => near(q, [819.1, 356.1], 1))) return false;
  if (near(pts[0], [922.3, 127], 1) || near(pts[0], [903.2, 126.6], 1)) return false;
  return pts.every(([x, z]) => z > -182 && z < 450 && x > 815 && x < 1125);
}
/** Seagram and Albert carry on past the mapped roads as far as the border. */
const SEAGRAM_EAST: Vec2[] = [[878.5, 448.7], [903, 443.5], [961.4, 431.2]], ALBERT_SOUTH: Vec2[] = [[1028.4, 173.6], [1033.4, 199], [1040.4, 231], [1045, 253]];
/** University from Lester to Albert, one roadway with its bike lanes at the curbs. Mapped nodes and their surveyed places. */
const UNIVERSITY_FIT: [Vec2, Vec2][] = [[[830.1, 176.9], [830.1, 176.4]], [[923.5, 177.4], [923.5, 176.4]]];
export const UNIVERSITY_SIDES: Record<"north" | "south", Vec2[]> = {
  north: [[1011.9, 167], [923.1, 168.5], [830.3, 169]], south: [[834.1, 183.6], [924, 184.2], [1018.1, 182.5]],
};
/** University east of Albert, one roadway with painted bike lanes at its curbs. */
export const UNIVERSITY_EAST: Vec2[] = [[1028.4, 173.6], [1044, 174.2], [1085, 174.4]], UNIVERSITY_EAST_WIDTH = 18.8;
/** Width of Albert below University, where it carries turn lanes. */
export const ALBERT_SOUTH_WIDTH = 13;
const WALKS_ADDED: Vec2[][] = [
  [[884.9, 441.7], [903.6, 437.6], [959.6, 425.6]], [[1019.7, 187.9], [1023.6, 197], [1031.6, 233], [1036.4, 254.6]], [[1043.2, 187.6], [1042.6, 196], [1050.4, 231.4], [1052.6, 240.6]],
  [[935.4, 190.6], [940.4, 212], [946.6, 240.6]],
  // Both sides of University east of Albert
  [[1037.4, 161.6], [1044, 159.4], [1091, 159.4]], [[1043.2, 187.6], [1081.5, 186.8]],
];

export function withA07Access(world: WorldData): WorldData {
  const outline = (id: string): Pick<Building, "footprint" | "holes" | "height" | "parts"> => {
    const { plot, volumes, ring } = A07_PLANS[id];
    const part = ([l, t, r, b, minHeight, height]: Volume): BuildingPart => ({ footprint: box([l, t, r, b]).map(([u, v]) => site(...plotPoint(plot, u, v))), minHeight: Math.max(0, minHeight), height });
    return { footprint: (ring ?? box(volumes[0].slice(0, 4) as Rect).map(([u, v]) => plotPoint(plot, u, v))).map(p => site(...p)), holes: undefined, height: Math.max(...volumes.map(v => v[5])), parts: volumes.length > 1 || volumes[0][4] > 0 ? volumes.map(part) : undefined };
  };
  const buildings = world.buildings.map((b): Building => A07_PLANS[b.id] ? { ...b, ...outline(b.id), footprint: A07_PLANS[b.id].ring?.map(p => site(...p)) ?? b.footprint } : b);
  for (const id of Object.keys(A07_PLANS)) if (id.startsWith("a07-")) buildings.push({ id, ...outline(id) } as Building);

  const lines: Path[] = [...world.paths.filter(p => p.kind === "sidewalk"), ...WALKS_ADDED.map((line): Path => ({ kind: "sidewalk", points: line.map(p => site(...p)) }))];
  const joins: Vec2[] = [];
  /** Ends that stop beside a public sidewalk move onto its centreline. */
  const snap = (p: Vec2): Vec2 => {
    let best = 3, to = p;
    for (const { points } of lines) for (let i = 1; i < points.length; i++) {
      const [a, b] = [points[i - 1], points[i]], u = b[0] - a[0], v = b[1] - a[1], l = u * u + v * v;
      const t = l ? Math.max(0, Math.min(1, ((p[0] - a[0]) * u + (p[1] - a[1]) * v) / l)) : 0, q: Vec2 = [a[0] + t * u, a[1] + t * v];
      const gap = Math.hypot(p[0] - q[0], p[1] - q[1]);
      if (gap < best) [best, to] = [gap, q];
    }
    if (to !== p) joins.push(to);
    return to;
  };
  const added: Path[] = A07_DRIVES.map(([width, ...points]) => ({ kind: "service", width, points: points.map(p => site(...p)) }));
  for (const [width, ...points] of A07_WALKS) {
    const line = points.map(p => site(...p)), last = line.length - 1;
    line[0] = snap(line[0]);
    line[last] = snap(line[last]);
    added.push({ kind: "footway", width, points: line });
  }
  added.push({ kind: "road", name: "Seagram Drive", points: SEAGRAM_EAST.map(p => site(...p)) }, { kind: "road", name: "Albert Street", width: ALBERT_SOUTH_WIDTH, points: ALBERT_SOUTH.map(p => site(...p)) });
  added.push({ kind: "arterial", name: "University Avenue West", width: UNIVERSITY_EAST_WIDTH, points: UNIVERSITY_EAST.map(p => site(...p)) });
  for (const line of [[[1019.7, 187.9], [1031.4, 187.6], [1043.2, 187.6]], [[1016.3, 161.9], [1037.4, 161.6]], [[1015.6, 161.9], [1019.7, 187.9]], [[1041.2, 160.6], [1043.2, 187.6]]] as Vec2[][]) added.push({ kind: "crossing", points: line.map(p => site(...p)) });
  // The walk east of the Beckett School starts at its door, not at the older outline of the wall
  const fromDoor = (p: Path): Path => p.kind === "footway" && near(toSite(...p.points[0]), [890.9, 325.6], 1) ? { ...p, points: [site(895.9, 322.6), site(899.6, 322), ...p.points.slice(1)] } : p;
  const fitted = (q: Vec2): Vec2 => { const to = UNIVERSITY_FIT.find(([from]) => near(toSite(...q), from, 0.12))?.[1]; return to ? site(...to) : q; };
  const avenue = (p: Path): Path => {
    if (p.name !== "University Avenue West" || p.kind !== "arterial" && p.kind !== "cycleway") return p;
    const start = toSite(...p.points[0]);
    if (p.kind === "arterial") return near(start, [819.4, 177.2], 0.3) ? { ...p, width: UNIVERSITY_WIDTH } : p;
    if (near(start, [1011.9, 165.7], 0.3)) return { ...p, width: UNIVERSITY_LANE, points: [...UNIVERSITY_SIDES.north.slice(0, -1).map(q => site(...q)), p.points[p.points.length - 1]] };
    return near(start, [834.1, 183.6], 0.3) ? { ...p, width: UNIVERSITY_LANE, points: [p.points[0], ...UNIVERSITY_SIDES.south.slice(1).map(q => site(...q))] } : p;
  };
  const paths = world.paths.filter(p => !replaced(p)).map((p): Path => p.kind === "sidewalk" ? joinSidewalk(p, joins) : avenue(fromDoor({ ...p, points: p.points.map(fitted) })));
  added.push(...lines.slice(-WALKS_ADDED.length).map(p => joinSidewalk(p, joins)));
  const lots = (world.parking ?? []).filter(l => !A07_LOTS[l.id] && !DROPPED.has(l.id)).map((l): ParkingLot => A07_LOT_IDS.has(l.id) ? { ...l, surveyed: true } : l);
  for (const [id, footprint] of Object.entries(A07_LOTS)) lots.push({ ...(world.parking ?? []).find(l => l.id === id), id, footprint, holes: undefined, surveyed: true });
  return { ...world, buildings, paths: [...paths, ...added], parking: lots };
}

// Finished ground. Streets are level from one sidewalk to the other. Lots,
// drives and lawns between them settle to one even surface over the survey.
type Level = (x: number, z: number, street: (name: string, z: number) => number) => number;
const fore = (name: string): Level => (_x, z, street) => street(name, z);
const PADS: [Rect, Level][] = [
  [[817, -177, 821, -98], fore("lester")],
  [[819, -59, 822.4, -50], fore("lester")], [[821, 4, 825.6, 37], fore("lester")], [[822, 56, 829.8, 74], fore("lester")], [[822, 90, 827.6, 117.5], fore("lester")],
  [[820, 137, 832, 144], (x, z, street) => street("lester", z) + (6.85 - street("lester", z)) * clamp((x - 825.5) / 4)],
  // The way in beside 256 Lester climbs evenly from the sidewalk to the lot
  [[821, 37.4, 836.5, 50.6], (x, z, street) => street("lester", z) + (12.03 - street("lester", z)) * clamp((x - 821.6) / 14.4)],
  [[903, -71, 908.4, -54], fore("sunview")], [[904, 4, 908.6, 59], fore("sunview")],
  [[926.5, -30, 933.6, -3], fore("sunview")], [[928.4, 3, 935.2, 53.5], fore("sunview")], [[929.4, 65.5, 936.5, 116], fore("sunview")],
  // Ivytown's front gardens climb gently from the sidewalk to the steps
  [[1005, -97, 1013.4, -5], (x, z, street) => street("albert", z) + Math.max(0, 1010.4 + (z + 50) * 0.029 - x) * 0.09],
  [[996, -5, 1009, 3], x => 15.95 - (x - 996) * 0.055], [[1009, -5, 1013.4, 1.4], fore("albert")],
  [[1001, 8, 1011, 20.4], (_x, z) => 15.35 - (z - 8) * 0.07], [[1009.6, 36, 1014.4, 111], fore("albert")],
  [[1028.6, -30, 1034, 17], fore("albert")], [[1030, 29, 1035.6, 48.5], fore("albert")], [[1031.4, 62, 1037, 105], fore("albert")], [[1034, 123.5, 1040, 151], fore("albert")],
  [[1101.5, 130, 1114.4, 133.4], x => 9.43 - (x - 1101.5) * 0.115],
  [[1105.6, -101, 1111, -40], fore("hemlock")], [[1108, -28, 1113.4, -4], fore("hemlock")], [[1106, -4, 1114, 85], fore("hemlock")],
];
/** Lots and lanes that are level from side to side, as [from, to, half width]. Their long profile follows the survey. */
const STRIPS: [Vec2, Vec2, number][] = [
  [[850.5, -153], [851, -85], 7.4], [[822.4, 43.8], [856, 43.8], 7.4], [[859.8, 14], [859.8, 36], 3.4], [[858, 57], [858.2, 88], 6.8], [[845.6, 124], [845.6, 143], 11.4],
  [[871, 13], [871, 65], 6.2], [[908, 115], [891, 115.6], 3.6], [[965, 2], [965.2, 100], 6.4], [[976.6, 41], [976.9, 94], 3.6], [[990, 124.6], [1012.8, 124.3], 6.4], [[930, 120.2], [962, 120.2], 2.9],
  [[969.6, 203], [977.6, 236], 5], [[1001.4, 279.6], [1012, 277.4], 6.2], [[1062.6, -29], [1063.4, 53], 5.2], [[1065.2, 55], [1067.8, 152], 4.2], [[1040, 113.7], [1060, 113.6], 8.8],
  [[825.5, 116], [851, 116], 1.8], [[994, -2.2], [1010, -2.2], 2.4],
  // The sidewalk and the bike lane along the north side of University
  [[832, 165.2], [860.4, 165.7], 1.1], [[861.6, 163.8], [893.6, 163.8], 1.1], [[893.6, 163.9], [899.7, 165.9], 1.1], [[899.7, 165.9], [915.1, 165.7], 1.1], [[930, 165.5], [964.4, 164.2], 1.1], [[964.4, 164.2], [1012.4, 161.4], 1.1],
  [[832, 169], [923.1, 168.5], 1.4], [[923.1, 168.5], [1010, 165.7], 1.4],
  // The path from Sunview down to the lots behind Lester
  [[904, 121.2], [858.3, 120.8], 2.2], [[913.8, 126.8], [894, 126.5], 1.2],
  [[1076.4, -99.4], [1077, -34], 5.8], [[1078, -27.5], [1078.9, 91], 6.2], [[860, 293.6], [900, 285], 7.4], [[871.8, 218], [881.6, 263], 5.9], [[881.2, 262], [883.4, 281], 7.4], [[886.8, 231], [897.6, 279], 2.3], [[909, 219.1], [889, 223.7], 2.3],
];

/** Retaining walls as lines on the plan, with the high ground on the left of each line. */
export const A07_WALLS: Vec2[][] = [
  // Between the lots behind Albert and the lower ones behind Hemlock
  [[1069.6, -33.6], [1069.4, -104]], [[1070.6, 62], [1069.9, 30], [1069.4, -29]],
  // The lot off Sunview stands about a metre above the path beside it
  [[888.6, 119.35], [905.4, 119.35]],
];
const X0 = 806, X1 = 1252, Z0 = -182, Z1 = 452;
const clamp = (t: number) => Math.max(0, Math.min(1, t));
const ease = (a: number, b: number, t: number) => { const u = clamp(t); return a + (b - a) * u * u * (3 - 2 * u); };
/** The survey averaged over about 8 m, on a 1 m lattice. */
function averaged(terrain: Terrain): Float32Array {
  const w = X1 - X0 + 1, d = Z1 - Z0 + 1, reach = 2;
  let grid = new Float32Array(w * d);
  for (let j = 0; j < d; j++) {
    const border = Math.floor(edgeX(Z0 + j)) - 1;
    for (let i = 0; i < w; i++) grid[j * w + i] = X0 + i > border && i ? grid[j * w + i - 1] : terrain.surveyAt(...site(X0 + i, Z0 + j));
  }
  for (let pass = 0; pass < 3; pass++) for (const [step, count, rows, stride] of [[1, w, d, w], [w, d, w, 1]]) {
    const next = new Float32Array(grid.length);
    for (let l = 0; l < rows; l++) {
      const cell = (i: number) => grid[l * stride + Math.max(0, Math.min(count - 1, i)) * step];
      let sum = 0;
      for (let i = -reach; i <= reach; i++) sum += cell(i);
      for (let i = 0; i < count; i++) {
        next[l * stride + i * step] = sum / (2 * reach + 1);
        sum += cell(i + reach + 1) - cell(i - reach);
      }
    }
    grid = next;
  }
  return grid;
}

/** The survey has a bump beside 27 Hickory where this area meets the next. Both sides use an even slope there. */
export function hickorySeam(x: number, z: number, h: number): number {
  const k = ease(0, 1, (x - 1064) / 5) * ease(0, 1, (1088 - x) / 7) * ease(0, 1, (z + 186) / 3.5) * ease(0, 1, (-174 - z) / 3.5);
  return k ? h + k * (9.21 - (x - 1072) * 0.064 + (z + 182) * 0.03 - h) : h;
}
interface Street { line: Vec2[]; west: number; east: number; from: number; to: number }
/** Streets that run north to south, by centreline, reach on both sides and the stretch that is level across. */
export const A07_STREETS: Record<string, Street> = {
  sunview: { line: [[916.5, -187], [917.9, -85], [919.3, 3.4], [920.7, 60.7], [922.3, 127], [923.2, 165.7]], west: 9.7, east: 9.4, from: -178, to: 164 },
  albert: { line: [[1017.1, -187], [1019.5, -103], [1023.1, 20], [1024.7, 73.7], [1026.1, 121], [1027.1, 160.5]], west: 10, east: 9.6, from: -178, to: 160 },
  hemlock: { line: [[1115.8, -190], [1117.9, -120], [1120.7, -37], [1121.9, -3.2], [1122.6, 60], [1124.1, 127.4], [1124.3, 165]], west: 9.4, east: 10, from: -178, to: 150 },
};
const lineX = (line: Vec2[], z: number) => along(line.map(([x, y]): [number, number] => [y, x]), z);

/** Settled heights. Pinned cells keep their level and the rest relaxes between them. */
function settled(terrain: Terrain): (x: number, z: number) => number {
  const lift = terrain.parkingLift, aim = averaged(terrain), w = X1 - X0 + 1, d = Z1 - Z0 + 1, h = new Float32Array(w * d), free = new Uint8Array(w * d), pull = new Float32Array(w * d).fill(0.006);
  const ground = (x: number, z: number) => terrain.heightAt(...site(x, z)), lester = lesterZone(ground);
  // Level at every station of a street, from the ground along its centre.
  const profiles = Object.values(A07_STREETS).map(street => {
    const raw = Array.from({ length: d }, (_, j) => ground(lineX(street.line, Z0 + j), Z0 + j));
    const level = raw.map((_, j) => { let sum = 0; for (let k = -8; k <= 8; k++) sum += raw[Math.max(0, Math.min(d - 1, j + k))]; return sum / 17; });
    return { ...street, level };
  });
  const street = (name: string, z: number): number => {
    if (name === "lester") return lester.level(0, z, ground(lesterX(Math.min(z, 160)) + 9, z));
    return profiles[Object.keys(A07_STREETS).indexOf(name)].level[Math.max(0, Math.min(d - 1, Math.round(z - Z0)))];
  };
  const cell = (x: number, z: number) => aim[Math.max(0, Math.min(d - 1, Math.round(z - Z0))) * w + Math.max(0, Math.min(w - 1, Math.round(x - X0)))] - lift;
  // University east of Albert, level from curb to curb
  const avenue = Array.from({ length: w }, (_, i) => ground(X0 + i, 174.4)).map((_, i, raw) => { let sum = 0; for (let k = -8; k <= 8; k++) sum += raw[Math.max(0, Math.min(w - 1, i + k))]; return sum / 17; });
  const strips = STRIPS.map(([a, b, half]) => {
    const length = Math.hypot(b[0] - a[0], b[1] - a[1]), u: Vec2 = [(b[0] - a[0]) / length, (b[1] - a[1]) / length], stations = Math.ceil(length) + 1;
    const raw = Array.from({ length: stations }, (_, s) => { let sum = 0; for (let k = -3; k <= 3; k++) sum += cell(a[0] + u[0] * s - u[1] * half * k / 4, a[1] + u[1] * s + u[0] * half * k / 4); return sum / 7; });
    // A straight fit where the lot is short, and a rolling one along the long lanes
    const reach = Math.min(12, Math.floor(stations / 3)), profile = raw.map((_, s) => {
      let n = 0, sx = 0, sy = 0, sxx = 0, sxy = 0;
      for (let k = Math.max(0, s - reach); k <= Math.min(stations - 1, s + reach); k++) { n++; sx += k - s; sy += raw[k]; sxx += (k - s) ** 2; sxy += (k - s) * raw[k]; }
      return (sy - sx * (n * sxy - sx * sy) / (n * sxx - sx * sx)) / n;
    });
    return (x: number, z: number): number | undefined => {
      const s = (x - a[0]) * u[0] + (z - a[1]) * u[1], t = (z - a[1]) * u[0] - (x - a[0]) * u[1];
      if (s < -0.5 || s > length + 0.5 || Math.abs(t) > half + 0.5) return undefined;
      const at = Math.max(0, Math.min(stations - 1.001, s)), i = Math.floor(at);
      return profile[i] + (profile[i + 1] - profile[i]) * (at - i);
    };
  });
  for (let j = 0; j < d; j++) {
    const z = Z0 + j, border = edgeX(z), curb = z < 178 ? lesterX(Math.min(z, 160)) + 9.4 : along([[178, 830.6], [260, 847.4], [372, 871.4], [452, 888.6]], z);
    for (let i = 0; i < w; i++) {
      const x = X0 + i, k = j * w + i;
      aim[k] -= lift;
      let edge: number | undefined;
      if (x > 1044 && z >= 162.5 && z <= 189.5) edge = ease(ground(x, z), avenue[i], (x - 1044) / 10);
      else if (x <= curb || z <= -178 || z >= (x > 832 && x < 1010 && (x < 909.5 || x > 936) ? 169.5 : 162.5) && z <= 189.5 || z >= along([[880, 440.4], [962, 422.8]], x) || i === 0 || j === 0 || i === w - 1 || j === d - 1) edge = x <= curb && z > -178 && z < 160 ? lester.level(x, z, ground(x, z)) : hickorySeam(x, z, ground(Math.min(x, border), z));
      else for (const { line, west, east, from, to, level } of profiles) {
        if (z < from || z > to) continue;
        const gap = x - lineX(line, z);
        // The last few metres run into the cross street.
        if (gap > -west && gap < east) edge = ease(ground(x, z), level[j], Math.min(z - from, to - z) / 14);
      }
      // Forecourts and lots hold their level firmly and meet each other over a metre or two.
      const pad = edge === undefined ? PADS.find(([[l, t, r, b]]) => x >= l && x <= r && z >= t && z <= b)?.[1](x, z, (name, at) => street(name, at) + lift) : undefined;
      let hold = pad === undefined ? undefined : pad - lift;
      if (hold !== undefined) pull[k] = 0.3;
      else if (edge === undefined) for (const strip of strips) if ((hold = strip(x, z)) !== undefined) {
        pull[k] = 0.09;
        break;
      }
      aim[k] = h[k] = edge ?? hold ?? aim[k];
      free[k] = edge === undefined ? 1 : 0;
    }
  }
  // A wall cuts the links it crosses, so the ground can differ on its two sides.
  const spans = A07_WALLS.flatMap(line => line.slice(1).map((b, i): [Vec2, Vec2] => [line[i], b]));
  const side = (a: Vec2, b: Vec2, x: number, z: number) => (b[0] - a[0]) * (z - a[1]) - (b[1] - a[1]) * (x - a[0]);
  const parted = (x: number, z: number, u: number, v: number) => spans.some(([a, b]) => side(a, b, x, z) * side(a, b, u, v) < 0 && side([x, z], [u, v], ...a) * side([x, z], [u, v], ...b) < 0);
  const cuts = new Array<number[] | undefined>(free.length);
  for (const [a, b] of spans) for (let j = Math.floor(Math.min(a[1], b[1]) - Z0) - 1; j <= Math.max(a[1], b[1]) - Z0 + 2; j++) for (let i = Math.floor(Math.min(a[0], b[0]) - X0) - 1; i <= Math.max(a[0], b[0]) - X0 + 2; i++) {
    const k = j * w + i, open = [[-1, 0], [1, 0], [0, -1], [0, 1]].flatMap(([u, v]) => parted(X0 + i, Z0 + j, X0 + i + u, Z0 + j + v) ? [] : [k + u + v * w]);
    if (open.length < 4) cuts[k] = open;
  }
  const cells: number[] = [];
  for (let k = 0; k < free.length; k++) if (free[k]) cells.push(k);
  for (let pass = 0; pass < 200; pass++) for (const k of cells) {
    const open = cuts[k], mean = open ? open.reduce((sum, q) => sum + h[q], 0) / Math.max(1, open.length) : (h[k - 1] + h[k + 1] + h[k - w] + h[k + w]) / 4, p = pull[k];
    h[k] += (p > 0.05 ? 1.2 : 1.6) * (mean + p * (aim[k] - mean) - h[k]);
  }
  return (x, z) => {
    const u = Math.max(0, Math.min(w - 1.001, x - X0)), v = Math.max(0, Math.min(d - 1.001, z - Z0)), i = Math.floor(u), j = Math.floor(v), k = j * w + i, s = u - i, t = v - j;
    const corners: [number, number, number, number][] = [[k, (1 - s) * (1 - t), i, j], [k + 1, s * (1 - t), i + 1, j], [k + w, (1 - s) * t, i, j + 1], [k + w + 1, s * t, i + 1, j + 1]];
    if (corners.some(([q]) => cuts[q])) {
      const near = corners.filter(([, , a, b]) => !parted(x, z, X0 + a, Z0 + b)), weight = near.reduce((sum, c) => sum + c[1], 0);
      if (weight > 1e-6) return near.reduce((sum, [q, c]) => sum + h[q] * c, 0) / weight;
    }
    return corners.reduce((sum, [q, c]) => sum + h[q] * c, 0);
  };
}

export function a07Grades(terrain: Terrain): GradeZone[] {
  if (terrain.isFlat) return [];
  const level = settled(terrain);
  const west = Array.from({ length: 18 }, (_, i): Vec2 => { const z = -178 + 20 * i; return [lesterX(Math.min(z, 160)) + 9.4, z]; });
  return [
    { ring: [...west, [lesterX(160) + 9.4, 163], [832, 163], [832, 170], [1010, 170], [1010, 163], [1100, 163], [edgeX(-178), -178]], level },
    { ring: [[1044, 163], [1044, 189], [edgeX(189), 189], [edgeX(163), 163], [1100, 163]], level },
    { ring: [[830.6, 189], [847.4, 260], [871.4, 372], [886, 440], [962, 422.8], [edgeX(189), 189]], level },
  ];
}
