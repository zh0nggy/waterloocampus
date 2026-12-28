import { ANNEX, C2_BRIDGE, DC, DC_BRIDGE } from "../a16Plans";
import { DARK, type Glazing } from "./a04Walls";
import { color } from "./a05Shell";
import { mixed, North, portal, RED, runs, TEAL } from "./a16Kit";

// Davis Centre (A16): a low sand-coloured building between two glazed streets
// under round vaults, with teal ducts, red frames and splayed lecture halls.

const SAND = color(0xc4b192), LIGHT = color(0xcfc2aa), ROOFING = color(0x5c4b41), VAULT = color(0x86b0b8), WHITEWASH = color(0xdedbd2), DUCT = color(0x3c7f80), RIB = color(0xd3dcdb), DEEP = color(0x24595a), GROUND = color(0x3f6f6a), COWL = color(0xd9d2c2);
/** Where the ducts cross each vault. */
const DUCTS = [-155.6, -128.5, -97.5, -76.4, -55.6, -37.2], pale: Glazing = { frame: RIB, rim: 0.05 };

/** A sand-coloured wall of three storeys or fewer: light window bands between ribbed ones. */
function storeys(m: North, side: "N" | "E" | "S" | "W", line: number, a: number, b: number, top: number, seed: number, ground: "glass" | "plain" | [number, number][] = "plain"): void {
  const f = m.face(side, line), lo = Math.min(a, b), hi = Math.max(a, b);
  if (top > 4) {
    if (ground === "glass") { f.rect(m.b.panel, lo, hi, 0.05, 2.8, LIGHT, 0.015); f.glaze(lo + 0.3, hi - 0.3, 0.3, 2.7, { panes: Math.round((hi - lo) / 1.5), frame: TEAL, glass: GROUND, rim: 0.05 }); }
    else mixed(f, lo, hi, 0.25, 2.8, LIGHT, ground === "plain" ? [] : ground, { glass: GROUND });
  }
  if (top > 7) mixed(f, lo, hi, 5.1, 6.75, LIGHT, runs(lo, hi, 5.2 + seed % 3 * 0.3, 2.5, 0.6 + seed % 4 * 0.4));
  if (top > 11) mixed(f, lo, hi, 9.2, 10.8, LIGHT, runs(lo, hi, 5.6 - seed % 2 * 0.5, 2.5, 1.1 + seed % 3 * 0.5));
  f.box(m.b.trim, lo, hi, top - 0.05, top + 0.22, 0.12, DARK);
}

