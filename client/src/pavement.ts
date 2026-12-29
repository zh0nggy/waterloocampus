import type { ParkingLot, Path, PathKind, Vec2 } from "@wc/shared";

interface Box2D {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

interface SegItem {
  ax: number;
  ay: number;
  bx: number;
  by: number;
  dx: number;
  dy: number;
  invL2: number;
  halfW: number;
  kind: PathKind;
  kindBit: number;
  pathIdx: number;
  segIdx: number;
  lastSegment: boolean;
}

interface LotItem {
  id: string;
  footprint: Vec2[];
  holes: Vec2[][];
  box: Box2D;
}

export const PAVEMENT_HALF_W: Record<PathKind, number> = {
  arterial: 6.2,
  road: 4.0,
  service: 2.6,
  cycleway: 1.4,
  footway: 1.05,
  sidewalk: 1.0,
  crossing: 1.6,
};

export const PATH_KIND_BIT: Record<PathKind, number> = {
  arterial: 1,
  road: 2,
  service: 4,
  cycleway: 8,
  footway: 16,
  sidewalk: 32,
  crossing: 64,
};

export const MASK_ANY_ROAD = PATH_KIND_BIT.arterial | PATH_KIND_BIT.road | PATH_KIND_BIT.service;
export const MASK_MAIN_ROAD = PATH_KIND_BIT.arterial | PATH_KIND_BIT.road;
export const MASK_WALKWAY = PATH_KIND_BIT.sidewalk | PATH_KIND_BIT.footway | PATH_KIND_BIT.cycleway;
export const MASK_ALL_PATHS = 127;
// Additional flag for paths that share the smoothed concrete walking surface.
export const MASK_CONCRETE_WALK = 128;
export const MASK_ASPHALT_WALK = 256;
const UNIT_PAVING: ReadonlySet<string> = new Set(["slabs", "pavers", "planks", "herringbone", "setts"]);
export function isConcreteWalk(p: Path): boolean {
  return !p.bridge && (p.kind === "sidewalk" || (p.kind === "footway" && (!p.surface || UNIT_PAVING.has(p.surface))));
}

export function isAsphaltWalk(p: Path): boolean {
  return !p.bridge && p.kind === "footway" && p.surface === "asphalt";
}

export function isPavedWalk(p: Path): boolean {
  return isConcreteWalk(p) || isAsphaltWalk(p) || (!p.bridge && p.kind === "cycleway");
}

export function pathHalfWidth(p: Path): number {
  if (p.width !== undefined) return p.width / 2;
  if (p.kind === "footway" && p.surface) return p.surface === "dirt" ? 0.8 : UNIT_PAVING.has(p.surface) ? 1.2 : 1.4;
  return PAVEMENT_HALF_W[p.kind];
}

/** Subdivide a mitered border at drive openings, retaining the full runs between them. */
export function forEachCurbRun(
  left0: Vec2, right0: Vec2, left1: Vec2, right1: Vec2,
  segLen: number, maxLength: number,
  shouldSkip: (t: number, e: number, n: number) => boolean,
  draw: (start: number, end: number) => void,
): void {
  const emit = (start: number, end: number) => {
    if ((end - start) * segLen > 0.002) draw(start, end);
  };
  if (segLen < 0.01) return;
  const steps = Math.max(1, Math.ceil(segLen / 0.35));
  const blocked = (t: number) => shouldSkip(t,
    (left0[0] + (left1[0] - left0[0]) * t + right0[0] + (right1[0] - right0[0]) * t) * 0.5,
    (left0[1] + (left1[1] - left0[1]) * t + right0[1] + (right1[1] - right0[1]) * t) * 0.5);
  let skipping = blocked(0), start = 0;
  for (let k = 1; k <= steps; k++) {
    const t = k / steps;
    const next = blocked(t);
    if (skipping !== next) {
      // Refine the intersection instead of rounding the opening to the nearest bar.
      let lo = (k - 1) / steps, hi = t;
      for (let j = 0; j < 9; j++) {
        const mid = (lo + hi) / 2;
        if (blocked(mid) === skipping) lo = mid;
        else hi = mid;
      }
      if (!skipping) emit(start, lo);
      start = hi;
      skipping = next;
    }
    if (!skipping && (k === steps || (t - start) * segLen >= maxLength)) {
      emit(start, t);
      start = t;
    }
  }
}

const RING_BOX_CACHE = new WeakMap<Vec2[], [number, number, number, number]>();

export function pointInRing(x: number, y: number, ring: Vec2[]): boolean {
  const n = ring.length;
  if (n >= 6) {
    let box = RING_BOX_CACHE.get(ring);
    if (!box) {
      let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
      for (let i = 0; i < n; i++) {
        const px = ring[i][0], py = ring[i][1];
        if (px < minX) minX = px; if (px > maxX) maxX = px;
        if (py < minY) minY = py; if (py > maxY) maxY = py;
      }
      box = [minX, maxX, minY, maxY];
      RING_BOX_CACHE.set(ring, box);
    }
    if (x < box[0] || x > box[1] || y < box[2] || y > box[3]) return false;
  }
  let inside = false;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const yi = ring[i][1], yj = ring[j][1];
    if ((yi > y) === (yj > y)) continue;
    const xi = ring[i][0], xj = ring[j][0];
    if (x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** Prepare a fixed outline once for repeated grass and terrain samples. */
export function ringTest(ring: Vec2[]) {
  const { minX, maxX, minY, maxY } = polyBox(ring);
  return (x: number, y: number) =>
    x >= minX && x <= maxX && y >= minY && y <= maxY && pointInRing(x, y, ring);
}

function distSqToSeg(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
  const dx = bx - ax, dy = by - ay;
  const l2 = dx * dx + dy * dy;
  const t = l2 > 1e-8 ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / l2)) : 0;
  const ex = px - (ax + t * dx), ey = py - (ay + t * dy);
  return ex * ex + ey * ey;
}

function polyBox(ring: Vec2[]): Box2D {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const [x, y] of ring) {
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }
  return { minX, minY, maxX, maxY };
}

