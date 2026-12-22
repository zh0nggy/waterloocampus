import { districtLot } from "../districtPaving";
import { residences, type ResidenceFrontage } from "../a01Access";
import type { Obstacle } from "../collision";
import { onA01Approach } from "./a01Frontages";
import * as THREE from "three";
import type { Building, Entrance, ParkingLot, Path, Vec2, WorldData } from "@wc/shared";
import { forEachCurbRun, isAnyRoad, isWalkway, pathHalfWidth, MASK_ALL_PATHS, MASK_ANY_ROAD, type PavementIndex } from "../pavement";
import { Terrain } from "../terrain";
import { forEachConformalTri } from "../conformal";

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

const COURT_LOBBIES: Record<string, ResidenceFrontage[]> = {
  [UWP_IDS.wilmot]: [residences.wilmotNorth, residences.wilmotSouth],
  [UWP_IDS.wellesley]: [residences.wellesleyNorth, residences.wellesleySouth],
  [UWP_IDS.waterloo]: [residences.waterlooNorth, residences.waterlooSouth],
  [UWP_IDS.woolwich]: [residences.woolwichNorth, residences.woolwichSouth],
};

const COURT_BALCONIES: Record<string, Vec2[]> = {
  [UWP_IDS.woolwich]: [[768.4, -19.8], [759.9, 50.65]], // hcSTN_p-HtmkgGCI7fYLzQ (May 2025), HIDPwsFpGSQ6e9cG74qfPg (Oct 2018)
  [UWP_IDS.wilmot]: [[485.5, 48.0], [485.36, 91.62]], // 7ioexHZXpFA4f4SS31qU-w, u6Tzu25GsaWDCsqcgHSxzQ
  [UWP_IDS.waterloo]: [[695.15, -50.1]], // N3rVva3gjwgc-hI6I0I14Q
};

// Google satellite and October 2020 Street View. These are paved service courts, not parking stalls.
// Use the same outlines for surface rendering and vegetation exclusions.
export const SERVICE_APRONS: Vec2[][] = [
  // CMH receiving court, Ui4XWFSWz3VkU7vsdcC4zg
  // Follow the two sidewalk centrelines back from the crossing. The
  // concrete owns the shared edge on either side of the turning space.
  [[597.66,-64.22],[615.16,-69.45],[615.16,-59.24],[615.29,-52.59],[614.41,-50.55],[608.47,-50.55]],
  // CMH loading lane between the brick podium and Eby, zoEFVN-_kgKbt_5FC5Pa7A
  [[566,25],[575,13],[594,-9],[598,-6],[577,21],[571,27]],
];
export const CMH_PLAZA: Vec2[] = [
  [528.55, -14.35], [552.9, -33.86], [564.15, -19.81], [539.8, -0.31],
];

// Double-loaded rows between the four service aisles north of Woolwich (Google satellite,
// 43.4705 + 85/110540, -80.543 + 754/80770, zoom 19). End setbacks keep cross-aisles open.
const WOOLWICH_ROWS: [Vec2, Vec2][] = [
  [[722.43, 96.23], [752.26, 60.19]],
  [[738.94, 106.13], [766.86, 71.64]],
  [[754.29, 115.53], [780.63, 82.71]],
];

export function inUwpServiceCourt(e: number, n: number): boolean {
  return e >= 491 && e <= 689 && n >= -70 && n <= 126 &&
    SERVICE_APRONS.some(ring => pointInRing(e, n, ring));
}

/** White-painted panel sections on Court walls: [startE, startN, endE, endN] along the wall (Woolwich S, 2025-05). */
const COURT_WHITE_PANELS: Record<string, [number, number, number, number][]> = {
  [UWP_IDS.waterloo]: [[693.80, -48.50, 697.29, -45.30]], // return beside stacked balconies
  [UWP_IDS.woolwich]: [[770.6, -18.1, 776.0, -13.7]],
};

// Bay sequences measured along the original CCW footprint edges, before
// splitting the wings at the grade break (UniversityPlace / UWPCourts,
// c237f94). Each line covers ten edges. Uppercase starts above a lobby,
// n = stair light, s = paired sash, w = wide sash, dash = blank return.
// Fit the repeats to the local walls, which differ slightly at the corners.
const COURT_BAYS: Record<string, string[]> = {
  [UWP_IDS.wilmot]: [
    "sswss ss s - ss n - sssswss - n",
    "ss sssws - n sswss ss n - sw ss",
    "swsss ss s - swssss ssswss s - - sssws",
    "s n - sswsss S SWS - SWss s -",
    "- ssssws ssswss swss - ssswss - n ss sswssswsssn",
    "- - S SWS S wsss s s - swssss",
    "sswssss n -",
  ].join(" ").split(" "),
  [UWP_IDS.wellesley]: [
    "swssss - n ss sswss s sws n s ss",
    "ssw ss n - sswss ss n - sssswss -",
    "ss - - - n ss ssws s - n",
    "sssswss swssss - n s swSS S SSW - S",
    "- ssw ssss ss n - sssswss ssws sssswss swssss",
    "- s - ssws - SSW S ssswss - n",
    "ss sswss - s sssswss",
  ].join(" ").split(" "),
  [UWP_IDS.waterloo]: [
    "ssswss - n ss sswss swss - s - ssws",
    "- swss n sswss ss n - sssswss n -",
    "ss - s s sswss - n sssswss ssssws -",
    "s n swss - SSWS - - nssnssws ss n",
    "- sssswss swss sssswss ssssws - s - ssWS -",
    "SSW S sswss - n ss sswss - n sssswss",
  ].join(" ").split(" "),
  [UWP_IDS.woolwich]: [
    "- n ss swss nS SSWS WS - swsssswss -",
    "s - swsss swss sssswss sswss - s - ssWS",
    "- SSS WS sswss - n - sswss - n",
    "sssswss ssswss - n - sswss swss - s ss",
    "ssw ss nn - sswss ss n - sswsss -",
    "ss - - n ss sswss - n sswss sssws",
  ].join(" ").split(" "),
};

type TreeKind = "pine" | "spruce" | "columnar" | "broad" | "young";

/**
 * Real tree positions. `sv` trees were located by casting a ray from the Street View camera through the
 * trunk base in each photo onto the terrain (hits within 40 m only); `osm` trees are OSM natural=tree nodes.
 * Height is the visible top in the photo where it was in frame, otherwise a typical height for the kind.
 */
const UWP_TREES: { e: number; n: number; kind: TreeKind; h: number; src: "sv" | "osm" }[] = [
  { e: 588.1, n: -48.5, kind: "young", h: 4.2, src: "sv" },     // CMH SE service yard bed (pano Ui4XWFSWz3VkU7vsdcC4zg)
  // A01 Google satellite crown centres, checked against 2020-10 and 2025-05 Street View.
  { e: 580, n: 32, kind: "broad", h: 8, src: "sv" }, // HUL7Ak7-qeP84SqOtfUZJA
  { e: 681, n: 10, kind: "broad", h: 12, src: "sv" }, // HH0N88qq3tKUQGG3USmFHA
  { e: 697, n: -42, kind: "columnar", h: 17, src: "sv" }, // N3rVva3gjwgc-hI6I0I14Q
  { e: 775, n: -23, kind: "broad", h: 11, src: "sv" }, // rPVhwSO0b0qtuyhQD3TYvg
  { e: 758, n: -30, kind: "spruce", h: 13, src: "sv" },
  { e: 768, n: -29, kind: "broad", h: 10, src: "sv" },
  { e: 700, n: 85, kind: "pine", h: 15, src: "sv" }, // Sg8y7TPZ1oOaIYmPp506jw
  { e: 709, n: 74, kind: "pine", h: 13, src: "sv" },
  { e: 717, n: 63, kind: "broad", h: 12, src: "sv" },
  { e: 684, n: 72, kind: "pine", h: 14, src: "sv" },
  { e: 679, n: 78, kind: "pine", h: 13, src: "sv" },
  { e: 713, n: 102, kind: "broad", h: 14, src: "sv" }, // HIDPwsFpGSQ6e9cG74qfPg
  { e: 727, n: 105, kind: "broad", h: 13, src: "sv" },
  { e: 739, n: 111, kind: "pine", h: 14, src: "sv" },
  { e: 749, n: 119, kind: "broad", h: 13, src: "sv" },
  { e: 567, n: 157, kind: "broad", h: 12, src: "sv" }, // g3Nk29uDCdHdP6wyT-a7JQ
  { e: 581, n: 162, kind: "broad", h: 13, src: "sv" },
  { e: 698.0, n: -78.3, kind: "columnar", h: 18, src: "sv" },   // Waterloo SE lot edge (pano rVyricqNIj9dJRUnUxJ9iw)
  { e: 711.1, n: -84.2, kind: "pine", h: 12.5, src: "sv" },
  { e: 715.3, n: -76.2, kind: "pine", h: 13.4, src: "sv" },
  { e: 795.8, n: -20.5, kind: "columnar", h: 15.8, src: "sv" }, // Woolwich S lawn (pano hcSTN_p-HtmkgGCI7fYLzQ)
  { e: 803.2, n: -18.8, kind: "broad", h: 5.5, src: "sv" },
  { e: 611.9, n: -31.0, kind: "pine", h: 17, src: "sv" },       // CMH SE / Waterloo W lawn (pano Ui4XWFSWz3VkU7vsdcC4zg)
  { e: 620.5, n: -28.9, kind: "pine", h: 17, src: "sv" },
  { e: 494.5, n: 30.8, kind: "broad", h: 7.6, src: "sv" },      // Wilmot SW lawn (pano 7ioexHZXpFA4f4SS31qU-w)
  { e: 500.9, n: 28.3, kind: "broad", h: 8.4, src: "sv" },
  { e: 544.6, n: 114.9, kind: "pine", h: 12, src: "sv" },       // Wellesley W walk (pano xZm8TLdGNMXX_8VnPMQpVQ)
  { e: 545.7, n: 123.5, kind: "pine", h: 12, src: "sv" },
  { e: 716.7, n: 12.2, kind: "pine", h: 15, src: "sv" },        // Woolwich W lawn (pano 9c8rcBaQn0m4wICw773a9A)
  { e: 736.5, n: -13.6, kind: "pine", h: 13.8, src: "sv" },
  { e: 735.9, n: -21.8, kind: "pine", h: 11.2, src: "sv" },
  { e: 784.5, n: 51.0, kind: "spruce", h: 14, src: "sv" },      // Woolwich NE lot island (pano twY4gpJKhbZa-qIGA2gSdA)
  { e: 751.6, n: 50.6, kind: "pine", h: 13, src: "sv" },        // Woolwich N lawn (pano kjXdC4dGMy54ykiOAOS3qw)
  { e: 747.2, n: 39.5, kind: "broad", h: 10.6, src: "sv" },
  { e: 758.4, n: 55.7, kind: "pine", h: 13, src: "sv" },
  // Wilmot North parking verge, October 2020, qKtJYqSaHUK-5of7pj9m2w and zyFfrEZErojdso82iIo2dA
  { e: 510.4, n: 114.2, kind: "spruce", h: 11.4, src: "sv" },
  { e: 513.4, n: 116.2, kind: "pine", h: 12.8, src: "sv" },
  { e: 493.6, n: 104.4, kind: "pine", h: 10.4, src: "sv" },
  { e: 526.5, n: 105.7, kind: "pine", h: 15, src: "sv" },       // Wilmot N (pano ys1fZIEkMOKD-J6O-89g0g)
  { e: 690.7, n: 33.1, kind: "broad", h: 9, src: "osm" },
  { e: 677.7, n: 48.5, kind: "broad", h: 9, src: "osm" },
  { e: 432.9, n: 1.4, kind: "broad", h: 9, src: "osm" },
  { e: 434.9, n: 55.5, kind: "broad", h: 9, src: "osm" },
  { e: 433.8, n: 46.3, kind: "broad", h: 9, src: "osm" },
  { e: 458.5, n: 62.7, kind: "broad", h: 9, src: "osm" },
  { e: 462.6, n: 57.0, kind: "broad", h: 9, src: "osm" },
  { e: 580.1, n: 74.6, kind: "broad", h: 9, src: "osm" },
  { e: 582.0, n: 65.3, kind: "broad", h: 9, src: "osm" },
  { e: 549.6, n: 67.5, kind: "broad", h: 9, src: "osm" },
  { e: 561.6, n: 54.9, kind: "broad", h: 9, src: "osm" },
  { e: 541.4, n: 48.1, kind: "broad", h: 9, src: "osm" },
  { e: 602.1, n: 53.3, kind: "broad", h: 9, src: "osm" },
];

// Bounding box of UWP dorms + parking lots (local campus metres)
const UWP_MIN_E = 430, UWP_MAX_E = 850, UWP_MIN_N = -125, UWP_MAX_N = 180;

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
  /** Optional vertical datum offset added to every emitted vertex (used to anchor whole buildings cleanly). */
  yOffset = 0;

  v(
    x: number, y: number, z: number,
    nx: number, ny: number, nz: number,
    u: number, v: number,
    r: number, g: number, b: number,
  ): void {
    this.pos.push(x, y + this.yOffset, z);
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

  smoothTri(
    a: [number, number, number],
    b: [number, number, number],
    c: [number, number, number],
    na: [number, number, number],
    nb: [number, number, number],
    nc: [number, number, number],
    col: THREE.Color,
    ua: [number, number] = [0, 0],
    ub: [number, number] = [1, 0],
    uc: [number, number] = [0, 1],
  ): void {
    const abx = b[0] - a[0], abz = b[2] - a[2];
    const acx = c[0] - a[0], acz = c[2] - a[2];
    if (Math.abs(abx * acz - abz * acx) < 1e-6) return;
    this.v(a[0], a[1], a[2], na[0], na[1], na[2], ua[0], ua[1], col.r, col.g, col.b);
    this.v(b[0], b[1], b[2], nb[0], nb[1], nb[2], ub[0], ub[1], col.r, col.g, col.b);
    this.v(c[0], c[1], c[2], nc[0], nc[1], nc[2], uc[0], uc[1], col.r, col.g, col.b);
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
   * Push a 3D box aligned to a horizontal tangent `(tE, tN)` and outward normal `(nE, nN) = (tN, -tE)`.
   * Extends `[-halfW, +halfW]` along tangent, `[y0, y1]` vertically, `[d0, d1]` along outward normal.
   */
  wallBox(
    midE: number, midN: number,
    tE: number, tN: number,
    y0: number, y1: number,
    halfW: number,
    d0: number, d1: number,
    col: THREE.Color,
    topCol: THREE.Color = col,
    gradeS = 0, gradeD = 0,
  ): void {
    const nE = tN, nN = -tE;
    const pt = (s: number, d: number, y: number): [number, number, number] => [
      midE + s * tE + d * nE,
      y + s * gradeS + d * gradeD,
      -(midN + s * tN + d * nN),
    ];
    const f0 = pt(-halfW, d1, y0), f1 = pt(halfW, d1, y0), f2 = pt(halfW, d1, y1), f3 = pt(-halfW, d1, y1);
    const b0 = pt(-halfW, d0, y0), b1 = pt(halfW, d0, y0), b2 = pt(halfW, d0, y1), b3 = pt(-halfW, d0, y1);
    const w = halfW * 2, h = y1 - y0, depth = d1 - d0;

    this.quad(f0, f1, f2, f3, col, w / 4, h / 4);
    this.quad(b1, b0, b3, b2, col, w / 4, h / 4);
    this.quad(f1, b1, b2, f2, col, depth / 4, h / 4);
    this.quad(b0, f0, f3, b3, col, depth / 4, h / 4);
    this.quad(f3, f2, b2, b3, topCol, w / 4, depth / 4);
    this.quad(b0, b1, f1, f0, col, w / 4, depth / 4);
  }

  /** Same as `wallBox` but omits the hidden back face (`d0`) flush against a solid wall. */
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
    const w = halfW * 2, h = y1 - y0, depth = d1 - d0;

    this.quad(f0, f1, f2, f3, col, w / 4, h / 4);
    this.quad(f1, b1, b2, f2, col, depth / 4, h / 4);
    this.quad(b0, f0, f3, b3, col, depth / 4, h / 4);
    this.quad(f3, f2, b2, b3, topCol, w / 4, depth / 4);
    this.quad(b0, b1, f1, f0, col, w / 4, depth / 4);
  }

  /** Vertical tapered prism/cylinder centered at `(e, y0..y1, -n)`. */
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
      const p0: [number, number, number] = [e + c0 * rBot, y0, -(n + s0 * rBot)];
      const p1: [number, number, number] = [e + c1 * rBot, y0, -(n + s1 * rBot)];
      const p2: [number, number, number] = [e + c1 * rTop, y1, -(n + s1 * rTop)];
      const p3: [number, number, number] = [e + c0 * rTop, y1, -(n + s0 * rTop)];
      this.quad(p0, p1, p2, p3, col);
      if (capTop && rTop > 0.01) this.tri(p3, p2, [e, y1, -n], topCol);
    }
  }

  /** Stylized faceted low-poly foliage blob. */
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
      const rc = col.clone().multiplyScalar(0.86 + (r / (rings.length - 1)) * 0.22);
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
  siding: Accum; // Vertical ribbed metal/stucco siding (Courts, Beck/Eby spandrels & piers)
  panel: Accum;  // Smooth architectural composite panels (CMH accents, Grand Commons)
  trim: Accum;
  glass: Accum;
  roof: Accum;
  asphalt: Accum;
  paint: Accum;  // Parking stall stripes & accessible bays
  car: Accum;    // Glossy painted low-poly vehicle bodies
  foliage: Accum;
  glow: Accum;
}

function setBucketsYOffset(buckets: UWPBuckets, yOffset: number): void {
  for (const key of Object.keys(buckets) as (keyof UWPBuckets)[]) {
    buckets[key].yOffset = yOffset;
  }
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

function distSqToRing(x: number, y: number, ring: Vec2[]): number {
  let best = Infinity;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[j], b = ring[i];
    const ax = a[0], ay = a[1];
    const dx = b[0] - ax, dy = b[1] - ay, len2 = dx * dx + dy * dy;
    let t = len2 > 0 ? ((x - ax) * dx + (y - ay) * dy) / len2 : 0;
    if (t < 0) t = 0; else if (t > 1) t = 1;
    const ex = x - (ax + t * dx), ey = y - (ay + t * dy);
    const d2 = ex * ex + ey * ey;
    if (d2 < best) best = d2;
  }
  return best;
}

