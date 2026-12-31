import type { Vec2 } from "@wc/shared";
import { site, toSite } from "../a05Site";
import { plantsA20 } from "../a20Site";
import { A21_WALLS, at, box, HOUSE, ringAt } from "../a21Plans";
import { a21Fields, DOORS, doorPoint, ISLAND, ISLAND_RING, onCourt, onLot, RACKS, STRIP } from "../a21Site";
import { MASK_ALL_PATHS, pointInRing as inside, type PavementIndex } from "../pavement";
import type { Terrain } from "../terrain";
import { addLeafyShrub } from "./a05Buildings";
import { color } from "./a05Shell";
import { GARDEN } from "./a21Brubacher";
import { BENCHES, LAMPS } from "./a21Grounds";
import { FENCES, STANDING } from "./a21Stadium";
import { POLES, SILO, UNITS } from "./a21Yard";
import type { EastBuckets, SurveyedTree, TreeKind } from "./eastShared";
import { chance, drawMeadowPlant, MEADOW_FROM, MEADOW_STEP, waves } from "./meadowKit";

// Green spaces round the Icefield, Warrior Field and Brubacher House (A21). The lawns are mown. Tall grass grows on the rough
// ground between the west fields and the gravel drive and along Columbia Street beside them, and bushes under the trees north
// of the arena. All of it is traced from the satellite picture (2026).

