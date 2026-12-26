import type { Building, BuildingPart, ParkingLot, Path, Vec2, WorldData } from "@wc/shared";
import type { BayRow } from "./a02Lots";
import { plotPoint, type Volume } from "./a04Site";
import { joinSidewalk } from "./a05Access";
import { along, lesterZone, type GradeZone } from "./a05Grade";
import { lesterX, site, toSite, type FlightSpec } from "./a05Site";
import { hickorySeam } from "./a07Site";
import { A08_HOMES, A08_PLANS, facePoint } from "./a08Plans";
import type { Terrain } from "./terrain";

// Lester–Albert North (A08): lots, drives, walks, stairs and ground levels, in
// site metres. x runs east along Columbia and z runs south along Albert.
// Positions follow the 2026 satellite view, checked against the Hanzpo map.

type Rect = [left: number, north: number, right: number, south: number];
const box = ([l, t, r, b]: Rect): Vec2[] => [[l, t], [l, b], [r, b], [r, t]];
/** The map ends along these two lines, north-east of Columbia and Hickory. */
export const northEdge = (x: number) => 0.4983 * x - 949.4, eastEdge = (z: number) => 1175.4 - 0.5 * z;
export const onMap = (x: number, z: number, margin = 1) => z > northEdge(x) + margin && x < eastEdge(z) - margin;
export const inA08 = (e: number, n: number): boolean => {
  const [x, z] = toSite(e, n);
  return z <= -181.5 && z > -447.5 && x > 806 && z > northEdge(x) - 8 && x < eastEdge(z) + 8;
};

/** Batavia, Albert, Hemlock and Hickory, where every street lamp is placed by hand. */
export const hasA08Lamps = (e: number, n: number): boolean => {
  const [x, z] = toSite(e, n);
  return inA08(e, n) && x > 835 && z > -434;
};

const circle = (x: number, z: number, r: number, n = 24): Vec2[] => Array.from({ length: n }, (_, i): Vec2 => [x + r * Math.cos(2 * Math.PI * i / n), z - r * Math.sin(2 * Math.PI * i / n)]);
/** The turning circle at the north end of Hemlock and the grass island in it. */
export const BULB: [number, number, number] = [1122.8, -332.8, 10.9], BULB_ISLAND = 3.1;
const LOTS: Record<string, Vec2[]> = {
  // Behind 350, 322, 318 and 308 Lester
  w219963702: [[835.4, -396.4], [852.6, -396.2], [852.8, -430.6], [846.4, -431.6], [840, -431.6], [835.4, -428.6]],
  "a08-322": [[834.8, -319.8], [842, -319.8], [842, -312.3], [852.2, -312.2], [852.2, -303.4], [834.8, -303.4]],
  "a08-318": [[835.6, -301.5], [852, -301.3], [852.6, -295], [850, -288], [843.4, -287.8], [841, -290], [841, -296], [839, -297.7], [835.6, -297.8]],
  w1206523415: [[817.4, -282.6], [846, -283.4], [850, -283.2], [850.4, -241], [848.8, -239.6], [848.2, -217.4], [839.8, -217.2], [838.6, -273.4], [817.4, -273.4]],
  // The court at the end of Batavia, open to the lot beside 311
  "a08-batavia": [[908, -312], [907.4, -304], [905.4, -301.2], [900.4, -299.6], [899.8, -294.4], [898.6, -289.4], [899.2, -283.4], [902, -278.6], [906.8, -276.1], [912.4, -275.6], [917, -277.2], [920.2, -280.4], [920.6, -288], [920, -296], [918, -303], [917.6, -312]],
  w767464773: [[912.6, -274], [912.4, -276.2], [917, -278], [920.3, -281.5], [928.4, -281.2], [928.4, -270.4], [943, -251.4], [943, -240.4], [941, -236.9], [911.8, -236.8], [911.8, -241], [924.2, -241.2], [924.2, -249.8], [914, -263.6]],
  // Behind the shops on Albert
  w760671021: [[1033.8, -271.4], [1064.9, -271.4], [1064.9, -290.4], [1076.6, -290.2], [1076.9, -275], [1104.4, -274.4], [1104.8, -262.9], [1103, -258.4], [1064.4, -257.6], [1060, -256.4], [1059.6, -249.8], [1034.6, -249.4]],
  "a08-338": [[1033.2, -370.4], [1082, -370.4], [1082, -400.8], [1099, -401.4], [1099.2, -376.4], [1121.2, -376.4], [1121.2, -358.8], [1118.8, -357.2], [1114.2, -356.6], [1111, -358.2], [1106.8, -358.4], [1106.6, -356.3], [1033.2, -356.3]],
  // Hemlock
  "a08-bulb": circle(...BULB),
  // The wide side of the street, where cars stand along the east curb
  "a08-hemlock": [[1127.4, -330], [1132.4, -329], [1134, -324], [1135.2, -316], [1135.6, -306], [1135, -298], [1133, -291], [1128.8, -284.4], [1126, -285.6], [1128.6, -291.9], [1130.4, -301.6], [1129.4, -312.4], [1126.6, -323.8]],
  "a08-292": [[1140, -343.7], [1153.2, -343.7], [1153.2, -349.4], [1159.2, -349.4], [1159.2, -355.4], [1170.6, -355.4], [1170.4, -321], [1163.2, -321], [1162.4, -327.4], [1158, -331.4], [1140, -331.4]],
  // Laurier's lot 37, round the Northdale building
  w515630601: [[1182, -297.3], [1198.8, -297.3], [1199.6, -245], [1195.8, -243], [1190.6, -246], [1183.6, -247.4]],
  "a08-37": [[1202.4, -289.2], [1207.8, -289.2], [1207.8, -294.5], [1258.4, -294.6], [1258.4, -291], [1262.2, -291], [1262.4, -304.4], [1267.8, -304.4], [1268.2, -290.2], [1274.8, -290.2], [1276.4, -222.6], [1258.8, -222.4], [1258, -255.6], [1264.2, -255.8], [1263.8, -280], [1261.2, -283.4], [1256, -284.2],
    [1234.4, -284.2], [1231.4, -282], [1231.4, -236.8], [1221, -236.6], [1221, -241], [1217, -243.4], [1208, -241.8], [1203.2, -246.4]],
  // The church's lots, as far as the edge of the map
  "a08-church-north": [[1281.4, -309.6], [1281.4, -282], [1314.4, -282], [1318.6, -291]],
  "a08-church": [[1284, -267], [1284, -225], [1286, -225], [1306.6, -267]],
};
const HOLES: Record<string, Vec2[][]> = { "a08-bulb": [circle(BULB[0], BULB[1], BULB_ISLAND, 14).reverse()] };
export const A08_LOTS: Record<string, Vec2[]> = Object.fromEntries(Object.entries(LOTS).map(([id, ring]) => [id, ring.map(p => site(...p))]));
export const A08_LOT_IDS = new Set(Object.keys(A08_LOTS));
/** Parts of a street that are wider than its path, in the asphalt of the road. */
export const A08_ROAD_LOTS = new Set(["a08-bulb", "a08-hemlock"]);

