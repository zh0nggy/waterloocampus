import type { Vec2, WorldData } from "@wc/shared";
import { site, toSite } from "../a05Site";
import { DOORS } from "../a17Doors";
import { A17_WALLS } from "../a17Plans";
import { A17_RING, a17Flights, BENCHES, doorOut, inBed, inPlot, MOWN, onCourt, PAVILION, PLAY, SEAT_PADS, SOCCER_FIELD } from "../a17Site";
import { MASK_ALL_PATHS, pointInRing as inside, type PavementIndex } from "../pavement";
import type { Terrain } from "../terrain";
import { addLeafyShrub } from "./a05Buildings";
import { addPrism, color } from "./a05Shell";
import { CROWNS, type EastBuckets, type SurveyedTree } from "./eastShared";
import { chance, drawMeadowPlant, MEADOW_FROM, MEADOW_STEP, waves, type MeadowPlant } from "./meadowKit";

// The park between the colleges and Laurel Creek (A17), planted as Street View shows it: a thicket of tall shrubs with
// goldenrod along the water, willows and conifers on the bank, big maples by the trails and groups of shrubs in the lawn.
// Everything keeps clear of paving, water, doors, seats and the view that a bench faces.

/** Shrubs, flowers and reeds of the last build: place, radius and height in plot metres. The checks read this. */
export const PARK_PLANTS: [x: number, z: number, r: number, h: number][] = [];

export const LEAVES = [0x4c6b34, 0x5b7a37, 0x6d8140, 0x425f35, 0x74893f].map(color), WARM = [0x8a5a34, 0x9c7436, 0x7c4a3a].map(color), GOLD = color(0xd8b23a), WHITE = color(0xdedccb), STEM = color(0x62803d);
const REED = [0x8f9a55, 0x7d8c4b, 0xa09a5c].map(color), HEAD = color(0x6b4a30), BARK = color(0x5c4a3a), BIRCH = color(0xd9d5c8), WILLOW = [0x93a552, 0x869a4a, 0xa0ad5c].map(color), PALE = [0x7f9c4a, 0x8ba553].map(color), MAPLE = [0xb5673a, 0xc08a3e, 0x9d5236].map(color);
/** Greens with shrubs: outline box, and how much grows in the open lawn (0 to 1). */
const GREENS: [x0: number, z0: number, x1: number, z1: number, lawn: number][] = [[-330, 150, -104, 470, 0.5], [-215, -100, -96, 62, 0.35], [-460, -10, -385, 200, 0.4], [-392, 200, -340, 440, 0.3]];

/** The wood along Laurel Creek, from the edge of V1 Green to the walks at the lots and Health Services, traced from the satellite
 * picture. It is the same wood as in A18 and reaches a little over the border, where A18 takes over. */
const WOOD: Vec2[] = [[-338.4, -145.9], [-324.1, -133.1], [-303.5, -123.5], [-294.2, -125], [-293.3, -114.8], [-295.2, -103.6], [-287, -95.8], [-281.2, -85.6], [-274.1, -73.1], [-261.3, -72], [-247.7, -77.4], [-235.5, -84.7], [-221.4, -91], [-208.8, -96.9], [-200.5, -115.9], [-181.6, -112.5], [-178.7, -101.3], [-169.4, -100.4], [-166, -110], [-157, -103], [-161, -84], [-170, -73], [-181, -68], [-188, -66], [-197, -58], [-205, -54], [-211, -47], [-213, -39], [-221, -29], [-229, -19], [-247, -19.5], [-250, -13], [-262, -12], [-300, -14.5], [-327, -17], [-335, -22], [-400, -23.5], [-422, -24], [-475, -25], [-480, -60], [-420, -110], [-345, -165]];
export const inWood = (x: number, z: number): boolean => inside(x, z, WOOD) && inPlot(x, z);

