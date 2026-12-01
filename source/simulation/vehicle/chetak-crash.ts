import {
  aboard,
  type CrashBody,
  type CrashPart,
  type CrashSeat,
} from '../crash.js';
import type { TwoWheelerCrashSpec } from './kit/two-wheeler-crash.js';
import { CHETAK, CHETAK_FOOTPRINT } from './specs/chetak.js';
import type { Scooter } from '../scooter.js';

/**
 * The Chetak's crashes (its `crash` stage, moved unchanged from scooter.ts, now on the shared two-wheeler crash glue:
 * kit/two-wheeler-crash.ts): down on its side it scrapes its cowl and
 * legshield, past about 15 km/h bending its bars, and its people come off onto the road (crash.ts's spill); knocked
 * into a wall, a tree or a person it dents where it hit, breaks what is there, throws its people over the front or off
 * and goes over. A pressed-steel body (its legshield the front, soft), open, the engine at the back; the rider astride
 * holding the bars, a pillion astride or side-saddle, a child standing on the floor ahead of the rider. Only types come
 * from scooter.ts (erased), so there is no import cycle with it.
 */

export const SCOOTER_CRASH_PARTS: readonly CrashPart[] = [
  {
    id: 'headlamp',
    along: 0.62,
    across: 0,
    height: 1.0,
    reach: 0.08,
    breaks: 3,
  },
  {
    id: 'handlebar',
    along: 0.55,
    across: 0,
    height: 0.95,
    reach: 0.35,
    breaks: 4.5,
  },
  {
    id: 'wheel-front',
    along: 0.62,
    across: 0,
    height: 0.2,
    reach: 0.2,
    breaks: 3.5,
  },
  {
    id: 'legshield',
    along: 0.45,
    across: 0,
    height: 0.6,
    reach: 0.35,
    breaks: 5,
  },
  {
    id: 'tail-lamp',
    along: -0.82,
    across: 0,
    height: 0.72,
    reach: 0.06,
    breaks: 2.5,
  },
  {
    id: 'fuel-tank',
    along: -0.3,
    across: 0,
    height: 0.7,
    reach: 0.15,
    breaks: 8,
  },
];
export const SCOOTER_CRASH_SEATS: readonly CrashSeat[] = [
  { along: -0.05, across: 0, height: 0.75, facing: 'astride', holding: true },
  { along: -0.45, across: 0, height: 0.78, facing: 'astride', holding: true },
  { along: 0.3, across: 0, height: 0.5, facing: 'forward', holding: true },
];

export function scooterCrashBody(
  scooter: Pick<Scooter, 'rider' | 'pillion' | 'child' | 'goods'>,
): CrashBody {
  return {
    mass:
      CHETAK.mass +
      (scooter.rider ? CHETAK.person : 0) +
      (scooter.pillion !== 'none' ? CHETAK.person : 0) +
      (scooter.child ? CHETAK.person / 3 : 0) +
      scooter.goods,
    stiffness: { front: 0.25e6, rear: 0.3e6, side: 0.15e6 },
    open: true,
    engine: 'rear',
    parts: SCOOTER_CRASH_PARTS,
  };
}

/** Those on it now, the thrown ones gone: the rider, the pillion (side-saddle faces across), a child. */
export function scooterCrashSeats(
  scooter: Pick<Scooter, 'rider' | 'pillion' | 'child' | 'thrown'>,
): {
  seats: CrashSeat[];
  index: number[];
} {
  const places = SCOOTER_CRASH_SEATS.map(
    (seat, k): CrashSeat =>
      k === 1 && scooter.pillion === 'side-saddle'
        ? { ...seat, facing: 'across' }
        : seat,
  );
  return aboard(
    scooter,
    [scooter.rider, scooter.pillion !== 'none', scooter.child],
    places,
  );
}

/** Its circles for knocks (people; everything, with no contact world): the legshield and wheel, the cowls, the rear. */
export function scooterCircles(
  scooter: Pick<Scooter, 'x' | 'z' | 'heading'>,
): { x: number; z: number; r: number; end: 'front' | 'rear' }[] {
  const along = CHETAK.length / 2 - 0.3;
  const c = Math.cos(scooter.heading);
  const s = Math.sin(scooter.heading);
  return [
    {
      x: scooter.x + c * along,
      z: scooter.z - s * along,
      r: 0.3,
      end: 'front',
    },
    {
      x: scooter.x - c * along,
      z: scooter.z + s * along,
      r: 0.32,
      end: 'rear',
    },
  ];
}

/** Its crashes on the shared two-wheeler crash glue (kit/two-wheeler-crash.ts). */
export const CHETAK_CRASH: TwoWheelerCrashSpec<Scooter> = {
  body: scooterCrashBody,
  seats: scooterCrashSeats,
  circles: scooterCircles,
  footprint: CHETAK_FOOTPRINT,
  falls: ['fell', 'washed-out'],
  // Down on its side: the cowl and the legshield's edge on that side dent and scrape.
  scrapes: [
    [-0.45, 0.32],
    [0.55, 0.55],
  ],
  scrapeAcross: CHETAK.width / 2,
  knockHeight: { person: 0.7, other: 0.45 },
  wheelRadius: CHETAK.wheelRadius,
};
