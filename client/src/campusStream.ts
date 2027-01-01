import * as THREE from "three";
import type { Building } from "@wc/shared";
import { weatherScenery } from "./weatherSurfaces";
import { campusPavingMaterial, CAMPUS_PAVING, type CampusSurface } from "./campusPaving";
import { ringOnMap } from "./mapEdge";
import type { FootprintCollider } from "./collision";
import { yieldFrame } from "./lighting";
import { RuntimeTerrain, type TileObstacle } from "./runtimeTerrain";
import type { DecodedCampus, DecodedTile, WorkerRequest, WorkerResponse } from "./tileWorker";

declare global {
  interface Window {
    __campusPrefetch?: Map<string, Promise<ArrayBuffer | undefined>>;
  }
}

interface WorkerSlot {
  worker: Worker;
  inflight: number;
  pending: Map<number, { resolve: (data: DecodedCampus | DecodedTile) => void; reject: (err: Error) => void }>;
}

/** Small pool of dedicated module Web Workers for parallel fetch + gunzip + binary decode. */
class DecodePool {
  private slots: WorkerSlot[] = [];
  private nextId = 1;

  constructor(count: number) {
    for (let i = 0; i < count; i++) {
      const worker = new Worker(new URL("./tileWorker.ts", import.meta.url), { type: "module" });
      const slot: WorkerSlot = { worker, inflight: 0, pending: new Map() };
      worker.onmessage = (event: MessageEvent<WorkerResponse>) => {
        const res = event.data;
        const job = slot.pending.get(res.id);
        if (!job) return;
        slot.pending.delete(res.id);
        slot.inflight--;
        if (res.ok) job.resolve(res.data);
        else job.reject(new Error(res.error));
      };
      worker.onerror = (event) => {
        const err = new Error(event.message || "Tile worker error");
        for (const job of slot.pending.values()) job.reject(err);
        slot.pending.clear();
        slot.inflight = 0;
      };
      this.slots.push(slot);
    }
  }

  private pick(): WorkerSlot {
    let best = this.slots[0];
    for (let i = 1; i < this.slots.length; i++) {
      if (this.slots[i].inflight < best.inflight) best = this.slots[i];
    }
    return best;
  }

  async request<T extends DecodedCampus | DecodedTile>(
    kind: "campus" | "tile",
    url: string,
    revision: string,
  ): Promise<T> {
    // Reuse any early inline-prefetched response from index.html to eliminate network waterfall.
    let gzBuffer: ArrayBuffer | undefined;
    const prefetched = typeof window !== "undefined" ? window.__campusPrefetch?.get(url) : undefined;
    if (prefetched) {
      window.__campusPrefetch!.delete(url);
      gzBuffer = await prefetched.catch(() => undefined);
    }

    const slot = this.pick();
    const id = this.nextId++;
    slot.inflight++;
    return new Promise<T>((resolve, reject) => {
      slot.pending.set(id, { resolve: resolve as (d: DecodedCampus | DecodedTile) => void, reject });
      const msg: WorkerRequest = { id, kind, url, revision, gzBuffer };
      if (gzBuffer) slot.worker.postMessage(msg, [gzBuffer]);
      else slot.worker.postMessage(msg);
    });
  }
}

let sharedPool: DecodePool | undefined;
function getPool(): DecodePool {
  if (!sharedPool) {
    const cores = typeof navigator !== "undefined" ? (navigator.hardwareConcurrency || 4) : 4;
    sharedPool = new DecodePool(Math.min(4, Math.max(2, cores - 1)));
  }
  return sharedPool;
}

export async function loadCampus(
  root: string,
  revision: string,
  anisotropy: number,
  onTexture?: (tex: THREE.Texture) => void,
) {
  const pool = getPool();
  const data = await pool.request<DecodedCampus>("campus", root + "campus.bin", revision);
  const terrain = new RuntimeTerrain({
    ...data.grade,
    tileCells: data.cells,
    tileWidth: data.width,
    tileHeight: data.height,
    world: data.world,
    buildingDatums: data.buildingDatums,
  });
  const stream = new CampusStream(root, revision, data, terrain, anisotropy, pool, onTexture);
  return {
    world: data.world,
    terrain,
    bounds: data.bounds,
    buildingDatums: data.buildingDatums,
    obstacles: [] as TileObstacle[],
    stream,
  };
}

