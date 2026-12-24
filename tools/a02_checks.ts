import assert from "node:assert/strict";
import * as THREE from "three";
import type { Vec2, WorldData } from "@wc/shared";
import { A02_COURTS, A02_WALLS, BAY_LEVEL, DOCK_LEVEL, GARAGE_LEVEL, LAB_LEVEL, PLAZA_LEVEL, REAR_STAIR, rearLevel, rearWall, ROOSTERS_LEVEL } from "../client/src/a02Grade";
import { A02_MARKED_LOTS, clearBays, EAST_CAMPUS_ROWS, LAB_ROWS, PLAZA_ROWS, STATION_ROWS } from "../client/src/a02Lots";
import { along, CORNER_LEVEL, EAST_LEVEL, plazaRamp } from "../client/src/a05Grade";
import { site, toSite } from "../client/src/a05Site";
import { FootprintCollider, type Obstacle } from "../client/src/collision";
import { PLAZA_ROOFS } from "../client/src/landmarks/plaza";
import { LOT_FILL, lotFills } from "../client/src/parkedCars";
import { MASK_ANY_ROAD, pathHalfWidth, PavementIndex, pointInRing } from "../client/src/pavement";
import { A02_POLY, type Terrain } from "../client/src/terrain";
import { tprToEN } from "../client/src/transitPlaza";