/** Plants of the last build: place, radius and height in plot metres. The checks read this. */
export const MEADOW_PLANTS: [x: number, z: number, r: number, h: number][] = [];
const LEAVES = [0x4c6b34, 0x5b7a37, 0x6d8140, 0x425f35, 0x74893f].map(color), WARM = [0x8a5a34, 0x9c7436, 0x7c4a3a].map(color);
type Spot = [x: number, z: number, kind: "b" | "p" | "s", h: number];
export const TREES: Spot[] = [
  // Round Brubacher House
  [-381.9, -775.4, "b", 6.5], [-386.8, -774, "b", 8], [-392.6, -771.4, "b", 12], [-398.3, -769.3, "b", 9], [-391.4, -741.6 - 3.6, "b", 12.5], [-366, -748.4, "b", 5], [-358.6, -743.6, "b", 9.5], [-350.6, -744.4, "b", 9.5], [-346.6, -757.6, "b", 6.5], [-354.6, -767.6, "b", 8.5], [-362, -757.6, "b", 8.5], [-363.4, -772.6, "s", 9],
  // South of its car park
  [-426.4, -741.6, "b", 12], [-414.4, -744.4, "b", 8.5],
  // Row along the east side of the gravel drive
  ...[[-750.4, 9], [-743, 10], [-735.4, 8.5], [-728.8, 8], [-722.4, 9.5], [-716, 7.5], [-709.4, 10], [-703.6, 9], [-697, 10.5], [-690.4, 9.5], [-684, 9], [-678, 8], [-671.4, 9], [-665, 8.5], [-658.6, 10], [-651, 10.5], [-644.6, 9], [-637, 9.5], [-630.4, 9], [-624, 10], [-617.4, 9]].map(([z, h], i): Spot => [-331.4 + (i * 7 % 5 - 2) * 0.35, z, i % 5 === 2 ? "b" : "s", h]),
  // West of the drive, and between it and the field
  [-359.6, -671.4, "s", 13], [-357.6, -661.6, "b", 9.5], [-361, -616.4, "b", 11], [-359.4, -590, "b", 9.5], [-338, -539, "b", 9], [-338, -519.6, "b", 6.5],
  // Spruces and willows on the bank along Columbia Street
  [-326, -482, "s", 9], [-316, -482, "s", 6.5], [-309.4, -480.9, "b", 6], [-303, -480.7, "b", 6.5], [-295.4, -480.9, "b", 6], [-286.4, -481.6, "s", 9], [-273.6, -481.4, "s", 9.5], [-262.6, -481.2, "s", 8.5], [-246.6, -481, "b", 6.5], [-236.6, -481.2, "s", 10.5], [-214, -481.4, "s", 9.5], [-207.4, -481.2, "s", 8], [-196.4, -481, "s", 9], [-190, -481, "b", 6], [-183.4, -481, "s", 9.5], [-175.6, -481, "s", 9], [-166.4, -480.7, "s", 8.5], [-153.4, -481, "s", 8.5], [-145.6, -482.4, "s", 9],
  // Round Lot W
  [-124.4, -537.4, "b", 7], [-123.6, -517.4, "b", 10], [-128.4, -510.6, "b", 9.5], [-127.4, -493.4, "b", 9], [-122, -486.4, "b", 9], [-105.6, -478.8, "b", 10.5], [-99.4, -479.2, "b", 9], [-77.6, -478.4, "b", 9], [-65.8, -478.6, "b", 6.5], [-59.4, -478.6, "b", 9.5], [-52, -478.9, "s", 6], [-27.6, -478.6, "b", 9], [-15.4, -488.6, "b", 9], [-14, -501.4, "b", 8.5], [-14.6, -514.6, "b", 8.5], [-16.6, -527, "b", 11],
  // Lawn between the fitness centre and Hagey Boulevard
  [-34.6, -543.2, "b", 10], [-27.6, -546, "b", 9.5], [-19.6, -546.8, "b", 9.5], [-20.4, -565.6, "b", 11], [-17.4, -575.4, "b", 10], [-27.6, -578.6, "b", 12], [-15.2, -586.4, "b", 12], [-21.8, -593.4, "b", 10.5], [-32.4, -567.6, "b", 9], [-31.4, -588.6, "b", 9.5],
  // Pines south of the third gym
  [-69.4, -555, "s", 6.5], [-65, -548.6, "s", 6], [-57.8, -549.2, "s", 7.5], [-70.6, -546.4, "s", 3.6],
  // Forecourt and the lawns north of it
  [-45, -600.8, "b", 5.5], [-73.2, -633.6, "b", 8.5], [-11.6, -624.6, "b", 9], [-166.4, -672.4, "s", 12], [-157.8, -680.2, "s", 12], [-162.4, -680.8, "s", 13],
  // West lawns up to the lake trail: pines beside the small field, willows and spruces north of the rugby field
  ...[[-494.4, -742, 9], [-493, -735, 8], [-492.4, -727, 9.5], [-491.6, -716, 9], [-491, -706, 10], [-491.6, -696, 9.5], [-492, -688, 10], [-493, -679, 9], [-494, -668.6, 9.5], [-494.6, -658.6, 10]].map(([x, z, h]): Spot => [x, z, "p", h]),
  [-507.4, -650.6, "b", 10], [-513.4, -653.4, "b", 9], [-489.6, -624.6, "b", 6.5], [-480.4, -617, "b", 6], [-478.4, -603.2, "s", 6.5], [-463.6, -571, "s", 11], [-457.8, -570, "s", 9], [-448.6, -573, "s", 10.5],
  [-558, -600, "b", 10], [-568, -580, "b", 7], [-558.4, -578, "b", 7], [-552, -587, "b", 6], [-550, -570.8, "s", 11], [-544.8, -571.4, "s", 12], [-534.8, -570.4, "s", 12], [-539.4, -581, "b", 11], [-531.4, -584.6, "b", 11.5], [-519, -590.4, "b", 9], [-512.4, -574, "s", 11.5], [-506.4, -571.4, "s", 12.5], [-499, -571.6, "s", 11.5], [-504.6, -581.6, "b", 12], [-497, -588, "b", 12.5],
  [-594, -560.4, "b", 7.5], [-609.6, -497.4, "b", 10.5], [-473.4, -749.4, "b", 8], [-456.8, -766.4, "b", 9], [-461.4, -755.6, "b", 9],
  // North of the lane to the lake
  [-446.4, -789, "b", 13], [-437.6, -800, "b", 13], [-427.4, -790.4, "b", 9], [-447.6, -799.4, "b", 11], [-411, -793.4, "b", 3.6], [-397.6, -787.6, "b", 9.5], [-386, -789.6, "b", 12.5], [-369.8, -787.2, "s", 12],
  // The wood north of the arena, below the part that belongs to Frank Tompa Drive
  [-120.4, -690.6, "b", 9], [-107.6, -686.4, "s", 13], [-99.6, -691.6, "b", 10], [-117, -678.6, "b", 11], [-109.6, -674.4, "b", 11.5], [-101.4, -678.6, "s", 11], [-102.4, -669.4, "b", 10], [-94, -685.6, "b", 9.5], [-92.4, -674.6, "b", 9.5], [-126.6, -671.6, "b", 7],
];
const KINDS: Record<Spot[2], TreeKind> = { b: "broad", p: "pine", s: "spruce" };
export const surveyedTrees = (): SurveyedTree[] => TREES.map(([x, z, k, h]) => { const [e, n] = site(x, z); return { e, n, kind: KINDS[k], h, note: "satellite" }; });

