import { E5Stair, e5Point, IslandAccess, withA02Access } from "./a02Access";
import { CMH_PLAZA, CMH_SIDE, SERVICE_APRONS } from "./landmarks/uwp";
import { LANDING, MillarLevels } from "./a01Millar";
import { clearSidewalks, joinPaths } from "./sidewalkLine";
import { DistrictPaving, type PavingPlan } from "./districtPaving";
import { a03Eases, a03GradeZones, a03Holds, a03StationZones } from "./a03Grade";
import { withA03Access } from "./a03Access";
import { PHILLIP_WIDTH, REZ_ONE_PLAZA, wcriDeck, withA05Access } from "./a05Access";
import { CLAYFIELD_DECK, FORECOURTS, GALLERY_RING, LANE_KERB, LANE_MOUTH, LESTER_WIDTH, PHILLIP_LINES, SITE_EAST, site, SiteSteps, toSite, TRAIL_END, TRAIL_MOUTH, UNIVERSITY_LANE, UNIVERSITY_WIDTH } from "./a05Site";
import { a02Eases, a02GradeZones, a02Holds, A02_COURTS } from "./a02Grade";
import { ALBERT_CORNER, ALBERT_NORTH, a04Flights, a04Grades, HOME_DRIVES, inA04, withA04Access, PHILLIP_NARROW, PHILLIP_TAPER, PHILLIP_WIDE } from "./a04Site";
import { a07Flights, a07Grades, withA07Access } from "./a07Site";
import { a08Flights, a08Grades, withA08Access } from "./a08Site";
import { a09Grades, inRingMouth, withA09Access } from "./a09Site";
import { a10Grades } from "./a10Grade";
import { NARROWED, SEAGRAM_WIDTH, SeagramStop, withA10Access } from "./a10Site";
import { a11Grades } from "./a11Grade";
import { a13Grades, a13Overlays, a13Walks } from "./a13Grade";
import { a13Paint } from "./a13Paint";
import { A13_WALLS, levelA13 } from "./a13Plans";
import { a13Flights, COURTS as SOUTH_COURTS, FLUSH as A13_FLUSH, inA13, LAWNS as SOUTH_LAWNS, BEDS as SOUTH_BEDS, withA13Access } from "./a13Site";
import { a14Paint } from "./a14Paint";
import { a15Paint } from "./a15Paint";
import { a16Paint } from "./a16Paint";
import { a17Grades, a17Walks } from "./a17Grade";
import { a17Paint, YELLOW_BARS } from "./a17Paint";
import { A17_WALLS, levelA17 } from "./a17Plans";
import { a17Flights, BEDS as A17_BEDS, COURTS as A17_COURTS, withA17Access } from "./a17Site";
import { a18Grades, a18Walks } from "./a18Grade";
import { a18Paint, HATCHED } from "./a18Paint";
import { A18_WALLS, levelA18 } from "./a18Plans";
import { A18_BEDS, a18Flights, COURTS as A18_COURTS, withA18Access } from "./a18Site";
import { a19Grades, a19Walks } from "./a19Grade";
import { A19_WALLS, levelA19 } from "./a19Plans";
import { a19Flights, a19Paint, COURTS as A19_COURTS, withA19Access } from "./a19Site";
import { a20Grades, a20Walks } from "./a20Grade";
import { A20_WALLS, levelA20 } from "./a20Plans";
import { a20Paint, COURTS as A20_COURTS, onLakeTrail, withA20Access } from "./a20Site";
import { a21Grades, a21Walks } from "./a21Grade";
import { A21_WALLS, levelA21 } from "./a21Plans";
import { a21Paint } from "./a21Paint";
import { a21Flights, COURTS as A21_COURTS, withA21Access } from "./a21Site";
import { a22Grades, a22Walks } from "./a22Grade";
import { A22_WALLS, levelA22 } from "./a22Plans";
import { A22_BEDS, a22Flights, A22_LANES, A22_MAIN, a22Paint, onA22Trail, COURTS as A22_COURTS, withA22Access } from "./a22Site";
import { a23Grades, a23Walks } from "./a23Grade";
import { A23_WALLS, levelA23 } from "./a23Plans";
import { A23_SOIL, A23_LANES, a23Paint, COURTS as A23_COURTS, withA23Access } from "./a23Site";
import { TURF_EDGE, turfRise } from "./turfEdge";
import { CAMPUS_COLORS, CAMPUS_PAVING, campusPavingMaterial, insideRingRoad, isCampusSurface, SOIL, type CampusSurface } from "./campusPaving";
import { A11_CONTINUATIONS, A11_GRAVEL, A11_LANES, A11_ROAD_LOTS, withA11Access } from "./a11Site";
import { a12Grades } from "./a12Grade";
import { A12_LANES, a12Flights, withA12Access } from "./a12Site";
import { a14Grades, a14Overlays } from "./a14Grade";
import { a15Grades, a15Walks } from "./a15Grade";
import { a16Grades, a16Seams } from "./a16Grade";
import { levelA14 } from "./a14Plans";
import { A15_PLANS } from "./a15Plans";
import { A16_WALLS, levelA16 } from "./a16Plans";
import { a14Flights, COURTS, FLUSH, inA14, LAUREL_TRAIL, onDriveA14, QUAD_BANDS, withA14Access } from "./a14Site";
import { a15Flights, COURTS as WEST_COURTS, inA15, onDriveA15, withA15Access } from "./a15Site";
import { LAUREL, a16Flights, COURTS as NORTH_COURTS, inA16, GATE_JUNCTION, isGate, LANE_EDGE, lineEnds, onBikeCourt, onLaurel, withA16Access } from "./a16Site";
import { a06Grades, a06Flights, a06Holds, PUMP_SLAB, STATION_DRIVE, STATION_PAVING, withA06Access } from "./a06Site";
import { a05Eases, a05GradeZones } from "./a05Grade";
import { front, withA01Access } from "./a01Access";
import { a01Eases, a01GradeZones, a01Holds } from "./a01Grade";
import * as THREE from "three";
import type { Building, BuildingPart, Entrance, ParkingLot, Path, PathKind, RoofShape, Vec2, WorldData } from "@wc/shared";
import {
  createBuildingMaterials,
  FACADE_TILE_H,
  FACADE_TILE_W,
  pickArchetype,
  type FacadeArchetype,
} from "./facades";
import { buildLandmarks, buildLandmarksAsync } from "./landmarks";
import type { Obstacle } from "./collision";
import { computeMiterVectors, distToRing, lerp2 } from "./geom2d";
import {
  adjustParkingLotsForSidewalks,
  connectParkingLotsToRoads,
  forEachCurbRun,
  isPavedWalk,
  pathHalfWidth,
  MASK_ANY_ROAD,
  MASK_MAIN_ROAD,
  pointInRing,
  MASK_WALKWAY,
  PavementIndex,
} from "./pavement";
import { cutAtMapEdge } from "./mapEdge";
import { Terrain, type GradedTerrain } from "./terrain";
import { loadGrade, saveGrade, type CampusGrade } from "./terrainCache";
import type { RoadInput } from "./paths.worker";
import { forEachConformalPolyLeaf } from "./conformal";
import { buildWater } from "./water";
import { buildRailways, campusTracks } from "./railways";
import { daylight, yieldFrame } from "./lighting";

// Local data coords are (x = east, y = north). Three.js world is (x = east, y = up, z = -north).

const ROOF_COLOR = 0x7a7d82;
const PITCHED_ROOF_COLOR = 0x5c4f49;
const PLINTH_COLOR = 0x6f6c66;
const COPING_COLOR = 0xcac6be;
const HVAC_COLOR = 0x9ca1a6;

const PLINTH_HEIGHT = 0.62;
const PLINTH_OFFSET = 0.09;
const PARAPET_HEIGHT = 0.42;
const PARAPET_WIDTH = 0.32;

// Priority hierarchy: parking lot (0.055) > main road (0.042 / 0.036) > small road (0.024).
// Sidewalks/footways are raised outside roads/lots and clipped so they never slice across pavement.
const PATH_STYLE: Record<
  PathKind,
  {
    color: number;
    y: number;
    curbW?: number;
    curbH?: number;
    skirt?: boolean;
  }
> = {
  arterial: { color: 0x4b4f56, y: 0.042, curbW: 0.28, curbH: 0.11 },
  road: { color: 0x54585f, y: 0.036, curbW: 0.24, curbH: 0.10 },
  service: { color: 0x676a6f, y: 0.024, curbW: 0.18, curbH: 0.075 },
  cycleway: { color: 0x5d666c, y: 0.046 },
  footway: { color: 0xd9d5cb, y: 0.060, skirt: true },
  sidewalk: { color: 0xe2e0d9, y: 0.068, skirt: true },
  crossing: { color: 0xefeee8, y: 0.050 },
};

function withMappedPathFixes(world: WorldData): WorldData {
  // The edge of the wide path along the south of Ring Road. The path itself is mapped down its middle.
  const paths = world.paths.filter(({ kind, points: [a] }) => !(kind === "footway" && a?.[0] === -532.83 && a[1] === 98.81));
  // The path along the north of Westmount is mapped so close that the road would cover it. Keep it beyond the curb.
  const westmount = paths.filter(p => p.kind === "arterial" && p.name === "Westmount Road North");
  const moved = new Map<string, Vec2>();
  for (const { kind, points } of paths) {
    if (kind !== "cycleway" || !points.some(q => Math.hypot(q[0] + 984.51, q[1] + 136.77) < 0.1)) continue;
    for (const q of points) {
      let near: Vec2 = q, gap = Infinity;
      for (const road of westmount) for (let i = 1; i < road.points.length; i++) {
        const [a, b] = [road.points[i - 1], road.points[i]], u = b[0] - a[0], v = b[1] - a[1];
        const t = Math.max(0, Math.min(1, ((q[0] - a[0]) * u + (q[1] - a[1]) * v) / (u * u + v * v || 1))), r: Vec2 = [a[0] + u * t, a[1] + v * t];
        const d = Math.hypot(q[0] - r[0], q[1] - r[1]);
        if (d < gap) [near, gap] = [r, d];
      }
      if (gap > 0.5 && gap < 8.6) moved.set(q.join("/"), [near[0] + (q[0] - near[0]) * 8.6 / gap, near[1] + (q[1] - near[1]) * 8.6 / gap]);
    }
  }
  const beside = paths.map(p => p.kind === "arterial" || !p.points.some(q => moved.has(q.join("/"))) ? p : { ...p, points: p.points.map(q => moved.get(q.join("/")) ?? q) });
  // The trail's crosswalk on University by the rail line runs over the bike lane to the curb.
  return { ...world, paths: beside.map(p => p.kind === "crossing" && p.points[0]?.[0] === 403.55 && p.points[0][1] === 26.88 ? { ...p, points: [...p.points, [412.9, 23.12]] } : p) };
}

/** Preserve original OSM parking-lot aisles removed by A01-A12 3D paving so the map still shows lot lanes. */
function restoreMapParkingLanes(rawPaths: Path[], world: WorldData): Vec2[][] {
  const ringBox = (ring: Vec2[]) => {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const [x, y] of ring) {
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
    }
    return { x0, y0, x1, y1 };
  };
  const lots = (world.parking ?? [])
    .filter((l) => !l.road && l.footprint.length >= 3)
    .map((lot) => ({ lot, ...ringBox(lot.footprint) }));
  const blds = world.buildings
    .filter((b) => b.footprint.length >= 3)
    .map((b) => ({ b, ...ringBox(b.footprint) }));

  const inAnyLot = (x: number, y: number): boolean => {
    for (const l of lots) {
      if (x < l.x0 || x > l.x1 || y < l.y0 || y > l.y1) continue;
      if (pointInRing(x, y, l.lot.footprint) && !(l.lot.holes?.some((h) => pointInRing(x, y, h)))) return true;
    }
    return false;
  };
  const nearAnyLot = (x: number, y: number, maxDist: number): boolean => {
    for (const l of lots) {
      if (x < l.x0 - maxDist || x > l.x1 + maxDist || y < l.y0 - maxDist || y > l.y1 + maxDist) continue;
      if (pointInRing(x, y, l.lot.footprint) && !(l.lot.holes?.some((h) => pointInRing(x, y, h)))) return true;
      if (distToRing(x, y, l.lot.footprint) <= maxDist) return true;
    }
    return false;
  };
  const inAnyBuilding = (x: number, y: number): boolean => {
    for (const { b, x0, y0, x1, y1 } of blds) {
      if (x < x0 || x > x1 || y < y0 || y > y1) continue;
      if (pointInRing(x, y, b.footprint) && !(b.holes?.some((h) => pointInRing(x, y, h)))) return true;
    }
    return false;
  };

  const segDist = (px: number, py: number, ax: number, ay: number, bx: number, by: number): number => {
    const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy;
    const t = l2 > 1e-9 ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / l2)) : 0;
    return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
  };

  interface CurSeg { ax: number; ay: number; bx: number; by: number; ux: number; uy: number; x0: number; y0: number; x1: number; y1: number; isService: boolean }
  const curSegs: CurSeg[] = [];
  const pathSig = (pts: Vec2[]) =>
    `${pts.length}|${pts[0][0].toFixed(1)},${pts[0][1].toFixed(1)}|${pts[pts.length - 1][0].toFixed(1)},${pts[pts.length - 1][1].toFixed(1)}`;
  const curServiceSigs = new Set<string>();
  for (const p of world.paths) {
    if (p.kind !== "service" && p.kind !== "road" && p.kind !== "arterial") continue;
    if (p.points.length < 2) continue;
    const isService = p.kind === "service";
    if (isService) curServiceSigs.add(pathSig(p.points));
    for (let i = 0; i < p.points.length - 1; i++) {
      const [ax, ay] = p.points[i], [bx, by] = p.points[i + 1];
      const dx = bx - ax, dy = by - ay, len = Math.hypot(dx, dy);
      if (len < 1e-3) continue;
      curSegs.push({
        ax, ay, bx, by, ux: dx / len, uy: dy / len,
        x0: Math.min(ax, bx), y0: Math.min(ay, by), x1: Math.max(ax, bx), y1: Math.max(ay, by),
        isService,
      });
    }
  }

  const restored: Vec2[][] = [];
  for (const p of rawPaths) {
    if (p.kind !== "service" || p.points.length < 2) continue;
    if (curServiceSigs.has(pathSig(p.points))) continue;
    const pts = p.points;
    let entersLot = false;
    for (let i = 0; i < pts.length; i++) {
      if (inAnyLot(pts[i][0], pts[i][1])) { entersLot = true; break; }
      if (i > 0 && inAnyLot((pts[i - 1][0] + pts[i][0]) * 0.5, (pts[i - 1][1] + pts[i][1]) * 0.5)) { entersLot = true; break; }
    }
    if (!entersLot) continue;

    let run: Vec2[] = [];
    const flush = () => {
      if (run.length >= 2) restored.push(run);
      run = [];
    };
    for (let i = 0; i < pts.length - 1; i++) {
      const [ax, ay] = pts[i], [bx, by] = pts[i + 1];
      const dx = bx - ax, dy = by - ay, len = Math.hypot(dx, dy);
      if (len < 0.2) continue;
      const ux = dx / len, uy = dy / len;
      const steps = Math.max(1, Math.ceil(len / 2));
      for (let k = 0; k < steps; k++) {
        const t0 = k / steps, t1 = (k + 1) / steps;
        const p0: Vec2 = [ax + dx * t0, ay + dy * t0];
        const p1: Vec2 = [ax + dx * t1, ay + dy * t1];
        const mx = (p0[0] + p1[0]) * 0.5, my = (p0[1] + p1[1]) * 0.5;
        if (!inAnyLot(mx, my)) {
          // Bridge short lot-mouth segments directly into an adjacent street when no replacement drive exists nearby.
          let nearRoad = false, nearSvc = false;
          for (const s of curSegs) {
            if (!s.isService) {
              if (!nearRoad && mx >= s.x0 - 8.5 && mx <= s.x1 + 8.5 && my >= s.y0 - 8.5 && my <= s.y1 + 8.5 && segDist(mx, my, s.ax, s.ay, s.bx, s.by) < 8) {
                nearRoad = true;
              }
            } else if (mx >= s.x0 - 15 && mx <= s.x1 + 15 && my >= s.y0 - 15 && my <= s.y1 + 15 && segDist(mx, my, s.ax, s.ay, s.bx, s.by) < 15) {
              nearSvc = true;
              break;
            }
          }
          if (!nearRoad || nearSvc || !nearAnyLot(mx, my, 6)) {
            flush();
            continue;
          }
        }
        if (inAnyBuilding(mx, my)) {
          flush();
          continue;
        }
        // Skip only near-parallel duplicates so perpendicular T-junctions connect cleanly to existing drives.
        let dup = false;
        for (const s of curSegs) {
          if (mx < s.x0 - 5 || mx > s.x1 + 5 || my < s.y0 - 5 || my > s.y1 + 5) continue;
          if (Math.abs(ux * s.ux + uy * s.uy) > 0.75 && segDist(mx, my, s.ax, s.ay, s.bx, s.by) < 4.5) {
            dup = true;
            break;
          }
        }
        if (dup) {
          flush();
          continue;
        }
        if (run.length === 0) run.push(p0, p1);
        else run.push(p1);
      }
    }
    flush();
  }
  return restored;
}

function finalizeWorld(data: WorldData): WorldData {
  const built = withA22Access(withA21Access(withA20Access(withA23Access(withA19Access(withA18Access(withA17Access(withA13Access(withA16Access(withA15Access(withA14Access(withA12Access(withA11Access(withA10Access(withA09Access(withA08Access(withA07Access(
    withA04Access(withA06Access(withA05Access(withA03Access(withA02Access(withA01Access(withMappedPathFixes(data))))))))))))))))))))))));
  const world = { ...built, paths: joinPaths(clearSidewalks(built.paths, built.parking, built.buildings)) };
  return { ...world, parkingLanes: restoreMapParkingLanes(data.paths, world) };
}

