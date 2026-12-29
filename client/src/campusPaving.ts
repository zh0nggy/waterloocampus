import * as THREE from "three";
import type { PathSurface, Vec2 } from "@wc/shared";

// Inline the campus grid affine frame from a05Site so runtime paving never pulls in zone modules.
function toSite(e: number, n: number): Vec2 {
  const x = e + 80.7877, y = n - 55.2698;
  return [(0.889758 * x + 0.446429 * y) / 0.99304, (0.444881 * x - 0.892859 * y) / 0.99304];
}

// Unit paving of the campus walks and courts. The joints follow the campus grid,
// so that a walk, a court and a landing that meet share one pattern.

/** Middle of Ring Road in plot metres. Campus paving stays inside it. Beyond it every path has the normal style of the map. */
export const RING_ROAD: Vec2[] = [
  [11.2, 522.8], [-2.7, 534.9], [-9.4, 539.1], [-17.1, 542.6], [-33.7, 546], [-40.5, 545.7], [-53.6, 543.8], [-60.7, 541.3], [-73, 534.4], [-95.9, 511.8], [-109.5, 495.7], [-120.8, 477.5], [-127.9, 460.7], [-138.2, 432.4], [-142.1, 405.1], [-141.9, 383.4], [-142.3, 373.8], [-141.1, 362.6],
  [-138.9, 350.4], [-135.2, 332.1], [-118.8, 281.6], [-89.9, 199], [-74.2, 151.2], [-71.1, 139.2], [-55.7, 23.6], [-53.9, 3.6], [-54.3, -3.7], [-55.8, -12.6], [-58.5, -20.5], [-64.8, -32.2], [-71, -40.1], [-104.1, -72.7], [-201.4, -171.5], [-205.5, -175.9], [-211.6, -185.6], [-219.2, -198.6],
  [-227, -218.1], [-230.3, -237.4], [-229.6, -265.2], [-226.1, -283.5], [-215, -308.8], [-201.8, -329.9], [-192.9, -341.2], [-178.8, -353.7], [-165.1, -361.5], [-162.1, -363.2], [-145.8, -369.6], [-139, -371.7], [-132.4, -373.3], [-125.7, -374.5], [-119, -375.3], [-111.1, -375.6], [-95.8, -375.6], [-85.8, -375.6], [-76.7, -375.5], [-21, -374.9], [6.3, -374.6],
  [23.4, -374.4], [39.7, -374.3], [63.3, -374.2], [84.9, -374.6], [94.6, -374.6], [119.4, -374.5], [157.7, -374.3], [190.8, -374.1], [202.6, -374], [207.8, -373.9], [215, -372.8], [223, -370.9], [230, -368], [237.5, -364.5],
  [246, -360.3], [251.9, -356.2], [257.8, -350.5], [262.8, -344.4], [267.8, -336.7], [271.7, -328.4], [274.6, -319.8], [275.8, -313.5], [277.1, -298.8], [277, -274], [276.8, -248.8], [277.4, -230.2], [277.6, -213.1], [277.6, -192.7],
  [277.9, -186.4], [278, -179.4], [278.9, -172.3], [279.8, -166.3], [281.1, -153.8], [282.2, -142.1], [283.5, -130.1], [285, -119.2], [286.6, -109.5], [288.3, -99.3], [290.6, -86.4], [293, -73.4], [296, -59.4], [298.4, -49.3],
  [299.4, -44.8], [304.4, -23.1], [320.8, 31.5], [337.8, 77], [357.8, 124.7], [382.5, 176.7], [388.4, 191.8],
  [390.3, 199.5], [391.1, 205.5], [390, 220.5], [388, 230.2], [383.1, 240.7], [379.9, 246], [373.5, 254.3], [366.2, 261.2], [321.2, 296.5], [301, 310.1], [281, 320], [237.3, 335.7], [217.4, 344.4], [205.7, 348.9], [183.8, 359.6], [167.8, 370.8], [143.2, 394.1], [107.7, 430.1], [41.5, 492.1],
];
const xs = RING_ROAD.map(p => p[0]), zs = RING_ROAD.map(p => p[1]), RING_BOX = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)];
/** Whether a place in plot metres lies inside Ring Road. */
export function insideRingRoad(x: number, z: number): boolean {
  if (x < RING_BOX[0] || x > RING_BOX[1] || z < RING_BOX[2] || z > RING_BOX[3]) return false;
  let within = false;
  for (let i = 0, j = RING_ROAD.length - 1; i < RING_ROAD.length; j = i++) {
    const [a, b] = RING_ROAD[i], [c, d] = RING_ROAD[j];
    if (b > z !== d > z && x < (c - a) * (z - b) / (d - b) + a) within = !within;
  }
  return within;
}

