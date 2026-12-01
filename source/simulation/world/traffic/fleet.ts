import type { BotKind } from '../../road/bot.js';
import type { RoadNetwork } from '../../road/network.js';
import type { Leg } from '../../road/route.js';
import { findLegs, nearestNode } from '../../road/search.js';
import { mulberry32 } from '../bots/needs.js';
import type { CompiledWorld, Placed } from '../compile.js';
import type { Parking, SpotKind, VehicleKind, VehicleRoute } from '../types.js';
import type { TrafficModel } from './wire.js';

/**
 * The big map's vehicles (spec section 4: Ambassadors 3 of them 2 taxis, autos 5, Bullets 3, Chetaks 4, bicycles 9,
 * the jeep; the buses and lorries of `world.routes`), each car, auto, bike and cycle homed at a parking spot, and the
 * next trip of each by the hour. Pure and seeded: the server's traffic service drives what this picks.
 */

export interface FleetVehicle {
  /** Stable: its parking spot's id, or its route's id and number (`R1-0`). */
  id: string;
  kind: BotKind;
  model: TrafficModel;
  place: string;
  /** Its parking spot's id; none for a bus or lorry. */
  parking?: string;
  /** The node it sets out from and comes home to (index). */
  home: number;
  /** The nodes it may drive to (indices): home, errands, other vehicles' parking; its own trail for the jeep. */
  targets: readonly number[];
  /** A bus's or lorry's run, and how far round it (a share) this one starts. */
  route?: VehicleRoute;
  phase: number;
  /** For its own random stream. */
  seed: number;
}

export interface Fleet {
  network: RoadNetwork;
  vehicles: readonly FleetVehicle[];
  /** Roads (indices) only the jeep may use. */
  trail: ReadonlySet<number>;
}

/** Stand still a while (s), parked where it is; or drive these legs to `to` (a loop: round its route). */
export type Trip =
  | { kind: 'stay'; seconds: number }
  | { kind: 'drive'; to: number; legs: readonly Leg[]; loop: boolean };

/** What the fleet takes from the parking: by model, the parked kind, how many, and which spots qualify. */
const PICKS: readonly {
  model: TrafficModel;
  kind: BotKind;
  vehicle: VehicleKind;
  count: number;
  /** A taxi waits at a stand; a private Ambassador does not. */
  stand?: boolean;
}[] = [
  { model: 'taxi', kind: 'car', vehicle: 'ambassador', count: 2, stand: true },
  {
    model: 'ambassador',
    kind: 'car',
    vehicle: 'ambassador',
    count: 1,
    stand: false,
  },
  { model: 'auto', kind: 'auto', vehicle: 'autorickshaw', count: 5 },
  { model: 'bullet', kind: 'motorbike', vehicle: 'motorcycle', count: 3 },
  { model: 'chetak', kind: 'motorbike', vehicle: 'scooter', count: 4 },
  { model: 'bicycle', kind: 'bicycle', vehicle: 'bicycle', count: 9 },
  { model: 'jeep', kind: 'jeep', vehicle: 'jeep', count: 1 },
];

/** Where people drive to: the spots of these kinds, at their nearest node. */
const ERRANDS: ReadonlySet<SpotKind> = new Set([
  'tea',
  'shop',
  'work',
  'worship',
  'toddy',
  'cinema',
]);
/** An errand's spot must lie this close to its node (m). */
const ERRAND_REACH = 150;
/** A cyclist keeps within this far of home (m, as the crow flies). */
const CYCLE_RANGE = 1500;

/** `count` spots taken round the places in turn (the villages come first in the config), each place's in order. */
function spread<T extends { place: string }>(
  spots: readonly T[],
  places: readonly string[],
  count: number,
): T[] {
  const lists = places.map((place) => spots.filter((s) => s.place === place));
  const out: T[] = [];
  for (let round = 0; out.length < count; round += 1) {
    if (lists.every((list) => list.length <= round)) break;
    for (const list of lists) {
      const spot = list[round];
      if (spot && out.length < count) out.push(spot);
    }
  }
  return out;
}

