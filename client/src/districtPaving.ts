import { stationBounds } from "./transitPlaza";
import C from "clipper-lib";
import type { ParkingLot, Path, Railway, Vec2 } from "@wc/shared";
import { A06_JOINED_LOTS, PUMP_RING, PUMP_SLAB, STATION_LOT, STATION_PAVING } from "./a06Site";
import { A04_LOT_IDS } from "./a04Site";
import { A07_LOT_IDS } from "./a07Site";
import { A08_LOT_IDS, A08_ROAD_LOTS } from "./a08Site";
import { A09_LOT_IDS, A09_PIECES, A09_ROAD_LOTS } from "./a09Site";
import { A10_LOT_IDS, A10_ROAD_LOTS, LOT_MOUTH } from "./a10Site";
import { A11_LOT_IDS, A11_RING, A11_ROAD_LOTS, A11_SEAMS } from "./a11Site";
import { A12_LOT_IDS, A12_RING, A12_ROAD_LOTS } from "./a12Site";
import { A13_LOT_IDS, A13_PIECES } from "./a13Site";
import { A14_LOT_IDS, A14_RING } from "./a14Site";
import { A15_LOT_IDS, A15_PIECES } from "./a15Site";
import { A16_LOT_IDS, A16_PIECES, A16_SEAMS } from "./a16Site";
import { site } from "./a05Site";
import { CAMPUS_COLORS, RING_ROAD } from "./campusPaving";
import { A01_GUARD, A02_POLY, A03_POLY, A04_POLY, A05_POLY, A06_POLY, A07_POLY, A08_POLY, A10_POLY } from "./terrain";

// Boolean operations use integer coordinates. The same rounded vertices go to
// both sides of each joint, including the opening through a raised curb.
const scale = 10000;
/** Widest slit between two campus paths and largest enclosed scrap of lawn that are paved over, in metres and square metres. */
const SLIT = 0.7, SCRAP = 3;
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
const inSeagram = (a: Vec2, b: Vec2) => intersects(A10_POLY, 8, ...a, ...b);
const inA09 = (a: Vec2, b: Vec2) => A09_PIECES.some(piece => intersects(piece, 8, ...a, ...b));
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

// The survey rings are convex and clockwise. Include through segments with both
// endpoints outside, stopping on the original miter at the next map node.
export function inDistrict([x, y]: Vec2, [u, v]: Vec2 = [x, y]): boolean {
  return intersects(A01_GUARD, 12, x, y, u, v) || intersects(A02_POLY, 8, x, y, u, v) ||
    intersects(A03_POLY, eastMargin, x, y, u, v) || inA05(eastMargin, x, y, u, v) || inA06([x,y], [u,v]) || inA04([x, y], [u, v]) || inAlbert([x, y], [u, v]) || inA09([x, y], [u, v]) || inSeagram([x, y], [u, v]) || intersects(A11_RING, eastMargin, x, y, u, v) || [...A11_SEAMS, ...A16_SEAMS].some(seam => intersects(seam, 0, x, y, u, v)) || intersects(A12_RING, eastMargin, x, y, u, v) || intersects(A14_RING, eastMargin, x, y, u, v) || [...A13_PIECES, ...A15_PIECES, ...A16_PIECES].some(piece => intersects(piece, eastMargin, x, y, u, v)) ||
    intersects(stationBounds, 0, x, y, u, v);
}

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

// Drives cross the A05 margin before reaching these lots on the far side
// of Lester and north of WCRI. Reserve their asphalt through the full join.
const a05ApproachLots = new Set(["w421343244", "w556537851", "w556551467", "w1583730156"]);

