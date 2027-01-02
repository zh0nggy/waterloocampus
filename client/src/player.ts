import * as THREE from "three";
import type { MapBounds } from "./bounds";
import type { FootprintCollider } from "./collision";
import { HALF_WHEELBASE } from "./bicycle";
import { SCOOTER_HALF_BASE } from "./scooter";
import { Character } from "./character";
import type { TerrainSurface } from "./runtimeTerrain";

const WALK_SPEED = 1.85, RUN_SPEED = 5.35, RIDE_SPEED = 7.2;
const GHOST_SPEED = 12, GHOST_SPRINT_SPEED = 30;
const MIN_SPEED_MULTIPLIER = 0.25, MAX_SPEED_MULTIPLIER = 10;
const MAX_MOVE_STEPS = 64;
const RADIUS = 0.35, BIKE_RADIUS = 0.87;
const WALL_MARGIN = BIKE_RADIUS + 0.1;
const GRAVITY = 20, JUMP_SPEED = 6;
const { clamp, damp } = THREE.MathUtils;
const angleDelta = (a: number, b: number) => Math.atan2(Math.sin(a - b), Math.cos(a - b));

const MOUNT_DURATION = 1.48;

interface BikeTransfer {
  side: number;
  stand: THREE.Vector3;
  start: THREE.Vector3;
  facing: number;
  elapsed: number;
  approach: number;
}

export interface Motion {
  forward?: number;
  side?: number;
  vertical?: number;
  turn?: number;
  sprint?: boolean;
  /** A held button from a continuous input source. */
  jump?: boolean;
  /** A discrete press, even if the previous frame also saw a tap. */
  jumpPressed?: boolean;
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
  private transfer?: BikeTransfer;
  private approachDelta = new THREE.Vector3();
  speed = 0;
  speedMultiplier = 1;
  ghost = false;
  /** Snow on the ground. It carries whoever is on it, while every position stays that of the ground below. */
  snow?: { readonly depth: number; liftAt(x: number, z: number, ground: number): number | undefined };
  /** Raised to the top of the snow: the explorer, and the bike and scooter. */
  private onSnow = { explorer: new THREE.Group(), vehicle: new THREE.Group() };
  private arrived = true;
  zoom = 3.8;
  private vy = 0;
  private airJumpReady = false;
  private jumpHeld = false;
  private facingRate = 0;
  private velocity = new THREE.Vector2();
  private ghostVel = new THREE.Vector3();
  private camDist = this.zoom;
  private camY = 0;
  private slope = 0;
  private turn = 0;
  private look = new THREE.Vector3();
  private pivot = new THREE.Vector3();

  constructor(
    private camera: THREE.PerspectiveCamera,
    private collider: FootprintCollider,
    private terrain: TerrainSurface,
    scene: THREE.Scene,
    private bounds?: MapBounds,
  ) {
    this.character = new Character();
    this.onSnow.explorer.add(this.character.root);
    this.onSnow.vehicle.add(this.character.bike, this.character.scooter);
    scene.add(this.onSnow.explorer, this.onSnow.vehicle);
  }

  get ready(): Promise<void> {
    return Promise.all([this.character.ready, this.character.bike.ready, this.character.scooter.ready]).then(() => {});
  }

  get switchingBike(): boolean { return !!this.transfer; }
  get canDoubleJump(): boolean { return this.airJumpReady; }

  get bikeNearby(): boolean {
    const bike = this.character.vehicle;
    return bike.visible && !this.ghost && !this.riding && !this.transfer && this.grounded &&
      Math.abs(this.position.y - bike.position.y) < 0.45 && this.position.distanceToSquared(bike.position) <= 1.65 ** 2;
  }

