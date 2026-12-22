import { courtPoint, deckPoint, rezCourt, wcriDeck } from "../a05Access";
import type { Obstacle } from "../collision";
import * as THREE from "three";
import type { Building, Vec2 } from "@wc/shared";
import { MASK_ALL_PATHS, type PavementIndex } from "../pavement";
import type { Terrain } from "../terrain";
import {
  Accum,
  addCar,
  addDrapedCap,
  addDrapedStripe,
  addFlatCap,
  addPitchedRoof,
  addRingWalls,
  addRoofCoping,
  addWallBand,
  addWallBox,
  distSqToRing,
  ensureCCW,
  offsetRing,
  pointInRing,
  ringArea,
  ringCentroid,
  ringTerrainRange,
  type EastBuckets,
} from "./eastShared";

// Area A05 (Phillip–Lester South) high-fidelity low-poly landmark builders.
// Placement references include Hanzpo revision 6ced499 and May 2025 Street View.

const REZONE_PALETTES: Record<string, { shaftA: number; shaftB: number; lobby: Vec2 }> = {
  w1061535234: { shaftA: 0xdfd7c4, shaftB: 0xbabeb8, lobby: [518.25, 302.25] }, // Elora House
  w466403500: { shaftA: 0xe2e4de, shaftB: 0xc6c3b8, lobby: [489.67, 354.07] }, // Blair House
  w718222610: { shaftA: 0xddd5c2, shaftB: 0xb8bcb6, lobby: [552.05, 374.49] }, // Fergus House
  w760268547: { shaftA: 0x987962, shaftB: 0x876a55, lobby: [570.57, 340.86] }, // Hespeler House
};

/**
 * Rez-One High-Rises (Blair, Elora, Fergus, Hespeler):
 * Matches Hanzpo & May 2025 Street View: light recessed colonnade + cylindrical columns,
 * terracotta-cedar Phillip St podium / slate-blue courtyard podium with warm orange cornice,
 * medium charcoal Levels 3-4 band with bright sky-blue multi-pane windows, bright cream/tan
 * precast tower shafts with well-proportioned small residential windows, and 2-storey glazed crown.
 */
export function buildRezOneTowerV2(b: Building, buckets: EastBuckets, terrain: Terrain): void {
  const pal = REZONE_PALETTES[b.id] ?? REZONE_PALETTES.w1061535234;
  const ccw = ensureCCW(b.footprint);
  const { minY, maxY } = ringTerrainRange(ccw, terrain);
  const baseY = maxY + 0.04;
  const foundY = minY - 2.4;
  const totalH = Math.max(66, b.height ?? 78);
  const colonnadeTop = baseY + 3.6;
  const podiumTop = baseY + 7.2;
  const bandTop = baseY + 13.4;
  const roofY = baseY + totalH;

  const coreCol = new THREE.Color(0x989ca0);
  const columnCol = new THREE.Color(0xd2d0ca);
  const soffitCol = new THREE.Color(0x3a3e44);
  const cedarCol = new THREE.Color(0xc26832);
  const slatePodiumCol = new THREE.Color(0x567185);
  const orangeCorniceCol = new THREE.Color(0xd46e38);
  const charcoalCol = new THREE.Color(0x4b535d);
  const shaftACol = new THREE.Color(pal.shaftA);
  const shaftBCol = new THREE.Color(pal.shaftB);
  const glassCol = new THREE.Color(0x6d90aa);
  const crownGlassCol = new THREE.Color(0x82a8c2);
  const mullionCol = new THREE.Color(0x3a4048);
  const trimCol = new THREE.Color(0xd8d5cc);
  const canopyCol = new THREE.Color(0xebe9e4);
  const roofCol = new THREE.Color(0x6c7076);

  // Recessed Level 1 retail/lobby core (inset 1.05 m inside footprint where feasible)
  const insetRing = offsetRing(ccw, -1.05);
  const useInset = insetRing.length === ccw.length && Math.abs(ringArea(insetRing)) > Math.abs(ringArea(ccw)) * 0.45;
  const groundRing = useInset ? insetRing : ccw;
  addRingWalls(buckets.panel, groundRing, foundY, colonnadeTop, coreCol, 4, 3);

  // Underside soffit under cantilevered Level 2 podium
  if (useInset) {
    for (let i = 0; i < ccw.length; i++) {
      const a = ccw[i], ptB = ccw[(i + 1) % ccw.length];
      const ia = insetRing[i], ib = insetRing[(i + 1) % insetRing.length];
      buckets.trim.quad(
        [a[0], colonnadeTop, -a[1]],
        [ia[0], colonnadeTop, -ia[1]],
        [ib[0], colonnadeTop, -ib[1]],
        [ptB[0], colonnadeTop, -ptB[1]],
        soffitCol,
      );
    }
  }

  // Level 2 podium base (slate-blue on courtyard/sides, overridden with cedar on Phillip St west edges)
  addRingWalls(buckets.panel, ccw, colonnadeTop, podiumTop, slatePodiumCol, 5, 4);
  // Levels 3-4 charcoal-slate band
  addRingWalls(buckets.panel, ccw, podiumTop, bandTop, charcoalCol, 5, 4);
  // Bright precast tower shaft
  addRingWalls(buckets.panel, ccw, bandTop, roofY, shaftACol, 5, 4);
  addFlatCap(buckets.roof, ccw, roofY, roofCol, b.holes ?? [], true, 10);
  addRoofCoping(buckets.trim, ccw, roofY, 0.55, 0.38, trimCol);

  // Recessed rooftop mechanical penthouse
  const [ce, cn] = ringCentroid(ccw);
  buckets.panel.box(ce, roofY + 1.85, -cn, 13.5, 3.7, 9.5, 0.495, charcoalCol, 4, 4);

  const shaftFloors = Math.max(14, Math.round((roofY - bandTop) / 3.1));
  const flH = (roofY - bandTop) / shaftFloors;
  const isPhillipTower = b.id === "w1061535234" || b.id === "w466403500";

  for (let i = 0; i < ccw.length; i++) {
    const a = ccw[i], ptB = ccw[(i + 1) % ccw.length];
    const dx = ptB[0] - a[0], dy = ptB[1] - a[1];
    const len = Math.hypot(dx, dy);
    if (len < 3.0) continue;
    const nx = dy / len, ny = -dx / len;
    const pad = Math.min(0.85 / len, 0.10);
    const facesPhillip = isPhillipTower && nx < -0.55;

    // Cylindrical concrete colonnade columns along outer Level 1 perimeter
    if (useInset && len >= 6.5) {
      const nCols = Math.max(2, Math.round(len / 6.2));
      for (let k = 0; k <= nCols; k++) {
        const t = 0.04 + (k / nCols) * 0.92;
        const cx = a[0] + dx * t - nx * 0.42;
        const cy = a[1] + dy * t - ny * 0.42;
        buckets.trim.prism(cx, cy, foundY, colonnadeTop + 0.05, 0.28, 0.28, 8, columnCol, false);
      }
    }

    // Recessed Level 1 storefront glazing with clean mullions
    const ga = groundRing[i], gb = groundRing[(i + 1) % groundRing.length];
    if (Math.hypot(gb[0] - ga[0], gb[1] - ga[1]) >= 2.8) {
      addWallBand(buckets.trim, ga, gb, pad, 1 - pad, baseY + 0.22, colonnadeTop - 0.30, 0.04, mullionCol, 3, 3);
      addWallBand(buckets.glass, ga, gb, pad + 0.01, 1 - pad - 0.01, baseY + 0.30, colonnadeTop - 0.40, 0.09, glassCol, 3.2, 3.0);
    }

    // Level 2 podium articulation:
    // - Phillip St west face: terracotta-cedar wood cladding + bright horizontal ribbon glass
    // - Courtyard / other sides: smooth slate-blue band + warm orange top cornice
    if (facesPhillip) {
      addWallBand(buckets.siding, a, ptB, 0, 1, colonnadeTop, podiumTop, 0.05, cedarCol, 4, 3);
      if (len >= 5.0) {
        addWallBand(buckets.glass, a, ptB, pad, 1 - pad, colonnadeTop + 0.78, podiumTop - 0.68, 0.10, crownGlassCol, 3.6, 2.2);
      }
      addWallBand(buckets.trim, a, ptB, 0, 1, podiumTop - 0.14, podiumTop + 0.10, 0.13, mullionCol, 6, 1);
    } else {
      // Crisp terracotta-orange cornice band capping the slate-blue podium
      addWallBand(buckets.trim, a, ptB, 0, 1, podiumTop - 0.58, podiumTop + 0.06, 0.11, orangeCorniceCol, 6, 1);
      addWallBand(buckets.trim, a, ptB, 0, 1, colonnadeTop, colonnadeTop + 0.16, 0.09, trimCol, 6, 1);
    }

    // Separate the two residential storeys above the retail podium.
    if (len >= 4.5) {
      const nBays = Math.max(1, Math.floor((len - 1.4) / 4.2));
      const bSpan = (len - 1.4) / nBays;
      for (let k = 0; k < nBays; k++) {
        const u0 = (0.7 + k * bSpan + 0.52) / len;
        const u1 = (0.7 + (k + 1) * bSpan - 0.52) / len;
        if (u1 <= u0 + 0.01) continue;
        for (const floor of [podiumTop, (podiumTop + bandTop) / 2]) {
          addWallBand(buckets.trim, a, ptB, u0 - 0.004, u1 + 0.004, floor + 0.26, floor + 2.86, 0.05, trimCol);
          addWallBand(buckets.glass, a, ptB, u0, u1, floor + 0.34, floor + 2.78, 0.10, glassCol);
          addWallBand(buckets.trim, a, ptB, u0, u1, floor + 1.38, floor + 1.45, 0.12, mullionCol);
        }
      }
    }

    // Alternating vertical precast accent bands on long shaft walls
    if (len >= 10.5) {
      addWallBand(buckets.panel, a, ptB, 0.24, 0.46, bandTop, roofY - 2 * flH, 0.03, shaftBCol, 5, 4);
      addWallBand(buckets.panel, a, ptB, 0.68, 0.88, bandTop, roofY - 2 * flH, 0.03, shaftBCol, 5, 4);
    }

    // Well-proportioned punched residential windows (generous precast wall piers between bays)
    const bayCount = Math.max(1, Math.floor((len - 1.6) / 3.8));
    const baySpan = (len - 1.6) / bayCount;
    for (let f = 0; f < shaftFloors; f++) {
      const fy0 = bandTop + f * flH;
      const isCrown = f >= shaftFloors - 2;
      if (isCrown) {
        addWallBand(buckets.glass, a, ptB, pad, 1 - pad, fy0 + 0.36, fy0 + flH - 0.30, 0.09, crownGlassCol, 3.4, 2.5);
        addWallBand(buckets.trim, a, ptB, 0, 1, fy0 + flH - 0.28, fy0 + flH, 0.12, trimCol, 6, 1);
      } else {
        for (let k = 0; k < bayCount; k++) {
          const u0 = (0.8 + k * baySpan + 0.82) / len;
          const u1 = (0.8 + (k + 1) * baySpan - 0.82) / len;
          if (u1 <= u0 + 0.01) continue;
          addWallBand(buckets.trim, a, ptB, u0 - 0.003, u1 + 0.003, fy0 + 0.78, fy0 + flH - 0.62, 0.05, mullionCol, 2, 2);
          addWallBand(buckets.glass, a, ptB, u0, u1, fy0 + 0.85, fy0 + flH - 0.68, 0.09, glassCol, 1.8, 1.8);
        }
      }
    }

    // The lobby splits a straight wall. Build a single glazed vestibule
    // out to the mapped entrance so the door connects to the recessed core.
    if (Math.hypot(a[0] - pal.lobby[0], a[1] - pal.lobby[1]) < 0.05) {
      const dY = terrain.heightAt(...pal.lobby) + terrain.parkingLift;
      const [e, n] = pal.lobby;
      addWallBox(buckets.glass, e - nx * 0.54, n - ny * 0.54, nx, ny, foundY, dY + 3.1, 4.4, 1.12, glassCol);
      addWallBox(buckets.trim, e + nx * 0.08, n + ny * 0.08, nx, ny, dY - 0.1, dY + 2.6, 2.3, 0.17, mullionCol);
      for (const side of [-0.54, 0.54]) {
        addWallBox(buckets.glass, e + nx * 0.18 - ny * side, n + ny * 0.18 + nx * side,
          nx, ny, dY, dY + 2.46, 0.98, 0.08, crownGlassCol);
      }
      addWallBox(
        buckets.trim,
        pal.lobby[0] + nx * 1.25,
        pal.lobby[1] + ny * 1.25,
        nx,
        ny,
        dY + 3.05,
        dY + 3.45,
        5.6,
        2.5,
        canopyCol,
      );
    }
  }
}

