import C from "clipper-lib";
import type { Building, BuildingPart, Vec2, WorldData } from "@wc/shared";
import { site } from "./a05Site";
import { boxRing, BURIED, type Box, type Plan, type Volume } from "./a14Plans";
import type { Terrain } from "./terrain";

// The houses of Village 1 with their stair towers and glazed galleries, the
// dining and common block in the middle, and Federation Hall (A18), in plot
// metres [x, z] along the campus grid.

const box = (b: Box, to: number, from = BURIED): Volume => ({ ring: boxRing(b), from, to });
const solid = (ring: Vec2[], to: number, from = BURIED): Volume => ({ ring, from, to });

/** Ground level that the heights of the village are measured from, above sea level. */
export const VILLAGE = 7.2;

// ---- Houses ----
// All of them share one plan, mirrored and turned by quarters.
const HOUSE: Vec2[] = [
  [-7.91, -9.21], [-4.71, -9.21], [-4.71, -14.77], [0.2, -14.77], [0.2, -7.68], [11.09, -7.68], [11.09, -1.76], [9.88, -1.76], [9.88, 0.29], [8.22, 0.29],
  [8.22, 11.35], [3.88, 11.35], [3.88, 9.83], [-10.74, 9.83], [-10.74, 5.46], [-7.91, 5.46],
];
/** The ten window bays: both ends on the wall of the plan. */
const BAYS: [Vec2, Vec2][] = [
  [[-1.56, -14.77], [-0.17, -14.77]], [[-4.71, -13.01], [-4.71, -14.4]], [[0.2, -7.68], [2.03, -7.68]], [[6.62, -7.68], [8.42, -7.68]], [[-7.91, -5.03], [-7.91, -6.9]],
  [[-7.91, 1.38], [-7.91, -0.48]], [[8.22, 0.29], [8.22, 2.16]], [[8.22, 6.7], [8.22, 8.59]], [[-6.38, 9.83], [-8.25, 9.83]], [[-0.03, 9.83], [-1.88, 9.83]],
];
const HATCHES: Vec2[] = [[-2.23, -10.43], [3.23, -2.03], [-1.46, 3.92]];

