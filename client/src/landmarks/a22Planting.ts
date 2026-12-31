import type { Vec2, WorldData } from "@wc/shared";
import { site, toSite } from "../a05Site";
import { A22_WALLS, INNO_X, INNO_Z } from "../a22Plans";
import { BOXES, DOORS, doorPoint, HATCHES, inA22, INNO_FRONT, INNO_ISLANDS, INNO_STRIP, LOOP_ISLAND, onCourt, onLot, PLANTERS, RACKS, ROUND_BEDS, WALLS } from "../a22Site";
import type { Obstacle } from "../collision";
import { MASK_ALL_PATHS, pointInRing as inside, type PavementIndex } from "../pavement";
import type { Terrain } from "../terrain";
import { addLeafyShrub } from "./a05Buildings";
import { color } from "./a05Shell";
import { BENCHES, BLOCKS, DISC, HYDRANTS, LAMPS, SIGN, STONES_AT, TOTEM } from "./a22Grounds";
import type { EastBuckets, SurveyedTree, TreeKind } from "./eastShared";
import { chance, drawMeadowPlant, MEADOW_FROM, MEADOW_STEP, waves } from "./meadowKit";

// Green spaces of A22. The lawns are mown. Tall grass, shrubs and young trees
// grow in the strip east of Lot X, in the wood at the pond, along the light rail
// and in the beds round innoTECH, inside outlines traced from the satellite
// picture (2026).

/** Plants of the last build: place, radius and height in plot metres. The checks read this. */
export const MEADOW_PLANTS: [x: number, z: number, r: number, h: number][] = [];
const LEAVES = [0x4c6b34, 0x5b7a37, 0x6d8140, 0x425f35, 0x74893f].map(color), WARM = [0x8a5a34, 0x9c7436, 0x7c4a3a].map(color), YEW = [0x35522c, 0x3d5c31, 0x2f4a2a].map(color);

