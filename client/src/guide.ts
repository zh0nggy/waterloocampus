import type { Motion, Player } from "./player";
import { distance, type Walkways, type Waypoint } from "./walkways";

/** Steering shares the same acceleration, terrain and obstacle checks as manual input. */
export class WalkGuide {
  route: Waypoint[] = [];
  label = "";
  private stuck = 0;

  constructor(private player: Player, private paths: Walkways, private notify: (text: string) => void) {}

  get active(): boolean { return this.route.length !== 0; }

  get remaining(): number {
    const { x, z } = this.player.position;
    const first = this.route[0];
    if (!first) return 0;
    let total = Math.hypot(first.e - x, first.n + z);
    for (let i = 1; i < this.route.length; i++) total += distance(this.route[i - 1], this.route[i]);
    return total;
  }

  start(e: number, n: number, label: string): boolean {
    const p = this.player;
    const path = this.paths.route(p.position.x, -p.position.z, e, n);
    if (!path || !p.grounded) return false;
    if (p.switchingBike || (p.riding && !p.toggleBike())) return false;
    this.route = path;
    this.label = label;
    this.stuck = 0;
    return true;
  }

  cancel(): void {
    if (this.active) this.player.stop();
    this.route = [];
  }

  steer(dt: number, input: Motion): Motion {
    if (!this.active || this.player.switchingBike) return input;
    const player = this.player;
    const { x, z } = player.position;
    this.stuck = player.speed < 0.1 ? this.stuck + dt : 0;
    if (this.stuck > 1.5) {
      this.cancel();
      this.notify("Path blocked · try a different starting point");
      return input;
    }
    const margin = 0.27 + player.speed * 0.063;
    while (this.route.length) {
      const step = this.route[0];
      const de = step.e - x, dn = step.n + z;
      if (Math.hypot(de, dn) > margin) {
        const target = Math.atan2(-de, dn);
        const delta = target - player.yaw;
        player.yaw += Math.atan2(Math.sin(delta), Math.cos(delta)) * (1 - Math.exp(-dt * 4));
        const relative = player.yaw - target;
        return { ...input, forward: Math.cos(relative), side: Math.sin(relative) };
      }
      this.route.shift();
    }
    player.stop();
    this.notify("Walk complete · " + this.label);
    return input;
  }
}
