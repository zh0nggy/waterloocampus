import type { Path, Railway, TerrainMeta, WorldData } from "@wc/shared";
import type { MapBounds } from "./bounds";
import { decodeBlock, decodePatches, parseArchiveHeader, type AnyTypedArray, type EncodedBlock } from "./campusCodec";
import type { DistrictZonePoly, RoadBridgeSpan, TileNavData, TileObstacle } from "./runtimeTerrain";
import type { StepSurface } from "./stepSurfaces";
import type { BakedWalkways } from "./walkways";

export interface CampusTextureSpec {
  url: string;
  wrapS: number;
  wrapT: number;
  flipY: boolean;
  colorSpace: string;
  minFilter: number;
  magFilter: number;
  anisotropy: number;
  rotation: number;
  repeat: number[];
  offset: number[];
}

export interface CampusHeaderV2 {
  version: 2;
  revision: string;
  world: WorldData;
  bounds: MapBounds;
  cells: number;
  width: number;
  height: number;
  defaultTiles: number[];
  buildingDatums: EncodedBlock;
  grade: {
    meta: TerrainMeta;
    cols: number;
    rows: number;
    parkingLift: number;
    lifts: Record<Path["kind"] | "asphalt", number>;
    curbRise: number;
    turfLift: number;
    heights: EncodedBlock;
    walkwayDiff: EncodedBlock;
    tracks: Railway[];
    railProfile?: { start: number; step: number; profile: number[] };
    roadBridges: RoadBridgeSpan[];
    districtZones: DistrictZonePoly[];
  };
  walkways: {
    xs: EncodedBlock;
    ns: EncodedBlock;
    edgesA: EncodedBlock;
    edgesB: EncodedBlock;
  };
  materials: { json: { name?: string }; maps: string[] }[];
  textures: Record<string, CampusTextureSpec>;
}

export interface DecodedCampus {
  revision: string;
  world: WorldData;
  bounds: MapBounds;
  cells: number;
  width: number;
  height: number;
  defaultTiles: number[];
  buildingDatums: Float32Array;
  grade: {
    meta: TerrainMeta;
    cols: number;
    rows: number;
    parkingLift: number;
    lifts: Record<Path["kind"] | "asphalt", number>;
    curbRise: number;
    turfLift: number;
    heights: Float32Array;
    walkway: Float32Array;
    tracks: Railway[];
    railProfile?: { start: number; step: number; profile: number[] };
    roadBridges: RoadBridgeSpan[];
    districtZones: DistrictZonePoly[];
  };
  walkways: BakedWalkways;
  materials: { json: { name?: string }; maps: string[] }[];
  textures: Record<string, CampusTextureSpec>;
}

interface EncodedTileBatch {
  name: string;
  material: number;
  cast: boolean;
  receive: boolean;
  order: number;
  attributes: Record<string, EncodedBlock>;
  index?: EncodedBlock;
  matrix?: EncodedBlock;
  tint?: EncodedBlock;
}

interface EncodedTileFootprint {
  minRow: number;
  rowCounts: EncodedBlock;
  edges: EncodedBlock;
}

interface TileHeaderV2 {
  batches: EncodedTileBatch[];
  nav: {
    refinedCells?: EncodedBlock;
    refinedSamples?: EncodedBlock;
    paved?: EncodedTileFootprint;
    raised?: EncodedTileFootprint;
    turfEdges?: EncodedBlock;
    obstacles?: TileObstacle[];
    steps?: StepSurface[];
  };
}

export interface DecodedBatch {
  name: string;
  material: number;
  cast: boolean;
  receive: boolean;
  order: number;
  attributes: Record<string, { array: AnyTypedArray; itemSize: number; normalized: boolean }>;
  index?: Uint16Array | Uint32Array;
  matrix?: Float32Array;
  tint?: Float32Array;
  sphere?: [number, number, number, number];
}

export interface DecodedTile {
  batches: DecodedBatch[];
  nav: TileNavData;
}

export type WorkerRequest =
  | { id: number; kind: "campus"; url: string; revision: string; gzBuffer?: ArrayBuffer }
  | { id: number; kind: "tile"; url: string; revision: string; gzBuffer?: ArrayBuffer };

export type WorkerResponse =
  | { id: number; ok: true; data: DecodedCampus | DecodedTile }
  | { id: number; ok: false; error: string };

const CACHE_PREFIX = "waterloo-campus-v2-";
let cachePromise: Promise<Cache | null> | undefined;
let cacheRevision = "";

