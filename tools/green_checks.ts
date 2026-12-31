import assert from "node:assert/strict";
import type * as THREE from "three";
import type { Vec2, WorldData } from "@wc/shared";
import { site, toSite } from "../client/src/a05Site";
import type { Obstacle } from "../client/src/collision";
import { PARK_PLANTS } from "../client/src/landmarks/a17Planting";
import { VILLAGE_PLANTS } from "../client/src/landmarks/a18Planting";
import { MEADOW_PLANTS as A19_PLANTS } from "../client/src/landmarks/a19Planting";
import { WILD_PLANTS } from "../client/src/landmarks/a20Planting";
import { MEADOW_PLANTS as A21_PLANTS } from "../client/src/landmarks/a21Planting";
import { MEADOW_PLANTS as A22_PLANTS } from "../client/src/landmarks/a22Planting";
import { MEADOW_PLANTS as A23_PLANTS } from "../client/src/landmarks/a23Planting";
import { CROWNS } from "../client/src/landmarks/eastShared";
import { BANK, GREEN_CROWNS, GREEN_PLANTS, greenRoom, inGreens, wildAt } from "../client/src/landmarks/greenPlanting";
import { WILD } from "../client/src/landmarks/greenOutlines";
import { MASK_ALL_PATHS, PavementIndex, pointInRing } from "../client/src/pavement";
import { creekHalf, type Terrain } from "../client/src/terrain";
import { ZONES } from "../client/src/zones";

// Checks for the green spaces (user, 2026-12-30): grass, bushes and trees run on over every border between areas, and stand all round every
// piece of water, as the satellite picture shows them. Borders and banks are checked on the whole map, the ground itself in A09 to A16.

type Plant = [x: number, z: number, r: number, h: number];
const say = (x: number, z: number) => { const area = [...ZONES].find(([, ring]) => pointInRing(...site(x, z), ring))?.[0] ?? "outside"; return `${area} ${x.toFixed(1)},${z.toFixed(1)}`; };

/** Places in squares of 4 m. */
export class Near {
  private cells = new Map<string, Vec2[]>();
  constructor(spots: Vec2[]) { for (const p of spots) { const k = `${Math.floor(p[0] / 4)},${Math.floor(p[1] / 4)}`, has = this.cells.get(k); if (has) has.push(p); else this.cells.set(k, [p]); } }
  /** How many stand within `reach` metres and pass the test. */
  count(x: number, z: number, reach: number, test: (p: Vec2) => boolean = () => true): number {
    let n = 0; const s = Math.ceil(reach / 4), i = Math.floor(x / 4), j = Math.floor(z / 4);
    for (let a = -s; a <= s; a++) for (let b = -s; b <= s; b++) for (const p of this.cells.get(`${i + a},${j + b}`) ?? []) if (Math.hypot(p[0] - x, p[1] - z) < reach && test(p)) n++;
    return n;
  }
}

/** The planting beside a border is about as dense on both sides. `free` is ground where something could grow. */
export function seamFaults(plants: Near, borders: [Vec2, Vec2][], free: (x: number, z: number) => boolean, reach = 6, many = 6): { faults: string[]; checked: number } {
  const faults: string[] = []; let checked = 0;
  for (const [[a, b], [c, d]] of borders) {
    const l = Math.hypot(c - a, d - b), u = (c - a) / l, v = (d - b) / l;
    for (let s = 3; s < l - 3; s += 4) {
      const x = a + u * s, z = b + v * s, side = (k: number) => { const spots = [1, 2.5, 4, 5.5].flatMap(q => [-3, -1, 1, 3].map((t): Vec2 => [x + u * t - v * q * k, z + v * t + u * q * k])); return spots.filter(p => free(...p)).length / spots.length; };
      // Both sides need room for plants: a trail, a wall or water along the border ends a meadow for good
      const room = [side(1), side(-1)]; if (Math.min(...room) < 0.6) continue;
      const count = [1, -1].map((k, i) => plants.count(x, z, reach, p => ((p[0] - x) * -v + (p[1] - z) * u) * k > 0) / room[i]); if (Math.max(...count) < many) continue; checked++;
      if (Math.min(...count) < Math.max(...count) / 5) if (!ENDS.some(([a, b, reach]) => Math.hypot(a - x, b - z) < reach)) faults.push(`the planting stops at the border at ${say(x, z)}, with ${count.map(n => n.toFixed(0)).join(" and ")} plants on its two sides`);
    }
  }
  return { faults, checked };
}

