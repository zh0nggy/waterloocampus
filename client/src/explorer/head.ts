import * as THREE from "three";
import { Joint } from "../joint";
import { cream, gold, ink, shade, sides, varsity, type Look } from "./look";

const freckle = new THREE.CircleGeometry(1, 8).rotateY(Math.PI);
const frames = new THREE.TorusGeometry(0.073, 0.0068, 7, 36);
const blush = new THREE.Color(0xe54b41);

/** The cheeks, eyes and smile follow the curve of the face in local space (-Z forward). */
export function makeHead(body: Joint, look: Look) {
  const { skin, hair, glasses } = look;
  const head = new Joint(body, 0, 0.555, -0.026);
  const eyes = new Joint(head, 0, 0.192);
  const brows = new Joint(head);
  const smile = new Joint(head, 0, 0.089, -0.201);
  const rose = new THREE.Color(skin).multiply(new THREE.Color(0xffb8ad)).getHex();
  const dark = new THREE.Color(hair).multiplyScalar(0.33).lerp(new THREE.Color(0x341d20), 0.53).getHex();
  head.loft(skin, [
    [0.022, 0.042, 0.06, -0.061, 0, 0.6], [0.029, 0.078, 0.104, -0.054, 0, 0.78],
    [0.049, 0.125, 0.142, -0.04], [0.086, 0.165, 0.166, -0.033],
    [0.114, 0.187, 0.178, -0.026], [0.143, 0.202, 0.188, -0.019],
    [0.164, 0.207, 0.191, -0.016], [0.193, 0.211, 0.194, -0.012],
    [0.225, 0.212, 0.198, -0.008], [0.272, 0.211, 0.201, -0.006, 0, 0.96],
    [0.325, 0.206, 0.197, -0.003, 0, 0.71], [0.377, 0.18, 0.177],
    [0.416, 0.132, 0.125], [0.44, 0.053, 0.053],
  ], 0.83, 40, (color, x, y, z) => {
    if (z > -0.1) return;
    const cheek = ((Math.abs(x) - 0.134) / 0.044) ** 2 + ((y - 0.14) / 0.029) ** 2;
    color.lerp(blush, 0.48 * Math.exp(-cheek) * Math.sqrt(color.r));
  });

  for (const s of sides) {
    head.oval(skin, [s * 0.207, 0.154, 0.002], [0.083, 0.103, 0.073], -s * 0.26);
    if (!head.simple) head.oval(rose, [s * 0.222, 0.157, -0.022], [0.041, 0.064, 0.029], -s * 0.28);
    const x = s * 0.084;
    if (head.simple) {
      eyes.oval(0x241929, [x, 0, -0.198], [0.052, 0.071, 0.025]);
      continue;
    }

    // The highlights and irises move with the lids during the blink.
    const angle = -s * 0.29;
    eyes.oval(0x35202a, [x, 0.004, -0.196], [0.087, 0.086, 0.026], 0, 0, angle);
    eyes.oval(0xfff9e9, [x, -0.001, -0.198], [0.085, 0.081, 0.027], 0, 0, angle);
    eyes.oval(0x321d25, [s * 0.082, 0, -0.206], [0.064, 0.077, 0.023], 0, 0, angle);
    eyes.oval(0x985027, [s * 0.081, -0.013, -0.21], [0.052, 0.046, 0.018], 0, 0, angle);
    eyes.oval(0x181425, [s * 0.082, 0.005, -0.212], [0.046, 0.06, 0.022], 0, 0, angle);
    eyes.oval(0xffffff, [x + 0.009, 0.017, -0.222 + s * 0.002], [0.02, 0.021, 0.01]);
    eyes.oval(cream, [x - 0.012, -0.016, -0.221 - s * 0.003], [0.008, 0.008, 0.005]);
    brows.curve(dark, [
      [s * 0.039, 0.255, -0.206], [s * 0.074, 0.266, -0.2],
      [s * 0.105, 0.266, -0.192], [s * 0.135, 0.251, -0.176],
    ], [0.004, 0.012, 0.009, 0.001]);
    for (const [u, v, depth] of [[0.104, 0.133, -0.191], [0.128, 0.14, -0.181], [0.143, 0.124, -0.164]]) {
      head.shape(freckle, shade(rose, 0.71), [u * s, v, depth], [0.004, 0.004, 1],
        new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.22, -s * 0.59, 0)));
    }

    if (glasses) {
      const frameRotation = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -s * 0.23);
      head.shape(frames, ink, [s * 0.088, 0.19, -0.234], [1, 0.89, 1], frameRotation);
      head.curve(ink, [[s * 0.155, 0.204, -0.216], [s * 0.183, 0.201, -0.181],
        [s * 0.217, 0.198, -0.044], [s * 0.217, 0.178, 0.02]], 0.006);
      head.oval(gold, [s * 0.161, 0.205, -0.216], [0.017, 0.012, 0.013]);
    }
  }
  if (glasses && !head.simple) head.curve(ink, [[-0.019, 0.194, -0.249], [0, 0.2, -0.251], [0.019, 0.194, -0.249]], 0.006);
  if (!head.simple) {
    head.loft(skin, [
      [0.128, 0.009, 0.007, -0.203], [0.137, 0.021, 0.018, -0.207],
      [0.146, 0.02, 0.019, -0.207], [0.157, 0.015, 0.015, -0.202], [0.174, 0.011, 0.008, -0.198],
    ], 1, 14, (c, _x, y) => c.lerp(blush, Math.sqrt(c.r) * Math.max(0, 0.15 - 6 * (y - 0.13))));
  }
  smile.curve(0x54232a, [[-0.047, 0.016, 0.001], [-0.023, 0.003, 0], [0.002, 0, -0.001],
    [0.025, 0.0035, 0], [0.047, 0.019, 0.001]], [0.003, 0.006, 0.0065, 0.006, 0.002]);
  makeHair(head, look);
  return { head, eyes, brows, smile };
}

