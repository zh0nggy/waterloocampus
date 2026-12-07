import * as THREE from "three";
import type { Building, Entrance, ParkingLot, Path, Railway, TerrainMeta, Vec2, WaterBody, Waterway } from "@wc/shared";
import type { MapBounds } from "./bounds";
import { MASK_ANY_ROAD, MASK_WALKWAY, type PavementIndex } from "./pavement";

const IS_LITTLE_ENDIAN = new Uint8Array(new Uint16Array([1]).buffer)[0] === 1;

export interface FootprintTerrainStats {
  /** Lowest terrain height under/around the footprint (metres, relative to origin). */
  minY: number;
  /** Highest terrain height under/around the footprint (metres, relative to origin). */
  maxY: number;
  /** Median terrain height along the footprint perimeter. */
  medianY: number;
  /** Recommended level floor datum for placing the building (metres, relative to origin). */
  datumY: number;
}

export interface WaterTerrainInfo {
  /** Level surface elevation (metres relative to origin) for interior flat lakes/ponds, keyed by WaterBody.id. */
  lakeHeights: Map<string, number>;
  /** Sample terrain height BEFORE water basin/creek carving (for smooth creek surfaces & bridge clearances). */
  preCarveHeightAt(east: number, north: number): number;
}

const TARGET_MESH_SPACING_M = 3.0;

/** A01 lots drape on the LiDAR blurred over this many 2 m grid cells either side (~±6 m, two passes). */
const A01_LOT_SMOOTH_CELLS = 3;

/** A01 lots sit this far into the smoothed ground (cut, never fill). */
const A01_LOT_SINK = 0.05;

/** A01 grading digs into the LiDAR surface instead of building it up, but never deeper than this (m). */
const A01_MAX_CUT = 0.6;

/** Area A01 (UWP) road-bounded polygon in local metres `(east, north)`. */
const A01_POLY: Vec2[] = [
  [410, 45],
  [730, 275],
  [915, 45],
  [655, -165],
];

/** A01 grown by ~8 m: neighbours' building collars must not dig into the A01 boundary streets either. */
const A01_GUARD: Vec2[] = [
  [398, 45],
  [730, 288],
  [927, 45],
  [655, -177],
];

function pointInRing(x: number, y: number, ring: Vec2[]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

function distSqToRing(x: number, y: number, ring: Vec2[]): number {
  let best = Infinity;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[j], b = ring[i];
    const ax = a[0], ay = a[1];
    const dx = b[0] - ax, dy = b[1] - ay;
    const len2 = dx * dx + dy * dy;
    let t = len2 > 0 ? ((x - ax) * dx + (y - ay) * dy) / len2 : 0;
    if (t < 0) t = 0; else if (t > 1) t = 1;
    const ex = x - (ax + t * dx), ey = y - (ay + t * dy);
    const d2 = ex * ex + ey * ey;
    if (d2 < best) best = d2;
  }
  return best;
}

async function readArrayBufferWithProgress(
  res: Response,
  onProgress?: (loaded: number, total: number) => void,
): Promise<ArrayBuffer> {
  if (!onProgress || !res.body) {
    const buf = await res.arrayBuffer();
    onProgress?.(buf.byteLength, buf.byteLength);
    return buf;
  }
  const totalHeader = Number(res.headers.get("content-length") ?? 0);
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let loaded = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    loaded += value.byteLength;
    onProgress(loaded, totalHeader || loaded);
  }
  const out = new Uint8Array(loaded);
  let offset = 0;
  for (const c of chunks) {
    out.set(c, offset);
    offset += c.byteLength;
  }
  return out.buffer;
}

function smoothstep(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return c * c * (3 - 2 * c);
}

/**
 * Bare-earth LiDAR terrain heightfield in local campus coordinates `(east, north)` metres.
 *
 * Uses exact triangle barycentric interpolation matching `buildGroundGroup()`'s diagonal split,
 * so the player's feet, draped roads, curbs, and parking lots match the visible terrain surface
 * with zero chord error.
 *
 * Coordinate convention matches `FootprintCollider` and `PavementIndex`:
 * data `(east, north)` maps to Three.js world `(x = east, y = up, z = -north)`.
 */
interface RoadBridgeSpan {
  ax: number;
  ay: number;
  bx: number;
  by: number;
  dx: number;
  dy: number;
  invL2: number;
  halfW: number;
  yOffset: number;
  y0: number;
  y1: number;
}

export class Terrain {
  readonly meta: TerrainMeta;
  readonly isFlat: boolean;
  readonly cols: number;
  readonly rows: number;
  readonly stepE: number;
  readonly stepN: number;

  private readonly heights: Float32Array;
  private waterBedMask: Float32Array | null = null;
  private parkingLockedMask: Uint8Array | null = null;
  private lidarHeights: Float32Array | null = null;
  private a01LotMask: Uint8Array | null = null;
  private roadBridges: RoadBridgeSpan[] = [];
  private readonly invSpanE: number;
  private readonly invSpanN: number;
  private buildingStatsCache = new WeakMap<Building, FootprintTerrainStats>();

  constructor(meta: TerrainMeta, cols: number, rows: number, heights: Float32Array, isFlat = false) {
    this.meta = meta;
    this.cols = cols;
    this.rows = rows;
    this.heights = heights;
    this.isFlat = isFlat;
    const spanE = Math.max(meta.maxE - meta.minE, 1e-6);
    const spanN = Math.max(meta.maxN - meta.minN, 1e-6);
    this.stepE = spanE / Math.max(cols - 1, 1);
    this.stepN = spanN / Math.max(rows - 1, 1);
    this.invSpanE = (cols - 1) / spanE;
    this.invSpanN = (rows - 1) / spanN;
  }

  /** Fallback flat ground at y = 0 (used if terrain assets are unavailable). */
  static flat(): Terrain {
    const meta: TerrainMeta = {
      version: 1,
      source: "flat",
      url: "",
      cols: 2,
      rows: 2,
      minE: -1000,
      maxE: 1000,
      minN: -1000,
      maxN: 1000,
      minY: 0,
      maxY: 0,
      borderY: 0,
      baseElevationM: 0,
    };
    return new Terrain(meta, 2, 2, new Float32Array(4), true);
  }

  /** Fetch `terrain.json` and decode the little-endian Uint16 heightmap binary into metres. */
  static async load(
    metaUrl = "/data/terrain.json",
    onProgress?: (loaded: number, total: number) => void,
  ): Promise<Terrain> {
    // Speculatively fetch the default binary in parallel with metadata to avoid a sequential network RTT.
    const defaultBinUrl = metaUrl === "/data/terrain.json" ? "/data/terrain.bin" : null;
    const metaPromise = fetch(metaUrl);
    const specBinPromise = defaultBinUrl ? fetch(defaultBinUrl) : null;

    const metaRes = await metaPromise;
    if (!metaRes.ok) throw new Error(`Failed to load ${metaUrl}: ${metaRes.status}`);
    const meta = (await metaRes.json()) as TerrainMeta;

    const binRes =
      specBinPromise && meta.url === defaultBinUrl ? await specBinPromise : await fetch(meta.url);
    if (!binRes.ok) throw new Error(`Failed to load ${meta.url}: ${binRes.status}`);
    const buf = await readArrayBufferWithProgress(binRes, onProgress);

    const expected = meta.cols * meta.rows;
    if (buf.byteLength < expected * 2) {
      throw new Error(
        `Terrain binary size mismatch: expected ${expected * 2} bytes for ${meta.cols}x${meta.rows}, got ${buf.byteLength}`,
      );
    }

    const scale = (meta.maxY - meta.minY) / 65535;
    const minY = meta.minY;

    // Resample to a clean ~3 m runtime grid shared by both the rendered mesh and heightAt()
    // so triangle geometry and height queries are bit-identical (~447k verts, fast in WebGL).
    const spanE = Math.max(meta.maxE - meta.minE, 1);
    const spanN = Math.max(meta.maxN - meta.minN, 1);
    const meshCols = Math.min(meta.cols, Math.max(2, Math.round(spanE / TARGET_MESH_SPACING_M) + 1));
    const meshRows = Math.min(meta.rows, Math.max(2, Math.round(spanN / TARGET_MESH_SPACING_M) + 1));

    // Decode & bilinearly resample in a single pass directly from Uint16 (avoids 4 MB intermediate Float32Array).
    const srcU16 = IS_LITTLE_ENDIAN ? new Uint16Array(buf, 0, expected) : null;
    const view = srcU16 ? null : new DataView(buf);
    const readU16 = srcU16
      ? (idx: number) => srcU16[idx]
      : (idx: number) => view!.getUint16(idx * 2, true);

    if (meshCols === meta.cols && meshRows === meta.rows) {
      const heights = new Float32Array(expected);
      if (srcU16) {
        for (let i = 0; i < expected; i++) heights[i] = minY + srcU16[i] * scale;
      } else {
        for (let i = 0; i < expected; i++) heights[i] = minY + readU16(i) * scale;
      }
      return new Terrain(meta, meta.cols, meta.rows, heights, false);
    }

    const sampled = new Float32Array(meshCols * meshRows);
    const srcCols = meta.cols;
    const srcRows = meta.rows;
    const rowScale = (srcRows - 1) / (meshRows - 1);
    const colScale = (srcCols - 1) / (meshCols - 1);
    const colIdx = new Int32Array(meshCols);
    const colFx = new Float32Array(meshCols);
    for (let c = 0; c < meshCols; c++) {
      const su = c * colScale;
      const c0 = Math.min(srcCols - 2, Math.floor(su));
      colIdx[c] = c0;
      colFx[c] = su - c0;
    }

    if (srcU16) {
      for (let r = 0; r < meshRows; r++) {
        const sv = r * rowScale;
        const r0 = Math.min(srcRows - 2, Math.floor(sv));
        const fy = sv - r0;
        const row0 = r0 * srcCols;
        const row1 = row0 + srcCols;
        const dstRow = r * meshCols;
        for (let c = 0; c < meshCols; c++) {
          const c0 = colIdx[c];
          const fx = colFx[c];
          const u00 = srcU16[row0 + c0];
          const u10 = srcU16[row0 + c0 + 1];
          const u01 = srcU16[row1 + c0];
          const u11 = srcU16[row1 + c0 + 1];
          const h0 = u00 + (u10 - u00) * fx;
          const h1 = u01 + (u11 - u01) * fx;
          sampled[dstRow + c] = minY + (h0 + (h1 - h0) * fy) * scale;
        }
      }
    } else {
      for (let r = 0; r < meshRows; r++) {
        const sv = r * rowScale;
        const r0 = Math.min(srcRows - 2, Math.floor(sv));
        const fy = sv - r0;
        const row0 = r0 * srcCols;
        const row1 = row0 + srcCols;
        const dstRow = r * meshCols;
        for (let c = 0; c < meshCols; c++) {
          const c0 = colIdx[c];
          const fx = colFx[c];
          const u00 = readU16(row0 + c0);
          const u10 = readU16(row0 + c0 + 1);
          const u01 = readU16(row1 + c0);
          const u11 = readU16(row1 + c0 + 1);
          const h0 = u00 + (u10 - u00) * fx;
          const h1 = u01 + (u11 - u01) * fx;
          sampled[dstRow + c] = minY + (h0 + (h1 - h0) * fy) * scale;
        }
      }
    }

    return new Terrain(meta, meshCols, meshRows, sampled, false);
  }

