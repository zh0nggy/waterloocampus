import * as THREE from "three";
import type { Railway, Vec2, WorldData } from "@wc/shared";
import { MASK_ANY_ROAD, MASK_MAIN_ROAD, MASK_WALKWAY, type PavementIndex } from "./pavement";
import type { Terrain } from "./terrain";

const RAIL_GAUGE_HALF = 0.7175; // Standard 1.435 m gauge (ION LRT & CN Waterloo Spur)
const BALLAST_TOP_HALF = 1.45;
const BALLAST_BOT_HALF = 2.25;
const CROSSING_HALF_W = 1.15;
const TIE_SPACING = 0.68;
const MAST_SPACING = 44.0;

/** Compact growable flat-shaded triangle accumulator with optional UVs. */
class RailMeshBuilder {
  private cap: number;
  private count = 0;
  private pos: Float32Array;
  private norm: Float32Array;
  private uv: Float32Array;
  private col: Float32Array;

  constructor(initialVerts = 8192) {
    this.cap = initialVerts;
    this.pos = new Float32Array(initialVerts * 3);
    this.norm = new Float32Array(initialVerts * 3);
    this.uv = new Float32Array(initialVerts * 2);
    this.col = new Float32Array(initialVerts * 3);
  }

  private ensure(extra: number): void {
    const needed = this.count + extra;
    if (needed <= this.cap) return;
    let next = this.cap;
    while (next < needed) next *= 2;
    const grow = (src: Float32Array, stride: number) => {
      const dst = new Float32Array(next * stride);
      dst.set(src.subarray(0, this.count * stride));
      return dst;
    };
    this.pos = grow(this.pos, 3);
    this.norm = grow(this.norm, 3);
    this.uv = grow(this.uv, 2);
    this.col = grow(this.col, 3);
    this.cap = next;
  }

  pushTri(
    ax: number, ay: number, az: number,
    bx: number, by: number, bz: number,
    cx: number, cy: number, cz: number,
    col: THREE.Color,
    uvScale = 4.0,
  ): void {
    const abx = bx - ax, aby = by - ay, abz = bz - az;
    const acx = cx - ax, acy = cy - ay, acz = cz - az;
    let nx = aby * acz - abz * acy;
    let ny = abz * acx - abx * acz;
    let nz = abx * acy - aby * acx;
    const lenSq = nx * nx + ny * ny + nz * nz;
    if (lenSq < 1e-12) return;
    const inv = 1 / Math.sqrt(lenSq);
    nx *= inv; ny *= inv; nz *= inv;

    this.ensure(3);
    let i3 = this.count * 3;
    let i2 = this.count * 2;
    const pos = this.pos, norm = this.norm, uv = this.uv, c = this.col;

    pos[i3] = ax; pos[i3 + 1] = ay; pos[i3 + 2] = az;
    norm[i3] = nx; norm[i3 + 1] = ny; norm[i3 + 2] = nz;
    c[i3] = col.r; c[i3 + 1] = col.g; c[i3 + 2] = col.b;
    uv[i2] = ax / uvScale; uv[i2 + 1] = -az / uvScale;

    i3 += 3; i2 += 2;
    pos[i3] = bx; pos[i3 + 1] = by; pos[i3 + 2] = bz;
    norm[i3] = nx; norm[i3 + 1] = ny; norm[i3 + 2] = nz;
    c[i3] = col.r; c[i3 + 1] = col.g; c[i3 + 2] = col.b;
    uv[i2] = bx / uvScale; uv[i2 + 1] = -bz / uvScale;

    i3 += 3; i2 += 2;
    pos[i3] = cx; pos[i3 + 1] = cy; pos[i3 + 2] = cz;
    norm[i3] = nx; norm[i3 + 1] = ny; norm[i3 + 2] = nz;
    c[i3] = col.r; c[i3 + 1] = col.g; c[i3 + 2] = col.b;
    uv[i2] = cx / uvScale; uv[i2 + 1] = -cz / uvScale;

    this.count += 3;
  }

  pushQuad(
    ax: number, ay: number, az: number,
    bx: number, by: number, bz: number,
    cx: number, cy: number, cz: number,
    dx: number, dy: number, dz: number,
    col: THREE.Color,
    uvScale = 4.0,
  ): void {
    this.pushTri(ax, ay, az, bx, by, bz, cx, cy, cz, col, uvScale);
    this.pushTri(ax, ay, az, cx, cy, cz, dx, dy, dz, col, uvScale);
  }

  toGeometry(): THREE.BufferGeometry | null {
    if (this.count === 0) return null;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(this.pos.subarray(0, this.count * 3), 3));
    geo.setAttribute("normal", new THREE.BufferAttribute(this.norm.subarray(0, this.count * 3), 3));
    geo.setAttribute("uv", new THREE.BufferAttribute(this.uv.subarray(0, this.count * 2), 2));
    geo.setAttribute("color", new THREE.BufferAttribute(this.col.subarray(0, this.count * 3), 3));
    return geo;
  }
}

