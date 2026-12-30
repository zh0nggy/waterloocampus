import type { Vec2 } from "@wc/shared";
import { HS } from "../a17Plans";
import { DARK, STEEL } from "./a04Walls";
import { color } from "./a05Shell";
import { portal, span } from "./a16Kit";
import { ALU, BASE, CLEAR, type College, lights, MEMBRANE, SMOKE } from "./a17Kit";

// Health Services by the pond: a clinic of smooth concrete under a corrugated
// upper floor, and the older wings that reach out over the water (A17).

const FORM = color(0xc8c2b3), STUCCO = color(0xd8d0c2), METAL = color(0xb7b9b9), BRONZE = color(0x625c56), GRAVEL = color(0x857b69), COAL = color(0x3d3f40), TEAL = color(0x35585c), WOOD = color(0xa57a4c);
const flat = { roof: MEMBRANE, coping: COAL, rise: 0.15 };

export function buildHealth(m: College): void {
  const { b } = m;
  // Clinic: narrow windows scattered over plain concrete, and glass in a bronze frame at the east end
  {
    const g = HS.south, t = HS.southTop; m.solid(b.panel, g, BASE, t, FORM, { roof: GRAVEL, coping: COAL, rise: 0.12 });
    const s = m.front([-29, 18.6], [30.9, 18.6]), w = m.front([-29, 16.7], [-22.4, 16.7]), r = m.front([22.1, 16.7], [30.9, 16.7]), e = m.front(g[2], g[1]), n = m.front(g[1], g[0]);
    for (const [x, y, wide, h] of [[7.2, 1.8, 1.4, 0.5], [10, 0.75, 1.3, 0.5], [15.5, 2, 1.5, 0.5], [15.5, 0.95, 1.5, 0.45], [18.3, 1.8, 1.4, 0.5], [22.2, 1, 0.5, 1.6], [32.9, 1.4, 1.4, 0.5], [36.7, 0.7, 0.4, 1.6], [39.7, 0.75, 1.3, 0.45], [41.8, 1.8, 1.4, 0.5], [48.8, 0.8, 1.3, 0.45]]) s.glaze(x, x + wide, y, y + h, { glass: SMOKE, rim: 0.03 });
    s.glaze(29, 31, 0.2, 4.7, { panes: 2, bars: [0.8], glass: SMOKE }); w.glaze(3.9, 5, 1.4, 1.9, { glass: SMOKE, rim: 0.03 }); r.glaze(2.2, 3.5, 1.1, 1.6, { glass: SMOKE, rim: 0.03 });
    const el = span(g[1], g[2]); e.rect(b.panel, 0, el, BASE, t - 0.1, BRONZE, 0.03); e.glaze(0.4, el - 0.5, 0.15, 2.9, { panes: 9, glass: SMOKE, out: 0.03 }); lights(n, [2.3, 8.1], 5.1, [[0.8, 2.5]], { panes: 3 });
    // Fine joints between the boards of the concrete
    for (const y of [1.2, 2.4, 3.6]) s.rect(b.trim, 6.7, 51, y - 0.012, y + 0.012, color(0xb1ab9d), 0.015);
  }
  // Upper floor
  {
    const u = HS.upper, t = HS.upperTop, [n, e, s, w] = m.sides(u); m.box(b.panel, u, HS.upperFloor, t, METAL, { ...flat, rise: 0.2, under: STUCCO }); m.solid(b.panel, HS.under, BASE, HS.upperFloor + 0.1, METAL, { roof: null });
    for (const f of [n, s]) { const a = f === s ? 24.9 : 0, c = f === s ? 43.3 : 11.2; f.rect(b.panel, a, c, f === s ? 4.9 : 3.5, t - 0.05, BRONZE, 0.04); }
    e.rect(b.panel, 0, 11.1, 3.5, t - 0.05, BRONZE, 0.04); e.glaze(1.1, 10, 4.7, 8.9, { panes: 6, bars: [6.4], glass: SMOKE, out: 0.04 }); s.glaze(0.6, 22.6, 5.05, 6.5, { panes: 12, glass: SMOKE }); s.glaze(27, 33, 6.4, 9.2, { panes: 8, glass: SMOKE, out: 0.04 }); s.glaze(34.5, 36.5, 5.2, 9.2, { panes: 3, bars: [6.4], glass: SMOKE, out: 0.04 });
    n.glaze(20.3, 42.8, 5.05, 6.6, { panes: 12, glass: SMOKE }); n.glaze(4, 10.6, 5.1, 6.5, { panes: 4, glass: SMOKE, out: 0.04 }); lights(w, [1.4], 3.3, [[5.05, 6.5]], { panes: 2 }); n.rect(b.panel, 31.3, 43.3, 3.5, 4.1, BRONZE, 0.04); w.rect(b.panel, 0, 11.1, 3.5, 4.1, BRONZE, 0.04);
    // Ground floor of its north side
    lights(n, [31.4], 2.8, [[0.9, 2.4]], { panes: 2 }); n.glaze(5.7, 12.3, 0.15, 3.3, { panes: 5, bars: [1.2], glass: CLEAR }); m.front(HS.under[2], HS.under[1]).glaze(0.25, 6.8, 0.15, 3.3, { panes: 5, bars: [1.2], glass: CLEAR });
    // A pair of columns leans out from a bench under the corner
    m.box(b.panel, [12.1, -1.53, 14.2, -0.45], -0.3, 0.42, FORM, { roof: WOOD }); for (const [u, v] of [[10.4, -0.85], [13.6, 1.9]]) m.tube([[13.4, 0.2, -0.8], [u, HS.upperFloor + 0.05, v]], 0.2, FORM, 6);
    for (const [x, v, wide, deep] of [[-11, 0.8, 2.3, 3.8], [-7.2, 2.4, 2, 4.1], [-2.9, 2.9, 1.7, 2.9], [6.8, 4.3, 2.1, 1.7], [-9.7, 6.3, 2.1, 2.2], [-4.4, 6.7, 2.8, 2.9]]) { m.box(b.panel, [x - wide / 2, v - deep / 2, x + wide / 2, v + deep / 2], t, t + 1, ALU, { roof: ALU }); for (const o of deep > 2.5 ? [-1, 1] : [0]) m.post(x, v + o * deep * 0.24, t + 0.95, t + 1.15, 0.55, DARK, 12); }
    const T = HS.tower; m.box(b.panel, T, BASE, HS.towerTop, FORM, flat); const tw = m.sides(T)[3]; tw.glaze(0.55, 1.65, 2.55, 7.2, { bars: [4.4], glass: TEAL });
  }
  // Reception under gravel and the stair hall behind it
  {
    const g = HS.lobby, [ln, , , lw] = m.sides([-17, -10.7, -5.4, -1.7]); m.solid(b.panel, g, BASE, HS.lobbyTop, BRONZE, { roof: GRAVEL, coping: COAL, rise: 0.12 }); lw.glaze(0.15, 8.8, 0.75, 3.4, { panes: 6, glass: CLEAR }); ln.glaze(5.95, 11.45, 0.75, 3.4, { panes: 4, glass: CLEAR });
    m.solid(b.panel, HS.stair, BASE, 8.6, BRONZE, flat); m.front(HS.stair[0], HS.stair[4]).glaze(0.2, 4.6, 4.98, 8.2, { panes: 4, bars: [6.6], glass: CLEAR }); m.front(HS.stair[1], HS.stair[0]).glaze(0.2, 1.8, 4.98, 8.2, { bars: [6.6], glass: CLEAR }); m.front([1.8, -1.7], [1.8, -3.5]).glaze(0.2, 1.6, 0.2, 8, { bars: [3.5, 6], glass: CLEAR });
  }
  // Bent block across the clinic, on a glazed ground floor
  {
    const g = HS.bend, t = HS.bendTop, face = (p: Vec2, q: Vec2) => ({ f: m.front(p, q), l: span(p, q) }); m.solid(b.panel, g, BASE, t, METAL, { ...flat, rise: 0.2 });
    const se = face(g[2], g[1]), sw = face(g[3], g[2]), nw = face(g[4], g[3]), nn = face(g[5], g[4]);
    for (const { f, l } of [se, sw, nw, nn, face(g[0], g[5])]) f.rect(b.panel, 0, l, 3.5, 4.15, BRONZE, 0.04);
    nw.f.glaze(0.15, 0.95, 0.15, 3.35, { glass: CLEAR }); nw.f.glaze(3.35, nw.l - 0.15, 0.15, 3.35, { panes: 3, glass: CLEAR }); nw.f.glaze(1.05, 3.25, 2.5, 3.35, { panes: 2, glass: CLEAR }); lights(nw.f, [2.6], 0.6, [[4.9, 7.6]]);
    se.f.glaze(3.1, 4.5, 0.15, 3.35, { glass: CLEAR }); se.f.glaze(6.8, 7.4, 0.15, 3.35, { glass: CLEAR }); se.f.glaze(4.6, 6.7, 2.5, 3.35, { panes: 2, glass: CLEAR }); se.f.rect(b.panel, 7.6, se.l, BASE, 3.45, STUCCO, 0.03); lights(se.f, [3], 1.25, [[4.5, 6.6]], { panes: 2 }); lights(se.f, [4.9], 6.8, [[5.1, 6.6]], { panes: 4 });
    lights(sw.f, [1.2, 5], 3, [[5.2, 6.8]], { panes: 2 });
    for (const [u, v] of [[1.6, -16.1], [-1.4, -10.8]]) { m.box(b.panel, [u - 0.85, v - 1.05, u + 0.85, v + 1.05], t, t + 0.9, STUCCO, { roof: STUCCO }); m.post(u, v, t + 0.85, t + 1.05, 0.6, DARK, 12); }
    const M = HS.mid; m.solid(b.panel, M, BASE, HS.midTop, STUCCO, flat); lights(m.front(M[2], M[1]), [1.9], 3.1, [[4.6, 6.6]], { panes: 2 }); lights(m.front(M[0], M[3]), [1.1], 3.1, [[4.6, 6.6]], { panes: 2 });
  }
  // Room over the water, with its deck on piers
  {
    const g = HS.lake, t = HS.lakeTop, ne = m.front(g[1], g[0]), e = m.front(g[2], g[1]), w = m.front(g[0], g[5]), l = span(g[0], g[1]); m.solid(b.panel, g, BASE, t, STUCCO, flat);
    ne.glaze(0.3, l - 0.3, 1, 2.95, { panes: 8, glass: CLEAR }); e.glaze(3.4, span(g[1], g[2]) - 0.3, 1, 2.95, { panes: 3, glass: CLEAR }); w.glaze(0.3, 5, 1, 2.95, { panes: 3, glass: CLEAR });
    // The upper wall starts over the canopy and leans back to the roof, with two tall windows in the slope
    const d: Vec2 = [(g[1][0] - g[0][0]) / l, (g[1][1] - g[0][1]) / l], deep = 1.35, y0 = 4.11, y1 = t - 0.1, spot = (a: number, out: number): Vec2 => [g[0][0] + d[0] * a + d[1] * out, g[0][1] + d[1] * a - d[0] * out];
    const on = (a: number, k: number, lift = 0) => { const [u, v] = spot(a, deep * (1 - k) + lift); return m.p(u, y0 + (y1 - y0) * k + lift * 0.55, v); }, slope = (acc: typeof b.panel, a0: number, a1: number, k0: number, k1: number, col: typeof STUCCO, lift = 0) => acc.quad(on(a1, k0, lift), on(a0, k0, lift), on(a0, k1, lift), on(a1, k1, lift), col);
    m.solid(b.panel, [spot(0, 0), spot(l, 0), spot(l, deep), spot(0, deep)], 3.42, y0, STUCCO); slope(b.panel, 0, l, 0, 1, STUCCO);
    { const low = (a: number) => m.p(spot(a, 0)[0], y0, spot(a, 0)[1]); b.panel.tri(on(0, 0), low(0), on(0, 1), STUCCO); b.panel.tri(low(l), on(l, 0), on(l, 1), STUCCO); }
    for (const a of [1, 6.3]) { slope(b.glass, a, a + 4, 0.03, 0.95, TEAL, 0.03); for (const k of [0, 1, 2, 3]) slope(b.trim, a + k * 1.31, a + k * 1.31 + 0.07, 0.03, 0.95, DARK, 0.05); for (const k of [0.03, 0.93]) slope(b.trim, a, a + 4, k, k + 0.025, DARK, 0.05); }
    // The deck has a solid edge under its rail
    const D = HS.deck, edge = ([p, q]: Vec2, [x, z]: Vec2) => { const n = span([p, q], [x, z]), a = (z - q) / n * -0.12, c = (x - p) / n * 0.12; m.solid(b.panel, [[p, q], [x, z], [x + a, z + c], [p + a, q + c]], -0.31, 0.71, STUCCO, { roof: STUCCO, under: STUCCO }); };
    m.solid(b.panel, D, -0.31, HS.deckTop, FORM, { roof: color(0xcfc7b0), under: FORM }); edge(D[3], D[0]); edge(D[0], D[1]); edge(D[1], D[2]); m.rail([D[3], D[0], D[1], D[2]], 0.71, 0.52, COAL); for (const [u, v] of [[9.6, -39.2], [14.6, -36.4], [19.5, -33.6], [8.4, -37.2], [18.4, -31.4]]) m.post(u, v, m.ground(u, v) - 1.6, -0.28, 0.3, FORM, 10);
    m.solid(b.panel, [[10.8, -39.8], [20.4, -34.1], [18, -30.2], [8.4, -35.9]], 3.15, 3.42, STUCCO, { roof: MEMBRANE, coping: COAL, rise: 0.08, under: STUCCO });
  }
  // Two low wings with a strip of high windows below their eaves
  for (const [g, thick] of [[HS.westWing, 20.6], [HS.eastWing, 16.2]] as const) {
    m.solid(b.panel, g, BASE, HS.wingTop, STUCCO, flat); const f = m.front(g[1], g[0]); f.glaze(0.4, thick - 0.5, 1.95, 2.65, { panes: Math.round(thick / 1.45), glass: SMOKE }); f.box(b.trim, -0.2, thick + 0.1, 3.1, 3.35, 0.55, COAL);
    if (g === HS.westWing) lights(f, [12.8], 2.4, [[1.2, 1.95]], { panes: 2, rim: 0.03 }); else lights(f, [1.9, 6.7, 12.5], 2.2, [[1.2, 1.95]], { panes: 2, rim: 0.03 });
  }
  { const g = HS.westWing, sw = m.front(g[4], g[3]), sl = span(g[3], g[4]); lights(sw, [1.8, 4.8, 6.9, 10.4, 12.6].filter(x => x + 1.2 < sl), 1.15, [[1.5, 2.5]]); sw.box(b.trim, -0.1, sl + 0.1, 3.05, 3.3, 0.5, COAL); lights(m.front(g[5], g[4]), [0.9], 2.5, [[1.5, 2.6]], { panes: 2 }); }
  { const g = HS.eastWing, sw = m.front(g[5], g[4]), sl = span(g[4], g[5]); lights(sw, [1.2, 4.1, 6.4, 8.5, 10.7, 12.8].filter(x => x + 1.3 < sl), 1.3, [[1.6, 2.4]]); sw.box(b.trim, -0.1, sl + 0.1, 3.05, 3.3, 0.5, COAL); lights(m.front(g[2], g[1]), [4, 7.6], 2, [[1.8, 2.35]]); }
  for (const [u, v] of [[-2.2, -23.9], [-1.1, -23.3], [-2.7, -22.7], [-1.6, -22.1]]) { m.box(b.panel, [u - 0.6, v - 0.6, u + 0.6, v + 0.6], HS.wingTop, HS.wingTop + 1, ALU, { roof: ALU }); m.post(u, v, HS.wingTop + 0.95, HS.wingTop + 1.1, 0.45, DARK, 10); }
  // Timber screen round the bins behind the west wing
  for (const [p, q] of [[[-18.5, -31.4], [-16.6, -34.8]], [[-15.6, -29.8], [-13.7, -33.2]]] as [Vec2, Vec2][]) { const y = Math.max(m.ground(...p), m.ground(...q)), f = m.front(p, q), l = span(p, q); f.box(b.siding, 0, l, y - 0.4, y + 1.5, 0.06, WOOD, -0.06); }
  m.entries("w43250611", (f, y, d) => { if (d.width > 1.5) portal(f, 0, y, d.width, { h: 2.2, over: 0.1, deep: 0 }); else { f.door(0, y, d.width); if (d.out[1] === -1) f.box(b.trim, -1, 1, y + 2.6, y + 2.75, 1, STEEL); } });
}