function distToRing(x: number, y: number, ring: Vec2[]): number {
  return Math.sqrt(distSqToRing(x, y, ring));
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

interface WallHit {
  edgeIdx: number;
  projE: number;
  projN: number;
  tE: number;
  tN: number;
  edgeLen: number;
  dist: number;
}

/** Project a point `(px, py)` onto the closest edge of `ring`. */
function projectOntoRing(px: number, py: number, ring: Vec2[]): WallHit {
  let best: WallHit = { edgeIdx: 0, projE: px, projN: py, tE: 1, tN: 0, edgeLen: 0, dist: Infinity };
  for (let i = 0; i < ring.length; i++) {
    const [x1, y1] = ring[i], [x2, y2] = ring[(i + 1) % ring.length];
    const dx = x2 - x1, dy = y2 - y1, len = Math.hypot(dx, dy);
    if (len < 0.2) continue;
    const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / (len * len)));
    const projE = x1 + t * dx, projN = y1 + t * dy;
    const dist = Math.hypot(px - projE, py - projN);
    if (dist < best.dist) {
      best = { edgeIdx: i, projE, projN, tE: dx / len, tN: dy / len, edgeLen: len, dist };
    }
  }
  return best;
}

function addSolidWalls(
  acc: Accum,
  ring: Vec2[],
  y0: number,
  y1: number,
  col: THREE.Color,
  tileSize = 4.0,
  groundAO = true,
): void {
  const botAO = groundAO ? 0.87 : 0.96;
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

function addFlatCap(acc: Accum, ring: Vec2[], y: number, col: THREE.Color, holes: Vec2[][] = []): void {
  const contour = ring.map(([x, ny]) => new THREE.Vector2(x, ny));
  const holeVecs = holes.map((h) => h.map(([x, ny]) => new THREE.Vector2(x, ny)));
  const faces = THREE.ShapeUtils.triangulateShape(contour, holeVecs);
  const pts: Vec2[] = [...ring];
  for (const h of holes) pts.push(...h);
  for (const [ia, ib, ic] of faces) {
    const a = pts[ia], b = pts[ib], c = pts[ic];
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

const _uwpNA = new THREE.Vector3();
const _uwpNB = new THREE.Vector3();
const _uwpNC = new THREE.Vector3();

/**
 * Terrain-conformal smooth-normal draped polygon (zero polygon facets, zero T-junction cracks, zero dips).
 */
function addDrapedCap(
  acc: Accum,
  ring: Vec2[],
  terrain: Terrain,
  yOff: number,
  col: THREE.Color,
  holes: Vec2[][] = [],
  _maxEdge = 2.6,
): void {
  if (terrain.isFlat) {
    addFlatCap(acc, ring, yOff, col, holes);
    return;
  }
  const contour = ring.map(([x, ny]) => new THREE.Vector2(x, ny));
  const holeVecs = holes.map((h) => h.map(([x, ny]) => new THREE.Vector2(x, ny)));
  const faces = THREE.ShapeUtils.triangulateShape(contour, holeVecs);
  const pts: Vec2[] = [...ring];
  for (const h of holes) pts.push(...h);

  for (const [ia, ib, ic] of faces) {
    forEachConformalTri(pts[ia], pts[ib], pts[ic], terrain, (p0, p1, p2) => {
      const y0 = terrain.heightAt(p0[0], p0[1]) + yOff;
      const y1 = terrain.heightAt(p1[0], p1[1]) + yOff;
      const y2 = terrain.heightAt(p2[0], p2[1]) + yOff;
      terrain.normalAt(p0[0], p0[1], _uwpNA);
      terrain.normalAt(p1[0], p1[1], _uwpNB);
      terrain.normalAt(p2[0], p2[1], _uwpNC);
      acc.smoothTri(
        [p0[0], y0, -p0[1]],
        [p1[0], y1, -p1[1]],
        [p2[0], y2, -p2[1]],
        [_uwpNA.x, _uwpNA.y, _uwpNA.z],
        [_uwpNB.x, _uwpNB.y, _uwpNB.z],
        [_uwpNC.x, _uwpNC.y, _uwpNC.z],
        col,
        [p0[0] / 8, p0[1] / 8],
        [p1[0] / 8, p1[1] / 8],
        [p2[0] / 8, p2[1] / 8],
      );
    });
  }
}

/** Paint a straight stripe from `(e0, n0)` to `(e1, n1)` terrain-conformally with smooth normals. */
function addDrapedStripe(
  acc: Accum,
  e0: number, n0: number,
  e1: number, n1: number,
  halfW: number,
  terrain: Terrain,
  yOff: number,
  col: THREE.Color,
  _segs = 3,
): void {
  const dx = e1 - e0, dn = n1 - n0, len = Math.hypot(dx, dn);
  if (len < 0.05) return;
  const px = (-dn / len) * halfW, pn = (dx / len) * halfW;
  const a: Vec2 = [e0 + px, n0 + pn];
  const b: Vec2 = [e0 - px, n0 - pn];
  const c: Vec2 = [e1 - px, n1 - pn];
  const d: Vec2 = [e1 + px, n1 + pn];
  const emit = (p0: Vec2, p1: Vec2, p2: Vec2) => {
    const y0 = terrain.heightAt(p0[0], p0[1]) + yOff;
    const y1 = terrain.heightAt(p1[0], p1[1]) + yOff;
    const y2 = terrain.heightAt(p2[0], p2[1]) + yOff;
    terrain.normalAt(p0[0], p0[1], _uwpNA);
    terrain.normalAt(p1[0], p1[1], _uwpNB);
    terrain.normalAt(p2[0], p2[1], _uwpNC);
    acc.smoothTri(
      [p0[0], y0, -p0[1]],
      [p1[0], y1, -p1[1]],
      [p2[0], y2, -p2[1]],
      [_uwpNA.x, _uwpNA.y, _uwpNA.z],
      [_uwpNB.x, _uwpNB.y, _uwpNB.z],
      [_uwpNC.x, _uwpNC.y, _uwpNC.z],
      col,
    );
  };
  forEachConformalTri(a, b, c, terrain, emit);
  forEachConformalTri(a, c, d, terrain, emit);
}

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
    acc.quad([ox1, y1, -oy1], [ox2, y1, -oy2], [ix2, y1, -iy2], [ix1, y1, -iy1], topCol);
    if (y0 > 0.05) {
      const under = col.clone().multiplyScalar(0.74);
      acc.quad([ix1, y0, -iy1], [ix2, y0, -iy2], [ox2, y0, -oy2], [ox1, y0, -oy1], under);
    }
  }
}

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

/** Crisp 3D recessed window assembly (frame relief + glossy glass + mullions + optional sill). */
function addWindow3D(
  buckets: UWPBuckets,
  midE: number, midN: number,
  tE: number, tN: number,
  y0: number, y1: number,
  width: number,
  opts: {
    frameCol: THREE.Color;
    mullionCol?: THREE.Color;
    sillCol?: THREE.Color;
    glassCol: THREE.Color;
    cols?: number;
    hasTransom?: boolean;
    baseOffset?: number;
  },
): void {
  const hw = width * 0.5;
  const f = 0.085;
  const dBase = opts.baseOffset ?? 0.0;
  const nE = tN, nN = -tE;
  const pt = (s: number, d: number, y: number): [number, number, number] => [
    midE + s * tE + d * nE,
    y,
    -(midN + s * tN + d * nN),
  ];

  buckets.trim.wallRelief(midE, midN, tE, tN, y0, y1, hw, dBase, dBase + 0.07, opts.frameCol);

  const ghw = hw - f;
  const gy0 = y0 + f, gy1 = y1 - f;
  buckets.glass.quad(
    pt(-ghw, dBase + 0.085, gy0),
    pt(ghw, dBase + 0.085, gy0),
    pt(ghw, dBase + 0.085, gy1),
    pt(-ghw, dBase + 0.085, gy1),
    opts.glassCol,
  );

  const mCol = opts.mullionCol ?? opts.frameCol;
  const cols = opts.cols ?? 2;
  for (let c = 1; c < cols; c++) {
    const off = -hw + (width * c) / cols;
    buckets.trim.quad(
      pt(off - 0.032, dBase + 0.10, gy0),
      pt(off + 0.032, dBase + 0.10, gy0),
      pt(off + 0.032, dBase + 0.10, gy1),
      pt(off - 0.032, dBase + 0.10, gy1),
      mCol,
    );
  }
  if (opts.hasTransom) {
    const ym = y0 + (y1 - y0) * 0.65;
    buckets.trim.quad(
      pt(-ghw, dBase + 0.10, ym - 0.032),
      pt(ghw, dBase + 0.10, ym - 0.032),
      pt(ghw, dBase + 0.10, ym + 0.032),
      pt(-ghw, dBase + 0.10, ym + 0.032),
      mCol,
    );
  }

  if (opts.sillCol) {
    buckets.trim.wallRelief(
      midE, midN, tE, tN,
      y0 - 0.12, y0,
      hw + 0.07, dBase, dBase + 0.16,
      opts.sillCol, opts.sillCol.clone().multiplyScalar(1.08),
    );
  }
}

/**
 * Sample the MINIMUM terrain height across a doorway's full width and immediate threshold
 * (relative to `datumY`) so NO doorway can ever float above sloped grass or sidewalks.
 */
function sampleDoorGroundY(
  terrain: Terrain,
  datumY: number,
  midE: number, midN: number,
  tE: number, tN: number,
  halfW: number,
  baseOffset: number,
): number {
  if (terrain.isFlat) return 0;
  const nE = tN, nN = -tE;
  const { surface, lift } = terrain.entranceGrade(midE + nE * (baseOffset + 0.5), midN + nN * (baseOffset + 0.5));
  const ys = [
    surface.heightAt(midE + nE * baseOffset, midN + nN * baseOffset),
    surface.heightAt(midE - halfW * tE + nE * (baseOffset + 0.15), midN - halfW * tN + nN * (baseOffset + 0.15)),
    surface.heightAt(midE + halfW * tE + nE * (baseOffset + 0.15), midN + halfW * tN + nN * (baseOffset + 0.15)),
    surface.heightAt(midE + nE * (baseOffset + 0.50), midN + nN * (baseOffset + 0.50)),
  ];
  return Math.min(...ys) + lift - datumY - 0.12;
}

/**
 * Crisp glazed double entrance doors (white/silver aluminum frame + transom + terrain-draped
 * flush concrete threshold that attaches seamlessly to sidewalks with ZERO protruding shelves).
 */
function addGlazedDoubleDoor(
  buckets: UWPBuckets,
  midE: number, midN: number,
  tE: number, tN: number,
  width: number,
  height: number,
  baseOffset: number,
  frameCol: THREE.Color,
  glassCol: THREE.Color,
  landingDepth = 0.55,
  foundationDrop = 0,
  doorY = 0,
  terrain?: Terrain,
  datumY = 0,
): void {
  // Subtle dark threshold kickplate extending slightly into ground so sloped doorways NEVER float
  buckets.trim.wallRelief(
    midE, midN, tE, tN,
    Math.max(foundationDrop, doorY - 0.35), doorY + 0.12,
    width * 0.5, baseOffset, baseOffset + 0.07,
    new THREE.Color(0x4b4e52),
  );
  addWindow3D(buckets, midE, midN, tE, tN, doorY + 0.08, doorY + height, width, {
    frameCol,
    mullionCol: frameCol,
    glassCol,
    cols: width < 1.6 ? 2 : 4,
    hasTransom: true,
    baseOffset,
  });
  // Horizontal push-bar handles on the central double doors
  const nE = tN, nN = -tE;
  const pt = (s: number, d: number, y: number): [number, number, number] => [
    midE + s * tE + d * nE, y, -(midN + s * tN + d * nN),
  ];
  const barCol = new THREE.Color(0xdadce0);
  const doorW = width * 0.22;
  for (const side of [-1, 1]) {
    const cx = side * doorW * 0.52;
    buckets.trim.quad(
      pt(cx - doorW * 0.38, baseOffset + 0.12, doorY + 1.02),
      pt(cx + doorW * 0.38, baseOffset + 0.12, doorY + 1.02),
      pt(cx + doorW * 0.38, baseOffset + 0.12, doorY + 1.08),
      pt(cx - doorW * 0.38, baseOffset + 0.12, doorY + 1.08),
      barCol,
    );
  }
  // Taper wide thresholds into the approach and tuck the join just below the walk.
  if (landingDepth > 0.05) {
    const hw = width * 0.5;
    const d0 = baseOffset;
    const d1 = baseOffset + landingDepth;
    const topCol = new THREE.Color(0xdad7cf);
    const sideCol = new THREE.Color(0xc2beb5);
    const grade = terrain?.entranceGrade(midE + nE * d1, midN + nN * d1);
    const front = Math.min(hw, grade?.halfWidth ?? hw);

    const topYAt = (s: number, d: number): number => {
      if (!grade) return doorY + 0.07;
      const e = midE + s * tE + d * nE;
      const n = midN + s * tN + d * nN;
      return grade.surface.heightAt(e, n) + grade.lift - 0.004 - datumY;
    };
    const botYAt = (s: number, d: number): number => {
      if (!terrain || terrain.isFlat) return Math.min(foundationDrop, doorY - 0.25);
      const e = midE + s * tE + d * nE;
      const n = midN + s * tN + d * nN;
      return terrain.heightAt(e, n) - 0.28 - datumY;
    };

    const a = pt(-hw, d0, topYAt(-hw, d0));
    const b = pt(hw, d0, topYAt(hw, d0));
    const c = pt(front, d1, topYAt(front, d1));
    const d = pt(-front, d1, topYAt(-front, d1));
    const aB = pt(-hw, d0, botYAt(-hw, d0));
    const bB = pt(hw, d0, botYAt(hw, d0));
    const cB = pt(front, d1, botYAt(front, d1));
    const dB = pt(-front, d1, botYAt(-front, d1));

    // Flush top (+Y) + seated perimeter skirts
    buckets.trim.quad(d, c, b, a, topCol);
    buckets.trim.quad(dB, cB, c, d, sideCol);
    buckets.trim.quad(cB, bB, b, c, sideCol);
    buckets.trim.quad(aB, dB, d, a, sideCol);
  }
}

/**
 * Collect ONLY verified real entrances touching `ring`:
 * 1. Explicit OSM `entrance` nodes within 1.8 m, OR
 * 2. Footpath endpoints that snap directly onto the building wall (`dist < 0.85 m`).
 * Passing sidewalks 2–5 m away are intentionally ignored so NO fake extra entrances are ever generated.
 */
function collectVerifiedEntrances(
  ring: Vec2[],
  osmEntrances: Entrance[],
  nearFootways: Path[],
  minSpacing = 3.2,
): WallHit[] {
  const hits: WallHit[] = [];
  const add = (hit: WallHit) => {
    if (hit.edgeLen < 0.85) return;
    if (hits.some((e) => Math.hypot(e.projE - hit.projE, e.projN - hit.projN) < minSpacing)) return;
    hits.push(hit);
  };

  for (const ent of osmEntrances) {
    const h = projectOntoRing(ent.pos[0], ent.pos[1], ring);
    if (h.dist < 1.8) add(h);
  }
  for (const p of nearFootways) {
    for (const endPt of [p.points[0], p.points[p.points.length - 1]]) {
      const h = projectOntoRing(endPt[0], endPt[1], ring);
      if (h.dist < 0.85) add(h);
    }
  }
  return hits;
}

/** Clip a simple 2D polygon against half-plane `fn(p) <= 0` using Sutherland-Hodgman. */
function clipPolygonHalfPlane(ring: Vec2[], fn: (p: Vec2) => number): Vec2[] {
  const out: Vec2[] = [];
  const n = ring.length;
  for (let i = 0; i < n; i++) {
    const a = ring[i], b = ring[(i + 1) % n];
    const fa = fn(a), fb = fn(b);
    if (fa <= 0) out.push(a);
    if ((fa < 0 && fb > 0) || (fa > 0 && fb < 0)) {
      const t = fa / (fa - fb);
      out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
    }
  }
  // Remove tiny near-duplicate consecutive points produced by clipping
  const clean: Vec2[] = [];
  for (const p of out) {
    const prev = clean[clean.length - 1];
    if (!prev || Math.hypot(p[0] - prev[0], p[1] - prev[1]) > 0.08) clean.push(p);
  }
  if (clean.length >= 2 && Math.hypot(clean[0][0] - clean[clean.length - 1][0], clean[0][1] - clean[clean.length - 1][1]) <= 0.08) {
    clean.pop();
  }
  return clean;
}

function signedArea2D(ring: Vec2[]): number {
  let s = 0;
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i], b = ring[(i + 1) % ring.length];
    s += a[0] * b[1] - b[0] * a[1];
  }
  return s * 0.5;
}

interface SteppedCourtWing {
  ring: Vec2[];
  baseY: number;
  cutLine: { cx: number; cy: number; ux: number; uy: number; uCut: number } | null;
}

/**
 * Split a UWP Court's C-shaped OSM footprint cleanly across its single connecting bridge into
 * its real-world North and South stepped wings, each seated at its own local terrain height so
 * Wilmot North/South, Wellesley North/South, Waterloo, and Woolwich match Street View height steps.
 */
function splitCourtIntoSteppedWings(b: Building, terrain: Terrain): SteppedCourtWing[] {
  const ring = b.footprint;
  const [cx, cy] = centroid(ring);

  // Longest-edge principal axis `u`
  let bestLen = 0, ux = 1, uy = 0;
  for (let i = 0; i < ring.length; i++) {
    const [x1, y1] = ring[i], [x2, y2] = ring[(i + 1) % ring.length];
    const len = Math.hypot(x2 - x1, y2 - y1);
    if (len > bestLen) { bestLen = len; ux = (x2 - x1) / len; uy = (y2 - y1) / len; }
  }
  const uOf = (p: Vec2) => (p[0] - cx) * ux + (p[1] - cy) * uy;

  const medianY = (r: Vec2[]): number => {
    if (terrain.isFlat) return 0;
    const ys = r.map(([e, n]) => terrain.heightAt(e, n)).sort((a, c) => a - c);
    return ys[Math.floor(ys.length * 0.5)];
  };
  const maxY = (r: Vec2[]): number =>
    terrain.isFlat ? 0 : Math.max(...r.map(([e, n]) => terrain.heightAt(e, n)));

  // Search for clean single-bridge cuts (`crossings === 2`) maximizing elevation step between halves
  let bestCut: { uCut: number; a: Vec2[]; b: Vec2[]; score: number } | null = null;
  for (let uCut = -22; uCut <= 22; uCut += 2) {
    let crossings = 0;
    for (let i = 0; i < ring.length; i++) {
      const fa = uOf(ring[i]) - uCut;
      const fb = uOf(ring[(i + 1) % ring.length]) - uCut;
      if ((fa < 0 && fb > 0) || (fa > 0 && fb < 0)) crossings++;
    }
    if (crossings !== 2) continue;
    const a = clipPolygonHalfPlane(ring, (p) => uOf(p) - uCut);
    const c = clipPolygonHalfPlane(ring, (p) => uCut - uOf(p));
    if (a.length < 4 || c.length < 4) continue;
    const areaA = Math.abs(signedArea2D(a));
    const areaC = Math.abs(signedArea2D(c));
    if (areaA < 600 || areaC < 600) continue;
    const diff = Math.abs(medianY(a) - medianY(c));
    const score = diff + (1 - Math.abs(areaA - areaC) / (areaA + areaC)) * 0.15;
    if (!bestCut || score > bestCut.score) {
      bestCut = { uCut, a, b: c, score };
    }
  }

  if (!bestCut) {
    const baseY = terrain.isFlat ? 0 : maxY(ring) + 0.04;
    return [{ ring, baseY, cutLine: null }];
  }

  const cutLine = { cx, cy, ux, uy, uCut: bestCut.uCut };
  // UWPCourts.glb has three rows of sashes on both Waterloo wings.
  // Preserve the change of grade through separate foundations.
  return [bestCut.a, bestCut.b].map(subRing => ({
    ring: subRing,
    baseY: terrain.isFlat ? 0 : maxY(subRing) + 0.04,
    cutLine,
  }));
}

