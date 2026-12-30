import type { ParkingLot, Vec2, WorldData } from "@wc/shared";
import type { GradeZone } from "./a05Grade";
import { site, toSite } from "./a05Site";
import { GROUND } from "./a18Levels";
import { A18_BUILDINGS, CENTRAL_ID, FED_DATUM, FED_ID, FED_LANDING, fed, house, VILLAGE } from "./a18Plans";
import { A18_LOTS, A18_PLOTS, COURTS, DOORS, GROUNDED, inPlot, PORCHES, slab, SLOPES, TERRACE_GROUND, WALLS, YARD_FLOOR, YARD_LEVEL, CUTTING } from "./a18Site";
import { pointInRing as inRing, ringTest } from "./pavement";
import { closed, createLattice, crossesSign, smooth, type LatticeLevel } from "./siteLattice";
import type { Terrain } from "./terrain";
import { walkGrade } from "./walkGrade";

// Finished ground of Village 1 and Federation Hall (A18). The measured ground
// comes first, then level places before doors and stairs, and in the last step
// every walk and drive between them gets a steady grade.

const { W, D, cell, cells, within, beside, blurred, sampled, distanceShare, steady } = createLattice(-576, -130, -438, -150);

/** Flat ground: outline, and level above the sea. The first of two that overlap counts. */
const V = VILLAGE, HALL = FED_DATUM;
const box = (a: number, b: number, c: number, d: number): Vec2[] => [[a, b], [c, b], [c, d], [a, d]];
export const LEVELS: [Vec2[], number][] = [
  [box(-457, -276, -446.7, -255.4), V + 0.74], [box(-412.6, -240.2, -410, -235.6), V + 0.18], [box(-444.2, -252, -402.6, -247.7), V + 0.74], [box(-415.4, -244.9, -409.6, -239.8), V + 0.25], [box(-383.4, -218.1, -375.4, -213.4), V - 0.42],
  [box(-365.3, -290.2, -357.6, -284), V + 0.74], [box(-553.7, -281.8, -549.6, -278.9), house("S8").floor - 0.02], [box(-420.6, -313, -402.8, -306.7), V + 0.3], [[[-434.2, -306.8], [-418.6, -306.8], [-418.6, -280.7], [-434.2, -280.7]], V + 0.7],
  ...PORCHES.map(([ring, y]): [Vec2[], number] => [ring.map(([x, z]): Vec2 => [Math.min(...ring.map(p => p[0])) > x - 0.1 ? x - 0.5 : x, Math.min(...ring.map(p => p[1])) > z - 0.1 ? z - 0.5 : z]), y]),
  [[fed(18.3, -11.8), fed(23.04, -11.8), fed(23.04, -9.4), fed(18.3, -9.4)], FED_LANDING - 0.48], [[fed(18.3, -1.7), fed(21.03, -1.7), fed(21.03, -0.1), fed(18.3, -0.1)], FED_LANDING - 0.02],
  [box(-346.2, -358.4, -343.2, -353.2), V + 3.95], [box(-337.5, -268.6, -334.6, -264.4), V - 0.44], [TERRACE_GROUND, FED_LANDING - 0.02], [[fed(-20.4, -14.2), fed(-10.6, -12.2), fed(-11.6, -8.3), fed(-19.2, -9.8)], HALL],
];
/** Floors cut into a slope behind a wall. The ground above that wall keeps its level, so they count only in the last step, which knows the walls. */
const CUTS: [Vec2[], number][] = [[CUTTING, YARD_LEVEL]];
const landings = (lift: number): [Vec2[], number][] => DOORS.filter(d => !d.steps).map(d => [slab(d, 2.15, 0.3), d.y - 0.02 - lift]);

