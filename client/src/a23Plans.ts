import type { Building, BuildingPart, Vec2, WorldData } from "@wc/shared";
import { plotPoint, type Plot } from "./a04Site";
import { site } from "./a05Site";
import { BURIED, type Plan, type Volume } from "./a14Plans";
import type { Terrain } from "./terrain";

// OpenText 1 and 2 with the bridge between them, their parking deck and the
// Accelerator Centre (A23). Each stands at an angle of its own and is laid out in
// its own axes: `u` runs east along the building, `v` south. Heights count from
// the floor at its main entrance.

export type Frame = "ot1" | "ot2" | "deck" | "acc";
export const FRAMES: Record<Frame, Plot> = {
  ot1: { x: -356.7, z: -920.2, angle: 0.4822 }, ot2: { x: -303.38, z: -852.5, angle: -0.1294 }, deck: { x: -238.8, z: -908.7, angle: -0.0075 }, acc: { x: -51.62, z: -820.71, angle: -0.0076 },
};
/** Level that heights are measured from, above sea level. */
export const DATUM: Record<Frame, number> = { ot1: 14.35, ot2: 14.75, deck: 13.55, acc: 14.62 };
/** A point of a building in plot metres. */
export const at = (f: Frame, u: number, v: number): Vec2 => plotPoint(FRAMES[f], u, v);
export const ringAt = (f: Frame, ring: Vec2[]): Vec2[] => ring.map(([u, v]) => at(f, u, v));
/** A place in the axes of a building. */
export const within = (f: Frame, [x, z]: Vec2): Vec2 => { const { x: a, z: b, angle } = FRAMES[f], c = Math.cos(angle), s = Math.sin(angle); return [(x - a) * c - (z - b) * s, (x - a) * s + (z - b) * c]; };
type Box = [u0: number, v0: number, u1: number, v1: number];
export const box = ([a, b, c, d]: Box): Vec2[] => [[a, b], [c, b], [c, d], [a, d]];

/** Points of a flat bow between two ends, bulging to the left of the way from `a` to `b` in a plan with south down. */
export function bow(a: Vec2, b: Vec2, sag: number, parts: number): Vec2[] {
  const dx = b[0] - a[0], dv = b[1] - a[1], half = Math.hypot(dx, dv) / 2, r = (half * half + sag * sag) / (2 * sag), most = Math.asin(half / r);
  const mid: Vec2 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], along: Vec2 = [dx / half / 2, dv / half / 2], out: Vec2 = [along[1], -along[0]];
  return Array.from({ length: parts + 1 }, (_, i): Vec2 => { const t = -most + 2 * most * i / parts, s = r * Math.sin(t), h = r * Math.cos(t) - (r - sag); return [mid[0] + along[0] * s + out[0] * h, mid[1] + along[1] * s + out[1] * h]; });
}

// ---- OpenText 1 ----
export const OT1: Box = [-22.96, -27.05, 22.96, 27.85];
/** The glazed fronts bulge between these ends, in as many flat panes. */
export const SOUTH_BOW = bow([13.2, OT1[3]], [-13.2, OT1[3]], 5.23, 11), WEST_BOW = bow([OT1[0], 18.15], [OT1[0], -17.73], 4.86, 10);
/** The entrance stands back in the middle three panes of the south front. */
export const ATRIUM = { from: 4, to: 7, deep: 0.86 };
export const OT1_RING: Vec2[] = [[OT1[0], OT1[1]], [OT1[2], OT1[1]], [OT1[2], OT1[3]], ...SOUTH_BOW, [OT1[0], OT1[3]], ...WEST_BOW];
/** Outline with a recess: some of its points step back into the building. */
const recess = (ring: Vec2[], line: Vec2[], from: number, to: number, deep: number): Vec2[] => {
  const a = line[from], b = line[to], l = Math.hypot(b[0] - a[0], b[1] - a[1]), back: Vec2 = [-(b[1] - a[1]) / l * deep, (b[0] - a[0]) / l * deep], i = ring.indexOf(a);
  const moved = line.slice(from, to + 1).map(([u, v]): Vec2 => [u + back[0], v + back[1]]);
  return [...ring.slice(0, i + 1), ...moved, ...ring.slice(i + to - from)];
};
const between = (line: Vec2[], from: number, to: number, deep: number): Vec2[] => { const r = recess(line, line, from, to, deep).slice(from + 1, to + 2); return [...line.slice(from, to + 1), ...r.reverse()]; };
export const OT1_BASE = recess(OT1_RING, SOUTH_BOW, ATRIUM.from, ATRIUM.to, ATRIUM.deep), OT1_OVER = between(SOUTH_BOW, ATRIUM.from, ATRIUM.to, ATRIUM.deep), ATRIUM_TOP = 11.07;
export const OT1_TOP = 12.64;
/** The floor below the entrance opens to the terraces by the pond. */
export const OT1_LOWER = -4.05;
export const OT1_SCREEN: Box = [-9.91, -11.32, 9.91, 13.88], OT1_SCREEN_TOP = 14.92;