// ---------- 1. Claudette Millar Hall (CMH) — All 4 Sides Street View Matched ----------

function buildCMH(
  b: Building,
  entrances: Entrance[],
  nearFootways: Path[],
  buckets: UWPBuckets,
  terrain: Terrain,
  datumY: number,
  foundationDrop = 0,
): void {
  const parts = b.parts && b.parts.length >= 2
    ? b.parts
    : [{ footprint: b.footprint, height: 4.8 }, { footprint: b.footprint, height: b.height }];
  const podium = parts[0].height < parts[1].height ? parts[0] : parts[1];
  const tower = parts[0].height >= parts[1].height ? parts[0] : parts[1];

  // hanzpo/waterloo c237f94, CMH.glb. Roof levels 6.2 and 40.9, relative
  // to the model's lobby floor at 0.687 m. Keep the local terrain datum.
  const podiumH = 5.51;
  const towerH = 40.21;

  // Street-View-verified CMH palette from Images 5 & 6 (media_1796355518598 & media_1796355539190)
  const warmBrick = new THREE.Color(0x9f705f);     // warm reddish-brown CMH brick (podium & tower piers)
  const tanBrick = new THREE.Color(0xc8a97d);      // warm buff/tan upper tower field brick
  const precastCream = new THREE.Color(0xdcd7cd);  // crisp light-cream precast bands & stairs
  const silverPanel = new THREE.Color(0xdfe3e8);   // off-white/silver composite vertical stripes
  const canopySilver = new THREE.Color(0xcad0d8);  // tall silver-gray entrance canopy fascia
  const concreteCol = new THREE.Color(0xc6c3bc);   // thick square light-gray concrete entrance pillar
  const charcoal = new THREE.Color(0x3e4247);      // thin dark-charcoal metal roof coping
  const silverFrame = new THREE.Color(0xd9dde2);   // crisp silver aluminum window & door frames
  const slateCore = new THREE.Color(0x616973);     // stair/penthouse slate cladding
  const skyGlass = new THREE.Color(0x91acbf);      // bright sky-reflective tower & storefront glass
  const frostedGlass = new THREE.Color(0xbac3cb);  // frosted lower panes on NE bike-rack window/door
  const cedarWood = new THREE.Color(0xc48850);     // cedar wood-slat trash/utility fence (Image 5!)
  const galvSteel = new THREE.Color(0x9ea4ab);     // galvanized fence posts & guardrails
  const shrubCol = new THREE.Color(0x5e2c36);      // burgundy ornamental shrubs beside main entrance (Image 6!)
  const roofCol = new THREE.Color(0x6e7278);

  // 1. Podium: warm reddish-brown brick all the way down into ground + thin charcoal roof coping
  const podiumRing = offsetRing(podium.footprint, 0.05);
  addSolidWalls(buckets.brick, podiumRing, foundationDrop, podiumH, warmBrick, 3.6, true);
  addFlatCap(buckets.roof, podiumRing, podiumH, roofCol);
  addPerimeterBand(buckets.trim, podiumRing, podiumH - 0.24, podiumH + 0.08, 0.12, charcoal, roofCol);
  addParapet(buckets.trim, podiumRing, podiumH, 0.30, 0.28, charcoal);

  // Side-specific podium facades matched directly to Street View (Images 5 & 6 + SW/SE audit!)
  for (let i = 0; i < podiumRing.length; i++) {
    const [x1, y1] = podiumRing[i], [x2, y2] = podiumRing[(i + 1) % podiumRing.length];
    const dx = x2 - x1, dy = y2 - y1, len = Math.hypot(dx, dy);
    if (len < 3.4) continue;
    const tE = dx / len, tN = dy / len;
    const outE = tN, outN = -tE;
    const midE = (x1 + x2) * 0.5, midN = (y1 + y2) * 0.5;
    const localG = terrain.isFlat ? 0 : terrain.heightAt(midE + outE * 0.6, midN + outN * 0.6) - datumY;

    // A. NW Bike-Rack & Trash-Enclosure Side (Image 5: e14 len~15.8m facing (-0.68, +0.73) & e12 len~8.3m)
    const isNW = outE < -0.45 && outN > 0.55;
    if (isNW) {
      if (len >= 12.0) {
        // Exact Image 5 wall: solid brick wall with ONE crisp tall frosted-glass doorway/window, wall sconces, & bike racks!
        const winS = len * 0.36;
        const wx = x1 + winS * tE, wy = y1 + winS * tN;
        const wG = terrain.isFlat ? 0 : terrain.heightAt(wx + outE * 0.6, wy + outN * 0.6) - datumY;
        const wBot = Math.max(foundationDrop + 0.2, wG + 0.05);
        // Tall silver-framed window/door: frosted lower panes + clear upper panes
        addWindow3D(buckets, wx, wy, tE, tN, wBot, wBot + 1.85, 1.85, {
          frameCol: silverFrame, mullionCol: silverFrame, glassCol: frostedGlass, cols: 2, hasTransom: false,
        });
        addWindow3D(buckets, wx, wy, tE, tN, wBot + 1.85, wBot + 2.85, 1.85, {
          frameCol: silverFrame, mullionCol: silverFrame, glassCol: skyGlass, cols: 2, hasTransom: false,
        });
        // Small warm architectural sconces along the brick wall
        for (const sf of [0.22, 0.58, 0.82]) {
          const sx = x1 + len * sf * tE, sy = y1 + len * sf * tN;
          buckets.glow.wallBox(sx, sy, tE, tN, wBot + 1.95, wBot + 2.20, 0.09, 0.02, 0.14, new THREE.Color(0xfff0c4));
        }
        // Concrete bike-rack apron + stylized open metal U-hoop bike racks in front of the wall
        buckets.trim.wallBox(midE, midN, tE, tN, foundationDrop, wG + 0.10, len * 0.48, 0, 2.7, precastCream);
        for (let r = 0; r < 6; r++) {
          const rs = len * 0.45 + r * 1.15;
          if (rs > len - 1.2) break;
          const rx = x1 + rs * tE + outE * 1.45, ry = y1 + rs * tN + outN * 1.45;
          buckets.trim.wallBox(rx, ry, tE, tN, wG + 0.10, wG + 0.80, 0.025, -0.34, -0.28, charcoal);
          buckets.trim.wallBox(rx, ry, tE, tN, wG + 0.10, wG + 0.80, 0.025, 0.28, 0.34, charcoal);
          buckets.trim.wallBox(rx, ry, tE, tN, wG + 0.74, wG + 0.80, 0.025, -0.34, 0.34, charcoal);
        }
      } else if (len >= 6.5 && midN > 4.0) {
        // Left corner beside bike-rack wall (Image 5 left): cedar wood-slat utility/trash enclosure with galvanized steel posts!
        const encG = localG;
        const encW = 3.2, encD = 2.6, encH = 2.15;
        // Front & side wood-slat panels
        buckets.trim.wallBox(midE, midN, tE, tN, encG, encG + encH, encW, encD - 0.10, encD, cedarWood);
        buckets.trim.wallBox(midE + encW * tE, midN + encW * tN, tE, tN, encG, encG + encH, 0.08, 0.1, encD, cedarWood);
        buckets.trim.wallBox(midE - encW * tE, midN - encW * tN, tE, tN, encG, encG + encH, 0.08, 0.1, encD, cedarWood);
        // Galvanized steel frame rails & posts
        buckets.trim.wallBox(midE, midN, tE, tN, encG + encH - 0.08, encG + encH + 0.06, encW + 0.08, encD - 0.14, encD + 0.04, galvSteel);
        for (const ps of [-encW, -encW * 0.33, encW * 0.33, encW]) {
          buckets.trim.wallBox(midE + ps * tE, midN + ps * tN, tE, tN, encG, encG + encH + 0.06, 0.08, encD - 0.14, encD + 0.04, galvSteel);
        }
      } else if (len >= 5.5) {
        // Right connector (e15) toward Main Entrance: crisp silver-gray fascia overhang (Image 5 right!)
        buckets.panel.wallBox(midE, midN, tE, tN, podiumH - 1.15, podiumH - 0.10, len * 0.48, 0, 0.45, canopySilver, silverPanel);
      }
      continue;
    }

    // B. SE / South Service Side (outE > 0.45 && outN < -0.45): service doors with flat silver canopies + overhead loading bay
    if (outE > 0.45 && outN < -0.45 && len >= 9.0) {
      // Overhead roll-up loading bay door on the right half + metal service door with flat silver canopy on left
      const bayX = x1 + len * 0.65 * tE, bayY = y1 + len * 0.65 * tN;
      const bayG = terrain.isFlat ? 0 : terrain.heightAt(bayX + outE * 0.8, bayY + outN * 0.8) - datumY;
      buckets.trim.wallRelief(bayX, bayY, tE, tN, bayG, bayG + 3.1, 1.9, 0, 0.12, new THREE.Color(0x9ca2a8));
      buckets.panel.wallBox(bayX, bayY, tE, tN, bayG + 3.15, bayG + 3.40, 2.3, 0, 1.4, canopySilver);
      const sdX = x1 + len * 0.25 * tE, sdY = y1 + len * 0.25 * tN;
      const sdG = terrain.isFlat ? 0 : terrain.heightAt(sdX + outE * 0.8, sdY + outN * 0.8) - datumY;
      addGlazedDoubleDoor(buckets, sdX, sdY, tE, tN, 1.6, 2.35, 0.08, silverFrame, skyGlass, 1.5, foundationDrop, sdG);
      buckets.panel.wallBox(sdX, sdY, tE, tN, sdG + 2.45, sdG + 2.70, 1.3, 0, 1.3, canopySilver);
      continue;
    }

    // C. NE Podium Side (facing Eby Hall / Grand Commons): warm brick with well-spaced tall narrow vertical windows
    if (outE > 0.5 && outN > 0.4 && len >= 10.0) {
      const bays = Math.max(2, Math.floor((len - 4.0) / 4.2));
      const step = (len - 4.0) / bays;
      for (let k = 0; k < bays; k++) {
        const s = 2.0 + (k + 0.5) * step;
        const wx = x1 + s * tE, wy = y1 + s * tN;
        if (Math.hypot(wx - 607.79, wy + 19.44) < 2.6) continue;
        const wG = terrain.isFlat ? 0 : terrain.heightAt(wx + outE * 0.5, wy + outN * 0.5) - datumY;
        const wBot = Math.max(0.45, wG + 0.45);
        if (wBot >= podiumH - 1.4) continue;
        addWindow3D(buckets, wx, wy, tE, tN, wBot, podiumH - 0.65, 1.35, {
          frameCol: silverFrame, mullionCol: silverFrame, sillCol: precastCream, glassCol: skyGlass, cols: 1, hasTransom: true,
        });
      }
    }
  }

  // 2. Upper 12-storey CMH Tower + SW Ground-Floor Market/Entrance Facade (Image 6!)
  addSolidWalls(buckets.brick, tower.footprint, foundationDrop, podiumH, warmBrick, 3.6, true);
  addSolidWalls(buckets.brick, tower.footprint, podiumH, towerH, tanBrick, 3.8, false);
  addPerimeterBand(buckets.trim, tower.footprint, podiumH - 0.25, podiumH + 0.15, 0.16, precastCream);
  addFlatCap(buckets.roof, tower.footprint, towerH, roofCol);
  addParapet(buckets.trim, tower.footprint, towerH, 0.72, 0.40, charcoal);
  addPerimeterBand(buckets.trim, tower.footprint, towerH - 0.35, towerH + 0.72, 0.16, charcoal);

  const floorH = 3.14;
  const numFloors = 11; // eleven high sash rows over the podium
  for (let fl = 3; fl <= numFloors; fl += 3) {
    const fy = podiumH + fl * floorH;
    addPerimeterBand(buckets.trim, tower.footprint, fy - 0.14, fy + 0.14, 0.12, precastCream);
  }

  for (let i = 0; i < tower.footprint.length; i++) {
    const [x1, y1] = tower.footprint[i], [x2, y2] = tower.footprint[(i + 1) % tower.footprint.length];
    const dx = x2 - x1, dy = y2 - y1, len = Math.hypot(dx, dy);
    if (len < 2.8) continue;
    const tE = dx / len, tN = dy / len;
    const outE = tN, outN = -tE;
    const midE = (x1 + x2) * 0.5, midN = (y1 + y2) * 0.5;
    const isSW = outE < -0.45 && outN < -0.55;

    // Ground floor of SW facade (media_1796355539190 right + Street View "The Market at CMH"):
    // - Near main entrance (e7, midE ~545): 2 tall slim vertical windows in warm brick (right beside grand steps!)
    // - Stepped-back bay (e9, midE ~556): 3 tall slim vertical windows + glass atrium right corner
    // - Along Market middle (midE >= 563): tall glazed aluminum curtain-wall storefront bays
    if (isSW && len >= 3.2) {
      if (midE < 563) {
        // Skip the recessed entrance vestibule itself (handled below under the L-canopy)
        if (midE > 542.8) {
          const bays = len < 10 ? 2 : Math.max(3, Math.floor((len - 1.4) / 3.4));
          const step = (len - 1.4) / bays;
          for (let k = 0; k < bays; k++) {
            const s = 0.7 + (k + 0.5) * step;
            const wx = x1 + s * tE, wy = y1 + s * tN;
            const wG = terrain.isFlat ? 0 : terrain.heightAt(wx + outE * 0.6, wy + outN * 0.6) - datumY;
            const isAtriumEnd = len > 12 && k === bays - 1;
            addWindow3D(buckets, wx, wy, tE, tN, Math.max(0.25, wG + 0.35), isAtriumEnd ? podiumH + 2.8 : podiumH - 0.45, isAtriumEnd ? Math.min(step - 0.3, 3.0) : Math.min(step - 0.9, 1.35), {
              frameCol: silverFrame, mullionCol: silverFrame, sillCol: precastCream, glassCol: skyGlass, cols: isAtriumEnd ? 3 : 1, hasTransom: true,
            });
          }
        }
      } else if (len >= 6.5) {
        // Double-height lounge facing the railway. Three horizontal divisions with silver mullions
        // and a low central light below the main sill (2020-10, SW Market elevation).
        const bottom = terrain.heightAt(midE + outE, midN + outN) - datumY;
        const width = len - 1.55;
        const cols = Math.max(4, Math.round(width / 1.7));
        const top = podiumH + floorH - 0.52;
        const sill = bottom + 1.15;
        buckets.brick.wallRelief(midE, midN, tE, tN, foundationDrop, top + 0.2, len / 2, 0, 0.18, warmBrick);
        for (const [low, high] of [[sill, podiumH - 0.2], [podiumH - 0.2, top]]) {
          addWindow3D(buckets, midE, midN, tE, tN, low, high, width, {
            frameCol: silverFrame, mullionCol: silverFrame, glassCol: skyGlass, cols, hasTransom: true, baseOffset: 0.19,
          });
        }
        addWindow3D(buckets, midE, midN, tE, tN, bottom + 0.12, sill, width * 0.56, {
          frameCol: silverFrame, glassCol: frostedGlass, cols: 3, baseOffset: 0.19,
        });
      }
    }
    // Tall end window over the CMH service court (Ui4XWFSWz3VkU7vsdcC4zg, October 2020).
    const serviceEnd = outE > 0.65 && outN < -0.45 && len > 7;
    if (serviceEnd) {
      const sill = terrain.heightAt(midE + outE, midN + outN) - datumY + 1.35;
      addWindow3D(buckets, midE, midN, tE, tN, sill, podiumH + 2.5, len - 2.4, {
        frameCol: silverFrame, mullionCol: silverFrame, glassCol: skyGlass, cols: 4, hasTransom: true, baseOffset: 0.18,
      });
    }

    // Upper 12-storey tower color-blocking: alternating reddish-brown brick piers, tan brick bays, & silver vertical stripes
    if (len > 11) {
      buckets.brick.wallRelief(x1 + len * 0.23 * tE, y1 + len * 0.23 * tN, tE, tN, podiumH, towerH - 0.35, len * 0.22, 0, 0.05, warmBrick);
      buckets.panel.wallRelief(midE, midN, tE, tN, podiumH, towerH - 0.35, 1.05, 0, 0.10, silverPanel);
      if (i % 3 === 0) {
        buckets.panel.wallRelief(x2 - 2.2 * tE, y2 - 2.2 * tN, tE, tN, podiumH, towerH, 1.6, 0, 0.12, slateCore);
      }
    } else if (i % 2 === 0) {
      buckets.brick.wallRelief(midE, midN, tE, tN, podiumH, towerH - 0.35, len * 0.48, 0, 0.05, warmBrick);
    }

    const usable = len - 1.6;
    const bays = Math.max(1, Math.floor(usable / 3.5));
    const step = usable / bays;
    for (let fl = 0; fl < numFloors; fl++) {
      if (fl === 0 && (serviceEnd || (isSW && midE >= 563 && len >= 6.5))) continue;
      const fy = podiumH + fl * floorH;
      for (let k = 0; k < bays; k++) {
        const s = 0.8 + (k + 0.5) * step;
        if (len > 11 && Math.abs(s - len * 0.5) < 1.2) continue;
        if (fl === 0 && isSW && midE < 563 && len > 12 && k === bays - 1) continue;
        addWindow3D(buckets, x1 + s * tE, y1 + s * tN, tE, tN, fy + 0.62, fy + floorH - 0.48, Math.min(step - 0.72, 1.85), {
          frameCol: silverFrame,
          mullionCol: silverFrame,
          sillCol: precastCream,
          glassCol: skyGlass,
          cols: 2,
          hasTransom: true,
          baseOffset: 0.05,
        });
      }
    }
  }

  // Rooftop mechanical penthouse
  const ob = orientedBounds(tower.footprint);
  const [tcx, tcy] = centroid(tower.footprint);
  if (pointInRing(tcx, tcy, tower.footprint) && distToRing(tcx, tcy, tower.footprint) > 4.5) {
    buckets.panel.wallBox(tcx, tcy, ob.ux, ob.uy, towerH, towerH + 3.6, 6.2, -3.8, 3.8, slateCore, roofCol);
    buckets.trim.wallBox(tcx, tcy, ob.ux, ob.uy, towerH + 3.4, towerH + 3.9, 6.45, -4.05, 4.05, silverPanel);
  }

  // 3. CMH Exact L-Shaped Corner Main Entrance — matched directly to media_1796358232604 & media_1796355539190!
  // Local orthonormal frame originated at CMH West/NW corner (540.7, -12.3):
  //   +u = (0.7805, -0.6251) runs SE along SW wall (right in Street View)
  //   +v = (0.6251,  0.7805) runs NE along NW wall (left-back in Street View)
  //   -u = outward NW toward parking lot; -v = outward SW toward SW driveway
  const p0E = 540.7, p0N = -12.3;
  const uE = 0.7805, uN = -0.6251;
  const vE = 0.6251, vN = 0.7805;

  const uvToEN = (u: number, v: number): [number, number] => [p0E + u * uE + v * vE, p0N + u * uN + v * vN];
  const boxUV = (
    acc: Accum,
    u0: number, u1: number,
    v0: number, v1: number,
    y0: number, y1: number,
    col: THREE.Color,
    topCol: THREE.Color = col,
  ) => {
    const midU = (u0 + u1) * 0.5;
    acc.wallBox(p0E + midU * uE, p0N + midU * uN, uE, uN, y0, y1, (u1 - u0) * 0.5, -v1, -v0, col, topCol);
  };

  // Helper for smooth continuous sloped stainless-steel handrails between any two 3D points (u,v,y)
  const slopedRailUV = (
    uA: number, vA: number, yA: number,
    uB: number, vB: number, yB: number,
    rad: number,
    col: THREE.Color,
  ) => {
    const [eA, nA] = uvToEN(uA, vA);
    const [eB, nB] = uvToEN(uB, vB);
    const de = eB - eA, dn = nB - nA, hl = Math.hypot(de, dn) || 1;
    const pe = (-dn / hl) * rad, pn = (de / hl) * rad;
    const aL: [number, number, number] = [eA + pe, yA, -(nA + pn)];
    const aR: [number, number, number] = [eA - pe, yA, -(nA - pn)];
    const bL: [number, number, number] = [eB + pe, yB, -(nB + pn)];
    const bR: [number, number, number] = [eB - pe, yB, -(nB - pn)];
    const aLt: [number, number, number] = [aL[0], yA + rad * 2, aL[2]];
    const aRt: [number, number, number] = [aR[0], yA + rad * 2, aR[2]];
    const bLt: [number, number, number] = [bL[0], yB + rad * 2, bL[2]];
    const bRt: [number, number, number] = [bR[0], yB + rad * 2, bR[2]];
    buckets.trim.quad(aLt, aRt, bRt, bLt, col);
    buckets.trim.quad(aR, aL, bL, bR, col);
    buckets.trim.quad(aL, aLt, bLt, bL, col);
    buckets.trim.quad(aRt, aR, bR, bRt, col);
  };

  // Sample ground around outer sidewalk corner so the plaza & steps sit solidly into the ground (zero floating!)
  const [cE, cN] = uvToEN(-5.5, -6.5);
  const [rE, rN] = uvToEN(6.0, -7.2);
  const [lE, lN] = uvToEN(-6.5, 1.5);
  const plazaG = terrain.isFlat
    ? 0
    : Math.min(terrain.heightAt(cE, cN), terrain.heightAt(rE, rN), terrain.heightAt(lE, lN)) - datumY + 0.08;
  const stairRise = 1.24;
  const doorY = plazaG + stairRise;
  const soffitCol = new THREE.Color(0xc6cbd2);
  const plazaCol = new THREE.Color(0xdcd9d1);
  const stepCol = new THREE.Color(0xd5d2c9);

  // Note: OSM CMH corner recess `e5` lies at v ≈ -1.9, `e7` (2-window brick wall) lies at v ≈ -3.6, `e9` lies at v ≈ -2.0..
  // Position entrance vestibule doors cleanly on the REAL exterior recess face (v = -2.05) so they are 100% visible!
  const vDoor = -2.05;
  const vTerraceOut = -4.25;
  const uTerraceOut = -2.75;

  // B. Upper Concrete Terrace Landing tucked cleanly into CMH's corner recess
  boxUV(buckets.trim, uTerraceOut, 8.3, vTerraceOut, 3.2, foundationDrop, doorY + 0.04, stepCol, plazaCol);

  // C. L-Shaped Silver Composite Panel Canopy wrapping 90° around the corner (clean light soffit + recessed lights!)
  const canY0 = doorY + 3.10;
  const canY1 = doorY + 4.35;
  boxUV(buckets.panel, uTerraceOut - 0.20, 8.5, vTerraceOut - 0.20, 0.8, canY0, canY1, canopySilver, silverPanel); // SW arm
  boxUV(buckets.panel, uTerraceOut - 0.20, 0.8, vTerraceOut - 0.20, 6.2, canY0, canY1, canopySilver, silverPanel); // NW arm
  boxUV(buckets.trim, uTerraceOut - 0.12, 8.3, vTerraceOut - 0.12, 0.6, canY0 - 0.04, canY0 + 0.02, soffitCol);    // clean light soffit
  boxUV(buckets.trim, uTerraceOut - 0.12, 0.6, vTerraceOut - 0.12, 6.0, canY0 - 0.04, canY0 + 0.02, soffitCol);
  boxUV(buckets.glow, -0.4, 5.2, vTerraceOut + 0.7, vDoor - 0.6, canY0 - 0.06, canY0 - 0.02, new THREE.Color(0xfff1cc));
  boxUV(buckets.glow, uTerraceOut + 0.8, -0.5, -1.6, 3.6, canY0 - 0.06, canY0 - 0.02, new THREE.Color(0xfff1cc));

  // D. ONE Iconic Thick Square Light-Gray Concrete Corner Column standing at the outer 90° canopy corner!
  boxUV(buckets.trim, uTerraceOut + 0.10, uTerraceOut + 0.92, vTerraceOut + 0.10, vTerraceOut + 0.92, foundationDrop, canY0, concreteCol);

  // The glazed return under the canopy faces the accessible ramp (-Z2X94QR6xYtKOgR2oXQ8w, Oct 2020).
  const [returnE, returnN] = uvToEN(-0.22, 0.36);
  boxUV(buckets.brick, -0.22, 1.2, -1.9, 2.6, foundationDrop, canY0, warmBrick);
  addWindow3D(buckets, returnE, returnN, -vE, -vN, doorY + 0.12, doorY + 2.95, 4.4, {
    frameCol: silverFrame, glassCol: skyGlass, cols: 4, hasTransom: true, baseOffset: 0.04,
  });

  // E. Recessed Sliding Glass Main Entrance Doors + Right Sidelight Window cleanly visible on the outer recess face!
  // Recessed dark-brick backing frame + bright silver-framed 4-pane sliding glass doors & transom
  boxUV(buckets.brick, -0.2, 6.8, vDoor + 0.05, 0.5, foundationDrop, canY0, warmBrick);
  const [swDoorE, swDoorN] = uvToEN(2.3, vDoor);
  addGlazedDoubleDoor(buckets, swDoorE, swDoorN, uE, uN, 4.4, 2.95, 0.08, silverFrame, skyGlass, 0, foundationDrop, doorY);
  const [sideWinE, sideWinN] = uvToEN(5.85, vDoor);
  addWindow3D(buckets, sideWinE, sideWinN, uE, uN, doorY + 0.12, doorY + 2.95, 1.35, {
    frameCol: silverFrame, mullionCol: silverFrame, glassCol: skyGlass, cols: 1, hasTransom: true, baseOffset: 0.08,
  });

  // F. L-Shaped Wraparound 8-Step Grand Concrete Staircase (90° mitered corner descending BOTH SW and NW!)
  const numSteps = 8;
  const stepRun = 0.36;
  for (let st = 1; st <= numSteps; st++) {
    const sy = doorY - (st / numSteps) * stairRise;
    const uOuter = uTerraceOut - st * stepRun;
    const vOuter = vTerraceOut - st * stepRun;
    // SW flight (descending -v, abutting right brick wall cleanly at u=8.3)
    boxUV(buckets.trim, uOuter, 8.3, vOuter, vOuter + stepRun + 0.05, foundationDrop, sy + 0.04, stepCol, plazaCol);
    // NW flight (descending -u, wrapping cleanly 90° around the corner to v=2.8)
    boxUV(buckets.trim, uOuter, uOuter + stepRun + 0.05, vOuter + stepRun + 0.05, 2.8, foundationDrop, sy + 0.04, stepCol, plazaCol);
  }

  // Yellow tactile warning strips at top of stairs
  const yellowTactile = new THREE.Color(0xe6c133);
  boxUV(buckets.trim, 0.0, 6.4, vTerraceOut - 0.05, vTerraceOut + 0.35, doorY + 0.04, doorY + 0.07, yellowTactile);
  boxUV(buckets.trim, uTerraceOut - 0.05, uTerraceOut + 0.35, -2.5, 2.2, doorY + 0.04, doorY + 0.07, yellowTactile);

  // G. Smooth Continuous Sloped Stainless-Steel Handrails + Vertical Stanchions on BOTH SW and NW Flights!
  const stairSpan = numSteps * stepRun;
  for (const rU of [0.3, 2.8, 5.4, 8.0]) {
    for (let k = 0; k <= 4; k++) {
      const f = k / 4;
      const vPos = vTerraceOut - f * stairSpan;
      const yStep = doorY - f * stairRise;
      boxUV(buckets.trim, rU - 0.026, rU + 0.026, vPos - 0.026, vPos + 0.026, yStep, yStep + 0.94, galvSteel);
    }
    slopedRailUV(rU, vTerraceOut, doorY + 0.90, rU, vTerraceOut - stairSpan, plazaG + 0.90, 0.032, galvSteel);
    slopedRailUV(rU, vTerraceOut, doorY + 0.48, rU, vTerraceOut - stairSpan, plazaG + 0.48, 0.020, silverFrame);
  }
  // NW flight continuous sloped handrail on left edge (v = 2.65)
  for (let k = 0; k <= 4; k++) {
    const f = k / 4;
    const uPos = uTerraceOut - f * stairSpan;
    const yStep = doorY - f * stairRise;
    boxUV(buckets.trim, uPos - 0.026, uPos + 0.026, 2.62, 2.68, yStep, yStep + 0.94, galvSteel);
  }
  slopedRailUV(uTerraceOut, 2.65, doorY + 0.90, uTerraceOut - stairSpan, 2.65, plazaG + 0.90, 0.032, galvSteel);
  slopedRailUV(uTerraceOut, 2.65, doorY + 0.48, uTerraceOut - stairSpan, 2.65, plazaG + 0.48, 0.020, silverFrame);

  // H. Left-Side Accessible Ramp + Continuous Sloped Guardrail along NW Wall + 3-Bin Recycling Station!
  // Continuous sloping slab. Both handrails and the stanchions follow the same endpoints.
  const rampEnd = 10.2;
  const rampAt = (u: number, v: number, y: number): [number, number, number] => {
    const [e, n] = uvToEN(u, v);
    return [e, y, -n];
  };
  const [toeE, toeN] = uvToEN(-1.8, rampEnd);
  const toeY = Math.max(plazaG + 0.06, terrain.heightAt(toeE, toeN) - datumY + 0.18);
  const rampA = rampAt(uTerraceOut, 3.2, doorY + 0.04), rampB = rampAt(-0.8, 3.2, doorY + 0.04);
  const rampC = rampAt(-0.8, rampEnd, toeY), rampD = rampAt(uTerraceOut, rampEnd, toeY);
  buckets.trim.quad(rampA, rampB, rampC, rampD, plazaCol);
  for (const [start, end] of [[rampA, rampB], [rampB, rampC], [rampC, rampD], [rampD, rampA]]) {
    buckets.trim.quad([start[0], foundationDrop, start[2]], [end[0], foundationDrop, end[2]], end, start, stepCol);
  }
  for (const u of [uTerraceOut, -0.8]) {
    for (let k = 0; k <= 5; k++) {
      const f = k / 5, v = 3.2 + f * (rampEnd - 3.2);
      const y = (1 - f) * (doorY + 0.04) + f * toeY;
      boxUV(buckets.trim, u - 0.03, u + 0.03, v - 0.03, v + 0.03, y - 0.02, y + 0.92, galvSteel);
    }
    slopedRailUV(u, 3.2, doorY + 0.94, u, rampEnd, toeY + 0.90, 0.032, galvSteel);
  }
  // 3-Bin Waste & Recycling Station at bottom-left corner of NW steps (media_1796358232604!)
  const binFrame = new THREE.Color(0x2c2f34);
  const binU = uTerraceOut - stairSpan - 0.95;
  const [binE, binN] = uvToEN(binU + 0.36, 2.15);
  const binG = terrain.isFlat ? plazaG : Math.max(plazaG, terrain.heightAt(binE, binN) - datumY + 0.04);
  boxUV(buckets.trim, binU, binU + 0.72, 1.25, 3.05, binG, binG + 1.01, binFrame);
  boxUV(buckets.trim, binU - 0.04, binU, 1.33, 1.85, binG + 0.18, binG + 0.84, new THREE.Color(0x4a4f56)); // garbage
  boxUV(buckets.trim, binU - 0.04, binU, 1.91, 2.43, binG + 0.18, binG + 0.84, new THREE.Color(0x2c6eb8)); // blue recycling
  boxUV(buckets.trim, binU - 0.04, binU, 2.49, 2.97, binG + 0.18, binG + 0.84, new THREE.Color(0x3b7a4c)); // organics

  // I. Right-Side SW Plaza Details OUTSIDE `e7` (v ≈ -3.6) & `e9` (media_1796355539190):
  // Sleek dark-gray metal bench on concrete plaza in front of the 2 tall vertical windows on e7
  boxUV(buckets.trim, 9.8, 11.7, -5.2, -4.6, plazaG + 0.44, plazaG + 0.50, charcoal);
  boxUV(buckets.trim, 9.8, 11.7, -4.67, -4.60, plazaG + 0.50, plazaG + 0.88, charcoal);
  boxUV(buckets.trim, 9.95, 10.05, -5.15, -4.65, plazaG + 0.04, plazaG + 0.46, charcoal);
  boxUV(buckets.trim, 11.45, 11.55, -5.15, -4.65, plazaG + 0.04, plazaG + 0.46, charcoal);
  // Sunken basement stair galvanized picket railing + yellow tactile strip
  for (let p = 0; p <= 8; p++) {
    const pu = 12.8 + p * 0.45;
    boxUV(buckets.trim, pu - 0.025, pu + 0.025, -5.85, -5.79, plazaG + 0.04, plazaG + 0.98, galvSteel);
  }
  boxUV(buckets.trim, 12.75, 16.45, -5.86, -5.78, plazaG + 0.94, plazaG + 1.00, galvSteel);
  boxUV(buckets.trim, 12.75, 12.83, -5.85, -3.75, plazaG + 0.94, plazaG + 1.00, galvSteel);
  boxUV(buckets.trim, 16.37, 16.45, -5.85, -3.75, plazaG + 0.94, plazaG + 1.00, galvSteel);
  boxUV(buckets.trim, 14.5, 16.4, -6.55, -5.95, plazaG + 0.05, plazaG + 0.08, yellowTactile);
  // Burgundy ornamental shrub planter bed along the ground-floor windows right beside the railing!
  boxUV(buckets.foliage, 16.6, 23.6, -5.6, -3.8, plazaG + 0.04, plazaG + 0.84, shrubCol);

  // Add ONLY verified extra entrances on CMH (exact OSM nodes or snapped footpaths, never passing sidewalks!)
  const verifiedCmh = collectVerifiedEntrances(podiumRing, entrances, nearFootways, 6.0);
  for (const hit of verifiedCmh) {
    if (Math.hypot(hit.projE - p0E, hit.projN - p0N) < 10.0) continue;
    const hnE = hit.tN, hnN = -hit.tE;
    if (hnE > 0.45 && hnN < -0.45) continue;
    const doorW = Math.min(Math.max(hit.edgeLen - 0.20, 1.2), 3.0);
    const entDoorY = sampleDoorGroundY(terrain, datumY, hit.projE, hit.projN, hit.tE, hit.tN, doorW * 0.5, 0.10);
    addGlazedDoubleDoor(buckets, hit.projE, hit.projN, hit.tE, hit.tN, doorW, 2.75, 0.10, silverFrame, skyGlass, 0.55, foundationDrop, entDoorY, terrain, datumY);
    buckets.panel.wallBox(hit.projE, hit.projN, hit.tE, hit.tN, entDoorY + 2.85, entDoorY + 3.12, Math.max(doorW * 0.62, 1.0), 0, 1.6, canopySilver, silverPanel);
  }
}

