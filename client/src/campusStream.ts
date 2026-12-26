import * as THREE from "three";
import type { WorldData } from "@wc/shared";
import type { Obstacle } from "./collision";
import type { MapBounds } from "./bounds";
import { campusPavingMaterial, CAMPUS_PAVING, type CampusSurface } from "./campusPaving";
import { adjustParkingLotsForSidewalks, connectParkingLotsToRoads, PavementIndex } from "./pavement";
import { Terrain, type GradedTerrain } from "./terrain";
import { bindPaving, prepareSteps, type PavingData } from "./world";

interface Campus {
  revision: string;
  world: WorldData;
  bounds: MapBounds;
  obstacles: Obstacle[];
  grade: GradedTerrain;
  paving: PavingData;
  materials: { json: { name?: string }; maps: string[] }[];
  textures: Record<string, Pick<THREE.Texture, "wrapS" | "wrapT" | "flipY" | "colorSpace" |
    "minFilter" | "magFilter" | "anisotropy" | "rotation"> & { url: string; repeat: number[]; offset: number[] }>;
  cells: number;
  width: number;
  height: number;
}

interface Batch {
  name: string;
  material: number;
  cast: boolean;
  receive: boolean;
  order: number;
  attributes: Record<string, Float32Array>;
  index?: Uint16Array | Uint32Array;
  matrix?: Float32Array;
  tint?: Float32Array;
}

const arrays = { Float32Array, Uint32Array, Int32Array, Uint16Array, Uint8Array };

interface Block {
  $array: keyof typeof arrays;
  offset: number;
  length: number;
}

// Interleave the byte planes in one pass. Keeping this loop independent of
// the array type avoids a polymorphic typed-array access for every byte.
function unpack(buffer: ArrayBuffer, start: number, block: Block) {
  const { $array, offset, length } = block;
  const Type = arrays[$array];
  const src = new Uint8Array(buffer, start + offset, length * Type.BYTES_PER_ELEMENT);
  if ($array === "Uint8Array") return src.slice();
  const dst = new Uint8Array(src.length);
  if (Type.BYTES_PER_ELEMENT === 4) {
    for (let i = 0; i < length; i++) {
      dst[i * 4] = src[i];
      dst[i * 4 + 1] = src[i + length];
      dst[i * 4 + 2] = src[i + 2 * length];
      dst[i * 4 + 3] = src[i + 3 * length];
    }
  } else {
    for (let i = 0; i < length; i++) {
      dst[i * 2] = src[i];
      dst[i * 2 + 1] = src[i + length];
    }
  }
  return new Type(dst.buffer);
}

// See tools/bake-campus.mjs. Use an explicit gzip stream so a plain static file
// host works without server-specific compression headers or a separate decoder.
async function readArchive<T extends Campus | Batch[]>(url: string): Promise<T> {
  const response = await fetch(url);
  if (!response.ok || !response.body) throw new Error(`${url}: ${response.status}`);
  const stream = response.body.pipeThrough(new DecompressionStream("gzip"));
  const buffer = await new Response(stream).arrayBuffer();
  const headerLength = new DataView(buffer).getUint32(0, true);
  const header = new TextDecoder().decode(new Uint8Array(buffer, 4, headerLength));
  // Only these records contain binary blocks. A JSON reviver would also
  // visit every single point in the campus-wide road and building data.
  const data: T = JSON.parse(header);
  const restore = (record: object) => {
    for (const [key, block] of Object.entries(record)) {
      if (block?.$array) Reflect.set(record, key, unpack(buffer, 4 + headerLength, block));
    }
  };
  if (Array.isArray(data)) {
    for (const batch of data) {
      restore(batch.attributes);
      restore(batch);
    }
  } else restore(data.grade);
  return data;
}

export async function loadCampus(root: string, revision: string, anisotropy: number) {
  const data = await readArchive<Campus>(root + "campus.bin");
  if (data.revision !== revision) throw new Error("Campus revision mismatch");
  const { world, grade, bounds, obstacles } = data;
  const parking = connectParkingLotsToRoads(
    adjustParkingLotsForSidewalks(world.parking ?? [], world.paths), world.paths,
  );
  const pavement = new PavementIndex(world.paths, parking);
  const terrain = new Terrain(grade.meta, grade.cols, grade.rows, grade.heights);
  terrain.restoreGrade(grade, pavement);
  prepareSteps(terrain);
  bindPaving(pavement, data.paving);
  const stream = new CampusStream(root, data, terrain, anisotropy);
  return { world, terrain, bounds, obstacles, stream };
}

