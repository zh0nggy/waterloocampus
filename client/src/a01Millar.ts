import type { Vec2 } from "@wc/shared";
import type { GradeZone } from "./a05Grade";
import { toSite } from "./a05Site";
import { front } from "./a01Access";
import { pointInRing } from "./pavement";
import type { Obstacle } from "./collision";
import type { Terrain } from "./terrain";

// Claudette Millar Hall's outdoor levels: the corner steps and doubled-back
// ramp at the front (Street View, October 2020) and the garden terrace behind
// it (Hanzpo campus, December 2026). The pavement mesh, walking height, rails
// and collisions all use these surfaces.

/** Garden frame: s runs along the glass wall towards Waterloo Court, d out from it. */
export const garden = (s: number, d: number): Vec2 => [599.2 + 0.647 * s + 0.7626 * d, -9.31 - 0.7626 * s + 0.647 * d];

/** Lobby floor and the garden terrace a little below it. */
export const LOBBY = 2.82, TERRACE = 2.4;
export const FRONT = { edge: -2.9, side: -5, right: 5.4, left: -1.6, tread: 0.33, risers: 9, foot: 1.335 };
export const RAMP = { outer: [-5.2, -3.9], inner: [-2.9, -1.4], toe: 1.4, turn: 9.7, end: 11.2 } as const;
export const DECK = { start: 4.5, end: 25.5, depth: 4.6, centre: 9.4, radius: 8.6, run: 1.55, kerb: 0.45, rise: 0.17 };
/** Concrete between the loading lane and the terrace. It stops at the brick. */
export const LANDING: Vec2[] = [garden(-1.2, 0.07), garden(DECK.start, 0.07), garden(DECK.start, 4.5), garden(1.2, 4.5), garden(-1.2, 2)];
const MID = (LOBBY + FRONT.foot) / 2;

export type Finish = "slab" | "edge" | "lawn" | "soil";
export interface Slab { ring: Vec2[]; level: (e: number, n: number) => number; finish: Finish }

const box = (u0: number, v0: number, u1: number, v1: number): Vec2[] => [front(u0, v0), front(u1, v0), front(u1, v1), front(u0, v1)];
const flat = (ring: Vec2[], y: number, finish: Finish = "slab"): Slab => ({ ring, level: () => y, finish });
/** Along v in the front frame, from [v, level] to [v, level]. */
const sloped = (ring: Vec2[], [v0, y0]: Vec2, [v1, y1]: Vec2, finish: Finish = "slab"): Slab => ({
  ring, finish, level: (e, n) => {
    const v = (e - 540.7) * 0.6251 + (n + 12.3) * 0.7805;
    return y0 + (y1 - y0) * Math.max(0, Math.min(1, (v - v0) / (v1 - v0)));
  },
});

const clamp = (t: number) => Math.max(0, Math.min(1, t));
const smooth = (t: number) => clamp(t) ** 2 * (3 - 2 * clamp(t));

const arcPoint = (r: number, deg: number): Vec2 => {
  const a = deg * Math.PI / 180;
  return garden(DECK.centre + r * Math.sin(a), DECK.depth + r * Math.cos(a));
};
/** Lawn around the foot of the grass steps, by the angle swung from the uphill side. */
const lawnLevel = (angle: number) => 2.3 + (1.68 - 2.3) * smooth((angle - 2) / 34) - 0.14 * clamp((angle - 55) / 35);
/** Quarter ring around the terrace, swinging from the lawn side round to Waterloo Court. */
const arc = (r0: number, r1: number, from = 0): Vec2[] => {
  const angles = [from, ...Array.from({ length: 19 }, (_, i) => i * 5).filter(a => a > from + 0.5)];
  const outer = angles.map(a => arcPoint(r1, a)).reverse();
  return r0 ? [...outer, ...angles.map(a => arcPoint(r0, a))] : [...outer, garden(DECK.centre, DECK.depth)];
};

export const stepLevel = (k: number) => LOBBY - k * (LOBBY - FRONT.foot) / FRONT.risers;

function slabs(): Slab[] {
  const { edge, side, right, left, tread, risers } = FRONT, { outer, inner, toe, turn, end } = RAMP;
  const all: Slab[] = [flat(box(edge, side, right, toe - 0.2), LOBBY)];
  // The steps wrap the corner and die against the brick on the right.
  for (let k = 1; k < risers; k++) {
    const a = tread * (k - 1), b = tread * k, y = stepLevel(k);
    all.push(flat(box(edge - b, side - b, right + b, side - a), y), flat(box(edge - b, side - a, edge - a, left), y),
      flat(box(right + a, side - a, right + b, -4.93), y));
  }
  all.push(
    sloped(box(inner[0], toe - 0.2, inner[1], turn), [toe - 0.2, LOBBY], [turn, MID]),
    flat(box(outer[0], turn, inner[1], end), MID),
    sloped(box(outer[0], toe, outer[1], turn), [toe, FRONT.foot + 0.01], [turn, MID]),
    // Ornamental grasses fill the bed between the two runs.
    sloped(box(outer[1], toe, inner[0], turn), [toe, FRONT.foot + 0.16], [turn, MID + 0.02], "soil"),
    flat(box(outer[1], left, edge, toe), FRONT.foot + 0.16, "soil"),
  );
  // Garden terrace, then three broad grass steps with concrete edges.
  const { start, end: far, depth, radius, run, kerb, rise } = DECK;
  all.push(flat([garden(start, 0), garden(far, 0), garden(far, depth), garden(start, depth)], TERRACE), flat(arc(0, radius), TERRACE));
  for (let k = 1; k <= 3; k++) {
    const r = radius + run * k;
    // Each step starts where the lawn has dropped below it.
    let from = 0;
    while (lawnLevel(from) > TERRACE - rise * k - 0.03) from += 0.25;
    all.push(flat(arc(r - run, r - kerb, from), TERRACE - rise * k - 0.02, "lawn"), flat(arc(r - kerb, r, from), TERRACE - rise * k, "edge"));
  }
  return all;
}

