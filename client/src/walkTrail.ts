import { zoneAt } from "./zones";

export interface TrailPoint {
  x: number;
  y: number;
  zone?: string;
}

const STORAGE_KEY = "waterloo.testTrail.v1";
const MIN_STEP_M = 1.2;
const TELEPORT_BREAK_M = 15;
const MAX_POINTS = 25_000;
const SAVE_DEBOUNCE_MS = 1200;

/**
 * Records the player's walked path on the test server so testers can see covered streets
 * on the minimap & big map and clear either one verification area or everything.
 */
export class WalkTrail {
  private strokes: TrailPoint[][] = [];
  private active: TrailPoint[] | null = null;
  private anchor: TrailPoint | null = null;
  private cachedPath: Path2D | null = null;
  private cachedPathVersion = -1;
  private saveTimer: ReturnType<typeof setTimeout> | undefined;
  private totalPoints = 0;

  /** Increments whenever points are added or cleared. */
  version = 0;

  constructor() {
    this.load();
    addEventListener("pagehide", () => this.flushSave());
  }

  /** Record the player's current position `(east, north)` metres. Returns true if the trail changed. */
  record(e: number, n: number): boolean {
    if (!Number.isFinite(e) || !Number.isFinite(n)) return false;

    if (!this.anchor) {
      this.anchor = { x: e, y: n, zone: zoneAt(e, n) };
      return false;
    }

    const prev = this.active ? this.active[this.active.length - 1] : this.anchor;
    const dist = Math.hypot(e - prev.x, n - prev.y);
    if (dist < MIN_STEP_M) return false;

    const pt: TrailPoint = { x: e, y: n, zone: zoneAt(e, n) };
    if (dist > TELEPORT_BREAK_M) {
      // Teleport or spawn jump: start fresh without connecting a straight line across campus.
      this.active = null;
      this.anchor = pt;
      return false;
    }

    if (!this.active) {
      this.active = [this.anchor, pt];
      this.strokes.push(this.active);
      this.totalPoints += 2;
    } else {
      this.active.push(pt);
      this.totalPoints += 1;
    }
    this.anchor = pt;
    this.trimIfNeeded();
    this.bump();
    return true;
  }

  /** Break the active polyline (called on spawn and map teleport). */
  breakStroke(e?: number, n?: number): void {
    this.active = null;
    this.anchor = e !== undefined && n !== undefined && Number.isFinite(e) && Number.isFinite(n)
      ? { x: e, y: n, zone: zoneAt(e, n) }
      : null;
  }

  /** Clear every recorded path across the entire campus. */
  clearAll(): number {
    const removed = this.totalPoints;
    this.strokes = [];
    this.active = null;
    this.totalPoints = 0;
    if (removed > 0) {
      this.bump(true);
    }
    return removed;
  }

  /** Clear all recorded path segments inside a single verification zone (e.g. "A14"). */
  clearZone(zoneId: string): number {
    if (!zoneId) return 0;
    const before = this.totalPoints;
    const nextStrokes: TrailPoint[][] = [];
    let nextTotal = 0;

    for (const stroke of this.strokes) {
      let run: TrailPoint[] = [];
      for (const pt of stroke) {
        if (pt.zone === zoneId) {
          if (run.length >= 2) {
            nextStrokes.push(run);
            nextTotal += run.length;
          }
          run = [];
        } else {
          run.push(pt);
        }
      }
      if (run.length >= 2) {
        nextStrokes.push(run);
        nextTotal += run.length;
      }
    }

    if (nextTotal === before) return 0;
    this.strokes = nextStrokes;
    this.totalPoints = nextTotal;
    // Break active stroke so further walking starts cleanly from the player's current spot.
    this.active = null;
    this.bump(true);
    return before - nextTotal;
  }

  hasAny(): boolean {
    return this.strokes.length > 0;
  }

