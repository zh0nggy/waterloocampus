import type { Vec2 } from "@wc/shared";
import { BRIGHT_FLOOR, BRIGHT_PORCH, BRIGHT_RING, BRIGHT_STARTS, BRIGHT_TOP, PORCH_HEAD, YARD_ROOFS } from "../a22Plans";
import { DARK, STEEL } from "./a04Walls";
import { color } from "./a05Shell";
import type { Box, Face } from "./a14Kit";
import { COPE, entrance, METAL, PLINTH, RIBBON, ROOF, type Valley } from "./a22Kit";

// Bright Starts (A22): a white childcare centre of one storey with small and
// large windows in groups, an orange panel at the entrance and a roof over the
// doors to each yard.

const WALL = color(0xd8d7d0), CAP = color(0xe6e5df), PANE = color(0x3d5261), ORANGE = color(0xb8602f), FRAME = color(0xc3c4bf), BASE = -5, SILL = 1.72;

/** Panes of a group from its left end: two small ones, a tall pair and a wide one. */
function group(f: Face, x: number): void {
  const g = { glass: PANE, frame: FRAME, rim: 0.05 };
  f.glaze(x, x + 0.94, 1.89, 2.97, g); f.glaze(x + 0.27, x + 0.89, 4.5, 5.06, g);
  f.glaze(x + 2.39, x + 4.39, 2.29, 4.52, { ...g, panes: 2, bars: [3.4] }); f.glaze(x + 5.82, x + 7.48, 1.93, 3.38, g);
}
const window = (f: Face, a: number, b: number, y0: number, y1: number): void => f.glaze(a, b, y0, y1, { glass: PANE, frame: FRAME, rim: 0.05, panes: b - a > 1.7 ? 2 : 1, bars: y1 - y0 > 1.8 ? [(y0 + y1) / 2] : [] });

export function buildBrightStarts(m: Valley): void {
  const { b } = m, turn = [...BRIGHT_RING];
  m.solid(b.panel, turn, BASE, PORCH_HEAD, WALL, { roof: null });
  // Above the entrance the wall stands out to the front of the porch
  const porchAt = turn.findIndex(([x, z]) => x === BRIGHT_PORCH[2] && z === BRIGHT_PORCH[3]), upper: Vec2[] = [...turn.slice(0, porchAt), [226.96, BRIGHT_PORCH[3]], ...turn.slice(porchAt + 5)];
  m.solid(b.panel, upper, PORCH_HEAD, BRIGHT_TOP, WALL, { roof: ROOF, coping: CAP, rise: 0.16 });
  m.soffit(b.trim, BRIGHT_PORCH, PORCH_HEAD, PLINTH);
  // Pale base along every wall
  const plinth = (f: Face, a: number, c: number) => f.rect(b.trim, a, c, -0.4, SILL - 0.1, PLINTH, 0.012);
  turn.forEach((p, i) => { const q = turn[(i + 1) % turn.length]; if (p[1] === q[1]) plinth(m.face(q[0] > p[0] ? "N" : "S", p[1]), Math.min(p[0], q[0]), Math.max(p[0], q[0])); else plinth(m.face(q[1] > p[1] ? "E" : "W", p[0]), Math.min(p[1], q[1]), Math.max(p[1], q[1])); });
  // Higher parapets
  const raised: Box[] = [[210, -653.31, 216, -652.9], [220.6, -653.31, 226.8, -652.9], [251.3, -642.37, 259.5, -641.96], [212.9, -632.46, 218.9, -632.05], [241.2, -620.05, 247.3, -619.64], [249.7, -620.05, 254.9, -619.64], [226.94, -620.05, 231.5, -619.64]];
  for (const box of raised) m.box(b.panel, box, BRIGHT_TOP - 0.02, BRIGHT_TOP + 0.5, WALL, { roof: CAP });

  const north = m.face("N", -653.29), north2 = m.face("N", -642.35), west = m.face("W", 195.83), east = m.face("E", 273.13), south = m.face("S", -632.07), front = m.face("S", -619.66);
  window(north, 197.2, 199.9, 2.02, 4.33); group(north, 208.47); group(north, 216.81); window(north, 226.2, 228.3, 2.5, 4.39);
  window(north2, 243.5, 245.7, 2.29, 4.28); group(north2, 248.41); group(north2, 256.76); window(north2, 267.6, 270.2, 2.43, 4.12);
  window(west, -651.9, -649.9, 1.96, 4.19); window(west, -644.6, -641.7, 2.2, 4.36); window(west, -637.1, -634.1, 1.89, 4.41);
  window(east, -640.95, -638.6, 2.2, 4.39); window(east, -632.65, -629.5, 1.89, 4.4);
  window(south, 197, 198.6, 1.97, 3.19); window(south, 199.9, 201, 2.43, 4.67); group(south, 205.89); group(south, 214.24); window(south, 223.05, 224.41, 2.04, 3.32);
  window(m.face("E", 226.96), -630, -628.1, 1.89, 4.42);
  group(front, 235.68); group(front, 244.02); window(front, 253.89, 255.45, 1.99, 3.62); window(front, 255.95, 256.53, 4.49, 5.02); window(front, 265.74, 267.4, 2.09, 4);
  // Entrance: glazing round the doors, and an orange panel with nine small lights
  const back = m.face("S", BRIGHT_PORCH[1]), y = BRIGHT_FLOOR;
  back.rect(b.panel, 227.56, 231.05, y, PORCH_HEAD, ORANGE, 0.03);
  for (const x of [228.35, 229.3, 230.25]) for (const h of [2.1, 2.95, 3.8]) back.glaze(x - 0.16, x + 0.16, h - 0.16, h + 0.16, { glass: RIBBON, rim: 0 });
  back.glaze(231.2, 231.68, y + 0.05, PORCH_HEAD - 0.06, { glass: PANE, frame: DARK, rim: 0.04 }); back.glaze(234, 234.82, y + 0.05, PORCH_HEAD - 0.06, { glass: PANE, frame: DARK, rim: 0.04 }); back.glaze(231.76, 233.92, y + 2.6, PORCH_HEAD - 0.06, { glass: PANE, frame: DARK, panes: 3, rim: 0.04 });
  m.each(BRIGHT_STARTS, (f, at, h, door) => { if (door.kind === "glass") entrance(f, at, h, door, { h: 2.45 }); else f.door(at, h, door.width, { col: door.width > 2 ? COPE : METAL, frame: STEEL, glass: 0, h: 2.35 }); });

  for (const [i, box] of YARD_ROOFS.entries()) { const [a, c, d, e] = box, x = i < 2 ? a + 0.22 : d - 0.2; m.shelter(box, 4.64, 5.11, CAP, [[x, c + 0.25], [x, e - 0.25]], 0.08); m.cap(b.roof, box, 5.13, ROOF); }
  const units: [number, number, number, number, number][] = [[210.4, -643.3, 3.8, 3.4, 1.55], [216.9, -643.3, 3.8, 3.4, 1.55], [222.95, -643.3, 3.7, 3.4, 1.55], [227.45, -643, 2.3, 4.4, 1.6], [231.9, -642.65, 5, 4.9, 2.6], [245.05, -631.15, 3.9, 3.7, 1.55], [249.75, -631.15, 3.9, 3.7, 1.55], [254.75, -631.15, 3.9, 3.7, 1.55]];
  m.units(BRIGHT_TOP, units, METAL);
}
