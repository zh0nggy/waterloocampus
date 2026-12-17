import type { Group } from "three";
import { Joint } from "../joint";
import { makeHead } from "./head";
import { makePack } from "./pack";
import { cream, gold, ink, shade, sides, varsity, type Look } from "./look";

export const legLength = 0.39, armLength = 0.285, sole = 0.106;
const denim = 0x394961, seam = 0x26344a, soleRubber = 0xe5d6b5;

function sweatshirt(body: Joint, { jacket, skin, bag, backpack, top }: Look) {
  const rib = shade(jacket, 0.75);
  const accent = jacket === 0x273044 ? gold : ink;

  // Slightly dropped shoulders, a loose waist, and a darker band at the hem.
  body.loft(jacket, [
    [-0.053, 0.198, 0.149], [-0.014, 0.222, 0.167, -0.003, 0, 0.76],
    [0.012, 0.241, 0.176, -0.005], [0.044, 0.246, 0.17, -0.004],
    [0.092, 0.233, 0.161, -0.004], [0.18, 0.223, 0.156],
    [0.256, 0.223, 0.16, -0.004], [0.333, 0.234, 0.166, -0.004],
    [0.419, 0.253, 0.157, -0.002], [0.472, 0.251, 0.142],
    [0.501, 0.205, 0.131, 0, 0, 0.8], [0.523, 0.119, 0.115, 0, 0, 0.56],
  ], 0.83);
  body.loft(rib, [
    [-0.067, 0.208, 0.142], [-0.059, 0.224, 0.157], [-0.009, 0.227, 0.166],
    [0.002, 0.217, 0.16],
  ], 0.76);
  body.oval(skin, [0, 0.552, -0.002], [0.18, 0.228, 0.182]);

  if (backpack) straps(body, bag);
  else if (!body.simple) varsity(body, 0.268, 0.168, 0.26, accent, cream);
  if (top === "Varsity") {
    letterman(body, accent, rib);
    return;
  }
  body.oval(rib, [0, 0.49, 0.123], [0.487, 0.209, 0.382]);
  body.oval(jacket, [0, 0.536, 0.118], [0.487, 0.166, 0.389]);
  body.oval(shade(rib), [0, 0.566, 0.119], [0.382, 0.13, 0.276]);

  for (const s of sides) {
    body.oval(jacket, [s * 0.094, 0.502, -0.074], [0.26, 0.105, 0.181], s * 0.34, 0.38);
    if (body.simple) continue;
    body.oval(ink, [s * 0.076, 0.478, -0.157], [0.032, 0.029, 0.016]);
    const end = 0.363 + s * 0.018;
    body.curve(cream, [[s * 0.076, 0.478, -0.161], [s * 0.092, 0.443, -0.188],
      [s * 0.119, end, -0.187]], 0.008);
    body.rod(ink, [s * 0.119, end, -0.187], [s * 0.12, end - 0.029, -0.187], 0.009);
  }

  if (body.simple) return;
  varsity(body, 0.301, -0.172, 0.183, accent, cream);
  body.loft(jacket, [
    [0.021, 0.159, 0.036, -0.145], [0.041, 0.181, 0.044, -0.144],
    [0.086, 0.178, 0.048, -0.143], [0.16, 0.11, 0.036, -0.143], [0.177, 0.102, 0.022, -0.144],
  ], 0.61, 16);
  for (const s of sides) {
    body.curve(rib, [[s * 0.104, 0.173, -0.151], [s * 0.135, 0.128, -0.161],
      [s * 0.176, 0.079, -0.16]], 0.01);
    body.curve(shade(jacket, 1.13), [[s * 0.096, 0.169, -0.164], [s * 0.125, 0.124, -0.174],
      [s * 0.163, 0.081, -0.171]], 0.007);
  }
  body.box(accent, [0.116, 0.051, -0.184], [0.049, 0.024, 0.01]);
  body.box(cream, [0.115, 0.051, -0.189], [0.032, 0.006, 0.006]);
}

function straps(body: Joint, bag: number) {
  for (const s of sides) {
    if (body.simple) {
      body.rod(bag, [s * 0.184, 0.511, -0.111], [s * 0.177, 0.08, -0.124], 0.031);
      continue;
    }

    // Padded backpack straps round the shoulders and return under the arms.
    body.loft(bag, [
      [0.034, 0.023, 0.019, -0.068, s * 0.208],
      [0.177, 0.032, 0.022, -0.123, s * 0.181],
      [0.298, 0.036, 0.025, -0.14, s * 0.171],
      [0.393, 0.034, 0.027, -0.141, s * 0.174],
      [0.475, 0.036, 0.032, -0.114, s * 0.185],
      [0.518, 0.039, 0.064, -0.048, s * 0.187],
      [0.533, 0.026, 0.071, -0.021, s * 0.187],
    ], 0.73, 12);
    body.curve(shade(bag, 1.56), [[s * 0.202, 0.49, -0.138], [s * 0.194, 0.397, -0.164],
      [s * 0.195, 0.313, -0.159], [s * 0.201, 0.208, -0.146]], 0.003);
    body.box(ink, [s * 0.174, 0.254, -0.162], [0.072, 0.059, 0.019], -0.091, s * 0.07);
    body.box(cream, [s * 0.174, 0.261, -0.172], [0.05, 0.013, 0.012]);
  }
}

