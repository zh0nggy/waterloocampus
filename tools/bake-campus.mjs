// Run the same scene generator as the browser, then partition its static meshes & navigation data
// into compact v2 tiles using parallel Node worker threads.
import { build } from "esbuild";
import { createCanvas, ImageData } from "@napi-rs/canvas";
import { existsSync, mkdirSync, readFileSync, writeFileSync, mkdtempSync, rmSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import { join } from "node:path";
import { gzipSync } from "node:zlib";
import { createHash } from "node:crypto";
import { cpus } from "node:os";
import { Worker } from "node:worker_threads";
import { readGradeCache, readPavingPlanCache, writeGradeCache, writePavingPlanCache } from "./dev-cache-codec.mjs";

const snapshotDir = process.env.CAMPUS_SNAPSHOT_DIR || "";
const client = snapshotDir ? join(snapshotDir, "client") : fileURLToPath(new URL("../client/", import.meta.url));
const snapshotShared = snapshotDir ? join(snapshotDir, "shared", "index.ts") : "";
const gradeCacheFile = process.env.CAMPUS_GRADE_CACHE || "";
const pavingCacheFile = process.env.CAMPUS_PAVING_CACHE || "";
const maxWorkersEnv = Number(process.env.CAMPUS_MAX_WORKERS || 0);
const workerScript = fileURLToPath(new URL("./bake-tile-worker.mjs", import.meta.url));
const [output, revision] = process.argv.slice(2);
if (!output || !revision) throw new Error("Use npm run build to bake campus");
mkdirSync(output, { recursive: true });
const file = name => join(output, name);

globalThis.document = {
  createElement(tag) {
    if (tag !== "canvas") throw new Error("Unexpected element " + tag);
    return createCanvas(1, 1);
  },
};
globalThis.fetch = async url => new Response(readFileSync(join(client, "public", String(url).replace(/^\/+/, ""))));

const scratch = mkdtempSync(join(snapshotDir || client, ".bake-"));
const entry = join(scratch, "scene.mjs");
const codecEntry = join(scratch, "codec.mjs");
const snapshotPlugins = snapshotShared ? [{
  name: "snapshot-shared",
  setup(b) { b.onResolve({ filter: /^@wc\/shared$/ }, () => ({ path: snapshotShared })); },
}] : [];

async function run() {
  try {
    await Promise.all([
      build({
        stdin: {
          contents: `
            export { Scene, Matrix4 } from "three";
            export { loadWorld, buildScene } from "./src/world";
            export { Terrain, districtGradePolys } from "./src/terrain";
            export { computeMapBounds, clipWorldToBounds } from "./src/bounds";
            export { FootprintCollider } from "./src/collision";
            export { Walkways, destinations, serializeWalkways } from "./src/walkways";
            export { snapshotSteps } from "./src/stepSnapshot";
          `,
          resolveDir: client,
        },
        outfile: entry, bundle: true, platform: "node", format: "esm", plugins: snapshotPlugins,
      }),
      build({
        entryPoints: [join(client, "src/campusCodec.ts")],
        outfile: codecEntry, bundle: true, platform: "node", format: "esm", plugins: snapshotPlugins,
      }),
    ]);

    const [mod, codec] = await Promise.all([
      import(pathToFileURL(entry).href),
      import(pathToFileURL(codecEntry).href),
    ]);
    const {
      Scene, Matrix4, loadWorld, Terrain, districtGradePolys, computeMapBounds, clipWorldToBounds,
      buildScene, FootprintCollider, Walkways, destinations, serializeWalkways, snapshotSteps,
    } = mod;
    const { BlockWriter } = codec;

    const tStart = performance.now();
    const cachedGrade = gradeCacheFile && existsSync(gradeCacheFile)
      ? (() => { try { return readGradeCache(gradeCacheFile); } catch { return undefined; } })()
      : undefined;
    const cachedPaving = pavingCacheFile && existsSync(pavingCacheFile)
      ? (() => { try { return readPavingPlanCache(pavingCacheFile); } catch { return undefined; } })()
      : undefined;
    console.log(
      `Baking campus terrain, landmarks and roads…` +
      (cachedGrade ? " [grade cache]" : "") +
      (cachedPaving ? " [paving cache]" : ""),
    );
    const raw = await loadWorld("/data/world.json"), survey = await Terrain.load();
    const bounds = computeMapBounds(raw, survey);
    const world = clipWorldToBounds(raw, bounds), terrain = survey.cropToBounds(bounds);
    const scene = new Scene();
    let paving;
    const obstacles = buildScene(scene, world, terrain, 8, {
      capture: data => { paving = data; },
      cachedGrade,
      onGradeComputed: gradeCacheFile ? (g) => { try { writeGradeCache(gradeCacheFile, g); } catch {} } : undefined,
      loadCachedPaving: cachedPaving
        ? (padsJson) => (cachedPaving.pads === padsJson ? cachedPaving.plan : undefined)
        : undefined,
      onPavingComputed: pavingCacheFile
        ? (padsJson, plan) => { try { writePavingPlanCache(pavingCacheFile, padsJson, plan); } catch {} }
        : undefined,
    });
    scene.updateMatrixWorld(true);

    // Precompute building datums & walkways graph once so the client starts in milliseconds.
    const buildingDatums = new Float32Array(world.buildings.length);
    for (let i = 0; i < world.buildings.length; i++) {
      buildingDatums[i] = terrain.buildingStats(world.buildings[i], world.entrances).datumY;
    }
    const collider = new FootprintCollider(world.buildings, terrain, world.entrances, 50, buildingDatums);
    collider.addObstacles(obstacles);
    const bakedWalkways = serializeWalkways(new Walkways(world.paths, terrain, collider));
    const allSteps = snapshotSteps(terrain);
    const districtZones = districtGradePolys();
    const grade = terrain.snapshotGrade();

    // Finer 72 m x 72 m tiles (24 x 3 m cells) keep Stage 1 startup small and O(1) as future zones are added.
    const cells = 24;
    const { cols, rows, stepE, stepN } = terrain;
    const width = Math.ceil((cols - 1) / cells), height = Math.ceil((rows - 1) / cells);
    const tileCount = width * height;
    const tiles = Array.from({ length: tileCount }, () => []);

    function tileAt(e, z) {
      const x = Math.max(0, Math.min(width - 1, Math.floor((e - bounds.minE) / (stepE * cells))));
      const y = Math.max(0, Math.min(height - 1, Math.floor((-z - bounds.minN) / (stepN * cells))));
      return y * width + x;
    }

    function tileBoxEN(id) {
      const col = id % width, row = Math.floor(id / width);
      const c0 = col * cells, r0 = row * cells;
      const c1 = Math.min(cols - 1, c0 + cells), r1 = Math.min(rows - 1, r0 + cells);
      const minE = bounds.minE + c0 * stepE, maxE = bounds.minE + c1 * stepE;
      const minN = bounds.minN + r0 * stepN, maxN = bounds.minN + r1 * stepN;
      return {
        minE, maxE, minN, maxN,
        minX: minE, maxX: maxE, minZ: -maxN, maxZ: -minN,
        x: (minE + maxE) * 0.5, z: -(minN + maxN) * 0.5,
        halfWidth: (maxE - minE) * 0.5, halfDepth: (maxN - minN) * 0.5,
      };
    }

    // Match CampusStream.prepare() Stage 1 selection for the default Arts Quad arrival.
    function computeDefaultTiles() {
      const dest = destinations[0];
      const x = dest.e, z = -dest.n, yaw = dest.yaw;
      const aheadX = -Math.sin(yaw), aheadZ = -Math.cos(yaw);
      const out = [];
      for (let id = 0; id < tileCount; id++) {
        const tb = tileBoxEN(id);
        const d = Math.hypot(
          Math.max(0, Math.abs(tb.x - x) - tb.halfWidth),
          Math.max(0, Math.abs(tb.z - z) - tb.halfDepth),
        );
        if (d <= 20) { out.push(id); continue; }
        if (d <= 75) {
          let inCone = false;
          for (const sx of [-1, 0, 1]) {
            for (const sz of [-1, 0, 1]) {
              const dx = tb.x + sx * tb.halfWidth - x;
              const dz = tb.z + sz * tb.halfDepth - z;
              const len = Math.hypot(dx, dz);
              if (len < 1e-3 || (dx * aheadX + dz * aheadZ) / len >= 0.5) { inCone = true; break; }
            }
            if (inCone) break;
          }
          if (inCone) out.push(id);
        }
      }
      return out;
    }
    const defaultTiles = computeDefaultTiles();

    const materials = [], materialIds = new Map(), textures = {};
    function materialId(mat) {
      if (materialIds.has(mat)) return materialIds.get(mat);
      const refs = {};
      for (const tex of Object.values(mat)) {
        if (!tex?.isTexture) continue;
        refs[tex.uuid] = { uuid: tex.uuid };
        if (textures[tex.uuid]) continue;
        let image = tex.image;
        if (tex.isDataTexture) {
          const canvas = createCanvas(image.width, image.height);
          const pixels = new Uint8ClampedArray(image.data);
          canvas.getContext("2d").putImageData(new ImageData(pixels, image.width, image.height), 0, 0);
          image = canvas;
        }
        const png = image.toBuffer("image/png");
        const url = createHash("sha256").update(png).digest("hex").slice(0, 20) + ".png";
        writeFileSync(file(url), png);
        textures[tex.uuid] = {
          url, wrapS: tex.wrapS, wrapT: tex.wrapT, flipY: tex.flipY, colorSpace: tex.colorSpace,
          minFilter: tex.minFilter, magFilter: tex.magFilter, anisotropy: tex.anisotropy,
          repeat: tex.repeat.toArray(), offset: tex.offset.toArray(), rotation: tex.rotation,
        };
      }
      const json = mat.toJSON({ textures: refs });
      delete json.metadata;
      delete json.uuid;
      const id = materials.length;
      materials.push({ json, maps: Object.keys(refs) });
      materialIds.set(mat, id);
      return id;
    }

    // Partition all static triangles and instanced batches across tiles.
    const identity = new Matrix4();
    let triangles = 0, instances = 0;
    scene.traverseVisible(mesh => {
      if (!mesh.isMesh) return;
      const instanced = mesh.isInstancedMesh;
      let geo = mesh.geometry;
      if (!mesh.matrixWorld.equals(identity)) {
        if (instanced) throw new Error("Unexpected transformed instance batch " + mesh.name);
        geo = geo.clone().applyMatrix4(mesh.matrixWorld);
      }
      const pos = geo.attributes.position.array, idx = geo.index?.array;
      const flags = { name: mesh.name, cast: mesh.castShadow, receive: mesh.receiveShadow, order: mesh.renderOrder };
      const groups = Array.isArray(mesh.material) ? geo.groups :
        [{ start: 0, count: idx?.length ?? pos.length / 3, materialIndex: 0 }];
      for (const group of groups) {
        const material = materialId(Array.isArray(mesh.material) ? mesh.material[group.materialIndex] : mesh.material);
        const count = instanced ? mesh.count : group.count / 3;
        if (!Number.isInteger(count)) throw new Error("Incomplete triangles in " + mesh.name);
        if (instanced) instances += count;
        else triangles += count;
        const ids = new Uint16Array(count), counts = new Uint32Array(tileCount);
        for (let i = 0; i < count; i++) {
          let tile;
          if (instanced) {
            const m = mesh.instanceMatrix.array;
            tile = tileAt(m[i * 16 + 12], m[i * 16 + 14]);
          } else {
            const j = group.start + i * 3;
            const a = 3 * (idx ? idx[j] : j), b = 3 * (idx ? idx[j + 1] : j + 1), c = 3 * (idx ? idx[j + 2] : j + 2);
            tile = tileAt((pos[a] + pos[b] + pos[c]) / 3, (pos[a + 2] + pos[b + 2] + pos[c + 2]) / 3);
          }
          ids[i] = tile;
          counts[tile]++;
        }
        const lists = new Uint32Array(tileCount);
        const bins = Array.from(counts, n => n ? new Uint32Array(n) : null);
        for (let i = 0; i < count; i++) bins[ids[i]][lists[ids[i]]++] = instanced ? i : group.start + 3 * i;
        bins.forEach((list, i) => {
          if (list) tiles[i].push({ flags, material, geo, list, instances: instanced ? mesh : null });
        });
      }
    });
    console.log("Partitioned", triangles, "triangles and", instances, "instances into", tileCount, "tiles");

    // Partition refined terrain cells per tile (exact key -> owning tile).
    const tileRefinedCells = Array.from({ length: tileCount }, () => []);
    const tileRefinedSamples = Array.from({ length: tileCount }, () => []);
    let sampleOffset = 0;
    for (let i = 0; i < grade.cells.length; i += 2) {
      const key = grade.cells[i];
      const rawSize = grade.cells[i + 1];
      const sz = Math.abs(rawSize);
      const len = sz * sz * (rawSize > 0 ? 1 : 2);
      const r = Math.floor(key / cols), c = key % cols;
      const tx = Math.min(width - 1, Math.floor(c / cells));
      const ty = Math.min(height - 1, Math.floor(r / cells));
      const tid = ty * width + tx;
      tileRefinedCells[tid].push(key, rawSize);
      tileRefinedSamples[tid].push(grade.samples.subarray(sampleOffset, sampleOffset + len));
      sampleOffset += len;
    }

    // Partition turf edges per tile (with 2 m overlap margin for TURF_EDGE = 1.4 m).
    const tileTurf = Array.from({ length: tileCount }, () => []);
    const turfEdges = paving.turf.edges;
    const invTileE = 1 / (stepE * cells), invTileN = 1 / (stepN * cells);
    for (let i = 0; i < turfEdges.length; i += 4) {
      const e0 = turfEdges[i], n0 = turfEdges[i + 1], e1 = turfEdges[i + 2], n1 = turfEdges[i + 3];
      const tx0 = Math.max(0, Math.floor((Math.min(e0, e1) - 2 - bounds.minE) * invTileE));
      const tx1 = Math.min(width - 1, Math.floor((Math.max(e0, e1) + 2 - bounds.minE) * invTileE));
      const ty0 = Math.max(0, Math.floor((Math.min(n0, n1) - 2 - bounds.minN) * invTileN));
      const ty1 = Math.min(height - 1, Math.floor((Math.max(n0, n1) + 2 - bounds.minN) * invTileN));
      for (let ty = ty0; ty <= ty1; ty++) {
        for (let tx = tx0; tx <= tx1; tx++) {
          tileTurf[ty * width + tx].push(e0, n0, e1, n1);
        }
      }
    }

    // Partition obstacles per tile (with 6.5 m margin matching FootprintCollider's 6 m radius).
    const tileObstacles = Array.from({ length: tileCount }, () => []);
    for (let oid = 0; oid < obstacles.length; oid++) {
      const o = obstacles[oid];
      let minE = Infinity, maxE = -Infinity, minN = Infinity, maxN = -Infinity;
      for (let i = 0; i < o.footprint.length; i++) {
        const e = o.footprint[i][0], n = o.footprint[i][1];
        if (e < minE) minE = e; if (e > maxE) maxE = e;
        if (n < minN) minN = n; if (n > maxN) maxN = n;
      }
      const entry = { id: oid, footprint: o.footprint, maxY: o.maxY, ...(o.minY !== undefined ? { minY: o.minY } : {}) };
      const tx0 = Math.max(0, Math.floor((minE - 6.5 - bounds.minE) * invTileE));
      const tx1 = Math.min(width - 1, Math.floor((maxE + 6.5 - bounds.minE) * invTileE));
      const ty0 = Math.max(0, Math.floor((minN - 6.5 - bounds.minN) * invTileN));
      const ty1 = Math.min(height - 1, Math.floor((maxN + 6.5 - bounds.minN) * invTileN));
      for (let ty = ty0; ty <= ty1; ty++) {
        for (let tx = tx0; tx <= tx1; tx++) {
          tileObstacles[ty * width + tx].push(entry);
        }
      }
    }

    // Partition universal step/ramp/refuge surfaces per tile (1 m margin).
    const tileSteps = Array.from({ length: tileCount }, () => []);
    for (const s of allSteps) {
      const [minE, maxE, minN, maxN] = s.box;
      const tx0 = Math.max(0, Math.floor((minE - 1 - bounds.minE) * invTileE));
      const tx1 = Math.min(width - 1, Math.floor((maxE + 1 - bounds.minE) * invTileE));
      const ty0 = Math.max(0, Math.floor((minN - 1 - bounds.minN) * invTileN));
      const ty1 = Math.min(height - 1, Math.floor((maxN + 1 - bounds.minN) * invTileN));
      for (let ty = ty0; ty <= ty1; ty++) {
        for (let tx = tx0; tx <= tx1; tx++) {
          tileSteps[ty * width + tx].push(s);
        }
      }
    }

    // Exact east-parity reduction of scanline paving footprints per tile (bit-for-bit identical inside [minE, maxE]).
    function clipFootprint(fp, minE, maxE, minN, maxN) {
      if (!fp) return undefined;
      const rStart = Math.max(0, Math.floor(minN) - fp.minRow);
      const rEnd = Math.min(fp.rows.length - 1, Math.floor(maxN) - fp.minRow);
      if (rEnd < rStart) return undefined;
      const rowCounts = new Uint16Array(rEnd - rStart + 1);
      const outEdges = [];
      for (let ri = rStart; ri <= rEnd; ri++) {
        const edges = fp.rows[ri];
        if (!edges) continue;
        const rowY0 = fp.minRow + ri, rowY1 = rowY0 + 1;
        const beforeLen = outEdges.length;
        const eastEvents = [];
        for (let i = 0; i < edges.length; i += 4) {
          const ax = edges[i], ay = edges[i + 1], by = edges[i + 2], invDy = edges[i + 3];
          const yLo = ay < by ? ay : by, yHi = ay > by ? ay : by;
          const cLo = yLo > rowY0 ? yLo : rowY0;
          const cHi = yHi < rowY1 ? yHi : rowY1;
          if (cHi <= cLo) continue;
          const xLo = ax + (cLo - ay) * invDy;
          const xHi = ax + (cHi - ay) * invDy;
          if (xLo < minE && xHi < minE) continue;
          if (xLo > maxE && xHi > maxE) {
            eastEvents.push(cLo, cHi);
            continue;
          }
          outEdges.push(ax, ay, by, invDy);
        }
        if (eastEvents.length > 0) {
          eastEvents.sort((a, b) => a - b);
          let parity = 0, spanStart = 0;
          for (let k = 0; k < eastEvents.length; k++) {
            const y = eastEvents[k];
            let cnt = 1;
            while (k + 1 < eastEvents.length && eastEvents[k + 1] === y) { cnt++; k++; }
            if (cnt & 1) {
              if (parity === 0) { parity = 1; spanStart = y; }
              else {
                parity = 0;
                if (y > spanStart) outEdges.push(maxE + 10, spanStart, y, 0);
              }
            }
          }
        }
        rowCounts[ri - rStart] = (outEdges.length - beforeLen) / 4;
      }
      if (outEdges.length === 0) return undefined;
      return { minRow: fp.minRow + rStart, rowCounts, edges: new Float32Array(outEdges) };
    }

    // Extract deduplicated vertex/index arrays for one tile batch (in exact first-use vertex order).
    function extractBatch({ flags, material, geo, list, instances }) {
      const attributes = {};
      const attrs = Object.entries(geo.attributes);
      for (const [name, a] of attrs) {
        if (!(a.array instanceof Float32Array) || a.normalized || a.isInterleavedBufferAttribute ||
            a.itemSize !== (name === "uv" ? 2 : 3)) {
          throw new Error("Unsupported attribute in " + flags.name);
        }
      }
      if (instances) {
        for (const [key, a] of attrs) attributes[key] = a.array.slice();
        const batch = { ...flags, material, attributes };
        if (geo.index) batch.index = new Uint32Array(geo.index.array);
        for (const [key, attr] of [["matrix", instances.instanceMatrix], ["tint", instances.instanceColor]]) {
          if (!attr) continue;
          const n = attr.itemSize, out = new Float32Array(list.length * n);
          for (let i = 0; i < list.length; i++) out.set(attr.array.subarray(list[i] * n, (list[i] + 1) * n), i * n);
          batch[key] = out;
        }
        return batch;
      }
      const index = new Uint32Array(list.length * 3), input = geo.index?.array;
      const unique = new Uint32Array(index.length);
      const xyz = geo.attributes.position.array;
      const bits = new Uint32Array(xyz.buffer, xyz.byteOffset, xyz.length);
      const mask = 2 ** Math.ceil(Math.log2(Math.max(4, index.length * 1.5))) - 1;
      const table = new Uint32Array(mask + 1);
      let length = 0, at = 0;
      const same = (a, b) => {
        if (a === b) return true;
        for (let k = 0; k < attrs.length; k++) {
          const { array, itemSize } = attrs[k][1];
          for (let d = 0; d < itemSize; d++) if (array[a * itemSize + d] !== array[b * itemSize + d]) return false;
        }
        return true;
      };
      for (let i = 0; i < list.length; i++) {
        for (let j = list[i]; j < list[i] + 3; j++) {
          const v = input ? input[j] : j;
          let hash = Math.imul(bits[v * 3], 73856093) ^ Math.imul(bits[v * 3 + 1], 19349663) ^ Math.imul(bits[v * 3 + 2], 83492791);
          let slot = (hash ^ (hash >>> 16)) & mask;
          while (table[slot] && !same(v, unique[table[slot] - 1])) slot = (slot + 1) & mask;
          if (!table[slot]) {
            unique[length++] = v;
            table[slot] = length;
          }
          index[at++] = table[slot] - 1;
        }
      }
      for (const [key, { array, itemSize: n }] of attrs) {
        const out = new Float32Array(length * n);
        for (let i = 0; i < length; i++) for (let d = 0; d < n; d++) out[i * n + d] = array[unique[i] * n + d];
        attributes[key] = out;
      }
      return { ...flags, material, attributes, index };
    }

    // Write slim O(1) campus.bin first (contains zero refined samples, zero paving JSON, zero obstacles).
    const campusWriter = new BlockWriter();
    const walkwayDiff = new Float32Array(grade.heights.length);
    for (let i = 0; i < grade.heights.length; i++) walkwayDiff[i] = grade.walkway[i] - grade.heights[i];

    const campusHeader = {
      version: 2,
      revision,
      world,
      bounds,
      cells,
      width,
      height,
      defaultTiles,
      buildingDatums: campusWriter.raw(buildingDatums),
      grade: {
        meta: grade.meta,
        cols: grade.cols,
        rows: grade.rows,
        parkingLift: terrain.parkingLift,
        lifts: grade.lifts,
        curbRise: paving.footprint.curbRise,
        turfLift: paving.turf.lift,
        heights: campusWriter.grid2d(grade.heights, grade.cols, grade.rows, 2000),
        walkwayDiff: campusWriter.grid2d(walkwayDiff, grade.cols, grade.rows, 2000),
        tracks: grade.tracks,
        railProfile: grade.railProfile,
        roadBridges: grade.roadBridges,
        districtZones,
      },
      walkways: {
        xs: campusWriter.deltaFloats(bakedWalkways.xs, 1000),
        ns: campusWriter.deltaFloats(bakedWalkways.ns, 1000),
        edgesA: campusWriter.deltaUints(bakedWalkways.edgesA),
        edgesB: campusWriter.deltaUints(bakedWalkways.edgesB),
      },
      materials,
      textures,
    };
    const campusGz = gzipSync(campusWriter.pack(campusHeader), { level: 9 });
    writeFileSync(file("campus.bin"), campusGz);
    writeFileSync(file("manifest.json"), JSON.stringify({ version: 2, revision, defaultTiles, cells, width, height }));
    console.log("Wrote slim campus.bin:", (campusGz.length / 1e3).toFixed(1), "KB gz (default tiles:", defaultTiles.join(",") + ")");

    // Dispatch all tiles across parallel worker threads with bounded in-flight memory.
    const defaultCap = maxWorkersEnv > 0 ? maxWorkersEnv : 8;
    const workerCount = Math.min(defaultCap, Math.max(1, cpus().length - 1));
    const workers = Array.from({ length: workerCount }, () =>
      new Worker(workerScript, { workerData: { outputDir: output, codecPath: codecEntry } }),
    );

    let nextTile = 0, completed = 0, totalTileBytes = 0, totalOrigTris = 0, totalFinalTris = 0;
    const defaultTileSizes = new Map();
    const defaultTileSet = new Set(defaultTiles);

    function buildJob(tid) {
      const tb = tileBoxEN(tid);
      const batches = tiles[tid].map(extractBatch);
      // Free tile references once extracted.
      tiles[tid] = null;

      let refinedCells, refinedSamples;
      if (tileRefinedCells[tid].length > 0) {
        refinedCells = new Int32Array(tileRefinedCells[tid]);
        const parts = tileRefinedSamples[tid];
        const totalFloats = parts.reduce((s, p) => s + p.length, 0);
        refinedSamples = new Float32Array(totalFloats);
        let off = 0;
        for (const p of parts) { refinedSamples.set(p, off); off += p.length; }
      }
      tileRefinedCells[tid] = null;
      tileRefinedSamples[tid] = null;

      const paved = clipFootprint(paving.footprint.paved, tb.minE - 0.5, tb.maxE + 0.5, tb.minN - 0.5, tb.maxN + 0.5);
      const raised = clipFootprint(paving.footprint.raised, tb.minE - 0.5, tb.maxE + 0.5, tb.minN - 0.5, tb.maxN + 0.5);
      const turfArr = tileTurf[tid].length > 0 ? new Float32Array(tileTurf[tid]) : undefined;
      tileTurf[tid] = null;
      const obs = tileObstacles[tid];
      tileObstacles[tid] = null;
      const steps = tileSteps[tid];
      tileSteps[tid] = null;

      const nav = { refinedCells, refinedSamples, paved, raised, turfEdges: turfArr, obstacles: obs, steps };
      const transfer = new Set();
      for (const b of batches) {
        for (const arr of Object.values(b.attributes)) transfer.add(arr.buffer);
        if (b.index) transfer.add(b.index.buffer);
        if (b.matrix) transfer.add(b.matrix.buffer);
        if (b.tint) transfer.add(b.tint.buffer);
      }
      if (refinedCells) transfer.add(refinedCells.buffer);
      if (refinedSamples) transfer.add(refinedSamples.buffer);
      if (paved) { transfer.add(paved.rowCounts.buffer); transfer.add(paved.edges.buffer); }
      if (raised) { transfer.add(raised.rowCounts.buffer); transfer.add(raised.edges.buffer); }
      if (turfArr) transfer.add(turfArr.buffer);
      return { job: { tileId: tid, tileBounds: tb, batches, nav }, transfer: [...transfer] };
    }

    await new Promise((resolveAll, rejectAll) => {
      let failed = false;
      const feed = (worker) => {
        if (failed || nextTile >= tileCount) return;
        const tid = nextTile++;
        const { job, transfer } = buildJob(tid);
        worker.postMessage(job, transfer);
      };
      for (const worker of workers) {
        worker.on("message", (res) => {
          if (failed) return;
          if (!res.ok) {
            failed = true;
            rejectAll(new Error(`Tile ${res.tileId} failed: ${res.error}`));
            return;
          }
          completed++;
          totalTileBytes += res.gzBytes;
          totalOrigTris += res.origTris;
          totalFinalTris += res.finalTris;
          if (defaultTileSet.has(res.tileId)) defaultTileSizes.set(res.tileId, res.gzBytes);
          if (completed % 100 === 0 || completed === tileCount) {
            console.log(`Baked ${completed}/${tileCount} tiles (${(totalTileBytes / 1e6).toFixed(1)} MB gz)`);
          }
          if (completed === tileCount) resolveAll();
          else feed(worker);
        });
        worker.on("error", (err) => {
          if (!failed) { failed = true; rejectAll(err); }
        });
        feed(worker);
      }
    });

    await Promise.all(workers.map(w => w.terminate()));

    let defaultTileTotal = 0;
    for (const id of defaultTiles) defaultTileTotal += defaultTileSizes.get(id) ?? 0;
    const elapsedSec = ((performance.now() - tStart) / 1000).toFixed(1);
    console.log(
      `Done in ${elapsedSec}s! campus.bin: ${(campusGz.length / 1e3).toFixed(1)} KB | ` +
      `Default startup (${defaultTiles.length} tiles): ${(defaultTileTotal / 1e3).toFixed(1)} KB | ` +
      `All ${tileCount} tiles: ${(totalTileBytes / 1e6).toFixed(1)} MB | ` +
      `Tris: ${totalOrigTris} -> ${totalFinalTris} (${(100 * totalFinalTris / Math.max(1, totalOrigTris)).toFixed(1)}%)`,
    );
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
}

await run();
