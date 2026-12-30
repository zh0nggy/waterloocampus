import type { Vec2 } from "@wc/shared";
import { CGR } from "../a17Plans";
import { DARK, STEEL } from "./a04Walls";
import { addPrism, color } from "./a05Shell";
import type { Face } from "./a14Kit";
import { portal, span } from "./a16Kit";
import { ALU, bands, BASE, CLEAR, type College, lights, MEMBRANE, SMOKE, steps } from "./a17Kit";

// Conrad Grebel University College with its stone hall and the apartments (A17).

const BLONDE = color(0xc4996d), CLAY = color(0x815642), UMBER = color(0x5a4436), RED = color(0x964f3a), IVORY = color(0xe8e4df), BUFF = color(0xb69579), STONE = color(0x90775e), SLATE = color(0x55565c), CONCRETE = color(0xbdb1a0), TEAL = color(0x4e8a94), GREEN = color(0x6f8f3f);
const PRISM = [0xd9b03a, 0xb5362f, 0x3a5fa8, 0x2f8a63, 0xd9813a, 0x2a93b4, 0x5a4a8c, 0xc9a23a].map(color);

const TAUPE = color(0xaaa099);

export function buildGrebel(m: College): void {
  const { b } = m;
  // Residence: two floors of ribbon windows between pale posts, under a roof folded over every room
  {
    const [u0, v0, u1, v1] = CGR.bar, step = CGR.foldAt, [north, east, , west] = m.sides(CGR.bar), len = v1 - v0, posts = [v0, ...Array.from({ length: 22 }, (_, i) => 1.2 + i * step), v1 - 0.09];
    m.box(b.brick, CGR.bar, BASE, CGR.barEave, BLONDE, { roof: null }); m.folds([u0 - 0.16, v0, u1 + 0.16, v1], [...posts.slice(0, -1), v1], step, CGR.barEave, CGR.barRidge, IVORY, IVORY, [u0, u1], SMOKE); m.box(b.panel, [6.8, v0, 7.7, v1], 9.3, 9.75, ALU, { roof: ALU });
    for (const f of [west, east]) {
      f.rect(b.brick, 0, len, 3.4, 4.45, CLAY, 0.03); f.rect(b.brick, 0, len, 6.35, 7.4, CLAY, 0.03); for (const y of [3.42, 4.42, 6.35, 7.38]) f.rect(b.trim, 0, len, y - 0.07, y + 0.07, IVORY, 0.06);
      // The posts stand at the same places on both long sides. The short bay at the north end is plain brick.
      const spot = (v: number) => f === west ? v - v0 : v1 - v;
      posts.slice(1).forEach((q, i) => {
        const [a, c] = [spot(posts[i]), spot(q)].sort((x, y) => x - y), blind = i === 0 || f === west && [4, 8].includes(i);
        if (!blind) f.glaze(a + 0.12, c - 0.12, 4.5, 6.28, { panes: c - a > 3 ? 2 : 1, glass: SMOKE, rim: 0 }); else f.rect(b.brick, a, c, 4.4, 6.4, CLAY, 0.035);
        if (i) f.glaze(a + 0.12, c - 0.12, 7.46, 9.58, { panes: c - a > 3 ? 2 : 1, glass: SMOKE, rim: 0 }); else f.rect(b.brick, a, c, 7.4, 9.6, CLAY, 0.035);
      });
      for (const v of posts) f.box(b.panel, Math.max(0, spot(v) - 0.09), Math.min(len, spot(v) + 0.09), 3.4, 9.6, 0.14, IVORY);
    }
    lights(west, [36.6, 40.1, 43.7, 47.2], 3.2, [[2.7, 3.3]], { panes: 3 });
    for (const v of [13.2, 28.4]) { m.box(b.panel, [-1.3, v - 1.25, 0.1, v + 1.25], 6.1, 6.4, ALU, { roof: ALU, under: ALU }); }
    // North end: four broad windows on both sides of a glazed slot
    lights(north, [0.6, 9.2], 4.5, [[4.65, 6.4], [7.6, 9.4]], { panes: 3 }); bands(north, 14.3, [4.55, 7.5], IVORY, 0.16); for (const u of [5.85, 8.45]) north.box(b.panel, u - 0.12, u + 0.12, 3.4, 9.7, 0.4, IVORY); north.glaze(6.1, 8.2, 6.2, 9.4, { panes: 2, bars: [7.5], glass: SMOKE });
    // Plain block towards the round corner
    m.box(b.panel, CGR.end, BASE, CGR.endTop, IVORY, { roof: color(0xc4bcb5), coping: IVORY, rise: 0.15 }); for (const f of [m.sides(CGR.end)[1], m.sides(CGR.end)[3]]) { f.rect(b.brick, 0, 7.9, BASE, 3.4, BLONDE, 0.03); lights(f, [0.6, 4.4], 2.8, [[4.6, 6.2], [7.6, 9.4]], { panes: 2 }); }
  }
  // Round corner: two pale floors with upright windows over a ground floor that stands back behind columns
  {
    const g = CGR.round, wall = (i: number): Face => m.front(g[(i + 1) % g.length], g[i]), rows: [number, number][] = [[5, 8], [9, 11.9]];
    m.solid(b.panel, g, CGR.roundFloor, CGR.roundTop, IVORY, { roof: color(0xc4bcb5), coping: DARK, rise: 0.12, under: IVORY });
    for (const i of [5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20]) for (const [y0, y1] of rows) wall(i).rect(b.panel, 0, span(g[i], g[(i + 1) % g.length]), y0 - 0.15, y1 + 0.15, TAUPE, 0.02);
    for (const [i, starts] of [[10, [2.4, 5.2, 8, 10.8, 13.5, 15.5, 17.2]], [14, [1, 3.6]], [15, [2.7, 5.4, 8]], [17, [1.1]], [18, [1.2]], [19, [1.8]], [12, [0.3]], [16, [0.4]]] as [number, number[]][]) lights(wall(i), starts, 1, rows, { glass: SMOKE, rim: 0.04 });
    // The last edge leads back to the residence
    { const f = m.front(g[0], g[20]), l = span(g[0], g[20]); lights(f, [3.9, 6.5, 9.1].filter(s => s < l - 1.2), 1, rows, { glass: SMOKE, rim: 0.04 }); }
    lights(m.front(g[6], g[5]), [1.2, 2.6, 4], 0.9, [[7.4, 12.4]], { glass: SMOKE });
    m.solid(b.brick, CGR.base, BASE, CGR.roundFloor, RED, { roof: null });
    const at = CGR.base; for (const [i, j] of [[12, 11], [13, 12], [14, 13], [15, 14], [0, 15]] as const) { const f = m.front(at[j === 15 && i === 0 ? 0 : i], at[j]), l = span(at[i], at[j]); f.glaze(0.1, l - 0.1, 0.9, 4.02, { panes: Math.max(1, Math.round(l / 1.6)), glass: SMOKE, rim: 0.02 }); }
    { const s = m.front(at[10], at[9]), l = span(at[10], at[9]); s.glaze(0.1, 3.4, 0.35, 4.02, { panes: 3, glass: SMOKE }); s.glaze(4.2, l - 0.5, 1.5, 2.6, { panes: 4, glass: SMOKE }); const d = m.front(at[9], at[8]), w = span(at[9], at[8]); d.glaze(0.1, w - 0.1, 0.3, 4.02, { panes: [0.6, 3.3, 5.2], bars: [2.9], glass: CLEAR, rim: 0.02 }); }
    for (const [u, v] of [[-19.4, 108], [-13.2, 110.2], [-7.6, 111.2], [-1.8, 112.2], [2.3, 112.6]] as Vec2[]) m.post(u, v, m.ground(u, v) - 0.6, CGR.roundFloor + 0.05, 0.22, IVORY, 12);
    // Plant on the roof
    m.box(b.panel, [-10.1, 95, 11.7, 98.2], CGR.roundTop, 14.5, IVORY, { roof: IVORY, coping: IVORY, rise: 0.05 }); m.box(b.panel, [-6.1, 99.4, 1.8, 101], CGR.roundTop, 14.1, IVORY, { roof: IVORY }); m.box(b.panel, [-12.8, 103.5, -1.5, 108.2], CGR.roundTop, 15.2, ALU, { roof: IVORY });
    for (const s of m.sides([-12.8, 103.5, -1.5, 108.2]).filter((_, i) => i % 2 === 0)) for (const l of [1, 6.2]) s.louver(l, l + 4.1, 13.2, 14.7); for (const u of [-11.2, -8.7, -6.2, -3.6]) for (const v of [104.9, 106.8]) m.post(u, v, 15.15, 15.35, 0.6, DARK, 12);
    for (const u of [-1.9, -0.4, 1.2]) m.box(b.glass, [u - 0.65, 88.9, u + 0.65, 91.2], CGR.roundTop, CGR.roundTop + 0.35, SMOKE, { roof: SMOKE });
  }
  // Glazed stair at the joint of the wings, and a low roof over the corner behind it
  {
    m.solid(b.panel, [[11.1, 98.2], [15.3, 97.7], [17.2, 99.9], [11.2, 104.4]], BASE, 8.4, IVORY, { roof: MEMBRANE });
    const g = CGR.stair; m.solid(b.panel, g, BASE, CGR.stairTop, IVORY, { roof: color(0xc4bcb5), coping: IVORY, rise: 0.1 });
    for (const [p, q] of [[g[1], g[0]], [g[2], g[1]], [g[3], g[2]]]) { const f = m.front(p, q), l = span(p, q); f.rect(b.panel, 0, l, BASE, 0.3, CONCRETE, 0.03); f.glaze(0.12, l - 0.12, 0.4, 7.5, { panes: Math.max(1, Math.round(l / 1.45)), bars: [1, 4.2, 6.9], glass: TEAL, rim: 0.05 }); f.rect(b.panel, 0, l, 4.05, 4.35, IVORY, 0.12); }
  }
  // East wing: bays of pale stone with little gables between blonde brick, over a dark base
  {
    const [n, e, s, w] = CGR.wing, top = CGR.wingTop; m.solid(b.brick, CGR.wing, BASE, top, IVORY, { roof: IVORY, coping: IVORY, rise: 0.12 });
    const ne = m.front(e, n), se = m.front(s, e), sw = m.front(w, s), rows: [number, number][] = [[1.4, 3.2], [5.2, 6.75]];
    for (const [f, len, wide, starts, brick] of [[ne, span(e, n), 1.35, [1.3, 5.25, 9.15, 13.05, 17, 20.9, 24.8], [[0, 1.05], ...steps(2.9, 3.93, 7).map(x => [x, x + 2.1])]], [sw, span(w, s), 1.35, [0.8, 4.7, 8.6, 12.5, 16.45, 20.35, 24.3, 28.2], [[0, 0.5], ...steps(2.35, 3.93, 7).map(x => [x, x + 2.1]), [29.75, 30.8]]]] as [Face, number, number, number[], number[][]][]) {
      f.rect(b.brick, 0, len, BASE, 0, UMBER, 0.03); for (const [p, q] of brick) f.rect(b.brick, p, Math.min(q, len), 0, 7.5, BLONDE, 0.03); lights(f, starts, wide, rows); lights(f, f === sw ? starts.filter(x => x !== 16.45) : starts, 1.4, [[-2.9, -0.8]], {}, IVORY);
      for (const c of starts.map(x => x + wide / 2)) { b.glass.tri(f.p(c - 0.67, 6.8, 0.08), f.p(c + 0.67, 6.8, 0.08), f.p(c, 7.45, 0.08), SMOKE); for (const d of [-1, 1]) { const p = (o: number, y: number) => f.p(c + o * d, y, 0.12), q = [p(0.95, 7), p(0.95, 7.14), p(0, 7.68), p(0, 7.54)]; if (d > 0) b.trim.quad(q[0], q[1], q[2], q[3], IVORY); else b.trim.quad(q[3], q[2], q[1], q[0], IVORY); } }
    }
    const l = span(s, e); se.rect(b.brick, 0, l, BASE, 0, UMBER, 0.03); for (const [p, q] of [[0, 0.95], [4.5, 6.3], [9.8, 11.8], [15.3, l]]) se.rect(b.brick, p, q, 0, 7.5, BLONDE, 0.03); lights(se, [1.3, 6.5, 12.1], 3, [[1, 2.9], [5, 6.9]], { panes: 2 }); lights(se, [1.5, 5.4, 8.7, 12.6], 2.2, [[-2.7, -0.8]], { panes: 2 }, IVORY);
    sw.box(b.panel, 14.7, 18.4, -1.2, -0.98, 1.6, IVORY);
  }
  // Commons: a low brick wing with a planted roof
  {
    const g = CGR.commons, top = CGR.commonsTop; m.solid(b.brick, g, BASE, top, RED, { roof: MEMBRANE, coping: ALU, rise: 0.15 }); m.box(b.panel, CGR.commonsPlant, top, 6.9, STEEL, { roof: STEEL }); for (const f of m.sides(CGR.commonsPlant)) f.louver(0.2, 7.2, 5.05, 6.7);
    m.box(b.panel, [-11.7, 66.4, -8.9, 71.2], 6.85, 7.4, ALU, { roof: ALU }); for (const v of [66.2, 69.2, 72.6]) m.post(-13.4, v, 6.85, 7.1, 0.5, ALU, 12); m.box(b.foliage, [-6.4, 55, -0.5, 64.9], top, top + 0.12, GREEN, { roof: GREEN });
    lights(m.front(g[6], g[5]), [0.2], 11.8, [[1.5, 3.1]], { panes: 8 }); lights(m.front(g[7], g[6]), [1], 8.8, [[2.5, 3.9]], { panes: 4 }); lights(m.front(g[5], g[4]), [2.5, 6.4, 11.4], 1.8, [[0.7, 2.6]]);
    m.shelter([-15.6, 74.8, -2.9, 77.2], 3.4, 3.6, ALU, [[-14.6, 76.8], [-3.9, 76.8]]);
  }
  // Glass gallery on a stone base with its terrace, and the two storeys of glass beside it
  {
    m.box(b.panel, CGR.gallery, 0.2, CGR.galleryTop, IVORY, { roof: ALU }); m.box(b.panel, CGR.gallery, BASE, 0.2, CONCRETE, { roof: null }); m.box(b.trim, [14.4, 42.6, 19.7, 67.7], 3.3, CGR.galleryTop, ALU, { roof: ALU, under: ALU });
    const e = m.sides(CGR.gallery)[1]; for (const [p, q] of [[0.1, 2.9], [4.9, 16.8], [18.8, 24.9]]) e.glaze(p, q, 0.5, 3.28, { panes: Math.round((q - p) / 1.35), glass: CLEAR, rim: 0.03 }); for (const c of [3.9, 17.8]) e.glaze(c - 1, c + 1, 2.65, 3.28, { glass: CLEAR, rim: 0.03 });
    m.box(b.brick, CGR.terrace, BASE, CGR.terraceTop, BUFF, { roof: color(0xc2b9aa) }); lights(m.sides(CGR.terrace)[1], [3.3, 12.8, 20.7], 1, [[-3.8, -1.8]]); m.rail([[19.6, 67.4], [28.4, 67.4], [28.4, 39.3]], CGR.terraceTop);
    for (let i = 0; i < 6; i++) for (let k = 0; k < 6; k++) if ((i + k) % 2 === 0) m.box(b.panel, [21.3 + i * 0.9, 59.5 + k * 0.9, 22.2 + i * 0.9, 60.4 + k * 0.9], 0.2, 0.275, color(0x8f8a82), { roof: color(0x8f8a82) });
    m.box(b.panel, CGR.passage, BASE, CGR.passageTop, CONCRETE, { roof: IVORY, coping: IVORY, rise: 0.1 }); const p = m.sides(CGR.passage)[1]; p.rect(b.brick, 0, 19, -0.35, 0.4, BUFF, 0.05); p.rect(b.brick, 0, 19, 3.4, 4.15, BUFF, 0.05); p.glaze(0.1, 18.9, 0.45, 3.35, { panes: 12, glass: CLEAR, rim: 0.03 }); p.glaze(0.1, 15.1, -2.9, -0.4, { panes: 10, glass: CLEAR, rim: 0.03 }); p.glaze(17.7, 18.9, -2.9, -0.4, { glass: CLEAR, rim: 0.03 });
    // Benches and tables of the terrace
    for (const v of [44.2, 46.6, 52, 54.4, 57, 60.6]) { m.box(b.trim, [19.35, v - 1, 19.85, v + 1], 0.55, 0.68, v > 50 && v < 56 ? RED : DARK, { roof: v > 50 && v < 56 ? RED : DARK, under: DARK }); for (const o of [-0.8, 0.8]) m.box(b.trim, [19.4, v + o - 0.05, 19.8, v + o + 0.05], 0.24, 0.56, DARK, { roof: null }); }
    for (const [u, v] of [[22.7, 45.6], [26.2, 46.2], [23, 52.6], [26.4, 52.6], [23.5, 56.6], [26, 56.8]]) { m.post(u, v, 0.24, 0.95, 0.05, DARK, 6); m.post(u, v, 0.93, 1, 0.5, BLONDE, 12); for (let k = 0; k < 3; k++) { const a = k * 2.1 + u, x = u + Math.cos(a) * 0.85, z = v + Math.sin(a) * 0.85; m.post(x, z, 0.24, 0.7, 0.2, DARK, 8); } }
  }
  // Stone hall under a slate roof, joined by a glass link
  {
    const g = CGR.house, top = CGR.houseEave, high = CGR.houseRidge, mid = 29.5; m.solid(b.brick, g, BASE, top, STONE, { roof: null });
    for (const [p, q] of [[g[1], g[2]], [g[3], g[2]]] as const) { const [lo, hi] = [m.p(p[0], top, p[1]), m.p(q[0], top, q[1])], peak = m.p(q[0], high - 0.05, q[1]); if (p === g[1]) b.brick.tri(hi, lo, peak, STONE); else b.brick.tri(lo, hi, peak, STONE); }
    b.brick.tri(m.p(19.3, top, 20.1), m.p(19.3, top, 38.9), m.p(19.3, high - 0.05, mid), STONE);
    const roof = (ring: [number, number, number][], down: boolean) => { const at = ring.map(([u, v, y]) => m.p(u, y, v)); if (down) { b.roof.quad(at[3], at[2], at[1], at[0], SLATE); } else b.roof.quad(at[0], at[1], at[2], at[3], SLATE); };
    for (const [y, down] of [[0, false], [-0.22, true]] as const) { roof([[18.4, 39.4, top + y], [31.5, 39.4, top + y], [35.3, mid, high + y], [16.5, mid, high + y]], down); roof([[16.5, mid, high + y], [35.3, mid, high + y], [31.6, 19.6, top + y], [18.4, 19.6, top + y]], down); }
    for (const [p, q] of [[[18.4, 39.4], [31.5, 39.4]], [[31.6, 19.6], [18.4, 19.6]]] as [Vec2, Vec2][]) { const f = m.front(p, q); f.rect(b.trim, 0, span(p, q), top - 0.24, top + 0.02, DARK, 0.01); }
    for (const [p, y0, q, y1] of [[[31.5, 39.4], top, [35.3, mid], high], [[35.3, mid], high, [31.6, 19.6], top], [[18.4, 19.6], top, [16.5, mid], high], [[16.5, mid], high, [18.4, 39.4], top]] as [Vec2, number, Vec2, number][]) b.trim.quad(m.p(p[0], y0 - 0.23, p[1]), m.p(q[0], y1 - 0.23, q[1]), m.p(q[0], y1 + 0.01, q[1]), m.p(p[0], y0 + 0.01, p[1]), DARK);
    for (const f of [m.front(g[1], g[0]), m.front(g[4], g[3]), m.front(g[3], g[2]), m.front(g[2], g[1])]) f.rect(b.trim, 0, 9.4, 3.5, 3.72, CONCRETE, 0.05);
    // Windows of coloured glass on both long sides
    for (const [f, l] of [[m.front(g[1], g[0]), 1.5], [m.front(g[4], g[3]), 1.5]] as const) { f.glaze(l, l + 8.6, 4.2, 4.9, { panes: 8, glass: CLEAR, rim: 0.04 }); for (let i = 0; i < 8; i++) { const a = l + i * 1.075; f.glaze(a + 0.03, a + 1.045, 4.95, 7.45, { glass: PRISM[i], rim: 0.02 }); b.trim.tri(f.p(a + 0.08, 7.4, 0.1), f.p(a + 0.54, 6.5, 0.1), f.p(a + 1, 7.4, 0.1), PRISM[(i + 3) % 8]); b.trim.tri(f.p(a + 0.08, 5, 0.1), f.p(a + 1, 5, 0.1), f.p(a + 0.54, 5.8, 0.1), PRISM[(i + 5) % 8]); } }
    lights(m.front(g[4], g[3]), [2.6], 7, [[0.9, 3.2]], { panes: 5 });
    m.box(b.panel, CGR.houseLink, BASE, 3.6, STONE, { roof: null }); m.box(b.panel, CGR.houseLink, 3.6, CGR.houseLinkTop, IVORY, { roof: DARK, coping: DARK, rise: 0.1 }); const n = m.sides(CGR.houseLink)[0], s = m.sides(CGR.houseLink)[2]; n.glaze(0.15, 1.3, 3.8, 6.8, { glass: CLEAR }); n.glaze(3.6, 4.75, 3.8, 6.8, { glass: CLEAR }); n.glaze(1.4, 3.5, 6.1, 6.8, { panes: 2, glass: CLEAR }); s.glaze(0.2, 4.7, 4, 6.8, { panes: 4, glass: CLEAR });
    // Sloping glass from the hall down to the gallery
    { const p = (u: number, y: number, v: number) => m.p(u, y, v); b.glass.quad(p(14.6, 3.76, 42.7), p(19.1, 3.76, 42.7), p(19.1, 6.4, 38.9), p(14.6, 6.4, 38.9), CLEAR); b.glass.tri(p(19.1, 3.76, 42.7), p(19.1, 3.76, 38.9), p(19.1, 6.4, 38.9), CLEAR); m.box(b.panel, [14.4, 38.9, 19.2, 42.6], 0.2, 3.76, IVORY, { roof: IVORY }); for (const u of [14.6, 16.1, 17.6, 19.1]) m.tube([[u, 3.8, 42.7], [u, 6.44, 38.9]], 0.05, DARK, 4); }
    m.entries("w144575020", (f, y, d) => portal(f, 0, y, d.width, { h: 2.25, over: 0.05, deep: 0 }));
  }
  m.entries("w43250610", (f, y, d) => portal(f, 0, y, d.width, { h: 2.2, over: 0.1, deep: 0, frame: DARK }));

  // Apartments: red brick with pale gabled frames
  {
    const hi = CGR.flatsHigh, lo = CGR.flatsLow, H = CGR.flatsHighTop, L = CGR.flatsLowTop, stores: [number, number][] = [[1.6, 2.8], [4.4, 5.7]], cellar: [number, number][] = [[-1.3, 0]];
    m.solid(b.brick, hi, BASE, H, RED, { roof: IVORY, coping: IVORY, rise: 0.12 }); m.solid(b.brick, lo, BASE, L, RED, { roof: IVORY, coping: IVORY, rise: 0.12 });
    const n1 = m.front(hi[1], hi[0]), n2 = m.front(lo[1], lo[0]), s1 = m.front(lo[7], lo[6]);
    lights(n1, [0.8, 3.4, 11.1, 13.8], 2.15, [...stores, [7.3, 8.5]], { panes: 2 }); lights(n2, [0.7, 3.6, 11.4, 14.2], 2.15, [...stores, ...cellar], { panes: 2 }); lights(s1, [0.6, 3.5, 11.1, 13.9], 2.15, [...stores, ...cellar], { panes: 2 });
    lights(m.front(lo[5], lo[4]), [1.4], 1.9, [...stores, ...cellar], { panes: 2 }); lights(m.front(lo[3], lo[2]), [1.2], 1.8, [[0.8, 2.3], [3.5, 5.1]], { panes: 2 }); lights(m.front(lo[6], lo[5]), [1.1], 1.9, [...stores, ...cellar], { panes: 2 }); lights(m.front(lo[8], lo[7]), [1.3], 1.9, [...stores, ...cellar], { panes: 2 }); lights(m.front(lo[2], lo[1]), [0.8], 4.3, [[4.6, 5.7]], { panes: 3 }); lights(m.front(hi[4], hi[3]), [1.1], 1.8, [[7.1, 8.7]], { panes: 2 }); lights(m.front(hi[0], hi[5]), [2.2], 2, [...stores, [7.3, 8.5]], { panes: 2 });
    for (const [p, q, at, foot, eave] of [[hi[1], hi[0], 6.2, 1.2, H], [lo[1], lo[0], 6.4, -1.6, L], [lo[7], lo[6], 6.2, 1.2, L]] as [Vec2, Vec2, number, number, number][]) {
      const f = m.front(p, q), k = m.along(p, q), a = at, c = at + 4.3; f.rect(b.brick, a, c, foot, eave, RED, 0.18);
      for (let y = foot; y < eave - 1; y += 2.82) f.glaze(a + 0.05, c - 0.05, y, Math.min(eave - 0.1, y + 1.65), { panes: 4, glass: SMOKE, rim: 0.03, out: 0.2 });
      for (const x of [a - 0.4, c]) f.box(b.panel, x, x + 0.4, foot - 1.6, eave + 0.05, 0.45, IVORY); k.roof([a - 0.4, -5.6, c + 0.4, 0.4], eave, eave + 1.35, IVORY, { over: 0.15, gable: true, wall: IVORY });
      b.glass.tri(f.p(a + 0.5, eave + 0.05, 0.43), f.p(c - 0.5, eave + 0.05, 0.43), f.p((a + c) / 2, eave + 1.05, 0.43), SMOKE);
    }
    m.entries("w130345096", (f, y, d) => { portal(f, 0, y, d.width, { h: 2.2, over: 0.05, deep: 0 }); f.box(b.panel, -1.2, 1.2, y + 2.5, y + 2.7, 1.5, IVORY); });
  }
  // Slender chimney beside the stone hall
  { const [e, n] = m.at(14.6, 39.6); addPrism(b.trim, e, n, m.floor + CGR.houseLinkTop - 0.1, m.floor + 10.9, 0.2, 0.2, 8, STEEL); }
}
