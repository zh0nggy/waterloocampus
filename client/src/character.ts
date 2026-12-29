import * as THREE from "three";
import { Bicycle } from "./bicycle";
import { groundShadow, Joint } from "./joint";

const jacket = 0xffbf22, skin = 0xf0b687, hair = 0x302428, bag = 0x23324a;
const ink = 0x191e28, denim = 0x36435a, white = 0xfff8e8, gold = 0xffcb3d;
const SIDE = [-1, 1] as const;
const LEG = 0.39, ARM = 0.285;
const shade = (color: number) => new THREE.Color(color).multiplyScalar(0.64).getHex();

function student(parent: THREE.Group) {
  const rib = shade(jacket);
  const hips = new Joint(parent);
  const body = new Joint(hips);
  body.box(jacket, [0, 0.243, 0], [0.468, 0.575, 0.327]);
  body.box(rib, [0, -0.003, 0], [0.464, 0.098, 0.327]);
  body.oval(jacket, [0, 0.507, 0.073], [0.524, 0.232, 0.429]);
  body.oval(rib, [0, 0.553, 0.098], [0.455, 0.173, 0.36]);
  body.oval(skin, [0, 0.571, -0.009], [0.18, 0.224, 0.196]);
  body.box(bag, [0, 0.21, 0.208], [0.388, 0.491, 0.21]);
  body.box(shade(bag), [0, 0.115, 0.314], [0.336, 0.223, 0.109]);

  // Hoodie pocket, contrast drawcords, bottle and stitched W on the daypack.
  body.box(rib, [0, 0.12, -0.154], [0.37, 0.15, 0.043]);
  body.box(jacket, [0, 0.117, -0.161], [0.36, 0.137, 0.043]);
  for (const s of SIDE) {
    body.rod(white, [s * 0.066, 0.512, -0.132], [s * 0.055, 0.342, -0.181], 0.008);
    body.rod(bag, [s * 0.176, 0.518, -0.102], [s * 0.201, 0.092, -0.122], 0.032);
    body.box(white, [s * 0.18, 0.302, -0.158], [0.048, 0.039, 0.014]);
    body.box(gold, [s * 0.07, 0.332, 0.319], [0.033, 0.124, 0.014], 0, -s * 0.35);
    body.box(gold, [s * 0.024, 0.321, 0.319], [0.033, 0.097, 0.014], 0, s * 0.47);
    body.box(ink, [s * 0.145, 0.041, 0.33], [0.042, 0.066, 0.034]);
  }
  body.box(0xb69763, [0, 0.195, 0.36], [0.278, 0.012, 0.018]);
  body.box(gold, [0.087, 0.163, 0.375], [0.02, 0.06, 0.016]);
  body.rod(0x77cee1, [-0.215, 0.078, 0.211], [-0.215, 0.312, 0.211], 0.048);
  body.rod(white, [-0.215, 0.31, 0.211], [-0.215, 0.353, 0.211], 0.034);
  body.box(bag, [-0.206, 0.097, 0.21], [0.122, 0.172, 0.138]);

  const head = new Joint(body, 0, 0.565, -0.019);
  head.box(skin, [0, 0.202, 0], [0.416, 0.414, 0.403]);
  head.oval(hair, [0, 0.254, 0.092], [0.466, 0.429, 0.316]);
  head.oval(hair, [0, 0.349, 0], [0.482, 0.251, 0.477]);
  const eyes = new Joint(head, 0, 0.186, -0.199);
  for (const s of SIDE) {
    head.oval(skin, [s * 0.212, 0.151, 0], [0.075, 0.104, 0.079]);
    head.oval(hair, [s * 0.19, 0.27, -0.056], [0.085, 0.179, 0.237]);
    eyes.oval(ink, [s * 0.088, 0, 0], [0.036, 0.063, 0.023]);
    eyes.oval(white, [s * 0.088 - 0.004, 0.01, -0.01], [0.012, 0.014, 0.007]);
    head.box(hair, [s * 0.087, 0.246, -0.199], [0.077, 0.016, 0.018], 0, -s * 0.082);
    head.rod(0x682f2a, [0, 0.077, -0.199], [s * 0.039, 0.088, -0.201], 0.007);
  }
  head.oval(bag, [0, 0.362, -0.01], [0.535, 0.326, 0.526]);
  head.oval(bag, [0, 0.337, -0.229], [0.5, 0.046, 0.367]);
  head.oval(gold, [0, 0.523, -0.005], [0.06, 0.029, 0.06]);
  head.box(gold, [0, 0.407, -0.264], [0.094, 0.066, 0.026]);
  head.box(gold, [0, 0.337, 0.242], [0.157, 0.03, 0.014]);

  const limbs = SIDE.map(s => {
    const thigh = new Joint(hips, s * 0.113);
    const calf = new Joint(thigh, 0, -LEG);
    const foot = new Joint(calf, 0, -LEG);
    thigh.box(denim, [0, -0.163, 0], [0.201, 0.483, 0.22]);
    calf.box(denim, [0, -0.145, 0], [0.174, 0.415, 0.18]);
    foot.box(white, [0, -0.033, -0.05], [0.18, 0.128, 0.303]);
    const sleeve = new Joint(body, s * 0.277, 0.44);
    const elbow = new Joint(sleeve, 0, -ARM);
    sleeve.box(jacket, [0, -0.121, 0], [0.174, 0.383, 0.211]);
    elbow.box(jacket, [0, -0.076, 0], [0.16, 0.298, 0.179]);
    elbow.oval(skin, [0, -ARM, 0], [0.125, 0.177, 0.149]);
    elbow.box(rib, [0, -0.207, 0], [0.148, 0.062, 0.17]);
    sleeve.box(white, [s * 0.078, -0.094, 0], [0.025, 0.047, 0.16]);
    calf.box(shade(denim), [0, -0.336, 0], [0.18, 0.068, 0.185]);
    foot.box(ink, [0, -0.089, -0.053], [0.186, 0.034, 0.313]);
    foot.box(jacket, [s * 0.089, -0.027, -0.038], [0.014, 0.041, 0.144], -0.22);
    return { thigh, calf, foot, sleeve, elbow };
  });
  hips.finish();
  return { hips, body, head, eyes, limbs };
}

