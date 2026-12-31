import type { Vec2 } from "@wc/shared";
import { e5Point } from "./a02Access";
import { waterlooIsland } from "./a02Access";
import { a05Refuges, CLAYFIELD_DECK, GALLERY_RING } from "./a05Site";
import { SeagramStop } from "./a10Site";
import { stepBox, type StepSurface } from "./stepSurfaces";
import type { Terrain } from "./terrain";

/** Fit an exact planar function `y = y0 + de*(e-ox) + dn*(n-on)` over a polygon given vertex heights `ys`. */
function fitPlaneHeights(ring: Vec2[], ys: number[]): StepSurface {
  let minY = Infinity, maxY = -Infinity;
  for (const y of ys) {
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }
  const box = stepBox(ring);
  if (maxY - minY < 1e-6) return { k: "f", ring, y: ys[0], box };

  // Find three maximally non-collinear vertices on `ring` to solve exact plane equation.
  let bestArea = 0, ia = 0, ib = 1, ic = 2;
  for (let i = 0; i < ring.length; i++) {
    for (let j = i + 1; j < ring.length; j++) {
      for (let k = j + 1; k < ring.length; k++) {
        const area = Math.abs(
          (ring[j][0] - ring[i][0]) * (ring[k][1] - ring[i][1]) -
          (ring[k][0] - ring[i][0]) * (ring[j][1] - ring[i][1]),
        );
        if (area > bestArea) {
          bestArea = area;
          ia = i; ib = j; ic = k;
        }
      }
    }
  }
  const [ox, on] = ring[ia];
  const y0 = ys[ia];
  const dx1 = ring[ib][0] - ox, dn1 = ring[ib][1] - on, dy1 = ys[ib] - y0;
  const dx2 = ring[ic][0] - ox, dn2 = ring[ic][1] - on, dy2 = ys[ic] - y0;
  const det = dx1 * dn2 - dx2 * dn1;
  if (Math.abs(det) < 1e-10) return { k: "f", ring, y: (minY + maxY) * 0.5, box };
  const de = (dy1 * dn2 - dy2 * dn1) / det;
  const dn = (dx1 * dy2 - dx2 * dy1) / det;
  return { k: "p", ring, ox, on, y0, de, dn, minY, maxY, box };
}

function fitPlane(ring: Vec2[], level: (e: number, n: number) => number): StepSurface {
  return fitPlaneHeights(ring, ring.map(([e, n]) => level(e, n)));
}

/**
 * Snapshot every step, ramp, platform, gallery deck, and pedestrian refuge on `terrain`
 * into universal `StepSurface` primitives so baked runtime tiles never import zone files.
 */
export function snapshotSteps(terrain: Terrain): StepSurface[] {
  const out: StepSurface[] = [];

  if (terrain.e5Stair) {
    for (const s of terrain.e5Stair.slabs) {
      const ring: Vec2[] = [
        e5Point(s.start, s.left),
        e5Point(s.end, s.left),
        e5Point(s.end, s.right),
        e5Point(s.start, s.right),
      ];
      if (Math.abs(s.y1 - s.y0) < 1e-6) {
        out.push({ k: "f", ring, y: s.y0, box: stepBox(ring) });
      } else {
        out.push(fitPlaneHeights(ring, [s.y0, s.y0, s.y1, s.y1]));
      }
    }
  }

  if (terrain.island) {
    const { south, north, southToe, northToe, width } = waterlooIsland;
    const dx = north[0] - south[0], dn = north[1] - south[1];
    const len = Math.hypot(dx, dn);
    const ux = dx / len, un = dn / len, hw = width / 2;
    const deckRing: Vec2[] = [
      [south[0] - hw * un, south[1] + hw * ux],
      [south[0] + hw * un, south[1] - hw * ux],
      [north[0] + hw * un, north[1] - hw * ux],
      [north[0] - hw * un, north[1] + hw * ux],
    ];
    out.push({ k: "f", ring: deckRing, y: terrain.island.deck, box: stepBox(deckRing) });
    const ends: [Vec2, Vec2][] = [[southToe, south], [northToe, north]];
    for (let i = 0; i < terrain.island.ramps.length; i++) {
      const ramp = terrain.island.ramps[i];
      const [toe, end] = ends[i];
      const run = (end[0] - toe[0]) * ux + (end[1] - toe[1]) * un;
      const dy = terrain.island.deck - ramp.base;
      const minY = Math.min(ramp.base, terrain.island.deck);
      const maxY = Math.max(ramp.base, terrain.island.deck);
      out.push({
        k: "p",
        ring: ramp.outline,
        ox: toe[0],
        on: toe[1],
        y0: ramp.base,
        de: (dy * ux) / run,
        dn: (dy * un) / run,
        minY,
        maxY,
        box: stepBox(ramp.outline),
      });
    }
  }

  if (terrain.seagramStop) {
    const ss = terrain.seagramStop;
    const len = ss.length;
    const u = 56.2 / len, w = -44.8 / len;
    const half = SeagramStop.half, ramp = SeagramStop.ramp, top = SeagramStop.top;
    // Recover exact deck ends [a, b] from the linear deck section s in [top, len].
    const b = ss.level(len, 0);
    const deckAtTop = ss.level(top, 0);
    const a = (deckAtTop - (b * top) / len) / (1 - top / len);
    const l = ss.level(SeagramStop.toe(-half), -half);
    const r = ss.level(SeagramStop.toe(half), half);
    const q = ss.level(len + ramp, 0);
    const corners: Vec2[] = [
      ss.at(SeagramStop.toe(-half), -half),
      ss.at(SeagramStop.toe(half), half),
      ss.at(len + ramp, half),
      ss.at(len + ramp, -half),
    ];
    out.push({
      k: "s",
      from: SeagramStop.from,
      u,
      w,
      half,
      top,
      length: len,
      ramp,
      ends: [a, b],
      toes: [l, r, q],
      box: stepBox(corners),
    });
  }

  if (terrain.a05Steps) {
    for (const r of a05Refuges) {
      for (const ring of r.rings) {
        out.push({ k: "r", ring, lift: terrain.parkingLift + 0.15, box: stepBox(ring) });
      }
    }
    for (const flight of terrain.a05Steps.flights) {
      for (const step of flight.steps) {
        out.push({ k: "f", ring: step.ring, y: step.y, box: stepBox(step.ring), ...(flight.over ? { over: true as const } : {}) });
      }
    }
    out.push({ k: "f", ring: GALLERY_RING, y: CLAYFIELD_DECK, box: stepBox(GALLERY_RING) });
  }

  if (terrain.millar) {
    for (const slab of terrain.millar.slabs) {
      out.push(fitPlane(slab.ring, slab.level));
    }
  }

  return out;
}
