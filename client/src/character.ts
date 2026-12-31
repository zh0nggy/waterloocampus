import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { Bicycle } from "./bicycle";
import { groundShadow } from "./joint";

export const CHARACTER_MODEL_URL = "/models/waterloo.glb";

const SIDE = [-1, 1] as const;
const LEG = 0.39;
const UPPER_ARM = 0.285;
const FOREARM = 0.248;
const SOLE_OFFSET = 0.104;

// Authored clip speeds & stride lengths (from Waterloo.glb @ 60 fps):
// Walk: 1.85 m/s over 48 frames (0.80 s) -> 1.48 m/cycle
// Run:  5.35 m/s over 32 frames (0.5333 s) -> 2.8533 m/cycle
// Jump: 68 frames (1.1333 s): windup 0..12, flight 12..48 (0.60 s, 0.90 m arc), landing 48..68
const WALK_STRIDE = 1.85 * (48 / 60);
const RUN_STRIDE = 5.35 * (32 / 60);
const JUMP_TAKEOFF = 12 / 60;
const JUMP_APEX = 30 / 60;
const JUMP_AIR_HOLD = 46 / 60;
const JUMP_TOUCHDOWN = 48 / 60;
const JUMP_END = 68 / 60;

const { clamp, damp, lerp, smoothstep } = THREE.MathUtils;
const AXIS_X = new THREE.Vector3(1, 0, 0);
const tmpEuler = new THREE.Euler();
const tmpQuat = new THREE.Quaternion();
const tmpQuat2 = new THREE.Quaternion();

export interface MountPose {
  side: number;
  progress: number;
}

interface LimbRig {
  side: -1 | 1;
  thigh: THREE.Object3D;
  shin: THREE.Object3D;
  foot: THREE.Object3D;
  arm: THREE.Object3D;
  elbow: THREE.Object3D;
  hand: THREE.Object3D;
  thighRestX: number;
}

interface ModelRig {
  scene: THREE.Group;
  hips: THREE.Object3D;
  body: THREE.Object3D;
  head: THREE.Object3D;
  limbs: LimbRig[];
  animatedJoints: THREE.Object3D[];
  savedHipsPos: THREE.Vector3;
  savedJointQuats: THREE.Quaternion[];
  mixer: THREE.AnimationMixer;
  idleAction: THREE.AnimationAction;
  walkAction: THREE.AnimationAction;
  runAction: THREE.AnimationAction;
  jumpAction: THREE.AnimationAction;
  walkDuration: number;
  runDuration: number;
  jumpDuration: number;
}

let cachedBufferPromise: Promise<ArrayBuffer | null> | undefined;

function fetchModelBuffer(): Promise<ArrayBuffer | null> {
  if (typeof window === "undefined" || typeof fetch !== "function") {
    return Promise.resolve(null);
  }
  if (!cachedBufferPromise) {
    cachedBufferPromise = fetch(CHARACTER_MODEL_URL)
      .then((res) => {
        if (!res.ok) throw new Error(`Failed to fetch ${CHARACTER_MODEL_URL}: ${res.status}`);
        return res.arrayBuffer();
      })
      .catch((err) => {
        console.warn("Could not load character model:", err);
        cachedBufferPromise = undefined;
        return null;
      });
  }
  return cachedBufferPromise;
}

/**
 * Subtract the 0.90 m ballistic arc baked into frames 12..48 of the Jump clip so the
 * physics controller supplies vertical flight without doubling jump height.
 */
function stripJumpBallisticArc(clip: THREE.AnimationClip): THREE.AnimationClip {
  const cleaned = clip.clone();
  for (const track of cleaned.tracks) {
    if (track instanceof THREE.VectorKeyframeTrack && track.name.endsWith(".position")) {
      const values = new Float32Array(track.values);
      for (let i = 0; i < track.times.length; i++) {
        const frame = track.times[i] * 60;
        const u = clamp((frame - 12) / 36, 0, 1);
        const lift = 3.6 * u * (1 - u);
        values[i * 3 + 1] -= lift;
      }
      track.values = values;
    }
  }
  return cleaned;
}

/** Build a clean Idle clip from frame 0 of Jump (relaxed grounded stance matching Jump start/end). */
function createIdleClip(sourceClip: THREE.AnimationClip): THREE.AnimationClip {
  const tracks = sourceClip.tracks.map((track) => {
    const stride = track.getValueSize();
    const values = new Float32Array(stride * 2);
    for (let i = 0; i < stride; i++) {
      values[i] = track.values[i];
      values[stride + i] = track.values[i];
    }
    const times = new Float32Array([0, 1]);
    if (track instanceof THREE.QuaternionKeyframeTrack) {
      return new THREE.QuaternionKeyframeTrack(track.name, times, values);
    }
    if (track instanceof THREE.VectorKeyframeTrack) {
      return new THREE.VectorKeyframeTrack(track.name, times, values);
    }
    return new THREE.NumberKeyframeTrack(track.name, times, values);
  });
  return new THREE.AnimationClip("Idle", 1, tracks);
}

