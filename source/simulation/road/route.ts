import { BREAKER, BRIDGE, CULVERT, JUNCTION, POTHOLE_PACE } from './kinds.js';
import { newSample, sampleGround } from './ground.js';
import { RoadError, SAMPLE, roadNamed, type RoadNetwork } from './network.js';

/**
 * A way through a network a bot drives: its legs (roads, each one way or the other), joined at their nodes into one
 * line sampled as the roads are, with what the road asks at each sample (the pace, a junction, a one-lane bridge) and
 * the bus stops on the left along it.
 */

export interface Leg {
  road: string;
  /** +1 from the road's `from` node to its `to`, −1 back. */
  dir: 1 | -1;
}

/** A junction on the way: where the patch begins and ends (m along), the node, the ways in and out, on a major road. */
export interface JunctionPass {
  node: number;
  entry: number;
  exit: number;
  inHeading: number;
  outHeading: number;
  major: boolean;
}

/** A one-lane bridge on the way: its key (road and start), where its deck begins and ends (m along), which way over. */
export interface BridgePass {
  key: string;
  entry: number;
  exit: number;
  /** The direction along its road: +1 from its `from` end. */
  dir: 1 | -1;
}

/**
 * A stretch of a narrow road (its carriageway and shoulders under `NARROW`) between two passing places. Two that cannot
 * meet on it (`canMeet`: a bus and a lorry on a village road, two cars on a laterite one) take it one at a time, as at
 * a one-lane bridge, the one waiting pulled over in the passing place before it. Stretches are the road's own (about
 * `NARROW_STRETCH` m, passing places `PASSING_PLACE` m long at its ends and between them), so both ways agree on them.
 */
export interface NarrowPass {
  road: number;
  /** Which stretch of its road. */
  stretch: number;
  entry: number;
  exit: number;
  /** The way along its road: +1 from its `from` end. */
  dir: 1 | -1;
}

/** Two narrow passes in each other's way: one stretch, opposite ways. */
export const narrowsMeet = (a: NarrowPass, b: NarrowPass): boolean =>
  a.road === b.road && a.stretch === b.stretch && a.dir !== b.dir;

export const NARROW_STRETCH = 200;
export const PASSING_PLACE = 30;

/** The stretch of a narrow road `s` m along it lies on, or −1 in a passing place. */
export function stretchAt(length: number, s: number): number {
  const count = Math.max(1, Math.round(length / NARROW_STRETCH));
  const each = length / count;
  const half = Math.min(PASSING_PLACE, each / 3) / 2;
  const k = Math.min(count - 1, Math.max(0, Math.floor(s / each)));
  const local = s - k * each;
  return local < half || local > each - half ? -1 : k;
}

/** A road whose carriageway and shoulders together are under this (m) may be too narrow for two to meet on. */
export const NARROW = 5.5;

export interface Route {
  loop: boolean;
  length: number;
  x: Float64Array;
  z: Float64Array;
  /** The way of travel at each sample (unit). */
  dx: Float64Array;
  dz: Float64Array;
  along: Float64Array;
  /** The road under each sample (index) and its `s` there. */
  road: Int32Array;
  s: Float64Array;
  /** The pace the road asks (m/s) at each sample: the kind's, its features', its bends'. */
  cap: Float64Array;
  /** The junction node a sample lies in (−1 none). */
  junction: Int32Array;
  junctions: readonly JunctionPass[];
  bridges: readonly BridgePass[];
  narrows: readonly NarrowPass[];
  /** Bus stops on the left of the way (m along). */
  stops: readonly number[];
}

/** A bend's sideways pull is kept under this (m/s²). */
const BEND_PULL = 2;
/** Samples lie this far apart (m): the roads' spacing. */
const SPACING = SAMPLE;
const kmh = (v: number) => v / 3.6;

const wrapAngle = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const headingOf = (dx: number, dz: number) => Math.atan2(-dz, dx);

export interface RouteOptions {
  /**
   * An open way starts and ends at the edge of the junctions at its ends, not in their middles (a vehicle's trip: it
   * sets out and parks on the road, not across the patch).
   */
  clearOfJunctions?: boolean;
  /**
   * The tightest the vehicle driving it turns (m, radius; `BotSpec.turn`): its turns through junctions are rounded for
   * it (`roundCorners`), up to `ROUND_WIDEST`. None: the roads' own corners at their nodes (a line along the roads).
   */
  turn?: number;
}