/** Procedural tileable crushed-granite gravel ballast texture. */
function createBallastTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#8a8d91";
  ctx.fillRect(0, 0, size, size);

  let s = 1337;
  const rand = () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };

  // Multi-scale crushed granite pebbles
  for (let i = 0; i < 4800; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 1.0 + rand() * 2.6;
    const shade = Math.round(92 + rand() * 98);
    const warm = Math.round((rand() - 0.5) * 10);
    ctx.fillStyle = `rgb(${shade + warm},${shade},${shade - warm})`;
    ctx.fillRect(x, y, r, r * (0.7 + rand() * 0.6));
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, maxAnisotropy);
  tex.needsUpdate = true;
  return tex;
}

function lerp2(a: Vec2, b: Vec2, t: number): Vec2 {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
}

function computeMiterVectors(pts: Vec2[]): Vec2[] {
  const n = pts.length;
  const segN: Vec2[] = [];
  for (let i = 0; i < n - 1; i++) {
    const dx = pts[i + 1][0] - pts[i][0], dn = pts[i + 1][1] - pts[i][1];
    const l = Math.hypot(dx, dn) || 1;
    segN.push([-dn / l, dx / l]);
  }
  const miters: Vec2[] = new Array(n);
  for (let i = 0; i < n; i++) {
    if (i === 0) miters[i] = segN[0];
    else if (i === n - 1) miters[i] = segN[n - 2];
    else {
      const a = segN[i - 1], b = segN[i];
      let mx = a[0] + b[0], mn = a[1] + b[1];
      const ml = Math.hypot(mx, mn);
      if (ml < 1e-4) miters[i] = a;
      else {
        mx /= ml; mn /= ml;
        const dot = Math.max(0.5, mx * a[0] + mn * a[1]);
        const scale = Math.min(1.4, 1 / dot);
        miters[i] = [mx * scale, mn * scale];
      }
    }
  }
  return miters;
}

interface TrackSeg {
  ax: number;
  ay: number;
  bx: number;
  by: number;
  dx: number;
  dy: number;
  invL2: number;
  trackIdx: number;
}

/** Find nearest point on any OTHER railway track (used to center catenary masts between double tracks). */
function findParallelTrackPoint(
  segs: TrackSeg[],
  x: number,
  y: number,
  ownTrackIdx: number,
  minDist = 2.0,
  maxDist = 8.0,
): { x: number; y: number; dist: number } | null {
  let bestD2 = maxDist * maxDist;
  const minD2 = minDist * minDist;
  let bx = 0, by = 0, found = false;
  for (let i = 0; i < segs.length; i++) {
    const s = segs[i];
    if (s.trackIdx === ownTrackIdx) continue;
    let t = ((x - s.ax) * s.dx + (y - s.ay) * s.dy) * s.invL2;
    if (t < 0) t = 0; else if (t > 1) t = 1;
    const px = s.ax + t * s.dx, py = s.ay + t * s.dy;
    const ex = x - px, ey = y - py;
    const d2 = ex * ex + ey * ey;
    if (d2 >= minD2 && d2 < bestD2) {
      bestD2 = d2;
      bx = px; by = py;
      found = true;
    }
  }
  return found ? { x: bx, y: by, dist: Math.sqrt(bestD2) } : null;
}

