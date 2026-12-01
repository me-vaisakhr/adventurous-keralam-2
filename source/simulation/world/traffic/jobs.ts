import { villagerBody, type VillagerLook } from '../bots/body.js';
import { mulberry32 } from '../bots/needs.js';
import type { Villager } from '../bots/population.js';
import type { CompiledWorld } from '../compile.js';
import type { Fleet, FleetVehicle } from './fleet.js';

/**
 * Who drives what, and when (spec 2026-11-14 §3 "Drivers", "Day plan", §6 B1): crews picked from the villagers at room
 * start, seeded, and each bus route's day of departures. Pure: the server's traffic service follows what this gives.
 */

export type Role =
  | 'bus-driver'
  | 'conductor'
  | 'auto-driver'
  | 'taxi-driver'
  | 'lorry-driver'
  | 'loader'
  | 'owner';

export interface Job {
  villager: number;
  /** `FleetVehicle.id`. */
  vehicle: string;
  role: Role;
  /** Game hours; an owner has none (errands only). */
  shift?: { from: number; to: number };
}

export interface Timetable {
  /** Game hours each run leaves the home stand. */
  departures: readonly number[];
  /** Game s waited at the far stand before the run back. */
  turnaround: number;
}

/** Spec §3 Day plan: buses 06–21, autos 07–20, taxis 08–19, lorries 07–18. */
export const SHIFTS: Readonly<
  Record<Exclude<Role, 'owner'>, { from: number; to: number }>
> = {
  'bus-driver': { from: 6, to: 21 },
  conductor: { from: 6, to: 21 },
  'auto-driver': { from: 7, to: 20 },
  'taxi-driver': { from: 8, to: 19 },
  'lorry-driver': { from: 7, to: 18 },
  loader: { from: 7, to: 18 },
};

/** Who may hold a crew role: 1980s bus and lorry crews are men; autos and taxis men or women of working age. */
const MEN: ReadonlySet<VillagerLook> = new Set(['man']);
const WORKING: ReadonlySet<VillagerLook> = new Set(['man', 'woman']);
const CREWS: Readonly<
  Record<
    string,
    readonly {
      role: Exclude<Role, 'owner'>;
      looks: ReadonlySet<VillagerLook>;
    }[]
  >
> = {
  bus: [
    { role: 'bus-driver', looks: MEN },
    { role: 'conductor', looks: MEN },
  ],
  lorry: [
    { role: 'lorry-driver', looks: MEN },
    { role: 'loader', looks: MEN },
  ],
  auto: [{ role: 'auto-driver', looks: WORKING }],
  taxi: [{ role: 'taxi-driver', looks: WORKING }],
};

interface Candidate {
  villager: Villager;
  look: VillagerLook;
  x: number;
  z: number;
  /** Seeded tie-break among equals. */
  key: number;
}

/**
 * The jobs of every fleet vehicle, the same for the same seed. Owners first (each tied to a house): a free adult of the
 * house its parking spot belongs to, else of the nearest home in its place (else anywhere). Then crews, buses and
 * lorries first as men are fewest: a seeded pick from the place nearest the vehicle's home; when that place has no one
 * suitable left (a bus parked in the links, a place with too few men) the next nearest place gives the crew. Throws when
 * the villagers cannot crew the fleet at all.
 */
