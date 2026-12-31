import type { Building, BuildingPart, Vec2, WorldData } from "@wc/shared";
import { plotPoint, type Plot } from "./a04Site";
import { site } from "./a05Site";
import { BURIED, type Plan, type Volume } from "./a14Plans";
import type { Terrain } from "./terrain";

// The Columbia Icefield, the Field House and Brubacher House (A21). The sports buildings follow the campus grid, so their
// outlines are in plot metres: x runs east, z south. Brubacher House and its shed stand at an angle and have axes of their own.

export type Frame = "main" | "brh" | "shed";
/** The shed beside the house has a pitched roof whose ridge runs along its first axis. */
export const FRAMES: Record<Frame, Plot> = { main: { x: 0, z: 0, angle: 0 }, brh: { x: -375.78, z: -756.45, angle: -0.216 }, shed: { x: -402.98, z: -754.2, angle: -0.208 } };
/** Level that heights are measured from, above sea level. */
export const DATUM: Record<Frame, number> = { main: 10.38, brh: 13.4, shed: 11.55 };
export const at = (f: Frame, u: number, v: number): Vec2 => plotPoint(FRAMES[f], u, v);
export const ringAt = (f: Frame, ring: Vec2[]): Vec2[] => ring.map(([u, v]) => at(f, u, v));
export type Box = [x0: number, z0: number, x1: number, z1: number];
export const box = ([a, b, c, d]: Box): Vec2[] => [[a, b], [c, b], [c, d], [a, d]];

// ---- Field House ----
export const FH: Box = [-284.34, -647.6, -179.14, -591.08], FH_TOP = 20.91, FH_PLINTH = 4.4;
/** Gold entrance block at the south-east corner. Its doors stand back in the south front. */
export const GOLD: Box = [-201.08, -598.38, -171.82, -584.46], GOLD_TOP = 15.99;
export const GOLD_NICHE = { x0: -200.28, x1: -194.13, deep: 1, top: 6.79 };
const FH_RING: Vec2[] = [[FH[0], FH[1]], [FH[2], FH[1]], [FH[2], GOLD[1]], [GOLD[2], GOLD[1]], [GOLD[2], GOLD[3]], [GOLD_NICHE.x1, GOLD[3]], [GOLD_NICHE.x1, GOLD[3] - GOLD_NICHE.deep], [GOLD_NICHE.x0, GOLD[3] - GOLD_NICHE.deep], [GOLD_NICHE.x0, GOLD[3]], [GOLD[0], GOLD[3]], [GOLD[0], FH[3]], [FH[0], FH[3]]];