/** Bays 2.7 m wide to the right of the line from a to b, which runs along their heads. */
const row = (a: Vec2, b: Vec2, extra: Partial<BayRow> = {}, deep = 5.2): BayRow => {
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]), n: Vec2 = [-(b[1] - a[1]) / len * deep, (b[0] - a[0]) / len * deep];
  return { first: a, last: b, bays: Math.max(1, Math.round(len / 2.72)), depth: n, ...extra };
};
export const A08_ROWS: BayRow[] = [
  row([835.8, -400], [835.8, -425.4]), row([852.5, -427.4], [852.4, -400.6]),
  row([850, -282.4], [850.1, -241.6]), row([848.2, -238.6], [848, -219]),
  row([851.8, -311.6], [851.8, -303.8]),
  row([926.2, -273], [942.6, -251.8]), row([940.6, -237.2], [927, -237.2]),
  row([1035.6, -271.2], [1062.8, -271.2]), row([1076.4, -290], [1076.5, -276.4]), row([1078.4, -274.6], [1102.6, -274.2]), row([1055.2, -249.8], [1036, -249.8]),
  row([1034.6, -370.2], [1080.8, -370.2]), row([1105.8, -356.6], [1035.4, -356.6]), row([1082.4, -372.6], [1082.4, -400]), row([1098.8, -400.6], [1098.8, -376.8]), row([1104.4, -376.2], [1120.8, -376.2]),
  row([1170.2, -350], [1170.1, -322.8]), row([1141.4, -343.4], [1152.4, -343.4]),
  row([1182.6, -249.4], [1182.4, -296]), row([1198.4, -291], [1199.2, -247.6]), row([1203.4, -248.6], [1202.8, -288.4]), row([1219, -253.4], [1219, -278]), row([1219, -278], [1219, -253.4]),
  row([1208.8, -294.2], [1224.8, -294.2]), row([1231.8, -294.3], [1258, -294.3]), row([1274.7, -288.6], [1275.9, -224]), row([1259, -224], [1258.4, -254.8]),
];

