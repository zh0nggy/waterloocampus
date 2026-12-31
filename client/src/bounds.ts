import * as THREE from "three";
import type { Building, ParkingLot, Path, Railway, Vec2, WaterBody, Waterway, WorldData } from "@wc/shared";
import type { TerrainSurface } from "./runtimeTerrain";

/** Axis-aligned playable campus map boundary in local metres `(east, north)`. */
export interface MapBounds {
  minE: number;
  maxE: number;
  minN: number;
  maxN: number;
}

/** Walkable margin added outside the outermost campus building footprints. */
const BORDER_PAD_M = 24;

/** The southernmost mapped building, in Luther Village. The border stays here even though that building is now drawn by hand. */
const SOUTH_BUILDING_N = -836.05;

/**
 * Compute the canonical campus border from building footprints (+24 m walkable margin),
 * clamped inside the LiDAR terrain coverage so every square metre inside the border has
 * real elevation data and nothing past the border needs to be built or rendered.
 */
export function computeMapBounds(world: WorldData, terrain: TerrainSurface): MapBounds {
  let minE = Infinity, maxE = -Infinity, minN = Infinity, maxN = -Infinity;
  for (const b of world.buildings) {
    // The homes added along Columbia stand at the edge of the map and do not move it.
    if (/^a(0[478]|1[0-2]|20)-/.test(b.id)) continue;
    for (const [x, y] of b.footprint) {
      if (x < minE) minE = x;
      if (x > maxE) maxE = x;
      if (y < minN) minN = y;
      if (y > maxN) maxN = y;
    }
  }
  if (!Number.isFinite(minE)) {
    return {
      minE: terrain.meta.minE,
      maxE: terrain.meta.maxE,
      minN: terrain.meta.minN,
      maxN: terrain.meta.maxN,
    };
  }
  minN = Math.min(minN, SOUTH_BUILDING_N);
  minE -= BORDER_PAD_M;
  maxE += BORDER_PAD_M;
  minN -= BORDER_PAD_M;
  maxN += BORDER_PAD_M;

  if (!terrain.isFlat) {
    minE = Math.max(terrain.meta.minE, minE);
    maxE = Math.min(terrain.meta.maxE, maxE);
    minN = Math.max(terrain.meta.minN, minN);
    maxN = Math.min(terrain.meta.maxN, maxN);
  }
  return { minE, maxE, minN, maxN };
}

/** Exact Liang-Barsky clip of a single segment `(a -> b)` against `bounds`. */
function clipSegment(
  ax: number, ay: number, bx: number, by: number,
  b: MapBounds,
): [number, number, number, number] | null {
  const dx = bx - ax, dy = by - ay;
  let t0 = 0, t1 = 1;
  const clip = (p: number, q: number): boolean => {
    if (p === 0) return q >= 0;
    const r = q / p;
    if (p < 0) {
      if (r > t1) return false;
      if (r > t0) t0 = r;
    } else {
      if (r < t0) return false;
      if (r < t1) t1 = r;
    }
    return true;
  };
  if (
    !clip(-dx, ax - b.minE) ||
    !clip(dx, b.maxE - ax) ||
    !clip(-dy, ay - b.minN) ||
    !clip(dy, b.maxN - ay)
  ) {
    return null;
  }
  // Recomputing an unclipped endpoint can split an exact junction in the walking graph.
  return [ax + t0 * dx, ay + t0 * dy, t1 === 1 ? bx : ax + t1 * dx, t1 === 1 ? by : ay + t1 * dy];
}

/**
 * Clip a polyline strictly to `bounds`, returning zero or more clean sub-polylines whose
 * clipped endpoints lie exactly on the border edges.
 */
export function clipPolylineToBounds(points: Vec2[], bounds: MapBounds): Vec2[][] {
  if (points.length < 2) return [];
  const out: Vec2[][] = [];
  let cur: Vec2[] | null = null;

  for (let i = 0; i < points.length - 1; i++) {
    const [ax, ay] = points[i];
    const [bx, by] = points[i + 1];
    const clipped = clipSegment(ax, ay, bx, by, bounds);
    if (!clipped) {
      if (cur && cur.length >= 2) out.push(cur);
      cur = null;
      continue;
    }
    const [x0, y0, x1, y1] = clipped;
    if (Math.hypot(x1 - x0, y1 - y0) < 1e-3) continue;

    if (!cur) {
      cur = [[x0, y0], [x1, y1]];
    } else {
      const last = cur[cur.length - 1];
      if (Math.hypot(last[0] - x0, last[1] - y0) < 1e-2) {
        cur.push([x1, y1]);
      } else {
        if (cur.length >= 2) out.push(cur);
        cur = [[x0, y0], [x1, y1]];
      }
    }
    // If segment exited the box early, close current run cleanly.
    if (Math.hypot(x1 - bx, y1 - by) > 1e-2) {
      if (cur.length >= 2) out.push(cur);
      cur = null;
    }
  }
  if (cur && cur.length >= 2) out.push(cur);
  return out;
}

