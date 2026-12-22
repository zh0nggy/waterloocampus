import type { Building } from "@wc/shared";
import { BLAIR_STREET, ELORA_STREET, REZ_COURT } from "../a05Site";
import type { Terrain } from "../terrain";
import { addFlatCap, addRingWalls, addRoofCoping, addWallBand, ringTerrainRange, type EastBuckets } from "./eastShared";
import { addPrism, addSoffit, clipRing, color, Shell, type Side, type Span } from "./a05Shell";

// Rez-One. Elora and Blair face Phillip and turn their backs on a courtyard
// a storey higher. Fergus and Hespeler stand opposite each other across it.
const oat = color(0xc4b9a6), cream = color(0xd7cfc2), white = color(0xe0ded2), tan = color(0xa99a87);
const charcoal = color(0x47464b), anthracite = color(0x35363b), cedar = color(0xae6a38);
const frit = color(0x8b9697), glass = color(0x7c8a80), lobby = color(0x74877e), frame = color(0xb4b9b8);
const roof = color(0x6f6a62), column = color(0xdad6cb), coping = color(0xd0cbc0), penthouse = color(0x67635d);

const long: Span[] = [[-17.4, -13.5], [-11, -9.2], [-7, -5.2], [-3.1, -1.3], [0.2, 2.1], [4.2, 6], [8.2, 10], [12.3, 16.4]];
const lower: Span[] = [[-17.4, -13.5], [-11, -9.2], [-7, -3.2], [-1.3, 0.4], [2.2, 6], [8.1, 9.9], [12.3, 16.3]];

function windows(b: EastBuckets, s: Shell, side: Side, spans: Span[], base: number, top: number, floors: number, skip?: (f: number, u: Span) => boolean): void {
  const pitch = (top - base) / floors;
  for (let f = 0; f < floors; f++) for (const u of spans) {
    if (!skip?.(f, u)) s.window(b, side, u, base + f * pitch + 0.62, base + f * pitch + 2.38, glass);
  }
}

/** Glazed crown set forward of the shaft, with a mullion between lights. */
function crown(b: EastBuckets, s: Shell, side: Side, wall: Span, light: Span, rows: Span[]): void {
  for (const [y0, y1] of rows) {
    s.rect(b.panel, side, wall, y0, y1, 0.36, frit);
    s.rect(b.glass, side, light, y0 + 0.34, y1 - 0.34, 0.42, glass);
    const count = Math.round((light[1] - light[0]) / 2.7);
    for (let i = 1; i < count; i++) {
      const u = light[0] + (light[1] - light[0]) * i / count;
      s.rect(b.trim, side, [u - 0.04, u + 0.04], y0 + 0.34, y1 - 0.34, 0.45, frame);
    }
    s.rect(b.trim, side, wall, y1 - 0.09, y1, 0.4, anthracite);
  }
  const y0 = Math.min(...rows.map(r => r[0]));
  s.ledge(b.trim, side, wall, y0 - 0.1, y0, 0.43, coping);
}

function storefront(b: EastBuckets, s: Shell, side: Side, span: Span, y0: number, y1: number, doors: number[], sill = 0): void {
  s.rect(b.trim, side, span, y0, y1, 0.04, frame);
  s.rect(b.glass, side, [span[0] + 0.08, span[1] - 0.08], y0 + 0.08 + sill, y1 - 0.08, 0.08, lobby);
  const count = Math.round((span[1] - span[0]) / 1.9);
  for (let i = 1; i < count; i++) {
    const u = span[0] + (span[1] - span[0]) * i / count;
    if (!doors.some(d => Math.abs(d - u) < 1.1)) s.rect(b.trim, side, [u - 0.035, u + 0.035], y0, y1, 0.11, frame);
  }
  s.rect(b.trim, side, span, y0 + 2.2, y0 + 2.27, 0.11, frame);
  for (const u of doors) {
    for (const x of [u - 1.03, u, u + 1.03]) s.rect(b.trim, side, [x - 0.05, x + 0.05], y0, y0 + 2.27, 0.13, anthracite);
    for (const x of [u - 0.14, u + 0.14]) s.rect(b.trim, side, [x - 0.02, x + 0.02], y0 + 0.75, y0 + 1.5, 0.16, frame);
  }
}

