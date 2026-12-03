import * as THREE from "three";
import type { Building, Path, Vec2, WorldData } from "@wc/shared";

// University of Waterloo Place (UWP) OSM building IDs
const UWP_IDS = {
  cmh: "w382872689",
  eby: "w45845764",
  beck: "w143668849",
  grandCommons: "w143668848",
  wilmot: "w145078340",
  wellesley: "w145078401",
  waterloo: "w145078448",
  woolwich: "w145078454",
} as const;

const COURT_IDS = new Set<string>([
  UWP_IDS.wilmot,
  UWP_IDS.wellesley,
  UWP_IDS.waterloo,
  UWP_IDS.woolwich,
]);

/** Deterministic PRNG (Mulberry32). */
function rng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

class Accum {
  pos: number[] = [];
  norm: number[] = [];
  uv: number[] = [];
  col: number[] = [];

  v(
    x: number, y: number, z: number,
    nx: number, ny: number, nz: number,
    u: number, v: number,
    r: number, g: number, b: number,
  ): void {
    this.pos.push(x, y, z);
    this.norm.push(nx, ny, nz);
    this.uv.push(u, v);
    this.col.push(r, g, b);
  }

  tri(
    a: [number, number, number],
    b: [number, number, number],
    c: [number, number, number],
    col: THREE.Color,
    ua: [number, number] = [0, 0],
    ub: [number, number] = [1, 0],
    uc: [number, number] = [0, 1],
  ): void {
    const abx = b[0] - a[0], aby = b[1] - a[1], abz = b[2] - a[2];
    const acx = c[0] - a[0], acy = c[1] - a[1], acz = c[2] - a[2];
    let nx = aby * acz - abz * acy;
    let ny = abz * acx - abx * acz;
    let nz = abx * acy - aby * acx;
    const len = Math.hypot(nx, ny, nz);
    if (len < 1e-6) return;
    nx /= len; ny /= len; nz /= len;
    this.v(a[0], a[1], a[2], nx, ny, nz, ua[0], ua[1], col.r, col.g, col.b);
    this.v(b[0], b[1], b[2], nx, ny, nz, ub[0], ub[1], col.r, col.g, col.b);
    this.v(c[0], c[1], c[2], nx, ny, nz, uc[0], uc[1], col.r, col.g, col.b);
  }

  quad(
    a: [number, number, number],
    b: [number, number, number],
    c: [number, number, number],
    d: [number, number, number],
    col: THREE.Color,
    uSpan = 1,
    vSpan = 1,
  ): void {
    this.tri(a, b, c, col, [0, 0], [uSpan, 0], [uSpan, vSpan]);
    this.tri(a, c, d, col, [0, 0], [uSpan, vSpan], [0, vSpan]);
  }

  /**
   * Push a 3D box aligned to a wall edge:
   * - center at `(midE, midN)` in local metres
   * - tangent `(tE, tN)` along wall edge, outward normal `(nE, nN) = (tN, -tE)` in (east, north)
   * - extends `[-halfW, +halfW]` along tangent, `[y0, y1]` vertically, `[d0, d1]` outward from wall
   */
  wallBox(
    midE: number, midN: number,
    tE: number, tN: number,
    y0: number, y1: number,
    halfW: number,
    d0: number, d1: number,
    col: THREE.Color,
    topCol: THREE.Color = col,
  ): void {
    const nE = tN, nN = -tE;
    const pt = (s: number, d: number, y: number): [number, number, number] => [
      midE + s * tE + d * nE,
      y,
      -(midN + s * tN + d * nN),
    ];
    const f0 = pt(-halfW, d1, y0), f1 = pt(halfW, d1, y0), f2 = pt(halfW, d1, y1), f3 = pt(-halfW, d1, y1);
    const b0 = pt(-halfW, d0, y0), b1 = pt(halfW, d0, y0), b2 = pt(halfW, d0, y1), b3 = pt(-halfW, d0, y1);
    const w = halfW * 2, h = y1 - y0, depth = d1 - d0;

    this.quad(f0, f1, f2, f3, col, w / 4, h / 4); // front (+n)
    this.quad(b1, b0, b3, b2, col, w / 4, h / 4); // back (-n)
    this.quad(f1, b1, b2, f2, col, depth / 4, h / 4); // right (+t)
    this.quad(b0, f0, f3, b3, col, depth / 4, h / 4); // left (-t)
    this.quad(f3, f2, b2, b3, topCol, w / 4, depth / 4); // top (+Y)
    this.quad(b0, b1, f1, f0, col, w / 4, depth / 4); // bottom (-Y)
  }

  /** Same as `wallBox` but omits the hidden back face (`d0`) flush against a solid building wall. */
  wallRelief(
    midE: number, midN: number,
    tE: number, tN: number,
    y0: number, y1: number,
    halfW: number,
    d0: number, d1: number,
    col: THREE.Color,
    topCol: THREE.Color = col,
  ): void {
    const nE = tN, nN = -tE;
    const pt = (s: number, d: number, y: number): [number, number, number] => [
      midE + s * tE + d * nE,
      y,
      -(midN + s * tN + d * nN),
    ];
    const f0 = pt(-halfW, d1, y0), f1 = pt(halfW, d1, y0), f2 = pt(halfW, d1, y1), f3 = pt(-halfW, d1, y1);
    const b0 = pt(-halfW, d0, y0), b1 = pt(halfW, d0, y0), b2 = pt(halfW, d0, y1), b3 = pt(-halfW, d0, y1);
    this.quad(f0, f1, f2, f3, col); // front (+n)
    this.quad(f1, b1, b2, f2, col); // right (+t)
    this.quad(b0, f0, f3, b3, col); // left (-t)
    this.quad(f3, f2, b2, b3, topCol); // top (+Y)
    this.quad(b0, b1, f1, f0, col); // bottom (-Y)
  }

  /** Push a vertical tapered prism/cylinder centered at `(e, y0..y1, -n)`. */
  prism(
    e: number, n: number, y0: number, y1: number,
    rBot: number, rTop: number, segs: number,
    col: THREE.Color,
    capTop = true,
  ): void {
    const topCol = col.clone().multiplyScalar(1.08);
    for (let i = 0; i < segs; i++) {
      const a0 = (i / segs) * Math.PI * 2;
      const a1 = ((i + 1) / segs) * Math.PI * 2;
      const c0 = Math.cos(a0), s0 = Math.sin(a0);
      const c1 = Math.cos(a1), s1 = Math.sin(a1);
      // Wind CCW around +Y when viewed from outside: angle increases from +X toward -Z
      const p0: [number, number, number] = [e + c0 * rBot, y0, -(n + s0 * rBot)];
      const p1: [number, number, number] = [e + c1 * rBot, y0, -(n + s1 * rBot)];
      const p2: [number, number, number] = [e + c1 * rTop, y1, -(n + s1 * rTop)];
      const p3: [number, number, number] = [e + c0 * rTop, y1, -(n + s0 * rTop)];
      this.quad(p0, p1, p2, p3, col);
      if (capTop && rTop > 0.01) {
        this.tri(p3, p2, [e, y1, -n], topCol);
      }
    }
  }

