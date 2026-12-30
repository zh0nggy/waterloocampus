import type { Vec2 } from "@wc/shared";
import { pointInRing } from "./pavement";

// Where a path of one paving ends at another, the joint runs in one straight line from lawn to lawn. A joint that bends leaves a
// triangle of one paving in the other. The paving plan straightens such joints on the whole campus, and the checks look for the rest.

export interface PavedPiece { layer: string; color?: unknown; rings: Vec2[][] }
/** A joint that bends: where it bends most, its course from lawn to lawn, and the colours on its two sides. */
export interface BentJoint { at: Vec2; line: Vec2[]; tones: [number, number]; bend: number }

/** How far a line turns at its middle point, in degrees. */
export const bendAt = (a: Vec2, p: Vec2, b: Vec2): number => { const d = Math.atan2(b[1] - p[1], b[0] - p[0]) - Math.atan2(p[1] - a[1], p[0] - a[0]); return Math.abs(Math.atan2(Math.sin(d), Math.cos(d))) * 180 / Math.PI; };

/** Drops the points of a line that lie within `near` metres of its straight course. */
function straightened(line: Vec2[], near: number): Vec2[] {
  if (line.length < 3) return line;
  const [a, b] = [line[0], line[line.length - 1]], u = b[0] - a[0], v = b[1] - a[1], l = Math.hypot(u, v) || 1e-9; let far = near, at = 0;
  for (let i = 1; i < line.length - 1; i++) { const d = Math.abs((line[i][0] - a[0]) * v - (line[i][1] - a[1]) * u) / l; if (d > far) { far = d; at = i; } }
  return at ? [...straightened(line.slice(0, at + 1), near).slice(0, -1), ...straightened(line.slice(at), near)] : [a, b];
}

/** A line without the hairline cuts that run into a slab and back, or the little hook of a hand's width where it meets the lawn. */
function whole(line: Vec2[]): Vec2[] {
  const kept = line.filter((p, i) => !i || Math.hypot(p[0] - line[i - 1][0], p[1] - line[i - 1][1]) > 0.02);
  for (let i = 1; i < kept.length - 1;) if (bendAt(kept[i - 1], kept[i], kept[i + 1]) > 150) { kept.splice(i, 1); i = Math.max(1, i - 1); } else i++;
  while (kept.length > 2 && Math.hypot(kept[1][0] - kept[0][0], kept[1][1] - kept[0][1]) < 0.2) kept.shift();
  while (kept.length > 2 && Math.hypot(kept[kept.length - 1][0] - kept[kept.length - 2][0], kept[kept.length - 1][1] - kept[kept.length - 2][1]) < 0.2) kept.pop();
  return kept;
}

/** Joints between two pavings that bend by more than `sharp` degrees. `skip` are colours that are no paving, such as soil. Joints
 * between two of the `roads` are left out, and one between a road and a walk may follow the round corner of the road. */
