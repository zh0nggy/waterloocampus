import type { Vec2, WorldData } from "@wc/shared";
import type { GradeZone } from "./a05Grade";
import { site, toSite } from "./a05Site";
import { A12_PLANS, COMPLEX_FLOOR, PAVILION_FLOOR, SERVERY_DECK } from "./a12Plans";
import { A12_LOTS, A12_ROADS, A12_ROAD_LOTS, DIAMONDS, EVENT_COURT, PICNIC_BEDS, SKATE_CENTRE, SKATE_R, SPLASH_PLAZA, TIMBER_BRIDGE } from "./a12Site";
import type { Terrain } from "./terrain";
import { pointInRing as inRing } from "./pavement";

// Finished ground in the south of Waterloo Park (A12). Bauer is level from one
// sidewalk to the other, each lot and court is one plane, every building stands
// on a level pad and the lawns settle between them. Heights follow the survey.

/** The parking lane in front of the picnic shelter, on the north side of Bauer. */
const PULL_OFF: Vec2[] = [[474.39, -643.11], [483.15, -643.65], [509.57, -638.39], [531.06, -631.64], [548.33, -623.85], [540.86, -618.7], [516.35, -628.6], [500.36, -633.76], [473.15, -637.67]];
/** The lot round the service centre. */
const YARD = "w34732728";
/** The level site of the recreation complex and the lots that lie on it. */
const SITE: Vec2[] = [[722, -735], [762, -680], [790, -665], [905, -690], [952, -712], [962, -764], [905, -797], [856, -824], [796, -826], [738, -752]];
export const COMPLEX_LOTS = new Set(["w485033007", "w141723098", "a12-southeast", "a12-south"]);
/** The north sidewalk of Bauer west of the yard, on a level shelf cut into the hillside. */
const SHELF: Vec2[] = [[700, -604.3], [684.4, -605.9], [656.6, -610.7], [622.9, -618.2], [612.8, -622], [607.2, -623.1], [600.4, -625], [590, -625.4], [579.4, -628.9], [570.5, -633.8], [563.3, -639.2], [556, -645.6], [543.6, -655.5], [534.1, -660.5], [522.6, -664.8], [514, -666.5], [507, -668.3], [502, -671.6], [499, -674.5]];
const RING: Vec2[] = [[499, -880], [499, -452], [927, -452], [971, -496], [992, -496], [992, -880]];
const E0 = 497, E1 = 981, N0 = -864, N1 = -450, SOUTH = -858.6, EAST = 967.6;
const clamp = (t: number) => Math.max(0, Math.min(1, t)), smooth = (t: number) => { const u = clamp(t); return u * u * (3 - 2 * u); };
type Level = (e: number, n: number) => number;
type Box = [e0: number, e1: number, n0: number, n1: number];

/** Distance to a line and metres along it. */
function onLine(e: number, n: number, line: Vec2[]): { d: number; s: number } {
  let best = { d: Infinity, s: 0 }, past = 0;
  for (let i = 1; i < line.length; i++) {
    const [a, b] = [line[i - 1], line[i]], u = b[0] - a[0], v = b[1] - a[1], len = Math.hypot(u, v), t = len ? clamp(((e - a[0]) * u + (n - a[1]) * v) / (len * len)) : 0, d = Math.hypot(a[0] + t * u - e, a[1] + t * v - n);
    if (d < best.d) best = { d, s: past + t * len };
    past += len;
  }
  return best;
}
const closed = (ring: Vec2[]): Vec2[] => [...ring, ring[0]];
const boxOf = (ring: Vec2[], r: number): Box => [Math.min(...ring.map(p => p[0])) - r, Math.max(...ring.map(p => p[0])) + r, Math.min(...ring.map(p => p[1])) - r, Math.max(...ring.map(p => p[1])) + r];
const within = ([a, b, c, d]: Box, e: number, n: number) => e >= a && e <= b && n >= c && n <= d;

