import { a05Entries } from "./a05Access";
import type { GradeZone } from "./a05Grade";
import { A05_LOT_LEVELS, A05_SLOPED_LOTS, a05LotLevel, a05PadLevel, LESTER_LOTS, type SiteSteps, site, toSite } from "./a05Site";
import { campusDoors } from "./a03Access";
import { enToTpr, platformBays, tprToEN, TPR_UN, TPR_UX } from "./transitPlaza";
import { e7Court, type E5Stair, type IslandAccess } from "./a02Access";
import { LESTER_RAMP, residences } from "./a01Access";
import * as THREE from "three";
import type { Building, Entrance, ParkingLot, Path, Railway, TerrainMeta, Vec2, WaterBody, Waterway } from "@wc/shared";
import type { MapBounds } from "./bounds";
import {
  isAnyRoad, isPavedWalk, pathHalfWidth, MASK_ASPHALT_WALK, MASK_ANY_ROAD, MASK_CONCRETE_WALK, MASK_WALKWAY,
  PATH_KIND_BIT, type PavementIndex,
} from "./pavement";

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
// A narrow verge may separate two independently graded surfaces. Subdivide
// only conflicting cells so a parking pad cannot dictate the opposite curb.
const VERGE_DIVISIONS = 5;

/** Biweight kernel radius (m) for local linear plane fits on A01 parking lots (mirrors A01 road smoothing). */
const A01_LOT_FIT_RADIUS = 24.0;

/** Maximum fitted grade on A01 parking lots (mirrors A01 road grade cap). */
const A01_LOT_MAX_SLOPE = 0.08;

/** A01 grading digs into the LiDAR surface instead of building it up, but never deeper than this (m). */
const A01_MAX_CUT = 0.6;

/** Area A01 (UWP) road-bounded polygon in local metres `(east, north)`. */
export const A01_POLY: Vec2[] = [
  [410, 45],
  [730, 275],
  [915, 45],
  [655, -165],
];

/** A01 grown by ~8 m: neighbours' building collars must not dig into the A01 boundary streets either. */
export const A01_GUARD: Vec2[] = [
  [398, 45],
  [730, 288],
  [927, 45],
  [655, -177],
];

// University Shops Plaza, Engineering and the rail corridor. Survey outline
// in east/north metres, clockwise from the Transit Plaza Road crossing.
export const A02_POLY: Vec2[] = [
  [116.3311, 344.5190], [370.6189, 488.4415], [536.9128, 184.9366],
  [403.4303, 46.9799], [257.2707, 167.0395], [175.2424, 258.7621],
];

// East Campus between the rail line, Columbia, Phillip and Transit Plaza.
export const A03_POLY: Vec2[] = [
  [5.22, 596.5697], [228.1879, 707.6808], [370.6189, 488.4415], [116.3311, 344.5190],
];

// Phillip–Lester South: Phillip St, WCRI, Lester St, and University Ave W.
export const A05_POLY: Vec2[] = [
  [370.6189, 488.4415],
  [422.0731, 470.5444],
  [460.1044, 470.5444],
  [510.0671, 504.8471],
  [595.0783, 504.1014],
  [724.8322, 267.7107],
  [536.9128, 184.9366],
];

// Next to a wall the average of both sides would shade the level pad as a
// slope. Designed ground takes the gentler side there instead.
function centralSlope(before: number, h: number, after: number, step: number, crisp: boolean): number {
  if (!crisp) return (after - before) / (2 * step);
  const a = (h - before) / step, b = (after - h) / step;
  return a * b <= 0 ? 0 : Math.abs(a) < Math.abs(b) ? a : b;
}

