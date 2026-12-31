import { addPrism, color } from "./a05Shell";
import type { EastBuckets } from "./eastShared";

// Tall grass, rust plumes and goldenrod for the wild ground along Laurel Creek. Areas on both sides of a border draw them
// alike and on the same grid, so a meadow runs on without a seam.

export type MeadowPlant = "gold" | "grass" | "rust";
const REED = [0x8f9a55, 0x7d8c4b, 0xa09a5c].map(color), HEAD = color(0x6b4a30);
const GOLD = [0xc7a53f, 0xb8963a].map(color), STEM = color(0x62803d), GRASS = [0x7d8c4b, 0x8f9a55, 0x6f8444, 0xa09a5c].map(color), PLUME = [0xb9a46c, 0xa3835c, 0x8f6d4c].map(color);

/** Spacing of the tall grass, and the corner its grid starts from, in plot metres. */
export const MEADOW_STEP = 1.3, MEADOW_FROM: [x: number, z: number] = [-900, -450];

/** A steady number from 0 to 1 for a place. */
export const chance = (x: number, z: number, salt: number): number => { const s = Math.sin(x * 127.1 + z * 311.7 + salt * 74.7) * 43758.5453; return s - Math.floor(s); };
/** Even waves of about ten metres, which gather the plants into groups. */
export const waves = (x: number, z: number, salt = 9): number => {
  const u = x / 10, v = z / 10, i = Math.floor(u), j = Math.floor(v), s = (u - i) ** 2 * (3 - 2 * (u - i)), t = (v - j) ** 2 * (3 - 2 * (v - j)), on = (p: number, q: number) => chance(p, q, salt);
  return (on(i, j) * (1 - s) + on(i + 1, j) * s) * (1 - t) + (on(i, j + 1) * (1 - s) + on(i + 1, j + 1) * s) * t;
};

/** One plant at `e`, `n` on ground level `y`. `x`, `z` are the same place in plot metres and choose its colours. */
export function drawMeadowPlant(b: EastBuckets, e: number, n: number, y: number, r: number, h: number, kind: MeadowPlant, x: number, z: number): void {
  const k = Math.floor(chance(x, z, 8) * 12);
  if (kind !== "gold") {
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
}

/** Reeds beside the water: a few stiff stalks, every second one with a brown head. */
export function drawReeds(b: EastBuckets, e: number, n: number, y: number, r: number, h: number, x: number, z: number): void {
  const k = Math.floor(chance(x, z, 8) * 15);
  for (let i = 0; i < 5; i++) {
    const a = i * 2.4 + k, p = e + Math.cos(a) * r * 0.6, q = n + Math.sin(a) * r * 0.6, tall = h * (0.75 + chance(x + i, z, 5) * 0.35);
    addPrism(b.foliage, p, q, y, y + tall, 0.05, 0.13, 5, REED[(k + i) % 3]); if (i % 2) addPrism(b.foliage, p, q, y + tall, y + tall + 0.32, 0.035, 0.035, 5, HEAD);
  }
}
