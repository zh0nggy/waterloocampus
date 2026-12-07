import * as THREE from "three";
import type { MapBounds } from "./bounds";
import type { FootprintCollider } from "./collision";
import { Character } from "./character";
import type { Terrain } from "./terrain";

const EYE_HEIGHT = 1.65;
const WALK_SPEED = 1.6; // m/s, a normal walking pace
const RUN_SPEED = 5;
const RADIUS = 0.35;
const WALL_MARGIN = RADIUS + 0.25;
const GRAVITY = 20;
const JUMP_SPEED = 6;
const MOUSE_SENSITIVITY = 0.0025;
/** Mouse deltas above this (px) are checked against recent motion for glitch spikes. */
const MOUSE_SPIKE_MIN = 120;
/** A delta this many times bigger than the previous event's is suspected to be a glitch. */
const MOUSE_SPIKE_RATIO = 4;

const CAM_DISTANCE = 4.5;
const CAM_PIVOT_HEIGHT = 1.6;
const CAM_SHOULDER = 0.45;

/**
 * Player with a visible character and a third-person camera (V toggles first person).
 * position is at the feet, in Three.js world coords (x = east, y = up, z = -north).
 * getState() exposes it for the network layer.
 */
export class Player {
  readonly position = new THREE.Vector3();
  readonly character = new Character();
  /** Camera heading and tilt in radians. yaw 0 looks north (-Z). */
  yaw = 0;
  pitch = -0.2;
  /** Direction the character's body faces, same convention as yaw. */
  facing = 0;
  firstPerson = false;
  /** True while the mouse is captured; movement and look only run then. */
  active = false;
  grounded = true;
  /** True when the player is pressing against the invisible campus boundary wall. */
  hitBoundary = false;

  private keys = new Set<string>();
  private vy = 0;
  private speed = 0;
  private camDist = CAM_DISTANCE;
  private lastMouseMag = 0;
  private heldMouse: { dx: number; dy: number } | null = null;
  private heldTimer?: ReturnType<typeof setTimeout>;

  constructor(
    private camera: THREE.PerspectiveCamera,
    private dom: HTMLElement,
    private collider: FootprintCollider,
    private terrain: Terrain,
    scene: THREE.Scene,
    private bounds?: MapBounds,
  ) {
    scene.add(this.character.root);

    addEventListener("keydown", (e) => {
      this.keys.add(e.code);
      if (e.code === "KeyV" && !e.repeat) this.firstPerson = !this.firstPerson;
    });
    addEventListener("keyup", (e) => this.keys.delete(e.code));
    addEventListener("blur", () => this.keys.clear());

    document.addEventListener("pointerlockchange", () => {
      this.active = document.pointerLockElement === dom;
      if (!this.active) this.keys.clear();
      dom.dispatchEvent(new Event(this.active ? "player-lock" : "player-unlock"));
    });
    document.addEventListener("mousemove", (e) => {
      if (this.active) this.onMouseMove(e.movementX, e.movementY);
    });
  }

  /**
   * Chrome on Windows occasionally reports a bogus huge movement in pointer lock when the mouse
   * moves fast (the hidden cursor warps back to center), which snaps the camera. A delta far
   * bigger than the recent motion is held for one event: if the next event keeps going the same
   * way it was a real flick and both are applied, if not it was an isolated glitch and is dropped.
   */
  private onMouseMove(dx: number, dy: number): void {
    const mag = Math.max(Math.abs(dx), Math.abs(dy));
    const held = this.heldMouse;
    if (held) {
      this.heldMouse = null;
      clearTimeout(this.heldTimer);
      const sameWay = dx * held.dx + dy * held.dy > 0;
      const heldMag = Math.max(Math.abs(held.dx), Math.abs(held.dy));
      if (sameWay && mag * MOUSE_SPIKE_RATIO >= heldMag) this.applyLook(held.dx, held.dy);
      else this.lastMouseMag = 0; // glitch: judge the next delta against a fresh baseline
    }
    const limit = Math.max(MOUSE_SPIKE_MIN, this.lastMouseMag * MOUSE_SPIKE_RATIO);
    if (mag > limit) {
      this.heldMouse = { dx, dy };
      // A flick that ends on this event never gets a follow-up, so apply it after a short wait.
      this.heldTimer = setTimeout(() => {
        const h = this.heldMouse;
        this.heldMouse = null;
        if (h && this.active) this.applyLook(h.dx, h.dy);
      }, 50);
      return;
    }
    this.applyLook(dx, dy);
  }

