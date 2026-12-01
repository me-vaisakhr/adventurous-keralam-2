import type { CompiledWorld, Placed } from '../compile.js';
import type { BotSpot } from '../types.js';
import type { WalkGrid } from '../walk-grid.js';
import {
  NEEDS,
  NEED_OF,
  chooseActivity,
  mulberry32,
  riseNeeds,
  type ActivityKind,
  type Needs,
  type SpotChoice,
} from './needs.js';
import { createPathfinder, windowCells, type Route } from './path.js';
import { walkSeconds, type BotPlan } from './plan.js';
import { populate, type Villager } from './population.js';
import { CLASS_HEIGHT, villagerBody, type BodyClass } from './body.js';

/**
 * Path search work per server tick (30 Hz), across all queued searches: cells taken off the open list, or line checks
 * while a route is pulled tight (see `Pathfinder.step`). With the obstacle field's climb and duck costs a unit costs
 * more: at 1500 the busy morning's p99.9 was 2.1–3.4 ms on a quiet M3 (2026-11-12), so 1000 keeps it under 2 ms.
 */
export const PATH_BUDGET = 1000;

/** Walking speeds (m/s), one per villager. */
const SPEED = { min: 1.1, max: 1.4 };
/** How long each activity lasts (game minutes, min–max); work and school last until their hour, home until morning. */
const STAY: Readonly<Partial<Record<ActivityKind, readonly [number, number]>>> =
  {
    tea: [10, 20],
    shop: [5, 10],
    aalthara: [15, 40],
    worship: [20, 30],
    well: [5, 10],
    play: [30, 60],
    toddy: [30, 60],
    wander: [10, 20],
  };
/** The game hour work and school end. */
const UNTIL: Readonly<Partial<Record<ActivityKind, number>>> = {
  work: 17,
  school: 16,
};
/** The shortest stay anywhere (game hours). */
const SHORTEST = 0.25;
/** Home: the night runs from NIGHT to MORNING; villagers leave once a need passes WAKE. */
const MORNING = 5.5;
const NIGHT = 20;
const WAKE = 0.5;
/** Game minutes before a villager who found nowhere to go looks again. */
const IDLE = 10;
/** First think: villagers leave home within this many game minutes. */
const FIRST_LEAVE = 30;

type Known = Route | 'none';

interface PathRequest {
  key: string;
  /** Whose route: adults and children climb differently. */
  body: BodyClass;
  from: Placed<BotSpot>;
  to: Placed<BotSpot>;
  result: 'pending' | Known;
}

interface Mind {
  villager: Villager;
  /** Their body's class (`villagerBody`): the routes they may take. */
  body: BodyClass;
  needs: Needs;
  random: () => number;
  speed: number;
  /** The spots they may choose from. */
  spots: readonly Placed<BotSpot>[];
  /** The spot they stand at or walk to, and the plan taking them there. */
  at: Placed<BotSpot>;
  plan: BotPlan;
  /** Bot clock seconds they arrive, and whether the activity's need was met on arrival. */
  arrival: number;
  met: boolean;
  /** Bot clock seconds the stay ends. */
  leaves: number;
  /** The spot chosen next, reserved, while its route is searched. */
  next?:
    | { spot: Placed<BotSpot>; activity: ActivityKind; path: PathRequest }
    | undefined;
}

export interface VillagersOptions {
  /** Game seconds per bot clock second (the room's game rate). */
  gameRate: number;
}

export interface Villagers {
  readonly villagers: readonly Villager[];
  /** Run at 2 Hz: needs, ended stays, choices; returns the plans made this call (routes found since last time). */
  think(now: number, hour: number): BotPlan[];
  /** Run every server tick: does up to `budget` path search work in all, across the queued searches. */
  search(budget: number): void;
  /** Every villager's current plan. */
  plans(): BotPlan[];
  /** Villagers at or heading to (or reserving) each spot. */
  occupancy(): ReadonlyMap<string, number>;
  /** `from>to` spot pairs with no walking route (config issues). */
  unreachable(): string[];
  /** Spot pairs whose route (or its absence) is known. */
  readonly cacheSize: number;
  /** Path cells expanded since creation (a test hook for the budget). */
  readonly expandedTotal: number;
}

const between = (random: () => number, [min, max]: readonly [number, number]) =>
  min + (max - min) * random();