/** Beds, groves and thickets with shrubs, as the satellite picture shows them. Every other lawn is mown and has only trees. */
export const GROWN: Vec2[][] = [
  /* grove west of Renison */ [[-416, 12], [-404, 3], [-388, 8], [-378, 6], [-380, 14], [-392, 28], [-404, 46], [-399, 60], [-407, 66], [-417, 58]],
  /* belt along Westmount Road */ [[-463, 12], [-455, 24], [-444, 55], [-430, 78], [-428, 108], [-437, 112], [-441, 92], [-446, 70], [-462, 38], [-468, 22]],
  /* beside the chapel of Renison */ [[-392, 88], [-383, 94], [-378, 110], [-390, 104]], [[-377, 112], [-367, 118], [-357, 130], [-364, 134], [-377, 125]],
  /* between the two lanes */ [[-318, 3], [-312, 3], [-308, 30], [-307, 56], [-313, 50], [-318, 22]], [[-314, 60], [-303, 62], [-300, 84], [-304, 92], [-312, 90]],
  /* garden south-east of Renison */ [[-334, 64], [-318, 72], [-316, 86], [-326, 94], [-332, 84], [-322, 80]], [[-346, 88], [-334, 88], [-332, 104], [-338, 114], [-348, 108]], [[-303, 112], [-296, 116], [-296, 128], [-301, 124]],
  /* south of the Renison residences */ [[-342, 140], [-334, 136], [-330, 150], [-340, 160], [-350, 158]], [[-368, 133], [-362, 136], [-366, 148], [-371, 143]], [[-366, 158], [-352, 158], [-340, 170], [-352, 178], [-368, 172]],
  /* round Health Services */ [[-157, -19], [-147, -28], [-140, -22], [-146, -15]], [[-152, 0], [-140, -8], [-134, -4], [-136, 10], [-143, 14], [-150, 8]], [[-122, -14], [-112, -18], [-107, 30], [-113, 30], [-120, 8]],
  /* St. Jerome's */ [[-268, 83], [-244, 99], [-246, 104], [-268, 91]], [[-252, 108], [-240, 104], [-236, 116], [-246, 124], [-254, 120]], [[-206, 122], [-182, 132], [-186, 142], [-200, 146], [-208, 134]], [[-232, 140], [-214, 136], [-200, 150], [-208, 158], [-226, 156], [-234, 150]],
  /* wood east of St. Jerome's */ [[-150, 118], [-132, 108], [-104, 104], [-100, 190], [-150, 190], [-160, 168], [-146, 150], [-138, 130]],
  /* grove between St. Jerome's and the trail */ [[-262, 172], [-240, 172], [-205, 178], [-190, 165], [-150, 175], [-150, 240], [-182, 232], [-200, 228], [-220, 222], [-235, 212], [-247, 205], [-255, 190]],
  /* both sides of the trail by the creek */ [[-232, 232], [-200, 234], [-188, 236], [-200, 252], [-225, 262], [-232, 250]], [[-196, 246], [-180, 232], [-150, 235], [-160, 300], [-190, 330], [-210, 300], [-222, 282], [-212, 272]],
  /* bank of the pond at Conrad Grebel */ [[-250, 292], [-228, 300], [-215, 310], [-228, 345], [-240, 362], [-244, 380], [-238, 420], [-250, 455], [-262, 470], [-270, 440], [-252, 430], [-256, 400], [-264, 370], [-262, 362], [-248, 345], [-244, 320]],
  /* United College */ [[-302, 274], [-292, 280], [-294, 294], [-304, 290]], [[-334, 268], [-322, 262], [-320, 284], [-334, 282]],
  /* Conrad Grebel */ [[-302, 344], [-284, 352], [-270, 352], [-272, 366], [-290, 372], [-302, 360]], [[-298, 374], [-284, 374], [-288, 386], [-292, 386]], [[-379, 332], [-372, 330], [-345, 395], [-350, 404], [-362, 392], [-376, 355]], [[-341, 362], [-336, 360], [-322, 388], [-330, 392], [-338, 380]],
  [[-328, 420], [-318, 436], [-322, 450], [-314, 458], [-300, 456], [-300, 461], [-316, 464], [-330, 446], [-333, 428]], [[-310, 464], [-288, 458], [-284, 464], [-292, 472], [-306, 472]], [[-280, 404], [-262, 398], [-256, 420], [-270, 425]], [[-332, 338], [-316, 336], [-314, 354], [-326, 350]],
];
export const inGrown = (x: number, z: number): boolean => GROWN.some(ring => inside(x, z, ring));