// ---- Icefield ----
/** The arena is an octagon under a two-pitched roof: eaves, the bend in the slope, and the ridge. */
export const ARENA: Vec2[] = [[-156.92, -658.76], [-102.5, -658.76], [-95.87, -652.13], [-95.87, -630.87], [-102.5, -624.24], [-156.92, -624.24], [-163.55, -630.87], [-163.55, -652.13]], ARENA_TOP = 8.72;
const octagon = (x0: number, x1: number, z0: number, z1: number, cut: number): Vec2[] => [[x0 + cut, z0], [x1 - cut, z0], [x1, z0 + cut], [x1, z1 - cut], [x1 - cut, z1], [x0 + cut, z1], [x0, z1 - cut], [x0, z0 + cut]];
export const EAVES = octagon(-164, -95.42, -659.22, -623.78, 6.82), BEND = octagon(-159.64, -99.78, -653.61, -629.39, 5.24), RIDGE: [Vec2, Vec2] = [[-150.46, -641.5], [-108.96, -641.5]], EAVES_Y = 8.56, BEND_Y = 12.32, RIDGE_Y = 16.38;
/** Low brick wings round the south side of the arena, with the concourse along the south front and the lobby in the east. */
export const LOW_TOP = 8.6;
export const LOW: Vec2[] = [[-163.55, -632.06], [-168.91, -626.7], [-161.89, -619.68], [-152.46, -619.66], [-152.46, -616.49], [-143.07, -616.49], [-139.22, -612.68], [-139.22, -610.62], [-159.76, -610.62], [-162, -610.62], [-166.42, -610.62], [-166.42, GOLD[1]], [GOLD[2], GOLD[1]], [-171.82, -593.22], [-122.48, -593.22], [-92.44, -593.22], [-89.02, -604.02], [-89.02, -621.05], [-83.71, -621.05], [-83.71, -640.96], [-87.13, -640.96], [-87.13, -643.39], [-95.87, -652.13], [-95.87, -640], [-163.55, -640]];
/** Glazed front of the lobby, from the arena wall to the corridor. The main doors stand in its middle side. */
export const LOBBY_FRONT: Vec2[] = [[-89.02, -604.02], [-88.4, -602.4], [-84.7, -598.6], [-83, -597.15], [-79.77, -596.56]], LOBBY_TOP = 9.3;
export const LOBBY: Vec2[] = [[-92.44, -593.22], [-92.44, -621.05], [-89.02, -621.05], ...LOBBY_FRONT, [-76.12, -596.56], [-76.12, -593.22]];
export const LOBBY_ROOF: Vec2[] = [[-93.62, -622.17], [-86.5, -622.17], [-86.5, -605.4], [-82.9, -600.7], [-78.8, -599], [-78.8, -592.98], [-88, -592.98], [-93.6, -599.5]];
export const VESTIBULE: Box = [-129.21, -593.22, -125.89, -590.29], GYM: Box = [-122.48, -593.22, -92.44, -555.86], GYM_TOP = 13.02, LEAN: Box = [-126.05, -589.73, -122.48, -566.86], LEAN_TOP = 8.55;
export const LINK: Box = [-92.44, -593.22, -89.15, -554.64], LINK_TOP = 8.9, MIDDLE: Box = [-89.15, -593.22, -76.12, -562.82], STUDIO: Box = [-89.15, -562.82, -76.74, -548.94], STUDIO_TOP = 7.57;
export const CORRIDOR: Box = [-79.77, -596.56, -52.44, -593.22], CORRIDOR_TOP = 8.6, GYM3: Box = [-76.12, -593.22, -56.61, -562.82], GYM3_TOP = 13.99, GYM3_BRICK = 10.57, FITNESS: Box = [-56.61, -593.22, -37.68, -562.82], FITNESS_TOP = 10.66, ANNEX: Box = [-59.72, -562.82, -50.31, -557.71], ANNEX_TOP = 8.63;
/** The outline of all of it together. */
const CIF_RING: Vec2[] = [ARENA[0], ARENA[1], ARENA[2], [-87.13, -643.39], [-87.13, -640.96], [-83.71, -640.96], [-83.71, -621.05], [-89.02, -621.05], ...LOBBY_FRONT, [-52.44, -596.56], [-52.44, -593.22], [-37.68, -593.22], [-37.68, -562.82], [-50.31, -562.82], [-50.31, -557.71], [-59.72, -557.71], [-59.72, -562.82], [-76.74, -562.82], [-76.74, -548.94], [-89.15, -548.94], [-89.15, -554.64], [-92.44, -554.64], [-92.44, -555.86], [-122.48, -555.86], [-122.48, -566.86], [-126.05, -566.86], [-126.05, -589.73], [-122.48, -589.73], [-122.48, -593.22], [-125.89, -593.22], [-125.89, -590.29], [-129.21, -590.29], [-129.21, -593.22], ...LOW.slice(0, 14).reverse(), ARENA[7]];

export const PRESS: Box = [-233.4, -583.4, -230.2, -579.7], PRESS_TOP = 7.01;

// ---- Brubacher House ----
export const HOUSE: Box = [-6.045, -5.247, 6.045, 5.247], HOUSE_EAVE = 6.17, HOUSE_RIDGE = 8.78, HOUSE_FLOOR = 0.6, CELLAR = -1.884;
export const SHED: Box = [-2.19, -2.19, 2.19, 2.19], SHED_EAVE = 2.36, SHED_RIDGE = 3.67;
export const OLD_SHED: Box = [-436.8, -766.8, -431.8, -763.3], OLD_SHED_FLOOR = 0.1, OLD_SHED_EAVE = 2.3;

