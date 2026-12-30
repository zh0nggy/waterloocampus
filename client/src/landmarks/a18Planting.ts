import type { Vec2, WorldData } from "@wc/shared";
import { site, toSite } from "../a05Site";
import { HOUSES } from "../a18Plans";
import { DOORS, GROUNDED, inPlot, onCourt, WALLS } from "../a18Site";
import { MASK_ALL_PATHS, pointInRing as inside, type PavementIndex } from "../pavement";
import type { Terrain } from "../terrain";
import { addLeafyShrub } from "./a05Buildings";
import { addPrism, color } from "./a05Shell";
import { BENCHES, RACKS } from "./a18Grounds";
import { CROWNS, crownRadius, type EastBuckets, type SurveyedTree, type TreeKind } from "./eastShared";
import { onMown } from "../a17Site";
import { isWild as inA19Meadow } from "./a19Planting";
import { chance, drawMeadowPlant, MEADOW_FROM, MEADOW_STEP, waves, type MeadowPlant } from "./meadowKit";
import { WEST_RES_SAT_TREES } from "./westResidencesTrees";
import { ZONES } from "../zones";

// The green spaces of Village 1, Federation Hall and the University Club (A18). Beds, trees, the meadow and the wood follow the
// satellite picture (zoom 19) and Street View. Nothing else grows on the lawns, because they are mown.

/** Shrubs, flowers and grasses of the last build: place, radius and height in plot metres. The checks read this. */
export const VILLAGE_PLANTS: [x: number, z: number, r: number, h: number][] = [];
/** The ones that are tall grass or flowers of the meadow. */
export const VILLAGE_GRASS: Vec2[] = [];

const LEAVES = [0x4c6b34, 0x5b7a37, 0x6d8140, 0x425f35, 0x74893f].map(color), WARM = [0x8a5a34, 0x9c7436, 0x7c4a3a].map(color), BARK = color(0x5c4a3a), COPPER = [0x6d4038, 0x7c4a3c, 0x5f3a36].map(color);