export function buildRoute(
  network: RoadNetwork,
  legs: readonly Leg[],
  loop: boolean,
  options: RouteOptions = {},
): Route {
  if (legs.length === 0) throw new RoadError('a route needs a leg');
  const xs: number[] = [];
  const zs: number[] = [];
  const dxs: number[] = [];
  const dzs: number[] = [];
  const roads: number[] = [];
  const ss: number[] = [];
  let lastNode = -1;
  legs.forEach((leg, k) => {
    const r = roadNamed(network, leg.road);
    const road = network.roads[r];
    if (!road) throw new RoadError(`no road ${leg.road}`);
    const start = leg.dir === 1 ? road.from : road.to;
    const end = leg.dir === 1 ? road.to : road.from;
    if (k > 0 && start !== lastNode)
      throw new RoadError(
        `route: ${leg.road} does not start where the leg before it ends`,
      );
    lastNode = end;
    const n = road.x.length;
    for (let j = k === 0 ? 0 : 1; j < n; j += 1) {
      const i = leg.dir === 1 ? j : n - 1 - j;
      xs.push(road.x[i] ?? 0);
      zs.push(road.z[i] ?? 0);
      dxs.push((road.dx[i] ?? 1) * leg.dir);
      dzs.push((road.dz[i] ?? 0) * leg.dir);
      roads.push(r);
      ss.push(road.s[i] ?? 0);
    }
  });
  if (loop) {
    const first = legs[0];
    const firstRoad = first
      ? network.roads[roadNamed(network, first.road)]
      : undefined;
    const startNode = first?.dir === 1 ? firstRoad?.from : firstRoad?.to;
    if (startNode !== lastNode)
      throw new RoadError('route: a loop must end where it starts');
    // The last sample is the first's node again.
    for (const list of [xs, zs, dxs, dzs, roads, ss]) list.pop();
  }
  const inJunction = (i: number) => {
    for (let k = 0; k < network.nodes.length; k += 1) {
      const node = network.nodes[k];
      if (
        node?.junction &&
        Math.hypot((xs[i] ?? 0) - node.x, (zs[i] ?? 0) - node.z) <= node.radius
      )
        return k;
    }
    return -1;
  };
  // A loop starts at its first sample outside any junction, so no junction is split across its seam. A trip's open way
  // starts and ends at the edge of the junctions at its ends (2026-11-14: trips ended at a junction's middle, so
  // vehicles parked across the patch and the traffic behind them stood for good).
  let shift = 0;
  let last = xs.length - 1;
  if (loop) while (shift < last && inJunction(shift) >= 0) shift += 1;
  else if (options.clearOfJunctions) {
    let first = 0;
    while (first < last && inJunction(first) >= 0) first += 1;
    let end = last;
    while (end > first && inJunction(end) >= 0) end -= 1;
    if (end - first >= 1) {
      shift = first;
      last = end;
    }
  }
  const count = loop ? xs.length : last - shift + 1;
  const at = (i: number) => (i + shift) % xs.length;

  const route: Route = {
    loop,
    length: 0,
    x: new Float64Array(count),
    z: new Float64Array(count),
    dx: new Float64Array(count),
    dz: new Float64Array(count),
    along: new Float64Array(count),
    road: new Int32Array(count),
    s: new Float64Array(count),
    cap: new Float64Array(count),
    junction: new Int32Array(count),
    junctions: [],
    bridges: [],
    narrows: [],
    stops: [],
  };
  let run = 0;
  for (let i = 0; i < count; i += 1) {
    const k = at(i);
    route.x[i] = xs[k] ?? 0;
    route.z[i] = zs[k] ?? 0;
    route.dx[i] = dxs[k] ?? 1;
    route.dz[i] = dzs[k] ?? 0;
    route.road[i] = roads[k] ?? 0;
    route.s[i] = ss[k] ?? 0;
    if (i > 0)
      run += Math.hypot(
        (route.x[i] ?? 0) - (route.x[i - 1] ?? 0),
        (route.z[i] ?? 0) - (route.z[i - 1] ?? 0),
      );
    route.along[i] = run;
    route.junction[i] = inJunction(k);
  }
  if (options.turn !== undefined && options.turn <= ROUND_WIDEST)
    roundCorners(network, route, options.turn);
  route.length = loop
    ? run +
      Math.hypot(
        (route.x[0] ?? 0) - (route.x[count - 1] ?? 0),
        (route.z[0] ?? 0) - (route.z[count - 1] ?? 0),
      )
    : run;

  // The pace at each sample.
  const junctions: JunctionPass[] = [];
  const bridges: BridgePass[] = [];
  const stops: number[] = [];
  for (let i = 0; i < count; i += 1) {
    const road = network.roads[route.road[i] ?? 0];
    if (!road) continue;
    let cap = kmh(road.section.pace);
    const s = route.s[i] ?? 0;
    // Which way along its road the route runs here: compare with the road's own direction at this sample.
    const own = sampleIndex(road.s, s);
    const forward =
      (route.dx[i] ?? 0) * (road.dx[own] ?? 0) +
        (route.dz[i] ?? 0) * (road.dz[own] ?? 0) >=
      0
        ? 1
        : -1;
    for (const f of road.features) {
      if (f.kind === 'breaker' && Math.abs(s - f.s) <= BREAKER.length / 2 + 1)
        cap = Math.min(cap, kmh(BREAKER.pace));
      else if (f.kind === 'culvert' && Math.abs(s - f.s) <= CULVERT.length / 2)
        cap = Math.min(cap, kmh(CULVERT.pace));
      else if (f.kind === 'bridge' && s >= f.from - 2 && s <= f.to + 2)
        cap = Math.min(cap, kmh(BRIDGE.pace));
      // A pothole on my side of the road (left of the way of travel).
      else if (
        f.kind === 'pothole' &&
        Math.abs(s - f.s) <= f.radius + 3 &&
        f.across * forward < 0
      )
        cap = Math.min(cap, kmh(POTHOLE_PACE));
    }
    if ((route.junction[i] ?? -1) >= 0) cap = Math.min(cap, kmh(JUNCTION.pace));
    // Bends: the turn over two samples either side.
    const a = Math.max(0, i - 2);
    const b = Math.min(count - 1, i + 2);
    const turn = Math.abs(
      wrapAngle(
        headingOf(route.dx[b] ?? 1, route.dz[b] ?? 0) -
          headingOf(route.dx[a] ?? 1, route.dz[a] ?? 0),
      ),
    );
    const span = (route.along[b] ?? 0) - (route.along[a] ?? 0);
    if (turn > 1e-4 && span > 0)
      cap = Math.min(cap, Math.sqrt((BEND_PULL * span) / turn));
    route.cap[i] = cap;
  }
  // Junctions on the way, each a run of samples in one patch.
  for (let i = 0; i < count; i += 1) {
    const node = route.junction[i] ?? -1;
    if (node < 0 || (i > 0 && route.junction[i - 1] === node)) continue;
    let j = i;
    while (j + 1 < count && route.junction[j + 1] === node) j += 1;
    const before = Math.max(0, i - 10);
    const after = Math.min(count - 1, j + 10);
    const inRoad = route.road[before] ?? 0;
    junctions.push({
      node,
      entry: route.along[i] ?? 0,
      exit: route.along[j] ?? 0,
      inHeading: headingOf(route.dx[before] ?? 1, route.dz[before] ?? 0),
      outHeading: headingOf(route.dx[after] ?? 1, route.dz[after] ?? 0),
      major: network.nodes[node]?.major.includes(inRoad) ?? false,
    });
  }
  // Bridges and stops, by walking each road's stretch on the way.
  for (let i = 0; i < count; i += 1) {
    const r = route.road[i] ?? 0;
    const road = network.roads[r];
    if (!road) continue;
    const s = route.s[i] ?? 0;
    const sPrev = i > 0 && route.road[i - 1] === r ? (route.s[i - 1] ?? s) : s;
    const forward: 1 | -1 = s >= sPrev ? 1 : -1;
    for (const f of road.features) {
      if (f.kind === 'bridge') {
        const startS = forward === 1 ? f.from : f.to;
        const crossed =
          forward === 1
            ? sPrev < startS && s >= startS
            : sPrev > startS && s <= startS;
        if (!crossed) continue;
        const along = route.along[i] ?? 0;
        bridges.push({
          key: `${road.id}@${f.from.toFixed(1)}`,
          entry: along,
          exit: along + (f.to - f.from),
          dir: forward,
        });
      } else if (f.kind === 'bus-stop') {
        const left = (f.side === 'left') === (forward === 1);
        const crossed =
          forward === 1 ? sPrev < f.s && s >= f.s : sPrev > f.s && s <= f.s;
        if (left && crossed) stops.push(route.along[i] ?? 0);
      }
    }
  }
  // Narrow stretches: each run of samples on one stretch of a narrow road.
  const narrows: NarrowPass[] = [];
  let open: NarrowPass | undefined;
  for (let i = 0; i < count; i += 1) {
    const r = route.road[i] ?? 0;
    const road = network.roads[r];
    const narrow =
      road && road.section.width + 2 * road.section.shoulder.width < NARROW;
    const stretch =
      road && narrow ? stretchAt(road.length, route.s[i] ?? 0) : -1;
    if (open && (open.road !== r || open.stretch !== stretch)) {
      narrows.push(open);
      open = undefined;
    }
    if (stretch < 0) continue;
    const along = route.along[i] ?? 0;
    if (!open) {
      // The way along its road: from this sample to the next on it (or the one before, at a run's last sample).
      const next = route.road[i + 1] === r ? i + 1 : i - 1;
      const ds =
        ((route.s[next] ?? 0) - (route.s[i] ?? 0)) * (next > i ? 1 : -1);
      open = {
        road: r,
        stretch,
        entry: along,
        exit: along,
        dir: ds >= 0 ? 1 : -1,
      };
    }
    open.exit = along;
  }
  if (open) narrows.push(open);
  route.junctions = junctions;
  route.bridges = bridges;
  route.narrows = narrows;
  route.stops = stops;
  return route;
}