function openRevisionCache(revision: string): Promise<Cache | null> {
  if (typeof caches === "undefined") return Promise.resolve(null);
  if (cachePromise && cacheRevision === revision) return cachePromise;
  cacheRevision = revision;
  const target = CACHE_PREFIX + revision.slice(0, 16);
  cachePromise = caches.open(target).then(cache => {
    // Prune older campus revisions asynchronously so browser quota stays tiny.
    caches.keys().then(keys => {
      for (const k of keys) if (k.startsWith(CACHE_PREFIX) && k !== target) caches.delete(k).catch(() => {});
    }).catch(() => {});
    return cache;
  }).catch(() => null);
  return cachePromise;
}

async function gunzipBuffer(gz: ArrayBuffer): Promise<ArrayBuffer> {
  const stream = new Blob([gz]).stream().pipeThrough(new DecompressionStream("gzip"));
  return new Response(stream).arrayBuffer();
}

async function fetchDecompressed(url: string, revision: string, gzBuffer?: ArrayBuffer): Promise<ArrayBuffer> {
  if (gzBuffer) {
    // Save prefetched bytes to Cache API in the background without blocking decode.
    openRevisionCache(revision).then(cache => {
      if (!cache) return;
      cache.put(url, new Response(gzBuffer.slice(0), { headers: { "content-type": "application/octet-stream" } })).catch(() => {});
    });
    return gunzipBuffer(gzBuffer);
  }

  const cache = await openRevisionCache(revision);
  if (cache) {
    try {
      const hit = await cache.match(url);
      if (hit?.body) {
        const stream = hit.body.pipeThrough(new DecompressionStream("gzip"));
        return await new Response(stream).arrayBuffer();
      }
    } catch {
      // Ignore cache read failures and fall back to network.
    }
  }

  const response = await fetch(url);
  if (!response.ok || !response.body) throw new Error(`${url}: ${response.status}`);
  if (cache) {
    const clone = response.clone();
    cache.put(url, clone).catch(() => {});
  }
  const stream = response.body.pipeThrough(new DecompressionStream("gzip"));
  return new Response(stream).arrayBuffer();
}

function boundingSphereOf(pos: Float32Array): [number, number, number, number] {
  if (pos.length === 0) return [0, 0, 0, 0];
  let minX = Infinity, minY = Infinity, minZ = Infinity;
  let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
  for (let i = 0; i < pos.length; i += 3) {
    const x = pos[i], y = pos[i + 1], z = pos[i + 2];
    if (x < minX) minX = x; if (x > maxX) maxX = x;
    if (y < minY) minY = y; if (y > maxY) maxY = y;
    if (z < minZ) minZ = z; if (z > maxZ) maxZ = z;
  }
  const cx = (minX + maxX) * 0.5, cy = (minY + maxY) * 0.5, cz = (minZ + maxZ) * 0.5;
  let r2 = 0;
  for (let i = 0; i < pos.length; i += 3) {
    const dx = pos[i] - cx, dy = pos[i + 1] - cy, dz = pos[i + 2] - cz;
    const d2 = dx * dx + dy * dy + dz * dz;
    if (d2 > r2) r2 = d2;
  }
  return [cx, cy, cz, Math.sqrt(r2)];
}

function decodeCampusArchive(raw: ArrayBuffer, expectedRevision: string): { data: DecodedCampus; transfer: ArrayBuffer[] } {
  const { header, payload, payloadOffset } = parseArchiveHeader<CampusHeaderV2>(raw);
  if (header.version !== 2 || header.revision !== expectedRevision) {
    throw new Error("Campus archive version or revision mismatch");
  }
  const heights = decodeBlock(payload, payloadOffset, header.grade.heights) as Float32Array;
  const diff = decodeBlock(payload, payloadOffset, header.grade.walkwayDiff) as Float32Array;
  const walkway = new Float32Array(heights.length);
  for (let i = 0; i < heights.length; i++) walkway[i] = heights[i] + diff[i];

  const buildingDatums = decodeBlock(payload, payloadOffset, header.buildingDatums) as Float32Array;
  const xs = decodeBlock(payload, payloadOffset, header.walkways.xs) as Float32Array;
  const ns = decodeBlock(payload, payloadOffset, header.walkways.ns) as Float32Array;
  const edgesA = decodeBlock(payload, payloadOffset, header.walkways.edgesA) as Uint32Array;
  const edgesB = decodeBlock(payload, payloadOffset, header.walkways.edgesB) as Uint32Array;

  const data: DecodedCampus = {
    revision: header.revision,
    world: header.world,
    bounds: header.bounds,
    cells: header.cells,
    width: header.width,
    height: header.height,
    defaultTiles: header.defaultTiles,
    buildingDatums,
    grade: {
      meta: header.grade.meta,
      cols: header.grade.cols,
      rows: header.grade.rows,
      parkingLift: header.grade.parkingLift,
      lifts: header.grade.lifts,
      curbRise: header.grade.curbRise,
      turfLift: header.grade.turfLift,
      heights,
      walkway,
      tracks: header.grade.tracks,
      railProfile: header.grade.railProfile,
      roadBridges: header.grade.roadBridges,
      districtZones: header.grade.districtZones,
    },
    walkways: { xs, ns, edgesA, edgesB },
    materials: header.materials,
    textures: header.textures,
  };
  return {
    data,
    transfer: [
      heights.buffer as ArrayBuffer,
      walkway.buffer as ArrayBuffer,
      buildingDatums.buffer as ArrayBuffer,
      xs.buffer as ArrayBuffer,
      ns.buffer as ArrayBuffer,
      edgesA.buffer as ArrayBuffer,
      edgesB.buffer as ArrayBuffer,
    ],
  };
}

