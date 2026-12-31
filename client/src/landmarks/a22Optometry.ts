import type { Vec2 } from "@wc/shared";
import { BLOCK, BLOCK_FOOT, COLUMNS, COURT_LEVEL, EYE, EYE_LOW, NORTH_BLOCK, NORTH_LOW, NORTH_UP, OCTAGON, OCTAGON_TOP, OPTOMETRY, rounded, SCHOOL_COURT, VALLEY, WING } from "../a22Plans";
import { UPPER } from "../a22Site";
import { DARK } from "./a04Walls";
import { addPrism } from "./a05Shell";
import type { Box, Face } from "./a14Kit";
import { band, CHESTNUT, COPE, DOVE, entrance, METAL, MIST, PEARL, PLINTH, RIBBON, ROOF, TIMBER, type Valley } from "./a22Kit";

// School of Optometry and Vision Science (A22): the brick block with the octagon
// on its roof, the lower block north of it, the glazed wing along Columbia Street,
// and the Waterloo Eye Institute at the drop-off loop.

const BASE = -5;
/** Outline of the roof that covers the wing, its limb and the lobby round the sunken court. */
const EAVES: Vec2[] = [[66.62, -516.82], [103.61, -516.82], [103.61, -510.28], [129.03, -510.28], [129.03, -517.46], [141.9, -517.46], [141.9, -488.64], [71, -488.64], [71, -510.04], [66.62, -510.04]];
const WING_WALLS: Vec2[] = [[66.87, -516.57], [103.61, -516.57], [103.61, -510.28], [129.03, -510.28], [129.03, -517.46], [141.64, -517.46], [141.64, -489.67], [71.32, -489.67], [71.32, -510.28], [66.87, -510.28]];