const away = (x: number, z: number, [a, b]: Vec2, [c, d]: Vec2): number => { const u = c - a, v = d - b, t = Math.max(0, Math.min(1, ((x - a) * u + (z - b) * v) / (u * u + v * v || 1))); return Math.hypot(a + t * u - x, b + t * v - z); };
const around = (ring: Vec2[]): [Vec2, Vec2][] => ring.map((p, i) => [p, ring[(i + 1) % ring.length]]);

/** What the plants keep clear of. */
/** The formal garden of St. Jerome's has its own beds between straight walks, and nothing wild. */
const GARDEN: Vec2[] = [[-233, 158.5], [-216, 131], [-191, 145], [-210, 169]];
function surroundings(world: WorldData, pavement: PavementIndex) {
  const close = (ring: Vec2[]) => ring.some(([x, z]) => x > -500 && x < -60 && z > -140 && z < 520);
  const ponds = (world.water ?? []).map(w => w.footprint.map(p => toSite(...p))).filter(close), creeks = (world.waterways ?? []).map(w => w.points.map(p => toSite(...p))).filter(close);
  const shore = ponds.flatMap(around), stream = creeks.flatMap(c => c.slice(1).map((q, i): [Vec2, Vec2] => [c[i], q])), walls = [...world.buildings.map(b => b.footprint.map(p => toSite(...p))).filter(close), ...A17_WALLS];
  /** Metres to the water. In the water it is below zero. */
  const water = (x: number, z: number) => Math.min(ponds.some(p => inside(x, z, p)) ? -1 : Math.min(99, ...shore.map(s => away(x, z, ...s))), ...stream.map(s => away(x, z, ...s) - 2.2));
  const built = (x: number, z: number, room: number) => walls.some(w => inside(x, z, w) || around(w).some(s => away(x, z, ...s) < room));
  const paved = (x: number, z: number, room: number) => { const p = site(x, z); return pavement.inPathMask(...p, MASK_ALL_PATHS, room) || Array.from({ length: 8 }, (_, k): Vec2 => [x + room * Math.cos(k * Math.PI / 4), z + room * Math.sin(k * Math.PI / 4)]).some(q => onCourt(...q) || pavement.inParking(...site(...q))); };
  // Stairs, ramps and the way out of every door stay free
  const passing = (x: number, z: number, r: number) => a17Flights.some(f => { const s = (x - f.x) * f.dx + (z - f.z) * f.dz, o = Math.abs((x - f.x) * f.dz - (z - f.z) * f.dx); return s > -f.landing - r - 0.4 && s < (f.run ?? 0) + r + 0.4 && o < f.width / 2 + r + 0.4; }) || DOORS.some(d => away(x, z, doorOut(d, 0), doorOut(d, 1.6)) < r + 1);
  const mown = [...MOWN, SOCCER_FIELD].map(ring => ({ ring, box: [Math.min(...ring.map(p => p[0])), Math.min(...ring.map(p => p[1])), Math.max(...ring.map(p => p[0])), Math.max(...ring.map(p => p[1]))] }));
  const short = (x: number, z: number, r: number) => mown.some(({ ring, box: [a, b, c, d] }) => x > a - r && z > b - r && x < c + r && z < d + r && (inside(x, z, ring) || around(ring).some(s => away(x, z, ...s) < r)));
  const kept = (x: number, z: number, r: number) => short(x, z, r) || inBed(x, z) || passing(x, z, r) || inside(x, z, GARDEN) || Math.hypot(x - PAVILION[0], z - PAVILION[1]) < 13 + r || inside(x, z, PLAY) || around(PLAY).some(s => away(x, z, ...s) < 1.5 + r) || SEAT_PADS.some(p => inside(x, z, p) || around(p).some(s => away(x, z, ...s) < r + 0.3))
    || BENCHES.some(([p, q, dx, dz]) => { const l = Math.hypot(dx, dz), s = ((x - p) * dx + (z - q) * dz) / l, o = Math.abs((x - p) * dz - (z - q) * dx) / l; return s > 0 && s < 12 && o < 1.8 + s * 0.15 + r; });
  return { water, built, paved, kept };
}