/** Facing along a route's last segment, or `fallback` when the route does not move. */
function facingOf(route: Route, fallback: number): number {
  const n = route.length;
  if (n < 4) return fallback;
  const dx = (route[n - 2] ?? 0) - (route[n - 4] ?? 0);
  const dz = (route[n - 1] ?? 0) - (route[n - 3] ?? 0);
  return dx === 0 && dz === 0 ? fallback : Math.atan2(dz, dx);
}

/** A spot's places spread over this far (m) times the square root of its capacity (a school yard of 30: 4.1 m). */
const SPREAD = 0.75;
const GOLDEN = Math.PI * (3 - Math.sqrt(5));

/** How far (m) a spot's places spread from its middle. */
export const spreadOf = (capacity: number): number =>
  SPREAD * Math.sqrt(Math.max(1, capacity));

/**
 * Place `slot` of a spot: spread evenly over the spot's area (a sunflower: each place a golden turn on from the last,
 * further out as the slots fill), turned by the spot's own phase so no two spots look alike. The spot's middle if
 * that place is blocked on the grid.
 */
export function placeAt(
  grid: WalkGrid,
  spot: { id: string; x: number; z: number; capacity: number },
  slot: number,
): [number, number] {
  const capacity = Math.max(1, spot.capacity);
  let phase = 0;
  for (let i = 0; i < spot.id.length; i += 1)
    phase = (phase * 31 + spot.id.charCodeAt(i)) % 6283;
  const angle = slot * GOLDEN + phase / 1000;
  const out = spreadOf(capacity) * Math.sqrt((slot + 0.5) / capacity);
  const x = spot.x + Math.cos(angle) * out;
  const z = spot.z + Math.sin(angle) * out;
  return grid.blockedAt(x, z) ? [spot.x, spot.z] : [x, z];
}

/** The route between two spots' middles, from and to where this villager stands at each. */
function personal(
  route: Route,
  from: readonly number[],
  to: readonly number[],
): Route {
  if (route.length < 4) return [...to];
  return [...from, ...route.slice(2, -2), ...to];
}

