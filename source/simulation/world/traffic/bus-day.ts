import { BOT_KINDS } from '../../road/bot.js';
import { pointOn, type RoadNetwork } from '../../road/network.js';
import {
  buildRoute,
  indexAt,
  projectOnRoute,
  routePoint,
  type Leg,
  type Route,
  type RouteSpot,
} from '../../road/route.js';
import { findLegs } from '../../road/search.js';
import type { CompiledWorld } from '../compile.js';
import { backLegs, type PlacedBusStand } from '../stands.js';
import type { VehicleRoute } from '../types.js';
import type { RunStop } from './runs.js';

/**
 * A bus's day on the big map (spec 2026-11-14 §3 "Route end", §6 B2; plan B4): the runs it drives between its stands,
 * each a real drive from a bay to a bay. A bus waits at a stand facing the way it leaves, so a run ends on the stand's
 * road the way the stand faces: where the way in comes the other way it turns round first, by a turning circle at the
 * road's end (two roads out of a node and back to it, as at the quarry and the estate), or else by the shortest other
 * way round to the stand's road (from Puthenkavala junction by the market loop). Never on the spot. A loop (R3) goes
 * round from its one stand back to it. Pure: the server's traffic service drives what this gives.
 */

/** A turning circle is at most this long (m), or it is no circle but a drive round the villages. */
const TURN_MOST = 400;

/** The runs of a bus route: out from the home stand to the far one and back, or (a loop) round from its one stand. */
export interface BusRuns {
  home: PlacedBusStand;
  far?: PlacedBusStand;
  out: readonly Leg[];
  back?: readonly Leg[];
}

/** Which way along its road a stand's buses face (keep left: a stand on the road's left faces its way). */
export const standDir = (stand: PlacedBusStand): 1 | -1 =>
  stand.config.side === 'left' ? 1 : -1;

const roadIndex = (network: RoadNetwork, id: string): number =>
  network.roads.findIndex((r) => r.id === id);

const legsLength = (network: RoadNetwork, legs: readonly Leg[]): number =>
  legs.reduce(
    (sum, leg) =>
      sum + (network.roads[roadIndex(network, leg.road)]?.length ?? 0),
    0,
  );

/** The node a leg ends at, and starts from. */
const endOf = (network: RoadNetwork, leg: Leg): number => {
  const r = network.roads[roadIndex(network, leg.road)];
  return (leg.dir === 1 ? r?.to : r?.from) ?? -1;
};
const startOf = (network: RoadNetwork, leg: Leg): number =>
  endOf(network, { road: leg.road, dir: leg.dir === 1 ? -1 : 1 });

/** The shortest turning circle at `node`: out along another road than `road` and back to `node`, not along `road`. */
function circleAt(
  network: RoadNetwork,
  node: number,
  road: number,
): Leg[] | undefined {
  let best: Leg[] | undefined;
  let bestLength = TURN_MOST;
  for (const k of network.nodes[node]?.roads ?? []) {
    const other = network.roads[k];
    if (k === road || !other) continue;
    const first: Leg = { road: other.id, dir: other.from === node ? 1 : -1 };
    const rest = findLegs(network, endOf(network, first), node, {
      avoid: (r) => r === road || r === k,
    });
    if (!rest) continue;
    const legs = [first, ...rest];
    const length = legsLength(network, legs);
    if (length < bestLength) {
      best = legs;
      bestLength = length;
    }
  }
  return best;
}

/**
 * `legs` made to end along their last road going `dir`: as they are if they do; else round the turning circle at the
 * last road's end and back along it; else, with no circle there, the last road left out and the shortest other way from
 * where it starts to where it ends taken, then the road the right way.
 */
export function endFacing(
  network: RoadNetwork,
  legs: readonly Leg[],
  dir: 1 | -1,
): Leg[] {
  const last = legs[legs.length - 1];
  if (!last) throw new Error('a run needs a leg');
  if (last.dir === dir) return [...legs];
  const r = roadIndex(network, last.road);
  const circle = circleAt(network, endOf(network, last), r);
  if (circle) return [...legs, ...circle, { road: last.road, dir }];
  const round = findLegs(
    network,
    startOf(network, last),
    endOf(network, last),
    { avoid: (k) => k === r },
  );
  if (!round) throw new Error(`no way to turn round onto ${last.road}`);
  return [...legs.slice(0, -1), ...round, { road: last.road, dir }];
}

