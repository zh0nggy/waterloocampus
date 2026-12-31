import { stationBounds } from "./transitPlaza";
import C from "clipper-lib";
import { ShapeUtils, Vector2 } from "three";
import type { ParkingLot, Path, Railway, Vec2 } from "@wc/shared";
import { A06_JOINED_LOTS, PUMP_RING, PUMP_SLAB, STATION_LOT, STATION_PAVING } from "./a06Site";
import { A04_LOT_IDS } from "./a04Site";
import { A07_LOT_IDS } from "./a07Site";
import { A08_LOT_IDS, A08_ROAD_LOTS } from "./a08Site";
import { A09_LOT_IDS, A09_ROAD_LOTS } from "./a09Site";
import { A10_LOT_IDS, A10_ROAD_LOTS, LOT_MOUTH } from "./a10Site";
import { A11_LOT_IDS, A11_ROAD_LOTS } from "./a11Site";
import { A12_LOT_IDS, A12_ROAD_LOTS } from "./a12Site";
import { A13_LOT_IDS, A13_PIECES } from "./a13Site";
import { A14_LOT_IDS, A14_RING } from "./a14Site";
import { A15_LOT_IDS, A15_PIECES } from "./a15Site";
import { A16_LOT_IDS, A16_PIECES } from "./a16Site";
import { A17_LOT_IDS } from "./a17Site";
import { A18_LOT_IDS } from "./a18Site";
import { A19_LOT_IDS, A19_ROAD_LOTS } from "./a19Site";
import { A20_LOT_IDS, A20_ROAD_LOTS } from "./a20Site";
import { A21_GRAVEL_LOTS, A21_LOT_IDS, A21_ROAD_LOTS } from "./a21Site";
import { A22_LOT_IDS, A22_MAIN, A22_ROAD_LOTS, A22_TAPERS } from "./a22Site";
import { A23_LOT_IDS } from "./a23Site";
import { site } from "./a05Site";
import { CAMPUS_COLORS, RING_ROAD, SOIL } from "./campusPaving";
import { ZONES } from "./zones";
import { pointInRing } from "./pavement";
import { bendAt, bentJoints, notches, type PavedPiece, zigzags } from "./pavingJoints";
import { A02_POLY, A03_POLY, A04_POLY, A05_POLY, A06_POLY, A07_POLY, A08_POLY } from "./terrain";

// Boolean operations use integer coordinates. The same rounded vertices go to
// both sides of each joint, including the opening through a raised curb.
const scale = 10000;
/** Widest slit between two campus paths and largest enclosed scrap of lawn that are paved over, in metres and square metres. */
const SLIT = 0.7, SCRAP = 3;
/** A strip of lawn between a street and the sidewalk beside it that is wider than its curb but too narrow to be a verge. */
const KERBSIDE = 0.8, KERB_ROOM = 0.25;
/** Smallest piece of any paving that may stay between others, in square metres. */
const PIECE = 3.2;
/** Everything narrower than this along the edge of a paving is a sliver, in metres. */
const THIN = 0.3;
/** Quarters where the widest walk or court lies over every narrower one, whatever either is made of. Add an area here when it is
 * verified. Sidewalks stay on top of all of them, and small pieces left over take the paving beside them. */
const WIDEST_FIRST = ["A13", "A14", "A15", "A16"];
/** The same outside Ring Road, where walks are concrete or asphalt. */
const WIDEST_OUTSIDE = ["A17", "A18", "A19", "A20", "A21", "A23", "A22"];
/** Quarters where slits of edging between two pavings are paved over, and the longest such slit in metres. A longer one is the line of a kerb. */
const CLOSED_SLITS = ["A17", "A18", "A19", "A20", "A21", "A23", "A22"], SLIT_LONG = 4;
/** Quarters where a path of another paving ends at the edge of the walk that runs through, and two that follow each other share one straight seam. */
const SEAMED_IDS = ["A17", "A18", "A19", "A20", "A21", "A23", "A22"], SEAMED = SEAMED_IDS.map(id => ZONES.get(id)!), THROUGH = 900, SEAM_REACH = 6, COLOURED = 950;
/** Most paving that may change its kind to give one joint a straight line, in square metres. */
const MOST_SWAPPED = 4, MOST_POKING = 8, GENTLE = 20; // and the sharpest turn, in degrees, that it may still make along the edge of a path
/** Paths of the neighbours that end at A17: the gravel loop by the creek. */
const LOOP_BY_CREEK = [[-250, 500], [-205, 500], [-205, 545], [-250, 545]].map(([x, z]) => site(x, z));
/** In those quarters every inside corner between two walks is a curve of this radius, and one between a walk and a kerb a smaller one, in metres.
 * A strip or wedge of lawn narrower than twice the radius is paved. */
const CURVE = 1.5, KERB_CURVE = 0.9;
/** So far beyond its 4 cm wide part a filling gets as thin as nothing. */
const CURVE_END = 0.4, GRAVEL = 0xb6aea0;
/** Largest scrap of lawn in those quarters that walks and kerbs may not enclose, in square metres. */
const ISLET = 10;
/** A verge along a street in A18 and A23 stays lawn from this width and length on, in metres. */
const VERGE_WIDE = 0.5, VERGE_LONG = 12, BANKED = ZONES.get("A18")!, VERGED = [BANKED, ZONES.get("A23")!];
/** Radius of the curves between walks in A18. Two walks at different levels lie closer together there, and a wider wedge between them is a bank of lawn. */
const BANKED_CURVE = 0.9;
/** How far that order reaches past the edge of such a quarter, in metres, and the rank of a sidewalk. */
const WIDEST_MARGIN = 8, SIDEWALK = 1000;
const toMetres = (ring: C.Path): Vec2[] => ring.map(({ X, Y }) => [X / scale, Y / scale]);

function contour(points: Vec2[], hole = false): C.Path {
  const ring = points.map(([x, y]) => ({ X: Math.round(x * scale), Y: Math.round(y * scale) }));
  return C.Clipper.Orientation(ring) === hole ? ring.reverse() : ring;
}

function clip(paths: C.Paths, mask: C.Paths = [], operation = mask.length ? C.ClipType.ctDifference : C.ClipType.ctUnion): C.Paths {
  if (!paths.length) return [];
  const c = new C.Clipper();
  c.AddPaths(paths, C.PolyType.ptSubject, true);
  if (mask.length) c.AddPaths(mask, C.PolyType.ptClip, true);
  const result: C.Paths = [];
  const fill = C.PolyFillType.pftNonZero;
  c.Execute(operation, result, fill, fill);
  return result;
}

/** Execute a boolean op directly into an ExPolygons list (outer + holes) in a single Clipper pass. */
function clipExPolygons(
  paths: C.Paths,
  mask: C.Paths = [],
  operation = mask.length ? C.ClipType.ctDifference : C.ClipType.ctUnion,
): C.ExPolygon[] {
  if (!paths.length) return [];
  const c = new C.Clipper();
  c.AddPaths(paths, C.PolyType.ptSubject, true);
  if (mask.length) c.AddPaths(mask, C.PolyType.ptClip, true);
  const tree = new C.PolyTree();
  const fill = C.PolyFillType.pftNonZero;
  c.Execute(operation, tree, fill, fill);
  return C.JS.PolyTreeToExPolygons(tree);
}

function expand(paths: C.Paths, width: number): C.Paths {
  const offset = new C.ClipperOffset(2);
  offset.AddPaths(paths, C.JoinType.jtMiter, C.EndType.etClosedPolygon);
  const result: C.Paths = [];
  offset.Execute(result, width * scale);
  return result;
}

/** Outlines with every inside corner and every gap narrower than twice the radius filled in, by a curve. */
function filled(paths: C.Paths, radius: number): C.Paths {
  const step = (rings: C.Paths, by: number) => { const o = new C.ClipperOffset(2, 0.03 * scale), out: C.Paths = []; o.AddPaths(rings, C.JoinType.jtRound, C.EndType.etClosedPolygon); o.Execute(out, by * scale); return out; };
  return step(step(clip(paths), radius), -radius);
}

/** Whether the triangles of an outline cover more than its own ground, as they do where it meets itself at a point. */
function folds(rings: Vec2[][]): boolean {
  const size = (r: Vec2[]) => Math.abs(r.reduce((sum, [a, b], i) => { const [c, d] = r[(i + 1) % r.length]; return sum + a * d - b * c; }, 0)) / 2;
  const points = rings.flat(), [outer, ...holes] = rings.map(r => r.map(([e, n]) => new Vector2(e, n)));
  return ShapeUtils.triangulateShape(outer, holes).reduce((sum, t) => sum + size(t.map(k => points[k])), 0) - size(rings[0]) + holes.reduce((sum, _, k) => sum + size(rings[k + 1]), 0) > 0.03;
}

