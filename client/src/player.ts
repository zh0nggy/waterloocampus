import * as THREE from "three";
import type { MapBounds } from "./bounds";
import type { FootprintCollider } from "./collision";
import { Character, type Look } from "./character";
import type { Terrain } from "./terrain";

const WALK_SPEED = 1.85, RUN_SPEED = 5.35, RIDE_SPEED = 7.2;
const RADIUS = 0.35, BIKE_RADIUS = 0.87;
const WALL_MARGIN = BIKE_RADIUS + 0.1;
const GRAVITY = 20, JUMP_SPEED = 6;
const { clamp, damp } = THREE.MathUtils;
const angleDelta = (a: number, b: number) => Math.atan2(Math.sin(a - b), Math.cos(a - b));

export interface Motion {
  forward?: number;
  side?: number;
  turn?: number;
  sprint?: boolean;
  jump?: boolean;
}

/** Feet in world metres, with yaw 0 facing north (-Z). Also used for the network snapshot. */
export class Player {
  readonly position = new THREE.Vector3();
  readonly character: Character;
  yaw = 0;
  pitch = -0.14;
  facing = 0;
  firstPerson = false;
  grounded = true;
  hitBoundary = false;
  riding = false;
  speed = 0;
  zoom = 3.41;
  private vy = 0;
  private velocity = new THREE.Vector2();
  private camDist = this.zoom;
  private camY = 0;
  private slope = 0;
  private turn = 0;
  private look = new THREE.Vector3();
  private pivot = new THREE.Vector3();

  constructor(
    private camera: THREE.PerspectiveCamera,
    private collider: FootprintCollider,
    private terrain: Terrain,
    scene: THREE.Scene,
    private bounds?: MapBounds,
    outfit?: Look,
  ) {
    this.character = new Character(outfit);
    scene.add(this.character.root);
  }

  /** Don't materialize the rear wheel in a wall, or leave someone standing mid-jump. */
  toggleBike(): boolean {
    const p = this.position;
    if (!this.grounded || (!this.riding && this.collider.hit(p.x, -p.z, BIKE_RADIUS, p.y))) return false;
    this.riding = !this.riding;
    if (this.riding) this.facing = this.yaw;
    this.velocity.set(0, 0);
    this.slope = this.turn = this.speed = 0;
    return true;
  }

  private clampToBounds(east: number, north: number): [number, number] {
    const b = this.bounds;
    if (!b) return [east, north];
    return [
      clamp(east, b.minE + WALL_MARGIN, b.maxE - WALL_MARGIN),
      clamp(north, b.minN + WALL_MARGIN, b.maxN - WALL_MARGIN),
    ];
  }

  private insideBounds(east: number, north: number, margin = WALL_MARGIN): boolean {
    const b = this.bounds;
    return !b || (east >= b.minE + margin && east <= b.maxE - margin && north >= b.minN + margin && north <= b.maxN - margin);
  }

  /** Spawn on open ground, searching outward when a destination falls inside a footprint. */
  teleport(east: number, north: number, yaw?: number): void {
    const [ce, cn] = this.clampToBounds(east, north);
    const clearance = this.riding ? BIKE_RADIUS : RADIUS + 0.2;
    for (let r = 0; r < 300; r += r < 9 ? 1 : 3) {
      const samples = r === 0 ? 1 : 24;
      for (let i = 0; i < samples; i++) {
        const a = i * Math.PI * 2 / samples;
        const e = ce + Math.cos(a) * r, n = cn + Math.sin(a) * r;
        if (!this.insideBounds(e, n)) continue;
        const y = this.terrain.surfaceHeightAt(e, n);
        if (this.collider.hit(e, n, r > 0 ? 1.1 : clearance, y)) continue;
        this.position.set(e, y, -n);
        this.velocity.set(0, 0);
        this.vy = this.turn = this.slope = this.speed = 0;
        this.grounded = true;
        if (yaw !== undefined) this.yaw = this.facing = yaw;
        this.camY = y;
        this.camDist = this.zoom;
        return;
      }
    }
  }

  stop(): void {
    this.velocity.set(0, 0);
    this.speed = 0;
  }