function cellKey(cx: number, cy: number): number {
  return ((cx + 32768) << 16) | ((cy + 32768) & 0xffff);
}

/**
 * Fast 2D spatial index over all parking lots and road/sidewalk segments so we can enforce
 * pavement clearance checks and clip curbs/sidewalks
 * out of intersections and parking lots.
 */
export class PavementIndex {
  /** Ground-level forecourts submitted by landmark builders before roads are batched. */
  readonly concretePads: Vec2[][] = [];
  /** Rise above the shared grade, or undefined beyond the finished outlines. */
  districtRiseAt?: (e: number, n: number) => number | undefined;
  /** Rise of the lawn beside campus paving. */
  turfRiseAt?: (e: number, n: number) => number;
  private readonly invCellSize: number;
  private segGrid: (number[] | undefined)[];
  private segMinCx = 0;
  private segMinCy = 0;
  private segCols = 0;
  private segRows = 0;
  private lotGrid: (number[] | undefined)[];
  private lotMinCx = 0;
  private lotMinCy = 0;
  private lotCols = 0;
  private lotRows = 0;
  private segs: SegItem[] = [];
  private lots: LotItem[] = [];
  private segStamp: Uint32Array;
  private lotStamp: Uint32Array;
  private stamp = 0;

  constructor(paths: Path[], parking: ParkingLot[], private cellSize = 20) {
    this.invCellSize = 1 / cellSize;
    const segTemp = new Map<number, number[]>();
    let sMinCx = Infinity, sMaxCx = -Infinity, sMinCy = Infinity, sMaxCy = -Infinity;
    paths.forEach((p, pathIdx) => {
      const halfW = pathHalfWidth(p);
      const kindBit = PATH_KIND_BIT[p.kind] |
        (isConcreteWalk(p) ? MASK_CONCRETE_WALK : isAsphaltWalk(p) ? MASK_ASPHALT_WALK : 0);
      for (let segIdx = 0; segIdx < p.points.length - 1; segIdx++) {
        const [ax, ay] = p.points[segIdx], [bx, by] = p.points[segIdx + 1];
        const dx = bx - ax, dy = by - ay;
        const l2 = dx * dx + dy * dy;
        if (l2 < 0.0025) continue;
        const idx = this.segs.length;
        this.segs.push({ ax, ay, bx, by, dx, dy, invL2: 1 / l2, halfW, kind: p.kind, kindBit, pathIdx, segIdx, lastSegment: segIdx === p.points.length - 2 });
        const pad = halfW + 3.2; // include the terrain grid points supporting the outer curb
        const minCx = this.cell(Math.min(ax, bx) - pad);
        const maxCx = this.cell(Math.max(ax, bx) + pad);
        const minCy = this.cell(Math.min(ay, by) - pad);
        const maxCy = this.cell(Math.max(ay, by) + pad);
        if (minCx < sMinCx) sMinCx = minCx; if (maxCx > sMaxCx) sMaxCx = maxCx;
        if (minCy < sMinCy) sMinCy = minCy; if (maxCy > sMaxCy) sMaxCy = maxCy;
        for (let cx = minCx; cx <= maxCx; cx++)
          for (let cy = minCy; cy <= maxCy; cy++) {
            const key = cellKey(cx, cy);
            let bucket = segTemp.get(key);
            if (!bucket) { bucket = []; segTemp.set(key, bucket); }
            bucket.push(idx);
          }
      }
    });
    if (sMinCx <= sMaxCx) {
      this.segMinCx = sMinCx; this.segMinCy = sMinCy;
      this.segCols = sMaxCx - sMinCx + 1; this.segRows = sMaxCy - sMinCy + 1;
      this.segGrid = new Array(this.segCols * this.segRows);
      for (const [key, bucket] of segTemp) {
        const cx = (key >>> 16) - 32768;
        const cy = (key & 0xffff) - 32768;
        this.segGrid[(cy - sMinCy) * this.segCols + (cx - sMinCx)] = bucket;
      }
    } else {
      this.segGrid = [];
    }

    const lotTemp = new Map<number, number[]>();
    let lMinCx = Infinity, lMaxCx = -Infinity, lMinCy = Infinity, lMaxCy = -Infinity;
    for (const lot of parking) {
      const box = polyBox(lot.footprint);
      const idx = this.lots.length;
      this.lots.push({ id: lot.id, footprint: lot.footprint, holes: lot.holes ?? [], box });
      const minCx = this.cell(box.minX - 2), maxCx = this.cell(box.maxX + 2);
      const minCy = this.cell(box.minY - 2), maxCy = this.cell(box.maxY + 2);
      if (minCx < lMinCx) lMinCx = minCx; if (maxCx > lMaxCx) lMaxCx = maxCx;
      if (minCy < lMinCy) lMinCy = minCy; if (maxCy > lMaxCy) lMaxCy = maxCy;
      for (let cx = minCx; cx <= maxCx; cx++)
        for (let cy = minCy; cy <= maxCy; cy++) {
          const key = cellKey(cx, cy);
          let bucket = lotTemp.get(key);
          if (!bucket) { bucket = []; lotTemp.set(key, bucket); }
          bucket.push(idx);
        }
    }
    if (lMinCx <= lMaxCx) {
      this.lotMinCx = lMinCx; this.lotMinCy = lMinCy;
      this.lotCols = lMaxCx - lMinCx + 1; this.lotRows = lMaxCy - lMinCy + 1;
      this.lotGrid = new Array(this.lotCols * this.lotRows);
      for (const [key, bucket] of lotTemp) {
        const cx = (key >>> 16) - 32768;
        const cy = (key & 0xffff) - 32768;
        this.lotGrid[(cy - lMinCy) * this.lotCols + (cx - lMinCx)] = bucket;
      }
    } else {
      this.lotGrid = [];
    }

    this.segStamp = new Uint32Array(this.segs.length);
    this.lotStamp = new Uint32Array(this.lots.length);
  }

