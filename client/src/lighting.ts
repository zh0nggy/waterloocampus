import * as THREE from "three";

/** Keep faces, clothing and lettering readable on the shaded side of a building. */
export function daylight(scene: THREE.Scene): void {
  scene.background = new THREE.Color(0xd5e7f0);
  scene.fog = new THREE.Fog(scene.background, 150, 950);
  scene.add(new THREE.HemisphereLight(0xf0f7ff, 0x9b9e84, 1.45));
}

/** Allow a fresh animation timestamp and a paint before the next heavy build phase. */
export function yieldFrame(): Promise<void> {
  return new Promise((resolve) => {
    if (typeof requestAnimationFrame !== "function") {
      setTimeout(resolve, 0);
      return;
    }
    requestAnimationFrame((timestamp) => {
      if (performance.now() - timestamp > 50) {
        requestAnimationFrame(() => setTimeout(resolve, 0));
      } else {
        setTimeout(resolve, 0);
      }
    });
  });
}

/** Sun whose shadow frustum follows the player, so shadows stay sharp near you. */
export function createSun(scene: THREE.Scene): (focus: THREE.Vector3) => void {
  const dome = new THREE.SphereGeometry(1070, 32, 32);
  const pos = dome.getAttribute("position");
  const colors = new THREE.BufferAttribute(new Float32Array(pos.count * 3), 3);
  const horizon = new THREE.Color(0xd5e7f0), blue = new THREE.Color(0x67abe7);
  for (let i = 0; i < pos.count; i++) {
    const tint = horizon.clone().lerp(blue, Math.max(0, pos.getY(i) / 1070) ** 0.65);
    colors.setXYZ(i, tint.r, tint.g, tint.b);
  }
  dome.setAttribute("color", colors);
  const sky = new THREE.Mesh(dome, new THREE.MeshBasicMaterial({
    vertexColors: true, side: THREE.BackSide, fog: false, toneMapped: false, depthWrite: false,
  }));
  sky.renderOrder = -1;
  scene.add(sky);

  const sun = new THREE.DirectionalLight(0xfff1d6, 2.4);
  const offset = new THREE.Vector3(-120, 200, 80);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  const s = sun.shadow.camera;
  s.left = -120; s.right = 120; s.top = 120; s.bottom = -120; s.near = 10; s.far = 600;
  // A half-metre offset visibly detaches shoes and wheels from the ground.
  sun.shadow.bias = -0.000065;
  sun.shadow.normalBias = 0.07;
  scene.add(sun, sun.target);
  return (focus) => {
    sky.position.copy(focus);
    sun.target.position.set(Math.round(focus.x), Math.round(focus.y), Math.round(focus.z));
    sun.position.copy(sun.target.position).add(offset);
  };
}
