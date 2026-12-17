import * as THREE from "three";
import { Character, colors, headwear } from "./character";
import type { Terrain } from "./terrain";
import { distance, type Walkways, type Waypoint } from "./walkways";

interface Walker {
  student: Character;
  from: Waypoint;
  to: Waypoint;
  progress: number;
  pace: number;
}

function next(from: Waypoint, at: Waypoint): Waypoint {
  // Prefer to head straight at a fork; only double back on a dead end.
  let winner = from, best = -Infinity;
  for (const dest of at.links) {
    if (dest === from) continue;
    const dot = (at.e - from.e) * (dest.e - at.e) + (at.n - from.n) * (dest.n - at.n);
    const score = dot / (distance(at, dest) * distance(from, at)) + Math.random() * 1.3;
    if (score > best) { winner = dest; best = score; }
  }
  return winner;
}

/** Only students in the player's neighbourhood have live joints or draw calls. */
export class Pedestrians {
  private walkers: Walker[] = [];
  private refresh = 0;
  constructor(private scene: THREE.Scene, private paths: Walkways, private terrain: Terrain) {}

  private create(at: Waypoint): Walker {
    const i = this.walkers.length;
    const student = new Character({
      jacket: colors.jacket[(i + 1) % colors.jacket.length],
      skin: colors.skin[i % colors.skin.length], hair: colors.hair[(i * 5) % colors.hair.length],
      style: headwear[(i * 5) % headwear.length], glasses: false, bag: colors.bag[i % colors.bag.length],
      top: i % 2 ? "Hoodie" : "Varsity", backpack: i % 3 !== 1,
    }, true);
    student.root.scale.setScalar(0.88 + Math.random() * 0.11);
    this.scene.add(student.root);
    const person = { student, from: at, to: at.links[0], progress: 0, pace: 1.12 + Math.random() * 0.48 };
    this.walkers.push(person);
    return person;
  }

  private populate(e: number, n: number, yaw: number): void {
    const vacant = this.walkers.filter(({ student }) => {
      const p = student.root.position;
      if (Math.hypot(p.x - e, -p.z - n) > 103) student.root.visible = false;
      return !student.root.visible;
    });
    if (this.walkers.length === 12 && vacant.length === 0) return;
    const candidates = [];
    for (const node of this.paths.nodes) {
      if (node.links.length < 2) continue;
      const x = node.e - e, y = node.n - n;
      const r2 = x * x + y * y;
      if (r2 < 13 ** 2 || r2 > 86 ** 2) continue;
      const ahead = y * Math.cos(yaw) - x * Math.sin(yaw);
      candidates.push({ node, rank: Math.sqrt(r2) - ahead * 0.6 });
    }
    candidates.sort((a, b) => a.rank - b.rank);
    for (const { node } of candidates) {
      if (this.walkers.length === 12 && !vacant.length) break;
      if (this.walkers.some(({ student: { root } }) =>
        root.visible && Math.hypot(node.e - root.position.x, node.n + root.position.z) < 11)) continue;
      const w = vacant.pop() ?? this.create(node);
      w.from = node;
      w.to = node.links[Math.floor(Math.random() * node.links.length)];
      w.progress = 0;
      const model = w.student.root;
      model.visible = true;
      model.position.set(node.e, 0, -node.n);
      model.rotation.y = Math.atan2(node.e - w.to.e, w.to.n - node.n);
    }
  }

  update(dt: number, e: number, n: number, yaw: number): void {
    this.refresh -= dt;
    if (this.refresh <= 0 || !dt) {
      this.populate(e, n, yaw);
      this.refresh = 1;
    }
    for (const w of this.walkers) {
      const root = w.student.root;
      if (!root.visible) continue;
      w.progress += w.pace * dt;
      let length = distance(w.from, w.to);
      while (w.progress >= length) {
        const target = next(w.from, w.to);
        w.progress -= length;
        w.from = w.to;
        w.to = target;
        length = distance(w.from, w.to);
      }
      const dx = (w.to.e - w.from.e) / length, dn = (w.to.n - w.from.n) / length;
      const turn = Math.atan2(-dx, dn) - root.rotation.y;
      root.rotation.y += Math.atan2(Math.sin(turn), Math.cos(turn)) * (1 - Math.exp(-dt * 9));
      // Pass on opposite sides of the pavement, including around a bend.
      const u = w.from.e + dx * w.progress, v = w.from.n + dn * w.progress;
      const lateral = 0.27 + 0.44 * (1 - THREE.MathUtils.smoothstep(Math.hypot(e - u, n - v), 1, 3.8));
      const x = u + lateral * Math.cos(root.rotation.y);
      const y = v + lateral * Math.sin(root.rotation.y);
      root.position.set(x, this.terrain.surfaceHeightAt(x, y), -y);
      w.student.animate(dt, w.pace / root.scale.y, true);
    }
  }
}