  private getSegBucket(cx: number, cy: number): number[] | undefined {
    const x = cx - this.segMinCx, y = cy - this.segMinCy;
    if (x < 0 || x >= this.segCols || y < 0 || y >= this.segRows) return undefined;
    return this.segGrid[y * this.segCols + x];
  }

  private getLotBucket(cx: number, cy: number): number[] | undefined {
    const x = cx - this.lotMinCx, y = cy - this.lotMinCy;
    if (x < 0 || x >= this.lotCols || y < 0 || y >= this.lotRows) return undefined;
    return this.lotGrid[y * this.lotCols + x];
  }

  private nextStamp(): number {
    this.stamp++;
    if (this.stamp === 0xffffffff) {
      this.segStamp.fill(0);
      this.lotStamp.fill(0);
      this.stamp = 1;
    }
    return this.stamp;
  }

  private cell(v: number): number {
    return Math.floor(v * this.invCellSize);
  }

  /** Fast coarse check: true if any road segment or parking lot overlaps the expanded bounding box. */
  hasRoadOrLotInBox(minX: number, minY: number, maxX: number, maxY: number): boolean {
    const minCx = this.cell(minX), maxCx = this.cell(maxX);
    const minCy = this.cell(minY), maxCy = this.cell(maxY);
    for (let cx = minCx; cx <= maxCx; cx++) {
      for (let cy = minCy; cy <= maxCy; cy++) {
        const lotList = this.getLotBucket(cx, cy);
        if (lotList) {
          for (let k = 0; k < lotList.length; k++) {
            const box = this.lots[lotList[k]].box;
            if (box.maxX >= minX && box.minX <= maxX && box.maxY >= minY && box.minY <= maxY) return true;
          }
        }
        const segList = this.getSegBucket(cx, cy);
        if (segList) {
          for (let k = 0; k < segList.length; k++) {
            const s = this.segs[segList[k]];
            if ((s.kindBit & MASK_ANY_ROAD) === 0) continue;
            const sMinX = (s.ax < s.bx ? s.ax : s.bx) - s.halfW;
            const sMaxX = (s.ax > s.bx ? s.ax : s.bx) + s.halfW;
            const sMinY = (s.ay < s.by ? s.ay : s.by) - s.halfW;
            const sMaxY = (s.ay > s.by ? s.ay : s.by) + s.halfW;
            if (sMaxX >= minX && sMinX <= maxX && sMaxY >= minY && sMinY <= maxY) return true;
          }
        }
      }
    }
    return false;
  }

  /** True if `(x, y)` lies inside any parking lot (optionally excluding one lot ID). */
  inParking(x: number, y: number, excludeLotId?: string): boolean {
    const list = this.getLotBucket(this.cell(x), this.cell(y));
    if (!list) return false;
    for (let k = 0; k < list.length; k++) {
      const lot = this.lots[list[k]];
      if (excludeLotId && lot.id === excludeLotId) continue;
      if (x < lot.box.minX || x > lot.box.maxX || y < lot.box.minY || y > lot.box.maxY) continue;
      if (pointInRing(x, y, lot.footprint) && (lot.holes.length === 0 || !lot.holes.some((h) => pointInRing(x, y, h)))) return true;
    }
    return false;
  }