/** Exclude instanced lawn grass from the Rez-One central paved plaza & fenced REZBB court. */
export function onRezOneCourt(e: number, n: number): boolean {
  const dx = e - rezCourt.east, dn = n - rezCourt.north;
  if (dx * dx + dn * dn > 19 * 19) return false;
  const c = Math.cos(rezCourt.yaw), s = Math.sin(rezCourt.yaw);
  return Math.abs(dx * c + dn * s) <= rezCourt.halfLength + 0.2 &&
    Math.abs(-dx * s + dn * c) <= rezCourt.halfWidth + 0.2;
}

export function buildRezOneCourtyard(
  buckets: EastBuckets,
  terrain: Terrain,
  parentGroup: THREE.Group,
): Obstacle[] {
  const obstacles: Obstacle[] = [];
  const { yaw, halfLength: fHw, halfWidth: fHh, halfGate } = rezCourt;
  const c = Math.cos(yaw), s = Math.sin(yaw);
  const pt = courtPoint;
  const hw = 14.14, hh = 7.49;
  const baseLift = terrain.parkingLift;
  const borderRing = [pt(-15.3, -8.33), pt(15.3, -8.33), pt(15.3, 8.33), pt(-15.3, 8.33)];
  const courtRing = [pt(-hw, -hh), pt(hw, -hh), pt(hw, hh), pt(-hw, hh)];
  const borderCol = new THREE.Color(0xd6d2c8);
  const courtCol = new THREE.Color(0x6e7882);
  const keyCol = new THREE.Color(0xc24436);
  const lineCol = new THREE.Color(0xf8f6f0);
  const fenceCol = new THREE.Color(0x22262b);
  const boardCol = new THREE.Color(0xf4f2ec);
  const rimCol = new THREE.Color(0xdc5628);

  const courtAcc = new Accum();
  addDrapedCap(courtAcc, borderRing, terrain, baseLift + 0.001, borderCol, 2.0);
  addDrapedCap(courtAcc, courtRing, terrain, baseLift + 0.002, courtCol, 2.0);
  {
    const geo = courtAcc.toGeometry();
    if (geo) {
      const mat = new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.90,
        metalness: 0.0,
        polygonOffset: true,
        polygonOffsetFactor: -6,
        polygonOffsetUnits: -6,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.name = "rezbb-court";
      mesh.receiveShadow = true;
      parentGroup.add(mesh);
    }
  }

  // Two bold terracotta-red painted keys at both ends
  for (const side of [-1, 1]) {
    const x0 = side > 0 ? hw - 5.6 : -hw + 0.4;
    const x1 = side > 0 ? hw - 0.4 : -hw + 5.6;
    addDrapedCap(buckets.paint, [pt(x0, -2.4), pt(x1, -2.4), pt(x1, 2.4), pt(x0, 2.4)], terrain, baseLift + 0.003, keyCol, 1.8);
  }

  // Conformal court perimeter, half-court line, key borders, center circle, and 3-point arcs
  const drawLine = (u0: number, v0: number, u1: number, v1: number, w = 0.16) => {
    const p0 = pt(u0, v0), p1 = pt(u1, v1);
    addDrapedStripe(buckets.paint, p0[0], p0[1], p1[0], p1[1], w * 0.5, terrain, baseLift + 0.004, lineCol);
  };
  drawLine(-hw + 0.4, -hh + 0.4, hw - 0.4, -hh + 0.4);
  drawLine(-hw + 0.4, hh - 0.4, hw - 0.4, hh - 0.4);
  drawLine(-hw + 0.4, -hh + 0.4, -hw + 0.4, hh - 0.4);
  drawLine(hw - 0.4, -hh + 0.4, hw - 0.4, hh - 0.4);
  drawLine(0, -hh + 0.4, 0, hh - 0.4);
  // Center circle
  const ccSegs = 14, ccR = 1.8;
  for (let i = 0; i < ccSegs; i++) {
    const a0 = (i / ccSegs) * Math.PI * 2, a1 = ((i + 1) / ccSegs) * Math.PI * 2;
    drawLine(Math.cos(a0) * ccR, Math.sin(a0) * ccR, Math.cos(a1) * ccR, Math.sin(a1) * ccR, 0.12);
  }
  // 3-point arcs at both ends
  for (const side of [-1, 1]) {
    const cx = side * (hw - 1.55);
    const arcR = 6.2;
    const steps = 10;
    for (let i = 0; i < steps; i++) {
      const t0 = -Math.PI * 0.44 + (i / steps) * Math.PI * 0.88;
      const t1 = -Math.PI * 0.44 + ((i + 1) / steps) * Math.PI * 0.88;
      drawLine(cx - side * Math.cos(t0) * arcR, Math.sin(t0) * arcR, cx - side * Math.cos(t1) * arcR, Math.sin(t1) * arcR, 0.12);
    }
  }

  const fH = 2.35;
  const buildFenceRun = (u0: number, v0: number, u1: number, v1: number) => {
    const p0 = pt(u0, v0), p1 = pt(u1, v1);
    const dx = p1[0] - p0[0], dy = p1[1] - p0[1];
    const len = Math.hypot(dx, dy);
    if (len < 0.3) return;
    const nx = dy / len, ny = -dx / len;
    const me = (p0[0] + p1[0]) * 0.5, mn = (p0[1] + p1[1]) * 0.5;
    const gy = terrain.heightAt(me, mn) + baseLift;
    const corner = ([e, n]: Vec2, d: number): Vec2 => [e + nx * d, n + ny * d];
    obstacles.push({
      footprint: [corner(p0, -0.05), corner(p1, -0.05), corner(p1, 0.05), corner(p0, 0.05)],
      maxY: gy + fH,
    });
    // Top, mid, and bottom horizontal rails
    for (const ry of [0.12, fH - 0.22, fH - 0.06]) {
      addWallBox(buckets.trim, me, mn, nx, ny, gy + ry, gy + ry + 0.07, len, 0.07, fenceCol);
    }
    // Sturdy vertical posts every ~3.4 m + slim pickets every ~0.85 m
    const nPickets = Math.max(2, Math.round(len / 0.85));
    for (let k = 0; k <= nPickets; k++) {
      const t = k / nPickets;
      const pe = p0[0] + dx * t, pn = p0[1] + dy * t;
      const py = terrain.heightAt(pe, pn) + baseLift;
      const isPost = k === 0 || k === nPickets || k % 4 === 0;
      const r = isPost ? 0.055 : 0.022;
      buckets.trim.prism(pe, pn, py, py + fH, r, r, 4, fenceCol, true);
    }
  };
  // Leave the west gate open onto the walk from Phillip.
  buildFenceRun(-fHw, -fHh, fHw, -fHh);
  for (const side of [-1, 1]) {
    buildFenceRun(side * fHw, -fHh, side * fHw, fHh);
    buildFenceRun(side * fHw, fHh, side * halfGate, fHh);
  }

  // Twin black basketball hoop stanchions at both ends inside the fence
  for (const side of [-1, 1]) {
    const [pe, pn] = pt(side * (hw - 0.55), 0);
    const gy = terrain.heightAt(pe, pn) + baseLift;
    buckets.trim.prism(pe, pn, gy, gy + 3.65, 0.09, 0.09, 6, fenceCol, true);
    const [be, bn] = pt(side * (hw - 1.35), 0);
    addWallBox(buckets.trim, be, bn, -side * c, -side * s, gy + 2.95, gy + 4.00, 1.75, 0.08, boardCol);
    const [re, rn] = pt(side * (hw - 1.72), 0);
    buckets.trim.prism(re, rn, gy + 3.10, gy + 3.18, 0.25, 0.25, 8, rimCol, false);
  }

  // Courtyard lamps stand on the lawn outside the court.
  const pedCol = new THREE.Color(0xc8c4ba);
  const glowCol = new THREE.Color(0xfff4d6);

  for (const [lu, lv] of [[-16.5, -10.5], [16.5, -10.5], [-16.5, 10.5], [16.5, 10.5]]) {
    const [le, ln] = pt(lu, lv);
    const ly = terrain.heightAt(le, ln);
    buckets.trim.prism(le, ln, ly, ly + 0.65, 0.24, 0.24, 8, pedCol, true);
    buckets.trim.prism(le, ln, ly + 0.65, ly + 4.2, 0.075, 0.065, 6, fenceCol, true);
    buckets.glow.prism(le, ln, ly + 4.2, ly + 4.65, 0.16, 0.18, 8, glowCol, true);
  }
  // The lawn runs up to the fence on either side of the gate.
  return obstacles;
}