/** Metres from a line. */
const offLine = (x: number, z: number, line: Vec2[]): number => Math.min(...line.slice(1).map((q, i) => { const p = line[i], u = q[0] - p[0], v = q[1] - p[1], t = Math.max(0, Math.min(1, ((x - p[0]) * u + (z - p[1]) * v) / (u * u + v * v))); return Math.hypot(p[0] + t * u - x, p[1] + t * v - z); }));

/** The plane that lies closest to the ground inside an outline, at 5 % at most. */
function sheet(h: Float32Array, ring: Vec2[]): LatticeLevel {
  let n = 0, x0 = 0, z0 = 0, y0 = 0; within(ring, (k, x, z) => { n++; x0 += x; z0 += z; y0 += h[k]; }); x0 /= n; z0 /= n; y0 /= n;
  let xx = 20, zz = 20, xz = 0, xy = 0, zy = 0; within(ring, (k, x, z) => { const u = x - x0, v = z - z0, y = h[k] - y0; xx += u * u; zz += v * v; xz += u * v; xy += u * y; zy += v * y; });
  const det = xx * zz - xz * xz, a0 = (xy * zz - zy * xz) / det, b0 = (zy * xx - xy * xz) / det, soft = Math.min(1, 0.05 / Math.max(Math.hypot(a0, b0), 1e-6)), a = a0 * soft, b = b0 * soft; return (x, z) => y0 + a * (x - x0) + b * (z - z0);
}

const [VILLAGE_PLOT, FED_PLOT, CLUB_PLOT] = A18_PLOTS;
/** Ring Road beside Federation Hall. */
const FALL: Vec2[] = [[-215, -308.8], [-201.8, -329.9], [-192.9, -341.2], [-178.8, -353.7], [-165.1, -361.5], [-162.1, -363.2], [-145.8, -369.6]];
/** Levels along the loop of the University Club, the walks beside it, the walk past it and the end of Ring Road here: line, levels above the sea, and half the width. */
const RUNS: [Vec2[], number[], number][] = [
  [[[-215, -308.8], [-204.8, -303.8], [-198, -299.5], [-190, -298.5], [-160, -299.8], [-153, -300.8], [-147.7, -306.2]], [9.78, 9.75, 9.55, 9.2, 7.75, 7.45, 7.25], 5],
  [[[-198, -299.5], [-196.3, -291], [-194.9, -285], [-188.5, -280], [-181, -282], [-176, -284], [-163, -284], [-157.5, -286.3], [-152.7, -290.7], [-150, -297]], [9.55, 9.1, 8.85, 8.6, 8.45, 8.25, 7.68, 7.48, 7.4, 7.3], 4], [[[-177.4, -284], [-163, -284]], [8.32, 7.68], 9],
  // Down from the south door of the University Club
  [[[-184, -235.5], [-184, -219], [-184, -212]], [6.3, 5.24, 4.79], 2.2],
  // Down from the sidewalk of West Culdesac to Minota Hagey
  [[[-534.6, -291.8], [-540.4, -294.1], [-546.8, -296.7]], [5.8, 5.2, 4.45], 1.4],
  // Ring Road past Federation Hall eases out into the flat stretch farther east
  [[[-183.5, -350.2], [-181.5, -351.8], [-178.3, -354], [-175, -355.8], [-172, -357.5], [-168.5, -359.5], [-165, -361.5], [-162.5, -363], [-160, -364], [-157, -365.2], [-154, -366.4], [-152, -367.2], [-150, -368], [-148, -368.7], [-146, -369.5], [-143, -370.5], [-139, -371.7], [-132.4, -373.3], [-128, -374.1]], [10.255, 10.224, 10.155, 10.064, 9.959, 9.811, 9.647, 9.529, 9.419, 9.288, 9.17, 9.1, 9.038, 8.985, 8.938, 8.883, 8.835, 8.785, 8.755], 4.8],
  [[[-206.4, -275.8], [-194, -274.3], [-177.2, -273.1], [-161.4, -272.5], [-150.3, -271.4], [-138.2, -269.8]], [8.6, 8.47, 8.22, 7.38, 6.7, 5.95], 2.5], [[[-149, -273], [-144.5, -280], [-144.5, -295]], [6.6, 6.95, 7.2], 3.5], [[[-156, -279], [-146, -279]], [7.2, 6.8], 3],
];
/** Ring Road from the edge of the area to its level stretch, over its whole width. */
const RING_END: Vec2[] = [[-160, -371], [-150, -376.5], [-133, -380.5], [-133, -366.5], [-137, -365], [-143, -361.5], [-155, -358]];

