// packages/simulation/src/bus/service.ts
import {
  BUS_BODY,
  BUS_SEAT_PLACES,
  type BusModel,
} from '../vehicle/specs/bus.js';
import { BUS_PLACES } from '../vehicle/bus-crash.js';
import { placeLoad, type RoofLoad, type RoofLoadKind } from './cargo.js';
import { fareFor, settle } from './fares.js';
import { aheadOf, offsetOf, roadEnd, type RouteMap } from './route.js';

/**
 * The bus's service (design §2): a route with named stops; people waiting at the roadside with a hand raised; the bell
 * (one ring: stop at the next spot; two: go); who gets on and off (everyone by the one doorway, at the rear: women walk
 * up the aisle to the ladies' seats), where they sit or stand; the rear door open while they pass; fares and change.
 * Pure: the service and what happened this step in, a new service out. The client animates its events and acknowledges
 * what it has animated (`ackService`): someone on, paid, off, a load up on the roof or down from it. A load goes up
 * before its owner boards (he hands or lifts it to the loader); at his stop he gets off first and waits at the ladder's
 * foot, and it comes down to him there. Positions are
 * metres along the road; the bus's middle is its wheelbase's middle (as the simulation's `x`, `z`).
 */

export type Sex = 'man' | 'woman';
export type Door = 'front' | 'rear';
export type Role = 'driver' | 'conductor' | 'kili' | 'passenger';

export interface Stop {
  id: string;
  name: string;
  /** Where along the road it stands (m). */
  at: number;
}

export interface Hailer {
  id: string;
  sex: Sex;
  /** Where along the road they stand (m), on the left kerb. */
  at: number;
  /** The stop they want to go to. */
  to: string;
  /** Their hand up (seen or not yet); lowered once missed or refused. */
  raised: boolean;
  /** What they bring for the roof, if anything (`hailers.ts`: a market day's, or a chosen one). */
  load?: RoofLoadKind;
}

export interface Aboard {
  id: string;
  sex: Sex;
  role: Role;
  from: string;
  to: string;
  /** Their place: an index into `BUS_PLACES` (0 the driver, then the seats, then the standing places). */
  place: number;
  paid: boolean;
}

/** A step of the service, for the client to animate. */
export type ServiceEvent =
  | { kind: 'hail-seen'; id: string }
  | { kind: 'hail-missed'; id: string }
  /** No place for them inside (`full`), or no room or weight left on the roof for their load (`roof`). */
  | { kind: 'hail-refused'; id: string; why: 'full' | 'roof' }
  | { kind: 'bell'; rings: 1 | 2; by: string }
  | { kind: 'stopping'; along: number }
  | { kind: 'stopped'; stop: string | undefined }
  | { kind: 'board'; id: string; door: Door; place: number }
  | { kind: 'alight'; id: string; door: Door }
  /** A hailer's load to go up to its spots before he boards; then `ackService('loaded', load.id)`. */
  | { kind: 'load-up'; hailer: string; load: RoofLoad }
  /** A load to come down to its owner (`passenger`), off the bus now and waiting at the ladder's foot for it (once he
   * is off: `ackService('alighted')`); then `ackService('unloaded', load.id)`. */
  | { kind: 'load-down'; passenger: string; load: RoofLoad }
  | { kind: 'collect'; id: string; fare: number }
  | {
      kind: 'paid';
      id: string;
      ticket: number;
      fare: number;
      given: number;
      change: number;
    }
  | { kind: 'go' };

export interface Ticket {
  ticket: number;
  id: string;
  from: string;
  to: string;
  fare: number;
  given: number;
  change: number;
}

export type Phase = 'running' | 'stopping' | 'stopped';

/** Who is on the way through a doorway, and the client's word the service waits for: on, or off. */
export interface Passing {
  id: string;
  kind: 'boarded' | 'alighted';
}

/** A load on the way up to the roof or down from it (one at a time: the bus has one loader). */
export interface Loading {
  load: RoofLoad;
  way: 'up' | 'down';
}

