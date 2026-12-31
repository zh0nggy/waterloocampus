import type { Vec2 } from "@wc/shared";
import { site } from "../a05Site";
import { onLot, STRIP } from "../a21Site";
import type { Obstacle } from "../collision";
import { color } from "./a05Shell";
import { type Court, NIGHT, RIM } from "./a21Kit";
import { LOT_CARS } from "./aCoreShared";
import { addCar, addFlatCap } from "./eastShared";
import { straightTops } from "./straightFence";

// What stands on the gravel lots of A21: parked cars, trailers, containers and bins, the log rails round the planted strip and
// the old silo beside Brubacher House. Places and sizes are traced from the satellite picture (2026), in plot metres.

const WHITE = color(0xd4d8d9), GREY = color(0xa7b0b3), RED = color(0xa8483c), BLUE = color(0x4f86bd), GREEN = color(0xa9c4ae), DARK = color(0x3c444c), BROWN = color(0x6d4f3d), TIMBER = color(0xa98f68), LOG = color(0x7f6c54), TYRE = color(0x222428), STEEL = color(0x8b9295);
const PAINT = { white: WHITE, grey: GREY, red: RED, blue: BLUE, green: GREEN, dark: DARK, brown: BROWN, timber: TIMBER };
export interface Unit { x: number; z: number; /** Half of its size along x and z. */ w: number; d: number; h: number; col: keyof typeof PAINT; /** A box on the ground, a trailer on wheels, a shed with a gable or an open bin. */ kind: "box" | "trailer" | "shed" | "bin"; /** Stands on the grass beside the gravel. */ lawn?: true }
const unit = (kind: Unit["kind"], x: number, z: number, w: number, d: number, h: number, col: Unit["col"], lawn?: true): Unit => ({ kind, x, z, w, d, h, col, ...(lawn ? { lawn } : {}) });
export const UNITS: Unit[] = [
  // Row along the west edge of the large lot, and what waits in its middle
  unit("trailer", -79, -741.9, 3.05, 1.05, 2.2, "white"), unit("trailer", -79.2, -737.1, 2.5, 1.15, 2.3, "white"), unit("trailer", -79.6, -732.9, 2, 1.15, 2.2, "white"), unit("trailer", -78.7, -729.1, 2.9, 1, 0.5, "grey"), unit("trailer", -78.9, -725.3, 2.7, 1.2, 2.3, "red"),
  unit("box", -80.8, -720.9, 0.7, 0.6, 0.8, "timber"), unit("box", -80.9, -716.6, 0.8, 0.8, 0.6, "timber"), unit("box", -80.6, -711.6, 0.6, 0.7, 0.9, "grey"), unit("box", -78.6, -710.2, 0.45, 0.9, 0.8, "dark"),
  unit("trailer", -56.2, -733.1, 3.75, 1.3, 2.9, "dark"), unit("trailer", -61.6, -725.9, 2.6, 1.2, 2.5, "white"), unit("trailer", -63.1, -719.6, 2.65, 1.2, 2.5, "white"), unit("bin", -64.3, -708.1, 1.75, 0.95, 1.5, "brown"), unit("bin", -64.3, -705.3, 1.75, 0.95, 1.3, "dark"),
  unit("box", -65.5, -697.2, 1.8, 0.95, 2.3, "white"), unit("box", -59.7, -685.6, 1.2, 4.65, 2.6, "green"), ...([[-71, -666.8], [-68.2, -665.7], [-66, -664.2], [-64.4, -666.2]] as Vec2[]).map(([x, z]) => unit("bin", x, z, 0.95, 0.65, 1.3, "dark")),
  // North-east corner: a shed, a long red container and a blue one
  unit("shed", -27.4, -738.4, 5, 1.35, 2.5, "dark"), unit("box", -28.1, -735.2, 5.95, 1.22, 2.6, "red"), unit("box", -28.8, -732.1, 3, 1.25, 1.5, "blue"), unit("trailer", -26, -720.3, 3.2, 1.25, 2.5, "white"),
  // Lot in the wood, and the east side of the gravel drive
  unit("trailer", -137.4, -749.9, 3, 1.3, 2.5, "white"), unit("box", -133.7, -734.8, 1.3, 1.4, 0.6, "timber"),
  ...[-634.4, -632.7, -631, -629.3].map(z => unit("box", -340, z, 0.6, 0.7, 1.2, "white", true)), unit("trailer", -339.3, -616.3, 1.3, 2.9, 0.6, "grey", true),
  // Beside the worn ground north of the arena
  unit("box", -85.4, -659.6, 1.3, 1, 2.2, "white", true), unit("box", -80.7, -665, 0.7, 1.4, 1.2, "white"),
];
/** Parked cars: place, the way they stand and the colour. */
export const PARKED: [x: number, z: number, along: "x" | "z", colour: number][] = [
  // Large lot north of the Icefield: the row at its south edge, those by the planted strip and those among the trailers
  ...([[-66.2, 1], [-60.8, 5], [-54.9, 3], [-48.9, 4], [-45.4, 1], [-42, 6], [-28.3, 6]] as Vec2[]).map(([x, c]): [number, number, "z", number] => [x, -642.7, "z", c]), [-46, -668.4, "x", 0], [-46.2, -664.3, "x", 4], [-55.6, -719.2, "x", 4], [-59.2, -707.8, "x", 5], [-58.7, -699.2, "x", 0],
  // Lot in the wood. The satellite picture shows it empty but for the trailer
  ...([[-733.6, 3], [-730.7, 0], [-724.9, 6], [-719.2, 2], [-716.3, 7]] as Vec2[]).map(([z, c]): [number, number, "x", number] => [-159.6, z, "x", c]), [-135.2, -712.4, "x", 1], [-135.1, -703.7, "x", 4],
  // Farm lot beside Brubacher House
  ...([[-779, 6], [-775.8, 0], [-772.8, 5], [-769.9, 4], [-767, 4]] as Vec2[]).map(([z, c]): [number, number, "x", number] => [-414.6, z + 0.2, "x", c]), [-406.2, -771.9, "z", 1], [-406.4, -766.1, "z", 4],
  ...([[-427.4, 6], [-423.3, 0], [-420.2, 5]] as Vec2[]).map(([x, c]): [number, number, "z", number] => [x, -764.6, "z", c]), ...([[-439.1, 3], [-436.1, 0], [-433.2, 1], [-430.7, 6], [-428.2, 5], [-425.6, 3]] as Vec2[]).map(([x, c]): [number, number, "z", number] => [x, -753.4, "z", c]),
];
/** Wooden poles of the power line along the gravel drive, down to Columbia Street. */
export const POLES: Vec2[] = [[-338.4, -741.6], [-338.6, -701.3], [-338.6, -662], [-338.8, -622.8], [-339.7, -578.4], [-350.4, -540.6], [-352.3, -489.7], [-357.7, -475.8]];
/** Old silo of the farm: middle, radius outside and inside, height. */
export const SILO: { at: Vec2; r: number; inner: number; h: number } = { at: [-435.8, -775.4], r: 2.1, inner: 1.86, h: 10.2 };