  /** Return the ID of the parking lot containing `(x, y)`, or `null` if none. */
  parkingIdAt(x: number, y: number): string | null {
    const list = this.getLotBucket(this.cell(x), this.cell(y));
    if (!list) return null;
    for (let k = 0; k < list.length; k++) {
      const lot = this.lots[list[k]];
      if (x < lot.box.minX || x > lot.box.maxX || y < lot.box.minY || y > lot.box.maxY) continue;
      if (pointInRing(x, y, lot.footprint) && (lot.holes.length === 0 || !lot.holes.some((h) => pointInRing(x, y, h)))) return lot.id;
    }
    return null;
  }

  /** True only if `(x, y)` lies at least `inset` m strictly inside a parking lot (lets roads tuck cleanly under lot edges with zero grass seam). */
  inParkingDeep(x: number, y: number, inset = 0.45): boolean {
    const list = this.getLotBucket(this.cell(x), this.cell(y));
    if (!list) return false;
    const insetSq = inset * inset;
    for (let k = 0; k < list.length; k++) {
      const lot = this.lots[list[k]];
      if (x < lot.box.minX + inset || x > lot.box.maxX - inset || y < lot.box.minY + inset || y > lot.box.maxY - inset) continue;
      if (!pointInRing(x, y, lot.footprint) || (lot.holes.length > 0 && lot.holes.some((h) => pointInRing(x, y, h)))) continue;
      let tooClose = false;
      const r = lot.footprint;
      for (let e = 0; e < r.length; e++) {
        const a = r[e], b = r[(e + 1) % r.length];
        if (distSqToSeg(x, y, a[0], a[1], b[0], b[1]) < insetSq) { tooClose = true; break; }
      }
      if (!tooClose) return true;
    }
    return false;
  }

  /**
   * True if `(x, y)` falls within any path segment matching `predicate`,
   * optionally excluding the exact segment `(skipPathIdx, skipSegIdx)` (and its immediate neighbor on the same path).
   */
  inPath(
    x: number,
    y: number,
    predicate: (kind: PathKind) => boolean,
    margin = 0.0,
    skipPathIdx = -1,
    skipSegIdx = -1,
  ): boolean {
    const list = this.getSegBucket(this.cell(x), this.cell(y));
    if (!list) return false;
    for (let k = 0; k < list.length; k++) {
      const s = this.segs[list[k]];
      if (!predicate(s.kind)) continue;
      if (s.pathIdx === skipPathIdx && Math.abs(s.segIdx - skipSegIdx) <= 1) continue;
      const r = s.halfW + margin;
      let t = ((x - s.ax) * s.dx + (y - s.ay) * s.dy) * s.invL2;
      if (t < 0) t = 0; else if (t > 1) t = 1;
      const ex = x - (s.ax + t * s.dx), ey = y - (s.ay + t * s.dy);
      if (ex * ex + ey * ey <= r * r) return true;
    }
    return false;
  }

  /** Bitmask fast-path equivalent of `inPath` (zero predicate callback overhead). */
  inPathMask(
    x: number,
    y: number,
    kindMask: number,
    margin = 0.0,
    skipPathIdx = -1,
    skipSegIdx = -1,
    skipPaths?: ReadonlySet<number>,
  ): boolean {
    const list = this.getSegBucket(this.cell(x), this.cell(y));
    if (!list) return false;
    for (let k = 0; k < list.length; k++) {
      const s = this.segs[list[k]];
      if ((s.kindBit & kindMask) === 0 || skipPaths?.has(s.pathIdx)) continue;
      if (s.pathIdx === skipPathIdx && Math.abs(s.segIdx - skipSegIdx) <= 1) continue;
      const r = s.halfW + margin;
      let t = ((x - s.ax) * s.dx + (y - s.ay) * s.dy) * s.invL2;
      if (t < 0) t = 0; else if (t > 1) t = 1;
      const ex = x - (s.ax + t * s.dx), ey = y - (s.ay + t * s.dy);
      if (ex * ex + ey * ey <= r * r) return true;
    }
    return false;
  }

  /**
   * Fast check: true if `(x, y)` is within `maxDist` of any path centerline matching `kindMask`.
   */
  withinPathCenterline(x: number, y: number, kindMask: number, maxDist: number): boolean {
    const maxD2 = maxDist * maxDist;
    const minCx = this.cell(x - maxDist), maxCx = this.cell(x + maxDist);
    const minCy = this.cell(y - maxDist), maxCy = this.cell(y + maxDist);
    const st = this.nextStamp();
    for (let cx = minCx; cx <= maxCx; cx++) {
      for (let cy = minCy; cy <= maxCy; cy++) {
        const list = this.getSegBucket(cx, cy);
        if (!list) continue;
        for (let k = 0; k < list.length; k++) {
          const i = list[k];
          if (this.segStamp[i] === st) continue;
          this.segStamp[i] = st;
          const s = this.segs[i];
          if ((s.kindBit & kindMask) === 0) continue;
          let t = ((x - s.ax) * s.dx + (y - s.ay) * s.dy) * s.invL2;
          if (t < 0) t = 0; else if (t > 1) t = 1;
          const ex = x - (s.ax + t * s.dx), ey = y - (s.ay + t * s.dy);
          if (ex * ex + ey * ey < maxD2) return true;
        }
      }
    }
    return false;
  }

