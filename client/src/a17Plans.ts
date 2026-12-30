import type { Building, BuildingPart, Vec2, WorldData } from "@wc/shared";
import { plotPoint, type Plot } from "./a04Site";
import { site } from "./a05Site";
import { boxRing, BURIED, type Box, type Plan, type Volume } from "./a14Plans";
import type { Terrain } from "./terrain";

// The university colleges and Health Services (A17). Every college stands at an
// angle of its own, so each is laid out in its own axes: `u` runs along its main
// front, `v` away from it. Heights are measured from the datum of the college.

export type College = "ren" | "stj" | "utd" | "cgr" | "hs";
export const FRAMES: Record<College, Plot> = {
  ren: { x: -352.57, z: 6.13, angle: -0.6382 }, stj: { x: -247, z: 34, angle: -0.594 }, utd: { x: -366.764, z: 208.533, angle: -0.05522 },
  cgr: { x: -348.398, z: 347.618, angle: 0.47965 }, hs: { x: -180.793, z: -17.587, angle: -0.282206 },
};
/** Level that heights are measured from, above sea level. Health Services lies in the hollow by the pond. */
export const DATUM: Record<College, number> = { ren: 2.05, stj: 2.05, utd: 2.05, cgr: 2.05, hs: -1.5 };
/** A point of a college in plot metres. */
export const at = (c: College, u: number, v: number): Vec2 => plotPoint(FRAMES[c], u, v);
export const ringAt = (c: College, ring: Vec2[]): Vec2[] => ring.map(([u, v]) => at(c, u, v));

export type Tier = [ring: Vec2[] | Box, top: number, from?: number];
const tiers = (c: College, list: Tier[]): Volume[] => list.map(([r, to, from = BURIED]) => ({ ring: ringAt(c, typeof r[0] === "number" ? boxRing(r as Box) : r as Vec2[]), from, to }));

// ---- United College ----
export const UTD = {
  west: [[0.7, -0.2], [12.3, -0.2], [13.6, 72.3], [2, 72.5]] as Vec2[], westTop: 14.2,
  bays: [[1.9, -2.9, 7.1, -0.2], [-3.2, 14.4, 1.1, 19.4], [-2.5, 52.9, 1.8, 57.9], [3.1, 72.4, 8.6, 75.2]] as Box[],
  porch: [7.1, -3, 11.7, -0.2] as Box,
  main: [[17.3, -14.4], [24.3, -14.4], [24.3, -10.4], [38.9, -10.4], [38.9, -6.5], [49.7, -2.7], [46.4, 5.9], [42.7, 5.9], [42.7, 12.9], [33.9, 12.9], [33.9, 9.5], [17.3, 9.5]] as Vec2[], mainTop: 10.1,
  kitchen: [19.7, 12.9, 25.6, 20.4] as Box, hall: [25.6, 12.9, 40.6, 34.3] as Box, hallTop: 11.7, fans: [28.9, 21, 36.9, 29.1] as Box,
  core: [[40.6, 12.9], [42.7, 12.9], [42.7, 16.2], [48.1, 16.2], [48.1, 33.5], [48.9, 33.5], [48.9, 41.8], [21.1, 41.8], [21.1, 30.6], [25.6, 30.6], [25.6, 34.3], [40.6, 34.3]] as Vec2[], coreTop: 9.7,
  /** Upper floor over the way between the west wing and the court. */
  bridge: [13, 30.6, 21.1, 41.8] as Box, bridgeFoot: 5.6,
  rotunda: [48.2, 10.5, 4.3] as [number, number, number], neck: [42.7, 9, 45.4, 13.2] as Box,
  link: [[48.1, 19.5], [52.1, 19.5], [52.1, 27.9], [57.4, 27.9], [59.9, 29.4], [61, 33.4], [48.1, 33.4]] as Vec2[], linkTop: 9.3,
  south: [48.9, 33.4, 61, 68.1] as Box, southBay: [52, 68.1, 57.7, 70.2] as Box, southTop: 8.8,
  shelter: [35, 41.8, 39.5, 46.4] as Box,
  /** Terrace between the dining hall and the apartments. */
  deck: [[38.9, -10.4], [33.8, -10.4], [35.1, -13.4], [43, -19.8], [46, -18.8], [49, -17.6], [45.4, -6.9], [44.5, -4.7], [38.9, -6.7]] as Vec2[],
  green: [[52.1, 16.5], [63.5, 16.5], [88.5, 30.3], [82.1, 41.7], [57.4, 27.9], [52.1, 27.9]] as Vec2[], greenTop: 23.2, lift: [55.3, 21.5, 60.9, 26.6] as Box,
  grad: [[51.5, -22.4], [109.2, -0.3], [103.1, 15.9], [45.2, -6.2]] as Vec2[], gradTop: 14.8, gradEast: [[109.2, -0.3], [118.1, 3.2], [112, 19.3], [103.1, 15.9]] as Vec2[], gradLow: 9.2,
};
const round = (x: number, z: number, r: number, n = 14): Vec2[] => Array.from({ length: n }, (_, i): Vec2 => [x + r * Math.cos(i / n * Math.PI * 2), z + r * Math.sin(i / n * Math.PI * 2)]);
export const ROTUNDA = round(...UTD.rotunda);

