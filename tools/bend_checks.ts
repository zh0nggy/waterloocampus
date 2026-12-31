import type { Vec2, WorldData } from "@wc/shared";

// A bike lane and the line down its middle follow one curve through every bend and joint (user, A20, 2026-12-30). The line is
// painted along the points of the way, so a sharp corner between two pieces of the way is a sharp corner of the paint.

/** A bicycle rides about this far while it turns. */
const STRETCH = 3, MOST = 38;
export interface Bend { at: Vec2; turn: number }

/** Bike lanes with paint, joined where exactly two of them meet end to end. In local metres. */
function lines(world: WorldData): Vec2[][] {
  const lanes = world.paths.filter(p => p.kind === "cycleway" && !p.court && p.points.length > 1).map(p => [...p.points]), key = ([e, n]: Vec2) => `${Math.round(e * 10)},${Math.round(n * 10)}`, out: Vec2[][] = [];
  const ends = new Map<string, number>(); for (const l of lanes) for (const p of [l[0], l[l.length - 1]]) ends.set(key(p), (ends.get(key(p)) ?? 0) + 1);
  while (lanes.length) {
    let line = lanes.pop()!;
    for (let more = true; more;) {
      more = false;
      for (const side of [0, 1]) {
        if (side) line = line.reverse(); const tip = line[line.length - 1]; if (ends.get(key(tip)) !== 2) continue;
        const i = lanes.findIndex(l => key(l[0]) === key(tip) || key(l[l.length - 1]) === key(tip)); if (i < 0) continue;
        const [next] = lanes.splice(i, 1); line = [...line, ...(key(next[0]) === key(tip) ? next : next.reverse()).slice(1)]; more = true;
      }
    }
    out.push(line);
  }
  return out;
}

/** Places where the line turns more than 38 degrees within three metres, which is a radius under about 4.5 m. */
export function sharpBends(world: WorldData, inside: (e: number, n: number) => boolean): { bends: Bend[]; checked: number } {
  const bends: Bend[] = []; let checked = 0;
  for (const line of lines(world)) {
    const at = [0], turns: number[] = line.map(() => 0); for (let i = 1; i < line.length; i++) at.push(at[i - 1] + Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]));
    for (let i = 1; i < line.length - 1; i++) { const a = Math.atan2(line[i][1] - line[i - 1][1], line[i][0] - line[i - 1][0]), b = Math.atan2(line[i + 1][1] - line[i][1], line[i + 1][0] - line[i][0]); let d = (b - a) * 180 / Math.PI; while (d > 180) d -= 360; while (d < -180) d += 360; turns[i] = d; }
    let last = -99;
    for (let i = 1; i < line.length - 1; i++) {
      if (!inside(...line[i])) continue; checked++; let sum = 0; for (let k = i; k < line.length - 1 && at[k] - at[i] <= STRETCH; k++) { sum += turns[k]; if (Math.abs(sum) > MOST && at[i] - last > 6) { bends.push({ at: line[k], turn: Math.round(Math.abs(sum)) }); last = at[i]; break; } }
    }
  }
  return { bends, checked };
}
