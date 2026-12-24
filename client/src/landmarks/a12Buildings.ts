import type * as THREE from "three";
import type { Vec2 } from "@wc/shared";
import { ccw } from "../a11Plans";
import { HOMES_SOUTH, HOMES_WEST, type HomeRow, homeRing, PICNIC, PICNIC_POSTS, RESIDENCE_CENTRE, RESIDENCE_EAST, RESIDENCE_WEST, SERVERY_DECK, SERVERY_FRONT, SERVERY_POSTS, SERVERY_REAR, SAIL, SERVICE_CENTRE, SHADE_POSTS, SHADES, WASHROOM } from "../a12Plans";
import { DARK, GLASS, STEEL, type Wall, WHITE } from "./a04Walls";
import { addPrism, addRidgeRoof, addSoffit, color } from "./a05Shell";
import { spread } from "./a07Kit";
import type { A11Builder } from "./a11Buildings";
import { addFlatCap, addRingWalls, addRoofCoping, offsetRing } from "./eastShared";

// The residence on Bauer with its homes, and the small buildings of the park:
// the service centre, the servery, the picnic shelter and the splash pad's
// pump house. Each face is laid out in metres from its left end.

const BROWN = color(0x8a6853), RUST = color(0x93503f), LIME = color(0xd0cabd), PALE = color(0xd6cebd), SILL = color(0xdedbd3), SHINGLE = color(0x5b5450), FLAT = color(0x8f918f), TINT = color(0x5d7f95), CREAM = color(0xd9cfb4), TAN = color(0x94704f), GREEN = color(0x3f6b52), WINE = color(0x6d3436), PORCH = color(0x6b4a3b);
const near = (a: Vec2, b: Vec2) => Math.hypot(a[0] - b[0], a[1] - b[1]) < 0.3;