/** Finished floors of the buildings whose surroundings differ from the survey, before the paving is laid. */
const FLOORS: Record<string, number> = { w109829663: COMPLEX_FLOOR, w1158581704: PAVILION_FLOOR, w1158581703: PAVILION_FLOOR };
/** The skatepark: a higher floor on the north and west, a lower one on the south-east, and banks up to the rim. */
export function skateLevel(e: number, n: number): number | undefined {
  const x = e - SKATE_CENTRE[0], y = n - SKATE_CENTRE[1], r = Math.hypot(x, y);
  if (r > SKATE_R + 0.8) return;
  const low = smooth((0.57 * x - 0.82 * y + 0.4) / 2.6 + 0.5), floor = -6.45 - 0.55 * low, reach = 11.8 + 1.4 * low, rim = -5.95 + 0.4 * smooth((-0.62 * x + 0.78 * y) / 9);
  return floor + (rim - floor) * smooth((r - reach) / 3.2) + (-5.98 - rim) * smooth((r - 16.4) / 3.2);
}

/** The plane that fits the ground inside a ring best, no steeper than `most`. */
function plane(ring: Vec2[], ground: Level, most = 0.03): Level {
  const c = [0, 1].map(k => ring.reduce((s, p) => s + p[k], 0) / ring.length), [e0, e1, n0, n1] = boxOf(ring, 0).map(Math.round);
  let [m, x, y, z, xx, xy, yy, xz, yz] = [0, 0, 0, 0, 0, 0, 0, 0, 0];
  for (let e = e0; e <= e1; e++) for (let n = Math.max(n0, SOUTH); n <= n1; n++) {
    if (!inRing(e, n, ring)) continue;
    const u = e - c[0], v = n - c[1], h = ground(e, n);
    m++; x += u; y += v; z += h; xx += u * u; xy += u * v; yy += v * v; xz += u * h; yz += v * h;
  }
  const [a, b, q, r, s] = [xx - x * x / m, xy - x * y / m, yy - y * y / m, xz - x * z / m, yz - y * z / m], det = a * q - b * b || 1;
  const steep = Math.hypot(r * q - s * b, s * a - r * b) / det, ease = Math.min(1, most / (steep || 1)) / det, gu = (r * q - s * b) * ease, gv = (s * a - r * b) * ease;
  return (e, n) => z / m + gu * (e - c[0] - x / m) + gv * (n - c[1] - y / m);
}

/** Values on the lattice, read between its points. */
const sampled = (h: Float32Array, w: number, d: number): Level => (e, n) => {
  const u = Math.max(0, Math.min(w - 1.001, e - E0)), v = Math.max(0, Math.min(d - 1.001, n - N0)), i = Math.floor(u), j = Math.floor(v), k = j * w + i, s = u - i, t = v - j;
  return (h[k] * (1 - s) + h[k + 1] * s) * (1 - t) + (h[k + w] * (1 - s) + h[k + w + 1] * s) * t;
};