function findClip(clips: THREE.AnimationClip[], name: string): THREE.AnimationClip | undefined {
  const lower = name.toLowerCase();
  return clips.find((c) => c.name.toLowerCase() === lower);
}

function findNode(root: THREE.Object3D, name: string): THREE.Object3D | undefined {
  return root.getObjectByName(name) ?? root.getObjectByName(THREE.PropertyBinding.sanitizeNodeName(name));
}

function setupRig(scene: THREE.Group, animations: THREE.AnimationClip[]): ModelRig | undefined {
  // The standalone GLB wraps the character with a 180-degree Y turn to face +Z for previewing.
  // Reset it to identity so local forward is -Z, matching Player and Bicycle.
  const modelRoot = findNode(scene, "Waterloo - The Dropout") ?? scene.children[0];
  if (modelRoot) {
    modelRoot.quaternion.identity();
    modelRoot.rotation.set(0, 0, 0);
  }

  scene.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    const materials = Array.isArray(obj.material) ? obj.material : [obj.material];
    const isTransparentDecal = materials.some((m) => m && "transparent" in m && m.transparent);
    obj.castShadow = !isTransparentDecal;
    obj.receiveShadow = false;
    for (const mat of materials) {
      if (mat && "map" in mat && mat.map instanceof THREE.Texture) {
        mat.map.anisotropy = 8;
      }
    }
  });

  const hips = findNode(scene, "Hips");
  const body = findNode(scene, "Quilted down");
  const head = findNode(scene, "Portrait");
  const walkClip = findClip(animations, "Walk");
  const runClip = findClip(animations, "Run");
  const rawJumpClip = findClip(animations, "Jump");
  if (!hips || !body || !head || !walkClip || !runClip || !rawJumpClip) {
    console.warn("Character GLB missing expected nodes or animations.");
    return undefined;
  }

  const limbs: LimbRig[] = [];
  for (const side of SIDE) {
    const prefix = side === 1 ? "Right" : "Left";
    const thigh = findNode(scene, `${prefix} trouser leg`);
    const shin = findNode(scene, `${prefix} tapered trouser`);
    const foot = findNode(scene, `${prefix} loafer`);
    const arm = findNode(scene, `${prefix} cotton sleeve`);
    const elbow = findNode(scene, `${prefix} forearm`);
    const hand = findNode(scene, `${prefix} hand`);
    if (!thigh || !shin || !foot || !arm || !elbow || !hand) {
      console.warn(`Character GLB missing ${prefix} limb nodes.`);
      return undefined;
    }
    limbs.push({ side, thigh, shin, foot, arm, elbow, hand, thighRestX: thigh.position.x });
  }

  const jumpClip = stripJumpBallisticArc(rawJumpClip);
  const idleClip = createIdleClip(jumpClip);

  const mixer = new THREE.AnimationMixer(scene);
  const initAction = (clip: THREE.AnimationClip, loopOnce = false): THREE.AnimationAction => {
    const action = mixer.clipAction(clip);
    if (loopOnce) {
      action.setLoop(THREE.LoopOnce, 1);
      action.clampWhenFinished = true;
    } else {
      action.setLoop(THREE.LoopRepeat, Infinity);
    }
    action.enabled = true;
    action.play();
    action.paused = true;
    action.setEffectiveWeight(0);
    return action;
  };

  const idleAction = initAction(idleClip);
  const walkAction = initAction(walkClip);
  const runAction = initAction(runClip);
  const jumpAction = initAction(jumpClip, true);
  idleAction.setEffectiveWeight(1);
  mixer.update(0);

  const animatedJoints: THREE.Object3D[] = [
    hips,
    body,
    head,
    ...limbs.flatMap((l) => [l.thigh, l.shin, l.foot, l.arm, l.elbow, l.hand]),
  ];

  return {
    scene,
    hips,
    body,
    head,
    limbs,
    animatedJoints,
    savedHipsPos: hips.position.clone(),
    savedJointQuats: animatedJoints.map((j) => j.quaternion.clone()),
    mixer,
    idleAction,
    walkAction,
    runAction,
    jumpAction,
    walkDuration: walkClip.duration || 48 / 60,
    runDuration: runClip.duration || 32 / 60,
    jumpDuration: jumpClip.duration || JUMP_END,
  };
}