/** The ring moved inwards by the same distance on every side. */
function inset(ring: Vec2[], by: number): Vec2[] {
  const out = ring.map((p, i): Vec2 => { const q = ring[(i + 1) % ring.length], len = Math.hypot(q[0] - p[0], q[1] - p[1]); return [-(q[1] - p[1]) / len, (q[0] - p[0]) / len]; });
  return ring.map(([e, n], i): Vec2 => { const [a, b] = out[(i + ring.length - 1) % ring.length], [c, d] = out[i], s = by / (1 + a * c + b * d); return [e + s * (a + c), n + s * (b + d)]; });
}
/** Sloping roof planes from one ring up to another. */
function slopes(k: A11Builder, low: Vec2[], y0: number, high: Vec2[], y1: number, col: THREE.Color): void {
  low.forEach((p, i) => { const j = (i + 1) % low.length, q = low[j], r = high[j], s = high[i]; k.b.roof.quad([p[0], y0, -p[1]], [q[0], y0, -q[1]], [r[0], y1, -r[1]], [s[0], y1, -s[1]], col, 4, 1); });
}
function pediment(w: Wall, c: number, half: number, h: number, eave: number, clock: boolean): void {
  const { b } = w.m, y = eave, disc = (x: number, z: number, r: number, from: number, to: number, out: number, col: THREE.Color, into = b.trim) => {
    for (let i = 0; i < 12; i++) { const [p, q] = [i, i + 1].map(k => from + (to - from) * k / 12); into.tri(w.p(x, z, out), w.p(x + Math.cos(p) * r, z + Math.sin(p) * r, out), w.p(x + Math.cos(q) * r, z + Math.sin(q) * r, out), col); }
  };
  w.box(b.trim, c - half - 0.1, c + half + 0.1, y - 0.12, y + 0.12, 0.42, SILL);
  b.panel.tri(w.p(c - half, y, 0.2), w.p(c + half, y, 0.2), w.p(c, y + h, 0.2), PALE);
  if (clock) {
    w.box(b.trim, c - 0.95, c + 0.95, y + 0.3, y + 0.5, 0.34, SILL); w.box(b.trim, c - 0.55, c + 0.55, y + 0.5, y + 1.4, 0.3, SILL);
    disc(c, y + 1.5, 0.72, 0, Math.PI * 2, 0.32, SILL); disc(c, y + 1.5, 0.52, 0, Math.PI * 2, 0.34, color(0xb9ccc4));
    w.box(b.trim, c - 0.03, c + 0.03, y + 1.5, y + 1.9, 0.37, DARK); w.box(b.trim, c, c + 0.26, y + 1.47, y + 1.53, 0.37, DARK);
  } else {
    disc(c, y + 0.2, 1.05, 0, Math.PI, 0.24, SILL); disc(c, y + 0.24, 0.85, 0, Math.PI, 0.27, TINT, b.glass);
    for (const [x, t] of [[-0.03, 0.03], [-0.36, -0.31], [0.31, 0.36]]) w.box(b.trim, c + x, c + t, y + 0.2, y + 0.94, 0.3, SILL);
  }
  for (const s of [-1, 1]) {
    const foot = c + s * (half + 0.25), y0 = y - 0.12, top = y + h + 0.05, ridge = [w.p(c, top, 0.42), w.p(c, top, -4.4)] as const, edge = [w.p(foot, y0, 0.42), w.p(foot, y0, -4.4)] as const;
    if (s < 0) { b.roof.quad(edge[0], ridge[0], ridge[1], edge[1], SHINGLE); b.trim.quad(w.p(foot, y0 - 0.2, 0.43), w.p(c, top - 0.24, 0.43), ridge[0], edge[0], SILL); }
    else { b.roof.quad(ridge[0], edge[0], edge[1], ridge[1], SHINGLE); b.trim.quad(w.p(c, top - 0.24, 0.43), w.p(foot, y0 - 0.2, 0.43), edge[0], ridge[0], SILL); }
  }
}
/** One balcony on each floor, with open white bars and a dark glazed wall behind. */
function terraces(w: Wall, t0: number, t1: number, floors: number[], step: number): void {
  const { b } = w.m, l = t0 + 0.1, r = t1 - 0.1, deep = 1.3;
  for (const y of floors) {
    w.glaze(t0, t1, y, y + step - 0.16, { panes: Math.max(2, Math.round((t1 - t0) / 0.8)), frame: STEEL, glass: color(0x2c4a66), rim: 0 });
    w.box(b.trim, l, r, y - 0.15, y, deep, SILL);
    w.box(b.trim, l, r, y + 0.97, y + 1.04, deep, WHITE, deep - 0.07); w.box(b.trim, l, r, y + 0.08, y + 0.13, deep - 0.01, WHITE, deep - 0.06);
    const n = Math.round((r - l) / 0.3);
    for (let i = 0; i <= n; i++) { const t = l + 0.02 + (r - l - 0.04) * i / n; w.box(b.trim, t - 0.02, t + 0.02, y, y + 0.97, deep - 0.01, WHITE, deep - 0.05); }
    for (const t of [l, r - 0.07]) { w.box(b.trim, t, t + 0.07, y + 0.97, y + 1.04, deep, WHITE, 0); for (let i = 1; i < 4; i++) w.box(b.trim, t + 0.02, t + 0.05, y, y + 0.97, i * 0.32 + 0.03, WHITE, i * 0.32); }
  }
}
/** Glazed bay with splayed corners through several floors. */
function glassBay(w: Wall, t0: number, t1: number, y0: number, y1: number, levels: number): void {
  const { b } = w.m, step = (y1 - y0) / levels, out = 0.6;
  w.slope(b.panel, t0, t1, [[0, y0], [out, y0], [out, y1], [0, y1]], PALE, [1, 1]);
  for (let i = 0; i < levels; i++) {
    const y = y0 + step * i;
    w.glaze(t0 + out + 0.1, t1 - out - 0.1, y + 0.55, y + step - 0.25, { panes: Math.max(2, Math.round((t1 - t0 - 1.2) / 1)), frame: WHITE, glass: TINT, out });
    b.glass.quad(w.p(t0 + 0.12, y + 0.55, 0.18), w.p(t0 + 0.52, y + 0.55, 0.58), w.p(t0 + 0.52, y + step - 0.25, 0.58), w.p(t0 + 0.12, y + step - 0.25, 0.18), TINT);
    b.glass.quad(w.p(t1 - 0.52, y + 0.55, 0.58), w.p(t1 - 0.12, y + 0.55, 0.18), w.p(t1 - 0.12, y + step - 0.25, 0.18), w.p(t1 - 0.52, y + step - 0.25, 0.58), TINT);
  }
}
function portico(k: A11Builder, w: Wall, c: number, half: number, deep: number, top: number): void {
  const { b } = k;
  w.box(b.panel, c - half, c + half, top - 0.45, top, deep, LIME); w.box(b.trim, c - half - 0.12, c + half + 0.12, top, top + 0.12, deep + 0.12, SILL);
  for (const t of [c - half + 0.3, c + half - 0.3]) { w.box(b.panel, t - 0.2, t + 0.2, -0.6, top - 0.45, deep - 0.17, LIME, deep - 0.57); w.box(b.brick, t - 0.32, t + 0.32, -0.6, 0.95, deep - 0.05, color(0xa59d8f), deep - 0.69); }
  // Glazed from end to end on the ground floor
  for (const [t0, t1] of [[0.4, c - 1.25], [c + 1.25, 2 * c - 0.4]]) w.glaze(t0, t1, 0.55, top - 0.6, { panes: 4, frame: WHITE, glass: TINT });
  w.door(c - 1.05, c + 1.05, 0.02, 2.25, color(0x3c3a3b), { double: true, glass: 0.8, out: 0.06 });
}