// ---- St. Jerome's ----
export const STJ = {
  /** Residence, seven storeys over a glazed ground floor on columns. */
  res: [[-50.8, 12.9], [-21.4, 12.9], [-21.7, 37.7], [7.5, 37.7], [7.5, 62.6], [3.1, 62.7], [-0.9, 66.9], [-54.2, 21.2], [-50.8, 16.9]] as Vec2[], resTop: 21, resFloor: 2.9,
  resBase: [[-50.5, 13.6], [-22.4, 13.6], [-22.4, 38.5], [6.6, 38.5], [6.6, 62.2], [3, 62.4], [-0.9, 66.6], [-53.9, 21.2], [-50.5, 17]] as Vec2[],
  crown: [[-30, 37.9], [1.9, 37.9], [3.3, 39.8], [3.3, 51.1], [1.9, 53.4], [-5.3, 60.9], [-7.3, 60.9], [-29.8, 41.4], [-30.8, 39.4]] as Vec2[], crownTop: 25.3,
  low: [[-0.9, 66.9], [3.1, 62.7], [7.3, 62.6], [13.1, 68.1], [18.2, 68.1], [18.2, 88.4], [-18.7, 57.1], [-16.6, 54.9], [-3.4, 65.2]] as Vec2[], lowTop: 2.9,
  gym: [18.2, 67.7, 41.9, 88.5] as Box, gymTop: 8.4,
  // Sweeney Hall and Siegfried Hall round their two courts
  northBar: [0.9, 1.1, 62.2, 14.7] as Box, southBar: [9.9, 37.6, 58.6, 51.2] as Box, middle: [28.6, 14.7, 42.2, 37.6] as Box, eave: 4.1, ridge: 5.1,
  prep: [15.6, 14.7, 28.6, 37.6] as Box, prepTop: 1.5,
  eastLink: [62.2, 1.4, 65.3, 11.5] as Box, foyer: [65.3, -6.4, 75.4, 9.4] as Box, foyerTop: 4.4,
  lounge: [[65.4, 9.4], [75.5, 9.4], [75.5, 4.3], [87.4, 4.3], [92, 9.2], [92, 37.8], [92, 50.9], [80.5, 50.9], [80.5, 47.7], [76.9, 47.7], [76.9, 14.1], [65.4, 14.1]] as Vec2[], loungeTop: 0.8,
  canopy: [75.4, 4.2, 90.6, 10.4] as Box, walks: [[73.8, 14.1, 76.9, 47.7], [58.6, 47.7, 76.9, 51.7], [76.9, 47.7, 80.5, 69.9]] as Box[],
  cafe: [[93.6, -11.5], [105, -11.5], [105, 7.6], [103.3, 7.6], [103.3, 12.3], [99.4, 16.2], [92, 9.2], [87.4, 4.3], [87.4, -1.2], [93.6, -1.2]] as Vec2[], cafeTop: 0.95,
  dining: [[92, 9.2], [99.4, 16.2], [99.4, 32.2], [93.4, 37.8], [92, 37.8]] as Vec2[], diningHigh: 3.05, diningLow: 1.2,
  // East residence
  east: [92, 37.8, 135.6, 52.1] as Box, eastEave: 6, eastRidge: 7, eastStair: [120.5, 52.1, 124.2, 56.6] as Box,
  // Academic Centre
  hall: [[56.6, 55.8], [77.2, 55.8], [77.2, 88.3], [74.2, 88.3], [74.2, 92.3], [78.7, 96.2], [99.3, 96.2], [99.3, 111.5], [95.5, 111.5], [95.5, 117.4], [90.6, 117.9], [90.4, 116.4], [86.8, 116.8], [86.6, 115.2], [83.5, 115.5], [83.4, 113.8], [80.1, 114.1], [80, 112.5], [78.6, 111.9], [78.6, 107.7], [77.3, 107.7], [77.3, 112.8], [76, 112.9], [76.1, 114.7], [69.7, 115.7], [67.3, 112.2], [57.6, 101.9], [55, 101.9], [55, 93.3], [57, 91.3], [58.6, 91.3], [58.6, 89.3], [56.6, 89.3]] as Vec2[], hallTop: 7.4,
  hallAnnex: [49.3, 73.5, 56.6, 86.4] as Box, hallPorch: [77.2, 69, 82.6, 80.1] as Box, hallDoor: [81.1, 94.2, 84.9, 96.2] as Box,
  theatre: [[99.3, 97.7], [100.4, 97.7], [106.6, 91.2], [108.6, 91], [118.5, 101.2], [118.5, 109.8], [108.9, 118.8], [106.6, 119], [99.3, 111.5]] as Vec2[], theatreTop: 1.4,
  // Notre Dame, the chapel wing
  dame: [[117, 57.1], [131.3, 57.1], [131.3, 59.8], [133.9, 59.8], [133.9, 68.4], [133, 68.4], [133, 74.3], [133.9, 74.3], [133.9, 81.7], [133, 81.7], [133, 85.2], [128.3, 85.2], [128.3, 87.6], [117, 87.2]] as Vec2[], dameTop: 1.6, dameUpper: [117.3, 57.1, 128.3, 85.2] as Box, dameWest: [111.4, 58.8, 117, 78.2] as Box,
  // Academic Centre SJ2
  sj2West: [45.9, -37.7, 62.6, -4.4] as Box, sj2Shed: [42.3, -25.7, 45.9, -7.5] as Box, sj2Mid: [62.6, -34.9, 75.4, -6.4] as Box, sj2East: [75.4, -37.7, 85.7, -4.4] as Box,
};