export function bentJoints(layers: PavedPiece[], skip: number[], roads: ReadonlySet<number>, sharp = 15, longest = 14): BentJoint[] {
  const found: BentJoint[] = [];
  const pieces = layers.filter(l => l.layer === "surface" && !skip.includes(l.color as number)).map(l => { let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity; for (const [x, y] of l.rings[0]) { a = Math.min(a, x); b = Math.min(b, y); c = Math.max(c, x); d = Math.max(d, y); } return { rings: l.rings, tone: l.color as number, box: [a, b, c, d] }; });
  for (const s of pieces) {
    const near = pieces.filter(o => o.tone > s.tone && !(roads.has(o.tone) && roads.has(s.tone)) && o.box[0] < s.box[2] + 0.1 && o.box[2] > s.box[0] - 0.1 && o.box[1] < s.box[3] + 0.1 && o.box[3] > s.box[1] - 0.1); if (!near.length) continue;
    const tone = (e: number, n: number) => near.find(o => e > o.box[0] && e < o.box[2] && n > o.box[1] && n < o.box[3] && pointInRing(e, n, o.rings[0]) && !o.rings.slice(1).some(r => pointInRing(e, n, r)))?.tone;
    const corners = near.flatMap(o => o.rings.flat()).filter(([x, y]) => x > s.box[0] - 0.1 && x < s.box[2] + 0.1 && y > s.box[1] - 0.1 && y < s.box[3] + 0.1);
    for (const plain of s.rings) {
      // The other paving often covers only a part of a long edge, so cut the edge where that part begins
      const ring = plain.flatMap((p, i): Vec2[] => {
        const q = plain[(i + 1) % plain.length], u = q[0] - p[0], v = q[1] - p[1], l = Math.hypot(u, v); if (l < 0.5) return [p];
        const cuts = corners.map(([x, y]) => ({ t: ((x - p[0]) * u + (y - p[1]) * v) / l, d: Math.abs((x - p[0]) * v - (y - p[1]) * u) / l })).filter(({ t, d }) => d < 0.08 && t > 0.25 && t < l - 0.25).map(({ t }) => t).sort((a, b) => a - b).filter((t, k, all) => !k || t - all[k - 1] > 0.1);
        return [p, ...cuts.map((t): Vec2 => [p[0] + u * t / l, p[1] + v * t / l])];
      });
      const n = ring.length, beside = ring.map((p, i) => { const q = ring[(i + 1) % n], l = Math.hypot(q[0] - p[0], q[1] - p[1]); if (l < 0.02) return -1; const u = (q[1] - p[1]) / l * 0.06, v = -(q[0] - p[0]) / l * 0.06, x = (p[0] + q[0]) / 2, y = (p[1] + q[1]) / 2; return tone(x + u, y + v) ?? tone(x - u, y - v) ?? 0; });
      for (let i = 0; i < 2 * n; i++) if (beside[i % n] === -1 && beside[(i + n - 1) % n] !== -1) beside[i % n] = beside[(i + n - 1) % n];
      const start = beside.findIndex((t, i) => t !== beside[(i + n - 1) % n]); if (start < 0) continue;
      for (let k = 0; k < n;) {
        const t = beside[(start + k) % n], line: Vec2[] = [ring[(start + k) % n]];
        while (k < n && beside[(start + k) % n] === t) { line.push(ring[(start + k + 1) % n]); k++; }
        if (t <= 0) continue;
        const kept = straightened(whole(line), 0.08), length = kept.slice(1).reduce((sum, p, i) => sum + Math.hypot(p[0] - kept[i][0], p[1] - kept[i][1]), 0); if (length > longest || length < 0.5) continue;
        let bend = 0, at = kept[0]; for (let i = 1; i < kept.length - 1; i++) { const d = bendAt(kept[i - 1], kept[i], kept[i + 1]); if (d > bend) { bend = d; at = kept[i]; } }
        if (bend > (roads.has(s.tone) || roads.has(t) ? 45 : sharp)) found.push({ at, line: kept, tones: [s.tone, t], bend });
      }
    }
  }
  return found;
}