function inA05Grade(e: number, n: number): boolean {
  return pointInRing(e, n, A05_POLY) || distSqToRing(e, n, A05_POLY) <= 12 * 12;
}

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
  readonly refinedCells = new Map<number, Terrain>();
  private waterBedMask: Float32Array | null = null;
  private parkingLockedMask: Uint8Array | null = null;
  private a05BuildingLock: Uint8Array | null = null;
  /** Nodes with a designed grade, where shading stays crisp beside walls. */
  private designed: Uint8Array | null = null;
  private lidarHeights: Float32Array | null = null;
  private a01LotMask: Uint8Array | null = null;
  private lotSurfaces = new Map<string, Terrain>();
  e5Stair?: E5Stair;
  a05Steps?: SiteSteps;
  island?: IslandAccess;
  private tracks: Railway[] = [];
  get railways(): Railway[] { return this.tracks; }
  railHeightAt = (e: number, n: number) => this.heightAt(e, n);
  private roadBridges: RoadBridgeSpan[] = [];
  private walks?: {
    surface: Terrain;
    pavement: PavementIndex;
    lifts: Record<Path["kind"] | "asphalt", number>;
  };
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
    if (h === this.heights && this.refinedCells.size) {
      const patch = this.refinedCells.get(r0 * this.cols + c0);
      if (patch) return patch.heightAt(east, north);
    }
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
    const h = this.heightAt(east, north), crisp = this.isDesigned(east, north);
    const dhde = centralSlope(this.heightAt(east - eps, north), h, this.heightAt(east + eps, north), eps, crisp);
    const dhdn = centralSlope(this.heightAt(east, north - eps), h, this.heightAt(east, north + eps), eps, crisp);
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
    this.tracks = railways;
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

    for (const p of paths) {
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

    // Collect active road cells once. Rail grades are fitted after the streets.
    let activeCount = 0;
    for (let r = 1; r < rows - 1; r++) {
      const row = r * cols;
      for (let c = 1; c < cols - 1; c++) {
        const idx = row + c;
        if (roadMask[idx] > 0) activeCount++;
      }
    }
    const activeRoadIdx = new Int32Array(activeCount);
    let ai = 0;
    for (let r = 1; r < rows - 1; r++) {
      const row = r * cols;
      for (let c = 1; c < cols - 1; c++) {
        const idx = row + c;
        if (roadMask[idx] > 0) activeRoadIdx[ai++] = idx;
      }
    }

    const heights = this.heights;
    const tmp = new Float32Array(vertCount);
    const inv6 = 1 / 6;
    for (let pass = 0; pass < 3; pass++) {
      for (let k = 0; k < activeCount; k++) {
        const idx = activeRoadIdx[k];
        const h0 = heights[idx];
        const w = roadMask[idx];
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
    // Two WCRI drives follow the same method on their way up from Phillip.
    const sloped = lots.map((lot, i) => lotInA01[i] || A05_SLOPED_LOTS.has(lot.id));
    const ownLevel = (id: string) => id in A05_LOT_LEVELS || A05_SLOPED_LOTS.has(id);

    // Keep w39606000 (158 University Ave W / Popeye's rear lot) in its own flat terrace near
    // Phillip St & University Ave W (~5.95 m) instead of pulling it down to w194640137's far-west low end (5.10 m).
    // This eliminates the 1.2 m slope across Popeye's, Vision Centre, and Tandoori Zaika while keeping
    // the 16 m connecting driveway to w194640137 at a gentle ~5% grade!
    const popeyeLotIdx = lots.findIndex(lot => lot.id === "w39606000");

    const clusterGap = 8.0;
    const clusterGap2 = clusterGap * clusterGap;
    for (let i = 0; i < nLots; i++) {
      const bi = lotBoxes[i];
      if (lots[i].footprint.length < 3) continue;
      for (let j = i + 1; j < nLots; j++) {
        if (i === popeyeLotIdx || j === popeyeLotIdx) continue;
        if (ownLevel(lots[i].id) || ownLevel(lots[j].id)) continue;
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
      const clusterInA01 = idxs.every((li) => sloped[li]);
      if (clusterInA01) {
        // A01 (UWP): Street View (2018-10 / 2020-10 / 2023-08) shows these lots following the natural ground
        // with no retaining walls or pits, so they drape on a smoothed copy of the LiDAR, set slightly into it.
        for (const li of idxs) a01DrapeLots.add(li);
        c0 = medFootY;
      } else if (lots[idxs[0]].id in A05_LOT_LEVELS) {
        c0 = A05_LOT_LEVELS[lots[idxs[0]].id];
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

    // The west pedestrian link has less than a metre of verge between
    // the EC2 lot and the cycleway. Carry the boarding grade into that
    // cluster instead of putting the entire rise in the last paving cell.
    const north = lotHeights.get("r2089802"), south = lotHeights.get("w175811073");
    const westLot = lots.findIndex(lot => lot.id === "w1020484621");
    if (westLot >= 0 && north !== undefined && south !== undefined) {
      const root = find(westLot), level = (north + south) / 2;
      clusterC0.set(root, level);
      for (const i of clusters.get(root)!) lotHeights.set(lots[i].id, level);
    }
    // Seat Popeye's rear lot (w39606000) smoothly near Phillip St / University Ave W grade
    // (capped within 0.90 m of w194640137 so the connecting service drive stays a gentle ~5% ramp).
    if (popeyeLotIdx >= 0) {
      const plazaH = lotHeights.get("w194640137");
      const phillipH = this.heightAt(522.1, 210.84);
      const univH = this.heightAt(514.3, 170.7);
      const target = Math.min(Math.max(phillipH, univH) - 0.12, (plazaH ?? phillipH) + 0.90);
      const root = find(popeyeLotIdx);
      clusterC0.set(root, target);
      for (const i of clusters.get(root)!) lotHeights.set(lots[i].id, target);
    }

    const lockedVal = new Float64Array(vertCount);
    const lockedCount = new Uint16Array(vertCount);
    const a01LockedMin = new Float64Array(vertCount).fill(Infinity);
    const featherSum = new Float64Array(vertCount);
    const featherWeight = new Float64Array(vertCount);
    const maxFeather = new Float32Array(vertCount);
    this.lotSurfaces = new Map();
    const featherM = 10.0;
    const featherM2 = featherM * featherM;
    const cellDiag = Math.hypot(stepE, stepN);
    const invFeatherBand = 1 / Math.max(1.0, featherM - cellDiag * 0.5);
    {
      // Every vertex locked by a lot needs a smoothed value. A diagonally crossing
      // lot can lock the opposite corner of a cell well beyond one grid spacing.
      const margin = 1.05 * cellDiag + 0.55;
      const mask = new Uint8Array(vertCount);
      for (const li of a01DrapeLots) {
        const ring = lots[li].footprint;
        const { minX, maxX, minY, maxY } = lotBoxes[li];
        const c0m = Math.max(0, Math.floor((minX - margin - minE) * invSpanE)), c1m = Math.min(cols - 1, Math.ceil((maxX + margin - minE) * invSpanE));
        const r0m = Math.max(0, Math.floor((minY - margin - minN) * invSpanN)), r1m = Math.min(rows - 1, Math.ceil((maxY + margin - minN) * invSpanN));
        for (let r = r0m; r <= r1m; r++) for (let c = c0m; c <= c1m; c++) {
          const e = minE + c * stepE, n = minN + r * stepN;
          if (pointInRing(e, n, ring) || distSqToRing(e, n, ring) <= margin * margin) mask[r * cols + c] = 1;
        }
      }
      this.a01LotMask = mask;
      if (a01DrapeLots.size > 0) this.fitA01LotSurfaces(lots, lotBoxes, a01DrapeLots, featherM);
    }

    for (let li = 0; li < nLots; li++) {
      const lot = lots[li];
      const ring = lot.footprint;
      if (ring.length < 3) continue;
      const c0 = clusterC0.get(find(li))!;
      const drape = a01DrapeLots.has(li);
      const lotSurf = drape ? this.lotSurfaces.get(lot.id) ?? null : null;
      const padAtEN = (e: number, n: number) => (lotSurf ? lotSurf.heightAt(e, n) : c0);
      const { minX, maxX, minY, maxY } = lotBoxes[li];

      // Lock all 4 vertices of every terrain grid quad intersecting the lot (+ 0.5 m curb buffer)
      const pad = 0.55;
      const qc0 = Math.max(0, Math.floor((minX - pad - minE) * invSpanE));
      const qc1 = Math.min(cols - 2, Math.floor((maxX + pad - minE) * invSpanE));
      const qr0 = Math.max(0, Math.floor((minY - pad - minN) * invSpanN));
      const qr1 = Math.min(rows - 2, Math.floor((maxY + pad - minN) * invSpanN));
      const quadReach2 = (cellDiag * 0.55 + pad) ** 2;

      const lockVert = (c: number, r: number) => {
        const idx = r * cols + c;
        const val = padAtEN(minE + c * stepE, minN + r * stepN);
        if (drape) {
          // When two separate A01 lots at different heights share an outer supporting
          // grid vertex, keep the lower ground height so grass never pokes through either lot.
          if (val < a01LockedMin[idx]) a01LockedMin[idx] = val;
        } else {
          lockedVal[idx] += val;
          lockedCount[idx]++;
        }
      };

      for (let r = qr0; r <= qr1; r++) {
        const n0 = minN + r * stepN;
        const nMid = n0 + stepN * 0.5;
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
          lockVert(c, r);
          lockVert(c + 1, r);
          lockVert(c, r + 1);
          lockVert(c + 1, r + 1);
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
          featherSum[idx] += padAtEN(east, north) * w;
          featherWeight[idx] += w;
          if (w > maxFeather[idx]) maxFeather[idx] = w;
        }
      }
    }

    const lockedMask = new Uint8Array(vertCount);
    for (let idx = 0; idx < vertCount; idx++) {
      if (lockedCount[idx] > 0) {
        // Exact flat pad lock: 0.000 m slope across every horizontal parking lot and connected lot cluster!
        heights[idx] = lockedVal[idx] / lockedCount[idx];
        lockedMask[idx] = 1;
        // A flat lot keeps its level where a sloped neighbour shares the edge.
        this.a01LotMask[idx] = 0;
      } else if (a01LockedMin[idx] < Infinity) {
        heights[idx] = a01LockedMin[idx];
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
          if (lockedMask[idx]) continue;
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
            if (!lockedMask[idx] && maxFeather[idx] > 0) {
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
    if (pavement) this.smoothRoads(paths, pavement);

    this.buildingStatsCache = new WeakMap();
    return lotHeights;
  }

  /** Shared by the lot mesh, paint, curbs, parked vehicles and walking height. */
  get parkingLift(): number {
    return 0.055 + (this.isFlat ? 0 : 0.11);
  }

  /** Smoothed lot surface for A01 parking lots (aligned to the terrain grid; falls back to `this`). */
  parkingSurface(lotId: string): Terrain {
    return this.lotSurfaces.get(lotId) ?? this;
  }

  /** Bilinear-ish sample of the untouched LiDAR surface (falls back to the current heights). */
  private lidarAt(east: number, north: number): number {
    return this.sampleHeights(this.lidarHeights ?? this.heights, east, north);
  }

  /**
   * Build a smooth 2D local-linear plane surface for each touching component of A01 parking lots,
   * mirroring `fitPavementGrade` for roads and sidewalks: preserves natural campus hills while removing
   * LiDAR micro-bumps and isolating each lot from steep adjacent banks or neighbouring lower lots.
   */
  private fitA01LotSurfaces(
    lots: ParkingLot[],
    lotBoxes: { minX: number; maxX: number; minY: number; maxY: number }[],
    a01DrapeLots: Set<number>,
    padM: number,
  ): void {
    const idxs = [...a01DrapeLots];
    const m = idxs.length;
    const compParent = Array.from({ length: m }, (_, i) => i);
    const findComp = (i: number): number => (compParent[i] === i ? i : (compParent[i] = findComp(compParent[i])));
    const touchGap = 1.5;
    const touchGap2 = touchGap * touchGap;
    for (let i = 0; i < m; i++) {
      const li = idxs[i], bi = lotBoxes[li], ri = lots[li].footprint;
      for (let j = i + 1; j < m; j++) {
        const lj = idxs[j], bj = lotBoxes[lj], rj = lots[lj].footprint;
        if (bi.maxX + touchGap < bj.minX || bj.maxX + touchGap < bi.minX) continue;
        if (bi.maxY + touchGap < bj.minY || bj.maxY + touchGap < bi.minY) continue;
        let touches = false;
        for (let k = 0; k < ri.length && !touches; k++) {
          if (pointInRing(ri[k][0], ri[k][1], rj) || distSqToRing(ri[k][0], ri[k][1], rj) <= touchGap2) touches = true;
        }
        for (let k = 0; k < rj.length && !touches; k++) {
          if (pointInRing(rj[k][0], rj[k][1], ri) || distSqToRing(rj[k][0], rj[k][1], ri) <= touchGap2) touches = true;
        }
        if (touches) {
          const ra = findComp(i), rb = findComp(j);
          if (ra !== rb) compParent[ra] = rb;
        }
      }
    }

    const components = new Map<number, number[]>();
    for (let i = 0; i < m; i++) {
      const root = findComp(i);
      let arr = components.get(root);
      if (!arr) { arr = []; components.set(root, arr); }
      arr.push(idxs[i]);
    }

    const { cols, rows, stepE, stepN, invSpanE, invSpanN } = this;
    const { minE, minN } = this.meta;

    for (const comp of components.values()) {
      let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
      for (const li of comp) {
        const b = lotBoxes[li];
        if (b.minX < minX) minX = b.minX;
        if (b.maxX > maxX) maxX = b.maxX;
        if (b.minY < minY) minY = b.minY;
        if (b.maxY > maxY) maxY = b.maxY;
      }

      // Sample untouched LiDAR strictly inside the component footprints (never adjacent banks).
      const sampleE: number[] = [];
      const sampleN: number[] = [];
      const sampleY: number[] = [];
      const insideComp = (e: number, n: number): boolean => {
        for (let k = 0; k < comp.length; k++) {
          const lot = lots[comp[k]];
          const b = lotBoxes[comp[k]];
          if (e < b.minX || e > b.maxX || n < b.minY || n > b.maxY) continue;
          if (pointInRing(e, n, lot.footprint) && !(lot.holes?.some((h) => pointInRing(e, n, h)))) return true;
        }
        return false;
      };
      for (let e = Math.floor(minX); e <= Math.ceil(maxX); e += 2) {
        for (let n = Math.floor(minY); n <= Math.ceil(maxY); n += 2) {
          if (!insideComp(e, n)) continue;
          sampleE.push(e);
          sampleN.push(n);
          sampleY.push(this.lidarAt(e, n));
        }
      }
      if (sampleE.length < 6) {
        for (const li of comp) {
          for (const [e, n] of lots[li].footprint) {
            sampleE.push(e);
            sampleN.push(n);
            sampleY.push(this.lidarAt(e, n));
          }
        }
      }
      const nSamples = sampleE.length;
      if (nSamples === 0) continue;

      const c0 = Math.max(0, Math.floor((minX - padM - minE) * invSpanE));
      const c1 = Math.min(cols - 1, Math.ceil((maxX + padM - minE) * invSpanE));
      const r0 = Math.max(0, Math.floor((minY - padM - minN) * invSpanN));
      const r1 = Math.min(rows - 1, Math.ceil((maxY + padM - minN) * invSpanN));
      const subCols = Math.max(2, c1 - c0 + 1);
      const subRows = Math.max(2, r1 - r0 + 1);
      const subHeights = new Float32Array(subCols * subRows);

      for (let sr = 0; sr < subRows; sr++) {
        const north = minN + (r0 + sr) * stepN;
        const rowOff = sr * subCols;
        for (let sc = 0; sc < subCols; sc++) {
          const east = minE + (c0 + sc) * stepE;
          const surveyed = A05_SLOPED_LOTS.has(lots[comp[0]].id) ? a05LotLevel(east, north) : undefined;
          if (surveyed !== undefined) {
            subHeights[rowOff + sc] = surveyed;
            continue;
          }
          let radius = A01_LOT_FIT_RADIUS;
          let wSum = 0, sx = 0, sy = 0, sxx = 0, sxy = 0, syy = 0, sz = 0, sxz = 0, syz = 0, count = 0;
          for (let attempt = 0; attempt < 4; attempt++) {
            wSum = sx = sy = sxx = sxy = syy = sz = sxz = syz = count = 0;
            const invR2 = 1 / (radius * radius);
            for (let k = 0; k < nSamples; k++) {
              const dx = sampleE[k] - east;
              const dy = sampleN[k] - north;
              const u = (dx * dx + dy * dy) * invR2;
              if (u >= 1) continue;
              const w = (1 - u) * (1 - u);
              const z = sampleY[k];
              count++;
              wSum += w;
              sx += w * dx; sy += w * dy;
              sxx += w * dx * dx; sxy += w * dx * dy; syy += w * dy * dy;
              sz += w * z; sxz += w * dx * z; syz += w * dy * z;
            }
            if (count >= 6) break;
            radius *= 1.8;
          }
          if (wSum < 1e-9) {
            subHeights[rowOff + sc] = this.lidarAt(east, north);
            continue;
          }
          const mx = sx / wSum, my = sy / wSum, mz = sz / wSum;
          const cxx = sxx - wSum * mx * mx;
          const cxy = sxy - wSum * mx * my;
          const cyy = syy - wSum * my * my;
          const cxz = sxz - wSum * mx * mz;
          const cyz = syz - wSum * my * mz;
          const reg = 1e-2 * wSum;
          const a00 = cxx + reg, a01 = cxy, a11 = cyy + reg;
          const det = a00 * a11 - a01 * a01;
          let gx = 0, gy = 0;
          if (det > 1e-9) {
            gx = (a11 * cxz - a01 * cyz) / det;
            gy = (-a01 * cxz + a00 * cyz) / det;
          }
          const gMag = Math.hypot(gx, gy);
          if (gMag > A01_LOT_MAX_SLOPE) {
            const scale = A01_LOT_MAX_SLOPE / gMag;
            gx *= scale;
            gy *= scale;
          }
          subHeights[rowOff + sc] = mz - gx * mx - gy * my;
        }
      }

      const subMeta: TerrainMeta = {
        ...this.meta,
        cols: subCols,
        rows: subRows,
        minE: minE + c0 * stepE,
        maxE: minE + (c0 + subCols - 1) * stepE,
        minN: minN + r0 * stepN,
        maxN: minN + (r0 + subRows - 1) * stepN,
      };
      const surf = new Terrain(subMeta, subCols, subRows, subHeights);
      for (const li of comp) this.lotSurfaces.set(lots[li].id, surf);
    }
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
    const a05Lock = new Uint8Array(vertCount);
    const carveTarget = new Float64Array(vertCount);
    const carveWeight = new Float64Array(vertCount);
    const maxCarve = new Float32Array(vertCount);

    // Pre-compute unified flat terrace elevations for attached A05 + border retail strips
    // so attached units share ONE dead-flat floor datum with zero slant across their facades.
    const stripGroups: string[][] = [
      ["w39606003", "w39606004", "w39606007"], // 158 University Ave W (Tandoori, Vision, Popeye's)
      ["w147349533", "w1286020912", "w1286020911"], // University Arcade (Machi machi, UniClaw, bb.q Village)
      [
        "w553610430", "w553610431", "w553610432", "w553610433", "w553610434", "w553610435",
        "w800167150", "w555850418", "w555850419", "w555850420", "w555850421", "w555850422", "w555850423",
        "w553610427", "w553610428", "w553610429", "w555850424",
      ], // Campus Court (all 17 units aligned with flat lot w267330463)
    ];
    const stripPadY = new Map<string, number>();
    const bldgById = new Map(buildings.map((b) => [b.id, b]));
    for (let gi = 0; gi < stripGroups.length; gi++) {
      const ids = stripGroups[gi];
      const ys: number[] = [];
      for (const id of ids) {
        const b = bldgById.get(id);
        if (!b) continue;
        for (const [x, y] of b.footprint) ys.push(this.heightAt(x, y));
      }
      if (ys.length === 0) continue;
      ys.sort((a, c) => a - c);
      let level = ys[Math.floor(ys.length * 0.5)];
      // 158 University Ave W: match w39606000 flat rear parking lot right behind Popeye's/Vision/Tandoori!
      if (gi === 0) level = this.heightAt(502.0, 196.0);
      // Campus Court: match w267330463 flat central parking lot!
      if (gi === 2) level = this.heightAt(582.0, 258.0);
      for (const id of ids) stripPadY.set(id, level);
    }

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
      let sxA = 0, syA = 0;
      for (const [x, y] of ring) { sxA += x; syA += y; }
      const cE = sxA / ring.length, cN = syA / ring.length;
      const isPhillipBorderShop =
        b.id === "w39606008" || b.id === "w520926519" || b.id === "w39606010" ||
        b.id === "w39606003" || b.id === "w39606004" || b.id === "w39606007";
      const inA05Bldg = isPhillipBorderShop || pointInRing(cE, cN, A05_POLY);
      // Preserve multi-level / split-level hillside buildings outside A05, but ALWAYS grade A05 & border buildings
      if (!inA05Bldg && spreadPerim > 2.2) continue;
      // A01 lots are tilted planes, so a lot sample is not a level datum; keep A01 buildings on their own ground.
      const inA01 = pointInRing(cE, cN, A01_POLY);
      const touchesA01 = inA01 || ring.some(([x, y]) => pointInRing(x, y, A01_POLY));
      const bordersFlatLot = !touchesA01 && lotYs.length >= 3;
      let padY: number;
      if (stripPadY.has(b.id)) {
        padY = stripPadY.get(b.id)!;
      } else if (b.id === "w39606008") {
        // Rooster's Fried Chicken: flat south terrace matching Popeye's / University Ave W grade (~5.68 m)
        const popeyeY = stripPadY.get("w39606007") ?? this.heightAt(502.0, 196.0);
        const frontMid = this.heightAt(483.4, 154.6);
        padY = Math.min(frontMid, popeyeY + 0.05);
      } else if (bordersFlatLot) {
        // Align flush with adjacent flat parking lot so walkways & storefronts never clip into a hillside mound!
        lotYs.sort((a, c) => a - c);
        padY = lotYs[Math.floor(lotYs.length * 0.5)];
      } else {
        // For A05 buildings without a flat lot (e.g. Lester houses, WCRI), grade to clean median so every building sits dead flat!
        padY = medPerim;
      }

      const levelAt = (e: number, n: number) => a05PadLevel(b.id, e, n) ?? padY;
      const bCollarM = b.id === "w39606008" ? 5.6 : isPhillipBorderShop ? 4.2 : inA05Bldg ? 3.2 : collarM;
      const bCollarM2 = bCollarM * bCollarM;
      const bFeatherM = b.id === "w39606008" ? 10.5 : inA05Bldg ? 9.0 : featherM;
      const bFeatherM2 = bFeatherM * bFeatherM;
      const bInvFeather = 1 / (bFeatherM - bCollarM);
      const lockCollarM2 = (b.id === "w39606008" ? 4.8 : isPhillipBorderShop ? 3.6 : 2.6) ** 2;

      const c0 = Math.max(1, Math.floor((minX - bFeatherM - minE) * invSpanE));
      const c1 = Math.min(cols - 2, Math.ceil((maxX + bFeatherM - minE) * invSpanE));
      const r0 = Math.max(1, Math.floor((minY - bFeatherM - minN) * invSpanN));
      const r1 = Math.min(rows - 2, Math.ceil((maxY + bFeatherM - minN) * invSpanN));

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
            carveTarget[idx] += levelAt(east, north) * 10.0;
            carveWeight[idx] += 10.0;
            maxCarve[idx] = 1.0;
            if (inA05Bldg && !pointInRing(east, north, A01_GUARD)) a05Lock[idx] = 1;
          } else if ((bordersFlatLot || inA05Bldg) && !pointInRing(east, north, A01_GUARD)) {
            // Grade exterior walkway/lawn collar for buildings bordering flat lots and ALL A05 + Phillip/University border buildings.
            const d2 = distSqToRing(east, north, ring);
            if (d2 >= bFeatherM2) continue;
            if (pavement && pavement.inPathMask(east, north, MASK_ANY_ROAD, 0.5)) continue;
            if (d2 <= bCollarM2) {
              carveTarget[idx] += levelAt(east, north) * 6.0;
              carveWeight[idx] += 6.0;
              maxCarve[idx] = 1.0;
              if (inA05Bldg && d2 <= lockCollarM2 && !(pavement && pavement.inPathMask(east, north, MASK_ANY_ROAD | MASK_WALKWAY, 1.8))) {
                a05Lock[idx] = 1;
              }
            } else {
              const w = 1 - smoothstep((Math.sqrt(d2) - bCollarM) * bInvFeather);
              if (w > 0) {
                carveTarget[idx] += levelAt(east, north) * w;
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
    this.a05BuildingLock = a05Lock;
    if (buildings.some(b => b.id === "w421343149")) this.gradeLesterRamp();
    this.buildingStatsCache = new WeakMap();
  }

  /** Share large height jumps across the approach to a fixed lot or building pad.
   * Only relax neighbouring grid points supporting pavement. The road and its
   * outer curb use these same points. Lot anchors and bridge spans stay fixed.
   */
  softenPavementTransitions(pavement: PavementIndex, paths: Path[]): void {
    if (this.isFlat) return;
    const { cols, rows, heights, stepE, stepN } = this;
    const pad = Math.hypot(stepE, stepN) + 0.3;
    const support = new Uint8Array(heights.length);
    const active: number[] = [];
    const mask = MASK_ANY_ROAD | MASK_WALKWAY;
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const e = this.meta.minE + c * stepE, n = this.meta.minN + r * stepN;
      // Outside the map, heightAt continues the last row/column along the road.
      const edge = c === 0 || r === 0 || c === cols - 1 || r === rows - 1;
      if ((!edge && !pavement.inPathMask(e, n, mask, pad)) || this.isUnderRoadBridge(e, n)) continue;
      const idx = r * cols + c;
      support[idx] = 1;
      active.push(idx);
    }
    const fixed = this.parkingLockedMask;
    const bLock = this.a05BuildingLock;
    const isFixed = (i: number) => !!(fixed?.[i] || bLock?.[i]);
    const relax = (a: number, b: number, limit: number) => {
      if (!support[b]) return;
      const diff = heights[b] - heights[a];
      if (Math.abs(diff) <= limit) return;
      const excess = diff - Math.sign(diff) * limit;
      if (!isFixed(a)) heights[a] += isFixed(b) ? excess : excess / 2;
      if (!isFixed(b)) heights[b] -= isFixed(a) ? excess : excess / 2;
    };
    // Alternate sweep directions so a steep bank eases into both sides of a junction.
    for (let pass = 0; pass < 32; pass++) {
      for (let i = 0; i < active.length; i++) {
        const idx = active[pass % 2 ? active.length - 1 - i : i];
        if (idx % cols !== cols - 1) relax(idx, idx + 1, stepE * 0.10);
        if (idx + cols < heights.length) relax(idx, idx + cols, stepN * 0.10);
      }
    }
    // Ease the slope breaks left by the limiter. Average only opposite pairs
    // so a constant incline remains unchanged, even along the road shoulders.
    const next = heights.slice();
    for (let pass = 0; pass < 6; pass++) {
      for (const k of active) {
        if (isFixed(k) || k % cols === 0 || k % cols === cols - 1 || k < cols || k >= heights.length - cols) continue;
        let sum = 0, count = 0;
        if (support[k - 1] && support[k + 1]) {
          sum += heights[k - 1] + heights[k + 1];
          count += 2;
        }
        if (support[k - cols] && support[k + cols]) {
          sum += heights[k - cols] + heights[k + cols];
          count += 2;
        }
        if (count) next[k] = 0.35 * heights[k] + 0.65 * sum / count;
      }
      for (const k of active) heights[k] = next[k];
    }
    // A building pad or a high neighbouring lot can reintroduce a sawtooth
    // along just one curb. Project the final longitudinal profile across the
    // road and its entire support band AFTER grading those neighbours.
    const bed = this.fitPavementGrade(paths, "road");
    for (const idx of bed.weights.keys()) {
      if (!support[idx]) continue;
      if (bLock?.[idx]) continue;
      const e = this.meta.minE + (idx % cols) * stepE;
      const n = this.meta.minN + Math.floor(idx / cols) * stepN;
      if (fixed?.[idx] && (!this.a01LotMask?.[idx] || pavement.inParking(e, n))) continue;
      // An exterior support can sit below its independently rendered lot.
      // Keep enough cover under that lot when raising a shoulder.
      const delta = bed.grid[idx] - heights[idx];
      heights[idx] += Math.max(-0.65, Math.min(fixed?.[idx] ? 0.06 : 0.35, delta));
    }
    this.buildingStatsCache = new WeakMap();
  }

  // Keep the elevated parking deck behind the garage from pulling up one edge of the ramp.
  // Use a level cross-section between the cheek walls and ease into the grade at the sidewalk.
  private gradeLesterRamp(): void {
    const [[x, y], [ex, ey]] = LESTER_RAMP;
    const len = Math.hypot(ex - x, ey - y);
    const u = (ex - x) / len, v = (ey - y) / len;
    const top = this.heightAt(x, y);
    const fall = Math.max(0, Math.min(0.10 * len, top - this.heightAt(ex, ey) + 0.65));
    const { minE, minN } = this.meta;
    const c0 = Math.max(0, Math.floor((ex - 8 - minE) / this.stepE));
    const r0 = Math.max(0, Math.floor((ey - 8 - minN) / this.stepN));
    for (let r = r0; r < this.rows && minN + r * this.stepN <= y + 6; r++) {
      for (let c = c0; c < this.cols && minE + c * this.stepE <= x + 6; c++) {
        const idx = r * this.cols + c;
        if (this.parkingLockedMask?.[idx]) continue;
        const dx = minE + c * this.stepE - x, dy = minN + r * this.stepN - y;
        const along = dx * u + dy * v, across = Math.abs(dx * v - dy * u);
        if (along <= 0 || along > len + 4 || across > 5) continue;
        const target = top - fall * Math.min(1, along / len);
        const weight = smoothstep(along / 4) * (1 - smoothstep((across - 3.3) / 1.7));
        this.heights[idx] += weight * Math.min(0, target - this.heights[idx]);
      }
    }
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

  /** Fit a shared grade across each paved width, blending the profiles at junctions. */
  private fitPavementGrade(paths: Path[], mode: "road" | "walk") {
    const { minE, minN } = this.meta;
    const { cols, rows, stepE, stepN } = this;
    const grid = this.heights.slice();
    const weights = new Map<number, number>();
    const road = mode === "road";
    const radius = road ? 28 : 18;
    const diagonal = Math.hypot(stepE, stepN);
    for (const p of paths) {
      if (p.bridge || !(road ? isAnyRoad(p.kind) : isPavedWalk(p))) continue;
      const through = road || p.kind === "cycleway" || p.surface === "asphalt";
      const half = pathHalfWidth(p) + (through ? 0.3 : 0.15);
      const reach = half + diagonal;
      for (let i = 1; i < p.points.length; i++) {
        const [x, y] = p.points[i - 1], [ex, ey] = p.points[i];
        const len = Math.hypot(ex - x, ey - y);
        if (len < 0.1) continue;
        const u = (ex - x) / len, v = (ey - y) / len;
        const c0 = Math.max(0, Math.floor((Math.min(x, ex) - reach - minE) / stepE));
        const c1 = Math.min(cols - 1, Math.ceil((Math.max(x, ex) + reach - minE) / stepE));
        const r0 = Math.max(0, Math.floor((Math.min(y, ey) - reach - minN) / stepN));
        const r1 = Math.min(rows - 1, Math.ceil((Math.max(y, ey) + reach - minN) / stepN));
        const count = Math.max(2, Math.ceil(len));
        const ds = len / count;
        const samples = new Float64Array(count + 1);
        for (let k = 0; k <= count; k++) samples[k] = this.heightAt(x + k * ds * u, y + k * ds * v);
        for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) {
          const e = minE + c * stepE, n = minN + r * stepN;
          const s = (e - x) * u + (n - y) * v;
          const end = Math.max(0, -s, s - len);
          const distance = Math.hypot(end, (e - x) * v - (n - y) * u);
          if (distance > reach) continue;

          // Local linear fit along the centreline. This preserves a steady hill
          // while filtering short undulations and gives both sides the same elevation.
          let w = 0, sx = 0, sy = 0, sxx = 0, sxy = 0;
          const first = Math.max(0, Math.ceil((s - radius) / ds));
          const last = Math.min(count, Math.floor((s + radius) / ds));
          for (let k = first; k <= last; k++) {
            const d = k * ds - s;
            const a = (1 - (d / radius) ** 2) ** 2;
            w += a; sx += a * d; sy += a * samples[k];
            sxx += a * d * d; sxy += a * d * samples[k];
          }
          if (w <= 1e-8) continue;
          const slope = (w * sxy - sx * sy) / Math.max(1e-8, w * sxx - sx * sx);
          const grade = through ? Math.max(-0.08, Math.min(0.08, slope)) : slope;
          const target = (sy - grade * sx) / w;
          // Through roads and sidewalks take priority over short connecting approaches.
          const priority = p.kind === "cycleway" ? 8 : p.surface === "asphalt" ? 6 : p.kind === "sidewalk" || p.kind === "arterial" ? 4 : 1;
          const weight = priority * Math.min(1, len / 6) / (1 + distance ** 2 + end ** 2);
          const idx = r * cols + c;
          const total = (weights.get(idx) ?? 0) + weight;
          grid[idx] += (target - grid[idx]) * weight / total;
          weights.set(idx, total);
        }
      }
    }
    return { grid, weights };
  }

  /** Grade the roadbed itself so asphalt, curbs, markings and crossings stay together. */
  private smoothRoads(paths: Path[], pavement: PavementIndex): void {
    const { grid, weights } = this.fitPavementGrade(paths, "road");
    const diagonal = Math.hypot(this.stepE, this.stepN);
    for (const idx of weights.keys()) {
      const e = this.meta.minE + (idx % this.cols) * this.stepE;
      const n = this.meta.minN + Math.floor(idx / this.cols) * this.stepN;
      const road = pavement.nearestPathMask(e, n, MASK_ANY_ROAD, 12);
      if (!road) continue;
      // A diagonal grid edge can pull the curb up from over 4 m away. Carry
      // the grade through supporting vertices before tapering into the lawn.
      let blend = 1 - smoothstep((road.dist - road.halfW - diagonal + 1) / 1.3);
      if (blend <= 0) continue;
      // Leave horizontal lots and A01 lot interiors locked. For supporting vertices
      // just outside an A01 lot, a lower passing road may cut down the bank so the
      // road stays smooth without ever pushing grass up through the lot's own surface.
      if (this.parkingLockedMask?.[idx]) {
        if (!this.a01LotMask?.[idx] || pavement.inParking(e, n)) continue;
        const change = Math.max(-1.0, Math.min(0, grid[idx] - this.heights[idx]));
        this.heights[idx] += blend * change;
        continue;
      }
      const change = Math.max(-1.0, Math.min(0.4, grid[idx] - this.heights[idx]));
      this.heights[idx] += blend * change;
    }
  }

  get walkwaySurface(): Terrain {
    return this.walks?.surface ?? this;
  }

  /** Paved paths and door thresholds share a grade on the same grid as the ground. */
  buildWalkwaySurface(
    paths: Path[], pavement: PavementIndex, lifts: Record<Path["kind"] | "asphalt", number>,
  ): Terrain {
    const offsets = { pavement, lifts };
    if (this.isFlat) {
      this.walks = { surface: this, ...offsets };
      return this;
    }
    const { grid, weights } = this.fitPavementGrade(paths, "walk");
    const shoulders = this.finishCorridors(paths, pavement, grid, weights);
    // Level the triangles supporting each UWP sill across the whole door.
    // Ease back to the fitted grade on the sides and down the ramp.
    for (const { door: [e, n], normal: [u, v], depth } of Object.values(residences)) {
      const level = this.sampleHeights(grid, e, n);
      const col = Math.round((e - this.meta.minE) * this.invSpanE);
      const row = Math.round((n - this.meta.minN) * this.invSpanN);
      for (let y = Math.max(0, row - 3); y <= Math.min(this.rows - 1, row + 3); y++) {
        for (let x = Math.max(0, col - 3); x <= Math.min(this.cols - 1, col + 3); x++) {
          const idx = y * this.cols + x;
          if (!weights.has(idx)) continue;
          const dx = this.meta.minE + x / this.invSpanE - e;
          const dy = this.meta.minN + y / this.invSpanN - n;
          const side = Math.abs(dx * v - dy * u) - (depth ? 1.42 : 2.85);
          const distance = Math.hypot(Math.max(0, side), dx * u + dy * v);
          const blend = Math.max(0, Math.min(1, (6 - distance) / 3));
          grid[idx] += (level - grid[idx]) * blend;
          // Keep the sill level even when a road's support band reaches it.
          if (!this.parkingLockedMask?.[idx]) this.heights[idx] += (level - this.heights[idx]) * blend;
        }
      }
    }
    // Keep clearance across each whole triangle. At least 2 cm of the paved path
    // lift remains above grade, and the 35 cm skirt still reaches into the lawn.
    for (const idx of weights.keys()) {
      const ground = this.heights[idx];
      grid[idx] = Math.max(ground - 0.13, Math.min(ground + 0.22, grid[idx]));
    }
    this.joinDistrictGrades(grid, weights, pavement);
    if (pavement.inPathMask(321.3, 224.37, MASK_ANY_ROAD)) this.gradeForecourt(grid);
    if (pavement.inPathMask(175.96, 502.51, MASK_ANY_ROAD)) this.gradeEastCampus(grid, shoulders);
    if (pavement.inPathMask(455, 340, MASK_ANY_ROAD)) this.gradePhillipLester(grid, shoulders);
    this.gradeTracks(grid);
    if (pavement.inPathMask(...tprToEN(100, 0), MASK_ANY_ROAD)) this.gradeBusStation(grid, shoulders);
    const surface = new Terrain(this.meta, this.cols, this.rows, grid);
    this.fitVergeCells(shoulders, surface, pavement);
    this.walks = { surface, ...offsets };
    return surface;
  }

  private isDesigned(e: number, n: number): boolean {
    if (!this.designed) return false;
    const c = Math.round((e - this.meta.minE) * this.invSpanE), r = Math.round((n - this.meta.minN) * this.invSpanN);
    return c >= 0 && r >= 0 && c < this.cols && r < this.rows && this.designed[r * this.cols + c] === 1;
  }

  /**
   * Set finished levels over a site. Ground inside a zone takes its level, up
   * to the drawn edge. Ground between zones eases from one edge to the next.
   * The 2 m grid carries this where it can; a finer patch replaces any cell
   * that would otherwise bend a pad or cut the corner of a retaining wall.
   */
  gradeSite(zones: GradeZone[], eases: (x: number, z: number) => boolean): void {
    if (this.isFlat || !this.walks) return;
    const { cols, rows, heights, stepE, stepN } = this, { minE, minN } = this.meta;
    const old = new Terrain(this.meta, cols, rows, heights.slice());
    for (const [k, patch] of this.refinedCells) old.refinedCells.set(k, patch);
    const reach = 9, soften = 2.5, DIV = 14, size = DIV + 1, tolerance = 0.012;
    const at = (k: number): Vec2 => [minE + (k % cols) * stepE, minN + Math.floor(k / cols) * stepN];

    // Index the zones near each cell.
    const nearby = new Map<number, number[]>();
    zones.forEach(({ ring }, i) => {
      const seen = new Set<number>();
      ring.forEach((a, j) => {
        // Long street edges only reach the cells along them.
        const b = ring[(j + 1) % ring.length], ends = [a, b].map(p => site(...p));
        const c0 = Math.floor((Math.min(ends[0][0], ends[1][0]) - reach - minE) / stepE), c1 = Math.ceil((Math.max(ends[0][0], ends[1][0]) + reach - minE) / stepE);
        const r0 = Math.floor((Math.min(ends[0][1], ends[1][1]) - reach - minN) / stepN), r1 = Math.ceil((Math.max(ends[0][1], ends[1][1]) + reach - minN) / stepN);
        for (let r = Math.max(1, r0); r <= Math.min(rows - 3, r1); r++) for (let c = Math.max(1, c0); c <= Math.min(cols - 3, c1); c++) seen.add(r * cols + c);
      });
      const span = ring.map(p => site(...p)), lo = [0, 1].map(d => Math.min(...span.map(p => p[d]))), hi = [0, 1].map(d => Math.max(...span.map(p => p[d])));
      for (let r = Math.floor((lo[1] - minN) / stepN); r <= (hi[1] - minN) / stepN; r++) for (let c = Math.floor((lo[0] - minE) / stepE); c <= (hi[0] - minE) / stepE; c++) {
        const k = r * cols + c;
        if (!seen.has(k) && pointInRing(...toSite(...at(k)), ring)) seen.add(k);
      }
      for (const k of seen) {
        const list = nearby.get(k);
        if (list) list.push(i); else nearby.set(k, [i]);
      }
    });
    const inside = (x: number, z: number, list: number[]) => list.find(i => pointInRing(x, z, zones[i].ring));

    // Solve the ground between the zones on the 2 m grid.
    const next = heights.slice(), free: number[] = [], touched = new Set<number>();
    for (const [k, list] of nearby) {
      if (this.waterBedMask?.[k]) continue;
      const [e, n] = at(k), [x, z] = toSite(e, n), zone = inside(x, z, list);
      if (zone !== undefined) {
        next[k] = zones[zone].level(x, z, old.heightAt(e, n));
        touched.add(k);
        continue;
      }
      // The grid square around a level lot carries its outer edge.
      const beside = list.find(i => distSqToRing(x, z, zones[i].ring) < (zones[i].holds ?? 0) ** 2);
      if (beside !== undefined) {
        next[k] = zones[beside].level(x, z, old.heightAt(e, n));
        touched.add(k);
      } else if (eases(x, z) && list.some(i => !zones[i].holds && distSqToRing(x, z, zones[i].ring) < reach * reach)) free.push(k);
    }
    for (let pass = 0; pass < 160; pass++) for (const k of free) {
      next[k] += 1.6 * ((next[k - 1] + next[k + 1] + next[k - cols] + next[k + cols]) / 4 - next[k]);
    }
    for (const k of free) touched.add(k);

    // Close to a zone, meet its level exactly at the drawn edge.
    const level = (e: number, n: number, list: number[]): number => {
      const [x, z] = toSite(e, n), zone = inside(x, z, list), ground = old.heightAt(e, n);
      if (zone !== undefined) return zones[zone].level(x, z, ground);
      const lawn = this.sampleHeights(next, e, n);
      let sum = lawn, weight = 1;
      for (const i of list) {
        const d = Math.sqrt(distSqToRing(x, z, zones[i].ring));
        if (d >= soften) continue;
        const w = (soften / Math.max(d, 1e-4) - 1) ** 1.5;
        sum += w * zones[i].level(x, z, ground);
        weight += w;
      }
      return sum / weight;
    };
    const surface = this.walks.surface;
    this.designed ??= new Uint8Array(heights.length);
    for (const k of touched) {
      heights[k] = level(...at(k), nearby.get(k)!);
      surface.heights[k] = heights[k];
      this.designed[k] = 1;
    }
    surface.designed = this.designed;

    const cells = new Set<number>();
    for (const k of touched) for (const c of [k, k - 1, k - cols, k - cols - 1]) cells.add(c);
    const flatAt = (k: number, i: number, j: number, div: number) => {
      const [a, b, c, d] = [heights[k], heights[k + 1], heights[k + cols], heights[k + cols + 1]], u = i / div, v = j / div;
      return u >= v ? a + u * (b - a) + v * (d - b) : a + u * (d - c) + v * (c - a);
    };
    const moved = (k: number) => Math.abs(heights[k] - old.heights[k]) > 1e-5;
    for (const k of cells) {
      const corners = [k, k + 1, k + cols, k + cols + 1];
      // Lots and buildings that keep their ground keep its finer patches too.
      if (!corners.some(moved) && !corners.some(q => nearby.get(q)?.some(i => !zones[i].holds))) {
        cells.delete(k);
        continue;
      }
      this.refinedCells.delete(k);
      surface.refinedCells.delete(k);
      const list = [...new Set([k, k + 1, k + cols, k + cols + 1].flatMap(q => nearby.get(q) ?? []))].sort((a, b) => a - b);
      if (![k, k + 1, k + cols, k + cols + 1].every(q => touched.has(q)) || !list.length) continue;
      const [e0, n0] = at(k);
      const fine = new Float32Array(size * size);
      let off = 0;
      for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
        const h = fine[j * size + i] = level(e0 + stepE * i / DIV, n0 + stepN * j / DIV, list);
        off = Math.max(off, Math.abs(h - flatAt(k, i, j, DIV)));
      }
      if (off < tolerance) continue;
      const meta = { ...this.meta, minE: e0, minN: n0, maxE: e0 + stepE, maxN: n0 + stepN, cols: size, rows: size };
      const patch = new Terrain(meta, size, size, fine);
      this.refinedCells.set(k, patch);
      surface.refinedCells.set(k, patch);
    }
    // A patch shares its outer edge with the plainer cell next to it.
    for (const [k, patch] of this.refinedCells) {
      const div = patch.cols - 1;
      for (const [other, node] of [[k - cols, (i: number) => i], [k + cols, (i: number) => div * (div + 1) + i],
        [k - 1, (i: number) => i * (div + 1)], [k + 1, (i: number) => i * (div + 1) + div]] as [number, (i: number) => number][]) {
        if (!cells.has(k) && !cells.has(other)) continue;
        if (this.refinedCells.get(other)?.cols === patch.cols) continue;
        const a = patch.heights[node(0)], b = patch.heights[node(div)];
        for (let i = 1; i < div; i++) patch.heights[node(i)] = a + (b - a) * i / div;
      }
    }
    this.lotSurfaces.clear();
    this.buildingStatsCache = new WeakMap();
  }

  // The small courts are surrounded by level parking rows. Ease the ground
  // between their locked edges, keeping each doorway level across its width.
  private gradeEastCampus(grid: Float32Array, shoulders: Map<number, number>): void {
    const { heights, cols } = this;
    const free: number[] = [];
    const next: number[] = [];
    this.visitGrade(5, 344, 371, 708, 8, (k, e, n) => {
      if (enToTpr(e, n)[1] < 18) return;
      // Include the far side of the Phillip trail where the survey edge
      // runs through the curb instead of through the centre of the road.
      if (!pointInRing(e, n, A03_POLY) && distSqToRing(e, n, A03_POLY) > 8 ** 2) return;
      shoulders.delete(k);
      if (this.parkingLockedMask?.[k]) return;
      free.push(k);
    }, true);
    // Symmetric averaging preserves a constant grade on the approaches to
    // Columbia and Phillip. Keep the platform bench and tracks independent.
    for (let pass = 0; pass < 24; pass++) {
      for (let i = 0; i < free.length; i++) {
        const k = free[i];
        const mean = (heights[k - 1] + heights[k + 1] + heights[k - cols] + heights[k + cols]) / 4;
        next[i] = heights[k] + 0.72 * (mean - heights[k]);
      }
      for (let i = 0; i < free.length; i++) heights[free[i]] = next[i];
    }
    for (const { pos: [x, y] } of campusDoors) {
      // Where a locked cell reaches a jamb, extend its level across
      // the opening instead of drawing the free end down to the lawn.
      let level = this.heightAt(x, y);
      this.visitGrade(x, y, x, y, 5, (k, e, n) => {
        if (this.parkingLockedMask?.[k] && Math.hypot(x - e, y - n) < 5) level = heights[k];
      }, true);
      this.visitGrade(x, y, x, y, 8, (k, e, n) => {
        const w = 1 - smoothstep((Math.hypot(x - e, y - n) - 5) / 3);
        heights[k] += w * (level - heights[k]);
      });
    }
    for (const k of free) grid[k] = heights[k];
  }

  // Fit the road, trail and verge together. Excluding the pavement from
  // smoothing left abrupt changes where a flat parking row met the trail.
  private gradePhillipLester(grid: Float32Array, shoulders: Map<number, number>): void {
    const { heights, cols } = this;
    const free: number[] = [];
    const next: number[] = [];
    // Establish the landings first so the surrounding slope eases into
    // each fixed threshold over the full distance to the sidewalk.
    const landings = new Set<number>(), rearLots = Object.values(LESTER_LOTS);
    for (const { door: [x, y] } of a05Entries) {
      const level = this.heightAt(x, y);
      this.visitGrade(x, y, x, y, 4.8, (k, e, n) => {
        if (Math.hypot(x - e, y - n) > 4.8) return;
        // The margin around a rear lot can reach a doorstep; its asphalt cannot.
        if (this.parkingLockedMask?.[k] && rearLots.some(ring => pointInRing(e, n, ring))) return;
        landings.add(k);
        grid[k] = heights[k] = level;
      }, true);
    }
    // Keep the fitted WCRI aisles while the lawns around them settle.
    this.visitGrade(400, 350, 560, 510, 0, (k, e, n) => {
      const level = this.a01LotMask?.[k] ? a05LotLevel(e, n) : undefined;
      if (level === undefined) return;
      landings.add(k);
      grid[k] = heights[k] = level;
    }, true);
    this.visitGrade(370, 165, 725, 515, 25, (k, e, n) => {
      if (pointInRing(e, n, A01_GUARD) || distSqToRing(e, n, A01_GUARD) < 5.0 * 5.0) return;
      const inZone =
        pointInRing(e, n, A05_POLY) ||
        distSqToRing(e, n, A05_POLY) <= 10 * 10 ||
        // Support the far edge of the west trail and the WCRI return.
        (n > 180 && n < 475 && Math.abs(e + 0.53223 * n - 620.85) < 10) ||
        (e >= 490 && e <= 522 && n >= 505 && n <= 540) ||
        (e >= 462 && e <= 532 && n >= 158 && n <= 212);
      if (!inZone) return;
      shoulders.delete(k);
      if (landings.has(k) || this.parkingLockedMask?.[k] || this.a05BuildingLock?.[k]) return;
      free.push(k);
    }, true);
    for (let pass = 0; pass < 36; pass++) {
      for (let i = 0; i < free.length; i++) {
        const k = free[i];
        const mean = (heights[k - 1] + heights[k + 1] + heights[k - cols] + heights[k + cols]) / 4;
        next[i] = heights[k] + 0.72 * (mean - heights[k]);
      }
      for (let i = 0; i < free.length; i++) heights[free[i]] = next[i];
    }
    for (const k of free) grid[k] = heights[k];
  }

  // Fit the whole paved width after building and water edits. Filter the
  // residual bends at joins between short mapped segments, preserving a
  // steady incline by averaging only symmetric pairs on the same corridor.
  private finishCorridors(paths: Path[], pavement: PavementIndex, grid: Float32Array, walks: Map<number, number>) {
    const bed = this.fitPavementGrade(paths, "road");
    const { heights, cols, rows } = this;
    const shoulders = new Map<number, number>();
    const smoothJoins = (h: Float32Array, weights: Map<number, number>) => {
      const next = h.slice();
      const interior = [...weights.keys()].filter(k => k % cols !== 0 && k % cols !== cols - 1 &&
        weights.has(k - 1) && weights.has(k + 1) && weights.has(k - cols) && weights.has(k + cols));
      for (let pass = 0; pass < 5; pass++) {
        for (const k of interior) {
          next[k] = h[k] * 0.4 + (h[k - 1] + h[k + 1] + h[k - cols] + h[k + cols]) * 0.15;
        }
        h.set(next);
      }
    };
    smoothJoins(bed.grid, bed.weights);
    smoothJoins(grid, walks);
    for (const k of new Set([...bed.weights.keys(), ...walks.keys()])) {
      const c = k % cols, r = Math.floor(k / cols);
      if (!c || !r || c === cols - 1 || r === rows - 1 || this.waterBedMask?.[k]) continue;
      const e = this.meta.minE + c * this.stepE, n = this.meta.minN + r * this.stepN;
      if (this.isUnderRoadBridge(e, n)) continue;
      const road = bed.weights.has(k);
      const target = road ? bed.grid[k] : grid[k];
      const change = Math.max(-0.25, Math.min(0.25, target - heights[k]));
      if (!this.parkingLockedMask?.[k]) {
        if (!this.a05BuildingLock?.[k]) heights[k] += change;
        continue;
      }
      // Only split where there is space for a separate verge. At a lot
      // entrance the road must meet the parking plane instead.
      if (Math.abs(change) < (road ? 0.035 : 0.07) || pavement.inParkingDeep(e, n, 1.5)) continue;
      const near = pavement.nearestPathMask(e, n, road ? MASK_ANY_ROAD : MASK_WALKWAY, 12);
      if (!near || near.dist > near.halfW + 4.3) continue;
      if (!pavement.nearestParkingEdge(near.cx, near.cy, near.halfW + 1.6)) {
        shoulders.set(k, change);
        grid[k] = heights[k];
      }
    }
    return shoulders;
  }

  // A full grid square is locked wherever it touches a flat lot. Recover the
  // road-side part of that square with a finer, matching SW-NE triangulation.
  // The correction is zero along the outside of the affected cells.
  private fitVergeCells(shoulders: Map<number, number>, surface: Terrain, pavement: PavementIndex): void {
    const { cols, stepE, stepN } = this;
    const delta = new Float32Array(this.heights.length);
    const cells = new Set<number>();
    for (const [k, change] of shoulders) {
      if (k < cols || k >= delta.length - cols || k % cols === 0 || k % cols === cols - 1) continue;
      delta[k] = change;
      cells.add(k); cells.add(k - 1); cells.add(k - cols); cells.add(k - cols - 1);
    }
    const groundNodes = this.heights.slice(), walkNodes = surface.heights.slice();
    const div = VERGE_DIVISIONS, size = div + 1;
    const diagonal = Math.hypot(stepE, stepN) / div;
    for (const k of cells) {
      const minE = this.meta.minE + k % cols * stepE;
      const minN = this.meta.minN + Math.floor(k / cols) * stepN;
      const meta = { ...this.meta, minE, minN, maxE: minE + stepE, maxN: minN + stepN, cols: size, rows: size };
      const ground = new Float32Array(size * size), walk = new Float32Array(size * size);
      let cut = false, adjusted = false;
      for (let j = 0; j <= div; j++) for (let i = 0; i <= div; i++) {
        const e = minE + stepE * i / div, n = minN + stepN * j / div;
        const edge = pavement.nearestParkingEdge(e, n, diagonal + 1, true);
        let weight = 1;
        if (edge) {
          if (edge.inside || edge.dist < 1e-6) weight = 0;
          else {
            // Project the three incident edge directions onto the verge
            // normal. A full diagonal overestimates the reach on a skew road.
            const dx = (edge.cx - e) * stepE, dy = (edge.cy - n) * stepN;
            const reach = Math.max(Math.abs(dx), Math.abs(dy), Math.abs(dx + dy)) / (div * edge.dist);
            const bike = pavement.nearestPathMask(e, n, PATH_KIND_BIT.cycleway, 4);
            const gap = bike ? bike.dist - bike.halfW - 0.1 + edge.dist : Infinity;
            const run = Math.max(0.15, Math.min(1, gap - 2 * reach));
            weight = Math.min(1, Math.max(0, (edge.dist - reach) / run));
          }
        }
        const base = this.sampleHeights(groundNodes, e, n);
        const target = this.sampleHeights(delta, e, n);
        const change = weight * target;
        if (Math.abs(target - change) > 1e-6) cut = true;
        if (Math.abs(change) > 1e-6) adjusted = true;
        ground[j * size + i] = base + change;
        walk[j * size + i] = this.sampleHeights(walkNodes, e, n) + change;
        if ((i === 0 || i === div) && (j === 0 || j === div)) {
          const node = k + (j * cols + i) / div;
          this.heights[node] = ground[j * size + i];
          surface.heights[node] = walk[j * size + i];
        }
      }
      // A constant weight across a cell leaves the original triangulation
      // exact. Keep the finer mesh only where the transition bends it.
      if (!cut || !adjusted) continue;
      this.refinedCells.set(k, new Terrain(meta, size, size, ground));
      surface.refinedCells.set(k, new Terrain(meta, size, size, walk));
    }
  }

  // Hold both cycleways on the same level as the bays. End the transition
  // in the grass between the outer path borders and the adjacent flat lots.
  private gradeBusStation(grid: Float32Array, shoulders: Map<number, number>): void {
    const start = Math.min(...platformBays.map(b => b.u0));
    const end = Math.max(...platformBays.map(b => b.u1));
    const level = (this.heightAt(...tprToEN(180, -20)) + this.heightAt(...tprToEN(180, 20))) / 2;
    const across = Math.max(TPR_UN * this.stepE, TPR_UX * this.stepN);
    const along = TPR_UX * this.stepE + TPR_UN * this.stepN;
    // Ease into the uphill approach to Phillip. A direct blend into the
    // lower south lot would send the path downhill first, then sharply up.
    const junction = 255;
    const uphill = this.heightAt(...tprToEN(junction, 0));
    const [x, y] = tprToEN(start, 0), [a, b] = tprToEN(junction, 0);
    this.visitGrade(x, y, a, b, 35, (idx, e, n) => {
      const [u, v] = enToTpr(e, n);
      const east = u - end - along;
      // Ease down to the ION crossing across both tracks' approaches.
      // Leave the track bed in control west of the shoulder.
      const west = start - along - u;
      const target = west > 0 ? level + (this.railHeightAt(e, n) - level) * smoothstep(west / 11)
        : level + (uphill - level) * smoothstep(east / (junction - end - along));
      const side = Math.abs(v) - 14 - across;
      const weight = (1 - smoothstep((west - 9) / 2)) * (1 - smoothstep(side / 10))
        * (1 - smoothstep((u - junction + 12) / 12));
      if (!weight) return;
      if (this.parkingLockedMask?.[idx]) {
        grid[idx] = this.heights[idx];
        const change = shoulders.get(idx) ?? 0;
        shoulders.set(idx, change + weight * (target - this.heights[idx] - change));
      } else {
        this.heights[idx] += weight * (target - this.heights[idx]);
        grid[idx] += weight * (target - grid[idx]);
      }
    }, true);
  }

  private gradeForecourt(grid: Float32Array): void {
    const level = this.heightAt(293, 217);
    const pad = Math.hypot(this.stepE, this.stepN);
    const east = e7Court.map(p => p[0]), north = e7Court.map(p => p[1]);
    this.visitGrade(Math.min(...east), Math.min(...north), Math.max(...east), Math.max(...north), pad + 10, (idx, e, n) => {
      const d = pointInRing(e, n, e7Court) ? 0 : Math.sqrt(distSqToRing(e, n, e7Court));
      const w = 1 - smoothstep((d - pad) / 10);
      this.heights[idx] += w * (level - this.heights[idx]);
      grid[idx] += w * (level - grid[idx]);
    });
  }

  private visitGrade(x: number, y: number, u: number, v: number, pad: number,
    visit: (index: number, e: number, n: number) => void, includeLotMargins = false): void {
    const { minE, minN } = this.meta;
    const x0 = Math.max(0, Math.floor((Math.min(x, u) - pad - minE) / this.stepE));
    const x1 = Math.min(this.cols - 1, Math.ceil((Math.max(x, u) + pad - minE) / this.stepE));
    const y0 = Math.max(0, Math.floor((Math.min(y, v) - pad - minN) / this.stepN));
    const y1 = Math.min(this.rows - 1, Math.ceil((Math.max(y, v) + pad - minN) / this.stepN));
    for (let j = y0; j <= y1; j++) for (let i = x0; i <= x1; i++) {
      const idx = j * this.cols + i;
      if ((includeLotMargins || !this.parkingLockedMask?.[idx]) && !this.waterBedMask?.[idx])
        visit(idx, minE + i * this.stepE, minN + j * this.stepN);
    }
  }

  // The Waterloo Spur runs northwest throughout the campus. Project both lines
  // onto one longitudinal axis so switches, split ways and parallel tracks agree.
  private gradeTracks(grid: Float32Array): void {
    const along = (e: number, n: number) => 0.8 * n - 0.6 * e;
    const samples: Vec2[] = [];
    const cells = new Map<number, number>();
    const core = 2.25 + Math.hypot(this.stepE, this.stepN);
    const feather = 8;
    for (const { points, bridge } of this.tracks) {
      if (bridge) continue;
      for (let i = 1; i < points.length; i++) {
        const [x, y] = points[i - 1], [u, v] = points[i];
        const dx = u - x, dy = v - y, len = Math.hypot(dx, dy);
        if (len < 0.12) continue;
        const count = Math.ceil(len / 3);
        for (let k = 0; k < count; k++) {
          const t = (k + 0.5) / count, e = x + dx * t, n = y + dy * t;
          samples.push([along(e, n), this.heightAt(e, n)]);
        }
        this.visitGrade(x, y, u, v, core + feather, (idx, e, n) => {
          const t = Math.max(0, Math.min(1, ((e - x) * dx + (n - y) * dy) / (len * len)));
          const d = Math.hypot(e - x - t * dx, n - y - t * dy);
          const w = 1 - smoothstep((d - core) / feather);
          if (w > (cells.get(idx) ?? 0)) cells.set(idx, w);
        });
      }
    }
    if (!samples.length) return;
    samples.sort((a, b) => a[0] - b[0]);
    const start = Math.floor(samples[0][0]), step = 4;
    const profile: number[] = [];
    // Filter survey noise over a long run, with a level boarding zone at
    // each station. Hold the running grade below 2% in both directions.
    for (let s = start; s <= samples[samples.length - 1][0] + step; s += step) {
      const center = s > 82 && s < 194 ? 138 : s > -616 && s < -496 ? -556 : s;
      let sum = 0, weight = 0;
      for (const [p, h] of samples) {
        const r = (p - center) / 60;
        if (Math.abs(r) >= 1) continue;
        const w = (1 - r * r) ** 2;
        weight += w;
        sum += w * h;
      }
      profile.push(weight ? sum / weight : profile[profile.length - 1] ?? 0);
    }
    for (const direction of [1, -1]) {
      const end = direction > 0 ? profile.length : -1;
      for (let i = direction > 0 ? 1 : profile.length - 2; i !== end; i += direction)
        profile[i] = Math.min(profile[i], profile[i - direction] + step * 0.02);
    }
    for (let pass = 0; pass < 8; pass++) {
      const old = profile.slice();
      for (let i = 1; i < old.length - 1; i++) profile[i] = (old[i - 1] + 2 * old[i] + old[i + 1]) / 4;
    }
    this.railHeightAt = (e, n) => {
      const k = Math.min(profile.length - 1, Math.max(0, (along(e, n) - start) / step));
      const i = Math.floor(k);
      return profile[i] + (k - i) * ((profile[i + 1] ?? profile[i]) - profile[i]);
    };
    for (const [idx, w] of cells) {
      const level = this.railHeightAt(this.meta.minE + (idx % this.cols) * this.stepE,
        this.meta.minN + Math.floor(idx / this.cols) * this.stepN);
      // Outside the bed, limit the change on the shoulder where the
      // source elevation rises sharply into the artificial map boundary.
      const change = Math.abs(level - this.heights[idx]);
      const blend = w < 1 && change > 1.2 ? w * 1.2 / change : w;
      this.heights[idx] += blend * (level - this.heights[idx]);
      grid[idx] += blend * (level - grid[idx]);
    }
  }

  // A lot's fitted plane is a grading target, not a separate floating deck.
  // Blend the approach into the locked roadbed, then share the same terrain
  // triangles across each material change, including the supporting vertices
  // just outside lot edges. Interior parking rows retain their fitted slope.
  private joinDistrictGrades(grid: Float32Array, weights: Map<number, number>, pavement: PavementIndex): void {
    const { cols, rows, heights, stepE, stepN } = this;
    const edge = new Map<number, number>();
    const shared: number[] = [];
    for (let idx = cols; idx < (rows - 1) * cols; idx++) {
      if (!this.a01LotMask?.[idx] && !weights.has(idx)) continue;
      const x = idx % cols;
      if (!x || x === cols - 1) continue;
      const e = this.meta.minE + x * stepE, n = this.meta.minN + Math.floor(idx / cols) * stepN;
      if (!this.a01LotMask?.[idx] && !pointInRing(e, n, A01_GUARD) && !pointInRing(e, n, A02_POLY) && !pointInRing(e, n, A03_POLY) && !inA05Grade(e, n)) continue;
      shared.push(idx);
      // Flat lots also lock supporting vertices just beyond their ring.
      // A sidewalk fit must never lift one corner of the lot.
      if (weights.has(idx) && (!this.parkingLockedMask?.[idx] || this.a01LotMask?.[idx])) {
        const road = pavement.nearestPathMask(e, n, MASK_ANY_ROAD, 10);
        const w = road ? smoothstep((road.dist - road.halfW - 2.5) / 3) : 1;
        if (!pavement.inParking(e, n)) heights[idx] += w * (grid[idx] - heights[idx]);
      }
      if (this.a01LotMask?.[idx] && !pavement.inParkingDeep(e, n, 3)) edge.set(idx, heights[idx]);
    }
    for (let pass = 0; pass < 3; pass++) {
      for (const idx of edge.keys()) {
        const mean = (heights[idx - 1] + heights[idx + 1] + heights[idx - cols] + heights[idx + cols]) / 4;
        edge.set(idx, heights[idx] + 0.55 * (mean - heights[idx]));
      }
      for (const [idx, h] of edge) heights[idx] = h;
    }
    for (const idx of shared) grid[idx] = heights[idx];
    this.lotSurfaces.clear();
    this.buildingStatsCache = new WeakMap();
  }

  /** Extend one approach plane across the full sill, even where its corners overhang the path. */
  entranceGrade(e: number, n: number): { surface: Terrain; lift: number; halfWidth: number } {
    if (this.walks) {
      const { pavement, surface, lifts } = this.walks;
      const walk = pavement.nearestPathMask(e, n, MASK_CONCRETE_WALK | MASK_ASPHALT_WALK | PATH_KIND_BIT.cycleway, 2);
      if (walk) {
        const lift = pavement.inPathMask(walk.cx, walk.cy, MASK_ASPHALT_WALK) ? lifts.asphalt : lifts[walk.kind];
        return { surface, lift: pointInRing(e, n, A01_GUARD) || pointInRing(e, n, A02_POLY) || pointInRing(e, n, A03_POLY) || inA05Grade(e, n) ? this.parkingLift : lift, halfWidth: walk.halfW };
      }
      const lot = pavement.parkingIdAt(e, n);
      if (lot) return { surface: this.parkingSurface(lot), lift: this.parkingLift, halfWidth: Infinity };
      const road = pavement.nearestPathMask(e, n, MASK_ANY_ROAD, 8);
      if (road && road.dist <= road.halfW + 0.5) return { surface: this, lift: lifts[road.kind], halfWidth: Infinity };
    }
    return { surface: this, lift: this.isFlat ? 0.068 : 0.178, halfWidth: Infinity };
  }

  /** Walking height follows the concrete grade and any elevated road bridge deck. */
  surfaceHeightAt(east: number, north: number): number {
    let y = this.heightAt(east, north);
    if (this.walks) {
      const { pavement, surface, lifts } = this.walks;
      const lotId = pavement.parkingIdAt(east, north);
      const rise = pavement.districtRiseAt?.(east, north);
      if (rise !== undefined || (pavement.districtRiseAt && (pointInRing(east, north, A01_GUARD) || pointInRing(east, north, A02_POLY) || pointInRing(east, north, A03_POLY) || inA05Grade(east, north)))) {
        // Beyond a squared-off end, the old round centreline mask can still
        // report pavement on the lawn. Trust the finished footprint here.
        if (rise !== undefined) y += this.parkingLift + rise;
      } else if (lotId) {
        y = this.parkingSurface(lotId).heightAt(east, north) + this.parkingLift;
      } else if (pavement.inPathMask(east, north, MASK_ANY_ROAD)) {
        y += pavement.inPathMask(east, north, PATH_KIND_BIT.arterial) ? lifts.arterial :
          pavement.inPathMask(east, north, PATH_KIND_BIT.road) ? lifts.road : lifts.service;
      } else if (pavement.inPathMask(east, north, MASK_ASPHALT_WALK)) {
        y = surface.heightAt(east, north) + lifts.asphalt;
      } else if (pavement.inPathMask(east, north, MASK_CONCRETE_WALK)) {
        y = surface.heightAt(east, north) + (pavement.inPathMask(east, north, PATH_KIND_BIT.sidewalk) ? lifts.sidewalk : lifts.footway);
      } else if (pavement.inPathMask(east, north, PATH_KIND_BIT.cycleway)) {
        y = surface.heightAt(east, north) + lifts.cycleway;
      } else if (pavement.inPathMask(east, north, MASK_WALKWAY)) y += lifts.cycleway;
    }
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
    const step = this.e5Stair?.height(east, north) ?? this.island?.height(east, north) ??
      this.a05Steps?.height(east, north);
    return step === undefined ? y : Math.max(y, step);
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
    let vertCount = cols * rows, triCount = (cols - 1) * (rows - 1) * 2;
    for (const patch of this.refinedCells.values()) {
      vertCount += patch.cols ** 2;
      triCount += ((patch.cols - 1) ** 2 - 1) * 2;
    }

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
        const crisp = this.designed?.[idx] === 1;
        const dhde = crisp ? centralSlope(h[rowOff + cPrev], y, h[rowOff + cNext], stepE, true) : (h[rowOff + cNext] - h[rowOff + cPrev]) * invDE;
        const dhdn = crisp ? centralSlope(h[rowPrev + c], y, h[rowNext + c], stepN, true) : (h[rowNext + c] - h[rowPrev + c]) * invDN;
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

    let vertex = cols * rows;
    const indices = new Uint32Array(triCount * 3);
    let ptr = 0;
    for (let r = 0; r < rows - 1; r++) {
      const row0 = r * cols;
      for (let c = 0; c < cols - 1; c++) {
        const sw = row0 + c;
        const patch = this.refinedCells.get(sw);
        if (!patch) {
          quad(sw, cols);
          continue;
        }
        const base = vertex, div = patch.cols - 1;
        for (let j = 0; j <= div; j++) for (let i = 0; i <= div; i++) {
          const e = patch.meta.minE + i * patch.stepE, n = patch.meta.minN + j * patch.stepN;
          const p = vertex++ * 3;
          positions[p] = e;
          positions[p + 1] = patch.heights[j * (div + 1) + i];
          positions[p + 2] = -n;
          const normal = this.normalAt(e, n);
          normals[p] = normal.x;
          normals[p + 1] = normal.y;
          normals[p + 2] = normal.z;
          for (let channel = 0; channel < 3; channel++) {
            const a = 3 * sw + channel, b = a + 3 * cols;
            colors[p + channel] = ((colors[a] * (div - i) + colors[a + 3] * i) * (div - j) +
              (colors[b] * (div - i) + colors[b + 3] * i) * j) / (div * div);
          }
          if (i < div && j < div) quad(base + j * (div + 1) + i, div + 1);
        }
      }
    }
    function quad(sw: number, stride: number) {
      indices[ptr++] = sw;
      indices[ptr++] = sw + 1;
      indices[ptr++] = sw + stride + 1;
      indices[ptr++] = sw;
      indices[ptr++] = sw + stride + 1;
      indices[ptr++] = sw + stride;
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
