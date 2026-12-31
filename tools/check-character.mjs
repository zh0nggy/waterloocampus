// Run from the project root with node tools/check-character.mjs.
// Load the same controller, rig and GLBs as the browser on a flat test surface.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInThisContext } from "node:vm";
import { build } from "esbuild";

const bundle = await build({
  stdin: {
    contents: 'export { Player } from "./client/src/player"; export { skins } from "./client/src/skins"; export { Scene, PerspectiveCamera, Vector3 } from "three";',
    resolveDir: process.cwd(),
  },
  bundle: true, write: false, format: "iife", globalName: "runtime",
});
const { Player, skins, Scene, PerspectiveCamera, Vector3 } = runInThisContext(bundle.outputFiles[0].text + "\nruntime");
const originalFetch = globalThis.fetch;
globalThis.window = {};
globalThis.self = globalThis;
globalThis.ProgressEvent = class {};
globalThis.createImageBitmap = async () => ({ width: 1, height: 1 });
globalThis.Request = class extends Request {
  constructor(url, options) { super(new URL(url, "http://test.local"), options); }
};
globalThis.fetch = async resource => {
  const url = new URL(resource.url ?? resource, "http://test.local");
  if (url.protocol === "blob:") return originalFetch(resource);
  return new Response(readFileSync("client/public" + url.pathname));
};

let floor = 0;
const scene = new Scene();
const player = new Player(new PerspectiveCamera(), { hit: () => false }, { surfaceHeightAt: () => floor }, scene);
await player.ready;
const { rig, bike, scooter } = player.character;
assert(rig && bike.getObjectByName("Front_wheel"));
assert(scooter.getObjectByName("Steering") && scooter.getObjectByName("Kickstand"));
assert.equal(rig.doubleJump.getClip().name, "DoubleJump");
assert.equal(rig.runningJump.getClip().name, "RunningJump");
const point = node => node.getWorldPosition(new Vector3());
function step(dt, input) {
  player.update(dt, input);
  scene.updateMatrixWorld();
  for (const { thigh, shin, foot } of rig.limbs) {
    assert(Math.abs(point(thigh).distanceTo(point(shin)) - 0.39) < 0.0001);
    assert(Math.abs(point(shin).distanceTo(point(foot)) - 0.39) < 0.0001);
  }
}

const { wardrobe } = player.character;
assert.equal(wardrobe.active, "campus");
const original = rig.body.getObjectByName("Quilted_down_mesh");
assert(original);
const firstChoice = wardrobe.equip("court");
const lastChoice = wardrobe.equip("home");
assert.deepEqual(await Promise.all([firstChoice, lastChoice]), [false, true]);
assert.equal(wardrobe.active, "home");
async function changeDuringPose(id) {
  const before = rig.animatedJoints.map(j => j.matrixWorld.clone());
  assert(await wardrobe.equip(id));
  scene.updateMatrixWorld(true);
  assert.equal(wardrobe.active, id);
  assert.equal(original.parent === rig.body, id === "campus");
  rig.animatedJoints.forEach((joint, index) => {
    assert(joint.matrixWorld.equals(before[index]), "Skin changed a joint pose");
    assert(joint.children.some(child => child.isMesh), "Missing mesh on " + joint.name);
  });
  rig.scene.traverse(node => {
    if (node.isSkinnedMesh) {
      for (const bone of node.skeleton.bones) assert(rig.animatedJoints.includes(bone.parent));
    }
  });
}
for (const { id } of skins) {
  player.teleport(0, 0, 0);
  step(1 / 60, { jumpPressed: true });
  for (let i = 0; i < 18; i++) step(1 / 60);
  step(1 / 60, { jumpPressed: true });
  for (let i = 0; i < 16; i++) step(1 / 60);
  await changeDuringPose(id);
  for (let i = 0; i < 70; i++) step(1 / 60);
  assert(player.grounded);
}
console.log("Skin changes during flips and rapid selection passed");

