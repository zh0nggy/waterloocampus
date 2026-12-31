import type { WorldData } from "@wc/shared";
import type { MapBounds } from "./bounds";
import type { FootprintCollider } from "./collision";
import type { WalkTrail } from "./walkTrail";
import { STATUS_COLOR, ZONE_COLOR, ZONES, zoneAt, zoneBorders, type ZoneStatus } from "./zones";

// Shared base map. Only the full map draws area names.
const COLORS = {
  outOfBounds: "#728a5f",
  borderStroke: "rgba(30, 34, 54, 0.45)",
  grass: "#8db368",
  water: "#7eb8db",
  waterEdge: "#5c98bd",
  parking: "#b8b5ad",
  parkingEdge: "#9a968c",
  roadEdge: "#c8bea6",
  road: "#f7f1e3",
  service: "#efe7d4",
  footway: "#e5decb",
  railCasing: "rgba(247, 241, 227, 0.72)",
  rail: "#3a404a",
  railTies: "#2d333c",
  buildingShadow: "rgba(70, 60, 40, 0.22)",
  building: "#ebe4d4",
  buildingEdge: "#8a8478",
  arrowFill: "#fff",
  arrowEdge: "#1d2932",
  cone: "rgba(255, 250, 240, 0.32)",
  marker: "#e4b429",
  ink: "rgba(20, 24, 50, 0.55)",
  trailCasing: "rgba(10, 22, 48, 0.86)",
  trail: "#00e5ff",
};

const BAKE_SCALE = 1.5; // bake-canvas pixels per metre (minimap source image)
const PAD_M = 60;
const MINI_RADIUS_M = 105; // metres from the centre to the minimap's edge
const BIG_MARGIN_PX = 0;

// Label centres in percentages of the north-up map, based on docs/campus_areas_delimited.png.
// Compact placements give the smaller University Plaza and academic labels room to wrap.
type LabelStyle = "main" | "district" | "lake" | "park" | "neighbourhood" | "local";
type AreaLabel = [style: LabelStyle, name: string, x: number, y: number, compact?: [x: number, y: number]];
const AREA_LABELS: AreaLabel[] = [
  ["main", "Main Campus", 50, 53.1, [40.5, 56.8]],
  ["district", "The Colleges", 40, 63.3, [33.5, 67]],
  ["district", "South Village", 80.6, 53.3, [84, 55]],
  ["district", "West Village", 20.1, 45.6],
  ["district", "North Campus", 35, 19.9, [31, 19.5]],
  ["district", "East Campus", 64.1, 26.3, [66, 23]],
  ["lake", "Columbia\nLake", 6.35, 24.5],
  ["park", "Waterloo Park", 82, 79.9],
  ["neighbourhood", "Beechwood", 23.1, 82.1],
  ["neighbourhood", "Northdale", 86.3, 21.7, [86, 16]],
  ["neighbourhood", "Research +\nTech Park", 22.2, 8.5],
  ["neighbourhood", "Columbia Tech Corridor", 61.8, 6.3],
  ["local", "SLC / Math\n& Science", 44, 41.6, [39, 41]],
  ["local", "Davis Centre\n+ Health", 49, 30.5, [45, 30.5]],
  ["local", "Engineering\n& Physics", 62.5, 46.5, [61.5, 48.7]],
  ["local", "Arts &\nEnvironment", 57.3, 69],
  ["local", "University\nPlaza", 72.75, 41.15, [76.5, 39.8]],
];

interface Bounds { minX: number; minY: number; maxX: number; maxY: number }

export interface MapCallbacks {
  prepareTeleport?(east: number, north: number): Promise<void>;
  /** Called with local (east, north) metres when the user presses Teleport. */
  onTeleport(east: number, north: number, yaw?: number): void;
  onOpen(): void;
  onTrailChange?(message: string): void;
}

/**
 * Round minimap that turns with the camera, plus a full map that fits the whole campus,
 * where you click to identify a building and teleport there.
 *
 * Coordinates: local metres, x = east, y = north. yaw/facing are radians, 0 = north, positive = turn left.
 */
