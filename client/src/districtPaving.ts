import { stationBounds } from "./transitPlaza";
import C from "clipper-lib";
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
import { site } from "./a05Site";
import { CAMPUS_COLORS, RING_ROAD, SOIL } from "./campusPaving";
import { ZONES } from "./zones";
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

/**
 * Whether a way is drawn by the shared paving. That is the whole map, so every path, road and lot is joined to the next one along
 * its full width, and none ends in a half circle. Only the decks of bridges are drawn apart.
 */
export const inDistrict = (_a: Vec2, _b?: Vec2): boolean => true;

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
      else if (A11_ROAD_LOTS.has(lot.id)) this.roads.set(0x4b4f56, [...this.roads.get(0x4b4f56) ?? [], ...rings]);
      else if (A08_ROAD_LOTS.has(lot.id) || A10_ROAD_LOTS.has(lot.id) || A12_ROAD_LOTS.has(lot.id)) this.roads.set(0x54585f, [...this.roads.get(0x54585f) ?? [], ...rings]);
      else (A06_JOINED_LOTS.has(lot.id) || A04_LOT_IDS.has(lot.id) || A07_LOT_IDS.has(lot.id) || A08_LOT_IDS.has(lot.id) || A09_LOT_IDS.has(lot.id) || A10_LOT_IDS.has(lot.id) || A11_LOT_IDS.has(lot.id) || A12_LOT_IDS.has(lot.id) || A13_LOT_IDS.has(lot.id) || A14_LOT_IDS.has(lot.id) || A15_LOT_IDS.has(lot.id) || A16_LOT_IDS.has(lot.id) ? this.driveLots : this.lots).push(...rings);
    }
    this.add(PUMP_RING, PUMP_SLAB, true);
  }

  add(points: Vec2[], color: number, road: boolean, first = false, rank = 0): void {
    if (!road && !first) this.pieces.push({ rings: [contour(points)], color, rank });
    const layers = road ? this.roads : first ? this.trails : this.walks;
    if (!layers.has(color)) layers.set(color, []);
    layers.get(color)!.push(contour(points));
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
    this.add(corners, color, road, first, rank);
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

  // Keep the border open where a run continues into the neighbouring district.
  flush(points: Vec2[]): void {
    this.flat.push(contour(points));
  }

  continuation(points: Vec2[]): void {
    this.neighbours.push(contour(points));
  }

  /** Campus paving with the widest piece on top, by colour. Scraps take the paving that they touch most. */
  private widest(zone: C.Paths, blocked: C.Paths, sidewalks: C.Paths, concrete: number): Map<number, C.Paths> {
    const size = (paths: C.Paths) => Math.abs(paths.reduce((sum, ring) => sum + C.Clipper.Area(ring), 0)) / scale ** 2;
    const groups = new Map<string, { color: number; rank: number; rings: C.Paths }>();
    for (const { rings, color, rank } of this.pieces) {
      if (rank === SIDEWALK || !CAMPUS_COLORS.has(color) && color !== concrete) continue;
      const part = clip(rings, zone, C.ClipType.ctIntersection); if (!part.length) continue;
      // A small pad in front of a door gives way to the walk that passes it
      const wide = Math.round((rank || Math.min(breadth(rings), size(rings) / 12)) * 10) / 10, key = `${wide}/${color}`, group = groups.get(key);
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

    // Offset once around the whole network. The higher vehicle curb stops
    // at every walk or crossing. The narrow flush edging closes the rest.
    const underSteps = elevated.length ? expand(elevated, 0.13) : [];
    // The neighbour's end may be turned slightly, so overlap it to keep a curb out of the slit.
    const beyond = this.neighbours.length ? expand(clip(this.neighbours), 0.1) : [];
    const blocked = [...taken, ...beyond, ...underSteps, ...this.solid];
    // A curb that doubles back at the mouth of a drive meets itself in a neck of no width, and
    // the triangles then cover the lawn inside. Squeezed between a drive and a walk it is only a raised
    // thread. So it is parted wherever it is under 12 cm wide, and no piece under 3 m stays: the flush edging fills in.
    const parted = (paths: C.Paths, least: number) => clipExPolygons(expand(expand(paths, -least / 2), least / 2));
    const curbs = clip(expand(drives, 0.21), [...blocked, ...this.trackBeds, ...this.flat]), curbEx = parted(curbs, 0.12).filter(({ outer }) => C.JS.PerimeterOfPath(outer, true, 1) / scale / 2 >= 3);
    const curbRise = 0.075;
    emitEx(curbEx, 0xcecabf, curbRise, "border");
    const curb = C.JS.ExPolygonsToPaths(curbEx);
    // Campus paving meets the lawn without a border. Its own slabs turn down into the ground.
    // Rounding leaves hairlines between its pieces, which must not get a border of their own.
    const units = expand(clip([...campus.values()].flat()), 0.004);
    const edgeEx = parted(clip(expand(units.length ? clip(taken, units) : taken, 0.095), [...blocked, ...curb]), 0.01);
    emitEx(edgeEx, 0xbcb9ae, 0, "border");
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
