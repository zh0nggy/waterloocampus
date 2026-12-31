import { campusTracks } from "../railways";
import * as THREE from "three";
import type { Vec2, WorldData } from "@wc/shared";
import { site, toSite } from "../a05Site";
import { FIELD_PAD, DIAMONDS as SEAGRAM_DIAMONDS, fieldPoint, SOCCER } from "../a10Site";
import { onCourt as onCourt13 } from "../a13Site";
import { onCourt as onCourt14 } from "../a14Site";
import { onCourt as onCourt15 } from "../a15Site";
import { onCourt as onCourt16 } from "../a16Site";
import { onCourt as onCourt17 } from "../a17Site";
import type { Obstacle } from "../collision";
import { MASK_ALL_PATHS, pointInRing as inside, type PavementIndex } from "../pavement";
import type { Terrain } from "../terrain";
import { ZONES } from "../zones";
import { addLeafyShrub } from "./a05Buildings";
import { bareGround } from "./a10Grounds";
import { LEAVES, PARK_PLANTS, WARM } from "./a17Planting";
import { VILLAGE_PLANTS } from "./a18Planting";
import { addTree, crownRadius, CROWNS, finalizeEastBuckets, makeEastBuckets, type TreeKind } from "./eastShared";
import { GREEN_TREES, GROVES, MOWN, WILD, type WildKind } from "./greenOutlines";
import { chance, drawMeadowPlant, drawReeds, MEADOW_FROM, MEADOW_STEP, waves } from "./meadowKit";

// The green spaces of A09 to A16: Waterloo Park and the ground inside Ring Road. One pass plants all of them, after every area has put up
// its buildings, trees and furniture, so nothing stops at the border between two areas. The outlines are traced from the satellite picture.

export { WILD } from "./greenOutlines";
/** Shrubs, flowers, grass and reeds of the last build: place, radius and height in plot metres. The checks read this. */
export const GREEN_PLANTS: [x: number, z: number, r: number, h: number][] = [];
/** Trees that this pass added: place in plot metres and height. */
export const GREEN_CROWNS: [x: number, z: number, h: number][] = [];

const PLANTED = ["A09", "A10", "A11", "A12", "A13", "A14", "A15", "A16"], RAILSIDE = ["A01", "A02", "A03"], NEXT = ["A17", "A18", "A19", "A20", "A21", "A22", "A23"];
/** Banks are overgrown this far from the water. */
export const BANK = 4.6;
/** Room at the edge of the map, so that nothing hangs over it. */
const EDGE = { south: -858, east: 966 };

const away = (x: number, z: number, a: number, b: number, c: number, d: number): number => { const u = c - a, v = d - b, t = Math.max(0, Math.min(1, ((x - a) * u + (z - b) * v) / (u * u + v * v || 1))); return Math.hypot(a + t * u - x, b + t * v - z); };
const boxOf = (ring: Vec2[]): [number, number, number, number] => { const xs = ring.map(p => p[0]), zs = ring.map(p => p[1]); return [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)]; };

/** Lines in squares of 8 m, so that a place only looks at the ones around it. */
class Lines {
  private cells = new Map<number, [number, number, number, number][]>();
  constructor(rings: Vec2[][], closed: boolean, private reach: number) {
    for (const ring of rings) for (let i = 0; i < ring.length - (closed ? 0 : 1); i++) {
      const [a, b] = ring[i], [c, d] = ring[(i + 1) % ring.length];
      for (let p = Math.floor((Math.min(a, c) - reach) / 8); p <= Math.floor((Math.max(a, c) + reach) / 8); p++) for (let q = Math.floor((Math.min(b, d) - reach) / 8); q <= Math.floor((Math.max(b, d) + reach) / 8); q++) { const k = p * 4096 + q, has = this.cells.get(k); if (has) has.push([a, b, c, d]); else this.cells.set(k, [[a, b, c, d]]); }
    }
  }
  /** Metres to the nearest line, at most `reach`. */
  near(x: number, z: number): number { let d = this.reach; for (const s of this.cells.get(Math.floor(x / 8) * 4096 + Math.floor(z / 8)) ?? []) d = Math.min(d, away(x, z, ...s)); return d; }
}
/** Closed outlines in squares of 8 m. */
class Shapes {
  private cells = new Map<number, Vec2[][]>();
  constructor(rings: Vec2[][]) { for (const ring of rings) { const [a, b, c, d] = boxOf(ring); for (let p = Math.floor(a / 8); p <= Math.floor(c / 8); p++) for (let q = Math.floor(b / 8); q <= Math.floor(d / 8); q++) { const k = p * 4096 + q, has = this.cells.get(k); if (has) has.push(ring); else this.cells.set(k, [ring]); } } }
  has(x: number, z: number): boolean { return (this.cells.get(Math.floor(x / 8) * 4096 + Math.floor(z / 8)) ?? []).some(r => inside(x, z, r)); }
}

