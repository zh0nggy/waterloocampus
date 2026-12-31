import type { Vec2, WorldData } from "@wc/shared";
import { site, toSite } from "../a05Site";
import { plantsA20 } from "../a20Site";
import { A23_WALLS, DECK_RING, ringAt } from "../a23Plans";
import { A23_BEDS, ISLAND_BED, ROCK_BEDS, YARD_BED, ACC_MEDIANS, DOORS, doorPoint, inA23, onCourt, onLot, onSoil, OT_ISLANDS, RACKS, SOLAR_MEDIANS } from "../a23Site";
import type { Obstacle } from "../collision";
import { MASK_ALL_PATHS, pointInRing as inside, type PavementIndex } from "../pavement";
import type { Terrain } from "../terrain";
import { addLeafyShrub } from "./a05Buildings";
import { color } from "./a05Shell";
import { ARROWS, BENCHES, BOXES, HATCHES, LAMPS, MONUMENT, PARASOLS, PLANT_YARD, SIGN_WALL, TABLES, TANKS } from "./a23Grounds";
import { feet, ROOFS } from "./a23Solar";
import type { EastBuckets, SurveyedTree, TreeKind } from "./eastShared";
import { chance, drawMeadowPlant, MEADOW_FROM, MEADOW_STEP, waves } from "./meadowKit";

// Green spaces of the Research and Technology Park (A23). The lawns are mown. Tall grass and shrubs grow on the bank of the
// pond, in the ditch along the trail, in the hedges between the lots and in the medians, inside outlines traced from the
// satellite picture (2026).

/** Plants of the last build: place, radius and height in plot metres. The checks read this. */
export const MEADOW_PLANTS: [x: number, z: number, r: number, h: number][] = [];
const LEAVES = [0x4c6b34, 0x5b7a37, 0x6d8140, 0x425f35, 0x74893f].map(color), WARM = [0x8a5a34, 0x9c7436, 0x7c4a3a].map(color);

