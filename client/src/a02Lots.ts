import { fillLot } from "./parkedCars";
import type { Building, Vec2 } from "@wc/shared";
import { site } from "./a05Site";
import { MASK_ANY_ROAD, MASK_WALKWAY, type PavementIndex, pointInRing } from "./pavement";

// Parking bays around the University Shops, E6, E7 and the bus station, in the
// site metres of a05Site. The bays run in double rows across each lot, so they
// are listed here instead of being derived from the edges of the asphalt.

/** Bays between the first and last divider, both given at the head of the bay. */
export interface BayRow {
  first: Vec2;
  last: Vec2;
  bays: number;
  /** From the head of a bay to the aisle. */
  depth: Vec2;
  /** Accessible bays, by index. */
  reserved?: number[];
  /** Striped gaps where nobody parks. */
  hatched?: number[];
}

const row = (first: Vec2, last: Vec2, bays: number, depth: Vec2, extra: Partial<BayRow> = {}): BayRow => ({ first, last, bays, depth, ...extra });
/** Rows in a frame turned by `a` about an origin: dividers along u, bays from `v` to `w`. */
const turned = ([x, z]: Vec2, a: number) => (from: number, to: number, bays: number, v: number, w: number, extra?: Partial<BayRow>): BayRow => {
  const c = Math.cos(a), s = Math.sin(a), at = (u: number): Vec2 => [x + c * u + s * v, z - s * u + c * v];
  return row(at(from), at(to), bays, [s * (w - v), c * (w - v)], extra);
};
/** A row whose dividers step east from x, and one whose dividers step south from z. `a` is its skew. */
const across = (x: number, z: number, a: number, end: number, bays: number, lo: number, hi: number, extra?: Partial<BayRow>): BayRow =>
  row([x + a * lo, z + lo], [end + a * lo, z + lo - (end - x) * a], bays, [a * (hi - lo), hi - lo], extra);
const along = (x: number, z: number, a: number, from: number, to: number, bays: number, lo: number, hi: number, extra?: Partial<BayRow>): BayRow =>
  row([x + lo + (from - z) * a, from - a * lo], [x + lo + (to - z) * a, to - a * lo], bays, [hi - lo, -a * (hi - lo)], extra);
/** Two rows nose to nose on one line. */
const both = (make: (lo: number, hi: number) => BayRow, north: number, south: number): BayRow[] => [make(0, -north), make(0, south)];

