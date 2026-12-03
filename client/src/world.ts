import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { Building, BuildingKind, BuildingPart, Path, RoofShape, Vec2, WorldData } from "@wc/shared";

// Local data coords are (x = east, y = north). Three.js world is (x = east, y = up, z = -north).

const WALL_COLORS: Record<BuildingKind, number> = {
  academic: 0xc9b9a3, // concrete / limestone
  residence: 0xb5735a, // brick
  athletic: 0x9fb4c4,
  service: 0x9a9a92,
  other: 0xd8cfc0,
};

const MATERIAL_COLORS: Record<string, number> = {
  brick: 0xab6f5a,
  concrete: 0xc8c0b4,
  glass: 0x6a7f90,
  metal: 0xaab2b8,
  stone: 0xc5bca9,
  wood: 0x9c7b5c,
  plaster: 0xd8d0c2,
  cement_block: 0xbdb7ad,
};

const ROOF_COLOR = 0x6d6f73;
const PITCHED_ROOF_COLOR = 0x5c4f49;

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

function resolveWallColor(b: Building, part: BuildingPart, tint: number): THREE.Color {
  const rawColour = part.colour ?? b.colour;
  const mat = part.material ?? b.material;
  let color: THREE.Color;
  let tintScale = 1;

  if (rawColour) {
    color = new THREE.Color(rawColour);
    tintScale = 0.35; // keep curated / OSM colors close to their authored tone
  } else if (mat && mat in MATERIAL_COLORS) {
    color = new THREE.Color(MATERIAL_COLORS[mat]);
    tintScale = 0.6;
  } else {
    color = new THREE.Color(WALL_COLORS[b.kind]);
  }
  color.offsetHSL((tint - 0.5) * 0.03 * tintScale, (tint - 0.5) * 0.08 * tintScale, (tint - 0.5) * 0.1 * tintScale);
  return color;
}

function resolveRoofColor(b: Building, part: BuildingPart, roofShape: RoofShape | undefined, tint: number): THREE.Color {
  const rawRoof = part.roofColour ?? b.roofColour;
  if (rawRoof) return new THREE.Color(rawRoof);
  if (roofShape === "round" && (part.material ?? b.material) === "glass") {
    return resolveWallColor(b, part, tint).offsetHSL(0, 0.05, 0.06);
  }
  const base = roofShape && roofShape !== "flat" ? PITCHED_ROOF_COLOR : ROOF_COLOR;
  return new THREE.Color(base).offsetHSL(0, 0, (tint - 0.5) * 0.07);
}

/** Principal horizontal axis (unit u along longest edge, unit v perpendicular) and projected bounds. */
function orientedBounds(ring: Vec2[]) {
  let bestLen = 0, ux = 1, uy = 0;
  for (let i = 0; i < ring.length; i++) {
    const [x1, y1] = ring[i];
    const [x2, y2] = ring[(i + 1) % ring.length];
    const dx = x2 - x1, dy = y2 - y1;
    const len = Math.hypot(dx, dy);
    if (len > bestLen) { bestLen = len; ux = dx / len; uy = dy / len; }
  }
  const vx = -uy, vy = ux;
  let uMin = Infinity, uMax = -Infinity, vMin = Infinity, vMax = -Infinity;
  for (const [x, y] of ring) {
    const u = x * ux + y * uy;
    const v = x * vx + y * vy;
    if (u < uMin) uMin = u;
    if (u > uMax) uMax = u;
    if (v < vMin) vMin = v;
    if (v > vMax) vMax = v;
  }
  return { ux, uy, vx, vy, uMin, uMax, vMin, vMax, uSpan: uMax - uMin, vSpan: vMax - vMin };
}

function colorizeFlatGeometry(geo: THREE.BufferGeometry, color: THREE.Color): THREE.BufferGeometry {
  const nonIndexed = geo.index ? geo.toNonIndexed() : geo;
  if (nonIndexed !== geo) geo.dispose();
  nonIndexed.deleteAttribute("uv");
  nonIndexed.computeVertexNormals();
  const count = nonIndexed.getAttribute("position").count;
  const colors = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) colors.set([color.r, color.g, color.b], i * 3);
  nonIndexed.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  return nonIndexed;
}