  private groundPoint(x: number, z: number, radius: number): THREE.Vector3 | undefined {
    if (!this.insideBounds(x, -z)) return;
    const y = this.terrain.surfaceHeightAt(x, -z, this.position.y);
    if (!Number.isFinite(y) || Math.abs(this.position.y - y) > 0.35 ||
        this.collider.hit(x, -z, radius, y)) return;
    return new THREE.Vector3(x, y, z);
  }

  private bikeSlope(point: THREE.Vector3, yaw: number, scooter = this.character.scooter.visible): number {
    const base = scooter ? SCOOTER_HALF_BASE : HALF_WHEELBASE;
    const e = Math.sin(yaw) * base, n = Math.cos(yaw) * base;
    const { x, y, z } = point;
    const rise = this.terrain.surfaceHeightAt(x - e, -z + n, y) - this.terrain.surfaceHeightAt(x + e, -z - n, y);
    return Math.atan2(rise, 2 * base);
  }

  /** The same with the snow on top, which slopes up from a path to a lawn. */
  private snowSlope(point: THREE.Vector3, yaw: number, slope: number, scooter = this.character.scooter.visible): number {
    const base = scooter ? SCOOTER_HALF_BASE : HALF_WHEELBASE;
    const lift = (way: number) => {
      const x = point.x + Math.sin(yaw) * base * way, z = point.z + Math.cos(yaw) * base * way;
      return this.snow?.liftAt(x, z, this.terrain.surfaceHeightAt(x, -z, point.y)) ?? 0;
    };
    return clamp(Math.atan(Math.tan(slope) + (lift(-1) - lift(1)) / (2 * base)), -0.37, 0.37);
  }

  /** Stand on top of the snow rather than on the ground below it. */
  private standOnSnow(dt: number): void {
    if (!this.snow) return;
    const { explorer, vehicle } = this.onSnow, p = this.position, bike = this.character.vehicle.position;
    const ease = (from: number, to: number) => this.arrived ? to : damp(from, to, 18, dt);
    // A lift that isn't known yet stays as it is.
    vehicle.position.y = ease(vehicle.position.y, this.snow.liftAt(bike.x, bike.z, bike.y) ?? vehicle.position.y);
    const lift = this.ghost ? 0 : this.riding || this.transfer ? vehicle.position.y
      : this.snow.liftAt(p.x, p.z, this.terrain.surfaceHeightAt(p.x, -p.z, p.y));
    if (lift === undefined) return;
    explorer.position.y = this.riding && !this.transfer ? lift : ease(explorer.position.y, lift);
    this.arrived = false;
  }

  spawnBike(): boolean { return this.spawnVehicle(false); }
  spawnScooter(): boolean { return this.spawnVehicle(true); }

  /** Switch the parked vehicle only after finding a clear approach. */
  private spawnVehicle(scooter: boolean): boolean {
    const bike = scooter ? this.character.scooter : this.character.bike;
    if (this.ghost || !this.grounded || this.riding || this.transfer || bike.failed) return false;
    const sin = Math.sin(this.yaw), cos = Math.cos(this.yaw);
    // Try either side, then sites farther in front if next to a wall.
    for (const [right, forward] of [[0.83, 0.35], [-0.83, 0.35], [0.65, 1.15], [-0.65, 1.15]]) {
      const spot = this.groundPoint(this.position.x + right * cos - forward * sin,
        this.position.z - right * sin - forward * cos, BIKE_RADIUS);
      if (!spot) continue;
      const slope = this.bikeSlope(spot, this.yaw, scooter);
      if (Math.abs(slope) > 0.32 || !this.standingPoint(spot, this.yaw, -Math.sign(right), scooter)) continue;
      bike.position.copy(spot);
      bike.rotation.set(this.snowSlope(spot, this.yaw, slope, scooter), this.yaw, 0, "YXZ");
      this.character.scooter.visible = scooter;
      this.character.bike.visible = !scooter;
      if (scooter) this.character.scooter.pose(0, 0, 0);
      return true;
    }
    return false;
  }