/** A turn through a junction sharper than this (rad) is rounded; none past `ROUND_MOST` (a hairpin's way back). */
const ROUND_LEAST = 0.05;
const ROUND_MOST = (5 * Math.PI) / 6;
/**
 * A turn sharper than this (rad: into the acute corner between two roads, where they overlap by the node) is rounded
 * wider than the patch's corner if the roads allow: the radii tried (m), the widest first.
 */
const ROUND_SHARP = (5 * Math.PI) / 9;
const ROUND_RADII = [8, 7, 6, 5] as const;
/**
 * Only a vehicle turning this wide (m: a car, the jeep) has a sharp turn rounded wider than the patch's corner: an
 * auto or a two-wheeler takes the corner itself, and on a widened arc at its tightest an auto's simulation stalled on
 * the hill bazaar's slope at full lock and rolled on unlit (2026-11-14).
 */
const ROUND_LEAST_TURN = 5;
/**
 * A vehicle that turns wider than this (m: a bus, a lorry) keeps the roads' corners: no arc it could drive fits by the
 * node, and swung out into the corner between the roads it stood across them (2026-11-14, hill bazaar).
 */
const ROUND_WIDEST = 6;
/**
 * The rounded line keeps this much road to its right and to its left (m: inside the kerbs): room for a keep-left line
 * and half a car more on its left if it can, else for those that move out on a tight turn (bot.ts `turnableLine`).
 */