function cap(b: EastBuckets, s: Shell, y: number, w: number, d: number): void {
  addFlatCap(b.roof, s.ring, y, roof, [], true, 10);
  addRoofCoping(b.trim, s.ring, y, 0.22, 0.5, coping);
  const [e, n] = s.centre, [x, z] = s.normal("E");
  const yaw = Math.atan2(z, x);
  b.panel.box(e, y + 1.55, -n, w, 3.1, d, yaw, penthouse, 6, 4);
  b.trim.box(e, y + 3.16, -n, w + 0.4, 0.14, d + 0.4, yaw, coping, 6, 1);
}

function columns(b: EastBuckets, s: Shell, side: Side, at: number[], y0: number, y1: number, out: number): void {
  for (const u of at) {
    const [e, n] = s.point(side, u, out);
    addPrism(b.trim, e, n, y0 - 0.4, y1 + 0.03, 0.27, 0.27, 10, column, false);
  }
}

function buildStreetTower(b: Building, buckets: EastBuckets, terrain: Terrain): void {
  const s = new Shell(b.footprint);
  const flip = b.id === "w466403500" ? -1 : 1;
  const street = (flip > 0 ? ELORA_STREET : BLAIR_STREET) + terrain.parkingLift, court = REZ_COURT + terrain.parkingLift;
  const y = (h: number) => street + h;
  const m = ([a, c]: Span): Span => flip > 0 ? [a, c] : [-c, -a];
  const far: Side = flip > 0 ? "N" : "S", near: Side = flip > 0 ? "S" : "N";
  const ground = ringTerrainRange(s.ring, terrain).minY - 2;
  const split = 4.5, elora = flip > 0;
  const west = clipRing(s.ring, s.centre, s.normal("E"), split), east = clipRing(s.ring, s.centre, s.normal("W"), -split);
  addRingWalls(buckets.panel, west, y(8.4), y(13.9), charcoal, 5, 4);
  addRingWalls(buckets.panel, west, y(13.9), y(59), oat, 5, 4);
  addRingWalls(buckets.panel, east, y(11.1), y(16.7), charcoal, 5, 4);
  addRingWalls(buckets.panel, east, y(16.7), y(59), oat, 5, 4);

  // Each half alone, so street details skip the inner returns of the court side.
  const westHalf = new Shell(clipRing(s.ring, s.centre, s.normal("E"), 0), s);
  const eastHalf = new Shell(clipRing(s.ring, s.centre, s.normal("W"), 0), s);

  // Square podiums stand forward of the stepped shaft and hide its notches.
  const wide = s.half.W + (elora ? 0.3 : 0.6), deep = s.half.N + (elora ? 0.15 : 0.6);
  const block = (W: number, E: number, front: number, back: number): Shell =>
    s.block({ W, E, [near]: front, [far]: back } as Record<Side, number>);
  const brown = color(0x7a4a2c), joinery = color(0x54636d);

  // Street side: a cedar frame around a deep ribbon window that turns the far corner.
  const frameBlock = block(wide, split, deep, deep), pier = elora ? 13.9 : 14.6;
  const end = block(wide, split, deep, -pier), bay = block(7.6, split, 0, deep), ribbon = block(wide - 0.95, split, pier, deep - 2.5);
  for (const [y0, y1] of [[3.2, 4.25], [7.3, 8.4]]) {
    addRingWalls(buckets.siding, frameBlock.ring, y(y0), y(y1), cedar, 5, 4);
    addSoffit(buckets.trim, frameBlock.ring, y(y0), brown);
    addFlatCap(y1 > 8 ? buckets.roof : buckets.trim, frameBlock.ring, y(y1), y1 > 8 ? roof : cedar);
  }
  addRingWalls(buckets.siding, end.ring, y(4.25), y(7.3), cedar, 5, 4);
  addRingWalls(buckets.panel, bay.ring, y(4.25), y(7.3), charcoal, 5, 4);
  addRingWalls(buckets.glass, ribbon.ring, y(4.25), y(7.3), glass, 5, 4);
  frameBlock.rect(buckets.panel, far, m([-split, 7.6]), y(3.2), y(4.25), 0.04, charcoal);
  frameBlock.rect(buckets.panel, far, m([-split, 7.6]), y(7.3), y(8.4), 0.04, charcoal);
  frameBlock.band(buckets.trim, y(8.32), y(8.46), 0.06, anthracite);
  const small: Span[] = elora ? [[-5.6, -4.5], [-3.1, -2], [-0.8, 0.3], [2.4, 3.6]] : [[-6.6, -5.5], [-5, -3.9], [-0.1, 1], [1.5, 2.6]];
  const dark: Span[] = elora ? [[0.2, 1.5], [1.8, 3.1], [3.4, 4.7], [5.4, 6.7]] : [[-1.5, -0.1], [2.5, 4], [4.9, 6.4]];
  for (const u of small) end.window(buckets, near, m(u), y(4.35), y(7.2), glass);
  for (const u of dark) bay.window(buckets, far, m(u), y(4.35), y(7.2), glass);

  // Shopfronts sit back under the frame, open to columns at both ends.
  const shops = elora ? block(s.half.W - 1.7, -7.6, deep - 3.2, deep - 2.2) : block(s.half.W - 1.7, split, deep - 2.5, deep - 2.4);
  addRingWalls(buckets.panel, shops.ring, ground, y(3.2), anthracite, 5, 4);
  if (elora) addRingWalls(buckets.panel, block(7.6, split, deep - 0.4, deep - 0.4).ring, ground, y(3.2), anthracite, 5, 4);
  storefront(buckets, shops, "W", m([-17.6, 16.6]), street, y(2.9), [-14.9, -11.4, -1.5, 2.35, 10.6, 14.7].map(u => u * flip), 0.05);
  if (elora) for (const [side, u] of [[near, [-11, -7.8]], [far, [7.8, 11]]] as [Side, Span][]) storefront(buckets, shops, side, u, street, y(2.9), [], 0.05);
  const corner = elora ? 19.1 : 19.3;
  columns(buckets, frameBlock, "W", [-corner, -9.5, 0.2, 8.9, 18.3].map(u => u * flip), street, y(3.2), -1.1);
  columns(buckets, frameBlock, "W", [-corner * flip], y(4.65), y(7.3), -1.1);
  if (!elora) for (const side of [near, far]) {
    columns(buckets, frameBlock, side, [0.6, -3.6, -7.6].map(u => side === near ? u * flip : -u * flip), street, y(3.2), -0.95);
  }

  // Court side, a storey higher: glazed lounge below, service rooms at the near end.
  const upper = block(-split, wide, deep, deep);
  addRingWalls(buckets.siding, upper.ring, y(6.9), y(11.1), cedar, 5, 4);
  addSoffit(buckets.trim, upper.ring, y(6.9), brown);
  addFlatCap(buckets.roof, upper.ring, y(11.1), roof);
  upper.band(buckets.trim, y(11.02), y(11.16), 0.06, anthracite);
  upper.rect(buckets.panel, near, [-25, 25], y(6.9), y(11.02), 0.04, charcoal);
  upper.rect(buckets.panel, "W", m([2, 25]), y(6.9), y(11.02), 0.04, charcoal);
  for (const [ring, acc, tone] of [[block(-split, wide, deep, 0.5 - deep), buckets.panel, charcoal], [block(-split, wide, 0.5 - deep, deep), buckets.siding, cedar]] as const) {
    addRingWalls(acc, ring.ring, y(3.2), y(6.9), tone, 5, 4);
    addSoffit(buckets.trim, ring.ring, y(3.2), brown);
  }
  upper.window(buckets, near, m(elora ? [4.8, 12.4] : [5.9, 13]), y(7.4), y(10.05), joinery);
  upper.window(buckets, far, m(elora ? [-9.7, -7.6] : [-10.6, -8.6]), y(8.05), y(9.95), glass);
  upper.rect(buckets.glass, "E", m(elora ? [-25, 14.6] : [-25, 15.1]), y(7.2), y(10.2), 0.08, glass);

  const rear = block(-split, s.half.E - (elora ? 2.2 : 0.5), deep - (elora ? 0.55 : 2), deep - 0.8);
  addRingWalls(buckets.panel, rear.ring, ground, y(6.9), charcoal, 5, 4);
  const porch = elora ? [-3.1, 4.1] as Span : m([-4.1, 3.1]), hall = s.block({ ...rear.half, E: s.half.E - 0.1, N: porch[1], S: -porch[0] });
  addRingWalls(buckets.panel, hall.ring, ground, y(6.4), charcoal, 5, 4);
  storefront(buckets, hall, "E", porch, court, y(6.3), [0]);
  storefront(buckets, rear, "E", m(elora ? [4.6, 19.2] : [4.2, 19.1]), court, y(6.4), []);
  for (const u of (elora ? [[-17.2, -16], [-13.4, -11.1], [-8.7, -7.6]] : [[-16.5, -15.4], [-13.2, -11.2], [-6.7, -5.6]]) as Span[]) {
    rear.window(buckets, "E", m(u), court + 0.35, court + 2.7, joinery);
  }
  columns(buckets, upper, "E", (elora ? [-19, -10.25, 9.25, 19.2] : [-18.15, -10.15, 15.35, 18.7]).map(u => u * flip), court, y(6.9), -0.6);
  columns(buckets, upper, "E", (elora ? [-3.7, 4.6] : [-3.6, 4.6]).map(u => u * flip), court, y(6.35), 0.3);
  upper.box(buckets.trim, "E", 0.45 * flip, 0.3, y(6.35), y(6.9), 9.2, 1.5, frit);

  // Two dark floors with tall windows below the precast.
  const westSpans: Span[] = [[-20.2, -17.8], [-15.9, -12], [-9.9, -8.1], [-6.1, -4.1], [-2.8, 1.7], [3.2, 5], [7.3, 9], [11, 15]];
  const eastSpans: Span[] = [[-15.8, -11.8], [-9.7, -8], [-5.8, -3.9], [-2.6, 1.9], [3.3, 5.1], [7.3, 9], [11, 15]];
  const nearSpans: Span[] = [[-9.3, -7.5], [-4.8, -3.1], [-1.7, 0.1], [1.6, 3.6]], nearBack: Span[] = [[6.1, 8.1]];
  const farSpans: Span[] = [[-4.4, -2.9], [-1.6, 0.2], [1.7, 3.5], [6.3, 8.1], [9.5, 11.3]], farBack: Span[] = [[-9.3, -7.3]];
  for (const [side, spans, base] of [["W", westSpans, 8.6], ["E", eastSpans, 11.35], [near, nearSpans, 8.6], [near, nearBack, 11.35], [far, farSpans, 8.6], [far, farBack, 11.35]] as [Side, Span[], number][]) {
    for (const u of spans) for (const f of [0, 1]) (side === "W" ? westHalf : side === "E" ? eastHalf : s).window(buckets, side, m(u), y(base + f * 2.68), y(base + f * 2.68 + 2.5), glass);
  }

  // Pale vertical panels break up the shaft. Corner lights face the stairs.
  westHalf.rect(buckets.panel, "W", m([-3.2, 1.9]), y(13.9), y(50.6), 0.04, white);
  eastHalf.rect(buckets.panel, "E", m([-2.9, 2.1]), y(16.7), y(53.3), 0.04, white);
  westHalf.rect(buckets.panel, "W", m([16.4, 21]), y(13.9), y(56.1), 0.04, cream);
  eastHalf.rect(buckets.panel, "E", m([-21, -17.3]), y(16.7), y(56.1), 0.04, cream);
  s.rect(buckets.panel, near, m([-5.2, 4]), y(13.9), y(59), 0.04, cream);
  s.rect(buckets.panel, far, m([-4.4, 4.1]), y(13.9), y(59), 0.04, cream);
  westHalf.rect(buckets.trim, "W", m([-20.6, -17.6]), y(8.5), y(50.6), 0.05, frame);
  for (let f = 0; f < 15; f++) westHalf.rect(buckets.glass, "W", m([-20.5, -17.75]), y(8.6 + f * 2.8), y(11.25 + f * 2.8), 0.09, glass);
  const pitch = 2.819, skipWest = (f: number, u: Span) => f > 14 || (f > 12 && u[1] < 5.7);
  const shaftW: Span[] = [[-15.9, -12], [-9.9, -8.1], [-6.1, -4.1], [-2.5, -0.9], [-0.2, 1.4], [3.1, 5], [7.2, 8.9], [10.9, 15]];
  const shaftE: Span[] = [[-15.8, -11.8], [-9.7, -8], [-5.8, -3.9], [-2.3, -0.7], [0, 1.6], [3.3, 5.1], [7.3, 9], [11, 15]];
  for (let f = 0; f < 16; f++) {
    const h = 13.9 + f * pitch;
    for (const u of shaftW) if (!skipWest(f, u)) westHalf.window(buckets, "W", m(u), y(h + 0.62), y(h + 2.38), glass);
    for (const u of shaftE) if (f > 0 && f < 15 && !(f === 14 && u[1] > -6.6)) eastHalf.window(buckets, "E", m(u), y(h + 0.62), y(h + 2.38), glass);
    for (const u of nearSpans.concat(f ? nearBack : [])) s.window(buckets, near, m(u), y(h + 0.62), y(h + 2.38), glass);
    for (const u of farSpans.concat(f ? farBack : [])) s.window(buckets, far, m(u), y(h + 0.62), y(h + 2.38), glass);
  }
  s.band(buckets.trim, y(30.8), y(30.88), 0.07, color(0x9c9484));
  const front = new Shell(west, s), back = new Shell(east, s);
  westHalf.ledge(buckets.trim, "W", [-25, 25], y(13.76), y(13.94), 0.28, cream);
  eastHalf.ledge(buckets.trim, "E", [-25, 25], y(16.56), y(16.74), 0.28, cream);
  for (const side of [near, far]) front.ledge(buckets.trim, side, [-25, 25], y(13.76), y(13.94), 0.28, cream);
  for (const side of [near, far]) back.ledge(buckets.trim, side, [-25, 25], y(16.56), y(16.74), 0.28, cream);
  crown(buckets, westHalf, "W", m([-20.6, 21]), m([-17.4, 16.6]), [[y(56.2), y(59)]]);
  crown(buckets, westHalf, "W", m([-20.6, 5.6]), m([-20.2, 5.4]), [[y(50.6), y(53.4)], [y(53.4), y(56.2)]]);
  crown(buckets, eastHalf, "E", m([-21, 21]), m([-17, 17]), [[y(56.2), y(59)]]);
  crown(buckets, eastHalf, "E", m([-6.6, 21]), m([-6.3, 17]), [[y(53.4), y(56.2)]]);
  cap(buckets, s, y(59), 13, 28.9);
}