/** Trees whose crowns the satellite picture shows: place, kind and height. */
type Spot = [x: number, z: number, kind: "b" | "p" | "s", h: number];
export const TREES: Spot[] = [
  // Lawn between the pond trail and the drive to OpenText 1
  [-415, -837, "b", 13.5], [-404, -839, "b", 13.5], [-405.5, -827, "b", 12], [-393, -829, "b", 13], [-383, -825, "b", 12.5], [-384, -816, "b", 12.5], [-385, -806, "b", 12], [-376, -803.5, "b", 12], [-361, -841, "b", 5.5], [-352.6, -827.6, "b", 6.5], [-352.2, -819.5, "s", 5], [-352, -812.6, "s", 4.5], [-351, -850.5, "b", 7], [-354.4, -872, "b", 9], [-360.6, -878.5, "s", 9], [-363.4, -855, "s", 3.4], [-397, -946, "b", 6],
  [-303.2, -937.4, "b", 4],
  // Lawns along the Laurel Trail
  [-335, -1026, "b", 9], [-330.6, -1034, "b", 7.5], [-313, -1034, "b", 10], [-314, -1043, "b", 9], [-309, -1026, "b", 6], [-314, -1020.6, "s", 7], [-319.4, -1011, "s", 6.5], [-304.6, -1003.4, "s", 6], [-283, -1014, "b", 10.5], [-275.6, -1009.4, "s", 9], [-271.4, -1018, "s", 7], [-242, -1028, "b", 8.5], [-212, -1022.6, "b", 7], [-206.4, -1023, "b", 6], [-218, -1037, "s", 7.5], [-304.6, -1060.5, "b", 8], [-300.4, -1072, "s", 10], [-293.6, -1070.6, "s", 12], [-286.4, -1074, "s", 9.5], [-276.6, -1069.6, "b", 10], [-286.4, -1091, "b", 10], [-242.4, -1066.6, "b", 5], [-232, -1045.4, "b", 6], [-236.6, -1037, "b", 6],
  // Islands in the lots of OpenText, and the bed at the west wall of the deck
  [-263, -978, "b", 8], [-246, -982.4, "b", 9], [-233.4, -986.4, "b", 8], [-198.4, -986, "b", 8], [-267.8, -833.2, "b", 7], [-267.8, -816, "b", 7], [-232.4, -837.4, "b", 6], [-232.4, -819.6, "b", 6], [-198, -819.6, "b", 6.5], [-198, -849.4, "b", 5.5], [-267.8, -850, "b", 6.5], [-232.2, -850, "b", 6], [-267.7, -878, "b", 7], [-267.7, -863, "b", 7.5], [-267.7, -888.6, "p", 5],
  // Round OpenText 2
  [-335.4, -851.5, "s", 5.5], [-334.4, -843.4, "s", 6], [-333.2, -835.4, "s", 6], [-339.4, -816.4, "p", 5.5], [-282.6, -839, "b", 5], [-283.4, -829, "b", 5],
  // Spruces and other trees between the south lots and Frank Tompa Drive
  [-331, -798, "p", 8.5], [-324, -795.8, "s", 9], [-319, -798, "b", 8.5], [-313.6, -795.8, "s", 8], [-298, -798, "b", 5], [-296, -794.4, "s", 7], [-291, -794, "s", 10], [-285.4, -794, "s", 9.5], [-272, -793.8, "s", 9.5], [-266.6, -794, "s", 7], [-262, -793.8, "s", 9], [-254.6, -794.4, "s", 6.5], [-249.8, -797.4, "b", 8], [-241.6, -797.4, "b", 8], [-235.6, -795, "s", 7], [-231.4, -795, "s", 6], [-227.8, -794, "s", 8], [-223.8, -794, "s", 8], [-219.8, -794, "s", 9], [-215.8, -794.4, "s", 9], [-212, -797.4, "b", 7], [-205, -797, "b", 7.5],
  // Street trees in the south verge
  ...([[-319.5], [-309], [-300], [-265.5], [-255.5], [-240.5, 4.5], [-230.5], [-218.5], [-208], [-184], [-173.5, 4.5], [-164, 5], [-138.5], [-129], [-94.5], [-84], [-74], [-61, 4.5], [-48.5], [-38.5]] as [number, number?][]).map(([x, h = 6]): Spot => [x, x < -193 ? -775.9 : x < -103 ? -774.8 : -773.9, "b", h]),
  // Between the lots of OpenText and the Accelerator Centre
  ...([[-990, "s", 5], [-982, "p", 6.5], [-973, "p", 5.5], [-964, "b", 5], [-956, "p", 7], [-947, "b", 6.5], [-939, "p", 7.5], [-930, "b", 6], [-922.6, "p", 8], [-915, "p", 7], [-899, "p", 7], [-888, "p", 7], [-877.6, "p", 6.5], [-868, "b", 6.5], [-860, "p", 7], [-852, "b", 6.5], [-843, "p", 7], [-833, "p", 7], [-824, "b", 6], [-813.4, "p", 8], [-805.6, "p", 8]] as [number, Spot[2], number][]).map(([z, k, h]): Spot => [-180.8, z, k, h]), [-185, -799.6, "b", 6], [-180.6, -796.6, "b", 6],
  // Round the Accelerator Centre
  [-166, -799, "p", 7], [-160, -800, "p", 7.5], [-155, -800.4, "p", 7], [-138, -798.6, "b", 5.5], [-108, -831.4, "b", 4], [-19.6, -892.4, "b", 5], [-19.6, -872.8, "b", 4.5], [-5.6, -895, "p", 8], [-6.4, -889, "p", 7], [-6.8, -879, "p", 9], [-5.6, -839.4, "b", 5.5], [-7.4, -801.6, "b", 6.5], [-5, -797.6, "s", 4],
  [-125.4, -911.4, "s", 7], [-113, -911, "p", 6.5], [-42, -911, "b", 6],
  // Along Hagey Boulevard at the north edge of the map
  [-4.8, -947.4, "s", 5.5], [-6.8, -944.8, "s", 6], [-5.4, -940.8, "s", 5.5], [-4.2, -933, "s", 5], [-5.6, -930, "s", 5.5], [-5.4, -926.6, "s", 5], [-1.6, -936, "b", 6], [-1, -921, "b", 4.5],
  // Roundabout, and the wood and the lawn south of Frank Tompa Drive
  [14.8, -778.9, "s", 11.5], [17.7, -778.7, "s", 10], [16.6, -784.6, "b", 4.5], [-166, -762.6, "s", 9], [-166.6, -750.6, "s", 11], [-131, -752, "s", 11], [-120, -755, "b", 12], [-109, -757, "b", 11], [-98.3, -758.6, "b", 12.5], [-95, -741, "b", 9], [-128.4, -722.5, "b", 11], [-116.3, -731.1, "b", 12], [-105.6, -705.5, "b", 12], [-95.7, -709.5, "b", 11], [-108.7, -717.1, "b", 13], [-98.8, -721.2, "b", 12], [-115.4, -708.2, "b", 12], [-125.3, -704.1, "b", 10],
];
const KINDS: Record<Spot[2], TreeKind> = { b: "broad", p: "pine", s: "spruce" };
/** The trees in this area. The west lawn beyond the border belongs to A20. */
export const surveyedTrees = (): SurveyedTree[] => TREES.map(([x, z, k, h]) => { const [e, n] = site(x, z); return { e, n, kind: KINDS[k], h, note: "satellite" }; }).filter(({ e, n }) => !plantsA20(e, n) && n < 899);

