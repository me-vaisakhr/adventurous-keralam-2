import { BOT_KINDS, type BotKind } from '../../road/bot.js';
import type { RoadNetwork } from '../../road/network.js';
import {
  buildRoute,
  indexAt,
  projectOnRoute,
  routePoint,
  type Leg,
  type Route,
  type RouteSpot,
} from '../../road/route.js';
import { cycleOffset, edgeOffset, keepLeftOffset } from '../../road/rules.js';
import { carPath } from './reeds-shepp.js';

/**
 * Where a trip meets the kerb (2026-11-14: the user saw vehicles vanish from the road and appear in it). A vehicle sets
 * out from where it is parked and comes to a stop where it parks; none is put down anywhere.
 *
 * - Its route takes in the road it is parked by: a parking place between nodes lies on a road into the trip's first
 *   node, so that road's leg toward the node goes first (unless the trip already runs along it past the place), and
 *   likewise a home spot by a road out of the trip's last node is reached along that road.
 * - Parked by the road and facing its way, it pulls straight out from there into its lane (the kit eases it across).
 *   Off the road (a porch, a yard, a stand slot) or facing back, it makes a slow yard move (`yardPath`) to its lane.
 * - It stops on its route by its parking place: on its line when parked by the road facing its way, else in its lane,
 *   and makes the yard move from where it stopped into the spot.
 */

export interface Pose {
  x: number;
  z: number;
  /** Radians from +x toward −z (the vehicles' convention). */
  heading: number;
}

/** A slow move off the road: samples along the way (m), their places, the vehicle's heading at each. */
export interface YardPath {
  along: Float64Array;
  x: Float64Array;
  z: Float64Array;
  heading: Float64Array;
  length: number;
  /** Where it stops (m along): each change of gear, then its end. */
  stops: readonly number[];
}

/** A yard move under way: how far along (m), how fast (m/s, forward or backing). */
export interface YardMove {
  path: YardPath;
  at: number;
  speed: number;
}

/** A yard move's pace (m/s), its pull and braking (m/s²), its samples' spacing at most (m). */
export const YARD_PACE = 1.5;
const YARD_ACCEL = 1;
const YARD_SAMPLE = 0.25;

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const headingOf = (dx: number, dz: number) => Math.atan2(-dz, dx);

/**
 * The yard move from `from` to `to` for a vehicle whose tightest turn is `turn` m (radius): the shortest car path
 * (reeds-shepp.ts), arcs of that turn and straights, each driven forward or backed, a three-point turn where a single
 * arc cannot fit. The heading is continuous and turns at most 1/`turn` per metre (2026-11-15: a Hermite curve's
 * heading flipped 180° pulling in and spun two-wheelers 40–80° in 0.25 s).
 */
export function yardPath(from: Pose, to: Pose, turn: number): YardPath {
  const r = Math.max(turn, 0.1);
  const fx = Math.cos(from.heading);
  const fz = -Math.sin(from.heading);
  // Left of the heading: (−sin h, −cos h).
  const lx = -Math.sin(from.heading);
  const lz = -Math.cos(from.heading);
  const dx = to.x - from.x;
  const dz = to.z - from.z;
  const pieces = carPath(
    (dx * fx + dz * fz) / r,
    (dx * lx + dz * lz) / r,
    wrap(to.heading - from.heading),
  );
  const along = [0];
  const xs = [from.x];
  const zs = [from.z];
  const headings = [wrap(from.heading)];
  const stops: number[] = [];
  let x = 0;
  let y = 0;
  let phi = 0;
  let total = 0;
  let gear = 0;
  for (const { type, length } of pieces) {
    const sign = Math.sign(length);
    if (gear !== 0 && sign !== gear) stops.push(total);
    gear = sign;
    const metres = Math.abs(length) * r;
    const n = Math.max(1, Math.ceil(metres / YARD_SAMPLE));
    const k = type === 'L' ? 1 : type === 'R' ? -1 : 0;
    const x0 = x;
    const y0 = y;
    const phi0 = phi;
    for (let i = 1; i <= n; i += 1) {
      const s = (length * i) / n;
      if (k === 0) {
        x = x0 + s * Math.cos(phi0);
        y = y0 + s * Math.sin(phi0);
        phi = phi0;
      } else {
        phi = phi0 + k * s;
        x = x0 + (Math.sin(phi) - Math.sin(phi0)) / k;
        y = y0 - (Math.cos(phi) - Math.cos(phi0)) / k;
      }
      along.push(total + (metres * i) / n);
      xs.push(from.x + r * (x * fx + y * lx));
      zs.push(from.z + r * (x * fz + y * lz));
      headings.push(wrap(from.heading + phi));
    }
    total += metres;
  }
  // The goal exactly (the path lands on it within a hair).
  const last = xs.length - 1;
  xs[last] = to.x;
  zs[last] = to.z;
  headings[last] = wrap(to.heading);
  stops.push(total);
  return {
    along: Float64Array.from(along),
    x: Float64Array.from(xs),
    z: Float64Array.from(zs),
    heading: Float64Array.from(headings),
    length: total,
    stops,
  };
}