type Row = [id: string, x: number, z: number, roof: number, turn: number, hand: 1 | -1, rise: number, storeys: 3 | 4];
/** Building, pin of the plan, roof above the village level, quarter turns, hand, how far the block stands above the others on the hill, and storeys above the ground on the low side. */
const ROWS: Record<string, Row> = {
  E1: ["w182922415", -349.348, -271.617, 7.68, 2, -1, 0, 3], E2: ["w141718251", -322.583, -263.886, 7.68, 2, -1, 0, 3], E3: ["w182922400", -293.954, -248.693, 7.13, 3, -1, 0, 4],
  E4: ["w182922407", -301.719, -220.896, 5.92, 3, -1, 0, 4], E5: ["w141718267", -333.442, -230.668, 7.07, 0, -1, 0, 4], E6: ["w182922404", -361.688, -238.418, 7.68, 0, -1, 0, 3],
  N1: ["w182922421", -380.893, -330.297, 8.17, 1, 1, 1.4, 3], N2: ["w182922418", -389.02, -357.312, 9.38, 0, 1, 1.8, 4], N3: ["w182922417", -358.019, -360.841, 10.64, 2, -1, 2.15, 3],
  N4: ["w182922411", -331.301, -353.1, 9.98, 2, -1, 2.15, 4], N5: ["w141712440", -322.616, -318.671, 10.1, 2, 1, 0.25, 3], N6: ["w182922401", -349.326, -310.966, 10.1, 2, 1, 0.25, 3],
  S1: ["w293225023", -423.457, -230.793, 7.73, 1, -1, 0, 3], S2: ["w293225024", -429.585, -202.386, 7.07, 0, -1, 0, 4], S3: ["w293225025", -460.146, -198.84, 5.92, 2, 1, 0, 4],
  S4: ["w293225026", -488.271, -198.856, 4.65, 0, -1, 0, 4], S5: ["w293225027", -492.016, -239.415, 6.47, 0, 1, 0, 4], S6: ["w293225028", -464.115, -247.103, 7.73, 0, 1, 0, 3],
  S7: ["w350394202", -542.372, -240.552, 7.43, 3, 1, -3.3, 4], S8: ["w141711588", -550.135, -268.416, 8.64, 3, 1, -3.1, 4],
  W1: ["w293219222", -458.739, -297.216, 8.94, 2, -1, 0, 3], W2: ["w141712434", -486.884, -302.841, 7.73, 0, -1, 0, 3], W3: ["w293219225", -502.646, -346.772, 9.31, 0, 1, 1.5, 4],
  W4: ["w293219226", -474.812, -354.481, 9.31, 0, 1, 1.5, 4], W5: ["w293219227", -445.235, -357.091, 10.52, 1, 1, 1.1, 4], W6: ["w293219228", -437.445, -329.203, 9.31, 1, 1, 0.5, 3],
};
/** Glazed ways between a house and a stair tower, down to the ground. */
const LOBBIES: Record<string, Box> = {
  N1: [-394.08, -327.98, -390.723, -326.07], N2: [-377.93, -360.997, -376.34, -359.087], N3: [-372.98, -364.526, -369.109, -362.616], N4: [-323.391, -350.075, -318.97, -348.165], N5: [-314.706, -324.36, -310.21, -322.45], N6: [-362.03, -309.191, -360.416, -307.281],
  W1: [-450.829, -294.191, -446.24, -292.281], W2: [-484.909, -316.1, -482.999, -312.671], W3: [-500.671, -336.942, -498.761, -333.52], W4: [-463.722, -358.166, -462.1, -356.256], W5: [-458.61, -355.116, -455.065, -353.206], W6: [-435.67, -318.113, -433.76, -316.31],
  E2: [-327.07, -254.056, -325.16, -250.74], E3: [-292.179, -261.33, -290.269, -259.783], E4: [-315.41, -225.13, -311.549, -223.22], E5: [-322.352, -228.893, -318.89, -226.983], E6: [-376.23, -244.15, -369.598, -242.24],
  S1: [-419.68, -243.27, -417.77, -238.703], S2: [-444.13, -207.321, -437.495, -205.411], S3: [-452.236, -204.23, -447.61, -202.32], S4: [-486.296, -212.39, -484.386, -208.686], S5: [-490.041, -229.585, -488.131, -226.12], S6: [-453.025, -250.788, -451.35, -248.878],
  S7: [-539.347, -232.642, -537.437, -228.14], S8: [-553.82, -281.26, -551.91, -279.506],
};
/** Brick stair towers. Three of them serve two houses. */
const TOWERS: Record<string, Box> = {
  N1: [-400.19, -328.04, -394.08, -324.58], N3: [-376.34, -364.68, -372.98, -358.55], N4: [-318.97, -350.28, -312.82, -346.85], N5: [-310.21, -325.78, -304.12, -322.39], N6: [-365.52, -309.58, -362.03, -303.39],
  W1: [-446.24, -297.35, -442.75, -291.14], W2: [-485.91, -322.28, -482.37, -316.1], W3: [-501.53, -333.52, -498.04, -327.29], W5: [-462.1, -358.6, -458.61, -352.34], W6: [-435.89, -316.31, -429.61, -312.83],
  E2: [-328.53, -250.74, -325.1, -244.48], E3: [-292.64, -267.77, -289.2, -261.33], E5: [-318.89, -229.4, -315.41, -223.16], E6: [-382.41, -245.58, -376.23, -242.18],
  S1: [-419.74, -249.45, -416.24, -243.27], S2: [-447.61, -208.5, -444.13, -202.26], S4: [-489.64, -215.79, -483.52, -212.39], S5: [-490.85, -226.12, -487.37, -219.96], S6: [-451.35, -254.97, -447.89, -248.74], S7: [-539.6, -228.14, -536.22, -221.99], S8: [-555.23, -287.53, -551.68, -281.26],
};

export interface House {
  name: string; id: string;
  /** Flat roof, and the floor behind the doors, above sea level. */
  roof: number; floor: number; storeys: number;
  ring: Vec2[]; bays: [Vec2, Vec2][]; hatches: Vec2[];
  lobby?: Box; tower?: Box;
}
export const HOUSES: House[] = Object.entries(ROWS).map(([name, [id, x, z, roof, turn, hand, rise, storeys]]) => {
  const c = [1, 0, -1, 0][turn], s = [0, 1, 0, -1][turn], at = ([u, v]: Vec2): Vec2 => [x + u * c - v * s * hand, z + u * s + v * c * hand];
  return { name, id, roof: VILLAGE + roof + rise, floor: VILLAGE + roof + rise - 8.17, storeys, ring: HOUSE.map(at), bays: BAYS.map(([p, q]) => [at(p), at(q)]), hatches: HATCHES.map(at), lobby: LOBBIES[name], tower: TOWERS[name] };
});
export const house = (name: string): House => HOUSES.find(h => h.name === name)!;
/** How far a tower, its cap, and the glazing of the galleries stand above or below the roof of the house. */
export const TOWER_TOP = 2.33, LOBBY_TOP = -0.1, UNDER = -5.6;

