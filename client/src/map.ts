import type { Building, BuildingKind, WorldData } from "@wc/shared";

// Map colours, matched loosely to the 3D scene.
const BG = "#7fa35a";
const ROAD = "#5b5d60";
const FOOTWAY = "#e4dccb";
const BUILDING: Record<BuildingKind, string> = {
  academic: "#c9b9a3",
  residence: "#b5735a",
  athletic: "#9fb4c4",
  service: "#9a9a92",
  other: "#d8cfc0",
};
const OUTLINE = "rgba(40, 40, 40, 0.45)";

/** Pixels per metre in the pre-rendered campus image. */
const BAKE_SCALE = 1.5;
const BAKE_PAD = 60;

const MINIMAP_RADIUS_M = 140;
const LABEL_MIN_AREA = 1500; // m², only label bigger buildings on the full map

interface Bounds { minX: number; minY: number; maxX: number; maxY: number }

/**
 * Minimap (top-right, follows you, north up) and a full campus map toggled with M.
 * The campus is drawn once into an offscreen canvas, and both views crop or scale that image.
 */
export class CampusMap {
  private bake: HTMLCanvasElement;
  private bounds: Bounds;
  private labels: { name: string; x: number; y: number }[] = [];
  private mini: CanvasRenderingContext2D;
  private full: CanvasRenderingContext2D;
  private fullCanvas: HTMLCanvasElement;
  private miniSize = 0;
  open = false;

  constructor(world: WorldData, miniCanvas: HTMLCanvasElement, fullCanvas: HTMLCanvasElement) {
    this.bounds = worldBounds(world);
    this.bake = this.bakeCampus(world);
    this.mini = miniCanvas.getContext("2d")!;
    this.full = fullCanvas.getContext("2d")!;
    this.fullCanvas = fullCanvas;

    for (const b of world.buildings) {
      if (!b.name) continue;
      const area = Math.abs(polygonArea(b));
      if (area < LABEL_MIN_AREA) continue;
      const [x, y] = centroid(b);
      this.labels.push({ name: b.name, x, y });
    }

    const dpr = Math.min(devicePixelRatio, 2);
    this.miniSize = miniCanvas.clientWidth * dpr;
    miniCanvas.width = miniCanvas.height = this.miniSize;
    this.resizeFull();
    addEventListener("resize", () => this.resizeFull());
  }

  toggle(force?: boolean): void {
    this.open = force ?? !this.open;
    this.fullCanvas.classList.toggle("open", this.open);
  }

  /** east/north in local metres, facing in radians (0 = north, positive = turning left). */
  draw(east: number, north: number, facing: number): void {
    this.drawMini(east, north, facing);
    if (this.open) this.drawFull(east, north, facing);
  }

  private resizeFull(): void {
    const dpr = Math.min(devicePixelRatio, 2);
    this.fullCanvas.width = innerWidth * dpr;
    this.fullCanvas.height = innerHeight * dpr;
  }

  private bakeCampus(world: WorldData): HTMLCanvasElement {
    const { minX, minY, maxX, maxY } = this.bounds;
    const c = document.createElement("canvas");
    c.width = Math.ceil((maxX - minX) * BAKE_SCALE);
    c.height = Math.ceil((maxY - minY) * BAKE_SCALE);
    const g = c.getContext("2d")!;
    const px = (x: number) => (x - minX) * BAKE_SCALE;
    const py = (y: number) => (maxY - y) * BAKE_SCALE; // north is up

    g.fillStyle = BG;
    g.fillRect(0, 0, c.width, c.height);

    g.lineCap = g.lineJoin = "round";
    for (const [kind, color, width] of [["road", ROAD, 7], ["footway", FOOTWAY, 2.6]] as const) {
      g.strokeStyle = color;
      g.lineWidth = width * BAKE_SCALE;
      g.beginPath();
      for (const p of world.paths) {
        if (p.kind !== kind) continue;
        p.points.forEach(([x, y], i) => (i ? g.lineTo(px(x), py(y)) : g.moveTo(px(x), py(y))));
      }
      g.stroke();
    }

    g.strokeStyle = OUTLINE;
    g.lineWidth = 1;
    for (const b of world.buildings) {
      g.fillStyle = BUILDING[b.kind];
      g.beginPath();
      b.footprint.forEach(([x, y], i) => (i ? g.lineTo(px(x), py(y)) : g.moveTo(px(x), py(y))));
      g.closePath();
      g.fill();
      g.stroke();
    }
    return c;
  }