// ---- OpenText 2 ----
export const OT2: Box = [-18.81, -28.43, 18.94, 28.89];
export const EAST_BOW = bow([OT2[2], -16.45], [OT2[2], 16.85], 2.03, 9), WEST_BOW_2 = bow([OT2[0], 16.85], [OT2[0], -16.45], 2.12, 9);
export const OT2_RING: Vec2[] = [[OT2[0], OT2[1]], [OT2[2], OT2[1]], ...EAST_BOW, [OT2[2], OT2[3]], [OT2[0], OT2[3]], ...WEST_BOW_2];
/** The entrance stands back in the middle pane of the east front. */
export const PORTAL = { from: 4, to: 5, deep: 0.95, top: 3.35 };
export const OT2_BASE = recess(OT2_RING, EAST_BOW, PORTAL.from, PORTAL.to, PORTAL.deep), OT2_OVER = between(EAST_BOW, PORTAL.from, PORTAL.to, PORTAL.deep);
export const OT2_TOP = 21.52, OT2_FLOORS = 5;
export const OT2_SCREEN: Box = [-10.43, -24.38, 10.43, 24.38], OT2_SCREEN_TOP = 23.25;

/** Glazed bridge from the south-east corner of OpenText 1 to the north-west corner of OpenText 2, in the axes of the first. */
export const LINK: Box = [17.72, 27.85, 21.32, 52.6], LINK_FROM = 7.39, LINK_TOP = 12.48;
export const LINK_PIERS = [30.65, 48.87], LINK_PIER: Vec2 = [1.62, 0.85];

// ---- The parking deck ----
export const DECK_EDGE = { left: -43.72, right: 43.48, north: -52.22, south: 51.76, /** The corner in the south-west stays open. */ notchU: -26.22, notchV: 17.23 };
export const DECK_RING: Vec2[] = [[DECK_EDGE.left, DECK_EDGE.north], [DECK_EDGE.right, DECK_EDGE.north], [DECK_EDGE.right, DECK_EDGE.south], [DECK_EDGE.notchU, DECK_EDGE.south], [DECK_EDGE.notchU, DECK_EDGE.notchV], [DECK_EDGE.left, DECK_EDGE.notchV]];
/** The ramp climbs from the north between two walls. */
export const RAMP = { left: -8.76, right: 8.56, foot: -39.18, crest: 16.38 };
export const DECK = { top: 3.56, under: 2.97, beam: 2.63, parapet: 4.74, thick: 0.265 };
/** Stair towers with a door on each level: outline, and the side of the door. */
export const TOWERS: { box: Box; low: "N" | "S" | "E" | "W"; high: "N" | "S" | "E" | "W" }[] = [
  { box: [7.78, -51.91, 11.61, -45.47], low: "N", high: "E" }, { box: [-43.4, 13.49, -37.08, 16.92], low: "S", high: "N" }, { box: [36.86, 48.04, 43.18, 51.43], low: "S", high: "N" },
];
export const TOWER_TOP = 7.14;

// ---- The Accelerator Centre ----
/** Ground floor, and the two storeys that stand over it on columns. */
export const ACC_BASE: Box = [-34.95, -17.9, 34.95, 17.94], ACC: Box = [-39.73, -20.73, 40.25, 20.96], ACC_UNDER = 4.61, ACC_ROOF = 14.64, ACC_TOP = 15.29;
const [A0, A1, A2, A3] = ACC, NICK = 1.3;
export const ACC_RING: Vec2[] = [[A0, A1 + NICK], [A0 + NICK, A1 + NICK], [A0 + NICK, A1], [A2 - NICK, A1], [A2 - NICK, A1 + NICK], [A2, A1 + NICK], [A2, A3 - NICK], [A2 - NICK, A3 - NICK], [A2 - NICK, A3], [A0 + NICK, A3], [A0 + NICK, A3 - NICK], [A0, A3 - NICK]];
/** Brick block with glazed corners on Hagey Boulevard. */
export const HAGEY: Box = [34.95, -9.96, 41.53, 9.96], HAGEY_TOP = 11.03, HAGEY_GLASS = 13.61;
/** Porch over the main entrance in the north, and the roof before the west door. */
export const PORCH: Box = [-8.5, -26.7, 8.5, -17.9], PORCH_FROM = 4.03, PORCH_TOP = 4.47, SIDE_ROOF: Box = [-44.7, -3.11, -34.95, 3.11], SIDE_FROM = 3.55, SIDE_TOP = 3.85;
export const COLUMNS: Vec2[] = [...Array.from({ length: 11 }, (_, i): Vec2 => [-37.9 + 7.615 * i, 19.38]), ...Array.from({ length: 11 }, (_, i): Vec2 => [-37.9 + 7.615 * i, -19.15]).filter(([u]) => Math.abs(u) > 10)];
export const DRUMS = [-22.89, 0.15, 23.18], DRUM_R = 8.72, DRUM_TOP = 17.15;