export class CampusMap {
  open = false;

  private bounds: Bounds;
  private bake: HTMLCanvasElement | null = null;
  private bakeScheduled = false;
  private miniPatch: { canvas: HTMLCanvasElement; cx: number; cy: number; halfM: number; scale: number } | null = null;
  private waterPaths: Path2D[];
  private riverPath: Path2D;
  private streamPath: Path2D;
  private parkingPaths: { outer: Path2D; holes?: Path2D; full: Path2D }[];
  private railPath: Path2D;
  private buildingPaths: Path2D;
  private arterialPath: Path2D;
  private roadPath: Path2D;
  private servicePath: Path2D;
  private footwayPath: Path2D;
  private zonePath?: Path2D;
  private zoneFills: { path: Path2D; color: string }[] = [];

  private miniCtx: CanvasRenderingContext2D;
  private bigCtx: CanvasRenderingContext2D;
  private dpr = 1;

  private dirty = true;
  private requestedMapFonts = false;
  private marker: { x: number; y: number } | null = null;
  private mapSession = 0;
  private player = { x: 0, y: 0, yaw: 0 };
  private lastTrailVersion = -1;

  constructor(
    world: WorldData,
    private collider: FootprintCollider,
    private mini: HTMLCanvasElement,
    private ui: {
      back: HTMLDialogElement;
      open: HTMLButtonElement;
      canvas: HTMLCanvasElement;
      name: HTMLElement;
      go: HTMLButtonElement;
      close: HTMLButtonElement;
      trailBar?: HTMLElement;
      trailSelect?: HTMLSelectElement;
      trailClearZone?: HTMLButtonElement;
      trailClearAll?: HTMLButtonElement;
    },
    private cb: MapCallbacks,
    mapBounds?: MapBounds,
    zoneStatus?: Map<string, ZoneStatus>,
    private walkTrail?: WalkTrail,
  ) {
    this.bounds = mapBounds
      ? { minX: mapBounds.minE, minY: mapBounds.minN, maxX: mapBounds.maxE, maxY: mapBounds.maxN }
      : worldBounds(world);
    this.waterPaths = (world.water ?? []).map((w) => {
      const path = new Path2D();
      traceRing(path, w.footprint);
      for (const h of w.holes ?? []) traceRing(path, h);
      return path;
    });
    this.riverPath = new Path2D();
    this.streamPath = new Path2D();
    for (const ww of world.waterways ?? []) {
      const path = ww.kind === "river" ? this.riverPath : this.streamPath;
      ww.points.forEach(([x, y], i) => (i ? path.lineTo(x, y) : path.moveTo(x, y)));
    }
    this.railPath = new Path2D();
    for (const r of world.railways ?? []) {
      r.points.forEach(([x, y], i) => (i ? this.railPath.lineTo(x, y) : this.railPath.moveTo(x, y)));
    }
    this.parkingPaths = (world.parking ?? [])
      .filter((lot) => !lot.road && lot.footprint.length >= 3)
      .map((lot) => {
        const outer = new Path2D();
        traceRing(outer, lot.footprint);
        if (!lot.holes?.length) return { outer, full: outer };
        const holes = new Path2D();
        const full = new Path2D();
        traceRing(full, lot.footprint);
        for (const h of lot.holes) {
          traceRing(holes, h);
          traceRing(full, h);
        }
        return { outer, holes, full };
      });
    this.buildingPaths = new Path2D();
    for (const b of world.buildings) {
      traceRing(this.buildingPaths, b.footprint);
      for (const h of b.holes ?? []) traceRing(this.buildingPaths, h);
      for (const p of b.parts ?? []) {
        if ((p.minHeight ?? 0) < 2.2) {
          for (const h of p.holes ?? []) traceRing(this.buildingPaths, h);
        }
      }
    }
    this.arterialPath = new Path2D();
    this.roadPath = new Path2D();
    this.servicePath = new Path2D();
    this.footwayPath = new Path2D();
    for (const p of world.paths) {
      const path =
        p.kind === "arterial" ? this.arterialPath
        : p.kind === "road" ? this.roadPath
        : p.kind === "service" ? this.servicePath
        : this.footwayPath;
      p.points.forEach(([x, y], i) => (i ? path.lineTo(x, y) : path.moveTo(x, y)));
    }
    for (const lane of world.parkingLanes ?? []) {
      lane.forEach(([x, y], i) => (i ? this.servicePath.lineTo(x, y) : this.servicePath.moveTo(x, y)));
    }

    if (zoneStatus) {
      for (const [id, state] of zoneStatus) {
        const path = new Path2D();
        traceRing(path, ZONES.get(id) ?? []);
        this.zoneFills.push({ path, color: STATUS_COLOR[state] });
      }
      this.zonePath = new Path2D();
      for (const [a, b] of zoneBorders()) {
        this.zonePath.moveTo(...a);
        this.zonePath.lineTo(...b);
      }
    }

    this.miniCtx = mini.getContext("2d")!;
    this.bigCtx = ui.canvas.getContext("2d")!;
    ui.canvas.setAttribute("aria-description", AREA_LABELS.map(([, name]) => name.replace("\n", " ")).join(", "));
    this.resize();
    addEventListener("resize", () => this.resize());
    if (!document.body.classList.contains("loading")) this.scheduleBackgroundBake();

    ui.open.addEventListener("click", () => this.setOpen(true));
    ui.close.addEventListener("click", () => this.setOpen(false));
    ui.go.addEventListener("click", () => this.teleport());
    ui.back.addEventListener("pointerdown", (e) => { if (e.target === ui.back) this.setOpen(false); });
    ui.back.addEventListener("cancel", () => this.setOpen(false));
    addEventListener("keydown", (e) => {
      if (document.body.classList.contains("loading") || e.repeat || e.ctrlKey || e.altKey || e.metaKey) return;
      if (e.code === "KeyM" && (this.open || !document.querySelector("dialog[open]"))) {
        e.preventDefault();
        this.setOpen(!this.open);
      }
    });
    this.bindBigMapInput();
    if (this.walkTrail && ui.trailBar && ui.trailSelect && ui.trailClearZone && ui.trailClearAll) {
      ui.trailBar.hidden = false;
      ui.trailSelect.addEventListener("change", () => this.syncTrailButtons());
      ui.trailClearZone.addEventListener("click", () => {
        const zone = ui.trailSelect?.value;
        if (!zone || !this.walkTrail?.clearZone(zone)) return;
        this.dirty = true;
        this.syncTrailUi();
        this.drawMini();
        this.cb.onTrailChange?.(`Cleared walked path in Zone ${zone}`);
      });
      ui.trailClearAll.addEventListener("click", () => {
        if (!this.walkTrail?.clearAll()) return;
        this.dirty = true;
        this.syncTrailUi();
        this.drawMini();
        this.cb.onTrailChange?.("Cleared all walked paths");
      });
      this.syncTrailUi();
    }
  }

