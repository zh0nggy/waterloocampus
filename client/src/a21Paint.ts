import C from "clipper-lib";
import { ShapeUtils, Vector2 } from "three";
import type { Vec2 } from "@wc/shared";
import { site } from "./a05Site";
import type { Box } from "./a21Plans";
import { HOME, PITCH, PITCHES, TRY } from "./a21Site";

// Lines, letters and crest of Warrior Field, and the lines of the grass pitches west of it (A21). Traced from the satellite
// picture (2026) in plot metres. On the turf each colour is cut out of the ones below it, so no two of them share a place.

type Quad = [Vec2, Vec2, Vec2, Vec2];
type Shape = Vec2[][];
export type Paint = { quads: Quad[]; color: number; lift?: number };
const WHITE = 0xe9e8e2, GOLD = 0xd98f3c, NAVY = 0x27436b, INK = 0x1b2636, BLACK = 0x14171c, LIGHT = 0x4a8a50, PEACH = 0xdfa468, FAINT = 0x2d5f45, SOCCER = 0xc9a24e;

// ---- Shapes ----
const SCALE = 10000, thick = (rings: Shape): C.Paths => rings.map(r => r.map(([x, z]) => ({ X: Math.round(x * SCALE), Y: Math.round(z * SCALE) }))), thin = (paths: C.Paths): Shape => paths.map(r => r.map(({ X, Y }): Vec2 => [X / SCALE, Y / SCALE]));
/** An outline with its holes, turned so that they stay open when shapes are joined. */
const holed = (rings: Shape): Shape => { const c = new C.Clipper(), out: C.Paths = []; c.AddPaths(thick(rings), C.PolyType.ptSubject, true); c.Execute(C.ClipType.ctUnion, out, C.PolyFillType.pftEvenOdd, C.PolyFillType.pftEvenOdd); return thin(out); };
const joined = (...shapes: Shape[]): Shape => { const c = new C.Clipper(), out: C.Paths = []; for (const s of shapes) c.AddPaths(thick(holed(s)), C.PolyType.ptSubject, true); c.Execute(C.ClipType.ctUnion, out, C.PolyFillType.pftNonZero, C.PolyFillType.pftNonZero); return thin(out); };
/** The shape with a margin all round it. Its corners stay sharp. */
const grown = (shape: Shape, by: number): Shape => { const o = new C.ClipperOffset(2.2, 0.01 * SCALE), out: C.Paths = []; o.AddPaths(thick(shape), C.JoinType.jtMiter, C.EndType.etClosedPolygon); o.Execute(out, by * SCALE); return thin(out); };
/** Bands along lines. Their corners are filled and their ends cut off square. */
const band = (half: number, ...lines: Vec2[][]): Shape => { const o = new C.ClipperOffset(2.2, 0.01 * SCALE), out: C.Paths = []; for (const l of lines) { const shut = l.length > 2 && Math.hypot(l[0][0] - l[l.length - 1][0], l[0][1] - l[l.length - 1][1]) < 1e-6; o.AddPath(thick([shut ? l.slice(1) : l])[0], C.JoinType.jtMiter, shut ? C.EndType.etClosedLine : C.EndType.etOpenButt); } o.Execute(out, half * SCALE); return thin(out); };
const box = ([a, b, c, d]: Box): Shape => [[[a, b], [c, b], [c, d], [a, d]]];
const oval = (x: number, z: number, rx: number, rz: number, count = 40): Vec2[] => Array.from({ length: count }, (_, i): Vec2 => [x + rx * Math.cos(i / count * Math.PI * 2), z + rz * Math.sin(i / count * Math.PI * 2)]);
const arc = (x: number, z: number, r: number, from: number, to: number, count: number): Vec2[] => Array.from({ length: count + 1 }, (_, i): Vec2 => { const t = (from + (to - from) * i / count) * Math.PI / 180; return [x + r * Math.cos(t), z + r * Math.sin(t)]; });
/** Curves through the points. Where the outline turns by more than `sharp` degrees it keeps its corner. */
function soft(points: Vec2[], open = false, sharp = 38): Vec2[] {
  const n = points.length, get = (i: number) => open ? points[Math.max(0, Math.min(n - 1, i))] : points[(i + n) % n];
  const way = (i: number): Vec2 => { const [a, b, c] = [get(i - 1), get(i), get(i + 1)], t = Math.atan2(c[1] - b[1], c[0] - b[0]) - Math.atan2(b[1] - a[1], b[0] - a[0]); return open && (!i || i === n - 1) || Math.abs(Math.atan2(Math.sin(t), Math.cos(t))) > sharp * Math.PI / 180 ? [0, 0] : [(c[0] - a[0]) / 2, (c[1] - a[1]) / 2]; };
  return Array.from({ length: open ? n - 1 : n }, (_, i) => i).flatMap(i => { const a = get(i), b = get(i + 1), u = way(i), v = way(open && i + 1 === n ? i : (i + 1) % n), k = u[0] || u[1] || v[0] || v[1] ? 4 : 1; return Array.from({ length: k }, (_, j): Vec2 => { const t = j / k, s = t * t, c = s * t, [p, q, r, w] = [2 * c - 3 * s + 1, c - 2 * s + t, 3 * s - 2 * c, c - s]; return [p * a[0] + q * u[0] + r * b[0] + w * v[0], p * a[1] + q * u[1] + r * b[1] + w * v[1]]; }); }).concat(open ? [points[n - 1]] : []);
}
/** Colours from the top one down, each without what lies above it. */
function stacked(layers: [color: number, shape: Shape][]): Paint[] {
  const out = new Map<number, Quad[]>(); let above: C.Paths = [];
  for (const [color, shape] of layers) {
    const own = thick(shape), cut = new C.Clipper(), tree = new C.PolyTree(), all = new C.Clipper(), next: C.Paths = [];
    cut.AddPaths(own, C.PolyType.ptSubject, true); cut.AddPaths(above, C.PolyType.ptClip, true); cut.Execute(C.ClipType.ctDifference, tree, C.PolyFillType.pftNonZero, C.PolyFillType.pftNonZero);
    all.AddPaths(own, C.PolyType.ptSubject, true); all.AddPaths(above, C.PolyType.ptSubject, true); all.Execute(C.ClipType.ctUnion, next, C.PolyFillType.pftNonZero, C.PolyFillType.pftNonZero); above = next;
    const quads = out.get(color) ?? []; out.set(color, quads);
    for (const { outer, holes } of C.JS.PolyTreeToExPolygons(tree) as { outer: C.Path; holes: C.Paths }[]) {
      const rings = [outer, ...holes].map(r => C.Clipper.CleanPolygon(r, 40)).filter(r => r.length > 2).map(r => thin([r])[0]); if (!rings.length || Math.abs(C.Clipper.Area(outer)) < 1e-3 * SCALE * SCALE) continue;
      const points = rings.flat().map(p => site(...p)), [first, ...rest] = rings.map(r => r.map(p => new Vector2(...p)));
      for (const [a, b, c] of ShapeUtils.triangulateShape(first, rest).map(t => t.map(i => points[i]))) { const wide = Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])); if (wide > 1e-5) quads.push([a, b, [(b[0] + c[0]) / 2, (b[1] + c[1]) / 2], c]); }
    }
  }
  return [...out].filter(([, quads]) => quads.length).map(([color, quads]) => ({ quads, color, lift: 0.02 }));
}