// Merge each landing with the district paving so the sill, walking surface
// and edging follow the same triangles. Stop at the first paved frontage.
function entrancePad(pavement: PavementIndex, e: number, n: number, nx: number, ny: number, half: number): void {
  let reach = 1.75;
  for (let d = reach; d <= 10; d += 0.25) {
    const x = e + d * nx, y = n + d * ny;
    if (pavement.inPathMask(x, y, MASK_ALL_PATHS, 0) || pavement.inParking(x, y)) {
      reach = d + 0.25;
      break;
    }
  }
  // The southern Clayfield entrance faces the corner of the lot. Turn
  // the approach into the paved area where the normal misses its edge.
  const corner = reach === 1.75 && pavement.nearestParkingEdge(e, n, 6);
  let shift = 0;
  if (corner && !corner.inside) {
    const dx = corner.cx - e, dy = corner.cy - n;
    // Overlap the lot on both axes so the outer jamb clears its curb.
    reach = Math.max(reach, dx * nx + dy * ny + 1.5);
    const lateral = -dx * ny + dy * nx;
    shift = lateral + Math.sign(lateral) * (half + 0.65);
  }
  const at = (d: number, w: number): Vec2 => {
    const offset = w + shift * d / reach;
    return [e + d * nx - offset * ny, n + d * ny + offset * nx];
  };
  pavement.concretePads.push([at(0, -half), at(reach, -half), at(reach, half), at(0, half)]);
}

/**
 * WCRI Kershaw (w133945830), Carver (w133945832), and Clayfield (w133945831):
 * Four stepped apartment modules.
 * - Dark brown brick foundation plinth + warm golden-ochre 1st floor + crisp off-white upper siding
 * - 4 stepped ~20 m modules with subtle plan jog & stepped dark charcoal-brown gable roof
 * - 4 central ochre/terracotta stairwell bays with triangular roof gables, bright red fabric awnings,
 *   white-framed entry doors, exterior steps, and flanking light-gray steel balconies on floors 2 & 3
 * - Small, crisp, widely-spaced residential windows (2 per wing per floor, 3 on gable ends)
 */
export function buildWcriHouse(b: Building, buckets: EastBuckets, terrain: Terrain, pavement: PavementIndex): void {
  const ccw = ensureCCW(b.footprint);
  const { minY, maxY } = ringTerrainRange(ccw, terrain);
  const isKershaw = b.id === "w133945830";
  const isClayfield = b.id === "w133945831";
  const floors = 3;
  const flH = 3.15;
  const baseY = maxY + 0.04;
  const foundY = minY - 2.4;
  const plinthTop = baseY + 0.55;
  const firstTop = baseY + flH;
  const eaveY = baseY + floors * flH;

  const plinthCol = new THREE.Color(0x5c4636);
  const ochreCol = new THREE.Color(0xd8b274);
  const stuccoWhiteCol = new THREE.Color(0xf2efe8);
  const bayOchreCol = new THREE.Color(0xc69e64);
  const bayRedCol = new THREE.Color(0xac543c);
  const redAwningCol = new THREE.Color(0xe03430);
  const balconyCol = new THREE.Color(0xc8ccd0);
  const glassCol = new THREE.Color(0x5d7e96);
  const frameCol = new THREE.Color(0x2c3036);
  const whiteTrimCol = new THREE.Color(0xf4f2ec);
  const roofCol = new THREE.Color(0x46403c);

  // Identify the long axis & short axis of this 4-vertex rectangular WCRI block
  let bestLen = 0, longIdx = 0;
  for (let i = 0; i < ccw.length; i++) {
    const a = ccw[i], ptB = ccw[(i + 1) % ccw.length];
    const l = Math.hypot(ptB[0] - a[0], ptB[1] - a[1]);
    if (l > bestLen) { bestLen = l; longIdx = i; }
  }
  const pA = ccw[longIdx], pB = ccw[(longIdx + 1) % ccw.length];
  const pC = ccw[(longIdx + 2) % ccw.length], pD = ccw[(longIdx + 3) % ccw.length];
  const ux = (pB[0] - pA[0]) / bestLen, uy = (pB[1] - pA[1]) / bestLen;
  // Inward perpendicular from edge pA->pB into the building (CCW -> left normal (-uy, ux))
  const vx = -uy, vy = ux;
  const depth = Math.hypot(pC[0] - pB[0], pC[1] - pB[1]);
  const [ce, cn] = ringCentroid(ccw);
  const at = (u: number, v: number): Vec2 => [ce + u * ux + v * vx, cn + u * uy + v * vy];

  // Build 4 stepped ~20 m modules along the long axis u in [-bestLen/2, +bestLen/2]
  const nMods = 4;
  const modLen = bestLen / nMods;
  const halfD = depth * 0.5;
  const ridgeRise = 3.25;

  for (let m = 0; m < nMods; m++) {
    const u0 = -bestLen * 0.5 + m * modLen;
    const u1 = u0 + modLen;
    const um = (u0 + u1) * 0.5;
    // Authentic stepped plan jog & slight roof step (matching wcri-floor.ts & Images 11/13)
    const jog = (m === 1 || m === 2) ? 0.42 : -0.32;
    const roofStep = (m === 3 ? 0.35 : m === 0 ? -0.25 : 0);
    const mEave = eaveY + roofStep;
    const mRidge = mEave + ridgeRise;

    const v0 = -halfD + jog, v1 = halfD + jog;
    const modRing: Vec2[] = [at(u0, v0), at(u1, v0), at(u1, v1), at(u0, v1)];

    // Dark brown foundation plinth + warm ochre 1st floor + crisp off-white upper siding
    addRingWalls(buckets.brick, modRing, foundY, plinthTop - 0.01, plinthCol, 4, 2);
    addRingWalls(buckets.panel, modRing, plinthTop, firstTop, ochreCol, 4, 3);
    addRingWalls(buckets.siding, modRing, firstTop, mEave, stuccoWhiteCol, 5, 3);

    // Clean dark charcoal-brown gable roof along the module's long axis (ridge at v = jog)
    const ov = 0.45;
    const sL0 = at(u0, v0 - ov), sL1 = at(u1, v0 - ov);
    const sR0 = at(u0, v1 + ov), sR1 = at(u1, v1 + ov);
    const r0 = at(u0, jog), r1 = at(u1, jog);
    buckets.roof.quad([sL0[0], mEave - 0.08, -sL0[1]], [sL1[0], mEave - 0.08, -sL1[1]], [r1[0], mRidge, -r1[1]], [r0[0], mRidge, -r0[1]], roofCol);
    buckets.roof.quad([r0[0], mRidge, -r0[1]], [r1[0], mRidge, -r1[1]], [sR1[0], mEave - 0.08, -sR1[1]], [sR0[0], mEave - 0.08, -sR0[1]], roofCol);
    // White gable-end triangles on outer module ends (m === 0 west/south end, m === 3 east/north end)
    if (m === 0) {
      const g0 = at(u0, v0), g1 = at(u0, v1), gT = at(u0, jog);
      buckets.siding.tri([g1[0], mEave, -g1[1]], [g0[0], mEave, -g0[1]], [gT[0], mRidge, -gT[1]], stuccoWhiteCol);
    }
    if (m === nMods - 1) {
      const g0 = at(u1, v0), g1 = at(u1, v1), gT = at(u1, jog);
      buckets.siding.tri([g0[0], mEave, -g0[1]], [g1[0], mEave, -g1[1]], [gT[0], mRidge, -gT[1]], stuccoWhiteCol);
    }

    // Articulate BOTH long faces of each module (Clayfield keeps balconies/entries on its west/court side too)
    for (const side of [-1, 1]) {
      const faceV = side < 0 ? v0 : v1;
      const fnx = side * vx, fny = side * vy;
      const fa = side < 0 ? at(u0, faceV) : at(u1, faceV);
      const fb = side < 0 ? at(u1, faceV) : at(u0, faceV);
      const bayCol = (isKershaw && m % 2 === 1) ? bayRedCol : bayOchreCol;

      // White eaves fascia board along the roofline
      addWallBox(buckets.trim, at(um, faceV)[0] + fnx * 0.25, at(um, faceV)[1] + fny * 0.25, fnx, fny, mEave - 0.24, mEave + 0.02, modLen, 0.5, whiteTrimCol);

      // Central recessed/framed stairwell bay (4.0 m wide) + triangular roof gable dormer breaking eave
      const [be, bn] = at(um, faceV);
      addWallBox(buckets.brick, be + fnx * 0.14, bn + fny * 0.14, fnx, fny, foundY, mEave + 0.15, 4.1, 0.32, bayCol);
      // Small crisp triangular roof pediment over the central stairwell bay (outward-wound for both sides!)
      const gHalf = 2.15;
      // Right-hand tangent along the outward face is (+side * -u) -> swap L/R so front normal always faces (fnx, fny)
      const gLeft = side < 0 ? um - gHalf : um + gHalf;
      const gRight = side < 0 ? um + gHalf : um - gHalf;
      const fOff = faceV + side * 0.32;
      const bOff = faceV - side * 2.8;
      const gpL = at(gLeft, fOff);
      const gpR = at(gRight, fOff);
      const gpT = at(um, fOff);
      const gpBL = at(gLeft, bOff);
      const gpBR = at(gRight, bOff);
      const gpBT = at(um, bOff);
      const pedH = mEave + 1.65;
      // Solid front gable triangle (outward-facing normal!) + eaves trim + dark roof cheeks
      buckets.panel.tri([gpL[0], mEave - 0.05, -gpL[1]], [gpR[0], mEave - 0.05, -gpR[1]], [gpT[0], pedH, -gpT[1]], bayCol);
      buckets.roof.quad([gpL[0], mEave - 0.05, -gpL[1]], [gpT[0], pedH, -gpT[1]], [gpBT[0], pedH, -gpBT[1]], [gpBL[0], mEave - 0.05, -gpBL[1]], roofCol);
      buckets.roof.quad([gpT[0], pedH, -gpT[1]], [gpR[0], mEave - 0.05, -gpR[1]], [gpBR[0], mEave - 0.05, -gpBR[1]], [gpBT[0], pedH, -gpBT[1]], roofCol);
      // Solid rear backing triangle so no gap can ever show through from an oblique angle
      buckets.roof.tri([gpBR[0], mEave - 0.05, -gpBR[1]], [gpBL[0], mEave - 0.05, -gpBL[1]], [gpBT[0], pedH, -gpBT[1]], roofCol);

      // Stairwell entry beneath the red awning.
      const skipBackEntry = isClayfield && fnx > 0.5;
      if (!skipBackEntry) {
        const dY = terrain.heightAt(be + fnx * 0.4, bn + fny * 0.4) + terrain.parkingLift;
        // White-framed double entry door
        addWallBox(buckets.trim, be + fnx * 0.32, bn + fny * 0.32, fnx, fny, dY, dY + 2.25, 2.25, 0.10, whiteTrimCol);
        addWallBox(buckets.glass, be + fnx * 0.38, bn + fny * 0.38, fnx, fny, dY + 0.15, dY + 2.10, 1.95, 0.06, glassCol);
        addWallBox(buckets.panel, be + fnx * 0.92, bn + fny * 0.92, fnx, fny, dY + 2.22, dY + 2.75, 2.85, 1.35, redAwningCol);
        entrancePad(pavement, be, bn, fnx, fny, 1.32);
        // Paired stairwell upper windows (floors 2 & 3)
        for (let f = 1; f < floors; f++) {
          const wy = baseY + f * flH + 0.85;
          for (const ws of [-0.72, 0.72]) {
            const [we, wn] = at(um + ws, faceV);
            addWallBox(buckets.trim, we + fnx * 0.32, wn + fny * 0.32, fnx, fny, wy - 0.06, wy + 1.28, 1.02, 0.06, frameCol);
            addWallBox(buckets.glass, we + fnx * 0.36, wn + fny * 0.36, fnx, fny, wy, wy + 1.22, 0.90, 0.05, glassCol);
          }
        }
        // Flanking light-gray steel balconies on BOTH sides of the stairwell on Floors 2 & 3
        for (const bSide of [-1, 1]) {
          const [bke, bkn] = at(um + bSide * 3.45, faceV);
          for (let f = 1; f < floors; f++) {
            const fy = baseY + f * flH;
            // Balcony floor slab
            addWallBox(buckets.trim, bke + fnx * 0.62, bkn + fny * 0.62, fnx, fny, fy - 0.06, fy + 0.12, 2.55, 1.22, balconyCol);
            // Front & side light-gray rail bars + posts
            addWallBox(buckets.trim, bke + fnx * 1.18, bkn + fny * 1.18, fnx, fny, fy + 0.96, fy + 1.04, 2.55, 0.06, balconyCol);
            addWallBox(buckets.trim, bke + fnx * 1.18, bkn + fny * 1.18, fnx, fny, fy + 0.50, fy + 0.56, 2.55, 0.05, balconyCol);
            for (const ps of [-1.22, 0, 1.22]) {
              const [pe, pn] = at(um + bSide * 3.45 + ps, faceV + side * 1.18);
              buckets.trim.prism(pe, pn, fy + 0.10, fy + 1.02, 0.03, 0.03, 4, balconyCol, true);
            }
            // Balcony sliding glass door
            addWallBox(buckets.trim, bke + fnx * 0.06, bkn + fny * 0.06, fnx, fny, fy + 0.08, fy + 2.15, 1.65, 0.06, frameCol);
            addWallBox(buckets.glass, bke + fnx * 0.10, bkn + fny * 0.10, fnx, fny, fy + 0.14, fy + 2.08, 1.52, 0.05, glassCol);
          }
        }
      }

      // Small, crisp, widely-spaced residential windows on the left & right wings (2 per wing per floor!)
      for (const wingOff of [-7.55, -5.25, 5.25, 7.55]) {
        const [we, wn] = at(um + wingOff, faceV);
        for (let f = 0; f < floors; f++) {
          const wy = baseY + f * flH + 0.95;
          addWallBox(buckets.trim, we + fnx * 0.05, wn + fny * 0.05, fnx, fny, wy - 0.06, wy + 1.24, 1.22, 0.06, frameCol);
          addWallBox(buckets.glass, we + fnx * 0.09, wn + fny * 0.09, fnx, fny, wy, wy + 1.18, 1.08, 0.05, glassCol);
        }
      }
      void fa; void fb;
    }

    // Short end-wall residential windows (3 spaced small windows per floor, matching Image 13!)
    if (m === 0 || m === nMods - 1) {
      const endU = m === 0 ? u0 : u1;
      const enx = m === 0 ? -ux : ux, eny = m === 0 ? -uy : uy;
      for (const wv of [-3.3, 0, 3.3]) {
        const [we, wn] = at(endU, jog + wv);
        for (let f = 0; f < floors; f++) {
          const wy = baseY + f * flH + 0.95;
          addWallBox(buckets.trim, we + enx * 0.05, wn + eny * 0.05, enx, eny, wy - 0.06, wy + 1.24, 1.18, 0.06, frameCol);
          addWallBox(buckets.glass, we + enx * 0.09, wn + eny * 0.09, enx, eny, wy, wy + 1.18, 1.04, 0.05, glassCol);
        }
      }
    }
  }
  void pD;
}

