import type { Vec2 } from "@wc/shared";
import type { GradeZone } from "./a05Grade";
import { site, toSite } from "./a05Site";
import { A11_BLOCKS, A11_TERRACES, ccw, EMS_HALL, EMS_WING, LUTHER, SHELL_CANOPY, SHELL_STORE, TOWER } from "./a11Plans";
import { A11_CREEK, A11_LOTS, A11_ROADS } from "./a11Site";
import type { Terrain } from "./terrain";
import { pointInRing as inRing } from "./pavement";

// Finished ground along Westmount and Bauer (A11). Streets are level from one
// sidewalk to the other, every building stands on a level pad, lots are single
// planes and the lawns ease between them.

/** The part of the area that is graded, in local metres. It ends in lawns and medians. */
const RING: Vec2[] = [[66, -864], [72, -822], [80, -796], [97, -745], [108, -738], [126, -729], [150, -704], [190, -703], [215, -717], [262, -762], [296, -748], [345, -735], [410, -735], [448, -678], [486, -652], [512, -650], [512, -864]];
const E0 = 64, E1 = 514, N0 = -866, N1 = -648;
const clamp = (t: number) => Math.max(0, Math.min(1, t));
/** Distance to a line and metres along it. */
function onLine(e: number, n: number, line: Vec2[]): { d: number; s: number } {
  let best = { d: Infinity, s: 0 }, past = 0;
  for (let i = 1; i < line.length; i++) {
    const [a, b] = [line[i - 1], line[i]], u = b[0] - a[0], v = b[1] - a[1], len = Math.hypot(u, v), t = clamp(((e - a[0]) * u + (n - a[1]) * v) / (len * len)), d = Math.hypot(a[0] + t * u - e, a[1] + t * v - n);
    if (d < best.d) best = { d, s: past + t * len };
    past += len;
  }
  return best;
}
const closed = (ring: Vec2[]): Vec2[] => [...ring, ring[0]];

/** Level pads: one for each building, and one for each part of a terrace. */
export function a11Pads(): Vec2[][] {
  const rows = A11_TERRACES.flatMap(t => t.rows.map(([a, b, depth]): Vec2[] => {
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]), out: Vec2 = [(b[1] - a[1]) / len * depth, -(b[0] - a[0]) / len * depth];
    return ccw([a, b, [b[0] - out[0], b[1] - out[1]], [a[0] - out[0], a[1] - out[1]]]);
  }));
  return [...Object.values(A11_BLOCKS).map(q => ccw(q.ring)), ...rows, ccw(TOWER), ccw(LUTHER), ccw([EMS_HALL[0], EMS_HALL[1], EMS_WING[3], EMS_WING[4], EMS_HALL[3]]), ccw([SHELL_STORE[0], SHELL_STORE[1], SHELL_STORE[2], SHELL_STORE[3]]), ccw(SHELL_CANOPY)];
}