// ---------- 2. Beck Hall & Eby Hall — Street View Matched (final_step_128.png & final_step_92.png) ----------

function buildTowerHall(
  b: Building,
  buckets: UWPBuckets,
  terrain: Terrain,
  datumY: number,
  foundationDrop = 0,
): void {
  const ring = b.footprint;
  // UWPTowers.glb (c237f94). The membrane is at 36.65 / 36.72 m,
  // measured from the 0.306 m lobby floor. Mechanical rooms sit above it.
  const h = b.id === UWP_IDS.eby ? 36.41 : 36.34;

  // Exact Street View palette verified from final_step_128.png (Eby & Beck) & final_step_92.png
  const baseBrick = new THREE.Color(0x966757);      // 1-storey reddish-brown brick ground base
  const darkFascia = new THREE.Color(0x3e352f);     // dark brown/charcoal fascia over base
  const creamPier = new THREE.Color(0xe3ded3);      // warm off-white/cream concrete end piers & top cap
  const khakiSpandrel = new THREE.Color(0xa0937b);  // warm olive-brown fluted spandrel panels (final_step_128.png!)
  const cornerNotch = new THREE.Color(0x6d4a40);    // small reddish-brown floor-level corner blocks
  const whiteMullion = new THREE.Color(0xe8ebee);   // crisp white/silver mullions
  const darkFrame = new THREE.Color(0x4d5258);
  const glassCol = new THREE.Color(0xb6c7cf);       // bright sky-reflective ribbon glass (final_step_128.png!)
  const lobbyGlass = new THREE.Color(0x64859b);
  const roofCol = new THREE.Color(0x73767b);

  const baseH = 3.44;

  // 1-storey reddish-brown brick base extends cleanly down to ground (no gray slab!) + dark brown fascia
  addSolidWalls(buckets.brick, ring, foundationDrop, baseH - 0.55, baseBrick, 3.6, true);
  addPerimeterBand(buckets.trim, ring, baseH - 0.60, baseH + 0.05, 0.24, darkFascia);

  // Upper 12-storey shaft: warm olive-khaki fluted siding + cream concrete crown & roof
  addSolidWalls(buckets.siding, ring, baseH, h - 1.2, khakiSpandrel, 4.0, false);
  addSolidWalls(buckets.siding, ring, h - 1.2, h, creamPier, 4.0, false);
  addFlatCap(buckets.roof, ring, h, roofCol);
  addParapet(buckets.trim, ring, h, 0.70, 0.42, creamPier);
  addPerimeterBand(buckets.trim, ring, h - 0.25, h + 0.70, 0.20, creamPier);

  const upperFloors = 12;
  const floorH = 2.64;

  for (let i = 0; i < ring.length; i++) {
    const [x1, y1] = ring[i], [x2, y2] = ring[(i + 1) % ring.length];
    const dx = x2 - x1, dy = y2 - y1, len = Math.hypot(dx, dy);
    if (len < 1.0) continue;
    const tE = dx / len, tN = dy / len;
    const midE = (x1 + x2) * 0.5, midN = (y1 + y2) * 0.5;

    if (len < 5.0) {
      buckets.siding.wallRelief(midE, midN, tE, tN, baseH, h, len * 0.5, 0, 0.14, creamPier);
      for (let fl = 0; fl < upperFloors; fl++) {
        const fy = baseH + fl * floorH;
        buckets.trim.wallRelief(midE, midN, tE, tN, fy + 0.15, fy + 0.75, Math.min(len * 0.32, 0.55), 0.12, 0.20, cornerNotch);
      }
      continue;
    }

    const pierW = Math.min(2.1, len * 0.13);
    buckets.siding.wallRelief(x1 + pierW * 0.5 * tE, y1 + pierW * 0.5 * tN, tE, tN, baseH, h, pierW * 0.5, 0, 0.16, creamPier);
    buckets.siding.wallRelief(x2 - pierW * 0.5 * tE, y2 - pierW * 0.5 * tN, tE, tN, baseH, h, pierW * 0.5, 0, 0.16, creamPier);

    // zoEFVN-_kgKbt_5FC5Pa7A and 9BydprewtiONsBYcHo-EgA (2020-10):
    // the long elevations have one continuous ribbon between the two end piers.
    const segW = len - 2 * pierW;
    for (let fl = 0; fl < upperFloors; fl++) {
      const fy = baseH + fl * floorH;
      addWindow3D(buckets, midE, midN, tE, tN, fy + 1.25, fy + floorH - 0.12, segW, {
        frameCol: darkFrame, mullionCol: whiteMullion, glassCol,
        cols: Math.max(2, Math.round(segW / 1.12)),
      });
    }
  }

  // Rooftop mechanical penthouse
  const ob = orientedBounds(ring);
  const [cx, cy] = centroid(ring);
  buckets.siding.wallBox(cx, cy, ob.ux, ob.uy, h, h + 4.2, 5.2, -4.4, 4.4, creamPier, roofCol);
  buckets.trim.wallBox(cx, cy, ob.ux, ob.uy, h + 4.0, h + 4.5, 5.45, -4.65, 4.65, darkFascia);

  const front = b.id === UWP_IDS.eby ? residences.eby : residences.beck;
  const hit = projectOntoRing(...front.door, ring);
  const doorY = sampleDoorGroundY(terrain, datumY, hit.projE, hit.projN, hit.tE, hit.tN, 2.85, 0.12);
  addGlazedDoubleDoor(buckets, hit.projE, hit.projN, hit.tE, hit.tN,
    5.7, 2.55, 0.12, whiteMullion, lobbyGlass, 0, foundationDrop, doorY, terrain, datumY);
  if (front === residences.eby) {
    addApproachRails(buckets.trim, front, terrain, datumY, 8.55, 1.38);
  }
}