type Ground = { ring: Vec2[]; /** Share of shrubs among the tall grass. */ shrubs: number; tall: number; step?: number };
/** Where everything grows as it likes, in plot metres. The mown lawn starts at the outline. */
export const WILD: Record<string, Ground> = {
  // Bank of the pond, up to the mown strip beside the Laurel Trail
  bank: { ring: [[-399, -964], [-390, -970.5], [-380, -979.5], [-371, -988.5], [-363.5, -998], [-358.5, -1012], [-357.5, -1024], [-357, -1052], [-350, -1090], [-340, -1099], [-314, -1097], [-309, -1088], [-313, -1074], [-323, -1059], [-331, -1047], [-335, -1036], [-335.5, -1000], [-338, -992], [-346, -986], [-353, -981.8], [-365, -977.4], [-378, -972.8], [-388, -966.4], [-396, -961.8]], shrubs: 0.4, tall: 1.7 },
  // The ditch between the trail and the north kerb
  ditch: { ring: [[-347, -969.8], [-338, -972], [-324.3, -976.4], [-311.4, -980.4], [-300, -985.6], [-290, -987.9], [-280, -990.4], [-272.9, -991.4], [-267.9, -993.6], [-262.9, -997.1], [-246.4, -1001.8], [-232, -1007.4], [-221, -1011.2], [-210, -1015.4], [-196, -1020.2], [-191, -1021], [-183, -1022.6], [-178.6, -1022.4], [-173, -1028.4], [-173.4, -1030.4], [-182, -1031], [-188, -1028.4], [-196, -1023.6], [-206, -1020.4], [-220, -1015.4], [-231, -1012.4],
    [-240, -1009.3], [-249.3, -1006.4], [-264.3, -1001.4], [-280, -996], [-290, -991.8], [-300, -989.3], [-310, -986], [-319.3, -983.6], [-328.6, -981.4], [-338.6, -978.6], [-349.3, -977.5]], shrubs: 0.12, tall: 1.6 },
  // Hedge between the solar roofs and the lot of the Accelerator Centre
  hedge: { ring: [[-168.6, -913.9], [-52.8, -913.7], [-52.8, -908], [-168, -908.4]], shrubs: 0.5, tall: 1.6 }, hedgeEast: { ring: [[-49.4, -919.6], [-41, -913.6], [0.4, -912.6], [0.4, -907.6], [-49.4, -907.8]], shrubs: 0.5, tall: 1.6 },
  strip: { ring: [[-184, -1006], [-176.4, -1006], [-176.4, -922], [-184, -922]], shrubs: 0.12, tall: 0.9, step: 1.9 },
  // Under the trees south of Frank Tompa Drive
  wood: { ring: [[-127, -760], [-116, -763], [-91, -760.4], [-88.8, -750], [-88.6, -694], [-104, -697], [-118, -700], [-119, -730], [-104, -738], [-100, -748], [-126, -752]], shrubs: 0.45, tall: 1.4 },
};
/** Beds of low ornamental grass between two rows of cars. */
const MEDIANS = [...SOLAR_MEDIANS, ...ACC_MEDIANS];
/** Beds with low shrubs round the buildings and on the islands. */
export const SHRUB_BEDS: Vec2[][] = [
  ...OT_ISLANDS.slice(1), [[-282, -815.4], [-276.6, -815.6], [-276.4, -817.4], [-280.6, -817.4]], [[-341.6, -815], [-330.6, -815], [-330.6, -822], [-337.4, -822], [-342, -821.4]],
  // South and east of OpenText 2
  [[-327, -820.8 - 0.6], [-310.6, -821.2], [-310.4, -823.4], [-322, -825.4], [-331, -826]], [[-307.4, -821.2], [-283.4, -821.2], [-284, -824], [-290, -825.4], [-307.4, -823.4]], [[-287.6, -826], [-283, -826], [-282.8, -842], [-285.6, -842]], [[-285.4, -872], [-281.8, -872], [-282, -884], [-285, -884.6]],
  // West of OpenText 1
  [[-399.6, -918], [-396.4, -917.4], [-397.6, -907.6], [-391.8, -899.6], [-384.6, -891.4], [-386.6, -890.2], [-394, -898], [-400, -906]], [[-368.4, -882.6], [-353, -882.6], [-352.4, -889], [-366, -888.4]],
  // East and south of the fenced yard behind it
  YARD_BED, [[-316, -920.1], [-311.6, -922.3], [-311.6, -919.2], [-316, -919.2]],
  ...ROCK_BEDS,
];