/** Places where the joint between two pavings turns one way and back again within `within` metres, in east and north. */
export function zigzags(layers: PavedPiece[], wanted: (e: number, n: number) => boolean, sharp = 25, within = 1.2): Vec2[] {
  const found: Vec2[] = [], surfaces = layers.filter(l => l.layer === "surface").map(l => { let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity; for (const [x, y] of l.rings[0]) { a = Math.min(a, x); b = Math.min(b, y); c = Math.max(c, x); d = Math.max(d, y); } return { rings: l.rings, tone: JSON.stringify(l.color), box: [a, b, c, d] }; });
  const other = (own: { tone: string }, e: number, n: number) => surfaces.some(s => s !== own && s.tone !== own.tone && e > s.box[0] && e < s.box[2] && n > s.box[1] && n < s.box[3] && pointInRing(e, n, s.rings[0]) && !s.rings.slice(1).some(r => pointInRing(e, n, r)));
  for (const s of surfaces) for (const raw of s.rings) {
    if (!raw.some(p => wanted(...p))) continue;
    const ring = raw.filter((p, i) => { const q = raw[(i + 1) % raw.length]; return Math.hypot(p[0] - q[0], p[1] - q[1]) > 0.12; }), n = ring.length; if (n < 4) continue;
    const turns = ring.map((p, i) => { const a = ring[(i + n - 1) % n], c = ring[(i + 1) % n], t = Math.atan2(c[1] - p[1], c[0] - p[0]) - Math.atan2(p[1] - a[1], p[0] - a[0]); return Math.atan2(Math.sin(t), Math.cos(t)) * 180 / Math.PI; }), known = new Map<number, boolean>();
    const seam = (i: number): boolean => { let on = known.get(i); if (on === undefined) { const p = ring[i], q = ring[(i + 1) % n], l = Math.hypot(q[0] - p[0], q[1] - p[1]), x = (p[0] + q[0]) / 2, y = (p[1] + q[1]) / 2, u = (q[1] - p[1]) / l * 0.08, v = -(q[0] - p[0]) / l * 0.08; on = other(s, x + u, y + v) || other(s, x - u, y - v); known.set(i, on); } return on; };
    const turn = (i: number) => Math.abs(turns[i]) >= sharp && seam((i + n - 1) % n) && seam(i) ? turns[i] : 0;
    for (let i = 0; i < n; i++) {
      if (Math.abs(turns[i]) < sharp || !wanted(...ring[i]) || !turn(i)) continue; let run = 0;
      for (let k = 1; k < n && seam((i + k - 1) % n); k++) {
        const a = ring[(i + k - 1) % n], b = ring[(i + k) % n], back = turn((i + k) % n); run += Math.hypot(a[0] - b[0], a[1] - b[1]); if (run > within) break;
        if (back) { if (Math.sign(back) !== Math.sign(turns[i])) found.push(ring[i]); break; }
      }
    }
  }
  return found;
}

/** Tips of short, sharp notches in a paving that no other paving fills, in east and north. */
export function notches(layers: PavedPiece[], wanted: (e: number, n: number) => boolean, skip: number[] = []): Vec2[] {
  const found: Vec2[] = [], surfaces = layers.filter(l => l.layer === "surface"), filled = (x: number, y: number) => surfaces.some(o => pointInRing(x, y, o.rings[0]) && !o.rings.slice(1).some(r => pointInRing(x, y, r)));
  for (const { color, rings } of surfaces) if (!skip.includes(color as number)) rings.forEach((raw, k) => {
    if (!raw.some(p => wanted(...p))) return;
    const ring = raw.filter((p, i) => { const q = raw[(i + 1) % raw.length]; return Math.hypot(p[0] - q[0], p[1] - q[1]) > 0.05; }), n = ring.length, turn = Math.sign(ring.reduce((sum, p, i) => { const q = ring[(i + 1) % n]; return sum + p[0] * q[1] - p[1] * q[0]; }, 0)) * (k ? -1 : 1);
    ring.forEach((p, i) => {
      if (!wanted(...p)) return; const a = ring[(i + n - 1) % n], b = ring[(i + 1) % n], u = [a[0] - p[0], a[1] - p[1]], v = [b[0] - p[0], b[1] - p[1]], l = Math.hypot(...u), m = Math.hypot(...v);
      if (Math.min(l, m) < 0.4 || Math.min(l, m) > 1.6 || (u[0] * v[0] + u[1] * v[1]) / l / m < 0.966 || (u[0] * v[1] - u[1] * v[0]) * turn < 0) return;
      if (!filled(p[0] + (u[0] / l + v[0] / m) * 0.2, p[1] + (u[1] / l + v[1] / m) * 0.2)) found.push(p);
    });
  });
  return found;
}