/** More trees for the park: big maples in the open, conifers and willows near the water, and young ones between them. */
export function parkTrees(world: WorldData, pavement: PavementIndex, present: Vec2[]): { surveyed: SurveyedTree[]; own: [x: number, z: number, kind: "willow" | "birch" | "maple", h: number][] } {
  const { water, built, paved, kept } = surroundings(world, pavement), stand = present.map(p => toSite(...p)), surveyed: SurveyedTree[] = [], own: [number, number, "willow" | "birch" | "maple", number][] = [];
  GREENS.forEach(([x0, z0, x1, z1, lawn]) => {
    for (let gz = z0; gz < z1; gz += 6.5) for (let gx = x0; gx < x1; gx += 6.5) {
      const x = gx + chance(gx, gz, 1) * 5, z = gz + chance(gx, gz, 2) * 5; if (!inPlot(x, z) || inWood(x, z) || chance(gx, gz, 3) > lawn * 1.1) continue;
      const wet = water(x, z); if (wet < 1.8 || stand.some(([u, v]) => Math.hypot(u - x, v - z) < 6.8) || paved(x, z, 2.2) || kept(x, z, 1) || built(x, z, wet < 12 ? 7 : 11)) continue;
      const pick = chance(gx, gz, 4), size = chance(gx, gz, 5), [e, n] = site(x, z); stand.push([x, z]);
      if (wet < 7 && pick < 0.4) own.push([x, z, "willow", 8.5 + size * 4]);
      else if (wet < 16 && pick < 0.75) surveyed.push({ e, n, kind: pick < 0.55 ? "spruce" : "pine", h: 8 + size * 7, note: "bank" });
      else if (pick < 0.2) own.push([x, z, "maple", 8 + size * 5]);
      else if (pick < 0.42) own.push([x, z, "birch", 6.5 + size * 3.5]);
      else if (pick < 0.82) surveyed.push({ e, n, kind: "broad", h: 9 + size * 6, note: "park" });
      else surveyed.push({ e, n, kind: "young", h: 3.2 + size * 1.6, note: "park" });
    }
  });
  // In the wood the crowns touch each other
  for (let gz = -170; gz < 0; gz += 6) for (let gx = -480; gx < -150; gx += 6) {
    const x = gx + chance(gx, gz, 1) * 4.5, z = gz + chance(gx, gz, 2) * 4.5; if (!inWood(x, z) || water(x, z) < 2.3 || chance(gx, gz, 3) > 0.8) continue;
    if (stand.some(([u, v]) => Math.hypot(u - x, v - z) < 7.2) || paved(x, z, 2.6) || kept(x, z, 1) || built(x, z, 5)) continue;
    const [e, n] = site(x, z); stand.push([x, z]); surveyed.push({ e, n, kind: chance(gx, gz, 4) < 0.08 ? "spruce" : "broad", h: 8.5 + chance(gx, gz, 5) * 5, note: "wood" });
  }
  return { surveyed, own };
}