/** Width of the widest circle that fits into an outline, in metres. */
function breadth(rings: C.Paths): number {
  let lo = 0, hi = 60;
  while (hi - lo > 0.1) { const mid = (lo + hi) / 2; if (expand(rings, -mid / 2).length) lo = mid; else hi = mid; }
  return lo;
}

// The sidewalk and trail at Columbia and Phillip bend up to 11 m beyond
// A03. Keep both sides of their fork on the same paving and walking surface.
const eastMargin = 12;

// Exact clockwise convex decomposition of the 7-vertex A05_POLY so Cyrus-Beck
// clipping includes the concave WCRI boundary without intruding into A06.
const A05_CONVEX: Vec2[][] = [
  [A05_POLY[0], A05_POLY[1], A05_POLY[6]],
  [A05_POLY[1], A05_POLY[2], A05_POLY[6]],
  [A05_POLY[2], A05_POLY[3], A05_POLY[4], A05_POLY[5], A05_POLY[6]],
];

// Split the concave WCRI corner at the north end of Lester.
const northEast = A06_POLY.slice(1, 5);
const northWest = [A06_POLY[0], A06_POLY[1], ...A06_POLY.slice(4)];
function inA06(a: Vec2, b: Vec2): boolean {
  return intersects(northEast, eastMargin, ...a, ...b) || intersects(northWest, eastMargin, ...a, ...b);
}

const inA04 = (a: Vec2, b: Vec2) => intersects(A04_POLY, eastMargin, ...a, ...b);
// Two convex halves of A08, split at the bend of Hickory.
const [, , , , bend] = A08_POLY, northOfBend: Vec2 = [bend[0], A08_POLY[1][1]];
const a08Halves = [[A08_POLY[0], A08_POLY[1], northOfBend, bend, A08_POLY[5]], [northOfBend, A08_POLY[2], A08_POLY[3], bend]];
/** Everything from Lester to the east edge of the map, on both sides of Hickory. */
const inAlbert = (a: Vec2, b: Vec2) => intersects(A07_POLY, eastMargin, ...a, ...b) || a08Halves.some(half => intersects(half, eastMargin, ...a, ...b));

// Through sidewalks at the short Phillip and Lester driveway crossings.
const apronNodes: Vec2[] = [
  [509.36, 250.76], [501.06, 265.87], [447.67, 364.43], [440.57, 378.46],
  [405.34, 441.31], [399.03, 453.39], [665.69, 357.85], [717.53, 296.69],
];

function inA05(buffer: number, x: number, y: number, u: number, v: number): boolean {
  // The northeast Lester drive turns at the far sidewalk just beyond
  // the margin. Continue its grade to the return beyond the last lot.
  if ((x === 638.05 && y === 511.6) || (u === 638.05 && v === 511.6)) return true;
  return A05_CONVEX.some(ring => intersects(ring, buffer, x, y, u, v));
}

// The survey rings are convex and clockwise.
function intersects(ring: Vec2[], buffer: number, x: number, y: number, u: number, v: number): boolean {
  let lo = 0, hi = 1;
  for (let i = 0; i < ring.length; i++) {
    const [a, b] = ring[i], [c, d] = ring[(i + 1) % ring.length];
    // Include the full perimeter road and its opposite curb. The Wilmot
    // service loop, for example, bends beyond the north survey boundary.
    const margin = buffer * Math.hypot(c - a, d - b);
    const s = margin + (x - a) * (d - b) - (y - b) * (c - a);
    const t = margin + (u - a) * (d - b) - (v - b) * (c - a);
    if (s < 0 && t < 0) return false;
    if (s < 0) lo = Math.max(lo, s / (s - t));
    if (t < 0) hi = Math.min(hi, s / (s - t));
    if (hi < lo) return false;
  }
  return true;
}

// End sections that meet at a bend or fork enclose a wedge on the
// outside of the turn. Join those corners without extending a free end.
function junction(corners: Vec2[]): Vec2[] {
  const half = (pts: Vec2[]) => {
    const out: Vec2[] = [];
    for (const p of pts) {
      while (out.length > 1) {
        const a = out[out.length - 2], b = out[out.length - 1];
        if ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]) > 1e-6) break;
        out.pop();
      }
      out.push(p);
    }
    out.pop();
    return out;
  };
  corners.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  return [...half(corners), ...half(corners.reverse())];
}

interface Arm { at: Vec2; far: Vec2; corners: Vec2[]; end: 0 | 1; ring: C.Path; color: number; rank: number; half: number }

type Layer = "surface" | "border" | "joint";
export type PavingPlan = ReturnType<DistrictPaving["plan"]>;

/** Assemble the paved footprints before adding borders. Openings are the
 * actual intersections of the outlines, not distances to nearby centrelines. */
export class DistrictPaving {
  private roads = new Map<number, C.Paths>();
  private walks = new Map<number, C.Paths>();
  private trails = new Map<number, C.Paths>();
  private lots: C.Paths = [];
  private driveLots: C.Paths = [];
  private sidewalks: C.Paths = [];
  private walls: C.Paths = [];
  private solid: C.Paths = [];
  /** Every piece of campus paving or plain concrete with its width, for the quarters where the widest one wins. */
  private pieces: { rings: C.Paths; color: number; rank: number }[] = [];
  private soil: C.Paths = [];
  private continuousWalks: C.Paths = [];
  private joints: C.Paths = [];
  private eastJoints: C.Paths = [];
  private neighbours: C.Paths = [];
  /** Where asphalt meets the lawn without a raised curb. */
  private flat: C.Paths = [];
  /** Where a lane runs on over the deck of a bridge, with neither a curb nor a pale edge across it. */
  private mouths: C.Paths = [];
  /** Every end of a stretch of walk in the seamed quarters, by its point: two outer corners there, two at the far end, and the outline that is laid. */
  private arms = new Map<string, Arm[]>();
  private ends = new Map<string, { corners: Vec2[]; color: number; road: boolean; first: boolean; sidewalk: boolean; rank: number }>();

  private readonly trackBeds: C.Paths;
  readonly onTrack: (e: number, n: number) => boolean;

  constructor(parking: ParkingLot[], railways: Railway[]) {
    const beds = new C.ClipperOffset(2);
    for (const rail of railways) {
      if (!rail.bridge) beds.AddPath(contour(rail.points), C.JoinType.jtMiter, C.EndType.etOpenButt);
    }
    this.trackBeds = [];
    beds.Execute(this.trackBeds, 1.5 * scale);
    const tracks = footprintTest(this.trackBeds);
    this.onTrack = (e, n) => contains(tracks, e, n);
    for (const lot of parking) {
      const rings = [contour(lot.footprint), ...(lot.holes ?? []).map(h => contour(h, true))];
      if (lot.id === STATION_LOT) this.roads.set(STATION_PAVING, rings);
      else if (A09_ROAD_LOTS.has(lot.id)) { const tone = A09_ROAD_LOTS.get(lot.id)!; this.roads.set(tone, [...this.roads.get(tone) ?? [], ...rings]); }
      else if (A11_ROAD_LOTS.has(lot.id) || A22_MAIN.has(lot.id)) this.roads.set(0x4b4f56, [...this.roads.get(0x4b4f56) ?? [], ...rings]);
      else if (A22_TAPERS.has(lot.id) || lot.id === "a22-bulb" || A08_ROAD_LOTS.has(lot.id) || A10_ROAD_LOTS.has(lot.id) || A12_ROAD_LOTS.has(lot.id)) this.roads.set(0x54585f, [...this.roads.get(0x54585f) ?? [], ...rings]);
      else if (A21_GRAVEL_LOTS.has(lot.id)) this.court([lot.footprint, ...(lot.holes ?? [])], 0xb6aea0, false);
      else if (A22_ROAD_LOTS.has(lot.id) || A19_ROAD_LOTS.has(lot.id) || A20_ROAD_LOTS.has(lot.id) || A21_ROAD_LOTS.has(lot.id)) this.roads.set(0x676a6f, [...this.roads.get(0x676a6f) ?? [], ...rings]);
      else (A21_LOT_IDS.has(lot.id) || A22_LOT_IDS.has(lot.id) || A23_LOT_IDS.has(lot.id) || A06_JOINED_LOTS.has(lot.id) || A04_LOT_IDS.has(lot.id) || A07_LOT_IDS.has(lot.id) || A08_LOT_IDS.has(lot.id) || A09_LOT_IDS.has(lot.id) || A10_LOT_IDS.has(lot.id) || A11_LOT_IDS.has(lot.id) || A12_LOT_IDS.has(lot.id) || A13_LOT_IDS.has(lot.id) || A14_LOT_IDS.has(lot.id) || A15_LOT_IDS.has(lot.id) || A16_LOT_IDS.has(lot.id) || A17_LOT_IDS.has(lot.id) || A18_LOT_IDS.has(lot.id) || A19_LOT_IDS.has(lot.id) || A20_LOT_IDS.has(lot.id) ? this.driveLots : this.lots).push(...rings);
    }
    this.add(PUMP_RING, PUMP_SLAB, true);
  }