/** Trees whose crowns the satellite picture shows: place, kind and height. */
type Spot = [x: number, z: number, kind: "b" | "p" | "s", h: number];
const all = (kind: Spot[2], h: number, list: Vec2[]): Spot[] => list.map(([x, z], i): Spot => [x, z, kind, h * (0.9 + (i * 7 % 5) * 0.05)]);
export const TREES: Spot[] = [
  // Median and verges of Hagey Boulevard
  ...all("b", 6.5, [[14.9, -729.5], [15, -717.2], [15.1, -704.8], [15.2, -689.8], [15.1, -676.5], [15.1, -664.2], [15.1, -650.8], [15.1, -638.5], [15, -626.5], [14.9, -581.3], [14.8, -567.4], [14.7, -554.5], [14.6, -542.6], [14.5, -530.6], [14.4, -518.6], [14.4, -505.8], [14.5, -493.2]]),
  ...all("b", 6, [[17.2, -831], [17, -859], [17.3, -872.3], [17.2, -884.8], [17.2, -896.5], [17.2, -910.8]]), ...all("b", 6.5, [[29.7, -883.4], [29.7, -892.9], [29.7, -905]]),
  ...all("b", 5.5, [[27.9, -722.8], [27.9, -711], [27.9, -697.7], [28, -682.2], [28, -670.4], [28, -657.6], [28, -644.4], [27.8, -590], [27.6, -530.2], [27.5, -516.2]]),
  ...all("b", 5.5, [[2.9, -723.3], [2.7, -711.3], [2.8, -697.9], [2.7, -682.7], [2.7, -671.2], [2.5, -658], [2.6, -644.6], [0.4, -578.6], [-0.1, -565.2], [-0.4, -557], [-1.5, -529.8], [-1.5, -517.4], [-1.5, -505.2]]),
  // West lawn of the school: large trees, and rows of young ones
  ...all("b", 13, [[58.7, -583.2], [66.7, -588.3], [77.3, -590], [50.6, -590], [89.6, -569.4], [66.5, -543.5], [75.7, -564.1], [96.8, -548]]), ...all("s", 12, [[62.4, -595.4], [74, -598], [79.6, -597.4]]), [34.6, -580, "b", 7], [37, -573, "b", 5], [34.8, -538.9, "b", 6.5],
  ...all("b", 7.5, [[44.8, -518.8], [45.3, -526.1], [52.3, -526.2], [52.2, -518.4], [59.3, -518.5], [59.2, -526], [59.4, -511.6], [58.4, -503.7], [51, -502], [44.9, -511.1], [44.4, -503.8], [44.1, -496.6], [51.3, -496.4], [58.6, -497.2]]), ...all("p", 5, [[65, -527.4], [74, -527.4], [82, -527.4], [91, -527.4], [98.6, -527.4]]),
  [89.6, -589, "b", 10], [45.8, -491.6, "b", 4], [33.8, -487, "b", 3.6], [38, -488.4, "p", 7], [46.2, -477.8, "p", 6.5], [54.6, -474.2, "b", 7],
  // Between the wing and Columbia Street
  ...all("b", 5, ROUND_BEDS.map(([x, z]): Vec2 => [x, z])), ...all("b", 8, [[86.8, -473.3], [71.7, -473.8], [102.5, -473.3], [118, -473.2], [132.6, -473.2], [145.7, -473.4], [144.8, -489.8]]),
  // North front
  [126, -598.4, "b", 6.5], [136.4, -598.6, "b", 9], [146.4, -598.2, "b", 7.5], [168.9, -578.3, "b", 6], [170, -594, "b", 5.5], [153.7, -597, "b", 4],
  // Lawns north of the drive
  ...all("b", 9, [[52.3, -621.9], [60.8, -626.4], [99, -627], [121, -632]]), [109, -634, "b", 7.5], [71, -623, "b", 4.5], [143, -668.6, "p", 4.5], [143, -659, "p", 4.5], [159.2, -659, "b", 10.5], [168, -672, "b", 7], [157.6, -704.6, "p", 7], [164.6, -695.8, "p", 6.5],
  // Bright Starts
  [218.4, -627, "b", 4.5], [285.6, -628.6, "b", 4], [178.2, -635.6, "b", 6], [186.8, -628.2, "b", 5.5], [196.7, -625.8, "b", 4.5], ...all("b", 3, [[233.8, -618.2 + 0.2], [243.2, -618], [252.6, -618]]),
  // Round the lots by the loop
  [215.6, -567.6, "b", 14], ...all("b", 9, [[207.4, -531.6], [216.4, -534.4], [223.6, -535.6], [226.2, -526], [227, -517.6], [238, -524.6], [252, -532.2], [262.8, -524], [211.4, -553.4]]), [286.6, -531.6, "b", 12], [221, -555, "b", 7], ...all("b", 10, [[292, -521.8], [293.8, -510.6], [292.2, -494.6], [216, -495.4], [217.6, -486.8], [235, -487.2], [240.6, -478.8], [267.4, -475.4], [279.2, -480.9]]), [218.9, -477.6, "b", 8],
  ...all("b", 4.5, [[176, -474.6], [187, -474.6], [163, -474.8]]),
  // Frank Tompa Drive
  ...all("b", 6, [[59, -772.5], [69.5, -772.5], [80, -772.5], [102, -772.5], [113, -772.5], [123, -772.5], [60, -785.1], [70, -785.1], [80, -785.1], [93, -785.3], [106, -785.1], [117, -785.1], [126, -785.1]]), [39.6, -770.9, "b", 6],
  // Islands and beds of innoTECH
  ...all("b", 6, [[83.8, -902.4], [83.2, -883], [82.8, -862.8], [134.6, -889.6 + 8], [134.6, -864.4]]), [38, -903.6, "s", 6], [38.6, -891, "s", 5.5], [37.6, -876, "s", 6], [38.7, -914.6, "s", 6], [143, -801.6, "s", 6], [150.6, -799.4, "b", 5.5], [133.4, -798, "b", 5],
  // Wood between innoTECH and the pond, and the trees along the shore
  ...all("b", 11.5, [[183, -854.6], [191, -850.4], [185.6, -846], [194.4, -844.6], [201.6, -846], [182, -838.4], [190, -838], [198, -839.4], [205.6, -841], [184.6, -830.8], [193, -831], [200.6, -833], [182, -823], [190, -822.4], [198.4, -823.6], [206, -827], [185, -814.6], [193.6, -813], [201.6, -815], [183, -806], [191, -804.6], [199.4, -806], [208.6, -810]]),
  ...all("b", 9, [[200.6, -796.8], [208.6, -797.6], [221, -794.6], [213.4, -789], [229, -797.6], [236.6, -795.4], [244, -799], [241.4, -789], [231.6, -788], [248.8, -791.4], [222.6, -785.6]]), [259.2, -811.4, "b", 7], [264.4, -806.8, "b", 6], ...all("b", 8, [[276.6, -797.8], [289, -794.6], [299.4, -793.8], [309, -789.6]]), [313.6, -786.2, "b", 8.5],
  // Strip east of Lot X
  ...all("b", 10.5, [[290.6, -763.4], [299, -762], [307, -763.6], [314.4, -761], [320.6, -757.4], [286.4, -754.6], [304.4, -754.6], [312, -751.6], [320, -748.4], [291, -745.6], [318.6, -740], [324, -731.6], [312.4, -729.4], [317, -720], [314, -711.6], [319.6, -700]]), ...all("b", 8.5, [[297, -701.6], [298, -690], [301.6, -680], [298.4, -669.4], [303.6, -662], [312.6, -688], [314.6, -676], [311.6, -667], [306.4, -654], [299, -653.6], [313.6, -655.4]]), [290.8, -725.4, "b", 5], [294, -711.8, "b", 4],
  // Along the light rail
  ...all("b", 9.5, [[345, -758], [343.4, -747], [343, -735.6], [342.6, -723], [343.4, -711.6], [339, -699.6], [337.6, -689], [340.6, -680], [336, -668.6], [331.6, -659.4], [336.4, -654.4], [331, -646], [330.6, -633]]), [323.6, -604.6, "s", 11], ...all("b", 6, [[327.6, -590], [325.4, -575.6], [323.6, -561], [321.8, -546], [319.8, -532], [318.4, -512], [316.4, -497.4], [310.6, -484.6], [313.6, -476]]),
];
const KINDS: Record<Spot[2], TreeKind> = { b: "broad", p: "pine", s: "spruce" };
export const surveyedTrees = (): SurveyedTree[] => TREES.map(([x, z, k, h]) => { const [e, n] = site(x, z); return { e, n, kind: KINDS[k], h, note: "satellite" }; }).filter(({ n }) => n < 899.5);