/** Planted beds, traced from the satellite picture. */
export const BEDS: Vec2[][] = [
  /* court bed between W3 and W4 */ [[-460.2, -349.7], [-454.6, -350.1], [-445.0, -347.7], [-444.8, -344.6], [-446.5, -341.2], [-453.5, -341.4], [-459.8, -342.9], [-461.7, -345.5]],
  /* bed at the west walk */ [[-495.3, -333.5], [-489.6, -332.1], [-487.6, -329.1], [-488.9, -325.9], [-493.6, -322.9], [-496.6, -324.9], [-498.0, -328.3]],
  /* round green in the west court */ [[-479.1, -324.9], [-475.9, -327.1], [-469.4, -327.1], [-466.0, -324.1], [-467.6, -321.9], [-472.6, -324.9], [-477.4, -322.9]],
  /* corner by W6 */ [[-469.6, -310.7], [-466.9, -314.1], [-465.0, -313.2], [-467.1, -309.4]],
  /* island at West Culdesac */ [[-517.1, -302.0], [-508.5, -298.6], [-506.7, -295.2], [-510.5, -294.6], [-517.7, -298.5]],
  /* end of the culdesac walk */ [[-506.9, -294.2], [-503.9, -293.8], [-504.3, -289.1], [-506.9, -287.7], [-507.8, -291.4]],
  /* south of S6 */ [[-503.5, -228.4], [-494.2, -227.6], [-492.3, -222.8], [-497.2, -220.6], [-503.3, -224.5]],
  /* by the walk to the ball court */ [[-445.3, -315.0], [-440.6, -314.3], [-442.1, -309.1], [-446.0, -308.3]],
  /* S1 door */ [[-435.0, -225.7], [-430.9, -225.3], [-432.7, -219.6], [-436.8, -220.1]],
  /* round bed in the north court */ [[-363.9, -345.2], [-354.1, -344.2], [-344.3, -344.4], [-344.4, -341.6], [-354.4, -341.1], [-362.8, -343.1]],
  /* wedge in the north court */ [[-354.2, -334.5], [-349.7, -336.8], [-340.0, -335.7], [-337.0, -333.1], [-338.7, -329.7], [-345.1, -332.1], [-350.8, -331.4]],
  /* strip by N6 */ [[-313.2, -310.4], [-310.3, -309.5], [-312.5, -304.1], [-315.6, -303.3], [-315.4, -306.6]],
  /* lot strip west */ [[-291.3, -314.4], [-280.0, -306.0], [-281.1, -303.7], [-292.2, -311.8]],
  /* lot strip east */ [[-279.0, -304.9], [-263.4, -294.9], [-264.6, -292.5], [-280.1, -302.2]],
  /* lot end east */ [[-260.3, -299.2], [-256.1, -298.3], [-256.0, -294.5], [-260.7, -292.6], [-262.5, -295.2]],
  /* lot end west */ [[-289.7, -318.2], [-286.3, -315.8], [-287.7, -313.0], [-291.3, -315.2]],
  /* triangle at the walk */ [[-302.1, -305.4], [-291.1, -297.1], [-293.4, -294.7], [-303.4, -293.0], [-306.2, -296.0]],
  /* club wall east */ [[-159.2, -266.2], [-152.3, -267.3], [-151.5, -254.2], [-158.7, -251.6]],
  /* terrace of Federation Hall */ [[-203.4, -359.0], [-199.3, -358.2], [-201.0, -352.2], [-208.1, -347.3], [-209.3, -350.6]],
  /* slope by the visitor lot */ [[-290.0, -342.3], [-271.7, -336.0], [-272.7, -333.1], [-286.0, -337.1], [-290.3, -339.7]],
  /* hedges east court */ [[-203.7, -412.1], [-202.2, -411.4], [-204.2, -407.5], [-205.7, -408.2]],
  /* hedges east court 2 */ [[-210.0, -407.8], [-206.3, -407.0], [-206.7, -404.6], [-210.8, -404.8]],
  /* bank east of the club lot */ [[-141.7, -287.8], [-133.9, -288.6], [-121.4, -294.5], [-131.0, -276.9], [-145.1, -281.1]],
  /* row at the club patio */ [[-156.7, -278.5], [-149.4, -270.7], [-150.3, -268.9], [-158.0, -276.5]],
  /* island of the club loop */ [[-191.9, -292.0], [-187.3, -295.6], [-174.2, -295.7], [-174.3, -291.0], [-189.5, -284.6], [-193.1, -287.9]],
  /* small island of the club loop */ [[-161.0, -294.1], [-156.7, -293.4], [-157.9, -288.8], [-162.5, -288.5]],
  /* round bed at Ring Road */ [[-214.2, -290.4], [-210.8, -295.2], [-205.6, -294.5], [-203.1, -289.5], [-206.0, -284.4], [-211.6, -282.5], [-215.3, -286.2]],
];
/** The meadow of A19 south of the creek, from the border to the bend where the wood begins. */
export const EAST_MEADOW: Vec2[] = [[-598.9, -200.4], [-590.7, -195.2], [-582.9, -187.0], [-576.0, -174.8], [-572.9, -165.7], [-566.5, -157.1], [-558.7, -153.2], [-555.7, -135.4], [-553.5, -126.7], [-558.3, -121.5], [-567.4, -124.9], [-572.6, -131.9], [-583.0, -139.2], [-593.4, -140.1], [-601.6, -132.2], [-611.1, -132.7], [-626.7, -144.8]];
/** The wood along Laurel Creek, from the edge of the lawns to the walk on University Avenue. It surrounds the meadow. */
const WOOD: Vec2[] = [[-590.3, -213.6], [-580.7, -213.1], [-568.9, -210.4], [-553.3, -205.6], [-548.4, -215.9], [-543.7, -219.8], [-537.7, -220.0], [-529.3, -218.3], [-525.2, -213.6], [-522.6, -201.4], [-517.2, -190.6], [-508.6, -181.9], [-497.7, -175.4], [-479.4, -168.7], [-467.9, -168.0], [-461.9, -167.8], [-455.4, -161.3], [-442.8, -160.4], [-435.0, -163.0], [-426.8, -157.8], [-426.4, -150.0], [-420.3, -151.3], [-410.8, -153.1], [-401.7, -149.6], [-396.0, -156.6], [-393.4, -162.9], [-375.8, -161.8], [-365.0, -183.3], [-346.6, -181.8], [-335.9, -172.6], [-337.4, -154.1], [-329.8, -138.7], [-303.6, -129.5], [-292.9, -120.3], [-285.2, -101.1],
  [-436.6, -18.9], [-455.1, -17.0], [-479.9, -2.2], [-490.8, -15.4], [-500.9, -26.3], [-489.8, -34.9], [-525.1, -51.6], [-548.0, -64.0], [-567.0, -80.4], [-574.4, -88.9], [-603.9, -95.9], [-625.6, -108.7], [-617.7, -134.3], [-606.8, -126.2], [-611.2, -132.5], [-627.1, -143.9]];