/** Glazed galleries between two houses. They hang over the ground and climb between the two roof levels. */
export interface Gallery { id: string; from: string; to: string; along: "x" | "z"; /** Middle line across. */ line: number; /** Both ends, and the climbing part between them. */ ends: [number, number, number, number] }
export const GALLERY_HALF = 0.955;
export const GALLERIES: Gallery[] = [
  { id: "a18-s1-s2", from: "S1", to: "S2", along: "z", line: -426.187, ends: [-219.703, -216.45, -215.37, -212.216] }, { id: "a18-s3-s4", from: "S3", to: "S4", along: "x", line: -196.11, ends: [-471.236, -473.21, -475.29, -477.181] },
  { id: "a18-s5-s6", from: "S6", to: "S5", along: "x", line: -242.145, ends: [-472.025, -475.38, -477.45, -480.926] }, { id: "w350394203", from: "S7", to: "S8", along: "z", line: -545.102, ends: [-251.642, -254.6, -257.6, -260.506] },
  { id: "w182922402", from: "N2", to: "N1", along: "z", line: -386.09, ends: [-347.482, -344.3, -341.2, -338.207] }, { id: "w182922409", from: "N4", to: "N3", along: "x", line: -355.83, ends: [-342.391, -345.2, -347.2, -350.109] },
  { id: "w182922403", from: "N5", to: "N6", along: "x", line: -315.941, ends: [-333.706, -336, -339, -341.416] }, { id: "a18-w1-w2", from: "W1", to: "W2", along: "x", line: -299.946, ends: [-469.829, -471.86, -473.85, -475.794] },
  { id: "a18-w3-w4", from: "W4", to: "W3", along: "x", line: -349.502, ends: [-482.722, -485, -489, -491.556] }, { id: "a18-w5-w6", from: "W5", to: "W6", along: "z", line: -442.505, ends: [-346.001, -343.2, -340, -337.113] },
  { id: "w182922420", from: "E2", to: "E1", along: "x", line: -266.616, ends: [-333.673, -336, -339, -341.438] }, { id: "w182922416", from: "E4", to: "E3", along: "z", line: -298.989, ends: [-231.986, -235.45, -237.44, -240.783] },
  { id: "w182922419", from: "E5", to: "E6", along: "x", line: -235.688, ends: [-341.352, -344.8, -346.8, -350.598] },
];
const stretch = (g: Gallery, a: number, b: number): Vec2[] => {
  const [p, q] = a < b ? [a, b] : [b, a], w = GALLERY_HALF;
  return boxRing(g.along === "x" ? [p, g.line - w, q, g.line + w] : [g.line - w, p, g.line + w, q]);
};