/** The pose `at` m along a yard path. */
export function yardPose(path: YardPath, at: number): Pose {
  const n = path.along.length - 1;
  let lo = 0;
  let hi = n;
  // The last sample at or before `at`.
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if ((path.along[mid] ?? 0) <= at) lo = mid;
    else hi = mid;
  }
  const i = Math.min(lo, Math.max(0, n - 1));
  const a0 = path.along[i] ?? 0;
  const a1 = path.along[i + 1] ?? a0;
  const t = a1 > a0 ? Math.min(1, Math.max(0, (at - a0) / (a1 - a0))) : 1;
  const h0 = path.heading[i] ?? 0;
  const h1 = path.heading[i + 1] ?? h0;
  return {
    x: (path.x[i] ?? 0) + ((path.x[i + 1] ?? 0) - (path.x[i] ?? 0)) * t,
    z: (path.z[i] ?? 0) + ((path.z[i + 1] ?? 0) - (path.z[i] ?? 0)) * t,
    heading: wrap(h0 + wrap(h1 - h0) * t),
  };
}

/** Whether the yard move is backing at `at` m along (the sample's step after it goes against the heading). */
export function yardBacking(path: YardPath, at: number): boolean {
  const p = yardPose(path, at);
  const q = yardPose(path, Math.min(path.length, at + 0.05));
  const dx = q.x - p.x;
  const dz = q.z - p.z;
  return dx * Math.cos(p.heading) - dz * Math.sin(p.heading) < -1e-9;
}

/**
 * A yard move stepped `seconds`: pulling away, at `YARD_PACE`, braking to a stop at each change of gear and at its end.
 * True once there.
 */
export function stepYard(move: YardMove, seconds: number): boolean {
  const { path } = move;
  const stop =
    path.stops.find((s) => s > move.at + 1e-6) ?? path.length;
  const left = stop - move.at;
  move.speed = Math.min(
    YARD_PACE,
    move.speed + YARD_ACCEL * seconds,
    Math.sqrt(2 * YARD_ACCEL * Math.max(0, left)),
  );
  move.at += Math.min(left, Math.max(move.speed, 0.05) * seconds);
  if (move.at >= stop - 1e-6 && stop < path.length) move.speed = 0;
  if (move.at < path.length - 1e-6) return false;
  move.speed = 0;
  return true;
}

/** Where a kind keeps on a road with this section (m right of its middle; − left). */
export function laneOffset(
  network: RoadNetwork,
  route: Route,
  along: number,
  kind: BotKind,
): number {
  const section =
    network.roads[route.road[indexAt(route, along)] ?? -1]?.section;
  if (!section) return 0;
  const { width } = BOT_KINDS[kind];
  if (kind === 'bicycle') return cycleOffset(section);
  if (kind === 'bullock-cart') return edgeOffset(section, width);
  return keepLeftOffset(section, width, false);
}

/** The room past the carriageway's edge a bot pulling over to let one by may take (m: the kit's pull-over and more). */
const PULL_OVER_ROOM = 2;
/** A vehicle pulled over stands this far clear of that (m). */
const VERGE_GAP = 0.3;

/** How far left of the route's line (m, positive) a kind parks on the verge: past the shoulder and the pull-over room. */
export function vergeOffset(
  network: RoadNetwork,
  route: Route,
  along: number,
  kind: BotKind,
): number {
  const section =
    network.roads[route.road[indexAt(route, along)] ?? -1]?.section;
  return (
    (section?.width ?? 0) / 2 +
    Math.max(section?.shoulder.width ?? 0, PULL_OVER_ROOM) +
    BOT_KINDS[kind].width / 2 +
    VERGE_GAP
  );
}

/** Where a trip leaves or joins the road: m along its route, its line there, and the yard move from the place to it. */
export interface Kerbside {
  along: number;
  lateral: number;
  yard?: YardPath;
}

export interface TripRoute {
  route: Route;
  /** Where it sets out: the yard move (if any) from its parking place to here, then the kit from here. */
  start: Kerbside;
  /** Where it stops for its parking place (none given: the kit's own end of the route). */
  end?: Kerbside;
}

/** By the road on its left, facing its way within this (cosine), no farther out than its verge place and this (m). */
const ALIGNED = 0.7;
const BY_THE_ROAD = 0.5;

/** The road at `node` nearest (x, z) (index; −1 none), roads `avoid` says no to left out. */
function nearestRoadAt(
  network: RoadNetwork,
  node: number,
  x: number,
  z: number,
  avoid?: (road: number) => boolean,
): number {
  let best = -1;
  let bestD = Number.POSITIVE_INFINITY;
  for (const r of network.nodes[node]?.roads ?? []) {
    if (avoid?.(r)) continue;
    const road = network.roads[r];
    if (!road || road.from === road.to) continue;
    for (let i = 0; i < road.x.length; i += 1) {
      const d = Math.hypot((road.x[i] ?? 0) - x, (road.z[i] ?? 0) - z);
      if (d < bestD) {
        bestD = d;
        best = r;
      }
    }
  }
  return best;
}

