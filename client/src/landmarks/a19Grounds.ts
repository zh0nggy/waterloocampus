import type { Vec2, WorldData } from "@wc/shared";
import { site, toSite } from "../a05Site";
import { at, DATUM, MKV_FLOOR, WELL } from "../a19Plans";
import { a19Flights, onCourt, RACKS, rackRing, WELL_RUN, WELL_TOP } from "../a19Site";
import type { Obstacle } from "../collision";
import type { PavementIndex } from "../pavement";
import type { Terrain } from "../terrain";
import { addLeafyShrub } from "./a05Buildings";
import { addRail } from "./a05Homes";
import { color } from "./a05Shell";
import { makeGroundsCtx } from "./aCoreShared";
import { addFlatCap, addLamppost, addRingWalls, type EastBuckets } from "./eastShared";
import { DetailFrame } from "./ringRoadDetails";
import { bench, bikeRack, picnicTable } from "./ringRoadFurniture";

// Stair, racks, seats and lamps between the residences west of
// Village 1 (A19), in plot metres along the campus grid.

const STEEL = color(0x9aa3a8), CONCRETE = color(0xc6c0b3), SLAB = color(0xe2e0da), HEDGE = [0x6e603c, 0x5c6838].map(color);
const L = (e: number, n: number): Vec2 => toSite(e, n);

/** Benches and picnic tables: [e, n, direction they face]. */
export const BENCHES: [number, number, number, number][] = [[-849.6, -44.2, -0.4, -0.9], [-776.6, 92, 1, 0.1], [-754.5, 92, -1, 0.1], [-925.5, -63.5, 0.05, 1], [-744, -101.5, 0, 1], [-756, -101.5, 0, 1]];
export const TABLES: [number, number, number][] = [[-912, 1.6, 0.4], [-894, 8.5, 0.4], [-868.3, -93.5, -0.35], [-756, 101, 0.15]];
export const LAMPS: [number, number, number, number][] = [[-645.3, -296.82, 0.5, -0.9], [-661.66, -297.02, 0.5, -0.9]];

export function buildA19Grounds(b: EastBuckets, world: WorldData, pavement: PavementIndex, terrain: Terrain): Obstacle[] {
  const { obstacles, ground, ring, strip, wall } = makeGroundsCtx(b, pavement, terrain, onCourt, CONCRETE);
  const around = (x: number, z: number, r: number, h: number) => obstacles.push({ footprint: ring([x - r, z - r], [x + r, z - r], [x + r, z + r], [x - r, z + r]), maxY: ground(x, z) + h });

  // The stair from the courtyard down to the common rooms, between two walls with rails on them
  const [flight] = a19Flights, D = DATUM.mkv, up = D + WELL_TOP, foot = D + MKV_FLOOR, [l, head, r] = WELL;
  for (const u of [l - 0.12, r + 0.12]) {
    const ends: [Vec2, Vec2] = [at("mkv", u, head - 0.05), at("mkv", u, -4.62)];
    wall(...ends, 0.12, foot - 1, up + 0.12, CONCRETE); addRail(b, site(...ends[0]), site(...ends[1]), up + 0.12, up + 0.12, 0.95, STEEL, 1.2, 0.03);
    obstacles.push({ footprint: strip(...ends, 0.1), maxY: up + 1.05 });
  }
  for (const side of [-1, 1]) { const u = (l + r) / 2 + side * ((r - l) / 2 - 0.1), p = site(...at("mkv", u, head)), q = site(...at("mkv", u, head + WELL_RUN)); addRail(b, p, q, flight.top, foot + 0.1, 0.92, STEEL, 1.4, 0.025); }

  const place = (px: number, pz: number, dx: number, dz: number) => { const [e, n] = site(px, pz), [e1, n1] = site(px + dx, pz + dz); return { e, n, y: ground(px, pz), yaw: Math.atan2(e1 - e, -(n1 - n)) }; };
  const box = (px: number, pz: number, w: number, d: number, dx: number, dz: number, h: number) => { const m = Math.hypot(dx, dz), a = dx / m, o = dz / m; obstacles.push({ footprint: ring(...([[-w, -d], [w, -d], [w, d], [-w, d]] as Vec2[]).map(([p, q]): Vec2 => [px - o * p / 2 + a * q / 2, pz + a * p / 2 + o * q / 2])), maxY: ground(px, pz) + h }); };
  for (const [e, n, de, dn] of BENCHES) { const [px, pz] = L(e, n), [qx, qz] = L(e + de, n + dn), p = place(px, pz, qx - px, qz - pz); bench(new DetailFrame(b.trim, p.e, p.n, p.y, p.yaw), { back: true }, 1.8); box(px, pz, 1.8, 0.55, qx - px, qz - pz, 0.9); }
  for (const [e, n, yaw] of TABLES) { const [px, pz] = L(e, n), y = ground(px, pz); picnicTable(new DetailFrame(b.trim, e, n, y, yaw)); const [qx, qz] = L(e - Math.sin(yaw), n + Math.cos(yaw)); box(px, pz, 1.8, 1.5, qx - px, qz - pz, 0.8); }
  for (const rack of RACKS) { const [[px, pz], [dx, dz], n] = rack, p = place(px, pz, dx, dz); bikeRack(new DetailFrame(b.trim, p.e, p.n, p.y + 0.06, p.yaw), n, Math.round(px), 0.2); obstacles.push({ footprint: ring(...rackRing(rack)), maxY: p.y + 1 }); }
  // Five pale slabs that hold bicycles under the window of the east court
  for (let i = 0; i < 5; i++) { const [p, q] = [at("rev", 34 + i * 0.62, -7.7), at("rev", 34 + i * 0.62, -6.8)], y = ground(...p), one = strip(p, q, 0.06); addRingWalls(b.panel, one, y - 0.2, y + 0.82, SLAB); addFlatCap(b.panel, one, y + 0.82, SLAB); }
  obstacles.push({ footprint: ring(at("rev", 33.9, -7.8), at("rev", 36.6, -7.8), at("rev", 36.6, -6.7), at("rev", 33.9, -6.7)), maxY: ground(...at("rev", 35, -7.2)) + 0.85 });
  for (const [px, pz, dx, dz] of LAMPS) { const [e, n] = site(px, pz), [e1, n1] = site(px + dx, pz + dz); addLamppost(b, e, n, ground(px, pz), Math.atan2(n1 - n, e1 - e)); around(px, pz, 0.2, 6); }
  // Beech hedge between Rev Road and the Tutor's Houses
  for (let i = 0; i < 15; i++) { const t = (i + 0.5) / 15, e = -811 - 7 * t, n = 4 + 18.5 * t; addLeafyShrub(b, e, n, terrain.heightAt(e, n) - 0.05, 0.85, 1.9 + i % 3 * 0.1, HEDGE[i % 2]); }
  obstacles.push({ footprint: [[-810.4, 3.7], [-811.4, 3.3], [-818.6, 22.7], [-817.6, 23]], maxY: terrain.heightAt(-814, 12) + 1.9 });
  return obstacles;
}