export interface BusService {
  model: BusModel;
  map: RouteMap;
  stops: readonly Stop[];
  hailers: readonly Hailer[];
  aboard: readonly Aboard[];
  phase: Phase;
  /** Where the bus's middle is to stop (m along), and why. */
  stop: { along: number; for: string } | undefined;
  /** Who is waiting at a doorway to get on or off, in turn; who is on the way through now. */
  queue: { front: readonly string[]; rear: readonly string[] };
  passing: { front: Passing | undefined; rear: Passing | undefined };
  /** The loads tied on the roof; the one going up or down now (the bus waits for it). */
  roof: readonly RoofLoad[];
  loading: Loading | undefined;
  /** The bell: when it last rang (s, the service's clock) and whether a single ring waits to become a double. */
  bell: { at: number; pending: string | undefined };
  /** A double just rung, and by whom (set by `ringBell`, heard and cleared by the step). */
  doubled: string | undefined;
  /** Fares paid; the next ticket's number; the conductor's bag (paise). */
  tickets: readonly Ticket[];
  nextTicket: number;
  bag: number;
  /** The fare the conductor is asking for now, by whose. */
  collecting: string | undefined;
  /** The service's clock (s); the bus's last place (m along). */
  time: number;
  along: number;
  events: readonly ServiceEvent[];
  /** What the actions between steps did (`payFare`), for the next step's `events`. */
  pending: readonly ServiceEvent[];
}

/** A hail is seen this far ahead (m); a comfortable stop (m/s²); two rings within this (s) are a double. */
export const SIGHT = 60;
export const COMFORT = 2.5;
export const DOUBLE = 1.2;
/** A passenger rings this far (m) before their stop. */
export const RING_AHEAD = 80;
/** At rest this far past its stopping place or short of it (m), the bus is there; past it by more, it has missed it. */
export const WINDOW = { past: 3, short: 1.5 } as const;
/**
 * Those within this (m) of where the bus's doorway is to stop are asked on there: hailers stand up to 2 m either side
 * of a stop's sign (hailers.ts), so two at one sign are at most 4 m apart; 8 m takes them with room to spare.
 */
export const REACH = 8;
/** The stop at the end of an open road (the `for` of the service's stop there): everyone gets off. */
export const ROAD_END = 'road-end';

/**
 * Whether the bus's middle went by `at` this step, from `was` to `now` (round the loop on a loop); a jump of `SIGHT` or
 * more is no step but the bus's first placing.
 */
function wentBy(map: RouteMap, was: number, now: number, at: number): boolean {
  const moved = aheadOf(map, was, now);
  const gone = aheadOf(map, was, at);
  return moved < SIGHT && gone > 0 && gone <= moved;
}

/** Room (m) to stop comfortably from `speed` (m/s), and 2 m to spare: a stop nearer is too near to stop for. */
const stopRoom = (speed: number): number => (speed * speed) / (2 * COMFORT) + 2;

const CREW: Readonly<Record<BusModel, readonly Role[]>> = {
  ksrtc: ['driver', 'conductor'],
  private: ['driver', 'conductor', 'kili'],
};

export function newService(options: {
  model: BusModel;
  map: RouteMap;
  stops: readonly Stop[];
}): BusService {
  const crew = CREW[options.model];
  // The driver in his seat (place 0); the conductor and the kili count among those standing (they stand at the doors).
  const standing = 1 + BUS_SEAT_PLACES.length;
  const first = options.stops[0]?.id ?? '';
  return {
    ...options,
    hailers: [],
    aboard: crew.map((role, k) => ({
      id: role,
      sex: 'man',
      role,
      from: first,
      to: first,
      place: role === 'driver' ? 0 : standing + k - 1,
      paid: true,
    })),
    phase: 'running',
    stop: undefined,
    queue: { front: [], rear: [] },
    passing: { front: undefined, rear: undefined },
    roof: [],
    loading: undefined,
    bell: { at: -Infinity, pending: undefined },
    doubled: undefined,
    tickets: [],
    nextTicket: 1,
    bag: 0,
    collecting: undefined,
    time: 0,
    along: 0,
    events: [],
    pending: [],
  };
}

