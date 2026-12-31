// The district north of Columbia Street West and west of the railway. Its buildings and grounds are drawn by A20 to A23.

// ---------- District Boundary Geometry ----------

const CN_MIN_E = -1092, CN_MAX_E = 10, CN_MIN_N = 70, CN_MAX_N = 902;

/** Piecewise-linear Columbia Street West centerline N(e) from world.json. */
const COLUMBIA_SOUTH_CURVE: [number, number][] = [
  [-1196, 7], [-1067, 84], [-844, 194], [-661, 284],
  [-412, 404], [-294, 463], [-167, 525], [-18, 595], [124, 658],
];

function columbiaNorthAt(e: number): number {
  if (e <= COLUMBIA_SOUTH_CURVE[0][0]) return COLUMBIA_SOUTH_CURVE[0][1];
  const last = COLUMBIA_SOUTH_CURVE[COLUMBIA_SOUTH_CURVE.length - 1];
  if (e >= last[0]) return last[1];
  for (let i = 0; i < COLUMBIA_SOUTH_CURVE.length - 1; i++) {
    const [e0, n0] = COLUMBIA_SOUTH_CURVE[i];
    const [e1, n1] = COLUMBIA_SOUTH_CURVE[i + 1];
    if (e >= e0 && e <= e1) return n0 + ((n1 - n0) * (e - e0)) / (e1 - e0);
  }
  return last[1];
}

/** Piecewise-linear ION LRT / Waterloo Spur railroad centerline E(n) north of Columbia St W. */
const RAIL_EAST_CURVE: [number, number][] = [
  [550, 20.0], [587, 6.0], [674.5, -23.4], [758.1, -46.7], [1010.8, -143.1],
];

function railEastAt(n: number): number {
  if (n <= RAIL_EAST_CURVE[0][0]) return RAIL_EAST_CURVE[0][1];
  const last = RAIL_EAST_CURVE[RAIL_EAST_CURVE.length - 1];
  if (n >= last[0]) return last[1];
  for (let i = 0; i < RAIL_EAST_CURVE.length - 1; i++) {
    const [n0, e0] = RAIL_EAST_CURVE[i];
    const [n1, e1] = RAIL_EAST_CURVE[i + 1];
    if (n >= n0 && n <= n1) return e0 + ((e1 - e0) * (n - n0)) / (n1 - n0);
  }
  return last[1];
}

/**
 * True if `(e, n)` lies strictly north of Columbia Street West and west of the railroad
 * inside the playable campus bounds. Exported for streetscape.ts road/signal inclusion.
 */
export function isInColumbiaNorth(e: number, n: number, margin = 4.0): boolean {
  if (e < CN_MIN_E || e > CN_MAX_E || n < CN_MIN_N || n > CN_MAX_N) return false;
  if (n <= columbiaNorthAt(e) + margin) return false;
  if (e >= railEastAt(n) - margin) return false;
  return true;
}
