import type { Vec2, WorldData } from "@wc/shared";
import { toSite } from "../a05Site";
import { DOORS, doorPoint, onCourt, plantsA20 } from "../a20Site";
import { ISLAND } from "../a20Shore";
import { MASK_ALL_PATHS, pointInRing as inside, type PavementIndex } from "../pavement";
import type { Terrain } from "../terrain";
import { BENCHES, LAMPS, LOGS, OUTLETS, PADS, PICNIC, PITS, poles, POST_AT, RIPRAP, SIGNS, SPILLWAY, STUMPS, TABLES } from "./a20Grounds";
import { addLeafyShrub } from "./a05Buildings";
import { color } from "./a05Shell";
import { crownRadius, type EastBuckets, type SurveyedTree, type TreeKind } from "./eastShared";
import { chance, drawMeadowPlant, waves } from "./meadowKit";

// Green spaces round Columbia Lake (A20), in local metres. Reeds, tall grass and shrubs grow only on the banks and in the
// marsh, inside outlines traced from the satellite picture (2026). Every other lawn is mown, also under its trees.

/** Plants of the last build: place, radius and height. The checks read this. */
export const WILD_PLANTS: [e: number, n: number, r: number, h: number][] = [];

const LEAVES = [0x4c6b34, 0x5b7a37, 0x6d8140, 0x425f35, 0x74893f].map(color), WARM = [0x8a5a34, 0x9c7436, 0x7c4a3a].map(color), RED = [0x7d3b36, 0x8f4a3a, 0x6f3a44].map(color);
/** Trees whose crowns show in the satellite picture: place and height. Shadows give the heights. */
const TREES: Partial<Record<TreeKind, [e: number, n: number, h: number][]>> = {
  broad: [[-1077, 620.7, 5], [-1076.4, 612.6, 5], [-1033.6, 614.3, 8], [-1027.9, 637, 11], [-1032, 630, 10], [-1019.3, 622, 12], [-1010, 628.6, 12], [-1005, 620.7, 11], [-947, 600, 9], [-1009.5, 592, 10], [-936.4, 587, 6], [-928.6, 572.9, 7], [-949, 638, 9], [-1082, 596.4, 10], [-1067, 590, 8], [-1057, 580, 8], [-1046, 579, 8], [-1066.4, 568.6, 7], [-1051.4, 565.7, 7], [-1042.9, 567.9, 8], [-1030, 575.7, 8], [-1015.7, 570, 8], [-1007, 578.6, 8], [-998.6, 581.4, 8], [-975.7, 574.3, 9], [-964.3, 568.6, 10], [-952.9, 570, 11], [-948.6, 551.4, 7], [-924.3, 551.4, 11], [-922.9, 542.9, 9], [-915.7, 550, 8], [-915.7, 535.7, 8], [-904.3, 531.4, 8], [-897.5, 526, 8], [-907.5, 523.8, 5], [-884.4, 499.4, 9], [-862.5, 478, 12], [-870, 477.5, 10], [-857.5, 468.8, 9], [-865, 453, 7], [-868.8, 442.5, 8], [-845, 433, 12], [-842.5, 425.6, 13], [-850, 423.8, 9], [-846.2, 412.5, 8], [-851.9, 412.5, 7], [-847.5, 400, 8], [-851, 392.5, 8], [-848.8, 388.8, 7], [-860, 339.3, 9], [-865.7, 320, 8], [-862.9, 327, 8], [-879.3, 272.9, 10], [-882.9, 257, 10], [-878.6, 260, 8], [-888.6, 248.6, 10], [-881.4, 285.7, 8], [-885.7, 228.6, 9], [-879.3, 230.7, 9], [-878.6, 211.4, 14], [-917, 217, 9], [-924.3, 215.7, 8], [-910, 222.9, 8], [-905, 234, 6], [-938.6, 208.6, 8], [-1031.7, 131.7, 7], [-1010, 135, 13], [-1016.7, 133, 11], [-1019, 123, 7], [-986.7, 191.7, 14], [-993.3, 185, 12], [-976.7, 188, 11], [-986.7, 174, 8], [-968, 198, 9], [-955, 198, 8], [-947.5, 203, 9], [-940, 208, 8], [-960, 180.8, 11], [-943.3, 177.5, 8], [-932.5, 162.5, 11], [-911.4, 817, 4], [-924, 826, 4], [-920, 666, 8], [-876, 654, 8], [-855.7, 703, 7], [-862, 695.5, 8], [-1061, 783, 10], [-1057.8, 774.4, 9], [-1085.6, 751, 5], [-975.6, 745.6, 5], [-1073, 673, 5], [-1065.6, 666.7, 5], [-1021.7, 662, 6], [-996.7, 653.3, 5], [-932, 890.5, 8], [-936.4, 881.8, 8], [-935, 896, 5], [-924, 899, 4], [-959.3, 867.4, 5], [-975.4, 855.5, 5], [-970.6, 848.2, 5], [-961.5, 849, 6], [-943.8, 852.4, 5], [-936.2, 858, 5], [-996.6, 624, 8], [-993, 623, 8], [-853, 691.5, 7], [-873, 644, 8], [-880, 577, 9], [-872, 580, 12], [-866, 586, 11], [-857, 590, 9], [-853, 577, 10], [-862, 575, 13], [-870, 567, 13], [-861, 564, 13], [-853, 560, 12], [-865, 555, 10], [-858, 553, 11], [-879, 568, 6], [-891, 553, 7], [-887, 543, 8], [-896, 600, 5], [-891.5, 590, 5.5]],
  pine: [[-1083.6, 616.4, 6], [-1003, 597, 14], [-994, 598, 13], [-982, 624, 13], [-973, 621, 13], [-966, 611, 12], [-955, 596, 12], [-962, 599, 12], [-888.8, 512.5, 9], [-875.6, 504.4, 10], [-870.6, 493, 10], [-851.9, 455, 8], [-853.6, 363.6, 6], [-877, 295.7, 9], [-899, 195, 13], [-890.5, 197, 12], [-911.5, 191, 13], [-957, 161.5, 13], [-952.5, 167, 13], [-894, 648, 14], [-896, 640, 13], [-889, 638, 13], [-868, 655, 14], [-867, 643, 12], [-1069, 762, 5], [-1054.4, 652, 4], [-1090, 663, 5], [-1021, 651, 6], [-1011, 654.4, 8], [-952, 606, 12], [-885.5, 643.5, 12]],
  spruce: [[-962, 617, 13], [-846.9, 448.8, 9], [-992, 137.5, 13], [-985, 140, 13], [-920.7, 684.3, 5], [-1011, 743.3, 4], [-1005.6, 734.4, 4], [-942.6, 866.7, 6], [-951.5, 865, 5], [-875, 613, 7], [-1077, 656, 4], [-1037.5, 830.5, 5], [-1033.5, 829.5, 5], [-1029.5, 831.5, 4.5], [-1026.5, 832.3, 4]],
  young: [[-1057.9, 617.9, 4], [-928.6, 631.4, 3], [-942.9, 695, 3], [-933.6, 692, 3], [-925, 687.9, 3], [-916.4, 685.7, 3], [-907, 682.9, 3], [-881, 533, 4]],
  columnar: [[-939.5, 868.6, 4], [-937.4, 868.2, 4], [-935.3, 869, 4]],
};
/** Where everything grows as it likes. The mown lawn starts at each outline, and open water inside one stays free. */
export const WILD: Record<string, Vec2[]> = {
  // Round the big pond, up to the trail on its north side
  pond: [[-1023.3, 800], [-1022.2, 791], [-1020, 781], [-1014.4, 772.2], [-1007.8, 764.4], [-1001, 758.9], [-1000, 755.6], [-994.4, 747.8], [-983.3, 737.8], [-972.2, 728.9], [-955.7, 715.7], [-941.4, 707], [-927, 701.4], [-912.9, 699.3], [-901.4, 700], [-890, 702.9], [-880.7, 704.3], [-878.6, 710], [-871.4, 724.3], [-865, 728.6], [-857, 744.3], [-844.3, 757.1], [-834.3, 767.1], [-828, 777], [-823, 787], [-824, 793], [-829, 800], [-834, 818], [-834, 826], [-843, 835], [-840, 857], [-838, 888.7], [-850, 891.4], [-869, 883], [-880, 878.6], [-890, 874.2], [-898, 869.6], [-902.5, 862.6], [-914.4, 854.8], [-924.2, 855], [-930.5, 851.8], [-947.5, 843.2], [-962.5, 836.5], [-976, 830.5], [-991.5, 819.6], [-1008.5, 811], [-1020.6, 804.4]],
  // The marsh inside the loop trail, with its three small ponds
  marsh: [[-1061.1, 745.6], [-1068.9, 741.1], [-1077.8, 735.6], [-1084.4, 726.7], [-1088.3, 715.6], [-1088.9, 702.2], [-1088.3, 691.1], [-1086.7, 680], [-1082.2, 672.2], [-1074.4, 666.7], [-1064.4, 662.2], [-1055.6, 657.2], [-1040, 657.8], [-1028.9, 655.6], [-1015.6, 656.7], [-1005.6, 657.8], [-1000, 651.1], [-988.9, 644.4], [-985.7, 645], [-974.3, 642], [-961.4, 643.6], [-944.3, 635.7], [-942.9, 638.6], [-939.3, 650], [-935.7, 654.3], [-922.9, 658.6], [-908.6, 665.7], [-906.4, 675.7], [-912.9, 684.3], [-927, 687], [-941.4, 694.3], [-951.4, 700], [-960, 707.8], [-977.8, 717.8], [-988.9, 724.4], [-1000, 720], [-1002, 714.4], [-1013.3, 717], [-1024.4, 720], [-1033.3, 727.8], [-1037.8, 737.8], [-1044.4, 746.7], [-1051, 747.8]],
  // The reed belt and the scrub on the north and north-east shore of the lake
  north: [[-1093, 603.5], [-1080, 600.3], [-1060, 593.4], [-1035, 586.6], [-1015, 581.6], [-993, 580.4], [-975, 579], [-957, 575], [-945, 566.5], [-935, 557.5], [-925, 549], [-915, 539], [-908, 530.6], [-899, 518.6], [-893, 511.6], [-882, 504.5], [-874, 494.6], [-866, 483.6], [-858, 469.6], [-851, 455], [-848, 440], [-849, 430], [-850, 418], [-844.5, 409], [-847, 395], [-849, 385], [-854, 377], [-866, 378], [-870, 410], [-885, 436], [-903, 462], [-900, 486], [-915, 498], [-934, 524], [-965, 533], [-1000, 535], [-1045, 537], [-1066, 538], [-1078, 522], [-1093, 518]],
  // The narrow bank below the lawns in the east and south
  east: [[-859, 368], [-859.5, 350], [-856.5, 332], [-864, 318], [-872, 305], [-875.4, 290], [-877, 270], [-876, 262], [-881, 252], [-889, 241], [-898, 234.6], [-908, 226], [-921, 217], [-935, 209], [-945, 202], [-955, 196], [-966, 191.6], [-974, 196], [-975, 204], [-955, 207], [-930, 220], [-908, 238], [-900, 252], [-884, 285], [-874, 318], [-864, 345], [-858, 370]],
  // The point in the south-west and the bank along Columbia Street
  point: [[-1001, 209], [-1001, 190], [-998, 180], [-986, 179.5], [-983, 173], [-995, 166.4], [-1005, 160.4], [-1012, 151], [-1016, 142], [-1024, 132], [-1027, 127], [-1029.4, 121], [-1032.4, 113.4], [-1040, 108], [-1050, 103.4], [-1060, 99], [-1070, 94.6], [-1080, 89.8], [-1093, 84.4], [-1093, 96], [-1058, 109], [-1040, 120], [-1024, 146], [-1020, 158], [-1018, 190], [-1012, 206]],
  // Its bank in the north, below the trees, and the strip of the west shore at the edge of the map
  tip: [[-1002, 207], [-996, 208], [-974, 202], [-974, 198.6], [-985, 199.6], [-996, 202.4], [-1002, 203]],
  west: [[-1093, 430], [-1090, 424], [-1085, 413], [-1083, 401], [-1087, 390], [-1093, 377]],
  // The stony ditch from the pipe under the trail
  ditch: [[-1068.5, 625], [-1064.5, 625.5], [-1072, 605], [-1078.5, 602.8], [-1079, 608.5]],
  // The field west of the mown track to the offices, and the strip between the track and the trail
  field: [[-1093, 864], [-1088.5, 862], [-1079.5, 838], [-1070, 818], [-1066, 806], [-1066, 787], [-1071, 780], [-1080, 777], [-1093, 777]],
  strip: [[-1062, 830], [-1055, 816], [-1047, 806], [-1041.5, 800], [-1044, 795.5], [-1050, 795.5], [-1054, 802], [-1061, 814], [-1066, 826]],
  // The new bed between the trail and the spur, and the rough ground beside the spur
  bed: [[-1035.4, 784], [-1040, 777], [-1041, 760], [-1031, 746], [-1028.6, 735.6], [-1022.5, 737.6], [-1012.8, 747.4], [-1016.6, 752.4], [-1022.4, 760.6], [-1029, 771.6]],
  spur: [[-1060, 775], [-1056, 784], [-1056, 797], [-1040, 797.5], [-1039.6, 786], [-1041.4, 777], [-1042.4, 760], [-1034.5, 749.6], [-1036, 746], [-1042, 752.6], [-1053, 753.6], [-1060, 757]],
  island: ISLAND,
};
/** Beds of red-brown grass. */
const RUSTY: Vec2[][] = [WILD.bed, [[-1058, 795], [-1055, 797], [-1040, 797], [-1040, 791], [-1047, 790], [-1049, 780], [-1052, 784], [-1057, 790]], [[-1010, 789], [-1000, 793], [-998, 790], [-1000, 786], [-1009, 785.6]]];
/** Woods where crown stands beside crown. */
const WOOD: Vec2[][] = [[[-1020, 805.4], [-1004.6, 811.5], [-983.1, 826.2], [-966.2, 834.6], [-946.2, 843.8], [-933.8, 848.5], [-926.2, 853.1], [-918.5, 854.6], [-907.7, 856.9], [-901.5, 863.8], [-895.4, 870], [-869.2, 880.8], [-850, 890], [-850, 873.8], [-869.2, 870], [-881.5, 856.2], [-892.3, 848.5], [-901.5, 842.3], [-921.5, 836.2], [-938.5, 826.9], [-953.8, 819.2], [-966.2, 811.5], [-986.2, 805.4], [-1000, 796.2], [-1013.8, 796.2], [-1020, 799.2]], [[-1067, 903], [-1052, 903], [-1053, 880], [-1050, 860], [-1052, 842], [-1066, 842], [-1070, 870]]];
/** Hedges and beds by the offices: both ends, spacing and height. */
export const BEDS: [Vec2, Vec2, number, number, "red" | "green"][] = [
  [[-918.6, 900.6], [-911, 899.4], 1.3, 0.8, "red"], [[-917.6, 898.8], [-912, 898], 1.3, 0.75, "red"], [[-933.8, 870.6], [-932.6, 875.4], 1.3, 0.8, "red"],
  [[-986.8, 853.4], [-1003.4, 845.4], 1.7, 0.9, "green"], [[-1009.6, 842.9], [-1023.4, 836.3], 1.7, 0.9, "green"], [[-951.4, 878.6], [-949, 884], 1.4, 0.75, "red"], [[-958.6, 877], [-953.4, 878], 1.4, 0.75, "red"], [[-969.6, 881], [-973.6, 883.6], 1.4, 0.75, "red"], [[-963.4, 866.2], [-961.4, 872.6], 1.6, 0.9, "green"],
  [[-1000.6, 884.4], [-1006.2, 895.4], 1.7, 0.8, "green"], [[-1036, 859.4], [-1043.6, 875.4], 1.8, 0.9, "green"], [[-947.6, 893], [-933, 900.6], 1.7, 0.8, "green"], [[-1078, 784.6], [-1066.5, 771.6], 1.9, 1.9, "green"],
];
const OUTLINES = Object.values(WILD);
/** Whether tall plants cover the ground there. */
export const isWildA20 = (e: number, n: number): boolean => OUTLINES.some(ring => inside(e, n, ring));

