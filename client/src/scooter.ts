import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { groundShadow } from "./joint";

// Contact points measured in scooter.glb, in metres. The steering pivot is
// behind the front axle, so the rider follows the rotated grips when turning.
export const DECK_HEIGHT = 0.151;
export const SCOOTER_HALF_BASE = 0.488;
const WHEEL_RADIUS = 0.132;
const STEM_Z = -0.46733;

export class Scooter extends THREE.Group {
  readonly ready: Promise<void>;
  failed = false;
  stanceSide = -1;
  private wheels: THREE.Object3D[] = [];
  private steering?: THREE.Object3D;
  private stand?: THREE.Object3D;
  private steeringAngle = 0;

  constructor() {
    super();
    this.name = "Player scooter";
    this.visible = false;
    this.rotation.order = "YXZ";
    for (const z of [-SCOOTER_HALF_BASE, SCOOTER_HALF_BASE]) {
      groundShadow(this, 0.094, 0.15).position.z = z;
    }
    this.ready = typeof window === "undefined" ? Promise.resolve() : this.load();
  }

  private async load(): Promise<void> {
    try {
      const { scene } = await new GLTFLoader().loadAsync("/models/scooter.glb");
      const part = (name: string) => {
        const node = scene.getObjectByName(name);
        if (!node) throw new Error("Missing scooter part " + name);
        return node;
      };
      this.wheels = [part("Front_wheel"), part("Rear_wheel")];
      this.stand = part("Kickstand");
      this.steering = part("Steering");
      scene.traverse(o => { if (o instanceof THREE.Mesh) o.castShadow = true; });
      this.add(scene);
    } catch (error) {
      this.failed = true;
      console.warn("Could not load the scooter", error);
    }
  }

  pose(metres: number, turn: number, progress: number): void {
    this.steeringAngle = turn * 0.215;
    if (this.steering) this.steering.rotation.y = this.steeringAngle;
    if (this.stand) this.stand.rotation.x = -1.08 * THREE.MathUtils.smoothstep(progress, 0.27, 0.49);
    for (const wheel of this.wheels) wheel.rotation.x -= metres / WHEEL_RADIUS;
  }

  wrist(side: number, point: THREE.Vector3): THREE.Vector3 {
    // The centre of the palm is 75 mm below the wrist in the bind pose.
    const x = side * 0.246, z = -0.3168 - STEM_Z;
    const c = Math.cos(this.steeringAngle), s = Math.sin(this.steeringAngle);
    return point.set(c * x + s * z, 1.186 + 0.045, STEM_Z + c * z - s * x + 0.06);
  }
}