/** Finished ground, wall and stair around the University Shops and E5 to E7. */
export function checkPlazaGrade(world: WorldData, terrain: Terrain, obstacles: Obstacle[]): void {
  const h = (x: number, z: number) => terrain.heightAt(...site(x, z));
  const spread = (levels: number[]) => Math.max(...levels) - Math.min(...levels);
  // The walk behind the shops stays level across and never steeper than 5.5%.
  let lean = 0, bump = 0, slope = 0;
  for (let x = 396; x <= 588; x += 0.5) {
    const centre = along([[396.3, 33.8], [435.2, 32.3], [480.1, 30.5], [531.5, 28.5], [542.8, 28.1], [551, 27.5], [556.3, 27.7], [562.6, 25], [566.3, 22.5], [597.5, 20.9]], x);
    const wide = x > 446 && x < 500 ? [-4.2, -2, 0, 0.8] : [-0.8, 0, 0.8];
    lean = Math.max(lean, spread(wide.map(off => h(x, centre + off))));
    const at = (d: number) => rearLevel(x + d);
    bump = Math.max(bump, Math.abs(h(x, centre) - at(0)));
    slope = Math.max(slope, Math.abs(at(1) - at(0)));
  }
  assert(lean < 0.03, `Rear walk leans ${lean.toFixed(3)} m`);
  assert(bump < 0.03, `Rear walk is ${bump.toFixed(3)} m off its design level`);
  assert(slope < 0.055, `Rear walk climbs ${(100 * slope).toFixed(1)}%`);
  // Drive between E6 and E7.
  for (let z = -8; z <= 23; z += 0.5) assert(spread([443.4, 445.5, 447.6].map(x => h(x, z))) < 0.03, `E6 drive leans at z ${z}`);
  // Service lane, and the foot of the stair.
  for (let x = 420; x <= 483; x += 0.7) for (let z = rearWall(x) + 0.6; z <= 40; z += 0.7) {
    if (x > REAR_STAIR.start - 0.5 && x < REAR_STAIR.end + 0.5 && z < rearWall(x) + REAR_STAIR.depth + 0.6) continue;
    assert(Math.abs(h(x, z) - PLAZA_LEVEL) < 0.02, `Service lane is ${h(x, z).toFixed(3)} m at ${x.toFixed(1)},${z.toFixed(1)}`);
  }
  assert(Math.abs(h(477, 33.4) - LAB_LEVEL) < 0.03, "The stair foot left the walk");
  // The kerb around the west shops stays on one level with the lane.
  for (let x = 419; x <= 424; x += 0.5) for (let z = 40; z <= 60; z += 0.5) assert(Math.abs(h(x, z) - PLAZA_LEVEL) < 0.03, `The alley is ${h(x, z).toFixed(2)} m at ${x},${z}`);
  // The plaza's main entrance is one even climb.
  for (let x = 562; x <= 598; x += 0.5) {
    assert(spread([57.5, 60.6, 63.7].map(z => h(x, z))) < 0.04, `Plaza entrance leans at x ${x}`);
    assert(plazaRamp(60.6, x + 1) - plazaRamp(60.6, x) < 0.075, `Plaza entrance too steep at x ${x}`);
  }

  const collider = new FootprintCollider(world.buildings, terrain, world.entrances);
  collider.addObstacles(obstacles);
  const surface = (p: Vec2) => terrain.surfaceHeightAt(...p);
  // Walk from the campus path up to the lane.
  let last = surface(site(477, 31));
  for (const [a, b] of [[[477, 31], [477, 33.6]], [[477, 33.6], [480.4, 33.6]], [[480.4, 33.6], [480.4, 37]]] as [Vec2, Vec2][]) {
    for (let t = 0; t <= 1; t += 0.02) {
      const p = site(a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])), y = surface(p);
      assert(!collider.hit(...p, 0.35, y), `Lane stair blocked at ${toSite(...p).map(v => v.toFixed(1))}`);
      assert(Math.abs(y - last) < 0.25, `Lane stair steps ${(y - last).toFixed(2)} m at ${toSite(...p).map(v => v.toFixed(1))}`);
      last = y;
    }
  }
  assert(Math.abs(last - PLAZA_LEVEL - terrain.parkingLift) < 0.03, "The stair misses the lane");
  for (const { from, to } of A02_WALLS) {
    const p = site((from[0] + to[0]) / 2, (from[1] + to[1]) / 2);
    assert(collider.hit(...p, 0.1, h(...toSite(...p))), `Missing wall at ${from}`);
  }
  // Marked lanes and new walks stay open for people.
  for (const [name, x0, z0, x1, z1] of [["E6 drive", 445, -34, 445, 24], ["accessible bays", 450.5, -23, 450.5, -7], ["pub lane", 592, 58, 592, 34],
    ["lane behind the pub", 573, 32.8, 591, 32.4], ["service lane", 420, 38.4, 484, 36.6], ["rear walk", 397, 33.6, 535, 28.4]] as const) {
    for (let t = 0; t <= 1; t += 0.005) {
      const p = site(x0 + t * (x1 - x0), z0 + t * (z1 - z0));
      assert(!collider.hit(...p, 0.9, surface(p)), `${name} blocked at ${toSite(...p).map(v => v.toFixed(1))}`);
    }
  }
  // Paths across the whole plaza, apart from the entrance, whose climb is checked above. The stair above and the corners listed here are reviewed by eye.
  let worst = 0, where = "";
  const reviewed: [number, number, number][] = [[479.2, 33.8, 1.6], [588, 106, 12], [443.6, 163, 12], [349, -34, 14], [596, 139.5, 4], [573, 41, 4], [593, 160, 6], [600, 176, 14]];
  for (const p of world.paths) {
    const half = pathHalfWidth(p) * 0.9;
    for (let i = 1; i < p.points.length; i++) {
      const [a, b] = [p.points[i - 1], p.points[i]], len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (len < 0.1) continue;
      const u = (b[0] - a[0]) / len, v = (b[1] - a[1]) / len;
      for (let d = 0.25; d < len; d += 0.5) {
        const e = a[0] + u * d, n = a[1] + v * d, [x, z] = toSite(e, n);
        if (x < 392 || x > 598 || z < -30 || z > 158 || x > 562 && z > 52 && z < 65.5 || reviewed.some(([cx, cz, r]) => Math.hypot(x - cx, z - cz) < r)) continue;
        const lean = Math.abs(terrain.heightAt(e - half * v, n + half * u) - terrain.heightAt(e + half * v, n - half * u)) / (2 * half);
        if (lean > worst) [worst, where] = [lean, `${x.toFixed(0)},${z.toFixed(0)}`];
      }
    }
  }
  assert(worst < 0.07, `A plaza path leans ${(100 * worst).toFixed(1)}% at ${where}`);
  assert.equal(A02_COURTS.length, 3);
  console.log(`A02: rear walk level within ${(1000 * lean).toFixed(0)} mm and at most ${(100 * slope).toFixed(1)}%, ${A02_WALLS.length} walls, lane stair clear, plaza paths lean at most ${(100 * worst).toFixed(1)}%.`);
}

