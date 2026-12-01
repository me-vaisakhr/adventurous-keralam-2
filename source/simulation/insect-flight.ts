import type { InsectPoint, InsectSpeciesId } from '@ak/contracts';
import { INSECT_SPECIES } from './insect-species.js';
import { waterlineUnder } from './water-bodies.js';

/** One flight from spot to spot, timed on the insect clock (s). */
export interface FlightSegment {
  species: InsectSpeciesId;
  seed: number;
  from: InsectPoint;
  to: InsectPoint;
  start: number;
  end: number;
}

/** No flight is quicker than this (s). */
const SHORTEST_FLIGHT = 0.4;
/** A flight arcs up by this share of its length, at most `ARC_HIGHEST` (m). */
const ARC_SHARE = 0.12;
const ARC_HIGHEST = 0.6;
/** Side-to-side wanders and bobs per metre flown, so long flights weave more. */
const WANDERS_PER_METRE = 0.6;
const BOBS_PER_METRE = 1.1;
/** The two wander waves, mixed in these shares. */
const MAIN_WAVE = 0.65;
const SECOND_WAVE = 0.35;
const SECOND_WAVE_RATE = 2.3;

/** A stable number in [0, 1) from a seed and a salt (the same everywhere). */
export function seedShare(seed: number, salt: number): number {
  let state = Math.imul(seed ^ Math.imul(salt, 0x9e3779b1), 0x85ebca6b);
  state = Math.imul(state ^ (state >>> 13), 0xc2b2ae35);
  return ((state ^ (state >>> 16)) >>> 0) / 4294967296;
}

/**
 * A dragonfly's flight: straight runs that speed up and stop short, and on
 * a longer way one turn, where it hovers and swings round before darting on.
 */
const DART = {
  /** Flights longer than this turn once on the way, hovering at the turn (m). */
  turnFrom: 1.5,
  /** The turn lies between these shares of the way along. */
  turnAlong: { min: 0.35, max: 0.65 },
  /** The turn lies at most this share of the way off to one side (and no further than the species wobbles). */
  turnAside: 0.3,
  /** The turn lies up to this much higher than the straight way (m). */
  turnRise: 0.3,
  /** This share of a turning flight is spent hovering at the turn. */
  hover: 0.3,
  /** Each run speeds up, and slows down, over this share of it. */
  ramp: 0.15,
  /** Hovering, it bobs this many times a second. */
  bobRate: 3,
} as const;
/** A fluttering insect's heading is taken from where it is this soon after (s). */
const HEADING_LOOK = 0.05;
const SALT_DART = { along: 4, aside: 5, rise: 6, dip: 7 } as const;
/**
 * Over water, a dragonfly's hover is often a dip instead: it drops to touch
 * the surface (laying an egg) and rises again. This share of its hovers over
 * water dip, touching this close above the surface (m).
 */
export const DIP = { chance: 0.4, above: 0.01 } as const;

const smooth = (share: number) => share * share * (3 - 2 * share);

/** Share of a run covered at `share` of its time: quick to full speed, a short stop. */
function ramped(share: number): number {
  const { ramp } = DART;
  const top = 1 / (1 - ramp);
  if (share < ramp) return (0.5 * top * share * share) / ramp;
  if (share > 1 - ramp) return 1 - (0.5 * top * (1 - share) ** 2) / ramp;
  return top * (share - ramp / 2);
}

const lerpPoint = (a: InsectPoint, b: InsectPoint, share: number) => ({
  x: a.x + (b.x - a.x) * share,
  y: a.y + (b.y - a.y) * share,
  z: a.z + (b.z - a.z) * share,
});
const headingOf = (a: InsectPoint, b: InsectPoint) =>
  Math.atan2(b.z - a.z, b.x - a.x);
const shareOf = (segment: FlightSegment, time: number) => {
  const length = segment.end - segment.start;
  return length > 0
    ? Math.min(1, Math.max(0, (time - segment.start) / length))
    : 1;
};

/** Where a darting flight turns and hovers, if the way is long enough to turn. */
function dartTurn(segment: FlightSegment): InsectPoint | undefined {
  const { from, to, seed } = segment;
  const dx = to.x - from.x;
  const dz = to.z - from.z;
  const ground = Math.hypot(dx, dz);
  if (Math.hypot(ground, to.y - from.y) < DART.turnFrom) return undefined;
  const { min, max } = DART.turnAlong;
  const along = lerpPoint(
    from,
    to,
    min + (max - min) * seedShare(seed, SALT_DART.along),
  );
  const reach = Math.min(
    INSECT_SPECIES[segment.species].wobble,
    ground * DART.turnAside,
  );
  const aside = reach * (2 * seedShare(seed, SALT_DART.aside) - 1);
  const rise = DART.turnRise * seedShare(seed, SALT_DART.rise);
  return {
    x: along.x + (ground > 0 ? (-dz / ground) * aside : 0),
    y: along.y + rise,
    z: along.z + (ground > 0 ? (dx / ground) * aside : 0),
  };
}

/** The water a dart's hover dips to, if it is over water and this flight dips. */
function dipSurface(
  segment: FlightSegment,
  turn: InsectPoint,
): number | undefined {
  if (seedShare(segment.seed, SALT_DART.dip) >= DIP.chance) return undefined;
  const surface = waterlineUnder(turn);
  return surface !== undefined && surface < turn.y ? surface : undefined;
}

/**
 * Where and when a flight touches the water, if it dips: the bottom of its
 * hover, for the water's rings.
 */
