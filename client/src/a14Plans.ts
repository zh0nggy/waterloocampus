import type { Building, BuildingPart, Vec2, WorldData } from "@wc/shared";
import { site } from "./a05Site";
import type { Terrain } from "./terrain";

// The buildings between the Dana Porter Library and the light rail (A14), in
// plot metres [x, z] along the campus grid. Heights are measured from one
// datum for the whole quarter. Only the library has a datum of its own.

/** Paving at the main doors of Physics Walk, and the terrace of the library, above sea level. */
export const A14_DATUM = 2, LIBRARY_DATUM = 2.03;
export type Box = [x0: number, z0: number, x1: number, z1: number];
/** A volume with its outline and the heights of its underside and roof. */
export interface Volume { ring: Vec2[]; from: number; to: number }
export interface Plan { ring: Vec2[]; volumes: Volume[]; datum: number; name?: string }

export const boxRing = ([a, b, c, d]: Box): Vec2[] => [[a, d], [c, d], [c, b], [a, b]];
/** Volumes that stand on the ground start well below it. */
export const BURIED = -5;
export const box = (x0: number, z0: number, x1: number, z1: number, to: number, from = BURIED): Volume => ({ ring: boxRing([x0, z0, x1, z1]), from, to });
export const solid = (ring: Vec2[], to: number, from = BURIED): Volume => ({ ring, from, to });
/** Points on an arc, by its centre, radius and angles in degrees from east towards south. */
export const arc = (x: number, z: number, r: number, from: number, to: number, count: number): Vec2[] =>
  Array.from({ length: count + 1 }, (_, i) => { const t = (from + (to - from) * i / count) * Math.PI / 180; return [x + r * Math.cos(t), z + r * Math.sin(t)]; });

// ---- Engineering 2 ----
export const E2 = {
  bar: [199, 133.5, 316.6, 155.6] as Box, gym: [253.2, 92.5, 273.1, 133.5] as Box, wing: [258.1, 157, 271.4, 226.8] as Box, hall: [260, 155.6, 269.2, 225.3] as Box,
  annex: [[287, 133.5], [287, 109], [287.8, 109], [287.8, 104], [316.6, 104], [316.6, 133.5]] as Vec2[], loft: [250.2, 140.9, 280.2, 149.8] as Box, roof: 9.75, floor: -1.68,
};
/** Glazed bridge from Physics to Engineering 2. */
export const PHYSICS_BRIDGE: Box = [192.5, 143.7, 199, 146.4];
/** Bridge from Engineering 2 to Douglas Wright Engineering. */
export const WRIGHT_BRIDGE: Box = [264.4, 226.8, 268.6, 238];
/** Bridge from EIT to the block north of Engineering 3. */
export const EIT_BRIDGE: Box = [194.2, 10.4, 215.8, 13.5];

// ---- Douglas Wright Engineering ----
export const DWE = {
  bar: [192.4, 235.6, 266, 256] as Box, wing: [266, 249.8, 289.6, 299.2] as Box, tail: [275.6, 299.2, 283.6, 303.4] as Box, loft: [266, 240, 279.3, 250.1] as Box, neck: [264.4, 238, 271.3, 249.8] as Box, /** The neck at ground level, set back at its door. */ foot: [[264.4, 249.8], [264.4, 238], [265.9, 238], [265.9, 240], [268.2, 240], [268.2, 238], [271.3, 238], [271.3, 249.8]] as Vec2[], stem: [271.3, 240, 279.3, 249.8] as Box, clerestory: [274.6, 254.6, 280.6, 295.9] as Box,
  low: [279.3, 243.9, 287.8, 249.8] as Box, lowEast: [287.8, 243.9, 295, 247.3] as Box, shop: [286.5, 229, 299, 247.2] as Box, /** Ground floor under the projecting corner. */ corner: [[290, 247.2], [290, 234.8], [294.1, 234.8], [294.1, 230.9], [295.6, 230.9], [295.6, 228], [299, 228], [299, 247.2]] as Vec2[], stair: [295, 247.2, 299, 258] as Box, /** Two storeys of lecture halls, with a third only at the west end, along the middle corridor and at the east stair. */ hall: [299, 237.2, 341.7, 259.3] as Box, fore: [299, 234.5, 341.2, 237.2] as Box, block: [299, 237.2, 311.4, 260.6] as Box, corridor: [311.4, 247.1, 341.7, 250.5] as Box, landing: [341.2, 234.5, 344.2, 246.8] as Box, end: [341.7, 246.8, 347.9, 265.2] as Box,
  /** The upper floor on the south side stands out over the ground floor, which has a door in a recess. */ front: [294, 259.3, 341.7, 268.3] as Box, frontFoot: [[295, 258], [295, 264.4], [298.9, 264.4], [298.9, 262.9], [302, 262.9], [302, 266.9], [341.7, 266.9], [341.7, 258]] as Vec2[], soffit: 1.75,
  plant: [299, 237.2, 311.5, 260.8] as Box, drum: [297.3, 228, 1.65] as [number, number, number],
};