/** What each wall of the brown wing carries from its left end: p a pair of windows, b a glazed bay, t balconies. Walls not listed have evenly spaced windows. */
const WINGS: [Vec2, string][] = [
  [[608.8, -699.7], "bt"], [[623.5, -715.3], "pptp"], [[652.2, -765.3], "p"], [[641.8, -775.2], "ptp"], [[604.8, -805.8], "pptbppptp"], [[599.9, -782.6], "pb"],
  [[624.2, -761.4], "pbtp"], [[616.1, -747.8], "tpp"], [[596.6, -713.7], "bpp"], [[553.6, -729.7], "pptbppptp"], [[604.5, -688.3], "pbptpbpptbpp"],
];
/** The brown brick wing, with gables over its ends and its main entrance. */
function residenceWest(k: A11Builder, floor: number): void {
  const { b } = k, ring = ccw(RESIDENCE_WEST), eave = 12.97, head = eave - 0.34, stone = color(0xa59d8f);
  for (const { a, wall: w, len } of k.faces(ring, floor)) {
    const joined = near(a, [648.3, -761.3]), main = near(a, [601.4, -732.9]), gate = main || near(a, [637.6, -731.3]), end = near(a, [591, -790]) || near(a, [546.2, -710]);
    const first = gate ? 3.32 : 2.95, step = (head - first) / 4, mid = len / 2, y0 = joined ? 3 : -1.6, floors = [0, 1, 2, 3].map(s => first + step * s);
    if (!joined) { w.rect(b.panel, 0, len, y0, first, LIME, 0, 4); w.rect(b.brick, 0, len, y0, gate ? 0.35 : 0.5, stone, 0.03); }
    w.rect(b.brick, 0, len, joined ? 3 : first, floors[3], BROWN, 0, 4); w.rect(b.panel, 0, len, floors[3], head, PALE, 0, 4);
    w.box(b.trim, 0, len, first - 0.2, first, 0.08, SILL); w.box(b.trim, 0, len, floors[3] - 0.09, floors[3] + 0.09, 0.07, SILL); w.box(b.trim, -0.1, len + 0.1, head, eave, 0.25, SILL);
    if (len < 1.5) continue;
    const window = (t0: number, t1: number, panes = 2) => { for (const y of floors) w.glaze(t0, t1, y + 0.55, y + 1.98, { panes, frame: WHITE, glass: TINT }); };
    const pair = (t0: number, t1: number) => { const c = (t0 + t1) / 2, u = Math.min(2.4, (t1 - t0) * 0.3), g = (t1 - t0) * 0.21; window(c - g - u / 2, c - g + u / 2); window(c + g - u / 2, c + g + u / 2); };
    // Glass from side to side with a pale band at each floor
    const bay = (t0: number, t1: number) => { w.rect(b.panel, t0, t1, first, head, PALE, 0.02); for (const y of floors) w.glaze(t0 + 0.08, t1 - 0.08, y + 0.35, y + step - 0.12, { panes: Math.max(2, Math.round((t1 - t0) / 1.1)), frame: WHITE, glass: TINT, out: 0.02 }); };
    if (gate) portico(k, w, mid, main ? 4.14 : 4.33, main ? 3.85 : 3.15, first - 0.2);
    else if (!joined && len > 2.1) for (const t of spread(0, len, Math.max(1, Math.round(len / 4.1)), Math.min(2, len - 0.8))) w.glaze(t, t + Math.min(2, len - 0.8), 0.75, 2.4, { panes: 2, frame: WHITE, glass: TINT });
    if (main || end) {
      const half = main ? 4.44 : 3.01, outer = main ? 1.94 : 2.37;
      for (const [t0, t1] of [[0.05, outer], [len - outer, len - 0.05]]) main ? bay(t0, t1) : glassBay(w, t0, t1, first, head, 4);
      terraces(w, outer, mid - half, floors, step); terraces(w, mid + half, len - outer, floors, step); pair(mid - half, mid + half);
      pediment(w, mid, main ? 4.64 : 3.64, main ? 3.7 : 2.52, eave, main);
      continue;
    }
    if (len < 4) { bay(0.05, len - 0.05); continue; }
    const kinds = WINGS.find(([p]) => near(p, a))?.[1] ?? "p".repeat(Math.max(1, Math.round(len / 4.8))), wide = len / kinds.length;
    [...kinds].forEach((kind, j) => { const t = wide * j; if (kind === "t") terraces(w, t, t + wide, floors, step); else if (kind === "b") bay(t, t + wide); else pair(t, t + wide); });
  }
  // A pitched rim around a sunken flat roof with two skylights. The bay at the south-west keeps a flat top.
  const skip = [[604.6, -774.5], [602.5, -774.3], [600.4, -776.1], [600.2, -778.3]] as Vec2[], rim = ring.filter(p => !skip.some(q => near(p, q))), top = inset(rim, 4), well = 12.72;
  addFlatCap(b.roof, ccw([[607.2, -772.2], ...skip, [597.9, -780.1]]), floor + eave, FLAT);
  slopes(k, inset(rim, -0.25), floor + eave, top, floor + 16.35, SHINGLE);
  top.forEach((p, i) => { const q = top[(i + 1) % top.length]; b.panel.quad([q[0], floor + well, -q[1]], [p[0], floor + well, -p[1]], [p[0], floor + 16.35, -p[1]], [q[0], floor + 16.35, -q[1]], PALE); });
  addFlatCap(b.roof, top, floor + well, FLAT);
  const sky = k.face([613.31, -732.38], [616.4, -737.66], floor).wall;
  for (const [t0, t1] of [[-0.2, 2.4], [3.6, 6.1]]) { sky.box(b.panel, t0, t1, well, 14, 5.4, SILL, -5.4); for (let i = 0; i < 5; i++) b.glass.quad(sky.p(t0 + 0.15, 14.03, 5.2 - 2.1 * i), sky.p(t1 - 0.15, 14.03, 5.2 - 2.1 * i), sky.p(t1 - 0.15, 14.03, 3.3 - 2.1 * i), sky.p(t0 + 0.15, 14.03, 3.3 - 2.1 * i), TINT); }
}