/** Roofs, enclosures, lots and doorways of the plaza, E7, East Campus Hall and the AVRIL garage. */
export function checkPlazaBuildings(scene: THREE.Object3D, world: WorldData, terrain: Terrain): void {
  const h = (x: number, z: number) => terrain.heightAt(...site(x, z));
  const mesh = (name: string) => {
    const found = scene.getObjectByName(name) as THREE.Mesh;
    assert(found, `Missing ${name}`);
    return found;
  };
  const roof = mesh("plaza-roof"), walls = ["brick", "siding", "panel", "trim", "glass"].map(k => mesh(`plaza-${k}`));
  const ray = new THREE.Raycaster();
  const cast = (targets: THREE.Object3D[], x: number, y: number, z: number, dir: THREE.Vector3, far: number) => {
    const [e, n] = site(x, z);
    ray.set(new THREE.Vector3(e, y, -n), dir);
    ray.far = far;
    return ray.intersectObjects(targets, false)[0];
  };
  const down = new THREE.Vector3(0, -1, 0);
  const edgeGap = (x: number, z: number, ring: Vec2[]) => Math.min(...ring.map(([a, b], i) => {
    const [c, d] = ring[(i + 1) % ring.length], u = c - a, v = d - b, t = Math.max(0, Math.min(1, ((x - a) * u + (z - b) * v) / (u * u + v * v)));
    return Math.hypot(x - a - t * u, z - b - t * v);
  }));
  // Each building has one closed roof: a level deck, and the same rise from the eave on every side.
  for (const [name, ring] of Object.entries(PLAZA_ROOFS)) {
    const xs = ring.map(p => p[0]), zs = ring.map(p => p[1]), deck: number[] = [], slope: number[] = [];
    for (let x = Math.min(...xs); x < Math.max(...xs); x += 0.9) for (let z = Math.min(...zs); z < Math.max(...zs); z += 0.9) {
      if (!pointInRing(x, z, ring)) continue;
      const gap = edgeGap(x, z, ring);
      if (gap < 0.2) continue;
      const hit = cast([roof], x, 40, z, down, 40);
      assert(hit, `The ${name} roof is open at ${x.toFixed(1)},${z.toFixed(1)}`);
      if (gap > 4) deck.push(hit.point.y);
      slope.push(hit.point.y);
    }
    assert(deck.length > 10 && Math.max(...deck) - Math.min(...deck) < 0.02, `The ${name} roof steps ${(Math.max(...deck) - Math.min(...deck)).toFixed(2)} m`);
    assert(Math.max(...slope) < Math.max(...deck) + 0.02, `Something stands above the ${name} roof`);
    assert(Math.min(...slope) > Math.max(...deck) - 2.1, `The ${name} eave drops to ${Math.min(...slope).toFixed(2)} m`);
  }
  // Nothing tall stands apart from the shops. Trim also carries tree trunks and lamps, so it is left out.
  const plaza = world.buildings.map(b => b.footprint.map(p => toSite(...p))).filter(r => r.some(([x, z]) => x > 370 && x < 600 && z > 30 && z < 165));
  for (const part of [roof, ...walls.slice(0, 3)]) {
    const points = part.geometry.getAttribute("position");
    for (let i = 0; i < points.count; i++) {
      const e = points.getX(i), n = -points.getZ(i), rise = points.getY(i) - terrain.heightAt(e, n);
      if (rise < 3.3) continue;
      const [x, z] = toSite(e, n);
      if (!plaza.some(r => pointInRing(x, z, r) || edgeGap(x, z, r) < 2.7)) assert.fail(`${part.name} stands apart at ${x.toFixed(1)},${z.toFixed(1)}, ${rise.toFixed(1)} m up`);
    }
  }
  // Boards around the bins behind the west pad close up to the wall and stay off the drive.
  const roads = new PavementIndex(world.paths, world.parking), pen: Vec2 = [389.7, 51.5];
  for (let k = 0; k < 72; k++) {
    const a = k * Math.PI / 36, [e0, n0] = site(...pen), dir = new THREE.Vector3(Math.cos(a), 0, Math.sin(a));
    const hit = cast(walls, pen[0], h(...pen) + 1, pen[1], dir, 5);
    assert(hit, `The bin enclosure is open towards ${(a * 180 / Math.PI).toFixed(0)} degrees`);
    assert(!roads.inPathMask(e0 + dir.x * hit.distance, n0 - dir.z * hit.distance, MASK_ANY_ROAD, 0.5), "The bin enclosure reaches the road");
  }
  // Every lot is laid out, with each bay flat.
  const lots = roads, counts: string[] = [];
  const marked = world.parking.filter(p => A02_MARKED_LOTS.has(p.id));
  assert.equal(marked.length, A02_MARKED_LOTS.size, "A marked lot is missing");
  for (const [name, rows, least] of [["plaza", PLAZA_ROWS, 275], ["lab", LAB_ROWS, 90], ["station", STATION_ROWS, 185], ["East Campus", EAST_CAMPUS_ROWS, 350]] as const) {
    const bays = clearBays(rows, lots, world.buildings), cars = bays.filter(b => b.car).length;
    assert(bays.length >= least, `Only ${bays.length} bays in the ${name} lots`);
    for (const bay of bays) {
      const levels = bay.corners.map(p => terrain.heightAt(...p)), twist = Math.abs(levels[0] + levels[2] - levels[1] - levels[3]) / 2;
      assert(Math.max(...levels) - Math.min(...levels) < 0.35 && twist < 0.06, `A ${name} bay is uneven at ${toSite(...bay.centre).map(v => v.toFixed(0))}`);
      if (name === "plaza") assert(Math.max(...levels) - Math.min(...levels) < 0.05, `A plaza bay tilts at ${toSite(...bay.centre).map(v => v.toFixed(0))}`);
    }
    counts.push(`${name} ${cars}/${bays.length}`);
  }
  // Level floors: the corner lot, the east shops, and in front of every garage and loading door.
  for (const [name, x0, z0, x1, z1, level] of [["corner lot", 571, 123, 590, 141, CORNER_LEVEL], ["east shops", 577, 81, 590, 108, EAST_LEVEL],
    ["E7 north bay", 407, -90, 431, -84, BAY_LEVEL], ["E5 overhead doors", 377, -100, 392, -96, 3.97], ["East Campus Hall dock", 474, -97, 483, -83, DOCK_LEVEL],
    ["AVRIL garage", 452.2, -161, 456.5, -149, GARAGE_LEVEL],
    ["corner shop front", 548.2, 108.5, 576.4, 109.8, EAST_LEVEL], ["corner shop's west side", 545.5, 99.4, 547.7, 108, PLAZA_LEVEL],
    ["walk from Aunty's Kitchen to Rooster's", 538, 118.6, 541, 155, PLAZA_LEVEL], ["ground below Rooster's terrace", 542.9, 155.5, 562, 159.2, ROOSTERS_LEVEL - 0.3],
    ["north shops' east front", 540, 48.6, 566.5, 50.4, PLAZA_LEVEL + 0.02], ["north shops' last back door", 557, 31.5, 566.4, 33.8, PLAZA_LEVEL]] as const) {
    for (let x = x0; x <= x1; x += 0.7) for (let z = z0; z <= z1; z += 0.7) {
      assert(Math.abs(h(x, z) - level) < 0.04, `The ground at the ${name} is ${h(x, z).toFixed(2)} m at ${x.toFixed(1)},${z.toFixed(1)}, not ${level}`);
    }
  }
  // So is the bike lane between the bus decks, out to both kerbs.
  for (let u = 78; u <= 94; u += 0.5) for (const v of [-10.8, -12.2, -13.7]) {
    const drop = terrain.heightAt(...tprToEN(45, 0)) - terrain.heightAt(...tprToEN(u, v));
    assert(Math.abs(drop) < 0.02, `The bike lane by the station drops ${(100 * drop).toFixed(0)} cm at ${u},${v}`);
  }
  // The walks along University and up to it run smoothly.
  let kink = 0, at = "";
  for (const p of world.paths) {
    if (p.kind !== "sidewalk" && p.kind !== "cycleway" && p.kind !== "footway") continue;
    const half = pathHalfWidth(p);
    for (let i = 1; i < p.points.length; i++) {
      const [a, b] = [p.points[i - 1], p.points[i]], len = Math.hypot(b[0] - a[0], b[1] - a[1]), u = (b[0] - a[0]) / len, v = (b[1] - a[1]) / len;
      for (let d = 1; d < len - 1; d += 0.25) for (const side of [-half, half]) {
        const [e, n] = [a[0] + u * d - side * v, a[1] + v * d + side * u], [x, z] = toSite(e, n);
        if (x < 500 || x > 594 || z < 158 || z > 178) continue;
        const bend = Math.abs(terrain.heightAt(e - u, n - v) + terrain.heightAt(e + u, n + v) - 2 * terrain.heightAt(e, n));
        if (p.kind !== "footway") assert(bend < 0.08, `The ${p.kind} along University jumps ${(100 * bend).toFixed(1)} cm at ${x.toFixed(0)},${z.toFixed(0)}`);
        if (bend > kink) [kink, at] = [bend, `${x.toFixed(0)},${z.toFixed(0)}`];
      }
    }
  }
  // Nowhere does paving fold where two levels meet.
  const paving = mesh("paths-surfaces").geometry, points = paving.getAttribute("position"), index = paving.getIndex();
  const [p, q, r] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()], folds = new Map<string, number>();
  for (let i = 0, count = index?.count ?? points.count; i < count; i += 3) {
    [p, q, r].forEach((v, k) => v.fromBufferAttribute(points, index ? index.getX(i + k) : i + k));
    const e = (p.x + q.x + r.x) / 3, n = -(p.z + q.z + r.z) / 3;
    if (!pointInRing(e, n, A02_POLY)) continue;
    const normal = q.sub(p).cross(r.sub(p)), area = normal.length() / 2, up = Math.abs(normal.y) / (2 * area || 1);
    if (up < 0.7 || up > Math.cos(35 * Math.PI / 180)) continue;
    const key = `${Math.round(e / 6) * 6},${Math.round(n / 6) * 6}`;
    folds.set(key, (folds.get(key) ?? 0) + area);
  }
  for (const [place, area] of folds) assert(area < 0.05, `${area.toFixed(2)} m2 of paving is folded near ${place}`);
  // Only the feet of the short ramps bend by more than 8 cm.
  assert(kink < 0.12, `A kerb along University jumps ${(100 * kink).toFixed(1)} cm at ${at}`);
  console.log(`A02: ${Object.keys(PLAZA_ROOFS).length} joined roofs closed and level, enclosure shut, cars and bays ${counts.join(", ")}, door aprons level, University kerbs bend at most ${(100 * kink).toFixed(1)} cm.`);
}