  /** Check the approach as well as the space beside the saddle. */
  private standingPoint(bike: THREE.Vector3, yaw: number, side: number, scooter = this.character.scooter.visible): THREE.Vector3 | undefined {
    const sin = Math.sin(yaw), cos = Math.cos(yaw);
    const x = side * (scooter ? 0.335 : 0.46), z = scooter ? 0.085 : 0.15;
    const end = this.groundPoint(bike.x + x * cos + z * sin, bike.z - x * sin + z * cos, RADIUS);
    if (!end || Math.abs(end.y - bike.y) > 0.22) return;
    const count = Math.ceil(this.position.distanceTo(end) / 0.18);
    for (let i = 1; i < count; i++) {
      const point = this.position.clone().lerp(end, i / count);
      if (!this.groundPoint(point.x, point.z, RADIUS)) return;
    }
    return end;
  }

  /** E mounts the nearby parked vehicle or steps off the current one. */
  toggleBike(): boolean {
    if (this.transfer || this.ghost || !this.grounded || (!this.riding && !this.bikeNearby)) return false;
    const bike = this.character.vehicle;
    const { position: center } = bike;
    const yaw = bike.rotation.y;
    if (!this.riding && this.collider.hit(center.x, -center.z, BIKE_RADIUS, center.y)) return false;
    const dx = this.position.x - center.x, dz = this.position.z - center.z;
    let side = dx * Math.cos(yaw) - dz * Math.sin(yaw) > 0 ? 1 : -1;
    const scooter = this.character.scooter;
    if (this.riding && scooter.visible) side = scooter.stanceSide;
    let stand = this.standingPoint(center, yaw, side);
    if (!stand && this.riding && !scooter.visible) {
      side = -side;
      stand = this.standingPoint(center, yaw, side);
    }
    if (!stand) return false;
    if (scooter.visible) scooter.stanceSide = side;
    this.stop();
    this.turn = 0;
    bike.rotation.z = 0;
    const distance = this.position.distanceTo(stand);
    const turnTime = Math.abs(angleDelta(yaw, this.facing)) / 5;
    this.transfer = {
      side, stand, start: this.position.clone(), facing: this.facing, elapsed: 0,
      approach: this.riding ? 0 : Math.max(turnTime, Math.min(0.46, distance * 2), distance / 1.85),
    };
    return true;
  }

  private updateTransfer(dt: number, move: BikeTransfer): void {
    const bike = this.character.vehicle;
    const { stand, approach, start, side } = move;
    move.elapsed += dt;
    this.hitBoundary = false;
    const aligning = move.elapsed < approach;
    const duration = this.character.scooter.visible ? 1.16 : MOUNT_DURATION;
    const phase = clamp((move.elapsed - approach) / duration, 0, 1);
    const progress = this.riding ? 1 - phase : phase;
    const weight = THREE.MathUtils.smoothstep(progress, 0.27, 0.82);
    this.facing = move.facing + angleDelta(bike.rotation.y, move.facing) *
      THREE.MathUtils.smoothstep(move.elapsed, 0, approach || 0.01);
    if (aligning) {
      this.position.lerpVectors(start, stand, THREE.MathUtils.smoothstep(move.elapsed, 0, approach));
    } else {
      this.position.lerpVectors(stand, bike.position, weight);
    }
    const c = this.character.root;
    c.position.copy(this.position);
    c.rotation.set(0, this.facing, 0, "YXZ");
    if (aligning) {
      const u = move.elapsed / approach;
      const delta = this.approachDelta.subVectors(stand, start).applyAxisAngle(THREE.Object3D.DEFAULT_UP, -this.facing);
      if (delta.length() <= (this.character.scooter.visible ? 0.59 : 0.52) && Math.abs(angleDelta(bike.rotation.y, move.facing)) < 0.3) {
        this.character.animate(dt, 0, true);
        this.character.stepToBike(delta, u);
      } else {
        this.character.animate(dt, 6 * u * (1 - u) * delta.length() / approach, true);
      }
    } else {
      this.slope = bike.rotation.x * weight;
      this.character.animate(dt, 0, true, true, 0, this.slope, 0, { side, progress, groundOffset: stand.y - bike.position.y });
    }
    if (phase === 1) {
      this.riding = !this.riding;
      this.transfer = undefined;
    }
    this.updateCamera(dt, weight);
    c.visible = !this.firstPerson && this.camDist > 0.65;
  }