const diagonal = turned([457.45, 95.45], -1.176), north = turned([490, 51.425], 0.0461), west = turned([441.77, 159.18], 1.99142);
export const PLAZA_ROWS: BayRow[] = [
  // Main lot
  row([491.91, 122.86], [527.95, 122.97], 13, [0.06, -5.25]), row([491.91, 122.86], [527.95, 122.97], 13, [-0.06, 5.22]),
  row([491.72, 140.83], [527.93, 141.34], 13, [0.09, -5.29]), row([491.72, 140.83], [527.93, 141.34], 13, [-0.09, 5.04]),
  row([481.86, 110.5], [481.72, 146.37], 13, [5.19, 0.02]), row([487.72, 157.1], [534.06, 156.9], 17, [0.1, -4.99]),
  row([455.88, 158.7], [464.74, 158.72], 3, [-0.1, -5.16]),
  diagonal(11.58, 15.76, 1, -1.03, 4.46, { reserved: [0] }), diagonal(17.92, 22.01, 1, -1.03, 4.46, { reserved: [0] }),
  diagonal(24.08, 40.61, 6, -1.03, 4.46), diagonal(42.51, 49.96, 3, -1.03, 4.46),
  row([488.504, 103], [529.194, 103], 15, [0, 5.35]), row([529.194, 103], [535.941, 103], 2, [0, 5.35], { reserved: [0, 1] }),
  row([482.69, 69.82], [563.9, 69.82], 30, [0, 5.36]),
  north(4.513, 75.233, 26, 5.55, 11),
  row([484.1, 38.57], [484.1, 44.09], 2, [5.4, 0]), west(4.063, 80.083, 28, 3.05, 8.45),
  row([537.68, 120.14], [537.84, 152.49], 12, [-5.25, 0.03]),
  // The double row in the middle of the west court and the cars along its planted island, from Street View (2023)
  west(13, 65.2, 18, 20.4, 15), west(13, 65.2, 18, 20.4, 25.8),
  diagonal(-16.2, 8.1, 9, -1.03, 4.46),
  // Beside the east shops
  row([596.97, 86.9], [596.97, 108.8], 8, [-5.28, 0]), row([578.6, 67.62], [578.6, 78.47], 4, [5.23, 0]),
  row([578.7, 80.274], [578.7, 107.382], 10, [5.3, 0], { reserved: [0, 2], hatched: [1] }),
  // Corner lot
  row([570.21, 122.36], [591.914, 122.36], 8, [0, 5.33]), row([573.017, 140.37], [592.281, 140.37], 7, [0, -5.47]),
];
export const LAB_ROWS: BayRow[] = [
  row([524.29, -11.877], [525.15, 12.936], 9, [-5.54, 0.18]), row([524.29, -11.877], [525.15, 12.936], 9, [5.46, -0.19]),
  row([524.15, -15.793], [524.29, -11.877], 1, [5.46, -0.19], { reserved: [0] }),
  row([540.59, -18.122], [541.62, 12.197], 11, [-5.58, 0.19]), row([540.59, -18.122], [541.62, 12.197], 11, [5.51, -0.19]),
  row([560.7, -25.32], [562, 15.889], 15, [-5.36, 0.2]), row([536.6, -29.9], [550.2, -30.95], 5, [0.18, 5.46]),
  row([515.66, 26.1], [554.83, 24.2], 14, [-0.18, -5.51]), row([508.6, -21.04], [508.8, 14.84], 13, [5.3, 0]),
  row([515.4, -28.1], [526.4, -29], 4, [0.2, 5.4]),
];
const access = { reserved: [0] };
export const STATION_ROWS: BayRow[] = [
  // North of E5
  ...both((_, d) => across(363.958, -153.224, 0.0233, 418.314, 21, 0, d), 5.75, 5.7), ...both((_, d) => across(364.271, -135.183, 0.0234, 418.753, 21, 0, d), 5.65, 5.75),
  ...both((_, d) => across(365.089, -116.749, 0.0245, 411.841, 18, 0, d), 5.75, 5.6),
  along(350.885, -160.23, 0.0345, -160.291, -116.429, 17, 0.8, 5.9, { reserved: [0, 5, 6, 7, 8] }),
  along(350.885, -160.23, 0.0345, -116.429, -112.983, 1, 0.8, 5.9, access), along(350.885, -160.23, 0.0345, -111.361, -106.145, 2, 0.8, 5.9, access),
  along(431.184, -153.49, 0.024, -153.52, -131.411, 8, -0.305, -5.416),
  // Beside the AVRIL garage
  across(493.05, -166.55, 0.0233, 557.132, 21, -0.4, 5.1), across(514.451, -135.642, 0.051, 543.251, 9, -0.211, -5.6),
  along(488.3, -154.858, 0.025, -156.416, -135.211, 7, 0, 5.5), along(565.694, -153.84, 0.026, -157.061, -148.32, 3, -0.172, -5.48),
  along(525.43, -153.18, 0.031, -155.184, -149.477, 2, 0, -6), along(525.43, -153.18, 0.031, -155.184, -149.477, 2, 0, 6),
];
export const EAST_CAMPUS_ROWS: BayRow[] = [
  // Behind EC2 and EC1
  across(332.073, -195.138, 0.02175, 411.871, 29, -0.151, -5.648), along(325.328, -205.191, -0.014, -286.351, -200.085, 31, 0.132, 5.504),
  along(324.034, -314.854, -0.001, -314.854, -292.69, 8, 0.15, 5.6), along(340.493, -250.436, -0.0014, -286.521, -253.342, 12, -0.079, -5.359),
  along(340.493, -250.436, -0.0014, -248.61, -237.158, 4, -0.079, -5.359),
  ...[341.207, 358.593, 375.362].flatMap(x => both((_, d) => along(x, -211.314, -0.0015, -225.189, -205.811, 7, 0, d), 5.38, 5.37)),
  along(392.044, -216.618, -0.0121, -225.189, -205.811, 7, -0.264, -5.29), across(355.389, -231.032, -0.0052, 386.263, 11, -0.184, -5.2),
  ...both((_, d) => across(335.79, -304.179, -0.0036, 383.214, 17, 0, d), 5.2, 5.2), across(335.809, -320.26, -0.0041, 382.546, 17, 0.228, 5.3),
  ...both((_, d) => along(406.091, -246.667, -0.0085, -253.18, -208.941, 16, 0, d), 5.28, 5.28), along(423.798, -211.501, -0.0175, -262.21, -209.091, 19, -0.258, -5.507),
  // Around EC4
  across(460.407, -250.421, -0.008, 493.445, 12, -0.222, -5.1), across(500.045, -250.74, -0.008, 533.101, 12, -0.222, -5.1),
  across(460.017, -265.859, -0.011, 482.134, 8, 0.275, 5.4), across(500.003, -265.46, -0.0094, 555.336, 20, 0.252, 5.307),
  across(500.194, -212.158, -0.0081, 541.782, 15, 0.214, 5.3), along(542.192, -235.08, 0.003, -247.959, -209.29, 14, 0.318, 5.552),
  ...both((_, d) => along(559.014, -235.83, -0.009, -249.49, -208.206, 15, 0, d), 5.27, 5.27), along(572.954, -230, 0.004, -253.606, -209.539, 16, -0.247, -5.127),
];
/** Lots laid out by the rows above. */
export const A02_MARKED_LOTS = new Set(["w194640137", "w39606000", "w309783310", "w133945881", "w175811073", "w1020484621", "r2089802"]);

