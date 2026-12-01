import type {
  InsectPoint,
  InsectSpeciesId,
  InsectState,
  PersonSocket,
} from '@ak/contracts';
import { personSockets } from '@ak/contracts';
import { flightSeconds } from './insect-flight.js';
import type { InsectHabitat, InsectSpot } from './insect-habitat.js';
import { INSECT_SPECIES } from './insect-species.js';

/** How a person is placed: on their feet, on a seat, or sitting on the floor. */
export type Posture = 'standing' | 'seated' | 'floor';

/** A person as the brain sees them: where, which way, how long still. */
export interface BrainPerson {
  id: string;
  x: number;
  z: number;
  /** The floor under them (m). */
  y: number;
  /** The way they face (rad, from +x towards +z). */
  facing: number;
  /** Seconds since they last moved, turned or did anything. */
  stillFor: number;
  posture: Posture;
  /** Insects sitting on them or coming in to land. */
  hosting: number;
}

/** A shared insect: its current segment and what it is up to. */
export interface InsectBody {
  id: string;
  species: InsectSpeciesId;
  seed: number;
  state: InsectState;
  from: InsectPoint;
  to: InsectPoint;
  start: number;
  end: number;
  /** A dragonfly's own perch, which it darts out from and back to. */
  home: InsectPoint;
  /** Darting out: fly back home on arrival. */
  returning?: boolean;
  /** Flying to land on (or sitting on, or held by) a person. */
  person?: string;
  socket?: PersonSocket;
  look?: boolean;
  heading: number;
  wary: number;
  scaredUntil: number;
}

export interface BrainContext {
  clock: number;
  /** A random number in [0, 1). */
  random: () => number;
  habitat: InsectHabitat;
  people: readonly BrainPerson[];
}

export const BRAIN = {
  /**
   * Someone still this long can be landed on (s), within this reach (m), at
   * each rest's end this often, by at most `perPerson` at once.
   */
  stillToLand: 4,
  landReach: 6,
  landChance: 0.08,
  perPerson: 2,
  /** How long it sits on a person (s). */
  onPerson: { min: 10, max: 30 },
  /** Next flower or perch: this near, at most this far (m); further afield if none. */
  nextSpot: { min: 1, max: 6, afield: 15 },
  /** A dragonfly darts out after prey this often, this far out and up (m). */
  dartChance: 0.35,
  dart: { out: { min: 1, max: 2.5 }, up: { min: 0.3, max: 1.2 } },
  /** Fleeing, it settles this far away (m), looking at this many spots. */
  flee: { min: 5, max: 15, choices: 8 },
  /** After a scare it stays wary at this level, extra wary for this long (s). */
  afterFlee: 0.4,
  scared: { min: 30, max: 60 },
} as const;

/**
 * Catching: cupped hands reach this far out round the body and this high
 * (m); a calm insect still dodges by its species, a wary one more often.
 * A held insect struggles free after `hold` seconds. A failed grab alarms
 * insects within `nearby` by `alarmNearby`.
 */
export const CATCH = {
  reach: 1.1,
  highest: 2.1,
  hold: 60,
  nearby: 3,
  alarmNearby: 0.3,
} as const;

/** Heights of each body socket above the floor for each posture (m). */
const SOCKET_HEIGHT: Record<Posture, Record<PersonSocket, number>> = {
  standing: {
    head: 1.7,
    'shoulder-left': 1.45,
    'shoulder-right': 1.45,
    back: 1.25,
  },
  seated: {
    head: 1.25,
    'shoulder-left': 1.0,
    'shoulder-right': 1.0,
    back: 0.85,
  },
  floor: {
    head: 0.9,
    'shoulder-left': 0.68,
    'shoulder-right': 0.68,
    back: 0.55,
  },
};
/** Shoulders sit this far to the side, the back this far behind the middle (m). */
const SHOULDER_OUT = 0.19;
const BACK_BEHIND = 0.13;

