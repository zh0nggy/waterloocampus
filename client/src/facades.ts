import * as THREE from "three";
import type { Building, BuildingPart } from "@wc/shared";

export type FacadeArchetype =
  | "brutalist"
  | "brick"
  | "glass"
  | "hightech"
  | "highrise"
  | "retail"
  | "service";

/** World-space metres covered by one repeat of every facade texture (2 floors x 2 bays). */
export const FACADE_TILE_W = 7.6;
export const FACADE_TILE_H = 7.6; // matches 2 * LEVEL_HEIGHT (3.8 m) from fetch_osm.py

export interface BuildingMaterials {
  facades: Record<FacadeArchetype, THREE.MeshStandardMaterial>;
  flatRoof: THREE.MeshStandardMaterial;
  trim: THREE.MeshStandardMaterial;
  glassRoof: THREE.MeshStandardMaterial;
}

/** Deterministic PRNG (Mulberry32) so procedural textures look identical every run. */
function rng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeCanvas(size = 512): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement("canvas");
  c.width = c.height = size;
  return [c, c.getContext("2d")!];
}

function toTexture(canvas: HTMLCanvasElement, isColor: boolean, maxAniso: number): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  if (isColor) tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(maxAniso, 8);
  tex.needsUpdate = true;
  return tex;
}

/** Draw a Stanford-style recessed window pane with mullions, frame, sill, and sky reflection sheen. */
function drawWindow(
  g: CanvasRenderingContext2D,
  rg: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  opts: {
    cols?: number;
    rows?: number;
    glassTop?: string;
    glassBot?: string;
    frame?: string;
    sill?: string;
    recess?: number;
    mullionW?: number;
    warmLit?: boolean;
  } = {},
): void {
  const cols = opts.cols ?? 2;
  const rows = opts.rows ?? 2;
  const recess = opts.recess ?? 5;
  const mw = opts.mullionW ?? 3;

  // Recessed shadow surround
  g.fillStyle = "rgba(25, 30, 38, 0.42)";
  g.fillRect(x - 2, y - 3, w + 4, h + 4);

  // Outer frame
  g.fillStyle = opts.frame ?? "#3c434d";
  g.fillRect(x, y, w, h);

  // Glass interior
  const gx = x + recess, gy = y + recess;
  const gw = Math.max(2, w - recess * 2), gh = Math.max(2, h - recess * 2);
  const grad = g.createLinearGradient(gx, gy, gx, gy + gh);
  if (opts.warmLit) {
    grad.addColorStop(0, "#7c8993");
    grad.addColorStop(1, "#5c6874");
  } else {
    grad.addColorStop(0, opts.glassTop ?? "#3f5366");
    grad.addColorStop(1, opts.glassBot ?? "#263646");
  }
  g.fillStyle = grad;
  g.fillRect(gx, gy, gw, gh);

  // Diagonal sky reflection sheen (classic stylized look)
  g.save();
  g.beginPath();
  g.rect(gx, gy, gw, gh);
  g.clip();
  g.fillStyle = "rgba(185, 215, 238, 0.16)";
  g.beginPath();
  g.moveTo(gx - gh * 0.2, gy + gh * 0.72);
  g.lineTo(gx + gw * 0.78, gy - gh * 0.15);
  g.lineTo(gx + gw * 0.98, gy - gh * 0.15);
  g.lineTo(gx, gy + gh * 0.92);
  g.closePath();
  g.fill();
  g.fillStyle = "rgba(215, 235, 248, 0.10)";
  g.beginPath();
  g.moveTo(gx + gw * 0.25, gy + gh);
  g.lineTo(gx + gw * 1.1, gy + gh * 0.15);
  g.lineTo(gx + gw * 1.2, gy + gh * 0.25);
  g.lineTo(gx + gw * 0.35, gy + gh);
  g.closePath();
  g.fill();
  g.restore();

  // Top recess shadow inside glass
  g.fillStyle = "rgba(12, 18, 25, 0.34)";
  g.fillRect(gx, gy, gw, Math.max(3, gh * 0.08));

  // Mullions
  g.fillStyle = opts.frame ?? "#4a525d";
  for (let c = 1; c < cols; c++) {
    const mx = Math.round(gx + (gw * c) / cols - mw / 2);
    g.fillRect(mx, gy, mw, gh);
  }
  for (let r = 1; r < rows; r++) {
    const my = Math.round(gy + (gh * r) / rows - mw / 2);
    g.fillRect(gx, my, gw, mw);
  }

  // Projecting sill underneath
  if (opts.sill) {
    g.fillStyle = opts.sill;
    g.fillRect(x - 4, y + h, w + 8, 7);
    g.fillStyle = "rgba(20, 22, 28, 0.28)";
    g.fillRect(x - 3, y + h + 7, w + 6, 4);
  }

  // Smooth roughness on glass panes (dark = smoother/shinier in roughnessMap)
  rg.fillStyle = "#343434";
  rg.fillRect(gx, gy, gw, gh);
}

