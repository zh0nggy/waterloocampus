import type { WorldData } from "@wc/shared";
import type { FootprintCollider } from "./collision";

// Muted, label-free map style.
const COLORS = {
  grass: "#8db368",
  roadEdge: "#c8bea6",
  road: "#f7f1e3",
  footway: "#ece3cd",
  buildingShadow: "rgba(70, 60, 40, 0.22)",
  building: "#e7dfcc",
  buildingEdge: "#9d968a",
  arrowFill: "#fffaf2",
  arrowEdge: "#b8860b",
  cone: "rgba(255, 250, 240, 0.32)",
  marker: "#e4b429",
  ink: "rgba(20, 24, 50, 0.55)",
};

const BAKE_SCALE = 1.5; // bake-canvas pixels per metre (minimap source image)
const PAD_M = 60;
const MINI_RADIUS_M = 150; // metres from the centre to the minimap's edge
const BIG_MAX_ZOOM = 8;
const BIG_OPEN_ZOOM = 2;
const CLICK_SLOP_PX = 6;

interface Bounds { minX: number; minY: number; maxX: number; maxY: number }

export interface MapCallbacks {
  /** Called with local (east, north) metres when the user presses Teleport. */
  onTeleport(east: number, north: number): void;
  onOpen(): void;
  onClose(): void;
}

/**
 * Round minimap that turns with the camera, plus a full map you can drag, zoom,
 * click to identify a building, and teleport from.
 *
 * Coordinates: local metres, x = east, y = north. yaw/facing are radians, 0 = north, positive = turn left.
 */
export class CampusMap {
  open = false;

  private bounds: Bounds;
  private bake: HTMLCanvasElement;
  private buildingPaths: Path2D;
  private roadPath: Path2D;
  private footwayPath: Path2D;

  private miniCtx: CanvasRenderingContext2D;
  private bigCtx: CanvasRenderingContext2D;
  private dpr = 1;

  // Big map view: world point at the canvas centre and zoom (1 = whole campus fits).
  private viewX = 0;
  private viewY = 0;
  private zoom = 1;
  private dirty = true;
  private marker: { x: number; y: number } | null = null;
  private player = { x: 0, y: 0, yaw: 0 };

  constructor(
    world: WorldData,
    private collider: FootprintCollider,
    private mini: HTMLCanvasElement,
    private ui: {
      back: HTMLElement;
      canvas: HTMLCanvasElement;
      name: HTMLElement;
      go: HTMLButtonElement;
      close: HTMLButtonElement;
    },
    private cb: MapCallbacks,
  ) {
    this.bounds = worldBounds(world);
    this.buildingPaths = new Path2D();
    for (const b of world.buildings) {
      b.footprint.forEach(([x, y], i) => (i ? this.buildingPaths.lineTo(x, y) : this.buildingPaths.moveTo(x, y)));
      this.buildingPaths.closePath();
    }
    this.roadPath = new Path2D();
    this.footwayPath = new Path2D();
    for (const p of world.paths) {
      const path = p.kind === "road" ? this.roadPath : this.footwayPath;
      p.points.forEach(([x, y], i) => (i ? path.lineTo(x, y) : path.moveTo(x, y)));
    }

    this.bake = this.bakeCampus();
    this.miniCtx = mini.getContext("2d")!;
    this.bigCtx = ui.canvas.getContext("2d")!;
    this.resize();
    addEventListener("resize", () => this.resize());

    mini.addEventListener("click", () => this.setOpen(true));
    ui.close.addEventListener("click", () => this.setOpen(false));
    ui.go.addEventListener("click", () => this.teleport());
    ui.back.addEventListener("pointerdown", (e) => { if (e.target === ui.back) this.setOpen(false); });
    addEventListener("keydown", (e) => {
      if (e.repeat) return;
      if (e.code === "KeyM") this.setOpen(!this.open);
      else if (this.open && e.code === "Escape") this.setOpen(false);
      else if (this.open && e.code === "Enter" && this.marker) this.teleport();
    });
    this.bindBigMapInput();
  }