  /** Push a stylized faceted low-poly foliage blob (icosahedron-like octahedral cluster). */
  canopyBlob(e: number, y: number, n: number, rx: number, ry: number, rz: number, col: THREE.Color): void {
    const segs = 7;
    const rings = [
      { yf: -0.95, rf: 0.25 },
      { yf: -0.35, rf: 0.96 },
      { yf: 0.35, rf: 0.88 },
      { yf: 0.98, rf: 0.2 },
    ];
    const ringPts = rings.map((r, ri) => {
      const pts: [number, number, number][] = [];
      const phase = ri * 0.45;
      for (let i = 0; i < segs; i++) {
        const a = (i / segs) * Math.PI * 2 + phase;
        pts.push([e + Math.cos(a) * rx * r.rf, y + r.yf * ry, -(n + Math.sin(a) * rz * r.rf)]);
      }
      return pts;
    });

    for (let r = 0; r < rings.length - 1; r++) {
      const shade = 0.86 + (r / (rings.length - 1)) * 0.22;
      const rc = col.clone().multiplyScalar(shade);
      for (let i = 0; i < segs; i++) {
        const j = (i + 1) % segs;
        this.quad(ringPts[r][i], ringPts[r][j], ringPts[r + 1][j], ringPts[r + 1][i], rc);
      }
    }
    const topC = col.clone().multiplyScalar(1.1);
    const botC = col.clone().multiplyScalar(0.75);
    const topApex: [number, number, number] = [e, y + ry * 1.06, -n];
    const botApex: [number, number, number] = [e, y - ry * 1.04, -n];
    for (let i = 0; i < segs; i++) {
      const j = (i + 1) % segs;
      this.tri(ringPts[rings.length - 1][i], ringPts[rings.length - 1][j], topApex, topC);
      this.tri(ringPts[0][j], ringPts[0][i], botApex, botC);
    }
  }

  toGeometry(): THREE.BufferGeometry | null {
    if (this.pos.length === 0) return null;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(this.pos, 3));
    geo.setAttribute("normal", new THREE.Float32BufferAttribute(this.norm, 3));
    geo.setAttribute("uv", new THREE.Float32BufferAttribute(this.uv, 2));
    geo.setAttribute("color", new THREE.Float32BufferAttribute(this.col, 3));
    return geo;
  }
}

interface UWPBuckets {
  brick: Accum;
  panel: Accum;
  trim: Accum;
  glass: Accum;
  roof: Accum;
  foliage: Accum;
  glow: Accum;
}

// ---------- Geometric utilities ----------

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
    if (l1 < 1e-4 || l2 < 1e-4) { out[i] = [curr[0], curr[1]]; continue; }
    const n1x = d1y / l1, n1y = -d1x / l1;
    const n2x = d2y / l2, n2y = -d2x / l2;
    let mx = n1x + n2x, my = n1y + n2y;
    const mLen = Math.hypot(mx, my);
    if (mLen < 1e-4) out[i] = [curr[0] + n1x * dist, curr[1] + n1y * dist];
    else {
      mx /= mLen; my /= mLen;
      const dot = Math.max(0.55, mx * n1x + my * n1y);
      const s = Math.min(1.55, 1 / dot) * dist;
      out[i] = [curr[0] + mx * s, curr[1] + my * s];
    }
  }
  return out;
}

function orientedBounds(ring: Vec2[]) {
  let bestLen = 0, ux = 1, uy = 0;
  for (let i = 0; i < ring.length; i++) {
    const [x1, y1] = ring[i], [x2, y2] = ring[(i + 1) % ring.length];
    const l = Math.hypot(x2 - x1, y2 - y1);
    if (l > bestLen) { bestLen = l; ux = (x2 - x1) / l; uy = (y2 - y1) / l; }
  }
  const vx = -uy, vy = ux;
  let uMin = Infinity, uMax = -Infinity, vMin = Infinity, vMax = -Infinity;
  for (const [x, y] of ring) {
    const u = x * ux + y * uy, v = x * vx + y * vy;
    if (u < uMin) uMin = u; if (u > uMax) uMax = u;
    if (v < vMin) vMin = v; if (v > vMax) vMax = v;
  }
  return { ux, uy, vx, vy, uMin, uMax, vMin, vMax, uSpan: uMax - uMin, vSpan: vMax - vMin };
}

function pointInRing(x: number, y: number, ring: Vec2[]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

function distToRing(x: number, y: number, ring: Vec2[]): number {
  let best = Infinity;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [ax, ay] = ring[j], [bx, by] = ring[i];
    const dx = bx - ax, dy = by - ay, len2 = dx * dx + dy * dy;
    const t = len2 ? Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / len2)) : 0;
    best = Math.min(best, Math.hypot(x - (ax + t * dx), y - (ay + t * dy)));
  }
  return best;
}

function distToPolyline(x: number, y: number, pts: Vec2[]): number {
  let best = Infinity;
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, ay] = pts[i], [bx, by] = pts[i + 1];
    const dx = bx - ax, dy = by - ay, len2 = dx * dx + dy * dy;
    const t = len2 ? Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / len2)) : 0;
    best = Math.min(best, Math.hypot(x - (ax + t * dx), y - (ay + t * dy)));
  }
  return best;
}

function centroid(ring: Vec2[]): Vec2 {
  let cx = 0, cy = 0;
  for (const [x, y] of ring) { cx += x; cy += y; }
  return [cx / ring.length, cy / ring.length];
}

// ---------- Shared 3D architectural building primitives ----------

/** Extrude crisp solid walls of a CCW ring from `y0` to `y1` with metre-scale UVs and ground AO. */
function addSolidWalls(
  acc: Accum,
  ring: Vec2[],
  y0: number,
  y1: number,
  col: THREE.Color,
  tileSize = 4.0,
  groundAO = true,
): void {
  const botAO = groundAO ? 0.86 : 0.95;
  const n = ring.length;
  for (let i = 0; i < n; i++) {
    const [x1, y1n] = ring[i], [x2, y2n] = ring[(i + 1) % n];
    const dx = x2 - x1, dy = y2n - y1n;
    const len = Math.hypot(dx, dy);
    if (len < 0.05) continue;
    const nx = dy / len, nz = dx / len;
    const u1 = len / tileSize, v1 = (y1 - y0) / tileSize;
    const br = col.r * botAO, bg = col.g * botAO, bb = col.b * botAO;
    acc.v(x1, y0, -y1n, nx, 0, nz, 0, 0, br, bg, bb);
    acc.v(x2, y0, -y2n, nx, 0, nz, u1, 0, br, bg, bb);
    acc.v(x2, y1, -y2n, nx, 0, nz, u1, v1, col.r, col.g, col.b);
    acc.v(x1, y0, -y1n, nx, 0, nz, 0, 0, br, bg, bb);
    acc.v(x2, y1, -y2n, nx, 0, nz, u1, v1, col.r, col.g, col.b);
    acc.v(x1, y1, -y1n, nx, 0, nz, 0, v1, col.r, col.g, col.b);
  }
}