const away = (e: number, n: number, [a, b]: Vec2, [c, d]: Vec2): number => { const u = c - a, v = d - b, t = Math.max(0, Math.min(1, ((e - a) * u + (n - b) * v) / (u * u + v * v || 1))); return Math.hypot(a + t * u - e, b + t * v - n); };
/** What the plants keep clear of. */
function surroundings(world: WorldData, pavement: PavementIndex) {
  const box = (ring: Vec2[]) => ({ ring, a: Math.min(...ring.map(p => p[0])), b: Math.min(...ring.map(p => p[1])), c: Math.max(...ring.map(p => p[0])), d: Math.max(...ring.map(p => p[1])) }), close = (r: Vec2[]) => r.some(([e, n]) => e < -780 && n > 40);
  const walls = world.buildings.map(b => b.footprint).filter(close).map(box), lakes = (world.water ?? []).filter(w => close(w.footprint)).map(w => ({ ...box(w.footprint), holes: w.holes ?? [] }));
  /** Metres to the nearest wall, up to `most`. Inside a building it is zero. */
  const wall = (e: number, n: number, most: number) => { let far = most; for (const { ring, a, b, c, d } of walls) { if (e < a - far || e > c + far || n < b - far || n > d + far) continue; if (inside(e, n, ring)) return 0; ring.forEach((p, i) => { far = Math.min(far, away(e, n, p, ring[(i + 1) % ring.length])); }); } return far; };
  /** Whether water lies there or closer than `room` metres. */
  const wet = (e: number, n: number, room: number) => lakes.some(({ ring, holes, a, b, c, d }) => e > a - room && e < c + room && n > b - room && n < d + room && (inside(e, n, ring) && !holes.some(h => inside(e, n, h)) || [ring, ...holes].some(r => r.some((p, i) => away(e, n, p, r[(i + 1) % r.length]) < room))));
  const paved = (e: number, n: number, room: number) => pavement.inPathMask(e, n, MASK_ALL_PATHS, room) || Array.from({ length: 8 }, (_, k): Vec2 => [e + room * Math.cos(k * Math.PI / 4), n + room * Math.sin(k * Math.PI / 4)]).some(q => pavement.inParking(...q) || onCourt(...toSite(...q)));
  const doors = DOORS.map(d => ({ at: doorPoint(d), to: doorPoint(d, 1), half: d.width / 2 + 0.6 })), poleLine = poles(world);
  const spots: [number, number, number][] = [...PADS.map(({ at, half }): [number, number, number] => [...at, Math.hypot(...half) + 0.4]), ...[...BENCHES, ...TABLES].map(([e, n]): [number, number, number] => [e, n, 1.7]), ...PITS.map((p): [number, number, number] => [...p, 2.6]), ...PICNIC.map(({ at }): [number, number, number] => [...at, 1.7]), ...LOGS.map(({ at, half }): [number, number, number] => [...at, half + 0.3]), ...[...STUMPS, POST_AT].map((p): [number, number, number] => [...p, 0.7]), ...LAMPS.map(([e, n]): [number, number, number] => [e, n, 0.6]), ...SIGNS.map(({ at }): [number, number, number] => [...at, 1.3]), ...OUTLETS.map(([e, n, r]): [number, number, number] => [e, n, r + 0.3]), ...poleLine.map((p): [number, number, number] => [...p, 0.7]), [-932.5, 878.8, 1.8], [-906.6, 892.9, 0.8], [-938.4, 870.1, 0.7], [-936.7, 870.9, 0.6], [-857.9, 735.5, 4.2]];
  /** Free of doors, seats, signs, outlets, stone and the wires along the street. */
  const kept = (e: number, n: number, r: number) => doors.some(({ at, to, half }) => { const u = to[0] - at[0], v = to[1] - at[1], s = (e - at[0]) * u + (n - at[1]) * v, o = Math.abs((e - at[0]) * v - (n - at[1]) * u); return s > -0.5 - r && s < 4 + r && o < half + r; })
    || spots.some(([a, b, w]) => Math.hypot(a - e, b - n) < w + r) || [...RIPRAP, SPILLWAY].some(([p, q, half]) => away(e, n, p, q) < half + r) || poleLine.length > 1 && away(e, n, poleLine[0], poleLine[1]) < 1.3 + r;
  return { wall, wet, paved, kept };
}