export function a18Grades(terrain: Terrain, world: WorldData, others: GradeZone[]): GradeZone[] {
  if (terrain.isFlat) return others;
  const lift = terrain.parkingLift, before = (x: number, z: number, ground: number) => others.find(q => inRing(x, z, q.ring))?.level(x, z, ground) ?? ground;
  const old = new Float32Array(W * D), h = new Float32Array(W * D), all: [number, number, number, number] = [-576, -438, -130, -150];
  cells(all, (k, x, z) => { old[k] = before(x, z, terrain.heightAt(...site(x, z))); });

  // Columbia Street, and the buildings and car parks of the neighbours, keep their ground
  const share = distanceShare((x, z) => inPlot(x, z) || inRing(x, z, RING_END)), near = (ring: Vec2[]) => ring.some(([x, z]) => x > -600 && x < -140 && z > -460 && z < -130);
  const keep = (line: Vec2[], half: number, over: number, ring?: Vec2[]) => { beside(line, half + over, (k, d) => { share[k] = Math.min(share[k], smooth((d - half) / over)); }); if (ring) within(ring, k => { share[k] = 0; }); };
  for (const p of world.paths) if (p.kind === "arterial") { const line = p.points.map(q => toSite(...q)); if (near(line)) keep(line, 7.5, 6); }
  for (const b of world.buildings) if (!A18_BUILDINGS.has(b.id) && !b.minHeight) { const ring = b.footprint.map(q => toSite(...q)); if (near(ring)) keep(closed(ring), 1, 4, ring); }
  for (const l of world.parking ?? []) if (!A18_LOTS[l.id]) { const ring = l.footprint.map(q => toSite(...q)); if (near(ring)) keep(closed(ring), 0.8, 5, ring); }
  // Ring Road lies level with the next areas already, but for the piece beside Federation Hall
  for (const p of world.paths) if (p.name === "Ring Road" && p.kind === "road") { const line = p.points.map(q => toSite(...q)); const part = line.filter(([x, z]) => x > -230 && z > -320 || x > -141); for (const own of [part.filter(([, z]) => z > -320), part.filter(([, z]) => z <= -320)]) if (own.length > 1 && near(own)) keep(own, 5.5, 5); }

  const { x: gx, z: gz, step, rows } = GROUND; let aim = new Float32Array(W * D);
  cells(all, (k, x, z) => {
    const u = Math.max(0, Math.min(rows[0].length - 1.001, (x - gx) / step)), v = Math.max(0, Math.min(rows.length - 1.001, (z - gz) / step)), i = Math.floor(u), j = Math.floor(v), s = u - i, t = v - j;
    aim[k] = ((rows[j][i] * (1 - s) + rows[j][i + 1] * s) * (1 - t) + (rows[j + 1][i] * (1 - s) + rows[j + 1][i + 1] * s) * t) - lift;
  });
  aim = blurred(aim, 1);
  // The University Club stands at the level of the finished ground around it
  within(CLUB_PLOT, (k, x, z) => { if (!inRing(x, z, VILLAGE_PLOT) && !inRing(x, z, FED_PLOT)) aim[k] = old[k]; });
  for (let k = 0; k < h.length; k++) h[k] = old[k] + (aim[k] - old[k]) * share[k];

  // Drives keep one level from kerb to kerb, and Ring Road falls evenly to the gate of the northern lots
  steady(h, FALL, 7, 13, 27, { ends: 3 });
  const streets = world.paths.filter(p => (p.kind === "service" || p.kind === "road") && !p.court && p.name !== "Ring Road").map(p => ({ name: p.name, line: p.points.map(q => toSite(...q)), half: (p.width ?? 5.2) / 2 })).filter(({ line }) => line.some(p => inPlot(...p)));
  for (const { name, line, half } of streets) steady(h, line, half + (name === "West Culdesac" ? 3 : 0.8), half + 6, line.some(([x, z]) => Math.hypot(x + 175, z + 379.6) < 0.1) ? 26 : line.some(([x, z]) => x > -215.5 && x < -146 && z > -309 && z < -279) ? 18 : 12, { ends: 3 }); // Federation Hall's drive climbs evenly from Ring Road
  const sum = new Float32Array(W * D), weight = new Float32Array(W * D), most = new Float32Array(W * D);
  for (const [line, levels, half] of RUNS) {
    const run = [0]; line.slice(1).forEach(([x, z], i) => run.push(run[i] + Math.hypot(x - line[i][0], z - line[i][1])));
    beside(line, half + 4, (k, d, s) => { let i = 1; while (i < run.length - 1 && run[i] < s) i++; const t = Math.max(0, Math.min(1, (s - run[i - 1]) / (run[i] - run[i - 1]))), w = smooth((half + 4 - d) / 4); sum[k] += w * (levels[i - 1] + (levels[i] - levels[i - 1]) * t - lift); weight[k] += w; most[k] = Math.max(most[k], w); });
  }
  for (let k = 0; k < h.length; k++) if (weight[k]) { h[k] += (sum[k] / weight[k] - h[k]) * most[k]; if (inRing(k % W - 576, Math.floor(k / W) - 438, RING_END)) share[k] = Math.max(share[k], most[k]); }
  for (const [id, footprint] of Object.entries(A18_LOTS)) if (id !== "w1456613941") {
    const ring = footprint.map(p => toSite(...p)), at = sheet(h, ring), out = new Map<number, number>(); within(ring, k => { out.set(k, 0); }); beside(closed(ring), 9, (k, d) => { if (!out.has(k)) out.set(k, d); });
    for (const [k, d] of out) h[k] += (at(k % W - 576, Math.floor(k / W) - 438) - h[k]) * smooth((9 - d) / 7) * share[k];
  }

  // Ground in front of doors and stairs, which the lawn meets at no more than about 1 in 12
  const given = new Map<number, number>(), fixed = [...landings(lift), ...LEVELS.map(([ring, y]): [Vec2[], number] => [ring, y - lift])].reverse();
  for (const [ring, y] of fixed) {
    const mid = ring.reduce(([a, b], p): Vec2 => [a + p[0] / ring.length, b + p[1] / ring.length], [0, 0] as Vec2), away = y - h[cell(...mid)], reach = Math.max(3, Math.min(9, Math.abs(away) * 12));
    beside(closed(ring), reach, (k, d) => { if (Math.sign(y - h[k]) === Math.sign(away)) h[k] += (y - h[k]) * (1 - smooth(d / reach)) * share[k]; });
    within(ring, k => { h[k] = y; given.set(k, y); });
  }
  for (const [k, y] of given) h[k] = y;
  // The yard behind its walls, so that the drive into it does not pick up the old bank
  for (const [ring, y] of CUTS) { const near = new Set<number>(); for (const { line } of WALLS) beside(line, 0.45, k => { near.add(k); }); within(ring, k => { if (!near.has(k)) h[k] = y - lift; }); }
  for (const { ring, from, to, top, foot, fan } of SLOPES) { if (fan) { within(ring, (k, x, z) => { const a = offLine(x, z, fan.mouth), c = inRing(x, z, fan.floor) ? 0 : offLine(x, z, closed(fan.floor)); h[k] = foot + (top - foot) * c / (a + c || 1) - lift; }); continue; } const u = to[0] - from[0], v = to[1] - from[1], l = u * u + v * v; within(ring, (k, x, z) => { h[k] = top + (foot - top) * Math.max(0, Math.min(1, ((x - from[0]) * u + (z - from[1]) * v) / l)) - lift; }); }

  // The ground runs below the treads of every stair, or it would come up through them
  for (const { x: ox, z: oz, dx, dz, width, top, run = 0, landing, foot = top } of GROUNDED) {
    const half = width / 2 + 0.3;
    cells([ox - 24, oz - 24, ox + 24, oz + 24], (k, x, z) => {
      const s = (x - ox) * dx + (z - oz) * dz; if (Math.abs((x - ox) * dz - (z - oz) * dx) > half || s > run || s < -landing + (run ? Math.min(0.4, landing) : 0)) return;
      h[k] = Math.min(h[k], (s <= 0 ? (run ? top : Math.min(top - 0.3, h[k] + lift)) : top - (top - foot) * Math.min(1, s / Math.max(run, 0.1))) - 0.3 - lift);
    });
  }

  const level = sampled(h), part = sampled(share);
  const plot: GradeZone["level"] = (x, z, ground) => { const base = before(x, z, ground); return base + (level(x, z) - base) * smooth(part(x, z) * 3); };
  return [...[...A18_PLOTS, RING_END].map((ring): GradeZone => ({ ring, level: plot })), ...others];
}