/** 1. Waterloo 60s-70s Brutalist Precast Concrete (DP, MC, NH, AL, ML, HH, PAS, EV1/2). */
function createBrutalistTextures(aniso: number) {
  const S = 512;
  const [c, g] = makeCanvas(S);
  const [rc, rg] = makeCanvas(S);
  const rand = rng(101);

  // Matte concrete roughness
  rg.fillStyle = "#e6e6e6";
  rg.fillRect(0, 0, S, S);

  // Warm buff-gray precast concrete base
  g.fillStyle = "#cbc3b7";
  g.fillRect(0, 0, S, S);

  // Subtle vertical precast panel tone variation & formwork seams
  const panels = 8;
  const pw = S / panels;
  for (let row = 0; row < 2; row++) {
    const ry = row * (S / 2);
    for (let i = 0; i < panels; i++) {
      const shade = Math.round((rand() - 0.5) * 14);
      g.fillStyle = `rgb(${203 + shade}, ${195 + shade}, ${183 + shade})`;
      g.fillRect(i * pw, ry, pw, S / 2);
      // Ribbed vertical board-form grain lines
      g.fillStyle = "rgba(70, 65, 58, 0.06)";
      for (let rx = 6; rx < pw; rx += 10) g.fillRect(i * pw + rx, ry, 2, S / 2);
      g.fillStyle = "rgba(60, 56, 50, 0.22)";
      g.fillRect(i * pw, ry, 2, S / 2);
    }
  }

  // Two floors per 512px tile
  for (let floor = 0; floor < 2; floor++) {
    const fy = floor * 256;
    // Heavy precast spandrel / floor slab band
    g.fillStyle = "#bfb6a8";
    g.fillRect(0, fy, S, 44);
    g.fillStyle = "rgba(255, 250, 242, 0.28)";
    g.fillRect(0, fy, S, 4);
    g.fillStyle = "rgba(40, 36, 32, 0.34)";
    g.fillRect(0, fy + 44, S, 7);

    // Narrow deeply-recessed vertical brutalist windows flanked by concrete fins
    const bays = 4;
    const bw = S / bays;
    for (let b = 0; b < bays; b++) {
      const bx = b * bw;
      // Projecting concrete fin shadow + highlight
      g.fillStyle = "rgba(255, 250, 240, 0.22)";
      g.fillRect(bx + 2, fy + 44, 7, 212);
      g.fillStyle = "rgba(35, 32, 28, 0.24)";
      g.fillRect(bx + 15, fy + 44, 6, 212);

      drawWindow(g, rg, bx + 26, fy + 64, bw - 48, 152, {
        cols: 1,
        rows: 2,
        glassTop: "#344656",
        glassBot: "#202d39",
        frame: "#383d44",
        sill: "#d7d0c4",
        recess: 6,
        mullionW: 4,
        warmLit: rand() > 0.72,
      });
    }
  }

  return { map: toTexture(c, true, aniso), roughnessMap: toTexture(rc, false, aniso) };
}

