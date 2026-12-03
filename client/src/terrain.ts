import * as THREE from "three";
import type { Building, Entrance, TerrainMeta, Vec2 } from "@wc/shared";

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

function pointInRing(x: number, y: number, ring: Vec2[]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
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
   * Sample terrain elevation statistics around a polygon footprint (subdividing long edges
   * so large buildings don't miss dips along long walls).
   */
  footprintStats(ring: Vec2[], nearEntrances?: Vec2[]): FootprintTerrainStats {
    if (this.isFlat || ring.length === 0) {
      return { minY: 0, maxY: 0, medianY: 0, datumY: 0 };
    }

    const samples: number[] = [];
    let cx = 0;
    let cy = 0;

    for (let i = 0; i < ring.length; i++) {
      const [x1, y1] = ring[i];
      const [x2, y2] = ring[(i + 1) % ring.length];
      cx += x1;
      cy += y1;

      const len = Math.hypot(x2 - x1, y2 - y1);
      const steps = Math.max(1, Math.ceil(len / 5.0));
      for (let k = 0; k < steps; k++) {
        const t = k / steps;
        samples.push(this.heightAt(x1 + (x2 - x1) * t, y1 + (y2 - y1) * t));
      }
    }

    cx /= ring.length;
    cy /= ring.length;
    samples.push(this.heightAt(cx, cy));

    samples.sort((a, b) => a - b);
    const minY = samples[0];
    const maxY = samples[samples.length - 1];
    const mid = samples.length >> 1;
    const medianY = samples.length % 2 === 1 ? samples[mid] : (samples[mid - 1] + samples[mid]) * 0.5;

    let datumY = samples[Math.min(samples.length - 1, Math.floor(samples.length * 0.68))];
    if (nearEntrances && nearEntrances.length > 0) {
      const entHeights = nearEntrances.map(([ex, ey]) => this.heightAt(ex, ey)).sort((a, b) => a - b);
      const em = entHeights.length >> 1;
      datumY = entHeights.length % 2 === 1 ? entHeights[em] : (entHeights[em - 1] + entHeights[em]) * 0.5;
    }

    return { minY, maxY, medianY, datumY };
  }

  /**
   * Compute one consistent vertical datum for a building (shared by `world.ts` and `collision.ts`
   * so rendered walls, foundations, and skybridge clearances match collision volumes exactly).
   */
  buildingStats(building: Building, entrances?: Entrance[]): FootprintTerrainStats {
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

    let nearEntrances: Vec2[] | undefined;
    if (entrances && entrances.length > 0) {
      let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
      for (const [x, y] of building.footprint) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
      const pad = 3.5;
      for (const ent of entrances) {
        const [ex, ey] = ent.pos;
        if (ex < minX - pad || ex > maxX + pad || ey < minY - pad || ey > maxY + pad) continue;
        if (pointInRing(ex, ey, building.footprint) || distToRing(ex, ey, building.footprint) <= pad) {
          (nearEntrances ??= []).push(ent.pos);
        }
      }
    }

    return this.footprintStats(building.footprint, nearEntrances);
  }
}