/**
 * The parking spots the fleet's vehicles live at, by pick (the same for the same world: no seed). While a fleet vehicle
 * is home the traffic draws it there, so the world's parked vehicles leave these spots to it (the client's props
 * cell): drawn by both, the black taxi and a white parked Ambassador fought in one place (2026-11-14).
 */
export function fleetParking(
  world: CompiledWorld,
): { pick: (typeof PICKS)[number]; spot: Placed<Parking> }[] {
  const trail = world.roads.some((r) => r.jeepOnly);
  const places = world.config.places.map((p) => p.id);
  const parked: { pick: (typeof PICKS)[number]; spot: Placed<Parking> }[] = [];
  for (const pick of PICKS) {
    if (pick.kind === 'jeep' && !trail) continue;
    const spots = world.parking.filter(
      (p) =>
        p.vehicle === pick.vehicle &&
        (pick.stand === undefined || 'stand' in p.at === pick.stand),
    );
    for (const spot of spread(spots, places, pick.count))
      parked.push({ pick, spot });
  }
  return parked;
}

const fleetIds = new WeakMap<CompiledWorld, ReadonlySet<string>>();
/** The ids of the parking spots the fleet lives at (`fleetParking`). */
export function fleetParkingIds(world: CompiledWorld): ReadonlySet<string> {
  let ids = fleetIds.get(world);
  if (!ids) {
    ids = new Set(fleetParking(world).map(({ spot }) => spot.id));
    fleetIds.set(world, ids);
  }
  return ids;
}

export function createFleet(world: CompiledWorld, seed: number): Fleet {
  const { network } = world;
  const trail = new Set(
    world.roads
      .filter((r) => r.jeepOnly)
      .map((r) => network.roads.findIndex((b) => b.id === r.id)),
  );
  const onTrail = (k: number) =>
    network.nodes[k]?.roads.some((r) => trail.has(r)) ?? false;
  const offTrail = (k: number) =>
    network.nodes[k]?.roads.some((r) => !trail.has(r)) ?? false;
  const random = mulberry32(seed);

  const parked = fleetParking(world);
  const homeOf = (x: number, z: number) => nearestNode(network, x, z, offTrail);
  const errands = world.spots
    .filter((s) => ERRANDS.has(s.kind))
    .map((s) => {
      const k = homeOf(s.x, s.z);
      const node = network.nodes[k];
      return node && Math.hypot(node.x - s.x, node.z - s.z) <= ERRAND_REACH
        ? k
        : -1;
    });
  const homes = parked.map(({ spot }) => homeOf(spot.x, spot.z));
  const common = [...new Set([...errands, ...homes])]
    .filter((k) => k >= 0)
    .sort((a, b) => a - b);
  const trailEnds = network.nodes.flatMap((_, k) =>
    onTrail(k) && !offTrail(k) ? [k] : [],
  );

  const vehicles: FleetVehicle[] = parked.map(({ pick, spot }, i) => {
    const home = homes[i] ?? -1;
    const homeNode = network.nodes[home];
    const avoid =
      pick.kind === 'jeep' ? undefined : (r: number) => trail.has(r);
    const candidates = pick.kind === 'jeep' ? [home, ...trailEnds] : common;
    const targets = candidates.filter((k) => {
      const node = network.nodes[k];
      if (!node || !homeNode) return false;
      if (
        pick.kind === 'bicycle' &&
        Math.hypot(node.x - homeNode.x, node.z - homeNode.z) > CYCLE_RANGE
      )
        return false;
      return findLegs(network, home, k, avoid ? { avoid } : {}) !== undefined;
    });
    return {
      id: spot.id,
      kind: pick.kind,
      model: pick.model,
      place: spot.place,
      parking: spot.id,
      home,
      targets,
      phase: 0,
      seed: Math.floor(random() * 2 ** 32),
    };
  });
  for (const route of world.routes)
    for (let k = 0; k < route.count; k += 1) {
      const first = route.legs[0];
      const road = network.roads.find((r) => r.id === first?.road);
      vehicles.push({
        id: `${route.id}-${k}`,
        kind: route.vehicle,
        model: route.vehicle,
        place: 'links',
        home: (first?.dir === 1 ? road?.from : road?.to) ?? -1,
        targets: [],
        route,
        phase: k / route.count,
        seed: Math.floor(random() * 2 ** 32),
      });
    }
  return { network, vehicles, trail };
}