/** Triangulate flat cap at `y` facing up (`+Y`). */
function addFlatCap(acc: Accum, ring: Vec2[], y: number, col: THREE.Color): void {
  const contour = ring.map(([x, ny]) => new THREE.Vector2(x, ny));
  const faces = THREE.ShapeUtils.triangulateShape(contour, []);
  for (const [ia, ib, ic] of faces) {
    const a = ring[ia], b = ring[ib], c = ring[ic];
    acc.tri(
      [a[0], y, -a[1]],
      [b[0], y, -b[1]],
      [c[0], y, -c[1]],
      col,
      [a[0] / 8, a[1] / 8],
      [b[0] / 8, b[1] / 8],
      [c[0] / 8, c[1] / 8],
    );
  }
}

/** Wrap a protruding 3D band/ledge/cornice/fascia completely around a CCW polygon perimeter. */
function addPerimeterBand(
  acc: Accum,
  ring: Vec2[],
  y0: number,
  y1: number,
  outset: number,
  col: THREE.Color,
  topCol: THREE.Color = col.clone().multiplyScalar(1.08),
): void {
  const outer = offsetRing(ring, outset);
  const n = ring.length;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const [ix1, iy1] = ring[i], [ix2, iy2] = ring[j];
    const [ox1, oy1] = outer[i], [ox2, oy2] = outer[j];
    if (Math.hypot(ox2 - ox1, oy2 - oy1) < 0.05) continue;
    acc.quad([ox1, y0, -oy1], [ox2, y0, -oy2], [ox2, y1, -oy2], [ox1, y1, -oy1], col);
    // Top cap
    acc.quad([ox1, y1, -oy1], [ox2, y1, -oy2], [ix2, y1, -iy2], [ix1, y1, -iy1], topCol);
    // Underside cap if above ground
    if (y0 > 0.05) {
      const under = col.clone().multiplyScalar(0.74);
      acc.quad([ix1, y0, -iy1], [ix2, y0, -iy2], [ox2, y0, -oy2], [ox1, y0, -oy1], under);
    }
  }
}

/** Raised roof parapet coping rim around a flat roof. */
function addParapet(acc: Accum, ring: Vec2[], roofY: number, height: number, width: number, col: THREE.Color): void {
  const inner = offsetRing(ring, -width);
  const topY = roofY + height;
  const capCol = col.clone().multiplyScalar(1.08);
  const innerCol = col.clone().multiplyScalar(0.8);
  const n = ring.length;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const [ox1, oy1] = ring[i], [ox2, oy2] = ring[j];
    const [ix1, iy1] = inner[i], [ix2, iy2] = inner[j];
    if (Math.hypot(ox2 - ox1, oy2 - oy1) < 0.08) continue;
    acc.quad([ox1, roofY, -oy1], [ox2, roofY, -oy2], [ox2, topY, -oy2], [ox1, topY, -oy1], col);
    acc.quad([ox1, topY, -oy1], [ox2, topY, -oy2], [ix2, topY, -iy2], [ix1, topY, -iy1], capCol);
    acc.quad([ix2, roofY, -iy2], [ix1, roofY, -iy1], [ix1, topY, -iy1], [ix2, topY, -iy2], innerCol);
  }
}

/**
 * Add a crisp 3D Stanford-style recessed window assembly on a wall edge:
 * projecting sill, dark surround frame, mullions, and glossy glass pane.
 */
function addWindow3D(
  buckets: UWPBuckets,
  midE: number, midN: number,
  tE: number, tN: number,
  y0: number, y1: number,
  width: number,
  opts: {
    frameCol: THREE.Color;
    sillCol?: THREE.Color;
    glassCol: THREE.Color;
    cols?: number;
    hasTransom?: boolean;
  },
): void {
  const hw = width * 0.5;
  const f = 0.09;
  const nE = tN, nN = -tE;
  const pt = (s: number, d: number, y: number): [number, number, number] => [
    midE + s * tE + d * nE,
    y,
    -(midN + s * tN + d * nN),
  ];

  // Single protruding frame relief backing (front + 4 sides = 30 verts instead of 144)
  buckets.trim.wallRelief(midE, midN, tE, tN, y0, y1, hw, 0.0, 0.07, opts.frameCol);

  // Glossy glass pane set cleanly proud of frame face (+0.085m)
  const ghw = hw - f;
  const gy0 = y0 + f, gy1 = y1 - f;
  buckets.glass.quad(pt(-ghw, 0.085, gy0), pt(ghw, 0.085, gy0), pt(ghw, 0.085, gy1), pt(-ghw, 0.085, gy1), opts.glassCol);

  // Crisp mullions directly over the glass (+0.10m)
  const cols = opts.cols ?? 2;
  for (let c = 1; c < cols; c++) {
    const off = -hw + (width * c) / cols;
    buckets.trim.quad(
      pt(off - 0.032, 0.10, gy0),
      pt(off + 0.032, 0.10, gy0),
      pt(off + 0.032, 0.10, gy1),
      pt(off - 0.032, 0.10, gy1),
      opts.frameCol,
    );
  }
  if (opts.hasTransom) {
    const ym = y0 + (y1 - y0) * 0.62;
    buckets.trim.quad(
      pt(-ghw, 0.10, ym - 0.032),
      pt(ghw, 0.10, ym - 0.032),
      pt(ghw, 0.10, ym + 0.032),
      pt(-ghw, 0.10, ym + 0.032),
      opts.frameCol,
    );
  }

  // Projecting stone/concrete sill underneath
  if (opts.sillCol) {
    buckets.trim.wallRelief(midE, midN, tE, tN, y0 - 0.13, y0, hw + 0.08, 0.0, 0.17, opts.sillCol, opts.sillCol.clone().multiplyScalar(1.08));
  }
}

/** Add a 3D entrance canopy + glazed double doors + support posts on a chosen wall edge. */
function addEntranceCanopy(
  buckets: UWPBuckets,
  midE: number, midN: number,
  tE: number, tN: number,
  width: number,
  depth: number,
  height: number,
  canopyCol: THREE.Color,
  postCol: THREE.Color,
  glassCol: THREE.Color,
): void {
  const hw = width * 0.5;
  // Glazed vestibule doors & sidelights
  addWindow3D(buckets, midE, midN, tE, tN, 0.08, height - 0.3, Math.min(width - 0.6, 4.6), {
    frameCol: postCol,
    glassCol,
    cols: 4,
    hasTransom: true,
  });

  // Protruding canopy roof slab
  buckets.trim.wallBox(
    midE, midN, tE, tN,
    height - 0.28, height,
    hw, 0.0, depth,
    canopyCol, canopyCol.clone().multiplyScalar(1.1),
  );

  // Warm illuminated under-canopy light strip
  buckets.glow.wallBox(
    midE, midN, tE, tN,
    height - 0.31, height - 0.27,
    hw * 0.65, depth * 0.25, depth * 0.55,
    new THREE.Color(0xfff1c8),
  );

  // Two slim front support columns
  const nE = tN, nN = -tE;
  for (const s of [-hw + 0.28, hw - 0.28]) {
    const pe = midE + s * tE + (depth - 0.22) * nE;
    const pn = midN + s * tN + (depth - 0.22) * nN;
    buckets.trim.prism(pe, pn, 0, height - 0.26, 0.11, 0.11, 6, postCol, false);
  }
}