/** Animated Waterloo character in metres. The origin is at the soles and local forward is -Z. */
export class Character {
  readonly root = new THREE.Group();
  readonly ready: Promise<void>;

  private shadow = groundShadow(this.root, 0.36, 0.34);
  private rig?: ModelRig;
  readonly bike = new Bicycle();
  private bikeOffset = new THREE.Vector3();
  private shoulder = new THREE.Vector3();
  private cycle = 0;
  private time = 0;
  private amount = 0;
  private runAmount = 0;
  private jumpPhase: "none" | "air" | "land" = "none";
  private jumpTime = 0;
  private jumpWeight = 0;
  private wasGrounded = true;
  private poseDirty = false;

  static preload(): Promise<ArrayBuffer | null> {
    return fetchModelBuffer();
  }

  constructor() {
    this.ready = this.load();
    this.animate(0, 0, true);
  }

  private async load(): Promise<void> {
    const buffer = await fetchModelBuffer();
    if (!buffer) return;
    try {
      const loader = new GLTFLoader();
      const gltf = await loader.parseAsync(buffer.slice(0), "");
      const rig = setupRig(gltf.scene, gltf.animations);
      if (!rig) return;
      this.rig = rig;
      this.root.add(rig.scene);
      this.applyPose(false, 0);
    } catch (err) {
      console.warn("Failed to parse character GLB:", err);
    }
  }

  animate(
    dt: number,
    speed: number,
    grounded: boolean,
    riding = false,
    turn = 0,
    slope = 0,
    vy = 0,
    mount?: MountPose,
  ): void {
    this.time += dt;

    const absSpeed = Math.abs(speed);
    const targetRun = smoothstep(absSpeed, 2.0, 5.0);
    const stride = lerp(WALK_STRIDE, RUN_STRIDE, targetRun);
    const travel = speed * dt;

    this.amount = damp(this.amount, smoothstep(absSpeed, 0.04, 1.15), 16, dt);
    this.runAmount = damp(this.runAmount, targetRun, 14, dt);

    const lean = turn * this.amount;
    this.root.rotation.z = lean * (riding ? 0.23 : 0.065);
    this.root.rotation.x = riding ? slope : 0;
    this.shadow.rotation.z = -this.root.rotation.z;
    this.shadow.visible = grounded && !riding;

    if (riding && !mount) {
      this.bike.position.copy(this.root.position);
      this.bike.quaternion.copy(this.root.quaternion);
      this.bike.roll(travel);
    }

    if (riding) {
      this.jumpPhase = "none";
      this.jumpWeight = 0;
      this.wasGrounded = true;
    } else {
      if (grounded) {
        this.cycle = ((this.cycle + travel / stride) % 1 + 1) % 1;
      }
      this.updateJumpState(dt, absSpeed, grounded, vy);
    }

    this.applyPose(riding, turn, mount);
  }

  private updateJumpState(dt: number, absSpeed: number, grounded: boolean, vy: number): void {
    if (this.wasGrounded && !grounded) {
      this.jumpPhase = "air";
      this.jumpTime = vy > 1.0 ? JUMP_TAKEOFF : JUMP_APEX;
    } else if (!this.wasGrounded && grounded) {
      this.jumpPhase = "land";
      this.jumpTime = JUMP_TOUCHDOWN;
      this.jumpWeight = Math.max(this.jumpWeight, 0.9);
    }

    if (!grounded) {
      this.jumpPhase = "air";
      this.jumpTime = Math.min(JUMP_AIR_HOLD, this.jumpTime + dt);
      this.jumpWeight = damp(this.jumpWeight, 1, 28, dt);
    } else if (this.jumpPhase === "land") {
      this.jumpTime += dt;
      const moving = absSpeed > 0.35;
      if (moving) {
        // Keep the initial impact cushion briefly, then blend smoothly back into stride.
        if (this.jumpTime < 53 / 60) {
          this.jumpWeight = damp(this.jumpWeight, 0.72, 18, dt);
        } else {
          this.jumpWeight = damp(this.jumpWeight, 0, 15, dt);
        }
      } else {
        const fadeStart = 64 / 60;
        const target = this.jumpTime >= fadeStart
          ? clamp(1 - (this.jumpTime - fadeStart) / (JUMP_END - fadeStart), 0, 1)
          : 1;
        this.jumpWeight = damp(this.jumpWeight, target, 24, dt);
      }
      if (this.jumpTime >= JUMP_END || (moving && this.jumpWeight < 0.01)) {
        this.jumpPhase = "none";
        this.jumpWeight = 0;
      }
    } else {
      this.jumpWeight = damp(this.jumpWeight, 0, 20, dt);
    }

    this.wasGrounded = grounded;
  }