const ROUND_ROOMS = [
  { right: 1, left: 2.3 },
  { right: 1, left: 1 },
] as const;

/**
 * Each turn through a junction taken round an arc instead of the roads' corner at its node (2026-11-14: the centrelines
 * met at a point, so a vehicle on its keep-left line swung wide past the patch over the kerbs at the next road's edge,
 * or cut over the inner ones). The arc meets both ways in tangent where they enter the patch; a sharp turn's
 * (`ROUND_SHARP`), whose patch corner is tighter than the vehicle turns, as wide as it needs and the roads there allow
 * (the widest of `ROUND_RADII` within its turn whose line and `ROUND_ROOMS` either side of it lie inside the kerbs).
 * Each sample keeps its `along` (the roads' own spacing, which the projections count on) and moves to the same share
 * of the way round.
 */
function roundCorners(network: RoadNetwork, route: Route, turn: number): void {
  const count = route.x.length;
  for (let i = 0; i < count; i += 1) {
    const n = route.junction[i] ?? -1;
    if (n < 0 || (i > 0 && route.junction[i - 1] === n)) continue;
    let j = i;
    while (j + 1 < count && route.junction[j + 1] === n) j += 1;
    const node = network.nodes[n];
    if (node && j - i >= 2)
      roundAt(network, route, i, j, n, node.x, node.z, turn);
    i = j;
  }
}