function settled(terrain: Terrain): Float32Array {
  const w = E1 - E0 + 1, d = N1 - N0 + 1, lift = terrain.parkingLift;
  let aim = new Float32Array(w * d);
  for (let j = 0; j < d; j++) for (let i = 0; i < w; i++) aim[j * w + i] = terrain.surveyAt(Math.min(EAST, E0 + i), Math.max(SOUTH, N0 + j)) - lift;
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
  const cell: Level = (e, n) => aim[Math.max(0, Math.min(d - 1, Math.round(n - N0))) * w + Math.max(0, Math.min(w - 1, Math.round(e - E0)))];

  // A steady profile along each street, drive and walk
  const roads = A12_ROADS.map(({ line, half, street, firm = 0.1, wide = !street && firm === 0.1, ease = 6 }) => {
    const raw: number[] = [];
    let past = 0;
    for (let i = 1, s = 0; i < line.length; i++) {
      const [a, b] = [line[i - 1], line[i]], len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      for (; s <= past + len || i === line.length - 1 && s < past + len + 1; s++) { const t = Math.min(1, (s - past) / len); raw.push(cell(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t)); }
      past += len;
    }
    const reach = street ? 16 : ease, level = raw.map((_, s) => { let sum = 0, weight = 0; for (let k = -reach; k <= reach; k++) { if (s + k < 0 || s + k >= raw.length || s - k < 0 || s - k >= raw.length) continue; const g = 1 - Math.abs(k) / (reach + 1); sum += raw[s + k] * g; weight += g; } return sum / weight; });
    return { line, half, street, firm, wide, lane: ease > 6, box: boxOf(line, half + 1), at: (s: number) => { const k = Math.min(level.length - 1.001, Math.max(0, s)), m = Math.floor(k); return level[m] + (level[m + 1] - level[m]) * (k - m); } };
  });
  const flat = (ring: Vec2[], most?: number) => ({ ring, box: boxOf(ring, 0.6), plane: plane(ring, cell, most) });
  const lots = Object.entries(A12_LOTS).filter(([id]) => !A12_ROAD_LOTS.has(id)).map(([id, ring]) => ({ id, ...flat(ring, id === YARD ? 0.02 : undefined) }));
  // Hold the full terrain cells that straddle the curb, including the
  // diagonal at a corner. Only the lawn beyond them can follow the survey.
  const apron = 4.3, transition = 12, floor = COMPLEX_FLOOR - lift;
  for (const lot of lots) if (COMPLEX_LOTS.has(lot.id)) lot.plane = () => floor;
  const edges = [...COMPLEX_LOTS, "w255726051"].map(id => A12_LOTS[id]).map(ring => ({
    ring, edge: closed(ring), box: boxOf(ring, apron + transition),
  }));
  lots.push({ id: "w87329207", ...flat(PULL_OFF, 0.05) });
  const courts = [flat(SPLASH_PLAZA, 0.02), flat(EVENT_COURT, 0.01), flat(DIAMONDS[0].track, 0.012), ...PICNIC_BEDS.map(r => flat(r))];
  const pads = Object.entries(A12_PLANS).filter(([id]) => id !== "w1158581702").map(([id, { ring }]) => {
    let level = FLOORS[id];
    if (level === undefined) {
      let sum = 0, count = 0;
      const [e0, e1, n0, n1] = boxOf(ring, 0).map(Math.round);
      for (let e = e0; e <= e1; e++) for (let n = n0; n <= n1; n++) if (inRing(e, n, ring)) { sum += cell(e, n); count++; }
      level = sum / Math.max(1, count);
    } else level -= lift;
    return { id, ring, edge: closed(ring), box: boxOf(ring, 1.9), level };
  });
  // Parts of one building share a floor.
  const residence = pads.filter(p => ["w156065044", "a12-residence-centre", "a12-residence-east"].includes(p.id));
  const mean = residence.reduce((s, p) => s + p.level, 0) / residence.length;
  for (const p of residence) p.level = mean;

  // Cut the servery and its terrace to the height of the downhill walk
  // where it brushes the east corner. Keep one level across the thresholds.
  const corner = SERVERY_DECK[6];
  const walk = roads.find(r => r.line.some(([x, z]) => x === 571.4 && z === -559))!;
  const terrace = walk.at(onLine(...corner, walk.line).s);
  for (const p of pads) if (p.id === "w143668911" || p.id === "a12-servery-front") p.level = terrace;
  pads.push({ id: "servery-deck", ring: SERVERY_DECK, edge: closed(SERVERY_DECK), box: boxOf(SERVERY_DECK, 1.9), level: terrace });

  /** Bend the last metres of a walk to the level it has to meet. */
  const meet = (end: Vec2, target: number, over: number) => {
    const r = roads.find(q => !q.street && Math.hypot(q.line[q.line.length - 1][0] - end[0], q.line[q.line.length - 1][1] - end[1]) < 0.5)!, at = r.at, last = onLine(...end, r.line).s - 2, from = last - over; r.firm = 0.85;
    r.at = s => s < from ? at(s) : at(from) + (target - at(from)) * clamp((s - from) / over);
  };
  const diamondEdge = closed(DIAMONDS[0].track), siteEdge = closed(SITE), shelfBox = boxOf(SHELF, 3.5), bauer = roads.find(r => r.street)!;
  const centre = pads.find(p => p.id === "w143668912")!;
  meet([622.9, -618.2], bauer.at(onLine(622.9, -618.2, bauer.line).s), 24); meet([641, -556.8], centre.level, 20);
  const h = new Float32Array(w * d), pull = new Float32Array(w * d).fill(0.006), cells: number[] = [], mask = new Float32Array(w * d);
  for (let j = 0; j < d; j++) for (let i = 0; i < w; i++) {
    const e = E0 + i, n = N0 + j, k = j * w + i;
    h[k] = aim[k];
    let sum = 0, weight = 0, drive: number | undefined, hold = 0, beside = 9, best = 0, paved = false, lane = false;
    for (const r of roads) if (within(r.box, e, n)) {
      const { d: gap, s } = onLine(e, n, r.line);
      if (r.street) beside = Math.min(beside, gap - r.half);
      if (gap > r.half) continue;
      if (!r.street) { const g = r.firm * (1.2 - gap / r.half); if (g > best) { best = g; drive = r.at(s) + (inRing(e, n, SITE) ? (COMPLEX_FLOOR - lift - r.at(s)) * smooth(onLine(e, n, siteEdge).d / 14) : 0); hold = r.firm; } lane ||= r.lane && gap < r.half; paved ||= r.wide && gap < r.half - 0.7; continue; }
      sum += r.at(s); weight++;
    }
    if (weight) { h[k] = sum / weight; continue; }
    if (within(shelfBox, e, n)) {
      const { d: off, s } = onLine(e, n, SHELF);
      if (off < 3.4) {
        // As high as the street beside it, and a little higher where it swings away
        let past = 0, i = 1; while (i < SHELF.length - 1 && past + Math.hypot(SHELF[i][0] - SHELF[i - 1][0], SHELF[i][1] - SHELF[i - 1][1]) < s) { past += Math.hypot(SHELF[i][0] - SHELF[i - 1][0], SHELF[i][1] - SHELF[i - 1][1]); i++; }
        const [a, b] = [SHELF[i - 1], SHELF[i]], t = clamp((s - past) / Math.hypot(b[0] - a[0], b[1] - a[1])), mid = onLine(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, bauer.line);
        h[k] = bauer.at(mid.s) + 0.05 * Math.max(0, mid.d - bauer.half); continue;
      }
    }
    const skate = skateLevel(e, n);
    if (skate !== undefined) { h[k] = skate - lift; continue; }
    // Drives, walks and lots leave the level of the street gradually
    const soft = Math.max(0.02, clamp(beside / 9) ** 2);
    let level: number | undefined, gap = 1.8;
    for (const p of pads) if (within(p.box, e, n)) {
      const away = inRing(e, n, p.ring) ? 0 : onLine(e, n, p.edge).d;
      // A drive that brushes past a corner keeps its own level
      if (away < gap && !(paved && away)) { gap = away; level = p.level; }
    }
    if (level !== undefined) { h[k] = level; continue; }
    const lot = lots.find(q => within(q.box, e, n) && inRing(e, n, q.ring)), court = courts.find(q => within(q.box, e, n) && inRing(e, n, q.ring));
    if (court) { h[k] = aim[k] = court.plane(e, n); pull[k] = 0.5 * soft; }
    else if (lot && !lane) {
      // The yard rises or falls gently to the floor of the building inside it
      let y = lot.plane(e, n);
      if (lot.id === YARD) y += (centre.level - y) * (1 - smooth((onLine(e, n, centre.edge).d - 1.8) / 17));
      // Hold the asphalt beside the lower diamond. Let the bank fall
      // between the lot edge and the warning track, outside the drive.
      const byDiamond = lot.id === YARD && onLine(e, n, diamondEdge).d < 12;
      h[k] = aim[k] = y;
      pull[k] = (COMPLEX_LOTS.has(lot.id) || lot.id === "w87329207" || byDiamond ? 0.7 : 0.3) * soft;
      mask[k] = 1;
    }
    else if (drive !== undefined) { h[k] = aim[k] = drive; pull[k] = hold > 0.8 ? hold : hold * soft; if (hold === 0.1) mask[k] = 1; }
    if (i && j && i < w - 1 && j < d - 1) cells.push(k);
  }
  // Paved areas that meet settle into one another over a few metres
  const sum = aim.map((v, k) => v * mask[k]), spread = (from: Float32Array) => { let to = from; for (let pass = 0; pass < 3; pass++) to = blur(blur(to, 1, w, w, d), w, d, 1, w); return to; }, total = spread(sum), weight = spread(mask);
  for (const k of cells) if (mask[k]) h[k] = aim[k] = total[k] / weight[k];
  for (let pass = 0; pass < 150; pass++) for (const k of cells) {
    const mean = (h[k - 1] + h[k + 1] + h[k - w] + h[k + w]) / 4, p = pull[k];
    h[k] += (p > 0.05 ? 1.2 : 1.6) * (mean + p * (aim[k] - mean) - h[k]);
  }
  // Meet the adjoining drive grades over the grass and approach lanes.
  // The two walks share the low end of the residence aisle. Project onto
  // its uphill axis so the 4.5% approach has no cross slope at the bays.
  for (let k = 0; k < h.length; k++) {
    const e = E0 + k % w, n = N0 + Math.floor(k / w);
    let distance = Infinity;
    for (const p of edges) if (within(p.box, e, n)) {
      distance = Math.min(distance, inRing(e, n, p.ring) ? 0 : onLine(e, n, p.edge).d);
    }
    if (distance >= apron + transition) continue;
    const uphill = (735.8 - e) * 0.88 + (-768.7 - n) * 0.48;
    const rise = 0.045 * Math.max(0, uphill);
    h[k] += (floor + rise - h[k]) * smooth(1 - (distance - apron) / transition);
  }
  return h;
}