export interface Bay { corners: Vec2[]; centre: Vec2; heading: number; row: number; index: number; reserved: boolean; car: boolean }
/** Bays that fit the finished lot, clear of its walks, lanes and buildings, in local metres. */
export function clearBays(rows: BayRow[], pavement: PavementIndex, buildings: Building[]): Bay[] {
  // Compute world-space bounding box of all rows so we only test nearby buildings and concrete pads.
  let rMinX = Infinity, rMaxX = -Infinity, rMinY = Infinity, rMaxY = -Infinity;
  for (let r = 0; r < rows.length; r++) {
    const { first, last, depth } = rows[r];
    for (const [sx, sz] of [
      first, last,
      [first[0] + depth[0], first[1] + depth[1]] as Vec2,
      [last[0] + depth[0], last[1] + depth[1]] as Vec2,
    ]) {
      const [e, n] = site(sx, sz);
      if (e < rMinX) rMinX = e; if (e > rMaxX) rMaxX = e;
      if (n < rMinY) rMinY = n; if (n > rMaxY) rMaxY = n;
    }
  }
  rMinX -= 12; rMaxX += 12; rMinY -= 12; rMaxY += 12;

  const near: { ring: Vec2[]; x0: number; x1: number; y0: number; y1: number }[] = [];
  for (let i = 0; i < buildings.length; i++) {
    const ring = buildings[i].footprint;
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (let j = 0; j < ring.length; j++) {
      const x = ring[j][0], y = ring[j][1];
      if (x < x0) x0 = x; if (x > x1) x1 = x;
      if (y < y0) y0 = y; if (y > y1) y1 = y;
    }
    if (x1 + 4 < rMinX || x0 - 4 > rMaxX || y1 + 4 < rMinY || y0 - 4 > rMaxY) continue;
    near.push({ ring, x0: x0 - 4, x1: x1 + 4, y0: y0 - 4, y1: y1 + 4 });
  }
  const pads: { ring: Vec2[]; x0: number; x1: number; y0: number; y1: number }[] = [];
  for (let i = 0; i < pavement.concretePads.length; i++) {
    const ring = pavement.concretePads[i];
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (let j = 0; j < ring.length; j++) {
      const x = ring[j][0], y = ring[j][1];
      if (x < x0) x0 = x; if (x > x1) x1 = x;
      if (y < y0) y0 = y; if (y > y1) y1 = y;
    }
    if (x1 < rMinX || x0 > rMaxX || y1 < rMinY || y0 > rMaxY) continue;
    pads.push({ ring, x0, x1, y0, y1 });
  }

  // 16 m spatial grid for previously placed bays so `taken` is O(1) instead of O(bays).
  const bays: Bay[] = [];
  const bayGrid = new Map<number, Bay[]>();
  const gKey = (cx: number, cy: number) => ((cx + 32768) << 16) | ((cy + 32768) & 0xffff);
  const addBayToGrid = (bay: Bay) => {
    const cx = Math.floor(bay.centre[0] / 16), cy = Math.floor(bay.centre[1] / 16);
    const k = gKey(cx, cy);
    let list = bayGrid.get(k);
    if (!list) { list = []; bayGrid.set(k, list); }
    list.push(bay);
  };
  const taken = (body: Vec2[], [e, n]: Vec2): boolean => {
    const cx0 = Math.floor((e - 7) / 16), cx1 = Math.floor((e + 7) / 16);
    const cy0 = Math.floor((n - 7) / 16), cy1 = Math.floor((n + 7) / 16);
    for (let cx = cx0; cx <= cx1; cx++) {
      for (let cy = cy0; cy <= cy1; cy++) {
        const list = bayGrid.get(gKey(cx, cy));
        if (!list) continue;
        for (let bi = 0; bi < list.length; bi++) {
          const b = list[bi];
          const dx = b.centre[0] - e, dy = b.centre[1] - n;
          if (dx * dx + dy * dy >= 49) continue;
          for (let pi = 0; pi < body.length; pi++) {
            if (pointInRing(body[pi][0], body[pi][1], b.corners)) return true;
          }
        }
      }
    }
    return false;
  };
  const open = (e: number, n: number, pad: number): boolean => {
    if (!pavement.inParking(e, n) || pavement.inPathMask(e, n, MASK_WALKWAY, pad)) return false;
    for (let i = 0; i < pads.length; i++) {
      const p = pads[i];
      if (e >= p.x0 && e <= p.x1 && n >= p.y0 && n <= p.y1 && pointInRing(e, n, p.ring)) return false;
    }
    for (let i = 0; i < near.length; i++) {
      const b = near[i];
      if (e > b.x0 && e < b.x1 && n > b.y0 && n < b.y1 && pointInRing(e, n, b.ring)) return false;
    }
    return true;
  };
  rows.forEach(({ first, last, bays: count, depth, reserved, hatched }, r) => {
    const long = Math.hypot(depth[0], depth[1]);
    // The outline of a lot can differ from its paint by a metre or so. Slide such a row
    // along its bays until it fits, if that keeps more than a stray bay or two.
    const fit = (slide: number): Bay[] => {
      const out: Bay[] = [];
      const slideFrac = slide / long;
      const dxRow = (last[0] - first[0]) / count;
      const dzRow = (last[1] - first[1]) / count;
      const at = (i: number, d: number): Vec2 => site(
        first[0] + dxRow * i + (d + slideFrac) * depth[0],
        first[1] + dzRow * i + (d + slideFrac) * depth[1],
      );
      for (let i = 0; i < count; i++) {
        if (hatched?.includes(i)) continue;
        const centre = at(i + 0.5, 0.5);
        if (!open(centre[0], centre[1], 0.1) || pavement.inPathMask(centre[0], centre[1], MASK_ANY_ROAD, 0.2)) continue;
        const body: Vec2[] = [
          at(i + 0.12, 0.04), at(i + 0.5, 0.04), at(i + 0.88, 0.04),
          at(i + 0.12, 0.5), centre, at(i + 0.88, 0.5),
          at(i + 0.12, 0.96), at(i + 0.5, 0.96), at(i + 0.88, 0.96),
        ];
        let allOpen = true;
        for (let bi = 0; bi < body.length; bi++) {
          if (bi === 4) continue; // already checked centre
          if (!open(body[bi][0], body[bi][1], 0.1)) { allOpen = false; break; }
        }
        if (!allOpen || taken(body, centre)) continue;
        const corners = [at(i, 0), at(i + 1, 0), at(i + 1, 1), at(i, 1)];
        const a = at(i + 0.5, 0), c = at(i + 0.5, 1);
        const pick = (i * 7 + r * 5 + (i * i) % 5) % 11;
        out.push({ corners, centre, heading: Math.atan2(a[1] - c[1], a[0] - c[0]) + (pick % 4 === 1 ? Math.PI : 0), row: r, index: i, reserved: !!reserved?.includes(i), car: false });
      }
      return out;
    };
    let best = fit(0);
    for (const slide of [0.25, -0.25, 0.5, -0.5, 0.75, -0.75, 1, -1, 1.3, -1.3, 1.6, -1.6]) {
      if (best.length >= count - 2) break;
      const next = fit(slide);
      if (next.length > best.length + 1) best = next;
    }
    for (let bi = 0; bi < best.length; bi++) {
      bays.push(best[bi]);
      addBayToGrid(best[bi]);
    }
  });
  // Accessible bays stay free.
  const lots = new Map<string, Bay[]>();
  for (let i = 0; i < bays.length; i++) {
    const bay = bays[i];
    const id = pavement.parkingIdAt(bay.centre[0], bay.centre[1]) ?? "";
    let list = lots.get(id);
    if (!list) { list = []; lots.set(id, list); }
    list.push(bay);
  }
  for (const [id, all] of lots) fillLot(id, all.filter(b => !b.reserved).map(bay => ({ at: bay.centre, park: () => { bay.car = true; } })), all.length);
  return bays;
}