  setSpeedMultiplier(multiplier: number): number {
    if (!Number.isFinite(multiplier)) return this.speedMultiplier;
    this.speedMultiplier = Math.round(clamp(multiplier, MIN_SPEED_MULTIPLIER, MAX_SPEED_MULTIPLIER) * 100) / 100;
    return this.speedMultiplier;
  }

  setGhost(enabled: boolean): boolean {
    if (enabled === this.ghost) return this.ghost;
    this.airJumpReady = false;
    this.facingRate = 0;
    this.character.resetMotion();
    if (enabled) {
      this.transfer = undefined;
      this.character.vehicle.rotation.z = 0;
      this.character.scooter.pose(0, 0, 0);
      if (this.riding) {
        this.riding = false;
        this.slope = 0;
      }
      this.ghost = true;
      this.grounded = false;
      this.hitBoundary = false;
      this.velocity.set(0, 0);
      this.vy = 0;
      this.ghostVel.set(0, 0, 0);
      this.speed = 0;
      this.turn = 0;
      return this.ghost;
    }

    this.ghost = false;
    this.ghostVel.set(0, 0, 0);
    this.velocity.set(0, 0);
    this.vy = 0;
    this.speed = 0;
    this.turn = 0;
    this.hitBoundary = false;

    const p = this.position;
    const [ce, cn] = this.clampToBounds(p.x, -p.z);
    const ground = this.terrain.surfaceHeightAt(ce, cn, p.y);
    const outOfBounds = !this.insideBounds(p.x, -p.z);
    const blocked = this.collider.hit(ce, cn, RADIUS, Math.max(p.y, ground)) ||
      this.collider.hit(ce, cn, RADIUS, ground);
    if (outOfBounds || blocked) {
      const point = this.landingPoint(ce, cn);
      if (point) p.set(...point);
      else p.set(ce, ground, -cn);
      this.grounded = true;
      this.camY = p.y;
    } else if (p.y <= ground + 0.1) {
      p.y = ground;
      this.grounded = true;
      this.camY = p.y;
    } else {
      this.grounded = false;
      this.vy = 0;
    }
    return this.ghost;
  }