// ---- Carl A. Pollock Hall ----
export const CPH = {
  north: [[322.1, 158], [322.1, 137.2], [322.1, 111.8], [333, 111.8], [333, 109.4], [336.1, 109.4], [336.1, 115.9], [349, 115.9], [349, 125], [348.1, 125], [348.1, 158]] as Vec2[], neck: [[322.1, 137.2], [318.2, 137.2], [318.2, 142.8], [316.6, 142.8], [316.6, 152.4], [319.4, 152.4], [319.4, 160], [322.1, 160]] as Vec2[],
  core: [327.4, 157.8, 350.5, 215.6] as Box, shoulder: [327.4, 215.6, 335, 216.2] as Box, vestibule: [335, 215.6, 340.6, 217.3] as Box, upper: [327.4, 215.6, 352.2, 229.8] as Box, /** Underside of the top floor over the way through. */ soffit: 9, link3: [341.3, 215.6, 344.2, 229.8] as Box, columns: [[327.5, 217.4, 328.5, 218.4], [327.5, 231.6, 328.5, 232.6], [347.1, 218, 347.5, 218.4]] as Box[], south: [339, 229.8, 350.4, 235.4] as Box, porch: [327.4, 229.8, 339, 233.6] as Box, /** Top floor over the low east side. */ brow: [350.5, 181.3, 352.1, 215.6] as Box, /** Blank corner by the north steps, a bay over the east lawn, and a pier beside the round stair. */ post: [360.6, 163.9, 362.7, 168.2] as Box, bayEast: [360.8, 188.5, 362.1, 193.4] as Box, pier: [325.3, 212.2, 327.4, 216.2] as Box, notch: [322.1, 158, 327.4, 160] as Box, east: [350.5, 165.1, 360.6, 181.1] as Box, side: [350.5, 181.1, 360.8, 215.7] as Box, west: [306.2, 165.4, 327.4, 186.5] as Box, bay: [304.4, 170.6, 306.2, 182.6] as Box,
  corner: [318.9, 160, 327.4, 165.4] as Box, /** An open slot parts it from the pavilion. */ link: [322.8, 193.7, 327.4, 197.1] as Box, pavilion: [[316.1, 200.2], [318.9, 200.2], [318.9, 199], [327.4, 199], [327.4, 205.7], [316.1, 205.7]] as Vec2[],
  /** The round stair: a drum on the ground, and a larger one that stands out over it. */ drum: [[327.4, 210.6], ...arc(324.2, 208.2, 2.35, 90, 270, 12), [327.4, 205.7]] as Vec2[], tower: [[327.4, 212.1], ...arc(324.1, 209.8, 2.3, 90, 270, 12), [327.4, 207.5]] as Vec2[], brim: 5.3, bend: [[350.4, 229.8], [353.4, 230.4], [355.1, 231.4], [356.4, 233], [356.9, 235.4], [350.4, 235.4]] as Vec2[], nose: [[360.8, 207.5], [360.8, 204.4], ...arc(365.1, 205.95, 1.55, -90, 90, 8)] as Vec2[],
  high: 14.45, mid: 9.75, low: 5.85,
};
/** The way under the south end of Pollock Hall. */
export const UNDERPASS: Box = [327.4, 217.3, 352.2, 229.8];