export function addHailer(
  service: BusService,
  hailer: Omit<Hailer, 'raised'>,
): BusService {
  return {
    ...service,
    hailers: [...service.hailers, { ...hailer, raised: true }],
  };
}

/** Where the bus's middle is to stop now (m along), if anywhere. */
export const stopWanted = (service: BusService): BusService['stop'] =>
  service.stop;

/** Who uses which doorway: everyone the rear, the bus's one doorway (women walk up the aisle to the ladies' seats). */
const DOORWAY: Readonly<Record<Sex, Door>> = { woman: 'rear', man: 'rear' };

/** The doorway a person uses (`DOORWAY`). */
export const doorFor = (sex: Sex): Door => DOORWAY[sex];

/** How far ahead of the bus's middle its doorway's middle is (m): behind it, at the rear. */
export const doorAhead = (): number => BUS_BODY.doorways.rear.along;

/** The rear door wanted open: stopped, someone passing through the doorway or waiting at it; else shut. */
export const rearDoorWanted = (service: BusService): boolean =>
  service.phase === 'stopped' &&
  (service.passing.rear !== undefined || service.queue.rear.length > 0);

/** A place free for this person by custom (`placeFor`): a man takes no ladies' seat. */
export const canTake = (service: BusService, sex: Sex): boolean =>
  placeFor(service, sex) !== undefined;

/** No place for this person (`canTake`). */
export const isFull = (service: BusService, sex: Sex): boolean =>
  !canTake(service, sex);

export interface ServiceInput {
  /** The bus's middle (m along) and its speed (m/s) now; the step's length (s). */
  along: number;
  speed: number;
  seconds: number;
}

export function stepService(
  service: BusService,
  input: ServiceInput,
): BusService {
  const events: ServiceEvent[] = [...service.pending];
  let next: BusService = {
    ...service,
    // Those whose hand went down last step are gone: the client has had its event.
    hailers: service.hailers.filter((h) => h.raised),
    time: service.time + input.seconds,
    along: input.along,
    events,
    pending: [],
  };
  next = seeHailers(next, service.along, input, events);
  next = hearBell(next, input, events);
  next = ringForStops(next, input);
  next = endOfRoad(next, input);
  next = arrive(next, service.along, input, events);
  next = workDoors(next, events);
  next = collectFares(next, input, events);
  return next;
}

/**
 * The raised hands: one ahead in sight is seen (the bus stops for it), missed (too near to stop for) or refused (no
 * place for them). One the bus goes by (its middle `REACH` past where it would stop for them, between the last step's
 * place `was` and now), not the one it is stopping for, lowers.
 */
function seeHailers(
  s: BusService,
  was: number,
  input: ServiceInput,
  events: ServiceEvent[],
): BusService {
  let stop = s.stop;
  const hailers = s.hailers.map((h) => {
    if (!h.raised) return h;
    const middle = h.at - doorAhead();
    if (h.id !== stop?.for && wentBy(s.map, was, input.along, middle + REACH)) {
      events.push({ kind: 'hail-missed', id: h.id });
      return { ...h, raised: false };
    }
    const ahead = aheadOf(s.map, input.along, middle);
    if (ahead < 0 || ahead > SIGHT) return h;
    const stopping = (input.speed * input.speed) / (2 * COMFORT);
    if (s.phase === 'running' && stop === undefined) {
      if (ahead < stopping) {
        events.push({ kind: 'hail-missed', id: h.id });
        return { ...h, raised: false };
      }
      // Someone getting off here makes room (the crew never get off).
      const here = nearestStopId(s, h.at);
      const offHere = s.aboard.some(
        (a) => a.role === 'passenger' && a.to === here,
      );
      if (isFull(s, h.sex) && !offHere) {
        events.push({ kind: 'hail-refused', id: h.id, why: 'full' });
        return { ...h, raised: false };
      }
      // Likewise a load: no room for it on the roof, unless a load comes down here.
      const loadOffHere = s.roof.some((load) =>
        s.aboard.some((a) => a.id === load.owner && a.to === here),
      );
      if (h.load && !roomFor(s, h.load) && !loadOffHere) {
        events.push({ kind: 'hail-refused', id: h.id, why: 'roof' });
        return { ...h, raised: false };
      }
      events.push({ kind: 'hail-seen', id: h.id });
      stop = { along: middle, for: h.id };
    }
    return h;
  });
  return { ...s, hailers, stop };
}

