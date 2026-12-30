import type { Vec2, WorldData } from "@wc/shared";
import { site, toSite } from "../a05Site";
import { A18_PLANS } from "../a18Plans";
import { inA18 } from "../a18Site";
import { A19_WALLS, at, HOUSES } from "../a19Plans";
import { DOORS, doorPoint, inA19, onCourt, RACKS } from "../a19Site";
import type { Obstacle } from "../collision";
import { MASK_ALL_PATHS, pointInRing as inside, type PavementIndex } from "../pavement";
import type { Terrain } from "../terrain";
import { addLeafyShrub } from "./a05Buildings";
import { addPrism, color } from "./a05Shell";
import { BENCHES, LAMPS, TABLES } from "./a19Grounds";
import { TRANSFORMERS } from "./a19Rev";
import { CARTS, DUMPSTERS, FLOODS, HYDRANTS } from "./a19Yards";
import { CROWNS, crownRadius, type EastBuckets, type SurveyedTree } from "./eastShared";
import { WEST_RES_SAT_TREES } from "./westResidencesTrees";

// Green spaces of Ron Eydt Village and Mackenzie King Village (A19). The lawns are mown, also under the trees. Tall grass with
// goldenrod and shrubs grows only on the banks of Laurel Creek and in the meadow by the playing courts, inside outlines traced
// from the satellite picture (2026) and checked on Street View. No bush stands anywhere else, except the beds and hedges below.

/** Plants of the last build: place, radius and height in plot metres. The checks read this. */
export const MEADOW_PLANTS: [x: number, z: number, r: number, h: number][] = [];