const spot: RouteSpot = { along: 0, lateral: 0, gap: 0 };

/** A pose by `route` near `hint` (within `window` m): where it meets the route, as `tripRoute` says. */
function kerbside(
  network: RoadNetwork,
  route: Route,
  kind: BotKind,
  pose: Pose,
  hint: number,
  window: number,
  way: 'out' | 'in',
): Kerbside {
  projectOnRoute(route, pose.x, pose.z, hint, window, spot);
  const spec = BOT_KINDS[kind];
  const along =
    way === 'in'
      ? Math.max(0, Math.min(spot.along, route.length - spec.length / 2 - 0.5))
      : spot.along;
  const p = routePoint(route, along);
  const facing = Math.cos(pose.heading - headingOf(p.dx, p.dz));
  // On its own (left) side: one on the far verge crosses to its lane in a yard move (2026-11-14: a Chetak set out along
  // the far verge, went round a taxi parked there further onto it, and stood behind a Bullet parked on it for hours).
  const byTheRoad =
    facing > ALIGNED &&
    spot.lateral <= BY_THE_ROAD &&
    -spot.lateral <= vergeOffset(network, route, along, kind) + BY_THE_ROAD;
  if (byTheRoad) return { along, lateral: spot.lateral };
  const lateral = laneOffset(network, route, along, kind);
  // Where it leaves or joins its lane: back from the place (in) or on from it (out) by what its turn needs to get
  // across, not level with it (2026-11-15: a car level with its place shuffles or pivots in).
  const lead = leadIn(Math.abs(spot.lateral - lateral), facing, spec.turn);
  if (way === 'in') return { along: Math.max(0, along - lead), lateral };
  const on = Math.min(route.length, along + lead);
  const lane = routePoint(route, on, lateral);
  return {
    along: on,
    lateral,
    yard: yardPath(
      pose,
      { x: lane.x, z: lane.z, heading: headingOf(lane.dx, lane.dz) },
      spec.turn,
    ),
  };
}

/**
 * How far along the road (m) a vehicle with tightest turn `turn` needs to cross `across` m between its lane and a place
 * facing the road's way (`facing`, the cosine): an S of two arcs of that turn; else a quarter turn.
 */
export function leadIn(across: number, facing: number, turn: number): number {
  if (facing <= ALIGNED) return turn;
  const angle = Math.acos(Math.max(-1, 1 - across / (2 * turn)));
  return 2 * turn * Math.sin(Math.min(angle, Math.PI / 2));
}

/**
 * The route of a trip over `legs` from where the vehicle is parked (`from`) to where it is to park (`to`, a home spot;
 * none: the verge, chosen by the caller along the route). The legs are taken in on either end by the road the place is
 * by (see the file's note); `avoid`: roads it may not use.
 */
export function tripRoute(
  network: RoadNetwork,
  kind: BotKind,
  legs: readonly Leg[],
  from: Pose,
  to?: Pose,
  avoid?: (road: number) => boolean,
): TripRoute {
  const way = [...legs];
  const first = legs[0];
  const last = legs[legs.length - 1];
  const roadOf = (leg: Leg | undefined) =>
    network.roads.findIndex((r) => r.id === leg?.road);
  const startNode = (() => {
    const r = network.roads[roadOf(first)];
    return first?.dir === 1 ? r?.from : r?.to;
  })();
  const endNode = (() => {
    const r = network.roads[roadOf(last)];
    return last?.dir === 1 ? r?.to : r?.from;
  })();
  if (startNode !== undefined) {
    const r = nearestRoadAt(network, startNode, from.x, from.z, avoid);
    const road = network.roads[r];
    if (road && r !== roadOf(first))
      way.unshift({ road: road.id, dir: road.to === startNode ? 1 : -1 });
  }
  if (to && endNode !== undefined) {
    const r = nearestRoadAt(network, endNode, to.x, to.z, avoid);
    const road = network.roads[r];
    if (road && r !== roadOf(last))
      way.push({ road: road.id, dir: road.from === endNode ? 1 : -1 });
  }
  const route = buildRoute(network, way, false, {
    clearOfJunctions: true,
    turn: BOT_KINDS[kind].turn,
  });
  const reach = (leg: Leg | undefined) =>
    (network.roads[roadOf(leg)]?.length ?? route.length) + 30;
  const start = kerbside(network, route, kind, from, 0, reach(way[0]), 'out');
  if (!to) return { route, start };
  const end = kerbside(
    network,
    route,
    kind,
    to,
    route.length,
    reach(way[way.length - 1]),
    'in',
  );
  return { route, start, end };
}