/** The red brick wing, five storeys under a flat roof with a hipped hall on top. */
function residenceEast(k: A11Builder, floor: number): void {
  const { b } = k, ring = ccw(RESIDENCE_EAST), ground = 2.98, first = 3.26, third = 11.61, top = 14.96, step = (third - first) / 3;
  for (const { a, b: c, wall: w, len } of k.faces(ring, floor)) {
    const joined = near(a, [671.5, -721.1]) && near(c, [680.1, -737.9]), bays = Math.max(1, Math.round(len / 3.3)), wide = len / bays;
    if (!joined) w.rect(b.panel, 0, len, -1.6, ground, PALE, 0);
    w.rect(b.brick, 0, len, joined ? 3 : ground, third, RUST, 0); w.rect(b.panel, 0, len, third, top, PALE, 0);
    if (!joined) w.box(b.trim, 0, len, ground, first, 0.1, SILL);
    w.box(b.trim, 0, len, third, third + 0.28, 0.1, SILL); w.box(b.trim, -0.08, len + 0.08, top - 0.34, top + 0.12, 0.22, SILL);
    if (len < 2.46) continue;
    for (let j = 0; j < bays; j++) {
      // One window in each bay. Some carry a narrow light beside it
      const t = wide * j, slim = j % 4 === 1 && wide > 3.3, lights: [number, number, number][] = slim ? [[t + wide * 0.22, t + wide * 0.54, 2], [t + wide * 0.72, t + wide * 0.89, 1]] : [[t + wide / 2 - 0.85, t + wide / 2 + 0.85, 2]];
      for (const [t0, t1, panes] of lights) {
        if (!joined) w.glaze(t0, t1, 0.75, 2.45, { panes, frame: WHITE, glass: TINT });
        for (const y of [0, 1, 2].map(s => first + step * s + 0.7)) { w.glaze(t0, t1, y, y + 1.5, { panes, frame: WHITE, glass: TINT }); w.rect(b.trim, t0 - 0.06, t1 + 0.06, y - 0.24, y - 0.08, SILL, 0.05); w.rect(b.trim, t0 - 0.14, t1 + 0.14, y + 1.58, y + 1.88, SILL, 0.05); }
        w.glaze(t0, t1, 12.35, 14, { panes, frame: WHITE, glass: TINT }); w.rect(b.trim, t0 - 0.1, t1 + 0.1, 14.08, 14.34, SILL, 0.04);
      }
    }
  }
  addFlatCap(b.roof, ring, floor + top, FLAT);
  const hall = ccw([[672.83, -721.35], [693.95, -709.83], [701.14, -722.56], [679.78, -734.8]]), peak = inset(hall, 3.63);
  slopes(k, hall, floor + top, peak, floor + 18.52, SHINGLE); addFlatCap(b.roof, peak, floor + 18.52, FLAT);
  const plant = k.face([669.57, -696.73], [672.23, -701.2], floor).wall; plant.box(b.panel, 0, 5.2, top, 17.72, 0, LIME, -4.7); plant.louver(0.8, 4.4, top + 0.5, top + 2.2);
}