/** Create a crisp canvas-rendered architectural signage plaque mounted on a wall or canopy fascia. */
function createSignPlaque(
  text: string,
  subtext: string | null,
  midE: number, midN: number,
  tE: number, tN: number,
  centerY: number,
  distOut: number,
  width: number,
  height: number,
  bgHex: string,
  fgHex: string,
  accentHex: string,
  maxAnisotropy: number,
): THREE.Mesh {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 128;
  const g = c.getContext("2d")!;
  g.fillStyle = bgHex;
  g.fillRect(0, 0, c.width, c.height);
  g.fillStyle = accentHex;
  g.fillRect(0, 0, 14, c.height);
  g.fillRect(0, c.height - 6, c.width, 6);
  g.fillStyle = fgHex;
  g.textAlign = "center";
  g.textBaseline = "middle";
  if (subtext) {
    g.font = "700 40px system-ui, -apple-system, sans-serif";
    g.fillText(text, c.width / 2 + 6, 48);
    g.font = "600 22px system-ui, -apple-system, sans-serif";
    g.fillStyle = accentHex;
    g.fillText(subtext, c.width / 2 + 6, 92);
  } else {
    g.font = "700 44px system-ui, -apple-system, sans-serif";
    g.fillText(text, c.width / 2 + 6, 62);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(maxAnisotropy, 8);
  const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.55 });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, height), mat);

  const nE = tN, nN = -tE;
  mesh.position.set(midE + distOut * nE, centerY, -(midN + distOut * nN));
  // Face along outward normal (nE, 0, -nN) -> plane's +Z faces outward
  mesh.rotation.y = Math.atan2(nE, -nN);
  return mesh;
}

/** Find the best entrance edge on `ring` whose midpoint & outward normal point closest to `target`. */
function findFacingEdge(ring: Vec2[], targetE: number, targetN: number, minLen = 5.0) {
  let best = { idx: 0, midE: 0, midN: 0, tE: 1, tN: 0, len: 0, score: -Infinity };
  for (let i = 0; i < ring.length; i++) {
    const [x1, y1] = ring[i], [x2, y2] = ring[(i + 1) % ring.length];
    const dx = x2 - x1, dy = y2 - y1, len = Math.hypot(dx, dy);
    if (len < minLen) continue;
    const tE = dx / len, tN = dy / len;
    const nE = tN, nN = -tE;
    const midE = (x1 + x2) * 0.5, midN = (y1 + y2) * 0.5;
    const toE = targetE - midE, toN = targetN - midN;
    const d = Math.hypot(toE, toN) || 1;
    const align = (nE * toE + nN * toN) / d;
    const score = align * 2.0 - d * 0.008 + Math.min(len, 22) * 0.02;
    if (score > best.score) best = { idx: i, midE, midN, tE, tN, len, score };
  }
  return best;
}

// ---------- 1. Claudette Millar Hall (CMH) ----------

function buildCMH(b: Building, buckets: UWPBuckets, signs: THREE.Group, aniso: number): void {
  const parts = b.parts && b.parts.length >= 2 ? b.parts : [{ footprint: b.footprint, height: 4.8 }, { footprint: b.footprint, height: b.height }];
  const podium = parts[0].height < parts[1].height ? parts[0] : parts[1];
  const tower = parts[0].height >= parts[1].height ? parts[0] : parts[1];

  const podiumH = 5.2;
  const towerH = tower.height; // 46.6 m (12 storeys)

  const charcoal = new THREE.Color(0x42474e);
  const darkMetal = new THREE.Color(0x2f343b);
  const coolGray = new THREE.Color(0xcfd3d6);
  const offWhite = new THREE.Color(0xe5e3de);
  const uwGold = new THREE.Color(0xd9a82b);
  const plinthCol = new THREE.Color(0x4b4e54);
  const glassCol = new THREE.Color(0x3a566b);
  const lobbyGlass = new THREE.Color(0x52758a);
  const roofCol = new THREE.Color(0x6d7178);

  // Podium base + transparent ground-floor Market curtain wall (offset +0.04m to prevent z-fighting with tower)
  const podiumRing = offsetRing(podium.footprint, 0.04);
  addSolidWalls(buckets.panel, podiumRing, 0, podiumH, charcoal, 4.0, true);
  addFlatCap(buckets.roof, podiumRing, podiumH, roofCol);
  addParapet(buckets.trim, podiumRing, podiumH, 0.5, 0.35, darkMetal);
  addPerimeterBand(buckets.trim, podiumRing, 0, 0.55, 0.1, plinthCol);

  // Tall podium Market curtain-wall windows along all podium edges >= 3.5 m
  for (let i = 0; i < podiumRing.length; i++) {
    const [x1, y1] = podiumRing[i], [x2, y2] = podiumRing[(i + 1) % podiumRing.length];
    const dx = x2 - x1, dy = y2 - y1, len = Math.hypot(dx, dy);
    if (len < 3.5) continue;
    const tE = dx / len, tN = dy / len;
    const bays = Math.max(1, Math.floor((len - 1.2) / 3.0));
    const step = (len - 1.2) / bays;
    for (let k = 0; k < bays; k++) {
      const s = 0.6 + (k + 0.5) * step;
      addWindow3D(buckets, x1 + s * tE, y1 + s * tN, tE, tN, 0.7, podiumH - 0.65, step - 0.36, {
        frameCol: darkMetal,
        glassCol: lobbyGlass,
        cols: 2,
        hasTransom: true,
      });
    }
  }

  // 12-storey modern residential tower (contemporary gray + charcoal + off-white + gold accent)
  addSolidWalls(buckets.panel, tower.footprint, 0, towerH, coolGray, 4.4, true);
  addFlatCap(buckets.roof, tower.footprint, towerH, roofCol);
  addParapet(buckets.trim, tower.footprint, towerH, 0.75, 0.4, charcoal);
  addPerimeterBand(buckets.trim, tower.footprint, towerH - 0.5, towerH + 0.75, 0.18, charcoal);

  // Crisp 3D horizontal floor slab ribbons every floor from floor 2 to 12
  const floorH = 3.55;
  const numFloors = Math.floor((towerH - 5.2) / floorH);
  for (let fl = 0; fl <= numFloors; fl++) {
    const fy = 5.0 + fl * floorH;
    const isBand = fl % 3 === 0;
    addPerimeterBand(buckets.trim, tower.footprint, fy - 0.14, fy + (isBand ? 0.24 : 0.14), isBand ? 0.16 : 0.11, isBand ? offWhite : charcoal);
  }

  // 3D vertical architectural fins, UW gold corner accent strips, and recessed suite windows
  for (let i = 0; i < tower.footprint.length; i++) {
    const [x1, y1] = tower.footprint[i], [x2, y2] = tower.footprint[(i + 1) % tower.footprint.length];
    const dx = x2 - x1, dy = y2 - y1, len = Math.hypot(dx, dy);
    if (len < 3.0) continue;
    const tE = dx / len, tN = dy / len;

    // Corner charcoal pilasters
    buckets.trim.wallBox(x1 + 0.28 * tE, y1 + 0.28 * tN, tE, tN, 5.0, towerH, 0.26, 0, 0.18, charcoal);
    buckets.trim.wallBox(x2 - 0.28 * tE, y2 - 0.28 * tN, tE, tN, 5.0, towerH, 0.26, 0, 0.18, charcoal);

    // Subtle vertical UW gold architectural accent strip on prominent long facades
    if (len > 14 && i % 2 === 0) {
      buckets.trim.wallBox(x1 + 1.0 * tE, y1 + 1.0 * tN, tE, tN, 5.2, towerH - 0.4, 0.22, 0, 0.20, uwGold);
    }

    const usable = len - 1.4;
    const bays = Math.max(1, Math.floor(usable / 3.4));
    const step = usable / bays;
    for (let fl = 0; fl < numFloors; fl++) {
      const fy = 5.0 + fl * floorH;
      for (let k = 0; k < bays; k++) {
        const s = 0.7 + (k + 0.5) * step;
        const mx = x1 + s * tE, my = y1 + s * tN;
        addWindow3D(buckets, mx, my, tE, tN, fy + 0.75, fy + floorH - 0.55, Math.min(step - 0.55, 2.3), {
          frameCol: darkMetal,
          sillCol: offWhite,
          glassCol,
          cols: 2,
          hasTransom: true,
        });
      }
    }
  }

  // Stepped rooftop mechanical penthouse centered inside tower
  const ob = orientedBounds(tower.footprint);
  const [tcx, tcy] = centroid(tower.footprint);
  if (pointInRing(tcx, tcy, tower.footprint) && distToRing(tcx, tcy, tower.footprint) > 4.5) {
    buckets.panel.wallBox(tcx, tcy, ob.ux, ob.uy, towerH, towerH + 3.8, 6.5, -4.0, 4.0, charcoal, roofCol);
    buckets.trim.wallBox(tcx, tcy, ob.ux, ob.uy, towerH + 3.6, towerH + 4.1, 6.7, -4.2, 4.2, offWhite);
  }

  // Main entrance canopy + signage facing Eby Hall / UWP ring road (600, 10)
  const front = findFacingEdge(podiumRing, 600, 10, 6.0);
  addEntranceCanopy(buckets, front.midE, front.midN, front.tE, front.tN, Math.min(front.len - 1.5, 9.0), 2.8, 3.8, darkMetal, charcoal, lobbyGlass);
  signs.add(createSignPlaque(
    "CLAUDETTE MILLAR HALL",
    "CMH  •  THE MARKET",
    front.midE, front.midN, front.tE, front.tN,
    3.66, 2.86, 5.4, 1.15,
    "#262b31", "#f4f2ec", "#e2b234",
    aniso,
  ));
}