export class MillarLevels {
  readonly slabs = slabs();
  private readonly boxes = this.slabs.map(({ ring }) => [0, 1].flatMap(k => [Math.min(...ring.map(p => p[k])), Math.max(...ring.map(p => p[k]))]));

  height(e: number, n: number): number | undefined {
    if (e < 530 || e > 625 || n < -32 || n > 2) return undefined;
    let top: number | undefined;
    this.slabs.forEach(({ ring, level }, i) => {
      const [e0, e1, n0, n1] = this.boxes[i];
      if (e < e0 || e > e1 || n < n0 || n > n1 || !pointInRing(e, n, ring)) return;
      const y = level(e, n);
      if (top === undefined || y > top) top = y;
    });
    return top;
  }
}

// ---------- Rails ----------

export interface Rail { from: Vec2; to: Vec2; y0: number; y1: number; style: "glass" | "bar" | "picket" }
const { edge, side, left, tread, risers } = FRONT;
const span = tread * (risers - 1), low = stepLevel(risers - 1);
export const MILLAR_RAILS: Rail[] = [
  // Both runs of the ramp, the landing and the open side of the terrace.
  { from: front(RAMP.outer[0] + 0.05, RAMP.toe), to: front(RAMP.outer[0] + 0.05, RAMP.turn), y0: FRONT.foot, y1: MID, style: "glass" },
  { from: front(RAMP.outer[0] + 0.05, RAMP.turn), to: front(RAMP.outer[0] + 0.05, RAMP.end - 0.05), y0: MID, y1: MID, style: "glass" },
  { from: front(RAMP.outer[0] + 0.05, RAMP.end - 0.05), to: front(RAMP.inner[1], RAMP.end - 0.05), y0: MID, y1: MID, style: "glass" },
  { from: front(RAMP.outer[1], RAMP.toe), to: front(RAMP.outer[1], RAMP.turn), y0: FRONT.foot, y1: MID, style: "glass" },
  { from: front(RAMP.outer[1], RAMP.turn), to: front(RAMP.inner[0], RAMP.turn), y0: MID, y1: MID, style: "glass" },
  { from: front(RAMP.inner[0], RAMP.turn), to: front(RAMP.inner[0], RAMP.toe - 0.2), y0: MID, y1: LOBBY, style: "glass" },
  { from: front(edge + 0.05, RAMP.toe - 0.2), to: front(edge + 0.05, left), y0: LOBBY, y1: LOBBY, style: "glass" },
  // Side of the steps next to the grasses, then two handrails down the wide flight.
  { from: front(edge, left + 0.03), to: front(edge - span, left + 0.03), y0: LOBBY, y1: low, style: "glass" },
  { from: front(0.6, side), to: front(0.6, side - span), y0: LOBBY, y1: low, style: "glass" },
  { from: front(3.4, side), to: front(3.4, side - span), y0: LOBBY, y1: low, style: "glass" },
  // Garden terrace: pickets across the end and bars beside the lowest grass steps.
  { from: garden(DECK.end - 0.06, 0.1), to: garden(DECK.end - 0.06, DECK.depth - 0.06), y0: TERRACE, y1: TERRACE, style: "picket" },
  { from: garden(DECK.end - 0.06, DECK.depth - 0.06), to: garden(19.4, DECK.depth - 0.06), y0: TERRACE, y1: TERRACE, style: "bar" },
];
export const RAIL_HEIGHT = 1.02;
export const COLUMN: Vec2[] = box(-2.7, -4.8, -1.98, -4.08);
/** Brick piers under the garden canopy. */
export const PIERS: Vec2[][] = [8.2, 15.6, 23].map(s => [garden(s - 0.35, 3.3), garden(s + 0.35, 3.3), garden(s + 0.35, 4), garden(s - 0.35, 4)]);