// ---- Dining and common block ----
/** Heights here are measured from the level of the village. */
export const CENTRAL = {
  floor: 0.774, deck: 5.53,
  body: [[-418.52, -279.14], [-418.52, -306.36], [-368.28, -306.36], [-368.28, -292.04], [-365.45, -292.04], [-365.45, -279.14], [-379.1, -279.14], [-379.1, -247.28], [-394.37, -247.28], [-394.37, -261.72], [-402.39, -261.72], [-402.39, -252.15], [-444.22, -252.15], [-444.22, -266.67], [-446.6, -266.67], [-446.6, -279.14]] as Vec2[],
  /** Upper storey in the north, with its arm to the south, and the taller hall. */
  north: [[-410.03, -306.36], [-375.15, -306.36], [-375.15, -291.89], [-382.2, -291.89], [-382.2, -276.47], [-398.14, -276.47], [-398.14, -291.89], [-410.03, -291.89]] as Vec2[], northTop: 9.5,
  hall: [-394.37, -279.61, -379.1, -247.28] as Box, hallTop: 10.48,
  low: [-420.13, -266.34, -409.92, -252.15] as Box, lowTop: 6.34,
  /** The chimney: two slabs of different height with a core between them. */
  stack: [[-400.37, -269.36, -399.97, -266.33, 27.59], [-399.97, -268.63, -398.44, -267.19, 25.29], [-398.44, -269.36, -398.11, -266.33, 24.79]] as [number, number, number, number, number][],
  plants: [[-399.16, -301.61, -391.53, -294.05, 11.66], [-388.76, -301.61, -384.93, -294.39, 11.55], [-390.21, -288.52, -382.81, -280.72, 10.6]] as [number, number, number, number, number][],
  /** Glazed stairheads on a pale base that lead down to the tunnels, with their tops. */
  heads: [[-445.83, -291.14, -443.29, -279.14, 3.55], [-447.89, -254.5, -444.22, -252.36, 3.55], [-419.11, -252.15, -416.87, -249.45, 3.55], [-368.28, -306, -365.52, -303.78, 4.4], [-382.01, -247.28, -379.77, -245.58, 3.55], [-365.45, -282.09, -361.65, -279.98, 3.55], [-363.65, -279.98, -361.65, -272.93, 3.55]] as [number, number, number, number, number][],
};
/** Beds on the terrace: outline, and height of the planting. */
export const TERRACE_BEDS: [number, number, number, number, number][] = [
  [-439.08, -276.02, -433.15, -271.22, 3.2], [-377.95, -286.76, -372.02, -281.96, 3], [-411.57, -273.73, -409.08, -271.1, 0.9], [-408.18, -273.73, -405.69, -271.1, 0.9], [-404.79, -273.73, -402.3, -271.1, 0.9],
  [-416.79, -305.17, -414.78, -302.78, 2.2], [-416.79, -300.77, -414.78, -298.38, 0.9], [-416.79, -296.37, -414.78, -293.98, 0.9], [-413.32, -305.17, -411.31, -302.78, 0.9], [-413.32, -300.77, -411.31, -298.38, 2.2], [-413.32, -296.37, -411.31, -293.98, 0.9],
];

// ---- Federation Hall ----
// It stands turned to the grid. Its own axes run along the front (u) and back from it (v).
export const FED_ID = "w43250640", FED_DATUM = 12.3;
/** Terrace before the entrance, above sea level. */
export const FED_LANDING = 12.05;
const TURN: Vec2 = [Math.cos(-0.993), Math.sin(-0.993)];
export const fed = (u: number, v: number): Vec2 => [-209.211 + TURN[0] * u + TURN[1] * v, -396.076 - TURN[1] * u + TURN[0] * v];
/** Outlines by their own axes, with tops above the floor. */
export const FED = {
  entrance: [[21.03, -5.17], [28.26, -5.17], [28.26, 2.5], [21.03, 2.5]] as Vec2[], entranceTop: 8.1,
  hall: [[-0.27, -0.13], [23.02, -0.13], [23.02, 23.41], [-0.27, 23.41]] as Vec2[], hallTop: 8,
  roof: [[1.1, 1.13], [21.74, 1.13], [21.74, 22.13], [1.1, 22.13]] as Vec2[], roofTop: 9.72,
  foyer: [[22.8, 2.29], [26.37, 2.36], [26.37, 11.82], ...Array.from({ length: 25 }, (_, i): Vec2 => { const a = (-74.46 + i * 7.25) * Math.PI / 180; return [23.067 + 8.166 * Math.cos(a), 23.047 + 8.166 * Math.sin(a)]; }), [21.71, 31.1], [21.38, 33.28], [18.77, 30.91], [18.88, 23.04]] as Vec2[], foyerTop: 4.7,
  offices: [[-7.73, 33.85], [-3.87, 13.08], [0, 13.08], [0, 23.2], [21.32, 23.22], [21.64, 31.07], [21.13, 39.76], [19.95, 39.82], [19.32, 42.59], [9.64, 41.12], [-7.7, 37.71]] as Vec2[], officesTop: 4.66,
  west: [[-28.33, 33.24], [-20.75, -6.94], [-11.54, -5.04], [-12.02, -2.84], [-0.15, 0.02], [-0.15, 13.05], [-3.88, 13.04], [-7.71, 33.9], [-7.72, 37.74]] as Vec2[], westTop: 4.55,
  dock: [[-19.84, -5.96], [-19.11, -9.65], [-11.73, -8.2], [-12.46, -4.5]] as Vec2[], dockTop: 4,
  upper: [[-20.6, -6.85], [-12.2, -5.2], [-19.8, 34.2], [-28.2, 33]] as Vec2[], upperTop: 8.45,
  /** Machines on the low roofs: middle, half sizes and top. */
  units: [[-12.75, 20.5, 1.35, 1.1, 6.2], [-10.8, 12.6, 1.4, 1.1, 6.2], [-9.6, 4.7, 1.4, 1.1, 6.2], [-8, 17.8, 1.4, 1.1, 6.2], [-4.65, 8.2, 1.35, 1.1, 6.2], [15.8, 38.5, 1.7, 1.2, 5.45]] as [number, number, number, number, number][],
};