// ---------- 2. Beck Hall & Eby Hall (Twin 13-storey 1970s UWP towers) ----------

function buildTowerHall(
  b: Building,
  label: string,
  faceTarget: Vec2,
  buckets: UWPBuckets,
  signs: THREE.Group,
  aniso: number,
): void {
  const ring = b.footprint;
  const h = b.height; // 50.4 m (13 storeys)

  const brickCol = new THREE.Color(0xa66f56);
  const concreteCol = new THREE.Color(0xcfc8bc);
  const darkConcrete = new THREE.Color(0x88837b);
  const frameCol = new THREE.Color(0x3a3e44);
  const glassCol = new THREE.Color(0x354b5c);
  const lobbyGlass = new THREE.Color(0x4c6b7e);
  const roofCol = new THREE.Color(0x73767b);

  // Solid brick tower shaft + exposed concrete plinth
  addSolidWalls(buckets.brick, ring, 0.7, h, brickCol, 3.8, true);
  addPerimeterBand(buckets.trim, ring, 0, 0.75, 0.14, darkConcrete);
  addFlatCap(buckets.roof, ring, h, roofCol);
  addParapet(buckets.trim, ring, h, 0.85, 0.42, concreteCol);

  // Iconic horizontal exposed concrete floor slab bands on all 13 floors
  const floors = 13;
  const lobbyH = 4.2;
  const floorH = (h - lobbyH - 0.6) / (floors - 1);

  addPerimeterBand(buckets.trim, ring, lobbyH - 0.18, lobbyH + 0.24, 0.22, concreteCol);
  for (let fl = 1; fl < floors; fl++) {
    const fy = lobbyH + fl * floorH;
    addPerimeterBand(buckets.trim, ring, fy - 0.14, fy + 0.16, 0.18, concreteCol);
  }
  // Bold top concrete cornice band
  addPerimeterBand(buckets.trim, ring, h - 0.35, h + 0.25, 0.24, concreteCol);

  // Vertical concrete corner piers + uniform 3D dorm window grid across all 13 floors
  for (let i = 0; i < ring.length; i++) {
    const [x1, y1] = ring[i], [x2, y2] = ring[(i + 1) % ring.length];
    const dx = x2 - x1, dy = y2 - y1, len = Math.hypot(dx, dy);
    if (len < 2.6) continue;
    const tE = dx / len, tN = dy / len;

    // Vertical concrete structural ribs at corners
    buckets.trim.wallBox(x1 + 0.24 * tE, y1 + 0.24 * tN, tE, tN, 0.75, h, 0.22, 0, 0.14, concreteCol);
    buckets.trim.wallBox(x2 - 0.24 * tE, y2 - 0.24 * tN, tE, tN, 0.75, h, 0.22, 0, 0.14, concreteCol);

    if (len < 3.4) continue;
    const usable = len - 1.3;
    const bays = Math.max(1, Math.floor(usable / 3.4));
    const step = usable / bays;

    for (let fl = 0; fl < floors - 1; fl++) {
      const fy = lobbyH + fl * floorH;
      for (let k = 0; k < bays; k++) {
        const s = 0.65 + (k + 0.5) * step;
        addWindow3D(buckets, x1 + s * tE, y1 + s * tN, tE, tN, fy + 0.72, fy + floorH - 0.55, Math.min(step - 0.65, 2.25), {
          frameCol,
          sillCol: concreteCol,
          glassCol,
          cols: 2,
          hasTransom: false,
        });
      }
    }
  }

  // Iconic rooftop elevator / HVAC mechanical penthouse
  const ob = orientedBounds(ring);
  const [cx, cy] = centroid(ring);
  buckets.brick.wallBox(cx, cy, ob.ux, ob.uy, h, h + 4.4, 5.2, -4.4, 4.4, brickCol, roofCol);
  buckets.trim.wallBox(cx, cy, ob.ux, ob.uy, h + 4.2, h + 4.7, 5.45, -4.65, 4.65, concreteCol);

  // Ground-floor entrance canopy + plaque facing Grand Commons / UWP plaza
  const front = findFacingEdge(ring, faceTarget[0], faceTarget[1], 8.0);
  addEntranceCanopy(buckets, front.midE, front.midN, front.tE, front.tN, Math.min(front.len - 2.0, 7.2), 2.5, 3.6, concreteCol, frameCol, lobbyGlass);
  signs.add(createSignPlaque(
    label,
    "UNIVERSITY OF WATERLOO PLACE",
    front.midE, front.midN, front.tE, front.tN,
    3.52, 2.55, 4.4, 1.0,
    "#3a3734", "#f5f1e8", "#d4a843",
    aniso,
  ));
}

// ---------- 3. UW Place Grand Commons ----------

