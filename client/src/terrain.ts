import * as THREE from "three";
import type { Building, Entrance, ParkingLot, Path, TerrainMeta, Vec2 } from "@wc/shared";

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

const TARGET_MESH_SPACING_M = 3.0;
const HORIZON_HALF_EXTENT_M = 3000;

function pointInRing(x: number, y: number, ring: Vec2[]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

function distToRing(x: number, y: number, ring: Vec2[]): number {
  let best = Infinity;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [ax, ay] = ring[j], [bx, by] = ring[i];
    const dx = bx - ax, dy = by - ay;
    const len2 = dx * dx + dy * dy;
    const t = len2 ? Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / len2)) : 0;
    best = Math.min(best, Math.hypot(x - (ax + t * dx), y - (ay + t * dy)));
  }
  return best;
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
export class Terrain {
  readonly meta: TerrainMeta;
  readonly isFlat: boolean;
  readonly cols: number;
  readonly rows: number;
  readonly stepE: number;
  readonly stepN: number;

  private readonly heights: Float32Array;
  private readonly invSpanE: number;
  private readonly invSpanN: number;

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
  static async load(metaUrl = "/data/terrain.json"): Promise<Terrain> {
    const metaRes = await fetch(metaUrl);
    if (!metaRes.ok) throw new Error(`Failed to load ${metaUrl}: ${metaRes.status}`);
    const meta = (await metaRes.json()) as TerrainMeta;

    const binRes = await fetch(meta.url);
    if (!binRes.ok) throw new Error(`Failed to load ${meta.url}: ${binRes.status}`);
    const buf = await binRes.arrayBuffer();

    const expected = meta.cols * meta.rows;
    if (buf.byteLength < expected * 2) {
      throw new Error(
        `Terrain binary size mismatch: expected ${expected * 2} bytes for ${meta.cols}x${meta.rows}, got ${buf.byteLength}`,
      );
    }

    const view = new DataView(buf);
    const raw = new Float32Array(expected);
    const scale = (meta.maxY - meta.minY) / 65535;
    const minY = meta.minY;
    for (let i = 0; i < expected; i++) {
      raw[i] = minY + view.getUint16(i * 2, true) * scale;
    }

    // Resample to a clean ~3 m runtime grid shared by both the rendered mesh and heightAt()
    // so triangle geometry and height queries are bit-identical (~345k verts, fast in WebGL).
    const spanE = Math.max(meta.maxE - meta.minE, 1);
    const spanN = Math.max(meta.maxN - meta.minN, 1);
    const meshCols = Math.min(meta.cols, Math.max(2, Math.round(spanE / TARGET_MESH_SPACING_M) + 1));
    const meshRows = Math.min(meta.rows, Math.max(2, Math.round(spanN / TARGET_MESH_SPACING_M) + 1));

    if (meshCols === meta.cols && meshRows === meta.rows) {
      return new Terrain(meta, meta.cols, meta.rows, raw, false);
    }

    const sampled = new Float32Array(meshCols * meshRows);
    const srcCols = meta.cols;
    const srcRows = meta.rows;
    for (let r = 0; r < meshRows; r++) {
      const sv = (r / (meshRows - 1)) * (srcRows - 1);
      const r0 = Math.min(srcRows - 2, Math.floor(sv));
      const fy = sv - r0;
      const row0 = r0 * srcCols;
      const row1 = row0 + srcCols;
      const dstRow = r * meshCols;
      for (let c = 0; c < meshCols; c++) {
        const su = (c / (meshCols - 1)) * (srcCols - 1);
        const c0 = Math.min(srcCols - 2, Math.floor(su));
        const fx = su - c0;
        const h0 = raw[row0 + c0] + (raw[row0 + c0 + 1] - raw[row0 + c0]) * fx;
        const h1 = raw[row1 + c0] + (raw[row1 + c0 + 1] - raw[row1 + c0]) * fx;
        sampled[dstRow + c] = h0 + (h1 - h0) * fy;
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
   * Exact height (metres relative to origin) on the triangulated ground mesh at `(east, north)`.
   * Uses the same SW->NE diagonal split as `buildGroundGroup()` for zero chord mismatch.
   * Outside the LiDAR bounds, returns the feathered `borderY` elevation seamlessly.
   */
  heightAt(east: number, north: number): number {
    if (this.isFlat) return 0;
    const m = this.meta;
    if (east <= m.minE || east >= m.maxE || north <= m.minN || north >= m.maxN) {
      return m.borderY;
    }

    const u = (east - m.minE) * this.invSpanE;
    const v = (north - m.minN) * this.invSpanN;

    const c0 = Math.min(this.cols - 2, Math.max(0, Math.floor(u)));
    const r0 = Math.min(this.rows - 2, Math.max(0, Math.floor(v)));
    const fx = u - c0;
    const fy = v - r0;

    const cols = this.cols;
    const row0 = r0 * cols;
    const row1 = row0 + cols;
    const h = this.heights;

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
  gradePavementTerrain(lots: ParkingLot[], paths: Path[] = []): Map<string, number> {
    const lotHeights = new Map<string, number>();
    if (this.isFlat) {
      for (const lot of lots) lotHeights.set(lot.id, 0);
      return lotHeights;
    }

    const m = this.meta;
    const cols = this.cols;
    const rows = this.rows;
    const vertCount = cols * rows;

    // 1. Gently smooth paved road corridors first so road elevations at lot throats are clean.
    const roadMask = new Float32Array(vertCount);
    const pavedRoads = paths.filter((p) => p.kind === "arterial" || p.kind === "road" || p.kind === "service");

    for (const p of paths) {
      const halfW = p.kind === "arterial" ? 7.5 : p.kind === "road" ? 5.5 : p.kind === "service" ? 4.0 : 2.5;
      const pad = halfW + 4.0;
      for (let i = 0; i < p.points.length - 1; i++) {
        const [ax, ay] = p.points[i], [bx, by] = p.points[i + 1];
        const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy;
        if (l2 < 0.04) continue;
        const c0 = Math.max(1, Math.floor((Math.min(ax, bx) - pad - m.minE) * this.invSpanE));
        const c1 = Math.min(cols - 2, Math.ceil((Math.max(ax, bx) + pad - m.minE) * this.invSpanE));
        const r0 = Math.max(1, Math.floor((Math.min(ay, by) - pad - m.minN) * this.invSpanN));
        const r1 = Math.min(rows - 2, Math.ceil((Math.max(ay, by) + pad - m.minN) * this.invSpanN));
        for (let r = r0; r <= r1; r++) {
          const north = m.minN + r * this.stepN;
          for (let c = c0; c <= c1; c++) {
            const east = m.minE + c * this.stepE;
            const t = Math.max(0, Math.min(1, ((east - ax) * dx + (north - ay) * dy) / l2));
            const d = Math.hypot(east - (ax + t * dx), north - (ay + t * dy));
            if (d <= halfW) {
              roadMask[r * cols + c] = 1.0;
            } else if (d < pad) {
              const w = 1 - smoothstep((d - halfW) / (pad - halfW));
              const idx = r * cols + c;
              if (w > roadMask[idx]) roadMask[idx] = w;
            }
          }
        }
      }
    }

    const tmp = new Float32Array(vertCount);
    for (let pass = 0; pass < 3; pass++) {
      tmp.set(this.heights);
      for (let r = 1; r < rows - 1; r++) {
        const row = r * cols;
        for (let c = 1; c < cols - 1; c++) {
          const idx = row + c;
          const w = roadMask[idx];
          if (w <= 0) continue;
          const avg =
            (this.heights[idx - 1] +
              this.heights[idx + 1] +
              this.heights[idx - cols] +
              this.heights[idx + cols] +
              0.5 * (this.heights[idx - cols - 1] + this.heights[idx - cols + 1] + this.heights[idx + cols - 1] + this.heights[idx + cols + 1])) /
            6.0;
          tmp[idx] = this.heights[idx] + (avg - this.heights[idx]) * (0.60 * w);
        }
      }
      this.heights.set(tmp);
    }

    // 2. Fit a cut-and-fill flat plane to each parking lot anchored to its road-entry elevations.
    const distToRoad = (px: number, py: number): number => {
      let best = Infinity;
      for (const r of pavedRoads) {
        for (let i = 0; i < r.points.length - 1; i++) {
          const [ax, ay] = r.points[i], [bx, by] = r.points[i + 1];
          const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy;
          const t = l2 > 1e-6 ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / l2)) : 0;
          const d = Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
          if (d < best) best = d;
        }
      }
      return best;
    };

    const targetSum = new Float64Array(vertCount);
    const weightSum = new Float64Array(vertCount);
    const maxWeight = new Float32Array(vertCount);
    const flatLockM = 1.6;
    const featherM = 7.0;

    for (const lot of lots) {
      const ring = lot.footprint;
      if (ring.length < 3) continue;

      let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
      for (const [x, y] of ring) {
        if (x < minX) minX = x; if (x > maxX) maxX = x;
        if (y < minY) minY = y; if (y > maxY) maxY = y;
      }

      // Sample perimeter every ~2.5 m to locate road-entry contacts
      const roadSamples: { e: number; n: number; y: number }[] = [];
      for (let i = 0; i < ring.length; i++) {
        const [x1, y1] = ring[i], [x2, y2] = ring[(i + 1) % ring.length];
        const len = Math.hypot(x2 - x1, y2 - y1);
        const steps = Math.max(1, Math.ceil(len / 2.5));
        for (let k = 0; k < steps; k++) {
          const t = (k + 0.5) / steps;
          const se = x1 + (x2 - x1) * t, sn = y1 + (y2 - y1) * t;
          if (distToRoad(se, sn) < 5.5) {
            roadSamples.push({ e: se, n: sn, y: this.heightAt(se, sn) });
          }
        }
      }

      // Compute flat plane y(e, n) = c0 + a*(e - e0) + b*(n - n0)
      let e0 = (minX + maxX) * 0.5;
      let n0 = (minY + maxY) * 0.5;
      let c0 = 0, a = 0, b = 0;

      if (roadSamples.length === 0) {
        const stats = this.footprintStats(ring);
        // Dig gently into higher terrain rather than building an elevated pedestal
        c0 = stats.minY + (stats.medianY - stats.minY) * 0.35;
      } else {
        const ys = roadSamples.map((s) => s.y).sort((p, q) => p - q);
        const spread = ys[ys.length - 1] - ys[0];
        if (roadSamples.length < 3 || spread <= 1.55) {
          // 100% FLAT HORIZONTAL PAD flush with the driveway throat — digs cleanly into uphill berms!
          c0 = ys[Math.floor(ys.length * 0.5)];
        } else {
          // Long lot parallel to a sloped road: 1D linear slope strictly along the road direction, ZERO cross-slope!
          e0 = roadSamples.reduce((s, p) => s + p.e, 0) / roadSamples.length;
          n0 = roadSamples.reduce((s, p) => s + p.n, 0) / roadSamples.length;
          c0 = roadSamples.reduce((s, p) => s + p.y, 0) / roadSamples.length;
          let sxx = 0, syy = 0, sxy = 0;
          for (const p of roadSamples) {
            const de = p.e - e0, dn = p.n - n0;
            sxx += de * de; syy += dn * dn; sxy += de * dn;
          }
          const ang = 0.5 * Math.atan2(2 * sxy, sxx - syy);
          const ux = Math.cos(ang), uy = Math.sin(ang);
          let num = 0, den = 0;
          for (const p of roadSamples) {
            const u = (p.e - e0) * ux + (p.n - n0) * uy;
            num += u * (p.y - c0);
            den += u * u;
          }
          const slopeU = den > 1.0 ? Math.max(-0.075, Math.min(0.075, num / den)) : 0;
          a = slopeU * ux;
          b = slopeU * uy;
        }
      }

      lotHeights.set(lot.id, c0);

      // Lock lot interior + 1.6 m curb collar to the exact flat plane so 3 m terrain triangles NEVER warp lot edges!
      const c0g = Math.max(1, Math.floor((minX - featherM - m.minE) * this.invSpanE));
      const c1g = Math.min(cols - 2, Math.ceil((maxX + featherM - m.minE) * this.invSpanE));
      const r0g = Math.max(1, Math.floor((minY - featherM - m.minN) * this.invSpanN));
      const r1g = Math.min(rows - 2, Math.ceil((maxY + featherM - m.minN) * this.invSpanN));

      for (let r = r0g; r <= r1g; r++) {
        const north = m.minN + r * this.stepN;
        for (let c = c0g; c <= c1g; c++) {
          const east = m.minE + c * this.stepE;
          const py = c0 + a * (east - e0) + b * (north - n0);
          const idx = r * cols + c;
          if (pointInRing(east, north, ring)) {
            targetSum[idx] += py * 12.0;
            weightSum[idx] += 12.0;
            maxWeight[idx] = 1.0;
          } else {
            const d = distToRing(east, north, ring);
            if (d <= flatLockM) {
              targetSum[idx] += py * 6.0;
              weightSum[idx] += 6.0;
              maxWeight[idx] = 1.0;
            } else if (d < featherM) {
              const w = 1 - smoothstep((d - flatLockM) / (featherM - flatLockM));
              targetSum[idx] += py * w;
              weightSum[idx] += w;
              if (w > maxWeight[idx]) maxWeight[idx] = w;
            }
          }
        }
      }
    }

    for (let idx = 0; idx < vertCount; idx++) {
      if (weightSum[idx] > 0) {
        const target = targetSum[idx] / weightSum[idx];
        const blend = maxWeight[idx];
        this.heights[idx] = this.heights[idx] * (1 - blend) + target * blend;
      } else if (roadMask[idx] >= 0.99) {
        // Slightly seat terrain beneath paved roads so green grass can NEVER poke through road asphalt!
        this.heights[idx] -= 0.035;
      }
    }

    // 3. One gentle smoothing pass ONLY along the outer embankment feather ring (keeping flat lot interiors locked!)
    tmp.set(this.heights);
    for (let r = 1; r < rows - 1; r++) {
      const row = r * cols;
      for (let c = 1; c < cols - 1; c++) {
        const idx = row + c;
        const mw = maxWeight[idx];
        if (mw <= 0 || mw >= 0.99) continue;
        const avg =
          (this.heights[idx - 1] + this.heights[idx + 1] + this.heights[idx - cols] + this.heights[idx + cols]) * 0.25;
        tmp[idx] = this.heights[idx] + (avg - this.heights[idx]) * 0.35;
      }
    }
    this.heights.set(tmp);

    return lotHeights;
  }

  /** Backwards-compatible alias for `gradePavementTerrain`. */
  flattenParkingLots(lots: ParkingLot[], _featherM = 7.5): Map<string, number> {
    return this.gradePavementTerrain(lots, []);
  }

  /**
   * Build the displaced LiDAR campus terrain mesh plus a seamless outer horizon skirt
   * extending out to ±3000 m at `meta.borderY`.
   */
  buildGroundGroup(): THREE.Group {
    const group = new THREE.Group();
    group.name = "campus-terrain";

    if (this.isFlat) {
      const ground = new THREE.Mesh(
        new THREE.PlaneGeometry(HORIZON_HALF_EXTENT_M * 2, HORIZON_HALF_EXTENT_M * 2),
        new THREE.MeshStandardMaterial({ color: 0x7fa35a, roughness: 1 }),
      );
      ground.rotation.x = -Math.PI / 2;
      ground.receiveShadow = true;
      group.add(ground);
      return group;
    }

    const m = this.meta;
    const cols = this.cols;
    const rows = this.rows;
    const vertCount = cols * rows;

    const positions = new Float32Array(vertCount * 3);
    const colors = new Float32Array(vertCount * 3);

    // Subtle biome shading over campus lawn color (0x7fa35a) for crisp topographic readability.
    const baseGrass = new THREE.Color(0x7fa35a);
    const valleyGrass = new THREE.Color(0x6c934e);
    const ridgeGrass = new THREE.Color(0x88ab62);
    const slopeBank = new THREE.Color(0x768555);
    const tmpCol = new THREE.Color();

    const stepE = this.stepE;
    const stepN = this.stepN;
    const h = this.heights;

    for (let r = 0; r < rows; r++) {
      const north = m.minN + r * stepN;
      const z = -north;
      const rPrev = Math.max(0, r - 1);
      const rNext = Math.min(rows - 1, r + 1);
      const dN = Math.max(1e-4, (rNext - rPrev) * stepN);

      for (let c = 0; c < cols; c++) {
        const east = m.minE + c * stepE;
        const idx = r * cols + c;
        const y = h[idx];

        const p3 = idx * 3;
        positions[p3] = east;
        positions[p3 + 1] = y;
        positions[p3 + 2] = z;

        // Estimate local slope magnitude for subtle bank shading
        const cPrev = Math.max(0, c - 1);
        const cNext = Math.min(cols - 1, c + 1);
        const dE = Math.max(1e-4, (cNext - cPrev) * stepE);
        const dhde = (h[r * cols + cNext] - h[r * cols + cPrev]) / dE;
        const dhdn = (h[rNext * cols + c] - h[rPrev * cols + c]) / dN;
        const slope = Math.hypot(dhde, dhdn);

        tmpCol.copy(baseGrass);
        if (y < 0) {
          tmpCol.lerp(valleyGrass, Math.min(1, -y / 8.0) * 0.65);
        } else if (y > 2) {
          tmpCol.lerp(ridgeGrass, Math.min(1, (y - 2) / 14.0) * 0.45);
        }
        if (slope > 0.14) {
          tmpCol.lerp(slopeBank, Math.min(1, (slope - 0.14) / 0.35) * 0.55);
        }

        colors[p3] = tmpCol.r;
        colors[p3 + 1] = tmpCol.g;
        colors[p3 + 2] = tmpCol.b;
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
        const se = row0 + c + 1;
        const nw = row1 + c;
        const ne = row1 + c + 1;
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
    geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    geo.setIndex(new THREE.BufferAttribute(indices, 1));
    geo.computeVertexNormals();

    const mat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 1,
    });
    const campusMesh = new THREE.Mesh(geo, mat);
    campusMesh.name = "terrain-campus";
    campusMesh.receiveShadow = true;
    group.add(campusMesh);

    // Seamless outer horizon skirt ring from campus bbox out to ±3000 m at borderY.
    const by = m.borderY;
    const outer = HORIZON_HALF_EXTENT_M;
    const skirtPos: number[] = [];
    const pushSkirtQuad = (e0: number, n0: number, e1: number, n1: number) => {
      // Faces +Y in (east, y, -north)
      skirtPos.push(
        e0, by, -n0,
        e1, by, -n0,
        e1, by, -n1,
        e0, by, -n0,
        e1, by, -n1,
        e0, by, -n1,
      );
    };
    pushSkirtQuad(-outer, -outer, outer, m.minN);     // South band
    pushSkirtQuad(-outer, m.maxN, outer, outer);      // North band
    pushSkirtQuad(-outer, m.minN, m.minE, m.maxN);    // West band
    pushSkirtQuad(m.maxE, m.minN, outer, m.maxN);     // East band

    const skirtGeo = new THREE.BufferGeometry();
    skirtGeo.setAttribute("position", new THREE.Float32BufferAttribute(skirtPos, 3));
    skirtGeo.computeVertexNormals();

    const skirtCol = baseGrass.clone();
    if (by < 0) skirtCol.lerp(valleyGrass, Math.min(1, -by / 8.0) * 0.65);
    else if (by > 2) skirtCol.lerp(ridgeGrass, Math.min(1, (by - 2) / 14.0) * 0.45);

    const skirtMesh = new THREE.Mesh(
      skirtGeo,
      new THREE.MeshStandardMaterial({ color: skirtCol, roughness: 1 }),
    );
    skirtMesh.name = "terrain-horizon-skirt";
    skirtMesh.receiveShadow = true;
    group.add(skirtMesh);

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

    // Standalone elevated skybridges (no ground-touching base): anchor to max terrain underneath
    // so walk-under clearance remains safe even across sloped paths/creek banks.
    const isStandaloneElevated =
      (building.minHeight ?? 0) > 0.5 &&
      (!building.parts || building.parts.every((p) => (p.minHeight ?? 0) > 0.5));
    if (isStandaloneElevated) {
      const stats = this.footprintStats(building.footprint);
      return { ...stats, datumY: stats.maxY };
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

    return stats;
  }
}
