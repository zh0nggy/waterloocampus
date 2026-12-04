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
  halfW: number;
  kind: PathKind;
  pathIdx: number;
  segIdx: number;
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

function pointInRing(x: number, y: number, ring: Vec2[]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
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

/**
 * Fast 2D spatial index over all parking lots and road/sidewalk segments so we can enforce
 * clean pavement priority (`parking lot > main road > small road`) and clip curbs/sidewalks
 * out of intersections and parking lots.
 */
export class PavementIndex {
  private segCells = new Map<string, number[]>();
  private lotCells = new Map<string, number[]>();
  private segs: SegItem[] = [];
  private lots: LotItem[] = [];

  constructor(paths: Path[], parking: ParkingLot[], private cellSize = 40) {
    paths.forEach((p, pathIdx) => {
      const halfW = PAVEMENT_HALF_W[p.kind];
      for (let segIdx = 0; segIdx < p.points.length - 1; segIdx++) {
        const [ax, ay] = p.points[segIdx], [bx, by] = p.points[segIdx + 1];
        if (Math.hypot(bx - ax, by - ay) < 0.05) continue;
        const idx = this.segs.length;
        this.segs.push({ ax, ay, bx, by, halfW, kind: p.kind, pathIdx, segIdx });
        const pad = halfW + 1.5;
        const minCx = this.cell(Math.min(ax, bx) - pad);
        const maxCx = this.cell(Math.max(ax, bx) + pad);
        const minCy = this.cell(Math.min(ay, by) - pad);
        const maxCy = this.cell(Math.max(ay, by) + pad);
        for (let cx = minCx; cx <= maxCx; cx++)
          for (let cy = minCy; cy <= maxCy; cy++) {
            const key = `${cx},${cy}`;
            (this.segCells.get(key) ?? this.segCells.set(key, []).get(key)!).push(idx);
          }
      }
    });

    for (const lot of parking) {
      const box = polyBox(lot.footprint);
      const idx = this.lots.length;
      this.lots.push({ id: lot.id, footprint: lot.footprint, holes: lot.holes ?? [], box });
      for (let cx = this.cell(box.minX - 2); cx <= this.cell(box.maxX + 2); cx++)
        for (let cy = this.cell(box.minY - 2); cy <= this.cell(box.maxY + 2); cy++) {
          const key = `${cx},${cy}`;
          (this.lotCells.get(key) ?? this.lotCells.set(key, []).get(key)!).push(idx);
        }
    }
  }

  private cell(v: number): number {
    return Math.floor(v / this.cellSize);
  }

  /** True if `(x, y)` lies inside any parking lot (optionally excluding one lot ID). */
  inParking(x: number, y: number, excludeLotId?: string): boolean {
    const list = this.lotCells.get(`${this.cell(x)},${this.cell(y)}`);
    if (!list) return false;
    for (const i of list) {
      const lot = this.lots[i];
      if (excludeLotId && lot.id === excludeLotId) continue;
      if (x < lot.box.minX || x > lot.box.maxX || y < lot.box.minY || y > lot.box.maxY) continue;
      if (pointInRing(x, y, lot.footprint) && !lot.holes.some((h) => pointInRing(x, y, h))) return true;
    }
    return false;
  }

  /** True only if `(x, y)` lies at least `inset` m strictly inside a parking lot (lets roads tuck cleanly under lot edges with zero grass seam). */
  inParkingDeep(x: number, y: number, inset = 0.45): boolean {
    const list = this.lotCells.get(`${this.cell(x)},${this.cell(y)}`);
    if (!list) return false;
    const insetSq = inset * inset;
    for (const i of list) {
      const lot = this.lots[i];
      if (x < lot.box.minX + inset || x > lot.box.maxX - inset || y < lot.box.minY + inset || y > lot.box.maxY - inset) continue;
      if (!pointInRing(x, y, lot.footprint) || lot.holes.some((h) => pointInRing(x, y, h))) continue;
      let tooClose = false;
      const r = lot.footprint;
      for (let k = 0; k < r.length; k++) {
        const a = r[k], b = r[(k + 1) % r.length];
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
    const list = this.segCells.get(`${this.cell(x)},${this.cell(y)}`);
    if (!list) return false;
    for (const i of list) {
      const s = this.segs[i];
      if (!predicate(s.kind)) continue;
      if (s.pathIdx === skipPathIdx && Math.abs(s.segIdx - skipSegIdx) <= 1) continue;
      const r = s.halfW + margin;
      if (distSqToSeg(x, y, s.ax, s.ay, s.bx, s.by) <= r * r) return true;
    }
    return false;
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
    const r = Math.ceil(maxDist / this.cellSize);
    let bestD2 = maxDist * maxDist;
    let best: { dist: number; cx: number; cy: number; halfW: number; kind: PathKind } | null = null;
    const seen = new Set<number>();
    for (let cx = this.cell(x) - r; cx <= this.cell(x) + r; cx++)
      for (let cy = this.cell(y) - r; cy <= this.cell(y) + r; cy++)
        for (const i of this.segCells.get(`${cx},${cy}`) ?? []) {
          if (seen.has(i)) continue;
          seen.add(i);
          const s = this.segs[i];
          if (!predicate(s.kind)) continue;
          const res = distSqToSegWithClosest(x, y, s.ax, s.ay, s.bx, s.by);
          if (res.d2 < bestD2) {
            bestD2 = res.d2;
            best = { dist: Math.sqrt(res.d2), cx: res.cx, cy: res.cy, halfW: s.halfW, kind: s.kind };
          }
        }
    return best;
  }

  /**
   * Find the closest parking-lot perimeter edge within `maxDist`, returning whether `(x, y)`
   * is inside that lot, the distance to its boundary, and the closest boundary point `(cx, cy)`.
   */
  nearestParkingEdge(
    x: number,
    y: number,
    maxDist: number,
  ): { inside: boolean; dist: number; cx: number; cy: number } | null {
    const r = Math.ceil(maxDist / this.cellSize);
    let bestD2 = maxDist * maxDist;
    let best: { inside: boolean; dist: number; cx: number; cy: number } | null = null;
    const seen = new Set<number>();
    for (let cx = this.cell(x) - r; cx <= this.cell(x) + r; cx++)
      for (let cy = this.cell(y) - r; cy <= this.cell(y) + r; cy++)
        for (const i of this.lotCells.get(`${cx},${cy}`) ?? []) {
          if (seen.has(i)) continue;
          seen.add(i);
          const lot = this.lots[i];
          if (x < lot.box.minX - maxDist || x > lot.box.maxX + maxDist || y < lot.box.minY - maxDist || y > lot.box.maxY + maxDist) continue;
          const inside = pointInRing(x, y, lot.footprint) && !lot.holes.some((h) => pointInRing(x, y, h));
          const ring = lot.footprint;
          for (let k = 0; k < ring.length; k++) {
            const a = ring[k], b = ring[(k + 1) % ring.length];
            const res = distSqToSegWithClosest(x, y, a[0], a[1], b[0], b[1]);
            if (res.d2 < bestD2 || (inside && (!best || !best.inside || res.d2 < best.dist * best.dist))) {
              if (inside || res.d2 < bestD2) {
                if (!inside) bestD2 = res.d2;
                best = { inside, dist: Math.sqrt(res.d2), cx: res.cx, cy: res.cy };
              }
            }
          }
        }
    return best;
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
    const hw = PAVEMENT_HALF_W[p.kind];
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
    if (n < 3) return lot;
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
    const hw = PAVEMENT_HALF_W[p.kind];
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

  const swSegs: { ax: number; ay: number; bx: number; by: number }[] = [];
  for (const p of sidewalks) {
    for (let i = 0; i < p.points.length - 1; i++) {
      swSegs.push({ ax: p.points[i][0], ay: p.points[i][1], bx: p.points[i + 1][0], by: p.points[i + 1][1] });
    }
  }
  const nearSidewalk = (x: number, y: number, r: number) =>
    swSegs.some((s) => distSqToSeg(x, y, s.ax, s.ay, s.bx, s.by) < r * r);

  return parking.map((lot) => {
    const ring = lot.footprint;
    const n = ring.length;
    if (n < 3) return lot;
    const box = polyBox(ring);
    const nearRoads = roadSegs.filter(
      (s) => s.maxX >= box.minX && s.minX <= box.maxX && s.maxY >= box.minY && s.minY <= box.maxY,
    );
    if (nearRoads.length === 0) return lot;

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
