import type { Path } from "@wc/shared";
import type { FootprintCollider } from "./collision";
import type { TerrainSurface } from "./runtimeTerrain";

export interface Stop {
  name: string;
  e: number;
  n: number;
  yaw: number;
}

/** Arrival points are on open ground facing the landmark, not at building centroids. */
export const destinations: Stop[] = [
  { name: "Waterloo sign", e: 139.21, n: -110.95, yaw: 0.74 },
  { name: "Physics", e: 73.81, n: -15.73, yaw: -1.11 },
  { name: "MC Egg", e: -20.43, n: 132.4, yaw: 0.14 },
  { name: "Student Life Centre", e: -128.12, n: 98.93, yaw: 0.78 },
  { name: "Davis Centre", e: 92.01, n: 151.66, yaw: 0.14 },
  { name: "Engineering 7", e: 319.47, n: 233.18, yaw: 0.68 },
];

export interface Waypoint {
  e: number;
  n: number;
  links: Waypoint[];
}

export function distance(a: Waypoint, b: Waypoint): number {
  return Math.hypot(a.e - b.e, a.n - b.n);
}

export interface BakedWalkways {
  xs: Float32Array;
  ns: Float32Array;
  edgesA: Uint32Array;
  edgesB: Uint32Array;
}

/** Serialize a built Walkways graph into compact typed arrays for baking into campus.bin. */
export function serializeWalkways(walkways: Walkways): BakedWalkways {
  const n = walkways.nodes.length;
  const xs = new Float32Array(n);
  const ns = new Float32Array(n);
  const idOf = new Map<Waypoint, number>();
  for (let i = 0; i < n; i++) {
    const node = walkways.nodes[i];
    xs[i] = node.e;
    ns[i] = node.n;
    idOf.set(node, i);
  }
  const aList: number[] = [];
  const bList: number[] = [];
  for (let i = 0; i < n; i++) {
    for (const link of walkways.nodes[i].links) {
      const j = idOf.get(link)!;
      if (i < j) {
        aList.push(i);
        bList.push(j);
      }
    }
  }
  return { xs, ns, edgesA: new Uint32Array(aList), edgesB: new Uint32Array(bList) };
}

/** A shared graph for walking directions and nearby pedestrians. Split long
 * footpaths so the closest entry point isn't necessarily a faraway junction. */
export class Walkways {
  readonly nodes: Waypoint[];

  constructor(paths: Path[], private terrain: TerrainSurface, private collider: FootprintCollider, baked?: BakedWalkways) {
    if (baked) {
      const n = baked.xs.length;
      const nodes: Waypoint[] = new Array(n);
      for (let i = 0; i < n; i++) nodes[i] = { e: baked.xs[i], n: baked.ns[i], links: [] };
      const a = baked.edgesA, b = baked.edgesB;
      for (let i = 0; i < a.length; i++) {
        const u = nodes[a[i]], v = nodes[b[i]];
        u.links.push(v);
        v.links.push(u);
      }
      this.nodes = nodes;
      return;
    }
    const points = new Map<string, Waypoint>();
    function node(e: number, n: number): Waypoint {
      const key = e + "," + n;
      let v = points.get(key);
      if (!v) { v = { e, n, links: [] }; points.set(key, v); }
      return v;
    }
    for (const path of paths) {
      const shared = path.kind === "service" && path.sharedWalk;
      if (path.bridge || (!shared && !["footway", "sidewalk", "crossing", "cycleway"].includes(path.kind))) continue;
      for (let i = 1; i < path.points.length; i++) {
        const [e, n] = path.points[i - 1], [x, y] = path.points[i];
        const parts = Math.ceil(Math.hypot(x - e, y - n) / 5);
        let from = node(e, n);
        for (let k = 1; k <= parts; k++) {
          const to = k === parts ? node(x, y) : node(e + (x - e) * k / parts, n + (y - n) * k / parts);
          if (!from.links.includes(to) && this.clear(from.e, from.n, to.e, to.n)) {
            from.links.push(to);
            to.links.push(from);
          }
          from = to;
        }
      }
    }
    this.nodes = [...points.values()].filter(node => node.links.length);
  }

  static fromBaked(baked: BakedWalkways, terrain: TerrainSurface, collider: FootprintCollider): Walkways {
    return new Walkways([], terrain, collider, baked);
  }

  private clear(e: number, n: number, x: number, y: number): boolean {
    const d = Math.hypot(x - e, y - n), samples = Math.max(1, Math.ceil(d / 0.75));
    let last = this.terrain.surfaceHeightAt(e, n);
    if (this.collider.hit(e, n, 0.56, last)) return false;
    const invSamples = 1 / samples;
    const dx = x - e, dy = y - n;
    for (let i = 1; i <= samples; i++) {
      const t = i * invSamples;
      const u = e + dx * t, v = n + dy * t;
      const h = this.terrain.surfaceHeightAt(u, v);
      if (Math.abs(h - last) > 0.43 || this.collider.hit(u, v, 0.56, h)) return false;
      last = h;
    }
    return true;
  }

  private nearest(e: number, n: number, limit: number): Waypoint | undefined {
    let best;
    for (const node of this.nodes) {
      const d = (node.e - e) ** 2 + (node.n - n) ** 2;
      if (d >= limit * limit || !this.clear(e, n, node.e, node.n)) continue;
      best = node;
      limit = Math.sqrt(d);
    }
    return best;
  }

  /** A* to the closest reachable path. A marker can be in a building or lawn,
   * so retain the nearest reachable approach instead of walking through walls. */
  route(e: number, n: number, x: number, y: number): Waypoint[] | undefined {
    const start = this.nearest(e, n, 30);
    if (!start) return;
    const estimate = (p: Waypoint) => Math.hypot(p.e - x, p.n - y);
    const frontier = new Set([start]);
    const cost = new Map([[start, 0]]);
    const priority = new Map([[start, estimate(start)]]);
    const previous = new Map<Waypoint, Waypoint>();
    let end = start;
    while (frontier.size) {
      let best = Infinity, next = start;
      for (const node of frontier) {
        const rank = priority.get(node)!;
        if (rank < best) { best = rank; next = node; }
      }
      frontier.delete(next);
      if (estimate(next) < estimate(end)) end = next;
      if (estimate(end) <= 2.5) break;
      for (const link of next.links) {
        const value = cost.get(next)! + distance(next, link);
        if (value >= (cost.get(link) ?? Infinity)) continue;
        previous.set(link, next);
        cost.set(link, value);
        priority.set(link, value + estimate(link));
        frontier.add(link);
      }
    }
    if (estimate(end) > 32) return;
    const result = [end];
    for (let prev = previous.get(end); prev; prev = previous.get(prev)) result.push(prev);
    result.reverse();
    if (estimate(end) > 0.3 && estimate(end) < 5 && this.clear(end.e, end.n, x, y)) {
      result.push({ e: x, n: y, links: [] });
    }
    if (result.length >= 2 && this.clear(e, n, result[1].e, result[1].n)) result.shift();
    return result;
  }
}