  /** True if `(east, north)` lies within the LiDAR heightmap bounds. */
  inBounds(east: number, north: number): boolean {
    const m = this.meta;
    return east >= m.minE && east <= m.maxE && north >= m.minN && north <= m.maxN;
  }

  /**
   * Return a new `Terrain` cropped strictly to `bounds` (cutting off all excess outer LiDAR
   * border margin so grading, water carving, and WebGL mesh upload only cover the playable map).
   */
  cropToBounds(bounds: MapBounds): Terrain {
    const minE = this.isFlat ? bounds.minE : Math.max(this.meta.minE, bounds.minE);
    const maxE = this.isFlat ? bounds.maxE : Math.min(this.meta.maxE, bounds.maxE);
    const minN = this.isFlat ? bounds.minN : Math.max(this.meta.minN, bounds.minN);
    const maxN = this.isFlat ? bounds.maxN : Math.min(this.meta.maxN, bounds.maxN);
    const nextMeta: TerrainMeta = { ...this.meta, minE, maxE, minN, maxN };

    if (this.isFlat) {
      return new Terrain(nextMeta, 2, 2, new Float32Array(4), true);
    }

    const spanE = Math.max(maxE - minE, 1);
    const spanN = Math.max(maxN - minN, 1);
    const newCols = Math.max(2, Math.round(spanE / TARGET_MESH_SPACING_M) + 1);
    const newRows = Math.max(2, Math.round(spanN / TARGET_MESH_SPACING_M) + 1);
    const stepE = spanE / (newCols - 1);
    const stepN = spanN / (newRows - 1);
    const cropped = new Float32Array(newCols * newRows);

    for (let r = 0; r < newRows; r++) {
      const north = minN + r * stepN;
      const rowOff = r * newCols;
      for (let c = 0; c < newCols; c++) {
        cropped[rowOff + c] = this.heightAt(minE + c * stepE, north);
      }
    }

    nextMeta.cols = newCols;
    nextMeta.rows = newRows;
    return new Terrain(nextMeta, newCols, newRows, cropped, false);
  }

  /**
   * Exact height (metres relative to origin) on the triangulated ground mesh at `(east, north)`.
   * Uses the same SW->NE diagonal split as `buildGroundGroup()` for zero chord mismatch.
   * Outside the bounds, returns the height at the nearest edge point.
   */
  heightAt(east: number, north: number): number {
    return this.sampleHeights(this.heights, east, north);
  }

  private sampleHeights(h: Float32Array, east: number, north: number): number {
    if (this.isFlat) return 0;
    const m = this.meta;
    // Clamp to the map edge so geometry that overhangs the border (roads, water) stays at edge height.
    if (east < m.minE) east = m.minE; else if (east > m.maxE) east = m.maxE;
    if (north < m.minN) north = m.minN; else if (north > m.maxN) north = m.maxN;

    const u = (east - m.minE) * this.invSpanE;
    const v = (north - m.minN) * this.invSpanN;

    const c0 = Math.min(this.cols - 2, Math.max(0, Math.floor(u)));
    const r0 = Math.min(this.rows - 2, Math.max(0, Math.floor(v)));
    const fx = u - c0;
    const fy = v - r0;

    const cols = this.cols;
    const row0 = r0 * cols;
    const row1 = row0 + cols;

    const h00 = h[row0 + c0];
    const h10 = h[row0 + c0 + 1];
    const h01 = h[row1 + c0];
    const h11 = h[row1 + c0 + 1];

    // Match the SW -> NE diagonal split used in buildGroundGroup()
    if (fx >= fy) {
      return h00 + fx * (h10 - h00) + fy * (h11 - h10);
    }
    return h00 + fx * (h11 - h01) + fy * (h01 - h00);
  }

  /** Real elevation above sea level (metres ASL) at `(east, north)` — handy for HUD / diagnostics. */
  elevationASL(east: number, north: number): number {
    return this.meta.baseElevationM + this.heightAt(east, north);
  }

  /**
   * Surface unit normal in Three.js world space `(x = east, y = up, z = -north)` via central differences.
   */
  normalAt(east: number, north: number, out = new THREE.Vector3()): THREE.Vector3 {
    if (this.isFlat) return out.set(0, 1, 0);
    const eps = Math.max(this.stepE, this.stepN);
    const dhde = (this.heightAt(east + eps, north) - this.heightAt(east - eps, north)) / (2 * eps);
    const dhdn = (this.heightAt(east, north + eps) - this.heightAt(east, north - eps)) / (2 * eps);
    return out.set(-dhde, 1, dhdn).normalize();
  }