// The guard rails follow the same finished walk as the player. Split each
// span at a post so the top rail follows changes of grade without gaps.
function addApproachRails(
  trim: Accum, entry: ResidenceFrontage, terrain: Terrain, datum: number, run: number, half: number,
): void {
  const metal = new THREE.Color(0xc5c8c8);
  function span(a: Vec2, b: Vec2) {
    const dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy);
    const count = Math.max(1, Math.ceil(len / 1.75));
    let prev = 0;
    for (let i = 0; i <= count; i++) {
      const x = a[0] + dx * i / count, y = a[1] + dy * i / count;
      const z = terrain.surfaceHeightAt(x, y) - datum;
      trim.wallBox(x, y, dx / len, dy / len, z - 0.06, z + 0.97, 0.032, -0.032, 0.032, metal);
      if (i) for (const height of [0.48, 0.97]) {
        const mid = (z + prev) / 2 + height;
        trim.wallBox(x - dx / (2 * count), y - dy / (2 * count), dx / len, dy / len,
          mid - 0.027, mid + 0.027, len / (2 * count), -0.03, 0.03, metal, metal, (z - prev) * count / len);
      }
      prev = z;
    }
  }
  for (const side of [-1, 1]) {
    const edge = entry.landing - 0.08;
    const start = entry.point(side * half, edge);
    if (run > edge) span(start, entry.point(side * half, run));
    span(start, entry.point(side * ((side < 0 ? entry.left : entry.right) - 1.2), edge));
  }
}

// ---------- 3. UW Place Grand Commons — Street View Matched (final_step_128.png) ----------

function buildGrandCommons(
  b: Building,
  buckets: UWPBuckets,
  terrain: Terrain,
  datumY: number,
  foundationDrop = 0,
): void {
  const ring = b.footprint;
  const h = 3.36; // UWPTowers.glb, Commons roof above the shared lobby floor

  const brickCol = new THREE.Color(0x6e473c);     // reddish-brown brick connector wings
  const creamFascia = new THREE.Color(0xdfdbd0);  // thick light-cream precast roof fascia (final_step_128.png!)
  const darkTrim = new THREE.Color(0x3b3f45);
  const silverFrame = new THREE.Color(0xdce0e5);
  const glassCol = new THREE.Color(0x69889e);
  const roofCol = new THREE.Color(0x6d7076);

  // Brick walls go directly into the ground (no gray plinth skirt!)
  addSolidWalls(buckets.brick, ring, foundationDrop, h - 0.55, brickCol, 3.6, true);
  addFlatCap(buckets.roof, ring, h, roofCol);

  // Thick light-cream overhanging precast roof fascia band (Street View hallmark in final_step_128.png!)
  addPerimeterBand(buckets.panel, ring, h - 0.60, h + 0.12, 0.42, creamFascia, roofCol);
  addPerimeterBand(buckets.trim, ring, h + 0.08, h + 0.22, 0.45, darkTrim);

  // The garden door is recessed in UWPTowers. Seat it on the nearest
  // exterior wall of our solid Commons footprint.
  const gcHits = [projectOntoRing(622.92, 32.13, ring), projectOntoRing(635.59, 10.67, ring)];

  for (const eh of gcHits) {
    const doorW = Math.min(eh.edgeLen - 0.6, 3.6);
    if (doorW < 1.6) continue;
    const rawY = sampleDoorGroundY(terrain, datumY, eh.projE, eh.projN, eh.tE, eh.tN, doorW * 0.5, 0.12);
    const doorY = Math.max(foundationDrop + 0.25, Math.min(h - 3.0, rawY));
    addGlazedDoubleDoor(
      buckets,
      eh.projE, eh.projN,
      eh.tE, eh.tN,
      doorW, 2.85, 0.12,
      silverFrame, glassCol,
      0.9,
      foundationDrop,
      doorY,
      terrain,
      datumY,
    );
  }

  // Storefront glass curtain walls on lobby facades (keeping Eby-side service brick wall clean as seen in final_step_128.png!)
  for (let i = 0; i < ring.length; i++) {
    const [x1, y1] = ring[i], [x2, y2] = ring[(i + 1) % ring.length];
    const dx = x2 - x1, dy = y2 - y1, len = Math.hypot(dx, dy);
    if (len < 5.5) continue;
    const tE = dx / len, tN = dy / len;
    const midE = (x1 + x2) * 0.5, midN = (y1 + y2) * 0.5;
    if (gcHits.some((e) => e.edgeIdx === i && Math.hypot(e.projE - midE, e.projN - midN) < (len - 2.2) * 0.45)) continue;
    // West/Eby-side brick service wall stays solid brick (matches right side of Grand Commons in final_step_128.png)
    if (midE < 622 && midN > 18) continue;
    const localG = terrain.isFlat ? 0 : terrain.heightAt(midE + tN * 0.4, midN - tE * 0.4) - datumY;
    const winBot = Math.max(0.45, localG + 0.40);
    if (winBot >= h - 1.55) continue;
    addWindow3D(buckets, midE, midN, tE, tN, winBot, h - 1.18, len - 2.4, {
      frameCol: silverFrame,
      mullionCol: silverFrame,
      glassCol,
      cols: Math.max(2, Math.round((len - 2.4) / 1.9)),
      hasTransom: true,
    });
  }

  // Raised clerestory / rooftop mechanical monitor visible above Grand Commons in final_step_128.png
  const ob = orientedBounds(ring);
  const [cx, cy] = centroid(ring);
  buckets.panel.wallBox(cx, cy, ob.ux, ob.uy, h, h + 1.54, 3.6, -2.4, 2.4, new THREE.Color(0x5a5d66), roofCol);
  buckets.trim.wallBox(cx, cy, ob.ux, ob.uy, h + 1.65, h + 1.95, 3.8, -2.6, 2.6, creamFascia);
}

// ---------- 4. The 4 UWP Courts — Stepped North/South Wings + Street View Matched Facades ----------

function buildUWPCourt(
  vestibules: Obstacle[],
  b: Building,
  entrances: Entrance[],
  nearFootways: Path[],
  buckets: UWPBuckets,
  terrain: Terrain,
): void {
  // Exact Street View palette verified from Images 2, 3, final_step_92.png & final_step_128.png
  const creamSiding = new THREE.Color(0xded7c1);   // warm beige/cream vertical ribbed precast panels down to grass
  const mustardAccent = new THREE.Color(0xbfa858); // subtle mustard-ochre stairwell accent bands
  const bronzeCoping = new THREE.Color(0x403830);  // thin dark-bronze roof coping fascia
  const frameCol = new THREE.Color(0x5a5f64);      // slim dark-silver/bronze window frames
  const mullionCol = new THREE.Color(0xb0b6bc);    // light-silver casement center mullion
  const linkBrick = new THREE.Color(0x754b3e);     // 1-storey reddish-brown brick main entrance links
  const linkFascia = new THREE.Color(0x3d342e);    // dark brown/charcoal metal fascia on brick links
  const whiteFrame = new THREE.Color(0xe6e8eb);    // white/silver glazed entrance doors
  const glassCol = new THREE.Color(0x87a1b0);      // realistic sky-reflective blue-gray glass (not black boxes!)
  const doorGlass = new THREE.Color(0x638296);
  const roofCol = new THREE.Color(0x74777c);

  // Split C-shaped Court cleanly into North & South stepped wings seated at their own local terrain height!
  const wings = splitCourtIntoSteppedWings(b, terrain);

  // Lay out the one-storey pavilions independently of survey splits.
  // Their fronts can span two edges and need not parallel either one.
  const lobbies = COURT_LOBBIES[b.id];
  for (const entry of lobbies) {
    const { door, left, right, point, depth, normal: [u, v] } = entry;
    const half = (left + right) / 2;
    const [e, n] = point((right - left) / 2, 0);
    const doorY = sampleDoorGroundY(terrain, 0, ...door, -v, u, 1.42, 0.04);
    const top = doorY + 3.07;
    const footprint = [point(-left, -depth), point(-left, 0), point(right, 0), point(right, -depth)];
    vestibules.push({ footprint, maxY: top });
    const bottom = Math.min(doorY, ...footprint.map(p => terrain.heightAt(...p))) - 0.45;
    buckets.brick.wallBox(e, n, -v, u, bottom, top - 0.22, half, -depth, 0, linkBrick);
    buckets.trim.wallBox(e, n, -v, u, top - 0.25, top, half + 0.12, -depth, 0.55, linkFascia, roofCol);
    buckets.trim.wallBox(e, n, -v, u, top - 0.11, top - 0.065, half + 0.13, 0.55, 0.57, mullionCol);
    addGlazedDoubleDoor(buckets, ...door, -v, u, 2.84, 2.57, 0.04,
      whiteFrame, doorGlass, 0, bottom, doorY, terrain);
    if (entry === residences.wellesleySouth || entry === residences.wilmotSouth) {
      addApproachRails(buckets.trim, entry, terrain, 0, entry === residences.wellesleySouth ? 5.45 : 0, 1.29);
    }
  }

  for (const wing of wings) {
    const ring = wing.ring;
    const datumY = wing.baseY;
    const floors = 3;
    const copingH = 0.28;
    const baseStart = 0.15;
    const floorH = 3.05;
    const h = baseStart + floors * floorH + copingH;

    const minWingY = terrain.isFlat ? 0 : Math.min(...ring.map(([e, n]) => terrain.heightAt(e, n)));
    const foundationDrop = terrain.isFlat ? 0 : Math.min(0, minWingY - datumY) - 2.4;

    setBucketsYOffset(buckets, datumY);

    // Warm cream vertical ribbed precast panels go cleanly ALL THE WAY INTO the sloping lawn (ZERO gray plinth!)
    addSolidWalls(buckets.siding, ring, foundationDrop, h - copingH + 0.04, creamSiding, 3.6, true);
    addFlatCap(buckets.roof, ring, h, roofCol);
    addPerimeterBand(buckets.trim, ring, h - copingH, h + 0.07, 0.11, bronzeCoping, roofCol);
    addParapet(buckets.trim, ring, h, 0.20, 0.20, bronzeCoping);

    const isSeamEdge = (x1: number, y1: number, x2: number, y2: number): boolean => {
      if (!wing.cutLine) return false;
      const { cx, cy, ux, uy, uCut } = wing.cutLine;
      const u1 = (x1 - cx) * ux + (y1 - cy) * uy;
      const u2 = (x2 - cx) * ux + (y2 - cy) * uy;
      return Math.abs(u1 - uCut) < 0.25 && Math.abs(u2 - uCut) < 0.25;
    };

    // Collect ONLY verified real entrances (OSM entrance nodes + direct snapped footpath endpoints, dist < 0.85 m!)
    const rawHits = collectVerifiedEntrances(ring, entrances, nearFootways, 3.2).filter((eh) => {
      if (lobbies.some(entry => Math.hypot(eh.projE - entry.door[0], eh.projN - entry.door[1]) < 9)) return false;
      const a = ring[eh.edgeIdx], c = ring[(eh.edgeIdx + 1) % ring.length];
      return !isSeamEdge(a[0], a[1], c[0], c[1]);
    });

    const placedDoors: { edgeIdx: number; e: number; n: number; halfW: number; y0: number; y1: number }[] = [];

    for (const eh of rawHits) {
      const baseOff = 0.10;
      const isNarrowNotch = eh.edgeLen < 2.2;
      const doorW = isNarrowNotch
        ? Math.min(Math.max(eh.edgeLen - 0.12, 1.05), 1.85)
        : Math.min(eh.edgeLen - 0.45, 2.55);
      if (doorW < 0.90) continue;

      // Seat strictly at MINIMUM terrain height across the door threshold so ZERO doorways ever float!
      const rawY = sampleDoorGroundY(terrain, datumY, eh.projE, eh.projN, eh.tE, eh.tN, doorW * 0.5, baseOff);
      const doorY = Math.max(foundationDrop + 0.25, Math.min(h - 3.1, rawY));
      // Flush threshold attaches cleanly to arriving footpath without protruding out as a shelf!
      const apronD = eh.dist < 0.85 ? Math.max(0.35, eh.dist + 0.30) : 0.65;

      // Clean recessed glazed doorway + slim flat dark-bronze rain canopy directly in cream siding
      const doorH = 2.50;
      const canopyW = isNarrowNotch ? Math.max(doorW + 0.35, eh.edgeLen + 0.10) : Math.min(eh.edgeLen - 0.15, doorW + 0.75);
      const canopyD = 1.15;
      buckets.trim.wallRelief(eh.projE, eh.projN, eh.tE, eh.tN, doorY, doorY + doorH + 0.16, doorW * 0.5 + 0.10, 0, 0.10, frameCol);
      buckets.trim.wallBox(eh.projE, eh.projN, eh.tE, eh.tN, doorY + doorH + 0.12, doorY + doorH + 0.32, canopyW * 0.5, 0, canopyD, bronzeCoping, roofCol);
      addGlazedDoubleDoor(
        buckets,
        eh.projE, eh.projN,
        eh.tE, eh.tN,
        doorW, doorH, 0.10,
        whiteFrame, doorGlass,
        apronD,
        foundationDrop,
        doorY,
        terrain,
        datumY,
      );
      placedDoors.push({ edgeIdx: eh.edgeIdx, e: eh.projE, n: eh.projN, halfW: canopyW * 0.5 + 0.4, y0: doorY - 0.4, y1: doorY + doorH + 0.6 });
    }

    const entryEdgeSet = new Set(rawHits.map((e) => e.edgeIdx));

    // Street-View-confirmed balconies and white panels on this wing (projected onto its own walls only).
    const balconyHits = (COURT_BALCONIES[b.id] ?? [])
      .map(([e, n]) => projectOntoRing(e, n, ring))
      .filter((hit) => hit.dist < 2.0 && hit.edgeLen >= 6.0);
    const whiteHits = (COURT_WHITE_PANELS[b.id] ?? [])
      .map(([e0, n0, e1, n1]) => {
        const a = projectOntoRing(e0, n0, ring), c = projectOntoRing(e1, n1, ring);
        return { a, c };
      })
      .filter(({ a, c }) => a.edgeIdx === c.edgeIdx && a.dist < 2.0 && c.dist < 2.0);
    const BALCONY_HALF_W = b.id === UWP_IDS.waterloo ? 1.88 : 1.25;
    const featureNear = (edgeIdx: number, e: number, n: number, halfW: number): boolean =>
      balconyHits.some((bh) => bh.edgeIdx === edgeIdx && Math.hypot(bh.projE - e, bh.projN - n) < BALCONY_HALF_W + halfW + 0.25) ||
      whiteHits.some(({ a, c }) => {
        if (a.edgeIdx !== edgeIdx) return false;
        const mE = (a.projE + c.projE) * 0.5, mN = (a.projN + c.projN) * 0.5;
        return Math.hypot(mE - e, mN - n) < Math.hypot(c.projE - a.projE, c.projN - a.projN) * 0.5 + halfW + 0.2;
      });

    // Use the parent edge as the station origin. A wing cut can split a
    // long wall and must not restart the pattern or add a window on the cut.
    for (let i = 0; i < ring.length; i++) {
      const [x, y] = ring[i], [ex, ey] = ring[(i + 1) % ring.length];
      if (isSeamEdge(x, y, ex, ey) || Math.hypot(ex - x, ey - y) < 1) continue;
      const hit = projectOntoRing((x + ex) / 2, (y + ey) / 2, b.footprint);
      const { edgeIdx, edgeLen, tE, tN } = hit;
      const pattern = COURT_BAYS[b.id][edgeIdx];
      if (!pattern || pattern === "-") {
        if (b.id === UWP_IDS.waterloo && edgeIdx === 36 && !entryEdgeSet.has(i)) {
          buckets.siding.wallRelief(hit.projE, hit.projN, tE, tN, foundationDrop, h - copingH, 0.72, 0, 0.05, mustardAccent);
        }
        continue;
      }
      const [ax, ay] = b.footprint[edgeIdx];
      const widths = [...pattern].map(c => c === "n" ? 0.76 : c.toLowerCase() === "w" ? 2.15 : 1.44);
      const gap = (edgeLen - widths.reduce((a, b) => a + b, 0)) / widths.length;
      let station = gap / 2;
      for (const [j, width] of widths.entries()) {
        const e = ax + (station + width / 2) * tE, n = ay + (station + width / 2) * tN;
        station += width + gap;
        if ((e - x) * tE + (n - y) * tN < width / 2 || (ex - e) * tE + (ey - n) * tN < width / 2) continue;
        if (featureNear(i, e, n, width / 2)) continue;
        const ground = terrain.heightAt(e + tN * 0.4, n - tE * 0.4) - datumY;
        const first = pattern[j] === pattern[j].toUpperCase() ? 1 : 0;
        for (let fl = first; fl < floors; fl++) {
          const fy = baseStart + fl * floorH;
          const sill = Math.max(fy + 0.84, ground + 0.35);
          const head = fy + 2.2;
          if (head - sill < 0.7 || placedDoors.some(d => d.edgeIdx === i &&
            Math.hypot(d.e - e, d.n - n) < d.halfW + width / 2 && sill < d.y1 && head > d.y0)) continue;
          addWindow3D(buckets, e, n, tE, tN, sill, head, width,
            { frameCol, mullionCol, glassCol, cols: width < 1 ? 1 : width > 2 ? 3 : 2 });
        }
      }
    }

    const balconyShade = new THREE.Color(0x6f6a5f);
    const railCol = new THREE.Color(0x8d9196);
    for (const bh of balconyHits) {
      const nE = bh.tN, nN = -bh.tE;
      const localG = terrain.isFlat ? 0 : terrain.heightAt(bh.projE + nE * 0.5, bh.projN + nN * 0.5) - datumY;
      for (let fl = 0; fl < floors; fl++) {
        const fy = baseStart + fl * floorH;
        const slabY = Math.max(fy, localG + 0.05);
        // Shaded recess behind the balcony with a glazed patio door
        buckets.trim.wallRelief(bh.projE, bh.projN, bh.tE, bh.tN, slabY, fy + floorH - 0.25, BALCONY_HALF_W, 0, 0.03, balconyShade);
        addWindow3D(buckets, bh.projE, bh.projN, bh.tE, bh.tN, slabY + 0.05, slabY + 2.15, BALCONY_HALF_W * 1.2, {
          frameCol, mullionCol, glassCol, cols: 2, hasTransom: false, baseOffset: 0.03,
        });
        // Thin slab + railing top rail + balusters, 0.9 m out from the wall
        buckets.trim.wallBox(bh.projE, bh.projN, bh.tE, bh.tN, slabY - 0.12, slabY, BALCONY_HALF_W, 0, 0.9, creamSiding);
        buckets.trim.wallBox(bh.projE, bh.projN, bh.tE, bh.tN, slabY + 0.98, slabY + 1.04, BALCONY_HALF_W, 0.84, 0.9, railCol);
        for (let k = 0; k <= 8; k++) {
          const s0 = -BALCONY_HALF_W + (k / 8) * BALCONY_HALF_W * 2;
          buckets.trim.wallBox(bh.projE + s0 * bh.tE, bh.projN + s0 * bh.tN, bh.tE, bh.tN, slabY, slabY + 0.98, 0.018, 0.85, 0.89, railCol);
        }
      }
    }

    const whitePanel = new THREE.Color(0xf1f0ec);
    for (const { a, c } of whiteHits) {
      const mE = (a.projE + c.projE) * 0.5, mN = (a.projN + c.projN) * 0.5;
      const halfW = Math.hypot(c.projE - a.projE, c.projN - a.projN) * 0.5;
      buckets.siding.wallRelief(mE, mN, a.tE, a.tN, foundationDrop, h - copingH, halfW, 0, 0.04, whitePanel);
      // Single stacked window per storey, as on Street View
      for (let fl = 0; fl < floors; fl++) {
        const fy = baseStart + fl * floorH;
        addWindow3D(buckets, mE, mN, a.tE, a.tN, fy + 1.05, fy + floorH - 0.65, 0.95, {
          frameCol, mullionCol, glassCol, cols: 1, hasTransom: false, baseOffset: 0.04,
        });
      }
    }

    setBucketsYOffset(buckets, 0);
  }
}