/** A glazed street: `outer` is its springing line and `inner` the foot of the wall that carries its crown. */
function vault(m: North, outer: number, inner: number, z0: number, z1: number, ducts: number[], base: (z: number) => number, solid: [number, number, number][]): void {
  const { b } = m, way = Math.sign(inner - outer), wide = Math.abs(inner - outer), rise = DC.street - DC.spring, N = 7;
  const at = (i: number, out = 0): [number, number] => { const a = i / N * Math.PI / 2; return [outer + way * (wide - (wide + out) * Math.cos(a)), DC.spring + (rise + out) * Math.sin(a)]; };
  const quad = (x: number, y: number, u: number, v: number, za: number, zb: number, acc: typeof b.glass, col: typeof VAULT) => { const c = [m.p(x, y, za), m.p(x, y, zb), m.p(u, v, zb), m.p(u, v, za)] as const; if (way > 0) acc.quad(c[0], c[1], c[2], c[3], col, 1, 1); else acc.quad(c[3], c[2], c[1], c[0], col, 1, 1); };
  const bays = Math.round((z1 - z0) / 2.6);
  for (let i = 0; i < N; i++) {
    const [x, y] = at(i), [u, v] = at(i + 1);
    for (let z = z0; z < z1 - 0.1; z += (z1 - z0) / 8) quad(x, y, u, v, z, z + (z1 - z0) / 8, b.glass, VAULT);
    const [p, q] = at(i, 0.06), [r, s] = at(i + 1, 0.06);
    for (let k = 0; k <= bays; k++) { const z = z0 + (z1 - z0) * k / bays; quad(p, q, r, s, Math.max(z0, z - 0.05), Math.min(z1, z + 0.05), b.trim, RIB); }
    // Thin purlins
    quad(p, q, p + (r - p) * 0.09, q + (s - q) * 0.09, z0, z1, b.trim, RIB);
    // Dark panels beside the entrance
    for (const z of [-125.4, -100.6]) if (z > z0 && z < z1) quad(p, q, r, s, z - 0.85, z + 0.85, b.trim, DARK);
  }
  // Round ends of the vault, glazed down to the ground
  for (const [z, side] of [[z0, "N"], [z1, "S"]] as const) {
    const f = m.face(side, z), lo = Math.min(outer, inner), hi = Math.max(outer, inner);
    f.box(b.panel, lo, hi, -1.4, 0.2, 0.05, SAND); // Down into the lawn, which lies lower than the floor
    f.glaze(lo + 0.05, hi - 0.05, 0.2, DC.spring, { ...pale, panes: 4, bars: [2.9, 5, 6.9, 8.9, 10.9], glass: VAULT });
    for (let i = 0; i < N; i++) { const [x, y] = at(i), [u, v] = at(i + 1), p = side === "N" ? z - 0.03 : z + 0.03, c = [m.p(x, DC.spring, p), m.p(u, DC.spring, p), m.p(u, v, p), m.p(x, y, p)] as const; if (way > 0 === (side === "S")) b.glass.quad(c[0], c[1], c[2], c[3], VAULT, 1, 1); else b.glass.quad(c[3], c[2], c[1], c[0], VAULT, 1, 1); }
    for (const t of [0.33, 0.66]) { const x = outer + way * wide * t, y = DC.spring + rise * Math.sqrt(1 - (1 - t) ** 2); f.box(b.trim, x - 0.05, x + 0.05, DC.spring, y, 0.08, RIB); }
  }
  // The outer wall above whatever leans on it
  const f = m.face(way > 0 ? "W" : "E", outer);
  let z = z0;
  for (const [a, c, y] of [...solid, [z1, z1, 0] as [number, number, number]]) {
    if (a > z + 0.3) f.glaze(z + 0.05, a - 0.05, 0.2, DC.spring, { ...pale, panes: Math.max(1, Math.round((a - z) / 1.7)), bars: [2.9, 5, 6.9, 8.9, 10.9], glass: VAULT });
    if (c > a && y < DC.spring - 0.5) f.glaze(a + 0.05, c - 0.05, y + 0.25, DC.spring, { ...pale, panes: Math.max(1, Math.round((c - a) / 1.7)), bars: [6.9, 8.9, 10.9].filter(q => q > y + 0.6), glass: VAULT });
    z = c;
  }
  for (const d of ducts) {
    const line: [number, number, number][] = [[outer - way * 0.75, base(d), d]]; for (let i = 0; i <= 10; i++) { const a = i / 10 * Math.PI / 2; line.push([outer + way * (wide - (wide + 0.75) * Math.cos(a)), DC.spring + (rise + 0.7) * Math.sin(a), d]); }
    line.push([inner + way * 1.2, DC.street + 0.7, d]);
    m.tube(line, 0.62, DUCT, 8);
    m.box(b.panel, [Math.min(inner + way * 0.4, inner + way * 4.2), d - 0.75, Math.max(inner + way * 0.4, inner + way * 4.2), d + 0.75], DC.street, DC.street + 1.15, COWL, { roof: COWL });
  }
}