const between = (random: () => number, range: { min: number; max: number }) =>
  range.min + (range.max - range.min) * random();
const pick = <T>(random: () => number, list: readonly T[]): T | undefined =>
  list[Math.floor(random() * list.length)];
const newSeed = (random: () => number) => Math.floor(random() * 2 ** 31);
const horizontal = (a: InsectPoint, b: { x: number; z: number }) =>
  Math.hypot(a.x - b.x, a.z - b.z);

/** Where on a person a socket is, in the world. */
export function socketPoint(
  person: BrainPerson,
  socket: PersonSocket,
): InsectPoint {
  const height = SOCKET_HEIGHT[person.posture][socket];
  // Their left: up crossed with the way they face (facing +x, left is -z).
  const leftX = Math.sin(person.facing);
  const leftZ = -Math.cos(person.facing);
  const side =
    socket === 'shoulder-left'
      ? SHOULDER_OUT
      : socket === 'shoulder-right'
        ? -SHOULDER_OUT
        : 0;
  const behind = socket === 'back' ? BACK_BEHIND : 0;
  return {
    x: person.x + leftX * side - Math.cos(person.facing) * behind,
    y: person.y + height,
    z: person.z + leftZ * side - Math.sin(person.facing) * behind,
  };
}

/** The insect without what belongs to one segment: a person, a dart, a look. */
function plain(insect: InsectBody): InsectBody {
  const body = { ...insect };
  delete body.person;
  delete body.socket;
  delete body.returning;
  delete body.look;
  return body;
}

/** Start a flight from where it is now to `to`. */
function flyTo(
  insect: InsectBody,
  to: InsectPoint,
  context: BrainContext,
  state: 'flying' | 'fleeing',
  changes: Partial<InsectBody> = {},
): InsectBody {
  const from = insect.to;
  const seconds = flightSeconds(insect.species, from, to, state === 'fleeing');
  return {
    ...plain(insect),
    state,
    seed: newSeed(context.random),
    from: { ...from },
    to: { ...to },
    start: context.clock,
    end: context.clock + seconds,
    heading: Math.atan2(to.z - from.z, to.x - from.x),
    ...changes,
  };
}

/** Settle at `to` for a rest of its species' length. */
function rest(insect: InsectBody, context: BrainContext): InsectBody {
  return {
    ...plain(insect),
    state: 'resting',
    from: { ...insect.to },
    start: context.clock,
    end:
      context.clock +
      between(context.random, INSECT_SPECIES[insect.species].rest),
  };
}

/** A flower or perch of its kind to go to next, nearby by preference. */
function nextSpot(
  insect: InsectBody,
  context: BrainContext,
): InsectSpot | undefined {
  const { kind } = INSECT_SPECIES[insect.species];
  const { min, max, afield } = BRAIN.nextSpot;
  const away = (spot: InsectSpot) => horizontal(insect.to, spot) >= min;
  const near = context.habitat.near(insect.to, max, kind).filter(away);
  return (
    pick(context.random, near) ??
    pick(
      context.random,
      context.habitat.near(insect.to, afield, kind).filter(away),
    )
  );
}

/** Someone still long enough, near enough, to land on (by chance). */
function personToLand(
  insect: InsectBody,
  context: BrainContext,
): BrainPerson | undefined {
  const still = context.people.filter(
    (person) =>
      person.stillFor >= BRAIN.stillToLand &&
      person.hosting < BRAIN.perPerson &&
      horizontal(insect.to, person) <= BRAIN.landReach,
  );
  if (still.length === 0 || context.random() >= BRAIN.landChance)
    return undefined;
  return pick(context.random, still);
}

/**
 * Off in fright: to a spot of its kind 5–15 m away, the one furthest from
 * whoever scared it, then calmer but extra wary for a while.
 */