/** 2. Waterloo Classic Red/Brown Brick + Concrete Trim (E2/3, DWE, C2, B1/2, Physics, V1, REV, SLC, PAC). */
function createBrickTextures(aniso: number) {
  const S = 512;
  const [c, g] = makeCanvas(S);
  const [rc, rg] = makeCanvas(S);
  const rand = rng(202);

  rg.fillStyle = "#e8e8e8";
  rg.fillRect(0, 0, S, S);

  // Mortar background
  g.fillStyle = "#c4b8aa";
  g.fillRect(0, 0, S, S);

  // Running-bond brick courses with subtle per-brick color variance
  const rows = 32;
  const cols = 12;
  const bh = S / rows;
  const bw = S / cols;
  for (let r = 0; r < rows; r++) {
    const offset = (r % 2) * (bw * 0.5);
    for (let col = -1; col <= cols; col++) {
      const x = col * bw + offset;
      const y = r * bh;
      const v = (rand() - 0.5) * 26;
      const warm = (rand() - 0.5) * 14;
      const cr = Math.min(255, Math.max(0, Math.round(166 + v + warm)));
      const cg = Math.min(255, Math.max(0, Math.round(108 + v * 0.7)));
      const cb = Math.min(255, Math.max(0, Math.round(88 + v * 0.55)));
      g.fillStyle = `rgb(${cr},${cg},${cb})`;
      g.fillRect(x + 1.5, y + 1.5, bw - 3, bh - 3);
    }
  }

  // Two floors: concrete spandrel band + punched 2x2 windows with stone sills
  for (let floor = 0; floor < 2; floor++) {
    const fy = floor * 256;
    // Horizontal concrete floor band
    g.fillStyle = "#cdc5b8";
    g.fillRect(0, fy, S, 24);
    g.fillStyle = "rgba(255,250,242,0.3)";
    g.fillRect(0, fy, S, 3);
    g.fillStyle = "rgba(30,25,22,0.28)";
    g.fillRect(0, fy + 24, S, 4);

    // 3 classic window bays per 7.6m tile
    const bays = 3;
    const bayW = S / bays;
    for (let b = 0; b < bays; b++) {
      const wx = Math.round(b * bayW + 28);
      const ww = Math.round(bayW - 56);
      // Concrete lintel
      g.fillStyle = "#d1c9bc";
      g.fillRect(wx - 4, fy + 56, ww + 8, 9);
      drawWindow(g, rg, wx, fy + 65, ww, 134, {
        cols: 2,
        rows: 2,
        glassTop: "#3d5266",
        glassBot: "#243545",
        frame: "#d4cec4",
        sill: "#dad2c6",
        recess: 5,
        mullionW: 3,
        warmLit: rand() > 0.78,
      });
    }
  }

  return { map: toTexture(c, true, aniso), roughnessMap: toTexture(rc, false, aniso) };
}

/** 3. Modern Glass Curtain Wall + Aluminum Mullions (QNC, E5, E6, E7, M3, STC, EV3). */
function createGlassTextures(aniso: number) {
  const S = 512;
  const [c, g] = makeCanvas(S);
  const [rc, rg] = makeCanvas(S);
  const rand = rng(303);

  // Glass base is sleek/reflective; mullions & spandrels are matte
  rg.fillStyle = "#3a3a3a";
  rg.fillRect(0, 0, S, S);

  for (let floor = 0; floor < 2; floor++) {
    const fy = floor * 256;

    // Opaque slate spandrel panel between floors
    g.fillStyle = "#485866";
    g.fillRect(0, fy, S, 58);
    rg.fillStyle = "#909090";
    rg.fillRect(0, fy, S, 58);

    // Horizontal aluminum spandrel trim
    g.fillStyle = "#b4bec6";
    g.fillRect(0, fy, S, 5);
    g.fillRect(0, fy + 54, S, 6);
    rg.fillStyle = "#a8a8a8";
    rg.fillRect(0, fy, S, 6);
    rg.fillRect(0, fy + 54, S, 6);

    // Full-height curtain wall panes (4 bays per 7.6m)
    const bays = 4;
    const bw = S / bays;
    for (let b = 0; b < bays; b++) {
      const bx = b * bw;
      const py = fy + 60;
      const ph = 196;

      // Subtle per-pane sky tint variation
      const tint = Math.round((rand() - 0.5) * 14);
      const grad = g.createLinearGradient(bx, py, bx, py + ph);
      grad.addColorStop(0, `rgb(${94 + tint}, ${124 + tint}, ${146 + tint})`);
      grad.addColorStop(0.55, `rgb(${64 + tint}, ${88 + tint}, ${108 + tint})`);
      grad.addColorStop(1, `rgb(${44 + tint}, ${62 + tint}, ${78 + tint})`);
      g.fillStyle = grad;
      g.fillRect(bx + 4, py, bw - 8, ph);

      // Crisp diagonal sky glint
      g.save();
      g.beginPath();
      g.rect(bx + 4, py, bw - 8, ph);
      g.clip();
      g.fillStyle = "rgba(210, 232, 248, 0.18)";
      g.beginPath();
      g.moveTo(bx - 20, py + ph * 0.78);
      g.lineTo(bx + bw + 10, py + ph * 0.08);
      g.lineTo(bx + bw + 34, py + ph * 0.08);
      g.lineTo(bx + 4, py + ph * 0.96);
      g.closePath();
      g.fill();
      g.restore();

      // Subtle interior floor depth line
      g.fillStyle = "rgba(22, 32, 42, 0.25)";
      g.fillRect(bx + 4, py + ph * 0.62, bw - 8, 3);

      // Transom bar
      g.fillStyle = "#95a1ab";
      g.fillRect(bx, py + 56, bw, 4);

      // Vertical anodized aluminum mullion
      g.fillStyle = "#aeb8c0";
      g.fillRect(bx, fy, 5, 256);
      g.fillStyle = "rgba(25, 32, 40, 0.35)";
      g.fillRect(bx + 5, fy, 3, 256);
      rg.fillStyle = "#b0b0b0";
      rg.fillRect(bx, fy, 7, 256);
    }
  }

  return { map: toTexture(c, true, aniso), roughnessMap: toTexture(rc, false, aniso) };
}