function letterman(body: Joint, accent: number, rib: number) {
  // Stripe-knit collar and waistband, snap placket and two slanted welt pockets.
  body.loft(ink, [[0.478, 0.167, 0.138], [0.527, 0.154, 0.149], [0.557, 0.113, 0.128]], 0.85);
  body.loft(cream, [[0.514, 0.164, 0.153], [0.527, 0.162, 0.155]], 0.85);
  body.loft(ink, [[-0.07, 0.214, 0.147], [-0.061, 0.228, 0.16], [-0.009, 0.229, 0.168]], 0.74);
  body.loft(cream, [[-0.048, 0.23, 0.166], [-0.035, 0.232, 0.169]], 0.74);
  if (body.simple) return;
  varsity(body, 0.327, -0.172, 0.112, accent, cream, -0.081);
  const track = [
    [0, -0.01, -0.168], [0, 0.069, -0.172], [0, 0.165, -0.158],
    [0, 0.251, -0.164], [0, 0.34, -0.169], [0, 0.424, -0.159], [0, 0.5, -0.13],
  ] as [number, number, number][];
  body.curve(rib, track, 0.014);
  for (const [x, y, z] of track) body.oval(cream, [x, y, z - 0.014], [0.024, 0.024, 0.012]);
  for (const s of sides) {
    body.curve(ink, [[s * 0.151, 0.045, -0.142], [s * 0.128, 0.105, -0.148],
      [s * 0.082, 0.161, -0.152]], 0.016);
    body.curve(cream, [[s * 0.143, 0.042, -0.155], [s * 0.119, 0.1, -0.161],
      [s * 0.074, 0.157, -0.164]], 0.01);
  }
}

function arm(body: Joint, s: number, { jacket, skin, top }: Look) {
  const varsitySleeves = top === "Varsity";
  const fabric = varsitySleeves ? cream : jacket;
  const rib = varsitySleeves ? ink : shade(jacket, 0.72);
  const sleeve = new Joint(body, s * 0.264, 0.44);
  const elbow = new Joint(sleeve, 0, -armLength);
  const hand = new Joint(elbow, 0, -0.22);
  sleeve.loft(fabric, [
    [-0.329, 0.062, 0.062], [-0.294, 0.091, 0.092], [-0.249, 0.099, 0.097, 0.012],
    [-0.193, 0.095, 0.098], [-0.08, 0.102, 0.111], [-0.018, 0.108, 0.119],
    [0.027, 0.097, 0.099, 0, -s * 0.011], [0.058, 0.069, 0.077, 0, -s * 0.026],
    [0.072, 0.031, 0.043, 0, -s * 0.04],
  ], 0.93, 16);
  elbow.loft(fabric, [
    [-0.202, 0.06, 0.059], [-0.177, 0.074, 0.078, 0, 0, 0.77],
    [-0.152, 0.092, 0.098, 0.008], [-0.12, 0.091, 0.098, 0.006],
    [-0.079, 0.084, 0.091], [-0.025, 0.094, 0.092],
    [0.023, 0.088, 0.085], [0.058, 0.059, 0.052],
  ], 0.96, 16);
  elbow.loft(rib, [[-0.23, 0.067, 0.068], [-0.219, 0.072, 0.072], [-0.166, 0.077, 0.078]], 1, 16);
  hand.oval(skin, [0, -0.061, -0.009], [0.102, 0.163, 0.117], s * 0.055, 0.12);
  if (!body.simple) {
    for (const [y, color, thick] of [[-0.125, varsitySleeves ? jacket : cream, 0.038], [-0.163, ink, 0.018]]) {
      sleeve.loft(color, [[y, 0.105, 0.111], [y + thick, 0.107, 0.115]], 1, 16);
    }
    elbow.loft(cream, [[-0.214, 0.073, 0.074], [-0.205, 0.074, 0.075]], 1, 16);
    hand.oval(skin, [-s * 0.025, -0.055, -0.06], [0.061, 0.09, 0.055], -s * 0.31, 0.56);
    for (let i = 0; i < 4; i++) {
      hand.oval(skin, [-s * 0.005, -0.109 + (i === 3 ? 0.012 : 0), -0.057 + i * 0.028],
        [0.083, 0.083 - i * 0.005, 0.038], -s * 0.26);
    }
  }
  // An open palm for the wave; the relaxed grip is used on foot and on the bike.
  const palm = !body.simple && s > 0 ? new Joint(elbow, 0, -0.22) : undefined;
  if (palm) {
    palm.oval(skin, [0, -0.059, 0], [0.079, 0.143, 0.137]);
    palm.oval(skin, [0, -0.069, -0.071], [0.047, 0.108, 0.046], 0, 0.88);
    for (let i = 0; i < 4; i++) {
      const length = [0.104, 0.11, 0.102, 0.083][i];
      const spread = (i - 1.5) * 0.12;
      palm.oval(skin, [0, -0.083 - length / 2, (i - 1.5) * 0.038], [0.038, length, 0.034], 0, -spread);
    }
  }
  return { sleeve, elbow, hand, palm };
}