const volumes = (f: Frame, list: [r: Vec2[] | Box, to: number, from?: number][]): Volume[] => list.map(([r, to, from = BURIED]) => ({ ring: ringAt(f, typeof r[0] === "number" ? box(r as Box) : r as Vec2[]), from, to }));
const plan = (f: Frame, ring: Vec2[], list: Parameters<typeof volumes>[1]): Plan => ({ datum: DATUM[f], ring: ringAt(f, ring), volumes: volumes(f, list) });
export const OPENTEXT_1 = "w39277289", OPENTEXT_2 = "w306589249", ACCELERATOR = "w28196791", OPENTEXT_LINK = "a23-link";
export const A23_PLANS: Record<string, Plan> = {
  // The ground lies four metres lower at the pond, so the walls reach further down
  [OPENTEXT_1]: plan("ot1", OT1_BASE, [[OT1_BASE, OT1_TOP, -9], [OT1_OVER, OT1_TOP, ATRIUM_TOP]]), [OPENTEXT_2]: plan("ot2", OT2_BASE, [[OT2_BASE, OT2_TOP], [OT2_OVER, OT2_TOP, PORTAL.top]]),
  [OPENTEXT_LINK]: plan("ot1", box(LINK), [[LINK, LINK_TOP, LINK_FROM]]),
  [ACCELERATOR]: plan("acc", ACC_RING, [[ACC_BASE, ACC_UNDER + 0.2], [ACC_RING, ACC_TOP, ACC_UNDER], [HAGEY, HAGEY_TOP], [PORCH, PORCH_TOP, PORCH_FROM], [SIDE_ROOF, SIDE_TOP, SIDE_FROM]]),
};
export const A23_BUILDINGS = new Set(Object.keys(A23_PLANS));
/** Map outlines of the two equipment yards, which the fence and the plant inside it replace. */
export const A23_SHEDS = new Set(["w966269132", "w966269133"]);
/** Everything solid at the ground. */
export const A23_WALLS: Vec2[][] = Object.values(A23_PLANS).flatMap(({ volumes: list }) => list.filter(v => v.from <= BURIED).map(v => v.ring));

const mapped = (ring: Vec2[]): Vec2[] => {
  const out = ring.map(p => site(...p)), area = out.reduce((sum, [a, b], i) => { const [c, d] = out[(i + 1) % out.length]; return sum + a * d - c * b; }, 0);
  return area < 0 ? out.reverse() : out;
};
export function a23Buildings(world: WorldData): Building[] {
  const known = new Map(world.buildings.map(b => [b.id, b]));
  return [...world.buildings.filter(b => !A23_BUILDINGS.has(b.id) && !A23_SHEDS.has(b.id)), ...Object.entries(A23_PLANS).map(([id, { ring, volumes: list, datum }]): Building => {
    const old = known.get(id), parts: BuildingPart[] = list.map(v => ({ footprint: mapped(v.ring), height: v.to + datum, minHeight: v.from > BURIED ? Math.max(0, v.from + datum) : 0 }));
    return { kind: "office", ...old, id, name: old?.name ?? null, footprint: mapped(ring), holes: undefined, parts, height: Math.max(...list.map(v => v.to)) + datum, minHeight: list.every(v => v.from > BURIED) ? Math.min(...list.map(v => v.from)) + datum : undefined } as Building;
  })];
}
/** Heights of the solid parts, measured again from the finished ground. */
export function levelA23(buildings: Building[], terrain: Terrain): void {
  if (terrain.isFlat) return;
  for (const b of buildings) {
    const own = A23_PLANS[b.id]; if (!own || !b.parts) continue;
    const base = terrain.buildingStats(b).datumY;
    own.volumes.forEach((v, i) => { const part = b.parts![i]; part.height = v.to + own.datum - base; part.minHeight = v.from > BURIED ? Math.max(0.2, v.from + own.datum - base) : 0; });
    b.height = Math.max(...own.volumes.map(v => v.to)) + own.datum - base;
    if (b.minHeight !== undefined) b.minHeight = Math.min(...own.volumes.map(v => v.from)) + own.datum - base;
  }
}