/** The stop nearest a place along the road (people get off at their stop). */
function nearestStopId(s: BusService, along: number): string | undefined {
  let best: Stop | undefined;
  for (const stop of s.stops)
    if (!best || Math.abs(stop.at - along) < Math.abs(best.at - along))
      best = stop;
  return best?.id;
}

/** Someone pulls the cord once (the conductor, a passenger, the player). Two pulls within `DOUBLE` s are a double. */
export function ringBell(service: BusService, by: string): BusService {
  if (
    service.bell.pending !== undefined &&
    service.time - service.bell.at <= DOUBLE
  )
    return {
      ...service,
      bell: { at: service.time, pending: undefined },
      doubled: by,
    };
  return { ...service, bell: { at: service.time, pending: by } };
}

/**
 * The bell heard: a double goes (from a stop); a single whose window has passed stops at the next stop there is room to
 * stop at comfortably.
 */
function hearBell(
  s: BusService,
  input: ServiceInput,
  events: ServiceEvent[],
): BusService {
  if (s.doubled !== undefined) {
    events.push({ kind: 'bell', rings: 2, by: s.doubled });
    if (
      s.phase === 'stopped' &&
      s.passing.front === undefined &&
      s.passing.rear === undefined &&
      s.loading === undefined
    ) {
      events.push({ kind: 'go' });
      return { ...s, doubled: undefined, phase: 'running', stop: undefined };
    }
    return { ...s, doubled: undefined };
  }
  const pending = s.bell.pending;
  if (pending === undefined || s.time - s.bell.at <= DOUBLE) return s;
  events.push({ kind: 'bell', rings: 1, by: pending });
  const cleared = { ...s, bell: { at: s.bell.at, pending: undefined } };
  if (s.phase !== 'running' || s.stop !== undefined) return cleared;
  const next = nextStop(s, s.along, stopRoom(input.speed));
  return next
    ? { ...cleared, stop: { along: next.at, for: next.id } }
    : cleared;
}

/** The next stop more than `beyond` m ahead of `along` (round the loop on a loop). */
function nextStop(
  s: BusService,
  along: number,
  beyond: number,
): Stop | undefined {
  let best: Stop | undefined;
  let bestAhead = Infinity;
  for (const stop of s.stops) {
    const ahead = aheadOf(s.map, along, stop.at);
    if (ahead > beyond && ahead < bestAhead) {
      bestAhead = ahead;
      best = stop;
    }
  }
  return best;
}

/**
 * A passenger whose stop is coming (the next there is room to stop at) rings once (one ring for the whole bus: nobody
 * rings twice for one stop).
 */
function ringForStops(s: BusService, input: ServiceInput): BusService {
  if (
    s.phase !== 'running' ||
    s.stop !== undefined ||
    s.bell.pending !== undefined
  )
    return s;
  const next = nextStop(s, input.along, stopRoom(input.speed));
  if (!next || aheadOf(s.map, input.along, next.at) > RING_AHEAD) return s;
  const getting = s.aboard.find(
    (a) => a.role === 'passenger' && a.to === next.id,
  );
  return getting ? ringBell(s, getting.id) : s;
}

/** On an open road with no stop wanted, its end once there is just room to stop for it: the last stop. */
function endOfRoad(s: BusService, input: ServiceInput): BusService {
  const end = roadEnd(s.map);
  if (end === undefined || s.stop !== undefined || s.phase !== 'running')
    return s;
  return aheadOf(s.map, input.along, end) > stopRoom(input.speed)
    ? s
    : { ...s, stop: { along: end, for: ROAD_END } };
}

