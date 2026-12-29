import type { Building, BuildingPart, Vec2, WorldData } from "@wc/shared";
import { plotPoint, type Plot } from "./a04Site";
import { site } from "./a05Site";
import { arc, boxRing, BURIED, type Box, type Plan, type Volume } from "./a14Plans";
import type { Terrain } from "./terrain";

// The buildings between Davis Centre, Ring Road and Matthews Hall (A16), in
// plot metres [x, z] along the campus grid. The ground climbs gently to the
// north-west, so each group of buildings is measured from its own datum.

/** Ground at each building, above sea level. */
export const DATUM = { dc: 2, m4: 2.05, m3: 2.8, erc: 3.3, plant: 3.1, stores: 2.75, health: 6.2, expansion: 6.4 } as const;

const box = (b: Box, to: number, from = BURIED): Volume => ({ ring: boxRing(b), from, to });
const solid = (ring: Vec2[], to: number, from = BURIED): Volume => ({ ring, from, to });

// ---- Davis Centre ----
export const DC = {
  /** Middle of the building between both glazed streets, with its taller part over the main hall. */
  core: [200.2, -156.4, 232.2, -36.2] as Box, spines: [[200.2, -156.4, 206.6, -36.2], [225.8, -156.4, 232.2, -36.2]] as Box[], loft: [206.6, -115.6, 225.8, -102.2] as Box,
  /** Glazed streets under a round vault. */
  streets: [[195, -156.4, 200.2, -36.2], [232.2, -156.4, 237.6, -36.2]] as Box[],
  northWest: [145, -156.4, 195, -144.2] as Box, tail: [[128.6, -156.4], [145, -156.4], [145, -143.8], [137, -143.8], [128.6, -140]] as Vec2[], northEast: [237.6, -156.2, 258.2, -144.2] as Box,
  west: [[183.4, -75.8, 195, -36.2, 12.6], [183.4, -91, 195, -75.8, 8.4], [183.4, -101.8, 195, -91, 4.4]] as [number, number, number, number, number][],
  east: [[237.6, -76.2, 249.6, -36.2, 12.6], [237.6, -87.2, 249.6, -76.2, 8.4], [237.6, -101.8, 249.6, -87.2, 4.4]] as [number, number, number, number, number][],
  /** Lecture halls under a splayed roof that climbs to the street: outer edge first. */
  halls: [
    [[172.6, -137.3], [191.6, -140.7], [191.6, -116.5], [172.6, -120.4]],
    [[260.4, -137], [240.6, -140.7], [240.6, -116.5], [260.4, -120.3]],
  ] as Vec2[][],
  /** Passage between each hall and its street. */
  links: [[191.6, -140.7, 195, -116.5], [237.6, -140.7, 240.6, -116.5]] as Box[],
  porches: [[191.4, -110.9, 195, -106.6], [237.6, -111, 241.2, -106.7]] as Box[],
  top: 12.6, street: 17.2, spring: 12.8, plant: 17.2,
};
/** The block south of the drive, whose own short street runs on from the bridge. */
export const ANNEX = { west: [216.2, -12.2, 225.9, 19] as Box, plant: [225.9, -12.2, 231.8, 19] as Box, street: [231.8, -12, 237.2, 19] as Box, east: [237.2, -12.1, 249.2, 18.8] as Box, link: [249.2, 18.2, 257.8, 20.4] as Box };
export const DC_BRIDGE: Box = [230.4, -36, 233.4, -12.2], C2_BRIDGE: Box = [156, -84.8, 183.4, -81.8];

// ---- Mathematics 4, under construction ----
export const M4 = {
  upper: [[89.6, -173.2], [173, -173.2], [173, -136.2], [99.8, -136.2], [99.8, -141.4], [89.6, -141.4]] as Vec2[], roof: 22.2, deck: 13.4, second: 8.8, first: 4.4, canopy: [173, -172.4, 193.4, -157.2] as Box,
  /** Glazed bridge to Mathematics 3, which climbs to the north. */
  bridge: [96.4, -196.6, 100.2, -173.2] as Box, crane: [132, -160] as Vec2, hoist: [110.6, -136.2, 113, -134.2] as Box,
  columns: [92, 102.2, 112.4, 122.6, 132.8, 143, 153.2, 163.4, 171.6].flatMap(x => [-171.6, -160, -148.6, -138].map((z): Vec2 => [x, z])).filter(([x, z]) => x > 99 || z < -143),
};