  /** Bitmask fast-path equivalent of `nearestPath`. */
  nearestPathMask(
    x: number,
    y: number,
    kindMask: number,
    maxDist: number,
  ): { dist: number; cx: number; cy: number; halfW: number; kind: PathKind; beyondEnd: boolean } | null {
    const minCx = this.cell(x - maxDist), maxCx = this.cell(x + maxDist);
    const minCy = this.cell(y - maxDist), maxCy = this.cell(y + maxDist);
    let bestD2 = maxDist * maxDist;
    let bestCx = 0, bestCy = 0, bestIdx = -1, bestT = 0;
    const st = this.nextStamp();
    for (let cx = minCx; cx <= maxCx; cx++) {
      for (let cy = minCy; cy <= maxCy; cy++) {
        const list = this.getSegBucket(cx, cy);
        if (!list) continue;
        for (let k = 0; k < list.length; k++) {
          const i = list[k];
          if (this.segStamp[i] === st) continue;
          this.segStamp[i] = st;
          const s = this.segs[i];
          if ((s.kindBit & kindMask) === 0) continue;
          let t = ((x - s.ax) * s.dx + (y - s.ay) * s.dy) * s.invL2;
          if (t < 0) t = 0; else if (t > 1) t = 1;
          const px = s.ax + t * s.dx, py = s.ay + t * s.dy;
          const ex = x - px, ey = y - py;
          const d2 = ex * ex + ey * ey;
          if (d2 < bestD2) {
            bestD2 = d2;
            bestCx = px;
            bestCy = py;
            bestIdx = i;
            bestT = t;
          }
        }
      }
    }
    if (bestIdx < 0) return null;
    const s = this.segs[bestIdx];
    const beyondEnd = (s.segIdx === 0 && bestT === 0) || (s.lastSegment && bestT === 1);
    return { dist: Math.sqrt(bestD2), cx: bestCx, cy: bestCy, halfW: s.halfW, kind: s.kind, beyondEnd };
  }

  /**
   * Find the closest point on any path matching `predicate` within `maxDist`,
   * returning `{ dist, cx, cy, halfW, kind }` or null.
   */
  nearestPath(
    x: number,
    y: number,
    predicate: (kind: PathKind) => boolean,
    maxDist: number,
  ): { dist: number; cx: number; cy: number; halfW: number; kind: PathKind } | null {
    const minCx = this.cell(x - maxDist), maxCx = this.cell(x + maxDist);
    const minCy = this.cell(y - maxDist), maxCy = this.cell(y + maxDist);
    let bestD2 = maxDist * maxDist;
    let bestCx = 0, bestCy = 0, bestIdx = -1;
    const st = this.nextStamp();
    for (let cx = minCx; cx <= maxCx; cx++) {
      for (let cy = minCy; cy <= maxCy; cy++) {
        const list = this.getSegBucket(cx, cy);
        if (!list) continue;
        for (let k = 0; k < list.length; k++) {
          const i = list[k];
          if (this.segStamp[i] === st) continue;
          this.segStamp[i] = st;
          const s = this.segs[i];
          if (!predicate(s.kind)) continue;
          let t = ((x - s.ax) * s.dx + (y - s.ay) * s.dy) * s.invL2;
          if (t < 0) t = 0; else if (t > 1) t = 1;
          const px = s.ax + t * s.dx, py = s.ay + t * s.dy;
          const ex = x - px, ey = y - py;
          const d2 = ex * ex + ey * ey;
          if (d2 < bestD2) {
            bestD2 = d2;
            bestCx = px;
            bestCy = py;
            bestIdx = i;
          }
        }
      }
    }
    if (bestIdx < 0) return null;
    const s = this.segs[bestIdx];
    return { dist: Math.sqrt(bestD2), cx: bestCx, cy: bestCy, halfW: s.halfW, kind: s.kind };
  }

  /**
   * Find the closest parking-lot perimeter edge within `maxDist`, returning whether `(x, y)`
   * is inside that lot, the distance to its boundary, and the closest boundary point `(cx, cy)`.
   */
  nearestParkingEdge(
    x: number,
    y: number,
    maxDist: number,
    includeIslands = false,
  ): { inside: boolean; dist: number; cx: number; cy: number } | null {
    const minCx = this.cell(x - maxDist), maxCx = this.cell(x + maxDist);
    const minCy = this.cell(y - maxDist), maxCy = this.cell(y + maxDist);
    let bestD2 = maxDist * maxDist;
    let bestInside = false;
    let bestEdgeD2 = Infinity;
    let bestCx = 0, bestCy = 0;
    let found = false;
    const st = this.nextStamp();
    for (let cx = minCx; cx <= maxCx; cx++) {
      for (let cy = minCy; cy <= maxCy; cy++) {
        const list = this.getLotBucket(cx, cy);
        if (!list) continue;
        for (let m = 0; m < list.length; m++) {
          const i = list[m];
          if (this.lotStamp[i] === st) continue;
          this.lotStamp[i] = st;
          const lot = this.lots[i];
          if (x < lot.box.minX - maxDist || x > lot.box.maxX + maxDist || y < lot.box.minY - maxDist || y > lot.box.maxY + maxDist) continue;
          const inside =
            x >= lot.box.minX && x <= lot.box.maxX && y >= lot.box.minY && y <= lot.box.maxY &&
            pointInRing(x, y, lot.footprint) &&
            (includeIslands || lot.holes.length === 0 || !lot.holes.some((h) => pointInRing(x, y, h)));
          const ring = lot.footprint;
          for (let k = 0; k < ring.length; k++) {
            const a = ring[k], b = ring[(k + 1) % ring.length];
            const dx = b[0] - a[0], dy = b[1] - a[1];
            const l2 = dx * dx + dy * dy;
            let t = l2 > 1e-8 ? ((x - a[0]) * dx + (y - a[1]) * dy) / l2 : 0;
            if (t < 0) t = 0; else if (t > 1) t = 1;
            const px = a[0] + t * dx, py = a[1] + t * dy;
            const ex = x - px, ey = y - py;
            const d2 = ex * ex + ey * ey;
            if (inside) {
              if (!found || !bestInside || d2 < bestEdgeD2) {
                found = true;
                bestInside = true;
                bestEdgeD2 = d2;
                bestCx = px;
                bestCy = py;
              }
            } else if (!bestInside && d2 < bestD2) {
              found = true;
              bestD2 = d2;
              bestEdgeD2 = d2;
              bestCx = px;
              bestCy = py;
            }
          }
        }
      }
    }
    if (!found) return null;
    return { inside: bestInside, dist: Math.sqrt(bestEdgeD2), cx: bestCx, cy: bestCy };
  }
}