/** The grove beside the parking lot at the southern tip, which goes on in A17. */
const GROVE: Vec2[] = [[-444.6, 8.4], [-454.7, -0.3], [-461.8, -0.7], [-467.2, 7.0], [-466.4, 16.7], [-464.5, 24.4], [-459.9, 39.0]];
/** Trees seen on the satellite picture that the campus survey leaves out: place and height. */
const TREES: Record<TreeKind | "copper", [x: number, z: number, h: number][]> = {
  broad: [[-459.7, 6.6, 12], [-449.9, 2.9, 11], [-459.7, 14.9, 9], [-459.6, 24.5, 6], [-488.1, -357.3, 11], [-527.0, -354.7, 9], [-531.8, -333.7, 9], [-530.7, -313.2, 8], [-467.7, -283.1, 12], [-459.3, -260.3, 11], [-476.9, -249.2, 10], [-444.5, -231.6, 10], [-470.7, -229.0, 13], [-457.6, -212.5, 12], [-497.1, -221.6, 6.5], [-518.9, -248.9, 8], [-434.3, -220.8, 6], [-479.2, -187.8, 10], [-464.2, -185.2, 10], [-379.1, -234.1, 11], [-404.7, -222.6, 6.5], [-415.5, -206.7, 12], [-367.1, -270.8, 11], [-375.7, -256.5, 12], [-358.6, -279.3, 9], [-354.6, -295.8, 11], [-330.7, -303.8, 12], [-383.5, -320.3, 10], [-340.1, -286.5, 8], [-315.5, -208.0, 10], [-276.0, -275.7, 7], [-249.7, -212.0, 8], [-241.7, -192.4, 7], [-331.4, -429.2, 9], [-362.1, -374.9, 9], [-291.6, -420.9, 9], [-283.3, -395.9, 9], [-298.1, -407.9, 8], [-257.8, -421.4, 7], [-257.8, -414.5, 7], [-198.1, -364.9, 10], [-232.5, -310.1, 9], [-173.1, -352.4, 9], [-169.0, -344.5, 9], [-169.4, -359.8, 9], [-177.8, -333.8, 10], [-170.4, -325.5, 9], [-149.9, -375.6, 9], [-204.8, -242.8, 10], [-174.2, -236.8, 11], [-171.4, -226.1, 11]],
  copper: [[-448.6, -182.4, 10], [-395.0, -227.8, 11], [-372.9, -225.2, 11], [-296.8, -207.1, 11]],
  spruce: [[-545.9, -227.5, 7], [-555.3, -234.3, 7], [-310.4, -243.8, 7], [-306.9, -280.5, 7], [-261.0, -256.1, 10], [-240.2, -256.4, 10], [-267.3, -220.8, 11], [-258.7, -218.0, 8], [-249.6, -226.3, 8], [-262.0, -396.8, 8]],
  pine: [[-253.6, -235.4, 10], [-238.8, -232.3, 10], [-286.0, -420.5, 10], [-230.6, -348.6, 11], [-225.0, -338.9, 9], [-185.2, -332.9, 10], [-201.0, -266.5, 6]],
  young: [[-486.7, -324.6, 5], [-461.4, -334.0, 4.5], [-460.3, -323.5, 4.5], [-477.9, -328.0, 4.5], [-307.5, -253.8, 5], [-216.2, -314.7, 3.6], [-213.5, -304.1, 3.6], [-197.7, -307.8, 3.6], [-211.2, -299.4, 3.6]], columnar: [],
};
/** Share of the brick walls of a house that has ivy or shrubs in front. Most walls are bare. */
const IVY: Record<string, number> = { N3: 0.6, N4: 0.6, N6: 0.35, E1: 0.7, E2: 0.45, E4: 0.45, W5: 0.4 }, BARE = 0.08;