// ---- Mathematics 3 and the Energy Research Centre ----
export const M3 = { main: [81, -243.4, 123.8, -196.6] as Box, bay: [80, -221.4, 81, -211.6] as Box, stair: [81, -243.4, 84.8, -237.2] as Box, base: [123.8, -236.8, 126.4, -203.4] as Box, top: 18.6,
  lofts: [[83.4, -221.2, 96.6, -203.4, 22.6], [83.6, -237, 96.4, -221.2, 22.2], [96.2, -236.8, 110.8, -225.6, 22.4], [106.8, -225.6, 113.2, -211.2, 21.8]] as [number, number, number, number, number][] };
export const ERC = { body: [[90.2, -294.2], [124, -294.2], [124, -282], [120.4, -282], [120.4, -257.3], [90.2, -257.3], [90.2, -258.8], [86.2, -258.8], [86.2, -267.4], [83.2, -267.4], [83.2, -285], [90.2, -285]] as Vec2[],
  stair: [79.2, -263.8, 86.2, -259.4] as Box, lift: [83.2, -267.4, 86.2, -263.8] as Box, porch: [85.2, -294.8, 90.2, -285] as Box, loft: [90.2, -275.6, 100.4, -266.8] as Box, roof: 15.4, tower: 18.6 };

// ---- Central Services, the Commissary and General Services ----
export const CSB = { low: [[135.2, -277.9], [156.1, -277.9], [156.1, -271.3], [138.6, -271.3], [138.6, -247], [135.2, -247]] as Vec2[], shed: [138.6, -271.3, 156, -247] as Box, tower: [156, -271.4, 163, -247] as Box, link: [163, -270.6, 167.2, -259.5] as Box, block: [167.2, -286.7, 186.2, -259.5] as Box,
  shelter: [186.2, -291.5, 195.5, -259.5] as Box, shedLow: 7.4, shedHigh: 16.2, stack: [172, -250] as Vec2, stackTop: 62 };
/** Covered way out of the west side of the Commissary, open below its roof. */
export const COM = { body: [[206.8, -292.1], [211.8, -292.1], [211.8, -282.9], [233.8, -282.9], [233.8, -292.1], [262.3, -292.1], [262.3, -289], [264.9, -289], [264.9, -252], [240.4, -252], [240.4, -259.2], [217, -259.2], [217, -274.6], [206.8, -274.6]] as Vec2[],
  canopies: [[206.8, -274.6, 217, -259.2], [211.8, -292.1, 219.4, -282.9], [262.3, -292.1, 264.9, -289], [235.4, -259.2, 240.4, -252]] as Box[], dock: [235.4, -259.2, 240.4, -252] as Box, fin: [219.1, -292.1, 219.4, -282.9] as Box, loft: [246, -292.1, 249.4, -284] as Box, top: 4.1 };
export const GSC = { west: [[151, -245.3], [179.4, -245.3], [179.4, -214], [211.2, -214], [211.2, -188.9], [202, -188.9], [202, -190.3], [200.1, -190.3], [200.1, -188.9], [196.4, -188.9], [196.4, -190.2], [188.9, -190.2], [188.9, -188.9], [179.1, -188.9], [179.1, -190.3], [177.4, -190.3], [177.4, -188.9], [151, -188.9]] as Vec2[],
  offices: [211.2, -214, 226.8, -188.4] as Box, stores: [[226.8, -245.1], [266.3, -245.1], [266.3, -198.1], [249.7, -198.1], [249.7, -199.2], [226.8, -199.2]] as Vec2[], lift: [226.8, -195.1, 230.8, -193.3] as Box, foot: [226.8, -199.2, 231.8, -193.3] as Box, dock: [223.2, -224.8, 226.8, -216.7] as Box, canopy: [179.4, -216.7, 226.8, -214] as Box };