/** Drives as [width, ...points]. The first point lies on the street. */
export const A08_DRIVES: [number, ...Vec2[]][] = [
  // Lester: the lane beside 322, the one behind 318 and the way in to 308
  [7.4, [809.7, -317.8], [817.4, -317.6]], [5, [817, -317.5], [837, -317]], [3.3, [817, -299.7], [837, -299.6]], [6.6, [810.9, -273.6], [814.4, -275.6], [819, -278]],
  // Columbia
  [6.4, [842.7, -441], [843, -428]], [4.6, [865.2, -441], [865.5, -424.4]], [4.6, [880.1, -441], [880.4, -424.2]], [4.4, [938.9, -441], [938.9, -429.7]], [3.4, [967, -441], [967, -424.8]], [5.4, [978.4, -441], [978.4, -429.9]], [6.2, [972.8, -441], [972.8, -424]],
  // Batavia, west side
  [3.2, [908.6, -405.6], [893.6, -408]], [4.6, [908.6, -391.8], [894, -391.9]], [3.2, [908.8, -376], [886, -376.1]], [3, [908.8, -360.2], [893.6, -359.6], [888.8, -359.4]], [3.4, [908.8, -341], [898.4, -340.8], [890.8, -335.4]],
  [5.6, [908.4, -313.2], [889.9, -312.2]], [5.4, [903, -297.2], [878.8, -297]], [3.8, [901.4, -290], [890.6, -284.9], [882.2, -280.9]],
  // Batavia, east side
  [5.6, [916.2, -418], [929.8, -418.4]], [5, [916.2, -397.4], [933.2, -396.6]], [3.6, [916.4, -382.8], [931.4, -382.6]], [4, [916.6, -364.4], [938.4, -364.8]], [3.8, [916.6, -350.4], [931.4, -350.3]], [3.6, [916.8, -335], [932.8, -334.6]], [4.2, [916.9, -317.8], [931.4, -317.8]], [4, [916.6, -302.8], [931.4, -302.8]],
  // Albert, west side, with the drives of the empty homes
  [4.6, [1010.4, -311.2], [1000, -312.4], [991.6, -314]], [4.2, [1010, -332.4], [988.8, -332.4]], [4.8, [1009.8, -342.8], [990.6, -342.8]],
  [4.2, [1008.6, -397.2], [991, -397.1]], [5, [1009, -388.2], [993.4, -388.2]], [3.6, [1009.2, -371.8], [992.4, -371.9]], [3.4, [1011.4, -264.7], [995, -264.5]], [3.6, [1011.6, -248.8], [983, -248.6]], [3.8, [1012.2, -230.9], [993.8, -231.6]],
  // Albert, east side, with the two drive-throughs
  [3, [1017.8, -387.9], [1046.6, -387.7]], [6, [1018.4, -366], [1034.4, -366]], [3.4, [1018.4, -326.4], [1046, -326.3]], [4.6, [1018.8, -313.8], [1034.6, -313.9]], [5.4, [1019, -306.2], [1037.4, -306.1]], [6, [1020.6, -261.2], [1034.6, -261.2]],
  // Hemlock
  [6.8, [1117.6, -263.6], [1104, -266.4]], [3.8, [1124.6, -319.2], [1100, -320.2]], [3.6, [1124.6, -305.6], [1103, -305.8]], [4.4, [1123.6, -281.4], [1102, -280.4]],
  [5.2, [1116.6, -336], [1116.4, -345], [1116.2, -358.4]], [3.3, [1126.6, -338.4], [1128.2, -351.4], [1131.1, -359.2]], [6, [1128.8, -337.2], [1141, -337.4]],
  // Hickory
  [3, [867.5, -191.4], [867.7, -211]], [3, [882.6, -191.4], [882.8, -207]], [5.4, [901.1, -191.4], [901.1, -206.8]], [5, [911.4, -191.4], [912, -208.8]], [5, [929.6, -191.4], [929.6, -222.8]], [3.4, [962.4, -191.4], [962.2, -207]], [3.2, [981.3, -191.4], [981.6, -201.3]],
  [4.8, [1159.8, -183], [1159.7, -201]], [3, [1177.2, -179.6], [1177.3, -200.6]], [3, [1190.4, -177], [1190.5, -205], [1191.4, -211.2]],
  // Lot 37: the lane from Hickory, its branch to the west rows, and the lane at the east end
  [5.4, [1208.8, -172.6], [1209.2, -190], [1209.6, -228], [1212.6, -243]], [5.4, [1209.4, -232], [1205, -238.4], [1198.6, -241.4], [1194.4, -246]], [6.6, [1261.9, -163], [1260.4, -196], [1261.6, -211], [1266.6, -224.4]],
];

