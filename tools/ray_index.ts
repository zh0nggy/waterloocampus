import * as THREE from "three";

// Many checks look straight down at the paving, which is one mesh for the whole map. Testing every triangle for every look took the
// larger part of an hour, so rays that point straight down only see the triangles filed under their own square.

const CELL = 8, MANY = 20000;

/** Speeds up rays straight down on every large mesh of a finished scene. The hits stay exactly the same. */
export function indexDownRays(scene: THREE.Object3D): void {
  scene.updateMatrixWorld(true);
  scene.traverse(object => {
    const mesh = object as THREE.Mesh, at = mesh.geometry?.getAttribute("position"), order = mesh.geometry?.getIndex();
    if (!mesh.isMesh || (mesh as THREE.InstancedMesh).isInstancedMesh || (mesh as THREE.SkinnedMesh).isSkinnedMesh || !at || (order?.count ?? at.count) < MANY * 3 || mesh.geometry.drawRange.count !== Infinity) return;
    let cells: Map<number, number[]> | undefined; const corner = (k: number) => order ? order.getX(k) : k, key = (i: number, j: number) => (i + 4096) * 8192 + j + 4096;
    const file = () => {
      cells = new Map(); const xs = new Float32Array(at.count), zs = new Float32Array(at.count), v = new THREE.Vector3();
      for (let i = 0; i < at.count; i++) { v.fromBufferAttribute(at, i).applyMatrix4(mesh.matrixWorld); xs[i] = v.x; zs[i] = v.z; }
      for (let t = 0; t + 2 < (order?.count ?? at.count); t += 3) {
        const [a, b, c] = [corner(t), corner(t + 1), corner(t + 2)], low = (s: Float32Array) => Math.floor((Math.min(s[a], s[b], s[c]) - 0.01) / CELL), high = (s: Float32Array) => Math.floor((Math.max(s[a], s[b], s[c]) + 0.01) / CELL);
        for (let i = low(xs); i <= high(xs); i++) for (let j = low(zs); j <= high(zs); j++) { const own = cells.get(key(i, j)); if (own) own.push(t); else cells.set(key(i, j), [t]); }
      }
    };
    const plain = mesh.raycast.bind(mesh);
    mesh.raycast = (ray, hits) => {
      const { origin: o, direction: d } = ray.ray;
      if (d.x !== 0 || d.z !== 0) return plain(ray, hits);
      if (!cells) file();
      const own = cells!.get(key(Math.floor(o.x / CELL), Math.floor(o.z / CELL))); if (!own) return;
      const geometry = new THREE.BufferGeometry(); for (const [name, value] of Object.entries(mesh.geometry.attributes)) geometry.setAttribute(name, value);
      geometry.setIndex(own.flatMap(t => [corner(t), corner(t + 1), corner(t + 2)]));
      // A mesh with several materials keeps the material of each triangle
      if (Array.isArray(mesh.material)) own.forEach((t, i) => {
        const group = mesh.geometry.groups.find(g => t >= g.start && t < g.start + g.count)?.materialIndex ?? -1, last = geometry.groups[geometry.groups.length - 1];
        if (group < 0) return;
        if (last && last.materialIndex === group && last.start + last.count === i * 3) last.count += 3; else geometry.addGroup(i * 3, 3, group);
      });
      if (!mesh.geometry.boundingSphere) mesh.geometry.computeBoundingSphere(); if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
      geometry.boundingSphere = mesh.geometry.boundingSphere; geometry.boundingBox = mesh.geometry.boundingBox;
      const part = new THREE.Mesh(geometry, mesh.material); part.matrixWorld.copy(mesh.matrixWorld);
      const found: THREE.Intersection[] = []; part.raycast(ray, found);
      for (const hit of found) { hit.object = mesh; if (hit.faceIndex != null) hit.faceIndex = own[hit.faceIndex] / 3; hits.push(hit); }
    };
  });
}