// ---------- 5. Stylized Low-Poly Parked Cars & UWP Parking Lots ----------

/**
 * Push a crisp stylized low-poly parked vehicle (sedan, hatchback, or SUV) at `(e, n)`
 * facing unit direction `(fE, fN)` in `(east, north)` local metres, tilted smoothly to match
 * the sloped parking lot surface so all 4 tires sit flush on the asphalt.
 */
function addParkedCar(
  buckets: UWPBuckets,
  e: number, n: number,
  fE: number, fN: number,
  style: "sedan" | "hatch" | "suv",
  bodyCol: THREE.Color,
  terrain: Terrain,
  lotOffset: number,
): void {
  // Record start vertex indices so we can tilt all emitted car vertices onto the exact local terrain plane.
  const carBuckets: Accum[] = [buckets.asphalt, buckets.car, buckets.trim, buckets.glass, buckets.glow];
  const starts = carBuckets.map((acc) => acc.pos.length);

  // Use `f` (forward) as outward normal `n` and `r = (-fN, fE)` as tangent `t` so wallBox aligns cleanly:
  // wallBox: tangent `(tE, tN)`, outward normal `(tN, -tE)`. Setting `tE = -fN, tN = fE` gives outward normal `(fE, fN)`!
  const tE = -fN, tN = fE;

  const isSUV = style === "suv";
  const isHatch = style === "hatch";
  const halfW = isSUV ? 0.92 : 0.86;
  const halfL = isSUV ? 2.15 : isHatch ? 1.86 : 2.08;
  const chassisY0 = isSUV ? 0.28 : 0.22;
  const beltY = isSUV ? 0.92 : 0.76;
  const roofY = isSUV ? 1.56 : isHatch ? 1.34 : 1.30;
  const roofCol = bodyCol.clone().multiplyScalar(1.06);
  const glassCol = new THREE.Color(0x283642);
  const tireCol = new THREE.Color(0x222428);
  const rimCol = new THREE.Color(0xbcc0c6);
  const bumperCol = new THREE.Color(0x2e3136);
  const headLight = new THREE.Color(0xf7f5e8);
  const tailLight = new THREE.Color(0xc8322c);

  // Subtle dark contact shadow pad sitting cleanly on top of the draped parking lot asphalt
  buckets.asphalt.wallBox(e, n, tE, tN, 0.005, 0.011, halfW + 0.08, -(halfL + 0.08), halfL + 0.08, new THREE.Color(0x3a3c40));

  // Main lower body + subtle dark bumpers
  buckets.car.wallBox(e, n, tE, tN, chassisY0, beltY, halfW, -halfL, halfL, bodyCol, roofCol);
  buckets.trim.wallBox(e, n, tE, tN, chassisY0 - 0.04, chassisY0 + 0.20, halfW + 0.02, halfL - 0.14, halfL + 0.04, bumperCol);
  buckets.trim.wallBox(e, n, tE, tN, chassisY0 - 0.04, chassisY0 + 0.20, halfW + 0.02, -(halfL + 0.04), -(halfL - 0.14), bumperCol);

  // Upper greenhouse cabin (inset slightly from hood & trunk)
  const cabBack = isSUV ? -halfL + 0.22 : isHatch ? -halfL + 0.26 : -halfL + 0.60;
  const cabFront = isSUV ? halfL - 0.90 : halfL - 0.88;
  const cabHalfW = halfW - 0.11;
  buckets.glass.wallBox(e, n, tE, tN, beltY - 0.02, roofY - 0.08, cabHalfW, cabBack, cabFront, glassCol);
  // Roof cap
  buckets.car.wallBox(e, n, tE, tN, roofY - 0.09, roofY, cabHalfW - 0.02, cabBack + 0.08, cabFront - 0.08, roofCol, roofCol);

  // Headlights (front) & taillights (rear)
  for (const side of [-1, 1]) {
    const lx = side * (halfW - 0.24);
    buckets.glow.wallBox(e + lx * tE, n + lx * tN, tE, tN, beltY - 0.26, beltY - 0.10, 0.18, halfL - 0.02, halfL + 0.03, headLight);
    buckets.trim.wallBox(e + lx * tE, n + lx * tN, tE, tN, beltY - 0.26, beltY - 0.10, 0.20, -(halfL + 0.03), -(halfL - 0.02), tailLight);
  }

  // 4 tires + hubcaps sitting squarely on y=0 before terrain plane tilt
  const wheelR = isSUV ? 0.32 : 0.27;
  const wheelX = halfW - 0.06;
  const wheelFront = halfL - 0.64;
  const wheelRear = -(halfL - 0.64);
  for (const wy of [wheelFront, wheelRear]) {
    for (const side of [-1, 1]) {
      const we = e + side * wheelX * tE + wy * fE;
      const wn = n + side * wheelX * tN + wy * fN;
      buckets.trim.wallBox(we, wn, tE, tN, 0, wheelR * 2, 0.12, -wheelR, wheelR, tireCol);
      buckets.trim.wallBox(we + side * 0.05 * tE, wn + side * 0.05 * tN, tE, tN, wheelR * 0.55, wheelR * 1.45, 0.09, -wheelR * 0.45, wheelR * 0.45, rimCol);
    }
  }

  // Elevate and tilt every emitted vertex onto the exact local terrain tangent plane!
  const gy = terrain.heightAt(e, n) + lotOffset;
  let dhde = 0, dhdn = 0;
  if (!terrain.isFlat) {
    const eps = 1.5;
    dhde = (terrain.heightAt(e + eps, n) - terrain.heightAt(e - eps, n)) / (2 * eps);
    dhdn = (terrain.heightAt(e, n + eps) - terrain.heightAt(e, n - eps)) / (2 * eps);
  }
  // A01 lots follow the (smoothed) ground rather than a plane: lift the tangent plane by however far the
  // ground rises above it under the car's corners so the contact pad and tyres never sink into the asphalt.
  let lift = 0;
  if (!terrain.isFlat) {
    for (const sw of [-1, 1]) for (const sl of [-1, 1]) {
      const ce = e + sw * (halfW + 0.1) * tE + sl * (halfL + 0.1) * fE;
      const cn = n + sw * (halfW + 0.1) * tN + sl * (halfL + 0.1) * fN;
      lift = Math.max(lift, terrain.heightAt(ce, cn) + lotOffset - (gy + (ce - e) * dhde + (cn - n) * dhdn));
    }
  }
  const gyL = gy + lift;
  for (let bi = 0; bi < carBuckets.length; bi++) {
    const pos = carBuckets[bi].pos;
    for (let idx = starts[bi]; idx < pos.length; idx += 3) {
      const vx = pos[idx];
      const vz = pos[idx + 2];
      pos[idx + 1] += gyL + (vx - e) * dhde + (-vz - n) * dhdn;
    }
  }
}

/**
 * Add a seamless MITERED terrain-hugging perimeter curb around a parking lot.
 * Uses `offsetRing(ring, curbW)` so every corner connects cleanly in one continuous border
 * with ZERO corner gaps or overlaps, stopping flush at roads, adjacent lots, and walkways.
 */
function addClippedLotCurb(
  acc: Accum,
  ring: Vec2[],
  lotId: string,
  lotOffset: number,
  pavement: PavementIndex,
  lotTerrain: Terrain,
  ground: Terrain,
  col: THREE.Color,
): void {
  const topCol = col.clone().multiplyScalar(1.07);
  const sideCol = col.clone().multiplyScalar(0.84);
  const curbTopOff = lotOffset + 0.11;
  const curbW = 0.22;
  const n = ring.length;
  const outer = offsetRing(ring, curbW);

  const pushMiterCurb = (
    i0: Vec2, o0: Vec2,
    i1: Vec2, o1: Vec2,
  ) => {
    const gi0 = lotTerrain.heightAt(i0[0], i0[1]);
    const gi1 = lotTerrain.heightAt(i1[0], i1[1]);
    const go0 = lotTerrain.heightAt(o0[0], o0[1]);
    const go1 = lotTerrain.heightAt(o1[0], o1[1]);

    const topI0 = gi0 + curbTopOff, topI1 = gi1 + curbTopOff;
    const topO0 = go0 + curbTopOff, topO1 = go1 + curbTopOff;
    const botI0 = lotTerrain.isFlat ? 0 : Math.min(gi0, ground.heightAt(i0[0], i0[1])) - 0.35;
    const botI1 = lotTerrain.isFlat ? 0 : Math.min(gi1, ground.heightAt(i1[0], i1[1])) - 0.35;
    const botO0 = lotTerrain.isFlat ? 0 : Math.min(go0, ground.heightAt(o0[0], o0[1])) - 0.35;
    const botO1 = lotTerrain.isFlat ? 0 : Math.min(go1, ground.heightAt(o1[0], o1[1])) - 0.35;

    // Smooth-shaded mitered top (+Y) matching lot surface normals
    const nI0 = lotTerrain.normalAt(i0[0], i0[1], _uwpNA);
    const nO0 = lotTerrain.normalAt(o0[0], o0[1], _uwpNB);
    const nO1 = lotTerrain.normalAt(o1[0], o1[1], _uwpNC);
    acc.smoothTri(
      [i0[0], topI0, -i0[1]], [o0[0], topO0, -o0[1]], [o1[0], topO1, -o1[1]],
      [nI0.x, nI0.y, nI0.z], [nO0.x, nO0.y, nO0.z], [nO1.x, nO1.y, nO1.z],
      topCol,
    );
    const nI1 = lotTerrain.normalAt(i1[0], i1[1], _uwpNB);
    acc.smoothTri(
      [i0[0], topI0, -i0[1]], [o1[0], topO1, -o1[1]], [i1[0], topI1, -i1[1]],
      [nI0.x, nI0.y, nI0.z], [nO1.x, nO1.y, nO1.z], [nI1.x, nI1.y, nI1.z],
      topCol,
    );
    // Outer vertical face
    acc.quad([o0[0], botO0, -o0[1]], [o1[0], botO1, -o1[1]], [o1[0], topO1, -o1[1]], [o0[0], topO0, -o0[1]], sideCol);
    // Inner vertical face
    acc.quad([i1[0], botI1, -i1[1]], [i0[0], botI0, -i0[1]], [i0[0], topI0, -i0[1]], [i1[0], topI1, -i1[1]], sideCol);
  };

  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const ri0 = ring[i], ri1 = ring[j];
    const ro0 = outer[i], ro1 = outer[j];
    const len = Math.hypot(ri1[0] - ri0[0], ri1[1] - ri0[1]);
    if (len < 0.18) continue;

    const lerpPt = (a: Vec2, b: Vec2, t: number): Vec2 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
    forEachCurbRun(ri0, ro0, ri1, ro1, len, lotTerrain === ground ? 2.1 : 0.7,
      (_, cx, cn) => SERVICE_APRONS.some(ring => pointInRing(cx, cn, ring)) ||
        pavement.inParking(cx, cn, lotId) || pavement.inPathMask(cx, cn, MASK_ANY_ROAD, 0.05),
      (t0, t1) => pushMiterCurb(lerpPt(ri0, ri1, t0), lerpPt(ro0, ro1, t0), lerpPt(ri0, ri1, t1), lerpPt(ro0, ro1, t1)));
  }
}

/**
 * Render UWP parking lots on the graded hillside:
 * seamless mitered curbed gray asphalt pads, razor-straight 90°-aligned stall lines,
 * concrete wheel stops, accessible blue bays, and slope-aligned parked cars.
 */
