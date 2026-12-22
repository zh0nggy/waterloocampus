import { stationBounds } from "./transitPlaza";
import C from "clipper-lib";
import type { ParkingLot, Railway, Vec2 } from "@wc/shared";
import { A01_GUARD, A02_POLY, A03_POLY, A05_POLY } from "./terrain";

// Boolean operations use integer coordinates. The same rounded vertices go to
// both sides of each joint, including the opening through a raised curb.
const scale = 10000;
const toMetres = (ring: C.Path): Vec2[] => ring.map(({ X, Y }) => [X / scale, Y / scale]);

function contour(points: Vec2[], hole = false): C.Path {
  const ring = points.map(([x, y]) => ({ X: Math.round(x * scale), Y: Math.round(y * scale) }));
  return C.Clipper.Orientation(ring) === hole ? ring.reverse() : ring;
}

function clip(paths: C.Paths, mask: C.Paths = [], operation = mask.length ? C.ClipType.ctDifference : C.ClipType.ctUnion): C.Paths {
  if (!paths.length) return [];
  const c = new C.Clipper();
  c.StrictlySimple = true;
  c.AddPaths(paths, C.PolyType.ptSubject, true);
  c.AddPaths(mask, C.PolyType.ptClip, true);
  const result: C.Paths = [];
  const fill = C.PolyFillType.pftNonZero;
  c.Execute(operation, result, fill, fill);
  return result;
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
    intersects(A03_POLY, eastMargin, x, y, u, v) || inA05(eastMargin, x, y, u, v) ||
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
  return a05ApproachLots.has(lot.id) || lot.footprint.some(p => inDistrict(p));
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

// Keep holes attached to the correct outer outline after clipping.
function polygons(paths: C.Paths): Vec2[][][] {
  if (!paths.length) return [];
  const c = new C.Clipper();
  c.StrictlySimple = true;
  c.AddPaths(paths, C.PolyType.ptSubject, true);
  const tree = new C.PolyTree();
  const fill = C.PolyFillType.pftNonZero;
  c.Execute(C.ClipType.ctUnion, tree, fill, fill);
  return C.JS.PolyTreeToExPolygons(tree).map(({ outer, holes }) =>
    [toMetres(outer), ...holes.map(toMetres)]);
}

type Layer = "surface" | "border" | "joint";
type Draw = (rings: Vec2[][], color: number, rise: number, layer: Layer) => void;

/** Assemble the paved footprints before adding borders. Openings are the
 * actual intersections of the outlines, not distances to nearby centrelines. */
export class DistrictPaving {
  private roads = new Map<number, C.Paths>();
  private walks = new Map<number, C.Paths>();
  private lots: C.Paths = [];
  private sidewalks: C.Paths = [];
  private continuousWalks: C.Paths = [];
  private joints: C.Paths = [];
  private eastJoints: C.Paths = [];
  private neighbours: C.Paths = [];
  private ends = new Map<string, { corners: Vec2[]; color: number; road: boolean }>();

  private readonly trackBeds: C.Paths;
  readonly onTrack: (e: number, n: number) => boolean;

  constructor(parking: ParkingLot[], railways: Railway[]) {
    const beds = new C.ClipperOffset(2);
    for (const rail of railways) {
      if (!rail.bridge) beds.AddPath(contour(rail.points), C.JoinType.jtMiter, C.EndType.etOpenButt);
    }
    this.trackBeds = [];
    beds.Execute(this.trackBeds, 1.5 * scale);
    this.onTrack = footprintTest(this.trackBeds);
    for (const lot of parking) {
      if (!districtLot(lot)) continue;
      this.lots.push(contour(lot.footprint), ...(lot.holes ?? []).map(h => contour(h, true)));
    }
  }

  add(points: Vec2[], color: number, road: boolean): void {
    const layers = road ? this.roads : this.walks;
    if (!layers.has(color)) layers.set(color, []);
    layers.get(color)!.push(contour(points));
  }

  segment(a: Vec2, b: Vec2, corners: Vec2[], color: number, road: boolean, half: number, sidewalk = false): void {
    // Short legs and acute turns can fold a miter back on itself. Include
    // both full cross-sections in the union and bevel their outside corners.
    if (!road && (intersects(A02_POLY, 8, ...a, ...b) || intersects(A03_POLY, eastMargin, ...a, ...b) ||
        inA05(eastMargin, ...a, ...b) || intersects(stationBounds, 0, ...a, ...b))) {
      const dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy);
      const section = ([x, y]: Vec2, sign: number): Vec2 =>
        [x - sign * half * dy / len, y + sign * half * dx / len];
      corners = [section(a, 1), section(a, -1), section(b, -1), section(b, 1)];
    }
    this.add(corners, color, road);
    if (sidewalk) {
      const strip = contour(corners);
      this.sidewalks.push(strip);
      // The short driveway aprons carry the through sidewalk. The longer
      // accesses east of Lester and the Campus Court aisle stay asphalt.
      if (apronNodes.some(([x, y]) => (a[0] === x && a[1] === y) || (b[0] === x && b[1] === y))) {
        this.continuousWalks.push(strip);
      }
    }
    for (const [i, point] of [a, b].entries()) {
      const key = [road, color, ...point].join("/");
      const end = this.ends.get(key) ?? { corners: [], road, color };
      end.corners.push(corners[2 * i], corners[2 * i + 1]);
      this.ends.set(key, end);
    }
  }

  joint(corners: Vec2[]): void {
    const target = intersects(A02_POLY, 8, ...corners[0], ...corners[2]) ||
      intersects(A03_POLY, eastMargin, ...corners[0], ...corners[2]) ||
      inA05(eastMargin, ...corners[0], ...corners[2]) ? this.eastJoints : this.joints;
    target.push(contour(corners));
  }

  // Keep the border open where a run continues into the neighbouring district.
  continuation(points: Vec2[]): void {
    this.neighbours.push(contour(points));
  }

  render(draw: Draw, options: {
    roadPriority: number[]; aprons: Vec2[][]; service: number; concrete: number; joint: number;
    asphalt: number; cycle: number; boardwalk: Vec2[]; elevated: Vec2[][];
  }): (e: number, n: number) => number | undefined {
    for (const { corners, color, road } of this.ends.values()) {
      if (corners.length < 4) continue;
      const hull = junction(corners);
      if (hull.length >= 3) this.add(hull, color, road);
    }
    const emit = (paths: C.Paths, color: number, rise = 0, layer: Layer = "surface") => {
      for (const rings of polygons(paths)) draw(rings, color, rise, layer);
    };

    // Parking owns the whole footprint, including the ends of paths into a lot.
    let taken = clip(this.lots);
    const layer = (paths: C.Paths, color: number) => {
      const visible = clip(paths, taken);
      emit(visible, color);
      taken = clip([...taken, ...paths]);
      return visible;
    };
    for (const color of options.roadPriority) {
      const road = this.roads.get(color) ?? [];
      layer(color === options.service ? clip(road, this.continuousWalks) : road, color);
    }

    // Service aprons fill the space between paths. Only the actual drive
    // should interrupt the concrete. Keep the full apron for the outer curb.
    const aprons = options.aprons.map(ring => contour(ring));
    const drives = clip([...taken, ...aprons]);
    // Roads and lots own their crossings. A cycle track keeps its full
    // width across pedestrian approaches, including the sidewalk joints.
    layer(this.walks.get(options.cycle) ?? [], options.cycle);
    layer(clip(this.walks.get(options.asphalt) ?? [], this.sidewalks), options.asphalt);
    // The WCRI timber walk replaces the path surface across the deck.
    layer([contour(options.boardwalk)], 0x9a7756);
    const concrete = layer(this.walks.get(options.concrete) ?? [], options.concrete);
    for (const [color, paths] of this.walks) {
      if (color !== options.cycle && color !== options.asphalt && color !== options.concrete) layer(paths, color);
    }
    // Clip complete markings to the material that was actually triangulated.
    emit(clip(this.joints, concrete, C.ClipType.ctIntersection), options.joint, 0.005, "joint");
    // Leave 1 cm clear of the asphalt cut at oblique edges in East Campus and Engineering.
    emit(clip(this.eastJoints, expand(concrete, -0.01), C.ClipType.ctIntersection), options.joint, 0.005, "joint");
    layer(aprons, options.service);

    // Offset once around the whole network. The higher vehicle curb stops
    // at every walk or crossing. The narrow flush edging closes the rest.
    const underSteps = options.elevated.length ? expand(clip(options.elevated.map(r => contour(r))), 0.13) : [];
    const blocked = [...taken, ...this.neighbours, ...underSteps];
    const curb = clip(expand(drives, 0.21), [...blocked, ...this.trackBeds]);
    const curbRise = 0.075;
    emit(curb, 0xcecabf, curbRise, "border");
    const edge = clip(expand(taken, 0.095), [...blocked, ...curb]);
    emit(edge, 0xbcb9ae, 0, "border");
    const paved = footprintTest(clip([...taken, ...edge]));
    const raised = footprintTest(curb);
    return (e, n) => paved(e, n) ? 0 : raised(e, n) ? curbRise : undefined;
  }
}

// Use the final footprint for movement too. Index boundary segments by northing
// so a walking-height query only crosses a handful of edges, even on a long road.
function footprintTest(paths: C.Paths) {
  const rows = new Map<number, [Vec2, Vec2][]>();
  let min = Infinity, max = -Infinity;
  for (const path of paths) {
    const ring = toMetres(path);
    let a = ring[ring.length - 1];
    for (const b of ring) {
      min = Math.min(min, b[0]);
      max = Math.max(max, b[0]);
      for (let y = Math.floor(Math.min(a[1], b[1])); y <= Math.max(a[1], b[1]); y++) {
        if (!rows.has(y)) rows.set(y, []);
        rows.get(y)!.push([a, b]);
      }
      a = b;
    }
  }
  return (e: number, n: number) => {
    if (e < min || e > max) return false;
    const edges = rows.get(Math.floor(n));
    if (!edges) return false;
    let inside = false;
    for (const [[x, y], [u, v]] of edges) {
      if ((y > n) !== (v > n) && e < x + (u - x) * (n - y) / (v - y)) inside = !inside;
    }
    return inside;
  };
}