// A two-link limb: place a foot on the path (or pedal) with the knee bending
// forwards. The same construction reversed puts an elbow behind the handlebar.
function bend(forward: number, down: number, length: number): number {
  return Math.acos(Math.min(1, Math.hypot(forward, down) / (length * 2)));
}

const { damp, lerp, smoothstep } = THREE.MathUtils;
const TAU = 2 * Math.PI;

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

  constructor() {
    this.rig = student(this.root);
    this.animate(0, 0, true);
  }

  animate(dt: number, speed: number, grounded: boolean, riding = false, turn = 0, slope = 0): void {
    const { hips, body, head, eyes, limbs } = this.rig;
    this.time += dt;
    const run = smoothstep(speed, 2, 5);
    const stride = lerp(1.43, 2.78, run);
    const travel = speed * dt;
    if (grounded && !riding) this.cycle = (this.cycle + travel / stride) % 1;
    this.amount = damp(this.amount, smoothstep(Math.abs(speed), 0.04, 1.25), 18, dt);
    this.air = damp(this.air, grounded ? 0 : 1, 18, dt);
    if (this.airborne && grounded) this.landing = 0.083;
    this.airborne = !grounded;
    this.landing = damp(this.landing, 0, 14, dt);
    const walk = this.amount * (1 - this.air);
    const sway = Math.sin(this.cycle * TAU) * walk;
    const breath = Math.sin(this.time * 2.35) * (1 - walk);
    const bob = Math.cos(this.cycle * 2 * TAU) * walk;
    const lean = turn * this.amount;
    this.root.rotation.z = lean * (riding ? 0.23 : 0.072);
    this.root.rotation.x = riding ? slope : 0;
    this.shadow.rotation.z = -this.root.rotation.z;
    this.shadow.visible = grounded && !riding;

    if (riding && !this.bike) this.bike = new Bicycle(this.root);
    const bike = riding ? this.bike : undefined;
    if (this.bike) this.bike.frame.visible = riding;
    if (bike) bike.roll(travel);

    const height = 0.867 - (0.044 + run * 0.02) * walk - bob * (0.023 + 0.024 * run) - this.landing;
    hips.position.set(bike ? 0 : -sway * 0.027, bike ? 0.941 : height, bike ? 0.17 : 0);
    body.position.y = 0.006 * breath;
    body.rotation.x = bike ? -0.34 : -walk * (0.05 + 0.17 * run) - this.air * 0.13 - this.landing;
    body.rotation.y = bike ? 0 : Math.cos(TAU * this.cycle) * walk * 0.105;
    body.rotation.z = bike ? 0 : sway * 0.043;
    head.rotation.x = -0.76 * body.rotation.x + 0.022 * breath;
    head.rotation.y = 0.125 * Math.sin(0.95 * this.time) * (1 - walk) - body.rotation.y * 0.6 + turn * 0.19;
    eyes.scale.y = 0.075 + 0.925 * smoothstep(Math.abs(this.time % 4.7 - 3.2), 0.026, 0.1);

    limbs.forEach(({ thigh, calf, foot, sleeve, elbow }, i) => {
      const side = SIDE[i];
      const phase = (this.cycle + 0.5 * i) % 1;
      const contact = lerp(0.5, 0.31, run);
      const swing = Math.max(0, (phase - contact) / (1 - contact));
      const lift = Math.sin(Math.PI * swing);
      // Constant backwards speed on the planted part of the stride cancels world motion.
      const reach = swing ? -Math.cos(swing * Math.PI) : 1 - 2 * phase / contact;
      let forward = reach * 0.5 * contact * stride * walk;
      let down = height - 0.106 - lift * walk * (0.136 + 0.224 * run);
      let toe = -lift * walk * (0.32 + run * 0.57) * (1 - swing);
      let arm = -reach * walk * (0.53 + run * 0.41);
      let flex = 0.17 + walk * (0.23 + run * 0.86);

      if (bike) {
        const pedal = bike.pedals[i].position;
        forward = hips.position.z - pedal.z - 0.05;
        down = hips.position.y - pedal.y - 0.106;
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

      const knee = bend(forward, down, LEG);
      thigh.position.x = side * (bike ? 0.14 : 0.113);
      thigh.rotation.x = Math.atan2(forward, down) + knee;
      calf.rotation.x = -2 * knee;
      foot.rotation.x = toe - thigh.rotation.x - calf.rotation.x;
      sleeve.rotation.x = arm - flex / 2;
      sleeve.rotation.z = side * (bike ? 0 : 0.064 + this.air * 0.54);
      elbow.rotation.x = flex;
    });
  }
}