const volumes = (f: Frame, list: [r: Vec2[] | Box, to: number, from?: number][]): Volume[] => list.map(([r, to, from = BURIED]) => ({ ring: ringAt(f, typeof r[0] === "number" ? box(r as Box) : r as Vec2[]), from, to }));
const plan = (f: Frame, ring: Vec2[], list: Parameters<typeof volumes>[1]): Plan => ({ datum: DATUM[f], ring: ringAt(f, ring), volumes: volumes(f, list) });
export const FIELD_HOUSE = "w692358718", ICEFIELD = "w43250639", PRESS_BOX = "w726382521", BRUBACHER = "w141711583", FARM_SHED = "w727611561", LOT_SHED = "w727611560";
export const A21_PLANS: Record<string, Plan> = {
  [FIELD_HOUSE]: plan("main", FH_RING, [[FH, FH_TOP], [[[GOLD[0], FH[3]], [GOLD[0], GOLD[3]], [GOLD_NICHE.x0, GOLD[3]], [GOLD_NICHE.x0, GOLD[3] - GOLD_NICHE.deep], [GOLD_NICHE.x1, GOLD[3] - GOLD_NICHE.deep], [GOLD_NICHE.x1, GOLD[3]], [GOLD[2], GOLD[3]], [GOLD[2], GOLD[1]], [FH[2], GOLD[1]], [FH[2], FH[3]]], GOLD_TOP], [[GOLD_NICHE.x0, GOLD[3] - GOLD_NICHE.deep, GOLD_NICHE.x1, GOLD[3]], GOLD_TOP, GOLD_NICHE.top]]),
  [ICEFIELD]: plan("main", CIF_RING, [[ARENA, ARENA_TOP], [BEND, BEND_Y, ARENA_TOP - 0.1], [[-150.46, -645, -108.96, -638], RIDGE_Y - 1, BEND_Y - 0.1], [LOW, LOW_TOP], [LOBBY, LOBBY_TOP], [VESTIBULE, LOW_TOP], [GYM, GYM_TOP], [LEAN, LEAN_TOP], [LINK, LINK_TOP], [MIDDLE, LINK_TOP], [STUDIO, STUDIO_TOP], [CORRIDOR, CORRIDOR_TOP], [GYM3, GYM3_TOP], [FITNESS, FITNESS_TOP], [ANNEX, ANNEX_TOP]]),
  [PRESS_BOX]: plan("main", box(PRESS), [[PRESS, PRESS_TOP]]),
  [BRUBACHER]: plan("brh", box(HOUSE), [[HOUSE, HOUSE_EAVE], [[-6.045, -2.6, 6.045, 2.6], 7.5, HOUSE_EAVE - 0.1]]),
  [FARM_SHED]: plan("shed", box(SHED), [[SHED, SHED_EAVE + 0.5]]),
  [LOT_SHED]: plan("main", box(OLD_SHED), [[OLD_SHED, OLD_SHED_FLOOR + OLD_SHED_EAVE + 0.5]]),
};
export const A21_BUILDINGS = new Set(Object.keys(A21_PLANS));
/** Everything solid at the ground. */
export const A21_WALLS: Vec2[][] = Object.values(A21_PLANS).flatMap(({ volumes: list }) => list.filter(v => v.from <= BURIED).map(v => v.ring));

const mapped = (ring: Vec2[]): Vec2[] => {
  const out = ring.map(p => site(...p)), area = out.reduce((sum, [a, b], i) => { const [c, d] = out[(i + 1) % out.length]; return sum + a * d - c * b; }, 0);
  return area < 0 ? out.reverse() : out;
};
export function a21Buildings(world: WorldData): Building[] {
  const known = new Map(world.buildings.map(b => [b.id, b]));
  return [...world.buildings.filter(b => !A21_BUILDINGS.has(b.id)), ...Object.entries(A21_PLANS).map(([id, { ring, volumes: list, datum }]): Building => {
    const parts: BuildingPart[] = list.map(v => ({ footprint: mapped(v.ring), height: v.to + datum, minHeight: v.from > BURIED ? Math.max(0, v.from + datum) : 0 }));
    return { kind: "athletic", name: null, ...known.get(id), id, footprint: mapped(ring), holes: undefined, parts, height: Math.max(...list.map(v => v.to)) + datum } as Building;
  })];
}
/** Heights of the solid parts, measured again from the finished ground. */
export function levelA21(buildings: Building[], terrain: Terrain): void {
  if (terrain.isFlat) return;
  for (const b of buildings) {
    const own = A21_PLANS[b.id]; if (!own || !b.parts) continue;
    const base = terrain.buildingStats(b).datumY;
    own.volumes.forEach((v, i) => { const part = b.parts![i]; part.height = v.to + own.datum - base; part.minHeight = v.from > BURIED ? Math.max(0.2, v.from + own.datum - base) : 0; });
    b.height = Math.max(...own.volumes.map(v => v.to)) + own.datum - base;
  }
}
