import type { Building, Entrance, Path, Railway, TerrainMeta, Vec2, WorldData } from "@wc/shared";
import {
  MASK_ANY_ROAD,
  MASK_ASPHALT_WALK,
  MASK_CONCRETE_WALK,
  MASK_WALKWAY,
  PATH_KIND_BIT,
  PavementIndex,
  adjustParkingLotsForSidewalks,
  connectParkingLotsToRoads,
  pointInRing,
} from "./pavement";
import { StepIndex, type StepSurface } from "./stepSurfaces";
import { turfRise } from "./turfEdge";

export interface FootprintTerrainStats {
  minY: number;
  maxY: number;
  medianY: number;
  datumY: number;
}

export interface RoadBridgeSpan {
  ax: number;
  ay: number;
  dx: number;
  dy: number;
  invL2: number;
  halfW: number;
  y0: number;
  y1: number;
}

export interface DistrictZonePoly {
  ring: Vec2[];
  pad: number;
}

/** Shared runtime contract satisfied by both full procedural `Terrain` and lightweight `RuntimeTerrain`. */
export interface TerrainSurface {
  readonly meta: TerrainMeta;
  readonly isFlat: boolean;
  readonly cols: number;
  readonly rows: number;
  readonly stepE: number;
  readonly stepN: number;
  heightAt(east: number, north: number): number;
  surfaceHeightAt(east: number, north: number, from?: number): number;
  elevationASL(east: number, north: number): number;
  buildingStats(building: Building, entrances?: Entrance[]): FootprintTerrainStats;
}

export interface TileFootprintRows {
  minRow: number;
  rowCounts: Uint16Array;
  edges: Float32Array;
}

export interface TileObstacle {
  id: number;
  footprint: Vec2[];
  maxY: number;
  minY?: number;
}

export interface TileNavData {
  refinedCells?: Int32Array;
  refinedSamples?: Float32Array;
  paved?: TileFootprintRows;
  raised?: TileFootprintRows;
  turfEdges?: Float32Array;
  obstacles?: TileObstacle[];
  steps?: StepSurface[];
}

export interface RuntimeGradeInit {
  meta: TerrainMeta;
  cols: number;
  rows: number;
  heights: Float32Array;
  walkway: Float32Array;
  parkingLift: number;
  lifts: Record<Path["kind"] | "asphalt", number>;
  curbRise: number;
  turfLift: number;
  tracks: Railway[];
  railProfile?: { start: number; step: number; profile: number[] };
  roadBridges: RoadBridgeSpan[];
  districtZones: DistrictZonePoly[];
  tileCells: number;
  tileWidth: number;
  tileHeight: number;
  world: WorldData;
  buildingDatums: Float32Array;
}

interface RefinedPatch {
  cols: number;
  minE: number;
  minN: number;
  invSpanE: number;
  invSpanN: number;
  heights: Float32Array;
}

interface CompiledFootprint {
  minRow: number;
  rowOffsets: Uint32Array;
  edges: Float32Array;
}

interface MountedTileNav {
  refinedKeys: number[];
  paved?: CompiledFootprint;
  raised?: CompiledFootprint;
  turf?: (e: number, n: number) => number;
  steps?: StepIndex;
}

