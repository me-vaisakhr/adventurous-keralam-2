import {
  crashRandom,
  recordCrash,
  spill,
  type CrashBody,
  type CrashOutcome,
  type CrashRecord,
  type CrashReport,
  type CrashSeat,
} from '../../crash.js';
import { lyingFootprint, type Footprint } from '../../contact/footprint.js';
import { strikeBody, type BodyDamage } from '../../dents.js';
import type { Obstacle } from '../obstacles.js';
import {
  strikeObstacles,
  type StrikeCircle,
  type StrikeFrame,
  type StrikeWorld,
} from './crash.js';
import { clamp } from '../units.js';
import type { FrameAfter, StageAfter } from './definition.js';
import type { TwoWheelerTypes } from './two-wheeler.js';

/**
 * A two-wheeler's crashes (its `crash` stage; the Chetak's and the Bullet's glue were one copy, moved here unchanged):
 * down on its side this frame it scrapes and dents where it lies, past about 15 km/h bending its bars, and its people
 * come off onto the road (crash.ts's spill); knocked into a wall, a tree or a person it dents where it hit, breaks
 * what is there, throws its people over the front or off and goes over. Each vehicle gives its crash body, its seats
 * as they are now, its circles for knocks and where it scrapes.
 */

/** What a crash reads and changes of a two-wheeler. */
export interface CrashingTwoWheeler extends CrashRecord {
  events: string[];
  x: number;
  z: number;
  heading: number;
  speed: number;
  wheelSpin: number;
  fallen: boolean;
  fallenTo: number;
  rider: boolean;
  odometer: number;
  body: BodyDamage;
  damage: number;
  lamp: 'ok' | 'dim' | 'blown';
  engine: 'stopped' | 'running' | 'seized';
  bars: { twist: number; left: number; right: number };
}

/** A circle round one end for knocks (m). */
export interface CrashCircle extends StrikeCircle {
  end: 'front' | 'rear';
}

export interface TwoWheelerCrashSpec<V extends CrashingTwoWheeler> {
  /** Its crash body (crash.ts) with who and what it carries; those on it now (the thrown gone) and their seats' indices. */
  body(vehicle: V): CrashBody;
  seats(vehicle: V): { seats: CrashSeat[]; index: number[] };
  /** Its circles for knocks (people, and everything with no contact world). */
  circles(vehicle: V): readonly CrashCircle[];
  /** Its footprint standing (its definition's): down on its side it is a low box lying that way (`lyingFootprint`). */
  footprint?: Footprint;
  /** The events that mean it went down this frame (a fall, a wash-out, a stand that dug in). */
  falls: readonly string[];
  /** Its people come off only faster than this (m/s); always, when absent. */
  spillAbove?: number;
  /** Down on its side it strikes the ground at these places (m: along, up), this far across from its middle (m). */
  scrapes: readonly (readonly [number, number])[];
  scrapeAcross: number;
  /** A knock's height (m) against a person, and against anything else. */
  knockHeight: { person: number; other: number };
  /** Its wheel's radius (m): knocked back, the wheel turns with it. */
  wheelRadius: number;
}

/** The speed (m/s) a fall must be faster than to bend the bars. */
const BEND_FROM = 4;
/** A scrape strikes at least this hard (m/s). */
const SCRAPE_FROM = 1.5;
/** Down hard, the lamp's filament is shaken dim past this (m/s). */
const DIMS_FROM = 4;
/** A fall's damage (share). */
const FALL_DAMAGE = 0.15;

/** The `crash` stage for a two-wheeler: fallen this frame (from the speed it began the frame at), then its knocks. */
export function twoWheelerCrash<
  T extends TwoWheelerTypes & {
    vehicle: CrashingTwoWheeler;
    world: StrikeWorld;
  },
>(spec: TwoWheelerCrashSpec<T['vehicle']>): StageAfter<T> {
  return ({ car, next, world, total }: FrameAfter<T>) =>
    crashTwoWheeler(spec, next, car.speed, world.obstacles, {
      contact: world.contact,
      from: car,
      total,
    });
}

/**
 * Fallen or washed out this frame (from `speed`, m/s, as the frame began), it scrapes down and its people come off;
 * then whatever it runs into in the world. Mutates `next`.
 */
export function crashTwoWheeler<V extends CrashingTwoWheeler>(
  spec: TwoWheelerCrashSpec<V>,
  next: V,
  speed: number,
  obstacles: readonly Obstacle[],
  frame?: StrikeFrame,
): void {
  if (spec.falls.some((event) => next.events.includes(event))) {
    scrapeDown(spec, next, speed);
    const outcome = spillAboard(
      next,
      () => spec.body(next),
      spec.seats(next),
      speed,
      next.fallenTo || 1,
      spec.spillAbove,
    );
    if (outcome) takeOutcome(next, outcome);
  }
  knock(spec, next, obstacles, frame);
}

/** What a spill reads and keeps of a single-track machine: its crash record, and its crashes and distance for the seed. */
export interface Spilling extends CrashRecord {
  odometer: number;
}