  add(points: Vec2[], color: number, road: boolean, first = false, rank = 0): void {
    this.lay(contour(points), color, road, first, rank);
  }

  private lay(ring: C.Path, color: number, road: boolean, first: boolean, rank: number): void {
    if (!road && !first) this.pieces.push({ rings: [ring], color, rank });
    const layers = road ? this.roads : first ? this.trails : this.walks;
    if (!layers.has(color)) layers.set(color, []);
    layers.get(color)!.push(ring);
  }

  /** An open court with planted islands. A walk that crosses an island covers it. */
  court([ring, ...islands]: Vec2[][], color: number, road: boolean): void {
    this.add(ring, color, road);
    if (!road) this.pieces[this.pieces.length - 1].rings.push(...islands.map(r => contour(r, true)));
    (road ? this.roads : this.walks).get(color)!.push(...islands.map(r => contour(r, true)));
  }

  /** Planted soil. It lies flush with the lawn, and every walk, court and drive covers it. */
  bed(ring: Vec2[]): void {
    this.soil.push(contour(ring));
  }

  /** A piece of sidewalk that ends the asphalt trails meeting it. */
  walk(points: Vec2[], color: number): void {
    this.add(points, color, false, false, SIDEWALK);
    this.sidewalks.push(contour(points));
  }

