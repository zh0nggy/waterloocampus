import type { MillarLevels } from "./a01Millar";
import { a05Entries } from "./a05Access";
import { a06LotLevels, A06_SLOPED_LOTS } from "./a06Site";
import { A04_LOT_IDS } from "./a04Site";
import { A07_LOT_IDS } from "./a07Site";
import { A08_LOT_IDS } from "./a08Site";
import { A09_LOT_IDS, A09_ROAD_LOTS } from "./a09Site";
import { A10_LOT_IDS, type SeagramStop } from "./a10Site";
import { A11_LOT_IDS, A11_ROAD_LOTS } from "./a11Site";
import { A12_LOT_IDS } from "./a12Site";
import { A13_LOT_IDS } from "./a13Site";
import { A14_LOT_IDS } from "./a14Site";
import { A15_LOT_IDS } from "./a15Site";
import { A16_LOT_IDS } from "./a16Site";
import { A17_LOT_IDS } from "./a17Site";
import { A18_LOT_IDS } from "./a18Site";
import { A19_LOT_IDS } from "./a19Site";
import { A20_LOT_IDS } from "./a20Site";
import { A21_LOT_IDS } from "./a21Site";
import { A22_LOT_IDS, A22_MAIN } from "./a22Site";
import { A23_LOT_IDS } from "./a23Site";
import type { GradeZone } from "./a05Grade";
import { A05_LOT_LEVELS, A05_SLOPED_LOTS, a05LotLevel, a05PadLevel, LESTER_LOTS, type SiteSteps, site, toSite } from "./a05Site";
import { campusDoors } from "./a03Access";
import { enToTpr, platformBays, tprToEN, TPR_UN, TPR_UX } from "./transitPlaza";
import { e7Court, type E5Stair, type IslandAccess } from "./a02Access";
import { LESTER_RAMP, residences } from "./a01Access";
import * as THREE from "three";
import type { Building, Entrance, ParkingLot, Path, Railway, TerrainMeta, Vec2, WaterBody, Waterway } from "@wc/shared";
import type { MapBounds } from "./bounds";
import { distSqToRing } from "./geom2d";
import {
  MASK_ALL_PATHS,
  isAnyRoad, isPavedWalk, pathHalfWidth, MASK_ASPHALT_WALK, MASK_ANY_ROAD, MASK_CONCRETE_WALK, MASK_WALKWAY,
  PATH_KIND_BIT, type PavementIndex, pointInRing,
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

/** Half the width of the water of an open creek. */
export const creekHalf = (creek: Waterway): number => creek.kind === "river" ? 4 : 2.05;

/**
 * Height of the lower bank along a creek. The line of the map often runs a few metres beside the real channel, so the lowest ground
 * across the creek counts. Taken from under the line, the water would hang above one bank or lie under the other.
 */
export function creekBanks(creek: Waterway, ground: (e: number, n: number) => number): (e: number, n: number) => number {
  const reach = creekHalf(creek) + 2.4, spots: { e: number; n: number; low: number }[] = [];
  creek.points.forEach(([e1, n1], i) => {
    if (!i) return; const [e0, n0] = creek.points[i - 1], l = Math.hypot(e1 - e0, n1 - n0); if (l < 0.01) return;
    const u = (e1 - e0) / l, v = (n1 - n0) / l, count = Math.ceil(l / 1.5);
    for (let k = i > 1 ? 1 : 0; k <= count; k++) { const e = e0 + u * l * k / count, n = n0 + v * l * k / count; let low = Infinity; for (let s = -6; s <= 6; s++) low = Math.min(low, ground(e - v * reach * s / 6, n + u * reach * s / 6)); spots.push({ e, n, low }); }
  });
  const even = spots.map((_, i) => { let sum = 0, all = 0; for (let k = -4; k <= 4; k++) { const near = spots[i + k]; if (near) { const share = 5 - Math.abs(k); sum += near.low * share; all += share; } } return sum / all; });
  return (e, n) => {
    let best = Infinity, height = ground(e, n);
    for (let i = 1; i < spots.length; i++) { const a = spots[i - 1], du = spots[i].e - a.e, dv = spots[i].n - a.n, t = Math.max(0, Math.min(1, ((e - a.e) * du + (n - a.n) * dv) / (du * du + dv * dv || 1))), d = Math.hypot(e - a.e - du * t, n - a.n - dv * t); if (d < best) { best = d; height = even[i - 1] + (even[i] - even[i - 1]) * t; } }
    return height;
  };
}

export interface WaterTerrainInfo {
  /** Level surface elevation (metres relative to origin) for interior flat lakes/ponds, keyed by WaterBody.id. */
  lakeHeights: Map<string, number>;
  /** Sample terrain height BEFORE water basin/creek carving (for smooth creek surfaces & bridge clearances). */
  preCarveHeights?: Float32Array;
  preCarveHeightAt(east: number, north: number): number;
}

const railDistance = (e: number, n: number) => 0.8 * n - 0.6 * e;

export type GradedTerrain = ReturnType<Terrain["snapshotGrade"]>;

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

// Phillip–Lester North, including the jog around the WCRI return.
export const A06_POLY: Vec2[] = [
  [228.1879, 707.6808], [432.5130, 806.8606], [554.8098, 581.6555], [595.0783, 504.1014],
  [510.0671, 504.8471], [460.1044, 470.5444], [422.0731, 470.5444], [370.6189, 488.4415],
];

// North of Columbia, from the railway to Batavia and the edge of the map.
export const A04_POLY: Vec2[] = [[-107.38, 902.31], [625.65, 902.31], [432.51, 806.86], [5.22, 596.57]];

// Lester to Hemlock and Hickory to Seagram, as far as the east edge of the map.
export const A07_POLY: Vec2[] = [[554.93, 581.12], [829.48, 721.26], [969.21, 760.85], [969.66, 97.09], [906.27, 47.71], [724.57, 267.48], [594.66, 504.15]];

// Lester to the Northdale campus and Hickory to Columbia, as far as the edges of the map.
export const A08_POLY: Vec2[] = [[432.51, 806.86], [625.65, 902.31], [969.4, 902.31], [969.4, 760.85], [829.48, 721.26], [554.93, 581.12]];

// Next to a wall the average of both sides would shade the level pad as a
// slope. Designed ground takes the gentler side there instead.
function centralSlope(before: number, h: number, after: number, step: number, crisp: boolean): number {
  if (!crisp) return (after - before) / (2 * step);
  const a = (h - before) / step, b = (after - h) / step;
  return a * b <= 0 ? 0 : Math.abs(a) < Math.abs(b) ? a : b;
}

/** Export the area with shared paving, which is the whole map, for the baked runtime. */
export function districtGradePolys(): { ring: Vec2[]; pad: number }[] {
  return [{ ring: [[-5000, -5000], [5000, -5000], [5000, 5000], [-5000, 5000]], pad: 0 }];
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
  readonly invStepE: number;
  readonly invStepN: number;

  private readonly heights: Float32Array;
  readonly refinedCells = new Map<number, Terrain>();
  /** Flat O(1) mirror of `refinedCells` indexed by `r * cols + c` (null when no refined cells exist). */
  refinedGrid: (Terrain | undefined)[] | null = null;
  /** Precomputed vertex normals (stride 3, matching `heights` layout) for O(1) `normalAt` lookups. */
  private vertexNormals: Float32Array | null = null;
  private waterBedMask: Float32Array | null = null;
  /** The ground before the creeks were cut, while the campus is being graded. */
  private preCarveHeightAt: WaterTerrainInfo["preCarveHeightAt"] | null = null;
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
  seagramStop?: SeagramStop;
  millar?: MillarLevels;
  private tracks: Railway[] = [];
  get railways(): Railway[] { return this.tracks; }
  private railProfile?: { start: number; step: number; profile: number[] };
  railHeightAt = (e: number, n: number) => {
    if (!this.railProfile) return this.heightAt(e, n);
    const { start, step, profile } = this.railProfile;
    const k = Math.min(profile.length - 1, Math.max(0, (railDistance(e, n) - start) / step));
    const i = Math.floor(k);
    return profile[i] + (k - i) * ((profile[i + 1] ?? profile[i]) - profile[i]);
  };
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
    this.invStepE = this.invSpanE;
    this.invStepN = this.invSpanN;
  }

  /** Pack the exact Float32 grids once for both the road worker and the local cache.
   * Most fine cells share a surface. Negative sizes flag separate walkway samples. */
  snapshotGrade() {
    const { surface, lifts } = this.walks!;
    const cells = new Int32Array(this.refinedCells.size * 2);
    let length = 0, i = 0;
    for (const [key, patch] of this.refinedCells) {
      const shared = surface.refinedCells.get(key) === patch;
      cells[i++] = key;
      cells[i++] = shared ? patch.cols : -patch.cols;
      length += patch.heights.length * (shared ? 1 : 2);
    }
    const samples = new Float32Array(length);
    let offset = 0;
    for (const [key, patch] of this.refinedCells) {
      samples.set(patch.heights, offset);
      offset += patch.heights.length;
      const walk = surface.refinedCells.get(key)!;
      if (walk !== patch) {
        samples.set(walk.heights, offset);
        offset += walk.heights.length;
      }
    }
    return {
      meta: this.meta, cols: this.cols, rows: this.rows, heights: this.heights,
      walkway: surface.heights, lifts, cells, samples, designed: this.designed,
      waterBedMask: this.waterBedMask, tracks: this.tracks, railProfile: this.railProfile,
      roadBridges: this.roadBridges,
    };
  }

  /** Restore on a freshly cropped grid, keeping the untouched survey for surveyAt().
   * The worker also receives the normals already computed for the ground mesh. */
  restoreGrade(data: GradedTerrain, pavement: PavementIndex, normals?: Float32Array): void {
    const { cells, samples, cols, rows } = data;
    if (cols !== this.cols || rows !== this.rows || cells.length % 2 || data.heights.length !== cols * rows ||
        data.walkway.length !== cols * rows) throw new Error("Incompatible terrain dimensions");
    const surface = new Terrain(this.meta, cols, rows, data.walkway);
    const patches = new Map<number, Terrain>();
    let offset = 0;
    for (let i = 0; i < cells.length; i += 2) {
      const key = cells[i], size = Math.abs(cells[i + 1]);
      const minE = this.meta.minE + (key % cols) * this.stepE;
      const minN = this.meta.minN + Math.floor(key / cols) * this.stepN;
      const meta = { ...this.meta, minE, minN, maxE: minE + this.stepE, maxN: minN + this.stepN, cols: size, rows: size };
      const read = () => {
        const start = offset;
        offset += size * size;
        return new Terrain(meta, size, size, samples.subarray(start, offset));
      };
      const patch = read();
      patches.set(key, patch);
      surface.refinedCells.set(key, cells[i + 1] > 0 ? patch : read());
    }
    if (offset !== samples.length) throw new Error("Incomplete terrain samples");
    if (this.heights !== data.heights) {
      this.lidarHeights = this.heights.slice();
      this.heights.set(data.heights);
    }
    this.waterBedMask = data.waterBedMask;
    this.tracks = data.tracks;
    this.railProfile = data.railProfile;
    this.roadBridges = data.roadBridges;
    this.walks = { surface, pavement, lifts: data.lifts };
    surface.designed = this.designed = data.designed;
    for (const [key, patch] of patches) this.refinedCells.set(key, patch);
    this.syncRefinedGrid();
    surface.syncRefinedGrid();
    if (normals) this.bindGroundNormals(normals);
  }

  /** Full normal buffer of the rendered mesh, including all refined cells. */
  groundNormals(): Float32Array {
    if (!this.vertexNormals) throw new Error("Build the ground before requesting mesh normals");
    return new Float32Array(this.vertexNormals.buffer);
  }

  private bindGroundNormals(normals: Float32Array): void {
    // buildGroundGroup writes fine vertices in row-major order, after the coarse grid.
    let at = this.cols * this.rows * 3;
    this.vertexNormals = normals.subarray(0, at);
    for (const patch of this.refinedGrid ?? []) {
      if (!patch) continue;
      const end = at + patch.heights.length * 3;
      patch.vertexNormals = normals.subarray(at, end);
      at = end;
    }
  }

  restoreWater(lakeHeights: Map<string, number>, before?: Float32Array): WaterTerrainInfo {
    return { lakeHeights, preCarveHeights: before,
      preCarveHeightAt: (e, n) => this.sampleHeights(before ?? this.heights, e, n) };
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

  /** Direct read-only view of the grid height array (matching `r * cols + c`). */
  getRawHeights(): Float32Array {
    return this.heights;
  }

  /** Direct read-only view of the precomputed vertex normals (stride 3, lazily populated for coarse grids). */
  getVertexNormals(): Float32Array {
    return this.vertexNormals ?? this.ensureCoarseNormals();
  }

  /** Direct read-only view of already-cached vertex normals without triggering coarse fallback on a sub-patch. */
  getCachedVertexNormals(): Float32Array | null {
    return this.vertexNormals;
  }

  /** Sync the flat O(1) `refinedGrid` array with `refinedCells` and invalidate cached normals. */
  syncRefinedGrid(): void {
    this.vertexNormals = null;
    if (this.refinedCells.size === 0) {
      this.refinedGrid = null;
      return;
    }
    const grid = this.refinedGrid ?? new Array<Terrain | undefined>(this.cols * this.rows);
    grid.fill(undefined);
    for (const [k, patch] of this.refinedCells) grid[k] = patch;
    this.refinedGrid = grid;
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
    if (h === this.heights && this.refinedGrid !== null) {
      const patch = this.refinedGrid[r0 * this.cols + c0];
      if (patch !== undefined) return patch.heightAt(east, north);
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

  /** Analytical central-difference normal (used to populate `vertexNormals` caches). */
  private computeNormalAt(east: number, north: number, out: THREE.Vector3): THREE.Vector3 {
    const eps = Math.max(this.stepE, this.stepN);
    const h = this.heightAt(east, north), crisp = this.isDesigned(east, north);
    const dhde = centralSlope(this.heightAt(east - eps, north), h, this.heightAt(east + eps, north), eps, crisp);
    const dhdn = centralSlope(this.heightAt(east, north - eps), h, this.heightAt(east, north + eps), eps, crisp);
    return out.set(-dhde, 1, dhdn).normalize();
  }

  /** Lazily populate coarse `vertexNormals` when `normalAt` is queried without `buildGroundGroup` (e.g. `walkwaySurface`). */
  private ensureCoarseNormals(): Float32Array {
    if (this.vertexNormals) return this.vertexNormals;
    const { cols, rows, stepE, stepN, heights: h, designed } = this;
    const normals = new Float32Array(cols * rows * 3);
    for (let r = 0; r < rows; r++) {
      const rPrev = r > 0 ? r - 1 : 0;
      const rNext = r < rows - 1 ? r + 1 : rows - 1;
      const invDN = 1 / Math.max(1e-4, (rNext - rPrev) * stepN);
      const rowOff = r * cols, rowPrev = rPrev * cols, rowNext = rNext * cols;
      for (let c = 0; c < cols; c++) {
        const idx = rowOff + c;
        const y = h[idx];
        const cPrev = c > 0 ? c - 1 : 0;
        const cNext = c < cols - 1 ? c + 1 : cols - 1;
        const invDE = 1 / Math.max(1e-4, (cNext - cPrev) * stepE);
        const crisp = designed?.[idx] === 1;
        const dhde = crisp ? centralSlope(h[rowOff + cPrev], y, h[rowOff + cNext], stepE, true) : (h[rowOff + cNext] - h[rowOff + cPrev]) * invDE;
        const dhdn = crisp ? centralSlope(h[rowPrev + c], y, h[rowNext + c], stepN, true) : (h[rowNext + c] - h[rowPrev + c]) * invDN;
        const invNLen = 1 / Math.sqrt(dhde * dhde + dhdn * dhdn + 1);
        const p3 = idx * 3;
        normals[p3] = -dhde * invNLen;
        normals[p3 + 1] = invNLen;
        normals[p3 + 2] = dhdn * invNLen;
      }
    }
    this.vertexNormals = normals;
    return normals;
  }

  /**
   * Surface unit normal in Three.js world space `(x = east, y = up, z = -north)`.
   * Uses O(1) barycentric interpolation over the exact precomputed vertex normals (zero extra `heightAt` queries).
   */
  normalAt(east: number, north: number, out = new THREE.Vector3()): THREE.Vector3 {
    if (this.isFlat) return out.set(0, 1, 0);
    const m = this.meta;
    if (east < m.minE) east = m.minE; else if (east > m.maxE) east = m.maxE;
    if (north < m.minN) north = m.minN; else if (north > m.maxN) north = m.maxN;

    const u = (east - m.minE) * this.invSpanE;
    const v = (north - m.minN) * this.invSpanN;
    const c0 = Math.min(this.cols - 2, Math.max(0, Math.floor(u)));
    const r0 = Math.min(this.rows - 2, Math.max(0, Math.floor(v)));
    if (this.refinedGrid !== null) {
      const patch = this.refinedGrid[r0 * this.cols + c0];
      if (patch !== undefined) {
        if (patch.vertexNormals !== null) return patch.normalAt(east, north, out);
        return this.computeNormalAt(east, north, out);
      }
    }
    const vn = this.vertexNormals ?? this.ensureCoarseNormals();
    const fx = u - c0, fy = v - r0;
    const cols = this.cols;
    const i00 = (r0 * cols + c0) * 3;
    const i10 = i00 + 3;
    const i01 = i00 + cols * 3;
    const i11 = i01 + 3;
    let nx: number, ny: number, nz: number;
    if (fx >= fy) {
      nx = vn[i00] + fx * (vn[i10] - vn[i00]) + fy * (vn[i11] - vn[i10]);
      ny = vn[i00 + 1] + fx * (vn[i10 + 1] - vn[i00 + 1]) + fy * (vn[i11 + 1] - vn[i10 + 1]);
      nz = vn[i00 + 2] + fx * (vn[i10 + 2] - vn[i00 + 2]) + fy * (vn[i11 + 2] - vn[i10 + 2]);
    } else {
      nx = vn[i00] + fx * (vn[i11] - vn[i01]) + fy * (vn[i01] - vn[i00]);
      ny = vn[i00 + 1] + fx * (vn[i11 + 1] - vn[i01 + 1]) + fy * (vn[i01 + 1] - vn[i00 + 1]);
      nz = vn[i00 + 2] + fx * (vn[i11 + 2] - vn[i01 + 2]) + fy * (vn[i01 + 2] - vn[i00 + 2]);
    }
    const inv = 1 / (Math.hypot(nx, ny, nz) || 1);
    return out.set(nx * inv, ny * inv, nz * inv);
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
    // Seagram Lots' streets take their level from the road and rail rules
    lots = lots.filter(({ id }) => !A09_ROAD_LOTS.has(id) && !A11_ROAD_LOTS.has(id) && !A22_MAIN.has(id));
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
    // The WCRI drives and the lots between Phillip and Lester climb with the hill the same way.
    const climbs = (id: string) => A22_LOT_IDS.has(id) || A21_LOT_IDS.has(id) || A23_LOT_IDS.has(id) || A05_SLOPED_LOTS.has(id) || A06_SLOPED_LOTS.has(id) || A04_LOT_IDS.has(id) || A07_LOT_IDS.has(id) || A08_LOT_IDS.has(id) || A09_LOT_IDS.has(id) || A10_LOT_IDS.has(id) || A11_LOT_IDS.has(id) || A12_LOT_IDS.has(id) || A13_LOT_IDS.has(id) || A14_LOT_IDS.has(id) || A15_LOT_IDS.has(id) || A16_LOT_IDS.has(id) || A17_LOT_IDS.has(id) || A18_LOT_IDS.has(id) || A19_LOT_IDS.has(id) || A20_LOT_IDS.has(id);
    const sloped = lots.map((lot, i) => lotInA01[i] || climbs(lot.id));
    const levels = { ...A05_LOT_LEVELS, ...a06LotLevels(this.parkingLift) };
    const ownLevel = (id: string) => id in levels || climbs(id);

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
      } else if (lots[idxs[0]].id in levels) {
        c0 = levels[lots[idxs[0]].id];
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
          // Any quad corner inside the ring is already within 0.5 * cellDiag < quadReach of the ring boundary.
          const touches = pointInRing(eMid, nMid, ring) || distSqToRing(eMid, nMid, ring) <= quadReach2;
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

  /** Bare ground from the survey, before any site was levelled. */
  surveyAt(east: number, north: number): number {
    return this.lidarAt(east, north);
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

      // Index samples in a flat 2D grid (16 m buckets) so each grid point only visits nearby samples.
      const sCell = 16;
      const invSCell = 1 / sCell;
      const gMinE = Math.floor(minX * invSCell);
      const gMaxE = Math.floor(maxX * invSCell);
      const gMinN = Math.floor(minY * invSCell);
      const gMaxN = Math.floor(maxY * invSCell);
      const gCols = Math.max(1, gMaxE - gMinE + 1);
      const gRows = Math.max(1, gMaxN - gMinN + 1);
      const gBuckets: (number[] | undefined)[] = new Array(gCols * gRows);
      for (let k = 0; k < nSamples; k++) {
        const gx = Math.max(0, Math.min(gCols - 1, Math.floor(sampleE[k] * invSCell) - gMinE));
        const gy = Math.max(0, Math.min(gRows - 1, Math.floor(sampleN[k] * invSCell) - gMinN));
        const gi = gy * gCols + gx;
        let b = gBuckets[gi];
        if (!b) { b = []; gBuckets[gi] = b; }
        b.push(k);
      }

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
            const gx0 = Math.max(0, Math.floor((east - radius) * invSCell) - gMinE);
            const gx1 = Math.min(gCols - 1, Math.floor((east + radius) * invSCell) - gMinE);
            const gy0 = Math.max(0, Math.floor((north - radius) * invSCell) - gMinN);
            const gy1 = Math.min(gRows - 1, Math.floor((north + radius) * invSCell) - gMinN);
            for (let gy = gy0; gy <= gy1; gy++) {
              const gRow = gy * gCols;
              for (let gx = gx0; gx <= gx1; gx++) {
                const bucket = gBuckets[gRow + gx];
                if (!bucket) continue;
                for (let bi = 0; bi < bucket.length; bi++) {
                  const k = bucket[bi];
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
              }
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
    const featherM = 6.0;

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
    for (let ai = 0; ai < bed.active.length; ai++) {
      const idx = bed.active[ai];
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
    const waterInfo = this.restoreWater(lakeHeights, rawH);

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
    // The highest pond of known level comes last, so that a lower one beside it takes nothing from its bank.
    const order = [...water.filter(w => w.level === undefined), ...water.filter(w => w.level !== undefined).sort((a, b) => a.level! - b.level!)];
    for (const wb of order) {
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

      // Ground below another pond of known level stays below it, however close the two lie
      const others = wb.level !== undefined ? order.filter((o) => o !== wb && o.level !== undefined) : [], wetElsewhere = (x: number, y: number) =>
        others.some((o) => pointInRing(x, y, o.footprint) && !(o.holes ?? []).some((h) => pointInRing(x, y, h)));

      // A lake of known level is carved right up to the edge of the map, or a wall of ground would stand there
      const known = wb.level !== undefined, rim = known ? 0 : 1, reach = known ? 5.2 : 3.5;
      const c0 = Math.max(rim, Math.floor((minX - reach - minE) * invSpanE));
      const c1 = Math.min(cols - 1 - rim, Math.ceil((maxX + reach - minE) * invSpanE));
      const r0 = Math.max(rim, Math.floor((minY - reach - minN) * invSpanN));
      const r1 = Math.min(rows - 1 - rim, Math.ceil((maxY + reach - minN) * invSpanN));

      if (!allInsideSafe && !known) {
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
        samples.push(waterInfo.preCarveHeightAt(ring[i][0], ring[i][1]));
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
      const waterY = (wb.level ?? samples[Math.floor(samples.length * 0.35)]) + 0.06;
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
            let d2 = distSqToRing(east, north, ring);
            if (known) for (const h of holes) d2 = Math.min(d2, distSqToRing(east, north, h));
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
            // A flat marsh beside the water lies a little above it, so that the water never stands higher than its bank.
            // The strip is wider than two cells of the ground, or lower ground behind it would pull the bank down.
            if (known && d2 < 5 * 5 && !wetElsewhere(east, north)) heights[idx] = Math.max(heights[idx], waterY + 0.18 * (1 - smoothstep((Math.sqrt(d2) - 3.2) / 1.8)));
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
      const banks = creekBanks(ww, waterInfo.preCarveHeightAt);
      const bankPad = halfW + 2.8;
      const bankPad2 = bankPad * bankPad;
      const invBank = 1 / 2.4;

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
            // The bed is level across and a little past the edge, or a rising bank would stick out of the water.
            // Beside paving it keeps its slope, or a grid square with one deep corner would tilt the walk.
            const middle = banks(ax + t * dx, ay + t * dy), cut = isPavedNear(east, north, 3.4) ? 0 : 1 - smoothstep((dist - halfW - 1.2) / 1.6), targetY = rawH[idx] - 0.48 * prof - Math.max(0, rawH[idx] - middle) * cut;
            if (heights[idx] > targetY) heights[idx] = targetY;
            const bm = prof * 0.85;
            if (bm > bedMask[idx]) bedMask[idx] = bm;
          }
        }
      }
    }

    this.waterBedMask = bedMask;
    this.preCarveHeightAt = waterInfo.preCarveHeightAt;
    // Refresh road-bridge endpoint elevations against the final graded banks.
    for (let i = 0; i < this.roadBridges.length; i++) {
      const br = this.roadBridges[i];
      br.y0 = this.heightAt(br.ax, br.ay) + br.yOffset;
      br.y1 = this.heightAt(br.bx, br.by) + br.yOffset;
    }
    return waterInfo;
  }

  /** Let people walk over a footbridge whose deck is drawn with the park around it. */
  addDeck(a: Vec2, b: Vec2, halfW: number, y0: number, y1: number): void {
    const dx = b[0] - a[0], dy = b[1] - a[1];
    this.roadBridges.push({ ax: a[0], ay: a[1], bx: b[0], by: b[1], dx, dy, invL2: 1 / (dx * dx + dy * dy), halfW, yOffset: 0, y0, y1 });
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
    const { cols, rows, stepE, stepN, invSpanE, invSpanN } = this;
    const grid = this.heights.slice();
    const weights = new Float32Array(cols * rows);
    const active: number[] = [];
    const road = mode === "road";
    const radius = road ? 28 : 18;
    const invRadius = 1 / radius;
    const diagonal = Math.hypot(stepE, stepN);
    for (let pi = 0; pi < paths.length; pi++) {
      const p = paths[pi];
      if (p.bridge || !(road ? isAnyRoad(p.kind) : isPavedWalk(p))) continue;
      const through = road || p.kind === "cycleway" || p.surface === "asphalt";
      const half = pathHalfWidth(p) + (through ? 0.3 : 0.15);
      const reach = half + diagonal;
      const reach2 = reach * reach;
      const priority = p.kind === "cycleway" ? 8 : p.surface === "asphalt" ? 6 : p.kind === "sidewalk" || p.kind === "arterial" ? 4 : 1;
      const pts = p.points;
      for (let i = 1; i < pts.length; i++) {
        const x = pts[i - 1][0], y = pts[i - 1][1], ex = pts[i][0], ey = pts[i][1];
        const dxSeg = ex - x, dySeg = ey - y;
        const len = Math.hypot(dxSeg, dySeg);
        if (len < 0.1) continue;
        const invLen = 1 / len;
        const u = dxSeg * invLen, v = dySeg * invLen;
        const c0 = Math.max(0, Math.floor(((x < ex ? x : ex) - reach - minE) * invSpanE));
        const c1 = Math.min(cols - 1, Math.ceil(((x > ex ? x : ex) + reach - minE) * invSpanE));
        const r0 = Math.max(0, Math.floor(((y < ey ? y : ey) - reach - minN) * invSpanN));
        const r1 = Math.min(rows - 1, Math.ceil(((y > ey ? y : ey) + reach - minN) * invSpanN));
        const count = Math.max(2, Math.ceil(len));
        const ds = len / count;
        const invDs = count / len;
        const samples = new Float64Array(count + 1);
        for (let k = 0; k <= count; k++) samples[k] = this.heightAt(x + k * ds * u, y + k * ds * v);
        const weightNum = priority * (len < 6 ? len / 6 : 1);
        for (let r = r0; r <= r1; r++) {
          const n = minN + r * stepN;
          const dn = n - y;
          const rowOff = r * cols;
          for (let c = c0; c <= c1; c++) {
            const e = minE + c * stepE;
            const de = e - x;
            const s = de * u + dn * v;
            const end = s < 0 ? -s : s > len ? s - len : 0;
            const perp = de * v - dn * u;
            const dist2 = end * end + perp * perp;
            if (dist2 > reach2) continue;

            // Local linear fit along the centreline. This preserves a steady hill
            // while filtering short undulations and gives both sides the same elevation.
            let w = 0, sx = 0, sy = 0, sxx = 0, sxy = 0;
            const first = Math.max(0, Math.ceil((s - radius) * invDs));
            const last = Math.min(count, Math.floor((s + radius) * invDs));
            for (let k = first; k <= last; k++) {
              const d = k * ds - s;
              const ur = d * invRadius;
              const om = 1 - ur * ur;
              const a = om * om;
              const sv = samples[k];
              w += a; sx += a * d; sy += a * sv;
              sxx += a * d * d; sxy += a * d * sv;
            }
            if (w <= 1e-8) continue;
            const denom = w * sxx - sx * sx;
            const slope = (w * sxy - sx * sy) / (denom > 1e-8 ? denom : 1e-8);
            const grade = through ? (slope < -0.08 ? -0.08 : slope > 0.08 ? 0.08 : slope) : slope;
            const target = (sy - grade * sx) / w;
            const weight = weightNum / (1 + dist2 + end * end);
            const idx = rowOff + c;
            const prev = weights[idx];
            if (prev === 0) active.push(idx);
            const total = prev + weight;
            grid[idx] += (target - grid[idx]) * weight / total;
            weights[idx] = total;
          }
        }
      }
    }
    return { grid, weights, active };
  }

  /** Grade the roadbed itself so asphalt, curbs, markings and crossings stay together. */
  private smoothRoads(paths: Path[], pavement: PavementIndex): void {
    const { grid, active } = this.fitPavementGrade(paths, "road");
    const diagonal = Math.hypot(this.stepE, this.stepN);
    for (let ai = 0; ai < active.length; ai++) {
      const idx = active[ai];
      const e = this.meta.minE + (idx % this.cols) * this.stepE;
      const n = this.meta.minN + Math.floor(idx / this.cols) * this.stepN;
      const road = pavement.nearestPathMask(e, n, MASK_ANY_ROAD, 12);
      if (!road) continue;
      // A diagonal grid edge can pull the curb up from over 4 m away. Carry
      // the grade through supporting vertices before tapering into the lawn.
      const blend = 1 - smoothstep((road.dist - road.halfW - diagonal + 1) / 1.3);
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
    const { grid, weights, active } = this.fitPavementGrade(paths, "walk");
    const shoulders = this.finishCorridors(paths, pavement, grid, weights, active);
    // Level the triangles supporting each UWP sill across the whole door.
    // Ease back to the fitted grade on the sides and down the ramp.
    for (const { door: [e, n], normal: [u, v], depth } of Object.values(residences)) {
      const level = this.sampleHeights(grid, e, n);
      const col = Math.round((e - this.meta.minE) * this.invSpanE);
      const row = Math.round((n - this.meta.minN) * this.invSpanN);
      for (let y = Math.max(0, row - 3); y <= Math.min(this.rows - 1, row + 3); y++) {
        for (let x = Math.max(0, col - 3); x <= Math.min(this.cols - 1, col + 3); x++) {
          const idx = y * this.cols + x;
          if (weights[idx] === 0) continue;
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
    for (let ai = 0; ai < active.length; ai++) {
      const idx = active[ai];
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

  /** The levels of the areas come after the creeks and can lift their banks into the water. Cut those stretches free again. */
  clearCreeks(waterways: Waterway[]): void {
    const before = this.preCarveHeightAt, pavement = this.walks?.pavement; if (this.isFlat || !before || !pavement) return;
    const { cols, rows, stepE, stepN, heights } = this, { minE, minN } = this.meta, surface = this.walks!.surface, touched = new Set<number>();
    // The cut fades out before any paving: 0 within a metre of it, 1 from three metres on
    const clear = (e: number, n: number): number => {
      const near = (pad: number) => pavement.inPathMask(e, n, MASK_ALL_PATHS, pad) || pavement.inParking(e, n);
      if (near(1)) return 0; if (!near(3)) return 1;
      let low = 1, high = 3; for (let i = 0; i < 7; i++) { const pad = (low + high) / 2; if (near(pad)) high = pad; else low = pad; }
      return smoothstep((low - 1) / 2);
    };
    const cuts: ((e: number, n: number, ground: number) => number)[] = [];
    for (const creek of waterways) {
      if (creek.tunnel) continue;
      const half = creekHalf(creek), wide = half + 3.4, banks = creekBanks(creek, before);
      const paved = (e: number, n: number) => pavement.inPathMask(e, n, MASK_ALL_PATHS, half + 3.5) || pavement.inParking(e, n);
      creek.points.forEach((q, i) => {
        if (!i) return; const p = creek.points[i - 1], l = Math.hypot(q[0] - p[0], q[1] - p[1]), count = Math.ceil(l); if (l < 0.5) return;
        const u = (q[0] - p[0]) / l, v = (q[1] - p[1]) / l, at = (s: number, side: number): Vec2 => [p[0] + u * s - v * side, p[1] + v * s + u * side];
        const high = Array.from({ length: count + 1 }, (_, k) => { const s = l * k / count, m = at(s, 0); return m[0] > this.meta.minE && m[0] < this.meta.maxE && m[1] > this.meta.minN && m[1] < this.meta.maxN && !paved(...m) && [-0.8, -0.4, 0, 0.4, 0.8].some(t => this.heightAt(...at(s, t * half)) > banks(...m) - 0.12); });
        for (let k = 0; k <= count; k++) {
          if (!high[k]) continue;
          let end = k; while (high.slice(end + 1, end + 5).some(Boolean)) end++;
          const from = l * k / count - 3.5, to = l * end / count + 3.5; k = end;
          cuts.push((e, n, ground) => {
            const s = (e - p[0]) * u + (n - p[1]) * v, side = Math.abs((n - p[1]) * u - (e - p[0]) * v), middle = at(Math.max(0, Math.min(l, s)), 0);
            const part = (1 - smoothstep((side - half - 0.3) / 3)) * smoothstep(Math.min(s - from, to - s) / 2.5);
            return part > 0 ? Math.max(0, ground - (banks(...middle) - 0.48)) * part : 0;
          });
          const ends = [at(from, -wide), at(to, -wide), at(to, wide), at(from, wide)], col = (e: number) => Math.floor((e - minE) / stepE), row = (n: number) => Math.floor((n - minN) / stepN);
          for (let r = Math.max(0, row(Math.min(...ends.map(c => c[1])))); r <= Math.min(rows - 2, row(Math.max(...ends.map(c => c[1])))); r++) for (let c = Math.max(0, col(Math.min(...ends.map(c => c[0])))); c <= Math.min(cols - 2, col(Math.max(...ends.map(c => c[0])))); c++) touched.add(r * cols + c);
        }
      });
    }
    if (!cuts.length) return;
    // Stretches overlap where the creek bends, so the deepest cut counts
    const lower = (e: number, n: number, ground: number): number => { const deep = Math.max(...cuts.map(cut => cut(e, n, ground))); return deep > 0 ? ground - deep * clear(e, n) : ground; };
    // Cut into the squares themselves. A new zone would drop the fine ground of every path that only partly crosses it.
    const DIV = 14, corners = new Map<number, [number, number]>();
    for (const k of touched) {
      const c = k % cols, r = (k - c) / cols, e0 = minE + c * stepE, n0 = minN + r * stepN;
      for (const q of [k, k + 1, k + cols, k + cols + 1]) if (!corners.has(q)) { const e = minE + (q % cols) * stepE, n = minN + Math.floor(q / cols) * stepN; corners.set(q, [lower(e, n, heights[q]), lower(e, n, surface.heights[q])]); }
      const fine = (grid: Terrain): Terrain | null => {
        const had = grid.refinedCells.get(k), size = had?.cols ?? DIV + 1, out = new Float32Array(size * size), a = grid.heights[k], b = grid.heights[k + 1], d = grid.heights[k + cols], f = grid.heights[k + cols + 1]; let moved = false;
        for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
          const u = i / (size - 1), v = j / (size - 1), ground = had ? had.heights[j * size + i] : u >= v ? a + u * (b - a) + v * (f - b) : a + u * (f - d) + v * (d - a);
          const y = out[j * size + i] = lower(e0 + u * stepE, n0 + v * stepN, ground); if (y < ground - 1e-4) moved = true;
        }
        return moved ? new Terrain({ ...this.meta, minE: e0, minN: n0, maxE: e0 + stepE, maxN: n0 + stepN, cols: size, rows: size }, size, size, out) : null;
      };
      const shared = this.refinedCells.get(k) === surface.refinedCells.get(k), patch = fine(this), walk = shared ? patch : fine(surface);
      if (patch) this.refinedCells.set(k, patch); if (walk) surface.refinedCells.set(k, walk);
      // Both grids refine the same squares
      if (patch && !walk && !surface.refinedCells.has(k)) surface.refinedCells.set(k, patch);
    }
    for (const [k, [y, walk]] of corners) { heights[k] = y; surface.heights[k] = walk; }
    this.syncRefinedGrid(); surface.syncRefinedGrid(); this.lotSurfaces.clear(); this.buildingStatsCache = new WeakMap();
  }

  /**
   * Set finished levels over a site. Ground inside a zone takes its level, up
   * to the drawn edge. Ground between zones eases from one edge to the next.
   * The 2 m grid carries this where it can; a finer patch replaces any cell
   * that would otherwise bend a pad or cut the corner of a retaining wall.
   */
  gradeSite(zones: GradeZone[], eases: (x: number, z: number) => boolean): void {
    const task = this.prepareSiteGrade(zones, eases);
    if (!task) return;
    task.stepCells(0, task.cellCount);
    task.finish();
  }

  /** Cooperative async version of `gradeSite` that yields between cell batches so the browser never freezes. */
  async gradeSiteAsync(
    zones: GradeZone[],
    eases: (x: number, z: number) => boolean,
    onProgress?: (fraction: number) => Promise<void> | void,
  ): Promise<void> {
    const task = this.prepareSiteGrade(zones, eases);
    if (!task) return;
    const total = task.cellCount;
    const chunk = 1200;
    let lastYield = performance.now();
    for (let i = 0; i < total; i += chunk) {
      task.stepCells(i, Math.min(total, i + chunk));
      const now = performance.now();
      if (now - lastYield >= 32 || i + chunk >= total) {
        await onProgress?.(Math.min(1, (i + chunk) / Math.max(1, total)));
        await new Promise(resolve => setTimeout(resolve, 0));
        lastYield = performance.now();
      }
    }
    task.finish();
  }

  private prepareSiteGrade(zones: GradeZone[], eases: (x: number, z: number) => boolean) {
    if (this.isFlat || !this.walks) return null;
    const { cols, rows, heights, stepE, stepN } = this, { minE, minN } = this.meta;
    const vertCount = cols * rows;
    const oldHeights = heights.slice();
    const old = new Terrain(this.meta, cols, rows, oldHeights);
    for (const [k, patch] of this.refinedCells) old.refinedCells.set(k, patch);
    old.syncRefinedGrid();
    const reach = 9, soften = 2.5, soften2 = soften * soften, tolerance = 0.012;
    const invStepE = 1 / stepE, invStepN = 1 / stepN;

    // Precompute per-zone bounding boxes, arities, and hold radii in site space so hot loops skip distant rings.
    const nZones = zones.length;
    const zMinX = new Float64Array(nZones), zMaxX = new Float64Array(nZones);
    const zMinZ = new Float64Array(nZones), zMaxZ = new Float64Array(nZones);
    const zHolds = new Float64Array(nZones);
    const zHolds2 = new Float64Array(nZones);
    const zUsesGround = new Uint8Array(nZones);
    const zIsConst = new Uint8Array(nZones);
    const zConstVal = new Float64Array(nZones);
    const zIsRect = new Uint8Array(nZones);
    const zEdgeStart = new Int32Array(nZones);
    const zEdgeEnd = new Int32Array(nZones);
    let totalEdges = 0;
    for (let i = 0; i < nZones; i++) totalEdges += zones[i].ring.length;
    const zEdges = new Float64Array(totalEdges * 8);
    let edgePtr = 0;
    for (let i = 0; i < nZones; i++) {
      const z = zones[i], ring = z.ring, rn = ring.length;
      let mnX = Infinity, mxX = -Infinity, mnZ = Infinity, mxZ = -Infinity;
      zEdgeStart[i] = edgePtr;
      let rectOk = rn === 4;
      for (let j = 0; j < rn; j++) {
        const curr = ring[j];
        const prev = ring[j === 0 ? rn - 1 : j - 1];
        const ax = prev[0], ay = prev[1], bx = curr[0], by = curr[1];
        if (bx < mnX) mnX = bx; if (bx > mxX) mxX = bx;
        if (by < mnZ) mnZ = by; if (by > mxZ) mxZ = by;
        const dx = bx - ax, dy = by - ay;
        const l2 = dx * dx + dy * dy;
        zEdges[edgePtr] = ax;
        zEdges[edgePtr + 1] = ay;
        zEdges[edgePtr + 2] = dx;
        zEdges[edgePtr + 3] = dy;
        zEdges[edgePtr + 4] = l2 > 0 ? 1 / l2 : 0;
        zEdges[edgePtr + 5] = bx;
        zEdges[edgePtr + 6] = by;
        zEdges[edgePtr + 7] = ay !== by ? (ax - bx) / (ay - by) : 0;
        edgePtr += 8;
        if (rectOk && ((ax === bx) === (ay === by))) rectOk = false;
      }
      zEdgeEnd[i] = edgePtr;
      zMinX[i] = mnX; zMaxX[i] = mxX; zMinZ[i] = mnZ; zMaxZ[i] = mxZ;
      if (rectOk && mnX < mxX && mnZ < mxZ) zIsRect[i] = 1;
      const hd = z.holds ?? 0;
      zHolds[i] = hd;
      zHolds2[i] = hd * hd;
      zUsesGround[i] = z.level.length >= 3 ? 1 : 0;
      if (z.level.length === 0) {
        zIsConst[i] = 1;
        zConstVal[i] = z.level(0, 0, 0);
      }
    }

    // Inline affine toSite constants (matches a05Site.toSite bit-for-bit without tuple allocations).
    const TO_SXX = 0.889758 / 0.99304, TO_SXY = 0.446429 / 0.99304;
    const TO_SZX = 0.444881 / 0.99304, TO_SZY = -0.892859 / 0.99304;

    // Index the zones near each node (only nodes inside ring or within reach + cell diagonal of an edge).
    // Track exact edge-AABB hold/non-hold presence separately in O(1) bitmasks so refinement thresholds
    // and verge-cell retention match the reference implementation bit-for-bit without bloating nearby lists.
    const nearbyArr: (number[] | undefined)[] = new Array(vertCount);
    const nearbyKeys: number[] = [];
    const seenStamp = new Int32Array(vertCount);
    const aabbFlags = new Uint8Array(vertCount); // bit 1 = non-hold zone, bit 2 = hold zone
    const edgePad = reach + Math.hypot(stepE, stepN) + 0.5;
    const edgePad2 = edgePad * edgePad;
    for (let i = 0; i < nZones; i++) {
      const ring = zones[i].ring;
      const rn = ring.length;
      if (rn < 3) continue;
      const stamp = i + 1;
      const flagBit = zHolds[i] > 0 ? 2 : 1;
      let loE = Infinity, hiE = -Infinity, loN = Infinity, hiN = -Infinity;
      const siteEnds = new Float64Array(rn * 2);
      for (let j = 0; j < rn; j++) {
        const en = site(ring[j][0], ring[j][1]);
        siteEnds[j * 2] = en[0]; siteEnds[j * 2 + 1] = en[1];
        if (en[0] < loE) loE = en[0]; if (en[0] > hiE) hiE = en[0];
        if (en[1] < loN) loN = en[1]; if (en[1] > hiN) hiN = en[1];
      }
      const addNode = (k: number) => {
        aabbFlags[k] |= flagBit;
        if (seenStamp[k] === stamp) return;
        seenStamp[k] = stamp;
        let list = nearbyArr[k];
        if (!list) { list = []; nearbyArr[k] = list; nearbyKeys.push(k); }
        list.push(i);
      };
      for (let j = 0; j < rn; j++) {
        const jNext = (j + 1) % rn;
        const ax = siteEnds[j * 2], ay = siteEnds[j * 2 + 1];
        const bx = siteEnds[jNext * 2], by = siteEnds[jNext * 2 + 1];
        const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy;
        const invL2 = l2 > 1e-8 ? 1 / l2 : 0;
        const c0 = Math.max(1, Math.floor((Math.min(ax, bx) - reach - minE) * invStepE));
        const c1 = Math.min(cols - 3, Math.ceil((Math.max(ax, bx) + reach - minE) * invStepE));
        const r0 = Math.max(1, Math.floor((Math.min(ay, by) - reach - minN) * invStepN));
        const r1 = Math.min(rows - 3, Math.ceil((Math.max(ay, by) + reach - minN) * invStepN));
        for (let r = r0; r <= r1; r++) {
          const north = minN + r * stepN;
          const rowOff = r * cols;
          const dny = north - ay;
          for (let c = c0; c <= c1; c++) {
            const k = rowOff + c;
            aabbFlags[k] |= flagBit;
            if (seenStamp[k] === stamp) continue;
            const east = minE + c * stepE;
            let t = invL2 ? ((east - ax) * dx + dny * dy) * invL2 : 0;
            if (t < 0) t = 0; else if (t > 1) t = 1;
            const ex = east - (ax + t * dx), ey = north - (ay + t * dy);
            if (ex * ex + ey * ey <= edgePad2) addNode(k);
          }
        }
      }
      const ic0 = Math.max(0, Math.floor((loE - minE) * invStepE));
      const ic1 = Math.min(cols - 1, Math.floor((hiE - minE) * invStepE));
      const ir0 = Math.max(0, Math.floor((loN - minN) * invStepN));
      const ir1 = Math.min(rows - 1, Math.floor((hiN - minN) * invStepN));
      for (let r = ir0; r <= ir1; r++) {
        const north = minN + r * stepN;
        const rowOff = r * cols;
        const ny = north - 55.2698;
        for (let c = ic0; c <= ic1; c++) {
          const k = rowOff + c;
          if (seenStamp[k] === stamp) continue;
          const ex = minE + c * stepE + 80.7877;
          const sx = TO_SXX * ex + TO_SXY * ny;
          const sz = TO_SZX * ex + TO_SZY * ny;
          if (sx >= zMinX[i] && sx <= zMaxX[i] && sz >= zMinZ[i] && sz <= zMaxZ[i] && pointInRing(sx, sz, ring)) {
            addNode(k);
          }
        }
      }
    }

    const insideList = (x: number, z: number, list: number[]): number => {
      for (let m = 0; m < list.length; m++) {
        const i = list[m];
        if (x < zMinX[i] || x > zMaxX[i] || z < zMinZ[i] || z > zMaxZ[i]) continue;
        if (pointInRing(x, z, zones[i].ring)) return i;
      }
      return -1;
    };

    // Solve the ground between the zones on the grid.
    const next = heights.slice();
    const freeList: number[] = [];
    const touchedArr = new Uint8Array(vertCount);
    const touchedList: number[] = [];
    const reach2 = reach * reach;
    for (let ni = 0; ni < nearbyKeys.length; ni++) {
      const k = nearbyKeys[ni];
      // Creek beds stay as they are. Their upper banks may carry the edge of a zone that asks for it, and a zone that keeps the bed's own level may refine it.
      const bed = this.waterBedMask?.[k] ?? 0;
      const list = nearbyArr[k]!;
      const c = k % cols, r = (k - c) / cols;
      const e = minE + c * stepE, n = minN + r * stepN;
      const ex = e + 80.7877, ny = n - 55.2698;
      const x = TO_SXX * ex + TO_SXY * ny;
      const z = TO_SZX * ex + TO_SZY * ny;
      const zi = insideList(x, z, list);
      if (bed && !(zi >= 0 && zones[zi].banks && (bed < 0.4 || zones[zi].banks === "bed"))) continue;
      if (zi >= 0) {
        next[k] = zIsConst[zi] ? zConstVal[zi] : zones[zi].level(x, z, zUsesGround[zi] ? old.heightAt(e, n) : 0);
        touchedArr[k] = 1;
        touchedList.push(k);
        continue;
      }
      // The grid square around a level lot carries its outer edge.
      let beside = -1;
      for (let m = 0; m < list.length; m++) {
        const i = list[m];
        const hd = zHolds[i];
        if (hd <= 0) continue;
        if (x < zMinX[i] - hd || x > zMaxX[i] + hd || z < zMinZ[i] - hd || z > zMaxZ[i] + hd) continue;
        if (distSqToRing(x, z, zones[i].ring) < zHolds2[i]) { beside = i; break; }
      }
      if (beside >= 0) {
        next[k] = zIsConst[beside] ? zConstVal[beside] : zones[beside].level(x, z, zUsesGround[beside] ? old.heightAt(e, n) : 0);
        touchedArr[k] = 1;
        touchedList.push(k);
      } else if (eases(x, z)) {
        for (let m = 0; m < list.length; m++) {
          const i = list[m];
          if (zHolds[i] > 0) continue;
          if (x < zMinX[i] - reach || x > zMaxX[i] + reach || z < zMinZ[i] - reach || z > zMaxZ[i] + reach) continue;
          if (distSqToRing(x, z, zones[i].ring) < reach2) { freeList.push(k); break; }
        }
      }
    }
    const free = new Int32Array(freeList);
    for (let pass = 0; pass < 160; pass++) {
      for (let m = 0; m < free.length; m++) {
        const k = free[m];
        next[k] += 1.6 * ((next[k - 1] + next[k + 1] + next[k - cols] + next[k + cols]) * 0.25 - next[k]);
      }
    }
    for (let m = 0; m < free.length; m++) {
      const k = free[m];
      if (!touchedArr[k]) { touchedArr[k] = 1; touchedList.push(k); }
    }

    // Close to a zone, meet its level exactly at the drawn edge.
    const levelNode = (e: number, n: number, list: number[]): number => {
      const ex = e + 80.7877, ny = n - 55.2698;
      const x = TO_SXX * ex + TO_SXY * ny;
      const z = TO_SZX * ex + TO_SZY * ny;
      const zi = insideList(x, z, list);
      if (zi >= 0) {
        if (zIsConst[zi]) return zConstVal[zi];
        return zones[zi].level(x, z, zUsesGround[zi] ? old.heightAt(e, n) : 0);
      }
      const lawn = this.sampleHeights(next, e, n);
      let sum = lawn, weight = 1;
      let groundVal = NaN;
      for (let m = 0; m < list.length; m++) {
        const i = list[m];
        if (x < zMinX[i] - soften || x > zMaxX[i] + soften || z < zMinZ[i] - soften || z > zMaxZ[i] + soften) continue;
        const d2 = distSqToRing(x, z, zones[i].ring);
        if (d2 >= soften2) continue;
        const d = Math.sqrt(d2);
        const w = (soften / (d > 1e-4 ? d : 1e-4) - 1) ** 1.5;
        let zv: number;
        if (zIsConst[i]) zv = zConstVal[i];
        else {
          if (zUsesGround[i] && Number.isNaN(groundVal)) groundVal = old.heightAt(e, n);
          zv = zones[i].level(x, z, zUsesGround[i] ? groundVal : 0);
        }
        sum += w * zv;
        weight += w;
      }
      return sum / weight;
    };

    const surface = this.walks.surface;
    this.designed ??= new Uint8Array(vertCount);
    for (let ti = 0; ti < touchedList.length; ti++) {
      const k = touchedList[ti];
      const c = k % cols, r = (k - c) / cols;
      const h = levelNode(minE + c * stepE, minN + r * stepN, nearbyArr[k]!);
      heights[k] = h;
      surface.heights[k] = h;
      this.designed[k] = 1;
    }
    surface.designed = this.designed;

    const cellMark = new Uint8Array(vertCount);
    const cellList: number[] = [];
    for (let ti = 0; ti < touchedList.length; ti++) {
      const k = touchedList[ti];
      for (const cc of [k, k - 1, k - cols, k - cols - 1]) {
        if (cc >= 0 && cc < vertCount && !cellMark[cc]) {
          cellMark[cc] = 1;
          cellList.push(cc);
        }
      }
    }

    // Exact DIV = 14 refinement (100% identical terrain geometry to the reference).
    // Uses per-cell geometric culling, inline affine site-space steps, and fast-skip for constant interior cells.
    const DIV = 14;
    const size = DIV + 1;
    const invDiv = 1 / DIV;
    const zoneStamp = new Int32Array(nZones);
    let zStampCur = 0;
    const mergedList: number[] = [];
    const inZones: number[] = [];
    const softZones: number[] = [];
    const cellHalfDiag = Math.hypot(stepE, stepN) * 0.52;
    const cellHalfDiagSq = cellHalfDiag * cellHalfDiag;
    const cellSoftReach = cellHalfDiag + soften;
    const cellSoftReachSq = cellSoftReach * cellSoftReach;
    const dsxE = TO_SXX * stepE, dszE = TO_SZX * stepE;
    const dsxN = TO_SXY * stepN, dszN = TO_SZY * stepN;
    const processedCells = new Uint8Array(vertCount);
    const scratchFine = new Float32Array(size * size);
    let cellInEdges = new Float64Array(2048);
    let cellSoftEdges = new Float64Array(2048);
    const inEdgeOff = new Int32Array(nZones);
    const inEdgeEnd = new Int32Array(nZones);
    const softEdgeOff = new Int32Array(nZones);
    const softEdgeEnd = new Int32Array(nZones);
    const activeSoftZones: number[] = [];

    const stepCells = (startCi: number, endCi: number) => {
    for (let ci = startCi; ci < endCi; ci++) {
      const k = cellList[ci];
      const c = k % cols, r = (k - c) / cols;
      if (c >= cols - 1 || r >= rows - 1) continue;
      const k1 = k + 1, k2 = k + cols, k3 = k + cols + 1;
      const anyMoved =
        Math.abs(heights[k] - oldHeights[k]) > 1e-5 ||
        Math.abs(heights[k1] - oldHeights[k1]) > 1e-5 ||
        Math.abs(heights[k2] - oldHeights[k2]) > 1e-5 ||
        Math.abs(heights[k3] - oldHeights[k3]) > 1e-5;
      const cornerFlags = aabbFlags[k] | aabbFlags[k1] | aabbFlags[k2] | aabbFlags[k3];
      if (!anyMoved && (cornerFlags & 1) === 0) continue;
      processedCells[k] = 1;
      this.refinedCells.delete(k);
      surface.refinedCells.delete(k);

      if (!touchedArr[k] || !touchedArr[k1] || !touchedArr[k2] || !touchedArr[k3]) continue;

      // Deduplicate & sort zones from all 4 corners without Set/flatMap allocations.
      zStampCur++;
      mergedList.length = 0;
      const hasHold = (cornerFlags & 2) !== 0;
      for (const q of [k, k1, k2, k3]) {
        const lq = nearbyArr[q];
        if (!lq) continue;
        for (let m = 0; m < lq.length; m++) {
          const zi = lq[m];
          if (zoneStamp[zi] === zStampCur) continue;
          zoneStamp[zi] = zStampCur;
          mergedList.push(zi);
        }
      }
      if (mergedList.length === 0) continue;
      mergedList.sort((a, b) => a - b);

      const e0 = minE + c * stepE, n0 = minN + r * stepN;
      const ex0 = e0 + 80.7877, ny0 = n0 - 55.2698;
      const sx0 = TO_SXX * ex0 + TO_SXY * ny0;
      const sz0 = TO_SZX * ex0 + TO_SZY * ny0;

      // Site-space AABB & center of the 4 cell corners
      const sx10 = sx0 + dsxE, sz10 = sz0 + dszE;
      const sx01 = sx0 + dsxN, sz01 = sz0 + dszN;
      const sx11 = sx10 + dsxN, sz11 = sz10 + dszN;
      const cMinX = Math.min(sx0, sx10, sx01, sx11);
      const cMaxX = Math.max(sx0, sx10, sx01, sx11);
      const cMinZ = Math.min(sz0, sz10, sz01, sz11);
      const cMaxZ = Math.max(sz0, sz10, sz01, sz11);
      const midX = sx0 + 0.5 * (dsxE + dsxN);
      const midZ = sz0 + 0.5 * (dszE + dszN);

      // Exact geometric per-cell culling: exclude polygons that cannot touch this cell or its 2.5 m halo,
      // and stop scanning once a winning zone completely covers the cell.
      inZones.length = 0;
      softZones.length = 0;
      let soleZone = -1;
      for (let m = 0; m < mergedList.length; m++) {
        const zi = mergedList[m];
        if (zMaxX[zi] + soften < cMinX || zMinX[zi] - soften > cMaxX ||
            zMaxZ[zi] + soften < cMinZ || zMinZ[zi] - soften > cMaxZ) continue;
        const ring = zones[zi].ring;
        const midIn =
          midX >= zMinX[zi] && midX <= zMaxX[zi] && midZ >= zMinZ[zi] && midZ <= zMaxZ[zi] &&
          pointInRing(midX, midZ, ring);
        const d2 = distSqToRing(midX, midZ, ring);
        if (midIn && d2 > cellHalfDiagSq) {
          if (inZones.length === 0) soleZone = zi;
          else inZones.push(zi);
          break;
        }
        if (midIn || d2 <= cellHalfDiagSq) {
          inZones.push(zi);
          softZones.push(zi);
        } else if (d2 <= cellSoftReachSq) {
          softZones.push(zi);
        }
      }
      if (soleZone >= 0 && zIsConst[soleZone]) continue;
      if (soleZone < 0 && inZones.length === 0 && softZones.length === 0) continue;

      const oldPatch = old.refinedGrid ? old.refinedGrid[k] : undefined;
      const oh00 = oldHeights[k], oh10 = oldHeights[k1], oh01 = oldHeights[k2], oh11 = oldHeights[k3];
      const n00 = next[k], n10 = next[k1], n01 = next[k2], n11 = next[k3];
      const h00 = heights[k], h10 = heights[k1], h01 = heights[k2], h11 = heights[k3];
      const tol = hasHold ? 0.004 : tolerance;

      const oldHAt = (u: number, v: number): number => {
        if (oldPatch) return oldPatch.heightAt(e0 + u * stepE, n0 + v * stepN);
        return u >= v ? oh00 + u * (oh10 - oh00) + v * (oh11 - oh10) : oh00 + u * (oh11 - oh01) + v * (oh01 - oh00);
      };

      let off = 0;
      if (soleZone >= 0) {
        const fn = zones[soleZone].level;
        const usesG = zUsesGround[soleZone] !== 0;
        const d10 = h10 - h00, d11_10 = h11 - h10, d11_01 = h11 - h01, d01 = h01 - h00;
        for (let j = 0; j < size; j++) {
          const v = j * invDiv;
          const rowOff = j * size;
          const baseSx = sx0 + v * dsxN;
          const baseSz = sz0 + v * dszN;
          for (let i = 0; i < size; i++) {
            const u = i * invDiv;
            const h = fn(baseSx + u * dsxE, baseSz + u * dszE, usesG ? oldHAt(u, v) : 0);
            scratchFine[rowOff + i] = h;
            const flat = u >= v ? h00 + u * d10 + v * d11_10 : h00 + u * d11_01 + v * d01;
            const diff = h > flat ? h - flat : flat - h;
            if (diff > off) off = diff;
          }
        }
      } else {
        const nIn = inZones.length;
        // Pre-filter zone edges to ONLY those that can affect points inside this 3 m cell (exact geometric culling).
        let inEPtr = 0;
        const cMinXm = cMinX - 1e-6, cMinZm = cMinZ - 1e-6, cMaxZp = cMaxZ + 1e-6;
        for (let m = 0; m < nIn; m++) {
          const zi = inZones[m];
          inEdgeOff[m] = inEPtr;
          if (zIsRect[zi]) { inEdgeEnd[m] = inEPtr; continue; }
          const eStart = zEdgeStart[zi], eEnd = zEdgeEnd[zi];
          if (inEPtr + (eEnd - eStart) > cellInEdges.length) {
            const grown = new Float64Array(Math.max(cellInEdges.length * 2, inEPtr + (eEnd - eStart)));
            grown.set(cellInEdges.subarray(0, inEPtr));
            cellInEdges = grown;
          }
          for (let ep = eStart; ep < eEnd; ep += 8) {
            const ax = zEdges[ep], ay = zEdges[ep + 1], bx = zEdges[ep + 5], by = zEdges[ep + 6];
            if (ay === by) continue;
            if ((ay < cMinZm && by < cMinZm) || (ay > cMaxZp && by > cMaxZp) || (ax < cMinXm && bx < cMinXm)) continue;
            cellInEdges[inEPtr] = bx;
            cellInEdges[inEPtr + 1] = by;
            cellInEdges[inEPtr + 2] = ay;
            cellInEdges[inEPtr + 3] = zEdges[ep + 7];
            inEPtr += 4;
          }
          inEdgeEnd[m] = inEPtr;
        }
        activeSoftZones.length = 0;
        let softEPtr = 0;
        const sMinX = cMinX - soften - 1e-6, sMaxX = cMaxX + soften + 1e-6;
        const sMinZ = cMinZ - soften - 1e-6, sMaxZ = cMaxZ + soften + 1e-6;
        for (let m = 0; m < softZones.length; m++) {
          const zi = softZones[m];
          const eStart = zEdgeStart[zi], eEnd = zEdgeEnd[zi];
          if (softEPtr + (eEnd - eStart) > cellSoftEdges.length) {
            const grown = new Float64Array(Math.max(cellSoftEdges.length * 2, softEPtr + (eEnd - eStart)));
            grown.set(cellSoftEdges.subarray(0, softEPtr));
            cellSoftEdges = grown;
          }
          const startOff = softEPtr;
          for (let ep = eStart; ep < eEnd; ep += 8) {
            const ax = zEdges[ep], ay = zEdges[ep + 1], bx = zEdges[ep + 5], by = zEdges[ep + 6];
            if ((ax < sMinX && bx < sMinX) || (ax > sMaxX && bx > sMaxX) ||
                (ay < sMinZ && by < sMinZ) || (ay > sMaxZ && by > sMaxZ)) continue;
            cellSoftEdges[softEPtr] = ax;
            cellSoftEdges[softEPtr + 1] = ay;
            cellSoftEdges[softEPtr + 2] = zEdges[ep + 2];
            cellSoftEdges[softEPtr + 3] = zEdges[ep + 3];
            cellSoftEdges[softEPtr + 4] = zEdges[ep + 4];
            softEPtr += 5;
          }
          if (softEPtr > startOff) {
            const idx = activeSoftZones.length;
            activeSoftZones.push(zi);
            softEdgeOff[idx] = startOff;
            softEdgeEnd[idx] = softEPtr;
          }
        }
        const nSoft = activeSoftZones.length;
        const d10 = h10 - h00, d11_10 = h11 - h10, d11_01 = h11 - h01, d01 = h01 - h00;
        const nd10 = n10 - n00, nd11_10 = n11 - n10, nd11_01 = n11 - n01, nd01 = n01 - n00;
        for (let j = 0; j < size; j++) {
          const v = j * invDiv;
          const rowOff = j * size;
          const baseSx = sx0 + v * dsxN;
          const baseSz = sz0 + v * dszN;
          for (let i = 0; i < size; i++) {
            const u = i * invDiv;
            const sx = baseSx + u * dsxE;
            const sz = baseSz + u * dszE;
            let h = NaN;
            for (let m = 0; m < nIn; m++) {
              const zi = inZones[m];
              if (sx < zMinX[zi] || sx > zMaxX[zi] || sz < zMinZ[zi] || sz > zMaxZ[zi]) continue;
              let inside = false;
              if (zIsRect[zi]) {
                inside = sx < zMaxX[zi] && sz < zMaxZ[zi];
              } else {
                for (let ei = inEdgeOff[m], ee = inEdgeEnd[m]; ei < ee; ei += 4) {
                  const by = cellInEdges[ei + 1], ay = cellInEdges[ei + 2];
                  if ((by > sz) !== (ay > sz) && sx < cellInEdges[ei] + (sz - by) * cellInEdges[ei + 3]) {
                    inside = !inside;
                  }
                }
              }
              if (inside) {
                h = zIsConst[zi] ? zConstVal[zi] : zones[zi].level(sx, sz, zUsesGround[zi] ? oldHAt(u, v) : 0);
                break;
              }
            }
            if (Number.isNaN(h)) {
              const lawn = u >= v ? n00 + u * nd10 + v * nd11_10 : n00 + u * nd11_01 + v * nd01;
              if (nSoft === 0) {
                h = lawn;
              } else {
                let sum = lawn, weight = 1, gVal = NaN;
                for (let m = 0; m < nSoft; m++) {
                  const zi = activeSoftZones[m];
                  if (sx < zMinX[zi] - soften || sx > zMaxX[zi] + soften || sz < zMinZ[zi] - soften || sz > zMaxZ[zi] + soften) continue;
                  let d2 = Infinity;
                  for (let ei = softEdgeOff[m], ee = softEdgeEnd[m]; ei < ee; ei += 5) {
                    const ax = cellSoftEdges[ei], ay = cellSoftEdges[ei + 1];
                    const dx = cellSoftEdges[ei + 2], dy = cellSoftEdges[ei + 3];
                    const invL2 = cellSoftEdges[ei + 4];
                    let t = invL2 > 0 ? ((sx - ax) * dx + (sz - ay) * dy) * invL2 : 0;
                    if (t < 0) t = 0; else if (t > 1) t = 1;
                    const rx = sx - (ax + t * dx), ry = sz - (ay + t * dy);
                    const cur = rx * rx + ry * ry;
                    if (cur < d2) d2 = cur;
                  }
                  if (d2 >= soften2) continue;
                  const d = Math.sqrt(d2);
                  const w = (soften / (d > 1e-4 ? d : 1e-4) - 1) ** 1.5;
                  let zv: number;
                  if (zIsConst[zi]) zv = zConstVal[zi];
                  else {
                    if (zUsesGround[zi] && Number.isNaN(gVal)) gVal = oldHAt(u, v);
                    zv = zones[zi].level(sx, sz, zUsesGround[zi] ? gVal : 0);
                  }
                  sum += w * zv;
                  weight += w;
                }
                h = sum / weight;
              }
            }
            scratchFine[rowOff + i] = h;
            const flat = u >= v ? h00 + u * d10 + v * d11_10 : h00 + u * d11_01 + v * d01;
            const diff = h > flat ? h - flat : flat - h;
            if (diff > off) off = diff;
          }
        }
      }

      if (off < tol) continue;
      const fine = scratchFine.slice();
      const meta = { ...this.meta, minE: e0, minN: n0, maxE: e0 + stepE, maxN: n0 + stepN, cols: size, rows: size };
      const patch = new Terrain(meta, size, size, fine);
      this.refinedCells.set(k, patch);
      surface.refinedCells.set(k, patch);
    }
    };

    const finish = () => {
    // A patch shares its outer edge with the plainer cell next to it.
    for (const [k, patch] of this.refinedCells) {
      const div = patch.cols - 1;
      for (const [other, node] of [[k - cols, (i: number) => i], [k + cols, (i: number) => div * (div + 1) + i],
        [k - 1, (i: number) => i * (div + 1)], [k + 1, (i: number) => i * (div + 1) + div]] as [number, (i: number) => number][]) {
        if (!processedCells[k] && !(other >= 0 && other < vertCount && processedCells[other])) continue;
        if (this.refinedCells.get(other)?.cols === patch.cols) continue;
        const a = patch.heights[node(0)], b = patch.heights[node(div)];
        for (let i = 1; i < div; i++) patch.heights[node(i)] = a + (b - a) * i / div;
      }
    }
    this.syncRefinedGrid();
    surface.syncRefinedGrid();
    this.lotSurfaces.clear();
    this.buildingStatsCache = new WeakMap();
    };
    return { cellCount: cellList.length, stepCells, finish };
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
  private finishCorridors(paths: Path[], pavement: PavementIndex, grid: Float32Array, walks: Float32Array, walkActive: number[]) {
    const bed = this.fitPavementGrade(paths, "road");
    const { heights, cols, rows } = this;
    const shoulders = new Map<number, number>();
    const smoothJoins = (h: Float32Array, weights: Float32Array, active: number[]) => {
      const next = h.slice();
      const interior: number[] = [];
      for (let i = 0; i < active.length; i++) {
        const k = active[i];
        const c = k % cols;
        if (c !== 0 && c !== cols - 1 && k >= cols && k < h.length - cols &&
            weights[k - 1] > 0 && weights[k + 1] > 0 && weights[k - cols] > 0 && weights[k + cols] > 0) {
          interior.push(k);
        }
      }
      for (let pass = 0; pass < 5; pass++) {
        for (let i = 0; i < interior.length; i++) {
          const k = interior[i];
          next[k] = h[k] * 0.4 + (h[k - 1] + h[k + 1] + h[k - cols] + h[k + cols]) * 0.15;
        }
        h.set(next);
      }
    };
    smoothJoins(bed.grid, bed.weights, bed.active);
    smoothJoins(grid, walks, walkActive);
    const seen = new Uint8Array(heights.length);
    const visitKey = (k: number) => {
      if (seen[k]) return;
      seen[k] = 1;
      const c = k % cols, r = (k - c) / cols;
      if (!c || !r || c === cols - 1 || r === rows - 1 || this.waterBedMask?.[k]) return;
      const e = this.meta.minE + c * this.stepE, n = this.meta.minN + r * this.stepN;
      if (this.isUnderRoadBridge(e, n)) return;
      const road = bed.weights[k] > 0;
      const target = road ? bed.grid[k] : grid[k];
      // The path beside Westmount runs along the foot of a bank, which needs a deeper cut to lie level.
      const bank = e > -1060 && e < -615 && n > -180 && n < -95 && pavement.nearestPathMask(e, n, PATH_KIND_BIT.cycleway, 5);
      const limit = bank ? 1 : 0.25;
      const change = Math.max(-limit, Math.min(limit, target - heights[k]));
      if (!this.parkingLockedMask?.[k]) {
        if (!this.a05BuildingLock?.[k]) heights[k] += change;
        return;
      }
      // Only split where there is space for a separate verge. At a lot
      // entrance the road must meet the parking plane instead.
      if (Math.abs(change) < (road ? 0.035 : 0.07) || pavement.inParkingDeep(e, n, 1.5)) return;
      const near = pavement.nearestPathMask(e, n, road ? MASK_ANY_ROAD : MASK_WALKWAY, 12);
      if (!near || near.dist > near.halfW + 4.3) return;
      if (!pavement.nearestParkingEdge(near.cx, near.cy, near.halfW + 1.6)) {
        shoulders.set(k, change);
        grid[k] = heights[k];
      }
    };
    for (let i = 0; i < bed.active.length; i++) visitKey(bed.active[i]);
    for (let i = 0; i < walkActive.length; i++) visitKey(walkActive[i]);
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
    this.syncRefinedGrid();
    surface.syncRefinedGrid();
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
          samples.push([railDistance(e, n), this.heightAt(e, n)]);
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
    this.railProfile = { start, step, profile };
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
  private joinDistrictGrades(grid: Float32Array, weights: Float32Array, pavement: PavementIndex): void {
    const { cols, rows, heights, stepE, stepN } = this;
    const edge = new Map<number, number>();
    const shared: number[] = [];
    for (let idx = cols; idx < (rows - 1) * cols; idx++) {
      const isA01 = this.a01LotMask?.[idx] === 1;
      const hasW = weights[idx] > 0;
      if (!isA01 && !hasW) continue;
      const x = idx % cols;
      if (!x || x === cols - 1) continue;
      const e = this.meta.minE + x * stepE, n = this.meta.minN + Math.floor(idx / cols) * stepN;
      shared.push(idx);
      // Flat lots also lock supporting vertices just beyond their ring.
      // A sidewalk fit must never lift one corner of the lot.
      if (hasW && (!this.parkingLockedMask?.[idx] || isA01)) {
        const road = pavement.nearestPathMask(e, n, MASK_ANY_ROAD, 10);
        const w = road ? smoothstep((road.dist - road.halfW - 2.5) / 3) : 1;
        if (!pavement.inParking(e, n)) heights[idx] += w * (grid[idx] - heights[idx]);
      }
      if (isA01 && !pavement.inParkingDeep(e, n, 3)) edge.set(idx, heights[idx]);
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
        return { surface, lift: this.parkingLift, halfWidth: walk.halfW };
      }
      const lot = pavement.parkingIdAt(e, n);
      if (lot) return { surface: this.parkingSurface(lot), lift: this.parkingLift, halfWidth: Infinity };
      const road = pavement.nearestPathMask(e, n, MASK_ANY_ROAD, 8);
      if (road && road.dist <= road.halfW + 0.5) return { surface: this, lift: lifts[road.kind], halfWidth: Infinity };
    }
    return { surface: this, lift: this.isFlat ? 0.068 : 0.178, halfWidth: Infinity };
  }

  /**
   * Walking height follows the concrete grade and any elevated road bridge deck.
   * Given the level it is seen from, decks high above that are passed underneath.
   */
  surfaceHeightAt(east: number, north: number, from = Infinity): number {
    let y = this.heightAt(east, north);
    if (this.walks) {
      const { pavement, surface, lifts } = this.walks;
      const lotId = pavement.parkingIdAt(east, north);
      const rise = pavement.districtRiseAt?.(east, north);
      if (rise !== undefined || pavement.districtRiseAt) {
        // Beyond a squared-off end, the old round centreline mask can still
        // report pavement on the lawn. Trust the finished footprint here.
        y += rise !== undefined ? this.parkingLift + rise : pavement.turfRiseAt?.(east, north) ?? 0;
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
        if (deckY > y && deckY <= from + 1.2) y = deckY;
      }
    }
    const step = this.e5Stair?.height(east, north) ?? this.island?.height(east, north) ?? this.seagramStop?.height(east, north) ??
      this.a05Steps?.height(east, north, from) ?? this.millar?.height(east, north);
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
    const rGrid = this.refinedGrid;
    const epsN = Math.max(stepE, stepN);
    for (let r = 0; r < rows - 1; r++) {
      const row0 = r * cols;
      for (let c = 0; c < cols - 1; c++) {
        const sw = row0 + c;
        const patch = rGrid ? rGrid[sw] : this.refinedCells.get(sw);
        if (!patch) {
          quad(sw, cols);
          continue;
        }
        const base = vertex, div = patch.cols - 1, pCols = patch.cols;
        const invDiv2 = 1 / (div * div);
        const a0 = 3 * sw, a1 = a0 + 3, b0 = a0 + 3 * cols, b1 = b0 + 3;
        const c00r = colors[a0], c00g = colors[a0 + 1], c00b = colors[a0 + 2];
        const c10r = colors[a1], c10g = colors[a1 + 1], c10b = colors[a1 + 2];
        const c01r = colors[b0], c01g = colors[b0 + 1], c01b = colors[b0 + 2];
        const c11r = colors[b1], c11g = colors[b1 + 1], c11b = colors[b1 + 2];
        const pMinE = patch.meta.minE, pMinN = patch.meta.minN;
        const pStepE = patch.stepE, pStepN = patch.stepN;
        const pHeights = patch.heights;
        const crispCell = this.designed !== null &&
          (this.designed[sw] === 1 || this.designed[sw + 1] === 1 || this.designed[sw + cols] === 1 || this.designed[sw + cols + 1] === 1);
        for (let j = 0; j <= div; j++) {
          const n = pMinN + j * pStepN;
          const z = -n;
          const wj0 = div - j, wj1 = j;
          const pRow = j * pCols;
          for (let i = 0; i <= div; i++) {
            const e = pMinE + i * pStepE;
            const y = pHeights[pRow + i];
            const p = vertex++ * 3;
            positions[p] = e;
            positions[p + 1] = y;
            positions[p + 2] = z;
            const crisp = crispCell && this.isDesigned(e, n);
            const dhde = centralSlope(this.heightAt(e - epsN, n), y, this.heightAt(e + epsN, n), epsN, crisp);
            const dhdn = centralSlope(this.heightAt(e, n - epsN), y, this.heightAt(e, n + epsN), epsN, crisp);
            const invNL = 1 / Math.sqrt(dhde * dhde + dhdn * dhdn + 1);
            normals[p] = -dhde * invNL;
            normals[p + 1] = invNL;
            normals[p + 2] = dhdn * invNL;
            const wi0 = div - i, wi1 = i;
            colors[p] = ((c00r * wi0 + c10r * wi1) * wj0 + (c01r * wi0 + c11r * wi1) * wj1) * invDiv2;
            colors[p + 1] = ((c00g * wi0 + c10g * wi1) * wj0 + (c01g * wi0 + c11g * wi1) * wj1) * invDiv2;
            colors[p + 2] = ((c00b * wi0 + c10b * wi1) * wj0 + (c01b * wi0 + c11b * wi1) * wj1) * invDiv2;
            if (i < div && j < div) quad(base + pRow + i, pCols);
          }
        }
      }
    }
    this.bindGroundNormals(normals);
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
    geo.boundingSphere = new THREE.Box3().setFromArray(positions).getBoundingSphere(new THREE.Sphere());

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