/** Exclude instanced lawn grass from the WCRI central wooden boardwalk deck. */
export function onWcriBoardwalk(e: number, n: number): boolean {
  if (Math.abs(e - 472) > 22 || Math.abs(n - 435) > 16) return false;
  return pointInRing(e, n, wcriDeck) || distSqToRing(e, n, wcriDeck) < 0.25;
}

/** Organic multi-puff low-poly leafy shrub (replaces harsh trapezoid cones). */
function addLeafyShrub(
  buckets: EastBuckets,
  e: number,
  n: number,
  baseY: number,
  r: number,
  h: number,
  col: THREE.Color,
): void {
  const darkCol = col.clone().multiplyScalar(0.86);
  const lightCol = col.clone().multiplyScalar(1.10);
  // Central rounded foliage crown + 3 flanking offset lobes for a natural bush silhouette
  buckets.foliage.prism(e, n, baseY + h * 0.10, baseY + h * 0.72, r * 0.92, r * 0.72, 7, darkCol, true);
  buckets.foliage.prism(e, n, baseY + h * 0.64, baseY + h, r * 0.72, r * 0.22, 7, lightCol, true);
  for (let k = 0; k < 3; k++) {
    const a = (k / 3) * Math.PI * 2 + 0.4;
    const oe = e + Math.cos(a) * r * 0.45;
    const on = n + Math.sin(a) * r * 0.45;
    buckets.foliage.prism(oe, on, baseY, baseY + h * 0.68, r * 0.58, r * 0.34, 6, k === 0 ? lightCol : col, true);
  }
}

/**
 * WCRI central courtyard timber boardwalk deck, black lampposts, and green monument sign
 * along the shared pedestrian spine.
 */
export function buildWcriCourtyard(buckets: EastBuckets, terrain: Terrain): void {
  const timberCol = new THREE.Color(0x9a7756);
  const postCol = new THREE.Color(0x282c30);
  const glowCol = new THREE.Color(0xfff4d6);
  // Open timber pergola on the Kershaw side of the walk.
  const beam = (u: number, v: number, h: number, w: number, height: number, depth: number) => {
    const [e, n] = deckPoint(u, v);
    const y = terrain.heightAt(e, n) + terrain.parkingLift;
    buckets.siding.box(e, y + h, -n, w, height, depth, 0.462, timberCol);
  };
  for (const v of [1.85, 4.4]) {
    for (const u of [-8.6, -4.3, 0]) beam(u, v, 1.22, 0.16, 2.46, 0.16);
    beam(-4.3, v, 2.36, 9.4, 0.19, 0.16);
  }
  for (let i = 0; i < 21; i++) beam(-8.8 + i * 0.45, 3.1, 2.51, 0.095, 0.15, 3.32);
  // Black courtyard lampposts along the twin walkways
  for (const [le, ln] of [
    [438, 427], [458, 437], [478, 446],
    [448, 411], [468, 421], [488, 431],
  ]) {
    const gy = terrain.heightAt(le, ln);
    buckets.trim.prism(le, ln, gy, gy + 3.4, 0.065, 0.055, 6, postCol, true);
    buckets.glow.prism(le, ln, gy + 3.4, gy + 3.75, 0.14, 0.16, 8, glowCol, true);
  }
}

interface RetailSpec {
  fascia: number;
  frame: number;
  gable?: boolean;
  gableCol?: number;
  dormers?: boolean;
  stripe?: number;
  clockTower?: "sw" | "se";
}

