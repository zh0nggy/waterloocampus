import * as THREE from "three";
import type { Joint } from "../joint";

export const colors = {
  jacket: [0xffbf22, 0xcb4a43, 0x388b80, 0x779edf, 0x8766bf, 0xf7f1dc, 0x273044],
  skin: [0xffddbc, 0xf0b687, 0xcf8c5f, 0xae6b47, 0x84482e, 0x573124],
  hair: [0x302428, 0x663f2c, 0xad4b28, 0xe9b45b, 0xf5eee4, 0x202432],
  bag: [0x23324a, 0x256b65, 0xb45631, 0x613c61, 0xe9aa29],
};
export const headwear = ["Cap", "Toque", "Curls", "Bun", "Sweep", "Bob"] as const;
export const tops = ["Hoodie", "Varsity"] as const;

export interface Look {
  jacket: number;
  skin: number;
  hair: number;
  bag: number;
  style: typeof headwear[number];
  top: typeof tops[number];
  backpack: boolean;
  glasses: boolean;
}

export const defaultLook: Look = {
  jacket: colors.jacket[0], skin: colors.skin[1], hair: colors.hair[0],
  bag: colors.bag[0], style: "Cap", glasses: false, top: "Hoodie", backpack: true,
};

export const sides = [-1, 1] as const;
export const ink = 0x162137, cream = 0xfff6e0, gold = 0xffbe22;
export const shade = (color: number, amount = 0.62) => new THREE.Color(color).multiplyScalar(amount).getHex();

// Two layers of felt with a raised border, sized for the cap, sweatshirt and bag.
const letter = new THREE.Shape([
  [-0.51, 0.36], [-0.19, 0.36], [-0.19, 0.25], [-0.24, 0.25],
  [-0.17, -0.07], [-0.07, 0.23], [0.07, 0.23], [0.17, -0.07],
  [0.24, 0.25], [0.19, 0.25], [0.19, 0.36], [0.51, 0.36],
  [0.51, 0.25], [0.43, 0.25], [0.27, -0.36], [0.10, -0.36],
  [0, -0.05], [-0.10, -0.36], [-0.27, -0.36], [-0.43, 0.25], [-0.51, 0.25],
].map(([x, y]) => new THREE.Vector2(x, y)));
const felt = (bevelSize: number) => new THREE.ExtrudeGeometry(letter, {
  depth: 0.018, bevelSegments: 1, bevelThickness: 0.009, bevelSize,
});
const patch = felt(0.033), initial = felt(0.004);

export function varsity(joint: Joint, y: number, z: number, size: number, tint: number, edge: number, x = 0, onCap = false): void {
  const dir = Math.sign(z);
  // Curve both layers around the cap and the fabric instead of leaving the
  // outer corners of a flat decal suspended above the surface.
  function layer(shape: THREE.BufferGeometry, color: number, lift: number) {
    const geo = shape.clone().scale(size, size, size);
    const pos = geo.getAttribute("position");
    for (let i = 0; i < pos.count; i++) {
      const u = pos.getX(i), v = pos.getY(i);
      const depth = onCap ? 0.46 * v + 6.1 * v * v + 2 * u * u : -dir * 0.57 * (u + x) ** 2;
      pos.setZ(i, pos.getZ(i) + depth);
    }
    geo.computeVertexNormals();
    joint.shape(geo, color, [x, y, z + dir * lift], [1, 1, 1]);
  }
  layer(patch, edge, 0);
  layer(initial, tint, size * 0.033);
}