for (const hz of [24, 30, 60, 120]) {
  const dt = 1 / hz;
  for (const moving of [false, true]) {
    const move = { forward: Number(moving), sprint: moving };
    for (const delay of [1, Math.round(0.3 * hz), Math.floor(0.53 * hz)]) {
      player.teleport(0, 0, 0);
      for (let i = 0; i < hz; ++i) step(dt, move);
      let peak = 0, rotation = 0, lastPitch = 0;
      for (let i = 0; i < hz * 1.4; ++i) {
        const previous = player.vy;
        step(dt, { ...move, jumpPressed: i === 0 || i === delay || i === delay + 2 });
        if (i === 0) assert.equal(rig.runningJump.getEffectiveWeight(), Number(moving));
        if (i === delay) assert.equal(rig.doubleJump.getEffectiveWeight(), 1);
        if (i === delay + 2) assert(player.vy < previous, "Third impulse");
        // Unwrap the hips' pitch. Matching start and end poses alone would
        // also pass if the flip were missing or rotating backwards.
        const up = new Vector3(0, 1, 0).applyQuaternion(rig.hips.quaternion);
        const pitch = Math.atan2(up.z, up.y);
        if (i >= delay && i < delay + 0.6 * hz) {
          const delta = pitch - lastPitch;
          rotation += Math.atan2(Math.sin(delta), Math.cos(delta));
        }
        lastPitch = pitch;
        peak = Math.max(peak, player.position.y);
      }
      if (delay === Math.round(0.3 * hz)) assert(Math.abs(peak - 1.8) < 0.012);
      assert(Math.abs(rotation + 2 * Math.PI) < 0.05, "Expected a full front flip");
      assert(player.grounded && player.position.y === 0);
      assert.equal(rig.doubleJump.getEffectiveWeight(), 0);
      for (let i = 0; i < hz; ++i) {
        step(dt, { jump: true });
        if (!i) assert(!player.grounded, "Landing failed to rearm");
        assert.equal(rig.doubleJump.getEffectiveWeight(), 0, "Holding triggered a double jump");
      }
      assert(player.grounded);
      step(dt);
    }
  }
  floor = -1;
  step(dt);
  step(dt, { jumpPressed: true });
  assert(player.vy < 0, "Walking off a ledge granted an air jump");
  floor = 0;
  player.teleport(0, 0, 0);
  step(dt);
  assert(player.spawnBike() && player.toggleBike());
  for (let i = 0; i < hz * 3; ++i) step(dt, { jumpPressed: true });
  assert(player.riding && player.grounded && player.position.y === 0);
  await changeDuringPose("lab");
  assert(player.toggleBike());
  for (let i = 0; i < hz * 2; ++i) step(dt);
  assert(!player.riding && !player.switchingBike);
  for (const side of [-1, 1]) {
    player.teleport(0, 0, 0);
    step(dt);
    assert(player.spawnScooter() && !bike.visible);
    player.position.x = scooter.position.x + side * 0.83;
    assert(player.toggleBike() && scooter.stanceSide === side);
    for (let i = 0; i < 2 * hz; i++) step(dt);
    assert(player.riding && !player.spawnBike());
    await changeDuringPose(side === -1 ? "turtleneck" : "campus");
    const wheel = scooter.getObjectByName("Front_wheel");
    const before = wheel.rotation.x;
    for (let i = 0; i < hz; i++) {
      step(dt, { forward: 1, turn: 0.6, jumpPressed: true });
      for (const limb of rig.limbs) {
        const wrist = scooter.wrist(limb.side, new Vector3());
        const foot = new Vector3(limb.side * 0.025, 0.255, limb.side === side ? 0.209 : -0.082);
        assert(scooter.worldToLocal(point(limb.hand)).distanceTo(wrist) < 0.001);
        assert(scooter.worldToLocal(point(limb.foot)).distanceTo(foot) < 0.001);
      }
    }
    assert(player.grounded && wheel.rotation.x !== before);
    assert(player.toggleBike());
    for (let i = 0; i < 2 * hz; i++) step(dt);
    assert(!player.riding && player.bikeNearby && player.spawnBike() && !scooter.visible);
  }
  console.log(hz + " Hz passed");
}