const LEAVES = [0x4c6b34, 0x5b7a37, 0x6d8140, 0x425f35, 0x74893f].map(color), WARM = [0x8a5a34, 0x9c7436, 0x7c4a3a].map(color), GOLD = [0xc7a53f, 0xb8963a].map(color), STEM = color(0x62803d);
const GRASS = [0x7d8c4b, 0x8f9a55, 0x6f8444, 0xa09a5c].map(color), PLUME = [0xb9a46c, 0xa3835c, 0x8f6d4c].map(color), BARK = color(0x5c4a3a), WILLOW = [0x93a552, 0x869a4a, 0xa0ad5c].map(color);
/** Where everything grows as it likes, in plot metres. The mown lawn starts at the outline, and the creek runs through it. */
export const WILD: Record<string, Vec2[]> = {
  // From the bridge of Rev Road to the bend of the creek beyond the border of A19, up to the mown strip beside the trail
  meadow: [[-688, -234.4], [-688, -230], [-676, -228], [-666, -224], [-661, -218], [-662, -211], [-657, -205], [-657, -199], [-650, -192], [-644, -186.5], [-637, -182], [-634, -175], [-630, -169], [-626, -162], [-622, -155], [-616, -148], [-610, -141.5], [-604, -136], [-599, -136], [-590, -140], [-578, -136], [-566, -132], [-553, -136], [-558.7, -154.8], [-564.9, -158.6], [-574.9, -178.5], [-580.1, -188.8], [-590.8, -200.2], [-631.6, -217.9], [-670.8, -234.5]],
  // The other bank, below the mown strip of the trail to Mackenzie King Village
  far: [[-688, -234.4], [-670.8, -234.5], [-631.6, -217.9], [-590.8, -200.2], [-580.1, -188.8], [-574.9, -178.5], [-564.9, -158.6], [-558, -162], [-567, -182], [-573, -194], [-583, -207], [-591, -214], [-598, -215.5], [-610, -218.5], [-619, -225], [-627, -227], [-632, -231], [-640, -234], [-647, -237], [-655, -238.5], [-670, -240], [-688, -240.5]],
  // Between the creek and the drive round the north houses, then behind the commons and along the forecourt to the bridge
  east: [[-905, -423.3], [-905, -428], [-893, -423], [-877, -419], [-870, -411], [-867, -404.5], [-863, -399], [-862, -391], [-859.5, -383.6], [-857, -377], [-854, -370], [-851.4, -362.7], [-849.5, -355.5], [-848.5, -350], [-848, -340], [-845, -325], [-842, -314], [-837, -305], [-829, -300], [-818, -297], [-811, -295], [-803, -289], [-797, -284], [-790.5, -283.6], [-785.5, -278], [-781, -271], [-779.5, -265.5], [-775, -259], [-771, -252], [-764, -248], [-756, -246.5], [-747, -245.5], [-733.6, -244], [-720, -243.2], [-712, -242.8], [-704.5, -244.5], [-697, -244.5], [-697, -235], [-728.6, -235.7], [-762.2, -239.4], [-778.1, -246.2], [-782.8, -252.7], [-789.5, -269.1], [-795.1, -278.3], [-828.3, -294.2], [-844.1, -307.2], [-848.9, -313.6], [-857.6, -350.7], [-868.7, -379.1], [-873.3, -394.6], [-892.8, -410.6]],
  // The bank under the trees in the west and behind the south houses
  west: [[-905, -423.3], [-892.8, -410.6], [-873.3, -394.6], [-868.7, -379.1], [-857.6, -350.7], [-848.9, -313.6], [-844.1, -307.2], [-828.3, -294.2], [-795.1, -278.3], [-789.5, -269.1], [-782.8, -252.7], [-778.1, -246.2], [-762.2, -239.4], [-728.6, -235.7], [-697, -235], [-697, -226.5], [-722, -226.5], [-734, -230.5], [-748, -232.5], [-763, -234.5], [-780, -241.5], [-788, -251], [-795, -266.5], [-799, -274], [-832, -289.5], [-849, -303.5], [-855, -312], [-863.5, -349], [-871, -355], [-874.5, -371], [-874.5, -378], [-879, -391.5], [-898, -407], [-905, -414]],
};
/** Metres from the middle of the creek that stay water. */
const WATER = 2.6;
/** Clipped hedges: both ends in plot metres, radius and height. One follows the trail to Mackenzie King Village. */
export const HEDGES: [Vec2, Vec2, number, number][] = [[[-674.5, -248], [-630.5, -240.6], 0.8, 1.15]];
/** Low beds along the walls round the court of Mackenzie King Village. */
export const BEDS: [Vec2, Vec2][] = [[[-631, -363.3], [-575, -363.3]], [[-574, -357], [-574, -344]]];
/** Trees on the banks and in the meadow, where the satellite picture shows their crowns: place and height. */
const BANK_TREES: [x: number, z: number, h: number][] = [
  [-682, -224, 11], [-667, -220.5, 11.5], [-655, -239.6, 8], [-638, -231, 6.5], [-633, -185, 8.5], [-608, -157, 9.5], [-578, -206, 8.5],
  [-712.7, -240.5, 7], [-742, -231, 7], [-728, -229.5, 8], [-776, -262, 8], [-774, -251, 8.5], [-800, -266, 9], [-801, -246.5, 9], [-790, -238, 9], [-821, -297, 9], [-808, -290, 8.5], [-799, -283.5, 8.5],
  [-882, -409, 8], [-868, -395, 8.5], [-849, -341, 6], [-843, -313, 7.5], [-863, -335, 9], [-859, -311, 9.5], [-845, -298, 9.5], [-833, -285.5, 9],
];
/** The wood behind the south houses and along the creek, where the satellite picture shows crown beside crown. */
const WOOD: Vec2[][] = [
  // From the creek to the verge of Westmount Road, round the open scrub in the west
  [[-905, -423], [-893, -407], [-880, -397], [-877, -385], [-874, -372], [-868, -358], [-862, -345], [-858, -325], [-853, -311], [-845, -303], [-830, -292], [-822, -287], [-837, -279], [-846, -274], [-851, -268], [-853, -258], [-851, -243], [-852, -236], [-848, -228], [-838, -226], [-833, -215], [-832, -208], [-838, -204], [-836, -184], [-843, -183], [-855, -193], [-868, -208], [-888, -233], [-906, -251], [-915, -267], [-925, -290], [-927, -305], [-931, -315], [-931, -326], [-917, -331], [-903, -336], [-897, -345], [-905, -352], [-927, -360], [-945, -358], [-960, -375], [-962, -447], [-905, -447]],
  // Between the creek and Columbia Street
  [[-905, -447], [-843, -447], [-840, -428], [-850, -417], [-868, -421], [-874, -418], [-880, -410], [-890, -412], [-905, -423]],
];
/** Open ground in the middle of the wood. */
const GLADE: Vec2[] = [[-880, -250], [-866, -250], [-862, -240], [-852, -236], [-852, -222], [-862, -226], [-870, -232], [-882, -236]];