  private drawMini(east: number, north: number, facing: number): void {
    const g = this.mini, s = this.miniSize, half = s / 2;
    const scale = half / MINIMAP_RADIUS_M; // canvas px per metre
    g.clearRect(0, 0, s, s);
    g.save();
    g.beginPath();
    g.arc(half, half, half, 0, Math.PI * 2);
    g.clip();
    g.fillStyle = BG;
    g.fillRect(0, 0, s, s);

    // Crop the baked image around the player.
    const k = scale / BAKE_SCALE;
    const cx = (east - this.bounds.minX) * BAKE_SCALE;
    const cy = (this.bounds.maxY - north) * BAKE_SCALE;
    g.imageSmoothingEnabled = true;
    g.drawImage(this.bake, half - cx * k, half - cy * k, this.bake.width * k, this.bake.height * k);

    drawArrow(g, half, half, facing, s * 0.055);
    g.restore();

    // Ring and north marker.
    const dpr = s / 180;
    g.strokeStyle = "rgba(255,255,255,0.9)";
    g.lineWidth = 3 * dpr;
    g.beginPath();
    g.arc(half, half, half - 1.5 * dpr, 0, Math.PI * 2);
    g.stroke();
    g.fillStyle = "#fff";
    g.font = `bold ${12 * dpr}px system-ui, sans-serif`;
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText("N", half, 11 * dpr);
  }

  private drawFull(east: number, north: number, facing: number): void {
    const g = this.full, w = this.fullCanvas.width, h = this.fullCanvas.height;
    const dpr = Math.min(devicePixelRatio, 2);
    g.fillStyle = "rgba(15, 18, 30, 0.85)";
    g.fillRect(0, 0, w, h);

    const margin = 40 * dpr;
    const fit = Math.min((w - margin * 2) / this.bake.width, (h - margin * 2) / this.bake.height);
    const iw = this.bake.width * fit, ih = this.bake.height * fit;
    const ox = (w - iw) / 2, oy = (h - ih) / 2;
    g.drawImage(this.bake, ox, oy, iw, ih);

    const toX = (x: number) => ox + (x - this.bounds.minX) * BAKE_SCALE * fit;
    const toY = (y: number) => oy + (this.bounds.maxY - y) * BAKE_SCALE * fit;

    g.font = `600 ${11 * dpr}px system-ui, sans-serif`;
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.lineWidth = 3 * dpr;
    g.strokeStyle = "rgba(0,0,0,0.55)";
    g.fillStyle = "#fff";
    for (const l of this.labels) {
      g.strokeText(l.name, toX(l.x), toY(l.y));
      g.fillText(l.name, toX(l.x), toY(l.y));
    }

    const px = toX(east), py = toY(north);
    g.fillStyle = "rgba(228, 180, 41, 0.3)";
    g.beginPath();
    g.arc(px, py, 18 * dpr, 0, Math.PI * 2);
    g.fill();
    drawArrow(g, px, py, facing, 10 * dpr);

    g.font = `600 ${16 * dpr}px system-ui, sans-serif`;
    g.textAlign = "left";
    g.fillStyle = "#fff";
    g.fillText("Campus map · M to close", margin, margin / 2 + 4 * dpr);
  }
}

/** Arrow pointing in the facing direction. Canvas rotation is clockwise, facing is counter-clockwise. */
function drawArrow(g: CanvasRenderingContext2D, x: number, y: number, facing: number, size: number): void {
  g.save();
  g.translate(x, y);
  g.rotate(-facing);
  g.beginPath();
  g.moveTo(0, -size);
  g.lineTo(size * 0.75, size * 0.8);
  g.lineTo(0, size * 0.4);
  g.lineTo(-size * 0.75, size * 0.8);
  g.closePath();
  g.fillStyle = "#e4b429";
  g.strokeStyle = "#1b1b1f";
  g.lineWidth = Math.max(1.5, size * 0.18);
  g.fill();
  g.stroke();
  g.restore();
}

function worldBounds(world: WorldData): Bounds {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const b of world.buildings)
    for (const [x, y] of b.footprint) {
      minX = Math.min(minX, x); maxX = Math.max(maxX, x);
      minY = Math.min(minY, y); maxY = Math.max(maxY, y);
    }
  return { minX: minX - BAKE_PAD, minY: minY - BAKE_PAD, maxX: maxX + BAKE_PAD, maxY: maxY + BAKE_PAD };
}

function polygonArea(b: Building): number {
  let a = 0;
  const fp = b.footprint;
  for (let i = 0, j = fp.length - 1; i < fp.length; j = i++) a += fp[j][0] * fp[i][1] - fp[i][0] * fp[j][1];
  return a / 2;
}

function centroid(b: Building): [number, number] {
  let x = 0, y = 0;
  for (const [px, py] of b.footprint) { x += px; y += py; }
  return [x / b.footprint.length, y / b.footprint.length];
}