// ---- Letters ----
const evenOval = (wide: number, x: number, y: number): Shape => [oval(wide / 2, 0.5, wide / 2, 0.505), oval(wide / 2, 0.5, x, y).reverse()];
/** Bold letters of the end zones as outlines, with height 1. Holes run the other way round. */
const LETTERS: Record<string, { wide: number; rings: Shape }> = {
  W: { wide: 1.45, rings: [[[0, 1], [0.27, 1], [0.425, 0.5], [0.635, 1], [0.825, 1], [1.03, 0.5], [1.18, 1], [1.45, 1], [1.13, 0], [0.905, 0], [0.725, 0.52], [0.545, 0], [0.315, 0]]] },
  A: { wide: 1.03, rings: [[[0, 0], [0.24, 0], [0.34, 0.23], [0.69, 0.23], [0.79, 0], [1.03, 0], [0.635, 1], [0.395, 1]], [[0.425, 0.46], [0.605, 0.46], [0.515, 0.7]]] },
  T: { wide: 0.82, rings: [[[0.275, 0], [0.545, 0], [0.545, 0.76], [0.82, 0.76], [0.82, 1], [0, 1], [0, 0.76], [0.275, 0.76]]] },
  E: { wide: 0.76, rings: [[[0, 0], [0.76, 0], [0.76, 0.235], [0.27, 0.235], [0.27, 0.39], [0.695, 0.39], [0.695, 0.615], [0.27, 0.615], [0.27, 0.765], [0.755, 0.765], [0.755, 1], [0, 1]]] },
  R: { wide: 0.89, rings: [[[0, 0], [0.27, 0], [0.27, 0.33], [0.365, 0.33], [0.575, 0], [0.89, 0], [0.64, 0.385], ...arc(0.51, 0.67, 0.33, -52, 90, 12), [0, 1]], [[0.27, 0.56], [0.27, 0.77], [0.48, 0.77], [0.55, 0.735], [0.575, 0.665], [0.55, 0.595], [0.48, 0.56]]] },
  L: { wide: 0.72, rings: [[[0, 0], [0.72, 0], [0.72, 0.24], [0.27, 0.24], [0.27, 1], [0, 1]]] }, I: { wide: 0.27, rings: [[[0, 0], [0.27, 0], [0.27, 1], [0, 1]]] }, O: { wide: 0.98, rings: evenOval(0.98, 0.225, 0.235) },
  S: { wide: 0.78, rings: band(0.127, soft([[0.685, 0.775], [0.56, 0.85], [0.42, 0.88], [0.26, 0.85], [0.165, 0.745], [0.2, 0.635], [0.37, 0.545], [0.55, 0.465], [0.64, 0.35], [0.61, 0.21], [0.48, 0.13], [0.34, 0.125], [0.2, 0.165], [0.07, 0.25]], true, 90)) },
};
/** Space between two letters. Letters with sloping sides move together. */
const GAP: Record<string, number> = { WA: -0.22, AT: -0.17, TE: 0.035, ER: 0.045, RL: 0.06, LO: 0.02, OO: 0.09, AR: 0.055, RR: 0.07, RI: 0.07, IO: 0.08, OR: 0.07, RS: 0.04 };
type Set = (u: number, v: number) => Vec2;
/** A word along a line, by the middle of its foot. `put` turns metres along the word and up the letters into a place. */
const word = (text: string, size: number, put: Set, apart = 0): Shape => {
  const chars = [...text], starts = chars.reduce<number[]>((list, c, i) => [...list, i ? list[i - 1] + LETTERS[chars[i - 1]].wide + (GAP[chars[i - 1] + c] ?? 0.06) + apart : 0], []), long = starts[starts.length - 1] + LETTERS[chars[chars.length - 1]].wide;
  return joined(...chars.map((c, i) => LETTERS[c].rings.map(r => r.map(([u, v]) => put((starts[i] + u - long / 2) * size, v * size)))));
};
/** Yard numbers as strokes, with height 1. */
const DIGITS: Record<string, Vec2[][]> = {
  0: [[...oval(0.32, 0.5, 0.215, 0.39, 24), [0.535, 0.5]]], 1: [[[0.38, 0], [0.38, 1]], [[0.38, 0.86], [0.1, 0.7]]], 2: [soft([[0.09, 0.67], [0.14, 0.82], [0.31, 0.89], [0.48, 0.82], [0.52, 0.67], [0.42, 0.48], [0.13, 0.13]], true, 90), [[0.04, 0.1], [0.62, 0.1]]],
  3: [soft([[0.08, 0.74], [0.19, 0.87], [0.35, 0.89], [0.49, 0.78], [0.46, 0.62], [0.26, 0.53]], true, 90), soft([[0.26, 0.55], [0.48, 0.47], [0.53, 0.28], [0.41, 0.14], [0.24, 0.11], [0.07, 0.22]], true, 90)], 4: [[[0.44, 0], [0.44, 1]], [[0.44, 0.95], [0.1, 0.32]], [[0.02, 0.3], [0.64, 0.3]]],
  5: [[[0.58, 0.9], [0.15, 0.9]], [[0.18, 0.98], [0.12, 0.46]], soft([[0.12, 0.49], [0.3, 0.6], [0.48, 0.53], [0.54, 0.34], [0.44, 0.16], [0.26, 0.1], [0.07, 0.2]], true, 90)],
};