// ---- Engineering 3 ----
export const E3 = {
  lab: [[257.6, -10], [295, -10], [295, -6.2], [299.3, -6.2], [299.3, 8], [257.6, 8]] as Vec2[], middle: [[257.6, 8], [299.4, 8], [299.4, 31.3], [298, 31.3], [298, 35.2], [289.9, 35.2], [289.9, 44], [262, 44], [262, 26.2], [257.6, 26.2]] as Vec2[], lobby: [249.5, 11, 257.6, 18.2] as Box, porch: [299.4, 8, 304, 35.2] as Box, east: [304, 16.6, 308.6, 35.2] as Box, lift: [289.9, 35.2, 304.9, 41.1] as Box, /** Low roof behind the lift. */ back: [289.9, 41, 304.9, 44] as Box,
  shops: [[206.5, 24.4], [241.9, 24.4], [241.9, 19.2], [257.6, 19.2], [262, 26.2], [262, 44], [304.9, 44], [304.9, 62.5], [312.2, 62.5], [312.2, 84.4], [286.5, 84.4], [286.5, 96.2], [272.9, 96.2], [272.9, 92.6], [224.4, 92.6], [224.4, 83.4], [211.1, 83.4], [211.1, 77], [224.3, 77], [224.3, 71.3], [214.9, 71.3], [214.9, 60.4], [206.5, 60.4]] as Vec2[],
  silver: [212, 92.6, 253, 110.4] as Box, stack: [203, 83.4, 212, 110.4] as Box, plant: [212, 83.4, 224.4, 96.2] as Box, monitor: [230.1, 61.6, 257.8, 83.5] as Box, hall: [[286.5, 84.4], [304.3, 84.4], [304.3, 99.8], [286.5, 99.8]] as Vec2[], link: [286.4, 99.8, 289.7, 104] as Box, head: [286.3, 104, 293.4, 107.3] as Box,
  yard: [304.9, 45, 312.2, 62.5] as Box, canopy: [304.9, 45, 316.6, 62.5] as Box, box: [308.5, 73.4, 316.5, 84.3] as Box, annex: [[312.2, 62.8], [321.7, 62.8], [321.7, 81.3], [332, 81.3], [332, 91.6], [310.4, 91.6], [310.4, 84.3], [312.2, 84.3]] as Vec2[], booth: [321.7, 68, 325.7, 81.3] as Box, cooling: [270.3, 5.7, 290.1, 16.2] as Box,
};

// ---- Physics ----
export const PHYSICS = {
  bar: [156.1, 45.7, 177.7, 162.8] as Box, wing: [108.8, 122.8, 152.9, 135.4] as Box, hall: [109.6, 124.4, 152.9, 133.8] as Box, joint: [152.9, 124.3, 156.1, 133.9] as Box, theatre: [128.6, 101, 143.8, 117.2] as Box, lobby: [130, 117.2, 142.1, 124.4] as Box, east: [181, 119, 192.6, 155.7] as Box, link: [177.7, 143.9, 181, 154.6] as Box, base: [177.7, 143.9, 192.6, 155.7] as Box,
  dock: [177.7, 103.4, 191.1, 111.2] as Box, dockEnd: [184.1, 95.3, 192.5, 103.4] as Box, shed: [177.7, 49, 191.3, 67.7] as Box, shedEnd: [177.7, 67.7, 183.7, 82.4] as Box, loft: [162.1, 107.3, 170.5, 137.3] as Box, tank: [163.7, 64.6, 168.5, 73] as Box, roof: 11.38,
};