/** A steady number from 0 to 1 for a place. */
const chance = (x: number, z: number, salt: number): number => { const s = Math.sin(x * 127.1 + z * 311.7 + salt * 74.7) * 43758.5453; return s - Math.floor(s); };
/** Even waves of about ten metres, which gather the plants into groups. */
const waves = (x: number, z: number, salt = 9): number => {
  const u = x / 10, v = z / 10, i = Math.floor(u), j = Math.floor(v), s = (u - i) ** 2 * (3 - 2 * (u - i)), t = (v - j) ** 2 * (3 - 2 * (v - j)), on = (p: number, q: number) => chance(p, q, salt);
  return (on(i, j) * (1 - s) + on(i + 1, j) * s) * (1 - t) + (on(i, j + 1) * (1 - s) + on(i + 1, j + 1) * s) * t;
};
const away = (x: number, z: number, [a, b]: Vec2, [c, d]: Vec2): number => { const u = c - a, v = d - b, t = Math.max(0, Math.min(1, ((x - a) * u + (z - b) * v) / (u * u + v * v || 1))); return Math.hypot(a + t * u - x, b + t * v - z); };

/** What the plants keep clear of. */
function surroundings(world: WorldData, pavement: PavementIndex) {
  const close = (r: Vec2[]) => r.some(([x, z]) => x > -1000 && x < -480 && z > -480 && z < -80);
  const rings = [...world.buildings.map(b => b.footprint.map(p => toSite(...p))), ...A19_WALLS, ...Object.values(A18_PLANS).map(p => p.ring)].filter(close).map(ring => ({ ring, x0: Math.min(...ring.map(p => p[0])), z0: Math.min(...ring.map(p => p[1])), x1: Math.max(...ring.map(p => p[0])), z1: Math.max(...ring.map(p => p[1])) }));
  /** Metres to the nearest wall, up to `most`. Inside a building it is zero. */
  const wall = (x: number, z: number, most: number) => { let d = most; for (const { ring, x0, z0, x1, z1 } of rings) { if (x < x0 - d || x > x1 + d || z < z0 - d || z > z1 + d) continue; if (inside(x, z, ring)) return 0; ring.forEach((p, i) => { d = Math.min(d, away(x, z, p, ring[(i + 1) % ring.length])); }); } return d; };
  const creek = (world.waterways ?? []).map(w => w.points.map(p => toSite(...p))).filter(close).flatMap(c => c.slice(1).map((q, i): [Vec2, Vec2] => [c[i], q]));
  /** Metres to the middle of the creek. */
  const water = (x: number, z: number) => creek.reduce((d, s) => Math.min(d, away(x, z, ...s)), 99);
  const paved = (x: number, z: number, room: number) => { const p = site(x, z); return pavement.inPathMask(...p, MASK_ALL_PATHS, room) || Array.from({ length: 8 }, (_, k): Vec2 => [x + room * Math.cos(k * Math.PI / 4), z + room * Math.sin(k * Math.PI / 4)]).some(q => onCourt(...q) || pavement.inParking(...site(...q))); };
  const doors = DOORS.map(d => { const [x, z] = doorPoint(d), [p, q] = doorPoint(d, 1); return { x, z, dx: p - x, dz: q - z, half: d.width / 2 + 0.6 }; });
  const spots: [number, number, number][] = [...[...BENCHES, ...TABLES].map(([e, n]): [number, number, number] => [...toSite(e, n), 1.9]), ...RACKS.map(([[x, z]]): [number, number, number] => [x, z, 3.4]), ...LAMPS.map(([x, z]): [number, number, number] => [x, z, 0.6]), ...FLOODS.map((p): [number, number, number] => [...p, 0.6]),
    ...DUMPSTERS.map(([u, v]): [number, number, number] => [...at("rev", u, v), 1.6]), ...[...CARTS, ...HYDRANTS].map(([u, v]): [number, number, number] => [...at("rev", u, v), 0.9]), ...TRANSFORMERS.map((u): [number, number, number] => [...at("rev", u + 0.95, -66.25), 1.7])];
  /** Free of doors, seats, racks, bins and the fenced yards. */
  const kept = (x: number, z: number, r: number) => doors.some(d => { const s = (x - d.x) * d.dx + (z - d.z) * d.dz, o = Math.abs((x - d.x) * d.dz - (z - d.z) * d.dx); return s > -0.5 - r && s < 4 + r && o < d.half + r; }) || spots.some(([u, v, w]) => Math.hypot(u - x, v - z) < w + r) || HOUSES.some(({ south, yard: [a, b] }) => x > a - r - 0.2 && x < b + r + 0.2 && z > south - r && z < south + 7.2 + r);
  return { wall, water, paved, kept };
}

