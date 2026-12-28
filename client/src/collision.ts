import type { Building, Entrance, Vec2 } from "@wc/shared";
import { RuntimeTerrain, type TerrainSurface, type TileObstacle } from "./runtimeTerrain";

export interface Obstacle {
  footprint: Vec2[];
  maxY: number;
  /** Underside of something that can be walked under. */
  minY?: number;
}

interface SolidVolume extends Obstacle {
  holes: Vec2[][];
  minY: number;
  minX: number;
  minZ: number;
  maxX: number;
  maxZ: number;
}

const WALK_CLEARANCE_M = 2.2;

function gridKey(cx: number, cy: number): number {
  return ((cx + 32768) << 16) | ((cy + 32768) & 0xffff);
}

/**
 * 2D/2.5D collision against building footprints and parts, in local (east, north) metres.
 * Supports courtyard holes and elevated spans (skybridges / cantilevers you can walk under).
 */
export class FootprintCollider {
  private cells = new Map<number, number[]>();
  private volumes: (SolidVolume | undefined)[] = [];
  private buildingCells = new Map<number, number[]>();
  private buildingBoxes: { minX: number; minY: number; maxX: number; maxY: number }[] = [];
  private tileObs = new Map<number, number[]>();
  private obsRefCount = new Map<number, number>();
  private obsVolume = new Map<number, { vi: number; cellKeys: number[] }>();

  constructor(
    private buildings: Building[],
    terrain: TerrainSurface = RuntimeTerrain.flat(),
    entrances?: Entrance[],
    private cellSize = 50,
    buildingDatums?: Float32Array,
  ) {
    buildings.forEach((b, bi) => {
      // Index building outlines for fast nearestNamed / map queries.
      const bBox = polyBox(b.footprint);
      this.buildingBoxes.push(bBox);
      for (let cx = this.cell(bBox.minX); cx <= this.cell(bBox.maxX); cx++)
        for (let cy = this.cell(bBox.minY); cy <= this.cell(bBox.maxY); cy++) {
          const key = gridKey(cx, cy);
          let list = this.buildingCells.get(key);
          if (!list) { list = []; this.buildingCells.set(key, list); }
          list.push(bi);
        }

      // Compute the exact same building floor datum used by world.ts so elevated spans & walls align.
      const datumY = buildingDatums && bi < buildingDatums.length
        ? buildingDatums[bi]
        : terrain.buildingStats(b, entrances).datumY;

      // Index physical collision volumes (parts when present, otherwise outer footprint).
      const sources = b.parts && b.parts.length > 0
        ? b.parts.map((p) => {
            const rawMin = p.minHeight ?? 0;
            return {
              footprint: p.footprint,
              holes: p.holes ?? [],
              minY: rawMin <= 0.1 ? -Infinity : datumY + rawMin,
              maxY: datumY + p.height,
            };
          })
        : [{
            footprint: b.footprint,
            holes: b.holes ?? [],
            minY: (b.minHeight ?? 0) <= 0.1 ? -Infinity : datumY + (b.minHeight ?? 0),
            maxY: datumY + b.height,
          }];

      for (const s of sources) this.index(s, s.minY, s.holes);
    });
  }

  /** Physical scenery shares the wall index but never replaces a named building on the map. */
  addObstacles(obstacles: Obstacle[]): void {
    for (const o of obstacles) this.index(o, o.minY ?? -Infinity, []);
  }

  /** Mount obstacles owned by a streamed tile, deduplicated across neighbouring tiles by obstacle ID. */
  mountTileObstacles(tileId: number, obstacles: TileObstacle[]): void {
    if (this.tileObs.has(tileId)) return;
    const ids: number[] = [];
    for (const o of obstacles) {
      ids.push(o.id);
      const count = this.obsRefCount.get(o.id) ?? 0;
      this.obsRefCount.set(o.id, count + 1);
      if (count === 0) {
        const entry = this.index(o, o.minY ?? -Infinity, []);
        this.obsVolume.set(o.id, entry);
      }
    }
    this.tileObs.set(tileId, ids);
  }

  /** Unmount a streamed tile's obstacles when no other loaded tile still references them. */
  unmountTileObstacles(tileId: number): void {
    const ids = this.tileObs.get(tileId);
    if (!ids) return;
    this.tileObs.delete(tileId);
    for (const id of ids) {
      const next = (this.obsRefCount.get(id) ?? 1) - 1;
      if (next > 0) {
        this.obsRefCount.set(id, next);
        continue;
      }
      this.obsRefCount.delete(id);
      const entry = this.obsVolume.get(id);
      if (!entry) continue;
      this.obsVolume.delete(id);
      this.volumes[entry.vi] = undefined;
      for (const key of entry.cellKeys) {
        const list = this.cells.get(key);
        if (!list) continue;
        const idx = list.indexOf(entry.vi);
        if (idx >= 0) {
          list[idx] = list[list.length - 1];
          list.pop();
        }
      }
    }
  }