/** The low centre between the wings, with a hipped hall and a copper cupola. */
function residenceCentre(k: A11Builder, floor: number): void {
  const { b } = k, ring = ccw(RESIDENCE_CENTRE), top = 3.45, copper = color(0x6f9a86), wings = [RESIDENCE_WEST, RESIDENCE_EAST];
  for (const { a, b: c, wall: w, len } of k.faces(ring, floor)) {
    if (wings.some(wing => wing.some(p => near(p, a)) && wing.some(p => near(p, c)))) continue;
    w.rect(b.panel, 0, len, -1.6, top, PALE, 0); w.box(b.trim, -0.05, len + 0.05, top - 0.36, top + 0.15, 0.14, SILL);
    const north = near(a, [668.7, -716.3]);
    if (near(a, [685.9, -753.5]) || near(a, [683.4, -769.9])) { w.door(len / 2 - 1, len / 2 + 1, 0.02, 2.35, DARK, { double: true, glass: 0.8 }); w.box(b.trim, len / 2 - 1.5, len / 2 + 1.5, 2.6, 2.75, 1.1, SILL); }
    else if (north) {
      const mid = 13.76;
      for (const [t0, t1] of [[0.6, mid - 1.8], [mid + 1.8, len - 0.6]]) w.glaze(t0, t1, 0.55, 2.7, { panes: Math.max(2, Math.round((t1 - t0) / 1.3)), frame: WHITE, glass: TINT });
      w.door(mid - 1.05, mid + 1.05, 0.02, 2.35, DARK, { double: true, glass: 0.85 });
      // Arched awning over the walk to the drive
      const reach = 5.64, arch = (t: number) => 3.15 + 1.1 * (1 - (2 * t - 1) ** 2), n = 10, slate = color(0x3d3f43);
      for (let i = 0; i < n; i++) {
        const [t, s] = [i / n, (i + 1) / n], x = mid - 2.05 + 4.1 * t, z = mid - 2.05 + 4.1 * s;
        b.trim.quad(w.p(x, arch(t), reach), w.p(z, arch(s), reach), w.p(z, arch(s), 0), w.p(x, arch(t), 0), slate); b.trim.quad(w.p(x, arch(t) - 0.04, 0), w.p(z, arch(s) - 0.04, 0), w.p(z, arch(s) - 0.04, reach), w.p(x, arch(t) - 0.04, reach), slate);
        b.trim.quad(w.p(x, 3.1, reach + 0.01), w.p(z, 3.1, reach + 0.01), w.p(z, arch(s), reach + 0.01), w.p(x, arch(t), reach + 0.01), SILL);
      }
      for (const t of [mid - 2, mid + 2]) for (const o of [0.5, reach - 0.2]) w.box(b.trim, t - 0.06, t + 0.06, -0.5, 3.2, o + 0.06, slate, o - 0.06);
    } else if (len >= 3) { const n = Math.max(1, Math.round(len / 3.7)), wide = len / n; for (let i = 0; i < n; i += 2) w.glaze(wide * i + 0.35, wide * (i + 1) - 0.35, 0.6, 2.7, { panes: 3, frame: WHITE, glass: TINT }); }
  }
  addFlatCap(b.roof, ring, floor + top, FLAT); addRoofCoping(b.trim, ring, floor + top, 0.15, 0.2, SILL);
  const hall = ccw([[655.53, -759.3], [669.37, -751.36], [677.37, -765.45], [663.57, -773.34]]), peak = inset(hall, 3.52);
  slopes(k, hall, floor + top, peak, floor + 5.95, SHINGLE); addFlatCap(b.roof, peak, floor + 5.95, FLAT);
  const [ce, cn] = [665.26, -734.95], oct = (rx: number, ry = rx): Vec2[] => { const t = Math.SQRT2 - 1; return ccw(([[-1, -t], [-t, -1], [t, -1], [1, -t], [1, t], [t, 1], [-t, 1], [-1, t]] as Vec2[]).map(([x, y]) => [ce + rx * x * 0.893 + ry * y * 0.45, cn + rx * x * 0.45 - ry * y * 0.893])); };
  const base = oct(7.4, 5.6), lantern = oct(1.8);
  addRingWalls(b.panel, base, floor + top, floor + 6.17, PALE); addRingWalls(b.trim, offsetRing(base, 0.15), floor + 6.1, floor + 6.38, SILL); slopes(k, offsetRing(base, 0.15), floor + 6.38, lantern, floor + 8.93, copper);
  for (const { wall: w, len } of k.faces(base, floor)) w.glaze(len * 0.2, len * 0.8, 4.1, 5.7, { panes: 3, frame: WHITE, glass: TINT });
  addRingWalls(b.panel, lantern, floor + 8.93, floor + 11.36, SILL); for (const { wall: w, len } of k.faces(lantern, floor)) w.glaze(0.25, len - 0.25, 9.35, 11, { frame: WHITE, glass: TINT });
  slopes(k, oct(2.05), floor + 11.36, oct(0.5), floor + 12.8, copper); addPrism(b.trim, ce, cn, floor + 12.75, floor + 14, 0.09, 0.03, 6, STEEL);
}

