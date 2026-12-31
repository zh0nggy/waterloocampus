import type { Building, BuildingPart, Vec2, WorldData } from "@wc/shared";
import { site } from "./a05Site";
import { arc, boxRing, BURIED, type Box, type Plan, type Volume } from "./a14Plans";
import type { Terrain } from "./terrain";

// The School of Optometry with the Waterloo Eye Institute, Bright Starts and
// innoTECH, on the east side of Hagey Boulevard (A22). All of them follow the
// campus grid, so outlines are plot metres [x, z]. Heights count from the datum
// of the building.

/** Level that heights are measured from, above sea level. */
export const VALLEY = 6.1, INNO_DATUM = 14.6;
export const OPTOMETRY = "w43250638", BRIGHT_STARTS = "w368656349", STATION = "w883462121", INNOTECH = "w170097693";

/** A box with round corners, by the radius of each: north-west, north-east, south-east and south-west. */
export const rounded = ([a, b, c, d]: Box, [nw, ne, se, sw]: [number, number, number, number], steps = 5): Vec2[] => {
  const turn = (x: number, z: number, r: number, from: number, corner: Vec2): Vec2[] => r ? arc(x, z, r, from, from + 90, steps) : [corner];
  return [...turn(a + nw, b + nw, nw, 180, [a, b]), ...turn(c - ne, b + ne, ne, 270, [c, b]), ...turn(c - se, d - se, se, 0, [c, d]), ...turn(a + sw, d - sw, sw, 90, [a, d])];
};

// ---- School of Optometry ----
/** Glazed wing along Columbia Street, its limb to the west entrance and the lobby at the drop-off loop. */
export const WING = { hall: [71.32, -510.28, 141.64, -489.67] as Box, limb: [66.87, -516.57, 103.61, -510.28] as Box, lobby: [129.03, -517.46, 141.64, -510.28] as Box, eaves: 7.34, top: 7.73 };
/** Sunken court between the wing and the brick block, with its paving. */
export const SCHOOL_COURT: Box = [103.61, -517.46, 129.03, -510.28], COURT_LEVEL = 3.5;
/** Brick block with the octagon on its roof. Its upper floors stand out in the south-east. */
export const BLOCK = { over: [108.78, -566.31, 157.31, -517.46] as Box, from: 7.03, top: 15.55, r: 1.82 };
/** Its ground floor, with the open corner below the upper floors in the south-east. */
export const BLOCK_FOOT: Vec2[] = [...rounded([108.78, -566.31, 155.5, -517.46], [BLOCK.r, 0, 0, BLOCK.r]).slice(0, 7), [155.5, -520.43], [149.4, -520.43], [149.4, -517.46], ...rounded([108.78, -566.31, 155.5, -517.46], [BLOCK.r, 0, 0, BLOCK.r]).slice(8)];
export const OCTAGON: Vec2[] = [[128.9, -553.3], [136.7, -553.3], [144.5, -545.5], [144.5, -537.6], [136.7, -529.9], [128.9, -529.9], [121.1, -537.6], [121.1, -545.5]];
export const OCTAGON_TOP = 19.68;
/** Lower block in the north with the neck and the link that join it to the brick block, and its recessed entrance. */
export const NORTH_BLOCK = { hall: [105.53, -592.77, 150.48, -582.5] as Box, step: 107, stepTo: -570.55, neck: 110.23, link: [150.48, -569.19, 164.65, -559.24] as Box, top: 11.56, r: 1.35, porch: [107.3, -592.77, 113.88, -590.36] as Box, porchTop: 7.35 };
const northRing = (porch: boolean): Vec2[] => {
  const { hall: [a, b, , d], step, stepTo, neck, link, r, porch: [p, , q, back] } = NORTH_BLOCK, round = rounded(NORTH_BLOCK.hall, [r, r, 0, 0]);
  return [...round.slice(0, 6), ...(porch ? [[p, b], [p, back], [q, back], [q, b]] as Vec2[] : []), ...round.slice(6, 12), [link[0], link[1]], [link[2], link[1]], [link[2], link[3]], [155.5, link[3]], [155.5, BLOCK.over[1]], [neck, BLOCK.over[1]], [neck, stepTo], [step, stepTo], [step, d], [a, d]];
};
export const NORTH_LOW = northRing(true), NORTH_UP = northRing(false);
/** Waterloo Eye Institute, and the canopy over its forecourt. */
export const EYE = { hall: [155.5, -559.24, 187.66, -520.43] as Box, top: 7.75, canopy: [163.04, -520.43, 188.45, -514.16] as Box, canopyFrom: 6, canopyTop: 7.92, /** The doors stand back here. */ porch: [165.13, -522.11, 172.74, -520.43] as Box, porchTop: 3.92 };
export const COLUMNS: [x: number, z: number, r: number, top: number][] = [[149.95, -518.68, 0.27, 7.03], [156.31, -518.64, 0.27, 7.03], [176.41, -515.96, 0.36, 7]];
const E = EYE, N = NORTH_BLOCK, B = BLOCK, W = WING, [EX0, EZ0, EX1, EZ1] = EYE.hall, [PX0, PZ0, PX1] = EYE.porch;
export const EYE_LOW: Vec2[] = [[EX0, EZ0], [EX1, EZ0], [EX1, EZ1], [PX1, EZ1], [PX1, PZ0], [PX0, PZ0], [PX0, EZ1], [EX0, EZ1]];
const SCHOOL_RING: Vec2[] = [
  ...NORTH_UP.slice(0, 14), [N.link[2], EZ0], [EX1, EZ0], [EX1, EZ1], [149.4, EZ1], [149.4, B.over[3]], [W.hall[2], B.over[3]], [W.hall[2], W.hall[3]], [W.hall[0], W.hall[3]],
  [W.hall[0], W.limb[3]], [W.limb[0], W.limb[3]], [W.limb[0], W.limb[1]], [W.limb[2], W.limb[1]], [W.limb[2], B.over[3]], ...rounded([108.78, -566.31, 155.5, -517.46], [B.r, 0, 0, B.r]).slice(8), [B.over[0], B.over[1]], ...NORTH_UP.slice(-5),
];