export function buildDavis(m: North): void {
  const { b } = m, P = b.panel, flat = { roof: ROOFING, coping: DARK, rise: 0.22 }, deep = -1.2;
  const [cx0, cz0, cx1, cz1] = DC.core;
  // Middle of the building, its two taller sides and the hall between them
  m.box(P, DC.core, deep, DC.spring, SAND, { ...flat, skip: "EW" });
  for (const s of DC.spines) m.box(P, s, DC.spring - 0.1, DC.plant, TEAL, flat);
  m.box(P, DC.loft, DC.spring - 0.1, DC.plant + 0.2, TEAL, { ...flat, skip: "EW" });
  for (const side of ["N", "S"] as const) m.face(side, side === "N" ? DC.loft[1] : DC.loft[3]).glaze(DC.loft[0] + 1, DC.loft[2] - 1, 13.2, 17, { panes: 9, bars: [15.1], glass: VAULT, frame: DARK });
  for (const side of ["N", "S"] as const) {
    const line = side === "N" ? cz0 : cz1, f = m.face(side, line);
    storeys(m, side, line, cx0, cx1, DC.spring, side === "N" ? 1 : 2, side === "N" ? "glass" : runs(cx0, cx1, 5, 3.8, 0.8));
    for (const [p, q] of [[cx0, cx0 + 3.2], [cx1 - 3.2, cx1]]) f.box(P, p, q, 11.7, 17.9, 0.5, DARK);
    for (const [p, q] of [[cx0 + 3.6, cx0 + 6], [cx1 - 6, cx1 - 3.6]]) f.rect(P, p, q, 13.1, 17, DEEP, 0.03);
  }

  // Wings
  m.box(P, DC.northWest, deep, DC.top, SAND, { ...flat, skip: "E" }); m.solid(P, DC.tail, deep, DC.top + 4, SAND, flat); m.box(P, DC.northEast, deep, DC.top, SAND, { ...flat, skip: "W" });
  storeys(m, "N", DC.northWest[1], 145, 195, DC.top, 3, "glass"); storeys(m, "N", DC.northWest[1], 128.8, 145, DC.top, 4, [[139, 141.6], [134.6, 135.6]]);
  storeys(m, "S", DC.northWest[3], 145.1, 195, DC.top, 5, "glass"); storeys(m, "N", DC.northEast[1], 237.6, 258.1, DC.top, 2, "glass"); storeys(m, "S", DC.northEast[3], 237.6, 258.1, DC.top, 6, "glass");
  storeys(m, "E", DC.northEast[2], -156.1, -144.3, DC.top, 1, [[-155.4, -153], [-147.6, -145]]);
  { const f = m.face("S", -143.8); f.glaze(137.3, 144.8, 0.2, 9, { panes: 6, frame: TEAL, glass: GROUND, bars: [3, 6] }); f.rect(b.trim, 137.3, 144.9, 14.2, 15.2, DARK, 0.04); }
  for (const [list, side, x] of [[DC.west, "W", DC.west[0][0]], [DC.east, "E", DC.east[0][2]]] as const) list.forEach(([a, z0, c, z1, y], i) => {
    m.box(P, [a, z0, c, z1], deep, y, SAND, flat);
    storeys(m, side, x, z0 + 0.05, z1 - 0.05, y, i + (side === "W" ? 1 : 4), y > 12 ? runs(z0, z1, side === "W" ? 4.6 : 11, side === "W" ? 2.6 : 5.6, 1) : i === 1 ? runs(z0, z1, 5, 3.2, 1) : side === "E" ? [[z0 + 1.5, z0 + 5.4], [z1 - 5, z1 - 1.4]] : runs(z0, z1, 1.4, 1.25, 0.8));
  });
  storeys(m, "S", DC.west[0][3], 183.45, 195, DC.top, 3, [[185.2, 188.8]]); storeys(m, "S", DC.east[0][3], 237.6, 249.55, DC.top, 5, [[244, 247.6]]);
  for (const list of [DC.west, DC.east]) storeys(m, "N", list[2][1], list[2][0] + 0.05, list[2][2] - 0.05, 4.4, 1, []);
  for (const list of [DC.west, DC.east]) for (const [a, z0, c, , y] of list.slice(0, 2)) m.face("N", z0).box(b.trim, a, c, y - 0.05, y + 0.22, 0.12, DARK);

  // Lecture halls: ribbed white walls under a teal roof that climbs to the street, and red frames across it
  DC.halls.forEach((ring, i) => {
    const west = i === 0, [low, , , ] = ring, way = west ? 1 : -1, inner = ring[1][0], height = (x: number) => 4.3 + 2 * Math.abs(x - low[0]) / Math.abs(inner - low[0]);
    const wall = (p: number[], q: number[]) => { const [u, v] = west ? [p, q] : [q, p]; P.quad(m.p(u[0], deep, u[1]), m.p(v[0], deep, v[1]), m.p(v[0], height(v[0]), v[1]), m.p(u[0], height(u[0]), u[1]), WHITEWASH, 4, 1); };
    // Corners run from the outer north round the inner side to the outer south
    wall(ring[1], ring[0]); wall(ring[0], ring[3]); wall(ring[3], ring[2]); wall(ring[2], ring[1]);
    const top = ring.map(([x, z], k): [number, number] => [x + way * (k === 0 || k === 3 ? -0.3 : 0), z + (k < 2 ? -0.3 : 0.3)]), n = 14;
    const edge = (x: number, side: 0 | 1) => { const [p, q] = side ? [top[3], top[2]] : [top[0], top[1]]; return p[1] + (q[1] - p[1]) * (x - p[0]) / (q[0] - p[0]); };
    for (let k = 0; k < n; k++) {
      const x0 = top[0][0] + (top[1][0] - top[0][0]) * k / n, x1 = top[0][0] + (top[1][0] - top[0][0]) * (k + 1) / n, y0 = height(x0) + 0.12, y1 = height(x1) + 0.12, c = [m.p(x0, y0, edge(x0, 1)), m.p(x1, y1, edge(x1, 1)), m.p(x1, y1, edge(x1, 0)), m.p(x0, y0, edge(x0, 0))] as const, tint = DUCT.clone().multiplyScalar(k % 2 ? 1.12 : 0.96);
      if (west) b.roof.quad(c[0], c[1], c[2], c[3], tint); else b.roof.quad(c[3], c[2], c[1], c[0], tint);
      // A fascia closes the edge of the roof
      for (const side of [0, 1] as const) { const f = [m.p(x0, y0 - 0.3, edge(x0, side)), m.p(x1, y1 - 0.3, edge(x1, side)), m.p(x1, y1, edge(x1, side)), m.p(x0, y0, edge(x0, side))] as const; if (west === (side === 1)) b.trim.quad(f[0], f[1], f[2], f[3], TEAL); else b.trim.quad(f[3], f[2], f[1], f[0], TEAL); }
    }
    { const f = m.face(west ? "W" : "E", top[0][0]); f.rect(b.trim, top[0][1], top[3][1], height(top[0][0]) - 0.18, height(top[0][0]) + 0.13, TEAL, 0); f.rect(b.trim, (top[0][1] + top[3][1]) / 2 - 1, (top[0][1] + top[3][1]) / 2 + 1, 0.1, 2.2, color(0xc9c0a4), 0.33 - 0.6 + 0.3); }
    for (const x of west ? [178.6, 184.7, 189.8] : [242.1, 246.9, 252.4]) {
      const y = height(x) + 0.75, n0 = edge(x, 0) - 0.55, s0 = edge(x, 1) + 0.55;
      m.box(b.trim, [x - 0.24, n0, x + 0.24, s0], y - 0.4, y + 0.4, RED, { roof: RED, under: RED });
      for (const z of [n0, s0]) { m.post(x, z, -0.4, y + 0.75, 0.27, RED, 8); m.post(x, z, -0.4, 0.2, 0.42, COWL, 8); }
    }
  });
  for (const [a, z0, c, z1] of DC.links) { m.box(P, [a, z0, c, z1], deep, 4.8, DEEP, flat); }

  const bearing = (z: number) => z < -144 ? DC.top : z < -116 ? 4.7 : z < -91 ? 4.3 : z < -76 ? 8.3 : DC.top;
  vault(m, 195, 200.2, -156.4, -36.2, DUCTS, bearing, [[-156.4, -144.2, 12.6], [-140.7, -116.5, 4.8], [-101.8, -91, 4.4], [-91, -75.8, 8.4], [-75.8, -36.2, 12.6]]);
  vault(m, 237.6, 232.2, -156.4, -36.2, DUCTS, bearing, [[-156.2, -144.2, 12.6], [-140.7, -116.5, 4.8], [-101.8, -87.2, 4.4], [-87.2, -76.2, 8.4], [-76.2, -36.2, 12.6]]);

  // Red porches in the middle of both streets, with masts beside them
  for (const [i, [a, z0, c, z1]] of DC.porches.entries()) {
    const west = i === 0, f = m.face(west ? "W" : "E", west ? 195 : 237.6), out = 3.6;
    f.glaze(z0 + 0.4, z1 - 0.4, 0.15, 2.4, { panes: 4, frame: DARK, rim: 0.1, out: 0.02 });
    m.box(b.trim, [west ? 195 - out : a, z0 - 0.3, west ? c : 237.6 + out, z1 + 0.3], 2.45, 2.75, RED, { roof: RED, under: DARK });
    const x = west ? 195 - out + 0.2 : 237.6 + out - 0.2, root = west ? 194.9 : 237.7;
    for (const z of [z0 - 0.1, z1 + 0.1]) { m.post(x, z, -0.3, 2.5, 0.11, RED, 8); m.tube([[x, 2.75, z], [root, 4.4, z]], 0.06, RED, 5); }
    for (const [z, h, dx] of [[z1 + 0.9, 7.4, 0.8], [z1 + 2.7, 9.9, 0.4]]) m.post(west ? 195 - out + dx : 237.6 + out - dx, z, -0.4, h, 0.17, RED, 8);
  }
  for (const x of [200.7, 231.8]) m.post(x, -157, -0.3, 9.4, 0.16, RED, 8);
  m.doors("r8765264", (f, at, y, { width, face }) => { if (face === "N") portal(f, at, y, width, { h: 2.3, over: 0.7, deep: 1.1 }); else if (face === "S") portal(f, at, y, width, { h: 2.2, over: 0.3 }); });
  // Loading platform on the west side
  m.box(b.panel, [180.6, -76, 183.4, -64], -0.8, 0.45, color(0xa8a297), { roof: color(0xa8a297) });
  for (const z of [-73, -68.6]) m.face("W", 183.4).door(z, 0.45, 2, { glass: 0, h: 2.2, col: color(0xb9b2a2) });

  bridges(m); annex(m);
}