/** Homes under one brown roof, with a gable over each pair of windows. */
function homes(k: A11Builder, row: HomeRow, count: number, seed: number): void {
  const { b } = k, { a, b: c, depth } = row, ring = homeRing(row), floor = k.floor(ring), eave = 2.75, ridge = 5.4, tile = color(0x7a5a45), brick = color(0xa98e73);
  // The front is on the right of the line as given, so the wall runs along it
  const { wall: w, len, out } = k.face(a, c, floor), wide = len / count, rear = k.face([c[0] - out[0] * depth, c[1] - out[1] * depth], [a[0] - out[0] * depth, a[1] - out[1] * depth], floor).wall;
  addRingWalls(b.brick, ring, floor - 1.5, floor + eave, brick, 4, 3);
  addRidgeRoof(b, ring, floor + eave, floor + ridge, tile, { gable: true, over: 0.5, end: 0.25, ridge: [c[0] - a[0], c[1] - a[1]], fascia: WHITE, wall: b.siding, wallCol: CREAM });
  for (let i = 0; i < count; i++) {
    const t = i * wide, flip = (i + seed) % 2 === 1, x = (from: number, to: number): [number, number] => flip ? [t + wide - to, t + wide - from] : [t + from, t + to];
    w.shutter(...x(0.6, 3.1), 0.02, 2.1, color(0xe2ddd0), 4);
    const [d0, d1] = x(3.7, 4.65); w.door(d0, d1, 0.02, 2.1, color(0x5a3f33), { frame: WHITE, glass: 0.3 });
    if (wide > 7) w.glaze(...x(5.2, wide - 0.7), 0.65, 2.15, { panes: 3, frame: WHITE });
    // Cross gable over the garage and the door
    const [g0, g1] = x(0.3, 5), mid = (g0 + g1) / 2, h = 2.05;
    b.siding.tri(w.p(g0, eave - 0.05, 0.42), w.p(g1, eave - 0.05, 0.42), w.p(mid, eave + h, 0.42), CREAM); w.box(b.trim, g0 - 0.2, g1 + 0.2, eave - 0.25, eave, 0.44, WHITE);
    b.roof.quad(w.p(g0 - 0.25, eave - 0.15, 0.62), w.p(mid, eave + h + 0.08, 0.62), w.p(mid, eave + h + 0.08, -depth * 0.42), w.p(g0 - 0.25, eave - 0.15, -0.2), tile); b.roof.quad(w.p(mid, eave + h + 0.08, 0.62), w.p(g1 + 0.25, eave - 0.15, 0.62), w.p(g1 + 0.25, eave - 0.15, -0.2), w.p(mid, eave + h + 0.08, -depth * 0.42), tile);
    w.glaze(mid - 0.45, mid + 0.45, eave + 0.45, eave + 1.15, { panes: 2, frame: WHITE, out: 0.42 });
    rear.glaze(len - t - wide + 0.8, len - t - wide + 3, 0.05, 2.1, { panes: 2, frame: WHITE }); rear.glaze(len - t - 2.6, len - t - 0.9, 0.8, 2.1, { panes: 2, frame: WHITE });
  }
}