/** Build an optional non-flat roof cap sitting at `wallTop` for simple (hole-free) footprints. */
function roofCapGeometry(
  ring: Vec2[],
  wallTop: number,
  roofH: number,
  shape: RoofShape,
  roofColor: THREE.Color,
): THREE.BufferGeometry | null {
  if (roofH < 0.3 || ring.length < 3) return null;

  if (shape === "round") {
    // Barrel vault along the footprint's long axis (e.g. Davis Centre glass atrium).
    const ob = orientedBounds(ring);
    if (ob.uSpan < 1 || ob.vSpan < 1) return null;
    const segs = 8;
    const verts: number[] = [];
    const toWorld = (u: number, v: number, y: number): [number, number, number] => {
      const e = u * ob.ux + v * ob.vx;
      const n = u * ob.uy + v * ob.vy;
      return [e, y, -n];
    };
    const archPt = (u: number, t: number): [number, number, number] => {
      const v = ob.vMin + t * ob.vSpan;
      const y = wallTop + Math.sin(t * Math.PI) * roofH;
      return toWorld(u, v, y);
    };
    for (let i = 0; i < segs; i++) {
      const t0 = i / segs, t1 = (i + 1) / segs;
      const a = archPt(ob.uMin, t0), b = archPt(ob.uMax, t0);
      const c = archPt(ob.uMax, t1), d = archPt(ob.uMin, t1);
      verts.push(...a, ...b, ...c, ...a, ...c, ...d);
      // End caps
      const baseMin0 = toWorld(ob.uMin, ob.vMin + t0 * ob.vSpan, wallTop);
      const baseMin1 = toWorld(ob.uMin, ob.vMin + t1 * ob.vSpan, wallTop);
      verts.push(...baseMin0, ...a, ...d, ...baseMin0, ...d, ...baseMin1);
      const baseMax0 = toWorld(ob.uMax, ob.vMin + t0 * ob.vSpan, wallTop);
      const baseMax1 = toWorld(ob.uMax, ob.vMin + t1 * ob.vSpan, wallTop);
      verts.push(...baseMax0, ...c, ...b, ...baseMax0, ...baseMax1, ...c);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(verts, 3));
    return colorizeFlatGeometry(g, roofColor);
  }

  if (shape === "gabled" || shape === "hipped") {
    const ob = orientedBounds(ring);
    if (ob.uSpan < 1 || ob.vSpan < 1) return null;
    const inset = shape === "hipped" ? Math.min(ob.vSpan * 0.45, ob.uSpan * 0.3) : 0;
    const vMid = (ob.vMin + ob.vMax) * 0.5;
    const uA = ob.uMin + inset, uB = ob.uMax - inset;
    const toWorld = (u: number, v: number, y: number): [number, number, number] => [
      u * ob.ux + v * ob.vx,
      y,
      -(u * ob.uy + v * ob.vy),
    ];
    const p00 = toWorld(ob.uMin, ob.vMin, wallTop);
    const p10 = toWorld(ob.uMax, ob.vMin, wallTop);
    const p11 = toWorld(ob.uMax, ob.vMax, wallTop);
    const p01 = toWorld(ob.uMin, ob.vMax, wallTop);
    const rA = toWorld(uA, vMid, wallTop + roofH);
    const rB = toWorld(uB, vMid, wallTop + roofH);
    const verts: number[] = [
      // Two long sloped faces
      ...p00, ...p10, ...rB, ...p00, ...rB, ...rA,
      ...p11, ...p01, ...rA, ...p11, ...rA, ...rB,
      // Two end faces (triangular gable walls or hipped slopes)
      ...p01, ...p00, ...rA,
      ...p10, ...p11, ...rB,
    ];
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(verts, 3));
    return colorizeFlatGeometry(g, roofColor);
  }

  // Pyramidal / dome fallback: fan from every outer edge to centroid apex (works on any simple polygon).
  let cx = 0, cy = 0;
  for (const [x, y] of ring) { cx += x; cy += y; }
  cx /= ring.length; cy /= ring.length;
  const apex: [number, number, number] = [cx, wallTop + roofH, -cy];
  const verts: number[] = [];
  for (let i = 0; i < ring.length; i++) {
    const [x1, y1] = ring[i];
    const [x2, y2] = ring[(i + 1) % ring.length];
    verts.push(x1, wallTop, -y1, x2, wallTop, -y2, ...apex);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(verts, 3));
  return colorizeFlatGeometry(g, roofColor);
}

