import type { Building, Vec2 } from "@wc/shared";

/**
 * 2D collision against building footprints, in local (east, north) metres.
 * Footprints are bucketed into a uniform grid so each query only checks nearby buildings.
 */
export class FootprintCollider {
  private cells = new Map<string, number[]>();
  private boxes: { minX: number; minY: number; maxX: number; maxY: number }[] = [];

  constructor(private buildings: Building[], private cellSize = 50) {
    buildings.forEach((b, i) => {
      let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
      for (const [x, y] of b.footprint) {
        minX = Math.min(minX, x); maxX = Math.max(maxX, x);
        minY = Math.min(minY, y); maxY = Math.max(maxY, y);
      }
      this.boxes.push({ minX, minY, maxX, maxY });
      for (let cx = this.cell(minX); cx <= this.cell(maxX); cx++)
        for (let cy = this.cell(minY); cy <= this.cell(maxY); cy++) {
          const key = `${cx},${cy}`;
          (this.cells.get(key) ?? this.cells.set(key, []).get(key)!).push(i);
        }
    });
  }

  private cell(v: number): number {
    return Math.floor(v / this.cellSize);
  }

  /** Buildings whose footprint contains the point, or comes within `radius` of it. */
  hit(x: number, y: number, radius: number): Building | null {
    const list = this.cells.get(`${this.cell(x)},${this.cell(y)}`);
    if (!list) return null;
    for (const i of list) {
      const box = this.boxes[i];
      if (x < box.minX - radius || x > box.maxX + radius || y < box.minY - radius || y > box.maxY + radius) continue;
      const fp = this.buildings[i].footprint;
      if (pointInPolygon(x, y, fp) || distToPolygon(x, y, fp) < radius) return this.buildings[i];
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
        for (const i of this.cells.get(`${cx},${cy}`) ?? []) {
          if (seen.has(i)) continue;
          seen.add(i);
          const b = this.buildings[i];
          if (!b.name) continue;
          const d = pointInPolygon(x, y, b.footprint) ? 0 : distToPolygon(x, y, b.footprint);
          if (d < bestD) { bestD = d; best = b; }
        }
    return best;
  }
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