function buildGrandCommons(b: Building, buckets: UWPBuckets, signs: THREE.Group, aniso: number): void {
  const ring = b.footprint;
  const h = 5.2; // crisp tall single-storey commons

  const brickCol = new THREE.Color(0xa86f56);
  const fasciaCol = new THREE.Color(0x3a3634);
  const trimCol = new THREE.Color(0xd2cbc0);
  const glassCol = new THREE.Color(0x4b6e82);
  const roofCol = new THREE.Color(0x6d7076);

  addSolidWalls(buckets.brick, ring, 0.5, h - 0.85, brickCol, 3.6, true);
  addPerimeterBand(buckets.trim, ring, 0, 0.55, 0.12, new THREE.Color(0x7c7871));
  addFlatCap(buckets.roof, ring, h, roofCol);

  // Deep overhanging dark fascia eaves around the entire Grand Commons
  addPerimeterBand(buckets.trim, ring, h - 0.9, h + 0.15, 0.65, fasciaCol, roofCol);
  addPerimeterBand(buckets.trim, ring, h + 0.05, h + 0.22, 0.70, trimCol);

  // Generous glazed commons walls + exterior brick/steel columns on long faces
  for (let i = 0; i < ring.length; i++) {
    const [x1, y1] = ring[i], [x2, y2] = ring[(i + 1) % ring.length];
    const dx = x2 - x1, dy = y2 - y1, len = Math.hypot(dx, dy);
    if (len < 3.6) continue;
    const tE = dx / len, tN = dy / len;
    const bays = Math.max(1, Math.floor((len - 1.2) / 3.2));
    const step = (len - 1.2) / bays;
    for (let k = 0; k < bays; k++) {
      const s = 0.6 + (k + 0.5) * step;
      addWindow3D(buckets, x1 + s * tE, y1 + s * tN, tE, tN, 0.65, h - 1.05, step - 0.45, {
        frameCol: fasciaCol,
        sillCol: trimCol,
        glassCol,
        cols: 2,
        hasTransom: true,
      });
    }
  }

  // Entrance sign facing CMH / south-west plaza
  const front = findFacingEdge(ring, 585, -10, 6.0);
  signs.add(createSignPlaque(
    "UW PLACE COMMONS",
    "RESIDENCE FRONT DESK",
    front.midE, front.midN, front.tE, front.tN,
    h - 0.38, 0.70, 4.8, 0.95,
    "#2f2c2a", "#f5f1e8", "#d4a843",
    aniso,
  ));
}

// ---------- 4. The 4 UWP Courts (Wilmot, Wellesley, Waterloo, Woolwich) ----------

function buildUWPCourt(b: Building, idx: number, buckets: UWPBuckets, signs: THREE.Group, aniso: number): void {
  const ring = b.footprint;
  const h = b.height; // 12.4 m (3 storeys)
  const [cx, cy] = centroid(ring);

  // Subtle warm brick variation across the 4 courts so they feel cohesive yet distinct
  const brickPalette = [0xa86c52, 0xb07458, 0xa26850, 0xac7155];
  const brickCol = new THREE.Color(brickPalette[idx % brickPalette.length]);
  const plinthCol = new THREE.Color(0x76726b);
  const concreteCol = new THREE.Color(0xd5cec2);
  const fasciaCol = new THREE.Color(0x463d38); // classic UWP dark bronze/charcoal roof fascia
  const frameCol = new THREE.Color(0x3a3e44);
  const glassCol = new THREE.Color(0x385063);
  const doorGlass = new THREE.Color(0x4f7185);
  const roofCol = new THREE.Color(0x6e7176);

  const floors = 3;
  const plinthH = 0.65;
  const fasciaH = 0.95;
  const floorH = (h - plinthH - fasciaH) / floors;

  // Brick walls + stone plinth + flat roof
  addSolidWalls(buckets.brick, ring, plinthH - 0.04, h - fasciaH + 0.05, brickCol, 3.6, true);
  addPerimeterBand(buckets.trim, ring, 0, plinthH, 0.11, plinthCol);
  addFlatCap(buckets.roof, ring, h, roofCol);

  // Signature UWP horizontal concrete floor slab bands between the 3 storeys
  for (let fl = 1; fl < floors; fl++) {
    const fy = plinthH + fl * floorH;
    addPerimeterBand(buckets.trim, ring, fy - 0.12, fy + 0.12, 0.14, concreteCol);
  }

  // Signature UWP chunky dark-bronze overhanging top roof fascia + coping
  addPerimeterBand(buckets.trim, ring, h - fasciaH, h, 0.34, fasciaCol, roofCol);
  addParapet(buckets.trim, ring, h, 0.35, 0.28, concreteCol);

  // 3D windows on suite walls + courtyard entry overhangs on recessed entrance alcoves
  let signPlaced = false;
  let bestSignEdge = { midE: cx, midN: cy, tE: 1, tN: 0, score: -Infinity };

  for (let i = 0; i < ring.length; i++) {
    const [x1, y1] = ring[i], [x2, y2] = ring[(i + 1) % ring.length];
    const dx = x2 - x1, dy = y2 - y1, len = Math.hypot(dx, dy);
    if (len < 2.2) continue;

    const tE = dx / len, tN = dy / len;
    const nE = tN, nN = -tE;
    const midE = (x1 + x2) * 0.5, midN = (y1 + y2) * 0.5;

    // Does this wall face inward toward the court's central green courtyard?
    const toCenterE = cx - midE, toCenterN = cy - midN;
    const distC = Math.hypot(toCenterE, toCenterN) || 1;
    const facesCourtyard = (nE * toCenterE + nN * toCenterN) / distC > 0.35;

    if (!facesCourtyard && len > 8 && len > bestSignEdge.score) {
      bestSignEdge = { midE, midN, tE, tN, score: len };
    }

    // Courtyard stairwell/entry alcove doors (short recessed segments 2.8-5.6m facing the courtyard)
    const isEntryAlcove = facesCourtyard && len >= 2.8 && len <= 5.6;
    if (isEntryAlcove) {
      addEntranceCanopy(buckets, midE, midN, tE, tN, Math.min(len - 0.4, 3.2), 1.5, 2.9, fasciaCol, frameCol, doorGlass);
      // Upper-floor stairwell vertical windows above the entry door
      for (let fl = 1; fl < floors; fl++) {
        const fy = plinthH + fl * floorH;
        addWindow3D(buckets, midE, midN, tE, tN, fy + 0.55, fy + floorH - 0.45, Math.min(len - 1.1, 1.8), {
          frameCol,
          sillCol: concreteCol,
          glassCol,
          cols: 2,
          hasTransom: true,
        });
      }
      continue;
    }

    // Standard townhouse suite facade: repeating 3D punched windows with concrete sills across all 3 storeys
    if (len < 2.8) continue;
    const usable = len - 1.1;
    const bays = Math.max(1, Math.floor(usable / 3.4));
    const step = usable / bays;
    const winW = Math.min(step - 0.7, 2.15);

    for (let fl = 0; fl < floors; fl++) {
      const fy = plinthH + fl * floorH;
      for (let k = 0; k < bays; k++) {
        const s = 0.55 + (k + 0.5) * step;
        addWindow3D(buckets, x1 + s * tE, y1 + s * tN, tE, tN, fy + 0.7, fy + floorH - 0.52, winW, {
          frameCol,
          sillCol: concreteCol,
          glassCol,
          cols: 2,
          hasTransom: false,
        });
      }
    }
  }

  // Mount crisp UWP Court entrance sign on prominent exterior face
  if (bestSignEdge.score > 0 && b.name) {
    signPlaced = true;
    signs.add(createSignPlaque(
      b.name.toUpperCase(),
      "UW PLACE",
      bestSignEdge.midE, bestSignEdge.midN, bestSignEdge.tE, bestSignEdge.tN,
      h - fasciaH * 0.5, 0.39, 4.4, 0.88,
      "#36302d", "#f5f1e8", "#d4a843",
      aniso,
    ));
  }
  void signPlaced;
}

