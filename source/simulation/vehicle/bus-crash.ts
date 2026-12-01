import type { CrashBody, CrashPart, CrashSeat } from '../crash.js';
import type { Bus } from '../bus.js';
import { busChassisBuild } from './bus-build.js';
import { heavyCrash, heavyCrashSeats } from './kit/heavy.js';
import {
  BUS_BODY,
  BUS_DRIVER_PLACE,
  BUS_FOOTPRINT,
  BUS_SEAT_PLACES,
  BUS_VARIANTS,
} from './specs/bus.js';
import { clamp } from './units.js';

/**
 * The bus's crash glue (as the lorry's, lorry/crash.ts): who is aboard and where, its crash body and seats for
 * crash.ts, its strike through the kit (kit/crash.ts: its footprint, else its circles), and going over onto its side
 * (both the heavy kit's, kit/heavy.ts). Open doorways and barred windows: people can be thrown out. Only types come
 * from bus.ts (erased), and its chassis from bus-build.ts, so there is no import cycle.
 */

/** At most this many stand in the aisle, from the cab's back to the rear doorway. */
const STANDING = 20;
const AISLE = -0.2;
const STANDING_HEIGHT = BUS_BODY.floor + 1.0;
const AISLE_RUN = BUS_BODY.cabBack - BUS_BODY.doorways.rear.along;

/** Every place aboard in the order people fill them: the driver, the seats front to back, then standing in the aisle. */
export const BUS_PLACES: readonly {
  along: number;
  across: number;
  height: number;
}[] = [
  BUS_DRIVER_PLACE,
  ...BUS_SEAT_PLACES.map(({ along, across, height }) => ({
    along,
    across,
    height,
  })),
  ...Array.from({ length: STANDING }, (_, k) => ({
    along: BUS_BODY.cabBack - ((k + 0.5) / STANDING) * AISLE_RUN,
    across: AISLE,
    height: STANDING_HEIGHT,
  })),
];

/**
 * Who is aboard, place by place, less anyone thrown: those in `places` when the bus has them, else the first `people`
 * places (rounded, 0 to the places there are).
 */
export function busAboard(
  bus: Pick<Bus, 'people' | 'places' | 'thrown'>,
): boolean[] {
  const { places } = bus;
  if (places)
    return BUS_PLACES.map((_, k) => places[k] === true && !bus.thrown[k]);
  const people = clamp(Math.round(bus.people), 0, BUS_PLACES.length);
  return BUS_PLACES.map((_, k) => k < people && !bus.thrown[k]);
}

/** Its circles for knocks (people, and everything): three along its length. */
export function busCircles(
  bus: Pick<Bus, 'x' | 'z' | 'heading'>,
): { x: number; z: number; r: number; end: 'front' | 'rear' }[] {
  const c = Math.cos(bus.heading);
  const s = Math.sin(bus.heading);
  const r = 1.25;
  const at = (along: number, end: 'front' | 'rear') => ({
    x: bus.x + c * along,
    z: bus.z - s * along,
    r,
    end,
  });
  return [
    at(BUS_BODY.nose - r, 'front'),
    at(BUS_BODY.centre.along, 'rear'),
    at(BUS_BODY.tail + r, 'rear'),
  ];
}

// Both variants share the wheelbase and track (bus.test.ts checks both).
const AXLE = BUS_VARIANTS.ksrtc.wheelbase / 2;
const TRACK = BUS_VARIANTS.ksrtc.track / 2;

/** The parts that break where they are (m from the wheelbase's middle): estimated from the body's figures. */
export const BUS_CRASH_PARTS: readonly CrashPart[] = [
  {
    id: 'headlamp-left',
    along: BUS_BODY.nose - 0.05,
    across: -0.95,
    height: 1.1,
    reach: 0.15,
    breaks: 2.5,
  },
  {
    id: 'headlamp-right',
    along: BUS_BODY.nose - 0.05,
    across: 0.95,
    height: 1.1,
    reach: 0.15,
    breaks: 2.5,
  },
  {
    id: 'radiator',
    along: BUS_BODY.nose - 0.2,
    across: 0,
    height: 1.1,
    reach: 0.5,
    breaks: 5,
  },
  {
    id: 'steering',
    along: BUS_DRIVER_PLACE.along + 0.3,
    across: BUS_DRIVER_PLACE.across,
    height: 0.7,
    reach: 0.6,
    breaks: 8,
  },
  {
    id: 'wheel-FL',
    along: AXLE,
    across: -TRACK,
    height: 0.48,
    reach: 0.35,
    breaks: 6,
  },
  {
    id: 'wheel-FR',
    along: AXLE,
    across: TRACK,
    height: 0.48,
    reach: 0.35,
    breaks: 6,
  },
  {
    id: 'wheel-RL',
    along: -AXLE,
    across: -TRACK - 0.15,
    height: 0.48,
    reach: 0.4,
    breaks: 7,
  },
  {
    id: 'wheel-RR',
    along: -AXLE,
    across: TRACK + 0.15,
    height: 0.48,
    reach: 0.4,
    breaks: 7,
  },
  {
    id: 'fuel-filler',
    along: 0,
    across: -BUS_BODY.width / 2,
    height: 0.9,
    reach: 0.25,
    breaks: 6,
  },
  {
    id: 'tail-lamp-left',
    along: BUS_BODY.tail + 0.05,
    across: -1.1,
    height: 1.2,
    reach: 0.1,
    breaks: 2.5,
  },
  {
    id: 'tail-lamp-right',
    along: BUS_BODY.tail + 0.05,
    across: 1.1,
    height: 1.2,
    reach: 0.1,
    breaks: 2.5,
  },
];

/** The bus for crash.ts: its loaded mass, a heavy ladder frame, open doorways and barred windows, the engine in front. */
export const busCrashBody = (mass: number): CrashBody => ({
  mass,
  stiffness: { front: 3.5e6, rear: 2.5e6, side: 1.2e6 },
  open: true,
  engine: 'front',
  parts: BUS_CRASH_PARTS,
});

/** Its places for crash.ts, all facing forward: the driver holds the wheel, the seated nothing, the standing the rail. */
export const BUS_CRASH_SEATS: readonly CrashSeat[] = BUS_PLACES.map(
  (place, k): CrashSeat => ({
    ...place,
    facing: 'forward',
    holding: k === 0 || k > BUS_SEAT_PLACES.length,
  }),
);

export const busCrashSeats = heavyCrashSeats(busAboard, BUS_CRASH_SEATS);

const BUS_CRASH = heavyCrash<Bus>({
  circles: busCircles,
  footprint: BUS_FOOTPRINT,
  crashBody: busCrashBody,
  seats: busCrashSeats,
  wheelRadius: (bus) => busChassisBuild(bus.model).chassis.tyre.diameter / 2,
  side: { width: BUS_BODY.width, height: 1.8, seed: 19 },
});

/** Against walls, trees and people (kit/crash.ts). */
export const busStrike = BUS_CRASH.strike;

/** Over on its side (-1 left, +1 right) with its weight's centre `height` up: dented, worn, its people hurt or thrown. */
export const busOverturned = BUS_CRASH.overturned;