// ---- Matthews Hall, set diagonally to the grid ----
/** The frame of its two diagonal wings: `u` runs south-east along the front, `v` south-west. */
export const BMH_FRAME: Plot = { x: 51.2, z: -351.9, angle: -43.4 * Math.PI / 180 };
export const diagonal = (ring: Vec2[]): Vec2[] => ring.map(([u, v]) => plotPoint(BMH_FRAME, u, v));
export const BMH = {
  north: [0, 0, 24.3, 20.7] as Box, east: [20.7, 16.2, 41.6, 41.6] as Box,
  hall: [[26.2, 6.4], [26.9, 3.2], [29.8, 0.3], [39.3, 10.1], [33.6, 16.2], [26.2, 16.2]] as Vec2[], joint: [[24.3, 3], [26.9, 3.4], [26.2, 6.4], [26.2, 16.2], [20.7, 16.2], [20.7, 3]] as Vec2[],
  towerNorth: [[-4.1, 17.8], [3.5, 17.8], [3.5, 20.8], [-1.9, 20.8], [-4.1, 18.9]] as Vec2[], towerSouth: [[20.5, 37.4], [23.7, 37.4], [23.7, 43.6], [24.3, 45.5], [22.4, 45.5], [20.5, 43.8]] as Vec2[], neck: [-4.1, 20.8, -1.3, 25.3] as Box,
  /** Two storeys west of the diagonal wings. */
  west: [[8, -330.4], [-9.8, -312.1], [-7.8, -309.8], [-10.2, -307.4], [-14, -307.2], [-15.6, -304.4], [-9.6, -303.4], [-9.4, -294.2], [27.2, -294.8], [27.4, -303.2], [36, -303.4], [36.2, -306.4], [32.8, -310.1], [44.2, -322.5], [32.2, -333.7], [32.6, -334.6], [30.2, -337], [27, -334.2], [16.2, -322.6], [12.6, -326], [10.4, -326], [8.6, -327.8]] as Vec2[],
  south: [[-9.2, -294.2], [29.6, -294.8], [29.6, -289.2], [8, -288.4], [7.9, -282.2], [0.2, -282], [-0.2, -291], [-9.2, -291]] as Vec2[], step: [-9.2, -291, 0, -277.2] as Box,
  southWest: [[-19.2, -304.8], [-9.6, -303.4], [-9.2, -277.4], [-3.8, -275.8], [-3.6, -272.2], [-21, -271.8], [-21.4, -287], [-16.2, -287.3], [-16.2, -296.6], [-19, -296.8]] as Vec2[],
  /** Foot and top of the glazed slope between both parts. */
  slope: [[[32.2, -333.7], [44.2, -322.5], [32.8, -310.1]], [[35.8, -337.8], [52, -322.6], [36.8, -306.4]]] as [Vec2[], Vec2[]], vent: [8.5, -307] as Vec2,
};
// ---- Lyle S. Hallman Institute ----
export const LHI = {
  north: [[-14.4, -358], [-11, -358], [-11, -356.3], [17.4, -356.9], [17.4, -358.4], [21.3, -358.4], [21.3, -354.2], [29.3, -354.4], [29.3, -352.6], [31.3, -351.9], [31.4, -346], [29.8, -345.2], [29.8, -343.6], [34.2, -339.4], [31, -336], [26.4, -339.8], [22.6, -339.8], [21.8, -338.8], [18, -338.9], [17.8, -341.7], [0, -341.2], [-2, -340.2], [-6.2, -340.2], [-6.8, -341.4], [-11.4, -341.2], [-12, -339.7], [-17, -340], [-16, -347], [-14.5, -347.6]] as Vec2[],
  tower: [[21.3, -362.6], [28.8, -362.2], [29.3, -354.4], [21.3, -354.2]] as Vec2[], cap: [21.4, -361.8, 24.7, -355.6] as Box, stair: [17.4, -361, 21.3, -358.4] as Box, vestibule: [-18.4, -349.2, -14.5, -346.6] as Box, bay: [-15.8, -357.4, -14.4, -351] as Box,
  south: [[-67.6, -300.2], [-62.4, -300.4], [-61.6, -301.8], [-49, -302.4], [-48.2, -300.8], [-38.8, -301], [-36.4, -299.7], [-25.2, -299.8], [-24.2, -261.4], [-28.6, -262.4], [-31.3, -263.8], [-31.6, -269.2], [-40.4, -269.2], [-40.9, -287.1], [-72.6, -286.4], [-72.6, -292.4], [-67.6, -292.6]] as Vec2[],
  loft: [-74.8, -301.7, -67.6, -292.4] as Box, bridge: [-24.8, -273.8, -21, -271.8] as Box, roof: 11.6, low: 4.4,
};
// ---- Applied Health Sciences expansion ----
export const AHS = { main: [-58, -358.2, -25.2, -319.2] as Box, east: [-25.2, -359.4, -18.2, -320] as Box, wing: [[-37.2, -319.2], [-37.1, -304.4], [-14.4, -304], [-7.4, -309.6], [-18.2, -320], [-25.2, -319.2]] as Vec2[], bridge: [-37, -304.4, -19, -299.6] as Box, porch: [-26, -361.4, -18.4, -359.4] as Box, floor: 0.9, top: 20, low: 10 };