const gap = ([x, y]: Vec2, [a, b]: Vec2, [c, d]: Vec2): number => {
  const u = c - a, v = d - b, t = Math.max(0, Math.min(1, ((x - a) * u + (y - b) * v) / (u * u + v * v)));
  return Math.hypot(x - a - t * u, y - b - t * v);
};
/** Paint each bay's dividers once, mark the accessible ones and hand every parked car to the district's own model. */
export function drawBays(bays: Bay[], stripe: (a: Vec2, b: Vec2, half: number, accessible: boolean) => void, car: (at: Vec2, heading: number, seed: number) => void): void {
  const mixed = (p: Vec2, q: Vec2, t: number): Vec2 => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
  bays.forEach((bay, k) => {
    const [a, b, c, d] = bay.corners, before = bays[k - 1];
    if (before?.row !== bay.row || before.index !== bay.index - 1) stripe(a, d, 0.055, false);
    stripe(b, c, 0.055, false);
    // A line along the heads divides two rows that park nose to nose.
    const head = mixed(a, b, 0.5);
    if (bays.some((other, j) => j < k && other.row !== bay.row && gap(head, other.corners[0], other.corners[1]) < 0.8)) stripe(a, b, 0.055, false);
    if (bay.reserved) stripe(mixed(mixed(a, b, 0.5), mixed(d, c, 0.5), 0.36), mixed(mixed(a, b, 0.5), mixed(d, c, 0.5), 0.64), 0.72, true);
    if (bay.car) car(bay.centre, bay.heading, bay.row * 31 + bay.index * 7);
  });
}