/** A way's direction (unit) from sample `k` to (nx, nz), and how far. */
const toward = (route: Route, k: number, nx: number, nz: number) => {
  const dx = nx - (route.x[k] ?? 0);
  const dz = nz - (route.z[k] ?? 0);
  const length = Math.hypot(dx, dz);
  return { x: dx / length, z: dz / length, length };
};

const roundSample = newSample();

/** The turn through node `n` (its patch the samples `first`–`last`) rounded. */
function roundAt(
  network: RoadNetwork,
  route: Route,
  first: number,
  last: number,
  n: number,
  nx: number,
  nz: number,
  least: number,
): void {
  let corner = first;
  for (let k = first; k <= last; k += 1)
    if (
      Math.hypot((route.x[k] ?? 0) - nx, (route.z[k] ?? 0) - nz) <
      Math.hypot((route.x[corner] ?? 0) - nx, (route.z[corner] ?? 0) - nz)
    )
      corner = k;
  const into = toward(route, first, nx, nz);
  const out = toward(route, last, nx, nz);
  if (!(into.length > 1e-6 && out.length > 1e-6)) return;
  const turn = Math.acos(
    Math.max(-1, Math.min(1, -(into.x * out.x + into.z * out.z))),
  );
  if (turn < ROUND_LEAST || turn > ROUND_MOST) return;
  const patch = Math.min(into.length, out.length) / Math.tan(turn / 2);
  if (turn > ROUND_SHARP && patch < least && least >= ROUND_LEAST_TURN)
    for (const radius of ROUND_RADII)
      for (const room of ROUND_ROOMS) {
        if (radius > least || radius <= patch) continue;
        const reach = Math.round((radius * Math.tan(turn / 2)) / SPACING);
        const a = corner - reach;
        const b = corner + reach;
        if (a > first || b < last) continue;
        if (a < 0 || b >= route.x.length) continue;
        let clear = true;
        for (let k = a; k <= b && clear; k += 1) {
          const there = route.junction[k] ?? -1;
          if (there >= 0 && there !== n) clear = false;
        }
        if (clear && arcThrough(network, route, a, b, nx, nz, room)) {
          arcThrough(network, route, a, b, nx, nz);
          return;
        }
      }
  arcThrough(network, route, first, last, nx, nz);
}

/**
 * The arc from sample `first` to `last` round the corner at (nx, nz), tangent to both ways: with `check`, whether it
 * and that much room either side of it lie inside the kerbs (nothing moved); else its samples moved onto it.
 */
function arcThrough(
  network: RoadNetwork,
  route: Route,
  first: number,
  last: number,
  nx: number,
  nz: number,
  check?: { left: number; right: number },
): boolean {
  const into = toward(route, first, nx, nz);
  const away = toward(route, last, nx, nz);
  if (!(into.length > 1e-6 && away.length > 1e-6)) return false;
  const ux = into.x;
  const uz = into.z;
  const vx = -away.x;
  const vz = -away.z;
  const cross = ux * vz - uz * vx;
  const turn = Math.atan2(Math.abs(cross), ux * vx + uz * vz);
  const side = Math.sign(cross);
  if (side === 0) return false;
  const tangent = Math.min(into.length, away.length);
  const radius = tangent / Math.tan(turn / 2);
  // The arc from A (on the way in) to B (on the way out), about C.
  const ax = nx - ux * tangent;
  const az = nz - uz * tangent;
  const cx = ax - uz * side * radius;
  const cz = az + ux * side * radius;
  const ex = route.x[first] ?? 0;
  const ez = route.z[first] ?? 0;
  const before = into.length - tangent;
  const arc = radius * turn;
  const total = before + arc + (away.length - tangent);
  const a0 = route.along[first] ?? 0;
  const span = (route.along[last] ?? a0) - a0;
  if (span <= 0) return false;
  for (let k = first + 1; k < last; k += 1) {
    const d = (((route.along[k] ?? a0) - a0) / span) * total;
    let x: number;
    let z: number;
    let dx: number;
    let dz: number;
    if (d <= before) {
      x = ex + ux * d;
      z = ez + uz * d;
      dx = ux;
      dz = uz;
    } else if (d <= before + arc) {
      const angle = (side * (d - before)) / radius;
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);
      dx = ux * cos - uz * sin;
      dz = ux * sin + uz * cos;
      x = cx + dz * side * radius;
      z = cz - dx * side * radius;
    } else {
      const past = d - before - arc;
      x = nx + vx * (tangent + past);
      z = nz + vz * (tangent + past);
      dx = vx;
      dz = vz;
    }
    if (check) {
      for (const lateral of [-check.left, 0, check.right])
        if (
          sampleGround(network, x - dz * lateral, z + dx * lateral, roundSample)
            .zone < 2
        )
          return false;
      continue;
    }
    route.x[k] = x;
    route.z[k] = z;
    route.dx[k] = dx;
    route.dz[k] = dz;
  }
  return true;
}