interface CompiledZone {
  ring: Vec2[];
  pad: number;
  pad2: number;
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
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

function compileFootprint(fp: TileFootprintRows | undefined): CompiledFootprint | undefined {
  if (!fp || fp.edges.length === 0) return undefined;
  const rows = fp.rowCounts.length;
  const rowOffsets = new Uint32Array(rows + 1);
  let acc = 0;
  for (let i = 0; i < rows; i++) {
    rowOffsets[i] = acc;
    acc += fp.rowCounts[i] * 4;
  }
  rowOffsets[rows] = acc;
  return { minRow: fp.minRow, rowOffsets, edges: fp.edges };
}

function containsCompiled(fp: CompiledFootprint | undefined, e: number, n: number): boolean {
  if (!fp) return false;
  const ri = Math.floor(n) - fp.minRow;
  if (ri < 0 || ri + 1 >= fp.rowOffsets.length) return false;
  const start = fp.rowOffsets[ri], end = fp.rowOffsets[ri + 1];
  if (start === end) return false;
  const edges = fp.edges;
  let inside = false;
  for (let i = start; i < end; i += 4) {
    const ay = edges[i + 1], by = edges[i + 2];
    if ((ay > n) !== (by > n) && e < edges[i] + (n - ay) * edges[i + 3]) inside = !inside;
  }
  return inside;
}

function samplePatch(patch: RefinedPatch, east: number, north: number): number {
  const cols = patch.cols;
  let u = (east - patch.minE) * patch.invSpanE;
  let v = (north - patch.minN) * patch.invSpanN;
  if (u < 0) u = 0; else if (u > cols - 1) u = cols - 1;
  if (v < 0) v = 0; else if (v > cols - 1) v = cols - 1;
  const c0 = Math.min(cols - 2, Math.floor(u));
  const r0 = Math.min(cols - 2, Math.floor(v));
  const fx = u - c0, fy = v - r0;
  const h = patch.heights;
  const row0 = r0 * cols, row1 = row0 + cols;
  const h00 = h[row0 + c0], h10 = h[row0 + c0 + 1];
  const h01 = h[row1 + c0], h11 = h[row1 + c0 + 1];
  if (fx >= fy) return h00 + fx * (h10 - h00) + fy * (h11 - h10);
  return h00 + fx * (h11 - h01) + fy * (h01 - h00);
}

/**
 * Lightweight runtime terrain for baked campus builds.
 * Mounts per-tile refined heightfields, paving footprints, turf edges, and steps on demand
 * so startup memory, download size, and bundle size stay O(1) as new campus zones are added.
 */
export class RuntimeTerrain implements TerrainSurface {
  readonly meta: TerrainMeta;
  readonly isFlat: boolean;
  readonly cols: number;
  readonly rows: number;
  readonly stepE: number;
  readonly stepN: number;
  readonly parkingLift: number;

  private readonly heights: Float32Array;
  private readonly walkway: Float32Array;
  private readonly invSpanE: number;
  private readonly invSpanN: number;
  private readonly lifts: Record<Path["kind"] | "asphalt", number>;
  private readonly curbRise: number;
  private readonly turfLift: number;
  private readonly roadBridges: RoadBridgeSpan[];
  private readonly zones: CompiledZone[];
  private readonly tileCells: number;
  private readonly tileWidth: number;
  private readonly tileHeight: number;
  private readonly world?: WorldData;
  private readonly buildingDatums = new WeakMap<Building, number>();

  private refinedGrid: (RefinedPatch | undefined)[] | null = null;
  private walkRefinedGrid: (RefinedPatch | undefined)[] | null = null;
  private tileNav = new Map<number, MountedTileNav>();
  private lazyPavement?: PavementIndex;