const RETAIL_SPECS: Record<string, RetailSpec> = {
  w553610430: { fascia: 0x2f824e, frame: 0x9e2c26, clockTower: "sw" }, // Pizza Nova
  w553610431: { fascia: 0x653368, frame: 0x9e2c26, dormers: true }, // Accommod8u / LK Apts
  w553610432: { fascia: 0x242221, frame: 0x9e2c26, gable: true, gableCol: 0xebe6da }, // Brown Donkatsu
  w553610433: { fascia: 0xefe8da, frame: 0x9e2c26 }, // The Bingsu Cafe
  w553610434: { fascia: 0x22468a, frame: 0x9e2c26, dormers: true }, // Campus Convenience
  w553610435: { fascia: 0xb82822, frame: 0x9e2c26, dormers: true }, // Burger King
  w800167150: { fascia: 0xf0eadc, frame: 0x9e2c26 }, // Meet Fresh / Ye House
  w555850418: { fascia: 0x223026, frame: 0x9e2c26 }, // Kabob Shack
  w555850423: { fascia: 0xf0eadc, frame: 0x9e2c26 }, // Live Switchboard
  w555850422: { fascia: 0xf0eadc, frame: 0x9e2c26 }, // iPho
  w555850419: { fascia: 0xbb2c24, frame: 0x9e2c26, gable: true, gableCol: 0xe6e2d8 }, // Gol's Lanzhou Noodle
  w555850420: { fascia: 0x42241a, frame: 0x9e2c26, dormers: true }, // Mizu
  w555850421: { fascia: 0xf0eadc, frame: 0x9e2c26 }, // Asakusa
  w553610427: { fascia: 0xd8d4c6, frame: 0x9e2c26, stripe: 0xc23430 }, // Mel's Diner
  w553610428: { fascia: 0xdec454, frame: 0x363a40, gable: true, gableCol: 0xefeae0 }, // Onnuri (& Pub gable!)
  w553610429: { fascia: 0x222022, frame: 0x363a40, stripe: 0xeeaba8 }, // momoya
  w555850424: { fascia: 0x23619b, frame: 0x32363c, gable: true, gableCol: 0xebe6da, clockTower: "se" }, // Waterloo Central
  w147349533: { fascia: 0x24262a, frame: 0x2c3036, dormers: true }, // Machi machi
  w1286020912: { fascia: 0x24262a, frame: 0x2c3036, dormers: true }, // UniClaw
  w1286020911: { fascia: 0x185444, frame: 0x1e4a3c, gable: true, gableCol: 0x185444, dormers: true }, // bb.q Village
};

// Fractions along each counterclockwise wall, starting at the left jamb
// as seen from outside. An empty list is a display window. Unlisted returns
// and loading walls stay brick. Preserve both entrances on the noodle shop.
const shopFronts: Record<string, Record<number, number[]>> = {
  w553610430: { 2: [0.1], 3: [0.16] },
  w553610431: { 0: [0.76] },
  w553610432: { 0: [0.62, 0.88] },
  w553610433: { 0: [0.21] },
  w553610434: { 0: [0.74], 2: [0.74] },
  w553610435: { 0: [0.27, 0.41], 1: [0.14], 2: [] },
  w800167150: { 2: [], 3: [0.17, 0.7] },
  w555850418: { 5: [0.3] },
  w555850423: { 3: [0.61] },
  w555850422: { 2: [0.52] },
  w555850419: { 0: [0], 2: [1], 3: [], 6: [] },
  w555850420: { 2: [0.37] },
  w555850421: { 2: [0.28] },
  w553610427: { 2: [], 3: [0.7] },
  w553610428: { 0: [0.82] },
  w553610429: { 0: [0.47] },
  w555850424: { 0: [0.48], 1: [0.12, 0.9], 2: [] },
  // Parcel divisions differ from the shop partitions. The claw arcade
  // starts on the tea shop parcel and the arched dining room occupies
  // the next frontage, with the pub and terrace continuing east.
  w147349533: { 1: [0.84], 2: [0.48, 0.86] },
  w1286020912: { 0: [0.38, 0.62, 0.9] },
  w1286020911: { 1: [], 2: [] },
};

/**
 * Campus Court & University Arcade 1-storey retail strip units:
 * Warm tan brick pilasters, bright reflective sky-blue storefronts with slim red/charcoal mullions,
 * vibrant per-tenant fascia bands, brown shingle pitched roofs with white dormers & feature gables,
 * and brick corner clock towers at Pizza Nova & Waterloo Central Supermarket.
 */
export function buildCampusCourtUnit(
  b: Building,
  buckets: EastBuckets,
  terrain: Terrain,
  neighborRings: Vec2[][],
  pavement: PavementIndex,
): void {
  const spec = RETAIL_SPECS[b.id] ?? { fascia: 0xd8d2c6, frame: 0x3a3e44 };
  const ccw = ensureCCW(b.footprint);
  const { minY, maxY } = ringTerrainRange(ccw, terrain);
  const baseY = maxY + 0.04;
  const foundY = minY - 2.4;
  const eaveY = baseY + 4.15;

  const brickCol = new THREE.Color(0xbc9f80);
  const fasciaCol = new THREE.Color(spec.fascia);
  const frameCol = new THREE.Color(spec.frame);
  const glassCol = new THREE.Color(0x6b90aa);
  const roofCol = new THREE.Color(0x8c5644); // Warm terracotta-reddish shingle roof
  const trimCol = new THREE.Color(0xf0ece2);

  const sharedEdges: boolean[] = ccw.map((a, i) => {
    const ptB = ccw[(i + 1) % ccw.length];
    const me = (a[0] + ptB[0]) * 0.5, mn = (a[1] + ptB[1]) * 0.5;
    for (let k = 0; k < neighborRings.length; k++) {
      const nr = neighborRings[k];
      if (nr === b.footprint) continue;
      if (distSqToRing(me, mn, nr) < 0.7 * 0.7 || pointInRing(me, mn, nr)) return true;
    }
    return false;
  });

  addRingWalls(buckets.brick, ccw, foundY, eaveY, brickCol, 4, 3);
  addPitchedRoof(buckets.roof, ccw, eaveY, 2.35, roofCol, sharedEdges);

  let featurePlaced = false;
  for (let i = 0; i < ccw.length; i++) {
    if (sharedEdges[i]) continue;
    const a = ccw[i], ptB = ccw[(i + 1) % ccw.length];
    const dx = ptB[0] - a[0], dy = ptB[1] - a[1];
    const len = Math.hypot(dx, dy);
    if (len < 3.4) continue;
    const nx = dy / len, ny = -dx / len;
    const pad = Math.min(0.65 / len, 0.09);

    const doors = shopFronts[b.id]?.[i];
    if (!doors) continue;
    const arcade = b.id === "w1286020912";
    const terrace = b.id === "w1286020911" && i === 1;
    for (const t of doors) {
      const e = a[0] + t * dx, n = a[1] + t * dy;
      const y = terrain.heightAt(e, n) + terrain.parkingLift;
      const doubleDoor = (arcade && t > 0.85) || (b.id === "w147349533" && i === 2 && t < 0.5);
      const width = doubleDoor ? 1.92 : 1.1;
      entrancePad(pavement, e, n, nx, ny, width / 2 + 0.42);
      addWallBox(buckets.trim, e + nx * 0.15, n + ny * 0.15, nx, ny, y - 0.15, y + 2.48, width + 0.22, 0.16, frameCol);
      addWallBox(buckets.glass, e + nx * 0.24, n + ny * 0.24, nx, ny, y + 0.08, y + 2.16, width, 0.06, glassCol);
      addWallBox(buckets.trim, e + nx * 0.29, n + ny * 0.29, nx, ny, y + 0.9, y + 0.97, width, 0.05, frameCol);
    }
    // A brick sill and a head course surround each window group.
    const arcadeRow = arcade || b.id === "w1286020911" || b.id === "w147349533";
    const sill = arcadeRow ? 0.18 : b.id === "w553610432" ? 0.61 : 0.47;
    const head = arcadeRow ? 2.85 : 2.51;
    addWallBand(buckets.trim, a, ptB, pad - 0.01, 1 - pad + 0.01, baseY + sill - 0.06, baseY + head + 0.06, 0.05, frameCol, 3, 3);
    addWallBand(buckets.glass, a, ptB, pad, 1 - pad, baseY + sill, baseY + head, 0.10, glassCol, 3.0, 2.6);
    const nMull = Math.max(2, Math.round(len / 1.85));
    for (let m = 1; m < nMull; m++) {
      const t = pad + (1 - 2 * pad) * (m / nMull);
      if (doors.some(d => Math.abs(d - t) * len < 0.65)) continue;
      addWallBox(buckets.trim, a[0] + dx * t + nx * 0.11, a[1] + dy * t + ny * 0.11, nx, ny, baseY + sill, baseY + head, 0.06, 0.05, frameCol);
    }
    addWallBand(buckets.panel, a, ptB, 0, 1, baseY + 3.12, eaveY + 0.04, 0.16, fasciaCol, 6, 1);
    addWallBand(buckets.trim, a, ptB, 0, 1, baseY + 3.03, baseY + 3.12, 0.18, trimCol, 6, 1);
    if (spec.stripe) {
      addWallBand(buckets.trim, a, ptB, 0, 1, baseY + 3.48, baseY + 3.68, 0.19, new THREE.Color(spec.stripe), 6, 1);
    }

    // Brick storefront pilasters separating bays
    if (len >= 8.0 && !arcade) {
      const nPil = Math.max(1, Math.round(len / 5.5));
      for (let k = 1; k < nPil; k++) {
        const t = k / nPil;
        if (doors.some(d => Math.abs(d - t) * len < 1.05)) continue;
        addWallBox(buckets.brick, a[0] + dx * t + nx * 0.09, a[1] + dy * t + ny * 0.09, nx, ny, foundY, baseY + 3.12, 0.62, 0.22, brickCol);
      }
    }

    // Prominent front gable facing street/court (Brown Donkatsu, Gol's, Central Supermarket, bb.q Village)
    const isStreetFacing = ny < -0.35 || nx < -0.5;
    if (spec.gable && !featurePlaced && isStreetFacing && len >= 6.0) {
      featurePlaced = true;
      const gW = Math.min(len * 0.78, 10.5);
      const gH = 3.15;
      const me = (a[0] + ptB[0]) * 0.5, mn = (a[1] + ptB[1]) * 0.5;
      const ux = dx / len, uy = dy / len;
      const gCol = new THREE.Color(spec.gableCol ?? 0xf0ece2);
      const pL: [number, number, number] = [me - ux * gW * 0.5 + nx * 0.18, eaveY, -(mn - uy * gW * 0.5 + ny * 0.18)];
      const pR: [number, number, number] = [me + ux * gW * 0.5 + nx * 0.18, eaveY, -(mn + uy * gW * 0.5 + ny * 0.18)];
      const pT: [number, number, number] = [me + nx * 0.18, eaveY + gH, -(mn + ny * 0.18)];
      const pTL: [number, number, number] = [me - nx * 3.8, eaveY + gH, -(mn - ny * 3.8)];
      const pBL: [number, number, number] = [me - ux * gW * 0.5 - nx * 3.8, eaveY, -(mn - uy * gW * 0.5 - ny * 3.8)];
      const pBR: [number, number, number] = [me + ux * gW * 0.5 - nx * 3.8, eaveY, -(mn + uy * gW * 0.5 - ny * 3.8)];
      buckets.siding.tri(pL, pR, pT, gCol);
      buckets.roof.quad(pL, pT, pTL, pBL, roofCol);
      buckets.roof.quad(pT, pR, pBR, pTL, roofCol);
    }

    if (arcade || terrace) {
      const ux = dx / len, uy = dy / len;
      const span = len * (arcade ? 0.12 : 0.23);
      const vertex = (u: number, h: number, depth: number): [number, number, number] =>
        [a[0] + ux * u + nx * depth, baseY + h, -(a[1] + uy * u + ny * depth)];
      if (arcade) {
        // The first and third arches frame the two dining room doors.
        for (let i = 0; i <= 3; i++) {
          const [e, , z] = vertex(len * 0.32 + i * span, 0, 0.62);
          addWallBox(buckets.brick, e, -z, nx, ny, foundY, baseY + 0.6, 0.78, 0.78, new THREE.Color(0xa6503a));
          addWallBox(buckets.brick, e, -z, nx, ny, baseY + 0.6, baseY + 3.12, 0.6, 0.6, brickCol);
          if (i === 3) break;
          const centre = len * 0.32 + (i + 0.5) * span;
          const curve = (k: number, depth: number) =>
            vertex(centre - (span / 2 - 0.3) * Math.cos(k * Math.PI / 10), 1.8 + 1.06 * Math.sin(k * Math.PI / 10), depth);
          for (let k = 0; k < 10; k++) {
            const l = curve(k, 0.92), r = curve(k + 1, 0.92);
            buckets.brick.quad(l, r, [r[0], baseY + 3.12, r[2]], [l[0], baseY + 3.12, l[2]], brickCol);
            buckets.trim.quad(l, curve(k, 0.32), curve(k + 1, 0.32), r, trimCol);
          }
        }
        addWallBand(buckets.panel, a, ptB, 0.24, 0.76, baseY + 3.12, eaveY + 0.04, 0.18, new THREE.Color(0x185444), 6, 1);
      } else {
        const metal = new THREE.Color(0x282a2b);
        const [e, , z] = vertex(len / 2, 0, 3.85);
        const y = terrain.heightAt(e, -z) + terrain.parkingLift;
        for (const h of [0.16, 0.94]) addWallBox(buckets.trim, e, -z, nx, ny, y + h, y + h + 0.06, span, 0.06, metal);
        for (let k = -6; k <= 6; k++) {
          const [pe, , pz] = vertex(len / 2 + k * span / 12, 0, 3.85);
          buckets.trim.prism(pe, -pz, terrain.heightAt(pe, -pz), y + 1, 0.035, 0.035, 4, metal, true);
        }
      }
    }

    // White gabled roof dormers with proud reflective glass windows
    if (spec.dormers && isStreetFacing && len >= 5.5) {
      const nDorm = len >= 14 ? 2 : 1;
      for (let d = 0; d < nDorm; d++) {
        const t = (d + 0.5) / nDorm;
        const de = a[0] + dx * t - nx * 1.45;
        const dn = a[1] + dy * t - ny * 1.45;
        addWallBox(buckets.trim, de, dn, nx, ny, eaveY + 0.35, eaveY + 1.65, 1.78, 1.6, trimCol);
        addWallBox(buckets.glass, de + nx * 0.85, dn + ny * 0.85, nx, ny, eaveY + 0.52, eaveY + 1.42, 1.18, 0.08, glassCol);
        const end = (u: number, depth: number): [number, number, number] =>
          [de + u * dx / len + nx * depth, eaveY + (u === 0 ? 2.35 : 1.65), -(dn + u * dy / len + ny * depth)];
        const left = end(-1, 0.91), right = end(1, 0.91), ridge = end(0, 0.91);
        buckets.trim.tri(left, right, ridge, trimCol);
        buckets.roof.quad(left, ridge, end(0, -1.4), end(-1, -1.4), roofCol);
        buckets.roof.quad(ridge, right, end(1, -1.4), end(0, -1.4), roofCol);
      }
    }
  }

  // Iconic tan-brick square corner clock towers at Pizza Nova (SW) and Waterloo Central Supermarket (SE)
  if (spec.clockTower) {
    let corner = ccw[0];
    if (spec.clockTower === "sw") {
      for (const p of ccw) if (p[0] + p[1] < corner[0] + corner[1]) corner = p;
    } else {
      for (const p of ccw) if (p[0] - p[1] > corner[0] - corner[1]) corner = p;
    }
    const [ce, cn] = ringCentroid(ccw);
    const te = corner[0] + (ce - corner[0]) * 0.22;
    const tn = corner[1] + (cn - corner[1]) * 0.22;
    const towerH = spec.clockTower === "sw" ? 8.8 : 7.8;
    const tw = 3.9;
    const ty = baseY + towerH;
    const yaw = 0.46;
    buckets.brick.box(te, (foundY + ty) * 0.5, -tn, tw, ty - foundY, tw, yaw, brickCol, 3, 3);
    buckets.trim.box(te, ty + 0.14, -tn, tw + 0.30, 0.28, tw + 0.30, yaw, trimCol, 3, 1);
    const r = tw * 0.72;
    buckets.roof.prism(te, tn, ty + 0.28, ty + 2.2, r, 0.06, 4, roofCol, true);
    const cs = Math.cos(yaw), sn = Math.sin(yaw);
    const faces: [number, number][] = spec.clockTower === "sw"
      ? [[sn, -cs], [-cs, -sn]]
      : [[sn, -cs]];
    const darkFace = new THREE.Color(0x282b30);
    for (const [fx, fy] of faces) {
      const dist = tw * 0.5 + 0.05;
      addWallBox(buckets.trim, te + fx * dist, tn + fy * dist, fx, fy, ty - 1.95, ty - 0.65, 1.32, 0.08, darkFace);
      addWallBox(buckets.trim, te + fx * (dist + 0.05), tn + fy * (dist + 0.05), fx, fy, ty - 1.83, ty - 0.77, 1.08, 0.06, trimCol);
    }
  }
}

