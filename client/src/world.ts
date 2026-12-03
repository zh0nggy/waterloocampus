import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { Building, BuildingKind, Path, Vec2, WorldData } from "@wc/shared";

// Local data coords are (x = east, y = north). Three.js world is (x = east, y = up, z = -north).

const WALL_COLORS: Record<BuildingKind, number> = {
  academic: 0xc9b9a3, // concrete / limestone
  residence: 0xb5735a, // brick
  athletic: 0x9fb4c4,
  service: 0x9a9a92,
  other: 0xd8cfc0,
};
const ROOF_COLOR = 0x6d6f73;

const PATH_STYLE = {
  footway: { width: 2.6, color: 0xd9d2c3, y: 0.03 },
  road: { width: 7, color: 0x5b5d60, y: 0.02 },
} as const;

export async function loadWorld(url: string): Promise<WorldData> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Failed to load ${url}: ${res.status}`);
  return res.json();
}

/** Small deterministic per-building tint so merged buildings don't look identical. */
function hashTint(id: string): number {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619);
  return ((h >>> 0) % 1000) / 1000;
}

function buildingGeometry(b: Building): THREE.BufferGeometry | null {
  const shape = new THREE.Shape(b.footprint.map(([x, y]) => new THREE.Vector2(x, y)));
  const geo: THREE.BufferGeometry = new THREE.ExtrudeGeometry(shape, { depth: b.height, bevelEnabled: false });
  geo.rotateX(-Math.PI / 2); // (x, north, up) -> (x, up, -north)

  const wall = new THREE.Color(WALL_COLORS[b.kind]);
  const t = hashTint(b.id);
  wall.offsetHSL((t - 0.5) * 0.04, (t - 0.5) * 0.1, (t - 0.5) * 0.12);
  const roof = new THREE.Color(ROOF_COLOR).offsetHSL(0, 0, (t - 0.5) * 0.08);

  const normals = geo.getAttribute("normal");
  const colors = new Float32Array(normals.count * 3);
  for (let i = 0; i < normals.count; i++) {
    const c = normals.getY(i) > 0.5 ? roof : wall;
    colors.set([c.r, c.g, c.b], i * 3);
  }
  geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  geo.deleteAttribute("uv");
  return geo;
}

function buildBuildings(buildings: Building[]): THREE.Mesh {
  const geos = buildings.map(buildingGeometry).filter((g): g is THREE.BufferGeometry => g !== null);
  const merged = mergeGeometries(geos, false);
  geos.forEach((g) => g.dispose());
  const mesh = new THREE.Mesh(merged, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }));
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

/** Flat ribbon along a polyline, one quad per segment. */
function ribbon(points: Vec2[], width: number, y: number, out: number[]): void {
  const hw = width / 2;
  for (let i = 0; i < points.length - 1; i++) {
    const [x1, n1] = points[i];
    const [x2, n2] = points[i + 1];
    const dx = x2 - x1, dn = n2 - n1;
    const len = Math.hypot(dx, dn);
    if (len < 0.01) continue;
    // Perpendicular in (east, north), extended slightly so segment joints overlap.
    const px = (-dn / len) * hw, pn = (dx / len) * hw;
    const ex = (dx / len) * hw * 0.5, en = (dn / len) * hw * 0.5;
    const a = [x1 - ex + px, n1 - en + pn], b = [x1 - ex - px, n1 - en - pn];
    const c = [x2 + ex + px, n2 + en + pn], d = [x2 + ex - px, n2 + en - pn];
    // Convert to world (x, y, -north); wind so the face points up.
    for (const [e, n] of [a, b, c, c, b, d]) out.push(e, y, -n);
  }
}

function buildPaths(paths: Path[]): THREE.Group {
  const group = new THREE.Group();
  for (const kind of ["road", "footway"] as const) {
    const style = PATH_STYLE[kind];
    const verts: number[] = [];
    for (const p of paths) if (p.kind === kind) ribbon(p.points, style.width, style.y, verts);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(verts, 3));
    geo.computeVertexNormals();
    const mat = new THREE.MeshStandardMaterial({
      color: style.color, roughness: 1, side: THREE.DoubleSide,
      polygonOffset: true, polygonOffsetFactor: kind === "footway" ? -2 : -1, polygonOffsetUnits: -1,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.receiveShadow = true;
    group.add(mesh);
  }
  return group;
}

export function buildScene(scene: THREE.Scene, world: WorldData): void {
  scene.background = new THREE.Color(0xb9d3e8);
  scene.fog = new THREE.Fog(0xb9d3e8, 150, 1100);

  scene.add(new THREE.HemisphereLight(0xdfeeff, 0x6b7a4a, 1.1));

  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(6000, 6000),
    new THREE.MeshStandardMaterial({ color: 0x7fa35a, roughness: 1 }),
  );
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);

  scene.add(buildBuildings(world.buildings));
  scene.add(buildPaths(world.paths));
}

/** Sun whose shadow frustum follows the player, so shadows stay sharp near you. */
export function createSun(scene: THREE.Scene): (focus: THREE.Vector3) => void {
  const sun = new THREE.DirectionalLight(0xfff1d6, 2.4);
  const offset = new THREE.Vector3(-120, 200, 80);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  const s = sun.shadow.camera;
  s.left = -120; s.right = 120; s.top = 120; s.bottom = -120; s.near = 10; s.far = 600;
  sun.shadow.bias = -0.0005;
  sun.shadow.normalBias = 0.5;
  scene.add(sun, sun.target);
  return (focus) => {
    sun.target.position.set(Math.round(focus.x), 0, Math.round(focus.z));
    sun.position.copy(sun.target.position).add(offset);
  };
}