function partGeometries(b: Building, part: BuildingPart, tint: number): THREE.BufferGeometry[] {
  const baseY = part.minHeight ?? 0;
  const totalDepth = Math.max(0.5, part.height - baseY);
  const roofShape = part.roofShape ?? b.roofShape;
  const hasHoles = (part.holes?.length ?? 0) > 0;
  const ob = !hasHoles && roofShape && roofShape !== "flat" ? orientedBounds(part.footprint) : null;

  let roofH = 0;
  if (ob && roofShape && roofShape !== "flat") {
    const defaultRoofH = Math.min(Math.max(Math.min(ob.uSpan, ob.vSpan) * 0.25, 1.4), 4.2);
    roofH = Math.min(part.roofHeight ?? b.roofHeight ?? defaultRoofH, Math.max(0.8, totalDepth * 0.45));
  }
  const wallDepth = roofShape && roofShape !== "flat" && roofShape !== "skillion" && roofH > 0
    ? Math.max(1.5, totalDepth - roofH)
    : totalDepth;

  const shape = new THREE.Shape(part.footprint.map(([x, y]) => new THREE.Vector2(x, y)));
  for (const hole of part.holes ?? []) {
    if (hole.length >= 3) shape.holes.push(new THREE.Path(hole.map(([x, y]) => new THREE.Vector2(x, y))));
  }

  let geo: THREE.BufferGeometry = new THREE.ExtrudeGeometry(shape, { depth: wallDepth, bevelEnabled: false });
  geo.rotateX(-Math.PI / 2); // (x, north, up) -> (x, up, -north)
  if (baseY > 0) geo.translate(0, baseY, 0);

  // Skillion (mono-pitch) roof: slope the top vertices directly along the shorter axis.
  if (roofShape === "skillion" && ob && ob.vSpan > 0.5 && roofH > 0) {
    const pos = geo.getAttribute("position");
    const topY = baseY + wallDepth;
    for (let i = 0; i < pos.count; i++) {
      if (pos.getY(i) >= topY - 0.05) {
        const east = pos.getX(i), north = -pos.getZ(i);
        const t = (east * ob.vx + north * ob.vy - ob.vMin) / ob.vSpan;
        pos.setY(i, topY - roofH + t * roofH);
      }
    }
    geo.computeVertexNormals();
  }

  if (geo.index) {
    const nonIdx = geo.toNonIndexed();
    geo.dispose();
    geo = nonIdx;
  }

  const wall = resolveWallColor(b, part, tint);
  const roof = resolveRoofColor(b, part, roofShape, tint);
  const underside = wall.clone().multiplyScalar(0.68);

  const normals = geo.getAttribute("normal");
  const colors = new Float32Array(normals.count * 3);
  for (let i = 0; i < normals.count; i++) {
    const ny = normals.getY(i);
    const c = ny > 0.5 ? roof : ny < -0.5 ? underside : wall;
    colors.set([c.r, c.g, c.b], i * 3);
  }
  geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  geo.deleteAttribute("uv");

  const out = [geo];
  if (roofShape && roofShape !== "flat" && roofShape !== "skillion" && !hasHoles && roofH > 0) {
    const cap = roofCapGeometry(part.footprint, baseY + wallDepth, roofH, roofShape, roof);
    if (cap) out.push(cap);
  }
  return out;
}

function buildBuildings(buildings: Building[]): THREE.Mesh {
  const geos: THREE.BufferGeometry[] = [];
  for (const b of buildings) {
    const tint = hashTint(b.id);
    const parts: BuildingPart[] =
      b.parts && b.parts.length > 0
        ? b.parts
        : [{ footprint: b.footprint, holes: b.holes, height: b.height, minHeight: b.minHeight }];
    for (const part of parts) {
      geos.push(...partGeometries(b, part, tint));
    }
  }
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
