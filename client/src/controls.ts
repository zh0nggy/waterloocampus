import { MathUtils } from "three";
import type { Motion, Player } from "./player";

const keys = new Set([
  "KeyW", "KeyA", "KeyS", "KeyD",
  "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight",
  "ShiftLeft", "ShiftRight",
  "Space", "KeyC",
]);

/** Keyboard and drag-to-look are always available; capture is an optional mouse shortcut. */
export class ExplorerControls {
  private held = new Set<string>();
  private jump = false;
  private drag?: { id: number; x: number; y: number; distance: number };
  private stickId?: number;
  private stick = document.getElementById("stick")!;
  private strafe = 0;
  private forward = 0;
  private fast = false;
  private lastMouseMag = 0;
  private heldMouse?: { dx: number; dy: number };
  private heldTimer?: ReturnType<typeof setTimeout>;

  constructor(
    private canvas: HTMLCanvasElement,
    private player: Player,
    private paused: () => boolean,
    private onBike: (action: "spawn" | "scooter" | "interact") => void,
    private onView?: () => void,
    private onGhost?: () => void,
  ) {
    addEventListener("keydown", e => {
      if (this.paused() || e.altKey || e.ctrlKey || e.metaKey) return;
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLSelectElement
      ) return;
      if (e.code === "Space") {
        if (e.target instanceof HTMLButtonElement && e.target.matches(":focus-visible")) return;
        e.preventDefault();
        this.held.add(e.code);
        if (!e.repeat) this.jump = true;
      } else if (keys.has(e.code)) {
        e.preventDefault();
        this.held.add(e.code);
      } else if ((e.code === "KeyB" || e.code === "KeyQ" || e.code === "KeyE") && !e.repeat) {
        e.preventDefault();
        this.onBike(e.code === "KeyB" ? "spawn" : e.code === "KeyQ" ? "scooter" : "interact");
      } else if (e.code === "KeyV" && !e.repeat) {
        e.preventDefault();
        this.onView?.();
      } else if (e.code === "KeyG" && !e.repeat && this.onGhost) {
        e.preventDefault();
        this.onGhost();
      }
    });
    addEventListener("keyup", e => this.held.delete(e.code));
    addEventListener("blur", () => this.reset());
    document.addEventListener("visibilitychange", () => { if (document.hidden) this.reset(); });

    // Click for free look. Dragging works on touch screens and in embedded browsers
    // without pointer lock; a tap on the scene never triggers a synthetic jump.
    canvas.addEventListener("pointerdown", e => {
      if (this.paused() || this.drag || this.captured || e.button !== 0) return;
      canvas.setPointerCapture(e.pointerId);
      this.drag = { id: e.pointerId, x: e.clientX, y: e.clientY, distance: 0 };
    });
    canvas.addEventListener("pointermove", e => {
      const d = this.drag;
      if (d?.id !== e.pointerId || this.paused()) return;
      const dx = e.clientX - d.x, dy = e.clientY - d.y;
      d.x = e.clientX; d.y = e.clientY;
      d.distance += Math.hypot(dx, dy);
      this.look(dx, dy, e.pointerType === "touch" ? 0.006 : 0.0045);
    });
    canvas.addEventListener("pointerup", e => {
      if (this.drag?.id !== e.pointerId) return;
      const lock = this.drag.distance < 4 && e.pointerType === "mouse";
      this.drag = undefined;
      if (lock && !this.paused()) void this.lock();
    });
    canvas.addEventListener("lostpointercapture", e => {
      if (this.drag?.id === e.pointerId) this.drag = undefined;
    });
    canvas.addEventListener("wheel", e => {
      if (this.paused() || e.ctrlKey || this.player.firstPerson) return;
      e.preventDefault();
      const amount = e.deltaMode === 0 ? e.deltaY * 0.005 : e.deltaY * 0.19;
      this.player.zoom = MathUtils.clamp(this.player.zoom + amount, 2.7, 8);
    }, { passive: false });
    document.addEventListener("pointerlockchange", () => {
      document.body.classList.toggle("captured", this.captured);
      if (!this.captured) this.reset();
    });
    document.addEventListener("mousemove", e => {
      if (this.captured && !this.paused()) this.onMouseMove(e.movementX, e.movementY);
    });