// ---- Renison ----
export const REN = {
  north: [[-0.2, -0.5], [34.7, -0.5], [34.7, 2.2], [38.3, 2.2], [38.3, 9.3], [40.6, 9.3], [40.6, 24.3], [3.7, 24.3], [3.7, 20.9], [-3.3, 20.9], [-3.3, 7.7], [-0.2, 7.7]] as Vec2[], northTop: 11.7,
  entry: [[40.6, 20], [47.6, 20], [47.6, 31.7], [46.6, 31.7], [46.6, 32.2], [30.3, 32.2], [30.3, 36.5], [27.5, 36.5], [27.5, 24.3], [40.6, 24.3]] as Vec2[], entryTop: 10.7,
  centre: [[30.3, 32.2], [46.6, 32.2], [46.6, 31.7], [50.7, 31.7], [50.7, 39.6], [58.9, 39.6], [58.9, 59.4], [48.4, 59.4], [48.4, 62.6], [32.4, 62.6], [32.4, 46.2], [30.3, 46.2]] as Vec2[], centreTop: 15.2,
  library: [58.9, 41.2, 69.4, 58.3] as Box, libraryTop: 10.9,
  lounge: [1.8, 54.2, 32.4, 68.2] as Box, loungeEave: 9.2, loungeRidge: 11.2,
  rooms: [16.8, 68.2, 34.6, 85.9] as Box, roomsTop: 6.9, garage: [9.3, 70.7, 16.8, 81.2] as Box, garageTop: 4.3,
  west: [-17.1, 28.6, -3.7, 62.3] as Box, westTop: 7.9, westJoin: [-3.7, 55.8, 1.8, 62.3] as Box, westEnd: [-10.4, 62.3, 1.9, 70.6] as Box,
  hall: [34.6, 62.6, 48.4, 86] as Box, hallTop: 9.4, hallSouth: [34.6, 86, 48.4, 91.8] as Box, hallSouthTop: 9.7, sunroom: [48.4, 66.1, 55.2, 79.3] as Box, sunroomTop: 6.7,
  chapel: [[34.6, 91.8], [45.9, 91.8], [45.9, 99.9], [44.2, 101.6], [36.3, 101.6], [34.6, 100]] as Vec2[], chapelTop: 12.9,
  link: [[48.4, 82.3], [79.4, 82.3], [79.4, 84.2], [84.9, 84.2], [84.9, 90.7], [79.4, 90.7], [79.4, 95.2], [48.4, 95.2]] as Vec2[], linkTop: 13,
  founders: [84.9, 44.6, 98.5, 69.3] as Box, foundersEave: 8, foundersRidge: 8.9, great: [84.9, 69.3, 100.1, 97] as Box, greatTop: 9.9,
  south: [79.4, 91.8, 93.4, 119.4] as Box, southEave: 11.3, southRidge: 12.2, porch: [86.2, 119.4, 89.4, 121.3] as Box,
  corridor: [100.1, 84.3, 110, 90.6] as Box, moon: [110, 56.7, 120.7, 90.6] as Box, moonTop: 6.4, moonEnd: [110, 90.6, 120.7, 94.4] as Box,
};

