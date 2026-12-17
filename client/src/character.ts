import * as THREE from "three";
import { Bicycle } from "./bicycle";
import { groundShadow } from "./joint";
import { defaultLook, sides as SIDE, type Look } from "./explorer/look";
import { student, legLength as LEG, armLength as ARM, sole } from "./explorer/outfit";

export { defaultLook, colors, headwear, tops, type Look } from "./explorer/look";

// A two-link limb: place a foot on the path (or pedal) with the knee bending
// forwards. The same construction reversed puts an elbow behind the handlebar.
function bend(forward: number, down: number, length: number): number {
  return Math.acos(Math.min(1, Math.hypot(forward, down) / (length * 2)));
}

const { damp, lerp, smoothstep } = THREE.MathUtils;
const TAU = 2 * Math.PI;

// Contact runs from heel strike to toe-off. A faster gait shortens the planted
// phase and puts a small flight phase between the two footfalls.
function step(phase: number, contact: number, run: number, stride: number) {
  const p = phase / contact;
  const swing = Math.max(0, (phase - contact) / (1 - contact));
  const lift = Math.sin(swing * Math.PI);
  const toeOff = 0.24 + 0.24 * run;
  const angle = p <= 1
    ? 0.14 * (1 - smoothstep(p, 0, 0.17)) - toeOff * smoothstep(p, 0.68, 1)
    : lerp(-toeOff, 0.14, smoothstep(swing, 0.27, 0.94)) - lift * (0.033 + 0.47 * run);
  const reach = p <= 1 ? 1 - 2 * p : -Math.cos(swing * Math.PI);
  // Roll on the heel and toe instead of rotating the sole through the ground.
  const rise = Math.max(0.096 * Math.sin(angle), -0.211 * Math.sin(angle));
  return {
    forward: reach * 0.5 * contact * stride,
    raise: rise + lift * lift * (0.069 + 0.184 * run),
    angle,
  };
}

/** Jointed student in metres. The origin is at the soles and local forward is -Z. */
export class Character {
  readonly root = new THREE.Group();
  private shadow = groundShadow(this.root, 0.415, 0.37);
  private rig: ReturnType<typeof student>;
  private cycle = 0;
  private time = 0;
  private amount = 0;
  private air = 0;
  private landing = 0;
  private airborne = false;
  private bike?: Bicycle;
  private greeting = 0;

  constructor(look = defaultLook, simple = false) {
    this.rig = student(this.root, look, simple);
    this.animate(0, 0, true);
  }

  dress(look: Look): void {
    const { hips } = this.rig;
    this.root.remove(hips);
    hips.traverse(o => { if (o instanceof THREE.Mesh) o.geometry.dispose(); });
    this.rig = student(this.root, look, false);
  }

  wave(): void { this.greeting = 1.95; }
  get waving(): boolean { return this.greeting > 0; }