/** Build a Waterloo ION LRT level crossing signal pole (white X crossbuck, red lamps, upright striped gate). */
function createCrossingSignal(
  east: number,
  north: number,
  groundY: number,
  faceRoadYaw: number,
  mats: {
    galv: THREE.MeshStandardMaterial;
    white: THREE.MeshStandardMaterial;
    red: THREE.MeshStandardMaterial;
    dark: THREE.MeshStandardMaterial;
  },
): THREE.Group {
  const g = new THREE.Group();
  g.position.set(east, groundY, -north);
  g.rotation.y = faceRoadYaw;

  // Base pedestal & galvanized mast
  const base = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.35, 0.42), mats.dark);
  base.position.y = 0.175;
  g.add(base);

  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.075, 3.85, 8), mats.galv);
  mast.position.y = 1.925;
  mast.castShadow = true;
  g.add(mast);

  // Classic white X crossbuck sign at y = 3.2 m
  const bladeGeo = new THREE.BoxGeometry(1.15, 0.17, 0.03);
  const b1 = new THREE.Mesh(bladeGeo, mats.white);
  b1.position.set(0, 3.25, 0.09);
  b1.rotation.z = Math.PI / 4;
  const b2 = new THREE.Mesh(bladeGeo, mats.white);
  b2.position.set(0, 3.25, 0.095);
  b2.rotation.z = -Math.PI / 4;
  g.add(b1, b2);

  // Twin black-hooded red signal lamps at y = 2.45 m
  const crossbar = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.07, 0.07), mats.dark);
  crossbar.position.set(0, 2.45, 0.08);
  g.add(crossbar);

  const hoodGeo = new THREE.CylinderGeometry(0.14, 0.14, 0.18, 10);
  const lensGeo = new THREE.CircleGeometry(0.11, 10);
  for (const sx of [-0.34, 0.34]) {
    const hood = new THREE.Mesh(hoodGeo, mats.dark);
    hood.rotation.x = Math.PI / 2;
    hood.position.set(sx, 2.45, 0.14);
    const lens = new THREE.Mesh(lensGeo, mats.red);
    lens.position.set(sx, 2.45, 0.235);
    g.add(hood, lens);
  }

  // Gate pivot housing & upright red-and-white striped gate arm
  const box = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.42, 0.28), mats.galv);
  box.position.set(0.18, 1.15, 0);
  g.add(box);

  const gatePivot = new THREE.Group();
  gatePivot.position.set(0.24, 1.25, 0.1);
  gatePivot.rotation.z = -0.10; // Raised nearly vertical (open for road traffic)
  const segLen = 0.55;
  for (let i = 0; i < 7; i++) {
    const seg = new THREE.Mesh(
      new THREE.BoxGeometry(0.08, segLen, 0.035),
      i % 2 === 0 ? mats.red : mats.white,
    );
    seg.position.y = 0.25 + (i + 0.5) * segLen;
    gatePivot.add(seg);
  }
  g.add(gatePivot);

  return g;
}

/** Build a galvanized steel ION LRT overhead catenary mast with single or twin cantilever arms. */
function createCatenaryMast(
  east: number,
  north: number,
  groundY: number,
  armDirX: number,
  armDirN: number,
  armLen: number,
  isDoubleCenter: boolean,
  mats: { galv: THREE.MeshStandardMaterial; concrete: THREE.MeshStandardMaterial; dark: THREE.MeshStandardMaterial },
): THREE.Group {
  const g = new THREE.Group();
  g.position.set(east, groundY, -north);
  // Orient +X of group along (armDirX, 0, -armDirN)
  const angle = Math.atan2(armDirN, armDirX);
  g.rotation.y = angle;

  // Concrete footing plinth (extends -0.4 m below ground so it never floats on slopes)
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.8, 0.55), mats.concrete);
  plinth.position.y = 0.0;
  g.add(plinth);

  // Main galvanized tubular steel pole (7.4 m tall)
  const mastH = 7.4;
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.145, mastH, 8), mats.galv);
  mast.position.y = mastH * 0.5;
  mast.castShadow = true;
  g.add(mast);

  const addCantilever = (sign: number) => {
    const reach = armLen + 0.4;
    // Lower horizontal steady/registration arm at y = 5.75 m
    const lowerArm = new THREE.Mesh(new THREE.BoxGeometry(reach, 0.06, 0.06), mats.galv);
    lowerArm.position.set(sign * (reach * 0.5), 5.75, 0);
    g.add(lowerArm);

    // Upper diagonal stay tube from (0, 7.0) to (sign * reach, 6.35)
    const dx = reach;
    const dy = -0.65;
    const diagLen = Math.hypot(dx, dy);
    const upperArm = new THREE.Mesh(new THREE.BoxGeometry(diagLen, 0.055, 0.055), mats.galv);
    upperArm.position.set(sign * (dx * 0.5), 7.0 + dy * 0.5, 0);
    upperArm.rotation.z = sign * Math.atan2(dy, dx);
    g.add(upperArm);

    // Dropper clamp at wire attachment
    const dropper = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.65, 0.04), mats.dark);
    dropper.position.set(sign * armLen, 6.02, 0);
    g.add(dropper);
  };

  addCantilever(1);
  if (isDoubleCenter) addCantilever(-1);

  return g;
}

/**
 * Build 3D train tracks (ION LRT & CN Waterloo Spur):
 * - Crushed-granite gravel ballast beds with sloped shoulders
 * - Instanced weathered ties (sleepers)
 * - Precast concrete grade-crossing panels flush across roads & sidewalks
 * - Twin standard-gauge 3D steel rails with bright metallic running tops
 * - ION overhead galvanized catenary masts, cantilever arms, and contact/messenger wires
 * - Road level-crossing signal masts & crossbucks
 */