function settled(terrain: Terrain): (e: number, n: number) => number {
  const w = E1 - E0 + 1, d = N1 - N0 + 1, lift = terrain.parkingLift, edge = -858.6;
  let aim = new Float32Array(w * d);
  for (let j = 0; j < d; j++) for (let i = 0; i < w; i++) aim[j * w + i] = terrain.surveyAt(E0 + i, Math.max(edge, N0 + j)) - lift;
  // The survey averaged over about 9 m
  const blur = (from: Float32Array, step: number, count: number, next: number, lines: number): Float32Array<ArrayBuffer> => {
    const to = new Float32Array(from.length), r = 3;
    for (let l = 0; l < lines; l++) for (let c = 0; c < count; c++) {
      let sum = 0;
      for (let k = -r; k <= r; k++) sum += from[l * next + Math.max(0, Math.min(count - 1, c + k)) * step];
      to[l * next + c * step] = sum / (2 * r + 1);
    }
    return to;
  };
  for (let pass = 0; pass < 3; pass++) aim = blur(blur(aim, 1, w, w, d), w, d, 1, w);
  const cell = (e: number, n: number) => aim[Math.max(0, Math.min(d - 1, Math.round(n - N0))) * w + Math.max(0, Math.min(w - 1, Math.round(e - E0)))];

  // A steady profile along each street, drive and walk
  const profile = ({ line, half, street, firm = 0.08 }: (typeof A11_ROADS)[number], base: (e: number, n: number) => number) => {
    const total = line.slice(1).reduce((s, b, i) => s + Math.hypot(b[0] - line[i][0], b[1] - line[i][1]), 0), raw: number[] = [];
    let i = 1, past = 0;
    for (let s = 0; s <= Math.ceil(total); s++) {
      let len = Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]);
      while (s > past + len && i < line.length - 1) { past += len; i++; len = Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]); }
      const t = Math.min(1, (s - past) / len), [a, b] = [line[i - 1], line[i]];
      raw.push(base(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t));
    }
    const reach = street ? 14 : 5, level = raw.map((_, s) => { let sum = 0, weight = 0; for (let k = -reach; k <= reach; k++) { const q = s + k; if (q < 0 || q >= raw.length || s - k < 0 || s - k >= raw.length) continue; const g = 1 - Math.abs(k) / (reach + 1); sum += raw[q] * g; weight += g; } return sum / weight; });
    const at = (s: number) => { const k = Math.min(level.length - 1.001, Math.max(0, s)), m = Math.floor(k); return level[m] + (level[Math.min(level.length - 1, m + 1)] - level[m]) * (k - m); };
    const xs = line.map(p => p[0]), ns = line.map(p => p[1]);
    return { line, half, street, firm, at, box: [Math.min(...xs) - half - 1, Math.max(...xs) + half + 1, Math.min(...ns) - half - 1, Math.max(...ns) + half + 1] };
  };
  const streets = A11_ROADS.filter(r => r.street).map(r => profile(r, cell));
  const lots = Object.values(A11_LOTS).map(ring => ({ ring, plane: plane(ring, cell) })), pads = a11Pads().map(ring => ({ ring, level: 0 }));
  for (const pad of pads) {
    let sum = 0, count = 0;
    for (let e = Math.floor(Math.min(...pad.ring.map(p => p[0]))); e < Math.max(...pad.ring.map(p => p[0])); e++) for (let n = Math.floor(Math.max(edge, Math.min(...pad.ring.map(p => p[1])))); n < Math.max(...pad.ring.map(p => p[1])); n++) {
      if (!inRing(e, n, pad.ring)) continue;
      // Beside a lot the pad takes the level of the lot
      const lot = lots.find(l => onLine(e, n, closed(l.ring)).d < 7 || inRing(e, n, l.ring));
      sum += lot ? 6 * lot.plane(e, n) : cell(e, n); count += lot ? 6 : 1;
    }
    pad.level = sum / Math.max(1, count);
  }
  const boxed = <T extends { ring: Vec2[] }>(list: T[], r: number) => list.map(q => ({ q, box: [Math.min(...q.ring.map(p => p[0])) - r, Math.max(...q.ring.map(p => p[0])) + r, Math.min(...q.ring.map(p => p[1])) - r, Math.max(...q.ring.map(p => p[1])) + r] }));
  const padBoxes = boxed(pads, 1.6), lotBoxes = boxed(lots, 0.6), within = ([a, b, c, e]: number[], x: number, y: number) => x >= a && x <= b && y >= c && y <= e;
  // Drives and walks start from the level of the street or the building they touch
  const joined = (e: number, n: number): number => {
    let level = cell(e, n);
    for (const r of streets) if (within([r.box[0] - 8, r.box[1] + 8, r.box[2] - 8, r.box[3] + 8], e, n)) {
      const { d: gap, s } = onLine(e, n, r.line), t = clamp((gap - r.half - 1) / 7);
      if (t < 1) level = r.at(s) + (level - r.at(s)) * t;
    }
    for (const { q, box } of lotBoxes) if (within([box[0] - 5, box[1] + 5, box[2] - 5, box[3] + 5], e, n)) {
      const t = inRing(e, n, q.ring) ? 0 : clamp((onLine(e, n, closed(q.ring)).d - 0.5) / 5);
      if (t < 1) level = q.plane(e, n) + (level - q.plane(e, n)) * t;
    }
    for (const { q, box } of padBoxes) if (within(box, e, n)) {
      const d = inRing(e, n, q.ring) ? 0 : onLine(e, n, closed(q.ring)).d, t = clamp(d - 1.5);
      if (t < 1) level = q.level + (level - q.level) * t;
    }
    return level;
  };
  const roads = [...streets];
  for (const r of A11_ROADS) if (!r.street) {
    // Each one also starts from the level of those before it
    const before = roads.slice(streets.length);
    roads.push(profile(r, (e, n) => {
      let level = joined(e, n);
      for (const q of before) if (within([q.box[0] - 7, q.box[1] + 7, q.box[2] - 7, q.box[3] + 7], e, n)) {
        const { d: gap, s } = onLine(e, n, q.line), t = clamp((gap - 1) / 7);
        if (t < 1) level = q.at(s) + (level - q.at(s)) * t;
      }
      return level;
    }));
  }
  const h = new Float32Array(w * d), pull = new Float32Array(w * d).fill(0.006), cells: number[] = [];
  for (let j = 0; j < d; j++) for (let i = 0; i < w; i++) {
    const e = E0 + i, n = N0 + j, k = j * w + i;
    h[k] = aim[k];
    let sum = 0, weight = 0, drive: number | undefined, hold = 0, beside = 9;
    for (const r of roads) if (within(r.box, e, n)) {
      const { d: gap, s } = onLine(e, n, r.line);
      if (r.street) beside = Math.min(beside, gap - r.half);
      if (gap > r.half) continue;
      if (!r.street) { if (r.firm > hold) { drive = r.at(s); hold = r.firm; } continue; }
      const g = (1 - gap / (r.half + 0.5)) ** 2;
      sum += g * r.at(s); weight += g;
    }
    if (weight) { h[k] = sum / weight; continue; }
    // Drives, walks and lots leave the level of the street gradually
    const soft = hold > 0.4 ? 1 : Math.max(0.02, clamp(beside / 8) ** 2);
    let level: number | undefined, gap = hold > 0.3 ? 0.6 : 1.5;
    for (const { q, box } of padBoxes) if (within(box, e, n)) {
      const d = inRing(e, n, q.ring) ? 0 : onLine(e, n, closed(q.ring)).d;
      if (d < gap) { gap = d; level = q.level; }
    }
    if (level !== undefined) { h[k] = level; continue; }
    const lot = lotBoxes.find(({ q, box }) => within(box, e, n) && inRing(e, n, q.ring));
    if (lot) { h[k] = aim[k] = lot.q.plane(e, n); pull[k] = 0.22 * soft; }
    else if (drive !== undefined) { h[k] = aim[k] = drive; pull[k] = hold * soft; }
    if (i && j && i < w - 1 && j < d - 1) cells.push(k);
  }
  for (let pass = 0; pass < 150; pass++) for (const k of cells) {
    const mean = (h[k - 1] + h[k + 1] + h[k - w] + h[k + w]) / 4, p = pull[k];
    h[k] += (p > 0.05 ? 1.2 : 1.6) * (mean + p * (aim[k] - mean) - h[k]);
  }
  return (e, n) => {
    const u = Math.max(0, Math.min(w - 1.001, e - E0)), v = Math.max(0, Math.min(d - 1.001, n - N0)), i = Math.floor(u), j = Math.floor(v), k = j * w + i, s = u - i, t = v - j;
    return (h[k] * (1 - s) + h[k + 1] * s) * (1 - t) + (h[k + w] * (1 - s) + h[k + w + 1] * s) * t;
  };
}