/**
 * Coming to rest within the wanted place's `WINDOW`: stopped; those for this stop queue to get off (everyone, at the
 * road's end), hailers here to get on (each once). Gone past it beyond the window (overshot, or told too late to
 * stop; on a loop, gone by it this step, as a place behind is a lap ahead): a hailer's hand goes down, a bell stop
 * moves on to the next stop.
 */
function arrive(
  s: BusService,
  was: number,
  input: ServiceInput,
  events: ServiceEvent[],
): BusService {
  const stop = s.stop;
  if (stop === undefined || s.phase === 'stopped') return s;
  const end = stop.for === ROAD_END;
  const ahead = offsetOf(s.map, input.along, stop.along);
  const past = s.map.route.loop
    ? wentBy(s.map, was, input.along, stop.along + WINDOW.past)
    : ahead < -WINDOW.past;
  if (!end && past) return overshot(s, input, events);
  let next = s;
  if (next.phase === 'running') {
    events.push({ kind: 'stopping', along: stop.along });
    next = { ...next, phase: 'stopping' };
  }
  // At rest at the wanted place (the same step may begin and end the stopping).
  if (input.speed > 0.05 || ahead > WINDOW.short) return next;
  const here = end ? undefined : nearestStopId(next, input.along);
  events.push({ kind: 'stopped', stop: here });
  const off = next.aboard.filter(
    (a) => a.role === 'passenger' && (end || a.to === here),
  );
  const on = end
    ? []
    : next.hailers.filter(
        (h) => h.raised && Math.abs(h.at - doorAhead() - input.along) < REACH,
      );
  const queue = { front: [...next.queue.front], rear: [...next.queue.rear] };
  const queued = new Set<string | undefined>([
    ...queue.front,
    ...queue.rear,
    next.passing.front?.id,
    next.passing.rear?.id,
  ]);
  const join = (id: string, sex: Sex): void => {
    if (queued.has(id)) return;
    queued.add(id);
    queue[doorFor(sex)].push(id);
  };
  for (const a of off) join(a.id, a.sex);
  for (const h of on)
    if (!next.aboard.some((a) => a.id === h.id)) join(h.id, h.sex);
  return { ...next, phase: 'stopped', queue };
}

/**
 * Past the wanted place beyond its window: a hailer's hand goes down; a bell stop moves on to the next stop, and those
 * for the one passed get off there instead (none: at the road's end).
 */
function overshot(
  s: BusService,
  input: ServiceInput,
  events: ServiceEvent[],
): BusService {
  const missed = s.hailers.find((h) => h.id === s.stop?.for);
  if (missed) {
    events.push({ kind: 'hail-missed', id: missed.id });
    return {
      ...s,
      phase: 'running',
      stop: undefined,
      hailers: s.hailers.map((h) =>
        h.id === missed.id ? { ...h, raised: false } : h,
      ),
    };
  }
  const passed = s.stop?.for;
  const next = nextStop(s, input.along, stopRoom(input.speed));
  return {
    ...s,
    phase: 'running',
    stop: next && { along: next.at, for: next.id },
    aboard: next
      ? s.aboard.map((a) =>
          a.role === 'passenger' && a.to === passed ? { ...a, to: next.id } : a,
        )
      : s.aboard,
  };
}

/**
 * Each doorway one at a time: the next in its queue asked through once the last is through. One with a load on the
 * roof gets off first; it comes down to him once he is off (`ackService('alighted')`); a hailer with a load has it
 * taken up first, and boards once it is up (`'loaded'`); nobody passes the doorway while a load is on its way. A hailer
 * with no place for them by custom, or no room on the roof for their load, stays on the kerb, the hand down. At the
 * road's end nobody is rung away.
 */