function buildUWPParking(
  uwpLots: ParkingLot[],
  nearBuildings: Building[],
  nearRoads: Path[],
  pavement: PavementIndex,
  terrain: Terrain,
  buckets: UWPBuckets,
): void {
  const rand = rng(202505);
  const northRand = rng(145079008);
  // Matches world.ts terrain lift (0.11) + parking priority offset (0.055) so lots stay cleanly above roads!
  const LOT_OFFSET = terrain.parkingLift;
  const asphaltCol = new THREE.Color(0x65686d);
  const curbCol = new THREE.Color(0xcfcbc2);
  const yellowLine = new THREE.Color(0xe5c349);
  const whiteLine = new THREE.Color(0xeeece4);
  const blueBay = new THREE.Color(0x2f74c0);
  const stopCol = new THREE.Color(0xd0ccc3);

  const carPalette = [
    new THREE.Color(0x32373e),
    new THREE.Color(0x4b5868),
    new THREE.Color(0xd5d8dc),
    new THREE.Color(0xedece6),
    new THREE.Color(0x1f2226),
    new THREE.Color(0x8e2d2c),
    new THREE.Color(0x2d4a6e),
    new THREE.Color(0x3f5745),
    new THREE.Color(0xa69b88),
  ];
  const carStyles: ("sedan" | "hatch" | "suv")[] = ["suv", "sedan", "hatch", "suv", "sedan"];

  for (let li = 0; li < uwpLots.length; li++) {
    const lot = uwpLots[li];
    const ring = lot.footprint;
    const holes = lot.holes ?? [];
    const lotTerrain = terrain.parkingSurface(lot.id);

    // 1. Priority-1 terrain-draped asphalt surface + clipped terrain-hugging perimeter curb (zero cliffs!)
    addDrapedCap(buckets.asphalt, ring, lotTerrain, LOT_OFFSET, asphaltCol, holes, 2.6);
    if (!districtLot(lot)) addClippedLotCurb(buckets.trim, ring, lot.id, LOT_OFFSET, pavement, lotTerrain, terrain, curbCol);

    const commons = lot.id === "uwp-commons";
    const stripeCol = commons || lot.id === "w145079005" || li % 3 === 0 ? whiteLine : yellowLine;

    // Track accepted stalls across this lot so opposing or corner edges NEVER cross or double-stripe!
    const placedStalls: { x: number; y: number; inE: number; inN: number }[] = [];
    const parkedCars: Vec2[] = [];

    // Sort edges longest-first so primary parking rows always take priority over short end edges
    const edges = ring
      .map((p1, i) => {
        const p2 = ring[(i + 1) % ring.length];
        const dx = p2[0] - p1[0], dy = p2[1] - p1[1], len = Math.hypot(dx, dy);
        return { x1: p1[0], y1: p1[1], dx, dy, len };
      })
      .filter((e) => e.len >= 6.5)
      .sort((a, b) => b.len - a.len);

    if (lot.id === "w145079005") {
      // Offset the back-to-back rows by 0.4 m each side and reuse every perimeter clearance test.
      for (const [a, b] of WOOLWICH_ROWS) {
        for (const [start, end] of [[a, b], [b, a]]) {
          const dx = end[0] - start[0], dy = end[1] - start[1], len = Math.hypot(dx, dy);
          edges.push({ x1: start[0] - 0.4 * dy / len, y1: start[1] + 0.4 * dx / len, dx, dy, len });
        }
      }
    }

    for (const edge of edges) {
      // Use each straight edge's OWN exact unit tangent & inward normal so EVERY stall is 100% perpendicular (90°)
      // to its own curb—including curved/multi-segment lots like Wilmot Court North!
      const tE = edge.dx / edge.len, tN = edge.dy / edge.len;
      const inE = -tN, inN = tE; // CCW left normal = inward into the parking lot

      // Skip open road-facing driveway edges (cars drive in/out across these; stalls go on curbed sides!)
      const edgeMidE = edge.x1 + edge.dx * 0.5, edgeMidN = edge.y1 + edge.dy * 0.5;
      if (pavement.inPath(edgeMidE, edgeMidN, isAnyRoad, 0.9)) continue;

      // Satellite and October 2020 Street View show two single-loaded rows
      // separated by a striped access aisle, not two intersecting corner rows.
      const northRow = lot.id === "w145079008" && edge.x1 > 484 && edge.x1 < 500 && edge.dx > 0;
      const accessibleRow = northRow && edge.x1 > 497;
      if (commons && (edge.len < 25 || edge.dx >= 0)) continue;
      const stallW = commons ? 2.688 : accessibleRow ? 2.666 : 2.65;
      const stallD = 4.75;
      const count = commons ? 11 : northRow ? (accessibleRow ? 7 : 4) : Math.floor((edge.len - 2 * 5.6) / stallW);
      if (count < 2) continue;

      // The Wilmot row starts with a 1.77 m hatch and a wider 3.51 m bay.
      const startOff = accessibleRow ? 1.77 : (edge.len - count * stallW) * 0.5;
      const divider = (k: number) => startOff + k * stallW + (accessibleRow && k > 0 ? 3.51 - stallW : 0);
      const validIndices: number[] = [];

      const insideLot = (px: number, py: number) =>
        pointInRing(px, py, ring) && !holes.some((h) => pointInRing(px, py, h));

      /** Strict clearance check so no stall stripe (yellow or white) ever touches grass, sidewalks, roads, or buildings. */
      const lineClear = (baseE: number, baseN: number): boolean => {
        for (const d of [0.30, 1.65, 3.1, stallD - 0.12]) {
          const px = baseE + d * inE, py = baseN + d * inN;
          if (!insideLot(px, py) || inUwpServiceCourt(px, py)) return false;
          if (pavement.inPath(px, py, isWalkway, 0.25)) return false;
          if (pavement.inPath(px, py, isAnyRoad, 0.15)) return false;
          if (nearBuildings.some((b) => pointInRing(px, py, b.footprint) || distToRing(px, py, b.footprint) < 0.6)) return false;
        }
        return true;
      };

      for (let k = 0; k < count; k++) {
        const sLeft = divider(k), sRight = divider(k + 1);
        const sCenter = (sLeft + sRight) * 0.5;
        const baseE = edge.x1 + sCenter * tE;
        const baseN = edge.y1 + sCenter * tN;
        const cE = baseE + (stallD * 0.52) * inE;
        const cN = baseN + (stallD * 0.52) * inN;

        // Verify ALL 4 corners of the stall + both boundary lines sit strictly inside the lot and clear of everything else
        const hw = (sRight - sLeft) * 0.48;
        const corners: Vec2[] = [
          [baseE - hw * tE + 0.30 * inE, baseN - hw * tN + 0.30 * inN],
          [baseE + hw * tE + 0.30 * inE, baseN + hw * tN + 0.30 * inN],
          [baseE - hw * tE + (stallD - 0.05) * inE, baseN - hw * tN + (stallD - 0.05) * inN],
          [baseE + hw * tE + (stallD - 0.05) * inE, baseN + hw * tN + (stallD - 0.05) * inN],
        ];
        if (!corners.every(([qx, qy]) => insideLot(qx, qy))) continue;
        if (!lineClear(edge.x1 + sLeft * tE, edge.y1 + sLeft * tN)) continue;
        if (!lineClear(edge.x1 + sRight * tE, edge.y1 + sRight * tN)) continue;

        // Keep stalls clear of buildings, sidewalks, & main/service drive aisles
        if (pavement.inPath(cE, cN, isWalkway, 1.0)) continue;
        if (nearBuildings.some((b) => pointInRing(cE, cN, b.footprint) || distToRing(cE, cN, b.footprint) < 1.6)) continue;
        if (nearRoads.some((r) => (r.kind === "arterial" || r.kind === "road") && distToPolyline(cE, cN, r.points) < 6.4)) continue;
        if (nearRoads.some((r) => r.kind === "service" && distToPolyline(cE, cN, r.points) < 3.4)) continue;

        // Strictly prevent overlapping stalls from opposing or angled edges
        const overlapsExisting = placedStalls.some((st) => {
          const d = Math.hypot(st.x - cE, st.y - cN);
          const sameDir = st.inE * inE + st.inN * inN > 0.85;
          return d < (sameDir ? 2.45 : 5.5);
        });
        if (overlapsExisting) continue;

        placedStalls.push({ x: cE, y: cN, inE, inN });
        validIndices.push(k);
      }

      if (validIndices.length === 0) continue;
      const validSet = new Set(validIndices);

      // Draw ONE crisp single draped divider line on each valid stall boundary + wheel stop + optional car
      for (const k of validIndices) {
        const sLeft = divider(k), sRight = divider(k + 1);
        const sCenter = (sLeft + sRight) * 0.5;

        const lBaseE = edge.x1 + sLeft * tE, lBaseN = edge.y1 + sLeft * tN;
        addDrapedStripe(
          buckets.paint,
          lBaseE + 0.25 * inE, lBaseN + 0.25 * inN,
          lBaseE + stallD * inE, lBaseN + stallD * inN,
          0.055,
          lotTerrain,
          LOT_OFFSET + 0.014,
          stripeCol,
          3,
        );
        if (!validSet.has(k + 1)) {
          const rBaseE = edge.x1 + sRight * tE, rBaseN = edge.y1 + sRight * tN;
          addDrapedStripe(
            buckets.paint,
            rBaseE + 0.25 * inE, rBaseN + 0.25 * inN,
            rBaseE + stallD * inE, rBaseN + stallD * inN,
            0.055,
            lotTerrain,
            LOT_OFFSET + 0.014,
            stripeCol,
            3,
          );
        }

        // Fit a single plane to the four corners of the asphalt beneath the stop.
        // s runs along the curb and d points out of the stall (wallBox coordinates).
        const wsE = edge.x1 + sCenter * tE + 0.85 * inE;
        const wsN = edge.y1 + sCenter * tN + 0.85 * inN;
        const w = 0.85, d = 0.10;
        const h = (s: number, v: number) => lotTerrain.heightAt(wsE + s * tE - v * inE, wsN + s * tN - v * inN);
        const a = h(-w, -d), b = h(w, -d), c = h(w, d), f = h(-w, d);
        const wsY = (a + b + c + f) * 0.25 + LOT_OFFSET;
        const along = (b + c - a - f) / (4 * w);
        const across = (c + f - a - b) / (4 * d);
        buckets.trim.wallBox(wsE, wsN, tE, tN, wsY - 0.04, wsY + 0.11,
          w, -d, d, stopCol, stopCol, along, across);

        // Occasional blue accessible stall marker draped onto asphalt
        if (accessibleRow && k === 0) {
          // Yellow hatch next to the blue bay. Keep the door route clear.
          for (let j = 0; j < 5; j++) {
            const d = 0.32 + 0.86 * j;
            addDrapedStripe(buckets.paint, edge.x1 + 0.08 * tE + d * inE, edge.y1 + 0.08 * tN + d * inN,
              lBaseE + (d + 0.8) * inE, lBaseN + (d + 0.8) * inN, 0.05, lotTerrain,
              LOT_OFFSET + 0.014, yellowLine, 2);
          }
        }
        if (accessibleRow ? k === 0 : !commons && !northRow && k === validIndices[0] && li % 3 === 1) {
          const bBaseE = edge.x1 + sCenter * tE, bBaseN = edge.y1 + sCenter * tN;
          addDrapedStripe(
            buckets.paint,
            bBaseE + 1.55 * inE, bBaseN + 1.55 * inN,
            bBaseE + 3.00 * inE, bBaseN + 3.00 * inN,
            0.72,
            lotTerrain,
            LOT_OFFSET + 0.012,
            blueBay,
            2,
          );
        }

        // Park a slope-tilted stylized low-poly car in ~26% of valid stalls
        const cE = edge.x1 + sCenter * tE + (stallD * 0.54) * inE;
        const cN = edge.y1 + sCenter * tN + (stallD * 0.54) * inN;
        const occupied = lot.id === "w145079005" && cN > 55 ? false
          : commons ? [2, 5, 7, 10].includes(k)
          : northRow ? (accessibleRow ? [1, 3, 5] : [0, 2]).includes(k) : rand() < 0.26;
        if (occupied && parkedCars.every(([pe, pn]) => Math.hypot(pe - cE, pn - cN) > 3.1)) {
          parkedCars.push([cE, cN]);
          const carRand = northRow ? northRand : rand;
          const backedIn = carRand() < 0.42;
          const fE = backedIn ? inE : -inE;
          const fN = backedIn ? inN : -inN;
          const col = carPalette[Math.floor(carRand() * carPalette.length)];
          const style = carStyles[Math.floor(carRand() * carStyles.length)];
          addParkedCar(buckets, cE, cN, fE, fN, style, col, lotTerrain, LOT_OFFSET);
        }
      }
    }
  }
}

// ---------- 6. UWP Courtyards: Trees, Lamp Posts, Benches ----------

function buildUWPProps(
  vestibules: Obstacle[],
  nearBuildings: Building[],
  nearPaths: Path[],
  uwpLots: ParkingLot[],
  terrain: Terrain,
  buckets: UWPBuckets,
): void {
  const rand = rng(772026);
  const bury = terrain.isFlat ? 0 : 0.30;

  const lobbies = vestibules.map(v => v.footprint);
  const isClear = (e: number, n: number, bldgClear: number, pathClear: number, lotClear = 2.0): boolean => {
    if (lobbies.some(ring => pointInRing(e, n, ring) || distToRing(e, n, ring) < bldgClear)) return false;
    if (SERVICE_APRONS.some(ring => pointInRing(e, n, ring) || distToRing(e, n, ring) < 0.5)) return false;
    for (const b of nearBuildings) {
      if (pointInRing(e, n, b.footprint) || distToRing(e, n, b.footprint) < bldgClear) return false;
    }
    for (const lot of uwpLots) {
      if (pointInRing(e, n, lot.footprint) || distToRing(e, n, lot.footprint) < lotClear) return false;
    }
    for (const p of nearPaths) {
      const clear = isAnyRoad(p.kind) ? pathHalfWidth(p) + pathClear + 0.5
        : Math.max(pathClear, pathHalfWidth(p) + 0.6);
      if (distToPolyline(e, n, p.points) < clear) return false;
    }
    return true;
  };

  const trunkCol = new THREE.Color(0x634b38);
  const pineGreen = new THREE.Color(0x3f6a3c);
  const spruceGreen = new THREE.Color(0x355a3a);
  const broadPalette = [
    new THREE.Color(0x4b773c),
    new THREE.Color(0x5a8644),
    new THREE.Color(0x3f6b35),
    new THREE.Color(0x6c9049),
  ];
  const poplarGreen = new THREE.Color(0x4a6f3a);

  /** Find a clear spot within 3 m of a surveyed tree (photo projection error is ~1-2 m), or null. */
  const trees: Vec2[] = [];
  const settle = (e: number, n: number, clearance: number): Vec2 | null => {
    if (isClear(e, n, 1.2, clearance, 0.9)) return [e, n];
    for (const r of [0.75, 1.5, 2.25, 3.0]) {
      for (let k = 0; k < 12; k++) {
        const a = (k / 12) * Math.PI * 2;
        const pe = e + Math.cos(a) * r, pn = n + Math.sin(a) * r;
        if (isClear(pe, pn, 1.2, clearance, 0.9)) return [pe, pn];
      }
    }
    return null;
  };

  const vary = (c: THREE.Color) => c.clone().offsetHSL((rand() - 0.5) * 0.03, 0, (rand() - 0.5) * 0.07);

  for (const t of UWP_TREES) {
    const spot = settle(t.e, t.n, t.kind === "spruce" ? t.h * 0.26 + 1.6 : 2.6);
    if (!spot) continue;
    trees.push(spot);
    const [e, n] = spot;
    const gy = terrain.heightAt(e, n);
    const H = t.h;

    if (t.kind === "pine") {
      // Mature pine: bare lower trunk, then overlapping irregular clumps that thin out toward the top.
      const trunkTop = gy + H * 0.8;
      buckets.trim.prism(e, n, gy - bury, trunkTop, 0.30, 0.16, 7, trunkCol, false);
      const clumps = 9;
      for (let k = 0; k < clumps; k++) {
        const f = k / (clumps - 1);
        const y = gy + H * (0.36 + f * 0.56);
        const spread = H * (0.2 - f * 0.1);
        const ang = rand() * Math.PI * 2, off = spread * (0.3 + rand() * 0.6);
        const r = H * (0.17 - f * 0.07) * (0.8 + rand() * 0.4);
        buckets.foliage.canopyBlob(e + Math.cos(ang) * off, y, n + Math.sin(ang) * off, r, r * 0.6, r * 0.85, vary(pineGreen));
      }
    } else if (t.kind === "spruce") {
      buckets.trim.prism(e, n, gy - bury, gy + 1.2, 0.22, 0.18, 6, trunkCol, false);
      buckets.foliage.prism(e, n, gy + 0.8, gy + H, H * 0.26, 0.05, 9, vary(spruceGreen), true);
    } else if (t.kind === "columnar") {
      // Lombardy poplar: narrow spindle the full height.
      buckets.trim.prism(e, n, gy - bury, gy + H * 0.3, 0.26, 0.2, 6, trunkCol, false);
      buckets.foliage.canopyBlob(e, gy + H * 0.56, n, H * 0.12, H * 0.44, H * 0.12, vary(poplarGreen));
    } else {
      // Broadleaf (maple/ash) or young tree: round crown on a short trunk.
      const trunkH = H * (t.kind === "young" ? 0.4 : 0.36);
      const rMain = H * (t.kind === "young" ? 0.3 : 0.32);
      buckets.trim.prism(e, n, gy - bury, gy + trunkH, t.kind === "young" ? 0.08 : 0.22, 0.12, 6, trunkCol, false);
      const baseCol = broadPalette[Math.floor(rand() * broadPalette.length)];
      buckets.foliage.canopyBlob(e, gy + trunkH + rMain * 0.85, n, rMain, rMain * 0.82, rMain, baseCol);
      const subCount = 2 + Math.floor(rand() * 2);
      for (let k = 0; k < subCount; k++) {
        const ang = (k / subCount) * Math.PI * 2 + rand() * 0.8;
        const dist = rMain * (0.45 + rand() * 0.25);
        const sr = rMain * (0.58 + rand() * 0.2);
        buckets.foliage.canopyBlob(
          e + Math.cos(ang) * dist,
          gy + trunkH + rMain * (0.55 + rand() * 0.55),
          n + Math.sin(ang) * dist,
          sr, sr * 0.78, sr,
          vary(baseCol),
        );
      }
    }
  }

  // Tall black campus pole lights on cylindrical concrete bases (matches final_step_92.png!) + benches
  const poleCol = new THREE.Color(0x282c31);
  const baseCol = new THREE.Color(0xc9c6be);
  const warmGlow = new THREE.Color(0xfff0be);
  const woodCol = new THREE.Color(0x8e6140);
  const placedLamps: Vec2[] = [];
  const placedBenches: Vec2[] = [];

  // Helper: find closest point on any nearby road so lampposts ALWAYS orient toward the road (falling back to walkway).
  const nearRoadsOnly = nearPaths.filter((p) => isAnyRoad(p.kind));
  const closestRoadDir = (px: number, py: number, fallbackE: number, fallbackN: number): Vec2 => {
    let bestD2 = 24 * 24;
    let aimE = fallbackE, aimN = fallbackN;
    for (const r of nearRoadsOnly) {
      for (let j = 0; j < r.points.length - 1; j++) {
        const [ax, ay] = r.points[j], [bx, by] = r.points[j + 1];
        const rdx = bx - ax, rdy = by - ay, l2 = rdx * rdx + rdy * rdy;
        const t = l2 > 1e-6 ? Math.max(0, Math.min(1, ((px - ax) * rdx + (py - ay) * rdy) / l2)) : 0;
        const cx = ax + t * rdx, cy = ay + t * rdy;
        const d2 = (cx - px) * (cx - px) + (cy - py) * (cy - py);
        if (d2 < bestD2) { bestD2 = d2; aimE = cx; aimN = cy; }
      }
    }
    const dx = aimE - px, dy = aimN - py, l = Math.hypot(dx, dy);
    return l > 0.05 ? [dx / l, dy / l] : [1, 0];
  };

  for (const p of nearPaths) {
    if (p.kind !== "footway" && p.kind !== "sidewalk") continue;
    for (let i = 0; i < p.points.length - 1; i++) {
      const [x1, y1] = p.points[i], [x2, y2] = p.points[i + 1];
      const dx = x2 - x1, dy = y2 - y1, len = Math.hypot(dx, dy);
      if (len < 6) continue;
      const midE = (x1 + x2) * 0.5, midN = (y1 + y2) * 0.5;
      if (midE < UWP_MIN_E + 15 || midE > UWP_MAX_E - 15 || midN < UWP_MIN_N + 15 || midN > UWP_MAX_N - 15) continue;

      const tE = dx / len, tN = dy / len;
      const nE = tN, nN = -tE;
      const side = i % 2 === 0 ? 1 : -1;
      const lx = midE + nE * 2.4 * side, ly = midN + nN * 2.4 * side;
      const nearCmhEntry = Math.hypot(lx - 540.7, ly - -12.3) < 14.0;

      if (!nearCmhEntry && trees.every(([e, n]) => Math.hypot(e - lx, n - ly) > 1.8) &&
          placedLamps.every(([e, n]) => Math.hypot(e - lx, n - ly) > 24) && isClear(lx, ly, 3.8, 2.2, 1.4)) {
        placedLamps.push([lx, ly]);
        const gy = terrain.heightAt(lx, ly);
        // Orient arm directly toward the nearest road (or walkway if deep in a courtyard)
        const [aimE, aimN] = closestRoadDir(lx, ly, midE, midN);
        const ltE = -aimN, ltN = aimE; // wallBox outward normal = (ltN, -ltE) = (aimE, aimN)!
        buckets.trim.prism(lx, ly, gy - bury, gy + 0.72, 0.24, 0.22, 8, baseCol, true);
        buckets.trim.prism(lx, ly, gy + 0.72, gy + 4.6, 0.085, 0.065, 6, poleCol, false);
        buckets.trim.wallBox(lx, ly, ltE, ltN, gy + 4.48, gy + 4.62, 0.14, 0, 0.72, poleCol);
        buckets.glow.wallBox(lx, ly, ltE, ltN, gy + 4.44, gy + 4.50, 0.12, 0.36, 0.68, warmGlow);
      }

      if (p.kind === "footway") {
        const bx = midE - nE * 2.4 * side, by = midN - nN * 2.4 * side;
        const benchNearCmh = Math.hypot(bx - 540.7, by - -12.3) < 15.0;
        if (!benchNearCmh && [...trees, ...placedLamps].every(([e, n]) => Math.hypot(e - bx, n - by) > 1.8) &&
            placedBenches.every(([e, n]) => Math.hypot(e - bx, n - by) > 32) && isClear(bx, by, 3.8, 2.2, 2.0)) {
          placedBenches.push([bx, by]);
          const gy = terrain.heightAt(bx, by);
          buckets.trim.wallBox(bx, by, tE, tN, gy + 0.42, gy + 0.50, 0.85, -0.24, 0.24, woodCol);
          buckets.trim.wallBox(bx, by, tE, tN, gy + 0.54, gy + 0.86, 0.85, -0.24 * side - 0.04, -0.24 * side + 0.04, woodCol);
          for (const s of [-0.68, 0.68]) {
            buckets.trim.wallBox(bx + s * tE, by + s * tN, tE, tN, gy - bury, gy + 0.44, 0.06, -0.22, 0.22, poleCol);
          }
        }
      }
    }
  }
}