/** Exact Sutherland-Hodgman polygon clip against the 4 half-planes of `bounds`. */
function clipPolygonToBounds(ring: Vec2[], bounds: MapBounds): Vec2[] {
  if (ring.length < 3) return [];
  // Fast path: check bounding box first.
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (let i = 0; i < ring.length; i++) {
    const x = ring[i][0], y = ring[i][1];
    if (x < minX) minX = x; if (x > maxX) maxX = x;
    if (y < minY) minY = y; if (y > maxY) maxY = y;
  }
  if (maxX <= bounds.minE || minX >= bounds.maxE || maxY <= bounds.minN || minY >= bounds.maxN) {
    return [];
  }
  if (minX >= bounds.minE && maxX <= bounds.maxE && minY >= bounds.minN && maxY <= bounds.maxN) {
    return ring;
  }

  let poly: Vec2[] = ring;
  const clipEdge = (
    inside: (p: Vec2) => boolean,
    intersect: (a: Vec2, b: Vec2) => Vec2,
  ) => {
    const next: Vec2[] = [];
    const n = poly.length;
    if (n === 0) return;
    let prev = poly[n - 1];
    let prevIn = inside(prev);
    for (let i = 0; i < n; i++) {
      const curr = poly[i];
      const currIn = inside(curr);
      if (currIn) {
        if (!prevIn) next.push(intersect(prev, curr));
        next.push(curr);
      } else if (prevIn) {
        next.push(intersect(prev, curr));
      }
      prev = curr;
      prevIn = currIn;
    }
    poly = next;
  };

  clipEdge(
    (p) => p[0] >= bounds.minE,
    (a, b) => [bounds.minE, a[1] + ((b[1] - a[1]) * (bounds.minE - a[0])) / (b[0] - a[0])],
  );
  clipEdge(
    (p) => p[0] <= bounds.maxE,
    (a, b) => [bounds.maxE, a[1] + ((b[1] - a[1]) * (bounds.maxE - a[0])) / (b[0] - a[0])],
  );
  clipEdge(
    (p) => p[1] >= bounds.minN,
    (a, b) => [a[0] + ((b[0] - a[0]) * (bounds.minN - a[1])) / (b[1] - a[1]), bounds.minN],
  );
  clipEdge(
    (p) => p[1] <= bounds.maxN,
    (a, b) => [a[0] + ((b[0] - a[0]) * (bounds.maxN - a[1])) / (b[1] - a[1]), bounds.maxN],
  );

  // Deduplicate consecutive near-identical vertices created by corner clips.
  const clean: Vec2[] = [];
  for (const pt of poly) {
    if (clean.length === 0 || Math.hypot(pt[0] - clean[clean.length - 1][0], pt[1] - clean[clean.length - 1][1]) > 1e-3) {
      clean.push(pt);
    }
  }
  if (clean.length >= 2 && Math.hypot(clean[0][0] - clean[clean.length - 1][0], clean[0][1] - clean[clean.length - 1][1]) <= 1e-3) {
    clean.pop();
  }
  return clean.length >= 3 ? clean : [];
}

function ringAbsArea(ring: Vec2[]): number {
  let a = 0;
  for (let i = 0; i < ring.length; i++) {
    const [x1, y1] = ring[i], [x2, y2] = ring[(i + 1) % ring.length];
    a += x1 * y2 - x2 * y1;
  }
  return Math.abs(a) * 0.5;
}

function ringOverlapsBounds(ring: Vec2[], bounds: MapBounds): boolean {
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (let i = 0; i < ring.length; i++) {
    const x = ring[i][0], y = ring[i][1];
    if (x < minX) minX = x; if (x > maxX) maxX = x;
    if (y < minY) minY = y; if (y > maxY) maxY = y;
  }
  return maxX >= bounds.minE && minX <= bounds.maxE && maxY >= bounds.minN && minY <= bounds.maxN;
}