const OUTLINES = Object.values(WILD);
/** Whether tall grass covers the ground there. */
export const isWild = (x: number, z: number): boolean => OUTLINES.some(ring => inside(x, z, ring));

/** Willows along the creek, each with room for its whole crown: place and height. */
export function meadowTrees(world: WorldData, pavement: PavementIndex, trunks: Vec2[]): [x: number, z: number, h: number][] {
  const { wall, paved, kept } = surroundings(world, pavement), stand = trunks.map(p => toSite(...p));
  return BANK_TREES.filter(([x, z, h]) => {
    const crown = h * 0.42; if (!inA19(...site(x, z)) && inA18(...site(x, z)) || paved(x, z, 1.6) || kept(x, z, 1) || stand.some(([u, v]) => Math.hypot(u - x, v - z) < 5.5) || wall(x, z, crown + 0.6) < crown + 0.6) return false;
    stand.push([x, z]); return true;
  });
}

/** More trees for the wood, between the surveyed ones, so that the crowns touch. */
export function woodTrees(world: WorldData, pavement: PavementIndex, trunks: Vec2[], willows: [number, number, number][]): SurveyedTree[] {
  const { wall, water, paved, kept } = surroundings(world, pavement), stand: Vec2[] = [...trunks.map(p => toSite(...p)), ...willows.map(([x, z]): Vec2 => [x, z])], trees: SurveyedTree[] = [];
  // Wide gaps fill first, then the smaller ones between them
  for (const room of [8.4, 7.4, 6.6]) for (let gz = -448; gz < -180; gz += 3) for (let gx = -964; gx < -820; gx += 3) {
    const x = gx + chance(gx, gz, 41) * 2.6, z = gz + chance(gx, gz, 42) * 2.6, [e, n] = site(x, z); if (!inA19(e, n) || !WOOD.some(ring => inside(x, z, ring)) || inside(x, z, GLADE) || water(x, z) < 4.5) continue;
    const pick = chance(gx, gz, 43), kind = pick < 0.1 ? "spruce" : "broad", h = (room > 7 ? 10.5 : 9) + chance(gx, gz, 44) * 3, crown = crownRadius(kind, h) + 0.7;
    if (stand.some(([u, v]) => Math.hypot(u - x, v - z) < room) || paved(x, z, 2.6) || kept(x, z, 1) || wall(x, z, crown) < crown) continue;
    stand.push([x, z]); trees.push({ e, n, kind, h, note: "satellite" });
  }
  return trees;
}