  /**
   * Grade road corridors and carve flat cut-and-fill pads for every parking lot:
   * - Roads get 3 gentle Laplacian smoothing passes to remove LiDAR micro-bumps.
   * - Each parking lot fits a FLAT plane anchored to its adjacent road-entry elevations:
   *   - Single-elevation / bay lots become 100% horizontal flat pads flush with the driveway.
   *   - Long lots running parallel to a sloped road follow a 1D road-axis linear plane with
   *     ZERO cross-slope perpendicular to the road.
   * - Where uphill terrain is higher than the lot plane, the parking lot DIGS cleanly into the
   *   hillside, with a smooth 5.5 m grassy cut-embankment outside non-road curbs (zero cliffs at roads!).
   */
  gradePavementTerrain(
    lots: ParkingLot[],
    paths: Path[] = [],
    pavement?: PavementIndex,
    railways: Railway[] = [],
  ): Map<string, number> {
    const lotHeights = new Map<string, number>();
    if (this.isFlat) {
      for (const lot of lots) lotHeights.set(lot.id, 0);
      return lotHeights;
    }

    this.buildingStatsCache = new WeakMap();
    // Untouched LiDAR surface: A01 lot planes and cut limits are measured against this, not against
    // the already-smoothed road corridors (which can sit ~1 m lower near lot edges).
    this.lidarHeights = new Float32Array(this.heights);

    const m = this.meta;
    const cols = this.cols;
    const rows = this.rows;
    const vertCount = cols * rows;
    const stepE = this.stepE;
    const stepN = this.stepN;
    const invSpanE = this.invSpanE;
    const invSpanN = this.invSpanN;
    const minE = m.minE;
    const minN = m.minN;

    // 0. Record road bridge spans (p.bridge on arterial/road/service) so world.ts, water.ts & player.ts share one deck plane.
    this.roadBridges = [];
    for (let pi = 0; pi < paths.length; pi++) {
      const p = paths[pi];
      if (!p.bridge || (p.kind !== "arterial" && p.kind !== "road" && p.kind !== "service")) continue;
      if (p.points.length < 2) continue;
      const a = p.points[0], b = p.points[p.points.length - 1];
      const dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy;
      if (l2 < 1.0) continue;
      const halfW = p.kind === "arterial" ? 6.4 : p.kind === "road" ? 4.2 : 2.8;
      const yOffset = p.kind === "arterial" ? 0.042 : p.kind === "road" ? 0.036 : 0.024;
      this.roadBridges.push({
        ax: a[0], ay: a[1], bx: b[0], by: b[1], dx, dy, invL2: 1 / l2,
        halfW, yOffset,
        y0: this.heightAt(a[0], a[1]) + yOffset,
        y1: this.heightAt(b[0], b[1]) + yOffset,
      });
    }

    // 1. Gently smooth paved road corridors first so road elevations at lot throats are clean.
    const roadMask = new Float32Array(vertCount);

    for (let pi = 0; pi < paths.length; pi++) {
      const p = paths[pi];
      const halfW = p.kind === "arterial" ? 7.5 : p.kind === "road" ? 5.5 : p.kind === "service" ? 4.0 : 2.5;
      const pad = halfW + 4.0;
      const halfW2 = halfW * halfW;
      const pad2 = pad * pad;
      const invBand = 1 / (pad - halfW);
      const pts = p.points;
      for (let i = 0; i < pts.length - 1; i++) {
        const ax = pts[i][0], ay = pts[i][1];
        const bx = pts[i + 1][0], by = pts[i + 1][1];
        const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy;
        if (l2 < 0.04) continue;
        const invL2 = 1 / l2;
        const c0 = Math.max(1, Math.floor(((ax < bx ? ax : bx) - pad - minE) * invSpanE));
        const c1 = Math.min(cols - 2, Math.ceil(((ax > bx ? ax : bx) + pad - minE) * invSpanE));
        const r0 = Math.max(1, Math.floor(((ay < by ? ay : by) - pad - minN) * invSpanN));
        const r1 = Math.min(rows - 2, Math.ceil(((ay > by ? ay : by) + pad - minN) * invSpanN));
        for (let r = r0; r <= r1; r++) {
          const north = minN + r * stepN;
          const dyN = north - ay;
          const rowOff = r * cols;
          for (let c = c0; c <= c1; c++) {
            const idx = rowOff + c;
            if (roadMask[idx] === 1.0) continue;
            const east = minE + c * stepE;
            let t = ((east - ax) * dx + dyN * dy) * invL2;
            if (t < 0) t = 0; else if (t > 1) t = 1;
            const ex = east - (ax + t * dx), ey = north - (ay + t * dy);
            const d2 = ex * ex + ey * ey;
            if (d2 <= halfW2) {
              roadMask[idx] = 1.0;
            } else if (d2 < pad2) {
              const w = 1 - smoothstep((Math.sqrt(d2) - halfW) * invBand);
              if (w > roadMask[idx]) roadMask[idx] = w;
            }
          }
        }
      }
    }

    // Also smoothly grade railway corridors (ION LRT / CN Waterloo Spur) so rail beds have zero LiDAR bumps.
    const railSmoothMask = new Float32Array(vertCount);
    for (let ri = 0; ri < railways.length; ri++) {
      const rw = railways[ri];
      const halfW = 3.2;
      const pad = 7.0;
      const halfW2 = halfW * halfW;
      const pad2 = pad * pad;
      const invBand = 1 / (pad - halfW);
      const pts = rw.points;
      for (let i = 0; i < pts.length - 1; i++) {
        const ax = pts[i][0], ay = pts[i][1];
        const bx = pts[i + 1][0], by = pts[i + 1][1];
        const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy;
        if (l2 < 0.04) continue;
        const invL2 = 1 / l2;
        const c0 = Math.max(1, Math.floor(((ax < bx ? ax : bx) - pad - minE) * invSpanE));
        const c1 = Math.min(cols - 2, Math.ceil(((ax > bx ? ax : bx) + pad - minE) * invSpanE));
        const r0 = Math.max(1, Math.floor(((ay < by ? ay : by) - pad - minN) * invSpanN));
        const r1 = Math.min(rows - 2, Math.ceil(((ay > by ? ay : by) + pad - minN) * invSpanN));
        for (let r = r0; r <= r1; r++) {
          const north = minN + r * stepN;
          const dyN = north - ay;
          const rowOff = r * cols;
          for (let c = c0; c <= c1; c++) {
            const idx = rowOff + c;
            if (railSmoothMask[idx] === 1.0) continue;
            const east = minE + c * stepE;
            let t = ((east - ax) * dx + dyN * dy) * invL2;
            if (t < 0) t = 0; else if (t > 1) t = 1;
            const ex = east - (ax + t * dx), ey = north - (ay + t * dy);
            const d2 = ex * ex + ey * ey;
            if (d2 <= halfW2) {
              railSmoothMask[idx] = 1.0;
            } else if (d2 < pad2) {
              const w = 1 - smoothstep((Math.sqrt(d2) - halfW) * invBand);
              if (w > railSmoothMask[idx]) railSmoothMask[idx] = w;
            }
          }
        }
      }
    }

    // Collect active road/rail corridor cells once so 3 smoothing passes skip untouched lawn cells.
    let activeCount = 0;
    for (let r = 1; r < rows - 1; r++) {
      const row = r * cols;
      for (let c = 1; c < cols - 1; c++) {
        const idx = row + c;
        if (roadMask[idx] > 0 || railSmoothMask[idx] > 0) activeCount++;
      }
    }
    const activeRoadIdx = new Int32Array(activeCount);
    let ai = 0;
    for (let r = 1; r < rows - 1; r++) {
      const row = r * cols;
      for (let c = 1; c < cols - 1; c++) {
        const idx = row + c;
        if (roadMask[idx] > 0 || railSmoothMask[idx] > 0) activeRoadIdx[ai++] = idx;
      }
    }

    const heights = this.heights;
    const tmp = new Float32Array(vertCount);
    const inv6 = 1 / 6;
    for (let pass = 0; pass < 3; pass++) {
      for (let k = 0; k < activeCount; k++) {
        const idx = activeRoadIdx[k];
        const h0 = heights[idx];
        const w = Math.max(roadMask[idx], railSmoothMask[idx]);
        const avg =
          (heights[idx - 1] +
            heights[idx + 1] +
            heights[idx - cols] +
            heights[idx + cols] +
            0.5 * (heights[idx - cols - 1] + heights[idx - cols + 1] + heights[idx + cols - 1] + heights[idx + cols + 1])) *
          inv6;
        tmp[idx] = h0 + (avg - h0) * (0.60 * w);
      }
      for (let k = 0; k < activeCount; k++) {
        const idx = activeRoadIdx[k];
        heights[idx] = tmp[idx];
      }
    }

    // 1b. Area A01 smooth road cross-section flattening & longitudinal smoothing:
    //     makes every road, driveway & street in A01 run flat across its width with smooth gentle grades
    //     (strictly BEFORE parking lot locking so all parking lots remain 100% untouched & dead-flat!).
    {
      const roadFlatSum = new Float64Array(vertCount);
      const roadFlatW = new Float32Array(vertCount);
      for (const p of paths) {
        if (p.bridge || (p.kind !== "arterial" && p.kind !== "road" && p.kind !== "service")) continue;
        if (!p.points.some(([e, n]) => pointInRing(e, n, A01_POLY))) continue;
        const pts = p.points;
        const nPts = pts.length;
        if (nPts < 2) continue;
        // Sample & longitudinally smooth the centerline profile
        const prof = new Float64Array(nPts);
        for (let i = 0; i < nPts; i++) prof[i] = this.heightAt(pts[i][0], pts[i][1]);
        for (let sp = 0; sp < 4; sp++) {
          const next = new Float64Array(prof);
          for (let i = 1; i < nPts - 1; i++) {
            next[i] = prof[i - 1] * 0.25 + prof[i] * 0.5 + prof[i + 1] * 0.25;
          }
          prof.set(next);
        }
        const halfW = p.kind === "arterial" ? 6.8 : p.kind === "road" ? 4.8 : 3.4;
        const pad = halfW + 4.5;
        const pad2 = pad * pad;
        const invBand = 1 / Math.max(1.0, pad - halfW);
        for (let i = 0; i < nPts - 1; i++) {
          const ax = pts[i][0], ay = pts[i][1];
          const bx = pts[i + 1][0], by = pts[i + 1][1];
          if (!pointInRing((ax + bx) * 0.5, (ay + by) * 0.5, A01_POLY)) continue;
          const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy;
          if (l2 < 1e-4) continue;
          const invL2 = 1 / l2;
          const ya = prof[i], yb = prof[i + 1];
          const c0 = Math.max(1, Math.floor((Math.min(ax, bx) - pad - minE) * invSpanE));
          const c1 = Math.min(cols - 2, Math.ceil((Math.max(ax, bx) + pad - minE) * invSpanE));
          const r0 = Math.max(1, Math.floor((Math.min(ay, by) - pad - minN) * invSpanN));
          const r1 = Math.min(rows - 2, Math.ceil((Math.max(ay, by) + pad - minN) * invSpanN));
          for (let r = r0; r <= r1; r++) {
            const north = minN + r * stepN;
            const rowOff = r * cols;
            for (let c = c0; c <= c1; c++) {
              const east = minE + c * stepE;
              const t = Math.max(0, Math.min(1, ((east - ax) * dx + (north - ay) * dy) * invL2));
              const ex = east - (ax + t * dx), ey = north - (ay + t * dy);
              const d2 = ex * ex + ey * ey;
              if (d2 >= pad2) continue;
              const d = Math.sqrt(d2);
              const w = d <= halfW ? 1.0 : 1 - smoothstep((d - halfW) * invBand);
              if (w <= 0) continue;
              const idx = rowOff + c;
              const targetY = ya + (yb - ya) * t;
              roadFlatSum[idx] += targetY * w;
              roadFlatW[idx] += w;
            }
          }
        }
      }
      for (let idx = 0; idx < vertCount; idx++) {
        const w = roadFlatW[idx];
        if (w > 0) {
          const target = roadFlatSum[idx] / w;
          const blend = Math.min(0.85, w);
          heights[idx] = Math.min(heights[idx], heights[idx] * (1 - blend) + target * blend); // A01: cut only, keep LiDAR
        }
      }
    }

    // 2. Fit a cut-and-fill flat plane to each parking lot anchored to its road-entry elevations.
    // Use PavementIndex when provided, otherwise build a fast local spatial grid for paved road segments.
    let nearRoadCheck: (px: number, py: number) => boolean;
    if (pavement) {
      nearRoadCheck = (px, py) => pavement.withinPathCenterline(px, py, MASK_ANY_ROAD, 5.5);
    } else {
      const pavedSegs: { ax: number; ay: number; dx: number; dy: number; invL2: number }[] = [];
      const roadGrid = new Map<number, number[]>();
      const cellSz = 20;
      const gKey = (cx: number, cy: number) => ((cx + 32768) << 16) | ((cy + 32768) & 0xffff);
      for (const r of paths) {
        if (r.kind !== "arterial" && r.kind !== "road" && r.kind !== "service") continue;
        for (let i = 0; i < r.points.length - 1; i++) {
          const ax = r.points[i][0], ay = r.points[i][1];
          const bx = r.points[i + 1][0], by = r.points[i + 1][1];
          const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy;
          if (l2 < 1e-6) continue;
          const si = pavedSegs.length;
          pavedSegs.push({ ax, ay, dx, dy, invL2: 1 / l2 });
          const c0 = Math.floor((Math.min(ax, bx) - 6) / cellSz);
          const c1 = Math.floor((Math.max(ax, bx) + 6) / cellSz);
          const r0 = Math.floor((Math.min(ay, by) - 6) / cellSz);
          const r1 = Math.floor((Math.max(ay, by) + 6) / cellSz);
          for (let cx = c0; cx <= c1; cx++) {
            for (let cy = r0; cy <= r1; cy++) {
              const k = gKey(cx, cy);
              let list = roadGrid.get(k);
              if (!list) { list = []; roadGrid.set(k, list); }
              list.push(si);
            }
          }
        }
      }
      const rSq = 5.5 * 5.5;
      nearRoadCheck = (px, py) => {
        const list = roadGrid.get(gKey(Math.floor(px / cellSz), Math.floor(py / cellSz)));
        if (!list) return false;
        for (let k = 0; k < list.length; k++) {
          const s = pavedSegs[list[k]];
          let t = ((px - s.ax) * s.dx + (py - s.ay) * s.dy) * s.invL2;
          if (t < 0) t = 0; else if (t > 1) t = 1;
          const ex = px - (s.ax + t * s.dx), ey = py - (s.ay + t * s.dy);
          if (ex * ex + ey * ey < rSq) return true;
        }
        return false;
      };
    }

    // 2. Carve a 100% FLAT HORIZONTAL cut-and-fill pad for EVERY parking lot (caving cleanly into uphill ground).
    // Cluster nearby/touching lots (within 7.0 m) via Union-Find so adjacent lots share ONE exact flat elevation
    // and never fight over shared 3 m terrain vertices.
    const nLots = lots.length;
    const lotBoxes = lots.map((lot) => {
      let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
      for (const [x, y] of lot.footprint) {
        if (x < minX) minX = x; if (x > maxX) maxX = x;
        if (y < minY) minY = y; if (y > maxY) maxY = y;
      }
      return { minX, maxX, minY, maxY };
    });

    const parent = Array.from({ length: nLots }, (_, i) => i);
    const find = (i: number): number => (parent[i] === i ? i : (parent[i] = find(parent[i])));
    const unite = (i: number, j: number) => {
      const ri = find(i), rj = find(j);
      if (ri !== rj) parent[ri] = rj;
    };

    // A01 (UWP) lots get a tilted plane instead of a horizontal pad (see the c0 loop below).
    // Any lot reaching into A01 (e.g. Waterloo Court's south lots straddling Phillip St, w147359888) is graded
    // the A01 way; a horizontal pad there dug the A01 sidewalk ~1.5 m into the LiDAR.
    const lotInA01 = lots.map((lot) => {
      const ring = lot.footprint;
      if (ring.length < 3) return false;
      return ring.some(([x, y]) => pointInRing(x, y, A01_GUARD));
    });

    const clusterGap = 8.0;
    const clusterGap2 = clusterGap * clusterGap;
    for (let i = 0; i < nLots; i++) {
      const bi = lotBoxes[i];
      if (lots[i].footprint.length < 3) continue;
      for (let j = i + 1; j < nLots; j++) {
        const bj = lotBoxes[j];
        if (lots[j].footprint.length < 3) continue;
        if (bi.maxX + clusterGap < bj.minX || bj.maxX + clusterGap < bi.minX) continue;
        if (bi.maxY + clusterGap < bj.minY || bj.maxY + clusterGap < bi.minY) continue;
        let close = false;
        const ri = lots[i].footprint, rj = lots[j].footprint;
        for (let k = 0; k < ri.length && !close; k++) {
          if (pointInRing(ri[k][0], ri[k][1], rj) || distSqToRing(ri[k][0], ri[k][1], rj) <= clusterGap2) close = true;
        }
        for (let k = 0; k < rj.length && !close; k++) {
          if (pointInRing(rj[k][0], rj[k][1], ri) || distSqToRing(rj[k][0], rj[k][1], ri) <= clusterGap2) close = true;
        }
        if (!close) continue;
        unite(i, j);
      }
    }

    // Group lots by cluster root and compute ONE single constant horizontal elevation c0 per cluster
    const clusters = new Map<number, number[]>();
    for (let i = 0; i < nLots; i++) {
      if (lots[i].footprint.length < 3) continue;
      const root = find(i);
      let arr = clusters.get(root);
      if (!arr) { arr = []; clusters.set(root, arr); }
      arr.push(i);
    }

    const clusterC0 = new Map<number, number>();
    const a01DrapeLots = new Set<number>();
    for (const [root, idxs] of clusters) {
      const roadSamples: number[] = [];
      let minFootY = Infinity;
      const allMedYs: number[] = [];
      for (const li of idxs) {
        const ring = lots[li].footprint;
        const stats = this.footprintStats(ring);
        if (stats.minY < minFootY) minFootY = stats.minY;
        allMedYs.push(stats.medianY);
        for (let i = 0; i < ring.length; i++) {
          const [x1, y1] = ring[i], [x2, y2] = ring[(i + 1) % ring.length];
          const len = Math.hypot(x2 - x1, y2 - y1);
          const steps = Math.max(1, Math.ceil(len / 2.5));
          for (let k = 0; k < steps; k++) {
            const t = (k + 0.5) / steps;
            const se = x1 + (x2 - x1) * t, sn = y1 + (y2 - y1) * t;
            if (nearRoadCheck(se, sn)) {
              roadSamples.push(this.heightAt(se, sn));
            }
          }
        }
      }
      allMedYs.sort((a, b) => a - b);
      const medFootY = allMedYs[Math.floor(allMedYs.length * 0.5)] ?? minFootY;
      let c0: number;
      const clusterInA01 = idxs.every((li) => lotInA01[li]);
      if (clusterInA01) {
        // A01 (UWP): Street View (2018-10 / 2020-10 / 2023-08) shows these lots following the natural ground
        // with no retaining walls or pits, so they drape on a smoothed copy of the LiDAR, set slightly into it.
        for (const li of idxs) a01DrapeLots.add(li);
        c0 = medFootY;
      } else if (roadSamples.length === 0) {
        c0 = minFootY + (medFootY - minFootY) * 0.25;
      } else {
        roadSamples.sort((p, q) => p - q);
        // Anchor low so flat parking lots ALWAYS cave cleanly into uphill hillsides rather than burying downhill buildings!
        const roadTarget = roadSamples[Math.floor((roadSamples.length - 1) * 0.22)];
        const lowCap = minFootY + (medFootY - minFootY) * 0.45;
        c0 = Math.min(roadTarget, lowCap);
      }
      clusterC0.set(root, c0);
      for (const li of idxs) lotHeights.set(lots[li].id, c0);
    }

    const lockedVal = new Float64Array(vertCount);
    const lockedCount = new Uint16Array(vertCount);
    const featherSum = new Float64Array(vertCount);
    const featherWeight = new Float64Array(vertCount);
    const maxFeather = new Float32Array(vertCount);
    let a01Smooth: Float32Array | null = null;
    {
      // Vertices within ~1 cell of any A01 lot: the blur domain for a01LotSurface().
      const mask = new Uint8Array(vertCount);
      for (const li of a01DrapeLots) {
        const ring = lots[li].footprint;
        const { minX, maxX, minY, maxY } = lotBoxes[li];
        const c0m = Math.max(0, Math.floor((minX - 3 - minE) * invSpanE)), c1m = Math.min(cols - 1, Math.ceil((maxX + 3 - minE) * invSpanE));
        const r0m = Math.max(0, Math.floor((minY - 3 - minN) * invSpanN)), r1m = Math.min(rows - 1, Math.ceil((maxY + 3 - minN) * invSpanN));
        for (let r = r0m; r <= r1m; r++) for (let c = c0m; c <= c1m; c++) {
          const e = minE + c * stepE, n = minN + r * stepN;
          if (pointInRing(e, n, ring) || distSqToRing(e, n, ring) <= 9) mask[r * cols + c] = 1;
        }
      }
      this.a01LotMask = mask;
    }
    const featherM = 10.0;
    const featherM2 = featherM * featherM;
    const cellDiag = Math.hypot(stepE, stepN);
    const invFeatherBand = 1 / Math.max(1.0, featherM - cellDiag * 0.5);

    for (let li = 0; li < nLots; li++) {
      const lot = lots[li];
      const ring = lot.footprint;
      if (ring.length < 3) continue;
      const c0 = clusterC0.get(find(li))!;
      const drape = a01DrapeLots.has(li);
      if (drape && !a01Smooth) a01Smooth = this.a01LotSurface();
      const padAtIdx = (idx: number) => (drape ? a01Smooth![idx] : c0);
      const { minX, maxX, minY, maxY } = lotBoxes[li];

      // Lock all 4 vertices of every terrain grid quad intersecting the lot (+ 0.5 m curb buffer) to exact c0
      const pad = 0.55;
      const qc0 = Math.max(0, Math.floor((minX - pad - minE) * invSpanE));
      const qc1 = Math.min(cols - 2, Math.floor((maxX + pad - minE) * invSpanE));
      const qr0 = Math.max(0, Math.floor((minY - pad - minN) * invSpanN));
      const qr1 = Math.min(rows - 2, Math.floor((maxY + pad - minN) * invSpanN));
      const quadReach2 = (cellDiag * 0.55 + pad) ** 2;

      const lockVert = (idx: number) => {
        lockedVal[idx] += padAtIdx(idx);
        lockedCount[idx]++;
      };

      for (let r = qr0; r <= qr1; r++) {
        const n0 = minN + r * stepN;
        const nMid = n0 + stepN * 0.5;
        const rowOff = r * cols;
        for (let c = qc0; c <= qc1; c++) {
          const e0 = minE + c * stepE;
          const eMid = e0 + stepE * 0.5;
          const touches =
            pointInRing(eMid, nMid, ring) ||
            pointInRing(e0, n0, ring) ||
            pointInRing(e0 + stepE, n0, ring) ||
            pointInRing(e0, n0 + stepN, ring) ||
            pointInRing(e0 + stepE, n0 + stepN, ring) ||
            distSqToRing(eMid, nMid, ring) <= quadReach2;
          if (!touches) continue;
          const idx00 = rowOff + c;
          lockVert(idx00);
          lockVert(idx00 + 1);
          lockVert(idx00 + cols);
          lockVert(idx00 + cols + 1);
        }
      }

      // Smooth cut-and-fill embankment feather outside the locked pad so hillsides cave smoothly into the lot
      const c0g = Math.max(0, Math.floor((minX - featherM - minE) * invSpanE));
      const c1g = Math.min(cols - 1, Math.ceil((maxX + featherM - minE) * invSpanE));
      const r0g = Math.max(0, Math.floor((minY - featherM - minN) * invSpanN));
      const r1g = Math.min(rows - 1, Math.ceil((maxY + featherM - minN) * invSpanN));

      for (let r = r0g; r <= r1g; r++) {
        const north = minN + r * stepN;
        const rowOff = r * cols;
        for (let c = c0g; c <= c1g; c++) {
          const east = minE + c * stepE;
          const d2 = distSqToRing(east, north, ring);
          if (d2 >= featherM2) continue;
          const d = Math.sqrt(d2);
          const w = 1 - smoothstep((d - cellDiag * 0.5) * invFeatherBand);
          if (w <= 0) continue;
          const idx = rowOff + c;
          featherSum[idx] += padAtIdx(idx) * w;
          featherWeight[idx] += w;
          if (w > maxFeather[idx]) maxFeather[idx] = w;
        }
      }
    }

    const lockedMask = new Uint8Array(vertCount);
    for (let idx = 0; idx < vertCount; idx++) {
      if (lockedCount[idx] > 0) {
        // Exact flat pad lock: 0.000 m slope across every parking lot and connected lot cluster!
        heights[idx] = lockedVal[idx] / lockedCount[idx];
        lockedMask[idx] = 1;
      } else if (featherWeight[idx] > 0) {
        const target = featherSum[idx] / featherWeight[idx];
        const blend = maxFeather[idx];
        heights[idx] = heights[idx] * (1 - blend) + target * blend;
      } else if (roadMask[idx] >= 0.99) {
        // Slightly seat terrain beneath paved roads so green grass can NEVER poke through road asphalt!
        heights[idx] -= 0.035;
      }
    }
    this.parkingLockedMask = lockedMask;

    // 3. Gentle smoothing passes along outer embankment feathers + unlocked A01 terrain/roads/walkways
    //    (keeping ALL locked parking lot pads 100% untouched & dead-flat!)
    const a01Unlocked: number[] = [];
    {
      const ac0 = Math.max(1, Math.floor((410 - minE) * invSpanE));
      const ac1 = Math.min(cols - 2, Math.ceil((915 - minE) * invSpanE));
      const ar0 = Math.max(1, Math.floor((-165 - minN) * invSpanN));
      const ar1 = Math.min(rows - 2, Math.ceil((275 - minN) * invSpanN));
      for (let r = ar0; r <= ar1; r++) {
        const north = minN + r * stepN;
        const row = r * cols;
        for (let c = ac0; c <= ac1; c++) {
          const idx = row + c;
          if (lockedCount[idx] > 0) continue;
          const east = minE + c * stepE;
          if (pointInRing(east, north, A01_POLY)) a01Unlocked.push(idx);
        }
      }
    }
    for (let pass = 0; pass < 4; pass++) {
      if (pass < 2) {
        const featherCells: number[] = [];
        for (let r = 1; r < rows - 1; r++) {
          const row = r * cols;
          for (let c = 1; c < cols - 1; c++) {
            const idx = row + c;
            if (lockedCount[idx] === 0 && maxFeather[idx] > 0) {
              featherCells.push(idx);
              const avg =
                (heights[idx - 1] + heights[idx + 1] + heights[idx - cols] + heights[idx + cols]) * 0.25;
              tmp[idx] = heights[idx] + (avg - heights[idx]) * 0.35;
            }
          }
        }
        for (let k = 0; k < featherCells.length; k++) {
          const idx = featherCells[k];
          heights[idx] = tmp[idx];
        }
      }
      for (let k = 0; k < a01Unlocked.length; k++) {
        const idx = a01Unlocked[k];
        const avg = (heights[idx - 1] + heights[idx + 1] + heights[idx - cols] + heights[idx + cols]) * 0.25;
        tmp[idx] = heights[idx] + Math.min(0, avg - heights[idx]) * 0.40; // A01: shave bumps, never fill dips
      }
      for (let k = 0; k < a01Unlocked.length; k++) {
        const idx = a01Unlocked[k];
        heights[idx] = tmp[idx];
      }
    }

    // 4. A01 grade cap: Street View (2018-10 / 2023-08) shows UWP driveways, lot aisles and walks running at
    //    gentle grades with low curbs. Re-profile every A01 path along its length, limiting the slope to a
    //    realistic maximum, then pull the unlocked terrain across each path width onto that profile.
    this.capA01PathGrades(paths, lockedMask);

    this.buildingStatsCache = new WeakMap();
    return lotHeights;
  }