/** Front walks of the homes, from the foot of their steps. Lester's walks come with the sidewalk there. */
const HOME_WALKS: Record<string, Vec2[]> = {
  w219956333: [[815.8, -354.6]], w219956330: [[816.6, -307]], w219956329: [[817.4, -290.2]], w219960309: [[816.4, -386], [816.4, -382.4]], w219960310: [[861.6, -428.6], [865, -428.6]], w219960311: [[876.1, -428.6], [879.6, -428.6]], w219960312: [[889.9, -434.9]],
  "a08-344": [[931.6, -423.8], [928, -423.8], [927.4, -419.2]], "a08-113": [[956.2, -434.4]], "a08-349": [[983.6, -433.5]], "a08-343": [[996.6, -400.8], [996.6, -397.2]],
  w219960319: [[897.4, -385.4], [897.4, -391.6]], w219960318: [[896.6, -371.4], [896.6, -375.6]], w219960317: [[896.8, -357.6], [896.8, -359.6]], w219960316: [[895, -326], [895, -338]], w219956324: [[893.6, -306.8], [893.6, -312.2]], w219956323: [[886.4, -290.6], [886.4, -296.6]], w219956322: [[891.4, -278.6], [889.6, -284.2]],
  w219960322: [[928, -401.6], [928, -397.4]], w219960321: [[926.6, -386.8], [926.6, -382.8]], w219960320: [[925.6, -371.4], [925.6, -365]], w219960314: [[927, -355.6], [927, -350.6]], w219956325: [[928, -337.8], [928, -335.4]],
  "a08-empty-1": [[927.6, -321.9], [927.6, -317.8]], "a08-empty-2": [[927.6, -308], [927.6, -302.8]], "a08-empty-3": [[994.6, -305.9], [994.6, -313.4]], "a08-empty-4": [[994.6, -322], [994.6, -313.4]], "a08-empty-5": [[994.6, -348.8], [994.6, -342.8]],
  w219960325: [[1005, -380.4]], w219960324: [[997, -366.6], [997, -371.4]], w219960333: [[1008.6, -255.8]], w219960334: [[996.4, -244.3], [996.4, -248.4]], w219960335: [[999, -219.6], [1009.2, -217.6]], w219960315: [[989, -195.5]],
  w219963685: [[1031, -333.6], [1031, -326.8]], w219963682: [[1030, -318.6], [1030, -314.4]], w219963684: [[1031.4, -297.6], [1031.4, -305.8]], "a08-342": [[1028, -395.4], [1028, -391.3], [1042.8, -391.2], [1044.6, -388.4]],
  w219963676: [[1106.6, -283.7], [1106.6, -281]], w219963678: [[1106.6, -302.3], [1106.6, -305.4]], w219963679: [[1101.2, -322.4], [1101.2, -320.4]], "a08-297": [[1132.6, -352.6], [1128.8, -352]],
  w219955600: [[860.6, -200.4], [866.4, -200.4]], w219955601: [[876.6, -195.6]], w219955602: [[893.2, -200.6], [900, -200.6]], w219956312: [[916, -202.4], [912.4, -202.4]], w219956313: [[938.8, -200.4], [931, -200.4]], w219956314: [[955.2, -195.5]],
  w219963674: [[1163.4, -194.6], [1161, -193.4]], w219963672: [[1182.2, -192.8], [1178, -192.8]], "a08-72": [[1197.6, -194.6], [1191.4, -194.6]],
};
const TREAD = 0.3, LANDING = 1.15;
/** The stairs measure their own ground, so only the door level is given. */
const homeFlights: FlightSpec[] = Object.values(A08_HOMES).map(home => {
  const [t, width] = home.entry, [x, z] = facePoint(home, home.front, t, LANDING), [a, b] = facePoint(home, home.front, t, LANDING + 1);
  const sill = home.faces[home.front]!.find(o => o[0] === "door" && Math.abs(o[1] + o[2] / 2 - t) < 0.1)![3];
  return { x, z, dx: a - x, dz: b - z, width, landing: LANDING, top: home.plan.floor + sill, tread: TREAD };
});
const homeWalks: [number, ...Vec2[]][] = Object.entries(HOME_WALKS).map(([id, to]) => {
  const home = A08_HOMES[id];
  return [1.2, facePoint(home, home.front, home.entry[0], LANDING + 0.3), ...to];
});

/** Walks as [width, ...points]. Ends beside a public sidewalk join it. */
export const A08_WALKS: [number, ...Vec2[]][] = [
  // 350 and 308 Lester: the corner entry, the shops on Hickory
  [2.4, [806.4, -426], [813.4, -426]], [2.2, [817, -434.8], [817, -428.6]], [19, [835.2, -196], [835.3, -199.4]],
  // Round the front of 311 Batavia
  [1.8, [893.4, -279.6], [897.4, -274.5], [902.6, -271.8], [908.4, -271], [912.8, -273.2]], [5, [906, -271.4], [906.1, -267]], [1.6, [911.6, -266.4], [922.6, -251.6], [922.8, -242.4]],
  // 316 Batavia, on both streets
  [6, [919.6, -284], [930, -284]], [3, [930, -284], [930, -262.4]], [8.8, [1002.5, -295], [1002.7, -275.6]], [3, [1001.8, -293], [1008, -293]], [3, [1002, -277.6], [1008.4, -277.6]],
  // Shop fronts on Albert
  [2.2, [1025.6, -286.4], [1026.4, -237]], [2.6, [1023.9, -383.4], [1023.9, -343.2]],
  // Hemlock's west walk and the door of 288
  [1.8, [1113.4, -278.8], [1112.6, -275], [1109.4, -266], [1107.2, -255], [1106, -242.6]], [2.6, [1102, -250.4], [1106.6, -250.6]], [2.4, [1126.4, -371.6], [1124.2, -344.4]],
  // Doors of 292 to 298
  ...([-24.4, -14.6, -3.4, 7.4] as const).map((v): [number, ...Vec2[]] => { const at = (u: number) => plotPoint(A08_PLANS.w1383473330.plot, u, v); return [v === -3.4 ? 4.4 : 1.8, at(-13.6), at(-18.6)]; }),
  // Northdale: the brick path from the gardens, the walk along the west side, and the front door
  [2.4, [1229.2, -335.4], [1227.8, -305], [1227.6, -290], [1232.8, -283.4]], [1.8, [1232.8, -283.4], [1233, -237.4]], [1.8, [1264.2, -221], [1257.6, -213], [1256.6, -199], [1256, -171.8]], [2.6, [1251.2, -204.6], [1256.8, -203.4]],
  ...homeWalks,
];
export const a08Flights: FlightSpec[] = homeFlights;