/** The glazed bridge to the annex, and the bridge to Chemistry 2 on red frames. */
function bridges(m: North): void {
  const { b } = m;
  {
    const [x0, z0, x1, z1] = DC_BRIDGE;
    m.box(b.panel, DC_BRIDGE, 4, 12, SAND, { roof: ROOFING, under: SAND, skip: "NS" });
    m.face("E", x1).glaze(z0, z1, 4.5, 11.8, { panes: 14, bars: [6.4, 8.05, 10], frame: TEAL, glass: VAULT }); for (const y of [4, 7.9, 11.7]) for (const side of ["E", "W"] as const) m.face(side, side === "E" ? x1 : x0).box(b.trim, z0, z1, y, y + 0.45, 0.1, DEEP);
    mixed(m.face("W", x0), z0, z1, 5.2, 7, LIGHT, [[z0 + 0.6, z0 + 3.6], [z1 - 4, z1 - 1]]); mixed(m.face("W", x0), z0, z1, 9.2, 10.8, LIGHT, [[z0 + 0.6, z0 + 3.6]]);
    for (const z of [-31.4, -15]) { for (const x of [x0 - 0.35, x1 + 0.35]) { m.post(x, z, -0.5, 12.2, 0.17, RED, 8); m.post(x, z, -0.5, 0.25, 0.4, COWL, 8); } m.box(b.trim, [x0 - 0.4, z - 0.16, x1 + 0.4, z + 0.16], 3.6, 3.95, RED, { roof: RED, under: RED }); }
    for (const x of [x0 - 0.38, x1 + 0.38]) for (const [p, q] of [[4.4, 11.6], [11.6, 4.4]]) m.tube([[x, p, -31.4], [x, q, -15]], 0.035, RED, 4);
  }
  const [x0, z0, x1, z1] = C2_BRIDGE;
  m.box(b.panel, C2_BRIDGE, 4.7, 8.6, SAND, { roof: ROOFING, coping: DARK, under: SAND, skip: "EW" });
  for (const side of ["N", "S"] as const) { const f = m.face(side, side === "N" ? z0 : z1); f.glaze(x0 + 5, x1 - 0.4, 6, 7.2, { panes: 14, frame: TEAL, glass: VAULT }); f.box(b.trim, x0, x1, 4.6, 4.95, 0.1, DEEP); }
  // The first southern post stands under the bridge, clear of the wall of Chemistry 2
  for (const x of [160.2, 170, 179.8]) { for (const z of [z0 - 0.4, x < 161 ? z1 - 0.7 : z1 + 0.4]) { m.post(x, z, -0.5, z > z0 && z < z1 ? 4.65 : 8.9, 0.17, RED, 8); m.post(x, z, -0.5, 0.25, 0.4, COWL, 8); } m.box(b.trim, [x - 0.16, z0 - 0.4, x + 0.16, z1 + 0.4], 4.3, 4.65, RED, { roof: RED, under: RED }); }
  for (const z of [z0 - 0.4, z1 + 0.4]) for (const x of [160.2, 170]) for (const [p, q] of [[4.8, 8.5], [8.5, 4.8]]) m.tube([[x, p, z], [x + 9.8, q, z]], 0.03, RED, 4);
}