/** The plane that fits the ground of a lot best. */
function plane(ring: Vec2[], ground: (e: number, n: number) => number): (e: number, n: number) => number {
  const c: Vec2 = [0, 1].map(k => ring.reduce((s, p) => s + p[k], 0) / ring.length) as Vec2;
  let [m, x, y, z, xx, xy, yy, xz, yz] = [0, 0, 0, 0, 0, 0, 0, 0, 0];
  for (let e = Math.floor(Math.min(...ring.map(p => p[0]))); e <= Math.max(...ring.map(p => p[0])); e++) for (let n = Math.floor(Math.min(...ring.map(p => p[1]))); n <= Math.max(...ring.map(p => p[1])); n++) {
    if (!inRing(e, n, ring) || n < -859) continue;
    const [u, v, h] = [e - c[0], n - c[1], ground(e, n)];
    m++; x += u; y += v; z += h; xx += u * u; xy += u * v; yy += v * v; xz += u * h; yz += v * h;
  }
  const [a, b, q, r, s] = [xx - x * x / m, xy - x * y / m, yy - y * y / m, xz - x * z / m, yz - y * z / m], det = a * q - b * b, steep = Math.hypot(r * q - s * b, s * a - r * b) / det, ease = Math.min(1, 0.055 / steep) / det, gu = (r * q - s * b) * ease, gv = (s * a - r * b) * ease;
  return (e, n) => z / m + gu * (e - c[0] - x / m) + gv * (n - c[1] - y / m);
}