  segment(a: Vec2, b: Vec2, corners: Vec2[], color: number, road: boolean, half: number, sidewalk = false, through = sidewalk, first = false, cut: Path["cut"] = [undefined, undefined]): void {
    // Short legs and acute turns can fold a miter back on itself. Include
    // both full cross-sections in the union and bevel their outside corners.
    if (inA06(a, b) || inA04(a, b) || inAlbert(a, b) || !road && (intersects(A02_POLY, 8, ...a, ...b) || intersects(A03_POLY, eastMargin, ...a, ...b) ||
        inA05(eastMargin, ...a, ...b) || intersects(stationBounds, 0, ...a, ...b))) {
      const dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy);
      const section = ([x, y]: Vec2, sign: number): Vec2 =>
        [x - sign * half * dy / len, y + sign * half * dx / len];
      // An end along the border of the map keeps its slant
      corners = [section(a, 1), section(a, -1), section(b, -1), section(b, 1)].map((q, i) => cut[i < 2 ? 0 : 1] ? corners[i] : q);
    }
    // A main walk runs on across the courts that it passes
    const rank = sidewalk ? SIDEWALK : half * 2 + (half >= 2 ? 100 : 0);
    const ring = contour(corners);
    this.lay(ring, color, road, first, rank);
    if (!road && !first && !sidewalk && [...SEAMED, LOOP_BY_CREEK].some(zone => pointInRing(...a, zone) || pointInRing(...b, zone))) {
      const own = [...corners];
      for (const [end, at, far] of [[0, a, b], [1, b, a]] as const) { const key = at.join("/"); this.arms.set(key, [...this.arms.get(key) ?? [], { at, far, corners: own, end, ring, color, rank, half }]); }
    }
    if (sidewalk) {
      const strip = contour(corners);
      this.sidewalks.push(strip);
      // The short driveway aprons carry the through sidewalk. The
      // Campus Court aisle stays asphalt.
      if (through && !LOT_MOUTH.every(q => [a, b].some(p => Math.hypot(p[0] - q[0], p[1] - q[1]) < 1.5)) && (inA06(a, b) || inA04(a, b) || inAlbert(a, b) || apronNodes.some(([x, y]) => (a[0] === x && a[1] === y) || (b[0] === x && b[1] === y)))) {
        this.continuousWalks.push(strip);
      }
    }
    for (const [i, point] of [a, b].entries()) {
      const key = [road, first, color, ...point].join("/");
      const end = this.ends.get(key) ?? { corners: [], road, color, first, sidewalk: false, rank: 0 };
      end.sidewalk ||= sidewalk;
      end.rank = Math.max(end.rank, rank);
      end.corners.push(corners[2 * i], corners[2 * i + 1]);
      this.ends.set(key, end);
    }
  }

  /** Where two pavings meet at a point, the one that runs through keeps its full width and the other ends at its edge. Of two that
   * follow each other, the narrower one takes the end section of the wider, so that they share one straight seam. */
  private seams(): void {
    const relay = (arm: Arm) => { arm.ring.splice(0, arm.ring.length, ...contour(arm.corners)); }, tip = ({ end }: Arm): [number, number] => end ? [3, 2] : [0, 1]; // Left and right corner, as seen from the first point
    for (const arms of this.arms.values()) {
      const kinds = new Map<number, Arm[]>(); for (const arm of arms) kinds.set(arm.color, [...kinds.get(arm.color) ?? [], arm]);
      if (kinds.size < 2) continue;
      const sorted = [...kinds.values()].sort((p, q) => q.length - p.length), [main, ...rest] = sorted;
      if (main.length > 1 && rest.every(list => list.length === 1)) {
        const body: C.Paths = main.map(({ at, far, corners }) => {
          const long = Math.hypot(far[0] - at[0], far[1] - at[1]), u = (far[0] - at[0]) / long, v = (far[1] - at[1]) / long, near = Math.min(1, SEAM_REACH / long);
          const own = corners.map((q): Vec2 => { const s = (q[0] - at[0]) * u + (q[1] - at[1]) * v; return s > long * near ? [q[0] - u * (s - long * near), q[1] - v * (s - long * near)] : q; });
          return contour(own);
        });
        body.push(contour(junction(main.flatMap(arm => tip(arm).map(i => arm.corners[i])))));
        const whole = clip(body), on = footprintTest(whole), { color } = main[0];
        this.pieces.push({ rings: whole, color, rank: THROUGH });
        // A corner of the other path that would stick out behind the walk moves up to its far edge
        for (const [arm] of rest) {
          const { at, far, corners } = arm, long = Math.hypot(far[0] - at[0], far[1] - at[1]), u = (far[0] - at[0]) / long, v = (far[1] - at[1]) / long;
          for (const i of tip(arm)) if (!contains(on, ...corners[i])) for (let s = 0.05; s < Math.min(3, long - 0.1); s += 0.05) { const q: Vec2 = [corners[i][0] + u * s, corners[i][1] + v * s]; if (contains(on, ...q)) { corners[i] = q; break; } }
          relay(arm);
        }
      } else if (sorted.length === 2 && main.length === 1) {
        const [wide, slim] = arms[0].rank >= arms[1].rank ? arms : [arms[1], arms[0]], dot = (wide.far[0] - wide.at[0]) * (slim.far[0] - slim.at[0]) + (wide.far[1] - wide.at[1]) * (slim.far[1] - slim.at[1]);
        if (dot > 0) continue; // Two that turn back beside each other share no end section
        const [p, q] = tip(wide).map(i => wide.corners[i]), [i, j] = tip(slim), gap = (a: Vec2, b: Vec2) => Math.hypot(a[0] - b[0], a[1] - b[1]);
        [slim.corners[i], slim.corners[j]] = gap(slim.corners[i], p) + gap(slim.corners[j], q) <= gap(slim.corners[i], q) + gap(slim.corners[j], p) ? [p, q] : [q, p];
        relay(slim);
      }
    }
  }

  joint(corners: Vec2[]): void {
    const target = intersects(A02_POLY, 8, ...corners[0], ...corners[2]) ||
      intersects(A03_POLY, eastMargin, ...corners[0], ...corners[2]) ||
      inA05(eastMargin, ...corners[0], ...corners[2]) || inA06(corners[0], corners[2]) || inA04(corners[0], corners[2]) || inAlbert(corners[0], corners[2]) ? this.eastJoints : this.joints;
    target.push(contour(corners));
  }

  /** A building as it stands on the ground. A narrow or enclosed bit of lawn between it and the paving is paved. */
  wall(points: Vec2[]): void {
    this.walls.push(contour(points));
  }

  /** Inside a building or a wall. A curb is drawn a little towards the viewer, so one in there would show through as a pale line. */
  indoors(points: Vec2[]): void {
    this.solid.push(contour(points));
  }

  /** The end of a bridge deck, as wide as its lane. */
  mouth(points: Vec2[]): void {
    this.flat.push(contour(points)); this.mouths.push(contour(points));
  }

  // Keep the border open where a run continues into the neighbouring district.
  flush(points: Vec2[]): void {
    this.flat.push(contour(points));
  }

  continuation(points: Vec2[]): void {
    this.neighbours.push(contour(points));
  }

  /** Campus paving with the widest piece on top, by colour. Scraps take the paving that they touch most. */
  private widest(zone: C.Paths, blocked: C.Paths, sidewalks: C.Paths, concrete: number, asphalt?: number): Map<number, C.Paths> {
    const size = (paths: C.Paths) => Math.abs(paths.reduce((sum, ring) => sum + C.Clipper.Area(ring), 0)) / scale ** 2;
    // Outside Ring Road a court of coloured slabs keeps its straight edges, and the walks end at them
    const coloured = (color: number) => asphalt !== undefined && !CAMPUS_COLORS.has(color) && color !== concrete && color !== asphalt;
    const groups = new Map<string, { color: number; rank: number; rings: C.Paths }>();
    for (const { rings, color, rank } of this.pieces) {
      if (rank === SIDEWALK || !CAMPUS_COLORS.has(color) && color !== concrete && color !== asphalt && !(coloured(color) && !rank)) continue;
      const part = clip(rings, zone, C.ClipType.ctIntersection); if (!part.length) continue;
      // A small pad in front of a door gives way to the walk that passes it
      const wide = Math.round((rank || coloured(color) && COLOURED || Math.min(breadth(rings), size(rings) / 12)) * 10) / 10, key = `${wide}/${color}`, group = groups.get(key);
      if (group) group.rings.push(...part); else groups.set(key, { color, rank: wide, rings: part });
    }
    const found = new Map<number, C.Paths>(); let held = blocked;
    for (const { color, rings } of [...groups.values()].sort((a, b) => b.rank - a.rank || a.color - b.color)) {
      const visible = clip(rings, held); if (!visible.length) continue;
      found.set(color, [...found.get(color) ?? [], ...visible]); held = clip([...held, ...visible]);
    }
    // Hairlines between pieces of one kind close up, and those left of a covered piece go
    const tidy = (rings: C.Paths) => expand(expand(expand(rings, 0.004), -0.009), 0.005);
    for (const [color, rings] of found) found.set(color, clip(tidy(rings), blocked));
    // What the wider walks leave of a narrow one can be too small to read as a path
    for (const color of [...found.keys()]) {
      const kept: C.Paths = [];
      for (const part of clipExPolygons(found.get(color)!)) {
        const piece = [part.outer, ...part.holes];
        if (size(piece) > SCRAP && expand(piece, -0.25).length) { kept.push(...piece); continue; }
        const beside = expand(piece, 0.05);
        if (color === concrete && clip(sidewalks, beside, C.ClipType.ctIntersection).length) { kept.push(...piece); continue; }
        const touching = [...found, [concrete, sidewalks] as const].filter(([other]) => other !== color).map(([other, paths]) => [other, size(clip(paths, beside, C.ClipType.ctIntersection))]).sort((a, b) => b[1] - a[1])[0];
        if (!touching || touching[1] < 0.0004) { if (size(piece) > 0.05) kept.push(...piece); } else found.set(touching[0], clip([...found.get(touching[0]) ?? [], ...piece]));
      }
      found.set(color, kept);
    }
    return found;
  }

  /** Keep the clipped outlines separate from the much larger draped triangle buffers. */
  plan(options: {
    roadPriority: number[]; aprons: Vec2[][]; service: number; concrete: number; joint: number;
    asphalt: number; cycle: number; boardwalk: Vec2[]; elevated: Vec2[][];
  }) {
    this.seams();
    for (const { corners, color, road, first, sidewalk, rank } of this.ends.values()) {
      if (corners.length < 4) continue;
      const hull = junction(corners);
      if (hull.length < 3) continue;
      this.add(hull, color, road, first, rank);
      // A trail ends at the whole corner of a sidewalk, too.
      if (sidewalk) this.sidewalks.push(contour(hull));
    }
    const layers: { rings: Vec2[][]; color: number; rise: number; layer: Layer }[] = [];
    const emitEx = (exPolys: C.ExPolygon[], color: number, rise = 0, layer: Layer = "surface") => {
      for (let i = 0; i < exPolys.length; i++) {
        const { outer, holes } = exPolys[i];
        // What rounding leaves between two pieces is no paving
        if (layer === "surface" && Math.abs(C.Clipper.Area(outer)) < 0.3 * scale ** 2 && !expand([outer, ...holes], -0.012).length) continue;
        const rings: Vec2[][] = [toMetres(outer)];
        for (let h = 0; h < holes.length; h++) rings.push(toMetres(holes[h]));
        layers.push({ rings, color, rise, layer });
      }
    };

    // Parking owns the whole footprint, including the ends of paths into a lot.
    // Under pftNonZero, accumulating input `paths` into `taken` and unioning once
    // after roads and once after walks is mathematically equivalent to unioning on
    // every layer while avoiding redundant full-campus Clipper passes.
    let taken: C.Paths = clip(this.lots);
    const layer = (paths: C.Paths, color: number): C.Paths => {
      if (!paths.length) return [];
      const exPolys = clipExPolygons(paths, taken);
      emitEx(exPolys, color);
      const visible: C.Paths = [];
      for (let i = 0; i < exPolys.length; i++) {
        const { outer, holes } = exPolys[i];
        visible.push(outer);
        for (let h = 0; h < holes.length; h++) visible.push(holes[h]);
      }
      for (let i = 0; i < paths.length; i++) taken.push(paths[i]);
      return visible;
    };
    for (const color of options.roadPriority) {
      const drive = color === options.service, road = [...this.roads.get(color) ?? [], ...drive ? this.driveLots : []];
      // Sidewalks run on across every driveway, including the mouths of the fuel station.
      layer(drive || color === STATION_PAVING || color === PUMP_SLAB ? clip(road, this.continuousWalks) : road, color);
    }

    // Union roads + lots once so drives and all subsequent walk layers clip against a compact mask.
    taken = clip(taken);
    // Service aprons fill the space between paths. Only the actual drive
    // should interrupt the concrete. Keep the full apron for the outer curb.
    const aprons = options.aprons.map(ring => contour(ring));
    const drives = clip([...taken, ...aprons]);
    // Roads and lots own their crossings. A cycle track keeps its full
    // width across pedestrian approaches, including the sidewalk joints.
    layer(this.walks.get(options.cycle) ?? [], options.cycle);
    // A through trail keeps its full width, so the paths beside it end at its edge.
    for (const [color, paths] of this.trails) layer(paths, color);
    // Unit paving crosses asphalt courts and runs up to the edge of a sidewalk.
    const campus = new Map<number, C.Paths>(), pale: C.Paths = [];
    const sidewalks = expand(expand(clip(this.sidewalks), 0.12), -0.12);
    const elevated = clip(options.elevated.map(r => contour(r)));
    // The sidewalk fills such a strip on the whole map, so that no broken line of grass stays along the curb.
    const beside = clip(drives, expand(sidewalks, 1), C.ClipType.ctIntersection), along = clip([...sidewalks, ...beside]), strips = clip(expand(expand(along, KERBSIDE / 2), -KERBSIDE / 2), along);
    const between = (strip: C.Paths) => { const reach = expand(strip, 0.05); return Math.abs(C.Clipper.Area(strip[0])) > 0.1 * scale ** 2 && [sidewalks, beside].every(side => clip(side, reach, C.ClipType.ctIntersection).length); };
    const kerbside = clipExPolygons(expand(expand(strips, -KERB_ROOM / 2), KERB_ROOM / 2 + 0.02)).map(({ outer, holes }) => [outer, ...holes]).filter(strip => between(strip)).flat();
    // What they leave open between them is a pocket of lawn, not a verge
    for (const { holes } of clipExPolygons([...along, ...kerbside])) for (const hole of holes) { const pocket = [[...hole].reverse()]; if (Math.abs(C.Clipper.Area(hole)) < 4 * scale ** 2 && between(pocket)) kerbside.push(...expand(pocket, 0.02)); }
    if ([...CAMPUS_COLORS].some(color => this.walks.has(color))) {
      // It stops at the sides of a stair, or it would show between the treads.
      const stairs = elevated.length ? expand(elevated, -0.05) : [];
      const street = [...sidewalks, ...stairs];
      const inner = clip([contour(RING_ROAD.map(p => site(...p)))]), wide = clip(expand(clip(WIDEST_FIRST.map(id => contour(ZONES.get(id)!))), WIDEST_MARGIN), inner, C.ClipType.ctIntersection);
      if (wide.length) {
        const found = this.widest(wide, clip([...taken, ...street], wide, C.ClipType.ctIntersection), clip(sidewalks, wide, C.ClipType.ctIntersection), options.concrete);
        for (const [color, visible] of found) { emitEx(clipExPolygons(visible), color); taken.push(...visible); if (color === options.concrete) pale.push(...visible); else campus.set(color, visible); }
        taken = clip(taken);
      }
      for (const color of [...CAMPUS_COLORS].reverse()) if (this.walks.has(color)) { const visible = layer(clip(this.walks.get(color)!, [...street, ...wide]), color); campus.set(color, [...campus.get(color) ?? [], ...visible]); }
    }
    // The same order holds between concrete and asphalt in the quarters outside Ring Road
    const outer = [...clip(WIDEST_OUTSIDE.map(id => contour(ZONES.get(id)!)), [contour(RING_ROAD.map(p => site(...p)))]), contour(LOOP_BY_CREEK)];
    const curved = [...clip(SEAMED_IDS.map(id => contour(ZONES.get(id)!)), [contour(RING_ROAD.map(p => site(...p)))]), contour(LOOP_BY_CREEK)];
    if (curved.length) {
      const inside = (paths: C.Paths) => clip(paths, curved, C.ClipType.ctIntersection), ways = clip([...inside(this.pieces.flatMap(p => p.rings)), ...inside(sidewalks)]), lanes = inside(drives), solid = [...lanes, ...ways, ...inside(elevated), ...inside(this.soil), ...expand(inside(this.walls), 0.02), ...inside(this.solid)];
      // A court of coloured slabs keeps its straight edge where a walk meets it
      const slabs = inside(this.pieces.filter(p => !p.rank && !CAMPUS_COLORS.has(p.color) && p.color !== options.concrete && p.color !== options.asphalt).flatMap(p => p.rings));
      // Nor does a filling start from it, or thin ends of that filling would stay where it is cut off
      const open = slabs.length ? clip(ways, slabs) : ways, banked = [contour(BANKED)], curves = [...clip(filled(open, CURVE), banked), ...clip(filled(open, BANKED_CURVE), banked, C.ClipType.ctIntersection)];
      const eased = clip([...curves, ...clip(filled([...open, ...lanes], KERB_CURVE), filled(lanes, KERB_CURVE))]), islets = (paths: C.Paths) => clipExPolygons(paths).flatMap(({ holes }) => holes.filter(hole => Math.abs(C.Clipper.Area(hole)) < ISLET * scale ** 2).map(hole => [...hole].reverse()));
      const filler = clip([...eased, ...clip(islets([...eased, ...lanes]), expand(islets(lanes), 0.1))], [...solid, ...expand(slabs, CURVE * 0.9)]);
      const verges = clipExPolygons(clip(expand(expand(clip(filler, curves), -VERGE_WIDE / 2), VERGE_WIDE / 2 + 0.3), expand(VERGED.map(zone => contour(zone)), 4), C.ClipType.ctIntersection)).map(({ outer: ring }) => ring).filter(ring => { const xs = ring.map(p => p.X), ys = ring.map(p => p.Y); return Math.hypot(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)) > VERGE_LONG * scale; });
      // What is left of the filling at the ends of a verge would be a nick in the walk
      const rest = verges.length ? expand(verges, 0.1) : [], corners = clipExPolygons(clip(filler, verges)).filter(({ outer: ring }) => !verges.length || Math.abs(C.Clipper.Area(ring)) > 0.6 * scale ** 2 || !clip([ring], rest, C.ClipType.ctIntersection).length).flatMap(({ outer: ring, holes }) => [ring, ...holes]), area = (paths: C.Paths) => Math.abs(paths.reduce((sum, ring) => sum + C.Clipper.Area(ring), 0));
      const kinds = new Map<number, C.Paths>(); for (const { rings, color } of this.pieces) { const part = inside(rings); if (part.length) kinds.set(color, [...kinds.get(color) ?? [], ...part]); }
      // Offsetting out and back leaves hairlines along the edges. Each corner has the paving that it touches most
      const bounds = (path: C.Path) => path.reduce(([a, b, c, d], { X, Y }) => [Math.min(a, X), Math.min(b, Y), Math.max(c, X), Math.max(d, Y)], [Infinity, Infinity, -Infinity, -Infinity]);
      // At the gravel drives of A23 that is the walk, since a filling is never drawn as gravel and the corner would stay square
      const gravelled = expand([contour(ZONES.get("A23")!)], 2 * WIDEST_MARGIN), walked = (color: number) => CAMPUS_COLORS.has(color) || color === options.concrete || color === options.asphalt, near = [...kinds].map(([color, rings]) => ({ color, rings: rings.map(path => ({ path, box: bounds(path) })) })), sound = expand(expand(corners, -0.02), 0.03);
      // The filling runs out along the straight edges beside it, or a step of 4 cm would stay at the end of every curve. In A18 it stops short, where it would end in a point
      for (const { outer: ring, holes } of [...clipExPolygons(sound), ...clipExPolygons(expand(clip(clip(corners, expand(sound, CURVE_END), C.ClipType.ctIntersection), [...sound, ...banked]), 0.003))]) {
        const beside = expand([ring], 0.06), [a, b, c, d] = bounds(beside.flat()), touches = near.map(({ color, rings }): [number, number] => [color, area(clip(clip(rings.filter(({ box: [e, f, g, h] }) => e <= c && g >= a && f <= d && h >= b).map(r => r.path), beside, C.ClipType.ctIntersection)))]).filter(([, size]) => size > 0).sort((a, b) => b[1] - a[1]), touch = touches[0];
        if (touch) this.pieces.push({ rings: [ring, ...holes], color: touch[0] !== GRAVEL || !clip([ring], gravelled, C.ClipType.ctIntersection).length ? touch[0] : touches.find(([color]) => walked(color))?.[0] ?? options.asphalt, rank: 0.1 });
      }
    }
    for (const [color, visible] of this.widest(outer, clip([...taken, ...sidewalks, ...elevated], outer, C.ClipType.ctIntersection), clip(sidewalks, outer, C.ClipType.ctIntersection), options.concrete, options.asphalt)) { emitEx(clipExPolygons(visible), color); taken.push(...visible); if (color === options.concrete) pale.push(...visible); }
    // Close the slits between sidewalk sections, so that no asphalt shows at their bends.
    layer(clip(this.walks.get(options.asphalt) ?? [], sidewalks), options.asphalt);
    // The WCRI timber walk replaces the path surface across the deck.
    layer([contour(options.boardwalk)], 0x9a7756);
    const concrete = [...pale, ...layer([...this.walks.get(options.concrete) ?? [], ...kerbside], options.concrete)];
    for (const [color, paths] of this.walks) {
      if (color !== options.cycle && color !== options.asphalt && color !== options.concrete && !CAMPUS_COLORS.has(color)) layer(paths, color);
    }
    // Clip complete markings to the material that was actually triangulated.
    emitEx(clipExPolygons(this.joints, concrete, C.ClipType.ctIntersection), options.joint, 0.005, "joint");
    // Leave 1 cm clear of the asphalt cut at oblique edges in East Campus and Engineering.
    emitEx(clipExPolygons(this.eastJoints, expand(concrete, -0.01), C.ClipType.ctIntersection), options.joint, 0.005, "joint");
    layer(aprons, options.service);

    // Union the full paved footprint once before offsetting the perimeter edging.
    taken = clip(taken);

    // Paths on campus join up: a slit of lawn between two of them, or a scrap that they enclose, is paved like its neighbour.
    if (campus.size) {
      const quad = clip([A14_RING, ...A13_PIECES, ...A15_PIECES, ...A16_PIECES].map(ring => contour(ring)), [contour(RING_ROAD.map(p => site(...p)))], C.ClipType.ctIntersection), within = (paths: C.Paths) => clip(paths, quad, C.ClipType.ctIntersection);
      const size = (paths: C.Paths) => Math.abs(paths.reduce((sum, ring) => sum + C.Clipper.Area(ring), 0)) / scale ** 2;
      const whole = clip([...within(taken), ...within(expand(within(drives), 0.21)), ...within(elevated), ...within(this.walls)]), closed = expand(expand(whole, SLIT / 2), -SLIT / 2);
      const beds = clip(this.soil), scraps = clipExPolygons(closed).flatMap(({ holes }) => holes.filter(hole => size([hole]) < SCRAP).map(hole => [...hole].reverse()));
      // Offsetting out and back leaves hairlines along every edge, which would tie separate gaps together
      const gaps = expand(expand(clip(within([...closed, ...scraps]), [...whole, ...beds]), -0.015), 0.02);
      for (const { outer, holes } of clipExPolygons(gaps, whole)) {
        const gap = [outer, ...holes];
        if (size(gap) < 0.01) continue;
        // A sidewalk keeps its straight edge: what lies between it and other paving goes to that paving
        const beside = expand(gap, 0.12), most = (from: (readonly [number, C.Paths])[]) => from.map(([color, visible]) => [color, size(clip(visible, beside, C.ClipType.ctIntersection))]).reduce((a, b) => b[1] > a[1] ? b : a, [options.concrete, 0]);
        const own = most([...campus]), [color, length] = own[1] >= 0.005 ? own : most([[options.concrete, concrete]]);
        if (length < 0.005) continue;
        emitEx([{ outer, holes }], color);
        (campus.get(color) ?? concrete).push(...gap);
        taken.push(...gap);
      }
      taken = clip(taken);
    }
    // Soil fills up to the walks beside it, clear of the kerb of a drive. Strips too narrow to plant stay lawn.
    if (this.soil.length) {
      const own = clip(this.soil), reach = expand(own, 0.6), held = clip([...taken, ...expand(drives, 0.21), ...elevated], reach, C.ClipType.ctIntersection);
      const full = clip(expand(expand([...own, ...held], 0.3), -0.3), reach, C.ClipType.ctIntersection), open = clip(expand(expand(clip([...own, ...full], held), -0.25), 0.25), held);
      const visible = clipExPolygons(open).filter(({ outer }) => Math.abs(C.Clipper.Area(outer)) / scale ** 2 > 1.5);
      emitEx(visible, SOIL);
      const rings = C.JS.ExPolygonsToPaths(visible);
      campus.set(SOIL, rings); taken = clip([...taken, ...rings]);
    }

    // The triangles of an outline that meets itself at a point lie over the lawn that it goes round, so it is parted there.
    const parted = (paths: C.Paths, least: number) => clipExPolygons(expand(expand(paths, -least / 2), least / 2));
    const part = () => { for (let i = layers.length - 1; i >= 0; i--) {
      const { layer: kind, rings, color, rise } = layers[i]; if (kind !== "surface" || !folds(rings)) continue;
      const whole = parted(rings.map((r, k) => contour(r, k > 0)), 0.012); layers.splice(i, 1); emitEx(whole, color, rise);
    } };
    part(); // Before the next step, which takes up the small pieces that come loose

    // No stray piece stays anywhere on the map: a small island of one paving, or a sliver along its edge, takes the paving that it touches most.
    {
      type Piece = { from: (typeof layers)[number]; rings: C.Paths; color: number; box: number[] };
      const size = (paths: C.Paths) => Math.abs(paths.reduce((sum, ring) => sum + C.Clipper.Area(ring), 0)) / scale ** 2;
      const box = (ring: C.Path) => { let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity; for (const { X, Y } of ring) { a = Math.min(a, X); b = Math.min(b, Y); c = Math.max(c, X); d = Math.max(d, Y); } return [a, b, c, d]; };
      const ringsOf = (l: { rings: Vec2[][] }): C.Paths => l.rings.map((r, i) => contour(r, i > 0));
      const pieces: Piece[] = layers.filter(l => l.layer === "surface" && l.color !== SOIL).map(l => ({ from: l, rings: ringsOf(l), color: l.color, box: box(contour(l.rings[0])) }));
      const near = ([a, b, c, d]: number[]) => pieces.filter(({ box: [e, f, g, h] }) => e < c + 100 && g > a - 100 && f < d + 100 && h > b - 100);
      /** The other paving with the longest edge along these rings, or nothing if they join their own. A strip cut from `parent` joins its own if it lies along another piece of it. */
      const beside = (rings: C.Paths, color: number, parent?: (typeof layers)[number]): number | undefined => {
        const reach = clip(expand(rings, 0.05), rings), found = new Map<number, number>();
        for (const other of near(box(rings[0]))) if (other.from !== parent) found.set(other.color, (found.get(other.color) ?? 0) + size(clip(other.rings, reach, C.ClipType.ctIntersection)));
        const own = found.get(color) ?? 0; if (!parent && own > 0.004) return undefined;
        found.delete(color); const best = [...found].sort((p, q) => q[1] - p[1])[0]; return best && best[1] > Math.max(0.01, own * 1.5) ? best[0] : undefined;
      };
      const moved: C.Paths = [], lost: C.Paths = [], lots = clip(this.lots);
      for (let i = layers.length - 1; i >= 0; i--) {
        const l = layers[i]; if (l.layer !== "surface" || l.color === SOIL) continue;
        const rings = ringsOf(l), area = size(rings);
        if (area <= PIECE) {
          const color = beside(rings, l.color);
          if (color !== undefined) { l.color = color; moved.push(...rings); }
          // A speck alone in the lawn goes
          else if (area < 1 && !near(box(rings[0])).some(o => o.rings[0].length !== rings[0].length || size(o.rings) !== area) && !clip(lots, expand(rings, 0.05), C.ClipType.ctIntersection).length) { layers.splice(i, 1); lost.push(...rings); }
          continue;
        }
        const thin = clipExPolygons(rings, expand(expand(rings, -THIN / 2), THIN / 2 + 0.01)).map(({ outer, holes }) => [outer, ...holes]).filter(strip => size(strip) > 0.5), cut: C.Paths = [];
        for (const strip of thin) { const color = beside(strip, l.color, l); if (color === undefined) continue; cut.push(...strip); emitEx(clipExPolygons(strip), color); }
        if (cut.length) { layers.splice(i, 1); emitEx(clipExPolygons(rings, cut), l.color, l.rise); moved.push(...cut); }
      }
      if (lost.length) taken = clip(taken, lost);
      if (moved.length) for (let i = layers.length - 1; i >= 0; i--) if (layers[i].layer === "joint" && !clip([contour(layers[i].rings[0])], moved).length) layers.splice(i, 1);
    }

    straightenJoints(layers, campus, new Set(this.roads.keys()), emitEx);
    part();
    // Offset once around the whole network. The higher vehicle curb stops
    // at every walk or crossing. The narrow flush edging closes the rest.
    const underSteps = elevated.length ? expand(elevated, 0.13) : [];
    // The neighbour's end may be turned slightly, so overlap it to keep a curb out of the slit.
    const beyond = this.neighbours.length ? expand(clip(this.neighbours), 0.1) : [];
    const blocked = [...taken, ...beyond, ...underSteps, ...this.solid];
    // A curb that doubles back at the mouth of a drive meets itself in a neck of no width, and
    // the triangles then cover the lawn inside. Squeezed between a drive and a walk it is only a raised
    // thread. So it is parted wherever it is under 12 cm wide, and no piece under 3 m stays: the flush edging fills in.
    const curbs = clip(expand(drives, 0.21), [...blocked, ...this.trackBeds, ...this.flat]), curbEx = parted(curbs, 0.12).filter(({ outer }) => C.JS.PerimeterOfPath(outer, true, 1) / scale / 2 >= 3);
    const curbRise = 0.075;
    emitEx(curbEx, 0xcecabf, curbRise, "border");
    const curb = C.JS.ExPolygonsToPaths(curbEx);
    // Campus paving meets the lawn without a border. Its own slabs turn down into the ground.
    // Rounding leaves hairlines between its pieces, which must not get a border of their own.
    const units = expand(clip([...campus.values()].flat()), 0.004);
    const edgeEx = parted(clip(expand(units.length ? clip(taken, units) : taken, 0.095), [...blocked, ...curb, ...this.mouths]), 0.01);
    // Edging with paving on every side is only a slit between two outlines. In these quarters it is paved like its neighbour.
    const area = (paths: C.Paths) => Math.abs(paths.reduce((sum, ring) => sum + C.Clipper.Area(ring), 0)) / scale ** 2, closedIn = expand(CLOSED_SLITS.map(id => contour(ZONES.get(id)!)), WIDEST_MARGIN);
    const laid = layers.filter(l => l.layer === "surface" && l.color !== SOIL), bounds = (ring: { X: number; Y: number }[]) => [Math.min(...ring.map(q => q.X)), Math.min(...ring.map(q => q.Y)), Math.max(...ring.map(q => q.X)), Math.max(...ring.map(q => q.Y))];
    const boxes = laid.map(l => bounds(contour(l.rings[0]))), held = [...blocked, ...curb], heldBoxes = held.map(bounds);
    const edging = edgeEx.filter(piece => {
      const { outer, holes } = piece, rings = [outer, ...holes], [x, y, u, v] = bounds(outer); if (Math.hypot(u - x, v - y) > SLIT_LONG * scale || !clip([outer], closedIn, C.ClipType.ctIntersection).length) return true;
      const round = clip(expand(rings, 0.05), rings), [a, b, c, d] = bounds(round.flat()); // Only what lies near a piece can cut it. All outlines of the campus take minutes
      if (area(clip(round, held.filter((_, i) => { const [e, f, g, h] = heldBoxes[i]; return e <= c && g >= a && f <= d && h >= b; }))) > 0.1 * area(round)) return true;
      let most = 0, beside: (typeof layers)[number] | undefined;
      laid.forEach((l, i) => { const [e, f, g, h] = boxes[i]; if (e > u + 500 || g < x - 500 || f > v + 500 || h < y - 500) return; const touch = area(clip(l.rings.map((r, k) => contour(r, k > 0)), round, C.ClipType.ctIntersection)); if (touch > most) { most = touch; beside = l; } });
      if (!beside) return true;
      emitEx([piece], beside.color, beside.rise); return false;
    });
    emitEx(edging, 0xbcb9ae, 0, "border");
    const edge = C.JS.ExPolygonsToPaths(edgeEx);
    for (const [color, visible] of campus) {
      // Parted like the curbs, or the triangles of a lip that touches itself lie over the paving
      const lip = parted(clip(expand(visible, 0.02), [...blocked, ...curb, ...edge]), 0.006);
      emitEx(lip, color, 0, "border");
      edge.push(...C.JS.ExPolygonsToPaths(lip));
    }
    const paved = footprintTest(clip([...taken, ...edge]));
    const raised = footprintTest(curb);
    return { layers, footprint: { paved, raised, curbRise } };
  }

  /** The same finished edges drive movement whether built here or in a worker. */
  static riseAt({ paved, raised, curbRise }: PavingPlan["footprint"]) {
    return (e: number, n: number) => contains(paved, e, n) ? 0 : contains(raised, e, n) ? curbRise : undefined;
  }
}