  private index(o: Obstacle, minY: number, holes: Vec2[][]): { vi: number; cellKeys: number[] } {
    const box = polyBox(o.footprint);
    const vi = this.volumes.length;
    this.volumes.push({
      footprint: o.footprint, holes, minY, maxY: o.maxY,
      minX: box.minX, minZ: box.minY, maxX: box.maxX, maxZ: box.maxY,
    });
    const cellKeys: number[] = [];
    // Include the largest clearance used by spawnNear, even across cell boundaries.
    for (let cx = this.cell(box.minX - 6); cx <= this.cell(box.maxX + 6); cx++)
      for (let cy = this.cell(box.minY - 6); cy <= this.cell(box.maxY + 6); cy++) {
        const key = gridKey(cx, cy);
        let list = this.cells.get(key);
        if (!list) { list = []; this.cells.set(key, list); }
        list.push(vi);
        cellKeys.push(key);
      }
    return { vi, cellKeys };
  }

  private cell(v: number): number {
    return Math.floor(v / this.cellSize);
  }

  /**
   * Buildings whose solid volume at `[elevation, elevation + clearance]` contains (x, y)
   * or comes within `radius` of its walls. Elevated skybridges (`minY >= elevation + clearance`)
   * can be walked underneath freely.
   */
  hit(x: number, y: number, radius: number, elevation = 0, clearance = WALK_CLEARANCE_M): boolean {
    const list = this.cells.get(gridKey(this.cell(x), this.cell(y)));
    if (!list) return false;
    for (const vi of list) {
      const v = this.volumes[vi];
      if (!v) continue;
      if (elevation + clearance <= v.minY || elevation >= v.maxY) continue;
      if (x < v.minX - radius || x > v.maxX + radius || y < v.minZ - radius || y > v.maxZ + radius) continue;
      if (hitsSolidPolygon(x, y, radius, v.footprint, v.holes)) return true;
    }
    return false;
  }

  /** Building whose footprint (at any height) contains (x, y) — useful for map clicks. */
  buildingAt(x: number, y: number): Building | null {
    const list = this.buildingCells.get(gridKey(this.cell(x), this.cell(y)));
    if (!list) return null;
    for (const bi of list) {
      const box = this.buildingBoxes[bi];
      if (x < box.minX || x > box.maxX || y < box.minY || y > box.maxY) continue;
      const b = this.buildings[bi];
      if (pointInSolid(x, y, b.footprint, b.holes ?? [])) return b;
    }
    return null;
  }

  /** Nearest named building within `maxDist` metres. */
  nearestNamed(x: number, y: number, maxDist: number): Building | null {
    let best: Building | null = null, bestD = maxDist;
    const r = Math.ceil(maxDist / this.cellSize);
    const seen = new Set<number>();
    for (let cx = this.cell(x) - r; cx <= this.cell(x) + r; cx++)
      for (let cy = this.cell(y) - r; cy <= this.cell(y) + r; cy++)
        for (const bi of this.buildingCells.get(gridKey(cx, cy)) ?? []) {
          if (seen.has(bi)) continue;
          seen.add(bi);
          const b = this.buildings[bi];
          if (!b.name) continue;
          const d = pointInSolid(x, y, b.footprint, b.holes ?? []) ? 0 : distToPolygon(x, y, b.footprint);
          if (d < bestD) { bestD = d; best = b; }
        }
    return best;
  }
}

function polyBox(poly: Vec2[]): { minX: number; minY: number; maxX: number; maxY: number } {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const [x, y] of poly) {
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }
  return { minX, minY, maxX, maxY };
}

function pointInSolid(x: number, y: number, outer: Vec2[], holes: Vec2[][]): boolean {
  if (!pointInPolygon(x, y, outer)) return false;
  for (const hole of holes) if (pointInPolygon(x, y, hole)) return false;
  return true;
}

function hitsSolidPolygon(x: number, y: number, radius: number, outer: Vec2[], holes: Vec2[][]): boolean {
  if (pointInSolid(x, y, outer, holes)) return true;
  if (radius <= 0) return false;
  if (distToPolygon(x, y, outer) < radius) return true;
  for (const hole of holes) if (distToPolygon(x, y, hole) < radius) return true;
  return false;
}

function pointInPolygon(x: number, y: number, poly: Vec2[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

function distToPolygon(x: number, y: number, poly: Vec2[]): number {
  let best = Infinity;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [ax, ay] = poly[j], [bx, by] = poly[i];
    const dx = bx - ax, dy = by - ay;
    const len2 = dx * dx + dy * dy;
    const t = len2 ? Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / len2)) : 0;
    best = Math.min(best, Math.hypot(x - (ax + t * dx), y - (ay + t * dy)));
  }
  return best;
}