interface Tile {
  id: number;
  col: number;
  row: number;
  x: number;
  z: number;
  halfWidth: number;
  halfDepth: number;
  buildings: { building: Building; datumY: number }[];
  preview?: THREE.Group;
  detail?: THREE.Group;
  obstacles?: TileObstacle[];
  loading?: Promise<void>;
  retryAt?: number;
}

const PREVIEW_SHOW_DIST = 1050; // matches sky fog far = 950 m + 100 m margin
const DETAIL_UNLOAD_DIST = 380;
const DETAIL_STREAM_SCORE = 220;
const STARTUP_ALL_RADIUS = 20;
const STARTUP_CONE_RADIUS = 75;
const STARTUP_NOYAW_RADIUS = 55;

export class CampusStream {
  readonly group = new THREE.Group();
  private tiles: Tile[] = [];
  private textures = new Map<string, Promise<THREE.Texture>>();
  private materials = new Map<number, Promise<THREE.Material>>();
  private lawnMat = new THREE.MeshLambertMaterial({ color: 0x7fa35a });
  private wallMat = new THREE.MeshLambertMaterial({ color: 0xb4a798, side: THREE.DoubleSide });
  private collider?: FootprintCollider;
  private lastUpdate = -Infinity;
  private active = 0;
  private mountQueue: Promise<void> = Promise.resolve();

  constructor(
    private root: string,
    private revision: string,
    private data: DecodedCampus,
    private terrain: RuntimeTerrain,
    private anisotropy: number,
    private pool: DecodePool,
    private onTexture?: (tex: THREE.Texture) => void,
  ) {
    this.group.name = "campus-tiles";
    this.initTileGrid();
  }

  /** Attach collider so streamed tiles mount and unmount their obstacles dynamically. */
  attachCollider(collider: FootprintCollider): void {
    this.collider = collider;
    for (const tile of this.tiles) {
      if (tile.obstacles && tile.obstacles.length > 0) {
        collider.mountTileObstacles(tile.id, tile.obstacles);
      }
    }
  }

  private initTileGrid(): void {
    const { cells, width, height, grade, bounds, world, buildingDatums } = this.data;
    const { cols, rows } = grade;
    const stepE = this.terrain.stepE, stepN = this.terrain.stepN;
    const east = (c: number) => bounds.minE + c * stepE;
    const south = (r: number) => -bounds.minN - r * stepN;

    for (let row = 0; row < height; row++) {
      for (let col = 0; col < width; col++) {
        const id = row * width + col;
        const c0 = col * cells, r0 = row * cells;
        const c1 = Math.min(cols - 1, c0 + cells), r1 = Math.min(rows - 1, r0 + cells);
        this.tiles.push({
          id,
          col,
          row,
          x: (east(c0) + east(c1)) / 2,
          z: (south(r0) + south(r1)) / 2,
          halfWidth: (east(c1) - east(c0)) / 2,
          halfDepth: (south(r0) - south(r1)) / 2,
          buildings: [],
        });
      }
    }

    for (let bi = 0; bi < world.buildings.length; bi++) {
      const building = world.buildings[bi];
      const ring = building.footprint;
      if (ring.length < 3) continue;
      let sx = 0, sn = 0;
      for (let i = 0; i < ring.length; i++) { sx += ring[i][0]; sn += ring[i][1]; }
      const cx = sx / ring.length, cn = sn / ring.length;
      const col = THREE.MathUtils.clamp(Math.floor((cx - bounds.minE) / (stepE * cells)), 0, width - 1);
      const row = THREE.MathUtils.clamp(Math.floor((cn - bounds.minN) / (stepN * cells)), 0, height - 1);
      const datumY = bi < buildingDatums.length ? buildingDatums[bi] : this.terrain.heightAt(cx, cn);
      this.tiles[row * width + col].buildings.push({ building, datumY });
    }
  }