function sneaker(foot: Joint, s: number, jacket: number) {
  // The sole is the reference plane for both the ground and the bike pedals.
  foot.loft(ink, [[-sole, 0.085, 0.15, -0.059], [-0.094, 0.094, 0.161, -0.063],
    [-0.079, 0.094, 0.161, -0.063]], 0.64);
  foot.loft(cream, [[-0.087, 0.095, 0.161, -0.063], [-0.071, 0.097, 0.166, -0.063],
    [-0.044, 0.095, 0.164, -0.063], [-0.035, 0.092, 0.158, -0.063]], 0.67);
  foot.loft(cream, [[-0.053, 0.091, 0.159, -0.062, 0, 0.77],
    [-0.024, 0.093, 0.155, -0.061], [0.001, 0.091, 0.15, -0.059],
    [0.019, 0.085, 0.127, -0.039], [0.061, 0.085, 0.097, -0.009],
    [0.079, 0.076, 0.083, -0.006]], 0.76);
  if (foot.simple) return;
  foot.loft(soleRubber, [[-0.049, 0.096, 0.165, -0.063], [-0.041, 0.095, 0.164, -0.063]], 0.67);
  foot.loft(ink, [[0.055, 0.09, 0.102, -0.009], [0.072, 0.086, 0.097, -0.008],
    [0.085, 0.073, 0.078]], 0.77, 16);
  foot.box(jacket, [0, 0.041, 0.085], [0.059, 0.114, 0.025], -0.089);
  foot.box(ink, [0, -0.003, 0.095], [0.109, 0.036, 0.016]);
  foot.box(cream, [0, 0, 0.105], [0.047, 0.009, 0.008]);
  foot.box(ink, [0, 0.036, -0.108], [0.092, 0.026, 0.145], -0.57);
  for (let i = 0; i < 3; i++) {
    foot.rod(cream, [-0.048, 0.063 - i * 0.017, -0.102 - i * 0.028],
      [0.048, 0.066 - i * 0.017, -0.1 - i * 0.028], 0.008);
  }
  foot.curve(jacket, [[s * 0.078, 0.03, 0.064], [s * 0.09, 0.013, 0.008],
    [s * 0.093, -0.021, -0.069], [s * 0.085, 0, -0.146]], [0.013, 0.022, 0.016, 0.004]);
}

function leg(hips: Joint, s: number, { jacket }: Look) {
  const thigh = new Joint(hips, s * 0.112);
  const calf = new Joint(thigh, 0, -legLength);
  const foot = new Joint(calf, 0, -legLength);
  thigh.loft(denim, [
    [-0.449, 0.055, 0.052], [-0.407, 0.087, 0.09], [-0.365, 0.095, 0.098],
    [-0.263, 0.094, 0.103], [-0.113, 0.112, 0.122, 0.009, 0, 0.92],
    [-0.056, 0.102, 0.122, 0.009, 0, 0.79], [0.023, 0.09, 0.093, 0, 0, 0.6],
  ], 0.89, 16);
  calf.loft(denim, [
    [-0.311, 0.063, 0.071], [-0.281, 0.087, 0.094, 0.004],
    [-0.246, 0.081, 0.087, 0.003, 0, 0.82], [-0.223, 0.084, 0.091, 0.007],
    [-0.116, 0.093, 0.103, 0.014], [-0.025, 0.089, 0.097],
    [0.02, 0.089, 0.086], [0.065, 0.068, 0.055],
  ], 0.93, 16);
  calf.loft(seam, [[-0.323, 0.071, 0.074], [-0.307, 0.078, 0.081], [-0.28, 0.078, 0.08]], 1, 16);
  calf.rod(cream, [0, -0.397, 0], [0, -0.318, 0], 0.062);
  if (!hips.simple) {
    thigh.curve(seam, [[s * 0.102, -0.073, 0.035], [s * 0.111, -0.151, 0.009],
      [s * 0.095, -0.276, -0.011], [s * 0.094, -0.362, 0.008]], 0.005);
    thigh.box(seam, [s * 0.098, -0.148, 0.006], [0.038, 0.108, 0.134], -0.14);
    thigh.box(denim, [s * 0.111, -0.125, 0], [0.019, 0.044, 0.141], -0.14);
    thigh.box(jacket, [s * 0.12, -0.131, -0.039], [0.009, 0.018, 0.042], -0.14);
  }
  sneaker(foot, s, jacket);
  return { thigh, calf, foot };
}

export function student(parent: Group, look: Look, simple: boolean) {
  const hips = new Joint(parent, 0, 0, 0, simple);
  hips.oval(denim, [0, -0.036, 0.003], [0.428, 0.218, 0.268]);
  const body = new Joint(hips);
  sweatshirt(body, look);
  const face = makeHead(body, look);
  const pack = makePack(body, look);
  const limbs = sides.map(s => ({ ...leg(hips, s, look), ...arm(body, s, look) }));
  hips.finish();
  return { hips, body, ...face, ...pack, limbs };
}