/** The sample at or before `s` in a road's `s` array. */
function sampleIndex(s: Float64Array, at: number): number {
  let lo = 0;
  let hi = s.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if ((s[mid] ?? 0) <= at) lo = mid;
    else hi = mid;
  }
  return lo;
}

/** `along` brought onto the route: wrapped on a loop, clamped on an open way. */
export const onRoute = (route: Route, along: number): number =>
  route.loop
    ? ((along % route.length) + route.length) % route.length
    : Math.min(route.length, Math.max(0, along));

/** How far ahead (m) `to` is from `from` along the route: on a loop the way round ahead. */
export const aheadOn = (route: Route, from: number, to: number): number => {
  const d = to - from;
  return route.loop ? ((d % route.length) + route.length) % route.length : d;
};

/** The sample index at or before `along`. */
export const indexAt = (route: Route, along: number): number =>
  sampleIndex(route.along, onRoute(route, along));

/** The point `lateral` m right of the route's line at `along`, and its way there. */
export function routePoint(
  route: Route,
  along: number,
  lateral = 0,
): { x: number; z: number; dx: number; dz: number } {
  const a = onRoute(route, along);
  const n = route.along.length;
  const i = sampleIndex(route.along, a);
  const j = i + 1 < n ? i + 1 : route.loop ? 0 : i;
  const a0 = route.along[i] ?? 0;
  const a1 = j === 0 && route.loop ? route.length : (route.along[j] ?? a0);
  const t = a1 > a0 ? (a - a0) / (a1 - a0) : 0;
  const x = (route.x[i] ?? 0) + ((route.x[j] ?? 0) - (route.x[i] ?? 0)) * t;
  const z = (route.z[i] ?? 0) + ((route.z[j] ?? 0) - (route.z[i] ?? 0)) * t;
  const ddx =
    (route.dx[i] ?? 1) + ((route.dx[j] ?? 1) - (route.dx[i] ?? 1)) * t;
  const ddz =
    (route.dz[i] ?? 0) + ((route.dz[j] ?? 0) - (route.dz[i] ?? 0)) * t;
  const len = Math.hypot(ddx, ddz) || 1;
  const dx = ddx / len;
  const dz = ddz / len;
  return { x: x - dz * lateral, z: z + dx * lateral, dx, dz };
}

/** Where (x, z) lies by the route: m along, to the right (+) of its line, how far from it; searching about `hint`. */
export interface RouteSpot {
  along: number;
  lateral: number;
  gap: number;
}

export function projectOnRoute(
  route: Route,
  x: number,
  z: number,
  hint: number,
  window: number,
  out: RouteSpot,
  /** Search the whole route when the window finds nothing within 8 m (finding a lost bot, not minding others). */
  fallback = false,
): RouteSpot {
  let gap = nearestIn(route, x, z, hint - window, hint + window, out);
  if (fallback && gap > 8) gap = nearestIn(route, x, z, 0, route.length, out);
  out.gap = gap;
  return out;
}

/** A sample's index, wrapped on a loop (−1 off an open route's ends). */
const wrapIndex = (route: Route, k: number): number => {
  const n = route.along.length;
  if (route.loop) return ((k % n) + n) % n;
  return k >= 0 && k < n ? k : -1;
};