const near = (a: Vec2, b: Vec2, reach: number) => Math.hypot(a[0] - b[0], a[1] - b[1]) < reach;
/** First points of the mapped lanes, walks and crossings that the layout above replaces. */
const REPLACED: Vec2[] = [
  [842.7, -445.4], [843.2, -207.9], [809.7, -317.8], [907.4, -279.9], [897, -275.1], [934, -237.9], [923, -239.2], [907.1, -270.3], [891.8, -267.3], [898.5, -273.6],
  [1119, -263.9], [1033.4, -264.1], [1068.6, -271.1], [1110.3, -269.2], [1107.3, -259], [1108.1, -262.1], [1102.9, -258.9], [1105.1, -258.9], [1033.5, -258.1], [1068.7, -265.3], [1026.6, -261.1], [1032.5, -261.2],
  [1013.9, -347.9], [1115.2, -228.6], [1266, -288.1], [1264.9, -308.5],
];
/** Batavia runs straight into its court. */
export const BATAVIA_END: Vec2 = [912.7, -311];

/** Albert's east sidewalk by station along z. The map has it jump sideways at three places where Street View shows it shift gradually. */
const ALBERT_EAST: Vec2[] = [[1022.1, -226], [1024.8, -241], [1024.5, -261], [1023.9, -281], [1020.7, -299], [1020.1, -322], [1022.1, -344], [1021.8, -366.1], [1021.3, -380], [1018.6, -396]];
const smoothed = (p: Path): Path => {
  const pts = p.points.map(q => toSite(...q)), kept = pts.filter(([, z]) => z > -226 || z < -396);
  return p.kind === "sidewalk" && near(pts[0], [1023.4, -195.5], 0.6) ? { ...p, points: [...kept.filter(q => q[1] > -226), ...ALBERT_EAST, ...kept.filter(q => q[1] < -396)].map(q => site(...q)) } : p;
};

export function withA08Access(source: WorldData): WorldData {
  const world = { ...source, paths: source.paths.map(smoothed) };
  const outline = (id: string): Pick<Building, "footprint" | "holes" | "height" | "parts"> => {
    const { plot, volumes, ring } = A08_PLANS[id];
    const part = ([l, t, r, b, minHeight, height]: Volume): BuildingPart => ({ footprint: box([l, t, r, b]).map(([u, v]) => site(...plotPoint(plot, u, v))), minHeight: Math.max(0, minHeight), height });
    return { footprint: (ring ?? box(volumes[0].slice(0, 4) as Rect).map(([u, v]) => plotPoint(plot, u, v))).map(p => site(...p)), holes: undefined, height: Math.max(...volumes.map(v => v[5])), parts: volumes.length > 1 ? volumes.map(part) : undefined };
  };
  const buildings = world.buildings.map((b): Building => A08_PLANS[b.id] ? { ...b, ...outline(b.id), footprint: A08_PLANS[b.id].ring?.map(p => site(...p)) ?? b.footprint } : b);
  for (const id of Object.keys(A08_PLANS)) if (id.startsWith("a08-")) buildings.push({ id, ...outline(id) } as Building);

  const sidewalks = world.paths.filter(p => p.kind === "sidewalk" && !REPLACED.some(q => near(toSite(...p.points[0]), q, 0.6))), joins: Vec2[] = [];
  /** Ends that stop beside a public sidewalk move onto its centreline. */
  const snap = (p: Vec2): Vec2 => {
    let best = 3, to = p;
    for (const { points } of sidewalks) for (let i = 1; i < points.length; i++) {
      const [a, b] = [points[i - 1], points[i]], u = b[0] - a[0], v = b[1] - a[1], l = u * u + v * v;
      const t = l ? Math.max(0, Math.min(1, ((p[0] - a[0]) * u + (p[1] - a[1]) * v) / l)) : 0, q: Vec2 = [a[0] + t * u, a[1] + t * v];
      const gap = Math.hypot(p[0] - q[0], p[1] - q[1]);
      if (gap < best) [best, to] = [gap, q];
    }
    if (to !== p) joins.push(to);
    return to;
  };
  const extra: Path[] = A08_DRIVES.map(([width, ...points]) => ({ kind: "service", width, points: points.map(p => site(...p)) }));
  for (const walk of A08_WALKS) {
    const [width, ...points] = walk;
    const line = points.map(p => site(...p)), last = line.length - 1;
    if (!homeWalks.includes(walk)) line[0] = snap(line[0]);
    line[last] = snap(line[last]);
    extra.push({ kind: "footway", width, points: line });
  }
  const paths = world.paths.flatMap((p): Path[] => {
    const pts = p.points.map(q => toSite(...q));
    if (REPLACED.some(q => near(pts[0], q, 0.6))) return [];
    if (p.name === "Batavia Place") return [{ ...p, points: [...p.points.filter(q => toSite(...q)[1] < BATAVIA_END[1] - 1), site(...BATAVIA_END)] }];
    // The walks at 308 Lester stop at its shop fronts.
    if (p.kind === "footway" && pts.length === 2 && pts[1][0] > 816 && pts[1][0] < 819 && pts[1][1] > -257 && pts[1][1] < -205) return [{ ...p, points: [p.points[0], site(plotPoint(A08_PLANS.w565144326.plot, -11.7, pts[1][1] - A08_PLANS.w565144326.plot.z)[0], pts[1][1])] }];
    return [p.kind === "sidewalk" ? joinSidewalk(p, joins) : p];
  });
  const lots = (world.parking ?? []).filter(l => !A08_LOT_IDS.has(l.id));
  for (const [id, footprint] of Object.entries(A08_LOTS)) lots.push({ ...(world.parking ?? []).find(l => l.id === id), id, footprint, holes: HOLES[id]?.map(ring => ring.map(p => site(...p))), surveyed: true, ...(A08_ROAD_LOTS.has(id) ? { road: true } : {}) });
  return { ...world, buildings, paths: [...paths, ...extra], parking: lots };
}