function wing(m: Valley): void {
  const { b } = m, clear = { frame: PEARL, glass: MIST }, { eaves, top } = WING;
  m.solid(b.panel, WING_WALLS, BASE, eaves + 0.02, PEARL, { roof: null });
  m.solid(b.trim, EAVES, eaves, top, PEARL, { roof: ROOF, under: PEARL });
  // Sunken court: a paved deck between the walls
  m.box(b.panel, SCHOOL_COURT, BASE, COURT_LEVEL, PLINTH, { roof: PLINTH, skip: "NSW" });
  m.box(b.panel, [SCHOOL_COURT[0], SCHOOL_COURT[1], 109.4, SCHOOL_COURT[1] + 1.25], BASE, UPPER - VALLEY + 0.1, PLINTH, { roof: PLINTH });
  // Fills the narrow corner between the end of the landing and the round brick wall
  m.box(b.panel, [108.85, SCHOOL_COURT[1] - 1.1, 109.4, SCHOOL_COURT[1] + 0.05], BASE, UPPER - VALLEY, PLINTH, { roof: PLINTH });
  const south = m.face("S", -489.67), first = 71.39, lines = [2.53, 3.91, 6.05];
  for (let i = 0; i < 11; i++) { const x = first + 4.137 * i; south.glaze(x + 0.06, x + 4.02, 0.45, 7.22, { ...clear, panes: 2, bars: lines, rim: 0.05 }); }
  for (const [a, c] of [[116.92, 117.6], [120.2, 120.86]]) south.glaze(a, c, 0.45, 7.22, { ...clear, bars: lines, rim: 0.05 });
  for (let i = 0; i < 5; i++) { const x = 121.02 + 4.137 * i; south.glaze(x + 0.06, Math.min(141.5, x + 4.02), 0.45, 7.22, { ...clear, panes: 2, bars: lines, rim: 0.05 }); }
  const west = m.face("W", WING.hall[0]), limbW = m.face("W", WING.limb[0]), limbN = m.face("N", WING.limb[1]), limbS = m.face("S", WING.limb[3]);
  west.glaze(-509.45, -507.45, 4.35, 5.11, { frame: DARK, glass: RIBBON, rim: 0.04 }); west.glaze(-493.5, -492.75, 4.3, 7.17, clear);
  limbN.glaze(66.98, 103.5, 4.02, 7.25, { ...clear, panes: 19, bars: [6.2] });
  limbS.glaze(66.98, 71.2, 4.02, 7.25, { ...clear, panes: 2, bars: [6.2] });
  limbW.glaze(-516.5, -514.75, 4.02, 7.25, { ...clear, bars: [6.2] }); limbW.glaze(-512.28, -510.36, 4.02, 7.25, { ...clear, bars: [6.2] });
  // Towards the court and the loop
  m.face("N", WING.hall[1]).glaze(104.1, 128.6, 3.85, 7.2, { ...clear, panes: 12, bars: [6.2] });
  m.face("W", WING.lobby[0]).glaze(-516.9, -510.8, 3.85, 7.2, { ...clear, panes: 3, bars: [6.2] });
  const east = m.face("E", WING.hall[2]);
  east.glaze(-517.3, -489.8, 4.05, 7.25, { ...clear, panes: 13, bars: [6.05] });
  for (const [a, c, n] of [[-517.3, -515.1, 1], [-512.58, -489.8, 11]]) east.glaze(a, c, 0.4, 3.7, { ...clear, panes: n, bars: [2.53] });
  // On the roof: a louvred box, a unit and round skylights
  m.box(b.panel, [75.57, -507.29, 95.68, -492.09], top - 0.1, 11.43, DOVE, { roof: ROOF, coping: PEARL, rise: 0.12 });
  for (const [f, from, to, col] of [[m.face("S", -492.09), 75.7, 95.55, COPE], [m.face("W", 75.57), -507.15, -492.2, DOVE]] as [Face, number, number, typeof COPE][]) { f.rect(b.trim, from, to, 8, 11.2, col, 0.03); for (let i = 1; i < 12; i++) { const at = from + (to - from) * i / 12; f.rect(b.trim, at - 0.03, at + 0.03, 8, 11.2, DARK, 0.05); } for (const y of [9.07, 10.13]) f.rect(b.trim, from, to, y - 0.03, y + 0.03, DARK, 0.05); }
  m.plant([125.84, -503.98, 131.82, -493.84], top - 0.1, 9.63, DOVE);
  m.units(11.43, [[91.1, -502.35, 3, 2.3, 0.48], [93.8, -498.5, 1.4, 1.6, 0.84]]); m.units(top, [[106.4, -506.7, 2.4, 2.4, 0.3]]);
  for (const [x, z, r] of [[114.8, -497.9, 3.7], [122, -500.1, 1.7], [103.1, -499.9, 1.6], [109, -494.9, 1.2], [135.3, -513.3, 2.6]]) {
    m.post(x, z, top - 0.05, top + 0.18, r, PEARL, 24); addPrism(b.glass, ...m.at(x, z), m.floor + top + 0.1, m.floor + top + 0.2, r - 0.12, r - 0.12, 24, MIST);
  }
}