function workDoors(s: BusService, events: ServiceEvent[]): BusService {
  if (s.phase !== 'stopped') return s;
  let next = s;
  for (const door of ['front', 'rear'] as const) {
    if (next.passing[door] !== undefined || next.loading !== undefined)
      continue;
    const [id, ...rest] = next.queue[door];
    if (id === undefined) continue;
    const theirs = next.roof.find((load) => load.owner === id);
    const hailer = next.hailers.find((x) => x.id === id);
    if (hailer?.load && !theirs && placeFor(next, hailer.sex) !== undefined) {
      const spots = roomFor(next, hailer.load);
      if (spots) {
        const load: RoofLoad = {
          id: `${id}-load`,
          kind: hailer.load,
          owner: id,
          spots,
        };
        events.push({ kind: 'load-up', hailer: id, load });
        next = { ...next, loading: { load, way: 'up' } };
        continue;
      }
      events.push({ kind: 'hail-refused', id, why: 'roof' });
      next = {
        ...next,
        queue: { ...next.queue, [door]: rest },
        hailers: next.hailers.map((x) =>
          x.id === id ? { ...x, raised: false } : x,
        ),
      };
      continue;
    }
    next = { ...next, queue: { ...next.queue, [door]: rest } };
    if (next.aboard.some((a) => a.id === id)) {
      events.push({ kind: 'alight', id, door });
      next = {
        ...next,
        passing: { ...next.passing, [door]: { id, kind: 'alighted' } },
      };
      continue;
    }
    const h = next.hailers.find((x) => x.id === id);
    if (!h) continue;
    const place = placeFor(next, h.sex);
    if (place === undefined) {
      events.push({ kind: 'hail-refused', id, why: 'full' });
      next = {
        ...next,
        hailers: next.hailers.map((x) =>
          x.id === id ? { ...x, raised: false } : x,
        ),
      };
      continue;
    }
    events.push({ kind: 'board', id, door, place });
    next = {
      ...next,
      hailers: next.hailers.filter((x) => x.id !== id),
      aboard: [
        ...next.aboard,
        {
          id,
          sex: h.sex,
          role: 'passenger',
          from: nearestStopId(next, next.along) ?? '',
          to: h.to,
          place,
          paid: false,
        },
      ],
      passing: { ...next.passing, [door]: { id, kind: 'boarded' } },
    };
  }
  // Both doorways clear, no load on its way and nobody waiting: the conductor rings the double (not at the road's end:
  // the run is over).
  if (
    next.stop?.for !== ROAD_END &&
    next.loading === undefined &&
    next.passing.front === undefined &&
    next.passing.rear === undefined &&
    next.queue.front.length === 0 &&
    next.queue.rear.length === 0 &&
    next.bell.pending === undefined
  ) {
    next = ringBell(ringBell(next, 'conductor'), 'conductor');
  }
  return next;
}

/**
 * A free place for a newcomer: women a ladies' seat (up the aisle from the rear doorway), else a left seat, else any
 * seat; men any seat not a ladies'; then standing.
 */
function placeFor(s: BusService, sex: Sex): number | undefined {
  const taken = new Set(s.aboard.map((a) => a.place));
  const seats = BUS_SEAT_PLACES.map((p, k) => ({ p, place: k + 1 })).filter(
    (x) => !taken.has(x.place),
  );
  const pick =
    sex === 'woman'
      ? (seats.find((x) => x.p.ladies) ??
        seats.find((x) => x.p.across < 0) ??
        seats[0])
      : seats.find((x) => !x.p.ladies);
  if (pick) return pick.place;
  for (let k = 1 + BUS_SEAT_PLACES.length; k < BUS_PLACES.length; k += 1)
    if (!taken.has(k)) return k;
  return undefined;
}

/** The spots a new load of `kind` would take on the roof, counting the one on its way (`placeLoad`). */
function roomFor(s: BusService, kind: RoofLoadKind): number[] | undefined {
  return placeLoad(s.loading ? [...s.roof, s.loading.load] : s.roof, kind);
}

/** The client's word that someone it animated is through (on, or off: by their id), or a load up or down (its id). */
export type ServiceAck =
  | { kind: 'boarded'; id: string }
  | { kind: 'alighted'; id: string }
  | { kind: 'loaded'; id: string }
  | { kind: 'unloaded'; id: string };