function makeHair(head: Joint, { hair, style, bag, jacket }: Look) {
  const simple = head.simple;
  const glint = shade(hair, 1.55);
  const short = style === "Cap" || style === "Toque";
  const bob = style === "Bob";
  const bottom = bob ? -0.022 : 0.082;
  // Low nape, sideburns and a second layer over the crown.
  head.loft(shade(hair, 0.81), [
    [bottom, 0.13, 0.063, 0.101], [bottom + 0.032, 0.193, 0.096, 0.103],
    [0.184, 0.22, 0.142, 0.081], [0.266, 0.235, 0.191, 0.049],
    [0.354, 0.228, 0.219, 0.009], [0.436, 0.169, 0.17], [0.472, 0.064, 0.085],
  ], 0.86);
  head.oval(hair, [0, 0.361, -0.006], [0.474, 0.246, 0.465]);
  for (const s of sides) {
    head.oval(hair, [s * 0.19, 0.255, -0.068], [0.076, 0.156, 0.213], -s * 0.16);
    if (simple) continue;
    head.curve(hair, [[s * 0.159, 0.34, -0.13], [s * 0.201, 0.276, -0.113],
      [s * 0.204, 0.212, -0.072], [s * 0.196, 0.166, -0.071]], [0.046, 0.035, 0.022, 0.001], 9);
    if (bob) {
      head.curve(hair, [[s * 0.129, 0.357, -0.086], [s * 0.199, 0.281, -0.131],
        [s * 0.224, 0.129, -0.064], [s * 0.216, 0.033, -0.087], [s * 0.185, 0.011, -0.124]],
      [0.063, 0.058, 0.06, 0.037, 0.003], 12);
    }
  }
  if (!simple) {
    // Vary the length, colour and lean of each lock along the back silhouette.
    for (let i = -4; i <= 4; i++) {
      const t = i * 0.316, x = Math.sin(t), z = Math.cos(t);
      const end = bottom + 0.022 * Math.cos(i * 2.52) + (bob ? 0 : 0.031 * Math.abs(x));
      head.curve(i % 3 === 0 ? glint : hair, [
        [x * 0.171, 0.359, z * 0.167], [x * 0.207, 0.258, z * 0.188 + 0.024],
        [x * 0.218 - 0.005, end + 0.066, z * 0.172 + 0.039], [x * 0.222 - 0.024, end, z * 0.157 + 0.044],
      ], [0.037, 0.043, 0.033, 0.001], 9);
    }
  }

  if (style === "Curls") {
    for (let i = 0; i < 14; i++) {
      const t = i * Math.PI / 7;
      const r = 0.158 + 0.018 * Math.sin(i * 8.8);
      head.oval(i % 3 === 0 ? glint : hair, [0.193 * Math.sin(t), 0.361 + 0.027 * Math.cos(3 * t),
        0.195 * Math.cos(t)], [r, r * 1.13, r]);
    }
    for (let i = 0; i < 6; i++) {
      head.oval(hair, [0.117 * Math.cos(i * 1.047), 0.442 + 0.015 * Math.cos(i * 2.1),
        0.108 * Math.sin(i * 1.047)], [0.208, 0.171, 0.205]);
    }
  } else if (style === "Bun") {
    head.oval(jacket, [0, 0.431, 0.12], [0.241, 0.134, 0.218], 0, 0.53);
    head.oval(hair, [0, 0.504, 0.156], [0.274, 0.215, 0.247], -0.27);
    head.oval(glint, [0.046, 0.524, 0.169], [0.183, 0.19, 0.231], 0.37);
    if (!simple) for (const s of sides) {
      head.curve(hair, [[s * 0.074, 0.358, -0.195], [s * 0.152, 0.285, -0.157],
        [s * 0.187, 0.174, -0.115], [s * 0.166, 0.101, -0.122]], [0.027, 0.024, 0.012, 0.002]);
    }
  } else if (!simple) {
    const h = short ? 0.325 : 0.399;
    head.curve(hair, [[-0.112, h, -0.127], [-0.029, h - 0.005, -0.182],
      [0.105, 0.317, short ? -0.174 : -0.202], [0.186, 0.277, -0.166]], [0.033, short ? 0.037 : 0.078, short ? 0.039 : 0.05, 0.001], 12);
    head.curve(glint, [[-0.086, h, -0.176], [-0.028, 0.312, -0.208],
      [0.018, 0.263, -0.208]], [0.028, 0.026, 0.001], 9);
    head.curve(hair, [[-0.091, h, -0.12], [-0.12, 0.312, -0.164],
      [-0.184, 0.25, -0.149]], [0.054, 0.041, 0.003], 10);
  }
  if (style === "Cap") cap(head, bag);
  if (style === "Toque") toque(head, jacket);
}