type Ground = { ring: Vec2[]; /** Share of shrubs among the tall grass. */ shrubs: number; tall: number; step?: number };
/** Where everything grows as it likes, in plot metres. The mown lawn starts at the outline. */
export const WILD: Record<string, Ground> = {
  strip: { ring: [[287, -769.6], [296, -771.4], [318, -769.4], [326, -764], [328.4, -752], [327.8, -737], [325.6, -722], [323.4, -704], [321, -686], [318.8, -668], [317.8, -648.6], [306, -646.8], [294, -647.6], [294.6, -660], [296, -672], [294.4, -690], [292, -706], [289.4, -724], [286.4, -742], [282.8, -752], [283, -763]], shrubs: 0.42, tall: 1.8 },
  wood: { ring: [[180, -864], [205, -851], [212.6, -846], [206.6, -838], [207, -816], [214, -807], [236, -804.6], [252, -806.6], [255.4, -800], [255.2, -786.4], [246, -782.6], [226, -782.2], [206, -782.4], [198.6, -784.6], [197.6, -791.6], [190.4, -797.6], [180.6, -799.6]], shrubs: 0.5, tall: 1.6 },
  shore: { ring: [[261.6, -811], [266.4, -809], [268.6, -801], [280, -797.4], [292, -794.6], [306, -794.6], [322, -793], [329, -788.6], [326, -786], [312, -784.4], [304, -789.4], [286, -790], [272, -791.6], [265, -796], [261.4, -802]], shrubs: 0.5, tall: 1.3 },
  rail: { ring: [[338.6, -640], [334.4, -606], [329, -566], [323.4, -526], [317.6, -486], [315.4, -470.6], [309.8, -470.6], [310.4, -491], [316.6, -525], [322, -562], [327.6, -604], [332, -640]], shrubs: 0.6, tall: 1.5 }, railNorth: { ring: [[348.4, -770], [346.6, -735], [345, -700], [341.8, -668], [338.6, -640], [331, -640], [328, -652], [333.6, -676], [337, -700], [340.4, -735], [342.4, -770]], shrubs: 0.55, tall: 1.6 },
  // Meadow on the lawn north of the school's lot, and the bed on the island beside the lane
  meadow: { ring: [[121.6, -730], [127, -731.6], [133, -730.6], [136.6, -726], [135.8, -716.6], [132, -710.4], [127, -708.8], [124.4, -714], [122, -721.6]], shrubs: 0.02, tall: 1.2, step: 1.1 }, island: { ring: [[152.8, -708.6], [161.6, -709.4], [167.6, -701.6], [168.4, -695.4], [164.6, -690.6], [157, -690.8], [153, -697]], shrubs: 0.05, tall: 0.5, step: 1.6 },
  // Tall grass south of innoTECH
  south: { ring: [[72, -799.4], [124.4, -799.4], [127, -803.6], [148, -803.6], [153, -797], [147, -791.8], [132, -792.4], [124, -795.6], [110, -794], [96, -792.6], [88, -795.2], [74, -794.6]], shrubs: 0.2, tall: 1.1, step: 1.15 },
};
const inno = (list: Vec2[]): Vec2[] => list.map(([u, v]) => [INNO_X + u, INNO_Z + v]);
/** Beds with low shrubs. */
export const SHRUB_BEDS: Vec2[][] = [
  ...INNO_ISLANDS, ...INNO_FRONT.map(([x0, x1]): Vec2[] => [[x0 + 0.15, -851.1], [x1 - 0.15, -851.1], [x1 - 0.15, -845.6], [x0 + 0.15, -845.6]]), INNO_STRIP, inno([[-51.13, -18.27], [-49.54, -20.26], [-46.81, -18.44], [-43.7, -12.37], [-43.61, -2.67], [-39.6, -2.46], [-39.6, 18.31], [-41.17, 18.92], [-48.69, 16.32], [-50.46, 12.31]]),
  [[35, -911.6], [41.6, -911.6], [42.6, -897], [42, -878], [40.6, -866.6], [36.6, -867.4], [35, -880], [36.4, -895]], [[33.6, -849.6], [43.6, -849.6], [43.6, -846.6], [33.6, -846.2]],
  // Front of Bright Starts, and the bed at the corner of the drive and Hagey Boulevard
  [[241.6, -619.2], [262, -619.2], [262, -616.8], [241.6, -616.8]], [[33.2, -586], [36.4, -585], [38, -579.6], [36.6, -574], [33.4, -573.2]],
];
/** Broad junipers before the west end of innoTECH: place, half length and half width, height and turn. */
const JUNIPERS: [u: number, v: number, a: number, b: number, h: number, turn: number][] = [[-47.61, -10.1, 1.83, 0.78, 1.05, 0.92], [-46.47, -2.36, 2.08, 0.89, 1.23, 0.73], [-45.81, 5.87, 2.08, 0.9, 1.17, 0.62], [-42.79, 14.73, 1.53, 0.71, 0.9, 0.64], [-38.63, 22.1, 0.8, 0.6, 0.6, 0.18], [-34.32, 26.84, 0.8, 0.6, 0.6, 0.68], [-27.21, 26.6, 1.3, 0.5, 0.5, -0.13]];