/** Something grows on every free stretch of bank. `line` runs along the water, and `free` tells where a plant could stand. */
export function bareBanks(plants: Near, lines: Vec2[][], half: number, free: (x: number, z: number) => boolean, mown: (x: number, z: number) => boolean): { faults: string[]; checked: number } {
  const faults: string[] = []; let checked = 0;
  for (const line of lines) for (let i = 1; i < line.length; i++) {
    const [a, b] = line[i - 1], [c, d] = line[i], l = Math.hypot(c - a, d - b); if (l < 0.5) continue; const u = (c - a) / l, v = (d - b) / l;
    for (let s = Math.min(2, l / 2); s < l; s += 4) for (const k of [1, -1]) {
      const at = (q: number): Vec2 => [a + u * s - v * q * k, b + v * s + u * q * k], spots = [1, 2, 3].map(q => at(half + q)); if (!spots.every(p => free(...p)) || mown(...spots[1])) continue; checked++;
      if (!plants.count(...at(half + 1.6), 4.2)) faults.push(`the bank is bare at ${say(...spots[1])}`);
    }
  }
  return { faults, checked };
}

/** Every open creek lies in its bed (2026-12-31): the ground covers no part of its water, and the water doesn't hang above its lower bank. */
export function creekFaults(world: WorldData, pavement: PavementIndex, ground: (e: number, n: number) => number, water: THREE.Mesh): { faults: string[]; checked: number } {
  const faults: string[] = [], pos = water.geometry.getAttribute("position"), index = water.geometry.index, count = index?.count ?? pos.count, cells = new Map<string, number[]>(), creeks = (world.waterways ?? []).filter(w => !w.tunnel), key = (e: number, n: number) => `${Math.floor(e / 2)},${Math.floor(n / 2)}`; let checked = 0;
  for (let i = 0; i < count; i += 3) { let e = 0, y = 0, n = 0; for (let k = 0; k < 3; k++) { const j = index ? index.getX(i + k) : i + k; e += pos.getX(j) / 3; y += pos.getY(j) / 3; n -= pos.getZ(j) / 3; } const at = key(e, n), has = cells.get(at); if (has) has.push(y); else cells.set(at, [y]); }
  for (const w of creeks) w.points.forEach((q, i) => {
    if (!i) return; const [e, n] = w.points[i - 1], l = Math.hypot(q[0] - e, q[1] - n), u = (q[0] - e) / l, v = (q[1] - n) / l, half = creekHalf(w);
    for (let d = 1; d < l; d += 2) {
      const at = (side: number): Vec2 => [e + u * d - v * side, n + v * d + u * side], middle = at(0), found = cells.get(key(...middle));
      if (!found || pavement.inPathMask(...middle, MASK_ALL_PATHS, half + 3.5) || [-half - 3, -half, half, half + 3].some(s => pavement.inParking(...at(s))) || (world.water ?? []).some(b => [-half - 3, 0, half + 3].some(s => pointInRing(...at(s), b.footprint))) || creeks.some(o => o !== w && o.points.some(p => Math.hypot(p[0] - middle[0], p[1] - middle[1]) < 14))) continue;
      const y = found.reduce((sum, h) => sum + h, 0) / found.length, place = say(...toSite(...middle)); checked++;
      for (const s of [-0.7, -0.35, 0.35, 0.7]) if (ground(...at(s * half)) > y + 0.15) { faults.push(`the ground covers the creek at ${place} by ${(100 * (ground(...at(s * half)) - y)).toFixed(0)} cm`); break; }
      for (const s of [-1, 1]) { const bank = Math.max(...[1.2, 1.8, 2.4].map(r => ground(...at(s * (half + r))))); if (bank < y - 0.35) faults.push(`the creek hangs ${(100 * (y - bank)).toFixed(0)} cm above its bank at ${place}`); }
    }
  });
  return { faults, checked };
}