// Finished ground. Streets are level from one sidewalk to the other. Lots,
// drives and lawns between them settle to one even surface over the survey.
type Level = (x: number, z: number, street: (name: string, z: number) => number) => number;
const fore = (name: string): Level => (_x, z, street) => street(name, z);
const PADS: [Rect, Level][] = [
  // The court of Batavia and the front of 311 and 316
  [[898, -312, 921.4, -275], fore("batavia")], [[893, -275, 913, -266.6], (_x, _z, street) => street("batavia", -278)], [[921.4, -288, 932.4, -273.5], (_x, _z, street) => street("batavia", -284)],
  [[997, -298, 1008, -273], fore("albert")], [[1024, -288, 1028.4, -235], fore("albert")], [[1023, -384.4, 1026, -342], fore("albert")],
  // The mound under 342 Albert
  [[1026.8, -401.6, 1044.4, -389.9], () => 14.05],
  [[1111.6, -344, 1134, -321.6], fore("hemlock")],
];
/** Lots and lanes that are level from side to side, as [from, to, half width]. Their long profile follows the
 * survey, or the given levels as [metres along, paved level] where building work has moved the ground since. */
const STRIPS: [Vec2, Vec2, number, [number, number][]?][] = [
  // The court between 302 and 338 Albert falls evenly to Hemlock.
  [[1033, -261], [1064, -261], 11.8, [[0, 12.45], [20, 12.5], [31, 11.9]]], [[1064, -266], [1105, -266], 9, [[0, 11.85], [32, 9.25], [41, 8.5]]], [[1070.8, -290.6], [1070.8, -273], 6, [[0, 11.8], [17.6, 11.15]]],
  // Walks and lanes on the slopes beside Hemlock and round Northdale
  [[1109.8, -270], [1106.2, -241.6], 2.4, [[0, 8.55], [6, 8.35], [20, 7.95], [28.6, 7.7]]], [[1229.2, -336], [1227.7, -293], 1.7, [[0, 10.8], [43, 6.15]]], [[1257.8, -214], [1256, -171], 1.4], [[1205.6, -238], [1194.6, -244.4], 2.9, [[0, 4.4], [12.7, 5.25]]],
  [[844, -431], [844, -396.4], 8.6], [[817, -317.4], [835, -317], 2.6], [[835, -307.8], [852.4, -307.8], 4.6], [[835, -316], [842, -316], 3.8], [[817, -299.7], [836, -299.6], 1.8], [[835.6, -294.6], [852.6, -294.6], 7], [[811, -278], [838.4, -278], 5], [[844.4, -283.4], [844.4, -217.4], 5.4],
  [[914.4, -277], [936.4, -245], 8.8], [[911.8, -239], [930, -239], 2.2],
  [[1033, -363.4], [1107, -363.4], 7.2], [[1090.6, -401.4], [1090.6, -371], 8.6, [[0, 13], [30.4, 11.5]]], [[1112.6, -376.6], [1112.6, -358.4], 8.7], [[1116.2, -358], [1116.4, -344.4], 2.8],
  [[1139.6, -337.4], [1162, -337.4], 6.4], [[1165.6, -355.6], [1165.6, -321], 5.2],
  [[1190.8, -297.4], [1191.4, -243], 8.8], [[1216.8, -294.6], [1216.8, -236.6], 14.6, [[0, 6.1], [10, 5.75], [20, 5.35], [44, 4.4], [58, 4.2]]], [[1231, -289.4], [1258, -289.4], 5.3, [[0, 5.9], [27, 5.85]]], [[1266.9, -304.4], [1267.4, -222.4], 9.4], [[1281, -296], [1319, -296], 14.6], [[1294, -267.4], [1294, -224.6], 13], [[1209.6, -236], [1208.9, -186], 2.9], [[1262.6, -214], [1260.4, -178], 3.5],
  // Shared house drives, level across
  [[917.4, -317.8], [932, -317.8], 2.4], [[917.4, -302.8], [932, -302.8], 2.3], [[1009, -332.4], [989, -332.4], 2.4], [[1009, -342.8], [990, -342.8], 2.7],
  [[1009, -388.2], [993.4, -388.2], 2.7], [[1018.4, -326.4], [1046, -326.3], 1.8], [[1019, -306.2], [1037, -306.1], 2.8], [[1019, -313.8], [1034.4, -313.9], 2.4], [[929.6, -197], [929.6, -223], 2.7], [[1019, -387.9], [1062, -387.7], 2.4],
];
/** Retaining walls as lines on the plan: the timber terrace at 342 Albert. */
export const A08_WALLS: Vec2[][] = [[[1021.5, -402.4], [1021.5, -389.9], [1030, -389.9]]];