function brickBlock(m: Valley): void {
  const { b } = m, { over, from, top, r } = BLOCK, ring = rounded(over, [r, r, r, r]);
  m.solid(b.brick, BLOCK_FOOT, BASE, from, CHESTNUT, { roof: null });
  m.solid(b.brick, ring, from, top, CHESTNUT, { roof: ROOF, coping: COPE, rise: 0.12, under: PEARL });
  const south = m.face("S", over[3]), west = m.face("W", over[0]), east = m.face("E", over[2]), clear = { frame: DARK, glass: MIST };
  // South: pale and dark bands, one below the other, and a dark panel high up
  band(south, 110.76, 120.09, 8.4, 9.86, 1.565, clear); band(south, 121.65, 127.24, 8.42, 9.79, 1.9); band(south, 114.6, 125.2, 4.87, 6.07, 2.12);
  band(south, 136.36, over[2] - r - 0.05, 8.3, 9.51, 2.12); south.rect(b.trim, 143, 153, 11.5, 14, COPE, 0.05);
  // The band turns the rounded corner and runs on along the east side
  corner(m, ring.slice(12, 18), 8.3, 9.51);
  band(east, -564.22, over[3] - r - 0.05, 8.3, 9.51, 2.14);
  // Beside the lobby
  for (const [y0, y1] of [[0.45, 3.57], [4.04, 7]]) south.glaze(141.95, 147.55, y0, y1, { ...clear, panes: 4, bars: [y0 + 2.2], rim: 0.06 });
  // West: the band beside the upper door, dark lights and narrow slots
  band(west, -531.69, -525.65, 8.5, 9.86, 1.45, clear); band(west, -538.1, -532.19, 8.63, 9.88, 2);
  west.glaze(-525.3, -523.85, 7.75, 10.9, { ...clear, bars: [10.2] }); west.glaze(-521.02, over[3] - r - 0.05, 7.75, 10.9, { ...clear, bars: [10.2] });
  for (const z of [-558.7, -557.35, -556, -554.6, -553.3, -551.9, -550.55]) west.glaze(z - 0.2, z + 0.2, 8.36, 9.74, { glass: RIBBON, rim: 0.03 });
  for (const [x, z, radius, head] of COLUMNS.slice(0, 2)) m.post(x, z, BASE, head + 0.03, radius, PLINTH, 14);
  // Open corner below: the glazing of the Eye Institute runs on behind the columns
  m.face("S", -520.43).glaze(149.55, 157.45, 0.1, 6.95, { ...clear, panes: 4, bars: [3.9, 6.05], rim: 0.05 });
  octagon(m);
  m.units(top, [[149.7, -561.4, 1.1, 1.1, 0.5], [154.6, -557.8, 1.1, 1.1, 0.5], [112.4, -536.2, 1.1, 1.1, 0.5], [127.45, -522, 3.6, 2.6, 0.42]]);
}
/** Dark glass round a rounded corner. */
function corner(m: Valley, arc: Vec2[], y0: number, y1: number): void {
  for (let i = 1; i < arc.length; i++) {
    const [a, c] = [arc[i - 1], arc[i]], l = Math.hypot(c[0] - a[0], c[1] - a[1]), out: Vec2 = [(c[1] - a[1]) / l * 0.08, -(c[0] - a[0]) / l * 0.08];
    const p = ([x, z]: Vec2, y: number) => m.p(x + out[0], y, z + out[1]);
    m.b.glass.quad(p(c, y0), p(a, y0), p(a, y1), p(c, y1), RIBBON);
  }
}
function octagon(m: Valley): void {
  const { b } = m, low = BLOCK.top - 0.3, top = OCTAGON_TOP;
  m.solid(b.brick, OCTAGON, low, top, CHESTNUT, { roof: ROOF, coping: COPE, rise: 0.12 });
  OCTAGON.forEach((p, i) => {
    const q = OCTAGON[(i + 1) % OCTAGON.length], straight = p[0] === q[0] || p[1] === q[1], len = Math.hypot(q[0] - p[0], q[1] - p[1]), n: Vec2 = [(q[1] - p[1]) / len, -(q[0] - p[0]) / len];
    const at = (t: number, y: number, out: number) => m.p(p[0] + (q[0] - p[0]) * t + n[0] * out, y, p[1] + (q[1] - p[1]) * t + n[1] * out), panel = (t0: number, t1: number, y0: number, y1: number, out: number, glass: boolean) => (glass ? b.glass : b.trim).quad(at(t1, y0, out), at(t0, y0, out), at(t0, y1, out), at(t1, y1, out), glass ? RIBBON : DOVE);
    if (!straight) { panel(0.08, 0.92, 16.38, 18.6, 0.05, true); return; }
    // Grey louvres between two brick piers
    panel(0.31, 0.69, 15.6, 19.07, 0.05, false);
    for (const t of [0.155, 0.845]) { const c: Vec2 = [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t], w = p[1] === q[1] ? [1.2, 0.35] : [0.35, 1.2]; m.box(b.brick, [c[0] - w[0], c[1] - w[1], c[0] + w[0], c[1] + w[1]], low, top + 0.45, CHESTNUT, { roof: COPE }); }
  });
  for (const x of [125.13, 137.27]) for (const z of [-546.02, -539.99]) m.plant([x, z, x + 3.26, z + 2.92], top - 0.05, 20.81, METAL);
  m.plant([130.53, -543.43, 134.85, -539.41], top - 0.05, 23.39, METAL);
}

