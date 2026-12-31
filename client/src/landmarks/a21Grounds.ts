import type { Vec2 } from "@wc/shared";
import { site } from "../a05Site";
import { LOT_STAIR, LOT_STAIRS, onCourt, onLot, RACKS, rackRing } from "../a21Site";
import type { Obstacle } from "../collision";
import type { PavementIndex } from "../pavement";
import type { Terrain } from "../terrain";
import { addRail } from "./a05Homes";
import { addPrism, color } from "./a05Shell";
import { makeGroundsCtx } from "./aCoreShared";
import { addFlatCap, addLamppost, addRingWalls, type EastBuckets } from "./eastShared";
import { DetailFrame } from "./ringRoadDetails";
import { bench, bikeRack, picnicTable } from "./ringRoadFurniture";

// Lamps, seats, containers and the ends of both stairs round the Icefield (A21), in plot metres along the campus grid.

const CONCRETE = color(0xc6c0b3), STEEL = color(0x8b9295), BOX = [color(0xa7b0b3), color(0x9c4a38), color(0x4d6f8c)], YELLOW = color(0xd2ab3a), DARK = color(0x3b4043);
/** Street and lot lamps: place, and the way the arm points. Those in Lot W carry two arms. */
export const LAMPS: [x: number, z: number, dx: number, dz: number, two?: true][] = [[-72.5, -629.6, 0.4, 1], [-56, -627.4, -0.7, 1], [-45.6, -614.6, 0, 1], [-12.5, -602.4, 0, -1], [-94.2, -502.5, 0, 1, true], [-46.2, -502.2, 0, 1, true]];
export const BENCHES: [x: number, z: number, dx: number, dz: number][] = [[-88.3, -612.5, 1, 0], [-88.3, -609.1, 1, 0], [-373.9, -628, 0, 1], [-370.7, -628, 0, 1]];
/** Picnic tables below the tents. */
export const TABLES: Vec2[] = [[-292.2, -577.1], [-287.6, -577.1], [-158.25, -558.4], [-158.25, -553.1]];
/** Containers on the gravel lot: middle, half width, half depth, height, colour. */
export const CONTAINERS: [x: number, z: number, w: number, d: number, h: number, c: number][] = [[-68.8, -729.5, 1.22, 5.95, 2.6, 0], [-64.6, -729.5, 1.22, 5.95, 2.6, 2], [-59.3, -677.3, 1.22, 5.95, 2.6, 0], [-27.5, -734.9, 5.95, 1.22, 2.6, 1]];
/** Yellow posts that keep cars off the walk before the lobby. */
export const POSTS: Vec2[] = [[-82.9, -632.9], [-82.9, -629.7], [-48.2, -594.2 - 1.6]];

export function buildA21Grounds(b: EastBuckets, pavement: PavementIndex, terrain: Terrain): Obstacle[] {
  const { obstacles, ground, ring } = makeGroundsCtx(b, pavement, terrain, (x, z) => onCourt(x, z) || onLot(x, z), CONCRETE);
  const around = (x: number, z: number, r: number, h: number) => obstacles.push({ footprint: ring([x - r, z - r], [x + r, z - r], [x + r, z + r], [x - r, z + r]), maxY: ground(x, z) + h });
  const place = (px: number, pz: number, dx: number, dz: number) => { const [e, n] = site(px, pz), [e1, n1] = site(px + dx, pz + dz); return { e, n, y: ground(px, pz), yaw: Math.atan2(e1 - e, -(n1 - n)) }; };
  for (const [x, z, dx, dz, two] of LAMPS) {
    const [e, n] = site(x, z), [e1, n1] = site(x + dx, z + dz), yaw = Math.atan2(n1 - n, e1 - e); addLamppost(b, e, n, ground(x, z), yaw); if (two) addLamppost(b, e, n, ground(x, z), yaw + Math.PI);
    if (onLot(x, z)) addPrism(b.panel, e, n, ground(x, z) - 0.3, ground(x, z) + 0.7, 0.36, 0.36, 12, CONCRETE); around(x, z, onLot(x, z) ? 0.35 : 0.2, 6);
  }
  // Rails along both sides of the stairs to Lot W, from the first step past the last
  for (const { x, width } of LOT_STAIRS) for (const side of [-1, 1]) {
    const { head, foot, top, end } = LOT_STAIR, u = x + side * (width / 2 - 0.07), low = Math.max(end, terrain.heightAt(...site(u, foot)) + terrain.parkingLift);
    addRail(b, site(u, head), site(u, foot), top, low, 0.95, DARK, 1.2); obstacles.push({ footprint: ring([u - 0.05, head], [u + 0.05, head], [u + 0.05, foot], [u - 0.05, foot]), maxY: top + 0.95 });
  }
  for (const [x, z, dx, dz] of BENCHES) { const p = place(x, z, dx, dz), [w, d] = dx ? [0.3, 0.9] : [0.9, 0.3]; bench(new DetailFrame(b.trim, p.e, p.n, p.y, p.yaw), { back: true }, 1.8); obstacles.push({ footprint: ring([x - w, z - d], [x + w, z - d], [x + w, z + d], [x - w, z + d]), maxY: p.y + 0.9 }); }
  for (const [x, z] of TABLES) { const p = place(x, z, 0, 1); picnicTable(new DetailFrame(b.trim, p.e, p.n, p.y, p.yaw)); obstacles.push({ footprint: ring([x - 0.95, z - 0.8], [x + 0.95, z - 0.8], [x + 0.95, z + 0.8], [x - 0.95, z + 0.8]), maxY: p.y + 0.8 }); }
  for (const rack of RACKS) { const [[x, z], [dx, dz], n] = rack, p = place(x, z, dx, dz); bikeRack(new DetailFrame(b.trim, p.e, p.n, p.y + 0.06, p.yaw), n, Math.abs(Math.round(x)), 0.2); obstacles.push({ footprint: ring(...rackRing(rack)), maxY: p.y + 1 }); }
  for (const [x, z, w, d, h, c] of CONTAINERS) {
    const f = ring([x - w, z - d], [x + w, z - d], [x + w, z + d], [x - w, z + d]), ys = f.map(p => terrain.heightAt(...p) + terrain.parkingLift), y = Math.max(...ys); addRingWalls(b.siding, f, Math.min(...ys) - 0.2, y + h, BOX[c]); addFlatCap(b.siding, f, y + h, BOX[c]); obstacles.push({ footprint: f, maxY: y + h });
    // Doors at one end, with their bars
    const across = w > d, end: Vec2 = across ? [x + w, z] : [x, z + d]; for (const s of [-0.75, -0.35, 0.35, 0.75]) { const [e, n] = across ? site(end[0] + 0.03, z + s) : site(x + s, end[1] + 0.03); addPrism(b.trim, e, n, y + 0.1, y + h - 0.1, 0.03, 0.03, 5, STEEL); }
  }
  for (const [x, z] of POSTS) { const [e, n] = site(x, z), y = ground(x, z); addPrism(b.trim, e, n, y - 0.1, y + 0.95, 0.08, 0.08, 8, DARK); addPrism(b.trim, e, n, y + 0.82, y + 0.99, 0.085, 0.07, 8, YELLOW); around(x, z, 0.1, 1); }
  return obstacles;
}