/** The block south of the drive with the end of the eastern street. */
function annex(m: North): void {
  const { b } = m, P = b.panel, deep = -1.6, flat = { roof: ROOFING, coping: DARK, rise: 0.22 }, { west, plant, street, east, link } = ANNEX;
  m.box(P, west, deep, 13.6, SAND, flat); m.box(P, plant, deep, DC.plant, TEAL, { ...flat, skip: "" }); m.box(P, east, deep, 12.6, SAND, flat); m.box(P, link, 5, 8.6, SAND, { ...flat, under: SAND });
  for (const [side, z] of [["N", plant[1]], ["S", plant[3]]] as const) { const f = m.face(side, z); f.rect(P, plant[0], plant[2], deep, 13.4, SAND, 0.02); f.box(P, plant[2] - 3.4, plant[2], 12.2, 17.6, 0.45, DARK); if (side === "S") { mixed(f, plant[0], 229.4, 5.1, 6.75, LIGHT, []); mixed(f, plant[0], 229.4, 9.2, 10.8, LIGHT, [[226.2, 228.4]]); } }
  const w = m.face("W", west[0]), z0 = west[1], z1 = west[3];
  f3(w, z0, z1); mixed(w, z0, z1, 5.1, 6.7, LIGHT, [[-3, 2], [6, 9.6]]); w.rect(P, z0, z1, 0.3, 2.6, LIGHT, 0.012); w.glaze(-1.2, 3.2, 0.35, 2.5, { panes: 4, glass: VAULT }); w.glaze(11, 13, 4.3, 7, { panes: 2, frame: LIGHT });
  const n = m.face("N", west[1]); f3(n, west[0], west[2]); mixed(n, west[0], west[2], 5.1, 6.7, LIGHT, []); n.glaze(221.4, 225.6, 0.4, 2.6, { panes: 4, glass: VAULT });
  storeys(m, "S", west[3], west[0], west[2], 12.4, 3, [[220.4, 222.8], [225, 225.7]]);
  storeys(m, "N", east[1], east[0], east[2], 12.6, 2, [[239, 244.8]]); storeys(m, "S", east[3], east[0], east[2], 12.6, 4, [[241, 243.6], [246, 248.6]]); storeys(m, "E", east[2], east[1], east[3], 12.6, 5, runs(east[1], east[3], 5.4, 2.5, 3));
  vault(m, street[2], street[0], street[1], street[3], [-11.2, 18.2], () => 12.5, [[street[1], street[3], 12.6]]);
  for (const x of [252.8]) { m.post(x, 19.3, -0.6, 5.1, 0.2, RED, 8); }
  function f3(f: ReturnType<North["face"]>, a: number, c: number): void { f.glaze(a + 0.2, c - 0.2, 10, 11.1, { panes: Math.round((c - a) / 1.3), glass: DARK, frame: SAND, rim: 0.04 }); f.box(b.trim, a, c, 13.5, 13.85, 0.12, DARK); }
}