// ---------- 7. Lawn grass tufts ----------

/**
 * Scatter instanced low grass tufts over open UWP lawns so grass reads as grass up close.
 * Tufts stay off buildings, pavement and lots, and every tuft sits on the terrain at its own point.
 */
function buildUWPGrass(
  vestibules: Obstacle[],
  nearBuildings: Building[],
  uwpLots: ParkingLot[],
  pavement: PavementIndex,
  terrain: Terrain,
): THREE.InstancedMesh | null {
  const rand = rng(51123);
  const SPACING = 0.8; // jittered grid, ~1.6 tufts per m²
  const base = new THREE.Color(0x7fa35a);
  const tmpCol = new THREE.Color();

  // Spatial grid of padded building & lot footprints so each grass cell only tests overlapping polygons.
  type PadPoly = { ring: Vec2[]; minX: number; maxX: number; minY: number; maxY: number; padSq: number; checkInside: boolean };
  const CELL = 16;
  const gCols = Math.ceil((UWP_MAX_E - UWP_MIN_E + 2) / CELL) + 1;
  const gRows = Math.ceil((UWP_MAX_N - UWP_MIN_N + 2) / CELL) + 1;
  const grid: (PadPoly[] | null)[] = new Array(gCols * gRows).fill(null);

  const insertPoly = (ring: Vec2[], pad: number, checkInside: boolean) => {
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (let i = 0; i < ring.length; i++) {
      const x = ring[i][0], y = ring[i][1];
      if (x < minX) minX = x; if (x > maxX) maxX = x;
      if (y < minY) minY = y; if (y > maxY) maxY = y;
    }
    const item: PadPoly = {
      ring,
      minX: minX - pad, maxX: maxX + pad,
      minY: minY - pad, maxY: maxY + pad,
      padSq: pad * pad,
      checkInside,
    };
    const c0 = Math.max(0, Math.floor((item.minX - UWP_MIN_E) / CELL));
    const c1 = Math.min(gCols - 1, Math.floor((item.maxX - UWP_MIN_E) / CELL));
    const r0 = Math.max(0, Math.floor((item.minY - UWP_MIN_N) / CELL));
    const r1 = Math.min(gRows - 1, Math.floor((item.maxY - UWP_MIN_N) / CELL));
    for (let r = r0; r <= r1; r++) {
      for (let c = c0; c <= c1; c++) {
        const idx = r * gCols + c;
        let bucket = grid[idx];
        if (!bucket) { bucket = []; grid[idx] = bucket; }
        bucket.push(item);
      }
    }
  };

  for (const v of vestibules) insertPoly(v.footprint, 0.45, true);
  for (const ring of [...SERVICE_APRONS, CMH_PLAZA]) insertPoly(ring, 0.55, true);
  for (const lot of uwpLots) insertPoly(lot.footprint, 0.4, false);
  for (const b of nearBuildings) insertPoly(b.footprint, 0.7, true);
  for (const pad of pavement.concretePads) insertPoly(pad, 0.35, true);

  const blocked = (e: number, n: number): boolean => {
    if (onA01Approach(e, n)) return true;
    // Stay strictly south of University Ave W west of Phillip St so UWP grass never leaks onto Rooster's / 158 Univ Ave concrete aprons
    if (e < 538 && n > 120 + (e - 430) * 0.52) return true;
    // Stay strictly north of Seagram Dr so UWP grass never leaks onto Waterloo Park Baseball Diamond 4
    if (n < -140 + (e - 670) * 0.74) return true;
    if (pavement.inPathMask(e, n, MASK_ALL_PATHS, 0.35)) return true;
    if (pavement.inParking(e, n)) return true;
    const gc = Math.floor((e - UWP_MIN_E) / CELL);
    const gr = Math.floor((n - UWP_MIN_N) / CELL);
    if (gc >= 0 && gc < gCols && gr >= 0 && gr < gRows) {
      const list = grid[gr * gCols + gc];
      if (list) {
        for (let i = 0; i < list.length; i++) {
          const p = list[i];
          if (e < p.minX || e > p.maxX || n < p.minY || n > p.maxY) continue;
          if (p.checkInside && pointInRing(e, n, p.ring)) return true;
          if (distSqToRing(e, n, p.ring) < p.padSq) return true;
        }
      }
    }
    return false;
  };

  // Pre-size flat typed buffers for direct InstancedMesh population (zero per-tuft Matrix4/Color allocations).
  const maxTufts = Math.ceil((UWP_MAX_E - UWP_MIN_E) / SPACING) * Math.ceil((UWP_MAX_N - UWP_MIN_N) / SPACING);
  const matBuf = new Float32Array(maxTufts * 16);
  const colBuf = new Float32Array(maxTufts * 3);
  let count = 0;

  for (let e = UWP_MIN_E; e < UWP_MAX_E; e += SPACING) {
    for (let n = UWP_MIN_N; n < UWP_MAX_N; n += SPACING) {
      const pe = e + rand() * SPACING, pn = n + rand() * SPACING;
      if (blocked(pe, pn)) continue;
      const s = 0.75 + rand() * 0.6;
      const rotY = rand() * Math.PI;
      const sy = s * (0.8 + rand() * 0.5);
      const y = terrain.heightAt(pe, pn) - 0.02;
      const cosR = Math.cos(rotY), sinR = Math.sin(rotY);

      const mOff = count * 16;
      matBuf[mOff] = cosR * s;
      matBuf[mOff + 2] = -sinR * s;
      matBuf[mOff + 5] = sy;
      matBuf[mOff + 8] = sinR * s;
      matBuf[mOff + 10] = cosR * s;
      matBuf[mOff + 12] = pe;
      matBuf[mOff + 13] = y;
      matBuf[mOff + 14] = -pn;
      matBuf[mOff + 15] = 1;

      tmpCol.copy(base).offsetHSL((rand() - 0.5) * 0.04, (rand() - 0.5) * 0.1, (rand() - 0.5) * 0.12);
      const cOff = count * 3;
      colBuf[cOff] = tmpCol.r;
      colBuf[cOff + 1] = tmpCol.g;
      colBuf[cOff + 2] = tmpCol.b;
      count++;
    }
  }
  if (count === 0) return null;

  // One tuft = 3 crossed tapered blades (6 triangles), ~0.28 m tall.
  const pos: number[] = [];
  const col: number[] = [];
  for (let k = 0; k < 3; k++) {
    const a = (k / 3) * Math.PI;
    const ca = Math.cos(a) * 0.09, sa = Math.sin(a) * 0.09;
    const lean = (k - 1) * 0.05;
    const tip: [number, number, number] = [lean * sa, 0.2, lean * ca];
    pos.push(-ca, 0, -sa, ca, 0, sa, tip[0], tip[1], tip[2]);
    pos.push(ca, 0, sa, -ca, 0, -sa, tip[0], tip[1], tip[2]);
    // darker base, lighter tip
    for (let t = 0; t < 2; t++) col.push(0.92, 0.92, 0.92, 0.92, 0.92, 0.92, 1.1, 1.1, 1.1);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  geo.computeVertexNormals();
  // Point normals up so tufts shade like the lawn they stand on instead of flickering per blade.
  const nrm = geo.getAttribute("normal");
  for (let i = 0; i < nrm.count; i++) nrm.setXYZ(i, 0, 1, 0);

  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 });
  const mesh = new THREE.InstancedMesh(geo, mat, count);
  (mesh.instanceMatrix.array as Float32Array).set(matBuf.subarray(0, count * 16));
  mesh.instanceColor = new THREE.InstancedBufferAttribute(colBuf.slice(0, count * 3), 3);
  mesh.instanceMatrix.needsUpdate = true;
  mesh.instanceColor.needsUpdate = true;
  mesh.name = "uwp-grass";
  mesh.receiveShadow = true;
  mesh.castShadow = false;
  return mesh;
}

// ---------- Subtle procedural materials ----------

function createSubtleBrickTexture(aniso: number): THREE.CanvasTexture {
  const S = 256;
  const c = document.createElement("canvas");
  c.width = c.height = S;
  const g = c.getContext("2d")!;
  const rand = rng(1970);

  g.fillStyle = "#cbc3b8";
  g.fillRect(0, 0, S, S);
  const rows = 24, cols = 8;
  const bh = S / rows, bw = S / cols;
  for (let r = 0; r < rows; r++) {
    const off = (r % 2) * (bw * 0.5);
    for (let col = -1; col <= cols; col++) {
      const v = Math.round(234 + (rand() - 0.5) * 28);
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

/** Vertical ribbed metal/composite siding texture (exact match to UWP Courts & Beck/Eby spandrels). */
function createVerticalRibbedSidingTexture(aniso: number): THREE.CanvasTexture {
  const S = 256;
  const c = document.createElement("canvas");
  c.width = c.height = S;
  const g = c.getContext("2d")!;
  g.fillStyle = "#efefef";
  g.fillRect(0, 0, S, S);

  const rib = 12;
  for (let x = 0; x < S; x += rib) {
    g.fillStyle = "rgba(255,255,255,0.22)";
    g.fillRect(x, 0, 3, S);
    g.fillStyle = "rgba(65,58,48,0.16)";
    g.fillRect(x + 5, 0, 3, S);
  }
  // Subtle horizontal panel seam
  g.fillStyle = "rgba(65,58,48,0.12)";
  g.fillRect(0, 0, S, 2);
  g.fillRect(0, S / 2, S, 2);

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

  g.fillStyle = "#ececec";
  g.fillRect(0, 0, S, S);
  const step = 64;
  for (let y = 0; y < S; y += step) {
    for (let x = 0; x < S; x += step) {
      const v = Math.round(242 + (rand() - 0.5) * 12);
      g.fillStyle = `rgb(${v},${v},${v})`;
      g.fillRect(x + 1, y + 1, step - 2, step - 2);
      g.strokeStyle = "rgba(75, 80, 86, 0.20)";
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
  parking: ParkingLot[],
  pavement: PavementIndex,
  terrain: Terrain = Terrain.flat(),
  _lotHeights: Map<string, number> = new Map(),
  maxAnisotropy = 8,
): { group: THREE.Group; handledIds: Set<string>; handledParkingIds: Set<string>; obstacles: Obstacle[] } {
  const vestibules: Obstacle[] = [];
  const wantedIds = new Set<string>(Object.values(UWP_IDS));
  const byId = new Map<string, Building>();
  for (const b of world.buildings) {
    if (wantedIds.has(b.id)) byId.set(b.id, b);
  }

  const nearBuildings = world.buildings.filter((b) => {
    const [cx, cy] = centroid(b.footprint);
    return cx >= UWP_MIN_E - 60 && cx <= UWP_MAX_E + 60 && cy >= UWP_MIN_N - 60 && cy <= UWP_MAX_N + 60;
  });
  const nearPaths = world.paths.filter((p) =>
    p.points.some(([x, y]) => x >= UWP_MIN_E - 30 && x <= UWP_MAX_E + 30 && y >= UWP_MIN_N - 30 && y <= UWP_MAX_N + 30),
  );
  const nearFootways = nearPaths.filter((p) => p.kind === "footway" || p.kind === "sidewalk");
  const uwpEntrances = (world.entrances ?? []).filter(
    (e) => e.pos[0] >= UWP_MIN_E && e.pos[0] <= UWP_MAX_E && e.pos[1] >= UWP_MIN_N && e.pos[1] <= UWP_MAX_N,
  );
  const uwpLots = parking.filter((lot) => {
    const [cx, cy] = centroid(lot.footprint);
    return cx >= UWP_MIN_E && cx <= UWP_MAX_E && cy >= UWP_MIN_N && cy <= UWP_MAX_N;
  });

  const buckets: UWPBuckets = {
    brick: new Accum(),
    siding: new Accum(),
    panel: new Accum(),
    trim: new Accum(),
    glass: new Accum(),
    roof: new Accum(),
    asphalt: new Accum(),
    paint: new Accum(),
    car: new Accum(),
    foliage: new Accum(),
    glow: new Accum(),
  };

  /**
   * Anchor a bespoke UWP building naturally to its hillside terrain so sprawling sloped footprints
   * (like Wilmot & Wellesley Courts) don't perch on artificial downhill cliffs, while walls extend
   * smoothly into the ground down to `foundationDrop`.
   */
  const placeBuilding = (
    b: Building | undefined,
    build: (bldg: Building, datumY: number, foundationDrop: number) => void,
  ) => {
    if (!b) return;
    const stats = terrain.buildingStats(b, world.entrances);
    const datumY = terrain.isFlat ? 0 : stats.maxY + 0.04;
    const foundationDrop = terrain.isFlat ? 0 : Math.min(0, stats.minY - datumY) - 2.4;
    setBucketsYOffset(buckets, datumY);
    build(b, datumY, foundationDrop);
    setBucketsYOffset(buckets, 0);
  };

  placeBuilding(byId.get(UWP_IDS.cmh), (b, datumY, drop) => buildCMH(b, uwpEntrances, nearFootways, buckets, terrain, datumY, drop));
  for (const id of [UWP_IDS.eby, UWP_IDS.beck]) {
    placeBuilding(byId.get(id), (b, datumY, drop) => buildTowerHall(b, buckets, terrain, datumY, drop));
  }
  placeBuilding(byId.get(UWP_IDS.grandCommons), (b, datumY, drop) => buildGrandCommons(b, buckets, terrain, datumY, drop));

  // Each UWP Court splits cleanly into stepped North & South wings seated at their own local terrain heights!
  for (const id of [UWP_IDS.wilmot, UWP_IDS.wellesley, UWP_IDS.waterloo, UWP_IDS.woolwich]) {
    const court = byId.get(id);
    if (court) buildUWPCourt(vestibules, court, uwpEntrances, nearFootways, buckets, terrain);
  }

  // Just above the service lane and below the sidewalk and lot surfaces.
  buildUWPParking(uwpLots, nearBuildings, nearPaths, pavement, terrain, buckets);
  buildUWPProps(vestibules, nearBuildings, nearPaths, uwpLots, terrain, buckets);

  const group = new THREE.Group();
  group.name = "uwp-dorms-district";

  const mats: Record<keyof UWPBuckets, THREE.Material> = {
    brick: new THREE.MeshStandardMaterial({
      map: createSubtleBrickTexture(maxAnisotropy),
      roughness: 0.92,
      vertexColors: true,
    }),
    siding: new THREE.MeshStandardMaterial({
      map: createVerticalRibbedSidingTexture(maxAnisotropy),
      roughness: 0.85,
      metalness: 0.05,
      vertexColors: true,
    }),
    panel: new THREE.MeshStandardMaterial({
      map: createSubtlePanelTexture(maxAnisotropy),
      roughness: 0.82,
      metalness: 0.08,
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
      metalness: 0.06,
      emissive: new THREE.Color(0x45576a),
      emissiveIntensity: 0.62,
      vertexColors: true,
    }),
    roof: new THREE.MeshStandardMaterial({
      roughness: 0.95,
      vertexColors: true,
    }),
    asphalt: new THREE.MeshStandardMaterial({
      roughness: 0.96,
      vertexColors: true,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
    }),
    paint: new THREE.MeshStandardMaterial({
      roughness: 0.84,
      vertexColors: true,
      polygonOffset: true,
      polygonOffsetFactor: -5,
      polygonOffsetUnits: -5,
    }),
    car: new THREE.MeshStandardMaterial({
      roughness: 0.34,
      metalness: 0.28,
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
    mesh.castShadow = key !== "glow" && key !== "asphalt" && key !== "paint";
    mesh.receiveShadow = true;
    group.add(mesh);
  }

  const grass = buildUWPGrass(vestibules, nearBuildings, uwpLots, pavement, terrain);
  if (grass) group.add(grass);

  return {
    group,
    obstacles: vestibules,
    handledIds: new Set(byId.keys()),
    handledParkingIds: new Set(uwpLots.map((l) => l.id)),
  };
}