  private applyPose(riding: boolean, turn: number, mount?: MountPose): void {
    const rig = this.rig;
    if (!rig) return;

    // Blend out the last walking stride and back into idle on dismount.
    const blend = mount ? smoothstep(mount.progress, 0, 0.15) : 1;
    if (!riding || blend < 1) this.applyFootPose(rig, turn);
    if (!riding) return;
    this.applyBikePose(rig, turn, mount);
    if (blend < 1) {
      rig.hips.position.lerp(rig.savedHipsPos, 1 - blend);
      rig.animatedJoints.forEach((joint, i) => joint.quaternion.slerp(rig.savedJointQuats[i], 1 - blend));
      for (const limb of rig.limbs) limb.thigh.position.x = lerp(limb.thighRestX, limb.thigh.position.x, blend);
    }
    this.poseDirty = true;
  }

  private applyFootPose(rig: ModelRig, turn: number): void {
    // Three.js PropertyMixer skips writing back to Object3D when its accumulated output
    // matches the previous frame (e.g. static Idle). Restore the last mixer-evaluated pose
    // before updating so additive motion and bike IK never accumulate or linger.
    if (this.poseDirty) {
      rig.hips.position.copy(rig.savedHipsPos);
      for (let i = 0; i < rig.animatedJoints.length; i++) {
        rig.animatedJoints[i].quaternion.copy(rig.savedJointQuats[i]);
      }
      for (const limb of rig.limbs) limb.thigh.position.x = limb.thighRestX;
      this.poseDirty = false;
    }

    const jumpW = clamp(this.jumpWeight, 0, 1);
    const locoW = 1 - jumpW;
    const moveW = this.amount * locoW;
    const idleW = (1 - this.amount) * locoW;
    const runW = moveW * this.runAmount;
    const walkW = moveW * (1 - this.runAmount);

    rig.idleAction.setEffectiveWeight(idleW);
    rig.idleAction.time = 0;
    rig.walkAction.setEffectiveWeight(walkW);
    rig.walkAction.time = this.cycle * rig.walkDuration;
    rig.runAction.setEffectiveWeight(runW);
    rig.runAction.time = this.cycle * rig.runDuration;
    rig.jumpAction.setEffectiveWeight(jumpW);
    rig.jumpAction.time = clamp(this.jumpTime, 0, rig.jumpDuration);
    rig.mixer.update(0);

    // Snapshot the clean mixer pose before applying non-accumulating additive offsets.
    rig.savedHipsPos.copy(rig.hips.position);
    for (let i = 0; i < rig.animatedJoints.length; i++) {
      rig.savedJointQuats[i].copy(rig.animatedJoints[i].quaternion);
    }

    const breath = Math.sin(this.time * 2.1) * idleW;
    if (idleW > 0.001) {
      rig.hips.position.y += breath * 0.003;
      rig.body.quaternion.multiply(tmpQuat.setFromAxisAngle(AXIS_X, breath * 0.014));
      this.poseDirty = true;
    }
    const headYaw = Math.sin(this.time * 0.85) * 0.085 * idleW + turn * 0.16;
    const headPitch = breath * 0.016;
    if (Math.abs(headYaw) > 0.0005 || Math.abs(headPitch) > 0.0005) {
      rig.head.quaternion.multiply(tmpQuat.setFromEuler(tmpEuler.set(headPitch, headYaw, 0, "YXZ")));
      this.poseDirty = true;
    }
  }