function buildCourtTower(b: Building, buckets: EastBuckets, terrain: Terrain): void {
  const s = new Shell(b.footprint);
  const front: Side = b.id === "w760268547" ? "N" : "S", rear = Shell.opposite(front);
  const flip = front === "S" ? 1 : -1;
  const m = ([a, c]: Span): Span => flip > 0 ? [a, c] : [-c, -a];
  const base = REZ_COURT + terrain.parkingLift, y = (h: number) => base + h;
  const ground = ringTerrainRange(s.ring, terrain).minY - 2;
  // The podium is a plain block. The shaft above steps in and out behind its edge.
  const podium = s.block({ E: s.half.E + 0.5, W: s.half.W + 0.5, N: s.half.N + 0.8, S: s.half.S + 0.8 });
  const core = s.block({ E: s.half.E + 0.2, W: s.half.W + 0.2, [front]: s.half[front] - 1.6, [rear]: s.half[rear] + 0.6 } as Record<Side, number>);
  addRingWalls(buckets.panel, core.ring, ground, y(3.8), charcoal, 5, 4);
  addRingWalls(buckets.siding, podium.ring, y(3.8), y(7.7), cedar, 5, 4);
  addRingWalls(buckets.panel, s.ring, y(7.7), y(13.2), charcoal, 5, 4);
  addRingWalls(buckets.panel, s.ring, y(13.2), y(61.4), oat, 5, 4);
  addSoffit(buckets.trim, podium.ring, y(3.8), color(0x7a4a2c));
  addFlatCap(buckets.roof, podium.ring, y(7.7), roof);

  storefront(buckets, core, front, [-19.7, 19.5], base, y(3.5), [0]);
  columns(buckets, podium, front, [-20.5, -12.7, -5.7, 5.5, 12, 20.5].map(u => u * flip), base, y(3.8), -0.6);
  podium.box(buckets.trim, front, 0, 0.35, y(3.6), y(4.1), 9.4, 1.6, frit);
  podium.rect(buckets.glass, front, m([-21.6, 16.2]), y(4.2), y(7), 0.08, glass);
  // The west ends keep the ribbon. The east ends are nearly solid cedar.
  podium.rect(buckets.glass, "W", [-12.6, 12.7], y(4.2), y(7), 0.08, glass);
  for (const u of [[-9.3, -8.1], [-4.8, -3.4], [-0.8, 0.6], [6.3, 7.6]] as Span[]) podium.window(buckets, "E", m(u), y(4.5), y(6.6), glass);
  podium.rect(buckets.panel, rear, [-23, 23], y(3.8), y(6.7), 0.05, charcoal);
  for (const u of [[-19.5, -16], [-15.7, -12], [-11.4, -7.8], [-4.2, -0.8], [0.3, 3.8], [9.6, 13.4], [13.6, 17.5]] as Span[]) {
    podium.window(buckets, rear, u, y(4.4), y(6.5), glass);
  }
  // Plain service level behind: two doors, louvres and the garage opening.
  const metal = color(0x55626b);
  for (const [side, u, h] of [[rear, [-15, -13.2], 2.3], [rear, [-6.9, 2.6], 2.6], [rear, [5.2, 7], 2.3], ["W", m([1.8, 3.9]), 2.5],
    ["E", m([-6.2, -2.5]), 2.9], ["E", m([2.3, 6.5]), 2.9]] as [Side, Span, number][]) {
    core.rect(buckets.trim, side, [u[0] - 0.1, u[1] + 0.1], base, y(h + 0.1), 0.04, penthouse);
    core.rect(buckets.panel, side, u, base, y(h), 0.07, metal);
  }
  for (const u of [[1, 1.7], [4.2, 4.8]] as Span[]) core.rect(buckets.trim, "W", m(u), base, y(3.8), 0.3, tan);
  core.rect(buckets.panel, "E", m([-10.6, -6.35]), base, y(3.5), 0.05, cream);
  podium.band(buckets.trim, y(7.6), y(7.74), 0.07, anthracite);

  for (const side of [front, rear]) {
    for (const u of [[-8.1, -3.8], [2.9, 7.1]] as Span[]) s.rect(buckets.panel, side, u, y(13.2), y(55.7), 0.03, tan);
    s.rect(buckets.panel, side, [-3.8, 2.8], y(13.2), y(55.7), 0.05, white);
    for (const u of lower) for (const h of [7.85, 10.55]) s.window(buckets, side, u, y(h), y(h + 2.45), glass);
    windows(buckets, s, side, long, y(13.2), y(55.7), 15);
    crown(buckets, s, side, [-23, 23], [-19.2, 18.3], [[y(55.7), y(58.55)], [y(58.55), y(61.4)]]);
  }
  for (const side of ["E", "W"] as const) {
    const [l, r] = side === "E" ? [-3.25, 2.75] : [-2.75, 3.25];
    s.rect(buckets.panel, side, [l + 0.05, r - 0.05], y(7.7), y(61.4), 0.04, cream);
    for (const u of [[-8, -6.1], [-0.8, 1.1], [6, 8]] as Span[]) for (const h of [8.3, 11.05]) s.window(buckets, side, u, y(h), y(h + 1.85), glass);
    windows(buckets, s, side, [[-8, -6.1], [6, 8]], y(13.2), y(55.7), 15);
    windows(buckets, s, side, [[-0.8, 1.1]], y(13.2), y(61.4), 17);
    crown(buckets, s, side, [-14, l], [-9.6, -3.7], [[y(55.7), y(58.55)], [y(58.55), y(61.4)]]);
    crown(buckets, s, side, [r, 14], [4.2, 10.1], [[y(55.7), y(58.55)], [y(58.55), y(61.4)]]);
  }
  // The recess at each end keeps its pale returns down to the podium.
  s.ring.forEach((p, i) => {
    const q = s.ring[(i + 1) % s.ring.length], x = (p[0] + q[0]) / 2, z = (p[1] + q[1]) / 2;
    const d = [x - s.centre[0], z - s.centre[1]], [ex, ez] = s.normal("E");
    if (Math.abs(d[0] * ex + d[1] * ez) > 15 && Math.abs(s.along("E", [x, z])) < 4 && Math.hypot(q[0] - p[0], q[1] - p[1]) < 3) {
      addWallBand(buckets.panel, p, q, 0, 1, y(7.7), y(13.2), 0.03, cream);
    }
  });
  for (const side of ["N", "E", "S", "W"] as const) s.ledge(buckets.trim, side, [-25, 25], y(13.06), y(13.26), 0.28, cream);
  cap(buckets, s, y(61.4), 28.3, 13.1);
}

export function buildRezOneTower(b: Building, buckets: EastBuckets, terrain: Terrain): void {
  if (b.id === "w1061535234" || b.id === "w466403500") buildStreetTower(b, buckets, terrain);
  else buildCourtTower(b, buckets, terrain);
}