// ---- Conrad Grebel ----
export const CGR = {
  bar: [0.1, 0.1, 14.4, 78.6] as Box, barEave: 9.6, barRidge: 10.3, foldAt: 3.55, end: [0.1, 78.6, 14.4, 86.5] as Box, endTop: 10.3,
  /** Upper floors of the round corner, over a set back ground floor. */
  round: [[0.1, 85.9], [7.2, 85.9], [7.2, 92.4], [15.2, 92.4], [15.2, 98.2], [11.1, 98.2], [11.1, 107.9], [8.8, 107.9], [4.1, 112.8], [2.7, 113.6], [0.4, 113.4], [-18, 110.2], [-19.6, 109.3], [-20.9, 108.1], [-21.6, 106.1], [-22.1, 100.6], [-22.1, 91], [-21.3, 89.3], [-18.6, 87.6], [-15.5, 86.4], [-11.2, 85.9]] as Vec2[], roundTop: 12.8, roundFloor: 4.1,
  base: [[0.1, 86.5], [8.6, 86.5], [15, 92.6], [15, 97.4], [11, 101], [11, 104.2], [4.8, 110.6], [2.3, 112], [2.2, 110.9], [-5, 109.7], [-18.8, 107.2], [-20.4, 105.8], [-21.6, 92.6], [-20.5, 90.2], [-15.6, 87.4], [-10.3, 86.8]] as Vec2[],
  stair: [[16.6, 86.6], [22.9, 92.8], [22.9, 94.5], [17.2, 99.9], [15.2, 97.6], [14.4, 92.4], [7.2, 92.4], [7.2, 86.6]] as Vec2[], stairTop: 10.3,
  wing: [[17.4, 99.9], [38.6, 121], [27, 132.7], [4.9, 110.8], [11, 104.2]] as Vec2[], wingTop: 8.6,
  commons: [[-7.9, 52], [-4.2, 52], [-4.2, 53.7], [0.1, 53.7], [0.1, 74.8], [-16.4, 74.8], [-16.4, 58.9], [-7.9, 53.7]] as Vec2[], commonsTop: 4.85, commonsPlant: [-15.3, 63.1, -7.9, 73.4] as Box,
  gallery: [14.4, 42.6, 19.2, 67.6] as Box, galleryTop: 3.75, passage: [14.4, 67.6, 16.8, 86.6] as Box, passageTop: 4.2, terrace: [19.2, 38.9, 28.6, 67.6] as Box, terraceTop: 0.25,
  house: [[19.3, 20.1], [30.9, 20.2], [34.1, 29.5], [31, 38.9], [19.3, 38.9]] as Vec2[], houseEave: 7.8, houseRidge: 10.4, houseLink: [14.4, 22.8, 19.3, 38.9] as Box, houseLinkTop: 7,
  flatsHigh: [[37.8, 5.2], [53, 12.9], [48.1, 22.3], [36.4, 16.3], [38.4, 12.8], [34.8, 11]] as Vec2[], flatsHighTop: 9.6,
  flatsLow: [[53, 12.9], [68.7, 20.9], [66.1, 26.2], [62.1, 24.3], [59.8, 28.7], [55.5, 26.5], [53.5, 30.3], [38.5, 22.6], [40.6, 18.4], [48.1, 22.3]] as Vec2[], flatsLowTop: 6.85,
};