const ZONE = ZONES.get("A18")!, inZone = (x: number, z: number): boolean => inside(...site(x, z), ZONE);
export const inMeadow = (x: number, z: number): boolean => inside(x, z, EAST_MEADOW) && inZone(x, z);
export const inWood = (x: number, z: number): boolean => (inside(x, z, WOOD) || inside(x, z, GROVE)) && !inside(x, z, EAST_MEADOW) && inZone(x, z) && !onMown(x, z);
const away = (x: number, z: number, [a, b]: Vec2, [c, d]: Vec2): number => { const u = c - a, v = d - b, t = Math.max(0, Math.min(1, ((x - a) * u + (z - b) * v) / (u * u + v * v || 1))); return Math.hypot(a + t * u - x, b + t * v - z); };

/** What the plants keep clear of. */
function surroundings(world: WorldData, pavement: PavementIndex) {
  const rings = world.buildings.map(b => b.footprint.map(p => toSite(...p))).filter(r => r.some(([x, z]) => x > -700 && x < -110 && z > -460 && z < 60)).map(ring => ({ ring, x0: Math.min(...ring.map(p => p[0])), z0: Math.min(...ring.map(p => p[1])), x1: Math.max(...ring.map(p => p[0])), z1: Math.max(...ring.map(p => p[1])) }));
  /** Metres to the nearest wall, up to `most`. Inside a building it is zero. */
  const wall = (x: number, z: number, most: number) => { let d = most; for (const { ring, x0, z0, x1, z1 } of rings) { if (x < x0 - d || x > x1 + d || z < z0 - d || z > z1 + d) continue; if (inside(x, z, ring)) return 0; ring.forEach((p, i) => { d = Math.min(d, away(x, z, p, ring[(i + 1) % ring.length])); }); } return d; };
  const paved = (x: number, z: number, room: number) => { const p = site(x, z); return pavement.inPathMask(...p, MASK_ALL_PATHS, room) || Array.from({ length: 8 }, (_, k): Vec2 => [x + room * Math.cos(k * Math.PI / 4), z + room * Math.sin(k * Math.PI / 4)]).some(q => onCourt(...q) || pavement.inParking(...site(...q))); };
  /** Free of doors, stairs, seats, racks and walls. */
  const kept = (x: number, z: number, r: number) => {
    const before = (p: number, q: number, dx: number, dz: number, half: number, deep: number) => { const l = Math.hypot(dx, dz), s = ((x - p) * dx + (z - q) * dz) / l, o = Math.abs((x - p) * dz - (z - q) * dx) / l; return s > -0.5 - r && s < deep + r && o < half + r; };
    return DOORS.some(({ at: [p, q], out: [u, v], width }) => before(p, q, u, v, width / 2 + 0.6, 4)) || BENCHES.some(([p, q, u, v, w]) => before(p, q, u, v, w / 2 + 0.6, 7)) || RACKS.some(([p, q]) => Math.hypot(p - x, q - z) < 3 + r)
      || GROUNDED.some(f => before(f.x - f.dx * f.landing, f.z - f.dz * f.landing, f.dx, f.dz, Math.max(f.width, f.deck ?? 0) / 2 + 0.6, f.landing + (f.run ?? 0) + 1.5)) || WALLS.some(({ line }) => line.slice(1).some((q, i) => away(x, z, line[i], q) < r + 0.6));
  };
  const creek = (world.waterways ?? []).map(w => w.points.map(p => toSite(...p))).flatMap(c => c.slice(1).map((q, i): [Vec2, Vec2] => [c[i], q])).filter(([[x, z]]) => x > -750 && x < -200 && z > -330 && z < 60);
  /** Metres to the middle of the creek. */
  const water = (x: number, z: number) => creek.reduce((d, s) => Math.min(d, away(x, z, ...s)), 99);
  return { wall, paved, kept, water };
}