    const stick = this.stick;
    const update = (e: PointerEvent) => {
      const r = stick.getBoundingClientRect(), radius = r.width * 0.33;
      const x = (e.clientX - r.left - r.width / 2) / radius;
      const y = (e.clientY - r.top - r.height / 2) / radius;
      const len = Math.hypot(x, y);
      const scale = len < 0.13 ? 0 : 1 / Math.max(1, len);
      this.strafe = x * scale;
      this.forward = -y * scale;
      this.fast = len > 1.26;
      stick.style.setProperty("--x", this.strafe * radius + "px");
      stick.style.setProperty("--y", -this.forward * radius + "px");
    };
    stick.addEventListener("pointerdown", e => {
      if (this.paused() || this.stickId !== undefined) return;
      this.stickId = e.pointerId;
      stick.setPointerCapture(e.pointerId);
      update(e);
    });
    stick.addEventListener("pointermove", e => { if (e.pointerId === this.stickId) update(e); });
    stick.addEventListener("lostpointercapture", e => { if (e.pointerId === this.stickId) this.releaseStick(); });
    document.getElementById("jump")!.addEventListener("pointerdown", () => { if (!this.paused()) this.jump = true; });
  }

  get captured(): boolean { return document.pointerLockElement === this.canvas; }

  private releaseStick(): void {
    this.stickId = undefined;
    this.strafe = this.forward = 0;
    this.fast = false;
    this.stick.style.removeProperty("--x");
    this.stick.style.removeProperty("--y");
  }

  reset(): void {
    this.held.clear();
    this.releaseStick();
    this.drag = undefined;
    this.jump = false;
    this.lastMouseMag = 0;
    this.heldMouse = undefined;
    clearTimeout(this.heldTimer);
    this.player.stop();
    if (this.captured) document.exitPointerLock();
  }

  read(): Motion {
    const held = (code: string) => Number(this.held.has(code));
    const jump = this.jump;
    this.jump = false;
    return {
      forward: (held("KeyW") || held("ArrowUp")) - (held("KeyS") || held("ArrowDown")) + this.forward,
      side: held("KeyD") - held("KeyA") + this.strafe,
      vertical: this.paused() ? 0 : held("Space") - held("KeyC"),
      turn: held("ArrowRight") - held("ArrowLeft"),
      sprint: this.held.has("ShiftLeft") || this.held.has("ShiftRight") || this.fast,
      jumpPressed: jump,
    };
  }

  private async lock(): Promise<void> {
    if (!this.canvas.requestPointerLock) return;
    try {
      await this.canvas.requestPointerLock({ unadjustedMovement: true });
    } catch {
      if (this.paused()) return;
      try { await this.canvas.requestPointerLock(); } catch { /* drag-to-look stays active */ }
    }
  }

  private look(dx: number, dy: number, scale = 0.0025): void {
    this.player.yaw -= dx * scale;
    this.player.pitch -= dy * scale;
    this.lastMouseMag = Math.max(Math.abs(dx), Math.abs(dy));
  }

  /** Discard a lone cursor-warp spike on Windows, but keep consecutive large movements. */
  private onMouseMove(dx: number, dy: number): void {
    const mag = Math.max(Math.abs(dx), Math.abs(dy));
    if (this.heldMouse) {
      const h = this.heldMouse;
      this.heldMouse = undefined;
      clearTimeout(this.heldTimer);
      if (dx * h.dx + dy * h.dy > 0 && mag * 4 >= Math.max(Math.abs(h.dx), Math.abs(h.dy))) {
        this.look(h.dx, h.dy);
      } else this.lastMouseMag = 0;
    }
    if (mag > Math.max(120, this.lastMouseMag * 4)) {
      this.heldMouse = { dx, dy };
      this.heldTimer = setTimeout(() => {
        const h = this.heldMouse;
        this.heldMouse = undefined;
        if (h && this.captured && !this.paused()) this.look(h.dx, h.dy);
      }, 50);
    } else this.look(dx, dy);
  }
}