interface Tile {
  id: number;
  x: number;
  z: number;
  halfWidth: number;
  halfDepth: number;
  preview: THREE.Group;
  detail?: THREE.Group;
  loading?: Promise<void>;
  retryAt?: number;
}

export class CampusStream {
  readonly group = new THREE.Group();
  private tiles: Tile[] = [];
  private textures = new Map<string, Promise<THREE.Texture>>();
  private materials = new Map<number, Promise<THREE.Material>>();
  private lastUpdate = -Infinity;
  private active = 0;

  constructor(private root: string, private data: Campus, terrain: Terrain, private anisotropy: number) {
    this.group.name = "campus-tiles";
    this.makePreviews(terrain);
  }

  // Distant tiles use the original coarse survey grid and building silhouettes.
  // Swap the whole tile only after the detailed geometry and its maps are ready.
  private makePreviews(terrain: Terrain) {
    const { cells, width, height, grade, bounds, world } = this.data;
    const { cols, rows, heights } = grade;
    const east = (c: number) => bounds.minE + c * terrain.stepE;
    const south = (r: number) => -bounds.minN - r * terrain.stepN;
    const lawn = new THREE.MeshLambertMaterial({ color: 0x7fa35a });
    const walls = new THREE.MeshLambertMaterial({ color: 0xb4a798, side: THREE.DoubleSide });
    const shells: number[][] = Array.from({ length: width * height }, () => []);
    for (const building of world.buildings) {
      const ring = building.footprint;
      if (ring.length < 3) continue;
      const x = ring.reduce((s, p) => s + p[0], 0) / ring.length;
      const n = ring.reduce((s, p) => s + p[1], 0) / ring.length;
      const col = THREE.MathUtils.clamp(Math.floor((x - bounds.minE) / (terrain.stepE * cells)), 0, width - 1);
      const row = THREE.MathUtils.clamp(Math.floor((n - bounds.minN) / (terrain.stepN * cells)), 0, height - 1);
      const pos = shells[row * width + col];
      const base = terrain.buildingStats(building).datumY;
      const top = base + building.height, bottom = base + (building.minHeight || -5);
      for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
        const [a, b] = ring[j], [c, d] = ring[i];
        pos.push(a, bottom, -b, c, bottom, -d, c, top, -d, a, bottom, -b, c, top, -d, a, top, -b);
      }
      const points = ring.map(([e, n]) => new THREE.Vector2(e, n));
      for (const face of THREE.ShapeUtils.triangulateShape(points, [])) {
        for (const i of face) pos.push(points[i].x, top, -points[i].y);
      }
    }
    for (let row = 0; row < height; row++) for (let col = 0; col < width; col++) {
      const id = row * width + col;
      const c0 = col * cells, r0 = row * cells;
      const c1 = Math.min(cols - 1, c0 + cells), r1 = Math.min(rows - 1, r0 + cells);
      const preview = new THREE.Group();
      const plane = new THREE.PlaneGeometry(east(c1) - east(c0), south(r0) - south(r1), c1 - c0, r1 - r0);
      const attr = plane.attributes.position;
      let i = 0;
      for (let r = r1; r >= r0; r--) for (let c = c0; c <= c1; c++) {
        attr.setXYZ(i++, east(c), heights[r * cols + c], south(r));
      }
      plane.computeVertexNormals();
      preview.add(new THREE.Mesh(plane, lawn));
      if (shells[id].length) {
        const geo = new THREE.BufferGeometry();
        geo.setAttribute("position", new THREE.Float32BufferAttribute(shells[id], 3));
        geo.computeVertexNormals();
        preview.add(new THREE.Mesh(geo, walls));
      }
      this.group.add(preview);
      this.tiles.push({
        id, preview, x: (east(c0) + east(c1)) / 2, z: (south(r0) + south(r1)) / 2,
        halfWidth: (east(c1) - east(c0)) / 2, halfDepth: (south(r0) - south(r1)) / 2,
      });
    }
  }

  private texture(key: string) {
    let pending = this.textures.get(key);
    if (!pending) {
      const { url, repeat, offset, anisotropy, ...properties } = this.data.textures[key];
      pending = new THREE.TextureLoader().loadAsync(this.root + url).then(tex => {
        Object.assign(tex, properties);
        tex.repeat.fromArray(repeat);
        tex.offset.fromArray(offset);
        tex.anisotropy = Math.min(anisotropy, this.anisotropy);
        return tex;
      });
      this.textures.set(key, pending);
      pending.catch(() => this.textures.delete(key));
    }
    return pending;
  }

  private material(id: number) {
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

  private async fetchTile(tile: Tile) {
    const batches = await readArchive<Batch[]>(this.root + tile.id + ".bin");
    const materials = await Promise.all(batches.map(batch => this.material(batch.material)));
    const detail = new THREE.Group();
    detail.name = "tile-" + tile.id;
    for (const [i, batch] of batches.entries()) {
      const geo = new THREE.BufferGeometry();
      for (const [name, array] of Object.entries(batch.attributes)) {
        geo.setAttribute(name, new THREE.BufferAttribute(array, name === "uv" ? 2 : 3));
      }
      if (batch.index) geo.setIndex(new THREE.BufferAttribute(batch.index, 1));
      let mesh: THREE.Mesh;
      if (batch.matrix) {
        const instances = new THREE.InstancedMesh(geo, materials[i], batch.matrix.length / 16);
        instances.instanceMatrix = new THREE.InstancedBufferAttribute(batch.matrix, 16);
        if (batch.tint) instances.instanceColor = new THREE.InstancedBufferAttribute(batch.tint, 3);
        mesh = instances;
      } else {
        geo.boundingSphere = new THREE.Box3().setFromArray(batch.attributes.position).getBoundingSphere(new THREE.Sphere());
        mesh = new THREE.Mesh(geo, materials[i]);
      }
      mesh.name = batch.name;
      mesh.castShadow = batch.cast;
      mesh.receiveShadow = batch.receive;
      mesh.renderOrder = batch.order;
      detail.add(mesh);
    }
    this.group.add(detail);
    tile.detail = detail;
    tile.preview.visible = false;
  }

  private load(tile: Tile) {
    if (tile.detail) return Promise.resolve();
    if (!tile.loading) {
      this.active++;
      tile.loading = this.fetchTile(tile).finally(() => {
        tile.loading = undefined;
        this.active--;
      });
    }
    return tile.loading;
  }

  private distance(tile: Tile, x: number, z: number) {
    return Math.hypot(Math.max(0, Math.abs(tile.x - x) - tile.halfWidth),
      Math.max(0, Math.abs(tile.z - z) - tile.halfDepth));
  }

  async prepare(x: number, north: number) {
    const nearby = this.tiles.filter(t => this.distance(t, x, -north) <= 100);
    await Promise.all(nearby.map(tile => this.load(tile)));
    this.lastUpdate = -Infinity;
  }

  update(x: number, north: number, yaw: number) {
    const now = performance.now();
    if (now - this.lastUpdate < 150) return;
    this.lastUpdate = now;
    const aheadX = -Math.sin(yaw), aheadZ = -Math.cos(yaw);
    const queue: { tile: Tile; score: number }[] = [];
    for (const tile of this.tiles) {
      const d = this.distance(tile, x, -north);
      if (tile.detail && d > 390) {
        this.group.remove(tile.detail);
        for (const mesh of tile.detail.children as THREE.Mesh[]) {
          mesh.geometry.dispose();
          if (mesh instanceof THREE.InstancedMesh) mesh.dispose();
        }
        tile.detail = undefined;
        tile.preview.visible = true;
      }
      if (tile.detail || tile.loading || now < (tile.retryAt ?? 0)) continue;
      const ahead = (tile.x - x) * aheadX + (tile.z + north) * aheadZ;
      const score = d - Math.max(0, ahead) * 0.3;
      if (score < 210) queue.push({ tile, score });
    }
    queue.sort((a, b) => a.score - b.score);
    for (const { tile } of queue) {
      if (this.active >= 2) break;
      this.load(tile).catch(error => {
        tile.retryAt = performance.now() + 10_000;
        console.warn("Will retry campus tile", tile.id, error);
      });
    }
  }
}