export function flee(
  insect: InsectBody,
  context: BrainContext,
  threat: { x: number; z: number },
): InsectBody {
  const { kind } = INSECT_SPECIES[insect.species];
  const ring = context.habitat
    .near(insect.to, BRAIN.flee.max, kind)
    .filter((spot) => horizontal(insect.to, spot) >= BRAIN.flee.min);
  let best: InsectSpot | undefined;
  for (let choice = 0; choice < BRAIN.flee.choices; choice += 1) {
    const spot = pick(context.random, ring);
    if (spot && (!best || horizontal(spot, threat) > horizontal(best, threat)))
      best = spot;
  }
  // Nowhere of its kind near: straight away from the threat, high up.
  const away = Math.atan2(insect.to.z - threat.z, insect.to.x - threat.x);
  const target = best ?? {
    x: insect.to.x + Math.cos(away) * BRAIN.flee.max,
    y: insect.to.y + 1,
    z: insect.to.z + Math.sin(away) * BRAIN.flee.max,
  };
  return flyTo(insect, target, context, 'fleeing', {
    home: best ? { x: best.x, y: best.y, z: best.z } : insect.home,
    wary: BRAIN.afterFlee,
    scaredUntil: context.clock + between(context.random, BRAIN.scared),
  });
}

/** Leave a person: calmly when its time is up, in fright if they moved. */
function leavePerson(insect: InsectBody, context: BrainContext): InsectBody {
  const spot = nextSpot(insect, context);
  return spot
    ? flyTo(insect, spot, context, 'flying', { home: { ...spot } })
    : flee(insect, context, insect.to);
}

/** A dragonfly darts out after prey and comes back to its perch. */
function dart(insect: InsectBody, context: BrainContext): InsectBody {
  const angle = 2 * Math.PI * context.random();
  const out = between(context.random, BRAIN.dart.out);
  return flyTo(
    insect,
    {
      x: insect.home.x + Math.cos(angle) * out,
      y: insect.home.y + between(context.random, BRAIN.dart.up),
      z: insect.home.z + Math.sin(angle) * out,
    },
    context,
    'flying',
    { returning: true },
  );
}

/**
 * What an insect does when its current segment is over (clock ≥ end): rest
 * after a flight, move on after a rest, land on a still person, go back to
 * its perch after a dart, leave a person when its time is up.
 */
export function decide(insect: InsectBody, context: BrainContext): InsectBody {
  const species = INSECT_SPECIES[insect.species];
  switch (insect.state) {
    case 'held':
      return insect;
    case 'on-person':
      return leavePerson(insect, context);
    case 'fleeing':
      return rest(insect, context);
    case 'flying': {
      if (insect.returning)
        return flyTo(insect, insect.home, context, 'flying');
      if (!insect.person || !insect.socket) return rest(insect, context);
      const person = context.people.find((each) => each.id === insect.person);
      // They moved, or left, while it came in: it veers off.
      if (!person || person.stillFor < BRAIN.stillToLand)
        return leavePerson(insect, context);
      return {
        ...insect,
        state: 'on-person',
        from: socketPoint(person, insect.socket),
        to: socketPoint(person, insect.socket),
        start: context.clock,
        end: context.clock + between(context.random, BRAIN.onPerson),
      };
    }
    case 'resting': {
      const person = personToLand(insect, context);
      if (person) {
        const socket = pick(context.random, personSockets) ?? 'head';
        return flyTo(insect, socketPoint(person, socket), context, 'flying', {
          person: person.id,
          socket,
        });
      }
      if (species.kind === 'dragonfly' && context.random() < BRAIN.dartChance)
        return dart(insect, context);
      const spot = nextSpot(insect, context);
      return spot
        ? flyTo(insect, spot, context, 'flying', { home: { ...spot } })
        : rest(insect, context);
    }
  }
}

/** A person an insect sits on moved: it leaves at once, startled. */
export function startle(insect: InsectBody, context: BrainContext): InsectBody {
  return flee(insect, context, insect.to);
}