function distSqToSegWithClosest(
  px: number, py: number,
  ax: number, ay: number,
  bx: number, by: number,
): { d2: number; cx: number; cy: number } {
  const dx = bx - ax, dy = by - ay;
  const l2 = dx * dx + dy * dy;
  const t = l2 > 1e-8 ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / l2)) : 0;
  const cx = ax + t * dx, cy = ay + t * dy;
  const ex = px - cx, ey = py - cy;
  return { d2: ex * ex + ey * ey, cx, cy };
}

function ringArea(ring: Vec2[]): number {
  let a = 0;
  for (let i = 0; i < ring.length; i++) {
    const [x1, y1] = ring[i], [x2, y2] = ring[(i + 1) % ring.length];
    a += x1 * y2 - x2 * y1;
  }
  return a / 2;
}

/**
 * Safely push back long parking lot edges ONLY where a dedicated `sidewalk` runs right along
 * the lot perimeter (so the sidewalk is never half-eaten, while never distorting small/short edges
 * or pushing road-side lots like Wilmot Court North onto grass).
 */
export function adjustParkingLotsForSidewalks(parking: ParkingLot[], paths: Path[]): ParkingLot[] {
  const sidewalks = paths.filter((p) => p.kind === "sidewalk");
  if (sidewalks.length === 0 || parking.length === 0) return parking;

  const segs: { ax: number; ay: number; bx: number; by: number; halfW: number; minX: number; maxX: number; minY: number; maxY: number }[] = [];
  for (const p of sidewalks) {
    const hw = pathHalfWidth(p);
    for (let i = 0; i < p.points.length - 1; i++) {
      const [ax, ay] = p.points[i], [bx, by] = p.points[i + 1];
      if (Math.hypot(bx - ax, by - ay) < 0.4) continue;
      segs.push({
        ax, ay, bx, by, halfW: hw,
        minX: Math.min(ax, bx) - 3.0, maxX: Math.max(ax, bx) + 3.0,
        minY: Math.min(ay, by) - 3.0, maxY: Math.max(ay, by) + 3.0,
      });
    }
  }

  return parking.map((lot) => {
    const ring = lot.footprint;
    const n = ring.length;
    if (n < 3 || lot.surveyed) return lot;
    const box = polyBox(ring);

    const nearSegs = segs.filter(
      (s) => s.maxX >= box.minX && s.minX <= box.maxX && s.maxY >= box.minY && s.minY <= box.maxY,
    );
    if (nearSegs.length === 0) return lot;

    const edgePush = new Float64Array(n);
    const edgeInX = new Float64Array(n);
    const edgeInY = new Float64Array(n);
    let changed = false;

    for (let i = 0; i < n; i++) {
      const a = ring[i], b = ring[(i + 1) % n];
      const dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy);
      // Only push back long perimeter edges (>= 12 m) so small lot bays/corners are never distorted!
      if (len < 12.0) continue;
      const tx = dx / len, ty = dy / len;
      const inX = -ty, inY = tx; // CCW inward normal
      edgeInX[i] = inX; edgeInY[i] = inY;

      let maxPush = 0;
      const samples = [0.2, 0.4, 0.6, 0.8];
      for (const s of nearSegs) {
        const sdx = s.bx - s.ax, sdy = s.by - s.ay, sl = Math.hypot(sdx, sdy) || 1;
        if (Math.abs(tx * (sdx / sl) + ty * (sdy / sl)) < 0.85) continue;

        const clearance = s.halfW + 0.45; // full sidewalk half-width + curb clearance
        for (const t of samples) {
          const px = a[0] + dx * t, py = a[1] + dy * t;
          if (px < s.minX || px > s.maxX || py < s.minY || py > s.maxY) continue;
          const { d2, cx, cy } = distSqToSegWithClosest(px, py, s.ax, s.ay, s.bx, s.by);
          const dist = Math.sqrt(d2);
          if (dist < clearance) {
            const dotIn = (cx - px) * inX + (cy - py) * inY;
            const push = dotIn >= 0 ? dist + clearance : clearance - dist;
            if (push > maxPush) maxPush = push;
          }
        }
      }
      if (maxPush > 0.05) {
        edgePush[i] = Math.min(maxPush, 2.4);
        changed = true;
      }
    }

    if (!changed) return lot;

    const nextRing: Vec2[] = ring.map(([x, y]) => [x, y]);
    for (let i = 0; i < n; i++) {
      const prev = (i - 1 + n) % n;
      const p1 = edgePush[prev], p2 = edgePush[i];
      if (p1 <= 0 && p2 <= 0) continue;

      const a1x = ring[prev][0] + edgeInX[prev] * p1, a1y = ring[prev][1] + edgeInY[prev] * p1;
      const d1x = ring[i][0] - ring[prev][0], d1y = ring[i][1] - ring[prev][1];
      const a2x = ring[i][0] + edgeInX[i] * p2, a2y = ring[i][1] + edgeInY[i] * p2;
      const d2x = ring[(i + 1) % n][0] - ring[i][0], d2y = ring[(i + 1) % n][1] - ring[i][1];

      const det = d1x * d2y - d1y * d2x;
      let nx: number, ny: number;
      if (Math.abs(det) > 1e-3 * Math.hypot(d1x, d1y) * Math.hypot(d2x, d2y)) {
        const rhsX = a2x - a1x, rhsY = a2y - a1y;
        const s = (rhsX * d2y - rhsY * d2x) / det;
        nx = a1x + d1x * s;
        ny = a1y + d1y * s;
        if (Math.hypot(nx - ring[i][0], ny - ring[i][1]) > 3.2) {
          nx = ring[i][0] + (edgeInX[prev] * p1 + edgeInX[i] * p2);
          ny = ring[i][1] + (edgeInY[prev] * p1 + edgeInY[i] * p2);
        }
      } else {
        const p = Math.max(p1, p2);
        nx = ring[i][0] + edgeInX[i] * p;
        ny = ring[i][1] + edgeInY[i] * p;
      }
      // Guarantee we ONLY move vertices inward (inside or along the boundary of the original lot, never onto grass!)
      const shiftX = nx - ring[i][0], shiftY = ny - ring[i][1];
      const inwardDot = shiftX * (edgeInX[prev] * p1 + edgeInX[i] * p2) + shiftY * (edgeInY[prev] * p1 + edgeInY[i] * p2);
      if (inwardDot > 0 && (pointInRing(nx, ny, ring) || Math.hypot(shiftX, shiftY) <= 3.2)) {
        nextRing[i] = [nx, ny];
      }
    }

    if (Math.abs(ringArea(nextRing)) < 30) return lot;
    return { ...lot, footprint: nextRing };
  });
}