/** Hilltop service yard. Distances run from the left jamb end of each facade. */
function serviceCentre(k: A11Builder): void {
  const { b } = k, ring = ccw(SERVICE_CENTRE), floor = k.floor(ring);
  const [, south, east, north] = k.faces(ring, floor).map(f => f.wall);
  addRingWalls(b.brick, ring, floor - 1.6, floor + 5.05, CREAM, 4, 3);
  // The west end is blank. All seven vehicle doors open onto the south apron.
  // Convert surveyed metres to wall units so the narrow piers stay centred.
  const a = south.at(0), b1 = south.at(1), unit = Math.hypot(b1[0] - a[0], b1[1] - a[1]);
  for (const start of [2.78, 7.02, 11.28, 15.48, 19.67, 23.85, 28.07]) {
    const l = start / unit, r = (start + 3.92) / unit;
    south.shutter(l, r, Math.min(0, south.base(l), south.base(r)), 4, TAN, 8);
  }
  south.door(32.87, 34.05, Math.min(0, south.base(33.46)), 2.33, TAN);
  east.door(2.3, 3.47, Math.min(0, east.base(2.89)), 2.33, TAN);
  east.repeat([4.53, 6.72], 1.57, 1.37, 2.99, { panes: 2, frame: PORCH });
  north.repeat([1.38, 3.89, 7.95, 13.83, 20.04, 22.87, 27.76, 32.75], 1.74, 1.65, 3.16, { panes: 2, frame: PORCH });

  // Broad hips, a smaller cross ridge on the north slope and a row of vent caps.
  addRidgeRoof(b, ring, floor + 5.43, floor + 7.68, GREEN, { over: 0.92, fascia: PORCH });
  const peak = north.p(25.15, 6.75, -1.8), back = north.p(25.15, 6.75, -3.3);
  const left = north.p(22, 5.04, 0.96), right = north.p(28.3, 5.04, 0.96);
  b.roof.tri(left, right, peak, GREEN);
  b.roof.tri(left, peak, back, GREEN);
  b.roof.tri(peak, right, back, GREEN);
  for (let i = 0; i < 10; i++) {
    const [e, n] = south.at(8.4 + i * 2.32, -3.72);
    addPrism(b.trim, e, n, floor + 6.65, floor + 7.53, 0.14, 0.14, 8, STEEL);
    addPrism(b.trim, e, n, floor + 7.53, floor + 7.7, 0.22, 0.22, 8, STEEL);
  }
}

function servery(k: A11Builder): void {
  const { b } = k, floor = k.floor(ccw(SERVERY_DECK));
  const [end, east, , west] = k.faces(SERVERY_REAR, floor).map(f => f.wall);
  const [, , front, side] = k.faces(SERVERY_FRONT, floor).map(f => f.wall);
  for (const ring of [SERVERY_REAR, SERVERY_FRONT]) addRingWalls(b.brick, ring, floor - 1.5, floor + 3.26, CREAM);
  const counter = (w: Wall, starts: number[]) => {
    for (const t of starts) w.shutter(t, t + 1.74, 0.88, 2.91, SILL, 6);
    w.box(b.trim, starts[0] - 0.15, starts[2] + 1.89, 0.79, 0.88, 0.36, PORCH);
  };
  counter(end, [0.44, 2.68, 4.9]);
  counter(east, [0.61, 2.97, 5.28]);
  counter(west, [4.92, 7.28, 9.62]);
  east.door(7.82, 8.99, 0, 2.32, PORCH);
  front.glaze(2.12, 3.73, 2.21, 2.79, { panes: 2, frame: PORCH });
  front.door(4.6, 5.78, 0, 2.32, PORCH);
  side.door(2.14, 3.47, 0, 2.34, PORCH);

  // A continuous stepped canopy follows the two offset blocks. The higher
  // square lantern is over the serving counters at the south end.
  const plan = (points: Vec2[]) => points.map(([u, v]) => end.at(u, -v));
  const rim = plan([[-2.2, -2.5], [9.9, -2.5], [9.9, 9.9], [6.9, 9.9], [6.9, 19], [-5.5, 19], [-5.5, 6.5], [-2.2, 6.5]]);
  const crown = inset(rim, 2.7);
  addSoffit(b.panel, rim, floor + 3.16, color(0xb59d81));
  addRingWalls(b.trim, rim, floor + 3.16, floor + 3.36, PORCH);
  slopes(k, rim, floor + 3.36, crown, floor + 4.45, GREEN);
  addFlatCap(b.roof, crown, floor + 4.45, FLAT);
  const lantern = plan([[0.6, 0.3], [7.1, 0.3], [7.1, 7.1], [0.6, 7.1]]);
  addRingWalls(b.trim, lantern, floor + 4.44, floor + 4.94, PORCH);
  addRidgeRoof(b, lantern, floor + 4.94, floor + 5.94, GREEN, { over: 0.12, fascia: PORCH });
  for (const [e, n] of SERVERY_POSTS) addPrism(b.trim, e, n, floor - 0.65, floor + 3.3, 0.13, 0.13, 8, PORCH);
}