  /** Reach for the bars, step up on the near pedal and sweep the other leg
   * behind the saddle. A dismount follows the same poses in reverse. */
  private applyBikePose(rig: ModelRig, turn: number, mount?: MountPose): void {
    const { hips, body, head, limbs } = rig;
    const t = mount?.progress ?? 1;
    const reach = smoothstep(t, 0, 0.38);
    const push = smoothstep(t, 0.24, 0.57);
    const settle = smoothstep(t, 0.64, 0.98);
    const lean = -0.64 * reach + 0.30 * settle;
    // Express the stationary bike in the rider's moving local coordinates.
    const offset = this.bikeOffset.set(0, 0, 0);
    if (mount) {
      offset.subVectors(this.bike.position, this.root.position)
        .applyQuaternion(tmpQuat.copy(this.root.quaternion).invert());
    }
    hips.position.set(0, 0.88 - 0.075 * reach + 0.205 * push - 0.05 * settle,
      0.17 * push + 0.06 * (settle - push));
    hips.quaternion.identity();
    // Face the bars before stepping up so the reaching arm clears the vest.
    const twist = (mount?.side ?? 0) * 0.72 * reach * (1 - smoothstep(t, 0.32, 0.75));
    body.rotation.set(lean, twist, 0, "YXZ");
    head.rotation.set(-lean * 0.76 - 0.17 * (reach - settle), turn * 0.19 - twist * 0.5, 0, "YXZ");

    limbs.forEach((limb, i) => {
      const { side, thigh, shin, foot, arm, elbow, hand } = limb;
      const near = side === mount?.side;
      const step = near ? smoothstep(t, 0.08, 0.34) : smoothstep(t, 0.38, 0.74);
      const pedal = this.bike.pedals[i];
      thigh.position.x = side * lerp(0.079, 0.095, reach);
      const legDx = lerp(side * 0.084, offset.x + pedal.x, step) - thigh.position.x;
      const legDown = hips.position.y - SOLE_OFFSET - (offset.y + pedal.y) * step
        - 0.065 * Math.sin(Math.PI * step);
      const legForward = hips.position.z - (offset.z + pedal.z + 0.05) * step;
      const knee = Math.acos(Math.min(0.9998, Math.hypot(legDx, legDown, legForward) / (2 * LEG)));
      const thighPitch = Math.atan2(legForward, Math.hypot(legDx, legDown)) + knee;
      thigh.rotation.set(thighPitch, 0, Math.atan2(legDx, legDown), "ZXY");
      shin.rotation.set(-2 * knee, 0, 0);
      foot.quaternion.copy(thigh.quaternion).multiply(shin.quaternion).invert();

      if (!near && mount) {
        // Turn the lifted leg out before crossing the rear wheel. The high point
        // keeps the heel clear of the saddle, regardless of the crank position.
        const swing = smoothstep(t, 0.25, 0.54) - smoothstep(t, 0.64, 0.92);
        const across = smoothstep(t, 0.44, 0.72);
        const yaw = side * lerp(-0.58, 0.92, across);
        thigh.quaternion.slerp(tmpQuat.setFromEuler(tmpEuler.set(-1.36, yaw, 0, "YXZ")), swing);
        shin.quaternion.slerp(tmpQuat.setFromAxisAngle(AXIS_X, -0.66), swing);
        foot.quaternion.slerp(tmpQuat.setFromAxisAngle(AXIS_X, 1.05), swing);
      }

      // Lift the far hand early to clear the top tube. Aim each wrist just
      // above and behind the grip, leaving room for the fingers.
      const grasp = near ? smoothstep(t, 0, 0.34) : smoothstep(t, 0, 0.29);
      const shoulder = this.shoulder.copy(arm.position).applyQuaternion(body.quaternion).add(hips.position);
      const dx = offset.x + side * 0.27 - shoulder.x;
      const down = shoulder.y - offset.y - 1.107;
      const forward = shoulder.z - offset.z + 0.357;
      const dist = clamp(Math.hypot(dx, down, forward), 0.08, UPPER_ARM + FOREARM - 0.002);
      const bend = Math.acos(clamp((UPPER_ARM ** 2 + dist ** 2 - FOREARM ** 2)
        / (2 * UPPER_ARM * dist), -1, 1));
      const flex = Math.acos(clamp((dist ** 2 - UPPER_ARM ** 2 - FOREARM ** 2)
        / (2 * UPPER_ARM * FOREARM), -1, 1));
      const pitch = Math.atan2(Math.hypot(dx, forward), down) - bend;
      tmpQuat.setFromEuler(tmpEuler.set(pitch, -Math.atan2(dx, forward), 0, "YXZ"));
      tmpQuat.premultiply(tmpQuat2.copy(body.quaternion).invert());
      arm.rotation.set(-0.08 - lean, 0, side * 0.105, "ZXY");
      arm.quaternion.slerp(tmpQuat, grasp);
      elbow.rotation.set(lerp(0.25, flex, grasp), 0, 0);
      tmpQuat.copy(body.quaternion).multiply(arm.quaternion).multiply(elbow.quaternion).invert();
      tmpQuat.multiply(tmpQuat2.setFromEuler(tmpEuler.set(0.94, 0, -side * 0.1, "YXZ")));
      hand.rotation.set(0, side * 0.39, -side * 0.08, "YXZ");
      hand.quaternion.slerp(tmpQuat, grasp);
    });
  }
}