/**
 * The client's word that someone is through a doorway, or that the load on its way is tied on the roof or down in its
 * owner's hands (off the roof); a word of the wrong kind (off for one getting on, down for one going up) is ignored.
 * One off with a load on the roof: it comes down to him now (its `load-down` in the next step's events), the bus
 * waiting for it. (The doorway and the loader are never busy at once, `workDoors`: nobody is through it while a load is
 * on its way.)
 */
export function ackService(s: BusService, ack: ServiceAck): BusService {
  if (ack.kind === 'loaded' || ack.kind === 'unloaded') {
    const loading = s.loading;
    const way = ack.kind === 'loaded' ? 'up' : 'down';
    if (loading?.load.id !== ack.id || loading.way !== way) return s;
    return {
      ...s,
      loading: undefined,
      roof:
        way === 'up'
          ? [...s.roof, loading.load]
          : s.roof.filter((load) => load.id !== ack.id),
    };
  }
  const through = (p: Passing | undefined): boolean =>
    p?.id === ack.id && p.kind === ack.kind;
  const door: Door | undefined = through(s.passing.front)
    ? 'front'
    : through(s.passing.rear)
      ? 'rear'
      : undefined;
  if (!door) return s;
  const passing = { ...s.passing, [door]: undefined };
  if (ack.kind === 'boarded') return { ...s, passing };
  const off: BusService = {
    ...s,
    passing,
    aboard: s.aboard.filter((a) => a.id !== ack.id),
    // Off before paying: the conductor asks the next.
    collecting: s.collecting === ack.id ? undefined : s.collecting,
  };
  const theirs = s.roof.find((load) => load.owner === ack.id);
  if (!theirs || s.loading) return off;
  return {
    ...off,
    loading: { load: theirs, way: 'down' },
    pending: [
      ...s.pending,
      { kind: 'load-down', passenger: ack.id, load: theirs },
    ],
  };
}

/** Once moving, the conductor comes for each unpaid fare in turn (one asked at a time). */
function collectFares(
  s: BusService,
  input: ServiceInput,
  events: ServiceEvent[],
): BusService {
  if (s.phase !== 'running' || input.speed < 1 || s.collecting !== undefined)
    return s;
  const unpaid = s.aboard.find((a) => a.role === 'passenger' && !a.paid);
  if (!unpaid) return s;
  const fare = fareFor(
    s.stops.length,
    s.stops.findIndex((x) => x.id === unpaid.from),
    s.stops.findIndex((x) => x.id === unpaid.to),
  );
  events.push({ kind: 'collect', id: unpaid.id, fare });
  return { ...s, collecting: unpaid.id };
}

/**
 * The passenger the conductor is asking (`collecting`) hands over `given` paise; he keeps the fare and gives the change
 * and a ticket. Short, or not money there can be: nothing changes. The 'paid' event comes out in the next step.
 */
export function payFare(s: BusService, id: string, given: number): BusService {
  if (id !== s.collecting) return s;
  const who = s.aboard.find((a) => a.id === id);
  if (!who || who.paid) return s;
  const fare = fareFor(
    s.stops.length,
    s.stops.findIndex((x) => x.id === who.from),
    s.stops.findIndex((x) => x.id === who.to),
  );
  const settled = settle(fare, given);
  if (settled.kind !== 'paid') return s;
  const ticket: Ticket = {
    ticket: s.nextTicket,
    id,
    from: who.from,
    to: who.to,
    fare,
    given,
    change: settled.change,
  };
  return {
    ...s,
    tickets: [...s.tickets, ticket],
    nextTicket: s.nextTicket + 1,
    bag: s.bag + fare,
    collecting: undefined,
    aboard: s.aboard.map((a) => (a.id === id ? { ...a, paid: true } : a)),
    pending: [
      ...s.pending,
      {
        kind: 'paid',
        id,
        ticket: ticket.ticket,
        fare,
        given,
        change: settled.change,
      },
    ],
  };
}