  setOpen(open: boolean): void {
    if (open === this.open) return;
    this.open = open;
    this.ui.back.classList.toggle("hidden", !open);
    if (open) {
      if (document.pointerLockElement) document.exitPointerLock();
      this.viewX = this.player.x;
      this.viewY = this.player.y;
      this.zoom = BIG_OPEN_ZOOM;
      this.resize();
      this.updateFooter();
      this.cb.onOpen();
    } else {
      this.cb.onClose();
    }
  }

  /** Call once per frame with the player's position and the camera heading. */
  update(east: number, north: number, yaw: number): void {
    this.player = { x: east, y: north, yaw };
    this.drawMini();
    if (this.open && this.dirty) this.drawBig();
  }

  // ---------- drawing ----------

  /** Draw roads, paths and buildings in metre coordinates. px = s*x + tx, py = -s*y + ty. */
  private paint(g: CanvasRenderingContext2D, s: number, tx: number, ty: number): void {
    g.setTransform(s, 0, 0, -s, tx, ty);
    g.lineCap = g.lineJoin = "round";
    const minPx = (px: number, m: number) => Math.max(m, px / s);

    g.strokeStyle = COLORS.roadEdge;
    g.lineWidth = minPx(2.5, 8.5);
    g.stroke(this.roadPath);
    g.strokeStyle = COLORS.road;
    g.lineWidth = minPx(1.5, 6.5);
    g.stroke(this.roadPath);
    g.strokeStyle = COLORS.footway;
    g.lineWidth = minPx(1, 2.4);
    g.stroke(this.footwayPath);

    const shadow = 2.2 / Math.max(1, s) + 0.6;
    g.save();
    g.translate(shadow, -shadow);
    g.fillStyle = COLORS.buildingShadow;
    g.fill(this.buildingPaths);
    g.restore();
    g.fillStyle = COLORS.building;
    g.fill(this.buildingPaths);
    g.strokeStyle = COLORS.buildingEdge;
    g.lineWidth = 1 / s;
    g.stroke(this.buildingPaths);
    g.setTransform(1, 0, 0, 1, 0, 0);
  }

  private bakeCampus(): HTMLCanvasElement {
    const { minX, minY, maxX, maxY } = this.bounds;
    const c = document.createElement("canvas");
    c.width = Math.ceil((maxX - minX) * BAKE_SCALE);
    c.height = Math.ceil((maxY - minY) * BAKE_SCALE);
    const g = c.getContext("2d")!;
    g.fillStyle = COLORS.grass;
    g.fillRect(0, 0, c.width, c.height);
    this.paint(g, BAKE_SCALE, -minX * BAKE_SCALE, maxY * BAKE_SCALE);
    return c;
  }

  private drawMini(): void {
    const g = this.miniCtx, size = this.mini.width, half = size / 2;
    const { x, y, yaw } = this.player;
    const pxPerM = half / MINI_RADIUS_M;
    const u = this.dpr;

    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, size, size);
    g.save();
    g.beginPath();
    g.arc(half, half, half, 0, Math.PI * 2);
    g.clip();
    g.fillStyle = COLORS.grass;
    g.fillRect(0, 0, size, size);

    // Map turns so the camera's view direction points up.
    g.translate(half, half);
    g.rotate(yaw);
    const k = pxPerM / BAKE_SCALE;
    g.drawImage(
      this.bake,
      -(x - this.bounds.minX) * pxPerM,
      -(this.bounds.maxY - y) * pxPerM,
      this.bake.width * k,
      this.bake.height * k,
    );
    g.setTransform(1, 0, 0, 1, half, half);

    // Marker, pinned to the rim when it's off the minimap.
    if (this.marker) {
      const vx = (this.marker.x - x) * pxPerM, vy = -(this.marker.y - y) * pxPerM;
      const c = Math.cos(yaw), s = Math.sin(yaw);
      let mx = vx * c - vy * s, my = vx * s + vy * c;
      const max = half - 12 * u, len = Math.hypot(mx, my);
      if (len > max) { mx *= max / len; my *= max / len; }
      drawPin(g, mx, my, u);
    }

