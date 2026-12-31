import { MathUtils, Object3D, Quaternion, Vector3 } from "three";

/** Keep the outgoing angular velocity for the first part of a clip change.
 * At the end of the window both the correction and its derivative are zero.
 * Each joint is sampled once, even if another jump interrupts a transition.
 */
export class PoseContinuity {
  private readonly history;
  private readonly delta = new Quaternion();
  private readonly predicted = new Quaternion();
  private valid = false;
  private elapsed = 0;
  private duration = 0;
  private lastDt = 0;
  private sourceDt = 0;
  private readonly hip = new Vector3();
  private readonly hipStart = new Vector3();
  constructor(joints: Object3D[]) {
    this.history = joints.map(joint => ({
      joint, last: new Quaternion(), before: new Quaternion(),
      start: new Quaternion(), velocity: new Quaternion(),
    }));
  }

  clear(): void {
    this.valid = false;
    this.duration = 0;
  }

  apply(dt: number, duration: number): void {
    const start = duration > 0 && this.valid;
    if (start) {
      this.duration = duration;
      this.elapsed = 0;
      this.sourceDt = Math.max(this.lastDt, 0.001);
      this.hipStart.copy(this.hip);
    }
    this.elapsed += dt;
    const t = this.duration ? Math.min(1, this.elapsed / this.duration) : 1;
    const weight = MathUtils.smoothstep(t, 0, 1);
    const hips = this.history[0].joint.position;
    if (t < 1) hips.lerp(this.hipStart, 1 - weight);
    this.hip.copy(hips);
    for (const h of this.history) {
      const q = h.joint.quaternion;
      if (start) {
        h.start.copy(h.last);
        h.velocity.copy(h.before).invert().multiply(h.last);
        // Limit extrapolation when a fast-moving knee changes direction.
        const angle = 2 * Math.acos(Math.min(1, Math.abs(h.velocity.w)));
        const limit = this.sourceDt * 5;
        if (angle > limit) h.velocity.slerp(this.delta.identity(), 1 - limit / angle);
      }
      if (t < 1) {
        const lead = this.elapsed * (1 - t) / this.sourceDt;
        this.delta.identity().slerp(h.velocity, lead);
        this.predicted.copy(h.start).multiply(this.delta);
        q.slerp(this.predicted, 1 - weight);
      }
      h.before.copy(this.valid ? h.last : q);
      h.last.copy(q);
    }
    this.valid = true;
    this.lastDt = dt || 1 / 60;
  }
}