/** Which way the border runs through a point, or nothing away from it. */
function borderAt([e, n]: Vec2, { minE, maxE, minN, maxN }: MapBounds): "north" | "east" | undefined {
  const on = (a: number, b: number) => Math.abs(a - b) < 1e-3;
  return on(e, minE) || on(e, maxE) ? "north" : on(n, minN) || on(n, maxN) ? "east" : undefined;
}

/**
 * Cut off all world geometry strictly past `bounds` so no off-map roads, tracks, creeks,
 * lakes, parking lots, or buildings are indexed, graded, tessellated, or uploaded to WebGL.
 */
export function clipWorldToBounds(world: WorldData, bounds: MapBounds): WorldData {
  const buildings: Building[] = world.buildings.filter((b) => ringOverlapsBounds(b.footprint, bounds));

  const paths: Path[] = [];
  for (const p of world.paths) {
    const pieces = clipPolylineToBounds(p.points, bounds);
    for (const pts of pieces) {
      const cut = [pts[0], pts[pts.length - 1]].map(q => borderAt(q, bounds)) as Path["cut"];
      paths.push({ ...p, points: pts, ...(cut!.some(Boolean) ? { cut } : {}) });
    }
  }

  const parking: ParkingLot[] = [];
  for (const lot of world.parking ?? []) {
    const clipped = clipPolygonToBounds(lot.footprint, bounds);
    if (clipped.length < 3 || ringAbsArea(clipped) < 4) continue;
    const holes = (lot.holes ?? [])
      .map((h) => clipPolygonToBounds(h, bounds))
      .filter((h) => h.length >= 3 && ringAbsArea(h) >= 2);
    parking.push({ ...lot, footprint: clipped, holes: holes.length ? holes : undefined });
  }

  const parkingLanes: Vec2[][] = [];
  for (const lane of world.parkingLanes ?? []) {
    for (const pts of clipPolylineToBounds(lane, bounds)) parkingLanes.push(pts);
  }

  const entrances = (world.entrances ?? []).filter(
    (e) => e.pos[0] >= bounds.minE && e.pos[0] <= bounds.maxE && e.pos[1] >= bounds.minN && e.pos[1] <= bounds.maxN,
  );

  const water: WaterBody[] = [];
  for (const wb of world.water ?? []) {
    const clipped = clipPolygonToBounds(wb.footprint, bounds);
    if (clipped.length < 3 || ringAbsArea(clipped) < 4) continue;
    const holes = (wb.holes ?? [])
      .map((h) => clipPolygonToBounds(h, bounds))
      .filter((h) => h.length >= 3 && ringAbsArea(h) >= 2);
    water.push({ ...wb, footprint: clipped, holes: holes.length ? holes : undefined });
  }

  const waterways: Waterway[] = [];
  for (const ww of world.waterways ?? []) {
    const pieces = clipPolylineToBounds(ww.points, bounds);
    for (const pts of pieces) waterways.push({ ...ww, points: pts });
  }

  const railways: Railway[] = [];
  for (const r of world.railways ?? []) {
    const pieces = clipPolylineToBounds(r.points, bounds);
    for (const pts of pieces) railways.push({ ...r, points: pts });
  }

  return {
    origin: world.origin,
    buildings,
    paths,
    parking,
    parkingLanes: parkingLanes.length ? parkingLanes : undefined,
    entrances,
    water,
    waterways,
    railways,
  };
}