/** Joints where three ways meet, so that the end of one walk stuck out as a corner. They run from one lawn corner straight to the other. */
const CORNER_TO_CORNER: Vec2[] = ([[-286.7, 391.9], [-291.7, 170.4], [779.3, 187.1], [615.2, 362.9], [597.7, -558.2], [1139.5, -334.4], [38.2, 806.1], [2.9, -748.9], [1.4, -816.7], [597.8, 518.4], [219.4, 347.9], [836.7, 218.8], [412.9, 229.0], [213.2, 1049.9], [319.8, 1119.7], [860.1, 164.8], [-159.8, 774.7], [-1052, -0.8], [-417, -446.6], [551.4, 992.7], [-194.6, -32.9], [356.3, 221.0], [-317.6, -244.6]] as Vec2[]).map(p => site(...p));

type Laid = { rings: Vec2[][]; color: number; rise: number; layer: Layer };
/** Two pavings meet along one straight line, or along the edge of the path that runs on. A joint that bends moves to the line that
 * changes the least paving: one of its own stretches carried on to the lawn, or the line between its ends. A road keeps its ground. */
export function straightenJoints(layers: Laid[], campus: Map<number, C.Paths>, roads: ReadonlySet<number>, emit: (pieces: C.ExPolygon[], color: number) => void): void {
  const size = (paths: C.Paths) => Math.abs(paths.reduce((sum, ring) => sum + C.Clipper.Area(ring), 0)) / scale ** 2;
  const reaches = (l: Laid, [a, b, c, d]: number[]) => { let x = Infinity, y = Infinity, u = -Infinity, v = -Infinity; for (const [e, n] of l.rings[0]) { x = Math.min(x, e); y = Math.min(y, n); u = Math.max(u, e); v = Math.max(v, n); } return x < c && u > a && y < d && v > b; };
  // Moving one joint can leave its neighbour bent, so look twice
  for (let pass = 0; pass < 2; pass++) for (const { line, bend, tones: [one, two] } of bentJoints(layers, [SOIL], roads)) {
    const es = line.map(p => p[0]), ns = line.map(p => p[1]), box = [Math.min(...es) - SEAM_REACH, Math.min(...ns) - SEAM_REACH, Math.max(...es) + SEAM_REACH, Math.max(...ns) + SEAM_REACH], view = [contour([[box[0], box[1]], [box[2], box[1]], [box[2], box[3]], [box[0], box[3]]])];
    const near = layers.filter(l => l.layer === "surface" && (l.color === one || l.color === two) && reaches(l, box)), of = (color: number) => clip(near.filter(l => l.color === color).flatMap(l => l.rings.map((r, k) => contour(r, k > 0))), view, C.ClipType.ctIntersection);
    const first = of(one), second = of(two), both = expand(expand(clip([...first, ...second]), 0.015), -0.015), last = line.length - 1, street = roads.has(one) || roads.has(two); const choices: { cost: number; toFirst: C.Paths; toSecond: C.Paths }[] = [];
    // Where a stretch is carried on, it ends as soon as it comes near the lawn, whose edge often runs almost along it
    const deep = expand(both, -0.06), firm = (x: number, y: number) => deep.reduce((n, ring) => n + (C.Clipper.PointInPolygon({ X: Math.round(x * scale), Y: Math.round(y * scale) }, ring) !== 0 ? 1 : 0), 0) % 2 === 1;
    const carried = (p: Vec2, q: Vec2): Vec2 | undefined => { const l = Math.hypot(q[0] - p[0], q[1] - p[1]); for (let t = 0.05; t < SEAM_REACH - 0.5; t += 0.05) { const at: Vec2 = [q[0] + (q[0] - p[0]) / l * t, q[1] + (q[1] - p[1]) / l * t]; if (!firm(...at)) return at; } return undefined; };
    // From the end of a course over the nearest edge of the paving, since the lawn often begins in a curve that the course only grazes
    const edges = both.map(toMetres), nearest = (x: number, y: number) => {
      let near = Infinity, to: Vec2 = [x, y];
      for (const ring of edges) for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
        const [a, b] = ring[j], u = ring[i][0] - a, v = ring[i][1] - b, t = Math.max(0, Math.min(1, ((x - a) * u + (y - b) * v) / (u * u + v * v || 1))), d = Math.hypot(a + u * t - x, b + v * t - y); if (d < near) { near = d; to = [a + u * t, b + v * t]; }
      }
      return { near, to };
    }, out = ([x, y]: Vec2): Vec2 => {
      const [a, b] = nearest(x, y).to; let far = 0, to: Vec2 = [a, b];
      for (let k = 0; k < 24; k++) { const p: Vec2 = [a + Math.cos(k * Math.PI / 12) * 0.12, b + Math.sin(k * Math.PI / 12) * 0.12]; if (edges.filter(r => pointInRing(...p, r)).length % 2) continue; const { near } = nearest(...p); if (near > far) { far = near; to = p; } }
      return to;
    };
    // Only the paving along the joint changes, not another path on the same side
    const old = new C.ClipperOffset(4), strip: C.Paths = []; old.AddPath(line.map(([x, y]) => ({ X: Math.round(x * scale), Y: Math.round(y * scale) })), C.JoinType.jtSquare, C.EndType.etOpenButt); old.Execute(strip, 0.1 * scale); const around = expand(strip, 1.2);
    const beside = (side: C.Paths, kept: C.Paths) => clipExPolygons(clip(side, both, C.ClipType.ctIntersection), kept).map(({ outer, holes }) => [outer, ...holes]).filter(piece => expand(piece, -0.002).length && clip(piece, size(piece) < 0.2 ? around : strip, C.ClipType.ctIntersection).length).flat();
    // The straight line between the ends serves where it runs along the joint, or squarely across a path that pokes into the other
    const way = (p: Vec2, q: Vec2) => Math.atan2(q[1] - p[1], q[0] - p[0]) * 180 / Math.PI, apart = (a: number, b: number) => { const d = Math.abs(a - b) % 180; return Math.min(d, 180 - d); };
    const ends = way(line[0], line[last]), legs = line.slice(1).map((p, i) => ({ way: way(line[i], p), long: Math.hypot(p[0] - line[i][0], p[1] - line[i][1]) })), poke = last > 2 && bendAt(line[0], line[1], [line[1][0] + line[last][0] - line[last - 1][0], line[1][1] + line[last][1] - line[last - 1][1]]) > 140;
    const asked = CORNER_TO_CORNER.some(([x, y]) => line.some(p => Math.hypot(p[0] - x, p[1] - y) < 1)), direct = asked || (poke ? apart(legs[0].way, ends) > 50 : legs.some(l => l.long > 0.6 && apart(l.way, ends) < 15));
    const tries: { course: Vec2[]; extra: number }[] = !direct ? [] : [{ course: [line[0], line[last]], extra: street || poke ? 0 : 1 }];
    for (let i = 0; i < last && !asked; i++) {
      const p = line[i], q = line[i + 1]; if (Math.hypot(q[0] - p[0], q[1] - p[1]) < 0.4) continue;
      // The joint keeps its course up to this stretch, or the stretch is carried on from there to the lawn
      const before = line.slice(0, i + 1), after = line.slice(i + 1), back = i > 0 ? carried(q, p) : undefined, fore = i < last - 1 ? carried(p, q) : undefined;
      if (fore) tries.push({ course: [...before, fore], extra: 0 }); if (back) tries.push({ course: [back, ...after], extra: 0 }); if (back && fore) tries.push({ course: [back, fore], extra: 0 });
    }
    const asLayers = (paths: C.Paths, color: number) => clipExPolygons(paths).map(({ outer, holes }) => ({ layer: "surface", color, rings: [outer, ...holes].map(toMetres) }));
    const parts = (paths: C.Paths) => clipExPolygons(paths).filter(({ outer }) => size([outer]) > 0.3).length;
    const slim = (paths: C.Paths) => size(clip(paths, expand(expand(paths, -0.6), 0.63)));
    const bends = (a: C.Paths, b: C.Paths) => bentJoints([...asLayers(a, one), ...asLayers(b, two)], [], roads).reduce((sum, j) => sum + j.bend, 0), bent = bends(first, second);
    for (const { course, extra } of tries) for (const close of [false, true]) {
      const sharpest = Math.max(0, ...course.slice(1, -1).map((p, i) => bendAt(course[i], p, course[i + 2]))); if (sharpest > GENTLE) continue;
      const slit = new C.ClipperOffset(4), thin: C.Paths = [];
      slit.AddPath([out(course[0]), ...course, out(course[course.length - 1])].filter((p, k, all) => !k || Math.hypot(p[0] - all[k - 1][0], p[1] - all[k - 1][1]) > 0.01).map(([x, y]) => ({ X: Math.round(x * scale), Y: Math.round(y * scale) })), C.JoinType.jtSquare, C.EndType.etOpenButt); slit.Execute(thin, 0.003 * scale);
      // Seen through a small window too, since the two pavings often meet again behind an island of lawn
      const xs = [...course, ...line].map(p => p[0]), ys = [...course, ...line].map(p => p[1]), pane = !close ? view : [contour([[Math.min(...xs) - 1, Math.min(...ys) - 1], [Math.max(...xs) + 1, Math.min(...ys) - 1], [Math.max(...xs) + 1, Math.max(...ys) + 1], [Math.min(...xs) - 1, Math.max(...ys) + 1]])], seen = clip(both, pane, C.ClipType.ctIntersection), rim = clip(pane, expand(pane, -0.02));
      const reach = expand(thin, 0.02), sides = clipExPolygons(seen, thin).map(({ outer, holes }) => [outer, ...holes]).filter(side => size(side) > 0.05 && size(clip(side, reach, C.ClipType.ctIntersection)) > 0.001);
      if (sides.length !== 2) continue;
      const share = sides.map(side => [size(clip(side, first, C.ClipType.ctIntersection)), size(clip(side, second, C.ClipType.ctIntersection))]), own = share[0][0] / (share[0][0] + share[0][1]) > share[1][0] / (share[1][0] + share[1][1]) ? 0 : 1;
      // Everything beside the joint that lies on the wrong side of the new line, with the hairline gaps along the old one
      const wrong = [...beside(sides[own], first), ...beside(sides[1 - own], second)], zone = clip(expand(wrong, 0.03), both, C.ClipType.ctIntersection), toFirst = clip(zone, [...sides[own], ...expand(thin, 0.001)], C.ClipType.ctIntersection), toSecond = clip(zone, toFirst.length ? toFirst : thin);
      if (size(clip(wrong, rim, C.ClipType.ctIntersection)) > 0.002) continue; // more of it lies outside the window
      const swap = size(wrong), length = course.slice(1).reduce((sum, p, i) => sum + Math.hypot(p[0] - course[i][0], p[1] - course[i][1]), 0), after = [clip([...first, ...toFirst], toSecond.length ? toSecond : thin), clip([...second, ...toSecond], toFirst.length ? toFirst : thin)];
      if ([first, second].some((was, k) => size(after[k]) < size(was) && parts(after[k]) < parts(was))) continue; // a short walk to a door stays
      // A long slanting joint reads as a wedge, so a shorter one is worth some paving, and so is one that joins two ends of a path
      const cost = swap + extra + length * 0.15 + sharpest * 0.02 + (parts(after[0]) + parts(after[1]) - parts(first) - parts(second)) * 3;
      if (swap > (poke || asked ? MOST_POKING : MOST_SWAPPED) || roads.has(two) && size(beside(sides[own], first)) > 0.05 || roads.has(one) && size(beside(sides[1 - own], second)) > 0.05) continue;
      if ([first, second].some((was, k) => roads.has(k ? two : one) && size(after[k]) > size(was) + 0.05 && slim(after[k]) > slim(was) + 1.5)) continue; // a drive grows no tongue beside a walk
      const left = bends(after[0], after[1]); if (left > bent - bend * 0.6) continue;
      choices.push({ cost, toFirst, toSecond });
    }
    // The cheapest line serves, unless it leaves a new zigzag or notch, for example where it would run on under a kerb
    const rest = layers.filter(l => l.layer === "surface" && !near.includes(l) && reaches(l, box)), here = (e: number, n: number) => e > box[0] + 1 && e < box[2] - 1 && n > box[1] + 1 && n < box[3] - 1;
    const flaws = (pieces: PavedPiece[]) => zigzags(pieces, here).length + notches(pieces, here, [SOIL]).length;
    const laid = ({ toFirst, toSecond }: { toFirst: C.Paths; toSecond: C.Paths }) => ([[one, toFirst, toSecond], [two, toSecond, toFirst]] as const).map(([color, more, less]) => {
      const rings = clip([...near.filter(l => l.color === color).flatMap(l => l.rings.map((r, k) => contour(r, k > 0))), ...more], less);
      // Slabs that were laid side by side have hairline gaps, which close as the slabs become one
      return { color, pieces: clipExPolygons(rings).filter(({ outer }) => expand([outer], -0.01).length).map(({ outer, holes }) => ({ outer, holes: holes.filter(hole => expand([[...hole].reverse()], -0.02).length) })) };
    });
    const seams = (choice: { toFirst: C.Paths; toSecond: C.Paths }) => flaws([...rest, ...laid(choice).flatMap(({ color, pieces }) => pieces.map(({ outer, holes }) => ({ layer: "surface", color, rings: [outer, ...holes].map(toMetres) })))]);
    const had = choices.length ? seams({ toFirst: [], toSecond: [] }) : 0;
    // A move can leave slivers of a finger's width along the kerb. They go to the paving on the other side
    const tidy = ({ cost, toFirst, toSecond }: { cost: number; toFirst: C.Paths; toSecond: C.Paths }, thick: number) => {
      const spot = expand([...toFirst, ...toSecond], 1.2), slivers = (paths: C.Paths) => { const seen = clip(paths, spot, C.ClipType.ctIntersection); return clip(clip(seen, expand(expand(seen, -thick), thick * 1.1)), expand(clip(paths, spot), 0.01)); };
      const one = clip([...first, ...toFirst], toSecond), two = clip([...second, ...toSecond], toFirst), a = slivers(one), b = slivers(two);
      return { cost: cost + 0.01, toFirst: clip([...toFirst, ...b], a), toSecond: clip([...toSecond, ...a], b) };
    };
    const best = choices.flatMap(choice => [choice, tidy(choice, 0.05), tidy(choice, 0.03)]).sort((a, b) => a.cost - b.cost).find(choice => seams(choice) <= had);
    if (!best) continue;
    const anew = laid(best); for (const l of near) layers.splice(layers.indexOf(l), 1);
    for (const [k, [color, more, less]] of ([[one, best.toFirst, best.toSecond], [two, best.toSecond, best.toFirst]] as const).entries()) {
      emit(anew[k].pieces, color); if (campus.has(color)) campus.set(color, clip([...campus.get(color)!, ...more], less));
    }
    const moved = [...best.toFirst, ...best.toSecond];
    for (let i = layers.length - 1; i >= 0; i--) if (layers[i].layer === "joint" && reaches(layers[i], box) && clip([contour(layers[i].rings[0])], moved, C.ClipType.ctIntersection).length) layers.splice(i, 1);
  }
}