  /** Least-squares plane through the raw ground under `rings`, with its gradient capped at `maxSlope`. */
  /** Bilinear-ish sample of the untouched LiDAR surface (falls back to the current heights). */
  private lidarAt(east: number, north: number): number {
    return this.sampleHeights(this.lidarHeights ?? this.heights, east, north);
  }

  /**
   * Surface A01 lots drape on: smoothed LiDAR, pulled down wherever it would sit above the real ground
   * (cut, never fill), then smoothed again so that clamp leaves no kinks for curbs and stall lines.
   */
  private a01LotSurface(): Float32Array {
    const lidar = this.lidarHeights ?? this.heights;
    // Blur only over the lot (+ a small apron): a steep bank right outside a lot (Lester St embankment,
    // Phillip St drop) must not pull the lot surface down toward it.
    const mask = this.a01LotMask!;
    const src = new Float32Array(lidar);
    const s1 = this.maskedBlur(src, mask, A01_LOT_SMOOTH_CELLS);
    for (let i = 0; i < s1.length; i++) s1[i] = Math.min(s1[i] - A01_LOT_SINK, lidar[i]);
    const s2 = this.maskedBlur(s1, mask, 2);
    for (let i = 0; i < s2.length; i++) s2[i] = Math.min(s2[i], lidar[i] + 0.05);
    return s2;
  }