export const WILD: Record<string, { ring: Vec2[]; /** Share of shrubs among the tall grass. */ shrubs: number; tall: number; step?: number }> = {
  rough: { ring: [[-368.6, -549.4], [-358, -551.6], [-353.6, -546], [-351, -520], [-350.6, -492.4], [-360, -490.6], [-371.6, -490], [-367.4, -505], [-367.6, -530]], shrubs: 0.14, tall: 1 },
  verge: { ring: [[-457, -488.4], [-374, -488], [-358, -487], [-356.6, -481.4], [-457, -481.6]], shrubs: 0.06, tall: 0.9 },
  wood: { ring: [[-122, -692.6], [-88.6, -692.6], [-87.6, -668.4], [-99, -665], [-117.6, -666.4], [-121.4, -676], [-123.6, -688]], shrubs: 0.45, tall: 1.4 },
  // Weeds between the log rails in the large gravel lot
  strip: { ring: box(STRIP), shrubs: 0.1, tall: 0.7 },
};
/** Flower bed along the front of Brubacher House. */
export const FRONT_BED: Vec2[] = ringAt("brh", box([HOUSE[0] + 0.4, HOUSE[1] - 1.1, HOUSE[2] - 0.2, HOUSE[1]]));
const away = (x: number, z: number, [a, b]: Vec2, [c, d]: Vec2): number => { const u = c - a, v = d - b, t = Math.max(0, Math.min(1, ((x - a) * u + (z - b) * v) / (u * u + v * v || 1))); return Math.hypot(a + t * u - x, b + t * v - z); };
const edge = (x: number, z: number, ring: Vec2[]): number => ring.reduce((d, p, i) => Math.min(d, away(x, z, p, ring[(i + 1) % ring.length])), 99);
/** Whether tall grass covers the ground there. */
export const isWild = (x: number, z: number): boolean => Object.values(WILD).some(({ ring }) => inside(x, z, ring));

