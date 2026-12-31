import * as THREE from "three";
import type { Vec2 } from "@wc/shared";
import { pointInRing } from "./geom2d";
import type { TerrainSurface } from "./runtimeTerrain";

/**
 * Outlines of the 28 verification areas, in pixels of docs/campus_verification_areas.png.
 * Each area is within 0.1 ha of the size listed in README.md. Neighbours share their vertices.
 */
const TRACE: Record<string, Vec2[]> = {
  A01: [[2278,1242],[2457,1057],[2709,946],[2952,1241],[2610,1494]],
  A02: [[1893,843],[2234,650],[2457,1057],[2278,1242],[2082,1081],[1972,958]],
  A03: [[1744,505],[2043,356],[2234,650],[1893,843]],
  A04: [[1593,95],[2576,95],[2317,223],[2043,356],[1744,505]],
  A05: [[2234,650],[2303,674],[2354,674],[2421,628],[2535,629],[2709,946],[2457,1057]],
  A06: [[2043,356],[2317,223],[2481,525],[2535,629],[2421,628],[2354,674],[2303,674],[2234,650]],
  A07: [[2481,525],[2850,338],[3037,285],[3037,1175],[2952,1241],[2709,946],[2535,629]],
  A08: [[2317,223],[2576,95],[3037,95],[3037,285],[2850,338],[2481,525]],
  A09: [[2278,1242],[2610,1494],[2553,1589],[2402,1951],[2022,1947],[2212,1423]],
  A10: [[2610,1494],[2952,1241],[3037,1175],[3037,1951],[2402,1951],[2553,1589]],
  A11: [[2022,1947],[2402,1951],[2401,2458],[1833,2458],[1900,2233]],
  A12: [[2402,1951],[3037,1951],[3037,2458],[2401,2458]],
  A13: [[1589,1478],[1758,1478],[2212,1423],[2022,1947],[1900,2233],[1623,2067],[1589,1677]],
  A14: [[1794,1090],[1879,1093],[1902,1126],[1949,1101],[1957,1026],[1972,958],[2082,1081],[2278,1242],[2212,1423],[1758,1478],[1761,1402],[1798,1341],[1811,1237]],
  A15: [[1296,1071],[1327,948],[1401,940],[1570,957],[1726,1009],[1780,1028],[1794,1090],[1811,1237],[1798,1341],[1761,1402],[1758,1478],[1589,1478],[1501,1288]],
  A16: [[1390,679],[1744,505],[1893,843],[1972,958],[1957,1026],[1949,1101],[1902,1126],[1879,1093],[1794,1090],[1780,1028],[1726,1009],[1570,957],[1401,940],[1327,948],[1296,1071],[1315,869]],
  A17: [[1296,1071],[1501,1288],[1589,1478],[1589,1677],[1623,2067],[1492,1997],[1347,1853],[1122,1586],[1095,1567],[1092,1364]],
  A18: [[794,953],[1390,679],[1315,869],[1296,1071],[1092,1364],[1095,1567],[794,1496]],
  A19: [[272,1215],[794,953],[794,1496],[597,1522],[434,1505],[272,1388]],
  A20: [[272,95],[590,95],[590,513],[794,953],[272,1215]],
  A21: [[590,513],[1034,473],[1260,434],[1390,679],[794,953]],
  A22: [[1099,95],[1593,95],[1744,505],[1390,679],[1260,434]],
  A23: [[590,95],[1099,95],[1260,434],[1034,473],[590,513]],
  A24: [[272,1388],[434,1505],[597,1522],[794,1496],[1095,1567],[1122,1586],[1016,1636],[941,1659],[830,1725],[687,1795],[737,1900],[734,2023],[633,2005],[447,1995],[462,1886],[272,1809]],
  A25: [[272,1809],[462,1886],[447,1995],[633,2005],[734,2023],[778,2062],[739,2108],[758,2198],[795,2311],[864,2458],[272,2458]],
  A26: [[1122,1586],[1347,1853],[1492,1997],[1422,2064],[1350,2106],[1284,2122],[1200,2102],[1075,2053],[934,1984],[778,2062],[734,2023],[737,1900],[687,1795],[830,1725],[941,1659],[1016,1636]],
  A27: [[778,2062],[934,1984],[1075,2053],[1200,2102],[1284,2122],[1350,2106],[1328,2206],[1312,2309],[1356,2405],[1355,2458],[864,2458],[795,2311],[758,2198],[739,2108]],
  A28: [[1623,2067],[1900,2233],[1833,2458],[1355,2458],[1356,2405],[1312,2309],[1328,2206],[1350,2106],[1422,2064],[1492,1997]],
};

