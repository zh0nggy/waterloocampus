import assert from "node:assert/strict";
import * as THREE from "three";
import type { WorldData } from "@wc/shared";
import { computeMapBounds, type MapBounds } from "../client/src/bounds";
import { cutAtMapEdge, roomsOnSide, sidesOfMap } from "../client/src/mapEdge";
import type { Terrain } from "../client/src/terrain";

// Nothing sticks out past the edge of the map, and every building that the edge cuts is closed there (user, A20, 2026-12-30).

/** Tufts of the lawn and sleepers of the railway are drawn as copies, so a copy may reach this far past the line. */
const COPY = 1;

/** Everything of a finished campus that reaches past a side of the map, by mesh. */
export function pastEdge(scene: THREE.Object3D, bounds: MapBounds): string[] {
  const found: string[] = [], { minE, maxE, minN, maxN } = bounds, over = (x: number, z: number) => Math.max(minE - x, x - maxE, minN + z, -z - maxN); scene.updateMatrixWorld(true);
  scene.traverse(object => {
    const mesh = object as THREE.InstancedMesh; if (!(mesh as THREE.Mesh).isMesh || /^(terrain|water)/.test(mesh.name)) return;
    let most = -Infinity, at = [0, 0]; const v = new THREE.Vector3(), see = (x: number, z: number) => { const d = over(x, z); if (d > most) { most = d; at = [x, -z]; } }, where = () => at.map(n => n.toFixed(1)).join();
    if (mesh.isInstancedMesh) { const m = new THREE.Matrix4(); for (let i = 0; i < mesh.count; i++) { mesh.getMatrixAt(i, m); see(m.elements[12], m.elements[14]); } if (most > COPY) found.push(`${mesh.name} by ${most.toFixed(2)} m at ${where()}`); return; }
    const p = mesh.geometry.getAttribute("position"); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(mesh.matrixWorld); see(v.x, v.z); }
    if (most > 0.02) found.push(`${mesh.name || "a mesh"} by ${most.toFixed(2)} m at ${where()}`);
  });
  return found;
}

/** Cut buildings that can be looked into from outside: rays through the line a little above the ground, every half metre. */
export function openRooms(scene: THREE.Object3D, world: WorldData, terrain: Terrain): { open: string[]; checked: number } {
  const open: string[] = []; let checked = 0;
  for (const s of sidesOfMap(terrain.meta)) {
    // Every triangle that lies in the cut
    const flat: number[][] = []; scene.traverse(o => {
      const m = o as THREE.InstancedMesh; if (!(m as THREE.Mesh).isMesh || m.isInstancedMesh || !/-trim$/.test(m.name)) return;
      const p = m.geometry.getAttribute("position").array, on = (i: number) => Math.abs((s.axis ? -p[i + 2] : p[i]) - s.at) < 0.005;
      for (let i = 0; i + 8 < p.length; i += 9) if (on(i) && on(i + 3) && on(i + 6)) flat.push([0, 3, 6].flatMap(k => [s.axis ? p[i + k] : -p[i + k + 2], p[i + k + 1]]));
    });
    const covered = (a: number, y: number) => flat.some(([p, q, r, t, u, v]) => { const side = (c: number, d: number, e: number, f: number) => (e - c) * (y - d) - (f - d) * (a - c), k = [side(p, q, r, t), side(r, t, u, v), side(u, v, p, q)]; return k.every(w => w >= -1e-4) || k.every(w => w <= 1e-4); });
    for (const b of world.buildings) for (const [from, to] of roomsOnSide(b.footprint, s)) for (let a = from + 0.3; a < to - 0.3; a += 0.5) {
      const near = s.at - s.out * 0.02, y = (s.axis ? terrain.heightAt(a, near) : terrain.heightAt(near, a)) + 1.5; checked++;
      if (!covered(a, y)) open.push(`${b.id} is open at ${(s.axis ? [a, s.at] : [s.at, a]).map(v => v.toFixed(1)).join()}`);
    }
  }
  return { open, checked };
}

/** The test campus runs on past the edge of the map. This cuts the finished scene where the app does, so it has to be the last check. */
export function checkMapEdge(scene: THREE.Object3D, world: WorldData, terrain: Terrain): void {
  const whole = pastEdge(scene, terrain.meta); assert.equal(whole.length, 0, `The scene reaches past its own ground: ${whole.slice(0, 6).join("; ")}`);
  const bounds = computeMapBounds(world, terrain), cropped = Object.create(terrain, { meta: { value: { ...terrain.meta, ...bounds } } }) as Terrain; cutAtMapEdge(scene, world.buildings, cropped);
  const past = pastEdge(scene, bounds), { open, checked } = openRooms(scene, world, cropped);
  assert.equal(past.length, 0, `Past the edge of the map: ${past.slice(0, 8).join("; ")}`); assert.equal(open.length, 0, `Cut open at the edge of the map: ${open.slice(0, 8).join("; ")}`);
  assert.ok(checked > 60, `only ${checked} places of the cut buildings were checked`);
  console.log(`Edge of the map: nothing reaches past it, and ${checked} places of the cut buildings are closed.`);
}