/** The bus shelter west of the drive is drawn with the street. */
export const A16_PLANS: Record<string, Plan> = {
  r8765264: { datum: DATUM.dc, ring: [[128.6, -156.4], [258.2, -156.4], [258.2, -144.2], [237.6, -144.2], [237.6, -140.7], [240.6, -140.7], [260.4, -137], [260.4, -120.3], [240.6, -116.5], [237.6, -116.5], [237.6, -111], [241.2, -111], [241.2, -106.7], [237.6, -106.7], [237.6, -101.8], [249.6, -101.8], [249.6, -36], [233.4, -36], [233.4, -12.2], [249.2, -12.2], [249.2, 18.2], [257.8, 18.2], [257.8, 20.4], [249.2, 20.4], [249.2, 19], [216.2, 19], [216.2, -12.2], [230.4, -12.2], [230.4, -36], [183.4, -36], [183.4, -81.8], [156, -81.8], [156, -84.8], [183.4, -84.8], [183.4, -101.8], [195, -101.8], [195, -106.6], [191.4, -106.6], [191.4, -110.9], [195, -110.9], [195, -116.5], [191.6, -116.5], [172.6, -120.4], [172.6, -137.3], [191.6, -140.7], [195, -140.7], [195, -144.2], [145, -144.2], [145, -143.8], [137, -143.8], [128.6, -140]], volumes: [
    box(DC.core, DC.spring), ...[...DC.spines, DC.loft].map(b => box(b, DC.plant)), ...DC.streets.map(b => box(b, 16)), box(DC.northWest, DC.top), solid(DC.tail, DC.top + 4), box(DC.northEast, DC.top), ...DC.west.map(([a, b, c, d, y]) => box([a, b, c, d], y)), ...DC.east.map(([a, b, c, d, y]) => box([a, b, c, d], y)),
    ...DC.halls.map(r => solid(r, 5.4)), ...DC.links.map(b => box(b, 4.8)), ...DC.porches.map(b => box(b, 3.6)), box(ANNEX.west, 13.6), box(ANNEX.plant, 17.2), box(ANNEX.street, 16), box(ANNEX.east, 12.6), box(ANNEX.link, 8.6, 5), box(DC_BRIDGE, 12, 4), box(C2_BRIDGE, 8.6, 4.6)] },
  "a16-m4": { datum: DATUM.m4, name: "Mathematics 4", ring: M4.upper, volumes: [solid(M4.upper, M4.roof, M4.deck), solid(M4.upper, M4.second, M4.second - 0.4), solid(M4.upper, M4.first, M4.first - 0.4), box(M4.canopy, 12.6, 11.9), box(M4.bridge, 13, 8.2), ...M4.columns.map(([x, z]) => box([x - 0.35, z - 0.35, x + 0.35, z + 0.35], M4.deck))] },
  w1342934521: { datum: DATUM.m3, ring: [[81, -243.4], [123.8, -243.4], [123.8, -236.8], [126.4, -236.8], [126.4, -203.4], [123.8, -203.4], [123.8, -196.6], [81, -196.6], [81, -211.6], [80, -211.6], [80, -221.4], [81, -221.4]], volumes: [box(M3.main, M3.top), box(M3.bay, M3.top), box(M3.stair, 19.8), box(M3.base, 5.2), ...M3.lofts.map(([a, b, c, d, y]) => box([a, b, c, d], y))] },
  w154056255: { datum: DATUM.erc, ring: [[85.2, -294.8], [90.2, -294.8], [90.2, -294.2], ...ERC.body.slice(1, 8), [86.2, -259.4], [79.2, -259.4], [79.2, -263.8], [83.2, -263.8], [83.2, -285], [85.2, -285]], volumes: [solid(ERC.body, ERC.roof), box(ERC.stair, ERC.tower), box(ERC.lift, ERC.tower), box(ERC.porch, 4.8, 3.6), box([85.2, -291.6, 90.2, -285], 4.8), box(ERC.loft, 17.4)] },
  w43250641: { datum: DATUM.plant, ring: [[135.2, -277.9], [156.1, -277.9], [156.1, -271.4], [163, -271.4], [163, -270.6], [167.2, -270.6], [167.2, -286.7], [186.2, -286.7], [186.2, -259.5], [163, -259.5], [163, -247], [135.2, -247]], volumes: [
    solid(CSB.low, 7.4), ...[0, 1, 2, 3].map(i => box([138.6 + i * 4.35, -271.3, 142.95 + i * 4.35, -247], 9.6 + i * 2.2)), box(CSB.tower, 19.8), box(CSB.link, 7.4), box(CSB.block, 15), box(CSB.shelter, 4.2, 3.6), solid(arc(...CSB.stack, 3.2, 0, 330, 11), 12), solid(arc(...CSB.stack, 2.2, 0, 330, 11), CSB.stackTop, 12)] },
  w43250642: { datum: DATUM.plant, ring: COM.body, volumes: [solid(COM.body, COM.top), ...COM.canopies.map(b => box(b, COM.top, 3.5)), box(COM.dock, 0.95), box(COM.fin, 3.6), box(COM.loft, 5.2)] },
  w350394201: { datum: DATUM.stores, ring: [...GSC.west.slice(0, 3), [226.8, -214], [226.8, -245.1], [266.3, -245.1], [266.3, -198.1], [249.7, -198.1], [249.7, -199.2], [231.8, -199.2], [231.8, -193.3], [226.8, -193.3], [226.8, -188.4], [211.2, -188.4], ...GSC.west.slice(4)], volumes: [solid(GSC.west, 5), box(GSC.offices, 8.4), solid(GSC.stores, 7.8), box(GSC.lift, 9.6), box(GSC.foot, 3.6), box(GSC.dock, 4.8, 3.6), box(GSC.canopy, 5, 4.3)] },
  w43250643: { datum: DATUM.health, ring: [...diagonal([[3.4, 17.9], [0, 17.6], [0, 0], [24.3, 0], [24.3, 3], [26.9, 3.4], [29.8, 0.3], [39.3, 10.1], [33.6, 16.2], [41.6, 17.5], [41.6, 41.6], [24.3, 41.6], [24.3, 45.5], [22.4, 45.5]]), [36, -303.4], [29.6, -303.2], [29.6, -289.2], [8, -288.4], [7.9, -282.2], [0.2, -282], [0, -277.2], [-9, -277.2], [-3.8, -275.8], [-3.6, -272.2], [-21, -271.8], [-21.4, -287], [-16.2, -287.3], [-16.2, -296.6], [-19, -296.8], [-19.2, -304.8], [-15.6, -304.4], [-14, -307.2], [-10.2, -307.4], [-7.8, -309.8], [-9.8, -312.1], [8, -330.4], [8.6, -327.8], [10.4, -326], [12.6, -326], [16.2, -322.6], [27, -334.2], [30.2, -337]], volumes: [
    solid(diagonal(boxRing(BMH.north)), 11.2), solid(diagonal(boxRing(BMH.east)), 11.2), solid(diagonal(BMH.joint), 11.2), solid(diagonal(BMH.hall), 13), solid(diagonal(BMH.towerSouth), 13.2), solid(BMH.west, 7.4), solid(BMH.south, 3.4), box(BMH.step, 5.4), solid(BMH.southWest, 4.4),
    solid([...BMH.slope[0], ...[...BMH.slope[1]].reverse()], 8.6)] },
  w268467672: { datum: DATUM.health, ring: diagonal([[-4.1, 17.8], [3.5, 17.8], [3.5, 20.8], [-1.3, 20.8], [-1.3, 25.3], [-4.1, 25.3]]), volumes: [solid(diagonal(BMH.towerNorth), 13.2), solid(diagonal(boxRing(BMH.neck)), 10.6)] },
  w142917787: { datum: DATUM.health, ring: LHI.north, volumes: [solid(LHI.north, LHI.roof), solid(LHI.tower, 12.2), box(LHI.cap, 13.8), box(LHI.stair, 12.2), box(LHI.vestibule, LHI.low), box(LHI.bay, 7.8, 3.6), solid(LHI.south, LHI.low), box(LHI.loft, 8.2), box(LHI.bridge, 3.4, 0)] },
  w382726586: { datum: DATUM.expansion, ring: [[-58, -358.2], [-25.2, -358.2], [-25.2, -359.4], [-18.2, -359.4], [-18.2, -320], [-7.4, -309.6], [-14.4, -304], [-19, -304.2], [-19, -299.6], [-37, -299.6], [-37.2, -319.2], [-58, -319.2]], volumes: [box(AHS.main, AHS.top), box(AHS.east, AHS.low), solid(AHS.wing, AHS.low), box(AHS.bridge, 4), box([-59, -359, -30, -358.2], 14.6, 4), box([-59, -358.2, -58, -348], 14.6, 4)] },
};
export const A16_BUILDINGS = new Set(Object.keys(A16_PLANS));
/** Everything solid at the ground, with the free walls at Central Services. */
export const A16_WALLS: Vec2[][] = [...Object.values(A16_PLANS).flatMap(({ volumes }) => volumes.filter(v => v.from < 0).map(v => v.ring)), ...([[185.85, -291.5, 195.5, -291.15], [185.85, -291.5, 186.2, -286.7], [135.2, -288.8, 135.55, -277.9], [147.05, -288.8, 147.4, -279.6], [135.2, -288.8, 147.4, -288.45]] as Box[]).map(boxRing)];

