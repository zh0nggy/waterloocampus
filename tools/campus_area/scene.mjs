// Node entry bundled by export.py. Mirror main.ts through the static scene build.
import fs from "node:fs";
import path from "node:path";
import * as THREE from "three";
import { GLTFExporter } from "three/addons/exporters/GLTFExporter.js";
import { buildScene, loadWorld } from "../../client/src/world";
import { Terrain } from "../../client/src/terrain";
import { computeMapBounds, clipWorldToBounds } from "../../client/src/bounds";

const out = process.argv[2];
const input = fs.readFileSync(0);
const end = input.indexOf(10);
const { area, context, grid, views } = JSON.parse(input.subarray(0, end));
const cells = input.subarray(end + 1);
if (cells.length !== grid.width * grid.height) throw Error("Invalid area mask");
const writeJSON = (name, obj) => fs.writeFileSync(path.join(out, name), JSON.stringify(obj, null, 2), { flag: "wx" });

globalThis.fetch = async url => new Response(fs.readFileSync("client/public" + url));
// Builders create canvas textures. The inspection model only carries base and vertex colours.
globalThis.document = { createElement: () => ({ width: 256, height: 256,
  getContext: () => new Proxy({}, { get: (_, key) => key === "createLinearGradient"
    ? () => ({ addColorStop() {} }) : () => {} }) }) };
globalThis.FileReader = class {
  async readAsArrayBuffer(blob) {
    this.result = await blob.arrayBuffer();
    this.onloadend();
  }
};

const raw = await loadWorld("/data/world.json");
const ground = await Terrain.load();
const bounds = computeMapBounds(raw, ground);
const terrain = ground.cropToBounds(bounds);
const scene = new THREE.Scene();
buildScene(scene, clipWorldToBounds(raw, bounds), terrain, 1);
scene.updateMatrixWorld(true);

function inside(a, b, c) {
  const x0 = Math.max(0, Math.floor(Math.min(a.x,b.x,c.x)) - grid.e);
  const x1 = Math.min(grid.width - 1, Math.floor(Math.max(a.x,b.x,c.x)) - grid.e);
  const y0 = Math.max(0, Math.floor(-Math.max(a.z,b.z,c.z)) - grid.n);
  const y1 = Math.min(grid.height - 1, Math.floor(-Math.min(a.z,b.z,c.z)) - grid.n);
  if (x1 < x0) return false;
  for (let y = y0; y <= y1; y++)
    for (let x = x0; x <= x1; x++) if (cells[y * grid.width + x]) return true;
  return false;
}

const model = new THREE.Group();
model.name = area;
const batches = [];
const vectors = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
const ids = [0, 0, 0], matrix = new THREE.Matrix4(), tint = new THREE.Color(), rgb = new THREE.Color();
const vertexTint = new THREE.Color();
let triangles = 0;
scene.traverseVisible(mesh => {
  if (!mesh.isMesh) return;
  const { index, attributes, groups, drawRange } = mesh.geometry;
  const { position, color } = attributes;
  const total = index?.count ?? position.count;
  const multi = Array.isArray(mesh.material);
  for (const group of multi ? groups : [{ start: 0, count: total }]) {
    const source = multi ? mesh.material[group.materialIndex] : mesh.material;
    if (!source.visible) continue;
    const positions = [], colors = [];
    const stop = Math.min(total, group.start + group.count, drawRange.start + drawRange.count);
    for (let k = 0; k < (mesh.isInstancedMesh ? mesh.count : 1); k++) {
      matrix.copy(mesh.matrixWorld);
      if (mesh.isInstancedMesh) {
        mesh.getMatrixAt(k, matrix);
        matrix.premultiply(mesh.matrixWorld);
      }
      tint.set(0xffffff);
      if (mesh.instanceColor) mesh.getColorAt(k, tint);
      if (source.color) tint.multiply(source.color);
      const flip = (matrix.determinant() < 0) !== (source.side === THREE.BackSide);
      for (let i = Math.max(group.start, drawRange.start); i+2 < stop; i+=3) {
        for (let j = 0; j < 3; j++) {
          const v = flip ? i+2-j : i+j;
          ids[j] = index ? index.getX(v) : v;
          vectors[j].fromBufferAttribute(position, ids[j]).applyMatrix4(matrix);
          const { x, y, z } = vectors[j];
          if (!Number.isFinite(x+y+z)) throw Error("Nonfinite position in " + mesh.name);
        }
        if (!inside(...vectors)) continue;
        for (let j = 0; j < 3; j++) {
          const { x, y, z } = vectors[j];
          positions.push(x,y,z);
          rgb.copy(tint);
          if (source.vertexColors && color) rgb.multiply(vertexTint.fromBufferAttribute(color, ids[j]));
          colors.push(rgb.r, rgb.g, rgb.b);
        }
      }
    }
    if (!positions.length) continue;
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide,
      transparent: source.transparent, opacity: source.opacity });
    const batch = new THREE.Mesh(geometry, mat);
    const name = mesh.name || mesh.parent.name || "mesh";
    batch.name = String(batches.length).padStart(4,"0") + "-" + name;
    batch.userData = { source: name, parentBatch: mesh.parent.name, area };
    model.add(batch);
    triangles += positions.length/9;
    batches.push({ ...batch.userData, name: batch.name, triangles: positions.length/9 });
  }
});
if (!triangles) throw Error("No triangles in the export");
const glb = await new GLTFExporter().parseAsync(model, { binary: true });
fs.writeFileSync(path.join(out, area + ".glb"), Buffer.from(glb), { flag: "wx" });
for (const view of Object.values(views)) {
  if (!view.eye) continue;
  view.z = terrain.surfaceHeightAt(...view.eye) + view.height;
  view.url = "/?pos=" + view.eye.join(",") + "&yaw=" + view.yaw + "&pitch=" + view.pitch + "&fp=1&overlay=0";
}
writeJSON("views.json", views);
// Preserve the ledger's IDs. Runtime clipping can split and renumber paths.
const ledger = JSON.parse(fs.readFileSync(path.join(out, "ledger.json"), "utf8"));
const profiles = {};
for (const p of ledger.paths) for (const segment of p.segments) {
  const i = segment.index, [x, y] = p.points[i], [u, v] = p.points[i+1];
  const length = Math.hypot(u-x, v-y);
  const steps = Math.ceil(length);
  const edge = Math.max(0, p.half_width_m - 0.05);
  const rows = [];
  for (let j = 0; j <= steps; j++) {
    const t = j/steps;
    rows.push([-edge, 0, edge].map(d => {
      const e = x + t*(u-x) - d*(v-y)/length;
      const n = y + t*(v-y) + d*(u-x)/length;
      return [e, n, terrain.surfaceHeightAt(e,n)];
    }));
  }
  profiles["p" + p.index + "-" + i] = { kind: p.kind, name: p.name, scope: segment.scope,
    bridge: !!p.bridge, step: length/steps, width: 2*edge, rows };
}
writeJSON("profiles.json", profiles);
writeJSON("manifest.json", { area, context, grid, bounds, triangles, batches,
  axes: "metres, glTF (east, up, -north), Blender (east, north, up)" });
console.log(batches.length, "batches,", triangles, "triangles");