// ---- University Club ----
/** Low brick rooms round a hall with a hipped copper roof, beside Ring Road. */
export const CLUB_ID = "w43250617", CLUB_DATUM = 8.25;
export const CLUB = {
  body: [[-194.58, -242.3], [-194.85, -252.75], [-200.35, -252.7], [-200.5, -259.65], [-194.94, -259.8], [-192.1, -263.1], [-192.24, -268.95], [-185.4, -269.1], [-185.35, -266.65], [-167.75, -267.08], [-167.8, -269.45], [-164.5, -269.52], [-164.45, -267.17], [-159.3, -267.3], [-158.9, -252.15], [-168.3, -242.85]] as Vec2[], low: 3.2,
  north: [[-192.1, -263.1], [-192.24, -268.95], [-185.4, -269.1], [-185.26, -262.96]] as Vec2[], northTop: 4.2,
  /** Room in the west whose walls rise to the corner beside the entrance: corner, end of the slope to the south, and to the east. */
  rise: [[-200.5, -259.65], [-200.44, -256.9], [-194.94, -259.8], [-194.9, -256.9]] as Vec2[], riseTop: 4.5,
  eaves: [-193.6, -262.4, -167.6, -243.6] as Box, lantern: [-187, -254.4, -178.6, -248.6] as Box, lanternFoot: 5.1, lanternTop: 6.5,
  chimney: [-178.3, -245.2, -177.7, -244.6] as Box, chimneyTop: 7.1,
  /** Flat roof before the entrance. */
  porch: [[-192.17, -266], [-198.4, -259.7], [-194.94, -259.8], [-192.1, -263.1]] as Vec2[], porchTop: 3.15,
};

const scale = 1000;
/** Outline round volumes that touch. */
function outline(rings: Vec2[][]): Vec2[] {
  const c = new C.Clipper(), out: C.Paths = [], paths = rings.map(r => { const p = r.map(([x, z]) => ({ X: Math.round(x * scale), Y: Math.round(z * scale) })); return C.Clipper.Orientation(p) ? p : p.reverse(); });
  c.AddPaths(paths, C.PolyType.ptSubject, true);
  c.Execute(C.ClipType.ctUnion, out, C.PolyFillType.pftNonZero, C.PolyFillType.pftNonZero);
  const largest = out.reduce((a, b) => Math.abs(C.Clipper.Area(b)) > Math.abs(C.Clipper.Area(a)) ? b : a);
  return largest.map(({ X, Y }): Vec2 => [X / scale, Y / scale]);
}