function northBlock(m: Valley): void {
  const { b } = m, { hall, step, neck, link, top, r, porch, porchTop } = NORTH_BLOCK;
  m.solid(b.brick, NORTH_LOW, BASE, porchTop, CHESTNUT, { roof: null });
  m.solid(b.brick, NORTH_UP, porchTop, top, CHESTNUT, { roof: ROOF, coping: COPE, rise: 0.27 });
  m.soffit(b.trim, porch, porchTop, PEARL);
  const north = m.face("N", hall[1]), west = m.face("W", hall[0]), east = m.face("E", hall[2]), stepW = m.face("W", step), neckW = m.face("W", neck), nw = NORTH_UP.slice(0, 6), ne = NORTH_UP.slice(6, 12);
  for (const [y0, y1, from] of [[8.7, 9.9, hall[0] + r + 0.05], [4.98, 6.18, 115.15]]) {
    band(north, from, hall[2] - r - 0.05, y0, y1, 2.11); corner(m, ne, y0, y1); corner(m, nw, y0, y1);
    band(west, hall[1] + r + 0.05, y0 > 6 ? -584.18 : -585.69, y0, y1, 2.38); band(east, hall[1] + r + 0.05, y0 > 6 ? -571.13 : -577.23, y0, y1, 2.02);
  }
  band(stepW, -581.15, -576.39, 8.21, 10.28, 2.38); if (stepW.base(-578, 0.4) < 4.7) band(stepW, -582.16, -574.14, 4.98, 6.18, 2);
  band(neckW, -570.3, -566.6, 7.91, 10.65, 1.85); m.face("E", link[2]).glaze(-566.87, -565.15, 8.22, 10.32, { glass: RIBBON, rim: 0.05 });
  // Recessed entrance
  const back = m.face("N", porch[3]);
  back.glaze(porch[0] + 0.1, 109.8, 4.02, 7.25, { panes: 1, glass: RIBBON, bars: [6.35] }); back.glaze(112.02, porch[2] - 0.1, 4.02, 7.25, { panes: 1, glass: RIBBON, bars: [6.35] });
  m.face("N", link[1]).glaze(156.07, 157.42, 5.03, 5.7, { glass: COPE, rim: 0.04 });
  m.units(top, [[147, -588, 1, 1.8, 0.4], [141.5, -580.3, 1, 1, 0.4], [148, -576.6, 1, 1, 0.4], [133, -572.2, 1, 1, 0.4], [161.5, -564.5, 2.4, 2.2, 0.5]]);
}