  /** Separable box blur that only averages over vertices where `mask` is set (others pass through). */
  private maskedBlur(src: Float32Array, mask: Uint8Array, radius: number): Float32Array {
    const { cols, rows } = this;
    let a = new Float32Array(src);
    const b = new Float32Array(src);
    for (let pass = 0; pass < 2; pass++) {
      for (let r = 0; r < rows; r++) {
        const row = r * cols;
        for (let c = 0; c < cols; c++) {
          if (!mask[row + c]) { b[row + c] = a[row + c]; continue; }
          let sum = 0, n = 0;
          for (let k = Math.max(0, c - radius); k <= Math.min(cols - 1, c + radius); k++) if (mask[row + k]) { sum += a[row + k]; n++; }
          b[row + c] = sum / n;
        }
      }
      for (let c = 0; c < cols; c++) {
        for (let r = 0; r < rows; r++) {
          const i = r * cols + c;
          if (!mask[i]) { a[i] = b[i]; continue; }
          let sum = 0, n = 0;
          for (let k = Math.max(0, r - radius); k <= Math.min(rows - 1, r + radius); k++) if (mask[k * cols + c]) { sum += b[k * cols + c]; n++; }
          a[i] = sum / n;
        }
      }
    }
    return a;
  }

  private capA01PathGrades(paths: Path[], lockedMask: Uint8Array): void {
    const { cols, rows, stepE, stepN, invSpanE, invSpanN } = this;
    const { minE, minN } = this.meta;
    const heights = this.heights;
    const vertCount = cols * rows;
    const sum = new Float64Array(vertCount);
    const wsum = new Float32Array(vertCount);
    const sampleStep = 1.5;

    for (const p of paths) {
      if (p.bridge || p.points.length < 2) continue;
      const isRoad = p.kind === "arterial" || p.kind === "road" || p.kind === "service";
      const maxGrade = isRoad ? 0.08 : 0.06;
      const halfW = p.kind === "arterial" ? 6.8 : p.kind === "road" ? 4.8 : p.kind === "service" ? 3.4 : 1.6;
      const pad = halfW + (isRoad ? 4.0 : 2.5);

      // Resample the centerline at ~1.5 m.
      const sx: number[] = [], sy: number[] = [];
      for (let i = 0; i < p.points.length - 1; i++) {
        const [ax, ay] = p.points[i], [bx, by] = p.points[i + 1];
        const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / sampleStep));
        for (let k = 0; k < n; k++) { sx.push(ax + ((bx - ax) * k) / n); sy.push(ay + ((by - ay) * k) / n); }
      }
      const last = p.points[p.points.length - 1];
      sx.push(last[0]); sy.push(last[1]);
      const n = sx.length;
      let anyIn = false;
      const inside = new Uint8Array(n);
      for (let i = 0; i < n; i++) if (pointInRing(sx[i], sy[i], A01_POLY)) { inside[i] = 1; anyIn = true; }
      if (!anyIn) continue;

      // Current profile, lightly smoothed, then a two-way slope limiter (keeps the low/high anchors honest).
      const prof = new Float64Array(n);
      for (let i = 0; i < n; i++) prof[i] = this.heightAt(sx[i], sy[i]);
      for (let pass = 0; pass < 3; pass++) {
        const nx = new Float64Array(prof);
        for (let i = 1; i < n - 1; i++) nx[i] = (prof[i - 1] + 2 * prof[i] + prof[i + 1]) * 0.25;
        prof.set(nx);
      }
      const dist = new Float64Array(n);
      for (let i = 1; i < n; i++) dist[i] = dist[i - 1] + Math.hypot(sx[i] - sx[i - 1], sy[i] - sy[i - 1]);
      const up = new Float64Array(prof), down = new Float64Array(prof);
      for (let i = 1; i < n; i++) up[i] = Math.min(up[i], up[i - 1] + maxGrade * (dist[i] - dist[i - 1]));
      for (let i = n - 2; i >= 0; i--) up[i] = Math.min(up[i], up[i + 1] + maxGrade * (dist[i + 1] - dist[i]));
      for (let i = 1; i < n; i++) down[i] = Math.max(down[i], down[i - 1] - maxGrade * (dist[i] - dist[i - 1]));
      for (let i = n - 2; i >= 0; i--) down[i] = Math.max(down[i], down[i + 1] - maxGrade * (dist[i + 1] - dist[i]));
      // Average of the cut-limited and fill-limited profiles: balanced cut and fill, both still grade-limited.
      const target = new Float64Array(n);
      for (let i = 0; i < n; i++) target[i] = up[i]; // A01: dig the ramp into the ground, never build it up
      // Cut no deeper than A01_MAX_CUT below the LiDAR profile; past that a short steep ramp is closer to reality
      // than a trench (Street View shows UWP walks stepping with the lawn, not sunk into it).
      const floorProf = new Float64Array(n);
      for (let i = 0; i < n; i++) floorProf[i] = prof[i] - A01_MAX_CUT;

      // Samples on locked flat lot pads are hard anchors. Clamp the free profile into the grade envelope
      // reachable from those anchors so ramps meet each pad exactly (no step at the lot edge). Where two
      // anchors are too far apart in height for maxGrade, fall back to a straight ramp between them.
      const fixed = new Float64Array(n).fill(NaN);
      for (let i = 0; i < n; i++) {
        const c = Math.floor((sx[i] - minE) * invSpanE), r = Math.floor((sy[i] - minN) * invSpanN);
        if (c < 0 || r < 0 || c >= cols - 1 || r >= rows - 1) continue;
        const k = r * cols + c;
        let s = 0, m = 0;
        for (const q of [k, k + 1, k + cols, k + cols + 1]) if (lockedMask[q]) { s += heights[q]; m++; }
        if (m > 0) fixed[i] = s / m;
      }
      const lo = new Float64Array(n).fill(-Infinity), hi = new Float64Array(n).fill(Infinity);
      for (let i = 0; i < n; i++) if (!isNaN(fixed[i])) { lo[i] = hi[i] = fixed[i]; }
      for (let i = 1; i < n; i++) {
        const dd = maxGrade * (dist[i] - dist[i - 1]);
        lo[i] = Math.max(lo[i], lo[i - 1] - dd); hi[i] = Math.min(hi[i], hi[i - 1] + dd);
      }
      for (let i = n - 2; i >= 0; i--) {
        const dd = maxGrade * (dist[i + 1] - dist[i]);
        lo[i] = Math.max(lo[i], lo[i + 1] - dd); hi[i] = Math.min(hi[i], hi[i + 1] + dd);
      }
      let prevFix = -1;
      for (let i = 0; i < n; i++) {
        if (!isNaN(fixed[i])) { target[i] = fixed[i]; prevFix = i; continue; }
        if (lo[i] <= hi[i]) { target[i] = Math.max(floorProf[i], Math.min(hi[i], Math.max(lo[i], target[i]))); continue; }
        let nextFix = i + 1;
        while (nextFix < n && isNaN(fixed[nextFix])) nextFix++;
        if (prevFix >= 0 && nextFix < n) {
          const f = (dist[i] - dist[prevFix]) / Math.max(1e-6, dist[nextFix] - dist[prevFix]);
          target[i] = fixed[prevFix] + (fixed[nextFix] - fixed[prevFix]) * f;
        }
      }

