import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { groundShadow } from "./joint";

const WHEEL_RADIUS = 0.345;
const CRANK_LENGTH = 0.157;
const GEAR_RATIO = 2.65;
export const HALF_WHEELBASE = 0.54;

/** Independent world object so a parked bike stays put, even in first person. */
export class Bicycle extends THREE.Group {
  readonly ready: Promise<void>;
  readonly pedals = [new THREE.Vector3(), new THREE.Vector3()];
  private wheels: THREE.Object3D[] = [];
  private platforms: THREE.Object3D[] = [];
  private crank?: THREE.Object3D;
  private wheelAngle = 0;
  failed = false;

  constructor() {
    super();
    this.name = "Player bicycle";
    this.visible = false;
    this.rotation.order = "YXZ";
    for (const z of [-HALF_WHEELBASE, HALF_WHEELBASE]) {
      groundShadow(this, 0.165, 0.285).position.z = z;
    }
    this.roll(0);
    // The headless world validator only needs the pedal targets.
    this.ready = typeof window === "undefined" ? Promise.resolve() : this.load();
  }

  private async load(): Promise<void> {
    try {
      const { scene } = await new GLTFLoader().loadAsync("/models/commuter.glb");
      const part = (name: string) => {
        const object = scene.getObjectByName(name);
        if (!object) throw new Error(`Missing bicycle part: ${name}`);
        return object;
      };
      this.wheels = [part("Front_wheel"), part("Rear_wheel")];
      this.platforms = [part("Left_pedal"), part("Right_pedal")];
      this.crank = part("Crank");
      scene.traverse(o => { if (o instanceof THREE.Mesh) o.castShadow = true; });
      this.add(scene);
      this.roll(0);
    } catch (error) {
      this.failed = true;
      console.warn("Could not load the commuter bike", error);
    }
  }

  // Drive the model by distance rather than wall time so stopping and reversing
  // also stop and reverse the pedals, wheels and rider's feet together.
  roll(metres: number): void {
    this.wheelAngle -= metres / WHEEL_RADIUS;
    for (const wheel of this.wheels) wheel.rotation.x = this.wheelAngle;
    const angle = this.wheelAngle / GEAR_RATIO;
    if (this.crank) this.crank.rotation.x = angle;
    this.pedals.forEach((pedal, i) => {
      const side = i ? 1 : -1;
      pedal.set(0.14 * side, 0.315 + side * CRANK_LENGTH * Math.cos(angle),
        -0.025 + side * CRANK_LENGTH * Math.sin(angle));
      this.platforms[i]?.position.copy(pedal);
    });
  }
}