/** Both plots as one outline. */
const AREA: Vec2[] = [[-565, -395], [-300, -395], [-300, -427], [-189, -427], [-181, -416], [-165, -385.5], [-155, -373.5], [-138, -378.5], [-135, -367.5], [-143, -363], [-143, -349], [-157, -349], [-160.5, -342], [-184, -325], [-203.5, -313.8], [-198, -308.5], [-157, -308.5], [-146.5, -296.6], [-139.6, -296.6], [-138.8, -266], [-150.5, -250.5], [-162, -236.6], [-175.5, -219.5], [-170.9, -208.6], [-178.3, -199.2], [-184, -190], [-189.5, -187.5], [-193.6, -188.5], [-198, -194], [-196, -206], [-194.5, -219.5], [-205.5, -236.6], [-211, -236.6], [-209, -212], [-212.5, -207.5], [-219.6, -209.5], [-223.4, -220], [-224.8, -228], [-225.9, -238], [-225.8, -262], [-224.6, -270], [-222.7, -279], [-220, -288.5], [-215.2, -299], [-209, -310.8], [-231, -301], [-234.5, -290], [-234.5, -161], [-440, -161], [-520, -177], [-565, -213]];
/** The last step: every walk, drive and court gets a steady grade and lies level across. */
export function a18Walks(world: WorldData, parking: ParkingLot[], terrain: Terrain): GradeZone[] {
  if (terrain.isFlat) return [];
  const lift = terrain.parkingLift, blocks = world.buildings.filter(b => !b.minHeight).map(b => ({ own: A18_BUILDINGS.has(b.id), house: A18_BUILDINGS.has(b.id) && b.id !== CENTRAL_ID && b.id !== FED_ID, ring: b.footprint.map(q => toSite(...q)) })).filter(({ ring }) => ring.some(p => inRing(...p, AREA)));
  const sides = blocks.flatMap(({ ring }) => ring.map((a, i): [Vec2, Vec2] => [a, ring[(i + 1) % ring.length]]));
  // Walls reach a little past their ends, so that no level leaks round a corner
  const barriers = [...WALLS.map(w => w.line).flatMap(l => l.slice(1).map((q, i): [Vec2, Vec2] => [l[i], q])), ...sides].map(([a, b]): [Vec2, Vec2] => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, u = (b[0] - a[0]) / l * 0.3, v = (b[1] - a[1]) / l * 0.3; return [[a[0] - u, a[1] - v], [b[0] + u, b[1] + v]]; });
  const walls = barriers.map(([a, b]) => ({ a, b, box: [Math.min(a[0], b[0]) - 0.01, Math.min(a[1], b[1]) - 0.01, Math.max(a[0], b[0]) + 0.01, Math.max(a[1], b[1]) + 0.01] }));
  const stairs = GROUNDED.map(f => {
    const x = f.x - f.dx * (f.landing + 0.75), z = f.z - f.dz * (f.landing + 0.75);
    const over = (p: number, q: number) => GROUNDED.some(g => { if (g === f) return false; const s = (p - g.x) * g.dx + (q - g.z) * g.dz; return s > -g.landing && s < (g.run ?? 0) + 0.01 && Math.abs((p - g.x) * g.dz - (q - g.z) * g.dx) < Math.max(g.width, g.deck ?? 0) / 2; });
    const end = (f.run ?? 0) + 0.1; return { ...f, closed: blocks.some(b => inRing(x, z, b.ring)) || over(x, z) || LEVELS.some(([ring, y]) => f.top - y > 0.5 && inRing(x, z, ring)), // The last: a landing on posts above a court
      foot: over(f.x + f.dx * end, f.z + f.dz * end) ? undefined : f.foot };
  });
  const indoors = blocks.map(b => ringTest(b.ring));
  const zones = walkGrade({
    ring: AREA, stairs, inside: (x, z) => indoors.some(has => has(x, z)), doors: [], pads: [], beds: [], keep: [], filled: 0.9, flush: true, walls: barriers, courts: COURTS.map(c => c.ring),
    levels: [...landings(lift), ...[...LEVELS, [YARD_FLOOR, YARD_LEVEL] as [Vec2[], number]].map(([ring, y]): [Vec2[], number] => [ring, y - lift])], held: [...SLOPES.map(r => r.ring), ...blocks.filter(b => !b.own).map(b => b.ring)],
    apart: (x, z, u, v) => walls.some(({ a, b, box: [p, q, r, s] }) => Math.max(x, u) >= p && Math.min(x, u) <= r && Math.max(z, v) >= q && Math.min(z, v) <= s && crossesSign([a, b], x, z, u, v)),
  }, world, parking, terrain);
  // Under each house the slope outside runs on for a little, or the lawn would meet the wall in a ragged line
  const at = (x: number, z: number) => { const ground = terrain.heightAt(...site(x, z)); return zones.find(q => inRing(x, z, q.ring))?.level(x, z, ground) ?? ground; }, REACH = 2.5, flat = [...COURTS.map(c => c.ring), ...LEVELS.map(l => l[0]), ...landings(lift).map(l => l[0])].map(ringTest);
  return [...blocks.filter(b => b.house).map(({ ring }): GradeZone => ({ ring, level: (x, z) => {
    const base = at(x, z); let d = REACH, foot: Vec2 | undefined;
    ring.forEach(([a, b], i) => { const [c, e] = ring[(i + 1) % ring.length], u = c - a, v = e - b, t = Math.max(0, Math.min(1, ((x - a) * u + (z - b) * v) / (u * u + v * v || 1))), far = Math.hypot(x - a - t * u, z - b - t * v); if (far < d) { d = far; foot = [a + t * u, b + t * v]; } });
    if (!foot || d < 1e-3) return base;
    const [u, v] = [(foot[0] - x) / d, (foot[1] - z) / d], out = (k: number): Vec2 => [foot![0] + u * k, foot![1] + v * k], step = Math.min(d, 1) + 0.6;
    if (indoors.some(has => has(...out(0.3)) || has(...out(0.3 + step))) || flat.some(has => has(x, z) || has(...out(0.3)))) return base;
    const near = at(...out(0.3)), slope = Math.max(-0.25, Math.min(0.25, (near - at(...out(0.3 + step))) / step));
    return base + (near + slope * Math.min(d + 0.3, 1.5) - base) * smooth((REACH - d) / 1);
  } })), ...zones];
}