export async function loadWorld(
  url: string,
  onProgress?: (loaded: number, total: number) => void,
): Promise<WorldData> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Failed to load ${url}: ${res.status}`);
  if (!onProgress || !res.body) {
    const data = (await res.json()) as WorldData;
    onProgress?.(1, 1);
    return finalizeWorld(data);
  }
  const totalHeader = Number(res.headers.get("content-length") ?? 0);
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let loaded = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    loaded += value.byteLength;
    onProgress(loaded, totalHeader || loaded);
  }
  const merged = new Uint8Array(loaded);
  let offset = 0;
  for (const c of chunks) {
    merged.set(c, offset);
    offset += c.byteLength;
  }
  const text = new TextDecoder().decode(merged);
  return finalizeWorld(JSON.parse(text) as WorldData);
}

/** Deterministic hash in [0, 1). */
function hash01(id: string): number {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619);
  return ((h >>> 0) % 10000) / 10000;
}

/** Flat non-indexed triangle accumulator backed by growable Float32Arrays (zero JS array overhead). */
class MeshAccumulator {
  private cap: number;
  count = 0;
  private pos: Float32Array;
  private norm: Float32Array;
  private uv?: Float32Array;
  private col: Float32Array;

  /** Vertices of upright faces, kept at the far end of the arrays until `joinUpright`. */
  private upright = 0;

  /** With `split`, upright faces come last, so that they can have a material of their own. */
  constructor(initialVerts = 1024, textured = true, private split = false) {
    this.cap = initialVerts;
    this.pos = new Float32Array(initialVerts * 3);
    this.norm = new Float32Array(initialVerts * 3);
    if (textured) this.uv = new Float32Array(initialVerts * 2);
    this.col = new Float32Array(initialVerts * 3);
  }

  private ensure(extraVerts: number): void {
    const needed = this.count + this.upright + extraVerts;
    if (needed <= this.cap) return;
    // Doubling a buffer of gigabytes would mostly make empty room.
    const nextCap = Math.max(needed, Math.ceil(this.cap * (this.cap < 16_000_000 ? 2 : 1.2)));
    const grow = (src: Float32Array, stride: number) => {
      const dst = new Float32Array(nextCap * stride);
      dst.set(src.subarray(0, this.count * stride));
      if (this.upright) dst.set(src.subarray((this.cap - this.upright) * stride), (nextCap - this.upright) * stride);
      return dst;
    };
    this.pos = grow(this.pos, 3);
    this.norm = grow(this.norm, 3);
    if (this.uv) this.uv = grow(this.uv, 2);
    this.col = grow(this.col, 3);
    this.cap = nextCap;
  }

  pushVertex(
    x: number, y: number, z: number,
    nx: number, ny: number, nz: number,
    u: number, v: number,
    r: number, g: number, b: number,
  ): void {
    this.ensure(1);
    const i3 = this.count * 3;
    const i2 = this.count * 2;
    this.pos[i3] = x; this.pos[i3 + 1] = y; this.pos[i3 + 2] = z;
    this.norm[i3] = nx; this.norm[i3 + 1] = ny; this.norm[i3 + 2] = nz;
    if (this.uv) { this.uv[i2] = u; this.uv[i2 + 1] = v; }
    this.col[i3] = r; this.col[i3 + 1] = g; this.col[i3 + 2] = b;
    this.count++;
  }

  pushFlatTriXYZ(
    ax: number, ay: number, az: number,
    bx: number, by: number, bz: number,
    cx: number, cy: number, cz: number,
    r: number, g: number, b: number,
    ua0 = 0, ua1 = 0,
    ub0 = 1, ub1 = 0,
    uc0 = 0, uc1 = 1,
  ): void {
    const abx = bx - ax, aby = by - ay, abz = bz - az;
    const acx = cx - ax, acy = cy - ay, acz = cz - az;
    let nx = aby * acz - abz * acy;
    let ny = abz * acx - abx * acz;
    let nz = abx * acy - aby * acx;
    const lenSq = nx * nx + ny * ny + nz * nz;
    if (lenSq < 1e-12) return;
    const invLen = 1 / Math.sqrt(lenSq);
    nx *= invLen; ny *= invLen; nz *= invLen;

    this.ensure(3);
    const apart = this.split && Math.abs(ny) < 0.5;
    if (apart) this.upright += 3;
    const first = apart ? this.cap - this.upright : this.count;
    let i3 = first * 3;
    let i2 = first * 2;
    const pos = this.pos, norm = this.norm, uv = this.uv, col = this.col;

    pos[i3] = ax; pos[i3 + 1] = ay; pos[i3 + 2] = az;
    norm[i3] = nx; norm[i3 + 1] = ny; norm[i3 + 2] = nz;
    col[i3] = r; col[i3 + 1] = g; col[i3 + 2] = b;
    if (uv) { uv[i2] = ua0; uv[i2 + 1] = ua1; }

    i3 += 3; i2 += 2;
    pos[i3] = bx; pos[i3 + 1] = by; pos[i3 + 2] = bz;
    norm[i3] = nx; norm[i3 + 1] = ny; norm[i3 + 2] = nz;
    col[i3] = r; col[i3 + 1] = g; col[i3 + 2] = b;
    if (uv) { uv[i2] = ub0; uv[i2 + 1] = ub1; }

    i3 += 3; i2 += 2;
    pos[i3] = cx; pos[i3 + 1] = cy; pos[i3 + 2] = cz;
    norm[i3] = nx; norm[i3 + 1] = ny; norm[i3 + 2] = nz;
    col[i3] = r; col[i3 + 1] = g; col[i3 + 2] = b;
    if (uv) { uv[i2] = uc0; uv[i2 + 1] = uc1; }

    if (!apart) this.count += 3;
  }

  /** Moves the upright faces behind the others, in the order in which they were added, and returns where they start. */
  joinUpright(): number {
    const start = this.count, end = start + this.upright;
    for (const [array, stride] of [[this.pos, 9], [this.norm, 9], [this.col, 9], ...(this.uv ? [[this.uv, 6]] : [])] as [Float32Array, number][]) {
      array.copyWithin(start * stride / 3, (this.cap - this.upright) * stride / 3, this.cap * stride / 3);
      for (let i = start / 3, j = end / 3 - 1; i < j; i++, j--) for (let k = 0; k < stride; k++) {
        const a = i * stride + k, b = j * stride + k, held = array[a]; array[a] = array[b]; array[b] = held;
      }
    }
    this.count = end; this.upright = 0;
    return start;
  }

  pushSmoothTriUnchecked(
    ax: number, ay: number, az: number, nax: number, nay: number, naz: number,
    bx: number, by: number, bz: number, nbx: number, nby: number, nbz: number,
    cx: number, cy: number, cz: number, ncx: number, ncy: number, ncz: number,
    r: number, g: number, b: number,
  ): void {
    this.ensure(3);
    let i3 = this.count * 3;
    let i2 = this.count * 2;
    const pos = this.pos, norm = this.norm, uv = this.uv, col = this.col;

    pos[i3] = ax; pos[i3 + 1] = ay; pos[i3 + 2] = az;
    norm[i3] = nax; norm[i3 + 1] = nay; norm[i3 + 2] = naz;
    col[i3] = r; col[i3 + 1] = g; col[i3 + 2] = b;
    if (uv) { uv[i2] = 0; uv[i2 + 1] = 0; }

    i3 += 3; i2 += 2;
    pos[i3] = bx; pos[i3 + 1] = by; pos[i3 + 2] = bz;
    norm[i3] = nbx; norm[i3 + 1] = nby; norm[i3 + 2] = nbz;
    col[i3] = r; col[i3 + 1] = g; col[i3 + 2] = b;
    if (uv) { uv[i2] = 1; uv[i2 + 1] = 0; }

    i3 += 3; i2 += 2;
    pos[i3] = cx; pos[i3 + 1] = cy; pos[i3 + 2] = cz;
    norm[i3] = ncx; norm[i3 + 1] = ncy; norm[i3 + 2] = ncz;
    col[i3] = r; col[i3 + 1] = g; col[i3 + 2] = b;
    if (uv) { uv[i2] = 0; uv[i2 + 1] = 1; }

    this.count += 3;
  }

  pushSmoothTriXYZ(
    ax: number, ay: number, az: number, nax: number, nay: number, naz: number,
    bx: number, by: number, bz: number, nbx: number, nby: number, nbz: number,
    cx: number, cy: number, cz: number, ncx: number, ncy: number, ncz: number,
    r: number, g: number, b: number,
  ): void {
    const abx = bx - ax, abz = bz - az;
    const acx = cx - ax, acz = cz - az;
    if (Math.abs(abx * acz - abz * acx) < 1e-6) return;
    // A clipped sliver can collapse only after conversion to the GPU's
    // Float32 positions. Test the actual projected area there as well.
    const x = Math.fround(ax), z = Math.fround(az);
    if (Math.abs((Math.fround(bx) - x) * (Math.fround(cz) - z) -
      (Math.fround(bz) - z) * (Math.fround(cx) - x)) < 1e-6) return;
    this.pushSmoothTriUnchecked(
      ax, ay, az, nax, nay, naz,
      bx, by, bz, nbx, nby, nbz,
      cx, cy, cz, ncx, ncy, ncz,
      r, g, b,
    );
  }

  pushFlatQuadXYZ(
    ax: number, ay: number, az: number,
    bx: number, by: number, bz: number,
    cx: number, cy: number, cz: number,
    dx: number, dy: number, dz: number,
    r: number, g: number, b: number,
  ): void {
    this.pushFlatTriXYZ(ax, ay, az, bx, by, bz, cx, cy, cz, r, g, b);
    this.pushFlatTriXYZ(ax, ay, az, cx, cy, cz, dx, dy, dz, r, g, b);
  }

  pushFlatTri(
    a: [number, number, number],
    b: [number, number, number],
    c: [number, number, number],
    color: THREE.Color,
    ua: [number, number] = [0, 0],
    ub: [number, number] = [1, 0],
    uc: [number, number] = [0, 1],
  ): void {
    this.pushFlatTriXYZ(
      a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2],
      color.r, color.g, color.b,
      ua[0], ua[1], ub[0], ub[1], uc[0], uc[1],
    );
  }

  pushFlatQuad(
    a: [number, number, number],
    b: [number, number, number],
    c: [number, number, number],
    d: [number, number, number],
    color: THREE.Color,
  ): void {
    this.pushFlatQuadXYZ(
      a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2], d[0], d[1], d[2],
      color.r, color.g, color.b,
    );
  }

  /** Roads use vertex colors only. Hands over the actual buffers without copying them, and lets go of them. */
  pathBuffers() {
    const end = this.count * 3, buffers = { position: this.pos.subarray(0, end), normal: this.norm.subarray(0, end), color: this.col.subarray(0, end) };
    this.pos = this.norm = this.col = new Float32Array(0); this.cap = this.count = 0;
    return buffers;
  }

  toGeometry(): THREE.BufferGeometry | null {
    if (this.count === 0) return null;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(this.pos.subarray(0, this.count * 3), 3));
    geo.setAttribute("normal", new THREE.BufferAttribute(this.norm.subarray(0, this.count * 3), 3));
    if (this.uv) geo.setAttribute("uv", new THREE.BufferAttribute(this.uv.subarray(0, this.count * 2), 2));
    geo.setAttribute("color", new THREE.BufferAttribute(this.col.subarray(0, this.count * 3), 3));
    return geo;
  }
}

interface OrientedBounds {
  ux: number; uy: number; vx: number; vy: number;
  uMin: number; uMax: number; vMin: number; vMax: number;
  uSpan: number; vSpan: number;
}

function orientedBounds(ring: Vec2[]): OrientedBounds {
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

function ringArea(ring: Vec2[]): number {
  let a = 0;
  for (let i = 0; i < ring.length; i++) {
    const [x1, y1] = ring[i];
    const [x2, y2] = ring[(i + 1) % ring.length];
    a += x1 * y2 - x2 * y1;
  }
  return a / 2;
}

/**
 * Offset a CCW ring outward (`dist > 0`) or inward (`dist < 0`) with clamped miters
 * so acute corners never spike or self-explode.
 */
function offsetRing(ring: Vec2[], dist: number): Vec2[] {
  const n = ring.length;
  const out: Vec2[] = new Array(n);
  for (let i = 0; i < n; i++) {
    const prev = ring[(i - 1 + n) % n];
    const curr = ring[i];
    const next = ring[(i + 1) % n];
    const d1x = curr[0] - prev[0], d1y = curr[1] - prev[1];
    const d2x = next[0] - curr[0], d2y = next[1] - curr[1];
    const l1 = Math.hypot(d1x, d1y), l2 = Math.hypot(d2x, d2y);
    if (l1 < 1e-4 || l2 < 1e-4) {
      out[i] = [curr[0], curr[1]];
      continue;
    }
    // Right-hand (outward for CCW) unit normals in (east, north)
    const n1x = d1y / l1, n1y = -d1x / l1;
    const n2x = d2y / l2, n2y = -d2x / l2;
    let mx = n1x + n2x, my = n1y + n2y;
    const mLen = Math.hypot(mx, my);
    if (mLen < 1e-4) {
      out[i] = [curr[0] + n1x * dist, curr[1] + n1y * dist];
    } else {
      mx /= mLen; my /= mLen;
      const dot = Math.max(0.55, mx * n1x + my * n1y);
      const scale = Math.min(1.6, 1 / dot) * dist;
      out[i] = [curr[0] + mx * scale, curr[1] + my * scale];
    }
  }
  return out;
}

/** Compute subtle neutral vertex tint (preserving window glass colors) + optional curated color nudge. */
function wallVertexTint(b: Building, part: BuildingPart, tint: number): THREE.Color {
  const light = 0.93 + tint * 0.13; // [0.93, 1.06]
  const col = new THREE.Color(light, light, light);
  const rawColour = part.colour ?? b.colour;
  if (rawColour) {
    // Blend gently toward explicit building color so DP/MC/E2 vary subtly without tinting glass.
    col.lerp(new THREE.Color(rawColour), 0.18);
  }
  return col;
}

function resolveRoofColor(b: Building, part: BuildingPart, roofShape: RoofShape | undefined, tint: number): THREE.Color {
  const rawRoof = part.roofColour ?? b.roofColour;
  if (rawRoof) return new THREE.Color(rawRoof);
  if (roofShape === "round" && (part.material ?? b.material) === "glass") {
    const rawCol = part.colour ?? b.colour;
    return rawCol ? new THREE.Color(rawCol).offsetHSL(0, 0.05, 0.05) : new THREE.Color(0x4b7b8a);
  }
  const base = roofShape && roofShape !== "flat" ? PITCHED_ROOF_COLOR : ROOF_COLOR;
  return new THREE.Color(base).offsetHSL(0, 0, (tint - 0.5) * 0.08);
}

/** Add textured vertical walls for a single ring (CCW outer or CW hole) with metre-scale UVs and subtle ground AO. */
function addWallRing(
  acc: MeshAccumulator,
  ring: Vec2[],
  wallBase: number,
  topYAt: (x: number, y: number) => number,
  tintColor: THREE.Color,
  hasGroundAO: boolean,
  uvOriginY = wallBase,
): void {
  const n = ring.length;
  const botAO = hasGroundAO ? 0.84 : 0.93;
  let uCursor = 0;
  let prevDx = 0, prevDy = 0;

  for (let i = 0; i < n; i++) {
    const [x1, y1] = ring[i];
    const [x2, y2] = ring[(i + 1) % n];
    const dx = x2 - x1, dy = y2 - y1;
    const len = Math.hypot(dx, dy);
    if (len < 0.05) continue;

    const dirX = dx / len, dirY = dy / len;
    // Reset U at sharp architectural corners (> ~30 deg), keep continuous across curved segments.
    if (i === 0 || dirX * prevDx + dirY * prevDy < 0.86) uCursor = 0;
    prevDx = dirX; prevDy = dirY;

    const top1 = topYAt(x1, y1);
    const top2 = topYAt(x2, y2);
    if (top1 <= wallBase + 0.02 && top2 <= wallBase + 0.02) continue;

    // Outward normal in Three.js world (x = east, y = up, z = -north).
    const nx = dy / len;
    const nz = dx / len;

    const u0 = uCursor / FACADE_TILE_W;
    const u1 = (uCursor + len) / FACADE_TILE_W;
    uCursor += len;

    const v0 = (wallBase - uvOriginY) / FACADE_TILE_H;
    const v1a = (top1 - uvOriginY) / FACADE_TILE_H;
    const v1b = (top2 - uvOriginY) / FACADE_TILE_H;

    const br = tintColor.r * botAO, bg = tintColor.g * botAO, bb = tintColor.b * botAO;
    const tr = tintColor.r, tg = tintColor.g, tb = tintColor.b;

    // Tri 1: A -> B -> C
    acc.pushVertex(x1, wallBase, -y1, nx, 0, nz, u0, v0, br, bg, bb);
    acc.pushVertex(x2, wallBase, -y2, nx, 0, nz, u1, v0, br, bg, bb);
    acc.pushVertex(x2, top2, -y2, nx, 0, nz, u1, v1b, tr, tg, tb);
    // Tri 2: A -> C -> D
    acc.pushVertex(x1, wallBase, -y1, nx, 0, nz, u0, v0, br, bg, bb);
    acc.pushVertex(x2, top2, -y2, nx, 0, nz, u1, v1b, tr, tg, tb);
    acc.pushVertex(x1, top1, -y1, nx, 0, nz, u0, v1a, tr, tg, tb);
  }
}

/** Triangulate a polygon (with optional holes) as a horizontal or skillion-sloped cap. */
function addCap(
  acc: MeshAccumulator,
  outer: Vec2[],
  holes: Vec2[][],
  yAt: (x: number, y: number) => number,
  faceUp: boolean,
  color: THREE.Color,
): void {
  const contour = outer.map(([x, y]) => new THREE.Vector2(x, y));
  const holeVecs = holes.map((h) => h.map(([x, y]) => new THREE.Vector2(x, y)));
  const faces = THREE.ShapeUtils.triangulateShape(contour, holeVecs);
  if (faces.length === 0) return;

  const pts: Vec2[] = [...outer];
  for (const h of holes) pts.push(...h);

  for (const [ia, ib, ic] of faces) {
    const pa = pts[ia], pb = pts[ib], pc = pts[ic];
    const va: [number, number, number] = [pa[0], yAt(pa[0], pa[1]), -pa[1]];
    const vb: [number, number, number] = [pb[0], yAt(pb[0], pb[1]), -pb[1]];
    const vc: [number, number, number] = [pc[0], yAt(pc[0], pc[1]), -pc[1]];
    const ua: [number, number] = [pa[0] / 8, pa[1] / 8];
    const ub: [number, number] = [pb[0] / 8, pb[1] / 8];
    const uc: [number, number] = [pc[0] / 8, pc[1] / 8];

    // triangulateShape returns CCW in (east, north); mapping (e, y, -n) yields +Y normal directly.
    if (faceUp) acc.pushFlatTri(va, vb, vc, color, ua, ub, uc);
    else acc.pushFlatTri(va, vc, vb, color, ua, uc, ub);
  }
}

/** Ground-level stone/concrete plinth & hillside foundation skirt with a clean top bevel. */
function addBasePlinth(acc: MeshAccumulator, ring: Vec2[], bottomY: number, topY: number, tint: number): void {
  const outer = offsetRing(ring, PLINTH_OFFSET);
  const col = new THREE.Color(PLINTH_COLOR).offsetHSL(0, 0, (tint - 0.5) * 0.08);
  const topCol = col.clone().multiplyScalar(1.12);
  const n = ring.length;
  const bevelY = topY - 0.08;

  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const [ix1, iy1] = ring[i], [ix2, iy2] = ring[j];
    const [ox1, oy1] = outer[i], [ox2, oy2] = outer[j];
    if (Math.hypot(ox2 - ox1, oy2 - oy1) < 0.05) continue;

    // Outer vertical face extending down below the lowest terrain under the footprint
    acc.pushFlatQuad(
      [ox1, bottomY, -oy1],
      [ox2, bottomY, -oy2],
      [ox2, bevelY, -oy2],
      [ox1, bevelY, -oy1],
      col,
    );
    // Sloped water-table top ledge back to wall face
    acc.pushFlatQuad(
      [ox1, bevelY, -oy1],
      [ox2, bevelY, -oy2],
      [ix2, topY, -iy2],
      [ix1, topY, -iy1],
      topCol,
    );
  }
}

/** Raised coping parapet rim around a flat roof edge for crisp architectural silhouette. */
function addRoofParapet(acc: MeshAccumulator, ring: Vec2[], roofY: number, tint: number): void {
  const inner = offsetRing(ring, -PARAPET_WIDTH);
  const topY = roofY + PARAPET_HEIGHT;
  const wallCol = new THREE.Color(COPING_COLOR).offsetHSL(0, 0, (tint - 0.5) * 0.08);
  const capCol = wallCol.clone().multiplyScalar(1.07);
  const innerCol = wallCol.clone().multiplyScalar(0.80);
  const n = ring.length;

  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const [ox1, oy1] = ring[i], [ox2, oy2] = ring[j];
    const [ix1, iy1] = inner[i], [ix2, iy2] = inner[j];
    if (Math.hypot(ox2 - ox1, oy2 - oy1) < 0.08) continue;

    // Outer parapet face
    acc.pushFlatQuad(
      [ox1, roofY, -oy1],
      [ox2, roofY, -oy2],
      [ox2, topY, -oy2],
      [ox1, topY, -oy1],
      wallCol,
    );
    // Top coping lip (facing +Y)
    acc.pushFlatQuad(
      [ox1, topY, -oy1],
      [ox2, topY, -oy2],
      [ix2, topY, -iy2],
      [ix1, topY, -iy1],
      capCol,
    );
    // Inner parapet drop back down to roof membrane
    acc.pushFlatQuad(
      [ix2, roofY, -iy2],
      [ix1, roofY, -iy1],
      [ix1, topY, -iy1],
      [ix2, topY, -iy2],
      innerCol,
    );
  }
}

/** Place 1-2 deterministic rooftop mechanical/HVAC boxes safely inside large flat roofs. */
function addRooftopMechanical(acc: MeshAccumulator, ring: Vec2[], roofY: number, ob: OrientedBounds, seed: number): void {
  const area = Math.abs(ringArea(ring));
  if (area < 420) return;

  const uMid = (ob.uMin + ob.uMax) * 0.5;
  const vMid = (ob.vMin + ob.vMax) * 0.5;
  const bw = Math.min(8.5, Math.max(3.0, ob.uSpan * 0.22));
  const bd = Math.min(6.0, Math.max(2.6, ob.vSpan * 0.22));
  const bh = 1.6 + seed * 1.4;

  const cx = uMid * ob.ux + vMid * ob.vx;
  const cy = uMid * ob.uy + vMid * ob.vy;
  const margin = Math.hypot(bw * 0.5, bd * 0.5) + 1.8;
  if (!pointInRing(cx, cy, ring) || distToRing(cx, cy, ring) < margin) return;

  const col = new THREE.Color(HVAC_COLOR).offsetHSL(0, 0, (seed - 0.5) * 0.08);
  const topCol = col.clone().multiplyScalar(1.08);

  const hw = bw * 0.5, hd = bd * 0.5;
  const toW = (du: number, dv: number, y: number): [number, number, number] => [
    cx + du * ob.ux + dv * ob.vx,
    y,
    -(cy + du * ob.uy + dv * ob.vy),
  ];

  const b0 = toW(-hw, -hd, roofY), b1 = toW(hw, -hd, roofY), b2 = toW(hw, hd, roofY), b3 = toW(-hw, hd, roofY);
  const t0 = toW(-hw, -hd, roofY + bh), t1 = toW(hw, -hd, roofY + bh), t2 = toW(hw, hd, roofY + bh), t3 = toW(-hw, hd, roofY + bh);

  acc.pushFlatQuad(b0, b1, t1, t0, col);
  acc.pushFlatQuad(b1, b2, t2, t1, col);
  acc.pushFlatQuad(b2, b3, t3, t2, col);
  acc.pushFlatQuad(b3, b0, t0, t3, col);
  acc.pushFlatQuad(t0, t1, t2, t3, topCol);
}

/** Add non-flat pitched/vaulted roof cap sitting at `wallTop`. */
function addRoofCap(
  acc: MeshAccumulator,
  ring: Vec2[],
  wallTop: number,
  roofH: number,
  shape: RoofShape,
  roofColor: THREE.Color,
): void {
  if (roofH < 0.3 || ring.length < 3) return;

  if (shape === "round") {
    const ob = orientedBounds(ring);
    if (ob.uSpan < 1 || ob.vSpan < 1) return;
    const segs = 10;
    const toWorld = (u: number, v: number, y: number): [number, number, number] => [
      u * ob.ux + v * ob.vx,
      y,
      -(u * ob.uy + v * ob.vy),
    ];
    const archPt = (u: number, t: number): [number, number, number] =>
      toWorld(u, ob.vMin + t * ob.vSpan, wallTop + Math.sin(t * Math.PI) * roofH);
    for (let i = 0; i < segs; i++) {
      const t0 = i / segs, t1 = (i + 1) / segs;
      const a = archPt(ob.uMin, t0), b = archPt(ob.uMax, t0);
      const c = archPt(ob.uMax, t1), d = archPt(ob.uMin, t1);
      acc.pushFlatQuad(a, b, c, d, roofColor);
      // End caps
      const baseMin0 = toWorld(ob.uMin, ob.vMin + t0 * ob.vSpan, wallTop);
      const baseMin1 = toWorld(ob.uMin, ob.vMin + t1 * ob.vSpan, wallTop);
      acc.pushFlatQuad(baseMin0, a, d, baseMin1, roofColor);
      const baseMax0 = toWorld(ob.uMax, ob.vMin + t0 * ob.vSpan, wallTop);
      const baseMax1 = toWorld(ob.uMax, ob.vMin + t1 * ob.vSpan, wallTop);
      acc.pushFlatQuad(baseMax0, baseMax1, c, b, roofColor);
    }
    return;
  }

  if (shape === "gabled" || shape === "hipped") {
    const ob = orientedBounds(ring);
    if (ob.uSpan < 1 || ob.vSpan < 1) return;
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
    acc.pushFlatQuad(p00, p10, rB, rA, roofColor);
    acc.pushFlatQuad(p11, p01, rA, rB, roofColor);
    acc.pushFlatTri(p01, p00, rA, roofColor);
    acc.pushFlatTri(p10, p11, rB, roofColor);
    return;
  }

  // Pyramidal / dome: fan from each perimeter edge to centroid apex.
  let cx = 0, cy = 0;
  for (const [x, y] of ring) { cx += x; cy += y; }
  cx /= ring.length; cy /= ring.length;
  const apex: [number, number, number] = [cx, wallTop + roofH, -cy];
  for (let i = 0; i < ring.length; i++) {
    const [x1, y1] = ring[i];
    const [x2, y2] = ring[(i + 1) % ring.length];
    acc.pushFlatTri([x1, wallTop, -y1], [x2, wallTop, -y2], apex, roofColor);
  }
}

function buildBuildings(
  buildings: Building[],
  terrain: Terrain,
  entrances: Entrance[] | undefined,
  maxAnisotropy: number,
  skipIds: Set<string>,
  skipPartKeys?: Set<string>,
): THREE.Group {
  const materials = createBuildingMaterials(maxAnisotropy);
  const facadeBuckets: Record<FacadeArchetype, MeshAccumulator> = {
    brutalist: new MeshAccumulator(),
    brick: new MeshAccumulator(),
    glass: new MeshAccumulator(),
    hightech: new MeshAccumulator(),
    highrise: new MeshAccumulator(),
    retail: new MeshAccumulator(),
    service: new MeshAccumulator(),
  };
  const flatRoofAcc = new MeshAccumulator();
  const trimAcc = new MeshAccumulator();
  const glassRoofAcc = new MeshAccumulator();

  for (const b of buildings) {
    if (skipIds.has(b.id)) continue;
    const tint = hash01(b.id);
    const stats = terrain.buildingStats(b, entrances);
    const datumY = stats.datumY;
    const foundationBottomY = terrain.isFlat ? 0 : Math.min(datumY, stats.minY) - 1.5;

    const parts: BuildingPart[] =
      b.parts && b.parts.length > 0
        ? b.parts
        : [{ footprint: b.footprint, holes: b.holes, height: b.height, minHeight: b.minHeight }];

    for (let pi = 0; pi < parts.length; pi++) {
      if (skipPartKeys?.has(`${b.id}:${pi}`)) continue;
      const part = parts[pi];
      const partMinOffset = part.minHeight ?? 0;
      const isGroundPart = partMinOffset <= 0.1;
      const baseY = datumY + partMinOffset;
      const topY = datumY + part.height;
      const totalDepth = Math.max(0.5, topY - baseY);
      const holes = part.holes ?? [];
      const hasHoles = holes.length > 0;
      const roofShape = part.roofShape ?? b.roofShape;
      const ob = orientedBounds(part.footprint);

      let roofH = 0;
      if (!hasHoles && roofShape && roofShape !== "flat") {
        const defaultRoofH = Math.min(Math.max(Math.min(ob.uSpan, ob.vSpan) * 0.25, 1.4), 4.2);
        roofH = Math.min(part.roofHeight ?? b.roofHeight ?? defaultRoofH, Math.max(0.8, totalDepth * 0.45));
      }

      const isPitchedCap = !hasHoles && !!roofShape && roofShape !== "flat" && roofShape !== "skillion" && roofH > 0;
      const isSkillion = !hasHoles && roofShape === "skillion" && ob.vSpan > 0.5 && roofH > 0;
      const isFlatRoof = !isPitchedCap && !isSkillion;

      const wallTop = isPitchedCap ? baseY + Math.max(1.5, totalDepth - roofH) : baseY + totalDepth;
      const hasPlinth = isGroundPart && (wallTop - baseY) >= 3.2;
      const plinthTopY = baseY + PLINTH_HEIGHT;
      const wallBase = hasPlinth ? plinthTopY - 0.04 : (isGroundPart ? foundationBottomY : baseY);
      const uvOriginY = hasPlinth ? plinthTopY - 0.04 : baseY;

      const archetype = pickArchetype(b, part, tint);
      const wallAcc = facadeBuckets[archetype];
      const wallTint = wallVertexTint(b, part, tint);

      const topYAt = isSkillion
        ? (x: number, y: number) => {
            const t = (x * ob.vx + y * ob.vy - ob.vMin) / ob.vSpan;
            return wallTop - roofH + t * roofH;
          }
        : () => wallTop;

      // 1. Exterior & courtyard walls with metre-scale UVs
      addWallRing(wallAcc, part.footprint, wallBase, topYAt, wallTint, isGroundPart, uvOriginY);
      const holeWallBase = isGroundPart ? Math.min(wallBase, foundationBottomY) : baseY;
      for (const hole of holes) {
        addWallRing(wallAcc, hole, holeWallBase, topYAt, wallTint, isGroundPart, uvOriginY);
      }

      // 2. Ground-level architectural plinth extending down into hillsides (zero floating corners)
      if (hasPlinth) {
        addBasePlinth(trimAcc, part.footprint, foundationBottomY, plinthTopY, tint);
      }

      // 3. Roof (flat membrane + parapet + HVAC, skillion cap, or pitched/barrel-vault cap)
      const roofCol = resolveRoofColor(b, part, roofShape, tint);
      if (isFlatRoof || isSkillion) {
        addCap(flatRoofAcc, part.footprint, holes, topYAt, true, roofCol);
        if (isFlatRoof && totalDepth >= 3.6 && Math.min(ob.uSpan, ob.vSpan) >= 3.0) {
          addRoofParapet(trimAcc, part.footprint, wallTop, tint);
          if (!hasHoles && part.height >= 8.0) {
            addRooftopMechanical(trimAcc, part.footprint, wallTop, ob, hash01(`${b.id}:${pi}`));
          }
        }
      } else {
        const capAcc = roofShape === "round" && (part.material ?? b.material) === "glass" ? glassRoofAcc : trimAcc;
        addRoofCap(capAcc, part.footprint, wallTop, roofH, roofShape!, roofCol);
      }

      // 4. Shaded underside cap for elevated skybridges & cantilevered upper floors
      if (partMinOffset > 0.1) {
        const underCol = new THREE.Color(0x6d6c69).offsetHSL(0, 0, (tint - 0.5) * 0.06);
        addCap(trimAcc, part.footprint, holes, () => baseY, false, underCol);
      }
    }
  }

  const group = new THREE.Group();
  const addMesh = (acc: MeshAccumulator, mat: THREE.Material, name: string) => {
    const geo = acc.toGeometry();
    if (!geo) return;
    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = name;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
  };

  for (const key of Object.keys(facadeBuckets) as FacadeArchetype[]) {
    addMesh(facadeBuckets[key], materials.facades[key], `buildings-${key}`);
  }
  addMesh(flatRoofAcc, materials.flatRoof, "buildings-flat-roofs");
  addMesh(trimAcc, materials.trim, "buildings-trim");
  addMesh(glassRoofAcc, materials.glassRoof, "buildings-glass-roofs");

  return group;
}

const _cnA = new THREE.Vector3();
const _pvFx = new Float64Array(16);
const _pvFy = new Float64Array(16);
const _pvH = new Float64Array(16);
const _pvNx = new Float64Array(16);
const _pvNy = new Float64Array(16);
const _pvNz = new Float64Array(16);

/** Emit a terrain-conformal smooth-normal triangle clipped to exact terrain triangles (zero facets, zero cracks!). */
/** Paint shows from above only, so a strip whose corners run the other way round is turned over. */
export const faceUp = (q: Vec2[]): Vec2[] => q.reduce((sum, [e, n], i) => { const [e1, n1] = q[(i + 1) % 4]; return sum + e * n1 - e1 * n; }, 0) < 0 ? [q[0], q[3], q[2], q[1]] : q;
function pushConformalSmoothTri(
  acc: MeshAccumulator,
  a: Vec2,
  b: Vec2,
  c: Vec2,
  yOff: number,
  col: THREE.Color,
  terrain: Terrain,
): void {
  const cr = col.r, cg = col.g, cb = col.b;
  if (terrain.isFlat) {
    acc.pushSmoothTriXYZ(
      a[0], yOff, -a[1], 0, 1, 0,
      b[0], yOff, -b[1], 0, 1, 0,
      c[0], yOff, -c[1], 0, 1, 0,
      cr, cg, cb,
    );
    return;
  }
  forEachConformalPolyLeaf(a[0], a[1], b[0], b[1], c[0], c[1], terrain, (poly, n, leaf, colIdx, rowIdx, isLowerRight) => {
    // Evaluate vertex heights & smooth normals ONCE per clipped polygon vertex instead of per fan triangle.
    if (colIdx >= 0) {
      const m = leaf.meta;
      const minE = m.minE, minN = m.minN;
      const invE = leaf.invStepE, invN = leaf.invStepN;
      const lCols = leaf.cols, lRows = leaf.rows;
      const lh = leaf.getRawHeights();
      const lRef = leaf.refinedGrid;
      const i00 = rowIdx * lCols + colIdx;
      const h00 = lh[i00], h10 = lh[i00 + 1], h01 = lh[i00 + lCols], h11 = lh[i00 + lCols + 1];
      const d10 = h10 - h00, d11_10 = h11 - h10;
      const d11_01 = h11 - h01, d01 = h01 - h00;

      const vn = leaf === terrain ? leaf.getVertexNormals() : leaf.getCachedVertexNormals();
      let n00x = 0, n00y = 1, n00z = 0, dux = 0, duy = 0, duz = 0, dvx = 0, dvy = 0, dvz = 0;
      if (vn !== null) {
        const p00 = i00 * 3, p10 = p00 + 3, p01 = (i00 + lCols) * 3, p11 = p01 + 3;
        n00x = vn[p00]; n00y = vn[p00 + 1]; n00z = vn[p00 + 2];
        if (isLowerRight) {
          dux = vn[p10] - n00x; duy = vn[p10 + 1] - n00y; duz = vn[p10 + 2] - n00z;
          dvx = vn[p11] - vn[p10]; dvy = vn[p11 + 1] - vn[p10 + 1]; dvz = vn[p11 + 2] - vn[p10 + 2];
        } else {
          dux = vn[p11] - vn[p01]; duy = vn[p11 + 1] - vn[p01 + 1]; duz = vn[p11 + 2] - vn[p01 + 2];
          dvx = vn[p01] - n00x; dvy = vn[p01 + 1] - n00y; dvz = vn[p01 + 2] - n00z;
        }
      }

      for (let k = 0; k < n; k++) {
        const x = poly[k * 2], y = poly[k * 2 + 1];
        const fx = Math.fround(x), fy = Math.fround(y);
        _pvFx[k] = fx; _pvFy[k] = fy;

        // Exact Float32 height: handle diagonal-crossing & adjacent-cell fround inline without heightAt() overhead!
        const fuRaw = (fx - minE) * invE;
        const fvRaw = (fy - minN) * invN;
        const fu = fuRaw - colIdx, fv = fvRaw - rowIdx;
        if (fu >= 0 && fu <= 1 && fv >= 0 && fv <= 1) {
          _pvH[k] = (fu >= fv ? h00 + fu * d10 + fv * d11_10 : h00 + fu * d11_01 + fv * d01) + yOff;
        } else {
          const nc = Math.floor(fuRaw), nr = Math.floor(fvRaw);
          if (nc >= 0 && nc < lCols - 1 && nr >= 0 && nr < lRows - 1 && (lRef === null || lRef[nr * lCols + nc] === undefined)) {
            const ni00 = nr * lCols + nc;
            const nfu = fuRaw - nc, nfv = fvRaw - nr;
            const nh00 = lh[ni00];
            _pvH[k] = (nfu >= nfv
              ? nh00 + nfu * (lh[ni00 + 1] - nh00) + nfv * (lh[ni00 + lCols + 1] - lh[ni00 + 1])
              : nh00 + nfu * (lh[ni00 + lCols + 1] - lh[ni00 + lCols]) + nfv * (lh[ni00 + lCols] - nh00)) + yOff;
          } else {
            _pvH[k] = terrain.heightAt(fx, fy) + yOff;
          }
        }

        if (vn !== null) {
          let u = (x - minE) * invE - colIdx, v = (y - minN) * invN - rowIdx;
          if (u < 0) u = 0; else if (u > 1) u = 1;
          if (v < 0) v = 0; else if (v > 1) v = 1;
          const nx = n00x + u * dux + v * dvx;
          const ny = n00y + u * duy + v * dvy;
          const nz = n00z + u * duz + v * dvz;
          const invL = 1 / (Math.sqrt(nx * nx + ny * ny + nz * nz) || 1);
          _pvNx[k] = nx * invL; _pvNy[k] = ny * invL; _pvNz[k] = nz * invL;
        } else {
          terrain.normalAt(x, y, _cnA);
          _pvNx[k] = _cnA.x; _pvNy[k] = _cnA.y; _pvNz[k] = _cnA.z;
        }
      }
    } else {
      for (let k = 0; k < n; k++) {
        const x = poly[k * 2], y = poly[k * 2 + 1];
        const fx = Math.fround(x), fy = Math.fround(y);
        _pvFx[k] = fx; _pvFy[k] = fy;
        _pvH[k] = terrain.heightAt(fx, fy) + yOff;
        terrain.normalAt(x, y, _cnA);
        _pvNx[k] = _cnA.x; _pvNy[k] = _cnA.y; _pvNz[k] = _cnA.z;
      }
    }

    const x0 = poly[0], y0 = poly[1], fx0 = _pvFx[0], fy0 = _pvFy[0];
    const h0 = _pvH[0], n0x = _pvNx[0], n0y = _pvNy[0], n0z = _pvNz[0];
    for (let k = 1; k < n - 1; k++) {
      const k1 = k + 1;
      const x1 = poly[k * 2], y1 = poly[k * 2 + 1];
      const x2 = poly[k1 * 2], y2 = poly[k1 * 2 + 1];
      if (Math.abs((x1 - x0) * (y2 - y0) - (y1 - y0) * (x2 - x0)) < 1e-6) continue;
      if (Math.abs((_pvFx[k] - fx0) * (_pvFy[k1] - fy0) - (_pvFy[k] - fy0) * (_pvFx[k1] - fx0)) < 1e-6) continue;
      acc.pushSmoothTriUnchecked(
        x0, h0, -y0, n0x, n0y, n0z,
        x1, _pvH[k], -y1, _pvNx[k], _pvNy[k], _pvNz[k],
        x2, _pvH[k1], -y2, _pvNx[k1], _pvNy[k1], _pvNz[k1],
        cr, cg, cb,
      );
    }
  });
}

/**
 * Push a terrain-conformal smooth-shaded mitered quad from `(l0, r0)` to `(l1, r1)` facing +Y.
 * Clips directly to the exact `3 m` terrain mesh triangles with continuous smooth `terrain.normalAt()`
 * vertex normals so ALL roads, light-grey walkways, dark-grey cycleways/trails, and crosswalks have
 * ZERO polygon facets, ZERO zig-zag shading, ZERO T-junction cracks, and ZERO below-terrain dips!
 */
function pushMiterQuad(
  acc: MeshAccumulator,
  l0: Vec2, r0: Vec2,
  l1: Vec2, r1: Vec2,
  yOff0: number, yOff1: number,
  col: THREE.Color,
  terrain: Terrain,
  _lateralSubdivs = 1,
): void {
  const yOff = (yOff0 + yOff1) * 0.5;
  pushConformalSmoothTri(acc, l0, r0, r1, yOff, col, terrain);
  pushConformalSmoothTri(acc, l0, r1, l1, yOff, col, terrain);
}

/** Push a terrain-draped 3D mitered curb / skirt bar between inner and outer edges. */
function pushMiterBar(
  acc: MeshAccumulator,
  left0: Vec2, right0: Vec2,
  left1: Vec2, right1: Vec2,
  yBotOff: number, yTopOff: number,
  col: THREE.Color,
  terrain: Terrain,
): void {
  // Use the same triangles as the adjacent pavement. Lifting a whole bar to
  // clear its highest point creates a step where two adjacent bars meet.
  const top = col.clone().multiplyScalar(1.06);
  pushMiterQuad(acc, left0, right0, left1, right1, yTopOff, yTopOff, top, terrain);
  pushPavementWall(acc, left0, left1, yBotOff, yTopOff, col, terrain);
  pushPavementWall(acc, right1, right0, yBotOff, yTopOff, col, terrain);
}

/** Lawn that rises to the edge of the campus paving, so that walks lie level with the grass. Returns the edges it follows. */
function pushTurfEdges(acc: MeshAccumulator, lips: Vec2[][], paved: (e: number, n: number) => number | undefined, terrain: Terrain): number[] {
  const edges: number[] = [], normal = new THREE.Vector3(), colour = new THREE.Color(), lift = terrain.parkingLift;
  const beds = terrain.railways.flatMap(({ points }) => points.slice(1).map((b, i) => [points[i], b] as const));
  const nearTrack = (e: number, n: number): boolean => beds.some(([[x, y], [u, v]]) => {
    if (e < Math.min(x, u) - 2.3 || e > Math.max(x, u) + 2.3 || n < Math.min(y, v) - 2.3 || n > Math.max(y, v) + 2.3) return false;
    const t = Math.max(0, Math.min(1, ((e - x) * (u - x) + (n - y) * (v - y)) / ((u - x) ** 2 + (v - y) ** 2 || 1)));
    return Math.hypot(e - x - t * (u - x), n - y - t * (v - y)) < 2.2;
  });
  const base = new THREE.Color(0x7fa35a), ridge = new THREE.Color(0x88ab62), bank = new THREE.Color(0x768555);
  const probe = (e: number, n: number): boolean => paved(e, n) !== undefined;
  for (const ring of lips) {
    if (ring.length < 3) continue;
    // A lip is a band two centimetres wide with lawn on one side and its own paving on the other. An edge with
    // open ground just beyond it faces the lawn. The other edges lie against the paving or close the ends.
    const face = ring.map((p, i): Vec2 | undefined => {
      const q = ring[(i + 1) % ring.length], u = q[0] - p[0], v = q[1] - p[1], l = Math.hypot(u, v);
      if (l < 0.03) return undefined;
      for (const s of [1, -1]) if ([0.5, 0.2, 0.8, 0.05, 0.95].some(t => {
        const e = p[0] + u * t, n = p[1] + v * t, x = s * v / l * 0.007, y = -s * u / l * 0.007;
        return !probe(e + x, n + y) && probe(e - x, n - y);
      })) return [s * v / l, -s * u / l];
      return undefined;
    });
    const short = ring.map((p, i) => { const q = ring[(i + 1) % ring.length]; return Math.hypot(q[0] - p[0], q[1] - p[1]) < 0.03; });
    /** Direction in which the lawn leaves a corner, halfway between both edges that meet there. */
    const corner = (i: number, step: 1 | -1): Vec2 => {
      const own = face[i]!, size = ring.length;
      let j = (i + step + size) % size;
      while (short[j] && j !== i) j = (j + step + size) % size;
      const other = face[j];
      if (!other || other[0] * own[0] + other[1] * own[1] < -0.7) return own;
      const x = own[0] + other[0], y = own[1] + other[1], l = Math.hypot(x, y) || 1, k = 1 / Math.max(0.6, l / 2) / l;
      return [x * k, y * k];
    };
    ring.forEach((p, i) => {
      if (!face[i]) return;
      const q = ring[(i + 1) % ring.length], from = corner(i, -1), to = corner(i, 1), len = Math.hypot(q[0] - p[0], q[1] - p[1]), n = Math.max(1, Math.ceil(len / 0.8));
      for (let k = 0; k < n; k++) {
        const at = (t: number, w: number): Vec2 => { const d: Vec2 = [from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t]; return [p[0] + (q[0] - p[0]) * t + d[0] * w, p[1] + (q[1] - p[1]) * t + d[1] * w]; };
        const t0 = k / n, t1 = (k + 1) / n, mid = at((t0 + t1) / 2, 0.1);
        // Beside a crossing the track bed runs right up to the walk
        if (paved(...mid) !== undefined || nearTrack(...mid)) continue;
        edges.push(...at(t0, 0), ...at(t1, 0));
        const rows = [0, 0.34, 0.67, 1].map(f => [t0, t1].map(t => { const c = at(t, f * TURF_EDGE), y = terrain.heightAt(...c); return { c, y: y + (f === 1 ? -0.02 : lift * (1 - f) - 0.004), g: y, m: terrain.normalAt(...c, normal).toArray() }; }));
        // A corner that reaches in under a wall has the ground behind it. It takes the level of its neighbour, or the grass would show as a spike.
        for (const [a, b] of rows) if (Math.abs(a.y - b.y) > Math.hypot(a.c[0] - b.c[0], a.c[1] - b.c[1]) * 1.2 + 0.1) a.y = b.y = Math.min(a.y, b.y);
        for (let r = 0; r < 3; r++) {
          const [a, b] = rows[r], [d, c] = rows[r + 1];
          // The same tones as the lawn around it
          colour.copy(base).lerp(ridge, Math.max(0, Math.min(1, (a.g - 2) / 14)) * 0.45);
          const slope = Math.sqrt(1 / Math.max(0.01, a.m[1] * a.m[1]) - 1);
          if (slope > 0.14) colour.lerp(bank, Math.min(1, (slope - 0.14) / 0.35) * 0.55);
          for (const [u, v, w] of [[a, b, c], [a, c, d]]) {
            const up = (v.c[0] - u.c[0]) * (w.c[1] - u.c[1]) - (v.c[1] - u.c[1]) * (w.c[0] - u.c[0]), [x, z] = up > 0 ? [v, w] : [w, v];
            acc.pushSmoothTriXYZ(u.c[0], u.y, -u.c[1], u.m[0], u.m[1], u.m[2], x.c[0], x.y, -x.c[1], x.m[0], x.m[1], x.m[2], z.c[0], z.y, -z.c[1], z.m[0], z.m[1], z.m[2], colour.r, colour.g, colour.b);
          }
        }
      }
    });
  }
  return edges;
}

function pushPavementWall(
  acc: MeshAccumulator, a: Vec2, b: Vec2, yBotOff: number, yTopOff: number, col: THREE.Color, terrain: Terrain,
): void {
  const cuts = [1];
  if (!terrain.isFlat) {
    // The height field changes slope only on cell boundaries and SW-NE diagonals.
    const u0 = (a[0] - terrain.meta.minE) / terrain.stepE, u1 = (b[0] - terrain.meta.minE) / terrain.stepE;
    const v0 = (a[1] - terrain.meta.minN) / terrain.stepN, v1 = (b[1] - terrain.meta.minN) / terrain.stepN;
    const split = (start: number, end: number, div = 1, lo = 0, hi = 1) => {
      const s = (start + lo * (end - start)) * div, t = (start + hi * (end - start)) * div;
      for (let k = Math.floor(Math.min(s, t)) + 1; k < Math.max(s, t); k++) {
        cuts.push((k / div - start) / (end - start));
      }
    };
    split(u0, u1);
    split(v0, v1);
    split(u0 - v0, u1 - v1);
    cuts.sort((x, y) => x - y);
    // Each run now lies in a single coarse triangle. Subdivide its wall
    // on the same fine grid as the curb top where the verge is narrow.
    const rGrid = terrain.refinedGrid;
    if (rGrid !== null || terrain.refinedCells.size) {
      let lo = 0;
      const count = cuts.length;
      for (let i = 0; i < count; i++) {
        const hi = cuts[i], mid = (lo + hi) * 0.5;
        const c = Math.floor(u0 + (u1 - u0) * mid), r = Math.floor(v0 + (v1 - v0) * mid);
        const patch = c >= 0 && c < terrain.cols && r >= 0 && r < terrain.rows
          ? (rGrid !== null ? rGrid[r * terrain.cols + c] : terrain.refinedCells.get(r * terrain.cols + c))
          : undefined;
        if (patch) {
          const div = patch.cols - 1;
          split(u0, u1, div, lo, hi);
          split(v0, v1, div, lo, hi);
          split(u0 - v0, u1 - v1, div, lo, hi);
        }
        lo = hi;
      }
      if (cuts.length > count) cuts.sort((x, y) => x - y);
    }
  }
  const ax = a[0], ay = a[1], dx = b[0] - ax, dy = b[1] - ay;
  const cr = col.r * 0.84, cg = col.g * 0.84, cb = col.b * 0.84;
  let px = ax, py = ay, h = terrain.heightAt(ax, ay);
  for (let i = 0; i < cuts.length; i++) {
    const t = cuts[i];
    const nx = ax + dx * t, ny = ay + dy * t;
    const y = terrain.heightAt(nx, ny);
    acc.pushFlatQuadXYZ(
      px, h + yBotOff, -py, px, h + yTopOff, -py,
      nx, y + yTopOff, -ny, nx, y + yBotOff, -ny,
      cr, cg, cb,
    );
    px = nx; py = ny; h = y;
  }
}

/** The end section of a path that the map border cuts off, along the border instead of square to the path. */
function borderSection(m: Vec2, border: "north" | "east"): Vec2 {
  const along: Vec2 = border === "north" ? [0, 1] : [1, 0], lean = (m[0] * along[0] + m[1] * along[1]) / Math.hypot(...m);
  // A path that nearly follows the border keeps its square end
  return Math.abs(lean) < 0.4 ? m : [along[0] / lean, along[1] / lean];
}

/** Compacted crushed limestone of the park's trails (Waterloo Park Street View 2026-10). */
const GRAVEL = 0xb6aea0;

/** Lengths of the short steps that lane lines are drawn in. */
const laneSteps = (len: number) => { const n = Math.max(1, Math.ceil(len / 0.25)); return { n, step: len / n }; };

/** Lane lines that end exactly where they are hidden, such as at a crosswalk or where streets merge. */
function pushLaneLine(
  acc: MeshAccumulator, p0: Vec2, p1: Vec2, m0: Vec2, m1: Vec2, offset: number, width: number, yOff: number,
  dash: [length: number, gap: number] | undefined, col: THREE.Color, terrain: Terrain, shown: boolean[],
): void {
  const len = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]), { n, step } = laneSteps(len);
  const at = (d: number, side: number): Vec2 => { const [x, y] = lerp2(p0, p1, d / len), m = lerp2(m0, m1, d / len); return [x + m[0] * (offset + side), y + m[1] * (offset + side)]; };
  const spans: [number, number][] = [];
  if (dash) for (let d = 0.4; d < len - 0.7; d += dash[0] + dash[1]) spans.push([d, Math.min(len - 0.2, d + dash[0])]);
  else spans.push([0, len]);
  // Nor is a dash that is mostly hidden
  for (const [start, end] of spans) if (!dash || shown.slice(Math.floor(start / step), Math.ceil(end / step)).filter(Boolean).length * step > 1.2) for (let k = Math.floor(start / step); k < n && k * step < end;) {
    if (!shown[k]) { k++; continue; }
    // Runs of up to 2 m follow the ground closely enough
    let until = k + 1;
    while (until < n && shown[until] && until - k < 8 && until * step < end) until++;
    const a = Math.max(start, k * step), b = Math.min(end, until * step), half = width / 2;
    k = until;
    if (b - a < 0.02) continue;
    const [q0, q1, q2, q3] = [at(a, half), at(a, -half), at(b, -half), at(b, half)];
    pushConformalSmoothTri(acc, q0, q1, q2, yOff, col, terrain);
    pushConformalSmoothTri(acc, q0, q2, q3, yOff, col, terrain);
  }
}

/** Paint dashed or solid lane lines cleanly following mitered curves and terrain height. */
function pushMiterStripe(
  acc: MeshAccumulator,
  p0: Vec2, p1: Vec2,
  m0: Vec2, m1: Vec2,
  lat: number,
  width: number,
  yOff: number,
  dashLen: number,
  gapLen: number,
  col: THREE.Color,
  terrain: Terrain,
  shouldSkip: (cx: number, cn: number) => boolean,
): void {
  const len = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]);
  if (len < (gapLen > 0 ? 0.4 : 0.02)) return; // The short pieces of a curve belong to an unbroken line
  const hw = width * 0.5;
  const l0x = p0[0] + m0[0] * (lat + hw), l0y = p0[1] + m0[1] * (lat + hw);
  const r0x = p0[0] + m0[0] * (lat - hw), r0y = p0[1] + m0[1] * (lat - hw);
  const l1x = p1[0] + m1[0] * (lat + hw), l1y = p1[1] + m1[1] * (lat + hw);
  const r1x = p1[0] + m1[0] * (lat - hw), r1y = p1[1] + m1[1] * (lat - hw);
  const dlx = l1x - l0x, dly = l1y - l0y;
  const drx = r1x - r0x, dry = r1y - r0y;

  const emitQuad = (t0: number, t1: number) => {
    const a: Vec2 = [l0x + dlx * t0, l0y + dly * t0];
    const b: Vec2 = [r0x + drx * t0, r0y + dry * t0];
    const c: Vec2 = [r0x + drx * t1, r0y + dry * t1];
    const d: Vec2 = [l0x + dlx * t1, l0y + dly * t1];
    pushConformalSmoothTri(acc, a, b, c, yOff, col, terrain);
    pushConformalSmoothTri(acc, a, c, d, yOff, col, terrain);
  };

  if (gapLen <= 0) {
    const steps = Math.max(1, Math.ceil(len / 2.4));
    for (let k = 0; k < steps; k++) {
      const t0 = k / steps, t1 = (k + 1) / steps, tm = (t0 + t1) * 0.5;
      const cx = p0[0] + (p1[0] - p0[0]) * tm + (m0[0] + (m1[0] - m0[0]) * tm) * lat;
      const cn = p0[1] + (p1[1] - p0[1]) * tm + (m0[1] + (m1[1] - m0[1]) * tm) * lat;
      if (shouldSkip(cx, cn)) continue;
      emitQuad(t0, t1);
    }
    return;
  }

  const period = dashLen + gapLen;
  for (let d = 0.4; d < len - 0.4; d += period) {
    const dEnd = Math.min(len - 0.2, d + dashLen);
    if (dEnd - d < 0.3) break;
    const t0 = d / len, t1 = dEnd / len, tm = (t0 + t1) * 0.5;
    const cx = p0[0] + (p1[0] - p0[0]) * tm + (m0[0] + (m1[0] - m0[0]) * tm) * lat;
    const cn = p0[1] + (p1[1] - p0[1]) * tm + (m0[1] + (m1[1] - m0[1]) * tm) * lat;
    if (shouldSkip(cx, cn)) continue;
    emitQuad(t0, t1);
  }
}

/** Helper to draw a continuous mitered curb/skirt along one side, skipping chunks inside intersections. */
function pushClippedMiterBar(
  acc: MeshAccumulator,
  left0: Vec2, right0: Vec2,
  left1: Vec2, right1: Vec2,
  segLen: number,
  yBotOff: number, yTopOff: number,
  col: THREE.Color,
  terrain: Terrain,
  shouldSkip: (tMid: number, cx: number, cn: number) => boolean,
): void {
  forEachCurbRun(left0, right0, left1, right1, segLen, terrain.isFlat ? Infinity : 3, shouldSkip,
    (start, end) => {
      pushMiterBar(acc, lerp2(left0, left1, start), lerp2(right0, right1, start),
        lerp2(left0, left1, end), lerp2(right0, right1, end), yBotOff, yTopOff, col, terrain);
    });
}

const CONCRETE_OFFSET = 0.004;
const ASPHALT_OFFSET = 0.014;
const ROAD_CAP_SEGMENTS = 12;

function buildWalkwayGrade(world: WorldData, pavement: PavementIndex, terrain: Terrain): void {
  const lift = terrain.isFlat ? 0 : 0.11;
  terrain.buildWalkwaySurface(world.paths, pavement, {
    arterial: PATH_STYLE.arterial.y + lift,
    road: PATH_STYLE.road.y + lift,
    service: PATH_STYLE.service.y + lift,
    cycleway: PATH_STYLE.cycleway.y + lift,
    crossing: PATH_STYLE.crossing.y + lift,
    sidewalk: PATH_STYLE.sidewalk.y + lift,
    footway: PATH_STYLE.footway.y + lift + CONCRETE_OFFSET,
    asphalt: PATH_STYLE.footway.y + lift + ASPHALT_OFFSET,
  });
}

function siteGradeArgs(world: WorldData, parking: ParkingLot[], terrain: Terrain) {
  const plazaEases = a02Eases(terrain), courtEases = a01Eases(terrain), driveEases = a03Eases(terrain);
  const plazaZones = a02GradeZones(terrain, parking);
  const zones = [...a05GradeZones(parking, world.buildings, terrain, [...a03StationZones(terrain, plazaZones), ...plazaZones, ...a03GradeZones(terrain, parking), ...a04Grades(terrain), ...a06Grades(terrain), ...a07Grades(terrain), ...a08Grades(terrain), ...a09Grades(terrain, world.paths), ...a22Grades(terrain, world, a21Grades(terrain, world, a20Grades(terrain, a23Grades(terrain, world, a19Grades(terrain, world, a18Grades(terrain, world, a17Grades(terrain, world, a14Overlays(terrain, a13Overlays(terrain, a16Seams(terrain, a15Grades(terrain, world, [...a12Grades(terrain, world, a11Grades(terrain)), ...a10Grades(terrain, world.paths), ...a01GradeZones(terrain), ...a13Grades(terrain, world, a16Grades(terrain, world, a14Grades(terrain, world)))])))))))))))]),
    ...a02Holds(parking, world.buildings), ...a03Holds(parking, world.buildings), ...a01Holds(parking, world.buildings), ...a06Holds(parking, world.buildings)];
  const eases = (x: number, z: number) => a05Eases(x, z) || plazaEases(x, z) || courtEases(x, z) || driveEases(x, z);
  return { zones, eases };
}

function finishSiteGrade(world: WorldData, terrain: Terrain): void {
  terrain.clearCreeks(world.waterways ?? []);
  prepareSteps(terrain);
  levelA14(world.buildings, terrain);
  levelA14(world.buildings, terrain, A15_PLANS);
  levelA16(world.buildings, terrain);
  levelA13(world.buildings, terrain);
  levelA17(world.buildings, terrain);
  levelA18(world.buildings, terrain);
  levelA19(world.buildings, terrain);
  levelA20(world.buildings, terrain);
  levelA22(world.buildings, terrain);
  levelA23(world.buildings, terrain);
  levelA21(world.buildings, terrain);
}

function applySiteGrade(world: WorldData, parking: ParkingLot[], terrain: Terrain): void {
  const { zones, eases } = siteGradeArgs(world, parking, terrain);
  terrain.gradeSite(zones, eases);
  terrain.gradeSite(a13Walks(world, parking, terrain), () => false);
  terrain.gradeSite(a15Walks(world, parking, terrain), () => false);
  terrain.gradeSite(a17Walks(world, parking, terrain), () => false);
  terrain.gradeSite(a18Walks(world, parking, terrain), () => false);
  terrain.gradeSite(a19Walks(world, parking, terrain), () => false);
  terrain.gradeSite(a20Walks(world, parking, terrain), () => false);
  terrain.gradeSite(a23Walks(world, parking, terrain), () => false);
  terrain.gradeSite(a22Walks(world, parking, terrain), () => false);
  terrain.gradeSite(a21Walks(world, parking, terrain), () => false);
  finishSiteGrade(world, terrain);
}

async function applySiteGradeAsync(
  world: WorldData,
  parking: ParkingLot[],
  terrain: Terrain,
  onProgress?: (fraction: number) => Promise<void> | void,
): Promise<void> {
  const { zones, eases } = siteGradeArgs(world, parking, terrain);
  await terrain.gradeSiteAsync(zones, eases, onProgress);
  // Now that the ground is known, the walks of the verified areas get their steady profiles
  await terrain.gradeSiteAsync(a13Walks(world, parking, terrain), () => false);
  await terrain.gradeSiteAsync(a15Walks(world, parking, terrain), () => false);
  await terrain.gradeSiteAsync(a17Walks(world, parking, terrain), () => false);
  await terrain.gradeSiteAsync(a18Walks(world, parking, terrain), () => false);
  await terrain.gradeSiteAsync(a19Walks(world, parking, terrain), () => false);
  await terrain.gradeSiteAsync(a20Walks(world, parking, terrain), () => false);
  await terrain.gradeSiteAsync(a23Walks(world, parking, terrain), () => false);
  await terrain.gradeSiteAsync(a22Walks(world, parking, terrain), () => false);
  await terrain.gradeSiteAsync(a21Walks(world, parking, terrain), () => false);
  finishSiteGrade(world, terrain);
}

// Prepare before landmarks so thresholds, pavement and player movement use the same heights.
function preparePavement(world: WorldData, parking: ParkingLot[], pavement: PavementIndex, terrain: Terrain): void {
  buildWalkwayGrade(world, pavement, terrain);
  applySiteGrade(world, parking, terrain);
}

export function prepareSteps(terrain: Terrain): void {
  terrain.island = new IslandAccess((e, n) => terrain.heightAt(e, n), terrain.parkingLift);
  terrain.seagramStop = new SeagramStop((e, n) => terrain.heightAt(e, n), terrain.parkingLift);
  terrain.e5Stair = new E5Stair(
    terrain.heightAt(...e5Point(0, 0)) + terrain.parkingLift,
    terrain.heightAt(...e5Point(12.8, 40)) + terrain.parkingLift,
  );
  terrain.millar = terrain.isFlat ? undefined : new MillarLevels();
  terrain.a05Steps = new SiteSteps((e, n) => terrain.heightAt(e, n) + terrain.parkingLift, [...a13Flights, ...a17Flights, ...a18Flights, ...a19Flights, ...a21Flights, ...a22Flights, ...a16Flights, ...a15Flights, ...a14Flights, ...a12Flights, ...a06Flights, ...a07Flights, ...a08Flights, ...a04Flights]);
}

const TRAIL_ASPHALT = 0x5c6168;
const CAMPUS_KINDS = Object.keys(CAMPUS_PAVING) as CampusSurface[];
const JOINT_COLOR = 0xbdb9b0;

export function beginPaths(paths: Path[], parking: ParkingLot[], pavement: PavementIndex, ground: Terrain) {
  const district = new DistrictPaving(parking, ground.railways);
  const concrete = PATH_STYLE.footway.color;
  // Size for the full campus to avoid copying gigabytes of buffers as the mesh grows (A23: 79 and 48 million corners).
  const surfaceAcc = new MeshAccumulator(ground.isFlat ? 65536 : 84_000_000, false);
  const curbAcc = new MeshAccumulator(ground.isFlat ? 65536 : 52_000_000, false, true);
  const markingAcc = new MeshAccumulator(ground.isFlat ? 32768 : 2_500_000, false);

  const curbCol = new THREE.Color(0xcbc7be);
  const sidewalkEdgeCol = new THREE.Color(0xc5c1b8);
  const yellowPaint = new THREE.Color(0xe5c247);
  const whitePaint = new THREE.Color(0xf0efe9);

  // Clean clearance strictly above terrain mesh so ZERO green grass can ever poke through roads or sidewalks.
  const lift = ground.isFlat ? 0 : 0.11;
  const skirtBotOff = ground.isFlat ? 0 : -0.35;
  const LOT_CURB_W = 0.22;

  /** True if point `(x, y)` lies inside any road's asphalt+border curb or any parking lot's pad+border curb. */
  const insideRoadOrLotBorderXY = (x: number, y: number): boolean => {
    const nr = pavement.nearestPathMask(x, y, MASK_ANY_ROAD, 8.0);
    if (nr) {
      // Side curbs stop at the last cross-section. Beyond it, meet the
      // inscribed polygon of the asphalt cap so grass cannot show at the join.
      const outer = nr.beyondEnd
        ? nr.halfW * Math.cos(Math.PI / ROAD_CAP_SEGMENTS)
        : nr.halfW + (PATH_STYLE[nr.kind]?.curbW ?? 0);
      if (nr.dist < outer - 0.01) return true;
    }
    const np = pavement.nearestParkingEdge(x, y, 4.0);
    if (np && (np.inside || np.dist < LOT_CURB_W - 0.01)) return true;
    return false;
  };

  // Clip along the original edges. Projecting buried corners onto the nearest
  // curb can fold an angled approach back across itself at a driveway.
  const clipApproach = (corners: Vec2[], inside: boolean[], y: number, color: THREE.Color, surface: Terrain) => {
    const poly: Vec2[] = [];
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      if (!inside[i]) poly.push(corners[i]);
      if (inside[i] === inside[j]) continue;
      let lo = 0, hi = 1;
      for (let k = 0; k < 11; k++) {
        const mid = (lo + hi) / 2;
        if (insideRoadOrLotBorderXY(...lerp2(corners[i], corners[j], mid)) === inside[i]) lo = mid;
        else hi = mid;
      }
      poly.push(lerp2(corners[i], corners[j], (lo + hi) / 2));
    }
    for (let i = 2; i < poly.length; i++) {
      pushConformalSmoothTri(surfaceAcc, poly[0], poly[i - 1], poly[i], y, color, surface);
    }
  };

  // OSM often splits a continuous drive at a lot boundary. Join equal-width
  // pairs with the same cross-section as an internal bend, without a round cap.
  const ends = new Map<string, Vec2[]>();
  const bikeEnds = new Map<string, number>(), bikeCourts = new Set(paths.flatMap(p => p.kind === "cycleway" && p.court ? [p.points[0], p.points[p.points.length - 1]].map(q => q.join("/")) : []));
  const key = (q: Vec2, p: Path) => [q[0], q[1], pathHalfWidth(p)].join("/");
  for (const p of paths) {
    const pts = p.points, last = pts.length - 1;
    if (last < 1 || p.bridge || p.kind === "crossing") continue;
    for (const [i, j] of [[0, 1], [last, last - 1]]) {
      if (p.kind === "cycleway") bikeEnds.set(pts[i].join("/"), pathHalfWidth(p));
      const id = key(pts[i], p);
      const neighbours = ends.get(id) ?? [];
      neighbours.push(pts[j]);
      ends.set(id, neighbours);
    }
  }

  const roads = paths.flatMap(p => p.bridge || (p.kind !== "arterial" && p.kind !== "road" && p.kind !== "service") ? [] :
    p.points.slice(1).map((b, i) => ({ a: p.points[i], b, half: pathHalfWidth(p) })));
  /** On a road between its square ends. The path mask also rounds them off. */
  const onRoad = ([x, y]: Vec2) => roads.some(({ a, b, half }) => {
    const u = b[0] - a[0], v = b[1] - a[1], len = Math.hypot(u, v) || 1, t = ((x - a[0]) * u + (y - a[1]) * v) / len;
    return t >= 0 && t <= len && Math.abs((y - a[1]) * u - (x - a[0]) * v) < half * len;
  });
  // A bike lane that carries its street's name is painted on that street wherever it runs on the roadway.
  const streetLanes = new Map<number, { side: number; at: Vec2[] }>();
  for (const lane of paths) {
    if (lane.kind !== "cycleway" || !lane.name || lane.bridge || lane.width === UNIVERSITY_LANE) continue;
    for (const [j, road] of paths.entries()) {
      if (road.kind !== "arterial" || road.name !== lane.name || road.bridge || road.width === UNIVERSITY_WIDTH) continue;
      const at: Vec2[] = [], half = pathHalfWidth(road);
      let side = 0;
      for (let k = 1; k < lane.points.length; k++) {
        const [a, b] = [lane.points[k - 1], lane.points[k]], len = Math.hypot(b[0] - a[0], b[1] - a[1]);
        const steps = Math.max(1, Math.ceil(len / 2));
        for (let n = 0; n <= steps; n++) {
          const q = lerp2(a, b, n / steps);
          for (let i = 1; i < road.points.length; i++) {
            const [c, e] = [road.points[i - 1], road.points[i]], u = e[0] - c[0], v = e[1] - c[1], long = Math.hypot(u, v) || 1;
            const t = ((q[0] - c[0]) * u + (q[1] - c[1]) * v) / long, off = ((q[1] - c[1]) * u - (q[0] - c[0]) * v) / long;
            if (t < 0 || t > long || Math.abs(off) > half - 0.7) continue;
            at.push(q); side += off;
            break;
          }
        }
      }
      // Skip lanes that only cross the street or touch its end.
      if (at.length > 15) streetLanes.set(j, { side: Math.sign(side), at });
    }
  }
  const onStreet = (x: number, y: number) => [...streetLanes.values()].some(({ at }) => at.some(q => Math.hypot(q[0] - x, q[1] - y) < 1.5));
  // Such a street has one carriageway each way, on both sides of its median.
  const oneWay = new Set(streetLanes.keys());
  const middles = (j: number) => paths[j].points.slice(1).map((b, i) => lerp2(paths[j].points[i], b, 0.5));
  for (const [j, road] of paths.entries()) {
    if (road.kind !== "arterial" || road.bridge || road.width === UNIVERSITY_WIDTH || oneWay.has(j)) continue;
    if ([...streetLanes.keys()].some(k => paths[k].name === road.name && middles(j).every(q => paths[k].points.slice(1).some((b, i) => {
      const a = paths[k].points[i], u = b[0] - a[0], v = b[1] - a[1], long = Math.hypot(u, v) || 1, t = ((q[0] - a[0]) * u + (q[1] - a[1]) * v) / long;
      const off = Math.abs((q[1] - a[1]) * u - (q[0] - a[0]) * v) / long;
      return t > -5 && t < long + 5 && off > 9 && off < 20;
    })))) oneWay.add(j);
  }
  // Columbia Street West has a median along its whole length, with or without a bike lane.
  const halves = paths.filter(q => q.kind === "arterial" && q.name === "Columbia Street West" && !q.bridge);
  const facing = ([x, y]: Vec2) => halves.some(({ points }) => points.slice(1).some((b, i) => {
    const a = points[i], u = b[0] - a[0], v = b[1] - a[1], long = Math.hypot(u, v) || 1, t = ((x - a[0]) * u + (y - a[1]) * v) / long, off = Math.abs((y - a[1]) * u - (x - a[0]) * v) / long;
    return t > -5 && t < long + 5 && off > 9 && off < 20;
  }));
  for (const [j, road] of paths.entries()) if (halves.includes(road) && middles(j).every(facing)) oneWay.add(j);
  // Short pieces carry it on to the junctions, and end where the two carriageways meet.
  const tips = paths.map(({ points }) => [points[0], points[points.length - 1]].map(q => q?.join("/")));
  for (const j of oneWay) for (const tip of tips[j]) {
    const met = paths.flatMap((q, i) => i !== j && q.kind === "arterial" && tips[i].includes(tip) ? [i] : []);
    const [next] = met, length = met.length === 1 ? paths[next].points.slice(1).reduce((sum, q, i) => sum + Math.hypot(q[0] - paths[next].points[i][0], q[1] - paths[next].points[i][1]), 0) : Infinity;
    if (length < 80 && paths[next].name === paths[j].name && paths[next].width !== UNIVERSITY_WIDTH) oneWay.add(next);
  }
  /** Bike paths that a crosswalk crosses, rather than follows or ends on. */
  const lanesAcross = (run: Vec2[]) => paths.flatMap(q => q.kind !== "cycleway" || q.bridge ? [] : q.points.slice(1).flatMap((d, j) => {
    const c = q.points[j], u = d[0] - c[0], v = d[1] - c[1], len = Math.hypot(u, v);
    const side = ([x, y]: Vec2) => ((y - c[1]) * u - (x - c[0]) * v) / len;
    const half = pathHalfWidth(q);
    return len > 0.1 && [run[0], run[run.length - 1]].every(end => Math.abs(side(end)) > half / 2) && run.slice(1).some((b, i) => {
      const a = run[i], from = side(a), to = side(b);
      if (from * to > 0 || Math.abs(to - from) < 0.7 * Math.hypot(b[0] - a[0], b[1] - a[1])) return false;
      const [x, y] = lerp2(a, b, from / (from - to || 1)), t = ((x - c[0]) * u + (y - c[1]) * v) / len;
      return t >= -0.1 && t <= len + 0.1;
    }) ? [{ side, half }] : [];
  }));
  const distToSegment = (x: number, y: number, a: Vec2, b: Vec2) => {
    const u = b[0] - a[0], v = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * u + (y - a[1]) * v) / (u * u + v * v || 1)));
    return Math.hypot(x - a[0] - t * u, y - a[1] - t * v);
  };
  const walkCrossings = paths.flatMap(p => p.kind !== "crossing" || [p.points[0], p.points[p.points.length - 1]].every(q => bikeEnds.has(q.join("/"))) ? [] :
    p.points.slice(1).map((b, i): [Vec2, Vec2] => [p.points[i], b]));
  const zebras = paths.flatMap(p => p.kind !== "crossing" ? [] : p.points.slice(1).map((b, i): [Vec2, Vec2] => [p.points[i], b]));
  /** A street with the streets that carry straight on from its ends. They are one road, so none of them cuts the centre line of another. */
  const sameRoad = (pathIdx: number): Set<number> => {
    const run = new Set([pathIdx]), ends = (k: number): [Vec2, Vec2][] => { const q = paths[k].points, n = q.length; return [[q[0], q[1]], [q[n - 1], q[n - 2]]]; };
    for (const k of run) for (const [a, a1] of ends(k)) paths.forEach((q, j) => {
      if (q.kind !== "road" || run.has(j) || q.points.length < 2) return;
      for (const [b, b1] of ends(j)) {
        if (Math.hypot(a[0] - b[0], a[1] - b[1]) > 0.3) continue;
        const u = [a[0] - a1[0], a[1] - a1[1]], v = [b1[0] - b[0], b1[1] - b[1]];
        if ((u[0] * v[0] + u[1] * v[1]) / (Math.hypot(...u) * Math.hypot(...v) || 1) > 0.8) run.add(j);
      }
    });
    return run;
  };
  /** Outlines that carry a street from one width to the next, below its own lines. */
  const streetPieces = parking.filter(l => A11_ROAD_LOTS.has(l.id) || A22_MAIN.has(l.id)).map(l => l.footprint);
  const streets = paths.flatMap((p, path) => p.bridge || p.kind !== "arterial" && p.kind !== "road" ? [] : p.points.slice(1).map((b, i) => ({ a: p.points[i], b, half: pathHalfWidth(p) - 0.3, path })));
  /** On the asphalt of another street, between its square ends. */
  const onStreetPiece = (x: number, y: number, near: typeof streets) => near.some(({ a, b, half }) => {
    const u = b[0] - a[0], v = b[1] - a[1], len = Math.hypot(u, v) || 1, t = ((x - a[0]) * u + (y - a[1]) * v) / len;
    return t > 0.02 && t < len - 0.02 && Math.abs((y - a[1]) * u - (x - a[0]) * v) < half * len;
  });
  /** Where a line first meets the asphalt, and its direction there. */
  const roadMouth = (run: Vec2[]): { at: Vec2; dir: Vec2 } | undefined => {
    for (let i = 1; i < run.length; i++) {
      const [a, b] = [run[i - 1], run[i]], len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      for (let d = 0; d < len; d += 0.1) {
        const at = lerp2(a, b, d / len);
        if (onRoad(at)) return { at, dir: [(b[0] - a[0]) / len, (b[1] - a[1]) / len] };
      }
    }
    return undefined;
  };

  for (let pathIdx = 0; pathIdx < paths.length; pathIdx++) {
    let road: Set<number> | undefined;
    const p = paths[pathIdx];
    const terrain = isPavedWalk(p) ? ground.walkwaySurface : ground;
    // Skip terrain-draped ground paths underneath 3D pedestrian bridges & overpasses in Waterloo Park / NRB
    // and the 4 Laurel Creek pedestrian bridges in the University Colleges district
    if (p.bridge && (p.kind === "footway" || p.kind === "cycleway") && p.points.length >= 2) {
      const mid = p.points[Math.floor(p.points.length / 2)];
      if (p.kind === "footway" && mid[0] >= 110 && mid[0] <= 940 && mid[1] >= -835 && mid[1] <= 25) {
        continue;
      }
      // 4 Colleges Laurel Creek bridges: (-187,45), (-136,-30), (-118,-243), (-30,-519)
      // plus REV enclosed glazed footbridge over Laurel Creek: (-877.9, -74.5)
      // plus Ring Road Core elevated skybridges & CPH–University Ave W Pedestrian Overpass (path[231]: [372.4, -8.2])
      const cxBridge = (p.points[0][0] + p.points[p.points.length - 1][0]) * 0.5;
      const cyBridge = (p.points[0][1] + p.points[p.points.length - 1][1]) * 0.5;
      if (
        Math.hypot(mid[0] - -187.2, mid[1] - 45.5) < 10 ||
        Math.hypot(mid[0] - -136.3, mid[1] - -29.6) < 10 ||
        Math.hypot(mid[0] - -118.1, mid[1] - -243.2) < 10 ||
        Math.hypot(mid[0] - -29.8, mid[1] - -519.1) < 10 ||
        Math.hypot(cxBridge - -877.9, cyBridge - -74.5) < 12 ||
        Math.hypot(cxBridge - 372.4, cyBridge - -8.2) < 16 ||   // CPH–University Ave W Overpass
        Math.hypot(cxBridge - -139.2, cyBridge - 187.7) < 12 || // SLC–MC skybridge
        Math.hypot(cxBridge - 33.3, cyBridge - 205.0) < 10 ||   // C2–DC skybridge
        Math.hypot(cxBridge - -79.0, cyBridge - 127.7) < 10 ||  // MC–QNC skybridge
        Math.hypot(cxBridge - -57.5, cyBridge - -16.2) < 10 ||  // STC–NH skybridge
        Math.hypot(cxBridge - 261.7, cyBridge - -33.8) < 10 ||  // E2–DWE skybridge
        Math.hypot(cxBridge - -2.2, cyBridge - 142.6) < 8 ||    // C2–ESC skybridge
        Math.hypot(cxBridge - 221.8, cyBridge - 93.0) < 8 ||    // E2–E3 skybridge
        p.name === "E6 Bridge" || // The elevated link is built with E7. The ground walk has its own route.
        Math.hypot(cxBridge - -221.0, cyBridge - 287.9) < 8     // LHI–BMH skybridge
      ) {
        continue;
      }
    }
    const baseStyle = PATH_STYLE[p.kind] ?? PATH_STYLE.footway;
    const hw = pathHalfWidth(p);
    let pathColor = baseStyle.color;
    let surfYOff = CONCRETE_OFFSET;
    if (p.kind === "service" && p.width === STATION_DRIVE) pathColor = STATION_PAVING;
    if (p.kind === "service" && HOME_DRIVES.has(p.width ?? 0)) pathColor = PUMP_SLAB;
    // A gravel drive lies level with the grass, without kerbs
    const loose = p.kind === "service" && p.surface === "gravel";
    if (loose) pathColor = GRAVEL;
    const slabWalk = (p.kind === "sidewalk" || p.kind === "cycleway") && isCampusSurface(p.surface);
    if (slabWalk && isCampusSurface(p.surface)) pathColor = CAMPUS_PAVING[p.surface];
    if (p.kind === "footway" && p.surface) {
      if (p.surface === "gravel") {
        pathColor = GRAVEL;
        surfYOff = 0.0;
      } else if (p.surface === "dirt") {
        pathColor = 0x8e7c66; // natural woodland dirt footpath
        surfYOff = -0.012;
      } else if (p.surface === "asphalt") {
        pathColor = TRAIL_ASPHALT; // paved multi-use asphalt park trail
        surfYOff = ASPHALT_OFFSET; // through asphalt covers concrete branch caps on the shared grade
      } else if (isCampusSurface(p.surface)) {
        pathColor = CAMPUS_PAVING[p.surface];
      }
    }
    const style = baseStyle;
    const styleY = style.y + lift + (p.kind === "footway" ? surfYOff : 0);
    const surfCol = new THREE.Color(pathColor);
    // Match lateral cell width (~2.5-3.1 m) to the 3.0 m terrain grid; center-point lifting prevents grass poke-through.
    const lateralSubdivs =
      p.kind === "arterial" ? 4 : p.kind === "road" ? 3 : p.kind === "service" ? 2 : 1;

    // Deduplicate near-identical consecutive points so miters stay clean
    const pts: Vec2[] = [];
    for (const pt of p.points) {
      if (pts.length === 0 || Math.hypot(pt[0] - pts[pts.length - 1][0], pt[1] - pts[pts.length - 1][1]) >= 0.08) {
        pts.push(pt);
      }
    }
    if (pts.length < 2) continue;

    // Flat elevated 3D bridge deck for ANY road bridge (arterial, road, service) so bridges never sag into creeks!
    if (p.bridge && (p.kind === "arterial" || p.kind === "road" || p.kind === "service")) {
      const a0 = pts[0], bEnd = pts[pts.length - 1];
      // Lift deck slightly (+0.04 m) above the endpoint samples & approach chord so 3 m terrain triangles never poke through near abutments
      const yStart = Math.max(
        terrain.heightAt(a0[0], a0[1]),
        terrain.heightAt(a0[0] + (bEnd[0] - a0[0]) * 0.08, a0[1] + (bEnd[1] - a0[1]) * 0.08),
      ) + styleY + 0.03;
      const yEnd = Math.max(
        terrain.heightAt(bEnd[0], bEnd[1]),
        terrain.heightAt(a0[0] + (bEnd[0] - a0[0]) * 0.92, a0[1] + (bEnd[1] - a0[1]) * 0.92),
      ) + styleY + 0.03;
      const mitersBr = computeMiterVectors(pts, 0.42, 1.55);
      const cw = style.curbW ?? 0.20;
      const ch = style.curbH ?? 0.10;
      const deckThick = 0.48;
      let totalLen = 0;
      const cumLen: number[] = [0];
      for (let i = 0; i < pts.length - 1; i++) {
        totalLen += Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]);
        cumLen.push(totalLen);
      }
      if (totalLen < 0.2) continue;
      const yDeckAt = (s: number) => yStart + (yEnd - yStart) * (s / totalLen);
      const deckSideCol = new THREE.Color(0x9a978f);
      const deckUnderCol = new THREE.Color(0x6e6c67);
      const cr = surfCol.r, cg = surfCol.g, cb = surfCol.b;
      const kr = curbCol.r, kg = curbCol.g, kb = curbCol.b;
      const sr = deckSideCol.r, sg = deckSideCol.g, sb = deckSideCol.b;
      const ur = deckUnderCol.r, ug = deckUnderCol.g, ub = deckUnderCol.b;

      for (let i = 0; i < pts.length - 1; i++) {
        const p0 = pts[i], p1 = pts[i + 1];
        const m0 = mitersBr[i], m1 = mitersBr[i + 1];
        const y0 = yDeckAt(cumLen[i]), y1 = yDeckAt(cumLen[i + 1]);
        const l0: Vec2 = [p0[0] + m0[0] * hw, p0[1] + m0[1] * hw];
        const r0: Vec2 = [p0[0] - m0[0] * hw, p0[1] - m0[1] * hw];
        const l1: Vec2 = [p1[0] + m1[0] * hw, p1[1] + m1[1] * hw];
        const r1: Vec2 = [p1[0] - m1[0] * hw, p1[1] - m1[1] * hw];
        const lo0: Vec2 = [p0[0] + m0[0] * (hw + cw), p0[1] + m0[1] * (hw + cw)];
        const ro0: Vec2 = [p0[0] - m0[0] * (hw + cw), p0[1] - m0[1] * (hw + cw)];
        const lo1: Vec2 = [p1[0] + m1[0] * (hw + cw), p1[1] + m1[1] * (hw + cw)];
        const ro1: Vec2 = [p1[0] - m1[0] * (hw + cw), p1[1] - m1[1] * (hw + cw)];

        // 1. Flat elevated road asphalt deck (top +Y upward winding)
        surfaceAcc.pushFlatQuadXYZ(l0[0], y0, -l0[1], r0[0], y0, -r0[1], r1[0], y1, -r1[1], l1[0], y1, -l1[1], cr, cg, cb);

        // 2. Elevated concrete curbs (top + inner + outer faces) & concrete girder slab sides + soffit
        const yc0 = y0 + ch, yc1 = y1 + ch;
        const yb0 = y0 - deckThick, yb1 = y1 - deckThick;
        // Left curb top & inner face
        curbAcc.pushFlatQuadXYZ(lo0[0], yc0, -lo0[1], l0[0], yc0, -l0[1], l1[0], yc1, -l1[1], lo1[0], yc1, -lo1[1], kr, kg, kb);
        curbAcc.pushFlatQuadXYZ(l0[0], y0, -l0[1], l1[0], y1, -l1[1], l1[0], yc1, -l1[1], l0[0], yc0, -l0[1], kr, kg, kb);
        // Left outer girder vertical wall (curb top down to deck soffit)
        curbAcc.pushFlatQuadXYZ(lo1[0], yb1, -lo1[1], lo0[0], yb0, -lo0[1], lo0[0], yc0, -lo0[1], lo1[0], yc1, -lo1[1], sr, sg, sb);
        // Right curb top & inner face
        curbAcc.pushFlatQuadXYZ(r0[0], yc0, -r0[1], ro0[0], yc0, -ro0[1], ro1[0], yc1, -ro1[1], r1[0], yc1, -r1[1], kr, kg, kb);
        curbAcc.pushFlatQuadXYZ(r1[0], y1, -r1[1], r0[0], y0, -r0[1], r0[0], yc0, -r0[1], r1[0], yc1, -r1[1], kr, kg, kb);
        // Right outer girder vertical wall (curb top down to deck soffit)
        curbAcc.pushFlatQuadXYZ(ro0[0], yb0, -ro0[1], ro1[0], yb1, -ro1[1], ro1[0], yc1, -ro1[1], ro0[0], yc0, -ro0[1], sr, sg, sb);
        // Underside concrete soffit (-Y downward facing)
        curbAcc.pushFlatQuadXYZ(lo0[0], yb0, -lo0[1], lo1[0], yb1, -lo1[1], ro1[0], yb1, -ro1[1], ro0[0], yb0, -ro0[1], ur, ug, ub);
      }

      // The approach runs on over the end of the deck: no curb across the lane, and a short apron closes the step
      for (const [p, y, way] of [[a0, yStart, -1], [bEnd, yEnd, 1]] as [Vec2, number, number][]) {
        const [ux, un] = [(bEnd[0] - a0[0]) / totalLen * way, (bEnd[1] - a0[1]) / totalLen * way], spot = (s: number, w: number): Vec2 => [p[0] + ux * s - un * w, p[1] + un * s + ux * w];
        district.mouth([spot(-0.6, -hw), spot(0.6, -hw), spot(0.6, hw), spot(-0.6, hw)]);
        // Where the bank stands higher than the deck on one side, the apron follows the bank
        const low = ([e, n]: Vec2) => terrain.heightAt(e, n) + styleY - 0.006, rise = (s: number, q: Vec2) => s > 0 ? low(q) : Math.max(y + 0.003, low(q));
        for (const [s0, s1] of [[-0.6, 0], [0, 0.7]]) for (let i = 0; i < 6; i++) {
          const w0 = hw * (1 - i / 3), w1 = hw * (1 - (i + 1) / 3), [l0, r0, r1, l1] = [spot(s0, w0), spot(s0, w1), spot(s1, w1), spot(s1, w0)];
          surfaceAcc.pushFlatQuadXYZ(l0[0], rise(s0, l0), -l0[1], r0[0], rise(s0, r0), -r0[1], r1[0], rise(s1, r1), -r1[1], l1[0], rise(s1, l1), -l1[1], cr, cg, cb);
        }
      }

      // 3. Concrete bank abutments seated into both approaches (t = 0..0.11 & 0.89..1.00)
      const abSpan = Math.min(2.2, totalLen * 0.12);
      const abDirX = (bEnd[0] - a0[0]) / totalLen, abDirN = (bEnd[1] - a0[1]) / totalLen;
      const abPx = -abDirN * (hw + cw), abPn = abDirX * (hw + cw);
      for (const isStart of [true, false]) {
        const s0 = isStart ? 0 : totalLen - abSpan;
        const s1 = isStart ? abSpan : totalLen;
        const e0 = a0[0] + abDirX * s0, n0 = a0[1] + abDirN * s0;
        const e1 = a0[0] + abDirX * s1, n1 = a0[1] + abDirN * s1;
        const yt0 = yDeckAt(s0) - deckThick, yt1 = yDeckAt(s1) - deckThick;
        const yg = Math.min(terrain.heightAt(e0, n0), terrain.heightAt(e1, n1)) - 1.6;
        const al0: Vec2 = [e0 + abPx, n0 + abPn], ar0: Vec2 = [e0 - abPx, n0 - abPn];
        const al1: Vec2 = [e1 + abPx, n1 + abPn], ar1: Vec2 = [e1 - abPx, n1 - abPn];
        curbAcc.pushFlatQuadXYZ(al1[0], yg, -al1[1], al0[0], yg, -al0[1], al0[0], yt0, -al0[1], al1[0], yt1, -al1[1], ur, ug, ub);
        curbAcc.pushFlatQuadXYZ(ar0[0], yg, -ar0[1], ar1[0], yg, -ar1[1], ar1[0], yt1, -ar1[1], ar0[0], yt0, -ar0[1], ur, ug, ub);
        curbAcc.pushFlatQuadXYZ(al0[0], yg, -al0[1], ar0[0], yg, -ar0[1], ar0[0], yt0, -ar0[1], al0[0], yt0, -al0[1], ur, ug, ub);
        curbAcc.pushFlatQuadXYZ(ar1[0], yg, -ar1[1], al1[0], yg, -al1[1], al1[0], yt1, -al1[1], ar1[0], yt1, -ar1[1], ur, ug, ub);
      }
      continue;
    }

    if (p.kind === "crossing") {
      // 1. Concrete curb-ramp apron on the boulevard BETWEEN sidewalk and road curb (zero grass gap!)
      // 2. Painted white zebra crosswalk bars STRICTLY on road asphalt (never on grass or sidewalks!)
      // A crossing joining two cycleways keeps the lane width and finish
      // right up to the road, where small squares mark both of its edges.
      const lanes = [pts[0], pts[pts.length - 1]].map(q => bikeEnds.get(q.join("/")));
      const cycling = lanes.every(half => half !== undefined);
      const over = cycling ? [] : lanesAcross(pts);
      if (cycling) for (const [k, half] of lanes.entries()) {
        // The lane widens into the road, without a kerb end in its corners. Its edge along a sidewalk stays straight.
        const run = k ? [...pts].reverse() : pts, mouth = roadMouth(run);
        // A bike path that is part of a court ends there in the paving of the court
        if (!mouth || bikeCourts.has(run[0].join("/"))) continue;
        const { at: [e, n], dir: [u, v] } = mouth, side = (d: number, w: number): Vec2 => [e + u * d - v * w, n + v * d + u * w];
        const edge = (s: number): Vec2[] => {
          const by = side(-1, s * (half! + 0.5));
          const straight = pavement.inPathMask(...by, MASK_WALKWAY, 0) || FORECOURTS.some(ring => pointInRing(...by, ring)) || !onRoad(side(0.6, s * (half! + 0.5)));
          return [side(-1.9, s * half!), side(-0.5, s * (half! + (straight ? 0 : 0.25))), side(0.3, s * (half! + (straight ? 0 : 0.75)))];
        };
        district.add([...edge(1), ...edge(-1).reverse()], PATH_STYLE.cycleway.color, false);
      }
      // Paint keeps its spacing through the bends of a crossing.
      let before = 0, whole = 0;
      for (let i = 1; i < pts.length; i++) whole += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
      for (let i = 0; i < pts.length - 1; before += Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]), i++) {
        const p0 = pts[i], p1 = pts[i + 1];
        const [x1, n1] = p0, [x2, n2] = p1;
        const len = Math.hypot(x2 - x1, n2 - n1);
        if (len < 0.3) continue;
        const tx = (x2 - x1) / len, tn = (n2 - n1) / len;
        const px = -tn, pn = tx;

        // Over Ring Road the paving of the campus runs up to the curb on the inner side, and both landings are as wide as the bars.
        const middle = lerp2(p0, p1, 0.5), ringSide = !cycling && !isCampusSurface(p.surface) && [pts[0], pts[pts.length - 1]].filter(q => insideRingRoad(...toSite(...q))).length === 1;
        const paving = isCampusSurface(p.surface) ? CAMPUS_PAVING[p.surface] : ringSide && insideRingRoad(...toSite(...middle)) ? CAMPUS_PAVING.slabs : undefined;
        const apronHW = cycling ? Math.max(1, lanes[i < (pts.length - 1) / 2 ? 0 : 1]!) : ringSide ? 1.5 : 1.0;
        const cuts = [i === 0 && p.cut?.[0], i === pts.length - 2 && p.cut?.[1]], [s0, s1] = cuts.map(border => border ? borderSection([px, pn], border) : [px, pn] as Vec2);
        const l0: Vec2 = [x1 + s0[0] * apronHW, n1 + s0[1] * apronHW];
        const r0: Vec2 = [x1 - s0[0] * apronHW, n1 - s0[1] * apronHW];
        const l1: Vec2 = [x2 + s1[0] * apronHW, n2 + s1[1] * apronHW];
        const r1: Vec2 = [x2 - s1[0] * apronHW, n2 - s1[1] * apronHW];
        /** Beyond the end of the map, where a slanted crosswalk is cut off. */
        const offMap = (x: number, n: number) => cuts.some((border, end) => { const [q, r] = end ? [p1, p0] : [p0, p1]; return border && (border === "north" ? (x - q[0]) * (r[0] - q[0]) : (n - q[1]) * (r[1] - q[1])) < 0; });
        district.segment(p0, p1, [l0, r0, r1, l1],
          cycling ? PATH_STYLE.cycleway.color : paving ?? concrete, false, apronHW, !cycling && paving === undefined, false);

        if (cycling) {
          // The two rows run from the edges of one lane to those of the other, and stop at crosswalks.
          for (let d = 0.4 + Math.ceil((before - 0.4) / 0.89) * 0.89 - before; d < len && before + d < whole - 0.2; d += 0.89) for (const row of [-1, 1]) {
            const s = row * (Math.max(0.6, Math.min(1.4, lanes[0]! + (lanes[1]! - lanes[0]!) * (before + d) / whole)) - 0.05);
            const cx = x1 + tx * d + px * s, cn = n1 + tn * d + pn * s;
            if (walkCrossings.some(([a, b]) => distToSegment(cx, cn, a, b) < 1.7)) continue;
            if (pavement.inParking(cx, cn) || !pavement.inPathMask(cx, cn, MASK_ANY_ROAD, -0.2)) continue;
            const at = (a: number, b: number): Vec2 => [cx + tx * a + px * b, cn + tn * a + pn * b];
            pushMiterQuad(markingAcc, at(-0.18, -0.12), at(0.18, -0.12), at(-0.18, 0.12), at(0.18, 0.12),
              ground.parkingLift + 0.012, ground.parkingLift + 0.012, whitePaint, ground, 1);
          }
          continue;
        }
        // White zebra crosswalk bars strictly inside road asphalt. One crossing has a yellow box instead (a18Paint.ts)
        if (pts.some(q => { const [x, z] = toSite(...q); return Math.hypot(x - HATCHED[0], z - HATCHED[1]) < 0.6; })) continue;
        const barW = 0.44, step = 0.92, halfBar = 1.35, barPaint = pts.some(q => { const [x, z] = toSite(...q); return YELLOW_BARS.some(([u, v]) => Math.hypot(x - u, z - v) < 0.6); }) ? yellowPaint : whitePaint;
        for (let d = 0.45 + Math.ceil((before - 0.45) / step) * step - before; d < len && before + d < whole - 0.35; d += step) {
          const cx = x1 + tx * d, cn = n1 + tn * d;
          const ax = cx - px * halfBar, an = cn - pn * halfBar;
          const bx = cx + px * halfBar, bn = cn + pn * halfBar;
          // Lots north of Columbia join their drives, so the bars run on across both.
          const onAsphalt = (x: number, n: number, inset: number) => inA04(x, n)
            ? [[inset, 0], [-inset, 0], [0, inset], [0, -inset]].every(([a, b]) => pavement.inParking(x + a, n + b) || pavement.inPathMask(x + a, n + b, MASK_ANY_ROAD, 0))
            : !pavement.inParking(x, n) && (pavement.inPathMask(x, n, MASK_ANY_ROAD, -inset) || onDriveA15(x, n) || onDriveA14(x, n));
          const onLane = over.some(lane => Math.abs(lane.side([cx, cn])) < lane.half - 0.24);
          if (offMap(ax, an) || offMap(bx, bn)) continue;
          if (!onLane && (!onAsphalt(cx, cn, 0.45) || !onAsphalt(ax, an, 0.3) || !onAsphalt(bx, bn, 0.3))) continue;
          pushMiterQuad(
            markingAcc,
            [ax - tx * (barW * 0.5), an - tn * (barW * 0.5)],
            [ax + tx * (barW * 0.5), an + tn * (barW * 0.5)],
            [bx - tx * (barW * 0.5), bn - tn * (barW * 0.5)],
            [bx + tx * (barW * 0.5), bn + tn * (barW * 0.5)],
            ground.parkingLift + 0.012,
            ground.parkingLift + 0.012,
            barPaint,
            ground,
            1,
          );
        }
      }
      continue;
    }
    if (p.court) continue;

    const miters = computeMiterVectors(pts, 0.42, 1.55);
    const last = pts.length - 1;
    for (const [i, j] of [[0, 1], [last, last - 1]]) {
      const neighbours = ends.get(key(pts[i], p));
      if (neighbours?.length !== 2) continue;
      const other = neighbours.find(q => q !== pts[j]);
      if (!other) continue;
      // At acute forks a clamped miter narrows both approaches before
      // their meeting point. Let the district join their full-width ends.
      const [x, y] = pts[i];
      if ((other[0] - x) * (pts[j][0] - x) + (other[1] - y) * (pts[j][1] - y) > 0) continue;
      const bend = i === 0 ? [other, pts[i], pts[j]] : [pts[j], pts[i], other];
      miters[i] = computeMiterVectors(bend, 0.42, 1.55)[1];
    }
    for (const i of [0, last]) {
      const half = p.kind === "footway" ? NARROWED.find(([q]) => Math.hypot(q[0] - pts[i][0], q[1] - pts[i][1]) < 0.05)?.[1] : undefined;
      if (half && half < hw) miters[i] = [miters[i][0] * half / hw, miters[i][1] * half / hw];
    }
    // Where the map ends, the street ends along its border on both sides.
    for (const [i, j, border] of [[0, 1, p.cut?.[0]], [last, last - 1, p.cut?.[1]]] as const) if (border) {
      const m = miters[i] = borderSection(miters[i], border), [x, y] = pts[i], len = Math.hypot(x - pts[j][0], y - pts[j][1]);
      const out: Vec2 = [(x - pts[j][0]) / len, (y - pts[j][1]) / len], reach = hw + 0.4, side = (s: number, d: number): Vec2 => [x + m[0] * s + out[0] * d, y + m[1] * s + out[1] * d];
      district.continuation([side(reach, 0), side(-reach, 0), side(-reach, 2), side(reach, 2)]);
    }
    const isWalk = p.kind === "sidewalk" || p.kind === "footway" || p.kind === "cycleway";
    const lanes = p.width === undefined || isWalk || p.kind === "service" ? undefined : A11_LANES.get(p.width) ?? A12_LANES.get(p.width) ?? A22_LANES.get(p.width) ?? A23_LANES.get(p.width);
    const leftOf = (i: number) => Math.sign(-(pts[i + 1][1] - pts[i][1]) * miters[i][0] + (pts[i + 1][0] - pts[i][0]) * miters[i][1]);
    const [west, east, south, north] = lanes ? [Math.min(...pts.map(q => q[0])), Math.max(...pts.map(q => q[0])), Math.min(...pts.map(q => q[1])), Math.max(...pts.map(q => q[1]))] : [0, 0, 0, 0];
    const beside = (a: Vec2, b: Vec2) => Math.max(a[0], b[0]) > west - 20 && Math.min(a[0], b[0]) < east + 20 && Math.max(a[1], b[1]) > south - 20 && Math.min(a[1], b[1]) < north + 20;
    const others = lanes ? streets.filter(s => s.path !== pathIdx && beside(s.a, s.b)) : [], bars = lanes ? zebras.filter(([a, b]) => beside(a, b)) : [];
    /** For each lane line, the steps of each segment that show it. */
    const laneRuns = (lanes ?? []).map(([offset]) => {
      const steps = pts.slice(1).flatMap((b, i) => {
        const a = pts[i], { n, step } = laneSteps(Math.hypot(b[0] - a[0], b[1] - a[1]));
        return Array.from({ length: n }, (_, k) => {
          const t = (k + 0.5) / n, [x, y] = lerp2(a, b, t), m = lerp2(miters[i], miters[i + 1], t), cx = x + m[0] * leftOf(i) * offset, cn = y + m[1] * leftOf(i) * offset;
          const hidden = pavement.inParking(cx, cn) && !streetPieces.some(ring => pointInRing(cx, cn, ring)) || onStreetPiece(cx, cn, others) || bars.some(([c, d]) => distToSegment(cx, cn, c, d) < 1.7);
          return { i, step, shown: !hidden };
        });
      });
      // Neither a gap under 0.6 m nor a scrap of line under 3 m between two gaps is painted.
      for (const [shown, least] of [[false, 0.6], [true, 3]] as const) for (let k = 0; k < steps.length;) {
        let end = k, length = 0;
        while (end < steps.length && steps[end].shown === steps[k].shown) length += steps[end++].step;
        if (steps[k].shown === shown && k > 0 && end < steps.length && length < least) for (let q = k; q < end; q++) steps[q].shown = !shown;
        k = end;
      }
      return pts.slice(1).map((_, i) => steps.filter(s => s.i === i).map(s => s.shown));
    });

    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[i], p1 = pts[i + 1];
      const m0 = miters[i], m1 = miters[i + 1];
      const len = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]);
      if (len < 0.08) continue;

      const l0: Vec2 = [p0[0] + m0[0] * hw, p0[1] + m0[1] * hw];
      const r0: Vec2 = [p0[0] - m0[0] * hw, p0[1] - m0[1] * hw];
      const l1: Vec2 = [p1[0] + m1[0] * hw, p1[1] + m1[1] * hw];
      const r1: Vec2 = [p1[0] - m1[0] * hw, p1[1] - m1[1] * hw];
      const merged = !p.bridge;
      if (merged) {
        district.segment(p0, p1, [l0, r0, r1, l1], p.kind === "sidewalk" && !slabWalk ? concrete : pathColor, !isWalk && !loose, hw, p.kind === "sidewalk" && !slabWalk, undefined, p.through, [i === 0 ? p.cut?.[0] : undefined, i === pts.length - 2 ? p.cut?.[1] : undefined]);
      }

      const walkNearRoadOrLot = isWalk
        ? pavement.hasRoadOrLotInBox(
            Math.min(l0[0], r0[0], l1[0], r1[0]) - 2.0,
            Math.min(l0[1], r0[1], l1[1], r1[1]) - 2.0,
            Math.max(l0[0], r0[0], l1[0], r1[0]) + 2.0,
            Math.max(l0[1], r0[1], l1[1], r1[1]) + 2.0,
          )
        : false;

      const paintHeight = merged ? ground.parkingLift : styleY;
      const paintSurface = merged ? ground : terrain;
      // Mitered painted road markings (following road curves smoothly & clipped out of parking lots)
      const skipMark = (cx: number, cn: number) =>
        pavement.inParking(cx, cn) || pavement.inPathMask(cx, cn, MASK_MAIN_ROAD, -0.5, pathIdx, i);

      if (lanes) {
        for (const [k, [offset, line]] of lanes.entries()) pushLaneLine(markingAcc, p0, p1, m0, m1, leftOf(i) * offset, 0.12, paintHeight + 0.009,
          line === "dash" ? [3, 4.5] : undefined, line === "yellow" ? yellowPaint : whitePaint, paintSurface, laneRuns[k][i]);
      } else if (p.kind === "arterial" && p.width === UNIVERSITY_WIDTH) {
        // Its surveyed lines are drawn with the street details of A05.
      } else if (p.kind === "arterial" && oneWay.has(pathIdx)) {
        // Two lanes one way, and a solid line along the bike lane at the outer curb.
        const lane = streetLanes.get(pathIdx), beside = (cx: number, cn: number) => lane?.at.some(q => Math.hypot(q[0] - cx, q[1] - cn) < 4.5) ?? false;
        const left = Math.sign(-(p1[1] - p0[1]) * m0[0] + (p1[0] - p0[0]) * m0[1]), side = left * (lane?.side ?? 1), bike = hw - 1.9, edge = hw - 0.35;
        pushMiterStripe(markingAcc, p0, p1, m0, m1, side * (bike - edge) / 2, 0.12, paintHeight + 0.009, 3.0, 4.5, whitePaint, paintSurface, skipMark);
        pushMiterStripe(markingAcc, p0, p1, m0, m1, -side * edge, 0.12, paintHeight + 0.009, 0, 0, whitePaint, paintSurface, (cx, cn) => skipMark(cx, cn) || pointInRing(cx, cn, GATE_JUNCTION) || lineEnds(cx, cn));
        pushMiterStripe(markingAcc, p0, p1, m0, m1, side * bike, 0.16, paintHeight + 0.009, 0, 0, whitePaint, paintSurface, (cx, cn) => skipMark(cx, cn) || !beside(cx, cn));
        pushMiterStripe(markingAcc, p0, p1, m0, m1, side * edge, 0.12, paintHeight + 0.009, 0, 0, whitePaint, paintSurface, (cx, cn) => skipMark(cx, cn) || beside(cx, cn) || pointInRing(cx, cn, GATE_JUNCTION) || lineEnds(cx, cn));
      } else if (p.kind === "arterial") {
        pushMiterStripe(markingAcc, p0, p1, m0, m1, -0.14, 0.12, paintHeight + 0.009, 0, 0, yellowPaint, paintSurface, skipMark);
        pushMiterStripe(markingAcc, p0, p1, m0, m1, 0.14, 0.12, paintHeight + 0.009, 0, 0, yellowPaint, paintSurface, skipMark);
        pushMiterStripe(markingAcc, p0, p1, m0, m1, 3.1, 0.12, paintHeight + 0.009, 3.0, 4.5, whitePaint, paintSurface, skipMark);
        pushMiterStripe(markingAcc, p0, p1, m0, m1, -3.1, 0.12, paintHeight + 0.009, 3.0, 4.5, whitePaint, paintSurface, skipMark);
        pushMiterStripe(markingAcc, p0, p1, m0, m1, hw - 0.35, 0.12, paintHeight + 0.009, 0, 0, whitePaint, paintSurface, skipMark);
        pushMiterStripe(markingAcc, p0, p1, m0, m1, -(hw - 0.35), 0.12, paintHeight + 0.009, 0, 0, whitePaint, paintSurface, skipMark);
      } else if (p.kind === "road" && p.name === "Phillip Street" && p.width === PHILLIP_WIDTH) {
        const z0 = toSite(...p0)[1], z1 = toSite(...p1)[1];
        const east = m0[0] * SITE_EAST[0] + m0[1] * SITE_EAST[1] < 0 ? -1 : 1;
        const shift = (z: number, offset: number): [Vec2, Vec2] => {
          const t = (z - z0) / (z1 - z0), [x, y] = lerp2(p0, p1, t), m = lerp2(m0, m1, t);
          return [[x + east * offset * m[0], y + east * offset * m[1]], m];
        };
        for (const { line, white } of PHILLIP_LINES) for (let k = 1; k < line.length; k++) {
          const [za, a] = line[k - 1], [zb, b] = line[k];
          const from = Math.max(za, Math.min(z0, z1)), to = Math.min(zb, Math.max(z0, z1));
          if (to - from < 0.1) continue;
          const [q0, n0] = shift(from, a + (b - a) * (from - za) / (zb - za));
          const [q1, n1] = shift(to, a + (b - a) * (to - za) / (zb - za));
          pushMiterStripe(markingAcc, q0, q1, n0, n1, 0, 0.11,
            paintHeight + 0.008, 0, 0, white ? whitePaint : yellowPaint, paintSurface, skipMark);
        }
      } else if (p.kind === "road" && p.width !== LESTER_WIDTH && p.width !== PHILLIP_WIDE && p.width !== PHILLIP_NARROW && p.width !== SEAGRAM_WIDTH) {
        road ??= sameRoad(pathIdx);
        const skipRoad = (cx: number, cn: number) => pavement.inParking(cx, cn) || pavement.inPathMask(cx, cn, MASK_MAIN_ROAD, -0.5, pathIdx, i, road) || inRingMouth(cx, cn) || pointInRing(cx, cn, GATE_JUNCTION) || lineEnds(cx, cn);
        // Along the south campus (A13), the Engineering quad (A14), the quarter west of it (A15) and the north campus (A16) one unbroken line that stops at the crossings, and no edge lines
        const inner = (q: Vec2) => inA13(...q) || inA14(...q) || inA15(...q) || inA16(...q), quad = inner(p0) && inner(p1) || p.name === "Ring Road", gap = quad ? 0 : 3.2, onHagey = (q: Vec2) => { const [x, z] = toSite(...q); return x > -14 && x < 42 && z > -530 && z < -430; };
        if (!isGate(p)) pushMiterStripe(markingAcc, p0, p1, m0, m1, 0, 0.12, paintHeight + 0.008, gap, gap, yellowPaint, paintSurface, (cx, cn) => skipRoad(cx, cn) || (quad || onHagey(p0)) && zebras.some(([a, b]) => distToSegment(cx, cn, a, b) < 2.4));
        if (!quad) for (const off of [hw - 0.30, -(hw - 0.30)]) pushMiterStripe(markingAcc, p0, p1, m0, m1, off, 0.11, paintHeight + 0.008, 0, 0, whitePaint, paintSurface, skipRoad);
      } else if (p.kind === "cycleway" && p.width !== UNIVERSITY_LANE && !slabWalk) {
        // The Laurel Trail has one unbroken line beside Ring Road, by the lake and past the pond
        const solid = [p0, p1].every(q => !!p.name?.startsWith("Laurel") && (onLaurel(...q) || onLakeTrail(...q) || onA22Trail(...q)) || LAUREL_TRAIL.some(v => { const [x, z] = toSite(...q); return Math.hypot(x - v[0], z - v[1]) < 0.5; }));
        // The line stops at the edge of Columbia Street, not in it
        const short = (a: Vec2, b: Vec2): Vec2 => { if (solid && onA22Trail(...a)) for (let t = 0; t < 0.5; t += 0.02) { const q = lerp2(a, b, t); if (!pavement.inPathMask(q[0], q[1], MASK_MAIN_ROAD, 0.15)) return q; } return a; };
        pushMiterStripe(markingAcc, short(p0, p1), short(p1, p0), m0, m1, 0, 0.08, paintHeight + 0.008, solid ? 0 : 2.0, solid ? 0 : 2.8, solid ? yellowPaint : whitePaint, paintSurface, (cx, cn) =>
          (walkNearRoadOrLot && insideRoadOrLotBorderXY(cx, cn)) || (!!p.name && onStreet(cx, cn)) || !solid && (onBikeCourt(cx, cn) || walkCrossings.some(([a, b]) => distToSegment(cx, cn, a, b) < 1.7) || inA16(cx, cn) && LAUREL.some((v, j) => j > 0 && distToSegment(...toSite(cx, cn), LAUREL[j - 1], v) < 4.5)));
      }
      if (p.kind === "sidewalk" && !slabWalk && merged) {
        for (let d = 1.8; d < len - 0.4; d += 1.8) {
          const tm = d / len;
          const cx = p0[0] + (p1[0] - p0[0]) * tm, cn = p0[1] + (p1[1] - p0[1]) * tm;
          if (pavement.inPathMask(cx, cn, MASK_ANY_ROAD, 0.8, pathIdx, i) ||
              pavement.inPathMask(cx, cn, MASK_WALKWAY, 0.0, pathIdx, i) ||
              (walkNearRoadOrLot && insideRoadOrLotBorderXY(cx, cn))) continue;
          const dt = 0.022 / len;
          district.joint([lerp2(l0, l1, tm - dt), lerp2(r0, r1, tm - dt),
            lerp2(r0, r1, tm + dt), lerp2(l0, l1, tm + dt)]);
        }
      }
      if (merged) continue;

      // Only bridge walkways reach here (non-bridges merged into district; road bridges handled above).
      const chunkLen = walkNearRoadOrLot ? 0.35 : 2.4;
      const steps = Math.max(1, Math.ceil(len / chunkLen));
      const drawnChunk = new Uint8Array(steps);
      const maxRunChunks = terrain.isFlat ? steps : Math.max(1, Math.round(2.4 / chunkLen));

      // Coalesce consecutive unobstructed chunks up to ~2.4 m on sloped terrain (terrain triangles are 3.0 m).
      let runStart = -1;
      const flushFlatRun = (runEnd: number) => {
        if (runStart < 0) return;
        const t0 = runStart / steps, t1 = runEnd / steps;
        pushMiterQuad(
          surfaceAcc,
          lerp2(l0, l1, t0), lerp2(r0, r1, t0),
          lerp2(l0, l1, t1), lerp2(r0, r1, t1),
          styleY, styleY,
          surfCol,
          terrain,
          lateralSubdivs,
        );
        runStart = -1;
      };

      if (!walkNearRoadOrLot) {
        drawnChunk.fill(1);
        for (let k = 0; k < steps; k++) {
          if (runStart < 0) runStart = k;
          if (k + 1 - runStart >= maxRunChunks) flushFlatRun(k + 1);
        }
        flushFlatRun(steps);
      } else {
        let prevA = l0, prevB = r0;
        let prevInA = insideRoadOrLotBorderXY(prevA[0], prevA[1]);
        let prevInB = insideRoadOrLotBorderXY(prevB[0], prevB[1]);
        for (let k = 0; k < steps; k++) {
          const t1 = (k + 1) / steps;
          const a1 = lerp2(l0, l1, t1), b1 = lerp2(r0, r1, t1);
          const inA1 = insideRoadOrLotBorderXY(a1[0], a1[1]);
          const inB1 = insideRoadOrLotBorderXY(b1[0], b1[1]);
          // Only skip when ALL 4 corners have crossed inside the road/lot border (eliminates angled grass triangles!)
          const painted = p.kind === "cycleway" && !!p.name && onStreet(...lerp2(p0, p1, (k + 0.5) / steps));
          if (painted || prevInA && prevInB && inA1 && inB1) {
            flushFlatRun(k);
          } else {
            drawnChunk[k] = 1;
            if (!prevInA && !prevInB && !inA1 && !inB1) {
              if (runStart < 0) runStart = k;
              if (k + 1 - runStart >= maxRunChunks) flushFlatRun(k + 1);
            } else {
              flushFlatRun(k);
              clipApproach([prevA, prevB, b1, a1], [prevInA, prevInB, inB1, inA1], styleY, surfCol, terrain);
            }
          }
          prevA = a1; prevB = b1; prevInA = inA1; prevInB = inB1;
        }
        flushFlatRun(steps);
      }

      // Sidewalk/footway/cycleway edge skirts — stop cleanly at the outer face of road/lot borders (zero overlap!)
      if ((style.skirt || (p.kind === "cycleway" && !terrain.isFlat)) && len >= 0.4) {
        const sw = 0.08;
        const lOut0: Vec2 = [p0[0] + m0[0] * (hw + sw), p0[1] + m0[1] * (hw + sw)];
        const lOut1: Vec2 = [p1[0] + m1[0] * (hw + sw), p1[1] + m1[1] * (hw + sw)];
        const rOut0: Vec2 = [p0[0] - m0[0] * (hw + sw), p0[1] - m0[1] * (hw + sw)];
        const rOut1: Vec2 = [p1[0] - m1[0] * (hw + sw), p1[1] - m1[1] * (hw + sw)];

        const skipSkirt = (tm: number, cx: number, cn: number): boolean => {
          const ci = Math.min(steps - 1, Math.floor(tm * steps));
          if (!drawnChunk[ci]) return true; // never stick out beyond drawn concrete!
          if (walkNearRoadOrLot && insideRoadOrLotBorderXY(cx, cn)) return true;
          // The rounded end of a 2.1 m door approach can just reach the far
          // edge of a 2 m sidewalk. Only open that skirt for a crossing path.
          const margin = p.kind === "sidewalk" ? -sw / 2 : 0.02;
          return pavement.inPathMask(cx, cn, MASK_WALKWAY, margin, pathIdx, i);
        };

        const edgeCol = p.kind === "cycleway" || (p.kind === "footway" && p.surface) ? surfCol : sidewalkEdgeCol;
        pushClippedMiterBar(curbAcc, lOut0, l0, lOut1, l1, len, skirtBotOff, styleY, edgeCol, terrain, skipSkirt);
        pushClippedMiterBar(curbAcc, r0, rOut0, r1, rOut1, len, skirtBotOff, styleY, edgeCol, terrain, skipSkirt);
      }
    }
  }

  // The linear runs are independent of landmark generation. Only the final
  // polygon union needs the buildings' entrance pads.
  const elevated = (ground.e5Stair?.slabs ?? []).map(s => [e5Point(s.start, s.left), e5Point(s.start, s.right),
    e5Point(s.end, s.right), e5Point(s.end, s.left)]);
  return {
    plan: () => planPaving(pavement, ground, district, elevated),
    finish: (plan: PavingPlan) => finishPaths(pavement, ground, plan, elevated, surfaceAcc, curbAcc, markingAcc),
  };
}

function planPaving(pavement: PavementIndex, ground: Terrain, district: DistrictPaving, elevated: Vec2[][]) {
  const concrete = PATH_STYLE.footway.color;
  // A pad at the foot of a stair on the quad has the slabs of the walk it meets
  for (const pad of pavement.concretePads) district.add(pad, inA14(...pad[0]) && insideRingRoad(...toSite(...pad[0])) ? CAMPUS_PAVING.slabs : concrete, false);
  for (const { ring, lawns = [], color = concrete, road = false, street } of COURTS) district.court([ring, ...lawns].map(r => r.map(p => site(...p))), street ? PATH_STYLE.road.color : road ? PATH_STYLE.service.color : color, road);
  for (const { ring, lawns = [], color = concrete, road = false, street } of [...SOUTH_COURTS, ...A17_COURTS, ...A18_COURTS, ...A19_COURTS, ...A20_COURTS, ...A21_COURTS, ...A22_COURTS, ...A23_COURTS, ...NORTH_COURTS, ...WEST_COURTS.map(c => ({ ...c, street: false }))]) district.court([ring, ...lawns].map(r => r.map(p => site(...p))), street ? PATH_STYLE.road.color : road ? PATH_STYLE.service.color : color, road);
  for (const bed of [...SOUTH_BEDS, ...SOUTH_LAWNS, ...A17_BEDS, ...A18_BEDS, ...A22_BEDS, ...A23_SOIL]) district.bed(bed.map(p => site(...p)));
  for (const ring of [...FLUSH, ...A13_FLUSH, LANE_EDGE]) district.flush(ring);
  for (const ring of A13_WALLS) district.wall(ring.map(p => site(...p)));
  for (const ring of A16_WALLS) district.indoors(ring.map(p => site(...p)));
  for (const ring of A17_WALLS) district.indoors(ring.map(p => site(...p)));
  for (const ring of A18_WALLS) district.indoors(ring.map(p => site(...p)));
  for (const ring of A19_WALLS) district.indoors(ring.map(p => site(...p)));
  for (const ring of A20_WALLS) district.indoors(ring.map(p => site(...p)));
  for (const ring of A22_WALLS) district.indoors(ring.map(p => site(...p)));
  for (const ring of A23_WALLS) district.indoors(ring.map(p => site(...p)));
  for (const ring of A21_WALLS) district.indoors(ring.map(p => site(...p)));
  district.add(CMH_PLAZA, concrete, false);
  district.add(CMH_SIDE, concrete, false);
  // Paving between the receiving drive and Millar's garden terrace.
  district.add(LANDING, concrete, false);
  district.add(REZ_ONE_PLAZA, concrete, false);
  for (const court of FORECOURTS) district.add(court, concrete, false);
  district.add(TRAIL_MOUTH, TRAIL_ASPHALT, false);
  district.walk(TRAIL_END, concrete);
  district.add(LANE_KERB, PATH_STYLE.arterial.color, true);
  district.add(LANE_MOUTH, PATH_STYLE.cycleway.color, false);
  district.add(PHILLIP_TAPER, PATH_STYLE.road.color, true);
  district.add(ALBERT_CORNER, PATH_STYLE.arterial.color, true);
  district.add(GATE_JUNCTION, PATH_STYLE.arterial.color, true);
  district.continuation(ALBERT_NORTH);
  for (const end of A11_CONTINUATIONS) district.continuation(end);
  district.add(A11_GRAVEL, GRAVEL, false);
  // The shared drive and parallel asphalt trail form a single paved
  // frontage. Fill the narrow median between their surveyed centrelines.
  district.add([[288.17, 205.88], [330.25, 229.37], [344.72, 235.76],
    [346.02, 232.99], [322.19, 220.09], [290.04, 202.52]], TRAIL_ASPHALT, false);
  return district.plan({
    roadPriority: [PATH_STYLE.arterial.color, PATH_STYLE.road.color, PUMP_SLAB, STATION_PAVING, PATH_STYLE.service.color],
    asphalt: TRAIL_ASPHALT, cycle: PATH_STYLE.cycleway.color, boardwalk: wcriDeck,
    elevated: elevated.concat(ground.island?.ramps.map(r => r.outline) ?? [],
      ground.a05Steps?.flights.flatMap(f => f.steps.map(step => step.ring)) ?? [], QUAD_BANDS, [GALLERY_RING], ground.millar?.slabs.map(s => s.ring) ?? []),
    aprons: [...SERVICE_APRONS, ...A02_COURTS], service: PATH_STYLE.service.color, concrete, joint: JOINT_COLOR,
  });
}

function finishPaths(pavement: PavementIndex, ground: Terrain, { layers, footprint }: PavingPlan, elevated: Vec2[][],
  surfaceAcc: MeshAccumulator, curbAcc: MeshAccumulator, markingAcc: MeshAccumulator) {
  const slabs = ground.e5Stair?.slabs ?? [];
  const skirtBotOff = ground.isFlat ? 0 : -0.35;
  // Unit paving goes last, so that each kind is one run of triangles with its own joints.
  const units = new Map<CampusSurface, [Vec2, Vec2, Vec2][]>(), lips: Vec2[][] = [];
  // Drawn without the depth bias of paving, which would show through it
  const millarSides = new MeshAccumulator(ground.isFlat ? 65536 : 2_000_000, false);
  for (const { rings, color, rise, layer } of layers) {
    const vectors = rings.map(r => r.map(([e, n]) => new THREE.Vector2(e, n)));
    const points = rings.flat();
    // Distinguish the drive from the slightly lighter parking bays.
    const col = new THREE.Color(color === PATH_STYLE.service.color ? TRAIL_ASPHALT : color);
    const unitEdge = layer === "border" && (CAMPUS_COLORS.has(color) || color === SOIL);
    const top = ground.parkingLift + rise;
    const acc = layer === "joint" ? markingAcc : layer !== "border" ? surfaceAcc : unitEdge ? millarSides : curbAcc;
    const unit = layer === "surface" ? CAMPUS_KINDS.find(kind => CAMPUS_PAVING[kind] === color) : undefined;
    for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(vectors[0], vectors.slice(1))) {
      if (unit) {
        const tris = units.get(unit);
        if (tris) tris.push([points[a], points[b], points[c]]); else units.set(unit, [[points[a], points[b], points[c]]]);
      }
      else pushConformalSmoothTri(acc, points[a], points[b], points[c], top, col, ground);
    }
    if (layer === "border") {
      for (const ring of rings) {
        if (unitEdge) lips.push(ring);
        for (let i = 0; i < ring.length; i++) {
          // The lawn rises to campus paving, so its sides only close the joint
          pushPavementWall(acc, ring[(i + 1) % ring.length], ring[i], unitEdge ? top - 0.12 : skirtBotOff, top, col, ground);
        }
      }
    }
  }
  pavement.districtRiseAt = DistrictPaving.riseAt(footprint);
  const turf = ground.isFlat ? [] : pushTurfEdges(millarSides, lips, pavement.districtRiseAt, ground);
  pavement.turfRiseAt = turfRise(turf, ground.parkingLift);

  // The approach, tactile edges and cheeks share both end sections.
  const island = ground.island;
  if (island) {
    const yellow = new THREE.Color(0xe6b41c), panel = new THREE.Color(0xc8c5bc);
    const side = new THREE.Color(0x929490);
    for (const { at, base } of island.ramps) {
      const vertex = (t: number, s: number, inset: number, bottom = false): [number, number, number] => {
        const [x, n] = at(t, s, inset);
        return [x, bottom ? ground.heightAt(x, n) - 0.5 : t ? island.deck : base, -n];
      };
      surfaceAcc.pushFlatQuad(vertex(0, 1, 0.22), vertex(0, -1, 0.22),
        vertex(1, -1, 0.22), vertex(1, 1, 0.22), panel);
      for (const sign of [1, -1]) {
        const a = sign > 0 ? 0 : 1, b = 1 - a;
        surfaceAcc.pushFlatQuad(vertex(a, sign, 0), vertex(a, sign, 0.22),
          vertex(b, sign, 0.22), vertex(b, sign, 0), yellow);
        curbAcc.pushFlatQuad(vertex(a, sign, 0, true), vertex(a, sign, 0),
          vertex(b, sign, 0), vertex(b, sign, 0, true), side);
      }
      curbAcc.pushFlatQuad(vertex(0, 1, 0, true), vertex(0, -1, 0, true),
        vertex(0, -1, 0), vertex(0, 1, 0), side);
    }
  }

  // E5 has two flights and a long sloping return. Put the tops in the
  // pavement batch so coverage checks measure the same steps the player uses.
  const trim = new THREE.Color(0xbcb9ae);
  const slab = new THREE.Color(0xd2cfc6);
  for (const [i, s] of slabs.entries()) {
    const [a, b, c, d] = elevated[i];
    const topStrip = (u: number, w: number, v: number, z: number, color: THREE.Color) => {
      const [p, q, r, t] = [e5Point(u, v), e5Point(u, z), e5Point(w, z), e5Point(w, v)];
      const h = (k: number) => s.y0 + (s.y1 - s.y0) * (k - s.left) / (s.right - s.left);
      surfaceAcc.pushFlatQuadXYZ(p[0], h(v), -p[1], q[0], h(z), -q[1],
        r[0], h(z), -r[1], t[0], h(v), -t[1], color.r, color.g, color.b);
    };
    // Split the actual treads and the sloping return into adjoining strips.
    // Leave the turn onto the landing open.
    const edge = 0.095;
    if (s.y0 !== s.y1) {
      topStrip(s.start, s.start + edge, s.left, s.right, trim);
      topStrip(s.start + edge, s.end - edge, s.left, s.right, slab);
      topStrip(s.end - edge, s.end, s.left, s.right, trim);
    } else {
      const right = s.start < 11.6 ? s.right - edge : s.right;
      topStrip(s.start, s.end, s.left, s.left + edge, trim);
      topStrip(s.start, s.end, s.left + edge, right, slab);
      if (right < s.right) topStrip(s.start, s.end, right, s.right, trim);
    }
    const side = (p: Vec2, q: Vec2, y: number, h: number) => {
      curbAcc.pushFlatQuadXYZ(p[0], y, -p[1], p[0], ground.heightAt(...p) - 0.6, -p[1],
        q[0], ground.heightAt(...q) - 0.6, -q[1], q[0], h, -q[1], 0.37, 0.35, 0.32);
    };
    side(a, b, s.y0, s.y1);
    side(b, c, s.y1, s.y1);
    side(c, d, s.y1, s.y0);
    side(d, a, s.y0, s.y0);
  }
  // Rez-One, WCRI and the office gallery use level treads throughout.
  const block = (ring: Vec2[], y: number, tint: THREE.Color = slab, walls: typeof curbAcc | null = curbAcc) => {
    const [a, b, c, d] = ring;
    surfaceAcc.pushFlatQuadXYZ(a[0], y, -a[1], b[0], y, -b[1], c[0], y, -c[1], d[0], y, -d[1], tint.r, tint.g, tint.b);
    if (walls) for (const [i, p] of ring.entries()) {
      const q = ring[(i + 1) % ring.length];
      walls.pushFlatQuadXYZ(p[0], y, -p[1], p[0], Math.min(y, ground.heightAt(...p)) - 0.6, -p[1],
        q[0], Math.min(y, ground.heightAt(...q)) - 0.6, -q[1], q[0], y, -q[1], 0.56, 0.54, 0.49);
    }
  };
  if (ground.a05Steps && !ground.isFlat) block(GALLERY_RING, CLAYFIELD_DECK);
  // Millar's steps, ramps and garden terrace. Ramps slope, and the garden steps curve.
  const biased = surfaceAcc.count;
  // Paved ramps carry the joints of the walks around them, so they are drawn with the unit paving below
  const slopes: { ring: Vec2[]; ys: number[] }[] = [];
  // Outdoor steps and decks stand clear of the ground, so they are drawn without the depth bias too
  for (const flight of ground.a05Steps?.flights ?? []) {
    if (flight.timber) continue;
    const tint = flight.asphalt ? new THREE.Color(PATH_STYLE.service.color) : flight.paved ? new THREE.Color(CAMPUS_PAVING.slabs) : slab;
    if (!flight.ramp) { for (const { ring, y } of flight.steps) block(ring, y, tint, flight.roof ? null : millarSides); continue; }
    // A ramp is one level landing and one sloping slab with solid sides
    block(flight.steps[0].ring, flight.top, tint, millarSides);
    const { origin: [e, n], dir: [u, v], half, length, top, foot } = flight;
    const at = (s: number, w: number): Vec2 => [e + s * u - w * v, n + s * v + w * u];
    const ring = [at(0, -half), at(length, -half), at(length, half), at(0, half)], ys = [top, foot + 0.01, foot + 0.01, top];
    const [a, b, c, d] = ring;
    if (flight.paved && units.has("slabs")) slopes.push({ ring: flight.steps[0].ring, ys: [top, top, top, top].map(y => y + 0.004) }, { ring, ys: ys.map(y => y + 0.004) });
    else surfaceAcc.pushFlatQuadXYZ(a[0], ys[0], -a[1], b[0], ys[1], -b[1], c[0], ys[2], -c[1], d[0], ys[3], -d[1], tint.r, tint.g, tint.b);
    for (const [i, p] of ring.entries()) {
      const j = (i + 1) % 4, q = ring[j];
      millarSides.pushFlatQuadXYZ(p[0], ys[i], -p[1], p[0], Math.min(ys[i], ground.heightAt(...p)) - 0.6, -p[1],
        q[0], Math.min(ys[j], ground.heightAt(...q)) - 0.6, -q[1], q[0], ys[j], -q[1], 0.56, 0.54, 0.49);
    }
  }
  const finishes = { slab, edge: new THREE.Color(0xc3beb2), lawn: new THREE.Color(0x7fa35a), soil: new THREE.Color(0x55493b) };
  for (const { ring, level, finish } of ground.millar?.slabs ?? []) {
    const col = finishes[finish], at = ring.map(([e, n]) => level(e, n));
    for (const [i, j, k] of THREE.ShapeUtils.triangulateShape(ring.map(([e, n]) => new THREE.Vector2(e, n)), [])) {
      surfaceAcc.pushFlatTriXYZ(ring[i][0], at[i], -ring[i][1], ring[j][0], at[j], -ring[j][1], ring[k][0], at[k], -ring[k][1], col.r, col.g, col.b);
    }
    // Sides only where the neighbouring level is lower. They are drawn without
    // the curb batch's depth bias, which would show hidden faces edge-on.
    const middle = ring.reduce(([e, n], [x, y]) => [e + x / ring.length, n + y / ring.length], [0, 0]);
    for (const [i, p] of ring.entries()) {
      const j = (i + 1) % ring.length, q = ring[j], run = Math.hypot(q[0] - p[0], q[1] - p[1]);
      const out = [(q[1] - p[1]) / run * 0.02, (p[0] - q[0]) / run * 0.02], mid = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
      const way = pointInRing(mid[0] + out[0], mid[1] + out[1], ring) || (ring.length < 5 && (mid[0] - middle[0]) * out[0] + (mid[1] - middle[1]) * out[1] < 0) ? -1 : 1;
      const covered = [0.03, 0.25, 0.5, 0.75, 0.97].every(t => {
        const e = p[0] + (q[0] - p[0]) * t + out[0] * way, n = p[1] + (q[1] - p[1]) * t + out[1] * way;
        return (ground.millar?.height(e, n) ?? -Infinity) >= at[i] + (at[j] - at[i]) * t - 0.004;
      });
      if (covered) continue;
      // Darker nosing, so each tread reads from above.
      if (finish === "slab" && at[i] === at[j] && run > 0.5) {
        const [e, n] = [-out[0] * way * 2.4, -out[1] * way * 2.4], y = at[i] + 0.004;
        const quad = [p, q, [q[0] + e, q[1] + n], [p[0] + e, p[1] + n]].map(c => [c[0], y, -c[1]] as const);
        const [a, b, c, d] = (q[0] - p[0]) * n - (q[1] - p[1]) * e > 0 ? quad : quad.reverse();
        millarSides.pushFlatQuadXYZ(...a, ...b, ...c, ...d, 0.4, 0.385, 0.35);
      }
      millarSides.pushFlatQuadXYZ(p[0], at[i], -p[1], p[0], Math.min(at[i], ground.heightAt(...p)) - 0.6, -p[1],
        q[0], Math.min(at[j], ground.heightAt(...q)) - 0.6, -q[1], q[0], at[j], -q[1], 0.6, 0.58, 0.53);
    }
  }

  const unitRuns: { kind: CampusSurface; start: number }[] = [];
  for (const [kind, tris] of units) {
    unitRuns.push({ kind, start: surfaceAcc.count });
    const col = new THREE.Color(CAMPUS_PAVING[kind]);
    for (const tri of tris) pushConformalSmoothTri(surfaceAcc, ...tri, ground.parkingLift, col, ground);
    if (kind === "slabs") for (const { ring: [a, b, c, d], ys } of slopes) surfaceAcc.pushFlatQuadXYZ(a[0], ys[0], -a[1], b[0], ys[1], -b[1], c[0], ys[2], -c[1], d[0], ys[3], -d[1], col.r, col.g, col.b);
  }

  for (const { quads, color, lift = 0.012 } of [...a13Paint(), ...a14Paint(), ...a15Paint(), ...a16Paint(), ...a17Paint(), ...a18Paint(), ...a19Paint(), ...a20Paint(), ...a21Paint(), ...a22Paint(), ...a23Paint()]) {
    const tint = new THREE.Color(color);
    for (const [a, b, c, d] of quads.map(faceUp)) {
      pushConformalSmoothTri(markingAcc, a, b, c, ground.parkingLift + lift, tint, ground);
      pushConformalSmoothTri(markingAcc, a, c, d, ground.parkingLift + lift, tint, ground);
    }
  }

  // Warning panels where the crossing from the lot reaches Millar's curb.
  if (ground.millar) for (const [v0, v1] of [[0.4, 1.78], [1.84, 3.2]]) {
    const at = ([[-7.45, v0], [-6.8, v0], [-6.8, v1], [-7.45, v1]] as Vec2[]).map(([u, v]) => front(u, v));
    const [p, q, r, s] = at.map(c => [c[0], ground.surfaceHeightAt(...c) + 0.015, -c[1]] as const);
    markingAcc.pushFlatQuadXYZ(...p, ...q, ...r, ...s, 0.82, 0.6, 0.06);
  }

  const upright = curbAcc.joinUpright();
  return {
    surface: surfaceAcc.pathBuffers(), curb: curbAcc.pathBuffers(), upright,
    sides: millarSides.pathBuffers(), markings: markingAcc.pathBuffers(), biased, unitRuns, footprint, turf: { edges: turf, lift: ground.parkingLift },
  };
}

export type PathGeometry = ReturnType<typeof finishPaths>;

function pathGroup({ surface, curb, upright, sides, markings, biased, unitRuns }: PathGeometry): THREE.Group {
  const group = new THREE.Group();
  group.name = "campus-roads-and-sidewalks";
  const add = (buffers: PathGeometry["surface"], name: string, roughness: number, polyOffset: number) => {
    const count = buffers.position.length / 3;
    if (!count) return;
    const geo = new THREE.BufferGeometry();
    for (const [key, array] of Object.entries(buffers)) geo.setAttribute(key, new THREE.BufferAttribute(array, 3));
    // Campus-wide batches need only a conservative sphere. Avoid a second pass over millions of vertices.
    geo.boundingSphere = new THREE.Box3().setFromArray(buffers.position).getBoundingSphere(new THREE.Sphere());
    const mat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness,
      polygonOffset: true,
      polygonOffsetFactor: polyOffset,
      polygonOffsetUnits: polyOffset,
    });
    const mesh = new THREE.Mesh<THREE.BufferGeometry, THREE.Material | THREE.Material[]>(geo, mat);
    if (buffers === surface && count > biased) {
      // Millar's treads need no depth bias. With it they would show over shoes and rail posts.
      const plain = mat.clone();
      plain.polygonOffset = false;
      const plainEnd = unitRuns[0]?.start ?? count, finishes = [mat, plain];
      geo.addGroup(0, biased, 0);
      if (plainEnd > biased) geo.addGroup(biased, plainEnd - biased, 1);
      for (const [i, { kind, start }] of unitRuns.entries()) {
        geo.addGroup(start, (unitRuns[i + 1]?.start ?? count) - start, finishes.length);
        finishes.push(campusPavingMaterial(kind, mat));
      }
      mesh.material = finishes;
    }
    if (buffers === curb && count > upright) {
      // Seen edge-on, an upright side with a depth bias shows through everything in front of it as a dark slit
      const plain = mat.clone();
      plain.polygonOffset = false;
      if (upright) geo.addGroup(0, upright, 0);
      geo.addGroup(upright, count - upright, 1);
      mesh.material = [mat, plain];
    }
    mesh.name = name;
    mesh.receiveShadow = true;
    group.add(mesh);
  };

  add(surface, "paths-surfaces", 0.96, -4);
  add(curb, "paths-curbs", 0.9, -5);
  add(sides, "paths-millar-sides", 0.9, -1);
  add(markings, "paths-markings", 0.85, -7);
  return group;
}

/** Generic campus parking lots draped smoothly on graded terrain (no retaining-wall cliffs!). */
function buildParkingLots(
  lots: ParkingLot[],
  terrain: Terrain,
  skipIds: Set<string>,
): THREE.Mesh | null {
  const acc = new MeshAccumulator();
  const asphalt = new THREE.Color(0x63666b);
  const yOffset = terrain.parkingLift;
  for (const lot of lots) {
    if (skipIds.has(lot.id)) continue;
    const lotTerrain = terrain.parkingSurface(lot.id);
    const holes = lot.holes ?? [];
    const contour = lot.footprint.map(([x, y]) => new THREE.Vector2(x, y));
    const holeVecs = holes.map((h) => h.map(([x, y]) => new THREE.Vector2(x, y)));
    const faces = THREE.ShapeUtils.triangulateShape(contour, holeVecs);
    const pts: Vec2[] = [...lot.footprint];
    for (const h of holes) pts.push(...h);
    for (const [ia, ib, ic] of faces) {
      pushConformalSmoothTri(acc, pts[ia], pts[ib], pts[ic], yOffset, asphalt, lotTerrain);
    }
  }
  const geo = acc.toGeometry();
  if (!geo) return null;
  const mesh = new THREE.Mesh(
    geo,
    new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.96,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
    }),
  );
  mesh.name = "campus-parking-lots";
  mesh.receiveShadow = true;
  return mesh;
}

export function gradeCampus(world: WorldData, parking: ParkingLot[], pavement: PavementIndex, terrain: Terrain) {
  // Smoothly grade terrain across road & rail corridors, parking lots, and water basins/creeks.
  const lotHeights = terrain.gradePavementTerrain(parking, world.paths, pavement, campusTracks(world, terrain));
  terrain.gradeBuildingTerrain(world.buildings, pavement);
  terrain.softenPavementTransitions(pavement, world.paths);
  const waterInfo = terrain.gradeWaterTerrain(world.water ?? [], world.waterways ?? [], pavement);
  preparePavement(world, parking, pavement, terrain);
  return { lotHeights, waterInfo };
}

async function gradeCampusAsync(
  world: WorldData,
  parking: ParkingLot[],
  pavement: PavementIndex,
  terrain: Terrain,
  step: (fraction: number, label: string, expectedMs: number) => Promise<void>,
) {
  await step(0.14, "Shaping the terrain…", 1500);
  const lotHeights = terrain.gradePavementTerrain(parking, world.paths, pavement, campusTracks(world, terrain));

  await step(0.17, "Shaping the terrain…", 450);
  terrain.gradeBuildingTerrain(world.buildings, pavement);
  terrain.softenPavementTransitions(pavement, world.paths);

  await step(0.21, "Shaping the terrain…", 550);
  const waterInfo = terrain.gradeWaterTerrain(world.water ?? [], world.waterways ?? [], pavement);
  buildWalkwayGrade(world, pavement, terrain);

  await step(0.26, "Shaping the terrain…", 2000);
  await applySiteGradeAsync(world, parking, terrain, (frac) =>
    step(0.26 + frac * 0.21, "Shaping the terrain…", 400),
  );
  return { lotHeights, waterInfo };
}

export type PavingData = Pick<PathGeometry, "footprint" | "turf">;

function bindPaving(pavement: PavementIndex, data: PavingData): void {
  pavement.districtRiseAt = DistrictPaving.riseAt(data.footprint);
  pavement.turfRiseAt = turfRise(data.turf.edges, data.turf.lift);
}

function buildPaths(paths: Path[], parking: ParkingLot[], pavement: PavementIndex, ground: Terrain,
  capture?: (paving: PavingData) => void) {
  const roads = beginPaths(paths, parking, pavement, ground);
  return drawPaths(roads, roads.plan(), capture);
}

/** A function of its own, so that nothing but the meshes holds the paths once they are built. They are gigabytes. */
function drawPaths(roads: ReturnType<typeof beginPaths>, plan: PavingPlan, capture?: (paving: PavingData) => void) {
  const data = roads.finish(plan);
  capture?.({ footprint: data.footprint, turf: data.turf });
  return pathGroup(data);
}

export interface BuildSceneHooks {
  capture?: (paving: PavingData) => void;
  cachedGrade?: CampusGrade;
  onGradeComputed?: (grade: CampusGrade) => void;
  loadCachedPaving?: (padsJson: string) => PavingPlan | undefined;
  onPavingComputed?: (padsJson: string, plan: PavingPlan) => void;
}

export function buildScene(
  scene: THREE.Scene,
  world: WorldData,
  terrain: Terrain = Terrain.flat(),
  maxAnisotropy = 8,
  captureOrHooks?: ((paving: PavingData) => void) | BuildSceneHooks,
): Obstacle[] {
  const hooks: BuildSceneHooks = typeof captureOrHooks === "function"
    ? { capture: captureOrHooks }
    : (captureOrHooks ?? {});
  daylight(scene);

  const parking = connectParkingLotsToRoads(
    adjustParkingLotsForSidewalks(world.parking ?? [], world.paths),
    world.paths,
  );
  const pavement = new PavementIndex(world.paths, parking);
  let lotHeights: Map<string, number>;
  let waterInfo: ReturnType<Terrain["gradeWaterTerrain"]>;
  if (hooks.cachedGrade && !terrain.isFlat) {
    terrain.restoreGrade(hooks.cachedGrade.terrain, pavement);
    finishSiteGrade(world, terrain);
    lotHeights = hooks.cachedGrade.lotHeights;
    waterInfo = terrain.restoreWater(hooks.cachedGrade.lakeHeights, hooks.cachedGrade.preCarveHeights);
  } else {
    const graded = gradeCampus(world, parking, pavement, terrain);
    lotHeights = graded.lotHeights;
    waterInfo = graded.waterInfo;
    if (hooks.onGradeComputed && !terrain.isFlat) {
      hooks.onGradeComputed({
        terrain: terrain.snapshotGrade(),
        lotHeights,
        lakeHeights: waterInfo.lakeHeights,
        preCarveHeights: waterInfo.preCarveHeights,
      });
    }
  }
  scene.add(terrain.buildGroundGroup());
  scene.add(buildWater(world, pavement, terrain, waterInfo, maxAnisotropy));

  const landmarks = buildLandmarks(world, parking, pavement, terrain, lotHeights, maxAnisotropy);
  scene.add(landmarks.group);
  scene.add(buildBuildings(world.buildings, terrain, world.entrances, maxAnisotropy, landmarks.handledIds, landmarks.handledPartKeys));

  const padsJson = JSON.stringify(pavement.concretePads);
  const roads = beginPaths(world.paths, parking, pavement, terrain);
  const cachedPlan = hooks.loadCachedPaving?.(padsJson);
  const plan = cachedPlan ?? roads.plan();
  scene.userData.paving = plan.layers; // Read by the checks of each area
  if (!cachedPlan) hooks.onPavingComputed?.(padsJson, plan);
  scene.add(drawPaths(roads, plan, hooks.capture));
  scene.add(buildRailways(terrain.railways, pavement, terrain, maxAnisotropy));
  if (parking.length) {
    const parkingMesh = buildParkingLots(parking, terrain, landmarks.handledParkingIds);
    if (parkingMesh) scene.add(parkingMesh);
  }
  cutAtMapEdge(scene, world.buildings, terrain);
  return landmarks.obstacles;
}

interface StartupOptions {
  revision: string;
  terrainRevision?: string;
  pavingRevision?: string;
  loadExternalGrade?: () => Promise<CampusGrade | undefined>;
  devPavingUrl?: string;
  createWorker: () => Worker;
}

function startRoadWorker(createWorker: () => Worker) {
  let worker: Worker | undefined;
  let padCount = -1;
  let fail: (reason: unknown) => void;
  let geometry: Promise<PathGeometry | undefined> | undefined = new Promise<PathGeometry>((resolve, reject) => {
    fail = reject;
    worker = createWorker();
    worker.onerror = event => reject(new Error(event.message));
    worker.onmessageerror = () => reject(new Error("Invalid road worker response"));
    worker.onmessage = event => resolve(event.data);
  }).catch(error => {
    worker?.terminate();
    worker = undefined;
    console.warn("Building paths on the main thread instead:", error);
    return undefined;
  });
  function send(data: RoadInput | Vec2[][]) {
    try { worker?.postMessage(data); }
    catch (error) { fail(error); }
  }
  return {
    begin: (input: RoadInput) => send(input),
    sendPads(pads: Vec2[][]) {
      padCount = pads.length;
      send(pads);
    },
    async finish(pavement: PavementIndex) {
      // If a future district contributes pads later, rebuild with the complete list.
      if (padCount !== pavement.concretePads.length) {
        worker?.terminate();
        return;
      }
      const timeout = setTimeout(() => fail(new Error("Road worker timed out")), 90_000);
      const data = await geometry;
      clearTimeout(timeout);
      // The paths are gigabytes, so only their meshes may hold them from here on, and the worker is done.
      geometry = undefined;
      worker?.terminate();
      if (!data) return;
      bindPaving(pavement, data);
      return pathGroup(data);
    },
    stop: () => worker?.terminate(),
  };
}

/**
 * Staged async version of `buildScene` that yields between build phases and reports
 * `(fraction in [0, 1], label, expectedMs)` so the loading bar advances gradually.
 */
export async function buildSceneAsync(
  scene: THREE.Scene,
  world: WorldData,
  terrain: Terrain = Terrain.flat(),
  maxAnisotropy = 8,
  onProgress?: (fraction: number, label: string, expectedMs?: number) => void,
  options?: StartupOptions,
): Promise<Obstacle[]> {
  daylight(scene);

  const step = async (fraction: number, label: string, expectedMs: number) => {
    onProgress?.(fraction, label, expectedMs);
    await yieldFrame();
  };

  const terrainRev = !terrain.isFlat ? (options?.terrainRevision || options?.revision) : undefined;
  const pavingRev = !terrain.isFlat ? (options?.pavingRevision || options?.revision) : undefined;
  // When local dev-test disk caches exist, prefer them directly over IndexedDB to avoid 500 ms IDB stalls.
  const externalGradePromise = terrainRev && options?.loadExternalGrade
    ? options.loadExternalGrade().catch(() => undefined)
    : undefined;
  const idbGradePromise = !externalGradePromise && terrainRev ? loadGrade(terrainRev) : undefined;
  // Start loading the worker module before the main thread gets busy grading.
  const roads = options && pavingRev ? startRoadWorker(options.createWorker) : undefined;
  try {
    await step(0.03, "Shaping the terrain…", 500);
    const parking = connectParkingLotsToRoads(
      adjustParkingLotsForSidewalks(world.parking ?? [], world.paths),
      world.paths,
    );
    const pavement = new PavementIndex(world.paths, parking);
    let saved = externalGradePromise ? await externalGradePromise : await idbGradePromise;
    if (!saved && externalGradePromise && terrainRev) {
      saved = await loadGrade(terrainRev);
    }

    let grade: GradedTerrain | undefined;
    if (saved) {
      await step(0.16, "Shaping the terrain…", 1400);
      try {
        terrain.restoreGrade(saved.terrain, pavement);
        grade = saved.terrain;
      } catch (error) {
        console.warn("Rebuilding cached terrain:", error);
      }
    }
    const isCached = Boolean(saved && grade);
    if (isCached) finishSiteGrade(world, terrain); // The heights that buildings are solid to are not part of the saved ground
    const { lotHeights, waterInfo } = isCached
      ? { lotHeights: saved!.lotHeights, waterInfo: terrain.restoreWater(saved!.lakeHeights, saved!.preCarveHeights) }
      : await gradeCampusAsync(world, parking, pavement, terrain, step);
    if (!isCached) await step(0.47, "Shaping the terrain…", 1400);
    if (terrainRev && !grade) {
      grade = terrain.snapshotGrade();
      if (!options?.loadExternalGrade) {
        saveGrade(terrainRev, { terrain: grade, lotHeights, lakeHeights: waterInfo.lakeHeights, preCarveHeights: waterInfo.preCarveHeights });
      }
    }
    scene.add(terrain.buildGroundGroup());
    if (grade && pavingRev) {
      roads?.begin({ revision: pavingRev, devPavingUrl: options?.devPavingUrl, paths: world.paths, parking, grade, normals: terrain.groundNormals() });
    }

    const waterEnd = isCached ? 0.19 : 0.49;
    const landmarkEnd = isCached ? 0.90 : 0.92;
    await step(waterEnd, "Filling ponds and creeks…", 280);
    scene.add(buildWater(world, pavement, terrain, waterInfo, maxAnisotropy));

    const landmarks = await buildLandmarksAsync(
      world,
      parking,
      pavement,
      terrain,
      lotHeights,
      maxAnisotropy,
      () => roads?.sendPads(pavement.concretePads),
      (frac, expectedMs) => step(waterEnd + frac * (landmarkEnd - waterEnd), "Placing landmarks…", expectedMs),
    );
    scene.add(landmarks.group);

    await step(1.0, "Laying paths and tracks…", roads ? 1200 : 6500);
    scene.add(buildBuildings(world.buildings, terrain, world.entrances, maxAnisotropy, landmarks.handledIds, landmarks.handledPartKeys));
    scene.add(await roads?.finish(pavement) ?? buildPaths(world.paths, parking, pavement, terrain));
    scene.add(buildRailways(terrain.railways, pavement, terrain, maxAnisotropy));
    if (parking.length) {
      const parkingMesh = buildParkingLots(parking, terrain, landmarks.handledParkingIds);
      if (parkingMesh) scene.add(parkingMesh);
    }
    cutAtMapEdge(scene, world.buildings, terrain);
    return landmarks.obstacles;
  } finally {
    roads?.stop();
  }
}