export function buildA19Planting(b: EastBuckets, world: WorldData, pavement: PavementIndex, terrain: Terrain, trunks: Vec2[], willows: [number, number, number][]): Obstacle[] {
  const { wall, water, paved, kept } = surroundings(world, pavement), ground = (x: number, z: number) => terrain.heightAt(...site(x, z)), stems = [...trunks, ...WEST_RES_SAT_TREES.map(([e, n]): Vec2 => [e, n])].map(p => toSite(...p)).filter(([x, z]) => x > -920 && x < -540 && z > -460 && z < -90), obstacles: Obstacle[] = []; MEADOW_PLANTS.length = 0;
  const lobe = (e: number, n: number, y0: number, y1: number, r: number, col: ReturnType<typeof color>) => { const h = y1 - y0; addPrism(b.foliage, e, n, y0, y0 + h * 0.4, r * 0.5, r, 8, col, false); addPrism(b.foliage, e, n, y0 + h * 0.4, y0 + h * 0.75, r, r * 0.8, 8, col, false); addPrism(b.foliage, e, n, y0 + h * 0.75, y1, r * 0.8, r * 0.2, 8, col); };
  for (const [x, z, h] of willows) {
    const [e, n] = site(x, z), y = ground(x, z), pick = Math.floor(chance(x, z, 6) * 3); stems.push([x, z]); CROWNS.push([e, n, y + h * 0.16, y + h, h * 0.42]);
    addPrism(b.trim, e, n, y - 0.5, y + h * 0.5, h * 0.034, h * 0.022, 7, BARK, false); lobe(e, n, y + h * 0.42, y + h, h * 0.34, WILLOW[pick]);
    // Branches hang in curtains all round
    for (let k = 0; k < 9; k++) { const a = k * 0.698 + chance(x, z, k), r = h * (0.27 + chance(z, x, k) * 0.05); addPrism(b.foliage, e + Math.cos(a) * r, n + Math.sin(a) * r, y + h * (0.16 + chance(x, k, 7) * 0.1), y + h * 0.66, h * 0.045, h * 0.1, 6, WILLOW[k % 3]); }
    obstacles.push({ footprint: [[e - 0.25, n - 0.25], [e + 0.25, n - 0.25], [e + 0.25, n + 0.25], [e - 0.25, n + 0.25]], maxY: y + 3 });
  }
  const grid = new Map<string, [number, number, number][]>(), key = (x: number, z: number) => `${Math.floor(x / 4)},${Math.floor(z / 4)}`;
  const fits = (x: number, z: number, r: number, wallRoom: number, tight = 0.72) => {
    for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (const [u, v, w] of grid.get(key(x + i * 4, z + j * 4)) ?? []) if (Math.hypot(u - x, v - z) < (w + r) * tight) return false;
    return !stems.some(([u, v]) => Math.abs(u - x) < 3 && Math.hypot(u - x, v - z) < r + 0.5) && !kept(x, z, r) && !paved(x, z, r + 0.5) && wall(x, z, r + wallRoom) >= r + wallRoom;
  };
  const plant = (x: number, z: number, r: number, h: number, kind: "shrub" | "warm" | "gold" | "grass" | "rust") => {
    const [e, n] = site(x, z), y = ground(x, z) - 0.06, k = Math.floor(chance(x, z, 8) * 12), entry: [number, number, number] = [x, z, r]; grid.set(key(x, z), [...grid.get(key(x, z)) ?? [], entry]); MEADOW_PLANTS.push([x, z, r, h]);
    if (kind === "shrub" || kind === "warm") { addLeafyShrub(b, e, n, y, r, h, kind === "warm" ? WARM[k % 3] : LEAVES[k % 5]); return; }
    if (kind === "grass" || kind === "rust") {
      // Blades lean apart from one root, with a few plumes above them
      const blade = kind === "rust" ? PLUME[1 + k % 2] : GRASS[k % 4];
      for (let i = 0; i < 16; i++) {
        const a = i * 2.4 + k, lean = r * (0.15 + (i % 8) * 0.13), u = Math.cos(a), v = Math.sin(a), root = r * 0.12 * (1 + i % 4), tall = y + h * (1.15 - (i % 8) * 0.07 - chance(x + i, z, 5) * 0.2), w = 0.055 + (i % 3) * 0.012;
        const p: [number, number, number] = [e + u * root - v * w, y, -(n + v * root + u * w)], q: [number, number, number] = [e + u * root + v * w, y, -(n + v * root - u * w)], t: [number, number, number] = [e + u * (root + lean), tall, -(n + v * (root + lean))], col = kind === "rust" ? (i % 3 ? blade : GRASS[1]) : i % 5 === 4 ? PLUME[0] : GRASS[(k + i) % 4];
        b.foliage.tri(p, q, t, col); b.foliage.tri(q, p, t, col);
      }
      return;
    }
    // Flowers stand in thin plumes over a low cushion of leaves
    addPrism(b.foliage, e, n, y, y + h * 0.6, r * 0.85, r * 0.6, 6, STEM);
    for (let i = 0; i < 9; i++) { const a = i * 2.4 + k, d = r * (0.1 + i * 0.09), p = e + Math.cos(a) * d, q = n + Math.sin(a) * d, tall = h * (0.8 + chance(x + i, z, 5) * 0.32); addPrism(b.foliage, p, q, y + h * 0.35, y + tall * 0.75, 0.02, 0.075, 3, STEM, false); addPrism(b.foliage, p, q, y + tall * 0.7, y + tall, 0.085, 0.015, 3, GOLD[(k + i) % 2], false); }
  };

  // Tall grass, goldenrod and shrubs, only inside their outlines. The village next door plants its own ground.
  for (let gz = -450; gz < -95; gz += 1.3) for (let gx = -900; gx < -540; gx += 1.3) {
    const x = gx + chance(gx, gz, 11) * 1.1, z = gz + chance(gx, gz, 12) * 1.1; if (!isWild(x, z) || water(x, z) < WATER || !inA19(...site(x, z)) && inA18(...site(x, z))) continue;
    const pick = chance(gx, gz, 13), size = chance(gx, gz, 14), gold = waves(x, z), rust = waves(x, z, 17), bush = waves(x, z, 23); if (pick > 0.93) continue;
    if (bush > 0.68 && pick < 0.14 && fits(x, z, 0.95 + size * 0.7, 2.2)) plant(x, z, 0.95 + size * 0.7, 1.5 + size * 0.9, chance(gx, gz, 16) < 0.12 ? "warm" : "shrub");
    else if (gold > 0.5 && pick < 0.75 && fits(x, z, 0.55, 1.4)) plant(x, z, 0.55, 1 + size * 0.45, "gold");
    else if (fits(x, z, 0.6, 1.4)) plant(x, z, 0.6, 0.85 + size * 0.5, rust > 0.64 ? "rust" : "grass");
  }

  // Clipped hedges, and low beds along the walls of the court
  const along = ([a, b]: Vec2, [c, d]: Vec2, step: number, set: (x: number, z: number, i: number) => void) => { const n = Math.max(1, Math.round(Math.hypot(c - a, d - b) / step)); for (let i = 0; i <= n; i++) set(a + (c - a) * i / n, b + (d - b) * i / n, i); };
  for (const [p, q, r, h] of HEDGES) {
    const line: Vec2[] = []; along(p, q, 1.5, (x, z) => { if (fits(x, z, r, 0.5, 0)) line.push([x, z]); }); if (line.length < 2) continue;
    const l = Math.hypot(q[0] - p[0], q[1] - p[1]), nx = -(q[1] - p[1]) / l, nz = (q[0] - p[0]) / l, spot = ([x, z]: Vec2, side: number, up: number): [number, number, number] => { const [e, n] = site(x + nx * side, z + nz * side); return [e, ground(x, z) + up, -n]; };
    type P = [number, number, number]; const core = (x: number, z: number): P => spot([x, z], 0, h * 0.4), heart = core((p[0] + q[0]) / 2, (p[1] + q[1]) / 2);
    /** One flat side, turned away from the middle of the hedge. */
    const face = (a: P, c: P, d: P, f: P, col: ReturnType<typeof color>, from: P) => {
      const [u, v] = [c, d].map(t => t.map((k, i) => k - a[i])), out = (u[1] * v[2] - u[2] * v[1]) * (a[0] - from[0]) + (u[2] * v[0] - u[0] * v[2]) * (a[1] - from[1]) + (u[0] * v[1] - u[1] * v[0]) * (a[2] - from[2]);
      const [x, y] = out > 0 ? [c, f] : [f, c]; b.foliage.tri(a, x, d, col); b.foliage.tri(a, d, y, col);
    };
    // Clipped flat: both sides lean in a little, and the top follows the ground
    const shape: [side: number, up: number][] = [[-r, -0.3], [-r, h * 0.8], [-r * 0.8, h], [r * 0.8, h], [r, h * 0.8], [r, -0.3]];
    line.slice(1).forEach((to, i) => shape.slice(1).forEach((s1, k) => { const s0 = shape[k], from = line[i]; face(spot(from, ...s0), spot(from, ...s1), spot(to, ...s1), spot(to, ...s0), LEAVES[k === 2 ? 1 : k % 2 ? 0 : 3], core((from[0] + to[0]) / 2, (from[1] + to[1]) / 2)); }));
    for (const end of [line[0], line[line.length - 1]]) { face(spot(end, ...shape[0]), spot(end, ...shape[1]), spot(end, ...shape[4]), spot(end, ...shape[5]), LEAVES[3], heart); face(spot(end, ...shape[1]), spot(end, ...shape[2]), spot(end, ...shape[3]), spot(end, ...shape[4]), LEAVES[3], heart); }
    line.forEach(([x, z]) => MEADOW_PLANTS.push([x, z, r, h]));
    obstacles.push({ footprint: ([[line[0], -r], [line[line.length - 1], -r], [line[line.length - 1], r], [line[0], r]] as [Vec2, number][]).map(([[x, z], d]) => site(x + nx * d, z + nz * d)), maxY: Math.max(...line.map(t => ground(...t))) + h });
  }
  for (const [p, q] of BEDS) along(p, q, 2.6, (x, z, i) => { const r = 0.4 + chance(x, z, 31) * 0.12; if (fits(x, z, r, 0.25)) plant(x, z, r, r * 1.5, i % 4 === 3 ? "warm" : "shrub"); });
  return obstacles;
}