/** 4. Davis Centre High-Tech Postmodern Cladding (pale blush/cream panels + signature teal/coral accents). */
function createHighTechTextures(aniso: number) {
  const S = 512;
  const [c, g] = makeCanvas(S);
  const [rc, rg] = makeCanvas(S);
  const rand = rng(404);

  rg.fillStyle = "#b8b8b8";
  rg.fillRect(0, 0, S, S);

  // Pale warm cream/blush insulated metal cladding
  g.fillStyle = "#dfd2ca";
  g.fillRect(0, 0, S, S);

  // Crisp square architectural metal panel grid
  const panel = 64;
  for (let y = 0; y < S; y += panel) {
    for (let x = 0; x < S; x += panel) {
      const v = Math.round((rand() - 0.5) * 8);
      g.fillStyle = `rgb(${223 + v}, ${210 + v}, ${202 + v})`;
      g.fillRect(x + 1, y + 1, panel - 2, panel - 2);
      g.strokeStyle = "rgba(95, 86, 82, 0.25)";
      g.lineWidth = 2;
      g.strokeRect(x + 1, y + 1, panel - 2, panel - 2);
    }
  }

  // Two floors: horizontal ribbon windows + DC's signature pastel teal & coral steel accents
  for (let floor = 0; floor < 2; floor++) {
    const fy = floor * 256;

    // Signature turquoise/teal structural accent bar
    g.fillStyle = "#489a9c";
    g.fillRect(0, fy + 8, S, 14);
    g.fillStyle = "rgba(255,255,255,0.28)";
    g.fillRect(0, fy + 8, S, 3);

    // Subtle coral/terracotta trim line
    g.fillStyle = "#c96e62";
    g.fillRect(0, fy + 24, S, 5);

    // Wide ribbon windows
    drawWindow(g, rg, 18, fy + 76, S - 36, 114, {
      cols: 4,
      rows: 1,
      glassTop: "#3a5c6c",
      glassBot: "#243d4b",
      frame: "#4b8e92",
      sill: "#e8ddd6",
      recess: 5,
      mullionW: 5,
      warmLit: false,
    });
  }

  return { map: toTexture(c, true, aniso), roughnessMap: toTexture(rc, false, aniso) };
}