export function millarObstacles(): Obstacle[] {
  const rails = MILLAR_RAILS.flatMap(({ from, to, y0, y1 }): Obstacle[] => {
    const run = Math.hypot(to[0] - from[0], to[1] - from[1]), count = Math.max(1, Math.round(run / 1.2));
    const w: Vec2 = [-(to[1] - from[1]) / run * 0.04, (to[0] - from[0]) / run * 0.04];
    const at = (t: number, k: number): Vec2 => [from[0] + (to[0] - from[0]) * t + w[0] * k, from[1] + (to[1] - from[1]) * t + w[1] * k];
    return Array.from({ length: count }, (_, i) => {
      const [a, b] = [i / count, (i + 1) / count];
      return { footprint: [at(a, 1), at(a, -1), at(b, -1), at(b, 1)], maxY: Math.max(y0 + (y1 - y0) * a, y0 + (y1 - y0) * b) + RAIL_HEIGHT };
    });
  });
  // Nobody wades through the planting between the ramps.
  const bed: Obstacle = { footprint: box(RAMP.outer[1] + 0.1, left + 0.15, edge - 0.1, RAMP.turn - 0.1), maxY: LOBBY + 0.4 };
  return [...rails, bed, { footprint: COLUMN, maxY: 7 }, ...PIERS.map(footprint => ({ footprint, maxY: 7 }))];
}

// ---------- Ground ----------

const siteRing = (ring: Vec2[]) => ring.map(p => toSite(...p));

/** Walks beside the garden that stay level across, with fixed heights where they meet the terrace. */
export const GARDEN_WALKS: { points: Vec2[]; half: number; run: number; ends?: [number?, number?] }[] = [
  // The first 4.5 m, up to the asphalt, is level with the terrace (see millarZones).
  { points: [[606.44, -8.57], [612, -4.19], [620.06, 2.17], [629.23, 6.64]], half: 1.35, run: 5, ends: [2.235, undefined] },
  { points: [[629.23, 6.64], [630.43, 2.15], [630.19, -3.17], [629.03, -7.99], [624.6, -13.85], [623.86, -16.18], [625.1, -20.59], [625.8, -24.45], [621.12, -28.01]], half: 1.2, run: 6 },
];

/** Ground under and around those surfaces. Coordinates come in as site metres. */
export function millarZones(terrain: Terrain, toLocal: (x: number, z: number) => Vec2): GradeZone[] {
  const lift = terrain.parkingLift, { start, end, depth, centre, radius, run } = DECK, foot = radius + 3 * run;
  const frontOf = (e: number, n: number): Vec2 => [(e - 540.7) * 0.7805 - (n + 12.3) * 0.6251, (e - 540.7) * 0.6251 + (n + 12.3) * 0.7805];
  const gardenOf = (e: number, n: number): Vec2 => [(e - 599.2) * 0.647 - (n + 9.31) * 0.7626, (e - 599.2) * 0.7626 + (n + 9.31) * 0.647];
  const top = terrain.heightAt(...garden(-3.3, -2.6));
  // The way in from the drive falls evenly to the terrace.
  const apron = (s: number) => top + (TERRACE - lift - top) * clamp((s + 3.5) / (start + 3.5));
  return [
    // Level paving around the foot of the front steps and the ramp.
    { ring: siteRing(box(-7.5, -9, 10, 2)), level: (x, z, ground) => {
      const [u, v] = frontOf(...toLocal(x, z));
      const gap = Math.max(edge - span - 0.15 - u, side - span - 0.15 - v, u - FRONT.right - span - 0.15, 0);
      return ground + (FRONT.foot - lift - ground) * (1 - smooth(gap / 1.2));
    } },
    { ring: siteRing([garden(-4.6, -4.2), garden(-4.6, -1.2), garden(-1.6, 1.8), garden(1.2, depth), garden(start, depth), garden(start, -0.2), garden(0, -0.2), garden(-2, -1.6)]),
      level: (x, z) => apron(gardenOf(...toLocal(x, z))[0]) },
    // The walks' paving carries on under the terrace slab. It meets the edge flush, then drops 5 cm.
    { ring: siteRing([garden(start, -0.2), garden(end - 0.2, -0.2), garden(end - 0.2, depth - 0.2), garden(start, depth - 0.2)]),
      level: (x, z, ground) => {
        const [s, d] = gardenOf(...toLocal(x, z)), inset = Math.min(s - start, s < start + 1.5 ? depth - 0.2 - d : Infinity);
        return Math.min(ground, TERRACE - lift - 0.05 * clamp((inset - 0.25) / 0.3));
      } },
    // Garden walk, level with the terrace until it is clear of the corner.
    { ring: siteRing([[602.06, -10.3], [605.6, -7.51], [607.28, -9.63], [603.74, -12.42]]), level: () => TERRACE - lift },
    // Lawn at the foot of the grass steps. On the uphill side it rises over them.
    { ring: siteRing(arc(0, foot + 0.35)), level: (x, z, ground) => {
      const [s, d] = gardenOf(...toLocal(x, z)), r = Math.hypot(s - centre, d - depth), angle = Math.atan2(s - centre, d - depth) * 180 / Math.PI;
      const lawn = lawnLevel(angle);
      return r < radius + 0.3 ? Math.min(ground, lawn, TERRACE - 0.3) : lawn;
    } },
  ];
}