  /** Force a big-map redraw on the next frame (e.g. after a HUD trail reset). */
  markDirty(): void {
    this.dirty = true;
    this.syncTrailUi();
  }

  setOpen(open: boolean): void {
    if (open === this.open) return;
    this.open = open;
    this.mapSession++;
    if (open) {
      this.cb.onOpen();
      this.ui.back.showModal();
      if (!this.requestedMapFonts) {
        this.requestedMapFonts = true;
        // Canvas text needs a repaint once the web fonts replace the system fallbacks.
        for (const font of ['650 16px "Source Sans 3"', 'italic 640 16px Lora']) {
          document.fonts.load(font).then(() => { this.dirty = true; }).catch(() => { /* Keep the fallback. */ });
        }
      }
      this.resize();
      this.updateFooter();
      this.syncTrailUi(zoneAt(this.player.x, this.player.y));
    } else this.ui.back.close();
  }

  /** Call once per frame with the player's position and the camera heading. */
  update(east: number, north: number, yaw: number): void {
    this.player = { x: east, y: north, yaw };
    if (this.walkTrail && this.walkTrail.version !== this.lastTrailVersion) {
      this.lastTrailVersion = this.walkTrail.version;
      this.dirty = true;
      if (this.open) this.syncTrailUi();
    }
    this.drawMini();
    if (this.open && this.dirty) this.drawBig();
  }