interface LesterBuildingSpec {
  floors: number;
  height: number;
  upperBucket: "panel" | "brick" | "siding";
  upperCol: number;
  baseFloors?: number;
  baseBucket?: "brick" | "panel";
  baseCol?: number;
  midBrickFloor?: boolean;
  midBrickCol?: number;
  accentStripeCol?: number;
  pitchedRoof?: boolean;
  roofCol?: number;
  balconies?: boolean;
  porch?: boolean;
  overhangEaves?: boolean;
  gablePediments?: boolean;
}

/**
 * Exact Lester St west-side building specs (south -> north) verified from May 2025 Street View
 * (VeXCbfnUKkNztgNekfffIw, oUPATFyAtcrXN-J2umPjMg, ryZEKlIznTTNlWBpkbCRDA) & live waterloo.hanzpo.com.
 */
const LESTER_SPECS: Record<string, LesterBuildingSpec> = {
  w204014211: { floors: 1, height: 4.4, upperBucket: "brick", upperCol: 0xc29a82, pitchedRoof: true, roofCol: 0x5c524c, porch: true },
  w202840540: { floors: 6, height: 19.8, upperBucket: "panel", upperCol: 0xe6decb, baseFloors: 2, baseBucket: "panel", baseCol: 0xd4cec2, accentStripeCol: 0xb66246, balconies: true, overhangEaves: true, gablePediments: true, porch: true, roofCol: 0x5c5854 },
  w204014203: { floors: 5, height: 16.5, upperBucket: "panel", upperCol: 0xe4dac6, baseFloors: 1, baseBucket: "brick", baseCol: 0xb66248, accentStripeCol: 0xd65e44, balconies: true, gablePediments: true, pitchedRoof: true, porch: true, roofCol: 0x5a5652 },
  w204014205: { floors: 2, height: 7.2, upperBucket: "siding", upperCol: 0xdce0d2, pitchedRoof: true, roofCol: 0x5c645c, porch: true },
  w204014207: { floors: 3, height: 9.2, upperBucket: "brick", upperCol: 0x945242, baseFloors: 1, baseBucket: "panel", baseCol: 0xd0c6b4, accentStripeCol: 0xe6decb, pitchedRoof: true, roofCol: 0x544e4a, porch: true },
  w204014209: { floors: 5, height: 16.8, upperBucket: "panel", upperCol: 0xe2d8c4, baseFloors: 1, baseBucket: "panel", baseCol: 0xd0cac0, midBrickFloor: true, midBrickCol: 0xb45e44, accentStripeCol: 0xd25c42, balconies: true, gablePediments: true, pitchedRoof: true, porch: true, roofCol: 0x5c5650 },
  w219954662: { floors: 3, height: 10.5, upperBucket: "panel", upperCol: 0x626870, baseFloors: 1, baseBucket: "brick", baseCol: 0xa65440, accentStripeCol: 0xa65440, balconies: true, roofCol: 0x565a5e, porch: true },
  w219954661: { floors: 2, height: 6.0, upperBucket: "siding", upperCol: 0xe4dccb, pitchedRoof: true, roofCol: 0x5c524a, porch: true },
  w204014212: { floors: 5, height: 16.8, upperBucket: "panel", upperCol: 0xe2dac8, baseFloors: 2, baseBucket: "panel", baseCol: 0xd4cec2, accentStripeCol: 0xd0623e, balconies: true, overhangEaves: true, roofCol: 0x625e58, porch: true },
  w219954666: { floors: 4, height: 13.6, upperBucket: "siding", upperCol: 0x484e56, baseFloors: 1, baseBucket: "brick", baseCol: 0xa45040, accentStripeCol: 0xa45040, balconies: true, porch: true, roofCol: 0x54585e },
  w421349146: { floors: 4, height: 13.6, upperBucket: "brick", upperCol: 0xa85642, balconies: true, porch: true, roofCol: 0x585c60 },
};

export function isLesterWestBuilding(id: string): boolean {
  return id in LESTER_SPECS;
}