// ---- Bright Starts ----
/** White walls of one storey round the two halves, and the stretches where they stand higher: [outline side, from, to]. */
export const BRIGHT_RING: Vec2[] = [
  [195.83, -653.29], [202.62, -653.29], [202.62, -655.23], [205.18, -655.23], [205.18, -653.29], [236.59, -653.29], [236.59, -647.41], [237.79, -647.41], [237.79, -642.35], [273.13, -642.35], [273.13, -628.25], [268.01, -628.25], [268.01, -619.66],
  [261.28, -619.66], [261.28, -617.81], [258.46, -617.81], [258.46, -619.66], [234.91, -619.66], [234.91, -622.88], [227.5, -622.88], [227.5, -619.66], [226.96, -619.66], [226.96, -632.07], [205.18, -632.07], [205.18, -630.46], [202.62, -630.46], [202.62, -632.07], [195.83, -632.07],
];
export const BRIGHT_TOP = 5.72, BRIGHT_FLOOR = 1.2;
/** The roof runs on over the recessed entrance. */
export const BRIGHT_PORCH: Box = [227.5, -622.88, 234.91, -619.66], PORCH_HEAD = 4.64;
/** Roofs over the doors to both yards, on posts. */
export const YARD_ROOFS: Box[] = [[191.48, -652.73, 195.83, -648.05], [191.48, -638.33, 195.83, -633.18], [273.13, -638.75, 277.35, -631.31]];

// ---- innoTECH ----
export const INNO_X = 84.69, INNO_Z = -820.2;
/** A box round the middle of the building. */
export const inno = (a: number, b: number, c: number, d: number): Box => [INNO_X + a, INNO_Z + b, INNO_X + c, INNO_Z + d];
export const INNO = { core: inno(-37.35, -18.25, 37.35, 18.31), front: inno(-29.6, 18.31, 29.6, 19.72), upper: inno(-38.39, -21.05, 38.39, 21.05), ends: inno(-39.49, -19.53, 39.49, 19.53), head: 4.16, roof: 13.86, top: 15.03, canopy: inno(-8.87, -26.28, 8.87, -18.25), canopyFrom: 3.52, canopyTop: 3.97 };
/** Rings round the machines on the roof: distance from the middle along the building. */
export const FANS = [-22.78, 0, 22.78], FAN_R = 8.83, FAN_TOP = 16.53;
const I = INNO;

// ---- The hut beside the light rail ----
export const STATION_RING: Vec2[] = [[309.9, -521.7], [314.3, -521.1], [312.5, -506.9], [308.1, -507.4]], STATION_DATUM = 5;