const mapped = (ring: Vec2[]): Vec2[] => {
  const out = ring.map(p => site(...p)), area = out.reduce((sum, [a, b], i) => { const [c, d] = out[(i + 1) % out.length]; return sum + a * d - c * b; }, 0);
  return area < 0 ? out.reverse() : out;
};
export function a16Buildings(world: WorldData): Building[] {
  const known = new Map(world.buildings.map(b => [b.id, b]));
  return [...world.buildings.filter(b => !A16_BUILDINGS.has(b.id)), ...Object.entries(A16_PLANS).map(([id, { ring, volumes, datum, name }]): Building => {
    const old = known.get(id), parts: BuildingPart[] = volumes.map(v => ({ footprint: mapped(v.ring), height: v.to + datum, minHeight: v.from > BURIED ? Math.max(0, v.from + datum) : 0 })), low = Math.min(...volumes.map(v => v.from));
    return { kind: "academic", ...old, id, name: old?.name ?? name ?? null, footprint: mapped(ring), holes: undefined, parts, height: Math.max(...volumes.map(v => v.to)) + datum, minHeight: low > BURIED ? low + datum : undefined } as Building;
  })];
}
/** Heights of the solid parts, measured again from the finished ground. */
export function levelA16(buildings: Building[], terrain: Terrain): void {
  if (terrain.isFlat) return;
  for (const b of buildings) {
    const plan = A16_PLANS[b.id]; if (!plan || !b.parts) continue;
    const base = terrain.buildingStats(b).datumY;
    plan.volumes.forEach((v, i) => { const part = b.parts![i]; part.height = v.to + plan.datum - base; part.minHeight = v.from > BURIED ? Math.max(0.2, v.from + plan.datum - base) : 0; });
    b.height = Math.max(...plan.volumes.map(v => v.to)) + plan.datum - base;
  }
}

/** Brick block between the building site of Mathematics 4 and the Mathematics & Computer Building. */
export const SHAFT: Vec2[] = [[68.6, -160.8], [74.3, -160.6], [74.2, -152.6], [68.5, -152.8]];