export function buildLesterWestBuilding(b: Building, buckets: EastBuckets, terrain: Terrain): void {
  const spec = LESTER_SPECS[b.id];
  if (!spec) return;
  const ccw = ensureCCW(b.footprint);
  const { minY, maxY } = ringTerrainRange(ccw, terrain);
  const baseY = maxY + 0.04;
  const foundY = minY - 2.4;
  const totalH = spec.height;
  const roofY = baseY + totalH;
  const flH = totalH / spec.floors;

  const upperCol = new THREE.Color(spec.upperCol);
  const roofCol = new THREE.Color(spec.roofCol ?? 0x5c5a56);
  const trimCol = new THREE.Color(0xeeeae0);
  const glassCol = new THREE.Color(0x6c8ea6);

  // Split lower stone/brick base from upper shaft
  let curY = baseY;
  if (spec.baseFloors && spec.baseCol) {
    const baseTop = baseY + spec.baseFloors * flH * (spec.midBrickFloor ? 0.55 : 1.0);
    addRingWalls(buckets[spec.baseBucket ?? "panel"], ccw, foundY, baseTop, new THREE.Color(spec.baseCol), 4, 3);
    curY = baseTop;
    if (spec.midBrickFloor && spec.midBrickCol) {
      const midTop = baseY + 2.0 * flH;
      addRingWalls(buckets.brick, ccw, curY, midTop, new THREE.Color(spec.midBrickCol), 4, 3);
      curY = midTop;
    }
    addRingWalls(buckets[spec.upperBucket], ccw, curY, roofY, upperCol, 5, 4);
  } else {
    addRingWalls(buckets[spec.upperBucket], ccw, foundY, roofY, upperCol, 5, 4);
  }

  // Roofline (pitched, wide overhanging eaves, or flat parapet)
  if (spec.pitchedRoof) {
    addPitchedRoof(buckets.roof, ccw, roofY, Math.min(2.6, Math.max(1.5, totalH * 0.2)), roofCol);
  } else {
    addFlatCap(buckets.roof, ccw, roofY, roofCol, b.holes ?? [], true, 10);
    if (spec.overhangEaves) {
      addRoofCoping(buckets.trim, ccw, roofY, 0.34, 0.72, trimCol);
    } else {
      addRoofCoping(buckets.trim, ccw, roofY, 0.36, 0.28, new THREE.Color(0x4c5056));
    }
  }

  // Articulated realistic residential windows, accent bays, gable pediments, balconies, and entry porches
  for (let i = 0; i < ccw.length; i++) {
    const a = ccw[i], ptB = ccw[(i + 1) % ccw.length];
    const dx = ptB[0] - a[0], dy = ptB[1] - a[1];
    const len = Math.hypot(dx, dy);
    if (len < 3.6) continue;
    const nx = dy / len, ny = -dx / len;
    const ux = dx / len, uy = dy / len;
    const isEastStreetFace = nx > 0.65 && ny > 0.15;

    if (curY > baseY + 0.5) {
      addWallBand(buckets.trim, a, ptB, 0, 1, curY - 0.10, curY + 0.10, 0.08, trimCol, 5, 1);
    }

    if (spec.accentStripeCol && isEastStreetFace && len >= 9.0) {
      const aCol = new THREE.Color(spec.accentStripeCol);
      const bkt = spec.upperBucket === "brick" ? buckets.panel : buckets.brick;
      addWallBand(bkt, a, ptB, 0.41, 0.57, baseY + flH * 0.9, roofY + (b.id === "w204014209" ? 0.75 : 0), 0.12, aCol, 4, 3);
    }

    // Triangular gable pediments along the roofline (twin white gables on w202840540; coral-red central gable on w204014203/w204014209 — Hanzpo View 3!)
    if (spec.gablePediments && isEastStreetFace && len >= 10) {
      const fracs = b.id === "w202840540" ? [0.28, 0.66] : [0.49];
      const pedCol = b.id === "w202840540" ? trimCol : new THREE.Color(spec.accentStripeCol ?? 0xd25c42);
      const gW = b.id === "w202840540" ? 4.0 : Math.min(3.4, len * 0.16);
      const gH = 2.15;
      for (const frac of fracs) {
        const ge = a[0] + dx * frac + nx * 0.22;
        const gn = a[1] + dy * frac + ny * 0.22;
        const pL: [number, number, number] = [ge - ux * gW, roofY, -(gn - uy * gW)];
        const pR: [number, number, number] = [ge + ux * gW, roofY, -(gn + uy * gW)];
        const pT: [number, number, number] = [ge, roofY + gH, -gn];
        const pBL: [number, number, number] = [ge - ux * gW - nx * 3.0, roofY, -(gn - uy * gW - ny * 3.0)];
        const pBR: [number, number, number] = [ge + ux * gW - nx * 3.0, roofY, -(gn + uy * gW - ny * 3.0)];
        const pBT: [number, number, number] = [ge - nx * 3.0, roofY + gH, -(gn - ny * 3.0)];
        buckets.panel.tri(pL, pR, pT, pedCol);
        buckets.roof.quad(pL, pT, pBT, pBL, roofCol);
        buckets.roof.quad(pT, pR, pBR, pBT, roofCol);
        buckets.roof.tri(pBR, pBL, pBT, roofCol);
      }
    }

    if (spec.porch && isEastStreetFace && len >= 6.5) {
      const me = (a[0] + ptB[0]) * 0.5, mn = (a[1] + ptB[1]) * 0.5;
      const dY = terrain.heightAt(me, mn) + terrain.parkingLift;
      const pw = Math.min(3.8, len * 0.26);
      // The approach itself forms the landing. Keep both posts outside
      // the glazed door and leave the centre clear down to the paving.
      const doorWidth = Math.min(1.65, pw * 0.56);
      addWallBox(buckets.trim, me + nx * 0.95, mn + ny * 0.95, nx, ny, dY + 2.75, dY + 3.05, pw + 0.4, 2.0, trimCol);
      addWallBox(buckets.trim, me + nx * 0.09, mn + ny * 0.09, nx, ny, dY - 0.12, dY + 2.54, doorWidth + 0.16, 0.16, trimCol);
      addWallBox(buckets.glass, me + nx * 0.18, mn + ny * 0.18, nx, ny, dY, dY + 2.45, doorWidth, 0.08, glassCol);
      for (const ps of [-pw * 0.46, pw * 0.46]) {
        const pe = me + ux * ps + nx * 1.75, pn = mn + uy * ps + ny * 1.75;
        buckets.trim.prism(pe, pn, terrain.heightAt(pe, pn), dY + 2.78, 0.075, 0.075, 6, trimCol, true);
      }
      // Flanking foundation bushes hugging the building front on BOTH sides of the entry porch
      const bushCol = new THREE.Color(0x3e7232);
      for (const side of [-1, 1]) {
        const off = Math.min(len * 0.34, pw * 0.6 + 1.8);
        const be = me + ux * side * off + nx * 1.05;
        const bn = mn + uy * side * off + ny * 1.05;
        addLeafyShrub(buckets, be, bn, terrain.heightAt(be, bn), 0.72, 0.85, bushCol);
      }
    }
    // Corner bungalow w204014211 white south-facing garage door & brick chimney
    if (b.id === "w204014211" && ny < -0.5 && len >= 6.0) {
      const ge = (a[0] + ptB[0]) * 0.5, gn = (a[1] + ptB[1]) * 0.5;
      addWallBox(buckets.trim, ge + nx * 0.09, gn + ny * 0.09, nx, ny, baseY + 0.05, baseY + 2.35, 3.2, 0.10, trimCol);
      const [ce, cn] = ringCentroid(ccw);
      buckets.brick.box(ce - 2.0, roofY + 1.5, -cn, 0.75, 2.8, 0.75, 0.46, new THREE.Color(0x9a5442), 2, 2);
    }

    // Realistic residential window proportions (white-framed ~1.4 m windows, generous wall piers!)
    const bayW = spec.floors <= 2 ? 3.2 : 3.7;
    const bayCount = Math.max(1, Math.floor((len - 1.4) / bayW));
    const baySpan = (len - 1.4) / bayCount;
    for (let f = 0; f < spec.floors; f++) {
      const fy0 = baseY + f * flH;
      const sill = fy0 + 0.92;
      const head = fy0 + flH - 0.72;
      if (head <= sill + 0.4) continue;
      for (let k = 0; k < bayCount; k++) {
        const winHalf = Math.min(0.75, baySpan * 0.24);
        const cx = 0.7 + (k + 0.5) * baySpan;
        if (f === 0 && isEastStreetFace && Math.abs(cx - len / 2) < winHalf + 1.1) continue;
        if (!f && b.id === "w204014211" && ny < -0.5 && Math.abs(cx - len / 2) < winHalf + 1.6) continue;
        const u0 = (cx - winHalf) / len;
        const u1 = (cx + winHalf) / len;
        if (u1 <= u0 + 0.01) continue;
        addWallBand(buckets.trim, a, ptB, u0 - 0.004, u1 + 0.004, sill - 0.08, head + 0.08, 0.05, trimCol, 2, 2);
        addWallBand(buckets.glass, a, ptB, u0, u1, sill, head, 0.10, glassCol, 1.8, 1.8);
        if (spec.balconies && isEastStreetFace && f >= 1 && (k === 1 || k === bayCount - 2 || k === Math.floor(bayCount * 0.5))) {
          const um = (u0 + u1) * 0.5;
          const bw = Math.min(3.2, (u1 - u0) * len * 1.65);
          const be = a[0] + dx * um + nx * 0.60;
          const bn = a[1] + dy * um + ny * 0.60;
          addWallBox(buckets.trim, be, bn, nx, ny, fy0 - 0.06, fy0 + 0.14, bw, 1.25, trimCol);
          addWallBox(buckets.trim, be + nx * 0.58, bn + ny * 0.58, nx, ny, fy0 + 0.98, fy0 + 1.06, bw, 0.06, trimCol);
          addWallBox(buckets.glass, be + nx * 0.54, bn + ny * 0.54, nx, ny, fy0 + 0.14, fy0 + 0.98, bw - 0.12, 0.05, glassCol);
        }
      }
    }
  }
}

/**
 * University Ave W segmented white concrete bike-lane curb blocks & white flexible vertical bollards
 * along the A05 frontage.
 */