// ---- Health Services ----
export const HS = {
  south: [[14.3, 2.5], [30.9, 2.5], [30.9, 16.7], [22.1, 16.7], [22.1, 18.6], [-22.4, 18.6], [-22.4, 16.7], [-29, 16.7], [-29, 9.4], [14.3, 9.4]] as Vec2[], southTop: 4.9,
  /** The upper floor reaches past the slanted glass of the ground floor by the main entrance. */
  upper: [-29, -1.7, 14.3, 9.4] as Box, upperTop: 9.5, upperFloor: 3.4, under: [[-29, -1.7], [8.9, -1.7], [14.3, 2.75], [14.3, 9.4], [-29, 9.4]] as Vec2[], tower: [-31.9, 4.2, -28.5, 10.8] as Box, towerTop: 11.4,
  lobby: [[-17, -10.7], [-11.2, -10.7], [-11.2, -11], [-3.6, -6.6], [-5.4, -6.5], [-5.4, -1.7], [-17, -1.7]] as Vec2[], lobbyTop: 4.8, stair: [[-5.4, -6.5], [-3.4, -6.5], [1.8, -3.5], [1.8, -1.7], [-5.4, -1.7]] as Vec2[],
  bend: [[0, -21.3], [10, -15.4], [2.9, -3], [-11.2, -11], [-7.2, -17.8], [-3.1, -15.9]] as Vec2[], bendTop: 9.5, mid: [[3.1, -26.5], [13, -20.9], [10, -15.4], [0, -21.3]] as Vec2[], midTop: 7.7,
  lake: [[8.7, -36], [18.6, -30.4], [14.5, -23.3], [13, -20.9], [3.1, -26.5], [4.7, -29]] as Vec2[], lakeTop: 6.65,
  westWing: [[-11.2, -43.6], [6.6, -33.3], [0, -21.3], [-1.5, -18.8], [-15.7, -27], [-12.7, -32.6], [-15.9, -35]] as Vec2[], eastWing: [[17, -27.2], [31.1, -19.3], [25.2, -9.2], [23.6, -9.6], [21.3, -5.7], [8.5, -12.6], [13, -20.9]] as Vec2[], wingTop: 3.55,
  deck: [[9.3, -40.2], [20.8, -33.8], [18.6, -30.4], [7.4, -36.6]] as Vec2[], deckTop: 0.07,
};