  toggleGhost(): boolean {
    return this.setGhost(!this.ghost);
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

  /** Find the actual arrival point before requesting detailed scenery for a map jump. */
  landingPoint(east: number, north: number): [number, number, number] | undefined {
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
        return [e, y, -n];
      }
    }
  }

  teleport(east: number, north: number, yaw?: number): void {
    const point = this.landingPoint(east, north);
    if (!point) return;
    this.airJumpReady = false;
    this.facingRate = 0;
    this.character.resetMotion();
    if (this.transfer) this.character.scooter.pose(0, 0, this.riding ? 1 : 0);
    this.transfer = undefined;
    this.position.set(...point);
    this.velocity.set(0, 0);
    this.ghostVel.set(0, 0, 0);
    this.vy = this.turn = this.slope = this.speed = 0;
    this.grounded = !this.ghost;
    if (yaw !== undefined) this.yaw = this.facing = yaw;
    this.camY = this.position.y;
    this.camDist = this.zoom;
    this.arrived = true;
  }

  stop(): void {
    this.velocity.set(0, 0);
    this.ghostVel.set(0, 0, 0);
    this.speed = 0;
  }

  update(dt: number, { forward = 0, side = 0, vertical = 0, turn = 0, sprint = false, jump = false, jumpPressed = false }: Motion = {}): void {
    const pressed = jumpPressed || (jump && !this.jumpHeld);
    this.jumpHeld = jump;
    if (this.ghost) {
      this.yaw -= clamp(turn, -1, 1) * dt * 2.24;
      this.pitch = clamp(this.pitch, -1.4, 1.4);
      const oldFacing = this.facing;
      const sinY = Math.sin(this.yaw), cosY = Math.cos(this.yaw);
      const sinP = Math.sin(this.pitch), cosP = Math.cos(this.pitch);
      const dx = -sinY * cosP * forward + cosY * side;
      const dy = sinP * forward + vertical;
      const dz = -cosY * cosP * forward - sinY * side;
      const len = Math.hypot(dx, dy, dz);
      const inv = len > 1 ? 1 / len : 1;
      const targetSpeed = (sprint ? GHOST_SPRINT_SPEED : GHOST_SPEED) * this.speedMultiplier;
      const tx = dx * inv * targetSpeed;
      const ty = dy * inv * targetSpeed;
      const tz = dz * inv * targetSpeed;
      const response = len > 0.001 ? 12 : 18;
      const gv = this.ghostVel;
      gv.x = damp(gv.x, tx, response, dt);
      gv.y = damp(gv.y, ty, response, dt);
      gv.z = damp(gv.z, tz, response, dt);
      if (gv.lengthSq() < 0.0009) gv.set(0, 0, 0);

      const p = this.position;
      p.addScaledVector(gv, dt);
      this.grounded = false;
      this.hitBoundary = false;
      this.speed = gv.length();
      this.facing += angleDelta(this.yaw, this.facing) * (1 - Math.exp(-dt * 16));
      this.turn = damp(this.turn, dt ? clamp(angleDelta(this.facing, oldFacing) / dt / 2, -1, 1) : 0, 10, dt);

      const c = this.character.root;
      c.position.copy(p);
      c.rotation.y = this.facing;
      c.rotation.order = "YXZ";
      this.character.animate(dt, this.speed, false, false, this.turn, 0, this.ghostVel.y);
      this.updateCamera(dt);
      c.visible = !this.firstPerson && this.camDist > 0.65;
      return;
    }

    if (this.transfer) {
      this.updateTransfer(dt, this.transfer);
      return;
    }

    const bike = this.riding;
    if (bike) { turn += side; side = 0; }
    this.yaw -= clamp(turn, -1, 1) * dt * (bike ? 1.82 : 2.24);
    const oldFacing = this.facing;
    const magnitude = Math.hypot(forward, side);
    const baseTarget = bike ? (forward < 0 ? 2 : sprint ? 10.8 : RIDE_SPEED) : sprint ? RUN_SPEED : WALK_SPEED;
    const target = baseTarget * this.speedMultiplier;
    const speed = target / Math.max(1, magnitude);
    if (bike) {
      this.facingRate = 0;
      if (magnitude > 0) this.facing += angleDelta(this.yaw, this.facing) * (1 - Math.exp(-dt * 9));
    } else if (magnitude > 0) {
      // Critically damped heading with a turn-rate limit for reversals.
      const targetYaw = this.yaw + Math.atan2(-side, forward);
      const error = angleDelta(targetYaw, this.facing);
      const omega = 24, decay = Math.exp(-omega * dt);
      const v = this.facingRate - omega * error;
      const step = error + (v * dt - error) * decay;
      this.facingRate = clamp((this.facingRate - omega * v * dt) * decay, -12, 12);
      this.facing += clamp(step, -12 * dt, 12 * dt);
    } else {
      this.facingRate = 0;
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
    const steps = Math.min(MAX_MOVE_STEPS, Math.ceil(v.length() * dt / 0.23));
    for (let i = 0; i < steps; i++) this.tryMove(v.x * dt / steps, v.y * dt / steps);
    this.speed = dt ? Math.hypot(p.x - x, p.z - z) / dt : 0;
    this.turn = damp(this.turn, dt ? clamp(angleDelta(this.facing, oldFacing) / dt / 2, -1, 1) : 0, 10, dt);

    const ground = this.terrain.surfaceHeightAt(p.x, -p.z, p.y);
    const secondJump = !bike && pressed && !this.grounded && this.airJumpReady;
    if (!bike && pressed && (this.grounded || secondJump)) {
      // Only a deliberate takeoff grants one more impulse. Stepping off a ledge does not.
      this.airJumpReady = !secondJump;
      this.vy = JUMP_SPEED;
      this.grounded = false;
    }
    if (this.grounded && p.y > ground + 0.45) this.grounded = false;
    if (!this.grounded) {
      p.y += (this.vy - GRAVITY * dt / 2) * dt;
      this.vy -= GRAVITY * dt;
      if (p.y <= ground) this.grounded = true;
    }
    if (this.grounded) { p.y = ground; this.vy = 0; this.airJumpReady = false; }

    if (bike) {
      this.slope = damp(this.slope, this.snowSlope(p, this.facing, this.bikeSlope(p, this.facing)), 14, dt);
    }
    const c = this.character.root;
    c.position.copy(p);
    c.rotation.y = this.facing;
    c.rotation.order = "YXZ";
    const backwards = bike && (p.x - x) * Math.sin(yaw) + (p.z - z) * Math.cos(yaw) > 0;
    this.character.animate(dt, backwards ? -this.speed : this.speed, this.grounded, bike,
      this.turn, this.slope, this.vy, undefined, secondJump);
    this.updateCamera(dt);
    c.visible = !this.firstPerson && this.camDist > 0.65;
  }

  private updateCamera(dt: number, bikeWeight = this.riding ? 1 : 0): void {
    this.standOnSnow(dt);
    const p = this.position, stand = p.y + this.onSnow.explorer.position.y;
    if (this.ghost) {
      this.camY = stand;
      this.pitch = clamp(this.pitch, -1.4, 1.4);
      this.camera.rotation.set(this.pitch, this.yaw, 0, "YXZ");
      if (this.firstPerson) {
        this.camera.position.set(p.x, this.camY + 1.62, p.z);
        return;
      }
      const sin = Math.sin(this.yaw), cos = Math.cos(this.yaw);
      const cp = Math.cos(this.pitch);
      const look = this.look.set(-sin * cp, Math.sin(this.pitch), -cos * cp);
      const pivot = this.pivot.set(p.x, this.camY + 1.38, p.z);
      const allowed = this.zoom + Math.min(0.34, this.speed * 0.046);
      this.camDist = !dt ? allowed : damp(this.camDist, allowed, 7, dt);
      this.camera.position.copy(pivot).addScaledVector(look, -this.camDist);
      return;
    }

    this.camY = !dt || Math.abs(stand - this.camY) > 1.2 ? stand : damp(this.camY, stand, this.grounded ? 13 : 30, dt);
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
    let allowed = this.zoom + 0.76 * bikeWeight + Math.min(0.34, this.speed * 0.046);
    // Pull in immediately at walls. Ease out again when the line of sight clears.
    for (let d = 0.25; d <= allowed + 0.24; d += 0.24) {
      const x = pivot.x - look.x * d, y = pivot.y - look.y * d, z = pivot.z - look.z * d;
      if (!this.insideBounds(x, -z, 0.24) || y < this.terrain.surfaceHeightAt(x, -z, p.y) + 0.23 + (this.snow?.depth ?? 0) ||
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
    const ground = (x: number, north: number) => Math.max(p.y, this.terrain.surfaceHeightAt(x, north, p.y));
    if (!this.collider.hit(e, -p.z, radius, ground(e, -p.z))) p.x = e;
    if (!this.collider.hit(p.x, n, radius, ground(p.x, n))) p.z = -n;
  }
}