// The bill follows the forehead and rolls down at the corners.
function visor(top: number, bottom: number): THREE.BufferGeometry {
  const geo = new THREE.BoxGeometry(2, 2, 2, 28, 1, 5);
  const pos = geo.getAttribute("position");
  for (let i = 0; i < pos.count; i++) {
    const u = pos.getX(i), v = (1 - pos.getZ(i)) / 2;
    pos.setXYZ(i,
      u * (0.201 + 0.012 * Math.sin(Math.PI * v)),
      (pos.getY(i) > 0 ? top : bottom) - 0.041 * u * u - 0.024 * v,
      -0.112 - v * (0.25 - 0.147 * Math.abs(u) ** 3.4),
    );
  }
  geo.computeVertexNormals();
  return geo;
}
const brim = visor(0.365, 0.348), binding = visor(0.349, 0.342);

function cap(head: Joint, color: number) {
  const dark = shade(color, 0.59), trim = shade(color, 1.7);
  head.loft(color, [
    [0.301, 0.252, 0.251], [0.319, 0.257, 0.257], [0.363, 0.257, 0.258],
    [0.425, 0.241, 0.245], [0.47, 0.204, 0.211], [0.51, 0.138, 0.139],
    [0.532, 0.065, 0.065], [0.537, 0.021, 0.021],
  ], 0.97, 32);
  head.shape(brim, color, [0, 0, 0], [1, 1, 1]);
  head.oval(gold, [0, 0.537, 0], [0.058, 0.027, 0.058]);
  if (head.simple) return;
  head.shape(binding, gold, [0, 0, 0], [1.01, 1, 1.006]);
  varsity(head, 0.423, -0.25, 0.12, gold, cream, 0, true);

  for (let i = 0; i < 6; i++) {
    const t = (i + 0.5) * Math.PI / 3;
    const x = Math.sin(t), z = Math.cos(t);
    head.curve(trim, [[x * 0.259, 0.323, z * 0.259], [x * 0.242, 0.423, z * 0.246],
      [x * 0.179, 0.486, z * 0.182], [x * 0.107, 0.521, z * 0.107], [0, 0.537, 0]], 0.0022, 5);
    if (i % 3) head.oval(dark, [x * 0.2, 0.472, z * 0.204], [0.018, 0.017, 0.018]);
  }
  head.oval(ink, [0, 0.339, 0.25], [0.149, 0.103, 0.018]);
  head.box(trim, [0, 0.328, 0.26], [0.184, 0.032, 0.016]);
  head.box(gold, [0.053, 0.328, 0.268], [0.039, 0.043, 0.012]);
  for (let i = 0; i < 4; i++) head.oval(ink, [0.009 - i * 0.021, 0.328, 0.269], [0.011, 0.011, 0.006]);
}

function toque(head: Joint, color: number) {
  const rib = shade(color, 0.75);
  head.loft(color, [
    [0.328, 0.257, 0.264], [0.429, 0.253, 0.246, 0.01],
    [0.512, 0.204, 0.192, 0.022, 0.017], [0.561, 0.131, 0.102, 0.033, 0.043],
    [0.578, 0.046, 0.052, 0.05, 0.055],
  ], 1, 28);
  head.loft(rib, [
    [0.29, 0.261, 0.263], [0.301, 0.275, 0.276], [0.386, 0.274, 0.274],
    [0.406, 0.267, 0.269], [0.412, 0.25, 0.251],
  ], 1, 32);
  head.oval(cream, [0.06, 0.594, 0.047], [0.145, 0.14, 0.142]);
  if (!head.simple) {
    for (let i = 0; i < 40; i++) {
      const a = (i / 40) * Math.PI * 2;
      head.oval(shade(color, 0.86), [0.274 * Math.sin(a), 0.349, 0.274 * Math.cos(a)], [0.009, 0.094, 0.009]);
    }
    head.box(cream, [0, 0.342, -0.275], [0.099, 0.083, 0.013]);
    varsity(head, 0.342, -0.286, 0.073, ink, cream);
  }
}