/** The trees of the area. Every one keeps clear of trails, walls and water, and woods are filled up so that the crowns touch. */
export function a20Trees(world: WorldData, pavement: PavementIndex): SurveyedTree[] {
  const { wall, wet, paved, kept } = surroundings(world, pavement), trees: SurveyedTree[] = [];
  const set = (e: number, n: number, kind: TreeKind, h: number, room: number, path: number): boolean => { const crown = crownRadius(kind, h) + 0.5; if (!plantsA20(e, n) || trees.some(t => Math.hypot(t.e - e, t.n - n) < room) || paved(e, n, path) || kept(e, n, 0.6) || wet(e, n, 0.9) || wall(e, n, crown) < crown) return false; trees.push({ e, n, kind, h, note: "satellite" }); return true; };
  for (const [kind, list] of Object.entries(TREES) as [TreeKind, [number, number, number][]][]) for (const [e, n, h] of list) {
    // A tree that stands in the way steps back a little
    for (const far of [0, 1, 2, 3]) if (Array.from({ length: far ? 12 : 1 }, (_, k): Vec2 => [e + far * Math.cos(k * Math.PI / 6), n + far * Math.sin(k * Math.PI / 6)]).some(p => set(...p, kind, h, 1.6, 0.9))) break;
  }
  for (const room of [6.8, 5.6, 4.6]) for (let b = 790; b < 903; b += 2.3) for (let a = -1070; a < -855; a += 2.3) {
    const e = a + (chance(a, b, 41) - 0.5) * 6, n = b + (chance(a, b, 42) - 0.5) * 6; if (!WOOD.some(ring => inside(e, n, ring))) continue;
    set(e, n, chance(a, b, 43) < 0.08 ? "spruce" : "broad", 6.5 + chance(a, b, 44) * 4.5, room, 2.4);
  }
  return trees;
}