/**
 * Close narrow (<= 2.4 m) grass strips between parking lot edges and adjacent `service`/`road`
 * drive aisles (where no sidewalk sits in between) so cars can drive cleanly in and out of every lot.
 */
export function connectParkingLotsToRoads(parking: ParkingLot[], paths: Path[]): ParkingLot[] {
  const driveRoads = paths.filter((p) => p.kind === "service" || p.kind === "road");
  const sidewalks = paths.filter((p) => p.kind === "sidewalk");
  if (driveRoads.length === 0 || parking.length === 0) return parking;

  const roadSegs: { ax: number; ay: number; bx: number; by: number; halfW: number; minX: number; maxX: number; minY: number; maxY: number }[] = [];
  for (const p of driveRoads) {
    const hw = pathHalfWidth(p);
    for (let i = 0; i < p.points.length - 1; i++) {
      const [ax, ay] = p.points[i], [bx, by] = p.points[i + 1];
      if (Math.hypot(bx - ax, by - ay) < 0.4) continue;
      roadSegs.push({
        ax, ay, bx, by, halfW: hw,
        minX: Math.min(ax, bx) - hw - 3.0, maxX: Math.max(ax, bx) + hw + 3.0,
        minY: Math.min(ay, by) - hw - 3.0, maxY: Math.max(ay, by) + hw + 3.0,
      });
    }
  }

  const swSegs: { ax: number; ay: number; bx: number; by: number; minX: number; maxX: number; minY: number; maxY: number }[] = [];
  for (const p of sidewalks) {
    for (let i = 0; i < p.points.length - 1; i++) {
      const ax = p.points[i][0], ay = p.points[i][1];
      const bx = p.points[i + 1][0], by = p.points[i + 1][1];
      swSegs.push({
        ax, ay, bx, by,
        minX: Math.min(ax, bx) - 2.0, maxX: Math.max(ax, bx) + 2.0,
        minY: Math.min(ay, by) - 2.0, maxY: Math.max(ay, by) + 2.0,
      });
    }
  }

  return parking.map((lot) => {
    const ring = lot.footprint;
    const n = ring.length;
    if (n < 3 || lot.surveyed) return lot;
    const box = polyBox(ring);
    const nearRoads = roadSegs.filter(
      (s) => s.maxX >= box.minX && s.minX <= box.maxX && s.maxY >= box.minY && s.minY <= box.maxY,
    );
    if (nearRoads.length === 0) return lot;
    const nearSw = swSegs.filter(
      (s) => s.maxX >= box.minX - 3.0 && s.minX <= box.maxX + 3.0 && s.maxY >= box.minY - 3.0 && s.minY <= box.maxY + 3.0,
    );
    const nearSidewalk = (x: number, y: number, r: number) => {
      const r2 = r * r;
      for (let k = 0; k < nearSw.length; k++) {
        const s = nearSw[k];
        if (x < s.minX || x > s.maxX || y < s.minY || y > s.maxY) continue;
        if (distSqToSeg(x, y, s.ax, s.ay, s.bx, s.by) < r2) return true;
      }
      return false;
    };

    const edgeOut = new Float64Array(n);
    const edgeOutX = new Float64Array(n);
    const edgeOutY = new Float64Array(n);
    let changed = false;

    for (let i = 0; i < n; i++) {
      const a = ring[i], b = ring[(i + 1) % n];
      const dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy);
      if (len < 4.0) continue;
      const tx = dx / len, ty = dy / len;
      const outX = ty, outY = -tx; // CCW outward normal
      edgeOutX[i] = outX; edgeOutY[i] = outY;

      const mx = (a[0] + b[0]) * 0.5, my = (a[1] + b[1]) * 0.5;
      let bestPush = 0;
      for (const s of nearRoads) {
        if (mx < s.minX || mx > s.maxX || my < s.minY || my > s.maxY) continue;
        const sdx = s.bx - s.ax, sdy = s.by - s.ay, sl = Math.hypot(sdx, sdy) || 1;
        if (Math.abs(tx * (sdx / sl) + ty * (sdy / sl)) < 0.72) continue;
        const { d2, cx, cy } = distSqToSegWithClosest(mx, my, s.ax, s.ay, s.bx, s.by);
        const dist = Math.sqrt(d2);
        const gap = dist - s.halfW;
        if (gap <= 0.02 || gap > 2.4) continue;
        // Road must be on the outward side of this edge, with no sidewalk between them
        const toRoadDot = ((cx - mx) * outX + (cy - my) * outY) / (dist || 1);
        if (toRoadDot < 0.65) continue;
        const midGapX = mx + outX * (gap * 0.5), midGapY = my + outY * (gap * 0.5);
        if (nearSidewalk(mx, my, 1.8) || nearSidewalk(midGapX, midGapY, 1.4)) continue;
        const push = gap + 0.35; // overlap 35cm cleanly into road edge so zero grass sliver remains
        if (bestPush === 0 || push < bestPush) bestPush = push;
      }

      if (bestPush > 0) {
        edgeOut[i] = Math.min(bestPush, 2.75);
        changed = true;
      }
    }

    if (!changed) return lot;

    const nextRing: Vec2[] = ring.map(([x, y]) => [x, y]);
    for (let i = 0; i < n; i++) {
      const prev = (i - 1 + n) % n;
      const p1 = edgeOut[prev], p2 = edgeOut[i];
      if (p1 <= 0 && p2 <= 0) continue;

      const a1x = ring[prev][0] + edgeOutX[prev] * p1, a1y = ring[prev][1] + edgeOutY[prev] * p1;
      const d1x = ring[i][0] - ring[prev][0], d1y = ring[i][1] - ring[prev][1];
      const a2x = ring[i][0] + edgeOutX[i] * p2, a2y = ring[i][1] + edgeOutY[i] * p2;
      const d2x = ring[(i + 1) % n][0] - ring[i][0], d2y = ring[(i + 1) % n][1] - ring[i][1];

      const det = d1x * d2y - d1y * d2x;
      let nx: number, ny: number;
      if (Math.abs(det) > 1e-3 * Math.hypot(d1x, d1y) * Math.hypot(d2x, d2y)) {
        const s = ((a2x - a1x) * d2y - (a2y - a1y) * d2x) / det;
        nx = a1x + d1x * s;
        ny = a1y + d1y * s;
        if (Math.hypot(nx - ring[i][0], ny - ring[i][1]) > 3.5) {
          nx = ring[i][0] + (edgeOutX[prev] * p1 + edgeOutX[i] * p2);
          ny = ring[i][1] + (edgeOutY[prev] * p1 + edgeOutY[i] * p2);
        }
      } else {
        const p = Math.max(p1, p2);
        nx = ring[i][0] + edgeOutX[i] * p;
        ny = ring[i][1] + edgeOutY[i] * p;
      }
      nextRing[i] = [nx, ny];
    }

    return { ...lot, footprint: nextRing };
  });
}

export function isCrossing(kind: PathKind): boolean {
  return kind === "crossing";
}

export function isMainRoad(kind: PathKind): boolean {
  return kind === "arterial" || kind === "road";
}

export function isAnyRoad(kind: PathKind): boolean {
  return kind === "arterial" || kind === "road" || kind === "service";
}

export function isWalkway(kind: PathKind): boolean {
  return kind === "sidewalk" || kind === "footway" || kind === "cycleway";
}