/** The nearest point of the route between `from` and `to` m along: samples 2 m apart first, then the segments near the best. */
function nearestIn(
  route: Route,
  x: number,
  z: number,
  from: number,
  to: number,
  out: RouteSpot,
): number {
  const STRIDE = 4;
  const k0 = Math.floor(from / SPACING);
  const k1 = Math.ceil(to / SPACING);
  let bestK = k0;
  let best = Number.POSITIVE_INFINITY;
  for (let k = k0; k <= k1; k += STRIDE) {
    const i = wrapIndex(route, k);
    if (i < 0) continue;
    const dx = x - (route.x[i] ?? 0);
    const dz = z - (route.z[i] ?? 0);
    const d2 = dx * dx + dz * dz;
    if (d2 < best) {
      best = d2;
      bestK = k;
    }
  }
  let gap = Number.POSITIVE_INFINITY;
  const n = route.along.length;
  for (let k = bestK - STRIDE; k <= bestK + STRIDE; k += 1) {
    const i = wrapIndex(route, k);
    if (i < 0) continue;
    const j = i + 1 < n ? i + 1 : route.loop ? 0 : i;
    const ax = route.x[i] ?? 0;
    const az = route.z[i] ?? 0;
    const sx = (route.x[j] ?? 0) - ax;
    const sz = (route.z[j] ?? 0) - az;
    const len = Math.sqrt(sx * sx + sz * sz);
    const ux = len > 0 ? sx / len : (route.dx[i] ?? 1);
    const uz = len > 0 ? sz / len : (route.dz[i] ?? 0);
    const t = Math.min(len, Math.max(0, (x - ax) * ux + (z - az) * uz));
    const px = x - ax - ux * t;
    const pz = z - az - uz * t;
    const d = Math.sqrt(px * px + pz * pz);
    if (d < gap) {
      gap = d;
      // A rounded turn's samples lie closer than their `along`s say: the share of the way along the segment.
      const a0 = route.along[i] ?? 0;
      const a1 = j === 0 && route.loop ? route.length : (route.along[j] ?? a0);
      out.along = onRoute(route, a0 + (len > 0 ? (t / len) * (a1 - a0) : 0));
      out.lateral = (x - ax) * -uz + (z - az) * ux;
    }
  }
  return gap;
}

/**
 * How far ahead (m) the span `entry`–`exit` begins from `along`: 0 inside it; on an open way none once it is behind
 * (2026-11-14: the open ways' passed junctions and bridges read as ahead by a negative distance, and those not yet
 * reached as inside, so vehicles gave way to ones long past and saw others on bridges they had not reached).
 */
function aheadOfSpan(
  route: Route,
  along: number,
  entry: number,
  exit: number,
): number | undefined {
  if (route.loop)
    return aheadOn(route, entry, along) <= aheadOn(route, entry, exit)
      ? 0
      : aheadOn(route, along, entry);
  if (along > exit) return undefined;
  return along >= entry ? 0 : entry - along;
}

/** The next junction on the way at or past `along` (within `reach` m), and how far ahead its patch begins. */
export function nextJunction(
  route: Route,
  along: number,
  reach: number,
): { pass: JunctionPass; ahead: number } | undefined {
  let best: { pass: JunctionPass; ahead: number } | undefined;
  for (const pass of route.junctions) {
    const ahead = aheadOfSpan(route, along, pass.entry, pass.exit);
    if (ahead !== undefined && ahead <= reach && (!best || ahead < best.ahead))
      best = { pass, ahead };
  }
  return best;
}

/** The next one-lane bridge at or past `along` (within `reach` m), and how far ahead its deck begins (0 on it). */
export function nextBridge(
  route: Route,
  along: number,
  reach: number,
): { pass: BridgePass; ahead: number } | undefined {
  let best: { pass: BridgePass; ahead: number } | undefined;
  for (const pass of route.bridges) {
    const ahead = aheadOfSpan(route, along, pass.entry, pass.exit);
    if (ahead !== undefined && ahead <= reach && (!best || ahead < best.ahead))
      best = { pass, ahead };
  }
  return best;
}

/** The next narrow stretch at or past `along` (within `reach` m), and how far ahead it begins (0 on it). */
export function nextNarrow(
  route: Route,
  along: number,
  reach: number,
): { pass: NarrowPass; ahead: number } | undefined {
  let best: { pass: NarrowPass; ahead: number } | undefined;
  for (const pass of route.narrows) {
    const ahead = aheadOfSpan(route, along, pass.entry, pass.exit);
    if (ahead !== undefined && ahead <= reach && (!best || ahead < best.ahead))
      best = { pass, ahead };
  }
  return best;
}