/** 5. Contemporary High-Rise Residence Towers (Icon, CMH, Blair, Fergus, Elora, Sage, WCRI Fenwick). */
function createHighriseTextures(aniso: number) {
  const S = 512;
  const [c, g] = makeCanvas(S);
  const [rc, rg] = makeCanvas(S);
  const rand = rng(505);

  rg.fillStyle = "#d8d8d8";
  rg.fillRect(0, 0, S, S);

  // Clean light-charcoal / warm-white modern tower cladding
  g.fillStyle = "#d4d2ce";
  g.fillRect(0, 0, S, S);

  for (let floor = 0; floor < 2; floor++) {
    const fy = floor * 256;

    // Bold horizontal concrete slab edge
    g.fillStyle = "#e4e2de";
    g.fillRect(0, fy, S, 26);
    g.fillStyle = "rgba(30, 34, 40, 0.30)";
    g.fillRect(0, fy + 26, S, 8);

    // 2 apartment units per tile: window wall + recessed balcony loggia
    for (let u = 0; u < 2; u++) {
      const ux = u * 256;
      // Dark pier between units
      g.fillStyle = "#596068";
      g.fillRect(ux, fy + 26, 22, 230);

      // Left half: recessed balcony with glass balustrade
      const bx = ux + 26;
      g.fillStyle = "#48505a";
      g.fillRect(bx, fy + 34, 112, 222);
      drawWindow(g, rg, bx + 8, fy + 44, 96, 150, {
        cols: 2,
        rows: 1,
        glassTop: "#364858",
        glassBot: "#22303c",
        frame: "#3b4148",
        recess: 4,
        mullionW: 3,
        warmLit: rand() > 0.65,
      });
      // Translucent glass balcony railing
      g.fillStyle = "rgba(170, 200, 218, 0.45)";
      g.fillRect(bx, fy + 186, 112, 68);
      g.fillStyle = "#cfd6dc";
      g.fillRect(bx, fy + 184, 112, 5);
      rg.fillStyle = "#525252";
      rg.fillRect(bx, fy + 186, 112, 68);

      // Right half: bedroom window on light cladding
      drawWindow(g, rg, ux + 150, fy + 56, 92, 134, {
        cols: 2,
        rows: 1,
        glassTop: "#42586c",
        glassBot: "#293b4b",
        frame: "#434a52",
        sill: "#e2e0dc",
        recess: 4,
        mullionW: 3,
        warmLit: rand() > 0.65,
      });
    }
  }

  return { map: toTexture(c, true, aniso), roughnessMap: toTexture(rc, false, aniso) };
}

/** 6. University Plaza / Low-Rise Retail Storefronts (stucco/brick fascia + display windows). */
function createRetailTextures(aniso: number) {
  const S = 512;
  const [c, g] = makeCanvas(S);
  const [rc, rg] = makeCanvas(S);
  const rand = rng(606);

  rg.fillStyle = "#e2e2e2";
  rg.fillRect(0, 0, S, S);

  // Warm cream stucco base
  g.fillStyle = "#ddd3c2";
  g.fillRect(0, 0, S, S);

  // Subtle stucco grain
  for (let i = 0; i < 600; i++) {
    const x = rand() * S, y = rand() * S;
    g.fillStyle = rand() > 0.5 ? "rgba(255,250,240,0.12)" : "rgba(90,80,68,0.08)";
    g.fillRect(x, y, 4, 4);
  }

  for (let floor = 0; floor < 2; floor++) {
    const fy = floor * 256;
    // Fascia / signage band at top of storey
    g.fillStyle = floor === 1 ? "#8b5848" : "#c8bca8";
    g.fillRect(0, fy + 4, S, 36);
    g.fillStyle = "rgba(30,24,20,0.28)";
    g.fillRect(0, fy + 40, S, 6);

    // Wide storefront display bays
    for (let b = 0; b < 2; b++) {
      const bx = b * 256 + 18;
      drawWindow(g, rg, bx, fy + 64, 220, 152, {
        cols: 3,
        rows: 1,
        glassTop: "#445c6e",
        glassBot: "#2a3e4d",
        frame: "#3a3f46",
        sill: "#c9bfb0",
        recess: 5,
        mullionW: 4,
        warmLit: rand() > 0.5,
      });
    }
  }

  return { map: toTexture(c, true, aniso), roughnessMap: toTexture(rc, false, aniso) };
}

/** 7. Service / Utility / Industrial Cladding (ribbed metal & blockwork with clerestory windows). */
function createServiceTextures(aniso: number) {
  const S = 512;
  const [c, g] = makeCanvas(S);
  const [rc, rg] = makeCanvas(S);

  rg.fillStyle = "#cccccc";
  rg.fillRect(0, 0, S, S);

  g.fillStyle = "#a9aba6";
  g.fillRect(0, 0, S, S);

  // Vertical corrugated metal ribs
  for (let x = 0; x < S; x += 16) {
    g.fillStyle = "rgba(255,255,255,0.14)";
    g.fillRect(x, 0, 4, S);
    g.fillStyle = "rgba(30,34,38,0.16)";
    g.fillRect(x + 8, 0, 3, S);
  }

  for (let floor = 0; floor < 2; floor++) {
    const fy = floor * 256;
    g.fillStyle = "#8e918d";
    g.fillRect(0, fy, S, 22);
    // High clerestory ribbon windows
    drawWindow(g, rg, 24, fy + 42, S - 48, 66, {
      cols: 4,
      rows: 1,
      glassTop: "#3c4b58",
      glassBot: "#27333d",
      frame: "#4c5156",
      recess: 4,
      mullionW: 4,
    });
  }

  return { map: toTexture(c, true, aniso), roughnessMap: toTexture(rc, false, aniso) };
}