export const A17_PLANS: Record<string, Plan> = {
  w43250608: { datum: DATUM.utd, ring: ringAt("utd", [[0.7, -2.9], [11.7, -3], [12.9, 30.6], [21.1, 30.6], [21.1, 20.4], [19.7, 20.4], [19.7, 12.9], [33.9, 12.9], [33.9, 9.5], [17.3, 9.5], ...UTD.main.slice(0, 7), [54, 10.9], [52.1, 15.4], [48.9, 16.2], [48.9, 19.5], [52.1, 19.5], [52.1, 27.9], [57.4, 27.9], [61, 33.4], [61, 68.1], [57.7, 70.2], [52, 70.2], [48.9, 68.1], [48.9, 41.8], [13, 41.8], [13.6, 72.3], [8.6, 75.2], [3.1, 75.2], [2, 72.5], [-2.5, 57.9], [-3.2, 14.4], [0.7, 14.4]]), volumes: tiers("utd", [
    [UTD.west, UTD.westTop], ...UTD.bays.map((b): Tier => [b, 14.3]), [UTD.porch, 8.9, 8.5], [UTD.main, UTD.mainTop], [UTD.kitchen, 8.8], [UTD.hall, UTD.hallTop], [UTD.fans, 13.6, UTD.hallTop], [UTD.core, UTD.coreTop], [UTD.bridge, UTD.coreTop, UTD.bridgeFoot],
    [ROTUNDA, 6.3], [UTD.neck, 6], [UTD.link, UTD.linkTop], [UTD.south, UTD.southTop], [UTD.southBay, UTD.southTop], [UTD.shelter, 6.8, 6.35], [UTD.shelter, 3.89]]) },
  w423464593: { datum: DATUM.utd, ring: ringAt("utd", UTD.green), volumes: tiers("utd", [[UTD.green, UTD.greenTop], [UTD.lift, 25.7, UTD.greenTop]]) },
  w102691857: { datum: DATUM.utd, ring: ringAt("utd", [UTD.grad[0], UTD.gradEast[1], UTD.gradEast[2], UTD.grad[3]]), volumes: tiers("utd", [[UTD.grad, UTD.gradTop], [UTD.gradEast, UTD.gradLow], [UTD.deck, 3.44]]) },
  w440380006: { datum: DATUM.stj, ring: ringAt("stj", [...STJ.res.slice(0, 5), [13.1, 68.1], [41.9, 67.7], [41.9, 88.5], [18.2, 88.5], ...STJ.res.slice(7)]), volumes: tiers("stj", [[STJ.res, STJ.resTop, STJ.resFloor], [STJ.resBase, STJ.resFloor], [STJ.crown, STJ.crownTop, STJ.resTop], [STJ.low, STJ.lowTop], [STJ.gym, STJ.gymTop]]) },
  w43250612: { datum: DATUM.stj, ring: ringAt("stj", [[0.9, 1.1], [65.3, 1.1], [65.3, -6.4], [75.4, -6.4], [75.4, 4.3], [87.4, 4.3], [87.4, -1.2], [93.6, -1.2], [93.6, -11.5], [105, -11.5], [105, 7.6], [103.3, 12.3], [99.4, 16.2], [99.4, 32.2], [93.4, 37.8], [135.6, 37.8], [135.6, 52.1], [92, 52.1], [80.5, 50.9], [73.8, 47.7], [73.8, 14.1], [42.2, 14.7], [42.2, 37.6], [58.6, 37.6], [58.6, 51.2], [9.9, 51.2], [9.9, 37.6], [15.6, 37.6], [15.6, 14.7], [0.9, 14.7]]), volumes: tiers("stj", [
    [STJ.northBar, 4.6], [STJ.southBar, 4.6], [STJ.middle, 4.6], [STJ.prep, STJ.prepTop], [STJ.eastLink, 1.6], [STJ.foyer, STJ.foyerTop], [STJ.lounge, STJ.loungeTop], [STJ.canopy, 4, 3.4], [STJ.cafe, STJ.cafeTop], [STJ.dining, 2.1], [STJ.east, 6.5], [STJ.eastStair, 5.7], ...STJ.walks.map((b): Tier => [b, 0.8, 0.5])]) },
  w43250618: { datum: DATUM.stj, ring: ringAt("stj", [...STJ.hall.slice(0, 7), ...STJ.theatre, ...STJ.hall.slice(8)]), volumes: tiers("stj", [[STJ.hall, STJ.hallTop], [STJ.hallAnnex, 3.4], [STJ.hallPorch, 0.2], [STJ.hallDoor, 0.2], [STJ.theatre, STJ.theatreTop]]) },
  w43250623: { datum: DATUM.stj, ring: ringAt("stj", [...STJ.dame, [117, 78.2], [111.4, 78.2], [111.4, 58.8], [117, 58.8]]), volumes: tiers("stj", [[STJ.dame, STJ.dameTop], [STJ.dameUpper, 2.4], [STJ.dameWest, 0.3]]) },
  w382758901: { datum: DATUM.stj, ring: ringAt("stj", [[45.9, -37.7], [62.6, -37.7], [62.6, -34.9], [75.4, -34.9], [75.4, -37.7], [85.7, -37.7], [85.7, -4.4], [75.4, -4.4], [75.4, -6.4], [62.6, -6.4], [62.6, -4.4], [45.9, -4.4], [45.9, -7.5], [42.3, -7.5], [42.3, -25.7], [45.9, -25.7]]), volumes: tiers("stj", [[STJ.sj2West, 6.4], [STJ.sj2Shed, 4.8], [STJ.sj2Mid, 8.4], [STJ.sj2East, 9.5]]) },
  w1246717243: { datum: DATUM.ren, ring: ringAt("ren", [...REN.north.slice(0, 6), [40.6, 20], [47.6, 20], [47.6, 31.7], [50.7, 31.7], [50.7, 39.6], [58.9, 39.6], [58.9, 41.2], [69.4, 41.2], [69.4, 58.3], [58.9, 58.3], [58.9, 59.4], [48.4, 59.4], [48.4, 66.1], [55.2, 66.1], [55.2, 79.3], [48.4, 79.3], [48.4, 82.3], [79.4, 82.3], [84.9, 84.2], [84.9, 44.6], [98.5, 44.6], [98.5, 69.3], [100.1, 69.3], [100.1, 84.3], [110, 84.3], [110, 56.7], [120.7, 56.7], [120.7, 94.4], [110, 94.4], [110, 90.6], [100.1, 90.6], [100.1, 97], [93.4, 97], [93.4, 119.4], [79.4, 119.4], [79.4, 95.2], [48.4, 95.2], ...REN.chapel.slice(2), [34.6, 85.9], [9.3, 81.2], [9.3, 70.6], [-10.4, 70.6], [-10.4, 62.3], [-17.1, 62.3], [-17.1, 28.6], [-3.7, 28.6], [-3.7, 55.8], [32.4, 54.2], [32.4, 46.2], [27.5, 36.5], [27.5, 24.3], ...REN.north.slice(7)]), volumes: tiers("ren", [
    [REN.north, REN.northTop], [REN.entry, REN.entryTop], [REN.centre, REN.centreTop], [REN.library, REN.libraryTop], [REN.lounge, 10.2], [REN.rooms, REN.roomsTop], [REN.garage, REN.garageTop], [REN.west, 8.3], [REN.westJoin, 9], [REN.westEnd, REN.westTop], [REN.hall, REN.hallTop], [REN.hallSouth, REN.hallSouthTop], [REN.sunroom, REN.sunroomTop], [REN.chapel, REN.chapelTop], [REN.link, REN.linkTop], [REN.founders, 8.5], [REN.great, 10.2], [REN.south, 11.8], [REN.porch, 8.4], [REN.corridor, 6.1], [REN.moon, REN.moonTop], [REN.moonEnd, 6]]) },
  w43250610: { datum: DATUM.cgr, ring: ringAt("cgr", [[0.1, 0.1], [14.4, 0.1], [14.4, 42.6], [19.2, 42.6], [28.6, 39.2], [28.6, 67.6], [16.8, 67.6], [16.8, 86.6], [22.9, 92.8], [22.9, 94.5], ...CGR.wing.slice(0, 4), ...CGR.round.slice(12), [0.1, 85.9], [0.1, 74.8], ...CGR.commons.slice(5), ...CGR.commons.slice(0, 4)]), volumes: tiers("cgr", [
    [CGR.bar, 10], [CGR.end, CGR.endTop], [CGR.round, CGR.roundTop, CGR.roundFloor], [CGR.base, CGR.roundFloor], [CGR.stair, CGR.stairTop], [CGR.wing, CGR.wingTop], [CGR.commons, CGR.commonsTop], [CGR.commonsPlant, 6.9, CGR.commonsTop], [CGR.gallery, CGR.galleryTop], [CGR.passage, CGR.passageTop], [CGR.terrace, CGR.terraceTop]]) },
  w144575020: { datum: DATUM.cgr, ring: ringAt("cgr", [[14.4, 22.8], ...CGR.house, [14.4, 38.9]]), volumes: tiers("cgr", [[CGR.house, 9], [CGR.houseLink, CGR.houseLinkTop]]) },
  w130345096: { datum: DATUM.cgr, ring: ringAt("cgr", [[37.8, 5.2], [68.7, 20.9], ...CGR.flatsLow.slice(2, 9), [36.4, 16.3], [38.4, 12.8], [34.8, 11]]), volumes: tiers("cgr", [[CGR.flatsHigh, CGR.flatsHighTop], [CGR.flatsLow, CGR.flatsLowTop]]) },
  w43250611: { datum: DATUM.hs, ring: ringAt("hs", [[8.9, -1.7], [14.3, 2.5], ...HS.south.slice(1, 8), [-28.5, 10.8], [-31.9, 10.8], [-31.9, 4.2], [-29, 4.2], [-29, -1.7], [-17, -1.7], [-17, -10.7], [-11.2, -11], [-7.2, -17.8], [-3.1, -15.9], [-1.5, -18.8], ...HS.westWing.slice(4), HS.westWing[0], [6.6, -33.3], [8.7, -36], [18.6, -30.4], [17, -27.2], ...HS.eastWing.slice(1, 6), [2.9, -3], [1.8, -1.7]]), volumes: tiers("hs", [
    [HS.south, HS.southTop], [HS.upper, HS.upperTop, HS.upperFloor], [HS.under, HS.upperFloor], [HS.tower, HS.towerTop], [HS.lobby, HS.lobbyTop], [HS.stair, 8.6], [HS.bend, HS.bendTop], [HS.mid, HS.midTop], [HS.lake, HS.lakeTop], [HS.westWing, HS.wingTop], [HS.eastWing, HS.wingTop], [HS.deck, HS.deckTop]]) },
};
export const A17_BUILDINGS = new Set(Object.keys(A17_PLANS));
/** Everything solid at the ground. */
export const A17_WALLS: Vec2[][] = Object.values(A17_PLANS).flatMap(({ volumes }) => volumes.filter(v => v.from < 0).map(v => v.ring));