  private applyLook(dx: number, dy: number): void {
    this.lastMouseMag = Math.max(Math.abs(dx), Math.abs(dy));
    this.yaw -= dx * MOUSE_SENSITIVITY;
    this.pitch -= dy * MOUSE_SENSITIVITY;
  }

  lock(): void {
    // requestPointerLock returns a promise in newer browsers and rejects if lock isn't allowed.
    // Prefer raw (unaccelerated) input: it avoids the OS cursor-warp glitch that causes camera jumps.
    // Fall back to a plain lock where unadjustedMovement isn't supported.
    const req = this.dom.requestPointerLock as (opts?: { unadjustedMovement?: boolean }) => Promise<void> | void;
    let p: Promise<void> | void;
    try { p = req.call(this.dom, { unadjustedMovement: true }); } catch { p = undefined; }
    Promise.resolve(p).catch(() => Promise.resolve(this.dom.requestPointerLock()).catch(() => {}));
    this.lastMouseMag = 0;
  }

  private clampToBounds(east: number, north: number, margin = WALL_MARGIN): [number, number] {
    const b = this.bounds;
    if (!b) return [east, north];
    return [
      THREE.MathUtils.clamp(east, b.minE + margin, b.maxE - margin),
      THREE.MathUtils.clamp(north, b.minN + margin, b.maxN - margin),
    ];
  }

  private insideBounds(east: number, north: number, margin = WALL_MARGIN): boolean {
    const b = this.bounds;
    if (!b) return true;
    return east >= b.minE + margin && east <= b.maxE - margin && north >= b.minN + margin && north <= b.maxN - margin;
  }

  /** Put the player at a spot that isn't inside a building, searching outward from (east, north). */
  spawnNear(east: number, north: number): void {
    const [ce, cn] = this.clampToBounds(east, north);
    for (let r = 0; r < 300; r += 3)
      for (let a = 0; a < Math.PI * 2; a += Math.PI / 8) {
        const x = ce + Math.cos(a) * r, y = cn + Math.sin(a) * r;
        if (!this.insideBounds(x, y)) continue;
        const gy = this.terrain.surfaceHeightAt(x, y);
        if (!this.collider.hit(x, y, 6, gy)) {
          this.position.set(x, gy, -y);
          return;
        }
      }
    const gy = this.terrain.surfaceHeightAt(ce, cn);
    this.position.set(ce, gy, -cn);
  }

  /** Move to (east, north), or the nearest open spot if that's inside a building. */
  teleport(east: number, north: number): void {
    const [ce, cn] = this.clampToBounds(east, north);
    const gy = this.terrain.surfaceHeightAt(ce, cn);
    if (this.collider.hit(ce, cn, RADIUS + 0.2, gy)) this.spawnNear(ce, cn);
    else this.position.set(ce, gy, -cn);
    this.vy = 0;
    this.grounded = true;
  }

  update(dt: number): void {
    const k = this.active ? this.keys : new Set<string>();
    const fwd = (k.has("KeyW") || k.has("ArrowUp") ? 1 : 0) - (k.has("KeyS") || k.has("ArrowDown") ? 1 : 0);
    const side = (k.has("KeyD") || k.has("ArrowRight") ? 1 : 0) - (k.has("KeyA") || k.has("ArrowLeft") ? 1 : 0);
    const run = k.has("ShiftLeft") || k.has("ShiftRight");

    this.speed = 0;
    this.hitBoundary = false;
    if (fwd || side) {
      // Move relative to where the camera looks.
      const sin = Math.sin(this.yaw), cos = Math.cos(this.yaw);
      let mx = -sin * fwd + cos * side;
      let mz = -cos * fwd - sin * side;
      const len = Math.hypot(mx, mz);
      mx /= len; mz /= len;
      const step = (run ? RUN_SPEED : WALK_SPEED) * dt;
      const before = this.position.clone();
      this.tryMove(mx * step, mz * step);
      this.speed = before.distanceTo(this.position) / dt;
      this.turnToward(Math.atan2(-mx, -mz), dt);
    }

    const groundY = this.terrain.surfaceHeightAt(this.position.x, -this.position.z);
    if (this.grounded && k.has("Space")) { this.vy = JUMP_SPEED; this.grounded = false; }
    if (this.grounded) {
      if (this.position.y - groundY <= 0.45) {
        this.position.y = groundY;
        this.vy = 0;
      } else {
        this.grounded = false;
      }
    }
    if (!this.grounded) {
      this.vy -= GRAVITY * dt;
      this.position.y += this.vy * dt;
      if (this.position.y <= groundY) {
        this.position.y = groundY;
        this.vy = 0;
        this.grounded = true;
      }
    }

    const c = this.character.root;
    c.position.copy(this.position);
    c.rotation.y = this.facing;
    c.visible = !this.firstPerson;
    this.character.animate(dt, this.speed, this.grounded);

    this.updateCamera(dt);
  }