// ---- Crest ----
/** Places on the crest, measured on a picture with 44 points to the metre. The crest reads from the grandstand in the north. */
const crestAt = ([u, v]: Vec2): Vec2 => [PITCH.x + (u - 372) / 44, PITCH.z - 0.85 + (v - 374) / 44], PEN = 1 / 44;
const crestRing = (points: Vec2[]): Shape => [soft(points).map(crestAt)];
const FLAME = crestRing([[240, 85], [300, 109], [340, 129], [370, 145], [392, 151], [415, 148], [440, 141], [460, 133], [451, 152], [446, 165], [447, 180], [452, 198], [460, 215], [466, 235], [467, 257], [462, 282], [452, 306], [440, 326], [420, 352], [392, 372], [360, 378], [330, 366], [303, 351], [283, 332], [270, 308], [263, 282], [265, 260], [298, 258], [306, 250], [302, 240], [290, 234], [266, 230], [258, 219], [252, 180]]);
const TAIL = crestRing([[555, 92], [537, 90], [522, 97], [505, 118], [492, 140], [482, 165], [478, 190], [481, 215], [487, 240], [488, 262], [483, 288], [470, 317], [450, 344], [420, 367], [390, 380], [358, 384], [328, 379], [298, 367], [253, 341], [218, 381], [260, 405], [300, 425], [330, 437], [360, 443], [390, 442], [420, 434], [455, 419], [485, 395], [505, 365], [518, 330], [524, 295], [523, 265], [515, 230], [507, 205], [505, 180], [512, 150], [525, 125], [542, 105]]);
const BETWEEN: Shape = [([[470, 228], [482, 226], [487, 240], [488, 262], [483, 288], [470, 317], [450, 344], [420, 367], [390, 380], [358, 384], [328, 379], [303, 369], [303, 352], [330, 366], [360, 378], [392, 372], [420, 352], [440, 326], [452, 306], [462, 282], [467, 257], [466, 235]] as Vec2[]).map(crestAt)];
const SHIELD = crestRing([[365, 83], [470, 184], [525, 272], [572, 352], [565, 376], [555, 425], [520, 437], [480, 449], [440, 457], [400, 461], [360, 463], [320, 461], [285, 455], [250, 447], [220, 438], [192, 427], [189, 370], [170, 350], [255, 205], [326, 122]]), BELOW = crestRing([[192, 427], [220, 438], [250, 447], [285, 455], [320, 461], [360, 463], [400, 461], [440, 457], [480, 449], [520, 437], [555, 425], [556, 440], [520, 453], [480, 465], [440, 473], [400, 477], [360, 478], [320, 476], [285, 470], [250, 462], [220, 453], [192, 443]]);
const HORN = crestRing([[368, 166], [400, 168], [430, 161], [428, 180], [432, 200], [440, 220], [446, 245], [446, 270], [440, 290], [430, 315], [437, 285], [438, 262], [432, 235], [420, 213], [405, 198], [386, 184]]), CHEEK = crestRing([[284, 292], [310, 290], [313, 310], [323, 326], [341, 341], [340, 346], [324, 341], [305, 330], [292, 312]]);
const SHADE: Shape[] = [crestRing([[375, 150], [392, 157], [415, 155], [450, 142], [440, 165], [438, 185], [445, 205], [455, 225], [460, 250], [457, 275], [447, 302], [436, 322], [430, 315], [440, 290], [446, 270], [446, 245], [440, 220], [432, 200], [428, 180], [430, 161], [400, 168], [380, 164]]), crestRing([[268, 264], [292, 263], [287, 278], [284, 292], [292, 312], [305, 330], [324, 341], [342, 347], [360, 356], [355, 372], [330, 362], [303, 347], [284, 327], [272, 304], [266, 282]])];
const RIBBON = crestRing([[107, 497], [150, 519], [200, 544], [260, 569], [310, 583], [365, 588], [420, 585], [480, 573], [540, 553], [600, 522], [640, 497], [649, 512], [600, 541], [540, 568], [480, 590], [420, 601], [365, 605], [310, 601], [250, 588], [190, 565], [140, 542], [98, 519]]);
/** White ground behind the small letters. */
const BEHIND = crestRing([[192, 440], [250, 458], [320, 472], [400, 474], [480, 462], [556, 438], [540, 556], [480, 575], [420, 587], [365, 590], [310, 585], [260, 571], [200, 546]]);
/** Slab letters on a square of 1 by 1, and the four corners of each on the crest: foot left and right, then head left and right. */
const SLAB: Record<string, Shape> = {
  I: [[[0, 0], [1, 0], [1, 0.2], [0.78, 0.2], [0.78, 0.8], [1, 0.8], [1, 1], [0, 1], [0, 0.8], [0.22, 0.8], [0.22, 0.2], [0, 0.2]]], O: [oval(0.5, 0.5, 0.5, 0.5, 28), oval(0.5, 0.5, 0.19, 0.27, 20)],
  R: [[[0, 0], [0.48, 0], [0.48, 0.18], [0.4, 0.18], [0.4, 0.4], [0.5, 0.4], [0.61, 0.18], [0.56, 0.18], [0.56, 0], [1, 0], [1, 0.18], [0.94, 0.18], [0.8, 0.46], [0.92, 0.57], [0.95, 0.74], [0.87, 0.93], [0.7, 1], [0, 1], [0, 0.82], [0.1, 0.82], [0.1, 0.18], [0, 0.18]], [[0.4, 0.59], [0.4, 0.8], [0.58, 0.8], [0.64, 0.7], [0.58, 0.59]]],
  A: [[[0, 0], [0.42, 0], [0.42, 0.18], [0.35, 0.18], [0.38, 0.3], [0.62, 0.3], [0.65, 0.18], [0.58, 0.18], [0.58, 0], [1, 0], [1, 0.18], [0.92, 0.18], [0.7, 1], [0.3, 1], [0.08, 0.18], [0, 0.18]], [[0.42, 0.47], [0.58, 0.47], [0.5, 0.76]]],
};
const CREST_LETTERS: [string, Vec2, Vec2, Vec2, Vec2][] = [["A", [546, 449], [489, 470], [542, 542], [499, 557]], ["R", [482, 473], [427, 484], [479, 562], [428, 573]], ["R", [420, 486], [363, 488], [418, 575], [364, 578]], ["I", [357, 488], [327, 486], [355, 578], [327, 575]], ["O", [321, 482], [265, 471], [316, 573], [262, 561]], ["R", [257, 473], [193, 449], [253, 562], [201, 542]]];
const CREST_W = crestRing([[552, 528], [561, 470], [577, 380], [586, 367], [598, 362], [609, 402], [620, 352], [629, 343], [641, 338], [662, 412], [666, 428], [677, 425], [675, 454], [652, 466], [638, 480], [638, 462], [644, 446], [632, 408], [624, 440], [623, 456], [631, 464], [630, 487], [601, 505], [594, 508], [592, 488], [600, 474], [588, 432], [581, 465], [579, 486], [585, 496], [584, 514]]);
const CREST_S: Shape = joined(band(14 * PEN, soft([[170, 392], [142, 365], [115, 356], [100, 372], [109, 400], [146, 430], [170, 458], [175, 488], [163, 507], [143, 500], [118, 480]], true, 90).map(crestAt)), [([[158, 377], [183, 379], [180, 424], [159, 411]] as Vec2[]).map(crestAt)], [([[97, 440], [123, 455], [119, 489], [97, 479]] as Vec2[]).map(crestAt)]);
function crest(): [number, Shape][] {
  const small = joined(...CREST_LETTERS.map(([c, a, b, p, q]) => SLAB[c].map(r => r.map(([u, v]) => crestAt([a[0] * (1 - u) * (1 - v) + b[0] * u * (1 - v) + p[0] * (1 - u) * v + q[0] * u * v, a[1] * (1 - u) * (1 - v) + b[1] * u * (1 - v) + p[1] * (1 - u) * v + q[1] * u * v])))));
  // The small name below the crest follows its curve
  const below = word("WATERLOO", 34, (s, t) => { const u = 360 - s, k = 0.00096 * 2 * (u - 360), l = Math.hypot(1, k); return crestAt([u + k * t / l, 637 - 0.00096 * (u - 360) ** 2 + t / l]); }, 0.3);
  const letters = joined(small, CREST_S, CREST_W);
  return [[INK, letters], [WHITE, grown(letters, 5 * PEN)], [WHITE, joined(HORN, CHEEK)], [BLACK, joined(...SHADE)], [NAVY, FLAME], [WHITE, grown(FLAME, 6 * PEN)], [NAVY, TAIL], [WHITE, grown(TAIL, 6 * PEN)], [BLACK, BETWEEN], [BLACK, BELOW], [PEACH, RIBBON], [WHITE, grown(RIBBON, 5 * PEN)], [WHITE, BEHIND], [PEACH, SHIELD], [WHITE, grown(SHIELD, 7 * PEN)], [FAINT, below]];
}