      const pad2 = pad * pad;
      const invBand = 1 / Math.max(1, pad - halfW);
      for (let i = 0; i < n - 1; i++) {
        if (!inside[i] && !inside[i + 1]) continue;
        const ax = sx[i], ay = sy[i], bx = sx[i + 1], by = sy[i + 1];
        const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy;
        if (l2 < 1e-6) continue;
        const c0 = Math.max(1, Math.floor((Math.min(ax, bx) - pad - minE) * invSpanE));
        const c1 = Math.min(cols - 2, Math.ceil((Math.max(ax, bx) + pad - minE) * invSpanE));
        const r0 = Math.max(1, Math.floor((Math.min(ay, by) - pad - minN) * invSpanN));
        const r1 = Math.min(rows - 2, Math.ceil((Math.max(ay, by) + pad - minN) * invSpanN));
        for (let r = r0; r <= r1; r++) {
          const north = minN + r * stepN;
          for (let c = c0; c <= c1; c++) {
            const idx = r * cols + c;
            if (lockedMask[idx]) continue;
            const east = minE + c * stepE;
            const t = Math.max(0, Math.min(1, ((east - ax) * dx + (north - ay) * dy) / l2));
            const ex = east - (ax + t * dx), ey = north - (ay + t * dy);
            const d2 = ex * ex + ey * ey;
            if (d2 >= pad2) continue;
            const d = Math.sqrt(d2);
            const w = d <= halfW ? 1 : 1 - smoothstep((d - halfW) * invBand);
            if (w <= 0) continue;
            const prio = isRoad ? 1.0 : 0.6; // roads win over sidewalks where they overlap
            sum[idx] += (target[i] + (target[i + 1] - target[i]) * t) * w * prio;
            wsum[idx] += w * prio;
          }
        }
      }
    }
    for (let idx = 0; idx < vertCount; idx++) {
      const w = wsum[idx];
      if (w <= 0) continue;
      const blend = Math.min(1, w);
      heights[idx] = Math.min(heights[idx], heights[idx] * (1 - blend) + (sum[idx] / w) * blend);
    }

    // Shoulder pass: walkways and drives sit on a flat bench, so no grid vertex within a short shoulder
    // of their edge may stand above the pavement by more than a gentle 1:3 bank (Street View: UWP walks
    // meet the lawn flush, with low rolled curbs). Cut-only, so the LiDAR lawn is kept everywhere else.
    for (const p of paths) {
      if (p.bridge || p.points.length < 2) continue;
      const isRoad = p.kind === "arterial" || p.kind === "road" || p.kind === "service";
      const halfW = p.kind === "arterial" ? 6.2 : p.kind === "road" ? 4.0 : p.kind === "service" ? 2.6 : 1.05;
      const reach = halfW + (isRoad ? 2.5 : 2.0);
      const bank = 1 / 3;
      for (let i = 0; i < p.points.length - 1; i++) {
        const [ax, ay] = p.points[i], [bx, by] = p.points[i + 1];
        if (!pointInRing(ax, ay, A01_POLY) && !pointInRing(bx, by, A01_POLY)) continue;
        const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy;
        if (l2 < 1e-6) continue;
        const c0 = Math.max(1, Math.floor((Math.min(ax, bx) - reach - minE) * invSpanE));
        const c1 = Math.min(cols - 2, Math.ceil((Math.max(ax, bx) + reach - minE) * invSpanE));
        const r0 = Math.max(1, Math.floor((Math.min(ay, by) - reach - minN) * invSpanN));
        const r1 = Math.min(rows - 2, Math.ceil((Math.max(ay, by) + reach - minN) * invSpanN));
        for (let r = r0; r <= r1; r++) {
          const north = minN + r * stepN;
          for (let c = c0; c <= c1; c++) {
            const idx = r * cols + c;
            if (lockedMask[idx]) continue;
            const east = minE + c * stepE;
            const t = Math.max(0, Math.min(1, ((east - ax) * dx + (north - ay) * dy) / l2));
            const px = ax + t * dx, py = ay + t * dy;
            const d = Math.hypot(east - px, north - py);
            if (d > reach) continue;
            const surf = this.heightAt(px, py);
            const cap = surf + Math.max(0, d - halfW) * bank;
            if (heights[idx] > cap) heights[idx] = cap;
          }
        }
      }
    }
  }

  /**
   * Grade building pads across the entire campus so NO building or its adjacent front walkway
   * can clip underground into sloped terrain mounds:
   * - If a building borders a flat-graded parking lot (e.g. University Shops Plaza), its pad and
   *   front walkway collar match that flat parking lot elevation (zero dirt mound rising over storefronts).
   * - Otherwise, interior terrain humps above the building's perimeter median are cleanly carved down.
   * - Strictly NEVER modifies any locked parking-lot vertex so all 177 parking lots stay 0.0 cm dead-flat!
   */
  gradeBuildingTerrain(buildings: Building[], pavement?: PavementIndex): void {
    if (this.isFlat || buildings.length === 0) return;

    const cols = this.cols;
    const rows = this.rows;
    const { minE, minN } = this.meta;
    const stepE = this.stepE;
    const stepN = this.stepN;
    const invSpanE = this.invSpanE;
    const invSpanN = this.invSpanN;
    const heights = this.heights;
    const locked = this.parkingLockedMask;
    const vertCount = cols * rows;

    // Vertices carved by a building with any corner in A01 (towers on the A01 edge, e.g. w204014208).
    const a01Bldg = new Uint8Array(vertCount);
    const carveTarget = new Float64Array(vertCount);
    const carveWeight = new Float64Array(vertCount);
    const maxCarve = new Float32Array(vertCount);

    const collarM = 1.8;
    const collarM2 = collarM * collarM;
    const featherM = 6.0;
    const featherM2 = featherM * featherM;
    const invFeather = 1 / (featherM - collarM);

    for (const b of buildings) {
      const ring = b.footprint;
      if (ring.length < 3) continue;
      // Skip standalone elevated skybridges / open canopies that do not sit on the ground
      const isElevated =
        (b.minHeight ?? 0) > 0.5 &&
        (!b.parts || b.parts.every((p) => (p.minHeight ?? 0) > 0.5));
      if (isElevated) continue;

      let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
      for (const [x, y] of ring) {
        if (x < minX) minX = x; if (x > maxX) maxX = x;
        if (y < minY) minY = y; if (y > maxY) maxY = y;
      }

      // Federation Hall (w43250640): real flat SW paved service court & main wing sit at lower Villages Rd level,
      // separated from the tall Columbia St W grass berm by a stepped concrete retaining wall running from
      // (-478.5, 293.5) SW to (-488.0, 282.5) (May 2025 Street View). Carve strictly SE of that wall so the SW
      // facade & windows sit 100% level and unburied while preserving the grass hill behind the retaining wall.
      if (b.id === "w43250640") {
        const refSamples = [
          this.heightAt(-472, 276), this.heightAt(-464, 270), this.heightAt(-457, 275),
          this.heightAt(-448, 270), this.heightAt(-435, 276),
        ].sort((a, c) => a - c);
        const courtY = refSamples[Math.floor(refSamples.length * 0.5)];
        const rAx = -478.5, rAy = 293.5, rDx = -9.5, rDy = -11.0;
        const rLen = Math.hypot(rDx, rDy);
        const swCourtPoly: Vec2[] = [
          [-478.2, 293.2], [-487.5, 282.2], [-465.5, 263.5], [-453.0, 274.5],
        ];
        const fc0 = Math.max(1, Math.floor((-492 - minE) * invSpanE));
        const fc1 = Math.min(cols - 2, Math.ceil((-415 - minE) * invSpanE));
        const fr0 = Math.max(1, Math.floor((260 - minN) * invSpanN));
        const fr1 = Math.min(rows - 2, Math.ceil((325 - minN) * invSpanN));
        for (let r = fr0; r <= fr1; r++) {
          const north = minN + r * stepN;
          const rowOff = r * cols;
          for (let c = fc0; c <= fc1; c++) {
            const idx = rowOff + c;
            if (locked && locked[idx]) continue;
            const east = minE + c * stepE;
            const seDist = ((east - rAx) * rDy - (north - rAy) * rDx) / rLen;
            if (seDist < -0.6) continue;
            const inFed = pointInRing(east, north, ring);
            const inCourt = pointInRing(east, north, swCourtPoly);
            if (!inFed && !inCourt) continue;
            if (pavement && pavement.inPathMask(east, north, MASK_ANY_ROAD, 0.25)) continue;
            const w = seDist >= 1.8 ? 1.0 : smoothstep((seDist + 0.6) / 2.4);
            carveTarget[idx] += courtY * (8.0 * w);
            carveWeight[idx] += 8.0 * w;
            if (w > maxCarve[idx]) maxCarve[idx] = w;
          }
        }
        continue;
      }

      // Check if this building borders a flat-graded parking lot (within 5.5 m)
      const lotYs: number[] = [];
      const perimYs: number[] = [];
      for (let i = 0; i < ring.length; i++) {
        const [x1, y1] = ring[i], [x2, y2] = ring[(i + 1) % ring.length];
        const len = Math.hypot(x2 - x1, y2 - y1);
        const steps = Math.max(1, Math.ceil(len / 3.0));
        for (let k = 0; k < steps; k++) {
          const t = (k + 0.5) / steps;
          const se = x1 + (x2 - x1) * t, sn = y1 + (y2 - y1) * t;
          perimYs.push(this.heightAt(se, sn));
          if (locked) {
            const cc = Math.max(0, Math.min(cols - 1, Math.round((se - minE) * invSpanE)));
            const rr = Math.max(0, Math.min(rows - 1, Math.round((sn - minN) * invSpanN)));
            for (let dr = -2; dr <= 2; dr++) {
              const nr = rr + dr;
              if (nr < 0 || nr >= rows) continue;
              for (let dc = -2; dc <= 2; dc++) {
                const nc = cc + dc;
                if (nc < 0 || nc >= cols) continue;
                const li = nr * cols + nc;
                if (locked[li]) lotYs.push(heights[li]);
              }
            }
          }
        }
      }

      perimYs.sort((a, c) => a - c);
      const medPerim = perimYs[Math.floor(perimYs.length * 0.5)] ?? 0;
      const spreadPerim = (perimYs[perimYs.length - 1] ?? 0) - (perimYs[0] ?? 0);
      // Preserve multi-level / split-level hillside buildings & stepped UWP Courts before checking flat lots
      if (spreadPerim > 2.2) continue;
      // A01 lots are tilted planes, so a lot sample is not a level datum; keep A01 buildings on their own ground.
      let sxA = 0, syA = 0;
      for (const [x, y] of ring) { sxA += x; syA += y; }
      const inA01 = pointInRing(sxA / ring.length, syA / ring.length, A01_POLY);
      const touchesA01 = inA01 || ring.some(([x, y]) => pointInRing(x, y, A01_POLY));
      const bordersFlatLot = !touchesA01 && lotYs.length >= 3;
      let padY: number;
      if (bordersFlatLot) {
        // Align flush with adjacent flat parking lot so walkways & storefronts never clip into a hillside mound!
        lotYs.sort((a, c) => a - c);
        padY = lotYs[Math.floor(lotYs.length * 0.5)];
      } else {
        padY = medPerim;
      }

      const c0 = Math.max(1, Math.floor((minX - featherM - minE) * invSpanE));
      const c1 = Math.min(cols - 2, Math.ceil((maxX + featherM - minE) * invSpanE));
      const r0 = Math.max(1, Math.floor((minY - featherM - minN) * invSpanN));
      const r1 = Math.min(rows - 2, Math.ceil((maxY + featherM - minN) * invSpanN));

      for (let r = r0; r <= r1; r++) {
        const north = minN + r * stepN;
        const rowOff = r * cols;
        for (let c = c0; c <= c1; c++) {
          const idx = rowOff + c;
          // NEVER disturb locked flat parking lot vertices!
          if (locked && locked[idx]) continue;
          const east = minE + c * stepE;
          const inside = east >= minX && east <= maxX && north >= minY && north <= maxY && pointInRing(east, north, ring);
          if (touchesA01) a01Bldg[idx] = 1;
          if (inside) {
            // Level building interior to padY (prevents terrain humps poking through ground floors!)
            carveTarget[idx] += padY * 10.0;
            carveWeight[idx] += 10.0;
            maxCarve[idx] = 1.0;
          } else if (bordersFlatLot && !pointInRing(east, north, A01_GUARD)) {
            // Only grade exterior walkway collar for buildings bordering a flat-graded parking lot (e.g. Plaza).
            // Never reach into A01: a tower just outside it (w204014208) dug its collar 2 m into the
            // UWP sidewalk along Phillip St.
            const d2 = distSqToRing(east, north, ring);
            if (d2 >= featherM2) continue;
            if (pavement && pavement.inPathMask(east, north, MASK_ANY_ROAD, 0.5)) continue;
            if (d2 <= collarM2) {
              carveTarget[idx] += padY * 6.0;
              carveWeight[idx] += 6.0;
              maxCarve[idx] = 1.0;
            } else {
              const w = 1 - smoothstep((Math.sqrt(d2) - collarM) * invFeather);
              if (w > 0) {
                carveTarget[idx] += padY * w;
                carveWeight[idx] += w;
                if (w > maxCarve[idx]) maxCarve[idx] = w;
              }
            }
          }
        }
      }
    }

    for (let idx = 0; idx < vertCount; idx++) {
      if (locked && locked[idx]) continue;
      if (carveWeight[idx] > 0) {
        const target = carveTarget[idx] / carveWeight[idx];
        const blend = maxCarve[idx];
        const graded = heights[idx] * (1 - blend) + target * blend;
        // A01: cut only. UWP footprints (e.g. Waterloo Court) overlap walks on a slope; levelling them to the
        // perimeter median filled the downhill walk ~0.7 m above the LiDAR.
        const ve = minE + (idx % cols) * stepE, vn = minN + Math.floor(idx / cols) * stepN;
        heights[idx] = pointInRing(ve, vn, A01_GUARD) || a01Bldg[idx] ? Math.min(heights[idx], graded) : graded;
      }
    }

    // One gentle smoothing pass on the outer feather ring around carved building pads
    const tmp = new Float32Array(heights);
    for (let r = 1; r < rows - 1; r++) {
      const row = r * cols;
      for (let c = 1; c < cols - 1; c++) {
        const idx = row + c;
        if (locked && locked[idx]) continue;
        const mc = maxCarve[idx];
        if (mc > 0 && mc < 0.99) {
          const avg = (heights[idx - 1] + heights[idx + 1] + heights[idx - cols] + heights[idx + cols]) * 0.25;
          const sm = heights[idx] + (avg - heights[idx]) * 0.35;
          tmp[idx] = a01Bldg[idx] || pointInRing(minE + c * stepE, minN + r * stepN, A01_GUARD) ? Math.min(heights[idx], sm) : sm;
        }
      }
    }
    heights.set(tmp);
    this.buildingStatsCache = new WeakMap();
  }

  /** Backwards-compatible alias for `gradePavementTerrain`. */
  flattenParkingLots(lots: ParkingLot[], _featherM = 7.5): Map<string, number> {
    return this.gradePavementTerrain(lots, []);
  }

  /**
   * Carve shallow underwater basins for interior lakes/ponds and creek channels for open waterways
   * (strictly outside paved roads, parking lots, and walkways so pavement never dips or floods).
   */
  gradeWaterTerrain(
    water: WaterBody[],
    waterways: Waterway[],
    pavement?: PavementIndex,
  ): WaterTerrainInfo {
    const lakeHeights = new Map<string, number>();
    if (this.isFlat || (water.length === 0 && waterways.length === 0)) {
      return { lakeHeights, preCarveHeightAt: (e, n) => this.heightAt(e, n) };
    }

    this.buildingStatsCache = new WeakMap();

    const m = this.meta;
    const cols = this.cols;
    const rows = this.rows;
    const vertCount = cols * rows;
    const stepE = this.stepE;
    const stepN = this.stepN;
    const invSpanE = this.invSpanE;
    const invSpanN = this.invSpanN;
    const minE = m.minE;
    const minN = m.minN;

    // Snapshot heights prior to water carving so creeks and bridges can sample bank elevations accurately.
    const rawH = new Float32Array(this.heights);
    const preCarveHeightAt = (east: number, north: number): number => {
      if (east < m.minE) east = m.minE; else if (east > m.maxE) east = m.maxE;
      if (north < m.minN) north = m.minN; else if (north > m.maxN) north = m.maxN;
      const u = (east - m.minE) * invSpanE;
      const v = (north - m.minN) * invSpanN;
      const c0 = Math.min(cols - 2, Math.max(0, Math.floor(u)));
      const r0 = Math.min(rows - 2, Math.max(0, Math.floor(v)));
      const fx = u - c0;
      const fy = v - r0;
      const row0 = r0 * cols;
      const row1 = row0 + cols;
      const h00 = rawH[row0 + c0];
      const h10 = rawH[row0 + c0 + 1];
      const h01 = rawH[row1 + c0];
      const h11 = rawH[row1 + c0 + 1];
      if (fx >= fy) return h00 + fx * (h10 - h00) + fy * (h11 - h10);
      return h00 + fx * (h11 - h01) + fy * (h01 - h00);
    };

    const heights = this.heights;
    const bedMask = new Float32Array(vertCount);
    const isPavedNear = (e: number, n: number, pad = 1.4): boolean =>
      !!pavement && (pavement.inParking(e, n) || pavement.inPathMask(e, n, MASK_ANY_ROAD | MASK_WALKWAY, pad));

    // Keep border-clipped lakes (e.g. Columbia Lake touching the west border) draped rather than basin-carved.
    const safeMinE = m.minE + 4;
    const safeMaxE = m.maxE - 4;
    const safeMinN = m.minN + 4;
    const safeMaxN = m.maxN - 4;

    // 1. Interior lakes & ponds: compute level water elevation and carve a shallow underwater basin.
    for (const wb of water) {
      const ring = wb.footprint;
      if (ring.length < 3) continue;
      let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
      let allInsideSafe = true;
      for (const [x, y] of ring) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
        if (x < safeMinE || x > safeMaxE || y < safeMinN || y > safeMaxN) allInsideSafe = false;
      }
      if (maxX < m.minE || minX > m.maxE || maxY < m.minN || minY > m.maxN) continue;

      const holes = wb.holes ?? [];
      const inWater = (x: number, y: number) =>
        pointInRing(x, y, ring) && (holes.length === 0 || !holes.some((h) => pointInRing(x, y, h)));

      const c0 = Math.max(1, Math.floor((minX - 3.5 - minE) * invSpanE));
      const c1 = Math.min(cols - 2, Math.ceil((maxX + 3.5 - minE) * invSpanE));
      const r0 = Math.max(1, Math.floor((minY - 3.5 - minN) * invSpanN));
      const r1 = Math.min(rows - 2, Math.ceil((maxY + 3.5 - minN) * invSpanN));

      if (!allInsideSafe) {
        // Border-straddling lake (e.g. Columbia Lake): mark shoreline bed color only; surface drapes cleanly.
        for (let r = r0; r <= r1; r++) {
          const north = minN + r * stepN;
          const rowOff = r * cols;
          for (let c = c0; c <= c1; c++) {
            const east = minE + c * stepE;
            if (inWater(east, north)) {
              const idx = rowOff + c;
              if (bedMask[idx] < 0.7) bedMask[idx] = 0.7;
            }
          }
        }
        continue;
      }

      // Sample interior + perimeter heights to find natural basin water surface level.
      const samples: number[] = [];
      for (let i = 0; i < ring.length; i++) {
        samples.push(preCarveHeightAt(ring[i][0], ring[i][1]));
      }
      for (let r = r0; r <= r1; r++) {
        const north = minN + r * stepN;
        for (let c = c0; c <= c1; c++) {
          const east = minE + c * stepE;
          if (inWater(east, north)) samples.push(rawH[r * cols + c]);
        }
      }
      if (samples.length === 0) continue;
      samples.sort((a, b) => a - b);
      // 35th percentile sits naturally right inside the LiDAR lake surface (below steep grassy rim).
      const waterY = samples[Math.floor(samples.length * 0.35)] + 0.06;
      lakeHeights.set(wb.id, waterY);

      for (let r = r0; r <= r1; r++) {
        const north = minN + r * stepN;
        const rowOff = r * cols;
        for (let c = c0; c <= c1; c++) {
          const east = minE + c * stepE;
          const idx = rowOff + c;
          if (isPavedNear(east, north, 1.5)) continue;
          if (inWater(east, north)) {
            let d2 = distSqToRing(east, north, ring);
            for (const h of holes) {
              const hd2 = distSqToRing(east, north, h);
              if (hd2 < d2) d2 = hd2;
            }
            const dist = Math.sqrt(d2);
            const tDepth = smoothstep(dist / 5.0);
            const targetY = waterY - (0.14 + 0.64 * tDepth);
            if (heights[idx] > targetY) heights[idx] = targetY;
            const bm = 0.45 + 0.55 * tDepth;
            if (bm > bedMask[idx]) bedMask[idx] = bm;
          } else {
            // Gentle shoreline transition collar & sandy bank tint within 3.2 m outside the water edge.
            const d2 = distSqToRing(east, north, ring);
            if (d2 < 3.2 * 3.2) {
              const dist = Math.sqrt(d2);
              const tBank = smoothstep(dist / 3.2);
              const gentleRim = waterY + 0.35 * tBank;
              if (heights[idx] > gentleRim) {
                heights[idx] = heights[idx] * tBank + gentleRim * (1 - tBank);
              }
              const bm = (1 - dist / 3.2) * 0.38;
              if (bm > bedMask[idx]) bedMask[idx] = bm;
            }
          }
        }
      }
    }

    // 2. Open streams & creeks: carve a smooth U-shaped channel bed strictly outside roads, lots, and walkways.
    for (const ww of waterways) {
      if (ww.tunnel) continue;
      const pts = ww.points;
      if (pts.length < 2) continue;
      const halfW = ww.kind === "river" ? 4.2 : 2.1;
      const bankPad = halfW + 2.4;
      const bankPad2 = bankPad * bankPad;
      const invBank = 1 / (bankPad - halfW);

      for (let i = 0; i < pts.length - 1; i++) {
        const ax = pts[i][0], ay = pts[i][1];
        const bx = pts[i + 1][0], by = pts[i + 1][1];
        const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy;
        if (l2 < 0.04) continue;
        const invL2 = 1 / l2;
        const c0 = Math.max(1, Math.floor(((ax < bx ? ax : bx) - bankPad - minE) * invSpanE));
        const c1 = Math.min(cols - 2, Math.ceil(((ax > bx ? ax : bx) + bankPad - minE) * invSpanE));
        const r0 = Math.max(1, Math.floor(((ay < by ? ay : by) - bankPad - minN) * invSpanN));
        const r1 = Math.min(rows - 2, Math.ceil(((ay > by ? ay : by) + bankPad - minN) * invSpanN));
        for (let r = r0; r <= r1; r++) {
          const north = minN + r * stepN;
          const dyN = north - ay;
          const rowOff = r * cols;
          for (let c = c0; c <= c1; c++) {
            const east = minE + c * stepE;
            const idx = rowOff + c;
            let t = ((east - ax) * dx + dyN * dy) * invL2;
            if (t < 0) t = 0; else if (t > 1) t = 1;
            const ex = east - (ax + t * dx), ey = north - (ay + t * dy);
            const d2 = ex * ex + ey * ey;
            if (d2 >= bankPad2) continue;
            if (!this.isUnderRoadBridge(east, north) && isPavedNear(east, north, 1.4)) continue;

            const dist = Math.sqrt(d2);
            const prof = dist <= halfW ? 1.0 : 1.0 - smoothstep((dist - halfW) * invBank);
            const targetY = rawH[idx] - 0.48 * prof;
            if (heights[idx] > targetY) heights[idx] = targetY;
            const bm = prof * 0.85;
            if (bm > bedMask[idx]) bedMask[idx] = bm;
          }
        }
      }
    }

    this.waterBedMask = bedMask;
    // Refresh road-bridge endpoint elevations against the final graded banks.
    for (let i = 0; i < this.roadBridges.length; i++) {
      const br = this.roadBridges[i];
      br.y0 = this.heightAt(br.ax, br.ay) + br.yOffset;
      br.y1 = this.heightAt(br.bx, br.by) + br.yOffset;
    }
    return { lakeHeights, preCarveHeightAt };
  }

  /** True if `(east, north)` lies inside the open middle channel span underneath a `bridge: true` road. */
  isUnderRoadBridge(east: number, north: number): boolean {
    for (let i = 0; i < this.roadBridges.length; i++) {
      const br = this.roadBridges[i];
      const t = ((east - br.ax) * br.dx + (north - br.ay) * br.dy) * br.invL2;
      if (t < 0.14 || t > 0.86) continue;
      const ex = east - (br.ax + t * br.dx);
      const ey = north - (br.ay + t * br.dy);
      if (ex * ex + ey * ey <= (br.halfW + 1.5) * (br.halfW + 1.5)) return true;
    }
    return false;
  }

  /**
   * Walkable surface elevation at `(east, north)`: returns the flat elevated road-bridge deck height
   * when standing on a road bridge, otherwise bare-earth `heightAt(east, north)`.
   */
  surfaceHeightAt(east: number, north: number): number {
    let y = this.heightAt(east, north);
    for (let i = 0; i < this.roadBridges.length; i++) {
      const br = this.roadBridges[i];
      const t = ((east - br.ax) * br.dx + (north - br.ay) * br.dy) * br.invL2;
      if (t < 0 || t > 1) continue;
      const ex = east - (br.ax + t * br.dx);
      const ey = north - (br.ay + t * br.dy);
      if (ex * ex + ey * ey <= br.halfW * br.halfW) {
        const deckY = br.y0 + (br.y1 - br.y0) * t;
        if (deckY > y) y = deckY;
      }
    }
    return y;
  }

  /**
   * Build the displaced LiDAR campus terrain mesh cropped cleanly to `meta` bounds,
   * with a crisp cutaway vertical border rim (nothing rendered past the map borders).
   */
  buildGroundGroup(): THREE.Group {
    const group = new THREE.Group();
    group.name = "campus-terrain";

    const m = this.meta;
    if (this.isFlat) {
      const w = Math.max(10, m.maxE - m.minE);
      const d = Math.max(10, m.maxN - m.minN);
      const ground = new THREE.Mesh(
        new THREE.PlaneGeometry(w, d),
        new THREE.MeshStandardMaterial({ color: 0x7fa35a, roughness: 1 }),
      );
      ground.rotation.x = -Math.PI / 2;
      ground.position.set((m.minE + m.maxE) * 0.5, 0, -(m.minN + m.maxN) * 0.5);
      ground.receiveShadow = true;
      group.add(ground);
      return group;
    }

    const cols = this.cols;
    const rows = this.rows;
    const vertCount = cols * rows;

    const positions = new Float32Array(vertCount * 3);
    const normals = new Float32Array(vertCount * 3);
    const colors = new Float32Array(vertCount * 3);

    // Subtle biome shading over campus lawn color (0x7fa35a) for crisp topographic readability.
    const baseGrass = new THREE.Color(0x7fa35a);
    const valleyGrass = new THREE.Color(0x6c934e);
    const ridgeGrass = new THREE.Color(0x88ab62);
    const slopeBank = new THREE.Color(0x768555);
    const shoreSand = new THREE.Color(0x968e74);
    const deepBed = new THREE.Color(0x3a4d44);
    const br = baseGrass.r, bg = baseGrass.g, bb = baseGrass.b;
    const vr = valleyGrass.r, vg = valleyGrass.g, vb = valleyGrass.b;
    const rr = ridgeGrass.r, rg = ridgeGrass.g, rb = ridgeGrass.b;
    const sr = slopeBank.r, sg = slopeBank.g, sb = slopeBank.b;
    const shr = shoreSand.r, shg = shoreSand.g, shb = shoreSand.b;
    const dbr = deepBed.r, dbg = deepBed.g, dbb = deepBed.b;
    const bedMask = this.waterBedMask;

    const stepE = this.stepE;
    const stepN = this.stepN;
    const minE = m.minE;
    const minN = m.minN;
    const h = this.heights;

    for (let r = 0; r < rows; r++) {
      const north = minN + r * stepN;
      const z = -north;
      const rPrev = r > 0 ? r - 1 : 0;
      const rNext = r < rows - 1 ? r + 1 : rows - 1;
      const invDN = 1 / Math.max(1e-4, (rNext - rPrev) * stepN);
      const rowOff = r * cols;
      const rowPrev = rPrev * cols;
      const rowNext = rNext * cols;

      for (let c = 0; c < cols; c++) {
        const east = minE + c * stepE;
        const idx = rowOff + c;
        const y = h[idx];

        const p3 = idx * 3;
        positions[p3] = east;
        positions[p3 + 1] = y;
        positions[p3 + 2] = z;

        // Analytical heightfield normal + slope magnitude in one pass (avoids 891k-triangle computeVertexNormals!)
        const cPrev = c > 0 ? c - 1 : 0;
        const cNext = c < cols - 1 ? c + 1 : cols - 1;
        const invDE = 1 / Math.max(1e-4, (cNext - cPrev) * stepE);
        const dhde = (h[rowOff + cNext] - h[rowOff + cPrev]) * invDE;
        const dhdn = (h[rowNext + c] - h[rowPrev + c]) * invDN;
        const slopeSq = dhde * dhde + dhdn * dhdn;
        const invNLen = 1 / Math.sqrt(slopeSq + 1);
        normals[p3] = -dhde * invNLen;
        normals[p3 + 1] = invNLen;
        normals[p3 + 2] = dhdn * invNLen;

        let cr = br, cg = bg, cb = bb;
        if (y < 0) {
          const t = Math.min(1, -y * 0.125) * 0.65;
          cr += (vr - cr) * t;
          cg += (vg - cg) * t;
          cb += (vb - cb) * t;
        } else if (y > 2) {
          const t = Math.min(1, (y - 2) / 14.0) * 0.45;
          cr += (rr - cr) * t;
          cg += (rg - cg) * t;
          cb += (rb - cb) * t;
        }
        if (slopeSq > 0.0196) {
          const t = Math.min(1, (Math.sqrt(slopeSq) - 0.14) / 0.35) * 0.55;
          cr += (sr - cr) * t;
          cg += (sg - cg) * t;
          cb += (sb - cb) * t;
        }
        if (bedMask && bedMask[idx] > 0.01) {
          const bm = bedMask[idx];
          if (bm < 0.45) {
            const t = bm / 0.45;
            cr += (shr - cr) * t * 0.75;
            cg += (shg - cg) * t * 0.75;
            cb += (shb - cb) * t * 0.75;
          } else {
            const t = Math.min(1, (bm - 0.45) / 0.55);
            cr = shr + (dbr - shr) * t;
            cg = shg + (dbg - shg) * t;
            cb = shb + (dbb - shb) * t;
          }
        }

        colors[p3] = cr;
        colors[p3 + 1] = cg;
        colors[p3 + 2] = cb;
      }
    }

    const triCount = (cols - 1) * (rows - 1) * 2;
    const indices = new Uint32Array(triCount * 3);
    let ptr = 0;
    for (let r = 0; r < rows - 1; r++) {
      const row0 = r * cols;
      const row1 = row0 + cols;
      for (let c = 0; c < cols - 1; c++) {
        const sw = row0 + c;
        const se = sw + 1;
        const nw = row1 + c;
        const ne = nw + 1;
        // SW -> SE -> NE and SW -> NE -> NW (matches heightAt() diagonal split & faces +Y)
        indices[ptr++] = sw;
        indices[ptr++] = se;
        indices[ptr++] = ne;
        indices[ptr++] = sw;
        indices[ptr++] = ne;
        indices[ptr++] = nw;
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    geo.setAttribute("normal", new THREE.BufferAttribute(normals, 3));
    geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    geo.setIndex(new THREE.BufferAttribute(indices, 1));

    const mat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 1,
    });
    const campusMesh = new THREE.Mesh(geo, mat);
    campusMesh.name = "terrain-campus";
    campusMesh.receiveShadow = true;
    group.add(campusMesh);

    // Crisp cutaway border rim dropping below the 4 map edges (replaces the old ±3000 m horizon skirt).
    const botY = m.minY - 10;
    const rimPos: number[] = [];
    const pushRimQuad = (
      x0: number, y0: number, z0: number,
      x1: number, y1: number, z1: number,
    ) => {
      rimPos.push(
        x0, botY, z0,
        x1, botY, z1,
        x1, y1, z1,
        x0, botY, z0,
        x1, y1, z1,
        x0, y0, z0,
      );
    };
    // South edge (r = 0, facing +Z)
    for (let c = 0; c < cols - 1; c++) {
      const e0 = minE + c * stepE, e1 = e0 + stepE;
      pushRimQuad(e0, h[c], -minN, e1, h[c + 1], -minN);
    }
    // North edge (r = rows - 1, facing -Z)
    const topRow = (rows - 1) * cols;
    const maxZ = -(minN + (rows - 1) * stepN);
    for (let c = 0; c < cols - 1; c++) {
      const e0 = minE + c * stepE, e1 = e0 + stepE;
      pushRimQuad(e1, h[topRow + c + 1], maxZ, e0, h[topRow + c], maxZ);
    }
    // West edge (c = 0, facing -X)
    for (let r = 0; r < rows - 1; r++) {
      const z0 = -(minN + r * stepN), z1 = -(minN + (r + 1) * stepN);
      pushRimQuad(minE, h[(r + 1) * cols], z1, minE, h[r * cols], z0);
    }
    // East edge (c = cols - 1, facing +X)
    const maxE = minE + (cols - 1) * stepE;
    for (let r = 0; r < rows - 1; r++) {
      const z0 = -(minN + r * stepN), z1 = -(minN + (r + 1) * stepN);
      pushRimQuad(maxE, h[r * cols + cols - 1], z0, maxE, h[(r + 1) * cols + cols - 1], z1);
    }

    const rimGeo = new THREE.BufferGeometry();
    rimGeo.setAttribute("position", new THREE.Float32BufferAttribute(rimPos, 3));
    rimGeo.computeVertexNormals();
    const rimMesh = new THREE.Mesh(
      rimGeo,
      new THREE.MeshStandardMaterial({ color: 0x5f6b56, roughness: 1 }),
    );
    rimMesh.name = "terrain-border-rim";
    group.add(rimMesh);

    return group;
  }

  /**
   * Sample terrain elevation statistics around a polygon footprint (subdividing edges every 3 m
   * and checking interior points so large buildings never underestimate uphill terrain).
   */
  footprintStats(ring: Vec2[], _nearEntrances?: Vec2[]): FootprintTerrainStats {
    if (this.isFlat || ring.length === 0) {
      return { minY: 0, maxY: 0, medianY: 0, datumY: 0 };
    }

    const samples: number[] = [];
    let cx = 0;
    let cy = 0;
    let minX = Infinity, minN = Infinity, maxX = -Infinity, maxN = -Infinity;

    for (let i = 0; i < ring.length; i++) {
      const [x1, y1] = ring[i];
      const [x2, y2] = ring[(i + 1) % ring.length];
      cx += x1;
      cy += y1;
      if (x1 < minX) minX = x1;
      if (x1 > maxX) maxX = x1;
      if (y1 < minN) minN = y1;
      if (y1 > maxN) maxN = y1;

      const len = Math.hypot(x2 - x1, y2 - y1);
      const steps = Math.max(1, Math.ceil(len / 3.0));
      for (let k = 0; k < steps; k++) {
        const t = k / steps;
        samples.push(this.heightAt(x1 + (x2 - x1) * t, y1 + (y2 - y1) * t));
      }
    }

    cx /= ring.length;
    cy /= ring.length;
    samples.push(this.heightAt(cx, cy));

    // Also sample a coarse interior grid for large footprints so interior mounds never poke through floors.
    const spanX = maxX - minX, spanN = maxN - minN;
    if (spanX > 10 || spanN > 10) {
      const step = 6.0;
      for (let x = minX + step * 0.5; x < maxX; x += step) {
        for (let y = minN + step * 0.5; y < maxN; y += step) {
          if (pointInRing(x, y, ring)) {
            samples.push(this.heightAt(x, y));
          }
        }
      }
    }

    samples.sort((a, b) => a - b);
    const minY = samples[0];
    const maxY = samples[samples.length - 1];
    const mid = samples.length >> 1;
    const medianY = samples.length % 2 === 1 ? samples[mid] : (samples[mid - 1] + samples[mid]) * 0.5;

    // Anchor datum slightly above the highest terrain point touching the building so grass never
    // rises over ground-floor walls or windows; downhill sides extend cleanly with foundation skirts.
    const datumY = maxY + 0.04;

    return { minY, maxY, medianY, datumY };
  }

  /**
   * Compute one consistent vertical datum for a building (shared by `world.ts`, `uwp.ts`, and
   * `collision.ts` so rendered walls, foundations, and skybridge clearances match exactly).
   */
  buildingStats(building: Building, _entrances?: Entrance[]): FootprintTerrainStats {
    if (this.isFlat || building.footprint.length === 0) {
      return { minY: 0, maxY: 0, medianY: 0, datumY: 0 };
    }

    const cached = this.buildingStatsCache.get(building);
    if (cached) return cached;

    // Standalone elevated skybridges (no ground-touching base): anchor to max terrain underneath
    // so walk-under clearance remains safe even across sloped paths/creek banks.
    const isStandaloneElevated =
      (building.minHeight ?? 0) > 0.5 &&
      (!building.parts || building.parts.every((p) => (p.minHeight ?? 0) > 0.5));
    if (isStandaloneElevated) {
      const stats = this.footprintStats(building.footprint);
      const res = { ...stats, datumY: stats.maxY };
      this.buildingStatsCache.set(building, res);
      return res;
    }

    let stats = this.footprintStats(building.footprint);
    if (building.parts && building.parts.length > 0) {
      let minY = stats.minY;
      let maxY = stats.maxY;
      for (const p of building.parts) {
        if ((p.minHeight ?? 0) > 0.5) continue;
        const ps = this.footprintStats(p.footprint);
        if (ps.minY < minY) minY = ps.minY;
        if (ps.maxY > maxY) maxY = ps.maxY;
      }
      stats = { minY, maxY, medianY: stats.medianY, datumY: maxY + 0.04 };
    }

    this.buildingStatsCache.set(building, stats);
    return stats;
  }
}