/** Trees that the campus survey leaves out: the ones on the lawns, and more for the wood, where the crowns touch each other. */
export function villageTrees(world: WorldData, pavement: PavementIndex): { surveyed: SurveyedTree[]; own: [x: number, z: number, h: number][] } {
  const { wall, paved, kept, water } = surroundings(world, pavement), stand = WEST_RES_SAT_TREES.map(([e, n]) => toSite(e, n)), surveyed: SurveyedTree[] = [], own: [number, number, number][] = [];
  const add = (x: number, z: number, kind: TreeKind, h: number) => { const [e, n] = site(x, z); stand.push([x, z]); surveyed.push({ e, n, kind, h, note: "satellite" }); };
  for (const [kind, list] of Object.entries(TREES)) for (const [x, z, h] of list) {
    // The nearest soil with room for the whole crown. Where there is none, the tree is smaller
    let spot: Vec2 | undefined, tall = h;
    for (const share of kind === "copper" ? [1] : [1, 0.85, 0.7, 0.55]) {
      if (spot) break; tall = h * share; const crown = (kind === "copper" ? tall * 0.38 : crownRadius(kind as TreeKind, tall)) + 0.7;
      for (let far = 0; far <= (kind === "copper" ? 6 : 3) && !spot; far += 0.5) for (let k = 0; k < 16 && !spot; k++) { const u = x + Math.cos(k * Math.PI / 8) * far, v = z + Math.sin(k * Math.PI / 8) * far; if (!paved(u, v, 1) && !kept(u, v, 0.4) && wall(u, v, crown) >= crown) spot = [u, v]; }
    }
    if (spot && kind === "copper") { own.push([...spot, h]); stand.push(spot); } else if (spot) add(...spot, kind as TreeKind, tall);
  }
  for (let gz = -225; gz < 45; gz += 6) for (let gx = -680; gx < -280; gx += 6) {
    const x = gx + chance(gx, gz, 1) * 4.5, z = gz + chance(gx, gz, 2) * 4.5, size = chance(gx, gz, 5), pick = chance(gx, gz, 4); if (!inWood(x, z) || inA19Meadow(x, z) || water(x, z) < 4.5 || chance(gx, gz, 3) > 0.8) continue;
    if (stand.some(([u, v]) => Math.hypot(u - x, v - z) < 7.2) || paved(x, z, 2.6) || kept(x, z, 1)) continue;
    add(x, z, pick < 0.08 ? "spruce" : "broad", 8.5 + size * 5);
  }
  return { surveyed, own };
}