/** Whole campus: every lot holds cars in about 30% of its bays, and no road carries two zebras side by side. */
export function checkLotsAndCrossings(scene: THREE.Object3D, world: WorldData, terrain: Terrain): void {
  let bays = 0, cars = 0;
  for (const [id, fill] of lotFills) {
    bays += fill.bays; cars += fill.cars;
    assert(Math.abs(fill.cars - LOT_FILL * fill.bays) <= Math.max(1.5, 0.05 * fill.bays), `Lot ${id} has ${fill.cars} cars in ${fill.bays} bays`);
  }
  assert(lotFills.size > 150 && Math.abs(cars / bays - LOT_FILL) < 0.02, `${cars} cars in ${bays} bays of ${lotFills.size} lots`);

  // Along the middle of a zebra, white paint covers about half of the road.
  const cell = (v: number) => Math.floor(v / 4);
  const covering = (name: string, blue: number, below = Infinity) => {
    const paint = (scene.getObjectByName(name) as THREE.Mesh).geometry, points = paint.getAttribute("position"), index = paint.getIndex(), colour = paint.getAttribute("color");
    const tiles = new Map<string, Vec2[][]>();
    for (let i = 0, count = index?.count ?? points.count; i < count; i += 3) {
      const ids = [0, 1, 2].map(k => index ? index.getX(i + k) : i + k);
      if (colour.getZ(ids[0]) < blue || colour.getZ(ids[0]) >= below) continue;
      const ring = ids.map((k): Vec2 => [points.getX(k), -points.getZ(k)]), [es, ns] = [ring.map(v => v[0]), ring.map(v => v[1])];
      for (let e = cell(Math.min(...es)); e <= cell(Math.max(...es)); e++) for (let n = cell(Math.min(...ns)); n <= cell(Math.max(...ns)); n++) {
        const key = `${e},${n}`;
        tiles.get(key)?.push(ring) ?? tiles.set(key, [ring]);
      }
    }
    return (e: number, n: number) => tiles.get(`${cell(e)},${cell(n)}`)?.some(ring => pointInRing(e, n, ring)) ?? false;
  };
  const white = covering("paths-markings", 0.6), lotWhite = covering("seagram-lots-paint", 0.6), kerb = covering("paths-curbs", 0), concrete = covering("paths-surfaces", 0.45);
  /** Whether bars cross a line here: paint on a third to two thirds of 2 m, in more than one stripe. */
  const zebra = (e: number, n: number, u: number, v: number) => {
    let on = 0, starts = 0, last = false;
    for (let d = -1; d <= 1; d += 0.1) {
      // A bar is wide. The small squares along a bike crossing are not.
      const [x, y] = [e + u * d, n + v * d], now = [-0.3, 0, 0.3].every(w => white(x - v * w, y + u * w));
      if (now) on++;
      if (now && !last) starts++;
      last = now;
    }
    return starts > 1 && on >= 6 && on <= 15;
  };
  const lanes = new Set(world.paths.filter(path => path.kind === "cycleway").flatMap(path => [path.points[0], path.points[path.points.length - 1]].map(end => end.join("/"))));
  let crossings = 0, painted = 0;
  for (const path of world.paths) {
    if (path.kind !== "crossing") continue;
    const cycling = [path.points[0], path.points[path.points.length - 1]].every(end => lanes.has(end.join("/")));
    let total = 0, own = 0, beside = 0, pale = 0;
    for (let i = 1; i < path.points.length; i++) {
      const [a, b] = [path.points[i - 1], path.points[i]], len = Math.hypot(b[0] - a[0], b[1] - a[1]), u = (b[0] - a[0]) / len, v = (b[1] - a[1]) / len;
      for (let d = 0.25; d < len; d += 0.5) {
        const [e, n] = [a[0] + u * d, a[1] + v * d];
        total++;
        if (!zebra(e, n, u, v)) continue;
        own++;
        if (kerb(e, n) || concrete(e, n)) pale++;
        if ([-4.5, -4, -3.5, -3, 3, 3.5, 4, 4.5].some(w => zebra(e - v * w, n + u * w, u, v))) beside++;
      }
    }
    const where = `${path.points[0].map(v => v.toFixed(0)).join(",")}`;
    if (own) painted++;
    assert(pale <= 2, `A kerb or sidewalk shows in ${pale / 2} m of the crosswalk at ${where}`);
    if (cycling) { crossings++; assert(own <= 0.45 * total, `The bike crossing at ${where} is painted as a second crosswalk`); }
    else assert(beside <= Math.max(5, 0.55 * own), `Two crosswalks run side by side at ${where}`);
  }

  // University and Phillip: bars cross both bike paths, one straight edge divides the sidewalk
  // from the path, and no strip of path is left beside the road east of Phillip.
  const barsAt = (x: number, z: number) => [-0.6, -0.3, 0, 0.3, 0.6].some(d => white(...site(x + 0.13 * d, z + d)));
  for (const [x, z] of [[599.2, 165], [599.35, 166.2], [601.9, 183], [602, 184]]) assert(barsAt(x, z), `The crosswalk stops at the bike path at ${x},${z}`);
  const teal = new THREE.Color(0x5d666c).b, track = covering("paths-surfaces", teal - 1e-4, teal + 1e-4), edges: number[] = [];
  for (let x = 578; x < 604.4; x += 0.4) {
    let z = 162.6;
    while (z < 166 && concrete(...site(x, z))) z += 0.02;
    assert(z > 163.5 && z < 165, `The sidewalk by the bike path is broken at ${x.toFixed(1)},${z.toFixed(1)}`);
    edges.push(z);
  }
  const slope = (edges[edges.length - 1] - edges[0]) / (edges.length - 1);
  const bend = Math.max(...edges.map((z, i) => Math.abs(z - edges[0] - slope * i)));
  assert(bend < 0.06, `The edge between sidewalk and bike path bends by ${bend.toFixed(2)} m`);
  // University's bike lanes farther south are paint on the road, up to each curb.
  // South of Westmount the road is narrower, so its line is nearer the middle.
  for (const [a, b, lane] of [[[374.7, -21.3], [325.9, -151], 4.3], [[387.2, -27.1], [343.7, -142.5], 4.3], [[86.8, -774.1], [98, -741.7], 2.45]] as [Vec2, Vec2, number][]) {
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]), u = (b[0] - a[0]) / len, v = (b[1] - a[1]) / len;
    let line = 0, count = 0;
    for (let d = 8; d < len - 8; d += 1) {
      const at = (w: number): Vec2 => [a[0] + u * d - v * w, a[1] + v * d + u * w];
      for (let w = -8; w <= 8; w += 0.25) assert(!track(...at(w)), `University has a strip of bike path at ${at(w).map(q => q.toFixed(0)).join(",")}`);
      count++;
      if ([lane, -lane].some(w => white(...at(w)) || lotWhite(...at(w)))) line++;
    }
    assert(line > 0.9 * count, `The bike lane line on University is missing by ${a.join(",")}`);
  }
  // The path by Westmount stays clear of the road.
  const westmount: Vec2[] = [[-675.6, -137], [-713, -143.9], [-764.3, -154.9], [-809.5, -163.5], [-842.3, -167.8], [-875.4, -168.9], [-905.2, -166.4], [-927.2, -162.5], [-971.2, -149.5]];
  for (let i = 1; i < westmount.length; i++) for (let t = 0.1; t < 0.95; t += 0.1) {
    const [a, b] = [westmount[i - 1], westmount[i]], len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const e = a[0] + (b[0] - a[0]) * t + (b[1] - a[1]) / len * 8.4, n = a[1] + (b[1] - a[1]) * t - (b[0] - a[0]) / len * 8.4;
    assert(track(e, n), `The path by Westmount is covered at ${e.toFixed(0)},${n.toFixed(0)}`);
    const side = (d: number) => terrain.walkwaySurface.heightAt(e + (b[1] - a[1]) / len * d, n - (b[0] - a[0]) / len * d);
    const lean = Math.abs(side(1.4) - side(-1)) / 2.4;
    assert(lean < 0.06, `The path by Westmount leans ${(lean * 100).toFixed(0)}% at ${e.toFixed(0)},${n.toFixed(0)}`);
  }
  // One path runs beside Ring Road, without a second walk on or beside it.
  for (let t = 0; t <= 1; t += 0.005) {
    const [e, n] = [-318 + t * 118, 104.5 - t * 40.7];
    assert(track(e, n), `The path by Ring Road is broken at ${e.toFixed(0)},${n.toFixed(0)}`);
    for (let w = 2; w < 8; w += 0.5) assert(!concrete(e - 0.326 * w, n - 0.945 * w), `A second walk lies by the Ring Road path at ${e.toFixed(0)},${n.toFixed(0)}`);
  }
  for (let x = 605.6; x < 623; x += 0.3) for (let z = 184.6; z < 186; z += 0.04)
    assert(!track(...site(x, z)), `A sliver of bike path lies along the kerb at ${x.toFixed(1)},${z.toFixed(2)}`);
  assert(track(...site(590, 165.6)) && track(...site(590, 184)), "The bike paths west of Phillip are missing");
  for (let x = 618.5; x < 660; x += 0.3) for (let z = 164; z < 168.6; z += 0.04)
    assert(!track(...site(x, z)), `A strip of bike path lies beside University at ${x.toFixed(1)},${z.toFixed(2)}`);
  assert(painted > 100, `Only ${painted} crosswalks have bars`);
  console.log(`Campus: ${cars} cars in ${bays} bays of ${lotFills.size} lots, ${painted} single crosswalks, ${crossings} bike crossings without bars.`);
}