export function buildA21Planting(b: EastBuckets, pavement: PavementIndex, terrain: Terrain, trunks: Vec2[]): void {
  MEADOW_PLANTS.length = 0;
  const stems = trunks.map(p => toSite(...p)), fields = a21Fields().map(r => r.map(p => toSite(...p))), wall = (x: number, z: number, room: number) => A21_WALLS.every(r => !inside(x, z, r) && edge(x, z, r) >= room);
  const paved = (x: number, z: number, room: number) => pavement.inPathMask(...site(x, z), MASK_ALL_PATHS, room) || onCourt(x, z) || onLot(x, z) || Array.from({ length: 8 }, (_, k): Vec2 => [x + room * Math.cos(k * Math.PI / 4), z + room * Math.sin(k * Math.PI / 4)]).some(q => onCourt(...q) || onLot(...q) || pavement.inParking(...site(...q)));
  const doors = DOORS.map(d => ({ p: doorPoint(d), q: doorPoint(d, 3.4), half: d.width / 2 + 0.6 })), spots: [number, number, number][] = [...LAMPS.map(([x, z]): [number, number, number] => [x, z, 0.5]), ...BENCHES.map(([x, z]): [number, number, number] => [x, z, 1.4]), ...RACKS.map(([[x, z]]): [number, number, number] => [x, z, 3]), ...UNITS.map(({ x, z, w, d }): [number, number, number] => [x, z, Math.hypot(w, d) + 0.3]), ...GARDEN.map(([x, z]): [number, number, number] => [x, z, 2.2]), [...SILO.at, SILO.r + 0.3], ...POLES.map(([x, z]): [number, number, number] => [x, z, 0.5]), ...STANDING];
  const kept = (x: number, z: number, r: number) => spots.some(([u, v, w]) => Math.hypot(u - x, v - z) < w + r) || doors.some(({ p, q, half }) => away(x, z, p, q) < half + r) || FENCES.some(f => f.line.slice(1).some((q, i) => away(x, z, f.line[i], q) < r + 0.15)) || fields.some(f => inside(x, z, f) || edge(x, z, f) < r);
  const grid = new Map<string, [number, number, number][]>(), key = (x: number, z: number) => `${Math.floor(x / 3)},${Math.floor(z / 3)}`;
  const fits = (x: number, z: number, r: number, tight: number) => {
    for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (const [u, v, w] of grid.get(key(x + i * 3, z + j * 3)) ?? []) if (Math.hypot(u - x, v - z) < (w + r) * tight) return false;
    return !plantsA20(...site(x, z)) && !stems.some(([u, v]) => Math.hypot(u - x, v - z) < r + 0.4) && !kept(x, z, r) && !paved(x, z, r + 0.15) && wall(x, z, r + 0.25);
  };
  const put = (x: number, z: number, r: number, h: number, kind: "shrub" | "warm" | "gold" | "grass" | "rust") => {
    const [e, n] = site(x, z), y = terrain.heightAt(e, n) - 0.05, k = Math.floor(chance(x, z, 8) * 15); grid.set(key(x, z), [...grid.get(key(x, z)) ?? [], [x, z, r]]); MEADOW_PLANTS.push([x, z, r, h]);
    if (kind === "shrub" || kind === "warm") addLeafyShrub(b, e, n, y, r, h, kind === "warm" ? WARM[k % 3] : LEAVES[k % 5]); else drawMeadowPlant(b, e, n, y, r, h, kind, x, z);
  };
  const over = (ring: Vec2[], step: number, use: (x: number, z: number) => void) => {
    const x0 = Math.min(...ring.map(p => p[0])), x1 = Math.max(...ring.map(p => p[0])), z0 = Math.min(...ring.map(p => p[1])), z1 = Math.max(...ring.map(p => p[1])), [fx, fz] = MEADOW_FROM;
    for (let i = Math.floor((x0 - fx) / step); i <= Math.ceil((x1 - fx) / step); i++) for (let j = Math.floor((z0 - fz) / step); j <= Math.ceil((z1 - fz) / step); j++) { const x = fx + (i + (chance(i, j, 1) - 0.5) * 0.7) * step, z = fz + (j + (chance(i, j, 2) - 0.5) * 0.7) * step; if (inside(x, z, ring)) use(x, z); }
  };
  for (const { ring, shrubs, tall, step = MEADOW_STEP } of Object.values(WILD)) {
    over(ring, 2.3, (x, z) => { if (chance(x, z, 4) > shrubs * (0.5 + waves(x, z))) return; const r = 0.8 + chance(x, z, 5) * 0.5; if (edge(x, z, ring) > r * 0.6 && fits(x, z, r, 0.8)) put(x, z, r, tall * (0.8 + chance(x, z, 6) * 0.6), chance(x, z, 7) < 0.16 ? "warm" : "shrub"); });
    over(ring, step, (x, z) => { const r = 0.5 + chance(x, z, 5) * 0.2, w = waves(x, z); if (edge(x, z, ring) > r * 0.5 && fits(x, z, r, 0.72)) put(x, z, r, tall * (0.55 + chance(x, z, 6) * 0.35), w > 0.68 ? "gold" : w < 0.3 ? "rust" : "grass"); });
  }
  // Low bushes on the island before the lobby
  const spot = (x: number, z: number, r: number, h: number, warm: boolean) => { const [e, n] = site(x, z), y = terrain.heightAt(e, n) - 0.03; addLeafyShrub(b, e, n, y, r, h, warm ? WARM[1] : LEAVES[Math.floor(chance(x, z, 8) * 5)]); MEADOW_PLANTS.push([x, z, r, h]); };
  for (const [ring, count] of [[3.1, 12], [1.6, 6], [0, 1]] as const) for (let i = 0; i < count; i++) { const a = (i + 0.5) / count * Math.PI * 2, x = ISLAND.x + Math.cos(a) * ring, z = ISLAND.z + Math.sin(a) * ring; if (edge(x, z, ISLAND_RING) > 0.9) spot(x, z, 0.5 + chance(x, z, 5) * 0.15, 0.5 + chance(x, z, 6) * 0.3, i % 4 === 1); }
  // Flower bed along the front of Brubacher House, on both sides of the porch
  for (let u = HOUSE[0] + 0.8, i = 0; u < HOUSE[2] - 0.6; u += 0.85, i++) { const [x, z] = at("brh", u, HOUSE[1] - 0.72); if (fits(x, z, 0.36, 0.9)) spot(x, z, 0.36, 0.42 + chance(x, z, 6) * 0.14, i % 2 === 0); }
}