    // North badge on the rim.
    const r = half - 10 * u;
    const nx = Math.sin(yaw) * r, ny = -Math.cos(yaw) * r;
    g.fillStyle = COLORS.ink;
    g.beginPath();
    g.arc(nx, ny, 7 * u, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = "#fff";
    g.font = `600 ${10 * u}px system-ui, sans-serif`;
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText("N", nx, ny + 0.5 * u);

    // View cone and arrow, always pointing up.
    g.fillStyle = COLORS.cone;
    g.beginPath();
    g.moveTo(0, 0);
    g.arc(0, 0, 52 * u, -Math.PI / 2 - 0.55, -Math.PI / 2 + 0.55);
    g.closePath();
    g.fill();
    drawArrow(g, 0, 0, 0, u);
    g.restore();
  }

  private bigTransform(): { s: number; tx: number; ty: number } {
    const w = this.ui.canvas.width, h = this.ui.canvas.height;
    const { minX, minY, maxX, maxY } = this.bounds;
    const fit = Math.min(w / (maxX - minX), h / (maxY - minY));
    const s = fit * this.zoom;
    return { s, tx: w / 2 - s * this.viewX, ty: h / 2 + s * this.viewY };
  }

  private drawBig(): void {
    this.dirty = false;
    const g = this.bigCtx, w = this.ui.canvas.width, h = this.ui.canvas.height;
    const { s, tx, ty } = this.bigTransform();
    const u = this.dpr;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.fillStyle = COLORS.grass;
    g.fillRect(0, 0, w, h);
    this.paint(g, s, tx, ty);

    const px = s * this.player.x + tx, py = -s * this.player.y + ty;
    g.fillStyle = COLORS.cone;
    g.save();
    g.translate(px, py);
    g.rotate(-this.player.yaw);
    g.beginPath();
    g.moveTo(0, 0);
    g.arc(0, 0, 40 * u, -Math.PI / 2 - 0.55, -Math.PI / 2 + 0.55);
    g.closePath();
    g.fill();
    g.restore();
    drawArrow(g, px, py, this.player.yaw, u * 1.15);

    if (this.marker) drawPin(g, s * this.marker.x + tx, -s * this.marker.y + ty, u * 1.2);
  }

  private resize(): void {
    this.dpr = Math.min(devicePixelRatio || 1, 2);
    const ms = Math.round(this.mini.clientWidth * this.dpr);
    if (ms > 0) this.mini.width = this.mini.height = ms;
    const c = this.ui.canvas;
    const w = Math.round(c.clientWidth * this.dpr), h = Math.round(c.clientHeight * this.dpr);
    if (w > 0 && h > 0) { c.width = w; c.height = h; }
    this.dirty = true;
  }

  // ---------- big map interaction ----------

  private bindBigMapInput(): void {
    const c = this.ui.canvas;
    let drag: { x: number; y: number; sx: number; sy: number; moved: boolean } | null = null;
    const local = (e: PointerEvent | WheelEvent) => {
      const r = c.getBoundingClientRect();
      return [(e.clientX - r.left) * this.dpr, (e.clientY - r.top) * this.dpr];
    };

    c.addEventListener("pointerdown", (e) => {
      if (e.button !== 0) return;
      c.setPointerCapture(e.pointerId);
      const [x, y] = local(e);
      drag = { x, y, sx: x, sy: y, moved: false };
    });
    c.addEventListener("pointermove", (e) => {
      if (!drag) return;
      const [x, y] = local(e);
      if (!drag.moved && Math.hypot(x - drag.sx, y - drag.sy) < CLICK_SLOP_PX * this.dpr) return;
      drag.moved = true;
      const { s } = this.bigTransform();
      this.viewX -= (x - drag.x) / s;
      this.viewY += (y - drag.y) / s;
      drag.x = x;
      drag.y = y;
      this.clampView();
    });
    c.addEventListener("pointerup", (e) => {
      if (drag && !drag.moved) {
        const [x, y] = local(e);
        const { s, tx, ty } = this.bigTransform();
        this.marker = { x: (x - tx) / s, y: (ty - y) / s };
        this.updateFooter();
        this.dirty = true;
      }
      drag = null;
    });
    c.addEventListener("pointercancel", () => (drag = null));
    c.addEventListener("wheel", (e) => {
      e.preventDefault();
      const [x, y] = local(e);
      const before = this.bigTransform();
      const wx = (x - before.tx) / before.s, wy = (before.ty - y) / before.s;
      this.zoom = Math.min(BIG_MAX_ZOOM, Math.max(1, this.zoom * Math.exp(-e.deltaY * 0.0022)));
      const { s } = this.bigTransform();
      const w = c.width, h = c.height;
      this.viewX = wx - (x - w / 2) / s;
      this.viewY = wy + (y - h / 2) / s;
      this.clampView();
    }, { passive: false });
  }