// ---------- 5. UWP Courtyards: Trees, Lamp Posts, Benches, Bike Racks ----------

function buildUWPProps(
  world: WorldData,
  uwpBuildings: Building[],
  buckets: UWPBuckets,
): void {
  const rand = rng(772026);

  // Collect nearby buildings & paths in UWP zone for strict clearance checks
  const minE = 430, maxE = 840, minN = -130, maxN = 175;
  const nearBuildings = world.buildings.filter((b) => {
    const [cx, cy] = centroid(b.footprint);
    return cx >= minE - 60 && cx <= maxE + 60 && cy >= minN - 60 && cy <= maxN + 60;
  });
  const nearPaths: Path[] = world.paths.filter((p) =>
    p.points.some(([x, y]) => x >= minE - 30 && x <= maxE + 30 && y >= minN - 30 && y <= maxN + 30),
  );

  const isClear = (e: number, n: number, bldgClear: number, pathClear: number): boolean => {
    for (const b of nearBuildings) {
      if (pointInRing(e, n, b.footprint) || distToRing(e, n, b.footprint) < bldgClear) return false;
    }
    for (const p of nearPaths) {
      const clear = p.kind === "road" ? pathClear + 3.2 : pathClear;
      if (distToPolyline(e, n, p.points) < clear) return false;
    }
    return true;
  };

  const trunkCol = new THREE.Color(0x634b38);
  const foliagePalette = [
    new THREE.Color(0x4b773c),
    new THREE.Color(0x5a8644),
    new THREE.Color(0x3f6b35),
    new THREE.Color(0x6c9049),
    new THREE.Color(0x8a8742), // subtle warm olive accent
  ];

  const placedTrees: Vec2[] = [];
  const tryPlaceTree = (e: number, n: number, minTreeSpacing = 9.0): boolean => {
    if (!isClear(e, n, 4.6, 2.8)) return false;
    for (const [te, tn] of placedTrees) {
      if (Math.hypot(e - te, n - tn) < minTreeSpacing) return false;
    }
    placedTrees.push([e, n]);

    const scale = 0.85 + rand() * 0.55;
    const trunkH = 2.6 * scale;
    buckets.trim.prism(e, n, 0, trunkH, 0.22 * scale, 0.14 * scale, 6, trunkCol, false);

    const baseCol = foliagePalette[Math.floor(rand() * foliagePalette.length)];
    // Multi-cluster Stanford-style painterly low-poly canopy
    const rMain = 2.4 * scale;
    buckets.foliage.canopyBlob(e, trunkH + rMain * 0.85, n, rMain, rMain * 0.82, rMain, baseCol);
    const subCount = 2 + Math.floor(rand() * 2);
    for (let k = 0; k < subCount; k++) {
      const ang = (k / subCount) * Math.PI * 2 + rand() * 0.8;
      const dist = rMain * (0.45 + rand() * 0.25);
      const sr = rMain * (0.58 + rand() * 0.2);
      buckets.foliage.canopyBlob(
        e + Math.cos(ang) * dist,
        trunkH + rMain * (0.55 + rand() * 0.55),
        n + Math.sin(ang) * dist,
        sr, sr * 0.78, sr,
        baseCol.clone().offsetHSL((rand() - 0.5) * 0.03, 0, (rand() - 0.5) * 0.08),
      );
    }
    return true;
  };

  // 1. Seed trees inside each of the 4 UWP Court courtyards + central UWP green quad + CMH perimeter
  const courtZones: { c: Vec2; radius: number; target: number }[] = [];
  for (const b of uwpBuildings) {
    if (COURT_IDS.has(b.id)) courtZones.push({ c: centroid(b.footprint), radius: 34, target: 11 });
  }
  // Central green lawn east of Beck Hall (visible as the green square in the UWP map!) + CMH green
  courtZones.push({ c: [705, 58], radius: 28, target: 12 });
  courtZones.push({ c: [615, -18], radius: 36, target: 10 });
  courtZones.push({ c: [535, -35], radius: 38, target: 10 });

  for (const zone of courtZones) {
    let placed = 0;
    for (let tries = 0; tries < 140 && placed < zone.target; tries++) {
      const ang = rand() * Math.PI * 2;
      const rad = Math.sqrt(rand()) * zone.radius;
      if (tryPlaceTree(zone.c[0] + Math.cos(ang) * rad, zone.c[1] + Math.sin(ang) * rad, 8.5)) {
        placed++;
      }
    }
  }

  // 2. Campus lamp posts & benches along UWP footways
  const poleCol = new THREE.Color(0x2f3439);
  const warmGlow = new THREE.Color(0xfff0be);
  const woodCol = new THREE.Color(0x8e6140);
  const placedLamps: Vec2[] = [];
  const placedBenches: Vec2[] = [];

  for (const p of nearPaths) {
    if (p.kind !== "footway") continue;
    for (let i = 0; i < p.points.length - 1; i++) {
      const [x1, y1] = p.points[i], [x2, y2] = p.points[i + 1];
      const dx = x2 - x1, dy = y2 - y1, len = Math.hypot(dx, dy);
      if (len < 6) continue;
      const midE = (x1 + x2) * 0.5, midN = (y1 + y2) * 0.5;
      if (midE < minE + 25 || midE > maxE - 25 || midN < minN + 20 || midN > maxN - 20) continue;

      const tE = dx / len, tN = dy / len;
      const nE = tN, nN = -tE;
      const side = i % 2 === 0 ? 1 : -1;
      const lx = midE + nE * 2.1 * side, ly = midN + nN * 2.1 * side;

      // Lamp post every ~26 m
      if (placedLamps.every(([e, n]) => Math.hypot(e - lx, n - ly) > 24) && isClear(lx, ly, 2.2, 1.5)) {
        placedLamps.push([lx, ly]);
        buckets.trim.prism(lx, ly, 0, 3.7, 0.08, 0.055, 6, poleCol, false);
        buckets.trim.prism(lx, ly, 0, 0.45, 0.14, 0.11, 6, poleCol, true);
        buckets.glow.prism(lx, ly, 3.65, 3.92, 0.16, 0.18, 6, warmGlow, true);
        buckets.trim.prism(lx, ly, 3.92, 4.04, 0.34, 0.14, 6, poleCol, true);
      }

      // Wooden bench beside courtyard walkways every ~34 m
      const bx = midE - nE * 2.2 * side, by = midN - nN * 2.2 * side;
      if (placedBenches.every(([e, n]) => Math.hypot(e - bx, n - by) > 32) && isClear(bx, by, 2.4, 1.5)) {
        placedBenches.push([bx, by]);
        // Seat & backrest aligned along the walkway
        buckets.trim.wallBox(bx, by, tE, tN, 0.42, 0.50, 0.85, -0.24, 0.24, woodCol);
        buckets.trim.wallBox(bx, by, tE, tN, 0.54, 0.86, 0.85, -0.24 * side - 0.04, -0.24 * side + 0.04, woodCol);
        for (const s of [-0.68, 0.68]) {
          buckets.trim.wallBox(bx + s * tE, by + s * tN, tE, tN, 0, 0.44, 0.06, -0.22, 0.22, poleCol);
        }
      }
    }
  }
}