const away = (x: number, z: number, [a, b]: Vec2, [c, d]: Vec2): number => { const u = c - a, v = d - b, t = Math.max(0, Math.min(1, ((x - a) * u + (z - b) * v) / (u * u + v * v || 1))); return Math.hypot(a + t * u - x, b + t * v - z); };
const edge = (x: number, z: number, ring: Vec2[]): number => ring.reduce((d, p, i) => Math.min(d, away(x, z, p, ring[(i + 1) % ring.length])), 99);
/** Whether tall grass covers the ground there. */
export const isWild = (x: number, z: number): boolean => Object.values(WILD).some(({ ring }) => inside(x, z, ring));

export function buildA22Planting(b: EastBuckets, world: WorldData, pavement: PavementIndex, terrain: Terrain, trunks: Vec2[]): Obstacle[] {
  MEADOW_PLANTS.length = 0;
  const stems = trunks.map(p => toSite(...p)), waters = (world.water ?? []).map(w => w.footprint.map(p => toSite(...p))).filter(r => r.some(([x, z]) => x > 150 && x < 400 && z > -1000 && z < -700));
  const wall = (x: number, z: number, room: number) => A22_WALLS.every(r => !inside(x, z, r) && edge(x, z, r) >= room) && WALLS.every(([p, q]) => away(x, z, p, q) >= room + 0.2);
  const paved = (x: number, z: number, room: number) => pavement.inPathMask(...site(x, z), MASK_ALL_PATHS, room) || onCourt(x, z) || onLot(x, z) || Array.from({ length: 8 }, (_, k): Vec2 => [x + room * Math.cos(k * Math.PI / 4), z + room * Math.sin(k * Math.PI / 4)]).some(q => onCourt(...q) || onLot(...q) || pavement.inParking(...site(...q)));
  const doors = DOORS.map(d => ({ p: doorPoint(d), q: doorPoint(d, 3.4), half: d.width / 2 + 0.6 }));
  const spots: [number, number, number][] = [...LAMPS.map(([x, z]): [number, number, number] => [x, z, 0.5]), ...BENCHES.map(([x, z]): [number, number, number] => [x, z, 1.4]), ...RACKS.map(([[x, z]]): [number, number, number] => [x, z, 3]), ...HYDRANTS.map(([x, z]): [number, number, number] => [x, z, 1]), ...[...BOXES, ...HATCHES].map(([x, z, w, d]): [number, number, number] => [x, z, Math.hypot(w, d) + 0.4]), ...BLOCKS.map(([x, z]): [number, number, number] => [x, z, 0.8]), ...PLANTERS.map(([x, z, r]): [number, number, number] => [x, z, r]), [...TOTEM, 1], [...DISC, 1.6], [...STONES_AT, 5]];
  const kept = (x: number, z: number, r: number) => spots.some(([u, v, w]) => Math.hypot(u - x, v - z) < w + r) || doors.some(({ p, q, half }) => away(x, z, p, q) < half + r) || away(x, z, ...SIGN) < 0.3 + r;
  const grid = new Map<string, [number, number, number][]>(), key = (x: number, z: number) => `${Math.floor(x / 3)},${Math.floor(z / 3)}`;
  const fits = (x: number, z: number, r: number, tight: number) => {
    for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (const [u, v, w] of grid.get(key(x + i * 3, z + j * 3)) ?? []) if (Math.hypot(u - x, v - z) < (w + r) * tight) return false;
    const [e, n] = site(x, z); return n < 901 && inA22(e, n) && !stems.some(([u, v]) => Math.hypot(u - x, v - z) < r + 0.4) && !kept(x, z, r) && !paved(x, z, r + 0.15) && wall(x, z, r + 0.25) && !waters.some(w => inside(x, z, w) || edge(x, z, w) < 1.2);
  };
  const put = (x: number, z: number, r: number, h: number, kind: "shrub" | "warm" | "yew" | "gold" | "grass" | "rust") => {
    const [e, n] = site(x, z), y = terrain.heightAt(e, n) - 0.05, k = Math.floor(chance(x, z, 8) * 15); grid.set(key(x, z), [...grid.get(key(x, z)) ?? [], [x, z, r]]); MEADOW_PLANTS.push([x, z, r, h]);
    if (kind === "shrub" || kind === "warm" || kind === "yew") addLeafyShrub(b, e, n, y, r, h, kind === "warm" ? WARM[k % 3] : kind === "yew" ? YEW[k % 3] : LEAVES[k % 5]); else drawMeadowPlant(b, e, n, y, r, h, kind, x, z);
  };
  /** Places on the shared grid inside an outline. */
  const over = (ring: Vec2[], step: number, use: (x: number, z: number) => void) => {
    const x0 = Math.min(...ring.map(p => p[0])), x1 = Math.max(...ring.map(p => p[0])), z0 = Math.min(...ring.map(p => p[1])), z1 = Math.max(...ring.map(p => p[1])), [fx, fz] = MEADOW_FROM;
    for (let i = Math.floor((x0 - fx) / step); i <= Math.ceil((x1 - fx) / step); i++) for (let j = Math.floor((z0 - fz) / step); j <= Math.ceil((z1 - fz) / step); j++) { const x = fx + (i + (chance(i, j, 1) - 0.5) * 0.7) * step, z = fz + (j + (chance(i, j, 2) - 0.5) * 0.7) * step; if (inside(x, z, ring)) use(x, z); }
  };
  for (const [u, v, a, c, h, turn] of JUNIPERS) for (const s of [-1, 0, 1]) { const x = INNO_X + u + Math.cos(turn) * a * 0.7 * s, z = INNO_Z + v - Math.sin(turn) * a * 0.7 * s; if (fits(x, z, c, 0.35)) put(x, z, c, h, "yew"); }
  for (const { ring, shrubs, tall, step = MEADOW_STEP } of Object.values(WILD)) {
    over(ring, 2.3, (x, z) => { if (chance(x, z, 4) > shrubs * (0.5 + waves(x, z))) return; const r = 0.8 + chance(x, z, 5) * 0.5; if (edge(x, z, ring) > r * 0.6 && fits(x, z, r, 0.8)) put(x, z, r, tall * (0.8 + chance(x, z, 6) * 0.6), chance(x, z, 7) < 0.16 ? "warm" : "shrub"); });
    over(ring, step, (x, z) => { const r = 0.5 + chance(x, z, 5) * 0.2, w = waves(x, z); if (edge(x, z, ring) > r * 0.5 && fits(x, z, r, 0.72)) put(x, z, r, tall * (0.55 + chance(x, z, 6) * 0.35), w > 0.68 ? "gold" : w < 0.3 ? "rust" : "grass"); });
  }
  // Clipped hedges in the strip between the lots of innoTECH
  for (const [x0, x1] of [[131.6, 135.4], [142.6, 149.2], [159.6, 162.8]]) for (let x = x0; x <= x1; x += 1.05) if (fits(x, -842.2, 1.1, 0.4)) put(x, -842.2, 1.1, 1.15, "yew");
  for (const ring of SHRUB_BEDS) over(ring, 1.7, (x, z) => { const r = 0.42 + chance(x, z, 5) * 0.28; if (edge(x, z, ring) > r + 0.08 && chance(x, z, 4) < 0.72 && fits(x, z, r, 1)) put(x, z, r, 0.55 + chance(x, z, 6) * 0.5, chance(x, z, 7) < 0.2 ? "warm" : "shrub"); });
  // Low grass on the island of the loop
  const [loopX, loopZ] = [166, -496.9]; over(LOOP_ISLAND.filter(([x]) => x < 167), 1.6, (x, z) => { const r = 0.42; if (Math.hypot(x - loopX, z - loopZ) < 7.6 && fits(x, z, r, 1)) put(x, z, r, 0.5, chance(x, z, 9) < 0.5 ? "grass" : "rust"); });
  return [];
}