export const CENTRAL_ID = "w141712445";
export const A18_PLANS: Record<string, Plan> = {
  ...Object.fromEntries(HOUSES.map((h): [string, Plan] => {
    const top = h.roof - VILLAGE, volumes = [solid(h.ring, top + 0.1)];
    if (h.lobby) volumes.push(box(h.lobby, top + LOBBY_TOP));
    if (h.tower) volumes.push(box(h.tower, top + TOWER_TOP));
    return [h.id, { datum: VILLAGE, volumes, ring: outline(volumes.map(v => v.ring)) }];
  })),
  ...Object.fromEntries(GALLERIES.map((g): [string, Plan] => {
    const a = house(g.from).roof - VILLAGE, b = house(g.to).roof - VILLAGE, [p, q, r, s] = g.ends;
    // The climbing part is solid in four steps, since it slopes
    const volumes = Math.abs(a - b) < 0.05 ? [solid(stretch(g, p, s), a + LOBBY_TOP, a + UNDER)] : [solid(stretch(g, p, q), a + LOBBY_TOP, a + UNDER), ...[0, 1, 2, 3].map(i => { const at = (k: number) => q + (r - q) * k / 4, y = Math.min(a + (b - a) * i / 4, a + (b - a) * (i + 1) / 4); return solid(stretch(g, at(i), at(i + 1)), y + LOBBY_TOP, y + UNDER); }), solid(stretch(g, r, s), b + LOBBY_TOP, b + UNDER)];
    return [g.id, { datum: VILLAGE, volumes, ring: stretch(g, p, s) }];
  })),
  [CENTRAL_ID]: { datum: VILLAGE, ring: CENTRAL.body, volumes: [
    solid(CENTRAL.body, CENTRAL.deck - 0.03), solid(CENTRAL.north, CENTRAL.northTop), box(CENTRAL.hall, CENTRAL.hallTop), box(CENTRAL.low, CENTRAL.lowTop), ...CENTRAL.stack.map(([a, b, c, d, y]) => box([a, b, c, d], y)),
    ...CENTRAL.plants.map(([a, b, c, d, y]) => box([a, b, c, d], y, CENTRAL.northTop)), ...CENTRAL.heads.map(([a, b, c, d, y]) => box([a, b, c, d], y)),
  ] },
  [FED_ID]: (() => {
    const at = (ring: Vec2[], to: number, from?: number) => solid(ring.map(p => fed(...p)), to, from);
    const volumes = [at(FED.entrance, FED.entranceTop), at(FED.hall, FED.hallTop), at(FED.roof, FED.roofTop, FED.hallTop), at(FED.foyer, FED.foyerTop), at(FED.offices, FED.officesTop), at(FED.west, FED.westTop), at(FED.dock, FED.dockTop), at(FED.upper, FED.upperTop, FED.westTop)];
    return { datum: FED_DATUM, volumes, ring: outline(volumes.filter(v => v.from === BURIED).map(v => v.ring)) };
  })(),
};
A18_PLANS[CLUB_ID] = { datum: CLUB_DATUM, ring: CLUB.body, volumes: [
  solid(CLUB.body, CLUB.low), solid(CLUB.north, CLUB.northTop), solid([CLUB.rise[0], CLUB.rise[1], CLUB.rise[3], CLUB.rise[2]], 3.7), box(CLUB.eaves, 4.1, CLUB.low), box(CLUB.lantern, CLUB.lanternTop, 4.1), box(CLUB.chimney, CLUB.chimneyTop, 3.6), solid(CLUB.porch, CLUB.porchTop, 2.7),
] };
export const A18_BUILDINGS = new Set(Object.keys(A18_PLANS));
/** Mapped outlines that only repeat parts of the blocks above, and the shelter that is drawn with the street. */
export const A18_PARTS = new Set(["w141712436", "w141712447", "w141712451", "w182922405", "w182922406", "w182922408", "w294030019", "w294030020", "w294030021", "w294269724", "w294269725"]);
/** Everything solid at the ground. */
export const A18_WALLS: Vec2[][] = Object.values(A18_PLANS).flatMap(({ volumes }) => volumes.filter(v => v.from === BURIED).map(v => v.ring));

const mapped = (ring: Vec2[]): Vec2[] => {
  const out = ring.map(p => site(...p)), area = out.reduce((sum, [a, b], i) => { const [c, d] = out[(i + 1) % out.length]; return sum + a * d - c * b; }, 0);
  return area < 0 ? out.reverse() : out;
};
export function a18Buildings(world: WorldData): Building[] {
  const known = new Map(world.buildings.map(b => [b.id, b]));
  return [...world.buildings.filter(b => !A18_BUILDINGS.has(b.id) && !A18_PARTS.has(b.id)), ...Object.entries(A18_PLANS).map(([id, { ring, volumes, datum, name }]): Building => {
    const old = known.get(id), parts: BuildingPart[] = volumes.map(v => ({ footprint: mapped(v.ring), height: v.to + datum, minHeight: v.from > BURIED ? Math.max(0, v.from + datum) : 0 })), low = Math.min(...volumes.map(v => v.from));
    return { kind: "residence", ...old, id, name: old?.name ?? name ?? null, footprint: mapped(ring), holes: undefined, parts, height: Math.max(...volumes.map(v => v.to)) + datum, minHeight: low > BURIED ? low + datum : undefined } as Building;
  })];
}
/** Heights of the solid parts, measured again from the finished ground. */
export function levelA18(buildings: Building[], terrain: Terrain): void {
  if (terrain.isFlat) return;
  for (const b of buildings) {
    const plan = A18_PLANS[b.id]; if (!plan || !b.parts) continue;
    const base = terrain.buildingStats(b).datumY;
    plan.volumes.forEach((v, i) => { const part = b.parts![i]; part.height = v.to + plan.datum - base; part.minHeight = v.from > BURIED ? Math.max(0.2, v.from + plan.datum - base) : 0; });
    b.height = Math.max(...plan.volumes.map(v => v.to)) + plan.datum - base;
  }
}
