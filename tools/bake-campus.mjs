// Run the same scene generator as the browser, then partition its static meshes.
// The only browser API used by the generator is the 2D canvas for procedural maps.
import { build } from "esbuild";
import { createCanvas, ImageData } from "@napi-rs/canvas";
import { mkdirSync, readFileSync, writeFileSync, mkdtempSync, rmSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import { join } from "node:path";
import { gzipSync } from "node:zlib";
import { createHash } from "node:crypto";

const client = fileURLToPath(new URL("../client/", import.meta.url));
const [output, revision] = process.argv.slice(2);
if (!output || !revision) throw new Error("Use npm run build to bake campus");
mkdirSync(output, { recursive: true });
const file = name => join(output, name);
globalThis.document = { createElement(tag) {
  if (tag !== "canvas") throw new Error("Unexpected element " + tag);
  return createCanvas(1, 1);
} };
globalThis.fetch = async url => new Response(readFileSync(join(client, "public", url)));
const scratch = mkdtempSync(join(client, ".bake-"));
const entry = join(scratch, "scene.mjs");
const { Scene, Matrix4, loadWorld, Terrain, computeMapBounds, clipWorldToBounds, buildScene } = await (async () => {
  try {
    await build({
      stdin: { contents: `
        export {Scene, Matrix4} from "three";
        export {loadWorld, buildScene} from "./src/world";
        export {Terrain} from "./src/terrain";
        export {computeMapBounds, clipWorldToBounds} from "./src/bounds";
      `, resolveDir: client },
      outfile: entry, bundle: true, platform: "node", format: "esm",
    });
    return await import(pathToFileURL(entry).href);
  } finally {
    rmSync(scratch, { recursive: true });
  }
})();

console.log("Baking campus terrain, landmarks and roads…");
const raw = await loadWorld("/data/world.json"), survey = await Terrain.load();
const bounds = computeMapBounds(raw, survey);
const world = clipWorldToBounds(raw, bounds), terrain = survey.cropToBounds(bounds);
const scene = new Scene();
let paving;
const obstacles = buildScene(scene, world, terrain, 8, data => { paving = data; });
scene.updateMatrixWorld(true);

// The tile edges follow the coarse heightfield grid, including its partial last row and column.
// At 3 m per cell this fits the initial 100 m radius in four tiles at the Arts Quad.
const cells = 41;
const { cols, rows, stepE, stepN } = terrain;
const width = Math.ceil((cols - 1) / cells), height = Math.ceil((rows - 1) / cells);
const tiles = Array.from({ length: width * height }, () => []);
function tileAt(e, z) {
  const x = Math.max(0, Math.min(width - 1, Math.floor((e - bounds.minE) / (stepE * cells))));
  const y = Math.max(0, Math.min(height - 1, Math.floor((-z - bounds.minN) / (stepN * cells))));
  return y * width + x;
}

// A length-prefixed JSON directory followed by aligned typed arrays. Keeping like
// bytes together lets gzip compress the Float32 grids without changing precision.
function archive(name, data) {
  const blocks = [];
  let offset = 0;
  const header = Buffer.from(JSON.stringify(data, (key, value) => {
    if (!ArrayBuffer.isView(value)) return value;
    const ref = { $array: value.constructor.name, offset, length: value.length };
    const src = Buffer.from(value.buffer, value.byteOffset, value.byteLength);
    const stride = value.BYTES_PER_ELEMENT;
    const bytes = Buffer.alloc(Math.ceil(src.length / 4) * 4);
    for (let b = 0; b < stride; b++) {
      for (let i = 0; i < value.length; i++) bytes[b * value.length + i] = src[i * stride + b];
    }
    blocks.push(bytes);
    offset += bytes.length;
    return ref;
  }));
  const size = Buffer.alloc(4);
  size.writeUInt32LE(header.length);
  const packed = gzipSync(Buffer.concat([size, header, ...blocks]), { level: 4 });
  writeFileSync(file(name), packed);
  return packed.length;
}

const materials = [], materialIds = new Map(), textures = {};
function materialId(mat) {
  if (materialIds.has(mat)) return materialIds.get(mat);
  // Serialize only references here. Canvas pixels are shared PNGs fetched by tiles that use them.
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

// Collect references first, then process one tile at a time. No second copy of
// the multi-gigabyte campus is needed in memory.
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
    const ids = new Uint16Array(count), counts = new Uint32Array(tiles.length);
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
    const lists = new Uint32Array(tiles.length);
    const bins = Array.from(counts, n => n ? new Uint32Array(n) : null);
    for (let i = 0; i < count; i++) bins[ids[i]][lists[ids[i]]++] = instanced ? i : group.start + 3 * i;
    bins.forEach((list, i) => {
      if (list) tiles[i].push({ flags, material, geo, list, instances: instanced ? mesh : null });
    });
  }
});
console.log("Partitioned", triangles, "triangles and", instances, "instances into", tiles.length, "tiles");

// Reuse vertices only when every attribute agrees, preserving sharp normals,
// UV seams, paint and the exact vertex coordinates used for walking.
function pack({ flags, material, geo, list, instances }) {
  const attributes = {}, batch = { ...flags, material, attributes };
  const attrs = Object.entries(geo.attributes);
  for (const [name, a] of attrs) {
    if (!(a.array instanceof Float32Array) || a.normalized || a.isInterleavedBufferAttribute ||
        a.itemSize !== (name === "uv" ? 2 : 3))
      throw new Error("Unsupported attribute in " + flags.name);
  }
  if (instances) {
    for (const [key, a] of attrs) attributes[key] = a.array;
    if (geo.index) batch.index = geo.index.array;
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
  const mask = 2 ** Math.ceil(Math.log2(index.length * 1.5)) - 1;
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
  for (let i = 0; i < list.length; i++) for (let j = list[i]; j < list[i] + 3; j++) {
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
  for (const [key, { array, itemSize: n }] of attrs) {
    const out = new Float32Array(length * n);
    for (let i = 0; i < length; i++) for (let d = 0; d < n; d++) out[i * n + d] = array[unique[i] * n + d];
    attributes[key] = out;
  }
  batch.index = length < 65535 ? new Uint16Array(index) : index;
  return batch;
}

const navigation = archive("campus.bin", {
  revision, world, bounds, obstacles, paving, grade: terrain.snapshotGrade(),
  materials, textures, cells, width, height,
});
let bytes = 0;
for (const [id, tile] of tiles.entries()) {
  bytes += archive(id + ".bin", tile.map(pack));
  if ((id + 1) % width === 0) console.log("Wrote", id + 1, "of", tiles.length, "tiles");
}
console.log("Campus data:", (navigation / 1e6).toFixed(1), "MB. Detail tiles:", (bytes / 1e6).toFixed(1), "MB.");
