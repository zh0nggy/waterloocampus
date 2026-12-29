import type { Vec2 } from "@wc/shared";
import { M4, SHAFT } from "../a16Plans";
import { DARK, STEEL } from "./a04Walls";
import { color } from "./a05Shell";
import type { Box } from "./a14Kit";
import { GREY, North, SLATE } from "./a16Kit";

// Mathematics 4 under construction, with its crane and yard (A16).

const SHEATH = color(0xdcdcd8), BRICK = color(0x94573f), RUST = color(0x9a4f33), CORE = color(0xc9b492), TARP = color(0xd9502b), SLAB = color(0xbfb8ab), COLUMN = color(0xd0c6b4), YELLOW = color(0xe0a031), GREEN = color(0x3f8a3f), SHADE = color(0x4b4743), WHITE = color(0xe9e8e2), ROOF = color(0xcdb48c);

export function buildMaths4(m: North): void {
  const { b } = m, R = M4.roof, D = M4.deck, [cx0, cz0, cx1, cz1] = M4.canopy, open = { roof: SLAB, under: RUST };
  // Two finished storeys under white boards, standing on columns over open floors
  m.solid(b.panel, M4.upper, D + 0.5, R, SHEATH, { roof: ROOF, coping: GREY, rise: 0.3 }); m.solid(b.trim, M4.upper, D, D + 0.5, RUST, { roof: null, under: SHADE });
  const n = m.face("N", -173.2), w = m.face("W", 89.6), s = m.face("S", -136.2), s2 = m.face("S", -141.4), e = m.face("E", 173), hole = { panes: 1, frame: SLATE, glass: SHADE, rim: 0.06, out: 0.03 };
  for (const y of [15.2, 19.3]) {
    n.row(Array.from({ length: 27 }, (_, i) => 91.6 + i * 3.1).filter(x => x < 151.4 || x > 157.6), 1.05, [y], 1.55, hole); w.row([-171, -166.8, -162.4, -159.2, -156, -150.6, -146.6], 1.05, [y], 1.55, hole);
    s.row(Array.from({ length: 23 }, (_, i) => 101.8 + i * 3.3).filter(x => x < 110.4 || x > 120.6 && (y > 18 ? x < 158 : x < 148)), 1.05, [y], 1.55, hole); e.row([-171.2, -168.4], 1.05, [y], 1.55, hole);
  }
  /** Frame that is still open: dark inside, with the floor and slim studs in front. */
  const bay = (f: typeof n, p: number, q: number, y0: number, y1: number, col = SHADE, step = 1.6) => { f.rect(b.panel, p, q, y0, y1, col, 0.04); for (let x = p; x <= q + 0.01; x += step) f.box(b.trim, x - 0.06, x + 0.06, y0, y1, 0.14, GREY); for (const y of [y0, 17.8, y1 - 0.25]) if (y >= y0 && y < y1) f.box(b.trim, p, q, y, y + 0.3, 0.2, RUST); f.box(b.trim, p, q, y0 + 1.2, y0 + 1.27, 0.18, YELLOW); };
  bay(n, 152, 156.6, D + 0.5, R - 0.3); bay(s, 111, 119.9, D + 0.5, R - 0.3); bay(s, 149, 172.9, D + 0.5, 17.8); bay(s, 159, 172.9, 17.8, R - 0.3); bay(s2, 89.8, 99.7, D + 0.5, R - 0.3, SHADE, 3.2); bay(e, -164.6, -136.4, D + 0.5, R - 0.3); e.rect(b.panel, -156, -148, D + 0.8, 17.8, CORE, 0.05); w.rect(b.trim, -173.1, -141.5, 17.9, 18, GREY, 0.03); n.rect(b.trim, 89.7, 172.9, 17.9, 18, GREY, 0.03);
  for (const [x, z, a, c] of [[94, -162, 3, 5], [117, -156.6, 3, 2.6], [125, -155.6, 2.6, 2.6], [162, -154, 4, 6]]) m.box(b.panel, [x - a / 2, z - c / 2, x + a / 2, z + c / 2], R, R + 0.7, WHITE, { roof: WHITE }); m.box(b.trim, [114, -165.6, 120, -158.4], R, R + 0.1, DARK, { roof: DARK });
  for (const [x, z] of M4.columns) m.post(x, z, -0.6, D + 0.1, 0.34, COLUMN, 10);
  m.box(b.panel, [90.4, -172.8, 173, -136.6], M4.second - 0.45, M4.second, RUST, open); m.box(b.panel, [108, -172.8, 173, -136.6], M4.first - 0.45, M4.first, RUST, open);
  for (const y of [M4.second, M4.first]) { const from = y > 6 ? 90.4 : 108; for (const h of [0.55, 1.05]) { for (const z of [-172.7, -136.7]) m.tube([[from, y + h, z], [cx1 - 1, y + h, z]].map(([x, q, v]) => [Math.min(x, z > -150 ? 173 : 192), q, v]) as [number, number, number][], 0.035, RUST, 4); m.tube([[from + 0.1, y + h, -172.7], [from + 0.1, y + h, -136.7]], 0.035, RUST, 4); } for (let x = from; x <= 192; x += 3) for (const z of x > 173 ? [-172.7] : [-172.7, -136.7]) m.post(x, z, y, y + 1.08, 0.03, RUST, 4); }
  // Boards with tall openings on the third floor, cores, and tarpaulins round the lower west end
  m.box(b.panel, [109.4, -172.6, 171.6, -172.35], M4.second, D, SHEATH, { roof: null }); for (let i = 0; i < 14; i++) for (const f of [m.face("N", -172.6), m.face("S", -172.35)]) f.glaze(110.4 + i * 4.4, 112.7 + i * 4.4, 9.6, 12.9, { panes: 1, glass: SHADE, frame: GREY, rim: 0.05 });
  for (const c of [[111.4, -166, 119.4, -157], [99.2, -170, 105, -158], [154, -158, 158.6, -149]] as Box[]) m.box(b.panel, c, -0.8, D, CORE, { roof: null }); m.box(b.panel, [93.4, -171.2, 106.6, -170.8], -0.6, 8.35, SHADE, { roof: null });
  for (const [f, p, q] of [[m.face("S", -156.4), 91.8, 105.2], [m.face("W", 91.4), -170, -156.6], [m.face("N", -170.2), 91.6, 93.2]] as const) { f.box(b.siding, p, q, 0.3, 8.2, 0.12, TARP); for (let x = p + 1.4; x < q; x += 1.7) f.box(b.siding, x, x + 0.12, 0.3, 8.2, 0.2, TARP); } m.box(b.siding, [91.5, -170.1, 105.1, -156.5], 0.2, 8.3, TARP, { roof: null, skip: "NE" });
  // Steel canopy at the east end over two decks and a stair
  m.box(b.trim, M4.canopy, 12.1, 12.6, GREY, { roof: GREY, under: GREY }); for (let x = cx0 + 1; x < cx1; x += 2.4) m.box(b.trim, [x, cz0 + 0.1, x + 0.25, cz1 - 0.1], 11.6, 12.1, STEEL, { roof: null, under: STEEL });
  for (const x of [180.6, 191.8]) for (const z of [-171.8, -165, -158]) m.box(b.trim, [x - 0.14, z - 0.14, x + 0.14, z + 0.14], -0.6, 12, STEEL, { roof: null });
  m.box(b.panel, [173, cz0 + 0.2, 192, -161], M4.second - 0.45, M4.second, RUST, open); m.box(b.panel, [173, cz0 + 0.2, 192.6, cz1 + 0.4], M4.first - 0.45, M4.first, RUST, open);
  for (const y of [M4.second, M4.first]) for (const h of [0.55, 1.05]) m.tube([[192, y + h, cz0 + 0.3], [192, y + h, y > 6 ? -161.1 : cz1 + 0.3]], 0.035, RUST, 4);
  m.face("S", -161).box(b.siding, 174, 191, 6.8, 8.2, 0.1, TARP); m.face("N", cz0 + 0.2).box(b.siding, 175, 191, 7, 8.2, 0.1, TARP);
  for (let i = 0; i < 24; i++) { const x = 177 + i * 0.37, y = M4.first - (i + 1) * 0.175; m.box(b.panel, [x, -169.6, x + 0.38, -167.2], y - 0.3, y, CORE, { roof: CORE, under: CORE }); } for (const z of [-169.6, -167.2]) m.tube([[177, 5.3, z], [186, 1.1, z]], 0.035, DARK, 4);

  // Glazed bridge that climbs to Mathematics 3, on two piers
  { const [a, z0, c, z1] = M4.bridge, y = (z: number, h: number) => h + (z1 - z) / (z1 - z0) * 0.9, quad = (acc: typeof b.panel, p: [number, number, number], q: [number, number, number], r: [number, number, number], t: [number, number, number], col: typeof GREY) => acc.quad(m.p(...p), m.p(...q), m.p(...r), m.p(...t), col, 1, 1);
    for (const [x, u, v] of [[a, z0, z1], [c, z1, z0]] as const) { for (const [acc, h0, h1, col] of [[b.panel, 8.2, 9.2, SLAB], [b.glass, 9.2, 11.9, STEEL], [b.trim, 11.9, 12.5, GREY]] as const) quad(acc, [x, y(u, h0), u], [x, y(v, h0), v], [x, y(v, h1), v], [x, y(u, h1), u], col); const o = x === a ? -0.05 : 0.05; for (let i = 0; i <= 12; i++) { const z = z0 + (z1 - z0) * i / 12; m.box(b.trim, [x + o - 0.05, z - 0.05, x + o + 0.05, z + 0.05], y(z, 9.2), y(z, 11.9), SLATE, { roof: null }); } for (const h of [9.2, 10.5, 11.9]) m.tube([[x + o, y(z0, h), z0], [x + o, y(z1, h), z1]], 0.05, SLATE, 4); }
    quad(b.roof, [a, y(z1, 12.5), z1], [c, y(z1, 12.5), z1], [c, y(z0, 12.5), z0], [a, y(z0, 12.5), z0], SLAB); quad(b.panel, [a, y(z0, 8.2), z0], [c, y(z0, 8.2), z0], [c, y(z1, 8.2), z1], [a, y(z1, 8.2), z1], SLAB);
    for (const [z, h] of [[-194.8, 9.1], [-175.4, 8.3]]) m.post(98.3, z, -0.8, h, 0.6, SLAB, 12); }

  // Lattice of the hoist and of the tower crane, whose jib swings over the yard
  const lattice = (x: number, z: number, half: number, y0: number, y1: number, step: number, col = SLATE) => {
    const at = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]): Vec2 => [x + u * half, z + v * half]);
    for (const [u, v] of at) m.box(b.trim, [u - 0.09, v - 0.09, u + 0.09, v + 0.09], y0, y1, col, { roof: null });
    for (let y = y0, i = 0; y < y1 - 0.1; y += step, i++) for (let k = 0; k < 4; k++) { const p = at[k], q = at[(k + 1) % 4], up = Math.min(y1, y + step); m.tube(i % 2 ? [[p[0], y, p[1]], [q[0], up, q[1]]] : [[q[0], y, q[1]], [p[0], up, p[1]]], 0.05, col, 3); m.tube([[p[0], up, p[1]], [q[0], up, q[1]]], 0.045, col, 3); }
  };
  lattice(112, -135, 0.8, -0.5, 24, 1.6); lattice(M4.crane[0], M4.crane[1], 0.95, -0.5, 41, 2, DARK);
  { const [x, z] = M4.crane, u: Vec2 = [-19 / 62.9, 60 / 62.9], v: Vec2 = [-u[1], u[0]], p = (s: number, side: number, y: number): [number, number, number] => [x + u[0] * s + v[0] * side, y, z + u[1] * s + v[1] * side], TOP = 42.2, L = 62;
    m.box(b.trim, [x - 1.4, z - 1.4, x + 1.4, z + 1.4], 41, 41.8, DARK, { roof: DARK, under: DARK }); m.box(b.panel, [x + 1.2, z - 1, x + 2.8, z + 1.2], 40.2, 42.4, WHITE, { roof: WHITE, under: WHITE });
    for (const [s, side, y] of [[0, -0.8, 0], [0, 0.8, 0], [0, 0, 1.4]]) m.tube([p(s, side, TOP + y), p(L, side, TOP + y)], 0.09, STEEL, 4);
    for (let s = 0; s < L; s += 2) { m.tube([p(s, -0.8, TOP), p(s + 1, 0, TOP + 1.4), p(s + 2, -0.8, TOP)], 0.045, STEEL, 3); m.tube([p(s, 0.8, TOP), p(s + 1, 0, TOP + 1.4), p(s + 2, 0.8, TOP)], 0.045, STEEL, 3); m.tube([p(s, -0.8, TOP), p(s, 0.8, TOP)], 0.045, STEEL, 3); }
    for (const side of [-0.8, 0.8]) m.tube([p(0, side, TOP), p(-22, side, TOP)], 0.1, STEEL, 4); for (let s = 0; s > -22; s -= 2) m.tube([p(s, -0.8, TOP), p(s - 2, 0.8, TOP)], 0.05, STEEL, 3);
    for (const [s0, s1, y0, y1, col] of [[-22, -18, 40.4, 43.6, SLAB], [-15, -11, 42.2, 43.6, SLATE], [-9.5, -5, 42.2, 42.7, DARK]] as const) { const q = [p(s0, -1, 0), p(s1, -1, 0), p(s1, 1, 0), p(s0, 1, 0)].map(([a, , c]): Vec2 => [a, c]); m.solid(b.panel, q, y0, y1, col, { roof: col, under: col }); }
    lattice(x, z, 0.5, 41.8, 47, 1.7, STEEL); for (const s of [L * 0.62, -19]) m.tube([p(0, 0, 47), p(s, 0, s > 0 ? TOP + 1.4 : TOP)], 0.05, DARK, 3); m.tube([p(44, 0, TOP), p(44, 0, 17)], 0.035, DARK, 3); { const [a, , c] = p(44, 0, 0); m.box(b.trim, [a - 0.3, c - 0.3, a + 0.3, c + 0.3], 15.8, 17, YELLOW, { roof: YELLOW, under: YELLOW }); } }

  // Yard: material, site offices and machines
  const g = (x: number, z: number) => m.ground(x, z), crate = (x0: number, z0: number, x1: number, z1: number, h: number, col: typeof GREY, up = 0) => { const y = Math.min(g(x0, z0), g(x1, z1), g(x0, z1), g(x1, z0)); m.box(b.panel, [x0, z0, x1, z1], y - 0.15 + up, y + h + up, col, { roof: col, under: up ? col : undefined }); };
  for (const [x, col] of [[122.6, SLAB], [125.2, YELLOW], [127.8, GREEN], [130.4, CORE], [133, WHITE], [135.6, CORE]] as const) crate(x - 1.05, -111.4, x + 1.35, -108.3, 2.1, col); for (const x of [126.4, 130.5, 134.6]) crate(x - 1.9, -113.6, x + 1.9, -111.1, 2.6, TARP);
  crate(148.2, -113.4, 154.4, -110.8, 2.4, TARP); crate(148.2, -110.7, 154.4, -108.8, 1.4, SLATE);
  for (const [x, z, a, c, h, col] of [[142.6, -114.6, 5, 2.4, 0.9, WHITE], [158.6, -113.6, 4.8, 0.9, 0.7, WHITE], [162.4, -115, 2.4, 1, 0.7, WHITE], [143, -131, 4.2, 1.6, 0.8, SLAB], [146, -120.6, 4, 1.4, 0.8, SLAB], [162, -128.2, 1.3, 2.6, 1, CORE], [166.6, -128.6, 1.6, 4, 1.1, CORE], [166, -122.4, 1.6, 3.6, 1, SLAB], [131, -133, 4.2, 1.1, 0.8, SLAB], [133.6, -121, 3, 2.4, 1.6, WHITE], [120.6, -125.4, 1.2, 2.4, 1.3, WHITE]] as const) crate(x - a / 2, z - c / 2, x + a / 2, z + c / 2, h, col);
  { const [x, z] = [151.4, -130.6], y = g(x, z); m.box(b.car, [x - 1, z - 2.2, x + 1, z + 1.6], y + 0.55, y + 1.5, YELLOW, { roof: YELLOW, under: DARK }); m.box(b.car, [x - 0.9, z - 0.6, x + 0.1, z + 1], y + 1.5, y + 2.5, SLATE, { roof: YELLOW }); m.tube([[x + 0.6, y + 1.9, z - 2], [x + 0.6, y + 1.2, z + 3.6]], 0.16, YELLOW, 6); for (const u of [-0.95, 0.95]) for (const v of [-1.5, 1.1]) m.box(b.trim, [x + u - 0.2, z + v - 0.5, x + u + 0.2, z + v + 0.5], y - 0.02, y + 1, DARK, { roof: DARK }); }
  { const [x, z] = [87.2, -161], y = g(x, z); m.box(b.car, [x - 0.9, z - 1.8, x + 0.9, z + 1.8], y + 0.4, y + 1.2, TARP, { roof: TARP, under: DARK }); m.tube([[x, y + 1.2, z + 1.4], [x, y + 2.2, z - 3.4], [x, y + 1.6, z - 5.6]], 0.13, TARP, 6); m.box(b.trim, [x - 0.8, z - 6.6, x + 0.8, z - 5.6], y + 0.7, y + 1.7, TARP, { roof: null, under: SLATE }); for (const v of [-1.2, 1.2]) m.box(b.trim, [x - 1.05, z + v - 0.45, x + 1.05, z + v + 0.45], y - 0.02, y + 0.85, DARK, { roof: DARK }); }
  m.solid(b.brick, SHAFT, g(71.4, -156.7) - 0.4, g(71.4, -156.7) + 7.7, BRICK, { roof: GREY });
  { const x0 = 187.2, x1 = 190.4, z0 = -171, z1 = -163, y = g(x0, z0); m.box(b.siding, [x0, z0, x1, z1], y + 0.35, y + 3.3, WHITE, { roof: GREY, under: DARK }); m.face("E", x1).row([-169.6, -168, -165], 1, [y + 1.4], 1, { panes: 2 }); { const n = m.face("N", z0); n.door(188.8, y + 0.4, 0.9, { col: SLATE, glass: 0, h: 2.1 }); n.box(b.trim, 188.2, 189.4, y - 0.2, y + 0.38, 0.5, DARK); n.box(b.trim, 188.2, 189.4, y - 0.2, y + 0.19, 0.85, DARK, 0.5); } for (const z of [-169.4, -164.6]) m.box(b.trim, [x0 + 0.3, z - 0.3, x1 - 0.3, z + 0.3], y - 0.2, y + 0.4, DARK, { roof: null }); }
  crate(183.4, -165, 186.6, -159.4, 2.5, GREEN); crate(174.4, -175, 179.4, -173.7, 1, WHITE); { const y = g(192.6, -173.6); m.box(b.siding, [191.2, -174.4, 194.2, -172.6], y + 0.5, y + 2.3, WHITE, { roof: WHITE, under: DARK }); m.box(b.trim, [192.3, -174.55, 193.2, -172.45], y - 0.02, y + 0.7, DARK, { roof: null }); }
}