export function assignJobs(
  world: CompiledWorld,
  fleet: Fleet,
  villagers: readonly Villager[],
  seed: number,
): Job[] {
  const random = mulberry32(seed);
  const spots = new Map(world.spots.map((s) => [s.id, s]));
  const parking = new Map(world.parking.map((p) => [p.id, p]));
  const bounds = new Map(world.config.places.map((p) => [p.id, p.bounds]));
  const free: Candidate[] = villagers.flatMap((villager) => {
    const home = spots.get(villager.home);
    if (villager.age !== 'adult' || !home) return [];
    return [
      {
        villager,
        look: villagerBody(villager.id).look,
        x: home.x,
        z: home.z,
        key: random(),
      },
    ];
  });
  const jobs: Job[] = [];
  /** Takes the best of the free candidates allowed, by `rank` then the seeded key. */
  const take = (
    vehicle: FleetVehicle,
    allowed: (c: Candidate) => boolean,
    rank: (c: Candidate) => number,
  ): Villager => {
    let best = -1;
    for (let i = 0; i < free.length; i++) {
      const c = free[i];
      const b = free[best];
      if (!c || !allowed(c)) continue;
      if (!b || rank(c) < rank(b) || (rank(c) === rank(b) && c.key < b.key))
        best = i;
    }
    const [picked] = best < 0 ? [] : free.splice(best, 1);
    if (!picked) throw new Error(`not enough villagers to crew ${vehicle.id}`);
    return picked.villager;
  };

  const point = (v: FleetVehicle) => {
    const spot = v.parking === undefined ? undefined : parking.get(v.parking);
    return spot ?? fleet.network.nodes[v.home] ?? { x: 0, z: 0 };
  };

  for (const vehicle of fleet.vehicles) {
    if (CREWS[vehicle.model]) continue;
    const spot =
      vehicle.parking === undefined ? undefined : parking.get(vehicle.parking);
    const house =
      spot && 'plot' in spot.at ? `home-${spot.at.plot}` : undefined;
    const { x, z } = point(vehicle);
    const villager = take(
      vehicle,
      () => true,
      (c) =>
        c.villager.home === house
          ? -1
          : (c.villager.place === vehicle.place ? 0 : 1e9) +
            Math.hypot(c.x - x, c.z - z),
    );
    jobs.push({ villager: villager.id, vehicle: vehicle.id, role: 'owner' });
  }

  const crewed = fleet.vehicles.filter((v) => CREWS[v.model]);
  const menFirst = [
    ...crewed.filter((v) => v.model === 'bus' || v.model === 'lorry'),
    ...crewed.filter((v) => v.model !== 'bus' && v.model !== 'lorry'),
  ];
  for (const vehicle of menFirst) {
    const { x, z } = point(vehicle);
    // A villager's place, ranked by how far its bounds lie from the vehicle (0 inside): its own place first.
    const rank = (c: Candidate) => {
      const b = bounds.get(c.villager.place);
      if (!b) return Infinity;
      return Math.hypot(
        Math.max(b.minX - x, 0, x - b.maxX),
        Math.max(b.minZ - z, 0, z - b.maxZ),
      );
    };
    for (const { role, looks } of CREWS[vehicle.model] ?? []) {
      const villager = take(vehicle, (c) => looks.has(c.look), rank);
      jobs.push({
        villager: villager.id,
        vehicle: vehicle.id,
        role,
        shift: SHIFTS[role],
      });
    }
  }
  return jobs;
}

/** A string's seed (FNV-1a). */
function hash(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++)
    h = Math.imul(h ^ text.charCodeAt(i), 0x01000193);
  return h >>> 0;
}

const FIRST = 6;
const LAST_BACK = 21;

/**
 * A bus route's day (spec §3 Day plan, §6 B2): the first run leaves the home stand at 06:00, the next every 30–40 game
 * minutes (whole minutes, seeded by the route id), the last one that is back by 21:00; it waits 10–15 game minutes at
 * the far stand. `roundTrip` is the driving time out and back (game hours), so the last run's return is known. The
 * route's `buses` take the departures in turn; where they could not keep that (a long run, too few buses: plan B4
 * measured R1's at about 1 h 20 min with two buses), the gaps widen to whole minutes that let each be home for its next.
 */
export function busTimetable(
  routeId: string,
  roundTrip: number,
  buses = 1,
): Timetable {
  const random = mulberry32(hash(routeId));
  const turnaround = (10 + Math.floor(random() * 6)) * 60;
  const run = roundTrip + turnaround / 3600;
  const least = Math.ceil((run * 60) / buses);
  const departures: number[] = [];
  for (
    let minutes = FIRST * 60;
    minutes / 60 + run <= LAST_BACK;
    minutes += Math.max(least, 30 + Math.floor(random() * 11))
  )
    departures.push(minutes / 60);
  return { departures, turnaround };
}