/** What grows wild at a place, or nothing where the lawn is mown. */
const FIELDS = Object.values(WILD).map(w => ({ ...w, box: boxOf(w.ring) }));
export const wildAt = (x: number, z: number): WildKind | undefined => FIELDS.find(({ ring, box: [a, b, c, d] }) => x > a && z > b && x < c && z < d && inside(x, z, ring))?.kind;
const own = PLANTED.map(id => ZONES.get(id)!), beside = RAILSIDE.map(id => ZONES.get(id)!), others = NEXT.map(id => ZONES.get(id)!);
/** Whether this pass plants there: anywhere in A09 to A16, and in the wild ground that runs on from there into A17 and across the tracks into A01 to A03. */
export const inGreens = (x: number, z: number): boolean => {
  const p = site(x, z); if (p[1] <= EDGE.south || p[0] >= EDGE.east) return false; const wild = wildAt(x, z) !== undefined;
  return own.some(r => inside(...p, r)) && !others.some(r => inside(...p, r)) || wild && (beside.some(r => inside(...p, r)) || inside(...p, ZONES.get("A17")!));
};

/** What the plants keep clear of, in plot metres. */
export function greenRoom(world: WorldData, pavement: PavementIndex, terrain: Terrain, obstacles: Obstacle[]) {
  const plot = (ring: Vec2[]) => ring.map(p => toSite(...p)), close = (ring: Vec2[]) => { const [a, b, c, d] = boxOf(ring); return c > -320 && a < 1000 && d > -480 && b < 1320; };
  const lakes = (world.water ?? []).map(w => ({ ring: plot(w.footprint), holes: (w.holes ?? []).map(plot) })).filter(w => close(w.ring)), creeks = (world.waterways ?? []).filter(w => !w.tunnel);
  const shore = new Lines(lakes.flatMap(l => [l.ring, ...l.holes]), true, 12), [narrow, wide] = [false, true].map(river => new Lines(creeks.filter(w => (w.kind === "river") === river).map(w => plot(w.points)).filter(close), false, 14)), basins = new Shapes(lakes.map(l => l.ring)), islands = new Shapes(lakes.flatMap(l => l.holes));
  /** Metres to open water, at most about ten. In the water it is below zero. */
  const water = (x: number, z: number) => Math.min(basins.has(x, z) && !islands.has(x, z) ? -1 : shore.near(x, z), narrow.near(x, z) - 2.15, wide.near(x, z) - 4.1);
  const solid = obstacles.filter(o => (o.minY ?? -Infinity) < terrain.heightAt(...o.footprint[0]) + 2.5).map(o => plot(o.footprint)).filter(close), large = (ring: Vec2[]) => { const [a, b, c, d] = boxOf(ring); return Math.min(c - a, d - b) > 2.5; };
  // Walls that an area builds itself are only known as solid things
  const houses = [...world.buildings.map(b => plot(b.footprint)).filter(close), ...solid.filter(large)], walls = new Lines(houses, true, 9), rooms = new Shapes(houses);
    const wall = (x: number, z: number) => rooms.has(x, z) ? 0 : walls.near(x, z), edges = new Lines(solid, true, 3), bodies = new Shapes(solid);
  /** Metres to the nearest solid thing: a wall, bench, sign, lamp, fence or rock. */
  const thing = (x: number, z: number) => bodies.has(x, z) ? 0 : edges.near(x, z);
  const pads = pavement.concretePads.map(plot).filter(close), slab = new Shapes(pads), rim = new Lines(pads, true, 6);
  const court = (x: number, z: number) => onCourt13(x, z) || onCourt14(x, z) || onCourt15(x, z) || onCourt16(x, z) || onCourt17(x, z);
  /** Stairs with the ground that people step onto at their top and bottom. */
  const stairs = (e: number, n: number, room: number) => (terrain.a05Steps?.flights ?? []).some(({ origin: [x, y], dir: [u, v], half, length, landing }) => { const s = (e - x) * u + (n - y) * v, t = Math.abs((n - y) * u - (e - x) * v); return t < half + room && s > -landing - 0.6 - room && s < length + 1.2 + room; });
  const paved = (x: number, z: number, room: number) => { const p = site(x, z); return stairs(...p, room) || pavement.inPathMask(...p, MASK_ALL_PATHS, room) || slab.has(x, z) || rim.near(x, z) < room || Array.from({ length: 8 }, (_, k): Vec2 => [x + room * Math.cos(k * Math.PI / 4), z + room * Math.sin(k * Math.PI / 4)]).some(q => pavement.inParking(...site(...q)) || court(...q)); };
  const tracks = new Lines(campusTracks(world, terrain).map(r => plot(r.points)).filter(close), false, 8);
  const fields = [...SEAGRAM_DIAMONDS.map(d => FIELD_PAD.map(([u, v]) => fieldPoint(d, u, v)).map(p => toSite(...p))), plot(SOCCER), ...MOWN], turf = new Shapes(fields), line = new Lines(fields, true, 3);
  /** Fields and other ground that stays open. */
  const open = (x: number, z: number, room: number) => turf.has(x, z) || line.near(x, z) < room || tracks.near(x, z) < 2.9 + room || bareGround(...site(x, z));
  return { water, wall, thing, paved, open };
}