export function flightDip(
  segment: FlightSegment,
): { x: number; z: number; time: number } | undefined {
  if (INSECT_SPECIES[segment.species].flight !== 'dart') return undefined;
  const turn = dartTurn(segment);
  if (!turn || dipSurface(segment, turn) === undefined) return undefined;
  return {
    x: turn.x,
    z: turn.z,
    time:
      segment.start +
      (segment.end - segment.start) * (DART_RUN + DART.hover / 2),
  };
}

/** The parts of a darting flight: run out, hover, run on (shares of its time). */
const DART_RUN = (1 - DART.hover) / 2;

function dartPoint(segment: FlightSegment, time: number): InsectPoint {
  const { from, to } = segment;
  const share = shareOf(segment, time);
  const turn = dartTurn(segment);
  if (!turn) return lerpPoint(from, to, ramped(share));
  if (share < DART_RUN) return lerpPoint(from, turn, ramped(share / DART_RUN));
  if (share > 1 - DART_RUN)
    return lerpPoint(turn, to, ramped((share - 1 + DART_RUN) / DART_RUN));
  const hovered = (share - DART_RUN) / DART.hover;
  const settle = Math.sin(Math.PI * hovered);
  const surface = dipSurface(segment, turn);
  if (surface !== undefined)
    return { ...turn, y: turn.y + (surface + DIP.above - turn.y) * settle };
  const bob =
    INSECT_SPECIES[segment.species].bob *
    settle *
    Math.sin(2 * Math.PI * DART.bobRate * (time - segment.start));
  return { ...turn, y: turn.y + bob };
}

function flutterPoint(segment: FlightSegment, time: number): InsectPoint {
  const { from, to, seed } = segment;
  const share = shareOf(segment, time);
  const species = INSECT_SPECIES[segment.species];
  const dx = to.x - from.x;
  const dz = to.z - from.z;
  const ground = Math.hypot(dx, dz);
  const distance = Math.hypot(ground, to.y - from.y);
  const eased = smooth(share);
  // Weave fades in and out: sin is 0 at both ends and its square has no kink.
  const taper = Math.sin(Math.PI * share) ** 2;
  const wanders = Math.max(1, Math.round(distance * WANDERS_PER_METRE));
  const bobs = Math.max(1, Math.round(distance * BOBS_PER_METRE));
  const phase = 2 * Math.PI * seedShare(seed, 1);
  const across =
    species.wobble *
    taper *
    (MAIN_WAVE * Math.sin(2 * Math.PI * wanders * share + phase) +
      SECOND_WAVE *
        Math.sin(
          2 * Math.PI * wanders * SECOND_WAVE_RATE * share +
            2 * Math.PI * seedShare(seed, 2),
        ));
  const up =
    Math.min(ARC_HIGHEST, distance * ARC_SHARE) * Math.sin(Math.PI * share) +
    species.bob *
      taper *
      Math.sin(2 * Math.PI * bobs * share + 2 * Math.PI * seedShare(seed, 3));
  // Sideways is square to the way flown, on the ground.
  const sideX = ground > 0 ? -dz / ground : 0;
  const sideZ = ground > 0 ? dx / ground : 0;
  return {
    x: from.x + dx * eased + sideX * across,
    y: from.y + (to.y - from.y) * eased + Math.max(0, up),
    z: from.z + dz * eased + sideZ * across,
  };
}

/**
 * Where an insect is at `time` along a flight, by its species' way of
 * flying: a butterfly eases from spot to spot, arcing up a little and
 * weaving side to side and up and down, the weave fading to nothing at
 * both ends so it lands exactly; a dragonfly darts straight, and on a
 * longer way stops once to hover and turn.
 */
export function flightPoint(segment: FlightSegment, time: number): InsectPoint {
  const share = shareOf(segment, time);
  if (share <= 0) return { ...segment.from };
  if (share >= 1) return { ...segment.to };
  return INSECT_SPECIES[segment.species].flight === 'dart'
    ? dartPoint(segment, time)
    : flutterPoint(segment, time);
}

/**
 * The way an insect faces at `time` along a flight (rad, from +x towards
 * +z): a dragonfly holds each run's line and swings round while it hovers;
 * a butterfly faces where it is going next.
 */
export function flightHeading(segment: FlightSegment, time: number): number {
  const { from, to } = segment;
  if (INSECT_SPECIES[segment.species].flight === 'flutter') {
    const here = flightPoint(segment, time);
    const ahead = flightPoint(segment, time + HEADING_LOOK);
    return headingOf(here, ahead);
  }
  const turn = dartTurn(segment);
  if (!turn) return headingOf(from, to);
  const share = shareOf(segment, time);
  const out = headingOf(from, turn);
  if (share < DART_RUN) return out;
  const on = headingOf(turn, to);
  if (share > 1 - DART_RUN) return on;
  const swing = Math.atan2(Math.sin(on - out), Math.cos(on - out));
  return out + swing * smooth((share - DART_RUN) / DART.hover);
}

/** How long a species takes to fly between two spots (s), cruising or fleeing. */
export function flightSeconds(
  species: InsectSpeciesId,
  from: InsectPoint,
  to: InsectPoint,
  fleeing: boolean,
): number {
  const { speed, fleeSpeed } = INSECT_SPECIES[species];
  const distance = Math.hypot(to.x - from.x, to.y - from.y, to.z - from.z);
  return Math.max(SHORTEST_FLIGHT, distance / (fleeing ? fleeSpeed : speed));
}