  // ---------- drawing ----------

  /** Draw water, parking lots, roads, paths, railways and buildings in metre coordinates. px = s*x + tx, py = -s*y + ty. */
  private paint(g: CanvasRenderingContext2D, s: number, tx: number, ty: number): void {
    g.setTransform(s, 0, 0, -s, tx, ty);
    g.lineCap = g.lineJoin = "round";
    const minPx = (px: number, m: number) => Math.max(m, px / s);

    // Water bodies and creeks/streams beneath roads & bridges (shoreline pass then interior fill pass).
    const riverW = minPx(2.8, 7.0);
    const streamW = minPx(1.8, 3.8);
    const shorePad = minPx(1.0, 1.2);
    g.strokeStyle = COLORS.waterEdge;
    g.lineWidth = shorePad * 2;
    for (const wp of this.waterPaths) g.stroke(wp);
    g.lineWidth = riverW + shorePad * 2;
    g.stroke(this.riverPath);
    g.lineWidth = streamW + shorePad * 2;
    g.stroke(this.streamPath);

    g.fillStyle = COLORS.water;
    for (const wp of this.waterPaths) g.fill(wp, "evenodd");
    g.strokeStyle = COLORS.water;
    g.lineWidth = riverW;
    g.stroke(this.riverPath);
    g.lineWidth = streamW;
    g.stroke(this.streamPath);

    // Parking lots above water and below roads & footways (border pass then interior fill pass,
    // so adjoining/overlapping yard pieces merge seamlessly without internal seams).
    const lotPad = minPx(0.65, 0.75);
    g.strokeStyle = COLORS.parkingEdge;
    g.lineWidth = lotPad * 2;
    for (const lp of this.parkingPaths) {
      g.stroke(lp.outer);
      if (lp.holes) {
        g.save();
        g.clip(lp.outer);
        g.stroke(lp.holes);
        g.restore();
      }
    }
    g.fillStyle = COLORS.parking;
    for (const lp of this.parkingPaths) {
      if (lp.holes) {
        g.save();
        g.clip(lp.outer);
        g.fill(lp.full, "evenodd");
        g.restore();
      } else {
        g.fill(lp.outer);
      }
    }

    // Walkways beneath vehicular lanes; service drives & parking aisles crisp and narrow over asphalt.
    g.strokeStyle = COLORS.footway;
    g.lineWidth = minPx(0.85, 1.8);
    g.stroke(this.footwayPath);

    g.strokeStyle = COLORS.service;
    g.lineWidth = minPx(1.25, 2.8);
    g.stroke(this.servicePath);

    // Street hierarchy (arterial > road): casing pass first so intersections merge seamlessly.
    g.strokeStyle = COLORS.roadEdge;
    g.lineWidth = minPx(2.3, 7.2);
    g.stroke(this.roadPath);
    g.lineWidth = minPx(3.0, 9.4);
    g.stroke(this.arterialPath);
    g.strokeStyle = COLORS.road;
    g.lineWidth = minPx(1.5, 5.4);
    g.stroke(this.roadPath);
    g.lineWidth = minPx(2.0, 7.4);
    g.stroke(this.arterialPath);

    // Train & ION LRT tracks above water bridges and at-grade road crossings, below buildings.
    g.strokeStyle = COLORS.railCasing;
    g.lineWidth = minPx(2.8, 3.6);
    g.stroke(this.railPath);
    g.strokeStyle = COLORS.rail;
    g.lineWidth = minPx(1.2, 1.6);
    g.stroke(this.railPath);
    g.save();
    g.lineCap = "butt";
    g.strokeStyle = COLORS.railTies;
    g.lineWidth = minPx(3.8, 4.4);
    g.setLineDash([minPx(1.0, 1.3), minPx(5.5, 7.8)]);
    g.stroke(this.railPath);
    g.restore();

    const shadow = 2.2 / Math.max(1, s) + 0.6;
    g.save();
    g.translate(shadow, -shadow);
    g.fillStyle = COLORS.buildingShadow;
    g.fill(this.buildingPaths, "evenodd");
    g.restore();
    g.fillStyle = COLORS.building;
    g.fill(this.buildingPaths, "evenodd");
    g.strokeStyle = COLORS.buildingEdge;
    g.lineWidth = 1 / s;
    g.stroke(this.buildingPaths);

    // Verification areas, on the test server only: green when verified, yellow when in work.
    if (this.zonePath) {
      g.globalAlpha = 0.42;
      for (const { path, color } of this.zoneFills) {
        g.fillStyle = color;
        g.fill(path);
      }
      g.globalAlpha = 1;
      g.strokeStyle = "#fff";
      g.lineWidth = minPx(4.2, 6.5);
      g.stroke(this.zonePath);
      g.strokeStyle = ZONE_COLOR;
      g.lineWidth = minPx(2.4, 4);
      g.stroke(this.zonePath);
    }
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

  private drawTrail(g: CanvasRenderingContext2D, scale: number): void {
    const path = this.walkTrail?.getPath();
    if (!path) return;
    const u = this.dpr;
    g.save();
    g.lineCap = g.lineJoin = "round";
    g.strokeStyle = COLORS.trailCasing;
    g.lineWidth = (4.8 * u) / scale;
    g.stroke(path);
    g.strokeStyle = COLORS.trail;
    g.lineWidth = (2.6 * u) / scale;
    g.stroke(path);
    g.restore();
  }

  /** Defer the 3092x2643 full-campus minimap rasterization off the startup & loading-screen critical path. */
  scheduleBackgroundBake(): void {
    if (this.bake || this.bakeScheduled) return;
    this.bakeScheduled = true;
    const run = () => {
      if (this.bake) return;
      this.bake = this.bakeCampus();
      this.miniPatch = null;
    };
    const ric = (globalThis as { requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => void }).requestIdleCallback;
    if (typeof ric === "function") ric(run, { timeout: 1200 });
    else setTimeout(run, 180);
  }

  private ensureMiniPatch(x: number, y: number): { canvas: HTMLCanvasElement; cx: number; cy: number; halfM: number; scale: number } {
    const halfM = MINI_RADIUS_M + 45;
    if (this.miniPatch && Math.hypot(x - this.miniPatch.cx, y - this.miniPatch.cy) < 35) return this.miniPatch;
    const scale = BAKE_SCALE;
    const dim = Math.ceil(halfM * 2 * scale);
    const c = this.miniPatch?.canvas ?? document.createElement("canvas");
    if (c.width !== dim || c.height !== dim) { c.width = c.height = dim; }
    const g = c.getContext("2d")!;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.fillStyle = COLORS.outOfBounds;
    g.fillRect(0, 0, dim, dim);
    const tx = dim / 2 - x * scale, ty = dim / 2 + y * scale;
    g.fillStyle = COLORS.grass;
    g.fillRect(this.bounds.minX * scale + tx, -this.bounds.maxY * scale + ty,
      (this.bounds.maxX - this.bounds.minX) * scale, (this.bounds.maxY - this.bounds.minY) * scale);
    this.paint(g, scale, tx, ty);
    this.miniPatch = { canvas: c, cx: x, cy: y, halfM, scale };
    return this.miniPatch;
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
    g.fillStyle = COLORS.outOfBounds;
    g.fillRect(0, 0, size, size);

    // Map turns so the camera's view direction points up.
    g.translate(half, half);
    g.rotate(yaw);
    const rx = -(x - this.bounds.minX) * pxPerM;
    const ry = -(this.bounds.maxY - y) * pxPerM;
    const rw = (this.bounds.maxX - this.bounds.minX) * pxPerM;
    const rh = (this.bounds.maxY - this.bounds.minY) * pxPerM;
    if (this.bake) {
      const k = pxPerM / BAKE_SCALE;
      g.drawImage(this.bake, rx, ry, this.bake.width * k, this.bake.height * k);
    } else {
      const patch = this.ensureMiniPatch(x, y);
      const k = pxPerM / patch.scale;
      const pw = patch.canvas.width * k;
      const ph = patch.canvas.height * k;
      g.drawImage(patch.canvas, (patch.cx - x) * pxPerM - pw / 2, (y - patch.cy) * pxPerM - ph / 2, pw, ph);
    }
    g.strokeStyle = COLORS.borderStroke;
    g.lineWidth = 1.5 * u;
    g.strokeRect(rx, ry, rw, rh);
    if (this.walkTrail?.hasAny()) {
      g.save();
      g.scale(pxPerM, -pxPerM);
      g.translate(-x, -y);
      this.drawTrail(g, pxPerM);
      g.restore();
    }
    g.setTransform(1, 0, 0, 1, half, half);

    // Marker, pinned to the rim when it's off the minimap.
    const marker = this.marker;
    if (marker) {
      const vx = (marker.x - x) * pxPerM, vy = -(marker.y - y) * pxPerM;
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
    g.arc(0, 0, Math.min(52 * u, half * 0.78), -Math.PI / 2 - 0.55, -Math.PI / 2 + 0.55);
    g.closePath();
    g.fill();
    drawArrow(g, 0, 0, 0, Math.max(0.75 * u, size / 120));
    g.restore();
  }

  /** Scale and offset that fit the whole campus inside the canvas, centred. */
  private bigTransform(): { s: number; tx: number; ty: number } {
    const w = this.ui.canvas.width, h = this.ui.canvas.height;
    const m = BIG_MARGIN_PX * this.dpr;
    const { minX, minY, maxX, maxY } = this.bounds;
    const s = Math.min((w - m * 2) / (maxX - minX), (h - m * 2) / (maxY - minY));
    const cx = (minX + maxX) / 2, cy = (minY + maxY) / 2;
    return { s, tx: w / 2 - s * cx, ty: h / 2 + s * cy };
  }

  private drawBig(): void {
    this.dirty = false;
    const g = this.bigCtx, w = this.ui.canvas.width, h = this.ui.canvas.height;
    const { s, tx, ty } = this.bigTransform();
    const u = this.dpr;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.fillStyle = COLORS.outOfBounds;
    g.fillRect(0, 0, w, h);

    // Clip campus map strictly to the playable map bounds and frame the border.
    const bx = s * this.bounds.minX + tx;
    const by = -s * this.bounds.maxY + ty;
    const bw = s * (this.bounds.maxX - this.bounds.minX);
    const bh = s * (this.bounds.maxY - this.bounds.minY);
    g.save();
    g.beginPath();
    g.rect(bx, by, bw, bh);
    g.clip();
    g.fillStyle = COLORS.grass;
    g.fillRect(bx, by, bw, bh);
    this.paint(g, s, tx, ty);
    if (this.walkTrail?.hasAny()) {
      g.save();
      g.setTransform(s, 0, 0, -s, tx, ty);
      this.drawTrail(g, s);
      g.restore();
    }
    g.restore();

    g.strokeStyle = COLORS.borderStroke;
    g.lineWidth = 1.5 * u;
    g.strokeRect(bx, by, bw, bh);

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
    drawAreaLabels(g, bx, by, bw, bh, u);
    drawArrow(g, px, py, this.player.yaw, u * 1.15);

    if (this.marker) drawPin(g, s * this.marker.x + tx, -s * this.marker.y + ty, u * 1.2);
  }

  private resize(): void {
    this.dpr = Math.min(devicePixelRatio || 1, 2);
    const ms = Math.round(this.mini.clientWidth * this.dpr);
    if (ms > 0) this.mini.width = this.mini.height = ms;
    const c = this.ui.canvas;
    // Size the big map to the playable area's aspect ratio so nothing outside the border is shown.
    const { minX, minY, maxX, maxY } = this.bounds;
    const aspect = (maxX - minX) / (maxY - minY);
    // On short landscape screens the controls sit beside the map to keep the names legible.
    const sidePanel = innerWidth >= 560 && innerHeight <= 480;
    this.ui.back.classList.toggle("map-landscape", sidePanel);
    const maxW = sidePanel ? innerWidth - 248 : Math.min(innerWidth - (innerWidth <= 640 ? 52 : 64), 880);
    const trailExtra = this.walkTrail ? 52 : 0;
    const reserved = sidePanel ? 56 : (innerWidth <= 640 ? 218 : 174) + trailExtra;
    const maxH = Math.max(220, Math.min(innerHeight - reserved, 700));
    const cssW = Math.min(maxW, maxH * aspect);
    c.style.width = `${Math.round(cssW)}px`;
    c.style.height = `${Math.round(cssW / aspect)}px`;
    const w = Math.round(c.clientWidth * this.dpr), h = Math.round(c.clientHeight * this.dpr);
    if (w > 0 && h > 0) { c.width = w; c.height = h; }
    this.dirty = true;
  }

  // ---------- big map interaction ----------

  private bindBigMapInput(): void {
    const c = this.ui.canvas;
    c.addEventListener("pointerdown", (e) => {
      if (e.button !== 0) return;
      const r = c.getBoundingClientRect();
      const x = (e.clientX - r.left) * this.dpr, y = (e.clientY - r.top) * this.dpr;
      const { s, tx, ty } = this.bigTransform();
      const rawX = (x - tx) / s;
      const rawY = (ty - y) / s;
      this.marker = {
        x: Math.max(this.bounds.minX + 1, Math.min(this.bounds.maxX - 1, rawX)),
        y: Math.max(this.bounds.minY + 1, Math.min(this.bounds.maxY - 1, rawY)),
      };
      this.updateFooter();
      if (this.walkTrail && this.marker) {
        const clickedZone = zoneAt(this.marker.x, this.marker.y);
        if (clickedZone && this.walkTrail.hasZone(clickedZone)) this.syncTrailUi(clickedZone);
      }
      this.dirty = true;
    });
  }

  private syncTrailUi(preferZone?: string): void {
    const { trailSelect, trailClearAll } = this.ui;
    if (!this.walkTrail || !trailSelect || !trailClearAll) return;
    const prev = trailSelect.value;
    const zones = this.walkTrail.tracedZones();
    trailSelect.replaceChildren();
    if (zones.length === 0) {
      const empty = new Option("No walked paths yet", "");
      empty.disabled = true;
      trailSelect.add(empty);
      trailSelect.value = "";
      trailSelect.disabled = true;
    } else {
      trailSelect.disabled = false;
      for (const { id, meters } of zones) {
        const dist = meters >= 1000 ? `${(meters / 1000).toFixed(2)} km` : `${Math.round(meters)} m`;
        trailSelect.add(new Option(`${id} (${dist})`, id));
      }
      const pick = (preferZone && zones.some(z => z.id === preferZone) && preferZone)
        || (prev && zones.some(z => z.id === prev) && prev)
        || zones[0].id;
      trailSelect.value = pick;
    }
    trailClearAll.disabled = !this.walkTrail.hasAny();
    this.syncTrailButtons();
  }

  private syncTrailButtons(): void {
    const { trailSelect, trailClearZone } = this.ui;
    if (!trailSelect || !trailClearZone) return;
    const zone = trailSelect.value;
    trailClearZone.disabled = !zone;
    trailClearZone.textContent = zone ? `Reset ${zone}` : "Reset area";
  }

  private updateFooter(): void {
    const { name, go } = this.ui;
    go.disabled = !this.marker;
    if (!this.marker) {
      name.textContent = "Click the map to drop a marker";
      name.classList.add("hint");
      return;
    }
    const { x, y } = this.marker;
    const inside = this.collider.buildingAt(x, y);
    let label: string;
    if (inside) label = inside.name ?? "Unnamed building";
    else {
      const near = this.collider.nearestNamed(x, y, 30);
      label = near ? `Near ${near.name}` : "Open ground";
    }
    name.textContent = label;
    name.classList.remove("hint");
  }

  private async teleport(): Promise<void> {
    const marker = this.marker;
    if (!marker) return;
    if (this.cb.prepareTeleport) {
      const session = this.mapSession;
      this.ui.go.disabled = true;
      this.ui.name.textContent = "Loading destination…";
      try {
        await this.cb.prepareTeleport(marker.x, marker.y);
      } catch (error) {
        console.warn("Could not load destination:", error);
        if (session === this.mapSession && marker === this.marker) {
          this.ui.name.textContent = "Couldn't load destination. Try again.";
          this.ui.go.disabled = false;
        }
        return;
      }
      if (session !== this.mapSession || marker !== this.marker) return;
    }
    this.cb.onTeleport(marker.x, marker.y);
    this.marker = null;
    this.setOpen(false);
  }
}

function drawAreaLabels(
  g: CanvasRenderingContext2D, left: number, top: number, width: number, height: number, dpr: number,
): void {
  const cssWidth = width / dpr;
  // Ease back to the geographic centres as more room becomes available.
  const compact = Math.max(0, Math.min(1, (560 - cssWidth) / 220));
  // Below 320 CSS pixels, shrink the whole type scale together to keep neighbouring labels apart.
  const unit = Math.min(dpr, width / 320);
  const districtSize = Math.max(12 * unit, width * 0.0223);
  const styles: Record<LabelStyle, [size: number, weight: number, color: string]> = {
    main: [Math.max(14 * unit, width * 0.0291), 760, "#142d44"],
    district: [districtSize, 650, "#20354a"],
    lake: [districtSize, 640, "#075d90"],
    park: [districtSize, 640, "#00613c"],
    neighbourhood: [Math.max(11 * unit, width * 0.0191), 580, "#435163"],
    local: [Math.max(9.5 * unit, width * 0.014), 580, "#344f68"],
  };
  g.save();
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.lineJoin = "round";
  g.strokeStyle = "#fffefa";
  for (const [style, name, x, y, small] of AREA_LABELS) {
    const [size, weight, color] = styles[style];
    const natural = style === "park" || style === "lake";
    g.font = natural ? `italic ${weight} ${size}px Lora, Georgia, serif` : `${weight} ${size}px "Source Sans 3", sans-serif`;
    g.fillStyle = color;
    g.lineWidth = Math.max(2.2 * unit, size * 0.185);
    const cx = small ? x + (small[0] - x) * compact : x;
    const cy = small ? y + (small[1] - y) * compact : y;
    const wrap = cssWidth <= 500 && ((style === "district" && name !== "East Campus") ||
      style === "park" || name === "Columbia Tech Corridor");
    const lines = (wrap ? name.replace(/ (\S+)$/, "\n$1") : name).split("\n");
    const halfWidth = Math.max(...lines.map(line => g.measureText(line).width)) / 2 + g.lineWidth;
    const px = left + Math.max(halfWidth, Math.min(width - halfWidth, width * cx / 100));
    const py = top + height * cy / 100;
    for (const [i, line] of lines.entries()) {
      const baseline = py + (i - (lines.length - 1) / 2) * size * 1.04;
      g.strokeText(line, px, baseline);
      g.fillText(line, px, baseline);
    }
  }
  g.restore();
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
  g.lineWidth = 2 * u;
  g.lineJoin = "round";
  g.fill();
  g.stroke();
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

function traceRing(path: Path2D, ring: [number, number][]): void {
  ring.forEach(([x, y], i) => (i ? path.lineTo(x, y) : path.moveTo(x, y)));
  path.closePath();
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
