import * as THREE from "three";
import { PointerLockControls } from "three/examples/jsm/controls/PointerLockControls.js";
import type { FootprintCollider } from "./collision";

const EYE_HEIGHT = 1.7;
const WALK_SPEED = 1.6; // m/s, a normal walking pace
const RUN_SPEED = 5;
const RADIUS = 0.35;
const GRAVITY = 20;
const JUMP_SPEED = 6;

/**
 * First-person player. All movement goes through update(), and the result is exposed
 * via getState() so the network layer can send it later without touching controls.
 */
export class Player {
  readonly controls: PointerLockControls;
  private keys = new Set<string>();
  private vy = 0;
  private grounded = true;

  constructor(private camera: THREE.PerspectiveCamera, dom: HTMLElement, private collider: FootprintCollider) {
    this.controls = new PointerLockControls(camera, dom);
    camera.position.set(0, EYE_HEIGHT, 0);
    addEventListener("keydown", (e) => this.keys.add(e.code));
    addEventListener("keyup", (e) => this.keys.delete(e.code));
    addEventListener("blur", () => this.keys.clear());
  }

  /** Put the player at a spot that isn't inside a building, searching outward from (east, north). */
  spawnNear(east: number, north: number): void {
    for (let r = 0; r < 300; r += 3)
      for (let a = 0; a < Math.PI * 2; a += Math.PI / 8) {
        const x = east + Math.cos(a) * r, y = north + Math.sin(a) * r;
        if (!this.collider.hit(x, y, RADIUS + 0.5)) {
          this.camera.position.set(x, EYE_HEIGHT, -y);
          return;
        }
      }
  }

  update(dt: number): void {
    if (!this.controls.isLocked) return;
    const k = this.keys;
    const fwd = (k.has("KeyW") || k.has("ArrowUp") ? 1 : 0) - (k.has("KeyS") || k.has("ArrowDown") ? 1 : 0);
    const side = (k.has("KeyD") || k.has("ArrowRight") ? 1 : 0) - (k.has("KeyA") || k.has("ArrowLeft") ? 1 : 0);
    const speed = k.has("ShiftLeft") || k.has("ShiftRight") ? RUN_SPEED : WALK_SPEED;

    if (fwd || side) {
      const dir = new THREE.Vector3();
      this.camera.getWorldDirection(dir);
      dir.y = 0;
      dir.normalize();
      const right = new THREE.Vector3(-dir.z, 0, dir.x);
      const move = dir.multiplyScalar(fwd).add(right.multiplyScalar(side)).normalize().multiplyScalar(speed * dt);
      this.tryMove(move.x, move.z);
    }

    if (this.grounded && k.has("Space")) { this.vy = JUMP_SPEED; this.grounded = false; }
    this.vy -= GRAVITY * dt;
    const p = this.camera.position;
    p.y += this.vy * dt;
    if (p.y <= EYE_HEIGHT) { p.y = EYE_HEIGHT; this.vy = 0; this.grounded = true; }
  }

  /** Move per axis so you slide along walls instead of sticking to them. */
  private tryMove(dx: number, dz: number): void {
    const p = this.camera.position;
    if (!this.collider.hit(p.x + dx, -p.z, RADIUS)) p.x += dx;
    if (!this.collider.hit(p.x, -(p.z + dz), RADIUS)) p.z += dz;
  }

  /** Three.js world position (x = east, z = -north) plus heading, ready to send over the network. */
  getState(): { x: number; y: number; z: number; yaw: number } {
    const p = this.camera.position;
    const yaw = new THREE.Euler().setFromQuaternion(this.camera.quaternion, "YXZ").y;
    return { x: p.x, y: p.y, z: p.z, yaw };
  }
}