// Use the final footprint for movement too. Index boundary segments by northing
// in a flat array so walking-height queries only cross a handful of edges with zero Map hashing.
function footprintTest(paths: C.Paths) {
  let minX = Infinity, maxX = -Infinity, minRow = Infinity, maxRow = -Infinity;
  const rings: Vec2[][] = [];
  for (let p = 0; p < paths.length; p++) {
    const ring = toMetres(paths[p]);
    if (ring.length < 3) continue;
    rings.push(ring);
    for (let i = 0; i < ring.length; i++) {
      const x = ring[i][0], y = ring[i][1];
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      const r = Math.floor(y);
      if (r < minRow) minRow = r;
      if (r > maxRow) maxRow = r;
    }
  }
  if (rings.length === 0) return undefined;
  const rowCount = maxRow - minRow + 1;
  const rows: (number[] | undefined)[] = new Array(rowCount);
  for (let p = 0; p < rings.length; p++) {
    const ring = rings[p];
    let ax = ring[ring.length - 1][0], ay = ring[ring.length - 1][1];
    for (let i = 0; i < ring.length; i++) {
      const bx = ring[i][0], by = ring[i][1];
      if (ay !== by) {
        const r0 = Math.floor(ay < by ? ay : by) - minRow;
        const r1 = Math.floor(ay > by ? ay : by) - minRow;
        const invDy = (bx - ax) / (by - ay);
        for (let r = r0; r <= r1; r++) {
          let list = rows[r];
          if (!list) { list = []; rows[r] = list; }
          list.push(ax, ay, by, invDy);
        }
      }
      ax = bx; ay = by;
    }
  }
  return { minX, maxX, minRow, rows };
}

function contains(index: ReturnType<typeof footprintTest>, e: number, n: number): boolean {
  if (!index) return false;
  const { minX, maxX, minRow, rows } = index;
  if (e < minX || e > maxX) return false;
  const ri = Math.floor(n) - minRow;
  if (ri < 0 || ri >= rows.length) return false;
  const edges = rows[ri];
  if (!edges) return false;
  let inside = false;
  for (let i = 0; i < edges.length; i += 4) {
    const ay = edges[i + 1], by = edges[i + 2];
    if ((ay > n) !== (by > n) && e < edges[i] + (n - ay) * edges[i + 3]) inside = !inside;
  }
  return inside;
}
