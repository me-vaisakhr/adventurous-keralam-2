import { pointOn, type RoadNetwork } from '../road/network.js';
import type { Leg } from '../road/route.js';
import { STOP_GAP } from '../road/rules.js';
import { alongOf } from './power/compile.js';
import type { BusStand } from './types.js';
import { VEHICLE_FOOTPRINT } from './vehicles.js';

/**
 * Bus stands (spec docs/superpowers/specs/2026-11-14-vehicles-with-purpose-design.md §3 "Route end", §6 B2): where
 * buses wait between runs, nose to tail beside the road, off the carriageway as an auto stand's autos are
 * (parking.ts `atStand`). Keep left: a bay on the road's left faces the road's own way, on its right against it; the
 * bays queue back from the first. A bus waits facing the way it leaves.
 */

/**
 * Each bay holds one bus and a gap behind it (m): the kit's stopping gap, so a bus coming in behind another stops in its
 * bay, not short of it (2026-11-15: with 2 m the fifth bus at Puthenkavala stood 3.5 m short), and a metre more for one
 * pulling out of a rear bay to swing clear of the one ahead.
 */
export const BUS_GAP = STOP_GAP + 1;
export const BUS_BAY = VEHICLE_FOOTPRINT.bus.length + BUS_GAP;
/** A waiting bus stands this far off the carriageway's edge (m), as a stand's autos do. */
const KERB_OUT = 0.2;

/** A bus stand where compile placed it. */
export interface PlacedBusStand {
  id: string;
  place: string;
  config: BusStand;
  /** The first bay's middle, and the way buses there face (radians about +y; 0 faces +z). */
  x: number;
  z: number;
  heading: number;
  /** Each bay's middle, metres along its road, the first first. */
  bays: readonly number[];
  /** The stretch of road its bays take (m along it, `from` < `to`), unclamped: checkWorld proves it on the road. */
  from: number;
  to: number;
  /** How far off the road's middle its bays' middles stand (m, + right of the road's way). */
  across: number;
}

/** The back run: the out run's legs reversed, each the other way. */
export const backLegs = (legs: readonly Leg[]): Leg[] =>
  [...legs].reverse().map((l) => ({ road: l.road, dir: l.dir === 1 ? -1 : 1 }));

/** Which side of a road the bus keeps to going `dir` along it (keep left). */
export const leftOf = (dir: 1 | -1): 'left' | 'right' =>
  dir === 1 ? 'left' : 'right';

/** A stand placed beside its road, or why not. */
export function placeBusStand(
  stand: BusStand & { place: string },
  network: RoadNetwork,
): PlacedBusStand | string {
  const road = network.roads.find((r) => r.id === stand.road);
  if (!road) return `no road ${stand.road}`;
  const way = stand.side === 'left' ? 1 : -1;
  const across =
    -way *
    (road.section.width / 2 + KERB_OUT + VEHICLE_FOOTPRINT.bus.width / 2);
  const s = alongOf(road, stand.s);
  const bays = Array.from(
    { length: stand.bays },
    (_, k) => s - way * k * BUS_BAY,
  );
  const front = s + (way * BUS_BAY) / 2;
  const back = s - way * (stand.bays - 0.5) * BUS_BAY;
  const p = pointOn(road, s, across);
  const { place, ...config } = stand;
  return {
    id: stand.id,
    place,
    config,
    x: p.x,
    z: p.z,
    heading: Math.atan2(way * p.dx, way * p.dz),
    bays,
    from: Math.min(front, back),
    to: Math.max(front, back),
    across,
  };
}