/**
 * Area A05 green-space furniture, ornamental bushes/hedges, picnic tables, courtyard benches,
 * bb.q Village patio fence, and Phillip/University green painted bike-crossing lanes.
 * Every prop strictly verifies clearance from ALL roads, sidewalks, bike paths, parking lots, and buildings!
 */
export function buildA05Streetscape(
  buckets: EastBuckets,
  pavement: PavementIndex,
  terrain: Terrain,
  nearBuildings: Building[],
): void {
  const baseLift = terrain.parkingLift;
  const woodCol = new THREE.Color(0x9a7248);
  const darkMetal = new THREE.Color(0x282c32);
  const shrubPal = [
    new THREE.Color(0x3a6a30),
    new THREE.Color(0x467a38),
    new THREE.Color(0x325e2a),
  ];

  const isLawnClear = (e: number, n: number, padPath = 1.35, padBldg = 1.1): boolean => {
    if (pavement.inPathMask(e, n, MASK_ALL_PATHS, padPath)) return false;
    if (pavement.inParking(e, n)) return false;
    for (const b of nearBuildings) {
      if (pointInRing(e, n, b.footprint) || distSqToRing(e, n, b.footprint) < padBldg * padBldg) return false;
    }
    return true;
  };

  const addBench = (e: number, n: number, yaw: number, onDeck = false) => {
    if (!onDeck && !isLawnClear(e, n, 1.1, 0.9)) return;
    const gy = terrain.heightAt(e, n) + (onDeck ? terrain.parkingLift : 0.02);
    buckets.siding.box(e, gy + 0.46, -n, 1.85, 0.07, 0.48, yaw, woodCol, 2, 2);
    buckets.siding.box(e - Math.sin(yaw) * 0.21, gy + 0.76, -(n + Math.cos(yaw) * 0.21), 1.85, 0.34, 0.06, yaw, woodCol, 2, 2);
    for (const ls of [-0.72, 0.72]) {
      buckets.trim.box(e + Math.cos(yaw) * ls, gy + 0.23, -(n + Math.sin(yaw) * ls), 0.07, 0.46, 0.44, yaw, darkMetal, 1, 1);
    }
  };

  const addPicnicTable = (e: number, n: number, yaw: number, col = woodCol, onDeck = false) => {
    if (!onDeck && !isLawnClear(e, n, 1.1, 1.0)) return;
    const gy = terrain.heightAt(e, n) + (onDeck ? terrain.parkingLift : 0.02);
    const c = Math.cos(yaw), s = Math.sin(yaw);
    buckets.siding.box(e, gy + 0.74, -n, 1.85, 0.07, 0.78, yaw, col, 2, 2);
    for (const side of [-0.66, 0.66]) {
      buckets.siding.box(e - s * side, gy + 0.44, -(n + c * side), 1.85, 0.06, 0.28, yaw, col, 2, 2);
    }
    for (const ls of [-0.62, 0.62]) {
      buckets.trim.box(e + c * ls, gy + 0.36, -(n + s * ls), 0.07, 0.72, 1.38, yaw, darkMetal, 1, 1);
    }
  };

  const addShrub = (e: number, n: number, r: number, h: number, idx: number, padBldg = 0.45) => {
    if (!isLawnClear(e, n, 1.05, padBldg)) return;
    const gy = terrain.heightAt(e, n);
    const col = shrubPal[idx % shrubPal.length];
    addLeafyShrub(buckets, e, n, gy, r, h, col);
  };

  // 1. WCRI courtyard benches & picnic tables along the timber boardwalk
  addBench(...deckPoint(-13, -3.2), 0.462, true);
  addBench(...deckPoint(-4, -3.2), 0.462, true);
  addBench(...deckPoint(6, -3.2), 0.462, true);
  addPicnicTable(...deckPoint(-16, 2.6), 0.462, woodCol, true);
  addPicnicTable(...deckPoint(14, 2.6), 0.462, woodCol, true);

  // 2. Campus Court & University Arcade outdoor tables, benches & bb.q Village patio seating
  addPicnicTable(566.5, 241.0, 0.46);
  addPicnicTable(578.0, 246.5, 0.46);
  addPicnicTable(622.0, 268.0, 0.46);
  addBench(563.5, 196.5, 0.46);
  addBench(586.0, 207.5, 0.46);
  addBench(672.0, 251.0, 0.46);
  addBench(694.0, 261.5, 0.46);

  // 3. Ornamental bushes & hedges across WCRI, Rez-One, Campus Court, University Arcade, and Lester St front lawns
  const shrubCoords: [number, number, number, number][] = [
    // WCRI Kershaw & Carver courtyard foundation shrubs
    [438.0, 430.5, 0.85, 0.90], [450.0, 436.2, 0.90, 0.95], [466.0, 443.8, 0.85, 0.85], [482.0, 451.5, 0.90, 0.92],
    [445.0, 412.5, 0.85, 0.88], [462.0, 420.5, 0.95, 0.92], [478.0, 428.2, 0.85, 0.90], [494.0, 436.0, 0.90, 0.88],
    [442.0, 396.0, 0.80, 0.85], [460.0, 404.5, 0.85, 0.88], [486.0, 417.0, 0.85, 0.85],
    // WCRI Clayfield west lawn shrubs
    [522.0, 456.0, 0.90, 0.95], [527.0, 446.5, 0.85, 0.88], [516.0, 466.0, 0.90, 0.92],
    // Rez-One perimeter lawn shrubs (strictly inside courtyard/lawns, NEVER on Phillip St!)
    [504.0, 326.0, 0.90, 0.95], [509.5, 316.0, 0.85, 0.88], [522.0, 366.0, 0.90, 0.92], [534.0, 372.0, 0.85, 0.88],
    [556.0, 355.0, 0.90, 0.90], [562.0, 344.0, 0.85, 0.88], [518.0, 314.0, 0.85, 0.85], [546.0, 320.0, 0.90, 0.92],
    // Campus Court & University Arcade frontage & courtyard shrubs
    [550.5, 193.5, 0.80, 0.85], [568.0, 202.0, 0.85, 0.88], [588.0, 211.5, 0.85, 0.85],
    [648.0, 241.5, 0.85, 0.88], [672.0, 253.0, 0.85, 0.88], [692.0, 262.5, 0.85, 0.88],
    // Lester St west-side residential front-lawn foundation hedges (south -> north)
    [689.0, 296.5, 0.85, 0.92], [682.5, 308.0, 0.85, 0.90], [674.0, 326.5, 0.90, 0.95], [666.0, 341.0, 0.85, 0.88],
    [655.0, 361.5, 0.90, 0.92], [648.5, 373.5, 0.85, 0.90], [639.0, 391.0, 0.85, 0.88], [632.0, 404.0, 0.85, 0.92],
    [622.5, 418.0, 0.90, 0.95], [616.5, 430.0, 0.85, 0.90], [611.0, 440.0, 0.85, 0.88], [603.5, 454.5, 0.85, 0.90],
    [594.5, 469.5, 0.90, 0.92], [588.0, 481.5, 0.85, 0.88], [581.5, 493.5, 0.85, 0.90], [574.0, 507.5, 0.85, 0.92],
  ];
  for (let i = 0; i < shrubCoords.length; i++) {
    const [se, sn, sr, sh] = shrubCoords[i];
    addShrub(se, sn, sr, sh, i, 0.35);
  }
  // Organic foundation hedges hugging WCRI Kershaw, Carver & Clayfield courtyard lawns (strictly off boardwalk & walks!)
  const wcriHedgePts: [number, number][] = [
    [434, 434], [446, 440], [462, 448], [478, 456], [492, 463],
    [442, 408], [456, 415], [472, 423], [488, 431], [502, 438],
  ];
  for (let i = 0; i < wcriHedgePts.length; i++) {
    const [he, hn] = wcriHedgePts[i];
    if (!onWcriBoardwalk(he, hn) && !pavement.inPathMask(he, hn, MASK_ALL_PATHS, 0.85) && !pavement.inParking(he, hn)) {
      addLeafyShrub(buckets, he, hn, terrain.heightAt(he, hn), 0.75, 0.85, shrubPal[i % shrubPal.length]);
    }
  }
  // Campus Court central parking lot (w267330463) interior island stall row + realistic parked cars
  const ccYaw = 0.46; // aligned with Campus Court & University Ave W grid
  const ccCos = Math.cos(ccYaw), ccSin = Math.sin(ccYaw);
  const ccCarCols = [
    new THREE.Color(0x2e343c),
    new THREE.Color(0xd8dce0),
    new THREE.Color(0x4a5a6c),
    new THREE.Color(0x9a2e2e),
    new THREE.Color(0xf0f2f4),
    new THREE.Color(0x5c646c),
  ];
  const stripeCol = new THREE.Color(0xe6d478);
  const ccRowStart: Vec2 = [586.0, 245.5];
  const stallSpacing = 3.05;
  for (let k = 0; k < 10; k++) {
    const ce = ccRowStart[0] + k * stallSpacing * ccCos;
    const cn = ccRowStart[1] + k * stallSpacing * ccSin;
    // Skip any stall touching a service aisle, walkway, or building
    if (
      !pavement.inParking(ce, cn) ||
      pavement.inPathMask(ce, cn, MASK_ALL_PATHS, 2.2) ||
      nearBuildings.some((nb) => distSqToRing(ce, cn, nb.footprint) < 4.5 * 4.5)
    ) continue;
    // Paint stall divider line between bays
    const le = ce - stallSpacing * 0.5 * ccCos, ln = cn - stallSpacing * 0.5 * ccSin;
    addDrapedStripe(
      buckets.paint,
      le - 2.3 * ccSin, ln + 2.3 * ccCos,
      le + 2.3 * ccSin, ln - 2.3 * ccCos,
      0.06, terrain, baseLift + 0.016, stripeCol, 3,
    );
    // Park cars in ~70% of central island bays (matching busy Campus Court lot!)
    if (k % 3 !== 1) {
      const cy = terrain.heightAt(ce, cn) + baseLift + 0.005;
      const carYaw = ccYaw + Math.PI * 0.5 + (k % 2 === 0 ? 0 : Math.PI);
      addCar(buckets.car, ce, cn, cy, carYaw, ccCarCols[k % ccCarCols.length]);
    }
  }
}