const X0 = 800, X1 = 1324, Z0 = -444, Z1 = -177, HICKORY: [number, number][] = [[806, -188.4], [863, -187.7], [916, -187.1], [1017, -187.3], [1060, -188.6], [1115.6, -190.2], [1209, -171.6], [1320, -151.5]];
const clamp = (t: number) => Math.max(0, Math.min(1, t));
const ease = (a: number, b: number, t: number) => { const u = clamp(t); return a + (b - a) * u * u * (3 - 2 * u); };
/** A running average along one row or column of a grid. */
function smooth(grid: Float32Array, step: number, count: number, rows: number, stride: number, reach: number): Float32Array {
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
  return next;
}
const rolling = (raw: number[], reach: number) => Array.from(smooth(Float32Array.from(raw), 1, raw.length, 1, raw.length, reach));

interface Street { line: Vec2[]; west: (z: number) => number; east: (z: number) => number; from: number; to: number }
/** Streets that run north to south, by centreline and how far they are level on each side. */
export const A08_STREETS: Record<string, Street> = {
  batavia: { line: [[912.2, -444], [912.2, -432.8], [912.8, -306], [912.4, -276]], west: () => 7.6, east: () => 7.6, from: -437, to: -276 },
  albert: { line: [[1012.6, -432], [1013.2, -398.5], [1013.9, -366.1], [1013.9, -347.9], [1016, -260.8], [1016.8, -196.1], [1017, -187.3]], west: () => 9.6, east: z => z < -387 ? 7.4 : z > -342 && z < -290 ? 7.6 : 10, from: -434, to: -197 },
  hemlock: { line: [[1115.6, -190.2], [1115.6, -200.5], [1115.1, -237.5], [1115.7, -247.5], [1117.2, -256.7], [1119, -263.9], [1126.7, -291.9], [1128.2, -301.6], [1127.3, -312.4], [1124.6, -323.8], [1122.8, -333], [1122.8, -345]].reverse() as Vec2[], west: () => 7, east: z => z > -262 ? 7.4 : 10.6, from: -344, to: -199 },
};
const lineX = (line: Vec2[], z: number) => along(line.map(([x, y]): [number, number] => [y, x]), z);