  private clampView(): void {
    const { minX, minY, maxX, maxY } = this.bounds;
    this.viewX = Math.min(maxX, Math.max(minX, this.viewX));
    this.viewY = Math.min(maxY, Math.max(minY, this.viewY));
    this.dirty = true;
  }

  private updateFooter(): void {
    const { name, go } = this.ui;
    if (!this.marker) {
      name.textContent = "Click the map to drop a marker";
      name.classList.add("hint");
      go.disabled = true;
      return;
    }
    const { x, y } = this.marker;
    const inside = this.collider.hit(x, y, 0);
    let label: string;
    if (inside) label = inside.name ?? "Unnamed building";
    else {
      const near = this.collider.nearestNamed(x, y, 30);
      label = near ? `Near ${near.name}` : "Open ground";
    }
    name.textContent = label;
    name.classList.remove("hint");
    go.disabled = false;
  }

  private teleport(): void {
    if (!this.marker) return;
    this.cb.onTeleport(this.marker.x, this.marker.y);
    this.setOpen(false);
  }
}

/** Arrow at (x, y). facing uses the map convention (0 = up/north, positive = counter-clockwise). */
function drawArrow(g: CanvasRenderingContext2D, x: number, y: number, facing: number, u: number): void {
  g.save();
  g.translate(x, y);
  g.rotate(-facing);
  g.beginPath();
  g.moveTo(0, -8 * u);
  g.lineTo(6 * u, 6 * u);
  g.lineTo(0, 3 * u);
  g.lineTo(-6 * u, 6 * u);
  g.closePath();
  g.fillStyle = COLORS.arrowFill;
  g.strokeStyle = COLORS.arrowEdge;
  g.lineWidth = 1.6 * u;
  g.lineJoin = "round";
  g.stroke();
  g.fill();
  g.restore();
}

/** Map pin whose tip sits on (x, y). */
function drawPin(g: CanvasRenderingContext2D, x: number, y: number, u: number): void {
  const r = 6 * u;
  g.save();
  g.translate(x, y);
  g.beginPath();
  g.moveTo(0, 0);
  g.bezierCurveTo(-r * 0.4, -r * 0.9, -r, -r * 1.3, -r, -r * 2);
  g.arc(0, -r * 2, r, Math.PI, 0);
  g.bezierCurveTo(r, -r * 1.3, r * 0.4, -r * 0.9, 0, 0);
  g.closePath();
  g.fillStyle = COLORS.marker;
  g.strokeStyle = "rgba(40, 30, 10, 0.8)";
  g.lineWidth = 1.4 * u;
  g.fill();
  g.stroke();
  g.fillStyle = "#fff";
  g.beginPath();
  g.arc(0, -r * 2, r * 0.38, 0, Math.PI * 2);
  g.fill();
  g.restore();
}

function worldBounds(world: WorldData): Bounds {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const b of world.buildings)
    for (const [x, y] of b.footprint) {
      minX = Math.min(minX, x); maxX = Math.max(maxX, x);
      minY = Math.min(minY, y); maxY = Math.max(maxY, y);
    }
  return { minX: minX - PAD_M, minY: minY - PAD_M, maxX: maxX + PAD_M, maxY: maxY + PAD_M };
}