/** The lecture theatre has rounded corners. */
export const THEATRE: Vec2[] = (([a, b, c, d]: Box, r: number) => [...arc(c - r, d - r, r, 0, 90, 4), ...arc(a + r, d - r, r, 90, 180, 4), ...arc(a + r, b + r, r, 180, 270, 4), ...arc(c - r, b + r, r, 270, 360, 4)])(PHYSICS.theatre, 2.4);

// ---- EIT ----
export const EIT = {
  // The ground floor stands back under the upper storeys, with a glazed porch
  north: [142.6, -14.4, 194.1, 10] as Box, low: [142.6, -14.4, 164.7, 10] as Box, recess: [164.7, -11.7, 194.1, 10] as Box, porch: [169.6, -14.6, 173.1, -11.7] as Box, soffit: 5, east: [174.2, 10, 194.1, 42] as Box, crown: [[142.6, -14.4], [194.1, -14.4], [194.1, 42], [174.2, 42], [174.2, 10], [142.6, 10]] as Vec2[], step: [169.7, 10, 174.2, 39] as Box, middle: [158.8, 10, 169.7, 39] as Box, south: [152, 39, 194.1, 45.6] as Box, rail: [194.1, 13.4, 197.5, 45.9] as Box,
  court: [142.6, 22, 158.8, 39] as Box, shelf: [142.6, 10, 158.8, 22] as Box, garden: [123.4, 21.3, 133.2, 41.2] as Box, terrace: [133.2, 15.4, 139.2, 39] as Box, pale: [128.9, 39, 152, 56.3] as Box, side: [123.3, 37.8, 129.3, 41.5] as Box,
};

// ---- J. R. Coutts lecture hall ----
export const RCH = {
  west: [172.4, 183.9, 179.8, 196.3] as Box, stairs: [[174.9, 178.6, 179.8, 183.9], [174.9, 196.3, 179.8, 201.7]] as Box[], main: [179.7, 171.1, 210.4, 208.9] as Box, raised: [191.4, 181.8, 216.3, 198.3] as Box, bay: [172.4, 190.1, 3.1] as [number, number, number],
  drum: { centre: [213.4, 190.1] as Vec2, radius: 20.2, from: -65, to: 65 }, stage: { x0: 206.8, x1: 216.2, z: 190.1, r: 5.25 }, panels: [[210.4, 171.8, 221, 173], [210.4, 207.2, 221, 208.4]] as Box[], porches: [[191.2, 168.3, 196.6, 171.1], [191.2, 208.9, 196.6, 211.8]] as Box[],
};
const drum = RCH.drum, sector = arc(...drum.centre, drum.radius, drum.from, drum.to, 26);
/** Below its upper floor the east end stands back between a brick drum and a slanting wall on both sides. */
export const RCH_FOOT: Vec2[] = [[210.4, 198.1], [210.4, 181.9], [216.3, 181.9], [221, 171.9], ...sector, [221, 208.3], [216.3, 198.1]];
export const RCH_DRUMS: Vec2[][] = [175.97, 203.97].map(z => arc(211.25, z, 3.57, 0, 360, 20).slice(0, -1)), RCH_SOFFIT = 1;
/** The curved east end of the lecture hall, closed along the middle of the building. */
export const RCH_DRUM: Vec2[] = [[210.4, 208.3], [210.4, 171.9], ...sector];
/** Its upper band. The two shoulders beside the stage are a storey lower. */
export const RCH_CROWN: Vec2[] = [[221, 208.3], [216.3, 200], [216.3, 180.2], [221, 171.9], ...sector];
export const RCH_STAGE: Vec2[] = [[RCH.stage.x1, RCH.stage.z + RCH.stage.r], ...arc(RCH.stage.x0 + 1, RCH.stage.z, RCH.stage.r, 90, 270, 14), [RCH.stage.x1, RCH.stage.z - RCH.stage.r]];

// ---- Dana Porter Library ----
export const LIBRARY = { base: [36.3, 163.9, 88.3, 215.7] as Box, wall: [41.2, 168.8, 83.4, 210.8] as Box, floor3: [37.3, 164.7, 87.3, 214.9] as Box, neck: [49.4, 176.9, 75.2, 202.7] as Box, tower: [45.7, 173.2, 78.9, 206.4] as Box, terrace: 1.17 };