export function buildA18Planting(b: EastBuckets, world: WorldData, pavement: PavementIndex, terrain: Terrain, trunks: Vec2[], own: [number, number, number][]): void {
  const { wall, paved, kept, water } = surroundings(world, pavement), ground = (x: number, z: number) => terrain.heightAt(...site(x, z)), stems = [...trunks, ...WEST_RES_SAT_TREES.map(([e, n]): Vec2 => [e, n])].map(p => toSite(...p)); VILLAGE_PLANTS.length = VILLAGE_GRASS.length = 0;
  const lobe = (e: number, n: number, y0: number, y1: number, r: number, col: ReturnType<typeof color>) => { const h = y1 - y0; addPrism(b.foliage, e, n, y0, y0 + h * 0.4, r * 0.5, r, 8, col, false); addPrism(b.foliage, e, n, y0 + h * 0.4, y0 + h * 0.75, r, r * 0.8, 8, col, false); addPrism(b.foliage, e, n, y0 + h * 0.75, y1, r * 0.8, r * 0.2, 8, col); };
  // Copper beeches
  for (const [x, z, h] of own) {
    const [e, n] = site(x, z), y = ground(x, z), pick = Math.floor(chance(x, z, 6) * 3); stems.push([x, z]); CROWNS.push([e, n, y + h * 0.27, y + h, h * 0.38]);
    addPrism(b.trim, e, n, y - 0.5, y + h * 0.45, h * 0.027, h * 0.017, 7, BARK, false); lobe(e, n, y + h * 0.3, y + h, h * 0.31, COPPER[pick]);
    for (let k = 0; k < 3; k++) { const a = k * 2.094 + pick, r = h * 0.17; lobe(e + Math.cos(a) * r, n + Math.sin(a) * r, y + h * (0.27 + k * 0.05), y + h * (0.72 + k * 0.05), h * 0.21, COPPER[(pick + (k ? 0 : 1)) % 3]); }
  }
  const grid = new Map<string, [number, number, number][]>(), key = (x: number, z: number) => `${Math.floor(x / 4)},${Math.floor(z / 4)}`;
  const fits = (x: number, z: number, r: number, wallRoom: number, tight = 0.72) => {
    for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (const [u, v, w] of grid.get(key(x + i * 4, z + j * 4)) ?? []) if (Math.hypot(u - x, v - z) < (w + r) * tight) return false;
    return !stems.some(([u, v]) => Math.hypot(u - x, v - z) < r + 0.5) && !paved(x, z, r + 0.45) && !kept(x, z, r) && wall(x, z, r + wallRoom) >= r + wallRoom;
  };
  const plant = (x: number, z: number, r: number, h: number, kind: "shrub" | "warm" | MeadowPlant) => {
    const [e, n] = site(x, z), y = ground(x, z) - 0.06, k = Math.floor(chance(x, z, 8) * 15), entry: [number, number, number] = [x, z, r]; grid.set(key(x, z), [...grid.get(key(x, z)) ?? [], entry]); VILLAGE_PLANTS.push([x, z, r, h]);
    if (kind === "shrub" || kind === "warm") addLeafyShrub(b, e, n, y, r, h, kind === "warm" ? WARM[k % 3] : LEAVES[k % 5]);
    else { VILLAGE_GRASS.push([x, z]); drawMeadowPlant(b, e, n, y, r, h, kind, x, z); }
  };

  // Ivy and shrubs against the houses, on the brick between the window bays
  for (const { name, ring, bays } of HOUSES) ring.forEach((p, i) => {
    const q = ring[(i + 1) % ring.length], l = Math.hypot(q[0] - p[0], q[1] - p[1]); if (l < 2.5) return;
    const u = (q[0] - p[0]) / l, v = (q[1] - p[1]) / l, side = inside(p[0] + u * l / 2 - v * 0.3, p[1] + v * l / 2 + u * 0.3, ring) ? -1 : 1;
    const windows = bays.map(([a, c]) => [a, c].map(w => [(w[0] - p[0]) * u + (w[1] - p[1]) * v, Math.abs((w[0] - p[0]) * v - (w[1] - p[1]) * u)])).filter(w => w.every(([, off]) => off < 0.3)).map(w => [Math.min(w[0][0], w[1][0]), Math.max(w[0][0], w[1][0])]);
    if (chance(p[0], p[1], 21) > (IVY[name] ?? BARE)) return;
    for (let s = 0.9; s < l - 0.7; s += 1.15) {
      const [a, c] = [p[0] + u * s, p[1] + v * s], r = 0.45 + chance(a, c, 22) * 0.35, out = r + 0.22, x = a - v * out * side, z = c + u * out * side;
      if (chance(a, c, 23) > 0.7 || windows.some(([from, to]) => s > from - r - 0.15 && s < to + r + 0.15) || !inPlot(x, z) || !fits(x, z, r, 0.12, 0.8)) continue;
      plant(x, z, r, r * (1.5 + chance(a, c, 24) * 1.1), chance(a, c, 25) < 0.1 ? "warm" : "shrub");
    }
  });

  // The beds
  for (const ring of BEDS) {
    const xs = ring.map(p => p[0]), zs = ring.map(p => p[1]);
    for (let gz = Math.min(...zs); gz < Math.max(...zs); gz += 0.8) for (let gx = Math.min(...xs); gx < Math.max(...xs); gx += 0.8) {
      const x = gx + chance(gx, gz, 11) * 0.6, z = gz + chance(gx, gz, 12) * 0.6, size = chance(gx, gz, 14), r = 0.42 + size * 0.42, kind = chance(gx, gz, 15); if (!inside(x, z, ring) || chance(gx, gz, 13) > 0.8 || !fits(x, z, r, 0.3, 0.85)) continue;
      plant(x, z, r, r * (1.25 + size * 0.4), kind < 0.12 ? "warm" : "shrub");
    }
  }

  // The meadow, on the same grid and as dense as on the other side of the border. A19 plants the part inside its own outlines
  const meadow = (x: number, z: number, gx: number, gz: number) => {
    const pick = chance(gx, gz, 13), size = chance(gx, gz, 14); if (pick > 0.93) return;
    if (waves(x, z, 23) > 0.68 && pick < 0.14 && fits(x, z, 0.95 + size * 0.7, 2.2)) plant(x, z, 0.95 + size * 0.7, 1.5 + size * 0.9, chance(gx, gz, 16) < 0.12 ? "warm" : "shrub");
    else if (waves(x, z) > 0.5 && pick < 0.75 && fits(x, z, 0.55, 1.4)) plant(x, z, 0.55, 1 + size * 0.45, "gold");
    else if (fits(x, z, 0.6, 1.4)) plant(x, z, 0.6, 0.85 + size * 0.5, waves(x, z, 17) > 0.64 ? "rust" : "grass");
  };
  // The wood: a band of flowers and grass along its edge and the creek, dense shrubs behind it, and fewer in the shade
  const rim = (x: number, z: number) => [WOOD, GROVE].flatMap(ring => ring.map((p, i) => away(x, z, p, ring[(i + 1) % ring.length]))).reduce((d, l) => Math.min(d, l), 99);
  const wood = (x: number, z: number, gx: number, gz: number) => {
    const edge = rim(x, z), wet = water(x, z) - 2.6, pick = chance(gx, gz, 13), size = chance(gx, gz, 14), open = Math.min(edge, wet);
    if (open < 2.2) { if (pick < 0.62) { if (waves(x, z) > 0.45 && fits(x, z, 0.55, 1.4)) plant(x, z, 0.55, 1 + size * 0.45, "gold"); else if (fits(x, z, 0.6, 1.4)) plant(x, z, 0.6, 0.85 + size * 0.5, waves(x, z, 17) > 0.64 ? "rust" : "grass"); } return; }
    const r = 0.9 + size * 0.8; if (pick < (open < 9 ? 0.3 : 0.055) && fits(x, z, r, 2.2, 0.85)) plant(x, z, r, r * (1.35 + chance(gx, gz, 15) * 0.4), chance(gx, gz, 16) < 0.12 ? "warm" : "shrub");
  };
  for (let gz = MEADOW_FROM[1]; gz < 45; gz += MEADOW_STEP) for (let gx = MEADOW_FROM[0]; gx < -280; gx += MEADOW_STEP) {
    const x = gx + chance(gx, gz, 11) * 1.1, z = gz + chance(gx, gz, 12) * 1.1; if (gz < -240) continue;
    const grass = inMeadow(x, z); if (!grass && !inWood(x, z) || inA19Meadow(x, z) || water(x, z) < 2.6) continue;
    (grass ? meadow : wood)(x, z, gx, gz);
  }
}