/** A bus route's runs between its stands (`checkWorld` proves the stands on the route). */
export function busRuns(world: CompiledWorld, route: VehicleRoute): BusRuns {
  const { network } = world;
  const stand = (id: string | undefined) => {
    const found = world.busStands.find((s) => s.id === id);
    if (!found) throw new Error(`${route.id}: no bus stand ${id ?? ''}`);
    return found;
  };
  const home = stand(route.stands?.[0]);
  if (route.loop) {
    // Round from the stand's road back to it.
    const k = route.legs.findIndex(
      (l) => l.road === home.config.road && l.dir === standDir(home),
    );
    if (k < 0) throw new Error(`${route.id}: its stand is not on its loop`);
    const round = [...route.legs.slice(k), ...route.legs.slice(0, k)];
    const first = round[0];
    return { home, out: first ? [...round, first] : round };
  }
  const far = stand(route.stands?.[1]);
  return {
    home,
    far,
    out: endFacing(network, route.legs, standDir(far)),
    back: endFacing(network, backLegs(route.legs), standDir(home)),
  };
}

/** A run's road kit route for a bus. */
export const busRoute = (network: RoadNetwork, legs: readonly Leg[]): Route =>
  buildRoute(network, legs, false, {
    clearOfJunctions: true,
    turn: BOT_KINDS.bus.turn,
  });

/** A bay on a run's route: m along, its line (m right of the route's), and where a bus stands in it. */
export interface Bay {
  along: number;
  lateral: number;
  x: number;
  z: number;
  /** Radians from +x toward −z (the vehicles' convention). */
  heading: number;
}

const spot: RouteSpot = { along: 0, lateral: 0, gap: 0 };

/**
 * Bay `k` of `stand` on `route`: on its first pass along the stand's road (`at: 'start'`, where a run sets out) or its
 * last (`'end'`, where it comes in). The route's own frame, so a bus stood there and one setting out are one pose.
 */
export function bayOn(
  network: RoadNetwork,
  route: Route,
  stand: PlacedBusStand,
  k: number,
  at: 'start' | 'end',
): Bay {
  const r = roadIndex(network, stand.config.road);
  const road = network.roads[r];
  const s = stand.bays[k];
  if (!road || s === undefined) throw new Error(`no bay ${k} at ${stand.id}`);
  const n = route.along.length;
  let best = -1;
  for (let step = 0; step < n; step += 1) {
    const i = at === 'start' ? step : n - 1 - step;
    if (route.road[i] !== r) {
      if (best >= 0) break;
      continue;
    }
    if (
      best < 0 ||
      Math.abs((route.s[i] ?? 0) - s) < Math.abs((route.s[best] ?? 0) - s)
    )
      best = i;
  }
  if (best < 0) throw new Error(`${stand.id} is not on the run`);
  const p = pointOn(road, s, stand.across);
  projectOnRoute(route, p.x, p.z, route.along[best] ?? 0, 5, spot);
  const on = routePoint(route, spot.along, spot.lateral);
  return {
    along: spot.along,
    lateral: spot.lateral,
    x: on.x,
    z: on.z,
    heading: Math.atan2(-on.dz, on.dx),
  };
}

/** The bus stops on a run (the kit's bus-stop features on the left of its way), named from their name boards. */
export function runStops(world: CompiledWorld, route: Route): RunStop[] {
  const { network, roadside } = world;
  return route.stops.map((at) => {
    const i = indexAt(route, at);
    const road = network.roads[route.road[i] ?? -1];
    const s = route.s[i] ?? 0;
    let name = 'Stop';
    let nearest = Number.POSITIVE_INFINITY;
    for (const board of roadside.stopBoards)
      if (board.road === road?.id && Math.abs(board.s - s) < nearest) {
        nearest = Math.abs(board.s - s);
        name = board.english;
      }
    return { at, name };
  });
}

/** Driving a run to `to` (m along) at the pace its road asks all the way (real s): no stops, no traffic. */
export function runSeconds(route: Route, to = route.length): number {
  let seconds = 0;
  for (let i = 1; i < route.along.length && (route.along[i] ?? 0) <= to; i += 1)
    seconds +=
      ((route.along[i] ?? 0) - (route.along[i - 1] ?? 0)) /
      Math.max(1, route.cap[i] ?? 1);
  return seconds;
}