  animate(dt: number, speed: number, grounded: boolean, riding = false, turn = 0, slope = 0): void {
    const { hips, body, head, eyes, brows, smile, limbs, pack, charm } = this.rig;
    this.time += dt;
    this.greeting = riding ? 0 : Math.max(0, this.greeting - dt);
    const wave = smoothstep(this.greeting, 0, 0.32) * (1 - smoothstep(this.greeting, 1.55, 1.93));
    const run = smoothstep(speed, 2, 5);
    const stride = lerp(1.43, 2.76, run);
    const travel = speed * dt;
    if (grounded && !riding) this.cycle = (this.cycle + travel / stride) % 1;
    this.amount = damp(this.amount, smoothstep(Math.abs(speed), 0.04, 1.25), 18, dt);
    this.air = damp(this.air, grounded ? 0 : 1, 18, dt);
    if (this.airborne && grounded) this.landing = 0.093;
    this.airborne = !grounded;
    this.landing = damp(this.landing, 0, 12, dt);

    const walk = riding ? 0 : this.amount * (1 - this.air);
    const idle = riding ? 0 : (1 - this.amount) * (1 - this.air);
    const phase = TAU * this.cycle;
    const sway = Math.sin(phase) * walk;
    const breath = Math.sin(this.time * 2.25);
    const bob = Math.cos(phase * 2 + run * 1.13) * walk;
    const lean = turn * this.amount;
    this.root.rotation.z = lean * (riding ? 0.23 : 0.055);
    this.root.rotation.x = riding ? slope : 0;
    this.shadow.rotation.z = -this.root.rotation.z;
    this.shadow.rotation.x = slope;
    this.shadow.visible = grounded && !riding;

    if (riding && !this.bike) this.bike = new Bicycle(this.root);
    const bike = riding ? this.bike : undefined;
    if (this.bike) this.bike.frame.visible = riding;
    if (bike) bike.roll(travel);

    const weight = (0.012 * Math.sin(this.time * 1.26) - 0.019) * idle - sway * 0.028;
    const height = 0.878 - (0.05 + run * 0.014) * walk - bob * (0.024 + 0.02 * run)
      - this.landing - 0.34 * walk * Math.abs(slope);
    hips.position.set(weight, bike ? 0.941 : height, bike ? 0.17 : 0);
    body.position.y = 0.006 * breath * (1 - walk);
    body.rotation.x = bike ? -0.34 : -walk * (0.053 + 0.16 * run) - this.air * 0.14 - this.landing - 0.025 * idle;
    body.rotation.y = Math.cos(phase - 0.16) * walk * 0.13 + idle * 0.058 - wave * 0.073;
    body.rotation.z = sway * 0.053 + weight * 0.64 - wave * 0.075;
    head.rotation.x = -0.77 * body.rotation.x + 0.021 * breath - bob * 0.023 - 0.024;
    head.rotation.y = (0.19 * Math.sin(this.time * 0.94) + 0.061 * Math.sin(this.time * 2.25)) * idle * (1 - wave)
      - body.rotation.y * 0.79 + turn * 0.25;
    head.rotation.z = -body.rotation.z * 0.56 + wave * 0.089;
    eyes.scale.y = 0.06 + 0.94 * smoothstep(Math.abs(this.time % 4.7 - 3.2), 0.026, 0.1);
    brows.position.y = 0.002 * breath + 0.009 * (wave + this.air);
    smile.scale.set(1 + wave * 0.19, 1 + wave * 0.33, 1);

    // The bag trails the shoulders; the clip swings more freely than the bag.
    pack.position.y = Math.sin(phase * 2 - 0.95) * (0.011 + run * 0.009) * walk + this.air * 0.022;
    pack.rotation.z = -sway * 0.022 - turn * 0.021;
    if (charm) {
      charm.rotation.z = 0.08 + 0.085 * Math.sin(this.time * 3) + walk * Math.sin(phase - 0.82) * 0.34 - turn * 0.25;
      charm.rotation.x = -0.19 - 0.095 * Math.sin(this.time * 2.34) - Math.abs(sway) * 0.31 - this.air * 0.46;
    }

    limbs.forEach(({ thigh, calf, foot, sleeve, elbow, hand, palm }, i) => {
      const side = SIDE[i];
      const stepPhase = (this.cycle + 0.5 * i) % 1;
      const stridePose = step(stepPhase, lerp(0.51, 0.29, run), run, stride);
      let forward = stridePose.forward * walk + side * 0.056 * idle;
      let down = height - sole - stridePose.raise * walk - forward * Math.tan(slope);
      let toe = stridePose.angle * walk + slope;
      const swing = Math.cos(TAU * stepPhase + 0.1);
      let arm = -swing * walk * (0.52 + run * 0.41) + 0.044 * idle * (breath + side);
      let flex = 0.26 + walk * (0.18 - 0.18 * swing + run * 0.82);
      const hello = i ? wave * (1 - this.air) : 0;

      if (bike) {
        const pedal = bike.pedals[i].position;
        forward = hips.position.z - pedal.z - 0.05;
        down = hips.position.y - pedal.y - sole;
        toe = 0;
        const dz = hips.position.z + 0.44 * Math.sin(body.rotation.x) + 0.41;
        const dy = hips.position.y + 0.44 * Math.cos(body.rotation.x) - 1.065;
        flex = 2 * bend(dz, dy, ARM);
        arm = Math.atan2(dz, dy) - body.rotation.x;
      } else {
        forward = lerp(forward, -side * 0.285, this.air);
        down = lerp(down, i ? 0.633 : 0.44, this.air);
        toe -= 0.31 * this.air;
        arm = lerp(arm, side * 0.79, this.air);
        flex = lerp(flex, 0.63, this.air);
      }

      // Let the hips shift over the support leg without sliding the planted shoe.
      const spread = side * 0.042 * idle - weight;
      const angle = Math.atan2(spread, down);
      const length = Math.hypot(spread, down);
      const knee = bend(forward, length, LEG);
      thigh.position.x = side * (bike ? 0.14 : 0.111);
      thigh.rotation.set(Math.atan2(forward, length) + knee, 0, angle, "ZXY");
      calf.rotation.x = -2 * knee;
      foot.rotation.set(toe - thigh.rotation.x - calf.rotation.x, -side * 0.139 * idle, -angle);

      const swingOut = bike ? 0 : side * (0.114 + 0.023 * idle * breath + this.air * 0.47);
      sleeve.rotation.set(lerp(arm - flex / 2, -0.04, hello), hello * 0.51,
        lerp(swingOut, 1.48, hello), "YXZ");
      elbow.rotation.set(flex * (1 - hello), 0, hello * (1.56 + 0.32 * Math.sin(this.greeting * 13)));
      hand.rotation.set(-flex * 0.17, hello * -1.48, 0.17 * hello * Math.sin(this.greeting * 13.2));
      if (palm) {
        palm.rotation.copy(hand.rotation);
        palm.visible = hello > 0.61;
        hand.visible = !palm.visible;
      }
    });
  }
}