/** A hipped roof on timber posts with curved brackets, over picnic tables. */
function shelter(k: A11Builder): void {
  const { b } = k, ring = ccw(PICNIC), floor = k.floor(ring), eave = 3.82;
  addRidgeRoof(b, ring, floor + 4.08, floor + 5.2, GREEN, { over: 1, fascia: PORCH });
  for (const [i, { wall: w, len }] of k.faces(ring, floor).entries()) {
    w.box(b.trim, 0, len, eave - 0.32, eave, 0.11, PORCH, -0.11);
    const posts = PICNIC_POSTS[i];
    for (let j = 0; j <= posts.length; j++) {
      const t = len * j / posts.length;
      if (j < posts.length) w.box(b.trim, t - 0.11, t + 0.11, -0.5, eave - 0.3, 0.11, PORCH, -0.11);
      for (const s of [-1, 1]) if (t + s > 0 && t + s < len) for (let q = 0; q < 4; q++) { const a = q / 4 * Math.PI / 2, c = (q + 1) / 4 * Math.PI / 2, p = (o: number, r: number): [number, number] => [t + s * (0.95 - Math.cos(o) * r), eave - 1.3 + Math.sin(o) * r]; const [x0, y0] = p(a, 0.95), [x1, y1] = p(c, 0.95); w.box(b.trim, Math.min(x0, x1), Math.max(x0, x1) + 0.02, Math.min(y0, y1), Math.max(y0, y1) + 0.08, -0.04, CREAM, -0.14); }
    }
  }
}

function splash(k: A11Builder): void {
  const { b } = k, ring = ccw(WASHROOM), floor = k.floor(ring), eave = 2.9, CREAM = color(0xdcc78e);
  addRingWalls(b.panel, ring, floor - 1.4, floor + eave, CREAM); addRidgeRoof(b, ring, floor + eave, floor + 4.2, color(0x5a6a70), { gable: true, over: 0.5, end: 0.45, fascia: WHITE, wall: b.panel, wallCol: CREAM });
  const [south, east, north, west] = k.faces(ring, floor).map(f => f.wall);
  for (const t of [0.85, 3.42]) east.door(t, t + 1.11, 0, 2.32, RUST);
  west.door(3.55, 4.68, 0, 2.32, RUST);
  south.louver(2.25, 3.7, 2.17, 2.67);
  north.louver(2.05, 3.5, 2.17, 2.67);
  // Two shelters on six posts each, their roofs tilted towards the paths
  SHADES.forEach((shade, i) => {
    const y = k.floor(ccw(shade)), up = [3.25, 3.75, 3.75, 3.25], at = (j: number, rise: number): [number, number, number] => [shade[j][0], y + up[j] + rise, -shade[j][1]], roof = color(0xc3cbd0);
    const [p, q, r, s] = [0, 1, 2, 3].map(j => at(j, 0.16)), [t, u, v, w] = [0, 1, 2, 3].map(j => at(j, 0));
    b.panel.quad(p, q, r, s, roof); b.panel.quad(w, v, u, t, color(0x8fa3b1));
    for (const [c, d, e, f] of [[t, u, q, p], [u, v, r, q], [v, w, s, r], [w, t, p, s]]) b.panel.quad(c, d, e, f, roof);
    SHADE_POSTS[i].forEach(([e, n], j) => addPrism(b.trim, e, n, y - 0.5, y + (j < 3 ? 3.36 : 3.68), 0.09, 0.09, 8, STEEL));
  });
  // One dark sail over the spray, pulled up at two corners and down at the others
  const base = k.floor(ccw(SAIL.map(([p]) => p))), sail = color(0x343b45), knot = SAIL.map(([[e, n], h]): [number, number, number] => [e, base + h, -n]), mid = [0, 1, 2].map(c => knot.reduce((sum, p) => sum + p[c], 0) / 4) as [number, number, number];
  knot.forEach((p, i) => { const q = knot[(i + 1) % 4]; b.trim.tri(p, q, mid, sail); b.trim.tri(q, p, mid, sail); addPrism(b.trim, p[0], -p[2], base - 0.5, p[1] + 0.2, 0.1, 0.08, 8, sail); });
}

export function buildParkBuildings(k: A11Builder): void {
  const floor = k.floor(ccw([...RESIDENCE_CENTRE]));
  residenceWest(k, floor); residenceEast(k, floor); residenceCentre(k, floor);
  homes(k, HOMES_WEST, 6, 0); homes(k, HOMES_SOUTH[0], 4, 1); homes(k, HOMES_SOUTH[1], 4, 0);
  serviceCentre(k); servery(k); shelter(k); splash(k);
}