  update(dt: number, { forward = 0, side = 0, turn = 0, sprint = false, jump = false }: Motion = {}): void {
    const bike = this.riding;
    if (bike) { turn += side; side = 0; }
    this.yaw -= clamp(turn, -1, 1) * dt * (bike ? 1.82 : 2.24);
    const oldFacing = this.facing;
    const magnitude = Math.hypot(forward, side);
    const target = bike ? (forward < 0 ? 2 : sprint ? 10.8 : RIDE_SPEED) : sprint ? RUN_SPEED : WALK_SPEED;
    const speed = target / Math.max(1, magnitude);
    if (magnitude > 0) {
      const direction = bike ? this.yaw : this.yaw + Math.atan2(-side, forward);
      this.facing += angleDelta(direction, this.facing) * (1 - Math.exp(-dt * (bike ? 9 : 16)));
    } else if (this.character.waving && !bike && !this.firstPerson && this.speed < 0.15) {
      // At rest greet the camera. Movement always takes precedence.
      this.facing += angleDelta(this.yaw + Math.PI, this.facing) * (1 - Math.exp(-dt * 8));
    }
    const yaw = bike ? this.facing : this.yaw;
    const mx = (-Math.sin(yaw) * forward + Math.cos(yaw) * side) * speed;
    const mz = (-Math.cos(yaw) * forward - Math.sin(yaw) * side) * speed;
    const response = bike ? (magnitude ? 4.8 : 8) : (magnitude ? 14 : 23);
    const v = this.velocity;
    v.x = damp(v.x, mx, response, dt);
    v.y = damp(v.y, mz, response, dt);
    if (v.lengthSq() < 0.0009) v.set(0, 0);

    const p = this.position, x = p.x, z = p.z;
    this.hitBoundary = false;
    const steps = Math.ceil(v.length() * dt / 0.23);
    for (let i = 0; i < steps; i++) this.tryMove(v.x * dt / steps, v.y * dt / steps);
    this.speed = dt ? Math.hypot(p.x - x, p.z - z) / dt : 0;
    this.turn = damp(this.turn, dt ? clamp(angleDelta(this.facing, oldFacing) / dt / 2, -1, 1) : 0, 10, dt);

    const ground = this.terrain.surfaceHeightAt(p.x, -p.z);
    if (!bike && jump && this.grounded) {
      this.vy = JUMP_SPEED;
      this.grounded = false;
    }
    if (this.grounded && p.y > ground + 0.45) this.grounded = false;
    if (!this.grounded) {
      p.y += (this.vy - GRAVITY * dt / 2) * dt;
      this.vy -= GRAVITY * dt;
      if (p.y <= ground) this.grounded = true;
    }
    if (this.grounded) { p.y = ground; this.vy = 0; }

    if (this.grounded) {
      const span = bike ? 0.54 : 0.32;
      const e = Math.sin(this.facing) * span, n = Math.cos(this.facing) * span;
      const rise = this.terrain.surfaceHeightAt(p.x - e, -p.z + n) - this.terrain.surfaceHeightAt(p.x + e, -p.z - n);
      const angle = clamp(Math.atan2(rise, span * 2), -0.37, 0.37);
      this.slope = dt ? damp(this.slope, angle, 14, dt) : angle;
    } else this.slope = 0;
    const c = this.character.root;
    c.position.copy(p);
    c.rotation.y = this.facing;
    c.rotation.order = "YXZ";
    const backwards = bike && (p.x - x) * Math.sin(yaw) + (p.z - z) * Math.cos(yaw) > 0;
    this.character.animate(dt, backwards ? -this.speed : this.speed, this.grounded, bike, this.turn, this.slope);
    this.updateCamera(dt);
    c.visible = !this.firstPerson && this.camDist > 0.65;
  }

  private updateCamera(dt: number): void {
    const p = this.position;
    this.camY = !dt || Math.abs(p.y - this.camY) > 1.2 ? p.y : damp(this.camY, p.y, this.grounded ? 13 : 30, dt);
    this.pitch = clamp(this.pitch, -1.26, this.firstPerson ? 1.3 : 0.62);
    this.camera.rotation.set(this.pitch, this.yaw, 0, "YXZ");
    if (this.firstPerson) {
      this.camera.position.set(p.x, this.camY + 1.62, p.z);
      return;
    }

    const sin = Math.sin(this.yaw), cos = Math.cos(this.yaw);
    const cp = Math.cos(this.pitch);
    const look = this.look.set(-sin * cp, Math.sin(this.pitch), -cos * cp);
    const pivot = this.pivot.set(p.x, this.camY + 1.38, p.z);
    let allowed = this.zoom + (this.riding ? 0.76 : 0) + Math.min(0.34, this.speed * 0.046);
    // Pull in immediately at walls. Ease out again when the line of sight clears.
    for (let d = 0.25; d <= allowed + 0.24; d += 0.24) {
      const x = pivot.x - look.x * d, y = pivot.y - look.y * d, z = pivot.z - look.z * d;
      if (!this.insideBounds(x, -z, 0.24) || y < this.terrain.surfaceHeightAt(x, -z) + 0.23 ||
          this.collider.hit(x, -z, 0.19, y, 0.25)) {
        allowed = Math.max(0, d - 0.25);
        break;
      }
    }
    this.camDist = allowed < this.camDist || !dt ? allowed : damp(this.camDist, allowed, 7, dt);
    this.camera.position.copy(pivot).addScaledVector(look, -this.camDist);
  }

  /** Resolve each horizontal axis separately so the explorer can slide along a wall. */
  private tryMove(dx: number, dz: number): void {
    const p = this.position;
    const [e, n] = this.clampToBounds(p.x + dx, -p.z - dz);
    if (e !== p.x + dx || n !== -p.z - dz) this.hitBoundary = true;
    const radius = this.riding ? BIKE_RADIUS : RADIUS;
    const ground = (x: number, north: number) => Math.max(p.y, this.terrain.surfaceHeightAt(x, north));
    if (!this.collider.hit(e, -p.z, radius, ground(e, -p.z))) p.x = e;
    if (!this.collider.hit(p.x, n, radius, ground(p.x, n))) p.z = -n;
  }

  getState(): { x: number; y: number; z: number; yaw: number } {
    const p = this.position;
    return { x: p.x, y: p.y, z: p.z, yaw: this.facing };
  }
}
