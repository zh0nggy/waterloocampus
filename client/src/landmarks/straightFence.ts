import type { Vec2 } from "@wc/shared";

// A fence has one straight top edge with as few bends as the ground allows. Its posts and mesh reach down to the ground.

export interface FencePost { x: number; z: number; ground: number; top: number }

/** Posts about `gap` metres apart along a line, with a straight top edge from bend to bend, at least `h` above the ground and seldom more than `spare` higher. */
export function straightTops(line: Vec2[], h: number, low: (x: number, z: number) => number, gap = 3, spare = h > 2 ? 0.5 : h > 1.3 ? 0.3 : 0.2): FencePost[] {
  const posts: { x: number; z: number; s: number }[] = [], seen: { s: number; y: number }[] = []; let from = 0;
  line.slice(1).forEach((q, i) => {
    const p = line[i], l = Math.hypot(q[0] - p[0], q[1] - p[1]), n = Math.max(1, Math.round(l / gap)), at = (t: number): Vec2 => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
    for (let k = i ? 1 : 0; k <= n; k++) { const [x, z] = at(k / n); posts.push({ x, z, s: from + l * k / n }); }
    for (let k = 0, m = Math.max(1, Math.round(l)); k <= m; k++) seen.push({ s: from + l * k / m, y: low(...at(k / m)) }); from += l;
  });
  // The cheapest way through all posts: each bend costs, and so does every metre that stands too high or too low
  const lift = [0, 0.25, 0.5, 0.75, 1].map(t => t * spare), ground = posts.map(p => low(p.x, p.z)), first = posts.map(p => seen.findIndex(q => q.s >= p.s - 1e-6)), best = posts.map(() => lift.map(() => ({ cost: Infinity, post: 0, step: 0 }))); best[0] = lift.map(() => ({ cost: 0, post: 0, step: 0 }));
  for (let j = 1; j < posts.length; j++) for (let i = 0; i < j; i++) for (let a = 0; a < lift.length; a++) for (let c = 0; c < lift.length; c++) {
    const y0 = ground[i] + h + lift[a], y1 = ground[j] + h + lift[c], span = posts[j].s - posts[i].s; let cost = best[i][a].cost + 1; if (cost >= best[j][c].cost) continue;
    for (let k = first[i]; k <= first[j] && cost < best[j][c].cost; k++) { const over = y0 + (y1 - y0) * (seen[k].s - posts[i].s) / span - seen[k].y - h; cost += over < -0.04 ? (-over - 0.04) * 40 : over > spare + 0.02 ? (over - spare) * 40 : over * 0.01; }
    if (cost < best[j][c].cost) best[j][c] = { cost, post: i, step: a };
  }
  const tops = new Array<number>(posts.length); let j = posts.length - 1, c = best[j].reduce((low, p, i) => p.cost < best[j][low].cost ? i : low, 0); tops[j] = ground[j] + h + lift[c];
  while (j > 0) { const { post, step } = best[j][c], y0 = ground[post] + h + lift[step]; for (let k = post; k < j; k++) tops[k] = y0 + (tops[j] - y0) * (posts[k].s - posts[post].s) / (posts[j].s - posts[post].s); j = post; c = step; }
  return posts.map(({ x, z }, i) => ({ x, z, ground: ground[i], top: tops[i] }));
}