export function buildA20Planting(b: EastBuckets, world: WorldData, pavement: PavementIndex, terrain: Terrain, trunks: Vec2[]): void {
  const { wall, wet, paved, kept } = surroundings(world, pavement); WILD_PLANTS.length = 0;
  const cells = <T extends number[]>() => { const map = new Map<string, T[]>(), key = (e: number, n: number) => `${Math.floor(e / 4)},${Math.floor(n / 4)}`; return { add: (t: T) => { const k = key(t[0], t[1]), has = map.get(k); if (has) has.push(t); else map.set(k, [t]); }, near: (e: number, n: number): T[] => { const all: T[] = []; for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) all.push(...map.get(key(e + i * 4, n + j * 4)) ?? []); return all; } }; };
  const plants = cells<[number, number, number]>(), stems = cells<[number, number]>(); for (const [e, n] of trunks) stems.add([e, n]);
  const fits = (e: number, n: number, r: number, path: number, room: number, tight = 0.72) => !plants.near(e, n).some(([a, c, w]) => Math.hypot(a - e, c - n) < (w + r) * tight) && !stems.near(e, n).some(([a, c]) => Math.hypot(a - e, c - n) < r + 0.45) && !paved(e, n, r + path) && !kept(e, n, r) && !wet(e, n, r * 0.45) && wall(e, n, r + room) >= r + room;
  const plant = (e: number, n: number, r: number, h: number, kind: "shrub" | "warm" | "red" | "gold" | "grass" | "rust") => {
    const y = terrain.heightAt(e, n) - 0.06, k = Math.floor(chance(e, n, 8) * 12); plants.add([e, n, r]); WILD_PLANTS.push([e, n, r, h]);
    if (kind === "shrub" || kind === "warm" || kind === "red") addLeafyShrub(b, e, n, y, r, h, kind === "shrub" ? LEAVES[k % 5] : kind === "warm" ? WARM[k % 3] : RED[k % 3]);
    else drawMeadowPlant(b, e, n, y, r, h, kind, e, n);
  };

  for (const [p, q, step, h, kind] of BEDS) { const count = Math.max(1, Math.round(Math.hypot(q[0] - p[0], q[1] - p[1]) / step)); for (let i = 0; i <= count; i++) { const e = p[0] + (q[0] - p[0]) * i / count, n = p[1] + (q[1] - p[1]) * i / count, r = (0.5 + chance(e, n, 31) * 0.14) * Math.max(1, h * 0.8); if (fits(e, n, r, 0.12, 0.2)) plant(e, n, r, h * (0.85 + chance(n, e, 32) * 0.3), kind === "red" ? "red" : i % 5 === 4 ? "warm" : "shrub"); } }

  // Beside a trail the plants stand close together. Far from any path they are larger and further apart, which looks the same.
  const STEP = 1.3;
  for (const [name, ring] of Object.entries(WILD)) {
    const [w, s, e1, n1] = [Math.min(...ring.map(p => p[0])), Math.min(...ring.map(p => p[1])), Math.max(...ring.map(p => p[0])), Math.max(...ring.map(p => p[1]))], island = name === "island";
    for (let i = Math.floor(w / STEP); i <= e1 / STEP; i++) for (let j = Math.floor(s / STEP); j <= n1 / STEP; j++) {
      const a = i * STEP, c = j * STEP, far = island || !paved(a, c, 11); if (far && ((i & 1) || (j & 1))) continue;
      const e = a + (chance(a, c, 11) - 0.5) * (far ? 1.7 : 1), n = c + (chance(a, c, 12) - 0.5) * (far ? 1.7 : 1); if (!inside(e, n, ring) || e > -855 && n > 640 || n > 901.5) continue;
      const pick = chance(a, c, 13), size = chance(a, c, 14), bush = waves(e, n, 23), rust = waves(e, n, 17), grow = far ? 1.7 : 1, scrub = name === "east" || name === "point" || name === "tip" || name === "north" && n > 556 && e < -925;
      if (pick > 0.95) continue;
      if ((scrub ? bush > 0.3 && pick < 0.34 : bush > 0.66 && pick < (island ? 0.3 : 0.14)) && fits(e, n, 0.95 + size * 0.7, 0.9, 1.6)) { plant(e, n, 0.95 + size * 0.7, (island ? 1.3 : 1.6) + size, chance(a, c, 16) < 0.2 ? "warm" : "shrub"); continue; }
      const r = 0.6 * grow, red = RUSTY.some(bed => inside(e, n, bed)), tall = (name === "north" || name === "pond" || name === "marsh" ? 1.25 : 0.95) + size * 0.55;
      if (fits(e, n, r, 1, 1.2)) plant(e, n, r, red ? 0.7 + size * 0.25 : tall, red || rust > 0.6 ? "rust" : (name === "field" || name === "strip" || name === "marsh") && waves(e, n) > 0.62 && !far ? "gold" : "grass");
    }
  }
}