function decodeTileArchive(raw: ArrayBuffer): { data: DecodedTile; transfer: ArrayBuffer[] } {
  const { header, payload, payloadOffset } = parseArchiveHeader<TileHeaderV2>(raw);
  const buffers = new Set<ArrayBuffer>();
  const track = <T extends AnyTypedArray>(arr: T): T => {
    buffers.add(arr.buffer as ArrayBuffer);
    return arr;
  };

  const batches: DecodedBatch[] = header.batches.map(b => {
    const attributes: DecodedBatch["attributes"] = {};
    let posArray: Float32Array | undefined;
    for (const [name, blk] of Object.entries(b.attributes)) {
      const arr = track(decodeBlock(payload, payloadOffset, blk));
      const normalized = blk.$b === "norm" || blk.$b === "col";
      attributes[name] = { array: arr, itemSize: name === "uv" ? 2 : 3, normalized };
      if (name === "position") posArray = arr as Float32Array;
    }
    const index = b.index ? track(decodeBlock(payload, payloadOffset, b.index) as Uint16Array | Uint32Array) : undefined;
    const matrix = b.matrix ? track(decodeBlock(payload, payloadOffset, b.matrix) as Float32Array) : undefined;
    const tint = b.tint ? track(decodeBlock(payload, payloadOffset, b.tint) as Float32Array) : undefined;
    const sphere = !matrix && posArray ? boundingSphereOf(posArray) : undefined;
    return {
      name: b.name,
      material: b.material,
      cast: b.cast,
      receive: b.receive,
      order: b.order,
      attributes,
      index,
      matrix,
      tint,
      sphere,
    };
  });

  const nav: TileNavData = {
    obstacles: header.nav.obstacles,
    steps: header.nav.steps,
  };
  if (header.nav.refinedCells && header.nav.refinedSamples) {
    const refinedCells = track(decodeBlock(payload, payloadOffset, header.nav.refinedCells) as Int32Array);
    const refinedSamples = header.nav.refinedSamples.$b === "patches"
      ? track(decodePatches(payload, payloadOffset, header.nav.refinedSamples, refinedCells))
      : track(decodeBlock(payload, payloadOffset, header.nav.refinedSamples) as Float32Array);
    nav.refinedCells = refinedCells;
    nav.refinedSamples = refinedSamples;
  }
  if (header.nav.paved) {
    nav.paved = {
      minRow: header.nav.paved.minRow,
      rowCounts: track(decodeBlock(payload, payloadOffset, header.nav.paved.rowCounts) as Uint16Array),
      edges: track(decodeBlock(payload, payloadOffset, header.nav.paved.edges) as Float32Array),
    };
  }
  if (header.nav.raised) {
    nav.raised = {
      minRow: header.nav.raised.minRow,
      rowCounts: track(decodeBlock(payload, payloadOffset, header.nav.raised.rowCounts) as Uint16Array),
      edges: track(decodeBlock(payload, payloadOffset, header.nav.raised.edges) as Float32Array),
    };
  }
  if (header.nav.turfEdges) {
    nav.turfEdges = track(decodeBlock(payload, payloadOffset, header.nav.turfEdges) as Float32Array);
  }

  return { data: { batches, nav }, transfer: [...buffers] };
}

self.onmessage = async (event: MessageEvent<WorkerRequest>) => {
  const req = event.data;
  try {
    const raw = await fetchDecompressed(req.url, req.revision, req.gzBuffer);
    if (req.kind === "campus") {
      const { data, transfer } = decodeCampusArchive(raw, req.revision);
      self.postMessage({ id: req.id, ok: true, data } satisfies WorkerResponse, { transfer });
    } else {
      const { data, transfer } = decodeTileArchive(raw);
      self.postMessage({ id: req.id, ok: true, data } satisfies WorkerResponse, { transfer });
    }
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    self.postMessage({ id: req.id, ok: false, error: msg } satisfies WorkerResponse);
  }
};