/** The ditch below the timber bridge at the tracks. The survey caught the deck itself, which left a bank standing through it. */
function ditch(terrain: Terrain): GradeZone {
  const [a, b] = TIMBER_BRIDGE, len = Math.hypot(b[0] - a[0], b[1] - a[1]), u: Vec2 = [(b[0] - a[0]) / len, (b[1] - a[1]) / len], reach = 5.2;
  const at = (s: number, w: number): Vec2 => toSite(a[0] + u[0] * s - u[1] * w, a[1] + u[1] * s + u[0] * w), bed = terrain.heightAt(...a) - 0.6;
  return {
    ring: [at(0.4, -reach), at(len + 3, -reach), at(len + 3, reach), at(0.4, reach)],
    level: (x, z, ground) => {
      const [e, n] = site(x, z), s = (e - a[0]) * u[0] + (n - a[1]) * u[1], w = Math.abs((n - a[1]) * u[0] - (e - a[0]) * u[1]);
      return ground + (Math.min(ground, bed) - ground) * smooth(Math.min(s - 0.4, len + 0.6 - s) / 2.4) * smooth((reach - w) / 2.8);
    },
  };
}

/** The zone here comes ahead of those west of it, whose ground it continues. */
export function a12Grades(terrain: Terrain, world: WorldData, west: GradeZone[]): GradeZone[] {
  if (terrain.isFlat) return west;
  const rim = closed(RING), here = (line: Vec2[]) => line.some(([e, n]) => e > E0 && e < E1 + 40 && n < N1 + 10);
  // The creek and the lake keep their surveyed beds and banks
  const creeks = (world.waterways ?? []).filter(w => !w.tunnel && here(w.points)).map(w => ({ line: w.points, box: boxOf(w.points, 8) }));
  const lakes = (world.water ?? []).map(w => w.footprint).filter(here).map(ring => ({ line: closed(ring), ring, box: boxOf(ring, 5) }));
  const w = E1 - E0 + 1, d = N1 - N0 + 1, level = sampled(settled(terrain), w, d), share = new Float32Array(w * d);
  for (let j = 0; j < d; j++) for (let i = 0; i < w; i++) {
    const e = E0 + i, n = N0 + j;
    if (!inRing(e, n, RING)) continue;
    let wet = 9;
    for (const c of creeks) if (within(c.box, e, n)) wet = Math.min(wet, onLine(e, n, c.line).d - 4.4);
    for (const l of lakes) if (within(l.box, e, n)) wet = Math.min(wet, inRing(e, n, l.ring) ? 0 : onLine(e, n, l.line).d - 1.2);
    share[j * w + i] = smooth(Math.min(e > 510 && e < 930 && n < N1 - 12 ? 1 : onLine(e, n, rim).d / 9, wet / 3));
  }
  const part = sampled(share, w, d);
  return [ditch(terrain), {
    ring: RING.map(p => toSite(...p)),
    level: (x, z, survey) => {
      const [e, n] = site(x, z), joined = e < 510 ? west.find(q => inRing(x, z, q.ring)) : undefined, ground = joined?.level(x, z, survey) ?? survey;
      return ground + (level(e, n) - ground) * part(e, n);
    },
  }, ...west];
}