  /** Lazily build a lightweight stride-2 coarse preview for distant tiles within fog range. */
  private ensurePreview(tile: Tile): THREE.Group {
    if (tile.preview) return tile.preview;
    const { cells, grade, bounds } = this.data;
    const { cols, rows, heights } = grade;
    const stepE = this.terrain.stepE, stepN = this.terrain.stepN;
    const c0 = tile.col * cells, r0 = tile.row * cells;
    const c1 = Math.min(cols - 1, c0 + cells), r1 = Math.min(rows - 1, r0 + cells);

    // Stride-2 grid (6 m spacing) has 4x fewer triangles than 3 m and looks identical past 55 m.
    const cs: number[] = [];
    for (let c = c0; c < c1; c += 2) cs.push(c);
    cs.push(c1);
    const rs: number[] = [];
    for (let r = r0; r < r1; r += 2) rs.push(r);
    rs.push(r1);

    const nx = cs.length, nz = rs.length;
    const pos = new Float32Array(nx * nz * 3);
    const norm = new Int8Array(nx * nz * 3);
    const idx = new Uint16Array((nx - 1) * (nz - 1) * 6);

    let vi = 0;
    for (let j = 0; j < nz; j++) {
      const r = rs[j];
      const rPrev = r > 0 ? r - 1 : 0, rNext = r < rows - 1 ? r + 1 : rows - 1;
      const invDN = 1 / Math.max(1e-4, (rNext - rPrev) * stepN);
      const z = -bounds.minN - r * stepN;
      for (let i = 0; i < nx; i++) {
        const c = cs[i];
        const cPrev = c > 0 ? c - 1 : 0, cNext = c < cols - 1 ? c + 1 : cols - 1;
        const invDE = 1 / Math.max(1e-4, (cNext - cPrev) * stepE);
        const y = heights[r * cols + c];
        const dhde = (heights[r * cols + cNext] - heights[r * cols + cPrev]) * invDE;
        const dhdn = (heights[rNext * cols + c] - heights[rPrev * cols + c]) * invDN;
        const invL = 127 / Math.sqrt(dhde * dhde + dhdn * dhdn + 1);
        pos[vi] = bounds.minE + c * stepE;
        pos[vi + 1] = y;
        pos[vi + 2] = z;
        norm[vi] = Math.round(-dhde * invL);
        norm[vi + 1] = Math.round(invL);
        norm[vi + 2] = Math.round(dhdn * invL);
        vi += 3;
      }
    }
    let ptr = 0;
    for (let j = 0; j < nz - 1; j++) {
      for (let i = 0; i < nx - 1; i++) {
        const sw = j * nx + i;
        idx[ptr++] = sw; idx[ptr++] = sw + 1; idx[ptr++] = sw + nx + 1;
        idx[ptr++] = sw; idx[ptr++] = sw + nx + 1; idx[ptr++] = sw + nx;
      }
    }
    const groundGeo = new THREE.BufferGeometry();
    groundGeo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    groundGeo.setAttribute("normal", new THREE.BufferAttribute(norm, 3, true));
    groundGeo.setIndex(new THREE.BufferAttribute(idx, 1));
    groundGeo.boundingSphere = new THREE.Sphere(
      new THREE.Vector3(tile.x, 0, tile.z),
      Math.hypot(tile.halfWidth, tile.halfDepth, 40),
    );

    const preview = new THREE.Group();
    preview.add(new THREE.Mesh(groundGeo, this.lawnMat));

    if (tile.buildings.length > 0) {
      const shells: number[] = [];
      for (const { building, datumY } of tile.buildings) {
        const ring = ringOnMap(building.footprint, this.terrain.meta);
        if (ring.length < 3) continue;
        const top = datumY + building.height;
        const bottom = datumY + (building.minHeight || -5);
        for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
          const [a, b] = ring[j], [c, d] = ring[i];
          shells.push(a, bottom, -b, c, bottom, -d, c, top, -d, a, bottom, -b, c, top, -d, a, top, -b);
        }
        const points = ring.map(([e, n]) => new THREE.Vector2(e, n));
        for (const face of THREE.ShapeUtils.triangulateShape(points, [])) {
          for (const k of face) shells.push(points[k].x, top, -points[k].y);
        }
      }
      if (shells.length > 0) {
        const wallGeo = new THREE.BufferGeometry();
        wallGeo.setAttribute("position", new THREE.Float32BufferAttribute(shells, 3));
        wallGeo.computeVertexNormals();
        preview.add(new THREE.Mesh(wallGeo, this.wallMat));
      }
    }