const mapped = (ring: Vec2[]): Vec2[] => {
  const out = ring.map(p => site(...p)), area = out.reduce((sum, [a, b], i) => { const [c, d] = out[(i + 1) % out.length]; return sum + a * d - c * b; }, 0);
  return area < 0 ? out.reverse() : out;
};
export function a17Buildings(world: WorldData): Building[] {
  const known = new Map(world.buildings.map(b => [b.id, b]));
  return [...world.buildings.filter(b => !A17_BUILDINGS.has(b.id)), ...Object.entries(A17_PLANS).map(([id, { ring, volumes, datum }]): Building => {
    const old = known.get(id), parts: BuildingPart[] = volumes.map(v => ({ footprint: mapped(v.ring), height: v.to + datum, minHeight: v.from > BURIED ? Math.max(0, v.from + datum) : 0 }));
    return { kind: "academic", ...old, id, name: old?.name ?? null, footprint: mapped(ring), holes: undefined, parts, height: Math.max(...volumes.map(v => v.to)) + datum } as Building;
  })];
}
/** Heights of the solid parts, measured again from the finished ground. */
export function levelA17(buildings: Building[], terrain: Terrain): void {
  if (terrain.isFlat) return;
  for (const b of buildings) {
    const plan = A17_PLANS[b.id]; if (!plan || !b.parts) continue;
    const base = terrain.buildingStats(b).datumY;
    plan.volumes.forEach((v, i) => { const part = b.parts![i]; part.height = v.to + plan.datum - base; part.minHeight = v.from > BURIED ? Math.max(0.2, v.from + plan.datum - base) : 0; });
    b.height = Math.max(...plan.volumes.map(v => v.to)) + plan.datum - base;
  }
}