export function districtLot(lot: ParkingLot): boolean {
  return lot.id === "w1206523415" || a05ApproachLots.has(lot.id) || lot.footprint.some(p => inDistrict(p));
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
  private continuousWalks: C.Paths = [];
  private joints: C.Paths = [];
  private eastJoints: C.Paths = [];
  private neighbours: C.Paths = [];
  /** Where asphalt meets the lawn without a raised curb. */
  private flat: C.Paths = [];
  private ends = new Map<string, { corners: Vec2[]; color: number; road: boolean; first: boolean; sidewalk: boolean }>();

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
      if (!districtLot(lot)) continue;
      const rings = [contour(lot.footprint), ...(lot.holes ?? []).map(h => contour(h, true))];
      if (lot.id === STATION_LOT) this.roads.set(STATION_PAVING, rings);
      else if (A09_ROAD_LOTS.has(lot.id)) { const tone = A09_ROAD_LOTS.get(lot.id)!; this.roads.set(tone, [...this.roads.get(tone) ?? [], ...rings]); }
      else if (A11_ROAD_LOTS.has(lot.id)) this.roads.set(0x4b4f56, [...this.roads.get(0x4b4f56) ?? [], ...rings]);
      else if (A08_ROAD_LOTS.has(lot.id) || A10_ROAD_LOTS.has(lot.id) || A12_ROAD_LOTS.has(lot.id)) this.roads.set(0x54585f, [...this.roads.get(0x54585f) ?? [], ...rings]);
      else (A06_JOINED_LOTS.has(lot.id) || A04_LOT_IDS.has(lot.id) || A07_LOT_IDS.has(lot.id) || A08_LOT_IDS.has(lot.id) || A09_LOT_IDS.has(lot.id) || A10_LOT_IDS.has(lot.id) || A11_LOT_IDS.has(lot.id) || A12_LOT_IDS.has(lot.id) || A13_LOT_IDS.has(lot.id) || A14_LOT_IDS.has(lot.id) || A15_LOT_IDS.has(lot.id) || A16_LOT_IDS.has(lot.id) ? this.driveLots : this.lots).push(...rings);
    }
    this.add(PUMP_RING, PUMP_SLAB, true);
  }

  add(points: Vec2[], color: number, road: boolean, first = false): void {
    const layers = road ? this.roads : first ? this.trails : this.walks;
    if (!layers.has(color)) layers.set(color, []);
    layers.get(color)!.push(contour(points));
  }

  /** An open court with planted islands. A walk that crosses an island covers it. */
  court([ring, ...islands]: Vec2[][], color: number, road: boolean): void {
    this.add(ring, color, road);
    (road ? this.roads : this.walks).get(color)!.push(...islands.map(r => contour(r, true)));
  }

  /** A piece of sidewalk that ends the asphalt trails meeting it. */
  walk(points: Vec2[], color: number): void {
    this.add(points, color, false);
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
    this.add(corners, color, road, first);
    if (sidewalk) {
      const strip = contour(corners);
      this.sidewalks.push(strip);
      // The short driveway aprons carry the through sidewalk. The
      // Campus Court aisle stays asphalt.
      if (through && !LOT_MOUTH.every(q => [a, b].some(p => Math.hypot(p[0] - q[0], p[1] - q[1]) < 0.05)) && (inA06(a, b) || inA04(a, b) || inAlbert(a, b) || apronNodes.some(([x, y]) => (a[0] === x && a[1] === y) || (b[0] === x && b[1] === y)))) {
        this.continuousWalks.push(strip);
      }
    }
    for (const [i, point] of [a, b].entries()) {
      const key = [road, first, color, ...point].join("/");
      const end = this.ends.get(key) ?? { corners: [], road, color, first, sidewalk: false };
      end.sidewalk ||= sidewalk;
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

  // Keep the border open where a run continues into the neighbouring district.
  flush(points: Vec2[]): void {
    this.flat.push(contour(points));
  }

  continuation(points: Vec2[]): void {
    this.neighbours.push(contour(points));
  }

  /** Keep the clipped outlines separate from the much larger draped triangle buffers. */
  plan(options: {
    roadPriority: number[]; aprons: Vec2[][]; service: number; concrete: number; joint: number;
    asphalt: number; cycle: number; boardwalk: Vec2[]; elevated: Vec2[][];
  }) {
    for (const { corners, color, road, first, sidewalk } of this.ends.values()) {
      if (corners.length < 4) continue;
      const hull = junction(corners);
      if (hull.length < 3) continue;
      this.add(hull, color, road, first);
      // A trail ends at the whole corner of a sidewalk, too.
      if (sidewalk) this.sidewalks.push(contour(hull));
    }
    const layers: { rings: Vec2[][]; color: number; rise: number; layer: Layer }[] = [];
    const emitEx = (exPolys: C.ExPolygon[], color: number, rise = 0, layer: Layer = "surface") => {
      for (let i = 0; i < exPolys.length; i++) {
        const { outer, holes } = exPolys[i];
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
    const campus = new Map<number, C.Paths>();
    const sidewalks = expand(expand(clip(this.sidewalks), 0.12), -0.12);
    const elevated = clip(options.elevated.map(r => contour(r)));
    if ([...CAMPUS_COLORS].some(color => this.walks.has(color))) {
      // It stops at the sides of a stair, or it would show between the treads.
      const stairs = elevated.length ? expand(elevated, -0.05) : [];
      const street = [...sidewalks, ...stairs];
      for (const color of [...CAMPUS_COLORS].reverse()) if (this.walks.has(color)) campus.set(color, layer(clip(this.walks.get(color)!, street), color));
    }
    // Close the slits between sidewalk sections, so that no asphalt shows at their bends.
    layer(clip(this.walks.get(options.asphalt) ?? [], sidewalks), options.asphalt);
    // The WCRI timber walk replaces the path surface across the deck.
    layer([contour(options.boardwalk)], 0x9a7756);
    const concrete = layer(this.walks.get(options.concrete) ?? [], options.concrete);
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
      const whole = clip([...within(taken), ...within(expand(within(drives), 0.21)), ...within(elevated)]), closed = expand(expand(whole, SLIT / 2), -SLIT / 2);
      const scraps = clipExPolygons(closed).flatMap(({ holes }) => holes.filter(hole => size([hole]) < SCRAP).map(hole => [...hole].reverse()));
      for (const { outer, holes } of clipExPolygons(within([...closed, ...scraps]), [...whole])) {
        const gap = [outer, ...holes];
        if (size(gap) < 0.01) continue;
        const beside = expand(gap, 0.12), [color, length] = [...campus, [options.concrete, concrete] as const].map(([color, visible]) => [color, size(clip(visible, beside, C.ClipType.ctIntersection))]).reduce((a, b) => b[1] > a[1] ? b : a);
        if (length < 0.005) continue;
        emitEx([{ outer, holes }], color);
        (campus.get(color) ?? concrete).push(...gap);
        taken.push(...gap);
      }
      taken = clip(taken);
    }

    // Offset once around the whole network. The higher vehicle curb stops
    // at every walk or crossing. The narrow flush edging closes the rest.
    const underSteps = elevated.length ? expand(elevated, 0.13) : [];
    // The neighbour's end may be turned slightly, so overlap it to keep a curb out of the slit.
    const beyond = this.neighbours.length ? expand(clip(this.neighbours), 0.1) : [];
    const blocked = [...taken, ...beyond, ...underSteps];
    // A curb that doubles back at the mouth of a drive meets itself in a neck of no width, and
    // the triangles then cover the lawn inside. Part it wherever it is under 2 cm wide.
    const parted = (paths: C.Paths, least: number) => clipExPolygons(expand(expand(paths, -least / 2), least / 2));
    const curbs = clip(expand(drives, 0.21), [...blocked, ...this.trackBeds, ...this.flat]), curbEx = parted(curbs, 0.02);
    const curbRise = 0.075;
    emitEx(curbEx, 0xcecabf, curbRise, "border");
    const curb = C.JS.ExPolygonsToPaths(curbEx);
    // Campus paving meets the lawn without a border. Its own slabs turn down into the ground.
    // Rounding leaves hairlines between its pieces, which must not get a border of their own.
    const units = expand(clip([...campus.values()].flat()), 0.004);
    const edgeEx = parted(clip(expand(units.length ? clip(taken, units) : taken, 0.095), [...blocked, ...curbs]), 0.01);
    emitEx(edgeEx, 0xbcb9ae, 0, "border");
    const edge = C.JS.ExPolygonsToPaths(edgeEx);
    for (const [color, visible] of campus) {
      const lip = clipExPolygons(expand(visible, 0.02), [...blocked, ...curbs, ...edge]);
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