/** Create a subtle tileable diagonal-grid canvas texture for the proximity boundary shimmer. */
function createBoundaryTexture(): THREE.CanvasTexture {
  const S = 128;
  const c = document.createElement("canvas");
  c.width = c.height = S;
  const g = c.getContext("2d")!;

  // Vertical gradient: strongest near ground level, fading softly into the sky.
  const grad = g.createLinearGradient(0, S, 0, 0);
  grad.addColorStop(0, "rgba(255, 224, 130, 0.55)");
  grad.addColorStop(0.28, "rgba(220, 236, 255, 0.28)");
  grad.addColorStop(1, "rgba(220, 236, 255, 0.0)");
  g.fillStyle = grad;
  g.fillRect(0, 0, S, S);

  // Clean subtle grid lines
  g.strokeStyle = "rgba(255, 235, 165, 0.48)";
  g.lineWidth = 2;
  for (let i = 0; i < S; i += 32) {
    g.beginPath(); g.moveTo(i, 0); g.lineTo(i, S); g.stroke();
    g.beginPath(); g.moveTo(0, i); g.lineTo(S, i); g.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export interface BoundaryBarrier {
  group: THREE.Group;
  /** Fade in only the wall(s) within ~14 m of the player; stays invisible & skipped otherwise. */
  update(east: number, north: number): void;
}

/**
 * Build four terrain-following translucent boundary curtains right on the 4 edges of `bounds`.
 * Invisible (`visible = false`, zero GPU cost) during normal exploration; fades in smoothly
 * when the player walks within 14 m of the invisible wall so the map edge feels intentional.
 */
export function createBoundaryBarrier(bounds: MapBounds, terrain: TerrainSurface): BoundaryBarrier {
  const group = new THREE.Group();
  group.name = "campus-boundary-barrier";

  const WALL_H = 18;
  const SHOW_DIST = 14;
  const baseTex = createBoundaryTexture();

  const makeEdgeMesh = (
    name: string,
    x0: number, n0: number, x1: number, n1: number,
  ): { mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial } => {
    const len = Math.hypot(x1 - x0, n1 - n0);
    const segs = Math.max(8, Math.round(len / 12));
    const positions = new Float32Array((segs + 1) * 2 * 3);
    const uvs = new Float32Array((segs + 1) * 2 * 2);
    const indices = new Uint32Array(segs * 6);

    const uRepeat = len / 8;
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const e = x0 + (x1 - x0) * t;
      const n = n0 + (n1 - n0) * t;
      const gy = terrain.heightAt(Math.min(bounds.maxE, Math.max(bounds.minE, e)), Math.min(bounds.maxN, Math.max(bounds.minN, n))) - 0.5;
      const vi = i * 2;
      positions[vi * 3] = e;
      positions[vi * 3 + 1] = gy;
      positions[vi * 3 + 2] = -n;
      uvs[vi * 2] = t * uRepeat;
      uvs[vi * 2 + 1] = 0;

      positions[(vi + 1) * 3] = e;
      positions[(vi + 1) * 3 + 1] = gy + WALL_H;
      positions[(vi + 1) * 3 + 2] = -n;
      uvs[(vi + 1) * 2] = t * uRepeat;
      uvs[(vi + 1) * 2 + 1] = 1;
    }

    let ptr = 0;
    for (let i = 0; i < segs; i++) {
      const a = i * 2, b = a + 1, c = a + 2, d = a + 3;
      indices[ptr++] = a; indices[ptr++] = c; indices[ptr++] = d;
      indices[ptr++] = a; indices[ptr++] = d; indices[ptr++] = b;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    geo.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
    geo.setIndex(new THREE.BufferAttribute(indices, 1));

    const mat = new THREE.MeshBasicMaterial({
      map: baseTex,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
      fog: false,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = name;
    mesh.visible = false;
    mesh.renderOrder = 10;
    group.add(mesh);
    return { mesh, mat };
  };

  // A little outside the edge, or the curtains would flicker on the buildings that are cut off flat there
  const [w, e, s, n] = [bounds.minE - 0.1, bounds.maxE + 0.1, bounds.minN - 0.1, bounds.maxN + 0.1];
  const west = makeEdgeMesh("boundary-west", w, s, w, n);
  const eastWall = makeEdgeMesh("boundary-east", e, s, e, n);
  const south = makeEdgeMesh("boundary-south", w, s, e, s);
  const northWall = makeEdgeMesh("boundary-north", w, n, e, n);

  const applyFade = (w: { mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial }, dist: number) => {
    if (dist >= SHOW_DIST) {
      w.mesh.visible = false;
      w.mat.opacity = 0;
    } else {
      const t = 1 - Math.max(0, dist) / SHOW_DIST;
      w.mesh.visible = true;
      w.mat.opacity = t * t * 0.72;
    }
  };

  return {
    group,
    update(e: number, n: number) {
      applyFade(west, e - bounds.minE);
      applyFade(eastWall, bounds.maxE - e);
      applyFade(south, n - bounds.minN);
      applyFade(northWall, bounds.maxN - n);
    },
  };
}