export const CAMPUS_PAVING = { tarmac: 0x6f655b, flags: 0xa39a90, slabs: 0xae967d, pavers: 0xa17a64, planks: 0xcab496, herringbone: 0xc4ae9a, setts: 0xb79a8c } as const;
export type CampusSurface = keyof typeof CAMPUS_PAVING;
export const isCampusSurface = (s?: PathSurface): s is CampusSurface => s !== undefined && s in CAMPUS_PAVING;
export const CAMPUS_COLORS: ReadonlySet<number> = new Set(Object.values(CAMPUS_PAVING));
/** Planted soil, flush with the lawn like the paving of the campus. */
export const SOIL = 0x6a5746;

/** Units across and along one tile, the tile's size in metres, and how far one unit differs from the next. */
const UNITS: Record<CampusSurface, { across: number; along: number; size: [number, number]; spread: number; joint: number }> = {
  tarmac: { across: 1, along: 1, size: [2.8, 2.8], spread: 0, joint: 0.94 },
  flags: { across: 6, along: 6, size: [1.8, 1.8], spread: 18, joint: 0.82 },
  slabs: { across: 4, along: 6, size: [2.4, 1.8], spread: 15, joint: 0.8 },
  pavers: { across: 8, along: 16, size: [1.76, 1.76], spread: 30, joint: 0.76 },
  planks: { across: 3, along: 12, size: [3.6, 2.4], spread: 44, joint: 0.86 },
  herringbone: { across: 8, along: 8, size: [1.36, 1.36], spread: 26, joint: 0.78 },
  setts: { across: 8, along: 8, size: [2, 1.6], spread: 34, joint: 0.8 },
};

/** Tones and joints only. The colour itself comes from the vertices. */
function unitTexture(kind: CampusSurface): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const { across, along, spread, joint } = UNITS[kind], size = 512;
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const ctx = c.getContext("2d")!, dark = Math.round(236 * joint);
  ctx.fillStyle = `rgb(${dark},${dark},${dark})`;
  ctx.fillRect(0, 0, size, size);
  const w = size / across, h = size / along;
  let seed = 71 + across * 13;
  const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  // Bricks two units long that turn at every joint, wrapped round the edges of the tile
  if (kind === "herringbone") {
    for (let row = 0; row < along; row++) for (let col = 0; col < across; col++) {
      const turn = (col - row + along) % 4;
      if (turn !== 0 && turn !== 3) continue;
      const tone = Math.round(240 + (random() - 0.5) * spread), [bw, bh] = turn === 0 ? [2 * w, h] : [w, 2 * h];
      ctx.fillStyle = `rgb(${tone},${tone},${tone - 2})`;
      for (const left of [col * w, col * w - size]) for (const top of [row * h, row * h - size]) ctx.fillRect(left + 2, top + 2, bw - 4, bh - 4);
    }
  }
  else for (let row = 0; row < along; row++) {
    // Slabs and bricks run in half bond. Planks start anywhere, on a grid that still repeats.
    const shift = kind === "planks" ? Math.floor(random() * 4) / 4 : row % 2 / 2;
    for (let col = 0; col < across; col++) {
      const tone = Math.round(240 + (random() - 0.5) * spread);
      ctx.fillStyle = `rgb(${tone},${tone},${tone - 2})`;
      const x = (col + shift) * w, y = row * h;
      for (const left of [x, x - size]) ctx.fillRect(left + 1.25, y + 1.25, w - 2.5, h - 2.5);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

const textures = new Map<CampusSurface, THREE.CanvasTexture | null>();

/** Lays the joints over a material by position on the ground, without texture coordinates. */
export function campusPavingMaterial(kind: CampusSurface, base: THREE.MeshStandardMaterial): THREE.MeshStandardMaterial {
  if (!textures.has(kind)) textures.set(kind, unitTexture(kind));
  const map = textures.get(kind), mat = base.clone();
  mat.polygonOffsetFactor = -1; // a steeper bias would show paving through low walls
  mat.name = `campus-${kind}`;
  if (!map) return mat;
  const [ox, oz] = toSite(0, 0), [ax, az] = toSite(1, 0), [bx, bz] = toSite(0, 1), [w, h] = UNITS[kind].size;
  // Plot metres are linear in east and north, and north is -z in the scene.
  const across = new THREE.Vector3((ax - ox) / w, (ox - bx) / w, ox / w), along = new THREE.Vector3((az - oz) / h, (oz - bz) / h, oz / h);
  mat.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, { paveMap: { value: map }, paveAcross: { value: across }, paveAlong: { value: along } });
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec2 vPave;\nuniform vec3 paveAcross;\nuniform vec3 paveAlong;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvec3 paveAt = vec3(position.xz, 1.0);\nvPave = vec2(dot(paveAcross, paveAt), dot(paveAlong, paveAt));");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying vec2 vPave;\nuniform sampler2D paveMap;")
      .replace("#include <color_fragment>", "#include <color_fragment>\ndiffuseColor.rgb *= texture2D(paveMap, vPave).rgb;");
  };
  mat.customProgramCacheKey = () => "campus-paving";
  return mat;
}