/** Settled heights. Pinned cells keep their level and the rest relaxes between them. */
function settled(terrain: Terrain): (x: number, z: number) => number {
  const lift = terrain.parkingLift, w = X1 - X0 + 1, d = Z1 - Z0 + 1, h = new Float32Array(w * d), free = new Uint8Array(w * d), pull = new Float32Array(w * d).fill(0.006);
  /** The nearest place on the map, a metre inside its two edges. */
  const inside = (x: number, z: number): Vec2 => { const north = northEdge(x) + 1.5, u = Math.min(x, eastEdge(z) - 1.5); return z < north ? [u - (north - z) * 0.4, z + (north - z) * 0.8] : [u, z]; };
  const ground = (x: number, z: number) => terrain.heightAt(...site(...inside(x, z))), lester = lesterZone(ground);
  // The survey averaged over about 8 m, on a 1 m lattice
  let aim = new Float32Array(w * d);
  for (let j = 0; j < d; j++) for (let i = 0; i < w; i++) aim[j * w + i] = terrain.surveyAt(...site(...inside(X0 + i, Z0 + j)));
  for (let pass = 0; pass < 3; pass++) aim = smooth(smooth(aim, 1, w, d, w, 2), w, d, w, 1, 2) as Float32Array<ArrayBuffer>;
  const cell = (x: number, z: number) => aim[Math.max(0, Math.min(d - 1, Math.round(z - Z0))) * w + Math.max(0, Math.min(w - 1, Math.round(x - X0)))] - lift;

  // Hickory by station along x, then the three streets that meet it.
  const middle = (x: number) => along(HICKORY, x);
  const hickory = rolling(Array.from({ length: w }, (_, i) => [-6, -3, 0, 3, 6].reduce((sum, off) => sum + ground(X0 + i, middle(X0 + i) + off), 0) / 5), 9);
  const crossLevel = (x: number) => hickory[Math.max(0, Math.min(w - 1, Math.round(x - X0)))];
  const profiles = Object.values(A08_STREETS).map(street => {
    const level = rolling(Array.from({ length: d }, (_, j) => ground(lineX(street.line, Z0 + j), Z0 + j)), 8);
    return { ...street, level };
  });
  const names = Object.keys(A08_STREETS);
  const street = (name: string, z: number): number => profiles[names.indexOf(name)].level[Math.max(0, Math.min(d - 1, Math.round(z - Z0)))];
  const strips = STRIPS.map(([a, b, half, levels]) => {
    const length = Math.hypot(b[0] - a[0], b[1] - a[1]), u: Vec2 = [(b[0] - a[0]) / length, (b[1] - a[1]) / length], stations = Math.ceil(length) + 1;
    const raw = Array.from({ length: stations }, (_, s) => { let sum = 0; for (let k = -3; k <= 3; k++) sum += cell(a[0] + u[0] * s - u[1] * half * k / 4, a[1] + u[1] * s + u[0] * half * k / 4); return sum / 7; });
    // A straight fit where the lot is short, and a rolling one along the long lanes
    const reach = Math.min(12, Math.floor(stations / 3)), profile = raw.map((_, s) => {
      if (levels) return along(levels, s) - lift;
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
    const z = Z0 + j, curb = lesterX(z) + 9.4;
    for (let i = 0; i < w; i++) {
      const x = X0 + i, k = j * w + i, off = z - middle(x);
      aim[k] -= lift;
      let edge: number | undefined;
      if (x <= curb || z < -436.4 || !onMap(x, z, 2) || i === w - 1 || z >= -178) edge = x <= curb && z < -178 ? lester.level(x, z, ground(x, z)) : hickorySeam(x, z, ground(x, z));
      // Hickory and its north sidewalk. The south side runs on into the ground below.
      else if (off > -10.6) edge = ease(ease(ground(x, z), crossLevel(x), (x - curb) / 14), hickorySeam(x, z, ground(x, z)), (z + 184) / 6);
      else for (const { line, west, east, from, to, level } of profiles) {
        if (z < from || z > to + 3) continue;
        const middle = lineX(line, z), gap = x - middle;
        if (gap > -west(z) && gap < east(z)) edge = to > -200 ? ease(crossLevel(x), ease(ground(x, z), level[j], (z - from) / 14), (to + 8 - z) / 18) : ease(ground(x, z), level[j], (z - from) / 14);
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
  const spans = A08_WALLS.flatMap(line => line.slice(1).map((b, i): [Vec2, Vec2] => [line[i], b]));
  const side = (a: Vec2, b: Vec2, x: number, z: number) => (b[0] - a[0]) * (z - a[1]) - (b[1] - a[1]) * (x - a[0]);
  const parted = (x: number, z: number, u: number, v: number) => spans.some(([a, b]) => side(a, b, x, z) * side(a, b, u, v) < 0 && side([x, z], [u, v], ...a) * side([x, z], [u, v], ...b) < 0);
  const cuts = new Array<number[] | undefined>(free.length);
  for (const [a, b] of spans) for (let j = Math.floor(Math.min(a[1], b[1]) - Z0) - 1; j <= Math.max(a[1], b[1]) - Z0 + 2; j++) for (let i = Math.floor(Math.min(a[0], b[0]) - X0) - 1; i <= Math.max(a[0], b[0]) - X0 + 2; i++) {
    const k = j * w + i, open = [[-1, 0], [1, 0], [0, -1], [0, 1]].flatMap(([u, v]) => parted(X0 + i, Z0 + j, X0 + i + u, Z0 + j + v) ? [] : [k + u + v * w]);
    if (open.length < 4) cuts[k] = open;
  }
  const cells: number[] = [];
  for (let k = 0; k < free.length; k++) if (free[k]) cells.push(k);
  for (let pass = 0; pass < 160; pass++) for (const k of cells) {
    const open = cuts[k], mean = open ? open.reduce((sum, q) => sum + h[q], 0) / Math.max(1, open.length) : (h[k - 1] + h[k + 1] + h[k - w] + h[k + w]) / 4, p = pull[k];
    h[k] += (p > 0.05 ? 1.2 : 1.6) * (mean + p * (aim[k] - mean) - h[k]);
  }
  return (x, z) => {
    const u = Math.max(0, Math.min(w - 1.001, x - X0)), v = Math.max(0, Math.min(d - 1.001, z - Z0)), i = Math.floor(u), j = Math.floor(v), k = j * w + i, s = u - i, t = v - j;
    const corners: [number, number, number, number][] = [[k, (1 - s) * (1 - t), i, j], [k + 1, s * (1 - t), i + 1, j], [k + w, (1 - s) * t, i, j + 1], [k + w + 1, s * t, i + 1, j + 1]];
    if (corners.some(([q]) => cuts[q])) {
      const open = corners.filter(([, , a, b]) => !parted(x, z, X0 + a, Z0 + b)), weight = open.reduce((sum, c) => sum + c[1], 0);
      if (weight > 1e-6) return open.reduce((sum, [q, c]) => sum + h[q] * c, 0) / weight;
    }
    return corners.reduce((sum, [q, c]) => sum + h[q] * c, 0);
  };
}

export function a08Grades(terrain: Terrain): GradeZone[] {
  if (terrain.isFlat) return [];
  const level = settled(terrain), west = Array.from({ length: 17 }, (_, i): Vec2 => { const z = -178 - 258 * i / 16; return [lesterX(z) + 9.4, z]; });
  return [{ ring: [...west, [northCross(-436), -436], [eastCorner[0], eastCorner[1]], [eastEdge(-178), -178]], level }];
}
const northCross = (z: number) => (z + 949.4) / 0.4983 - 1, eastCorner: Vec2 = (() => { const x = (1175.4 + 0.5 * 949.4) / (1 + 0.5 * 0.4983); return [x - 1, northEdge(x) + 1]; })();