/** Places where the picture shows mown lawn right beside a border, with the reason. */
const ENDS: [x: number, z: number, reach: number, why: string][] = [[182, 693.3, 5, "the lawn of Waterloo Park begins at the tall grass there"], [-107, 74, 22, "the lawn east of St. Jerome's begins at the wood along the creek"], [546.3, 876.7, 5, "the lawn beside the ball diamonds begins at the wood of the park"]];
/** Areas whose planting is held to these rules. The others are listed in the log until their own review has filled them. */
const HELD = new Set(["A01", "A02", "A03", "A04", "A05", "A06", "A07", "A08", "A09", "A10", "A11", "A12", "A13", "A14", "A15", "A16", "A17", "A18"]);

export function checkGreenSpaces(world: WorldData, terrain: Terrain, obstacles: Obstacle[], surface: THREE.Mesh): void {
  const pavement = new PavementIndex(world.paths, world.parking ?? []), { water, wall, thing, paved, open } = greenRoom(world, pavement, terrain, obstacles), faults: string[] = [], plot = (p: Vec2): Vec2 => toSite(...p);
  // Every plant stands on wild ground or on a bank, clear of paving, walls, rails, fields and water
  for (const [x, z, r] of GREEN_PLANTS) {
    if (!inGreens(x, z)) faults.push(`a plant of the green spaces stands outside them at ${say(x, z)}`);
    if (wildAt(x, z) === undefined && water(x, z) > BANK + 0.4) faults.push(`a plant grows on a mown lawn at ${say(x, z)}`);
    if (paved(x, z, r) || wall(x, z) < r || open(x, z, 0) || water(x, z) < 0) faults.push(`a plant stands on paving, on a field, in a wall or in the water at ${say(x, z)}`);
  }
  for (const [x, z, h] of GREEN_CROWNS) if (paved(x, z, 0.5) || open(x, z, 0) || water(x, z) < 0.5 || wall(x, z) < Math.min(1.5, h * 0.2)) faults.push(`a tree stands in the way at ${say(x, z)}`);
  // No tree anywhere on the map has its trunk in the water (user, 2026-12-31)
  const ponds = (world.water ?? []).map(w => ({ ring: w.footprint, holes: w.holes ?? [] })), beds = (world.waterways ?? []).filter(w => !w.tunnel).map(w => ({ line: w.points, half: w.kind === "river" ? 4 : 2.05 }));
  const wet = (e: number, n: number) => ponds.some(w => pointInRing(e, n, w.ring) && !w.holes.some(h => pointInRing(e, n, h))) || beds.some(({ line, half }) => line.some((q, i) => { if (!i) return false; const [a, b] = line[i - 1], u = q[0] - a, v = q[1] - b, t = Math.max(0, Math.min(1, ((e - a) * u + (n - b) * v) / (u * u + v * v || 1))); return Math.hypot(e - a - u * t, n - b - v * t) < half + 0.25; }));
  // Areas built before the list of crowns only have their trunks among the solid things
  const stems: Vec2[] = [...CROWNS.map(([e, n]): Vec2 => [e, n]), ...obstacles.filter(o => o.footprint.length === 4 && Math.max(...o.footprint.map(p => p[0])) - Math.min(...o.footprint.map(p => p[0])) < 0.9 && Math.max(...o.footprint.map(p => p[1])) - Math.min(...o.footprint.map(p => p[1])) < 0.9 && !world.paths.some(p => p.bridge && p.points.some((q, i) => i && Math.hypot((q[0] + p.points[i - 1][0]) / 2 - o.footprint[0][0], (q[1] + p.points[i - 1][1]) / 2 - o.footprint[0][1]) < 12))).map((o): Vec2 => o.footprint[0])];
  assert(stems.length > 5000, `Only ${stems.length} trees looked at`);
  for (const [e, n] of stems) if (wet(e, n)) { const [x, z] = toSite(e, n); faults.push(`a tree or post stands in the water at ${say(x, z)}, east ${e.toFixed(1)} north ${n.toFixed(1)}`); }
  // The wild ground is full up to its outlines, and a wood has a tree everywhere
  const all: Plant[] = [...GREEN_PLANTS, ...PARK_PLANTS, ...VILLAGE_PLANTS, ...A19_PLANTS, ...A21_PLANTS, ...A22_PLANTS, ...A23_PLANTS, ...WILD_PLANTS.map(([e, n, r, h]): Plant => [...toSite(e, n), r, h])];
  const trunks = CROWNS.map(([e, n]): Vec2 => toSite(e, n)), plants = new Near(all.map(([x, z]): Vec2 => [x, z])), trees = new Near(trunks), grown = new Near([...all.map(([x, z]): Vec2 => [x, z]), ...trunks]);
  let ground = 0;
  const free = (x: number, z: number) => water(x, z) > 0.3 && !paved(x, z, 1) && !open(x, z, 0.6) && wall(x, z) > 2 && thing(x, z) > 0.9;
  for (const [name, { kind, ring }] of Object.entries(WILD)) {
    const xs = ring.map(p => p[0]), zs = ring.map(p => p[1]);
    for (let x = Math.min(...xs) + 1; x < Math.max(...xs); x += 2.5) for (let z = Math.min(...zs) + 1; z < Math.max(...zs); z += 2.5) {
      if (!pointInRing(x, z, ring) || !inGreens(x, z) || !free(x, z)) continue; ground++;
      if (!grown.count(x, z, 6)) faults.push(`nothing grows in ${name} at ${say(x, z)}`);
      if (kind === "wood" && !paved(x, z, 5) && wall(x, z) > 7 && water(x, z) > 4 && !open(x, z, 2.9) && !trees.count(x, z, 11)) faults.push(`the wood ${name} has a clearing at ${say(x, z)}`);
    }
  }
  // Over the whole map: no planting stops at a border, and no bank is bare
  const seen = new Map<string, [Vec2, Vec2]>(), shared: [Vec2, Vec2][] = [];
  for (const ring of ZONES.values()) ring.forEach((p, i) => { const q = ring[(i + 1) % ring.length], key = [p, q].map(c => c.map(v => v.toFixed(1)).join()).sort().join("|"); if (seen.has(key)) shared.push([plot(p), plot(q)]); else seen.set(key, [p, q]); });
  const seams = seamFaults(plants, shared, (x, z) => free(x, z) && !open(x, z, 2.4)), outside = (x: number, z: number) => ![...ZONES.values()].some(ring => pointInRing(...site(x, z), ring));
  const creeks = (world.waterways ?? []).filter(w => !w.tunnel);
  const banks = [2.1, 4].map((half, i) => bareBanks(grown, creeks.filter(w => (w.kind === "river") === (i === 1)).map(w => w.points.map(plot)), half, free, outside));
  banks.push(bareBanks(grown, (world.water ?? []).flatMap(w => [w.footprint, ...(w.holes ?? [])]).map(r => [...r, r[0]].map(plot)), 0, free, outside));
  const found = [...seams.faults, ...banks.flatMap(b => b.faults)], areaOf = (text: string) => text.split(/ (?:border|bare) at /)[1].slice(0, 3), later = found.filter(f => !HELD.has(areaOf(f)));
  faults.push(...found.filter(f => HELD.has(areaOf(f)))); const along = banks.reduce((n, b) => n + b.checked, 0);
  const runs = creekFaults(world, pavement, (e, n) => terrain.heightAt(e, n), surface); faults.push(...runs.faults);
  assert(!faults.length, `${faults.length} faults in the green spaces:\n  ${faults.slice(0, 60).join("\n  ")}`);
  assert(GREEN_PLANTS.length > 15000 && GREEN_CROWNS.length > 1000 && ground > 9000 && seams.checked > 20 && along > 500 && runs.checked > 600, `The checks of the green spaces saw too little: ${[GREEN_PLANTS.length, GREEN_CROWNS.length, ground, seams.checked, along, runs.checked]}`);
  console.log(`Green spaces: ${GREEN_PLANTS.length} plants and ${GREEN_CROWNS.length} trees on wild ground and banks, ${ground} spots of wild ground, ${seams.checked} places on the borders of all areas and ${along} on the banks of all water, and ${runs.checked} places in the creeks.`);
  const rest = [...new Set(later.map(areaOf))].sort().map(id => `${id} ${later.filter(f => areaOf(f) === id).length}`); if (rest.length) console.log(`Green spaces: bare banks and borders still to fill outside A01 to A18: ${rest.join(", ")}.`);
}