// ---- Everything ----
const pitch = ([a, b, c, d]: Box, long: "x" | "z", area = 16.5): Vec2[][] => {
  const across = long === "x", mid: Vec2 = [(a + c) / 2, (b + d) / 2], L = (across ? c - a : d - b) / 2, H = (across ? d - b : c - a) / 2, p = (u: number, v: number): Vec2 => across ? [mid[0] + u, mid[1] + v] : [mid[0] + v, mid[1] + u];
  return [[p(-L, -H), p(L, -H), p(L, H), p(-L, H), p(-L, -H)], [p(0, -H), p(0, H)], arc(0, 0, 9.15, 0, 360, 40).map(([u, v]) => p(u, v)), ...[-1, 1].flatMap(q => [[p(q * L, -20.15), p(q * (L - area), -20.15), p(q * (L - area), 20.15), p(q * L, 20.15)], [p(q * L, -9.16), p(q * (L - 5.5), -9.16), p(q * (L - 5.5), 9.16), p(q * L, 9.16)], arc(0, 0, 9.15, -52, 52, 12).map(([u, v]) => p(q * (L - 11 - u), v))])];
};
/** Dashes between two places. */
const dashes = ([a, b]: Vec2, [c, d]: Vec2, on: number, off: number): Vec2[][] => { const l = Math.hypot(c - a, d - b), n = Math.round((l + off) / (on + off)), at = (s: number): Vec2 => [a + (c - a) * s / l, b + (d - b) * s / l]; return Array.from({ length: n }, (_, i) => { const s = i * (l - on) / (n - 1); return [at(s), at(s + on)]; }); };
/** The lines on the grass, by the field that they belong to. */
export const GRASS_LINES: { field: string; lines: Vec2[][]; half: number }[] = [
  ...PITCHES.map(({ box: r, long, kind }) => {
    const [a, b, c, d] = r, edge: Vec2[] = [[a, b], [c, b], [c, d], [a, d], [a, b]];
    // Practice field for flag football, and rugby with its halfway, 22 m, 10 m, 15 m and 5 m lines
    const lines = kind === "soccer" ? pitch(r, long) : kind === "flag" ? [edge, ...[-719, -702, -684.8, -667.6, -650.4].map((z): Vec2[] => [[a, z], [c, z]])]
      : [edge, ...[TRY[0], -544, -516, -488, TRY[1]].map((x): Vec2[] => [[x, b], [x, d]]), ...[-526, -506.3].flatMap(x => dashes([x, b], [x, d], 1, 0.8)), ...[-556.6, -497.6].flatMap(z => dashes([-561, z], [-471, z], 1, 0.8)), ...[-546.6, -507.4].flatMap(z => [...dashes([-561, z], [-471, z], 3, 2), [[TRY[0], z], [-561, z]] as Vec2[], [[-471, z], [TRY[1], z]] as Vec2[]]),
        ...[-561, -471].flatMap(x => [-556.6, -546.6, -531, -523.2, -507.4, -497.6].map((z): Vec2[] => [[x, z - 1.4], [x, z + 1.4]]))];
    return { field: `${kind} ${a}`, lines, half: 0.06 };
  }),
  // The foul lines of the diamond end before the next field
  { field: "diamond", half: 0.07, lines: [[[-413, HOME[1]], [-443, HOME[1]]], [[HOME[0], -686], [HOME[0], -630]]] },
];
export function a21Paint(): Paint[] {
  const { x, z, goal, end, side } = PITCH, yards = goal / 11, n = z - side, s = z + side, lines: Vec2[][] = [], ticks: Vec2[][] = [];
  // Yard lines every five yards but the middle one, and a tick for each yard
  for (let i = 0; i <= 22; i++) if (i % 22 && i !== 11) lines.push([[x - goal + yards * i, n], [x - goal + yards * i, s]]);
  for (let i = 1; i < 110; i++) if (i % 5 || i === 55) for (const q of [n + 0.62, z - 8.2, z + 6.7, s - 0.62]) { const p = x - goal + yards / 5 * i; ticks.push([[p, q - 0.42], [p, q + 0.42]]); }
  // Numbers every ten yards read from the nearer side of the field, with an arrow towards the nearer goal line
  const numbers: Shape[] = [];
  for (let i = 1; i < 11; i++) for (const way of [1, -1]) {
    const text = String(Math.min(i, 11 - i) * 10), p = x - goal + yards * 2 * i, size = 2.1, put: Set = (u, v) => [p + way * u, z + way * (19.4 - v)], [first, second] = [...text].map(c => DIGITS[c]);
    numbers.push(band(0.105 * size, ...first.map(l => l.map(([u, v]) => put((u - 0.64) * size - 0.32, v * size)))), band(0.105 * size, ...second.map(l => l.map(([u, v]) => put(u * size + 0.32, v * size)))));
    const to = (i < 6 ? -1 : 1) * way; numbers.push([[put(to * 2, 1.35), put(to * 2, 1.9), put(to * 2.8, 1.625)]]);
  }
  // Both names stand with their feet towards the field, read from the west and from the east
  const west = word("WARRIORS", 7.25, (u, v) => [x - (goal + end) / 2 + 2.7 - v, z - 1.1 - u]), east = word("WATERLOO", 7.25, (u, v) => [x + (goal + end) / 2 - 3.9 + v, z - 0.3 + u]);
  const goldLines = band(0.05, ...pitch([x - goal, z - 32.2, x + goal, z + 30.9], "x").filter((_, i) => i !== 1));
  const turf = stacked([
    ...crest(), [GOLD, joined(west, east)], [WHITE, joined(...numbers)], [SOCCER, goldLines],
    [WHITE, joined(band(0.345, [[x - end - 0.345, n - 0.345], [x + end + 0.345, n - 0.345], [x + end + 0.345, s + 0.345], [x - end - 0.345, s + 0.345], [x - end - 0.345, n - 0.345]]), band(0.17, [[x - goal, n], [x - goal, s]], [[x + goal, n], [x + goal, s]]), band(0.084, ...lines), band(0.05, ...ticks))],
    [NAVY, [...box([x - end, n, x - goal, s]), ...box([x + goal, n, x + end, s])]], [LIGHT, Array.from({ length: 5 }, (_, i) => box([x - goal + yards * (4 * i + 2), n, x - goal + yards * (4 * i + 4), s])).flat()],
  ]);
  const flat = (shape: Shape, color: number, lift: number): Paint => { const [paint] = stacked([[color, shape]]); return { ...paint, lift }; };
  const [hx, hz] = HOME, plate = ([u, v]: Vec2): Shape => box([hx + u - 0.25, hz + v - 0.25, hx + u + 0.25, hz + v + 0.25]);
  return [
    ...turf, flat(joined(...GRASS_LINES.map(({ lines: l, half }) => band(half, ...l))), 0xe6e8df, -0.13),
    flat(joined(band(0.05, [[hx - 3.8, hz], [-413, hz]], [[hx, hz + 3.8], [hx, -686.5]]), ...([[0, 0], [-18.3, 0], [0, 18.3], [-18.3, 18.3], [-6.5, 6.5]] as Vec2[]).map(plate)), 0xf0eee6, 0.016),
  ];
}