/** The share of parked vehicles that set out at this hour: busy 08–10 and 16–19, quiet by day, nearly none at night. */
export function setOutChance(hour: number): number {
  const h = ((hour % 24) + 24) % 24;
  if ((h >= 8 && h < 10) || (h >= 16 && h < 19)) return 0.8;
  if (h >= 6 && h < 21) return 0.35;
  return 0.04;
}

const MINUTE = 60;
/** An errand (once arrived away from home) lasts this many game minutes at least, and up to this many more. */
const ERRAND = { least: 5, more: 25 } as const;

/** A stay parked at `hour` (game s): 5–15 minutes by day, 22–67 at night. */
const stayAt = (hour: number, random: () => number): number =>
  (setOutChance(hour) < 0.1 ? 45 : 10) * MINUTE * (0.5 + random());

/**
 * How long one that has just parked stays before it asks `nextTrip` (game s): at home a stay as `nextTrip` gives, on an
 * errand 5–30 minutes (2026-11-14: one parked and drove off again the next step).
 */
export function arrivalStay(
  home: boolean,
  hour: number,
  random: () => number,
): number {
  return home
    ? stayAt(hour, random)
    : (ERRAND.least + ERRAND.more * random()) * MINUTE;
}

/**
 * The next trip of `vehicle`, parked at node `at`, at `hour`. A lorry goes round its route (a bus keeps its timetable
 * instead: the traffic service, plan B4, never asks this for one). The rest stand a while unless they set out (`setOutChance`); one out heads home half the time by day and always at night, otherwise
 * to one of its targets, nearer ones likelier.
 */
export function nextTrip(
  fleet: Fleet,
  vehicle: FleetVehicle,
  at: number,
  hour: number,
  random: () => number,
): Trip {
  if (vehicle.route)
    return {
      kind: 'drive',
      to: vehicle.home,
      legs: vehicle.route.legs,
      loop: true,
    };
  const chance = setOutChance(hour);
  const stay = (): Trip => ({ kind: 'stay', seconds: stayAt(hour, random) });
  if (random() >= chance) return stay();
  const night = chance < 0.1;
  const away = at !== vehicle.home;
  let to = vehicle.home;
  if (!away || (!night && random() < 0.5)) {
    const from = fleet.network.nodes[at];
    const options = vehicle.targets.filter((k) => k !== at);
    if (!from || options.length === 0) return stay();
    const weights = options.map((k) => {
      const node = fleet.network.nodes[k];
      return node
        ? 1 / (1 + Math.hypot(node.x - from.x, node.z - from.z) / 500)
        : 0;
    });
    let pick = random() * weights.reduce((a, b) => a + b, 0);
    to = options[options.length - 1] ?? vehicle.home;
    for (let i = 0; i < options.length; i += 1) {
      pick -= weights[i] ?? 0;
      if (pick < 0) {
        to = options[i] ?? to;
        break;
      }
    }
  }
  const avoid =
    vehicle.kind === 'jeep' ? undefined : (r: number) => fleet.trail.has(r);
  const legs = findLegs(fleet.network, at, to, avoid ? { avoid } : {});
  if (!legs || legs.length === 0) return stay();
  return { kind: 'drive', to, legs, loop: false };
}