  constructor(init?: RuntimeGradeInit) {
    if (!init) {
      this.isFlat = true;
      this.meta = {
        version: 1, source: "flat", url: "", cols: 2, rows: 2,
        minE: -1000, maxE: 1000, minN: -1000, maxN: 1000, minY: 0, maxY: 0, borderY: 0, baseElevationM: 330,
      };
      this.cols = 2;
      this.rows = 2;
      this.stepE = 2000;
      this.stepN = 2000;
      this.invSpanE = 1 / 2000;
      this.invSpanN = 1 / 2000;
      this.heights = new Float32Array(4);
      this.walkway = new Float32Array(4);
      this.parkingLift = 0.055;
      this.lifts = { arterial: 0.152, road: 0.146, service: 0.134, cycleway: 0.156, crossing: 0.16, sidewalk: 0.178, footway: 0.174, asphalt: 0.184 };
      this.curbRise = 0.075;
      this.turfLift = 0.055;
      this.roadBridges = [];
      this.zones = [];
      this.tileCells = 24;
      this.tileWidth = 1;
      this.tileHeight = 1;
      return;
    }

    this.isFlat = false;
    this.meta = init.meta;
    this.cols = init.cols;
    this.rows = init.rows;
    this.heights = init.heights;
    this.walkway = init.walkway;
    this.parkingLift = init.parkingLift;
    this.lifts = init.lifts;
    this.curbRise = init.curbRise;
    this.turfLift = init.turfLift;
    this.roadBridges = init.roadBridges;
    this.tileCells = init.tileCells;
    this.tileWidth = init.tileWidth;
    this.tileHeight = init.tileHeight;
    this.world = init.world;

    const spanE = Math.max(init.meta.maxE - init.meta.minE, 1e-6);
    const spanN = Math.max(init.meta.maxN - init.meta.minN, 1e-6);
    this.stepE = spanE / Math.max(init.cols - 1, 1);
    this.stepN = spanN / Math.max(init.rows - 1, 1);
    this.invSpanE = (init.cols - 1) / spanE;
    this.invSpanN = (init.rows - 1) / spanN;

    this.zones = init.districtZones.map(({ ring, pad }) => {
      let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
      for (let i = 0; i < ring.length; i++) {
        const x = ring[i][0], y = ring[i][1];
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
      return { ring, pad, pad2: pad * pad, minX, maxX, minY, maxY };
    });

    for (let i = 0; i < init.world.buildings.length && i < init.buildingDatums.length; i++) {
      this.buildingDatums.set(init.world.buildings[i], init.buildingDatums[i]);
    }
  }

  static flat(): RuntimeTerrain {
    return new RuntimeTerrain();
  }

  private tileIdAt(east: number, north: number): number {
    const tx = Math.max(0, Math.min(this.tileWidth - 1, Math.floor((east - this.meta.minE) / (this.stepE * this.tileCells))));
    const ty = Math.max(0, Math.min(this.tileHeight - 1, Math.floor((north - this.meta.minN) / (this.stepN * this.tileCells))));
    return ty * this.tileWidth + tx;
  }

  mountTile(tileId: number, nav: TileNavData): void {
    if (this.tileNav.has(tileId)) return;
    const refinedKeys: number[] = [];
    if (nav.refinedCells && nav.refinedSamples && nav.refinedCells.length > 0) {
      if (!this.refinedGrid) this.refinedGrid = new Array(this.cols * this.rows);
      if (!this.walkRefinedGrid) this.walkRefinedGrid = new Array(this.cols * this.rows);
      const cells = nav.refinedCells;
      const samples = nav.refinedSamples;
      let offset = 0;
      for (let i = 0; i < cells.length; i += 2) {
        const key = cells[i];
        const rawSize = cells[i + 1];
        const size = Math.abs(rawSize);
        const minE = this.meta.minE + (key % this.cols) * this.stepE;
        const minN = this.meta.minN + Math.floor(key / this.cols) * this.stepN;
        const invSpanE = (size - 1) / this.stepE;
        const invSpanN = (size - 1) / this.stepN;
        const count = size * size;
        const patch: RefinedPatch = {
          cols: size,
          minE,
          minN,
          invSpanE,
          invSpanN,
          heights: samples.subarray(offset, offset + count),
        };
        offset += count;
        this.refinedGrid[key] = patch;
        if (rawSize > 0) {
          this.walkRefinedGrid[key] = patch;
        } else {
          this.walkRefinedGrid[key] = {
            cols: size,
            minE,
            minN,
            invSpanE,
            invSpanN,
            heights: samples.subarray(offset, offset + count),
          };
          offset += count;
        }
        refinedKeys.push(key);
      }
    }

    const mounted: MountedTileNav = {
      refinedKeys,
      paved: compileFootprint(nav.paved),
      raised: compileFootprint(nav.raised),
      turf: nav.turfEdges && nav.turfEdges.length > 0 ? turfRise(nav.turfEdges, this.turfLift) : undefined,
      steps: nav.steps && nav.steps.length > 0 ? new StepIndex(nav.steps) : undefined,
    };
    this.tileNav.set(tileId, mounted);
  }

  unmountTile(tileId: number): void {
    const mounted = this.tileNav.get(tileId);
    if (!mounted) return;
    if (this.refinedGrid && this.walkRefinedGrid) {
      for (let i = 0; i < mounted.refinedKeys.length; i++) {
        const key = mounted.refinedKeys[i];
        this.refinedGrid[key] = undefined;
        this.walkRefinedGrid[key] = undefined;
      }
    }
    this.tileNav.delete(tileId);
  }

  private sampleGrid(h: Float32Array, refined: (RefinedPatch | undefined)[] | null, east: number, north: number): number {
    if (this.isFlat) return 0;
    const m = this.meta;
    if (east < m.minE) east = m.minE; else if (east > m.maxE) east = m.maxE;
    if (north < m.minN) north = m.minN; else if (north > m.maxN) north = m.maxN;

    const u = (east - m.minE) * this.invSpanE;
    const v = (north - m.minN) * this.invSpanN;
    const c0 = Math.min(this.cols - 2, Math.max(0, Math.floor(u)));
    const r0 = Math.min(this.rows - 2, Math.max(0, Math.floor(v)));
    if (refined !== null) {
      const patch = refined[r0 * this.cols + c0];
      if (patch !== undefined) return samplePatch(patch, east, north);
    }
    const fx = u - c0, fy = v - r0;
    const row0 = r0 * this.cols, row1 = row0 + this.cols;
    const h00 = h[row0 + c0], h10 = h[row0 + c0 + 1];
    const h01 = h[row1 + c0], h11 = h[row1 + c0 + 1];
    if (fx >= fy) return h00 + fx * (h10 - h00) + fy * (h11 - h10);
    return h00 + fx * (h11 - h01) + fy * (h01 - h00);
  }

  heightAt(east: number, north: number): number {
    return this.sampleGrid(this.heights, this.refinedGrid, east, north);
  }

  elevationASL(east: number, north: number): number {
    return this.meta.baseElevationM + this.heightAt(east, north);
  }

  private inDistrictGrade(e: number, n: number): boolean {
    for (let i = 0; i < this.zones.length; i++) {
      const z = this.zones[i];
      if (e < z.minX - z.pad || e > z.maxX + z.pad || n < z.minY - z.pad || n > z.maxY + z.pad) continue;
      if (pointInRing(e, n, z.ring)) return true;
      if (z.pad > 0 && distSqToRing(e, n, z.ring) <= z.pad2) return true;
    }
    return false;
  }

  /** Lazily build the legacy OSM PavementIndex only if the player walks into an unverified area. */
  private ensurePavement(): PavementIndex | undefined {
    if (!this.lazyPavement && this.world) {
      const parking = connectParkingLotsToRoads(
        adjustParkingLotsForSidewalks(this.world.parking ?? [], this.world.paths),
        this.world.paths,
      );
      this.lazyPavement = new PavementIndex(this.world.paths, parking);
    }
    return this.lazyPavement;
  }

  surfaceHeightAt(east: number, north: number, from = Infinity): number {
    if (this.isFlat) return 0;
    let y = this.heightAt(east, north);
    const tile = this.tileNav.get(this.tileIdAt(east, north));
    const rise = tile
      ? (containsCompiled(tile.paved, east, north) ? 0 : containsCompiled(tile.raised, east, north) ? this.curbRise : undefined)
      : undefined;

    if (rise !== undefined || (this.zones.length > 0 && this.inDistrictGrade(east, north))) {
      y += rise !== undefined ? this.parkingLift + rise : (tile?.turf?.(east, north) ?? 0);
    } else {
      const pavement = this.ensurePavement();
      if (pavement) {
        const lotId = pavement.parkingIdAt(east, north);
        if (lotId) {
          y += this.parkingLift;
        } else if (pavement.inPathMask(east, north, MASK_ANY_ROAD)) {
          y += pavement.inPathMask(east, north, PATH_KIND_BIT.arterial) ? this.lifts.arterial
            : pavement.inPathMask(east, north, PATH_KIND_BIT.road) ? this.lifts.road : this.lifts.service;
        } else if (pavement.inPathMask(east, north, MASK_ASPHALT_WALK)) {
          y = this.sampleGrid(this.walkway, this.walkRefinedGrid, east, north) + this.lifts.asphalt;
        } else if (pavement.inPathMask(east, north, MASK_CONCRETE_WALK)) {
          y = this.sampleGrid(this.walkway, this.walkRefinedGrid, east, north) +
            (pavement.inPathMask(east, north, PATH_KIND_BIT.sidewalk) ? this.lifts.sidewalk : this.lifts.footway);
        } else if (pavement.inPathMask(east, north, PATH_KIND_BIT.cycleway)) {
          y = this.sampleGrid(this.walkway, this.walkRefinedGrid, east, north) + this.lifts.cycleway;
        } else if (pavement.inPathMask(east, north, MASK_WALKWAY)) {
          y += this.lifts.cycleway;
        }
      }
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

    if (tile?.steps) {
      const step = tile.steps.height(east, north, (e, n) => this.heightAt(e, n));
      if (step !== undefined && step > y) y = step;
    }
    return y;
  }

  buildingStats(building: Building, _entrances?: Entrance[]): FootprintTerrainStats {
    const datum = this.buildingDatums.get(building);
    if (datum !== undefined) return { minY: datum, maxY: datum, medianY: datum, datumY: datum };
    if (this.isFlat || building.footprint.length === 0) return { minY: 0, maxY: 0, medianY: 0, datumY: 0 };
    let minY = Infinity, maxY = -Infinity;
    for (const [e, n] of building.footprint) {
      const h = this.heightAt(e, n);
      if (h < minY) minY = h;
      if (h > maxY) maxY = h;
    }
    return { minY, maxY, medianY: (minY + maxY) * 0.5, datumY: maxY + 0.04 };
  }
}
