// Lawn beside the campus paving rises to it over a short width, so that walks lie level with the grass.

/** Width of the rise in metres. */
export const TURF_EDGE = 1.4;
const CELL = 2;

/** Height added to the ground beside the edges, given as e0, n0, e1, n1 in turn. */
export function turfRise(edges: ArrayLike<number>, lift: number): (e: number, n: number) => number {
  const cells = new Map<number, number[]>(), key = (c: number, r: number) => (c + 5000) * 10000 + r + 5000;
  for (let i = 0; i < edges.length; i += 4) {
    const cols = [edges[i], edges[i + 2]], rows = [edges[i + 1], edges[i + 3]];
    for (let c = Math.floor((Math.min(...cols) - TURF_EDGE) / CELL); c <= Math.floor((Math.max(...cols) + TURF_EDGE) / CELL); c++) {
      for (let r = Math.floor((Math.min(...rows) - TURF_EDGE) / CELL); r <= Math.floor((Math.max(...rows) + TURF_EDGE) / CELL); r++) {
        const list = cells.get(key(c, r));
        if (list) list.push(i); else cells.set(key(c, r), [i]);
      }
    }
  }
  return (e, n) => {
    let best = TURF_EDGE;
    for (const i of cells.get(key(Math.floor(e / CELL), Math.floor(n / CELL))) ?? []) {
      const x = edges[i], y = edges[i + 1], dx = edges[i + 2] - x, dy = edges[i + 3] - y;
      const t = Math.max(0, Math.min(1, ((e - x) * dx + (n - y) * dy) / (dx * dx + dy * dy || 1)));
      best = Math.min(best, Math.hypot(e - x - dx * t, n - y - dy * t));
    }
    return lift * (1 - best / TURF_EDGE);
  };
}