export function buildA17Planting(b: EastBuckets, world: WorldData, pavement: PavementIndex, terrain: Terrain, trunks: Vec2[], own: [number, number, "willow" | "birch" | "maple", number][], lamps: [number, number, number][]): void {
  const { water, built, paved, kept } = surroundings(world, pavement), ground = (x: number, z: number) => terrain.heightAt(...site(x, z)), stems = trunks.map(p => toSite(...p)); PARK_PLANTS.length = 0;
  const lobe = (e: number, n: number, y0: number, y1: number, r: number, col: ReturnType<typeof color>) => { const h = y1 - y0; addPrism(b.foliage, e, n, y0, y0 + h * 0.4, r * 0.5, r, 8, col, false); addPrism(b.foliage, e, n, y0 + h * 0.4, y0 + h * 0.75, r, r * 0.8, 8, col, false); addPrism(b.foliage, e, n, y0 + h * 0.75, y1, r * 0.8, r * 0.2, 8, col); };
  for (const [x, z, kind, h] of own) {
    const [e, n] = site(x, z), y = ground(x, z), pick = Math.floor(chance(x, z, 6) * 3); stems.push([x, z]); CROWNS.push([e, n, y + h * (kind === "willow" ? 0.16 : 0.3), y + h, h * (kind === "willow" ? 0.46 : kind === "maple" ? 0.38 : 0.27)]);
    if (kind === "willow") {
      addPrism(b.trim, e, n, y - 0.5, y + h * 0.5, h * 0.034, h * 0.022, 7, BARK, false); lobe(e, n, y + h * 0.42, y + h, h * 0.36, WILLOW[pick]);
      // Branches hang in curtains all round
      for (let k = 0; k < 9; k++) { const a = k * 0.698 + chance(x, z, k), r = h * (0.3 + chance(z, x, k) * 0.07); addPrism(b.foliage, e + Math.cos(a) * r, n + Math.sin(a) * r, y + h * (0.16 + chance(x, k, 7) * 0.1), y + h * 0.66, h * 0.045, h * 0.12, 6, WILLOW[k % 3]); }
    } else if (kind === "birch") for (let k = 0; k < 3; k++) {
      const a = k * 2.1 + pick, p = e + Math.cos(a) * 0.45, q = n + Math.sin(a) * 0.45, tall = h * (1 - k * 0.12); addPrism(b.trim, p, q, y - 0.4, y + tall * 0.7, 0.1, 0.06, 6, BIRCH, false); lobe(p + Math.cos(a) * h * 0.09, q + Math.sin(a) * h * 0.09, y + tall * 0.34, y + tall, h * 0.17, PALE[k % 2]);
    } else {
      addPrism(b.trim, e, n, y - 0.5, y + h * 0.45, h * 0.027, h * 0.017, 7, BARK, false); lobe(e, n, y + h * 0.3, y + h, h * 0.31, MAPLE[pick]);
      for (let k = 0; k < 3; k++) { const a = k * 2.094 + pick, r = h * 0.17; lobe(e + Math.cos(a) * r, n + Math.sin(a) * r, y + h * (0.27 + k * 0.05), y + h * (0.72 + k * 0.05), h * 0.21, MAPLE[(pick + (k ? 0 : 1)) % 3]); }
    }
  }
  const placed: [number, number, number][] = [], grid = new Map<string, [number, number, number][]>(), key = (x: number, z: number) => `${Math.floor(x / 4)},${Math.floor(z / 4)}`;
  const fits = (x: number, z: number, r: number, wall = 1.4, edge = 0.45, tight = 0.72) => {
    for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (const [u, v, w] of grid.get(key(x + i * 4, z + j * 4)) ?? []) if (Math.hypot(u - x, v - z) < (w + r) * tight) return false;
    return !stems.some(([u, v]) => Math.hypot(u - x, v - z) < r + 0.5) && !lamps.some(([u, v]) => Math.hypot(u - x, v - z) < r + 0.9) && !paved(x, z, r + edge) && !kept(x, z, r) && !built(x, z, r + wall);
  };
  const plant = (x: number, z: number, r: number, h: number, kind: "shrub" | "warm" | "gold" | "white" | "reed" | "wild", wild: MeadowPlant = "grass") => {
    const [e, n] = site(x, z), y = ground(x, z) - 0.06, k = Math.floor(chance(x, z, 8) * 15), entry: [number, number, number] = [x, z, r]; placed.push(entry); grid.set(key(x, z), [...grid.get(key(x, z)) ?? [], entry]); PARK_PLANTS.push([x, z, r, h]);
    if (kind === "shrub" || kind === "warm") { addLeafyShrub(b, e, n, y, r, h, kind === "warm" ? WARM[k % 3] : LEAVES[k % 5]); return; }
    if (kind === "wild") { drawMeadowPlant(b, e, n, y, r, h, wild, x, z); return; }
    // Flowers stand in thin plumes over a low cushion of leaves
    if (kind !== "reed") addPrism(b.foliage, e, n, y, y + h * 0.5, r * 0.85, r * 0.6, 7, STEM);
    for (let i = 0; i < (kind === "reed" ? 5 : 7); i++) {
      const a = i * 2.4 + k, d = r * (kind === "reed" ? 0.6 : 0.2 + (i % 3) * 0.24), p = e + Math.cos(a) * d, q = n + Math.sin(a) * d, tall = h * (0.75 + chance(x + i, z, 5) * 0.35);
      if (kind === "reed") { addPrism(b.foliage, p, q, y, y + tall, 0.05, 0.13, 5, REED[(k + i) % 3]); if (i % 2) addPrism(b.foliage, p, q, y + tall, y + tall + 0.32, 0.035, 0.035, 5, HEAD); continue; }
      addPrism(b.foliage, p, q, y + h * 0.4, y + tall * 0.75, 0.03, 0.09, 5, STEM, false); addPrism(b.foliage, p, q, y + tall * 0.7, y + tall, 0.11, 0.03, 5, kind === "gold" ? GOLD : WHITE);
    }
  };
  // The wood, planted as on the A18 side of the border: flowers and grass along its edge and the creek, dense shrubs behind them, and
  // fewer in the shade
  const rim = (x: number, z: number) => Math.min(99, ...around(WOOD).map(s => away(x, z, ...s)));
  for (let gz = MEADOW_FROM[1] + Math.floor(280 / MEADOW_STEP) * MEADOW_STEP; gz < 0; gz += MEADOW_STEP) for (let gx = MEADOW_FROM[0] + Math.floor(420 / MEADOW_STEP) * MEADOW_STEP; gx < -150; gx += MEADOW_STEP) {
    const x = gx + chance(gx, gz, 11) * 1.1, z = gz + chance(gx, gz, 12) * 1.1; if (!inWood(x, z)) continue; const wet = water(x, z) - 0.4; if (wet < 0) continue;
    const open = Math.min(rim(x, z), wet), pick = chance(gx, gz, 13), size = chance(gx, gz, 14), r = 0.9 + size * 0.8;
    if (open < 2.2) {
      if (pick >= 0.62) continue;
      if (waves(x, z) > 0.45 && fits(x, z, 0.55)) plant(x, z, 0.55, 1 + size * 0.45, "wild", "gold"); else if (fits(x, z, 0.6)) plant(x, z, 0.6, 0.85 + size * 0.5, "wild", waves(x, z, 17) > 0.64 ? "rust" : "grass");
    } else if (pick < Math.max(0.055, 0.3 - Math.max(0, open - 9) * 0.03) && fits(x, z, r, 2.2, 0.45, 0.85)) plant(x, z, r, r * (1.35 + chance(gx, gz, 15) * 0.4), chance(gx, gz, 16) < 0.12 ? "warm" : "shrub");
  }
  GREENS.forEach(([x0, z0, x1, z1, lawn]) => {
    for (let gz = z0; gz < z1; gz += 2) for (let gx = x0; gx < x1; gx += 2) {
      const x = gx + chance(gx, gz, 11) * 1.7, z = gz + chance(gx, gz, 12) * 1.7; if (!inPlot(x, z) || inWood(x, z)) continue;
      const wet = water(x, z), pick = chance(gx, gz, 13), size = chance(gx, gz, 14), group = waves(x, z); if (wet < 0.35) continue;
      if (wet < 1.5) { if (pick < 0.6 && fits(x, z, 0.4)) plant(x, z, 0.4, 1.1 + size * 0.6, "reed"); continue; }
      const bank = wet < 9; if (!bank && !inGrown(x, z)) continue; const thick = bank ? 0.35 + lawn * 0.75 * group : group > 0.66 && !built(x, z, 8) ? lawn * 1.1 : 0; if (pick > thick) continue;
      const kind = chance(gx, gz, 15), big = 1 + size * (bank ? 0.8 : 0.45), small = 0.45 + size * 0.3;
      if (kind < (bank ? 0.42 : 0.34) && fits(x, z, big)) plant(x, z, big, big * (1.25 + size * 0.35), chance(gx, gz, 16) < 0.08 ? "warm" : "shrub");
      else if (kind < 0.7 && fits(x, z, small)) plant(x, z, small, small * 1.7, kind < (bank ? 0.46 : 0.38) ? "warm" : "shrub");
      else if (fits(x, z, 0.45)) plant(x, z, 0.45, 0.8 + size * 0.35, kind < 0.92 ? "gold" : "white");
    }
  });
  // No bed or grove stays empty: where nothing grows nearby, a group of shrubs with a few flowers stands
  const xs = A17_RING.map(p => p[0]), zs = A17_RING.map(p => p[1]), bare = (x: number, z: number) => !stems.some(([u, v]) => Math.hypot(u - x, v - z) < 2) && !placed.some(([u, v]) => Math.hypot(u - x, v - z) < 4);
  for (let gz = Math.min(...zs); gz < Math.max(...zs); gz += 1.5) for (let gx = Math.min(...xs); gx < Math.max(...xs); gx += 1.5) {
    // A narrow strip or a small court takes low shrubs nearer to its walls and edges
    const sizes = [[0.95 + chance(gx, gz, 23) * 0.5, 1.4, 0.45], [0.65, 1.4, 0.45], [0.42, 0.5, 0.3], [0.36, 0.25, 0.2]], tries = [0, 2, 4, 6].map((k): Vec2 => [gx + chance(gx, gz, 21 + k * 10) * 1.5, gz + chance(gx, gz, 22 + k * 10) * 1.5]).filter(([x, z]) => inPlot(x, z) && inGrown(x, z) && !inWood(x, z));
    const spot = sizes.flatMap(([r, wall, edge]) => tries.map(([x, z]) => ({ x, z, r, wall, edge }))), first = spot[0]; if (!first || !bare(first.x, first.z)) continue;
    const found = spot.find(({ x, z, r, wall, edge }) => fits(x, z, r, wall, edge) && water(x, z) >= 1.5); if (!found) continue;
    const { x, z, r: big } = found, size = chance(gx, gz, 23), pick = chance(gx, gz, 24); plant(x, z, big, big * (1.2 + size * 0.3), pick < 0.12 ? "warm" : "shrub");
    for (let k = 0; k < 4; k++) { const a = k * 1.57 + pick * 6, r = k % 2 ? 0.45 : 0.5 + size * 0.2, d = big + r + 0.1 + k * 0.25, u = x + Math.cos(a) * d, v = z + Math.sin(a) * d; if (inPlot(u, v) && inGrown(u, v) && water(u, v) > 1.5 && fits(u, v, r)) plant(u, v, r, r * 1.7, k === 1 ? "gold" : k === 3 && size > 0.5 ? "white" : "shrub"); }
  }
}