/** The 120 villagers of the world, choosing, walking and staying through the day; the same for the same seed. */
export function createVillagers(
  world: CompiledWorld,
  grid: WalkGrid,
  seed: number,
  { gameRate }: VillagersOptions,
): Villagers {
  const villagers = populate(world, seed);
  const spotById = new Map(world.spots.map((s) => [s.id, s]));
  const spot = (id: string | undefined) => {
    const found = id === undefined ? undefined : spotById.get(id);
    if (!found) throw new Error(`bots: no spot ${id ?? '(none)'}`);
    return found;
  };
  const occupancy = new Map<string, number>();
  /** Each spot's places taken: villager → slot (the lowest free one when they reserve it). */
  const slots = new Map<string, Map<number, number>>();
  const occupy = (id: string, bot: number) => {
    occupancy.set(id, (occupancy.get(id) ?? 0) + 1);
    const taken = slots.get(id) ?? new Map<number, number>();
    slots.set(id, taken);
    if (taken.has(bot)) return;
    const used = new Set(taken.values());
    let slot = 0;
    while (used.has(slot)) slot += 1;
    taken.set(bot, slot);
  };
  const release = (id: string, bot: number) => {
    const left = (occupancy.get(id) ?? 0) - 1;
    if (left > 0) occupancy.set(id, left);
    else occupancy.delete(id);
    slots.get(id)?.delete(bot);
  };
  /** Where villager `bot` stands at `at`: their own place on it. */
  const place = (at: Placed<BotSpot>, bot: number) =>
    placeAt(grid, at, slots.get(at.id)?.get(bot) ?? 0);

  const routes = new Map<string, Known>();
  const pending = new Map<string, PathRequest>();
  const queue: PathRequest[] = [];
  let searching = false;
  let expandedTotal = 0;

  /** A known route (or 'none') between two spots, reversing the opposite direction's when that is known. */
  const known = (
    from: string,
    to: string,
    body: BodyClass,
  ): Known | undefined => {
    const key = `${from}>${to}@${body}`;
    const route = routes.get(key);
    if (route !== undefined) return route;
    const back = routes.get(`${to}>${from}@${body}`);
    if (back === undefined || back === 'none') return back;
    const reversed: Route = [];
    for (let i = back.length - 2; i >= 0; i -= 2)
      reversed.push(back[i] ?? 0, back[i + 1] ?? 0);
    routes.set(key, reversed);
    return reversed;
  };

  const request = (
    from: Placed<BotSpot>,
    to: Placed<BotSpot>,
    body: BodyClass,
  ) => {
    const key = `${from.id}>${to.id}@${body}`;
    let path = pending.get(key);
    if (!path) {
      path = { key, body, from, to, result: 'pending' };
      pending.set(key, path);
      queue.push(path);
    }
    return path;
  };

  const minds: Mind[] = villagers.map((villager) => {
    const random = mulberry32(
      (seed ^ Math.imul(villager.id + 1, 0x9e3779b9)) >>> 0,
    );
    const seeded = () => random() * 0.4;
    const needs: Needs = {
      tea: seeded(),
      shopping: seeded(),
      work: seeded(),
      company: seeded(),
      play: seeded(),
      rest: seeded(),
      worship: seeded(),
    };
    const home = spot(villager.home);
    occupy(home.id, villager.id);
    const spots = world.spots.filter((s) => {
      if (s.kind === 'home') return s.id === villager.home;
      if (s.kind === 'work') return s.id === villager.work;
      if (s.kind === 'school') return villager.age === 'child';
      return s.place === villager.place && s.kind !== 'cinema';
    });
    return {
      villager,
      body: villagerBody(villager.id).class,
      needs,
      random,
      speed: between(random, [SPEED.min, SPEED.max]),
      spots,
      at: home,
      plan: {
        bot: villager.id,
        activity: 'home',
        spot: home.id,
        route: place(home, villager.id),
        start: 0,
        speed: 0,
        end: { facing: 0, stay: 0 },
      },
      arrival: 0,
      met: true,
      leaves: 0,
    };
  });

  // Every search runs between two of one villager's spots, so the largest such window, allocated now, means no search
  // allocates during play (growing the arrays mid-day took 2–5 ms).
  let largest = 0;
  for (const { spots } of minds)
    for (let i = 0; i < spots.length; i += 1)
      for (let j = i + 1; j < spots.length; j += 1) {
        const a = spots[i];
        const b = spots[j];
        if (a && b) largest = Math.max(largest, windowCells(grid, a, b));
      }
  const pathfinder = createPathfinder(grid, { cells: largest });

  /** Bot clock seconds for a stay of this activity starting at game hour `hour`. */
  const stayFor = (mind: Mind, activity: ActivityKind, hour: number) => {
    const until = UNTIL[activity];
    const range = STAY[activity];
    let hours: number;
    if (until !== undefined) hours = until - (hour % 24);
    else if (range) hours = between(mind.random, range) / 60;
    else {
      // Home: until a need other than rest passes WAKE, and never through the night.
      let wake = Infinity;
      for (const key of Object.keys(NEEDS) as (keyof Needs)[])
        if (key !== 'rest')
          wake = Math.min(
            wake,
            Math.max(0, WAKE - mind.needs[key]) / NEEDS[key],
          );
      const end = hour + wake;
      const endHour = end % 24;
      hours = wake;
      if (endHour >= NIGHT) hours += 24 - endHour + MORNING + mind.random();
      else if (endHour < MORNING) hours += MORNING - endHour + mind.random();
    }
    return (Math.max(SHORTEST, hours) * 3600) / gameRate;
  };

  /** Sets off (or stays on, for a one-point route) towards `to`, giving up the spot they leave. */
  const depart = (
    mind: Mind,
    to: Placed<BotSpot>,
    activity: ActivityKind,
    route: Route,
    now: number,
    hour: number,
  ): BotPlan => {
    const id = mind.villager.id;
    // Where they stand now, before the spot they leave gives up their place.
    const walked = personal(route, place(mind.at, id), place(to, id));
    if (to.id !== mind.at.id) release(mind.at.id, id);
    const [sx, sz] = walked.slice(-2) as [number, number];
    // Facing the spot's middle (a ring round the tea shop faces in, as people talking do).
    const inward =
      Math.hypot(to.x - sx, to.z - sz) > 0.2
        ? Math.atan2(to.z - sz, to.x - sx)
        : facingOf(walked, mind.plan.end.facing);
    const plan: BotPlan = {
      bot: id,
      activity,
      spot: to.id,
      route: walked,
      start: now,
      speed: mind.speed,
      end: { facing: inward, stay: 0 },
    };
    const walk = walkSeconds(plan);
    plan.end.stay = stayFor(mind, activity, hour + (walk * gameRate) / 3600);
    mind.at = to;
    mind.plan = plan;
    mind.arrival = now + walk;
    mind.met = false;
    mind.leaves = mind.arrival + plan.end.stay;
    return plan;
  };

  /** Chooses the next activity: stays, sets off on a known route, or queues the route's search. */
  const choose = (
    mind: Mind,
    now: number,
    hour: number,
  ): BotPlan | undefined => {
    const { at } = mind;
    const options: SpotChoice[] = [];
    for (const s of mind.spots) {
      if (s.id !== at.id && known(at.id, s.id, mind.body) === 'none') continue;
      const free =
        s.id === at.id
          ? Math.max(1, s.capacity - (occupancy.get(s.id) ?? 0) + 1)
          : s.capacity - (occupancy.get(s.id) ?? 0);
      options.push({
        id: s.id,
        kind: s.kind,
        free,
        distance: Math.hypot(s.x - at.x, s.z - at.z),
      });
    }
    const pick = chooseActivity({
      needs: mind.needs,
      age: mind.villager.age,
      hour,
      spots: options,
      seed: Math.floor(mind.random() * 0x100000000),
    });
    if (!pick) {
      mind.leaves = now + (IDLE * 60) / gameRate;
      return undefined;
    }
    const to = spot(pick.spot);
    if (to.id === at.id)
      return depart(mind, to, pick.activity, [at.x, at.z], now, hour);
    occupy(to.id, mind.villager.id);
    const route = known(at.id, to.id, mind.body);
    if (route !== undefined && route !== 'none')
      return depart(mind, to, pick.activity, route, now, hour);
    mind.next = {
      spot: to,
      activity: pick.activity,
      path: request(at, to, mind.body),
    };
    return undefined;
  };

  let last: number | undefined;

  return {
    villagers,
    think(now, hour) {
      const made: BotPlan[] = [];
      if (last === undefined) {
        for (const mind of minds) {
          mind.plan.start = now;
          mind.arrival = now;
          mind.leaves = now + (mind.random() * FIRST_LEAVE * 60) / gameRate;
          mind.plan.end.stay = mind.leaves - now;
          made.push(mind.plan);
        }
        last = now;
        return made;
      }
      const passed = (now - last) * gameRate;
      last = now;
      for (const mind of minds) {
        mind.needs = riseNeeds(mind.needs, passed);
        if (!mind.met && now >= mind.arrival) {
          mind.needs[NEED_OF[mind.plan.activity]] = 0;
          mind.met = true;
        }
        const { next } = mind;
        if (next) {
          if (next.path.result === 'pending') continue;
          mind.next = undefined;
          // No route: give the spot back and choose again next think (the pair is now known to be 'none').
          if (next.path.result === 'none')
            release(next.spot.id, mind.villager.id);
          else
            made.push(
              depart(
                mind,
                next.spot,
                next.activity,
                next.path.result,
                now,
                hour,
              ),
            );
          continue;
        }
        if (now >= mind.leaves) {
          const plan = choose(mind, now, hour);
          if (plan) made.push(plan);
        }
      }
      return made;
    },
    search(budget) {
      let left = budget;
      while (left > 0) {
        const path = queue[0];
        if (!path) return;
        if (!searching) {
          const route = known(path.from.id, path.to.id, path.body);
          if (route !== undefined) {
            path.result = route;
            pending.delete(path.key);
            queue.shift();
            continue;
          }
          pathfinder.start(path.from, path.to, CLASS_HEIGHT[path.body]);
          searching = true;
        }
        const before = pathfinder.expanded;
        const result = pathfinder.step(left);
        const used = pathfinder.expanded - before;
        left -= used;
        expandedTotal += used;
        if (result === 'pending') return;
        routes.set(path.key, result);
        path.result = result;
        pending.delete(path.key);
        queue.shift();
        searching = false;
      }
    },
    plans: () => minds.map((mind) => mind.plan),
    occupancy: () => occupancy,
    unreachable: () =>
      [...routes]
        .filter(([, route]) => route === 'none')
        .map(([key]) => key)
        .sort(),
    get cacheSize() {
      return routes.size;
    },
    get expandedTotal() {
      return expandedTotal;
    },
  };
}