  hasZone(zoneId: string): boolean {
    for (const stroke of this.strokes) {
      for (const pt of stroke) {
        if (pt.zone === zoneId) return true;
      }
    }
    return false;
  }

  /** Zones that currently have traced paths, sorted by ID with walked distance in metres. */
  tracedZones(): { id: string; meters: number }[] {
    const distByZone = new Map<string, number>();
    for (const stroke of this.strokes) {
      for (let i = 1; i < stroke.length; i++) {
        const a = stroke[i - 1], b = stroke[i];
        const d = Math.hypot(b.x - a.x, b.y - a.y);
        const z = b.zone ?? a.zone;
        if (z) distByZone.set(z, (distByZone.get(z) ?? 0) + d);
      }
    }
    return [...distByZone.entries()]
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([id, meters]) => ({ id, meters }));
  }

  /** Cached world-metre Path2D for O(1) per-frame rendering on both minimap and big map. */
  getPath(): Path2D | null {
    if (this.strokes.length === 0) return null;
    if (this.cachedPath && this.cachedPathVersion === this.version) return this.cachedPath;
    const path = new Path2D();
    for (const stroke of this.strokes) {
      if (stroke.length < 2) continue;
      path.moveTo(stroke[0].x, stroke[0].y);
      for (let i = 1; i < stroke.length; i++) {
        path.lineTo(stroke[i].x, stroke[i].y);
      }
    }
    this.cachedPath = path;
    this.cachedPathVersion = this.version;
    return path;
  }

  private trimIfNeeded(): void {
    while (this.totalPoints > MAX_POINTS && this.strokes.length > 0) {
      const oldest = this.strokes[0];
      if (oldest === this.active) {
        const drop = Math.min(oldest.length - 2, this.totalPoints - MAX_POINTS);
        if (drop <= 0) break;
        oldest.splice(0, drop);
        this.totalPoints -= drop;
      } else {
        this.strokes.shift();
        this.totalPoints -= oldest.length;
      }
    }
  }

  private bump(immediateSave = false): void {
    this.version++;
    this.cachedPath = null;
    if (immediateSave) {
      this.flushSave();
    } else if (!this.saveTimer) {
      this.saveTimer = setTimeout(() => this.flushSave(), SAVE_DEBOUNCE_MS);
    }
  }

  private flushSave(): void {
    if (this.saveTimer) {
      clearTimeout(this.saveTimer);
      this.saveTimer = undefined;
    }
    try {
      if (this.strokes.length === 0) {
        localStorage.removeItem(STORAGE_KEY);
        return;
      }
      // Compact encoding: array of flat [x, y, x, y, ...] rounded to 0.1 m.
      const encoded = this.strokes.map(stroke => {
        const flat: number[] = new Array(stroke.length * 2);
        for (let i = 0; i < stroke.length; i++) {
          flat[i * 2] = Math.round(stroke[i].x * 10) / 10;
          flat[i * 2 + 1] = Math.round(stroke[i].y * 10) / 10;
        }
        return flat;
      });
      localStorage.setItem(STORAGE_KEY, JSON.stringify(encoded));
    } catch {
      // Storage may be unavailable or full.
    }
  }

  private load(): void {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return;
      for (const flat of parsed) {
        if (!Array.isArray(flat) || flat.length < 4) continue;
        const stroke: TrailPoint[] = [];
        for (let i = 0; i + 1 < flat.length; i += 2) {
          const x = Number(flat[i]), y = Number(flat[i + 1]);
          if (Number.isFinite(x) && Number.isFinite(y)) {
            stroke.push({ x, y, zone: zoneAt(x, y) });
          }
        }
        if (stroke.length >= 2) {
          this.strokes.push(stroke);
          this.totalPoints += stroke.length;
        }
      }
      this.trimIfNeeded();
      if (this.strokes.length > 0) this.version++;
    } catch {
      // Ignore corrupt or blocked storage.
    }
  }
}
