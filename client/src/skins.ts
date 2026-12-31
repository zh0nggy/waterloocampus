import { Mesh, Object3D, Texture } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

export const skins = [
  { id: "campus", name: "Campus" },
  { id: "turtleneck", name: "Turtleneck" },
  { id: "court", name: "Court" },
  { id: "lab", name: "Lab coat" },
  { id: "home", name: "At home" },
  { id: "prison", name: "Prison" },
] as const;

export type Skin = typeof skins[number]["id"];
type Parts = { joint: Object3D; pieces: Object3D[] }[];

export function prepareMeshes(scene: Object3D): void {
  scene.traverse(obj => {
    if (!(obj instanceof Mesh)) return;
    const materials = Array.isArray(obj.material) ? obj.material : [obj.material];
    obj.castShadow = !materials.some(m => m.transparent);
    obj.receiveShadow = false;
    for (const mat of materials) {
      if (mat.map instanceof Texture) mat.map.anisotropy = 8;
    }
  });
}

/** The outfits share the same pivots. Replace only the visual children
 * of each joint so the mixer, pose history and IK keep their live targets. */
export class Wardrobe {
  private readonly cache = new Map<Skin, Promise<Parts>>();
  private worn: Parts;
  private request = 0;
  private current: Skin = "campus";
  get active(): Skin { return this.current; }

  constructor(private readonly joints: Object3D[]) {
    this.worn = this.parts(joints);
    this.cache.set("campus", Promise.resolve(this.worn));
  }

  private parts(source: Object3D[]): Parts {
    const pivots = new Set(source);
    return source.map((node, i) => ({
      joint: this.joints[i],
      pieces: node.children.filter(child => !pivots.has(child)),
    }));
  }

  private async load(id: Skin): Promise<Parts> {
    const { scene } = await new GLTFLoader().loadAsync(`/models/skins/${id}.glb`);
    prepareMeshes(scene);
    const source = this.joints.map(joint => {
      const node = scene.getObjectByName(joint.name);
      if (!node) throw new Error(`Missing ${joint.name} on ${id}`);
      return node;
    });
    return this.parts(source);
  }

  async equip(id: Skin): Promise<boolean> {
    const token = ++this.request;
    if (this.current === id) return true;
    let pending = this.cache.get(id);
    if (!pending) {
      pending = this.load(id).catch(error => {
        this.cache.delete(id);
        throw error;
      });
      this.cache.set(id, pending);
    }
    const next = await pending;
    if (token !== this.request) return false;
    for (const { joint, pieces } of this.worn) joint.remove(...pieces);
    for (const { joint, pieces } of next) joint.add(...pieces);
    this.worn = next;
    this.current = id;
    return true;
  }
}