export function buildRailways(
  world: WorldData,
  pavement: PavementIndex,
  terrain: Terrain,
  maxAnisotropy = 8,
): THREE.Group {
  const group = new THREE.Group();
  group.name = "campus-railways";

  const railways = world.railways ?? [];
  if (railways.length === 0) return group;

  const m = terrain.meta;
  const clipMinE = m.minE - 240;
  const clipMaxE = m.maxE + 240;
  const clipMinN = m.minN - 240;
  const clipMaxN = m.maxN + 240;

  // Clip each railway polyline to the active campus + near-horizon box.
  const clippedTracks: { rw: Railway; pts: Vec2[] }[] = [];
  const allSegs: TrackSeg[] = [];

  for (let ti = 0; ti < railways.length; ti++) {
    const rw = railways[ti];
    const pts: Vec2[] = [];
    for (const pt of rw.points) {
      if (pt[0] < clipMinE || pt[0] > clipMaxE || pt[1] < clipMinN || pt[1] > clipMaxN) {
        if (pts.length >= 2) {
          clippedTracks.push({ rw, pts: [...pts] });
        }
        pts.length = 0;
        continue;
      }
      if (pts.length === 0 || Math.hypot(pt[0] - pts[pts.length - 1][0], pt[1] - pts[pts.length - 1][1]) >= 0.12) {
        pts.push(pt);
      }
    }
    if (pts.length >= 2) {
      clippedTracks.push({ rw, pts });
    }
  }

  for (let ci = 0; ci < clippedTracks.length; ci++) {
    const pts = clippedTracks[ci].pts;
    for (let i = 0; i < pts.length - 1; i++) {
      const ax = pts[i][0], ay = pts[i][1];
      const bx = pts[i + 1][0], by = pts[i + 1][1];
      const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy;
      if (l2 < 0.01) continue;
      allSegs.push({ ax, ay, bx, by, dx, dy, invL2: 1 / l2, trackIdx: ci });
    }
  }

  const ballastAcc = new RailMeshBuilder(16384);
  const panelAcc = new RailMeshBuilder(4096);
  const railSideAcc = new RailMeshBuilder(32768);
  const railTopAcc = new RailMeshBuilder(16384);
  const wireAcc = new RailMeshBuilder(8192);

  const ballastTopCol = new THREE.Color(0x9a9da1);
  const ballastSlopeCol = new THREE.Color(0x74777b);
  const bridgeSteelCol = new THREE.Color(0x4c525a);
  const concretePanelCol = new THREE.Color(0xd7d1c5);
  const flangeGrooveCol = new THREE.Color(0x2a2d32);
  const railSideCol = new THREE.Color(0x524036);
  const railTopCol = new THREE.Color(0xb6bbc2);
  const wireCol = new THREE.Color(0x2d3238);

  const baseLift = terrain.isFlat ? 0 : 0.11;
  const ballastTopOff = baseLift + 0.085;
  const ballastBotOff = terrain.isFlat ? -0.02 : -0.35;

  const tieMatrices: THREE.Matrix4[] = [];
  const tieColors: THREE.Color[] = [];
  const placedMasts: Vec2[] = [];
  const placedSignals: Vec2[] = [];

  const galvMat = new THREE.MeshStandardMaterial({ color: 0xb2b8bf, metalness: 0.58, roughness: 0.42 });
  const concMat = new THREE.MeshStandardMaterial({ color: 0xc5c2b9, roughness: 0.92 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x2f3338, roughness: 0.72, metalness: 0.3 });
  const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf4f4f0, roughness: 0.65 });
  const redMat = new THREE.MeshStandardMaterial({ color: 0xd92b2b, roughness: 0.5 });

  const isInCrossing = (x: number, y: number): boolean =>
    pavement.inParking(x, y) || pavement.inPathMask(x, y, MASK_ANY_ROAD | MASK_WALKWAY, 0.35);

  const crossingSurfaceY = (x: number, y: number): number => {
    const base = terrain.heightAt(x, y) + baseLift;
    // Sit cleanly above road asphalt (0.042 + center lift), markings, and sidewalk slabs (0.068) with zero z-fighting.
    return base + 0.095;
  };

  /** Emit one 3D rail bar (top + left + right faces) between two centerline-offset rail endpoints. */
  const pushRailBar = (
    x0: number, n0: number, yBot0: number, yTop0: number,
    x1: number, n1: number, yBot1: number, yTop1: number,
    px: number, pn: number,
  ) => {
    const rw = 0.048; // half-width of rail head (~9.6 cm wide for crisp visibility)
    const lx0 = x0 + px * rw, ln0 = n0 + pn * rw;
    const rx0 = x0 - px * rw, rn0 = n0 - pn * rw;
    const lx1 = x1 + px * rw, ln1 = n1 + pn * rw;
    const rx1 = x1 - px * rw, rn1 = n1 - pn * rw;

    // Bright metallic top running face (+Y)
    railTopAcc.pushQuad(
      lx0, yTop0, -ln0,
      rx0, yTop0, -rn0,
      rx1, yTop1, -rn1,
      lx1, yTop1, -ln1,
      railTopCol,
    );
    // Left vertical web face
    railSideAcc.pushQuad(
      lx0, yBot0, -ln0,
      lx0, yTop0, -ln0,
      lx1, yTop1, -ln1,
      lx1, yBot1, -ln1,
      railSideCol,
    );
    // Right vertical web face
    railSideAcc.pushQuad(
      rx1, yBot1, -rn1,
      rx1, yTop1, -rn1,
      rx0, yTop0, -rn0,
      rx0, yBot0, -rn0,
      railSideCol,
    );
  };

  /** Emit a thin overhead wire ribbon (horizontal + vertical fins so visible from all angles). */
  const pushWireSegment = (
    x0: number, y0: number, n0: number,
    x1: number, y1: number, n1: number,
    px: number, pn: number,
  ) => {
    const w = 0.025;
    wireAcc.pushQuad(
      x0 + px * w, y0, -(n0 + pn * w),
      x0 - px * w, y0, -(n0 - pn * w),
      x1 - px * w, y1, -(n1 - pn * w),
      x1 + px * w, y1, -(n1 + pn * w),
      wireCol,
    );
    wireAcc.pushQuad(
      x0, y0 - w, -n0,
      x0, y0 + w, -n0,
      x1, y1 + w, -n1,
      x1, y1 - w, -n1,
      wireCol,
    );
  };

  const dummyObj = new THREE.Object3D();
  const baseTieCol = new THREE.Color(0x6e5f52);
  const concTieCol = new THREE.Color(0x9a968e);

  for (let ci = 0; ci < clippedTracks.length; ci++) {
    const { rw, pts } = clippedTracks[ci];
    const miters = computeMiterVectors(pts);
    const isBridge = !!rw.bridge;
    const isLightRailOnly = rw.kind === "light_rail";

    let tieCursor = 0.35;
    let mastCursor = 16.0 + (ci % 3) * 7.0;
    let prevInMainRoad = false;

    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[i], p1 = pts[i + 1];
      const m0 = miters[i], m1 = miters[i + 1];
      const dx = p1[0] - p0[0], dn = p1[1] - p0[1];
      const segLen = Math.hypot(dx, dn);
      if (segLen < 0.12) continue;
      const tx = dx / segLen, tn = dn / segLen;
      const px = -tn, pn = tx; // left unit perpendicular in (east, north)
      const trackYaw = Math.atan2(-dx, dn); // Three.js rotation.y: local -Z maps to (-sin y, 0, -cos y) -> (dx, -dn)

      const chunkSteps = Math.max(1, Math.ceil(segLen / 1.6));
      for (let k = 0; k < chunkSteps; k++) {
        const t0 = k / chunkSteps;
        const t1 = (k + 1) / chunkSteps;
        const tm = (t0 + t1) * 0.5;
        const a = lerp2(p0, p1, t0);
        const b = lerp2(p0, p1, t1);
        const mx = (a[0] + b[0]) * 0.5;
        const mn = (a[1] + b[1]) * 0.5;
        const ma = lerp2(m0, m1, t0);
        const mb = lerp2(m0, m1, t1);

        const inCross = !isBridge && isInCrossing(mx, mn);
        const inMainRd = !isBridge && pavement.inPathMask(mx, mn, MASK_MAIN_ROAD, 0.4);

        // Detect road crossing entry/exit for Waterloo level-crossing signal poles (placed on outer boulevard, never center median)
        if (inMainRd !== prevInMainRoad && (i > 0 || k > 0)) {
          const par = findParallelTrackPoint(allSegs, mx, mn, ci, 2.0, 8.0);
          let outSign = inMainRd ? -1 : 1;
          if (par) {
            // Choose the side facing AWAY from the parallel track so signals stand on the outer boulevard edge
            const toParDot = (par.x - mx) * px + (par.y - mn) * pn;
            outSign = toParDot > 0 ? -1 : 1;
          }
          const sx = mx + px * (outSign * 3.3) - tx * (inMainRd ? 2.6 : -2.6);
          const sn = mn + pn * (outSign * 3.3) - tn * (inMainRd ? 2.6 : -2.6);
          const tooClose = placedSignals.some((s) => Math.hypot(s[0] - sx, s[1] - sn) < 16.0);
          if (!tooClose && !pavement.inPathMask(sx, sn, MASK_ANY_ROAD, 1.0) && !pavement.inParking(sx, sn)) {
            placedSignals.push([sx, sn]);
            // Face incoming road traffic (local +Z maps to (sin y, 0, cos y) -> (sin y, -cos y) in (east, north))
            const fx = outSign * px;
            const fn = outSign * pn;
            const faceYaw = Math.atan2(fx, -fn);
            group.add(
              createCrossingSignal(sx, sn, terrain.heightAt(sx, sn), faceYaw, {
                galv: galvMat,
                white: whiteMat,
                red: redMat,
                dark: darkMat,
              }),
            );
          }
        }
        prevInMainRoad = inMainRd;

        const ga = terrain.heightAt(a[0], a[1]);
        const gb = terrain.heightAt(b[0], b[1]);

        let railBot0: number, railTop0: number, railBot1: number, railTop1: number;

        if (inCross) {
          // Flush precast concrete grade-crossing panel + dark flangeway strips
          const ya = crossingSurfaceY(a[0], a[1]);
          const yb = crossingSurfaceY(b[0], b[1]);
          const pl0: Vec2 = [a[0] + ma[0] * CROSSING_HALF_W, a[1] + ma[1] * CROSSING_HALF_W];
          const pr0: Vec2 = [a[0] - ma[0] * CROSSING_HALF_W, a[1] - ma[1] * CROSSING_HALF_W];
          const pl1: Vec2 = [b[0] + mb[0] * CROSSING_HALF_W, b[1] + mb[1] * CROSSING_HALF_W];
          const pr1: Vec2 = [b[0] - mb[0] * CROSSING_HALF_W, b[1] - mb[1] * CROSSING_HALF_W];

          panelAcc.pushQuad(
            pl0[0], ya, -pl0[1],
            pr0[0], ya, -pr0[1],
            pr1[0], yb, -pr1[1],
            pl1[0], yb, -pl1[1],
            concretePanelCol,
          );

          // Dark flangeway grooves flanking each rail inside the crossing panel
          for (const side of [-1, 1]) {
            const gOff = side * (RAIL_GAUGE_HALF - 0.085);
            const gw = 0.055;
            panelAcc.pushQuad(
              a[0] + ma[0] * (gOff + gw), ya + 0.004, -(a[1] + ma[1] * (gOff + gw)),
              a[0] + ma[0] * (gOff - gw), ya + 0.004, -(a[1] + ma[1] * (gOff - gw)),
              b[0] + mb[0] * (gOff - gw), yb + 0.004, -(b[1] + mb[1] * (gOff - gw)),
              b[0] + mb[0] * (gOff + gw), yb + 0.004, -(b[1] + mb[1] * (gOff + gw)),
              flangeGrooveCol,
            );
          }

          railBot0 = ya - 0.02;
          railTop0 = ya + 0.024;
          railBot1 = yb - 0.02;
          railTop1 = yb + 0.024;
        } else {
          // Crushed-stone ballast prism (or steel bridge deck) with terrain-hugging shoulders
          const lt0: Vec2 = [a[0] + ma[0] * BALLAST_TOP_HALF, a[1] + ma[1] * BALLAST_TOP_HALF];
          const rt0: Vec2 = [a[0] - ma[0] * BALLAST_TOP_HALF, a[1] - ma[1] * BALLAST_TOP_HALF];
          const lt1: Vec2 = [b[0] + mb[0] * BALLAST_TOP_HALF, b[1] + mb[1] * BALLAST_TOP_HALF];
          const rt1: Vec2 = [b[0] - mb[0] * BALLAST_TOP_HALF, b[1] - mb[1] * BALLAST_TOP_HALF];

          const lb0: Vec2 = [a[0] + ma[0] * BALLAST_BOT_HALF, a[1] + ma[1] * BALLAST_BOT_HALF];
          const rb0: Vec2 = [a[0] - ma[0] * BALLAST_BOT_HALF, a[1] - ma[1] * BALLAST_BOT_HALF];
          const lb1: Vec2 = [b[0] + mb[0] * BALLAST_BOT_HALF, b[1] + mb[1] * BALLAST_BOT_HALF];
          const rb1: Vec2 = [b[0] - mb[0] * BALLAST_BOT_HALF, b[1] - mb[1] * BALLAST_BOT_HALF];

          const yTopA = Math.max(ga, terrain.heightAt(lt0[0], lt0[1]), terrain.heightAt(rt0[0], rt0[1])) + ballastTopOff;
          const yTopB = Math.max(gb, terrain.heightAt(lt1[0], lt1[1]), terrain.heightAt(rt1[0], rt1[1])) + ballastTopOff;

          const topCol = isBridge ? bridgeSteelCol : ballastTopCol;
          const sideCol = isBridge ? bridgeSteelCol : ballastSlopeCol;

          // Ballast top deck (+Y)
          ballastAcc.pushQuad(
            lt0[0], yTopA, -lt0[1],
            rt0[0], yTopA, -rt0[1],
            rt1[0], yTopB, -rt1[1],
            lt1[0], yTopB, -lt1[1],
            topCol,
            3.5,
          );
          // Left sloped shoulder
          ballastAcc.pushQuad(
            lb0[0], terrain.heightAt(lb0[0], lb0[1]) + ballastBotOff, -lb0[1],
            lt0[0], yTopA, -lt0[1],
            lt1[0], yTopB, -lt1[1],
            lb1[0], terrain.heightAt(lb1[0], lb1[1]) + ballastBotOff, -lb1[1],
            sideCol,
            3.5,
          );
          // Right sloped shoulder
          ballastAcc.pushQuad(
            rt0[0], yTopA, -rt0[1],
            rb0[0], terrain.heightAt(rb0[0], rb0[1]) + ballastBotOff, -rb0[1],
            rb1[0], terrain.heightAt(rb1[0], rb1[1]) + ballastBotOff, -rb1[1],
            rt1[0], yTopB, -rt1[1],
            sideCol,
            3.5,
          );

          // Steel side girders on railway bridges (e.g. Laurel Creek bridge in Waterloo Park)
          if (isBridge) {
            for (const side of [-1, 1]) {
              const gx0 = a[0] + ma[0] * (side * 1.65), gn0 = a[1] + ma[1] * (side * 1.65);
              const gx1 = b[0] + mb[0] * (side * 1.65), gn1 = b[1] + mb[1] * (side * 1.65);
              railSideAcc.pushQuad(
                gx0, yTopA - 0.1, -gn0,
                gx0, yTopA + 0.85, -gn0,
                gx1, yTopB + 0.85, -gn1,
                gx1, yTopB - 0.1, -gn1,
                bridgeSteelCol,
              );
            }
          }

          railBot0 = yTopA + 0.08;
          railTop0 = yTopA + 0.21;
          railBot1 = yTopB + 0.08;
          railTop1 = yTopB + 0.21;
        }

        // Twin 3D standard-gauge steel rails (±0.7175 m)
        for (const side of [-1, 1]) {
          const rx0 = a[0] + ma[0] * (side * RAIL_GAUGE_HALF);
          const rn0 = a[1] + ma[1] * (side * RAIL_GAUGE_HALF);
          const rx1 = b[0] + mb[0] * (side * RAIL_GAUGE_HALF);
          const rn1 = b[1] + mb[1] * (side * RAIL_GAUGE_HALF);
          pushRailBar(rx0, rn0, railBot0, railTop0, rx1, rn1, railBot1, railTop1, px, pn);
        }

        // Smooth continuous overhead ION LRT contact & messenger wires (independent of crossing/ballast ground step)
        const wireY0 = ga + baseLift + 5.75;
        const wireY1 = gb + baseLift + 5.75;
        pushWireSegment(a[0], wireY0, a[1], b[0], wireY1, b[1], px, pn);
        pushWireSegment(a[0], wireY0 + 0.82, a[1], b[0], wireY1 + 0.82, b[1], px, pn);
      }

      // Instanced railroad ties along open ballast stretches
      while (tieCursor <= segLen) {
        const t = tieCursor / segLen;
        const te = p0[0] + dx * t;
        const tnPos = p0[1] + dn * t;
        if (!isInCrossing(te, tnPos)) {
          const hLeft = terrain.heightAt(te + px * BALLAST_TOP_HALF, tnPos + pn * BALLAST_TOP_HALF);
          const hRight = terrain.heightAt(te - px * BALLAST_TOP_HALF, tnPos - pn * BALLAST_TOP_HALF);
          const hMid = terrain.heightAt(te, tnPos);
          const yTie = Math.max(hMid, hLeft, hRight) + ballastTopOff + 0.04;

          const hAhead = terrain.heightAt(te + tx * 0.5, tnPos + tn * 0.5);
          const hBehind = terrain.heightAt(te - tx * 0.5, tnPos - tn * 0.5);
          const pitch = Math.atan2(hAhead - hBehind, 1.0);

          dummyObj.position.set(te, yTie, -tnPos);
          dummyObj.rotation.set(pitch, trackYaw, 0, "YXZ");
          dummyObj.scale.set(1, 1, 1);
          dummyObj.updateMatrix();
          tieMatrices.push(dummyObj.matrix.clone());

          const jitter = (((Math.sin(te * 12.7 + tnPos * 7.3) + 1) * 0.5) - 0.5) * 0.12;
          const col = (isLightRailOnly ? concTieCol : baseTieCol).clone().offsetHSL(0, 0, jitter);
          tieColors.push(col);
        }
        tieCursor += TIE_SPACING;
      }
      tieCursor -= segLen;

      // Overhead galvanized catenary masts every ~44 m (centered between double tracks where parallel)
      while (mastCursor <= segLen) {
        const t = mastCursor / segLen;
        const me = p0[0] + dx * t;
        const mn = p0[1] + dn * t;
        if (!isBridge && !isInCrossing(me, mn)) {
          const parallel = findParallelTrackPoint(allSegs, me, mn, ci, 2.2, 7.5);
          let poleE: number, poleN: number, armDirX: number, armDirN: number, armLen: number, isDouble: boolean;

          if (parallel) {
            poleE = (me + parallel.x) * 0.5;
            poleN = (mn + parallel.y) * 0.5;
            const ddx = me - poleE, ddn = mn - poleN;
            const dl = Math.hypot(ddx, ddn) || 1;
            armDirX = ddx / dl;
            armDirN = ddn / dl;
            armLen = dl;
            isDouble = true;
          } else {
            poleE = me + px * 2.55;
            poleN = mn + pn * 2.55;
            armDirX = -px;
            armDirN = -pn;
            armLen = 2.55;
            isDouble = false;
          }

          const nearExisting = placedMasts.some((p) => Math.hypot(p[0] - poleE, p[1] - poleN) < 16.0);
          if (!nearExisting && !isInCrossing(poleE, poleN)) {
            placedMasts.push([poleE, poleN]);
            group.add(
              createCatenaryMast(
                poleE,
                poleN,
                terrain.heightAt(poleE, poleN),
                armDirX,
                armDirN,
                armLen,
                isDouble,
                { galv: galvMat, concrete: concMat, dark: darkMat },
              ),
            );
          }
        }
        mastCursor += MAST_SPACING;
      }
      mastCursor -= segLen;
    }
  }

  // Finalize batched meshes
  const ballastGeo = ballastAcc.toGeometry();
  if (ballastGeo) {
    const ballastMesh = new THREE.Mesh(
      ballastGeo,
      new THREE.MeshStandardMaterial({
        vertexColors: true,
        map: createBallastTexture(maxAnisotropy),
        roughness: 0.96,
        polygonOffset: true,
        polygonOffsetFactor: -3,
        polygonOffsetUnits: -3,
      }),
    );
    ballastMesh.name = "rail-ballast";
    ballastMesh.receiveShadow = true;
    group.add(ballastMesh);
  }

  const panelGeo = panelAcc.toGeometry();
  if (panelGeo) {
    const panelMesh = new THREE.Mesh(
      panelGeo,
      new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.92,
        polygonOffset: true,
        polygonOffsetFactor: -9,
        polygonOffsetUnits: -9,
      }),
    );
    panelMesh.name = "rail-crossing-panels";
    panelMesh.receiveShadow = true;
    group.add(panelMesh);
  }

  const railSideGeo = railSideAcc.toGeometry();
  if (railSideGeo) {
    const railSideMesh = new THREE.Mesh(
      railSideGeo,
      new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.76,
        metalness: 0.38,
      }),
    );
    railSideMesh.name = "rail-steel-sides";
    railSideMesh.castShadow = true;
    railSideMesh.receiveShadow = true;
    group.add(railSideMesh);
  }

  const railTopGeo = railTopAcc.toGeometry();
  if (railTopGeo) {
    const railTopMesh = new THREE.Mesh(
      railTopGeo,
      new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.28,
        metalness: 0.78,
        polygonOffset: true,
        polygonOffsetFactor: -8,
        polygonOffsetUnits: -8,
      }),
    );
    railTopMesh.name = "rail-steel-tops";
    railTopMesh.receiveShadow = true;
    group.add(railTopMesh);
  }

  const wireGeo = wireAcc.toGeometry();
  if (wireGeo) {
    const wireMesh = new THREE.Mesh(
      wireGeo,
      new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.6,
        metalness: 0.4,
        side: THREE.DoubleSide,
      }),
    );
    wireMesh.name = "rail-catenary-wires";
    group.add(wireMesh);
  }

  // Instanced railroad ties (1 draw call for all ~5,000 campus ties)
  if (tieMatrices.length > 0) {
    const tieGeo = new THREE.BoxGeometry(2.42, 0.10, 0.22);
    const tieMat = new THREE.MeshStandardMaterial({ roughness: 0.92 });
    const tieInst = new THREE.InstancedMesh(tieGeo, tieMat, tieMatrices.length);
    tieInst.name = "rail-ties";
    tieInst.castShadow = true;
    tieInst.receiveShadow = true;
    for (let i = 0; i < tieMatrices.length; i++) {
      tieInst.setMatrixAt(i, tieMatrices[i]);
      tieInst.setColorAt(i, tieColors[i]);
    }
    tieInst.instanceMatrix.needsUpdate = true;
    if (tieInst.instanceColor) tieInst.instanceColor.needsUpdate = true;
    group.add(tieInst);
  }

  return group;
}
