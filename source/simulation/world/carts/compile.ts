import { pointOn, RoadError, type RoadNetwork } from '../../road/network.js';
import { buildRoute, type Route } from '../../road/route.js';
import { alongOf } from '../power/compile.js';
import {
  BULLOCK_CART,
  type CartJobKind,
  type CartRunConfig,
  type CartsConfig,
} from './config.js';

/** A cart stand's slot: where a cart rests unyoked, its middle and the way its pole points (along the traffic). */
export interface CartSlot {
  stand: string;
  place: string;
  slot: number;
  x: number;
  z: number;
  /** Unit plan direction it points. */
  dx: number;
  dz: number;
}

export interface CartStop {
  id: string;
  /** Metres along the run's route. */
  along: number;
  job: CartJobKind;
  dwell: number;
}

/** A run built on the roads kit: its route from the stand round and back, its stops in order along it. */
export interface CartRun {
  id: string;
  place: string;
  config: CartRunConfig;
  route: Route;
  stops: readonly CartStop[];
  /** The stand slot each cart (one per departure) rests at. */
  slots: readonly CartSlot[];
}

export interface CartFault {
  place: string;
  item: string;
  message: string;
}

export interface CompiledCarts {
  slots: readonly CartSlot[];
  runs: readonly CartRun[];
  faults: readonly CartFault[];
}

/** A cart rests this far off the carriageway's edge (m), slots this far apart nose to tail. */
const STAND_OUT = 0.5;
const SLOT_GAP = BULLOCK_CART.length + 1;

type Tagged<T> = T & { place: string };

export function compileCarts(
  configs: readonly Tagged<{ carts: CartsConfig }>[],
  network: RoadNetwork,
): CompiledCarts {
  const faults: CartFault[] = [];
  const slots: CartSlot[] = [];
  for (const { place, carts } of configs)
    for (const stand of carts.stands ?? []) {
      const road = network.roads.find((r) => r.id === stand.road);
      if (!road) {
        faults.push({
          place,
          item: stand.id,
          message: `no road ${stand.road}`,
        });
        continue;
      }
      const sign = stand.side === 'right' ? 1 : -1;
      const out = road.section.width / 2 + STAND_OUT + BULLOCK_CART.width / 2;
      const s0 = alongOf(road, stand.at);
      for (let k = 0; k < stand.slots; k += 1) {
        // Keep left: on the left a cart points the road's way, on the right against it; each next slot behind.
        const way = sign < 0 ? 1 : -1;
        const p = pointOn(road, s0 - way * k * SLOT_GAP, sign * out);
        slots.push({
          stand: stand.id,
          place,
          slot: k,
          x: p.x,
          z: p.z,
          dx: p.dx * way,
          dz: p.dz * way,
        });
      }
    }

  const runs: CartRun[] = [];
  for (const { place, carts } of configs)
    for (const run of carts.runs ?? []) {
      let route: Route;
      try {
        route = buildRoute(network, run.legs, false);
      } catch (error) {
        if (!(error instanceof RoadError)) throw error;
        faults.push({ place, item: run.id, message: error.message });
        continue;
      }
      // Each stop at the first sample on its road at or past the one before, nearest its place.
      const stops: CartStop[] = [];
      let from = 0;
      for (const stop of run.stops) {
        const r = network.roads.findIndex((road) => road.id === stop.road);
        const road = network.roads[r];
        if (!road) {
          faults.push({
            place,
            item: `${run.id}/${stop.id}`,
            message: `no road ${stop.road}`,
          });
          continue;
        }
        const s = alongOf(road, stop.at);
        let best = -1;
        let gap = Number.POSITIVE_INFINITY;
        for (let i = 0; i < route.road.length; i += 1) {
          const along = route.along[i] ?? 0;
          if (route.road[i] !== r || along < from) continue;
          const d = Math.abs((route.s[i] ?? 0) - s);
          if (d < gap) {
            gap = d;
            best = along;
          }
          // The first pass along that road is the one meant.
          if (d > gap + 5) break;
        }
        if (best < 0 || gap > 1) {
          faults.push({
            place,
            item: `${run.id}/${stop.id}`,
            message: `its run does not pass ${stop.road} there`,
          });
          continue;
        }
        stops.push({
          id: stop.id,
          along: best,
          job: stop.job,
          dwell: stop.dwell,
        });
        from = best;
      }
      const standSlots = slots.filter((s) => s.stand === run.stand);
      if (standSlots.length < run.departures.length)
        faults.push({
          place,
          item: run.id,
          message: `${run.departures.length} carts, ${standSlots.length} slots at ${run.stand}`,
        });
      runs.push({
        id: run.id,
        place,
        config: run,
        route,
        stops,
        slots: standSlots.slice(0, run.departures.length),
      });
    }
  return { slots, runs, faults };
}