// ---- Graduate House ----
/** The house is turned by nine degrees. Its own frame has its origin at the north-west corner of the deck wing. */
export const HOUSE_TURN = -9 * Math.PI / 180;
export const HOUSE_AT: Vec2 = [150.8, 226.6];
export const house = (u: number, v: number): Vec2 => { const c = Math.cos(HOUSE_TURN), s = Math.sin(HOUSE_TURN); return [HOUSE_AT[0] + u * c - v * s, HOUSE_AT[1] + u * s + v * c]; };
export const HOUSE = { deck: [0, 0, 5.9, 10.2] as Box, porch: [2, 10.2, 5.8, 20.2] as Box, north: [5.8, 4.6, 10.4, 10.6] as Box, main: [5.8, 10.6, 13.9, 20.3] as Box, floor: 4 };
const houseBox = (b: Box, to: number): Volume => solid(boxRing(b).map(p => house(...p)), to);

const cut = (b: Box): Vec2[] => boxRing(b);
export const A14_PLANS: Record<string, Plan> = {
  w43250604: { datum: A14_DATUM, ring: [[199, 133.5], [253.2, 133.5], [253.2, 92.5], [273.1, 92.5], [273.1, 133.5], [287, 133.5], [287, 109], [286.3, 107.3], [286.3, 104], [316.6, 104], [316.6, 155.6], [271.4, 155.6], [271.4, 226.8], [258.1, 226.8], [258.1, 155.6], [199, 155.6]], volumes: [
    box(...E2.bar, E2.roof), box(...E2.gym, 5.95), solid(E2.annex, 3), box(286.3, 104, 293.4, 107.3, 8.55), box(...E2.hall, 2), box(...E2.wing, E2.roof, 2), box(...E2.loft, 12.9, 9.7)] },
  w182920244: { datum: A14_DATUM, name: "Physics–Engineering 2 bridge", ring: cut(PHYSICS_BRIDGE), volumes: [box(...PHYSICS_BRIDGE, 11.7, 5.5)] },
  w1028284848: { datum: A14_DATUM, name: "Engineering 2–Douglas Wright bridge", ring: cut(WRIGHT_BRIDGE), volumes: [box(...WRIGHT_BRIDGE, 9.25, 1.95)] },
  w1028424096: { datum: A14_DATUM, name: "EIT–Engineering 3 bridge", ring: cut(EIT_BRIDGE), volumes: [box(...EIT_BRIDGE, 9.2, 4.2)] },
  w147379102: { datum: A14_DATUM, ring: [[192.4, 235.6], [264.4, 235.6], [264.4, 238], [271.3, 238], [271.3, 240], [279.3, 240], [279.3, 243.9], [286.5, 243.9], [286.5, 229], [299, 229], [299, 234.5], [344.2, 234.5], [344.2, 246.8], [347.9, 246.8], [347.9, 265], [341.7, 268.2], [294.4, 268.2], [294.4, 249.8], [289.6, 249.8], [289.6, 299.2], [283.6, 303.4], [275.6, 303.4], [275.6, 299.2], [266, 299.2], [266, 256], [192.4, 256]], volumes: [
    box(...DWE.bar, 9.25), box(...DWE.neck, 9.25, 1), solid(DWE.foot, 1), box(...DWE.stem, 9.25), box(...DWE.wing, 9.25), box(...DWE.tail, 9.25), box(...DWE.loft, 12.9), box(...DWE.clerestory, 11.2), box(...DWE.low, 5.75), box(...DWE.lowEast, 5.75), box(...DWE.shop, 5.75, 2), solid(DWE.corner, 2), box(...DWE.stair, 9.25), box(...DWE.hall, 5.75), box(...DWE.fore, 5.75), box(...DWE.block, 9.25), box(...DWE.corridor, 9.25), box(...DWE.landing, 9.25), solid(DWE.frontFoot, DWE.soffit), box(...DWE.front, 5.75, DWE.soffit), box(...DWE.end, 9.25), box(...DWE.plant, 11.5)] },
  w43250635: { datum: A14_DATUM, ring: [[322.1, 111.8], [336.1, 109.4], [349, 115.9], [348.1, 157.8], [350.5, 165.1], [360.6, 165.1], [360.8, 215.7], [352.2, 217], [352.2, 229.8], [356.9, 235.4], [327.4, 235.4], [327.4, 212.1], [324.1, 212.1], [321.8, 209.8], [321.8, 208.2], [323.2, 206], [323.2, 205.7], [316.1, 205.7], [316.1, 200.2], [318.9, 200.2], [318.9, 199], [327.4, 199], [327.4, 197.1], [322.8, 197.1], [322.8, 193.7], [327.4, 193.7], [327.4, 186.5], [306.2, 186.5], [304.4, 182.6], [304.4, 170.6], [306.2, 165.4], [318.9, 165.4], [316.6, 152.4], [316.6, 142.8], [322.1, 137.2]], volumes: [
    solid(CPH.north, CPH.mid), solid(CPH.neck, CPH.mid), box(...CPH.core, CPH.high), box(...CPH.shoulder, CPH.soffit), box(...CPH.vestibule, CPH.soffit), box(...CPH.link3, CPH.soffit, 5.3), ...CPH.columns.map(c => box(...c, CPH.soffit)), box(...CPH.upper, CPH.high, CPH.soffit), box(...CPH.south, CPH.high), box(...CPH.porch, CPH.high, CPH.soffit), solid(CPH.bend, CPH.high), box(...CPH.east, CPH.high), box(...CPH.side, CPH.low), solid(CPH.nose, CPH.low), box(...CPH.west, 10.4), box(...CPH.bay, 10.4), box(...CPH.corner, CPH.high), box(...CPH.link, CPH.high), solid(CPH.pavilion, CPH.high), solid(CPH.drum, 5.6), solid(CPH.tower, CPH.high, CPH.brim),
    box(...CPH.brow, CPH.high, CPH.soffit), box(...CPH.post, CPH.low), box(...CPH.bayEast, CPH.low, 1.6), box(...CPH.pier, CPH.low), box(...CPH.notch, CPH.mid)] },
  w43250605: { datum: A14_DATUM, ring: [[257.6, -10], [299.3, -10], [299.4, 8], [304, 8], [308.6, 16.6], [308.6, 35.2], [304.9, 35.2], [304.9, 45], [312.2, 45], [312.2, 62.8], [321.7, 62.8], [325.7, 68], [325.7, 81.3], [332, 81.3], [332, 91.6], [310.4, 91.6], [304.3, 84.4], [304.3, 99.8], [286.5, 99.8], [286.5, 96.2], [272.9, 96.2], [272.9, 92.6], [253, 92.6], [253, 110.4], [203, 110.4], [203, 83.4], [211.1, 83.4], [211.1, 77], [224.3, 77], [224.3, 71.3], [214.9, 71.3], [214.9, 60.4], [206.5, 60.4], [206.5, 24.4], [241.9, 24.4], [241.9, 19.2], [249.5, 19.2], [249.5, 11], [257.6, 11]], volumes: [
    solid(E3.lab, 14), solid(E3.middle, 9.9), box(...E3.lobby, 9.9), box(...E3.porch, 4.25), box(...E3.east, 4.25), box(...E3.lift, 15.3), box(...E3.back, 6.25), solid(E3.shops, 6.25), box(...E3.silver, 7.5), box(...E3.stack, 10.9), box(...E3.plant, 13.05), box(...E3.monitor, 9.75), solid(E3.hall, 8.55), box(...E3.link, 8.55, 0.9), box(...E3.yard, 5.2), box(...E3.canopy, 9.4, 5.2), box(...E3.box, 11.95), solid(E3.annex, 7.35), box(...E3.booth, 4.8)] },
  w43250631: { datum: A14_DATUM, ring: [[156.1, 45.7], [177.7, 45.7], [177.7, 49], [191.3, 49], [191.3, 67.7], [183.7, 67.7], [183.7, 82.4], [177.7, 82.4], [177.7, 103.4], [184.1, 103.4], [184.1, 95.3], [192.5, 95.3], [192.5, 103.4], [191.1, 111.2], [177.7, 111.2], [177.7, 119], [192.6, 119], [192.6, 155.7], [177.7, 155.7], [177.7, 162.8], [156.1, 162.8], [156.1, 133.9], [152.9, 135.4], [108.8, 135.4], [108.8, 122.8], [130, 122.8], [130, 117.2], [128.6, 117.2], [128.6, 101], [143.8, 101], [143.8, 117.2], [142.1, 117.2], [142.1, 122.8], [152.9, 122.8], [156.1, 124.3]], volumes: [
    box(...PHYSICS.bar, PHYSICS.roof), box(...PHYSICS.hall, 3.3), box(...PHYSICS.wing, PHYSICS.roof, 3), box(...PHYSICS.joint, PHYSICS.roof), solid(THEATRE, 4.4), box(...PHYSICS.lobby, 3.3), box(...PHYSICS.east, PHYSICS.roof), box(...PHYSICS.link, PHYSICS.roof), box(177.7, 121.6, 181, 143.9, 0.2), box(...PHYSICS.dock, 4.1), box(...PHYSICS.dockEnd, 4.1), box(...PHYSICS.shed, 6.2), box(...PHYSICS.shedEnd, 3.2), box(...PHYSICS.loft, 14.35)] },
  w188703119: { datum: A14_DATUM, ring: [[142.6, -14.4], [164.7, -14.4], [164.7, -11.7], [169.6, -11.7], [169.6, -14.6], [173.1, -14.6], [173.1, -11.7], [194.1, -11.7], [194.1, 13.4], [197.5, 13.4], [197.5, 45.9], [152, 45.6], [152, 56.3], [128.9, 56.3], [128.9, 41.5], [123.4, 41.5], [123.4, 21.3], [133.2, 21.3], [133.2, 15.4], [142.6, 15.4]], volumes: [
    box(...EIT.north, 23, EIT.soffit), box(...EIT.low, 23), box(...EIT.recess, 23), box(...EIT.porch, 1.3), box(...EIT.east, 23), box(...EIT.step, 17.6), box(...EIT.middle, 15.3), box(...EIT.south, 15.3), box(...EIT.rail, 15.1, 5.1), box(...EIT.court, 5.4), box(...EIT.shelf, 9.3), box(...EIT.garden, 1.5), box(...EIT.terrace, 1.5), box(129, 39, 136.6, 56.3, 15.3), box(142.8, 39, 152, 43.3, 15.3), box(142.8, 43.3, 152, 56.3, 15.3, 5.2), box(144.6, 48.2, 147.9, 51, 5.2), box(136.6, 39, 142.8, 56.3, 15.3, 5.2), box(...EIT.side, 11.85, 1.3)] },
  w43250607: { datum: A14_DATUM, ring: [[172.4, 183.9], [174.9, 178.6], [179.7, 171.1], [191.2, 171.1], [191.2, 168.3], [196.6, 168.3], [196.6, 171.1], [210.4, 171.1], ...sector, [210.4, 208.9], [196.6, 208.9], [196.6, 211.8], [191.2, 211.8], [191.2, 208.9], [179.7, 208.9], [174.9, 201.7], [172.4, 196.3], [169.3, 190.1]], volumes: [
    box(...RCH.main, 5.95), box(...RCH.west, 5.95), ...RCH.stairs.map(s => box(...s, 4.2)), solid(arc(...RCH.bay, 90, 270, 12), 5.95), box(...RCH.raised, 6.7), solid(RCH_FOOT, RCH_SOFFIT), ...RCH_DRUMS.map(d => solid(d, RCH_SOFFIT)), solid(RCH_DRUM, 5.95, RCH_SOFFIT), solid(RCH_CROWN, 7.95, RCH_SOFFIT), solid(RCH_STAGE, 12.5), ...RCH.porches.map(p => box(...p, 5.25))] },
  w43250626: { datum: LIBRARY_DATUM, ring: cut(LIBRARY.base), volumes: [box(...LIBRARY.base, LIBRARY.terrace), box(...LIBRARY.wall, 5.3), box(...LIBRARY.floor3, 9.6, 5), box(...LIBRARY.neck, 12.8), box(...LIBRARY.tower, 34.8, 12.7), box(52.6, 177.6, 71.9, 200, 38.6, 34.5)] },
  w145890265: { datum: A14_DATUM, ring: ([[0, 0], [5.9, 0], [5.9, 4.6], [10.4, 4.6], [10.4, 10.6], [13.9, 10.6], [13.9, 20.3], [2, 20.3], [2, 10.2], [0, 10.2]] as Vec2[]).map(p => house(...p)), volumes: [houseBox(HOUSE.deck, 7.3), houseBox(HOUSE.porch, 7.05), houseBox(HOUSE.north, 10), houseBox(HOUSE.main, 10)] },
};
/** The bridge from Pollock Hall over University Avenue starts at the wall, without a volume of its own. */
const MERGED = new Set(["w1028284842"]);
export const A14_BUILDINGS = new Set(Object.keys(A14_PLANS));
/** Buildings whose first volume is the overpass from the light rail, drawn with Engineering 5. */
const KEEPS_FIRST = "w43250605";