/** Subtle gravel/membrane flat roof texture so roofs have realistic visual grain. */
function createFlatRoofTexture(aniso: number): THREE.CanvasTexture {
  const S = 256;
  const [c, g] = makeCanvas(S);
  const rand = rng(909);

  g.fillStyle = "#b8babd";
  g.fillRect(0, 0, S, S);

  // Membrane seam grid
  g.strokeStyle = "rgba(60, 64, 70, 0.18)";
  g.lineWidth = 2;
  for (let i = 0; i < S; i += 64) {
    g.beginPath(); g.moveTo(i, 0); g.lineTo(i, S); g.stroke();
    g.beginPath(); g.moveTo(0, i); g.lineTo(S, i); g.stroke();
  }

  // Fine ballast/gravel speckle
  for (let i = 0; i < 1800; i++) {
    const x = rand() * S, y = rand() * S;
    const v = rand() > 0.5 ? "rgba(255,255,255,0.10)" : "rgba(40,42,46,0.10)";
    g.fillStyle = v;
    g.fillRect(x, y, 2, 2);
  }

  return toTexture(c, true, aniso);
}

export function createBuildingMaterials(maxAnisotropy = 8): BuildingMaterials {
  const builders: Record<FacadeArchetype, (a: number) => { map: THREE.CanvasTexture; roughnessMap: THREE.CanvasTexture }> = {
    brutalist: createBrutalistTextures,
    brick: createBrickTextures,
    glass: createGlassTextures,
    hightech: createHighTechTextures,
    highrise: createHighriseTextures,
    retail: createRetailTextures,
    service: createServiceTextures,
  };

  const facades = {} as Record<FacadeArchetype, THREE.MeshStandardMaterial>;
  for (const key of Object.keys(builders) as FacadeArchetype[]) {
    const { map, roughnessMap } = builders[key](maxAnisotropy);
    facades[key] = new THREE.MeshStandardMaterial({
      map,
      roughnessMap,
      roughness: key === "glass" ? 0.55 : 0.92,
      metalness: key === "glass" ? 0.22 : key === "hightech" ? 0.12 : 0.02,
      vertexColors: true,
    });
  }

  const flatRoof = new THREE.MeshStandardMaterial({
    map: createFlatRoofTexture(maxAnisotropy),
    roughness: 0.95,
    vertexColors: true,
  });

  const trim = new THREE.MeshStandardMaterial({
    roughness: 0.88,
    metalness: 0.04,
    vertexColors: true,
  });

  const glassRoof = new THREE.MeshStandardMaterial({
    roughness: 0.28,
    metalness: 0.25,
    vertexColors: true,
  });

  return { facades, flatRoof, trim, glassRoof };
}

/** Pick the Waterloo architectural archetype for a building / part. */
export function pickArchetype(b: Building, part: BuildingPart, tint: number): FacadeArchetype {
  const name = (b.name ?? "").toLowerCase();
  const mat = part.material ?? b.material;

  // Davis Centre: signature high-tech cladding, except its glass atrium/skybridge parts.
  if (b.id === "r8765264" || name.includes("davis")) {
    return mat === "glass" ? "glass" : "hightech";
  }

  // Explicit material tags (from OSM or Waterloo overrides) take top priority.
  if (mat === "glass") return "glass";
  if (mat === "concrete" || mat === "cement_block") return "brutalist";
  if (mat === "brick" || mat === "stone") return "brick";
  if (mat === "metal") return b.kind === "academic" ? "hightech" : "service";

  // High-rise residences & off-campus towers (Icon, CMH, Blair, Fergus, Sage, etc.).
  if (b.kind === "residence") {
    return b.height >= 24 ? "highrise" : "brick";
  }

  if (b.kind === "service") return "service";
  if (b.kind === "athletic") return "brick";

  if (b.kind === "academic") {
    return tint < 0.52 ? "brutalist" : "brick";
  }

  // "other": low-rise storefronts (University Plaza) vs tall residential/office towers.
  if (b.height >= 24) return "highrise";
  if (b.height <= 12) return "retail";
  return "brutalist";
}