  private turnToward(target: number, dt: number): void {
    let d = target - this.facing;
    d = Math.atan2(Math.sin(d), Math.cos(d)); // shortest way round
    this.facing += d * Math.min(1, dt * 12);
  }

  private updateCamera(dt: number): void {
    this.pitch = THREE.MathUtils.clamp(this.pitch, -1.3, this.firstPerson ? 1.3 : 0.7);
    this.camera.rotation.set(this.pitch, this.yaw, 0, "YXZ");

    if (this.firstPerson) {
      this.camera.position.set(this.position.x, this.position.y + EYE_HEIGHT, this.position.z);
      return;
    }

    // Orbit behind the character, slightly over the right shoulder.
    const sin = Math.sin(this.yaw), cos = Math.cos(this.yaw);
    const cp = Math.cos(this.pitch), sp = Math.sin(this.pitch);
    const look = new THREE.Vector3(-sin * cp, sp, -cos * cp);
    const pivot = new THREE.Vector3(
      this.position.x + cos * CAM_SHOULDER,
      this.position.y + CAM_PIVOT_HEIGHT,
      this.position.z - sin * CAM_SHOULDER,
    );

    // Pull the camera in if a building volume, hillside, or campus map boundary is between it and the character.
    let allowed = CAM_DISTANCE;
    for (let d = 0.5; d <= CAM_DISTANCE; d += 0.25) {
      const x = pivot.x - look.x * d, y = pivot.y - look.y * d, z = pivot.z - look.z * d;
      const b = this.collider.hit(x, -z, 0.25, y, 0.3);
      const gy = this.terrain.heightAt(x, -z);
      const out = !this.insideBounds(x, -z, 0.35);
      if (b || out || y < gy + 0.35) { allowed = Math.max(0.6, d - 0.3); break; }
    }
    this.camDist = allowed < this.camDist ? allowed : this.camDist + (allowed - this.camDist) * Math.min(1, dt * 4);
    this.camera.position.copy(pivot).addScaledVector(look, -this.camDist);
  }

  /** Move per axis so you slide along building walls and the invisible map border instead of sticking. */
  private tryMove(dx: number, dz: number): void {
    const p = this.position;
    let nx = p.x + dx;
    if (this.bounds) {
      const minX = this.bounds.minE + WALL_MARGIN;
      const maxX = this.bounds.maxE - WALL_MARGIN;
      if (nx < minX) { nx = minX; this.hitBoundary = true; }
      else if (nx > maxX) { nx = maxX; this.hitBoundary = true; }
    }
    const elevX = Math.max(p.y, this.terrain.surfaceHeightAt(nx, -p.z));
    if (!this.collider.hit(nx, -p.z, RADIUS, elevX)) p.x = nx;

    let nz = p.z + dz;
    if (this.bounds) {
      // Three.js z = -north, so north in [minN + margin, maxN - margin] maps to z in [-(maxN - margin), -(minN + margin)].
      const minZ = -(this.bounds.maxN - WALL_MARGIN);
      const maxZ = -(this.bounds.minN + WALL_MARGIN);
      if (nz < minZ) { nz = minZ; this.hitBoundary = true; }
      else if (nz > maxZ) { nz = maxZ; this.hitBoundary = true; }
    }
    const elevZ = Math.max(p.y, this.terrain.surfaceHeightAt(p.x, -nz));
    if (!this.collider.hit(p.x, -nz, RADIUS, elevZ)) p.z = nz;
  }

  /** Feet position in world coords (x = east, z = -north) plus body heading, ready to send over the network. */
  getState(): { x: number; y: number; z: number; yaw: number } {
    const p = this.position;
    return { x: p.x, y: p.y, z: p.z, yaw: this.facing };
  }
}
