import { PoseContinuity } from "./poseContinuity";
import { prepareMeshes, Wardrobe } from "./skins";
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { Scooter, DECK_HEIGHT } from "./scooter";
import { Bicycle } from "./bicycle";
import { groundShadow } from "./joint";

export const CHARACTER_MODEL_URL = "/models/waterloo.glb";

const SIDE = [-1, 1] as const;
const LEG = 0.39;
const UPPER_ARM = 0.285;
const FOREARM = 0.248;
const SOLE_OFFSET = 0.104;

// Match the 60 Hz source clips. The controller owns airborne translation.
const WALK_STRIDE = 1.85 * (48 / 60);
const RUN_STRIDE = 5.35 * (34 / 60);
const JUMP_TAKEOFF = 20 / 60;
const JUMP_APEX = 38 / 60;
const JUMP_AIR_HOLD = 55 / 60;
const JUMP_TOUCHDOWN = 56 / 60;
const JUMP_END = 86 / 60;

const { clamp, damp, lerp, smoothstep } = THREE.MathUtils;
const AXIS_X = new THREE.Vector3(1, 0, 0);
const tmpEuler = new THREE.Euler();
const tmpQuat = new THREE.Quaternion();
const tmpQuat2 = new THREE.Quaternion();

export interface MountPose {
  side: number;
  progress: number;
  groundOffset: number;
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
  runningJump: THREE.AnimationAction;
  doubleJump: THREE.AnimationAction;
  continuity: PoseContinuity;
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
 * Subtract the 0.44145 m arc baked into frames 20..56 of the Jump clip so the
 * physics controller supplies vertical flight without doubling jump height.
 */
function stripJumpBallisticArc(clip: THREE.AnimationClip): THREE.AnimationClip {
  const cleaned = clip.clone();
  for (const track of cleaned.tracks) {
    if (track instanceof THREE.VectorKeyframeTrack && track.name.endsWith(".position")) {
      const values = new Float32Array(track.values);
      for (let i = 0; i < track.times.length; i++) {
        const frame = track.times[i] * 60;
        const u = clamp((frame - 20) / 36, 0, 1);
        const lift = 1.7658 * u * (1 - u);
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

  prepareMeshes(scene);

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
    runningJump: initAction(findClip(animations, "RunningJump") ?? jumpClip.clone(), true),
    doubleJump: initAction(findClip(animations, "DoubleJump") ?? jumpClip.clone(), true),
    continuity: new PoseContinuity(animatedJoints),
    walkDuration: walkClip.duration || 48 / 60,
    runDuration: runClip.duration || 34 / 60,
    jumpDuration: jumpClip.duration || JUMP_END,
  };
}

/** Animated Waterloo character in metres. The origin is at the soles and local forward is -Z. */
export class Character {
  readonly root = new THREE.Group();
  readonly ready: Promise<void>;

  private shadow = groundShadow(this.root, 0.36, 0.34);
  private rig?: ModelRig;
  wardrobe?: Wardrobe;
  readonly bike = new Bicycle();
  readonly scooter = new Scooter();
  get vehicle(): Bicycle | Scooter { return this.scooter.visible ? this.scooter : this.bike; }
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

  private airMove: "standing" | "running" | "double" = "standing";
  private transition = 0;
  private previousSpeed = 0;
  private drive = 0;

  private steps: { foot: number; x: number; z: number }[] = [];
  /** Where feet have come down since the last call, for tracks in the snow. */
  takeSteps(): { foot: number; x: number; z: number }[] {
    const taken = this.steps;
    if (taken.length) this.steps = [];
    return taken;
  }

  resetMotion(): void {
    this.previousSpeed = this.amount = this.runAmount = this.drive = 0;
    this.jumpTime = this.jumpWeight = this.transition = 0;
    this.jumpPhase = "none";
    this.wasGrounded = true;
    this.rig?.continuity.clear();
    for (const support of this.supports) support.active = false;
  }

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
      this.wardrobe = new Wardrobe(rig.animatedJoints);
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
    secondJump = false,
  ): void {
    this.time += dt;

    const absSpeed = Math.abs(speed);
    this.transition = 0;
    const acceleration = dt > 0 ? (absSpeed - this.previousSpeed) / dt : 0;
    this.drive = damp(this.drive, clamp(acceleration / 15, -1, 1), 9, dt);
    if (!riding && grounded && this.wasGrounded && absSpeed > 0.12 && this.previousSpeed <= 0.12) {
      // Leave idle on a passing pose so the free foot leads the first stride.
      if (this.amount < 0.15) this.cycle = this.cycle < 0.5 ? 0.71 : 0.21;
    }
    this.previousSpeed = absSpeed;
    const targetRun = smoothstep(absSpeed, 1.95, 4.85);
    const travel = speed * dt;

    this.amount = damp(this.amount, smoothstep(absSpeed, 0, 1.65), absSpeed < 0.3 ? 11 : 18, dt);
    this.runAmount = damp(this.runAmount, targetRun, 14, dt);

    const stride = lerp(WALK_STRIDE, RUN_STRIDE, this.runAmount);
    const lean = turn * this.amount;
    this.root.rotation.z = lean * (riding ? 0.23 : 0.065);
    this.root.rotation.x = riding ? slope : 0;
    this.shadow.rotation.z = -this.root.rotation.z;
    this.shadow.visible = grounded && !riding;

    if (riding && !mount) {
      const vehicle = this.vehicle;
      vehicle.position.copy(this.root.position);
      vehicle.quaternion.copy(this.root.quaternion);
      if (vehicle === this.bike) this.bike.roll(travel);
    }

    if (riding && this.scooter.visible) this.scooter.pose(travel, turn, mount?.progress ?? 1);
    if (riding) {
      this.jumpPhase = "none";
      this.jumpWeight = 0;
      this.wasGrounded = true;
      this.rig?.continuity.clear();
      for (const support of this.supports) support.active = false;
    } else {
      if (grounded) {
        // Match travel at normal pace. Tiny stick inputs shorten a step, and
        // accelerated exploration cannot spin the limbs at ten times cadence.
        const cadence = Math.min(2.17, absSpeed / (stride * Math.max(0.36, this.amount)));
        this.cycle = (this.cycle + cadence * dt) % 1;
      }
      this.updateJumpState(dt, absSpeed, grounded, vy, secondJump);
      if (!grounded) for (const support of this.supports) support.active = false;
    }

    this.applyPose(riding, turn, mount);
    const rig = this.rig;
    if (!riding && rig) {
      rig.body.rotateX(-this.drive * 0.103 * (1 - this.jumpWeight));
      rig.body.rotateY(turn * 0.103 * this.amount);
      rig.continuity.apply(dt, this.transition);
      if (grounded) this.plantFeet(rig);
      this.poseDirty = true;
    }
  }

  private updateJumpState(dt: number, absSpeed: number, grounded: boolean, vy: number, second: boolean): void {
    if ((this.wasGrounded || second) && !grounded) {
      this.airMove = second ? "double" : absSpeed > 0.85 && vy > 1 ? "running" : "standing";
      this.transition = second ? 0.11 : 0.122;
      this.jumpPhase = "air";
      this.jumpTime = vy > 1.0 ? JUMP_TAKEOFF : JUMP_APEX;
    } else if (!this.wasGrounded && grounded) {
      this.jumpPhase = "land";
      this.jumpTime = JUMP_TOUCHDOWN;
      this.transition = absSpeed > 0.35 ? 0.117 : 0.074;
      if (absSpeed > 0.35) this.cycle = this.airMove === "double" ? 0.5 : 0;
      this.jumpWeight = Math.max(this.jumpWeight, 0.9);
    }

    if (!grounded) {
      this.jumpPhase = "air";
      this.jumpTime = Math.min(JUMP_AIR_HOLD, this.jumpTime + dt);
      this.jumpWeight = 1;
    } else if (this.jumpPhase === "land") {
      this.jumpTime += dt;
      const moving = absSpeed > 0.35;
      if (moving) {
        // Keep the initial impact cushion briefly, then blend smoothly back into stride.
        if (this.jumpTime < 59 / 60) {
          this.jumpWeight = damp(this.jumpWeight, 0.52, 23, dt);
        } else {
          this.jumpWeight = damp(this.jumpWeight, 0, 21, dt);
        }
      } else {
        const fadeStart = 78 / 60;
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
    if (this.scooter.visible) this.applyScooterPose(rig, turn, mount);
    else this.applyBikePose(rig, turn, mount);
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
    // Give the somersault time to open before blending to the shared landing.
    // Only the hips rotate, so the controller and camera stay upright.
    const airTime = clamp(this.jumpTime - JUMP_TAKEOFF, 0, 0.6);
    const variant = this.jumpPhase === "air" && this.airMove !== "standing"
      ? jumpW * (1 - smoothstep(airTime, this.airMove === "double" ? 0.515 : 0.46, 0.593)) : 0;
    rig.runningJump.time = rig.doubleJump.time = airTime;
    rig.runningJump.setEffectiveWeight(this.airMove === "running" ? variant : 0);
    rig.doubleJump.setEffectiveWeight(this.airMove === "double" ? variant : 0);
    rig.jumpAction.setEffectiveWeight(jumpW - variant);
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

  private readonly supports = SIDE.map(() => ({ point: new THREE.Vector3(), active: false }));
  private readonly sole = new THREE.Vector3();
  private readonly correction = new THREE.Vector3();
  private readonly worldFoot = new THREE.Quaternion();
  private readonly hipSpace = new THREE.Quaternion();
  private readonly down = new THREE.Vector3();

  // Pin the loaded foot during the flat part of stance. Blend the constraint
  // away at heel strike, toe-off or a reversal that would overextend a leg.
  private plantFeet(rig: ModelRig): void {
    const { hips, limbs } = rig;
    const end = lerp(0.435, 0.133, this.runAmount);
    this.hipSpace.copy(this.root.quaternion).multiply(hips.quaternion);
    for (let i = 0; i < limbs.length; i++) {
      const limb = limbs[i], support = this.supports[i];
      const { thigh, shin, foot, side } = limb;
      const phase = (this.cycle + (side < 0 ? 0.5 : 0)) % 1;
      if (phase < 0.018 || phase >= end || this.amount < 0.24 || this.jumpWeight > 0.2) {
        support.active = false;
        continue;
      }
      // Root can be moving and turning before the renderer has traversed the scene.
      const ankle = this.sole.copy(foot.position).applyQuaternion(shin.quaternion)
        .add(shin.position).applyQuaternion(thigh.quaternion).add(thigh.position)
        .applyQuaternion(this.hipSpace).add(this.correction.copy(hips.position)
          .applyQuaternion(this.root.quaternion)).add(this.root.position);
      if (!support.active) {
        support.point.copy(ankle);
        if (this.steps.length < 4) this.steps.push({ foot: i, x: ankle.x, z: ankle.z });
      }
      support.active = true;
      support.point.y = this.root.position.y + SOLE_OFFSET;
      const delta = this.correction.subVectors(support.point, ankle);
      if (delta.lengthSq() > 0.16 ** 2) {
        support.active = false;
        continue;
      }
      const ramp = smoothstep(phase, 0.018, 0.068) * (1 - smoothstep(phase, end - 0.056, end));
      // Release progressively when the player pivots or changes stride length.
      const reach = 1 - smoothstep(delta.lengthSq(), 0.045 ** 2, 0.14 ** 2);
      delta.multiplyScalar(reach * ramp * smoothstep(this.amount, 0.24, 0.85));
      if (delta.lengthSq() < 1e-8) continue;
      const target = this.down.copy(foot.position).applyQuaternion(shin.quaternion)
        .add(shin.position).applyQuaternion(thigh.quaternion)
        .add(delta.applyQuaternion(tmpQuat.copy(this.hipSpace).invert()));
      this.worldFoot.copy(thigh.quaternion).multiply(shin.quaternion).multiply(foot.quaternion);
      this.bendLeg(thigh, shin, foot, target, this.kneePole.set(0, 0, -1), 0, 0);
      foot.quaternion.copy(thigh.quaternion).multiply(shin.quaternion).invert().multiply(this.worldFoot);
    }
  }


  /** Place each foot in turn for the short sideways approach to a parked bike. */
  stepToBike(delta: THREE.Vector3, u: number): void {
    const rig = this.rig;
    if (!rig) return;
    const travel = smoothstep(u, 0, 1);
    const first = delta.x > 0 ? 1 : -1;
    const scale = smoothstep(delta.length(), 0, 0.32);
    const dip = Math.sin(Math.PI * u);
    rig.hips.position.y -= 0.061 * scale * dip * dip;
    for (const limb of rig.limbs) {
      const { side, thigh, shin, foot } = limb;
      const step = side === first ? smoothstep(u, 0, 0.53) : smoothstep(u, 0.47, 1);
      const goal = this.ankleTarget.copy(delta).multiplyScalar(step - travel);
      goal.x += side * 0.09;
      goal.y += SOLE_OFFSET + 0.064 * scale * Math.sin(Math.PI * step);
      goal.sub(rig.hips.position).sub(thigh.position);
      this.bendLeg(thigh, shin, foot, goal, this.kneePole.set(0, 0, -1), 0, -side * 0.078);
    }
    this.poseDirty = true;
  }

  // All targets are in bike coordinates. The feet stay on the ground until
  // their own lift-off, even as the player root moves towards the saddle.
  private applyBikePose(rig: ModelRig, turn: number, mount?: MountPose): void {
    const { hips, body, head, limbs } = rig;
    const t = mount?.progress ?? 1;
    const sign = mount?.side ?? -1;
    const reach = smoothstep(t, 0, 0.32);
    const load = smoothstep(t, 0.10, 0.38);
    const push = smoothstep(t, 0.37, 0.62);
    const over = smoothstep(t, 0.552, 0.829);
    const settle = smoothstep(t, 0.715, 0.99);
    const offset = this.bikeOffset.set(0, 0, 0);
    if (mount) offset.subVectors(this.bike.position, this.root.position)
      .applyQuaternion(tmpQuat.copy(this.root.quaternion).invert());
    const x = sign * (0.46 - 0.147 * load - 0.012 * push - 0.301 * over);
    const z = 0.15 - 0.057 * load - 0.036 * push + 0.113 * settle;
    const h = 0.879 - 0.086 * reach + 0.207 * push - 0.040 * settle;
    hips.position.set(x, h, z).add(offset);
    hips.quaternion.identity();
    const twist = sign * 0.39 * reach * (1 - smoothstep(t, 0.32, 0.69));
    const lean = -0.025 - 0.60 * reach + 0.285 * settle;
    body.rotation.set(lean, twist, -sign * 0.042 * (load - settle), "YXZ");
    head.rotation.set(-lean * 0.76 - 0.21 * (reach - settle),
      turn * 0.19 + sign * 0.28 * (smoothstep(t, 0, 0.16) - load) - twist * 0.45, 0, "YXZ");

    for (let i = 0; i < limbs.length; i++) {
      const { side, thigh, shin, foot } = limbs[i];
      const near = side === sign;
      const pedal = this.bike.pedals[i];
      thigh.position.x = side * lerp(0.079, 0.095, reach);
      const target = this.ankleTarget.set(sign * 0.46 + side * 0.09, SOLE_OFFSET, 0.15);
      const pole = this.kneePole.set(0, 0, -1);
      const step = near ? smoothstep(t, 0.119, 0.381) : smoothstep(t, 0.349, 0.926);
      const arc = Math.sin(Math.PI * step);
      const pitch = near ? -0.25 * arc : -1.14 * arc;
      const yaw = -side * (0.078 * (1 - step) + (near ? 0 : 0.48 * arc));
      target.x = lerp(target.x, pedal.x, step);
      target.y = lerp(target.y, pedal.y + SOLE_OFFSET, step);
      target.z = lerp(target.z, pedal.z + 0.05, step);
      if (near) {
        target.y += 0.107 * arc;
        target.x += sign * 0.042 * arc;
        target.z -= 0.246 * arc;
      } else if (step > 0 && step < 1) {
        // Draw the heel up close to the body, then lead with the knee.
        // The pole guides the bend around the saddle instead of locking the
        // thigh and calf into a straight backwards kick.
        const cross = smoothstep(t, 0.457, 0.805);
        const high = arc;
        target.x += side * (0.265 * high * (2 * cross - 1) + 0.013 * high);
        target.y += (1.102 - (pedal.y / 2 + SOLE_OFFSET)) * high;
        target.z += (0.424 - pedal.z * 0.5) * high;
        // Start with a forward knee and rotate the bend plane continuously.
        const sweep = 1.45 * smoothstep(t, 0.409, 0.64) * (1 - smoothstep(t, 0.666, 0.913));
        const down = h - target.y, aft = target.z - z;
        const k = -Math.cos(sweep) / Math.max(0.0001, Math.hypot(down, aft));
        pole.set(side * Math.sin(sweep), k * aft, k * down);
      }
      target.sub(thigh.position).sub(hips.position).add(offset);
      this.bendLeg(thigh, shin, foot, target, pole, pitch, yaw);
      if (!near) foot.quaternion.slerp(tmpQuat.setFromAxisAngle(AXIS_X, -0.16), 0.35 * arc * arc);

      const grasp = near ? smoothstep(t, 0.005, 0.241) : smoothstep(t, 0.005, 0.294);
      const wrist = this.gripPoint.set(side * 0.27, 1.112, -0.353).add(offset);
      this.reachGrip(rig, limbs[i], wrist, grasp);
    }
  }

  private readonly gripPoint = new THREE.Vector3();
  private readonly deckPoint = new THREE.Vector3();

  // Step on from either side. The foot closest to the scooter leads, and
  // the outside foot stays planted until the rider transfers weight.
  private applyScooterPose(rig: ModelRig, turn: number, mount?: MountPose): void {
    const { hips, body, head, limbs } = rig;
    const t = mount?.progress ?? 1;
    const side = this.scooter.stanceSide;
    const reach = smoothstep(t, 0.01, 0.31);
    const load = smoothstep(t, 0.18, 0.56);
    const push = smoothstep(t, 0.49, 0.81);
    const settle = smoothstep(t, 0.78, 1);
    // On a slope the scooter is already tilted while the rider is still
    // standing upright. Convert the contacts into the rider's current frame.
    const tilt = mount ? this.scooter.rotation.x - this.root.rotation.x : 0;
    const offset = this.bikeOffset.set(0, 0, 0);
    if (mount) offset.subVectors(this.scooter.position, this.root.position)
      .applyQuaternion(tmpQuat.copy(this.root.quaternion).invert());
    const x = side * (0.335 - 0.069 * reach - 0.104 * load - 0.162 * push);
    // Shift the balance point with the tilted stem, keeping the wrists
    // in front of the shoulders while the planted leg remains bent.
    const z = 0.085 - 0.036 * reach - 0.029 * load + 0.044 * settle + 1.08 * tilt * reach;
    const y = 0.879 - 0.064 * reach - 0.018 * load + 0.216 * push - 0.025 * settle
      - 0.55 * tilt * tilt * reach;
    hips.position.set(x, y, z).add(offset);
    hips.quaternion.identity();
    const twist = side * (0.29 * reach - 0.33 * push);
    const lean = -0.025 - 0.285 * reach + 0.17 * push + 0.012 * settle;
    body.rotation.set(lean, twist, side * 0.125 * (reach - push) + turn * 0.045, "YXZ");
    head.rotation.set(-lean * 0.8 - 0.32 * (reach - push), -twist * 0.78 + turn * 0.23, 0, "YXZ");

    for (const limb of limbs) {
      const { thigh, shin, foot } = limb;
      const front = limb.side !== side;
      const step = front ? smoothstep(t, 0.244, 0.516) : smoothstep(t, 0.552, 0.91);
      const lift = Math.sin(Math.PI * step);
      const deck = this.deckPoint.set(limb.side * 0.025, SOLE_OFFSET + DECK_HEIGHT, front ? -0.082 : 0.209)
        .applyAxisAngle(AXIS_X, tilt);
      const ankle = this.ankleTarget.set(side * 0.335 + limb.side * 0.09,
        SOLE_OFFSET + (mount?.groundOffset ?? 0), 0.085);
      if (mount) ankle.applyAxisAngle(AXIS_X, -this.root.rotation.x);
      ankle.lerp(deck, step);
      ankle.y += lift * (front ? 0.105 : 0.132);
      ankle.z += (front ? -0.05 : 0.118) * lift;
      // The last push rolls over the toe before the back foot clears the deck.
      const toe = front ? 0 : smoothstep(t, 0.49, 0.584) * (1 - smoothstep(t, 0.584, 0.81));
      ankle.y += 0.079 * toe;
      ankle.z += 0.035 * toe;
      thigh.position.x = limb.thighRestX;
      ankle.add(offset).sub(hips.position).sub(thigh.position);
      const pitch = mount ? lerp(-this.root.rotation.x, tilt, step) : 0;
      this.bendLeg(thigh, shin, foot, ankle, this.kneePole.set(limb.side * 0.115 * step, 0, -1),
        pitch - 0.43 * toe - 0.12 * lift, -limb.side * (0.078 + (front ? -0.04 : 0.145) * step));

      const grasp = front ? smoothstep(t, 0.008, 0.248) : smoothstep(t, 0.071, 0.351);
      const wrist = this.scooter.wrist(limb.side, this.gripPoint).applyAxisAngle(AXIS_X, tilt).add(offset);
      this.reachGrip(rig, limb, wrist, grasp, tilt);
    }
  }

  private reachGrip({ hips, body }: ModelRig, { side, arm, elbow, hand }: LimbRig,
    wrist: THREE.Vector3, grasp: number, tilt = 0): void {
    const shoulder = this.shoulder.copy(arm.position).applyQuaternion(body.quaternion).add(hips.position);
    const dx = wrist.x - shoulder.x;
    const down = shoulder.y - wrist.y - 0.14 * Math.sin(Math.PI * grasp);
    const forward = shoulder.z - wrist.z;
    const dist = clamp(Math.hypot(dx, down, forward), 0.08, UPPER_ARM + FOREARM - 0.0001);
    const bend = Math.acos(clamp((UPPER_ARM ** 2 + dist ** 2 - FOREARM ** 2)
      / (2 * UPPER_ARM * dist), -1, 1));
    const flex = Math.acos(clamp((dist ** 2 - UPPER_ARM ** 2 - FOREARM ** 2)
      / (2 * UPPER_ARM * FOREARM), -1, 1));
    const pitchArm = Math.atan2(Math.hypot(dx, forward), down) - bend;
    tmpQuat.setFromEuler(tmpEuler.set(pitchArm, -Math.atan2(dx, forward), 0, "YXZ"));
    tmpQuat.premultiply(tmpQuat2.copy(body.quaternion).invert());
    arm.rotation.set(-0.08, side * 0.04, side * 0.105, "ZXY");
    arm.quaternion.slerp(tmpQuat, grasp);
    arm.rotateX(0.44 * Math.sin(Math.PI * grasp));
    elbow.rotation.set(lerp(0.25, flex, grasp), 0, 0);
    tmpQuat.copy(body.quaternion).multiply(arm.quaternion).multiply(elbow.quaternion).invert();
    tmpQuat.multiply(tmpQuat2.setFromEuler(tmpEuler.set(0.92 + tilt, 0, -side * 0.09, "YXZ")));
    hand.rotation.set(0, side * 0.32, -side * 0.115, "YXZ");
    hand.quaternion.slerp(tmpQuat, grasp);
  }

  private ankleTarget = new THREE.Vector3();
  private kneePole = new THREE.Vector3();
  private hinge = new THREE.Vector3();
  private backAxis = new THREE.Vector3();
  private basis = new THREE.Matrix4();

  // Analytic two-link IK. Both translations stay at their bind length.
  private bendLeg(thigh: THREE.Object3D, shin: THREE.Object3D, foot: THREE.Object3D,
    toAnkle: THREE.Vector3, pole: THREE.Vector3, pitch: number, yaw: number): void {
    const bend = Math.acos(clamp(toAnkle.length() / (2 * LEG), 0, 0.99998));
    const axis = this.hinge.crossVectors(toAnkle, pole).normalize();
    const up = toAnkle.normalize().negate();
    const back = this.backAxis.crossVectors(axis, up);
    thigh.quaternion.setFromRotationMatrix(this.basis.makeBasis(axis, up, back));
    thigh.rotateX(bend);
    shin.rotation.set(-2 * bend, 0, 0);
    foot.quaternion.copy(thigh.quaternion).multiply(shin.quaternion).invert()
      .multiply(tmpQuat.setFromEuler(tmpEuler.set(pitch, yaw, 0, "YXZ")));
  }
}