function eyeInstitute(m: Valley): void {
  const { b } = m, { hall, top, canopy, canopyFrom, canopyTop, porch, porchTop } = EYE, clear = { frame: DARK, glass: MIST };
  m.solid(b.panel, EYE_LOW, BASE, porchTop, DOVE, { roof: null });
  m.box(b.panel, hall, porchTop, top, PEARL, { roof: ROOF, coping: PEARL, rise: 0.08 });
  m.soffit(b.trim, porch, porchTop, PEARL);
  const north = m.face("N", hall[1]), east = m.face("E", hall[2]), south = m.face("S", hall[3]), back = m.face("S", porch[1]);
  band(north, 166.12, 186.8, 4.97, 5.92, 1.89); band(north, 172.65, 186.87, 1.5, 2.91, 2.04);
  band(east, -558.75, -535.18, 0.72, 3.26, 1.96); band(east, -558.72, -534.55, 4.77, 5.91, 2); band(east, -534.27, -520.61, 4.75, 6.1, 1.7);
  east.glaze(-534.3, -520.55, 0.32, 3.7, { ...clear, panes: 8, bars: [2.92] });
  south.glaze(157.6, 165.02, 0.4, 3.8, { ...clear, panes: 4, bars: [2.92] }); south.glaze(172.85, 187.55, 0.4, 3.8, { ...clear, panes: 8, bars: [2.92] });
  band(south, 163.1, 187.5, 4.85, 5.95, 1.885); south.rect(b.trim, 158.2, 161.4, 4.9, 5.6, COPE, 0.04);
  back.glaze(165.25, 166.55, 0.35, 3.8, { ...clear, bars: [2.92] }); back.glaze(171.32, 172.62, 0.35, 3.8, { ...clear, bars: [2.92] }); back.glaze(166.75, 171.12, 2.82, 3.8, { ...clear, panes: 4 });
  // Canopy over the forecourt with timber between dark beams
  const [a, z0, c, z1] = canopy, t = 0.3, soffit = 6.96;
  for (const box of [[a, z0, a + t, z1], [c - t, z0, c, z1], [a, z1 - t, c, z1]] as Box[]) m.box(b.panel, box, canopyFrom, canopyTop, PEARL, { roof: PEARL, under: PEARL });
  m.box(b.trim, [a + t, z0, c - t, z1 - t], soffit, canopyTop - 0.12, TIMBER, { roof: ROOF, under: TIMBER });
  for (let x = a + 1.6; x < c - 0.6; x += 2.05) m.box(b.trim, [x - 0.1, z0 + 0.05, x + 0.1, z1 - t], soffit - 0.32, soffit + 0.02, DARK, { under: DARK });
  const front = m.face("S", z1), side = m.face("E", c), end = m.face("W", a);
  for (let x = a + 1.95; x < c - 0.5; x += 1.95) front.rect(b.trim, x - 0.025, x + 0.025, canopyFrom + 0.03, canopyTop - 0.03, METAL, 0.012);
  for (const f of [side, end]) for (const z of [z0 + 2.1, z0 + 4.2]) f.rect(b.trim, z - 0.025, z + 0.025, canopyFrom + 0.03, canopyTop - 0.03, METAL, 0.012);
  const [x, z, radius] = COLUMNS[2]; m.post(x, z, BASE, soffit + 0.02, radius, PLINTH, 16);
  // Pale screen of fins along the upper windows in the east
  for (let i = 0; i <= 9; i++) { const at = -534.9 + i * 1.6; east.box(b.trim, at - 0.05, at + 0.05, 6.2, 7.83, 0.7, PEARL); } east.box(b.trim, -535.17, -520.44, 7.72, 7.83, 0.7, PEARL);
  m.box(b.panel, [158.7, -550.64, 179.37, -533.83], top - 0.05, 10.67, DOVE, { roof: ROOF, coping: PEARL, rise: 0.12 });
  m.plant([163.5, -541.5, 170.8, -536.5], 10.6, 12.19, METAL); m.units(10.67, [[173.6, -545.5, 3.8, 3.8, 0.74], [160.2, -547.1, 1.1, 2.2, 1.1]]); m.units(top, [[183.3, -554.05, 2.8, 2.7, 0.9]]);
}

export function buildOptometry(m: Valley): void {
  wing(m); brickBlock(m); northBlock(m); eyeInstitute(m);
  m.each(OPTOMETRY, (f, at, y, door) => entrance(f, at, y, door, { over: door.width > 3 || y > 7 ? 0 : y > 3 ? 3.2 : 1.05, frame: door.out[1] < 0 ? DARK : METAL, glass: door.out[1] < 0 ? RIBBON : MIST }));
  // A light over the upper door, and the light above the one towards Columbia Street
  m.face("W", BLOCK.over[0]).glaze(-523.5, -521.4, 10.05, 10.9, { frame: DARK, glass: MIST, panes: 2, rim: 0.05 });
  m.face("S", WING.hall[3]).glaze(117.8, 119.98, 3.75, 7.22, { frame: PEARL, glass: MIST, bars: [6.05], rim: 0.05 });
}