const away = (x: number, z: number, [a, b]: Vec2, [c, d]: Vec2): number => { const u = c - a, v = d - b, t = Math.max(0, Math.min(1, ((x - a) * u + (z - b) * v) / (u * u + v * v || 1))); return Math.hypot(a + t * u - x, b + t * v - z); };
const edge = (x: number, z: number, ring: Vec2[]): number => ring.reduce((d, p, i) => Math.min(d, away(x, z, p, ring[(i + 1) % ring.length])), 99);
/** Whether tall grass covers the ground there. */
export const isWild = (x: number, z: number): boolean => Object.values(WILD).some(({ ring }) => inside(x, z, ring));

export function buildA23Planting(b: EastBuckets, world: WorldData, pavement: PavementIndex, terrain: Terrain, trunks: Vec2[]): Obstacle[] {
  MEADOW_PLANTS.length = 0;
  const walls = [...A23_WALLS, ringAt("deck", DECK_RING)], stems = trunks.map(p => toSite(...p)), waters = (world.water ?? []).map(w => w.footprint.map(p => toSite(...p))).filter(r => r.some(([x, z]) => x > -470 && x < 40 && z > -1130 && z < -650));
  const wall = (x: number, z: number, room: number) => walls.every(r => !inside(x, z, r) && edge(x, z, r) >= room);
  const paved = (x: number, z: number, room: number) => pavement.inPathMask(...site(x, z), MASK_ALL_PATHS, room) || onCourt(x, z) || onLot(x, z) || Array.from({ length: 8 }, (_, k): Vec2 => [x + room * Math.cos(k * Math.PI / 4), z + room * Math.sin(k * Math.PI / 4)]).some(q => onCourt(...q) || onLot(...q) || pavement.inParking(...site(...q)));
  const doors = DOORS.map(d => ({ p: doorPoint(d), q: doorPoint(d, 3.4), half: d.width / 2 + 0.6 }));
  const spots: [number, number, number][] = [...LAMPS.map(([x, z]): [number, number, number] => [x, z, 0.5]), ...[...BENCHES, ...TABLES].map(([x, z]): [number, number, number] => [x, z, 1.4]), ...RACKS.map(([[x, z]]): [number, number, number] => [x, z, 3]), ...PARASOLS.map(([x, z]): [number, number, number] => [x, z, 1.4]), ...TANKS.map(([x, z]): [number, number, number] => [x, z, 0.9]), ...ARROWS.map(([[x, z]]): [number, number, number] => [x, z, 1]), ...[...BOXES, ...HATCHES].map(([x, z, w, d]): [number, number, number] => [x, z, Math.hypot(w, d) + 0.4]), [...MONUMENT, 3], ...ROOFS.flatMap(r => feet(r).map((x): [number, number, number] => [x, r.median, 0.5]))];
  const kept = (x: number, z: number, r: number) => inside(x, z, PLANT_YARD) || edge(x, z, PLANT_YARD) < r + 0.2 || spots.some(([u, v, w]) => Math.hypot(u - x, v - z) < w + r) || doors.some(({ p, q, half }) => away(x, z, p, q) < half + r) || x > SIGN_WALL[0][0] - r && x < SIGN_WALL[2][0] + r && Math.abs(z - SIGN_WALL[0][1]) < 0.6 + r;
  const grid = new Map<string, [number, number, number][]>(), key = (x: number, z: number) => `${Math.floor(x / 3)},${Math.floor(z / 3)}`;
  const fits = (x: number, z: number, r: number, tight: number) => {
    for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (const [u, v, w] of grid.get(key(x + i * 3, z + j * 3)) ?? []) if (Math.hypot(u - x, v - z) < (w + r) * tight) return false;
    const [e, n] = site(x, z); return n < 901 && !plantsA20(e, n) && (inA23(e, n) || Math.abs(z + 910) < 4) && !stems.some(([u, v]) => Math.hypot(u - x, v - z) < r + 0.4) && !kept(x, z, r) && !paved(x, z, r + 0.15) && wall(x, z, r + 0.25) && !waters.some(w => inside(x, z, w) || edge(x, z, w) < 1.2);
  };
  const put = (x: number, z: number, r: number, h: number, kind: "shrub" | "warm" | "gold" | "grass" | "rust") => {
    const [e, n] = site(x, z), y = terrain.heightAt(e, n) - 0.05 + (onSoil(x, z) ? terrain.parkingLift : 0), k = Math.floor(chance(x, z, 8) * 15); grid.set(key(x, z), [...grid.get(key(x, z)) ?? [], [x, z, r]]); MEADOW_PLANTS.push([x, z, r, h]);
    if (kind === "shrub" || kind === "warm") addLeafyShrub(b, e, n, y, r, h, kind === "warm" ? WARM[k % 3] : LEAVES[k % 5]); else drawMeadowPlant(b, e, n, y, r, h, kind, x, z);
  };
  /** Places on the shared grid inside an outline. */
  const over = (ring: Vec2[], step: number, use: (x: number, z: number) => void) => {
    const x0 = Math.min(...ring.map(p => p[0])), x1 = Math.max(...ring.map(p => p[0])), z0 = Math.min(...ring.map(p => p[1])), z1 = Math.max(...ring.map(p => p[1])), [fx, fz] = MEADOW_FROM;
    for (let i = Math.floor((x0 - fx) / step); i <= Math.ceil((x1 - fx) / step); i++) for (let j = Math.floor((z0 - fz) / step); j <= Math.ceil((z1 - fz) / step); j++) { const x = fx + (i + (chance(i, j, 1) - 0.5) * 0.7) * step, z = fz + (j + (chance(i, j, 2) - 0.5) * 0.7) * step; if (inside(x, z, ring)) use(x, z); }
  };
  for (const { ring, shrubs, tall, step = MEADOW_STEP } of Object.values(WILD)) {
    over(ring, 2.3, (x, z) => { if (chance(x, z, 4) > shrubs * (0.5 + waves(x, z))) return; const r = 0.8 + chance(x, z, 5) * 0.5; if (edge(x, z, ring) > r * 0.6 && fits(x, z, r, 0.8)) put(x, z, r, tall * (0.8 + chance(x, z, 6) * 0.6), chance(x, z, 7) < 0.16 ? "warm" : "shrub"); });
    over(ring, step, (x, z) => { const r = 0.5 + chance(x, z, 5) * 0.2, w = waves(x, z); if (edge(x, z, ring) > r * 0.5 && fits(x, z, r, 0.72)) put(x, z, r, tall * (0.55 + chance(x, z, 6) * 0.35), w > 0.68 ? "gold" : w < 0.3 ? "rust" : "grass"); });
  }
  // Brown grass in the medians grows knee-high
  for (const ring of MEDIANS) over(ring, 1.05, (x, z) => { const r = 0.42 + chance(x, z, 5) * 0.12; if (edge(x, z, ring) > r + 0.05 && fits(x, z, r, 0.8)) put(x, z, r, 0.55 + chance(x, z, 6) * 0.3, chance(x, z, 9) < 0.6 ? "rust" : "grass"); });
 
  for (const [[l, a], [r], [, b]] of A23_BEDS) for (let z = a + 2; z < b - 1.8; z += 0.95) { const x = (l < -52 ? l + 0.7 : r - 0.6) + (chance(l, z, 3) - 0.5) * 0.15; if (fits(x, z, 0.32, 0.8)) put(x, z, 0.32, 0.5 + chance(x, z, 6) * 0.25, chance(x, z, 9) < 0.6 ? "rust" : "grass"); }
  // Low flowers and shrubs on the island of the roundabout, behind the row of stones
  over(ISLAND_BED, 0.85, (x, z) => { const r = 0.32 + chance(x, z, 5) * 0.12; if (edge(x, z, ISLAND_BED) > r * 0.8 && fits(x, z, r, 0.85)) put(x, z, r, 0.35 + chance(x, z, 6) * 0.25, chance(x, z, 7) < 0.45 ? "warm" : "shrub"); });
  for (const ring of SHRUB_BEDS) over(ring, 1.7, (x, z) => { if (x > -11 && x < 0 && z > -829.5 && z < -811) return; const r = 0.42 + chance(x, z, 5) * 0.28; if (edge(x, z, ring) > r + 0.08 && chance(x, z, 4) < 0.72 && fits(x, z, r, 1)) put(x, z, r, 0.55 + chance(x, z, 6) * 0.5, chance(x, z, 7) < 0.2 ? "warm" : "shrub"); });
  // Four short rows of grass across the rocks east of the Accelerator Centre
  for (const [z, to] of [[-827.3, -7.9], [-823.7, -6.4], [-820, -6.9], [-816.6, -8.1]]) for (let x = -9.6; x <= to; x += 0.62) if (fits(x, z, 0.3, 0.9)) put(x, z, 0.3, 0.6, "grass");
  // Hollies in the middle of the rock beds
  for (const [x, z, r] of [[-83, -796, 1.9], [-64, -796.4, 1.9], [-38.4, -796.6, 1.9]]) if (fits(x, z, r, 0.3)) put(x, z, r, 1.7, "shrub");
  return [];
}