export function buildYard(m: Court): Obstacle[] {
  const { b, terrain } = m, out: Obstacle[] = [], low = (x: number, z: number) => terrain.heightAt(...site(x, z)) - m.floor + (onLot(x, z) ? terrain.parkingLift : 0);
  const block = (r: Vec2[], top: number) => out.push({ footprint: r.map(p => m.at(...p)), maxY: m.floor + top });
  for (const [x, z, along, c] of PARKED) { const [e, n] = site(x, z), [p, q] = along === "x" ? site(x + 1, z) : site(x, z + 1), y = terrain.heightAt(e, n) + terrain.parkingLift + 0.005; addCar(b.car, e, n, y, Math.atan2(q - n, p - e) + (c % 2 ? Math.PI : 0), LOT_CARS[c]); }
  for (const { x, z, w, d, h, col, kind } of UNITS) {
    const r: Vec2[] = [[x - w, z - d], [x + w, z - d], [x + w, z + d], [x - w, z + d]], ys = r.map(p => low(...p)), g = Math.max(...ys), foot = Math.min(...ys) - 0.15, tone = PAINT[col], across = w >= d, long = Math.max(w, d), wide = Math.min(w, d);
    /** A box in the unit's own axes: along it, across it and up. */
    const part = (s0: number, t0: number, s1: number, t1: number, y0: number, y1: number, paint: typeof tone, roof = paint) => m.box(b.trim, across ? [x + s0, z + t0, x + s1, z + t1] : [x + t0, z + s0, x + t1, z + s1], y0, y1, paint, { roof, under: paint });
    let top = g + h;
    if (kind === "trailer") {
      const floor = g + 0.55; top = floor + h; part(-long, -wide, long, wide, floor, top, tone); part(long, -0.06, long + 0.9, 0.06, floor - 0.06, floor + 0.06, DARK);
      for (const s of long > 2.4 ? [-0.55, 0.25] : [-0.2]) for (const t of [-1, 1]) part(s - 0.31, t * (wide - 0.12) - 0.1, s + 0.31, t * (wide - 0.12) + 0.1, g - 0.02, g + 0.62, TYRE); part(long + 0.7, -0.05, long + 0.8, 0.05, g - 0.05, floor, DARK);
      if (h > 1) for (const t of [-1, 1]) part(-long + 0.3, t * wide - 0.02, -long + 1.1, t * wide + 0.02, floor + 0.15, top - 0.3, STEEL);
    } else if (kind === "bin") { part(-long, -wide, long, wide, foot, top, tone, NIGHT); part(-long - 0.06, -wide - 0.06, long + 0.06, wide + 0.06, top - 0.14, top - 0.04, tone, tone); part(-long + 0.08, -wide + 0.08, long - 0.08, wide - 0.08, top - 0.05, top, NIGHT); }
    else if (kind === "shed") { m.box(b.siding, [x - w, z - d, x + w, z + d], foot, top, tone, { roof: null }); m.roof([x - w, z - d, x + w, z + d], top, top + 0.8, RIM, { over: 0.2, gable: true, wall: tone, clad: "siding" }); top += 0.8; }
    else {
      m.box(b.siding, [x - w, z - d, x + w, z + d], foot, top, tone, { roof: tone });
      // Doors of a container at one end, with their bars, or the gaps in a stack of boards
      if (h > 2) for (const t of [-0.75, -0.35, 0.35, 0.75]) part(long, t * wide / 1.22 - 0.03, long + 0.05, t * wide / 1.22 + 0.03, g + 0.1, top - 0.1, STEEL); else if (col === "timber") for (const y of [0.2, 0.4]) part(-long - 0.02, -wide - 0.02, long + 0.02, wide + 0.02, g + y - 0.03, g + y, BROWN);
    }
    block(r, top);
  }
  // Log rails on both sides of the planted strip
  { const [a, c, d, e] = STRIP; for (const x of [a - 0.12, d + 0.12]) { const posts = straightTops([[x, c], [x, e]], 0.55, low); posts.forEach((p, i) => { m.tube([[p.x, p.ground - 0.15, p.z], [p.x, p.top, p.z]], 0.075, LOG, 6); const q = posts[i + 1]; if (!q) return; m.tube([[p.x, p.top - 0.09, p.z], [q.x, q.top - 0.09, q.z]], 0.06, LOG, 5); block([[x - 0.08, p.z], [x + 0.08, p.z], [x + 0.08, q.z], [x - 0.08, q.z]], Math.max(p.top, q.top)); }); } }
  // Power line: poles with a cross arm, and three wires that hang between them
  { const POLE = color(0x6f5c48), CORD = color(0x2b2e31), tops = POLES.map(([x, z], i) => { const [a, c] = [POLES[Math.max(0, i - 1)], POLES[Math.min(POLES.length - 1, i + 1)]], l = Math.hypot(c[0] - a[0], c[1] - a[1]); return { x, z, y: low(x, z) + 11.2, u: -(c[1] - a[1]) / l, v: (c[0] - a[0]) / l }; });
    tops.forEach(({ x, z, y, u, v }, i) => {
      m.tube([[x, y - 11.6, z], [x, y + 0.5, z]], 0.15, POLE, 7); m.tube([[x - u * 1.15, y, z - v * 1.15], [x + u * 1.15, y, z + v * 1.15]], 0.07, POLE, 5); block([[x - 0.15, z - 0.15], [x + 0.15, z - 0.15], [x + 0.15, z + 0.15], [x - 0.15, z + 0.15]], y);
      const next = tops[i + 1]; for (const s of [-1.05, 0.45, 1.05]) { m.tube([[x + u * s, y, z + v * s], [x + u * s, y + 0.25, z + v * s]], 0.04, RIM, 5); if (next) m.tube(Array.from({ length: 9 }, (_, k): [number, number, number] => { const t = k / 8; return [x + u * s + (next.x + next.u * s - x - u * s) * t, y + 0.22 + (next.y - y) * t - 4 * t * (1 - t) * 0.9, z + v * s + (next.z + next.v * s - z - v * s) * t]; }), 0.018, CORD, 3); }
    }); }
  // Silo of concrete, open at the top
  { const { at: [x, z], r, inner, h } = SILO, n = 20, corner = (k: number, by: number): Vec2 => [x + Math.cos(k / n * Math.PI * 2) * by, z + Math.sin(k / n * Math.PI * 2) * by], ring = Array.from({ length: n }, (_, k) => corner(k, r)), y0 = Math.min(...ring.map(p => low(...p))) - 0.3, top = Math.max(...ring.map(p => low(...p))) + h, p3 = ([u, v]: Vec2, y: number) => m.p(u, y, v), SHELL = color(0x9a9184), RING = color(0x857c70), INSIDE = color(0x5d5850);
    for (let k = 0; k < n; k++) { const [a, c, d, e] = [corner(k, r), corner(k + 1, r), corner(k, inner), corner(k + 1, inner)]; b.panel.quad(p3(c, y0), p3(a, y0), p3(a, top), p3(c, top), SHELL); b.panel.quad(p3(d, top - 2.4), p3(e, top - 2.4), p3(e, top), p3(d, top), INSIDE); b.panel.quad(p3(c, top), p3(a, top), p3(d, top), p3(e, top), WHITE); }
    addFlatCap(b.panel, Array.from({ length: n }, (_, k) => corner(k, inner + 0.02)).map(p => m.at(...p)), m.floor + top - 2.4, NIGHT);
    // Marks of the boards that it was cast in
    for (let y = top - 1.2; y > y0 + 1; y -= 1.2) m.tube(Array.from({ length: n + 1 }, (_, k): [number, number, number] => { const [u, v] = corner(k, r + 0.005); return [u, y, v]; }), 0.03, RING, 4);
    block(ring, top); }
  return out;
}
