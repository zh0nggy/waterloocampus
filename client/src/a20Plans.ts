import type { Building, Vec2, WorldData } from "@wc/shared";
import { toSite } from "./a05Site";
import { BURIED, levelA14, planned, solid, type Plan, type Volume } from "./a14Plans";
import type { Terrain } from "./terrain";

// The three offices at the west end of Wes Graham Way (A20). The map extract stops south of them, so their outlines are added
// here from the mapped ones. Points are in local metres, and heights above the ground floor of each building.

const L = (...points: Vec2[]): Vec2[] => points.map(p => toSite(...p));
export const WEST = "a20-offices-west", ANNEX = "a20-offices-annex", EAST = "a20-offices-east";
/** Ground floor above the zero of the terrain. */
export const FLOOR = { [WEST]: 10.88, [ANNEX]: 10.95, [EAST]: 11.25 } as Record<string, number>;
/** Top of the wall of the offices and the annex, of the stair towers, and of the plant rooms on the roofs. */
export const TOP = 12.6, ANNEX_TOP = 8.3, TOWER_TOP = 14.2, PLANT_TOP = 15.8;
/** Underside and top of the glass boxes that stand out over the ground floor, and how far they do. */
export const BOX = { from: 4, to: 12.1, out: 1.3 };

const WEST_RING = L([-1008.2, 896.4], [-996.1, 872.3], [-993.7, 873.5], [-990.8, 867.8], [-992.8, 866.7], [-987.4, 855.9], [-1003.8, 847.8], [-1003, 846.3], [-1007.6, 844.1], [-1008.1, 845.1], [-1024.6, 836.9], [-1034.3, 856], [-1032.4, 856.9], [-1043.4, 878.9]);
const EAST_RING = L([-950, 945], [-937.7, 920.6], [-935.7, 921.5], [-932.8, 915.7], [-935.3, 914.4], [-930, 903.9], [-946.5, 895.7], [-945.8, 894.4], [-949.8, 892.4], [-950.4, 893.6], [-966.3, 885.7], [-986.9, 926.9]);
const ANNEX_RING = L([-1042.8, 922.6], [-1026.9, 889.8], [-1025, 890.8], [-1024.1, 888.4], [-1039.5, 880.7], [-1044.9, 893.4], [-1053, 917.8]);
/** Stair towers behind the glass on the south sides. */
export const TOWERS: Record<string, Vec2[]> = { [WEST]: L([-1003, 846.3], [-1007.6, 844.1], [-1010.1, 849.2], [-1005.5, 851.4]), [EAST]: L([-945.8, 894.4], [-949.8, 892.4], [-952.4, 897.6], [-948.4, 899.6]) };
export const PLANT: Record<string, Vec2[]> = { [WEST]: L([-1030.7, 878.6], [-1013.6, 886.7], [-1000.2, 859.4], [-1019, 850.4]), [EAST]: L([-954, 932], [-941.5, 906.4], [-959.5, 897.4], [-975.5, 922]) };
/** The long white roof that stands up from the roof of the annex. */
export const RAISED = L([-1051.2, 917.7], [-1044.2, 920.5], [-1029.3, 890.1], [-1035.8, 887.4]), RAISED_TOP = 9.9;
/** The glass box round the south-west corner of the west offices: along the south side, round the corner, and back along the west side. */
const along = (a: Vec2, b: Vec2, by: number): Vec2 => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]); return [a[0] + (b[0] - a[0]) * by / l, a[1] + (b[1] - a[1]) * by / l]; };
export const GLASS_BOX: Vec2[] = (() => {
  const c = WEST_RING[10], s = along(c, WEST_RING[9], 18.1), w = along(c, WEST_RING[11], 21.2), u = along(c, WEST_RING[9], -BOX.out), v = along(c, WEST_RING[11], -BOX.out), out = (p: Vec2, q: Vec2): Vec2 => [p[0] + q[0] - c[0], p[1] + q[1] - c[1]];
  return [out(s, v), out(u, v), out(w, u), w, c, s];
})();

const office = (id: string, ring: Vec2[], top: number, more: Volume[] = []): Plan => ({ datum: FLOOR[id], ring, volumes: [solid(ring, top), ...more], name: "Wes Graham Way Offices" });
export const A20_PLANS: Record<string, Plan> = {
  [WEST]: office(WEST, WEST_RING, TOP, [solid(TOWERS[WEST], TOWER_TOP, TOP), solid(PLANT[WEST], PLANT_TOP, TOP), { ring: GLASS_BOX, from: BOX.from, to: BOX.to }]),
  [EAST]: office(EAST, EAST_RING, TOP, [solid(TOWERS[EAST], TOWER_TOP, TOP), solid(PLANT[EAST], PLANT_TOP, TOP)]),
  [ANNEX]: office(ANNEX, ANNEX_RING, ANNEX_TOP, [solid(RAISED, RAISED_TOP, ANNEX_TOP)]),
};
export const A20_BUILDINGS = new Set(Object.keys(A20_PLANS));
/** Everything solid at the ground. */
export const A20_WALLS: Vec2[][] = Object.values(A20_PLANS).flatMap(({ volumes }) => volumes.filter(v => v.from <= BURIED).map(v => v.ring));
export const a20Buildings = (world: WorldData): Building[] => planned(world, A20_PLANS, new Set());
export const levelA20 = (buildings: Building[], terrain: Terrain): void => levelA14(buildings, terrain, A20_PLANS);