    tile.preview = preview;
    weatherScenery(preview);
    this.group.add(preview);
    return preview;
  }

  private texture(key: string): Promise<THREE.Texture> {
    let pending = this.textures.get(key);
    if (!pending) {
      const { url, repeat, offset, anisotropy, ...properties } = this.data.textures[key];
      pending = new THREE.TextureLoader().loadAsync(this.root + url).then(tex => {
        Object.assign(tex, properties);
        tex.repeat.fromArray(repeat);
        tex.offset.fromArray(offset);
        tex.anisotropy = Math.min(anisotropy, this.anisotropy);
        this.onTexture?.(tex);
        return tex;
      });
      this.textures.set(key, pending);
      pending.catch(() => this.textures.delete(key));
    }
    return pending;
  }

  private material(id: number): Promise<THREE.Material> {
    let pending = this.materials.get(id);
    if (!pending) {
      const { json, maps } = this.data.materials[id];
      pending = Promise.all(maps.map(key => this.texture(key))).then(images => {
        const textures = Object.fromEntries(maps.map((key, i) => [key, images[i]]));
        const mat = new THREE.MaterialLoader().setTextures(textures).parse(json);
        // This custom world-space paving shader is not part of Three's JSON material format.
        const kind = mat.name.slice("campus-".length) as CampusSurface;
        return mat.name.startsWith("campus-") && Object.hasOwn(CAMPUS_PAVING, kind) && mat instanceof THREE.MeshStandardMaterial
          ? campusPavingMaterial(kind, mat) : mat;
      });
      this.materials.set(id, pending);
      pending.catch(() => this.materials.delete(id));
    }
    return pending;
  }

  private async fetchTile(tile: Tile, paced = false): Promise<void> {
    const decoded = await this.pool.request<DecodedTile>("tile", this.root + tile.id + ".bin", this.revision);
    const materials = await Promise.all(decoded.batches.map(batch => this.material(batch.material)));
    // Pace background tile mounting to at most one tile per frame so Stage 2 streaming
    // never drops frames during loading-screen poster animations or walking.
    if (paced) {
      const wait = this.mountQueue;
      let release!: () => void;
      this.mountQueue = new Promise<void>(resolve => { release = resolve; });
      await wait;
      await yieldFrame();
      try {
        this.mountDecodedTile(tile, decoded, materials);
      } finally {
        release();
      }
      return;
    }
    this.mountDecodedTile(tile, decoded, materials);
  }

  private mountDecodedTile(tile: Tile, decoded: DecodedTile, materials: THREE.Material[]): void {
    const detail = new THREE.Group();
    detail.name = "tile-" + tile.id;
    for (let i = 0; i < decoded.batches.length; i++) {
      const batch = decoded.batches[i];
      const geo = new THREE.BufferGeometry();
      for (const [name, attr] of Object.entries(batch.attributes)) {
        geo.setAttribute(name, new THREE.BufferAttribute(attr.array, attr.itemSize, attr.normalized));
      }
      if (batch.index) geo.setIndex(new THREE.BufferAttribute(batch.index, 1));
      let mesh: THREE.Mesh;
      if (batch.matrix) {
        const instances = new THREE.InstancedMesh(geo, materials[i], batch.matrix.length / 16);
        instances.instanceMatrix = new THREE.InstancedBufferAttribute(batch.matrix, 16);
        if (batch.tint) instances.instanceColor = new THREE.InstancedBufferAttribute(batch.tint, 3);
        mesh = instances;
      } else {
        if (batch.sphere) {
          const [cx, cy, cz, r] = batch.sphere;
          geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(cx, cy, cz), r);
        }
        mesh = new THREE.Mesh(geo, materials[i]);
      }
      mesh.name = batch.name;
      mesh.castShadow = batch.cast;
      mesh.receiveShadow = batch.receive;
      mesh.renderOrder = batch.order;
      detail.add(mesh);
    }

    // Mount nav, obstacles, and detail mesh atomically so a failed texture fetch never leaves stale nav mounted.
    this.terrain.mountTile(tile.id, decoded.nav);
    tile.obstacles = decoded.nav.obstacles;
    if (this.collider && tile.obstacles && tile.obstacles.length > 0) {
      this.collider.mountTileObstacles(tile.id, tile.obstacles);
    }
    weatherScenery(detail);
    this.group.add(detail);
    tile.detail = detail;
    if (tile.preview) tile.preview.visible = false;
  }

  private load(tile: Tile, paced = false): Promise<void> {
    if (tile.detail) return Promise.resolve();
    if (!tile.loading) {
      this.active++;
      tile.loading = this.fetchTile(tile, paced).finally(() => {
        tile.loading = undefined;
        this.active--;
      });
    }
    return tile.loading;
  }

  private distance(tile: Tile, x: number, z: number): number {
    return Math.hypot(
      Math.max(0, Math.abs(tile.x - x) - tile.halfWidth),
      Math.max(0, Math.abs(tile.z - z) - tile.halfDepth),
    );
  }

  private inForwardCone(tile: Tile, x: number, z: number, yaw: number): boolean {
    const aheadX = -Math.sin(yaw), aheadZ = -Math.cos(yaw);
    // Test the closest point on the tile to the ray cone (center + 4 corners).
    for (const sx of [-1, 0, 1]) {
      for (const sz of [-1, 0, 1]) {
        const dx = tile.x + sx * tile.halfWidth - x;
        const dz = tile.z + sz * tile.halfDepth - z;
        const len = Math.hypot(dx, dz);
        if (len < 1e-3 || (dx * aheadX + dz * aheadZ) / len >= 0.5) return true;
      }
    }
    return false;
  }

  /**
   * Stage 1 blocking prepare: loads full detail within 55 m all-around plus out to 120 m
   * in the initial camera view cone (or 90 m all-around when yaw is unknown), and ensures
   * coarse distant previews exist for tiles inside fog range.
   */
  async prepare(x: number, north: number, yaw?: number): Promise<void> {
    const z = -north;
    const nearby: Tile[] = [];
    const nearbySet = new Set<number>();
    for (const tile of this.tiles) {
      const d = this.distance(tile, x, z);
      const want = yaw !== undefined
        ? (d <= STARTUP_ALL_RADIUS || (d <= STARTUP_CONE_RADIUS && this.inForwardCone(tile, x, z, yaw)))
        : d <= STARTUP_NOYAW_RADIUS;
      if (want) {
        nearby.push(tile);
        nearbySet.add(tile.id);
      }
    }
    // Kick off worker downloads & decoding immediately in parallel while time-slicing coarse distant previews
    // (<= 6 ms per frame) so loading screen animations never stutter.
    const loading = Promise.all(nearby.map(tile => this.load(tile, false)));
    const previewQueue: { tile: Tile; dist: number }[] = [];
    for (const tile of this.tiles) {
      if (nearbySet.has(tile.id) || tile.detail) continue;
      const d = this.distance(tile, x, z);
      if (d <= PREVIEW_SHOW_DIST) previewQueue.push({ tile, dist: d });
    }
    previewQueue.sort((a, b) => a.dist - b.dist);
    let sliceStart = performance.now();
    for (const { tile } of previewQueue) {
      this.ensurePreview(tile).visible = true;
      if (performance.now() - sliceStart >= 6) {
        await yieldFrame();
        sliceStart = performance.now();
      }
    }
    await loading;
    this.lastUpdate = -Infinity;
  }

  /** Stage 2 background stream: silently loads the surrounding 220 m neighborhood after frame 0. */
  prefetchAround(x: number, north: number, yaw: number): void {
    this.lastUpdate = -Infinity;
    this.update(x, north, yaw);
  }

  update(x: number, north: number, yaw: number): void {
    const now = performance.now();
    if (now - this.lastUpdate < 150) return;
    this.lastUpdate = now;
    const z = -north;
    const aheadX = -Math.sin(yaw), aheadZ = -Math.cos(yaw);
    const queue: { tile: Tile; score: number }[] = [];
    for (const tile of this.tiles) {
      const d = this.distance(tile, x, z);
      if (tile.detail && d > DETAIL_UNLOAD_DIST) {
        this.group.remove(tile.detail);
        for (const mesh of tile.detail.children as THREE.Mesh[]) {
          mesh.geometry.dispose();
          if (mesh instanceof THREE.InstancedMesh) mesh.dispose();
        }
        tile.detail = undefined;
        tile.obstacles = undefined;
        this.terrain.unmountTile(tile.id);
        this.collider?.unmountTileObstacles(tile.id);
        if (d <= PREVIEW_SHOW_DIST) this.ensurePreview(tile).visible = true;
      } else if (!tile.detail) {
        if (d <= PREVIEW_SHOW_DIST) {
          this.ensurePreview(tile).visible = true;
        } else if (tile.preview) {
          tile.preview.visible = false;
        }
      }
      if (tile.detail || tile.loading || now < (tile.retryAt ?? 0)) continue;
      const ahead = (tile.x - x) * aheadX + (tile.z - z) * aheadZ;
      const score = d - Math.max(0, ahead) * 0.35;
      if (score < DETAIL_STREAM_SCORE) queue.push({ tile, score });
    }
    queue.sort((a, b) => a.score - b.score);
    for (const { tile } of queue) {
      if (this.active >= 4) break;
      this.load(tile, true).catch(error => {
        tile.retryAt = performance.now() + 10_000;
        console.warn("Will retry campus tile", tile.id, error);
      });
    }
  }
}