const boxed = (r: Vec2[] | Box): Vec2[] => typeof r[0] === "number" ? boxRing(r as Box) : r as Vec2[];
const volumes = (list: [r: Vec2[] | Box, to: number, from?: number][]): Volume[] => list.map(([r, to, from = BURIED]) => ({ ring: boxed(r), from, to }));
export const A22_PLANS: Record<string, Plan> = {
  [OPTOMETRY]: { datum: VALLEY, ring: SCHOOL_RING, volumes: volumes([
    [W.hall, W.top], [W.limb, W.top], [W.lobby, W.top], [SCHOOL_COURT, COURT_LEVEL], [BLOCK_FOOT, B.from], [rounded(B.over, [B.r, B.r, B.r, B.r]), B.top, B.from], [OCTAGON, OCTAGON_TOP, B.top - 0.3],
    // The recesses of the entrances stay open below
    [NORTH_LOW, N.porchTop], [NORTH_UP, N.top, N.porchTop], [EYE_LOW, E.porchTop], [E.hall, E.top, E.porchTop], [E.canopy, E.canopyTop, E.canopyFrom],
  ]) },
  [BRIGHT_STARTS]: { datum: VALLEY, ring: BRIGHT_RING, volumes: volumes([[BRIGHT_RING, BRIGHT_TOP + 0.5], [BRIGHT_PORCH, BRIGHT_TOP + 0.5, PORCH_HEAD], ...YARD_ROOFS.map((r): [Box, number, number] => [r, 5.11, 4.64])]) },
  [INNOTECH]: { datum: INNO_DATUM, ring: [[I.core[0], I.core[1]], [I.core[2], I.core[1]], [I.core[2], I.core[3]], [I.front[2], I.core[3]], [I.front[2], I.front[3]], [I.front[0], I.front[3]], [I.front[0], I.core[3]], [I.core[0], I.core[3]]], volumes: volumes([[I.core, I.head], [I.front, I.head], [I.upper, I.top, I.head], [I.ends, I.top, I.head], [I.canopy, I.canopyTop, I.canopyFrom]]) },
  [STATION]: { datum: STATION_DATUM, ring: STATION_RING, volumes: volumes([[STATION_RING, 3.1]]) },
};
export const A22_BUILDINGS = new Set(Object.keys(A22_PLANS));
/** Everything solid at the ground. */
export const A22_WALLS: Vec2[][] = Object.values(A22_PLANS).flatMap(({ volumes: list }) => list.filter(v => v.from <= BURIED).map(v => v.ring));

const mapped = (ring: Vec2[]): Vec2[] => {
  const out = ring.map(p => site(...p)), area = out.reduce((sum, [a, b], i) => { const [c, d] = out[(i + 1) % out.length]; return sum + a * d - c * b; }, 0);
  return area < 0 ? out.reverse() : out;
};
export function a22Buildings(world: WorldData): Building[] {
  const known = new Map(world.buildings.map(b => [b.id, b]));
  return [...world.buildings.filter(b => !A22_BUILDINGS.has(b.id)), ...Object.entries(A22_PLANS).map(([id, { ring, volumes: list, datum }]): Building => {
    const old = known.get(id), parts: BuildingPart[] = list.map(v => ({ footprint: mapped(v.ring), height: v.to + datum, minHeight: v.from > BURIED ? Math.max(0, v.from + datum) : 0 }));
    return { kind: "academic", ...old, id, name: old?.name ?? null, footprint: mapped(ring), holes: undefined, parts, height: Math.max(...list.map(v => v.to)) + datum, minHeight: undefined } as Building;
  })];
}
/** Heights of the solid parts, measured again from the finished ground. */
export function levelA22(buildings: Building[], terrain: Terrain): void {
  if (terrain.isFlat) return;
  for (const b of buildings) {
    const own = A22_PLANS[b.id]; if (!own || !b.parts) continue;
    const base = terrain.buildingStats(b).datumY;
    own.volumes.forEach((v, i) => { const part = b.parts![i]; part.height = v.to + own.datum - base; part.minHeight = v.from > BURIED ? Math.max(0.2, v.from + own.datum - base) : 0; });
    b.height = Math.max(...own.volumes.map(v => v.to)) + own.datum - base;
  }
}