const mapped = (ring: Vec2[]): Vec2[] => {
  const out = ring.map(p => site(...p));
  let area = 0;
  out.forEach(([a, b], i) => { const [c, d] = out[(i + 1) % out.length]; area += a * d - c * b; });
  return area < 0 ? out.reverse() : out;
};

export const a14Buildings = (world: WorldData): Building[] => planned(world, A14_PLANS, MERGED);
/** Puts drawn buildings in the place of the mapped ones, and takes away those that a drawn building covers. */
export function planned(world: WorldData, plans: Record<string, Plan>, merged: Set<string>): Building[] {
  const known = new Map(world.buildings.map(b => [b.id, b]));
  const drawn = Object.entries(plans).map(([id, { ring, volumes, datum, name }]): Building => {
    const old = known.get(id), parts: BuildingPart[] = volumes.map(v => ({ footprint: mapped(v.ring), height: v.to + datum, minHeight: v.from > BURIED ? Math.max(0, v.from + datum) : 0 }));
    if (id === KEEPS_FIRST && old?.parts?.[0]) parts.unshift(old.parts[0]);
    const low = Math.min(...volumes.map(v => v.from));
    return { kind: "academic", ...old, id, name: old?.name ?? name ?? null, footprint: mapped(ring), holes: undefined, parts, height: Math.max(...volumes.map(v => v.to)) + datum, minHeight: low > BURIED ? low + datum : undefined } as Building;
  });
  return [...world.buildings.filter(b => !plans[b.id] && !merged.has(b.id)), ...drawn];
}

/** Walls here have fixed heights above sea level, so their solid parts are measured again from the finished ground. */
export function levelA14(buildings: Building[], terrain: Terrain, plans = A14_PLANS): void {
  if (terrain.isFlat) return;
  for (const b of buildings) {
    const plan = plans[b.id];
    if (!plan || !b.parts) continue;
    const base = terrain.buildingStats(b).datumY, first = b.parts.length - plan.volumes.length;
    plan.volumes.forEach((v, i) => {
      const part = b.parts![first + i];
      part.height = v.to + plan.datum - base;
      part.minHeight = v.from > BURIED ? Math.max(0.2, v.from + plan.datum - base) : 0;
    });
    b.height = Math.max(...plan.volumes.map(v => v.to)) + plan.datum - base;
    if (b.minHeight) b.minHeight = Math.min(...plan.volumes.map(v => v.from)) + plan.datum - base;
  }
}