export function buildGreenPlanting(world: WorldData, pavement: PavementIndex, terrain: Terrain, obstacles: Obstacle[], maxAnisotropy = 8): { group: THREE.Group; obstacles: Obstacle[] } {
  const group = new THREE.Group(), b = makeEastBuckets(), { water, wall, thing, paved, open } = greenRoom(world, pavement, terrain, obstacles), trunks: Obstacle[] = []; group.name = "green-spaces"; GREEN_PLANTS.length = GREEN_CROWNS.length = 0;
  const key = (x: number, z: number) => Math.floor(x / 4) * 4096 + Math.floor(z / 4), cells = () => { const map = new Map<number, [number, number, number][]>(); return { add: (x: number, z: number, r: number) => { const k = key(x, z), has = map.get(k); if (has) has.push([x, z, r]); else map.set(k, [[x, z, r]]); }, hits: (x: number, z: number, test: (d: number, r: number) => boolean, reach = 1) => { for (let i = -reach; i <= reach; i++) for (let j = -reach; j <= reach; j++) for (const [u, v, w] of map.get(key(x + i * 4, z + j * 4)) ?? []) if (test(Math.hypot(u - x, v - z), w)) return true; return false; } }; };
  const stems = cells(), plants = cells(); for (const [e, n, , , r] of CROWNS) stems.add(...toSite(e, n), r); for (const [x, z, r] of [...PARK_PLANTS, ...VILLAGE_PLANTS]) plants.add(x, z, r);

  // Trees first. A crown keeps clear of walls, and a trunk of everything else.
  const tree = (x: number, z: number, kind: TreeKind, h: number, room: number, path: number): boolean => {
    const crown = crownRadius(kind, h) + 0.4; if (!inGreens(x, z) || water(x, z) < 1.1 || wall(x, z) < crown || thing(x, z) < 0.9 || open(x, z, 1.5) || paved(x, z, path) || stems.hits(x, z, d => d < room, 2)) return false;
    const [e, n] = site(x, z), y = terrain.heightAt(e, n); addTree(b, e, n, y, kind, h, Math.floor(chance(x, z, 61) * 99991)); stems.add(x, z, crown); GREEN_CROWNS.push([x, z, h]);
    trunks.push({ footprint: [[e - 0.18, n - 0.18], [e + 0.18, n - 0.18], [e + 0.18, n + 0.18], [e - 0.18, n + 0.18]], maxY: y + 3 }); return true;
  };
  // A tree of the picture that would stand in the way steps back a little
  for (const [x, z, kind, h] of GREEN_TREES) for (const far of [0, 1, 2, 3]) if (Array.from({ length: far ? 12 : 1 }, (_, k): Vec2 => [x + far * Math.cos(k * Math.PI / 6), z + far * Math.sin(k * Math.PI / 6)]).some(p => tree(...p, kind, h, 4.4, 1))) break;
  const fill = (ring: Vec2[], room: number, share: number, pines: number, low: number) => {
    const [a, c, d, e] = boxOf(ring), from = (v: number, start: number) => start + Math.floor((v - start) / 3) * 3;
    for (let gz = from(c, MEADOW_FROM[1]); gz < e; gz += 3) for (let gx = from(a, MEADOW_FROM[0]); gx < d; gx += 3) {
      const x = gx + chance(gx, gz, 1) * 3, z = gz + chance(gx, gz, 2) * 3; if (!inside(x, z, ring) || chance(gx, gz, 3) > share) continue;
      const pick = chance(gx, gz, 4), kind: TreeKind = pick < pines * 0.6 ? "spruce" : pick < pines ? "pine" : "broad"; tree(x, z, kind, low + chance(gx, gz, 5) * 5, room, 2.4);
    }
  };
  for (const { kind, ring, pines = 0.08 } of Object.values(WILD)) if (kind === "wood") fill(ring, 6.4, 0.85, pines, 8.5); else if (kind === "marsh") fill(ring, 9.5, 0.3, 0.03, 6); else if (kind === "thicket") fill(ring, 10, 0.25, 0.05, 5);
  for (const { ring, room, pines = 0.1 } of GROVES) fill(ring, room, 0.85, pines, 8);

  const fits = (x: number, z: number, r: number, edge = 0.5, tight = 0.72) => !plants.hits(x, z, (d, w) => d < (w + r) * tight) && !stems.hits(x, z, d => d < r + 0.45) && thing(x, z) >= r + 0.35 && wall(x, z) >= r + 1.3 && !open(x, z, r) && !paved(x, z, r + edge);
  const plant = (x: number, z: number, r: number, h: number, kind: "shrub" | "warm" | "gold" | "grass" | "rust" | "reed") => {
    const [e, n] = site(x, z), y = terrain.heightAt(e, n) - 0.06, k = Math.floor(chance(x, z, 8) * 15); plants.add(x, z, r); GREEN_PLANTS.push([x, z, r, h]);
    if (kind === "shrub" || kind === "warm") addLeafyShrub(b, e, n, y, r, h, kind === "warm" ? WARM[k % 3] : LEAVES[k % 5]); else if (kind === "reed") drawReeds(b, e, n, y, r, h, x, z); else drawMeadowPlant(b, e, n, y, r, h, kind, x, z);
  };
  // Then the ground below them, on the grid that A17 to A23 use too
  const rims = new Lines(FIELDS.filter(f => f.kind === "wood").map(f => f.ring), true, 14), [x0, z0] = MEADOW_FROM;
  for (let gz = z0; gz < 1300; gz += MEADOW_STEP) for (let gx = x0 + Math.floor(610 / MEADOW_STEP) * MEADOW_STEP; gx < 830; gx += MEADOW_STEP) {
    const x = gx + chance(gx, gz, 11) * 1.1, z = gz + chance(gx, gz, 12) * 1.1, kind = wildAt(x, z), wet = water(x, z) - 0.35; if (wet < 0 || !kind && wet > BANK || !inGreens(x, z)) continue;
    const pick = chance(gx, gz, 13), size = chance(gx, gz, 14), tint = chance(gx, gz, 16) < 0.12 ? "warm" : "shrub", big = 0.9 + size * 0.8, gold = waves(x, z), rust = waves(x, z, 17);
    const bush = (share: number, edge = 0.5) => pick < share && fits(x, z, big, edge, 0.85) && (plant(x, z, big, big * (1.35 + chance(gx, gz, 15) * 0.4), tint), true);
    const grass = (share: number, tall: number) => { if (pick > 1 - share && fits(x, z, 0.58)) plant(x, z, 0.58, tall + size * 0.5, gold > 0.6 ? "gold" : rust > 0.64 ? "rust" : "grass"); };
    // Along the water reeds stand in the wet strip, with grass, flowers and shrubs behind them
    if (wet < 1.3) { if (pick < 0.66 && fits(x, z, 0.42)) plant(x, z, 0.42, 1.1 + size * 0.6, waves(x, z, 29) > 0.42 ? "reed" : "grass"); continue; }
    if (wet < BANK && kind !== "meadow" && kind !== "marsh") { if (!bush(0.2)) grass(0.62, 0.9); continue; }
    if (kind === "wood") { const open = rims.near(x, z); if (open < 2.4) { if (!bush(0.12)) grass(0.62, 0.85); } else if (!bush(Math.max(0.06, 0.3 - Math.max(0, open - 9) * 0.03))) grass(0.05, 0.7); }
    else if (kind === "thicket") { if (!bush(0.42)) grass(0.4, 0.85); }
    else if (kind === "marsh") { if (waves(x, z, 23) > 0.6 && bush(0.3)) continue; if (rust > 0.42 && pick > 0.2 && fits(x, z, 0.5)) plant(x, z, 0.5, 1.25 + size * 0.6, waves(x, z, 29) > 0.5 ? "reed" : "rust"); else grass(0.7, 1); }
    else { if (waves(x, z, 23) > 0.68 && bush(0.2)) continue; grass(0.74, 0.9); }
  }
  finalizeEastBuckets(b, group, "green-spaces", maxAnisotropy);
  return { group, obstacles: trunks };
}