/**
 * Down with its people on it (crash.ts): they come off onto the road toward `side` (its lean's sign: + its left), hurt
 * by how fast it was going (`speed`, m/s, as the frame began), only faster than `spillAbove` when given. Kept on its
 * crash record; the outcome, if anyone came off (the two-wheelers' fall glue, and the bicycle's).
 */
export function spillAboard(
  next: Spilling,
  body: () => CrashBody,
  people: { seats: CrashSeat[]; index: number[] },
  speed: number,
  side: number,
  spillAbove?: number,
): CrashOutcome | undefined {
  if (
    !people.seats.length ||
    !(spillAbove === undefined || Math.abs(speed) > spillAbove)
  )
    return undefined;
  const outcome = spill(
    body(),
    side > 0 ? 1 : -1,
    Math.abs(speed),
    people.seats,
    crashRandom(next.crashes * 7919 + Math.round(next.odometer * 97)),
  );
  const report: Omit<CrashReport, keyof CrashOutcome> = {
    with: 'ground',
    kmh: Math.abs(speed) * 3.6,
    into: { along: 0, across: -side },
    seats: people.index,
  };
  recordCrash(next, outcome, report);
  return outcome;
}

/** What a crash already on its record does to it: its lamp, a stall. */
function takeOutcome(next: CrashingTwoWheeler, outcome: CrashOutcome): void {
  if (outcome.broken.includes('headlamp')) next.lamp = 'blown';
  if (outcome.stalls && next.engine === 'running') next.engine = 'stopped';
  next.events.push('crash');
}

/**
 * Down on its side: what sticks out on that side dents and scrapes. Down hard (past about 15 km/h) it rolls on as it
 * slides: the grip's end on that side digs in and is bent back and up, twisting the bars round (that grip pushed back).
 */
function scrapeDown<V extends CrashingTwoWheeler>(
  spec: TwoWheelerCrashSpec<V>,
  next: V,
  speed: number,
): void {
  const side = next.fallenTo || 1;
  for (const [along, height] of spec.scrapes)
    next.body = strikeBody(next.body, {
      speed: Math.max(SCRAPE_FROM, Math.abs(speed)),
      along,
      across: side * spec.scrapeAcross,
      height,
      end: 'sides',
      what: 'ground',
    });
  next.damage = Math.min(1, next.damage + FALL_DAMAGE);
  if (Math.abs(speed) > DIMS_FROM && next.lamp === 'ok') next.lamp = 'dim';
  const hard = Math.abs(speed) - BEND_FROM;
  if (hard > 0) {
    const bend = Math.min(0.35, hard * 0.05);
    const arm = side < 0 ? 'left' : 'right';
    next.bars = {
      ...next.bars,
      [arm]: Math.min(0.5, next.bars[arm] + bend),
      twist: clamp(next.bars.twist - side * bend * 0.5, -0.25, 0.25),
    };
    next.events.push('bars-bent');
  }
}

/**
 * Into a wall, a tree or a person (kit/crash.ts; through the contact world when it has one, upright a thin outline, down
 * a low box sliding on its side): dented where it hit, its lamp and a stall, thrown over if its rider is.
 */
function knock<V extends CrashingTwoWheeler>(
  spec: TwoWheelerCrashSpec<V>,
  next: V,
  obstacles: readonly Obstacle[],
  frame: StrikeFrame | undefined,
): void {
  const standing = spec.footprint;
  strikeObstacles<V, TwoWheelerCrashSpec<V>>(
    {
      circles: spec.circles,
      ...(standing
        ? {
            footprint: (vehicle: V) =>
              vehicle.fallen
                ? lyingFootprint(standing, vehicle.fallenTo || 1)
                : standing,
          }
        : {}),
      height: spec.knockHeight,
      dents: (vehicle) => vehicle,
      body: (vehicle) => spec.body(vehicle),
      seats: (vehicle) => spec.seats(vehicle),
      struck(vehicle, outcome) {
        takeOutcome(vehicle, outcome);
        vehicle.damage = Math.min(
          1,
          vehicle.damage + Math.min(1, (outcome.deltaV / 12) ** 1.5),
        );
      },
      knocked(vehicle, outcome, { into }) {
        // A knock that throws its rider off throws it over.
        if (
          outcome.occupants.some((occupant) => occupant.thrown) &&
          !vehicle.fallen &&
          vehicle.rider
        ) {
          vehicle.fallen = true;
          vehicle.fallenTo = random01(vehicle.odometer) > 0.5 ? 1 : -1;
          vehicle.events.push('thrown-off');
          scrapeDown(spec, vehicle, into);
        }
      },
      rebound: 0.3,
      rolled(vehicle) {
        vehicle.wheelSpin = vehicle.speed / spec.wheelRadius;
      },
    },
    next,
    obstacles,
    spec,
    frame,
  );
}

/** A repeatable 0–1 from a number (which side a knock throws it). */
const random01 = (seed: number) =>
  Math.abs(Math.sin(seed * 12.9898) * 43758.5453) % 1;