/** The dirt trail along the bank of the creek. */
const TRAIL: Vec2[] = [[306.5, -691], [314.15, -693.72], [321.52, -696.29], [330.3, -699.75], [335.48, -700.43], [341, -701.2]];
/** University's east walk, on the slope down to the park. */
const EAST_WALK: Vec2[] = [[222.75, -484.62], [218.98, -494.77], [174.3, -609.63], [167.17, -624.3], [148.62, -670.62]];
/** A level tread along a path, which eases into the ground some metres to its sides. */
function tread(terrain: Terrain, line: Vec2[], wide: number, ease: number): GradeZone {
  const side = (left: number): Vec2[] => line.map((p, i) => {
    const a = line[Math.max(0, i - 1)], b = line[Math.min(line.length - 1, i + 1)], len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    return [p[0] - (b[1] - a[1]) / len * left, p[1] + (b[0] - a[0]) / len * left];
  });
  const total = line.slice(1).reduce((s, b, i) => s + Math.hypot(b[0] - line[i][0], b[1] - line[i][1]), 0), raw: number[] = [];
  for (let i = 1, past = 0; i < line.length; i++) {
    const [a, b] = [line[i - 1], line[i]], len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    for (let s = raw.length; s <= past + len; s++) raw.push(terrain.heightAt(a[0] + (b[0] - a[0]) * (s - past) / len, a[1] + (b[1] - a[1]) * (s - past) / len));
    past += len;
  }
  const even = raw.map((_, i) => { const r = Math.min(4, i, raw.length - 1 - i), part = raw.slice(i - r, i + r + 1); return part.reduce((a, v) => a + v, 0) / part.length; });
  return {
    ring: [...side(wide), ...side(-wide).reverse()].map(p => toSite(...p)),
    level: (x, z, ground) => {
      const { d, s } = onLine(...site(x, z), line), k = Math.min(even.length - 1.001, s), i = Math.floor(k), t = Math.min(clamp((wide - d) / ease), clamp(s / 5), clamp((total - s) / 5));
      return ground + (even[i] + (even[i + 1] - even[i]) * (k - i) - ground) * t * t * (3 - 2 * t);
    },
  };
}

/** Only segments within the transition width can affect the grade. */
function edgeDistance(lines: Vec2[][], reach: number) {
  const segments = lines.flatMap(line => line.slice(1).map(([x, y], i) => {
    const [a, b] = line[i], u = x - a, v = y - b, len = Math.hypot(u, v);
    return { a, b, u, v, lengthSq: len * len,
      left: Math.min(a, x) - reach, right: Math.max(a, x) + reach,
      bottom: Math.min(b, y) - reach, top: Math.max(b, y) + reach };
  }));
  return (e: number, n: number) => {
    let best = reach;
    for (const s of segments) {
      if (e < s.left || e > s.right || n < s.bottom || n > s.top || !s.lengthSq) continue;
      const t = clamp(((e - s.a) * s.u + (n - s.b) * s.v) / s.lengthSq);
      const d = Math.hypot(s.a + t * s.u - e, s.b + t * s.v - n);
      if (d < best) best = d;
    }
    return best;
  };
}

export function a11Grades(terrain: Terrain): GradeZone[] {
  if (terrain.isFlat) return [];
  const level = settled(terrain), rim = edgeDistance([closed(RING)], 8), creek = edgeDistance(A11_CREEK, 6);
  return [tread(terrain, TRAIL, 5, 3.4), tread(terrain, EAST_WALK, 3.9, 2.6), {
    ring: RING.map(p => toSite(...p)),
    level: (x, z, ground) => {
      const [e, n] = site(x, z), out = n < -850 && e > 74 && e < 503 ? 9 : rim(e, n), wet = creek(e, n);
      const t = Math.min(clamp(out / 8), clamp((wet - 3.2) / 2.4)), ease = t * t * (3 - 2 * t);
      return ground + (level(e, n) - ground) * ease;
    },
  }];
}