// ---------- Subtle procedural materials for UWP masonry & panels ----------

function createSubtleBrickTexture(aniso: number): THREE.CanvasTexture {
  const S = 256;
  const c = document.createElement("canvas");
  c.width = c.height = S;
  const g = c.getContext("2d")!;
  const rand = rng(1970);

  // Neutral-light brick pattern so vertex colors control the warm brick hue cleanly
  g.fillStyle = "#cfc8be";
  g.fillRect(0, 0, S, S);
  const rows = 24, cols = 8;
  const bh = S / rows, bw = S / cols;
  for (let r = 0; r < rows; r++) {
    const off = (r % 2) * (bw * 0.5);
    for (let col = -1; col <= cols; col++) {
      const v = Math.round(234 + (rand() - 0.5) * 26);
      g.fillStyle = `rgb(${v},${v - 4},${v - 8})`;
      g.fillRect(col * bw + off + 1.2, r * bh + 1.2, bw - 2.4, bh - 2.4);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(aniso, 8);
  return tex;
}

function createSubtlePanelTexture(aniso: number): THREE.CanvasTexture {
  const S = 256;
  const c = document.createElement("canvas");
  c.width = c.height = S;
  const g = c.getContext("2d")!;
  const rand = rng(2017);

  g.fillStyle = "#e8e8e8";
  g.fillRect(0, 0, S, S);
  const step = 64;
  for (let y = 0; y < S; y += step) {
    for (let x = 0; x < S; x += step) {
      const v = Math.round(240 + (rand() - 0.5) * 14);
      g.fillStyle = `rgb(${v},${v},${v})`;
      g.fillRect(x + 1, y + 1, step - 2, step - 2);
      g.strokeStyle = "rgba(80, 84, 90, 0.22)";
      g.lineWidth = 2;
      g.strokeRect(x + 1, y + 1, step - 2, step - 2);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(aniso, 8);
  return tex;
}

function createGlassSheenTexture(aniso: number): THREE.CanvasTexture {
  const S = 128;
  const c = document.createElement("canvas");
  c.width = c.height = S;
  const g = c.getContext("2d")!;
  const grad = g.createLinearGradient(0, 0, 0, S);
  grad.addColorStop(0, "#ffffff");
  grad.addColorStop(1, "#a6bccf");
  g.fillStyle = grad;
  g.fillRect(0, 0, S, S);
  // Crisp diagonal sky reflection band
  g.fillStyle = "rgba(255, 255, 255, 0.26)";
  g.beginPath();
  g.moveTo(-20, S * 0.78);
  g.lineTo(S * 0.85, -10);
  g.lineTo(S * 1.15, -10);
  g.lineTo(10, S * 1.02);
  g.closePath();
  g.fill();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(aniso, 8);
  return tex;
}

// ---------- Entry point ----------

export function buildUWPLandmarks(
  world: WorldData,
  maxAnisotropy = 8,
): { group: THREE.Group; handledIds: Set<string> } {
  const handledIds = new Set<string>(Object.values(UWP_IDS));
  const byId = new Map<string, Building>();
  for (const b of world.buildings) {
    if (handledIds.has(b.id)) byId.set(b.id, b);
  }

  const buckets: UWPBuckets = {
    brick: new Accum(),
    panel: new Accum(),
    trim: new Accum(),
    glass: new Accum(),
    roof: new Accum(),
    foliage: new Accum(),
    glow: new Accum(),
  };
  const signs = new THREE.Group();
  signs.name = "uwp-signs";

  const cmh = byId.get(UWP_IDS.cmh);
  if (cmh) buildCMH(cmh, buckets, signs, maxAnisotropy);

  const eby = byId.get(UWP_IDS.eby);
  if (eby) buildTowerHall(eby, "EBY HALL", [633, 23], buckets, signs, maxAnisotropy);

  const beck = byId.get(UWP_IDS.beck);
  if (beck) buildTowerHall(beck, "BECK HALL", [633, 23], buckets, signs, maxAnisotropy);

  const commons = byId.get(UWP_IDS.grandCommons);
  if (commons) buildGrandCommons(commons, buckets, signs, maxAnisotropy);

  const courtOrder = [UWP_IDS.wilmot, UWP_IDS.wellesley, UWP_IDS.waterloo, UWP_IDS.woolwich];
  courtOrder.forEach((id, idx) => {
    const court = byId.get(id);
    if (court) buildUWPCourt(court, idx, buckets, signs, maxAnisotropy);
  });

  buildUWPProps(world, [...byId.values()], buckets);

  const group = new THREE.Group();
  group.name = "uwp-dorms-district";

  const mats: Record<keyof UWPBuckets, THREE.Material> = {
    brick: new THREE.MeshStandardMaterial({
      map: createSubtleBrickTexture(maxAnisotropy),
      roughness: 0.92,
      vertexColors: true,
    }),
    panel: new THREE.MeshStandardMaterial({
      map: createSubtlePanelTexture(maxAnisotropy),
      roughness: 0.82,
      metalness: 0.06,
      vertexColors: true,
    }),
    trim: new THREE.MeshStandardMaterial({
      roughness: 0.86,
      metalness: 0.05,
      vertexColors: true,
    }),
    glass: new THREE.MeshStandardMaterial({
      map: createGlassSheenTexture(maxAnisotropy),
      roughness: 0.24,
      metalness: 0.26,
      vertexColors: true,
    }),
    roof: new THREE.MeshStandardMaterial({
      roughness: 0.95,
      vertexColors: true,
    }),
    foliage: new THREE.MeshStandardMaterial({
      roughness: 0.9,
      flatShading: true,
      vertexColors: true,
    }),
    glow: new THREE.MeshStandardMaterial({
      emissive: new THREE.Color(0xffe6a8),
      emissiveIntensity: 0.75,
      roughness: 0.4,
      vertexColors: true,
    }),
  };

  for (const key of Object.keys(buckets) as (keyof UWPBuckets)[]) {
    const geo = buckets[key].toGeometry();
    if (!geo) continue;
    const mesh = new THREE.Mesh(geo, mats[key]);
    mesh.name = `uwp-${key}`;
    mesh.castShadow = key !== "glow";
    mesh.receiveShadow = true;
    group.add(mesh);
  }
  group.add(signs);

  // Only return IDs that actually existed in world.json
  return { group, handledIds: new Set(byId.keys()) };
}
