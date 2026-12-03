import * as THREE from "three";

/**
 * Low-poly student built from boxes: gold hoodie, jeans, backpack.
 * Origin is at the feet and the model faces -Z (the same "forward" as the camera).
 */
export class Character {
  readonly root = new THREE.Group();
  private body = new THREE.Group();
  private legL = new THREE.Group();
  private legR = new THREE.Group();
  private armL = new THREE.Group();
  private armR = new THREE.Group();
  private phase = 0;
  private amp = 0;

  constructor(colors: { hoodie?: number; pants?: number; skin?: number; hair?: number } = {}) {
    const hoodie = mat(colors.hoodie ?? 0xe4b429);
    const pants = mat(colors.pants ?? 0x2b3550);
    const skin = mat(colors.skin ?? 0xe0b48f);
    const hair = mat(colors.hair ?? 0x2a1d15);
    const dark = mat(0x1b1b1f);
    const pack = mat(0x30343c);

    this.root.add(this.body);

    // Legs pivot at the hips so they can swing.
    for (const [leg, x] of [[this.legL, -0.11], [this.legR, 0.11]] as const) {
      leg.position.set(x, 0.9, 0);
      leg.add(box(0.18, 0.82, 0.2, pants, 0, -0.41, 0));
      leg.add(box(0.2, 0.1, 0.3, dark, 0, -0.85, -0.04)); // shoe
      this.body.add(leg);
    }

    this.body.add(box(0.5, 0.64, 0.28, hoodie, 0, 1.22, 0)); // torso
    this.body.add(box(0.44, 0.08, 0.02, mat(0xc99a1c), 0, 1.0, -0.15)); // hoodie pocket line
    this.body.add(box(0.38, 0.46, 0.16, pack, 0, 1.24, 0.22)); // backpack

    // Arms pivot at the shoulders.
    for (const [arm, x] of [[this.armL, -0.33], [this.armR, 0.33]] as const) {
      arm.position.set(x, 1.5, 0);
      arm.add(box(0.15, 0.58, 0.17, hoodie, 0, -0.28, 0));
      arm.add(box(0.13, 0.12, 0.14, skin, 0, -0.62, 0)); // hand
      this.body.add(arm);
    }

    this.body.add(box(0.3, 0.32, 0.3, skin, 0, 1.73, 0)); // head
    this.body.add(box(0.32, 0.1, 0.32, hair, 0, 1.91, 0.01)); // hair top
    this.body.add(box(0.32, 0.2, 0.06, hair, 0, 1.8, 0.14)); // hair back
    this.body.add(box(0.05, 0.05, 0.02, dark, -0.07, 1.75, -0.155)); // eyes
    this.body.add(box(0.05, 0.05, 0.02, dark, 0.07, 1.75, -0.155));
    this.body.add(box(0.36, 0.18, 0.1, hoodie, 0, 1.58, 0.17)); // hood resting on the back

    this.root.traverse((o) => {
      if (o instanceof THREE.Mesh) o.castShadow = true;
    });
  }

  /** Swing limbs based on horizontal speed in m/s. */
  animate(dt: number, speed: number, grounded: boolean): void {
    const target = speed < 0.1 ? 0 : Math.min(0.95, 0.4 + speed * 0.11);
    this.amp += (target - this.amp) * Math.min(1, dt * 10);
    this.phase += dt * (2.2 + speed * 1.6);

    const s = grounded ? Math.sin(this.phase) * this.amp : 0.5;
    this.legL.rotation.x = s;
    this.legR.rotation.x = grounded ? -s : -0.3;
    this.armL.rotation.x = -s * 0.8;
    this.armR.rotation.x = s * 0.8;
    this.body.position.y = grounded ? Math.abs(Math.sin(this.phase)) * 0.05 * this.amp : 0;
  }
}

function mat(color: number): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.85, flatShading: true });
}

function box(w: number, h: number, d: number, m: THREE.Material, x: number, y: number, z: number): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
  mesh.position.set(x, y, z);
  return mesh;
}