/** Area ID to outline in local metres (east, north). The image has 1.341 pixels per metre. */
export const ZONES = new Map(Object.entries(TRACE).map(([id, ring]) =>
  [id, ring.map(([x, y]): Vec2 => [(x - 1737) / 1.341, (1305 - y) / 1.341])] as const));

export const ZONE_COLOR = "#ff0a6c";

/** Verified, or being worked on now. Areas not started have no status. */
export type ZoneStatus = "done" | "active";
export const STATUS_COLOR: Record<ZoneStatus, string> = { done: "#00c853", active: "#ffd600" };

/** ID of the verification area containing a point, or undefined outside all of them. */
export function zoneAt(e: number, n: number): string | undefined {
  for (const [id, ring] of ZONES) {
    if (pointInRing(e, n, ring)) return id;
  }
}

/** Player-facing areas in docs/campus_areas_delimited.png. Several survey zones share a name. */
const AREAS: Record<string, string> = {
  A01: "South Village", A03: "East Campus", A04: "Columbia Tech Corridor",
  A05: "Northdale", A06: "Northdale", A07: "Northdale", A08: "Northdale",
  A10: "Waterloo Park", A11: "Waterloo Park", A12: "Waterloo Park",
  A13: "Arts & Environment", A14: "Engineering & Physics",
  A15: "SLC / Math & Science", A16: "Davis Centre + Health",
  A17: "The Colleges", A18: "West Village", A19: "West Village",
  A20: "Columbia Lake", A21: "North Campus", A22: "North Campus", A23: "Research + Tech Park",
  A24: "Beechwood", A25: "Beechwood", A26: "Beechwood", A27: "Beechwood", A28: "Beechwood",
};

export function areaName(zone: string, e: number, n: number): string | undefined {
  // Two zones straddle named boundaries. Approximate the additional edges in local metres.
  if (zone === "A02") return n < 181 + (e - 244) * 0.52 ? "University Plaza" : "East Campus";
  if (zone === "A09") {
    const seagram = Math.max(-197 - (e - 317) * 0.35, -269 + (e - 523) * 1.06);
    return n < seagram ? "Waterloo Park" : "South Village";
  }
  return AREAS[zone];
}

/** Every border between two areas, once each. The outer edge of the campus is left out. */
export function zoneBorders(): [Vec2, Vec2][] {
  const seen = new Set<string>();
  const shared: [Vec2, Vec2][] = [];
  for (const ring of ZONES.values()) {
    ring.forEach((a, i) => {
      const b = ring[(i + 1) % ring.length];
      const key = [a.join(), b.join()].sort().join(" ");
      if (seen.has(key)) shared.push([a, b]);
      else seen.add(key);
    });
  }
  return shared;
}

/**
 * A see-through strip along every area border, following the ground. It stays below eye level
 * so it doesn't hide facades, and it has no collision.
 */
export function createZoneBorders(terrain: TerrainSurface): THREE.Group {
  const group = new THREE.Group();
  group.name = "zone-borders";
  const STEP = 2, TOP = 1;

  const strip = (from: number, to: number, opacity: number) => {
    const positions: number[] = [], indices: number[] = [];
    for (const [[ae, an], [be, bn]] of zoneBorders()) {
      const steps = Math.max(1, Math.ceil(Math.hypot(be - ae, bn - an) / STEP));
      for (let i = 0; i <= steps; i++) {
        const e = ae + ((be - ae) * i) / steps, n = an + ((bn - an) * i) / steps;
        const y = terrain.heightAt(e, n), v = positions.length / 3;
        positions.push(e, y + from, -n, e, y + to, -n);
        if (i < steps) indices.push(v, v + 2, v + 3, v, v + 3, v + 1);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    geo.setIndex(indices);
    const solid = opacity === 1;
    group.add(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({
      color: ZONE_COLOR, side: THREE.DoubleSide, toneMapped: false,
      transparent: !solid, opacity, depthWrite: solid,
    })));
  };
  strip(-0.5, TOP - 0.1, 0.3);
  strip(TOP - 0.1, TOP, 1);
  return group;
}
