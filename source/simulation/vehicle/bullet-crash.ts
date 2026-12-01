import {
  aboard,
  type CrashBody,
  type CrashPart,
  type CrashSeat,
} from '../crash.js';
import type {
  CrashCircle,
  TwoWheelerCrashSpec,
} from './kit/two-wheeler-crash.js';
import { BULLET, BULLET_FOOTPRINT } from './specs/bullet.js';
import type { Bullet } from '../motorcycle.js';

/**
 * The Bullet's crashes (its `crash` stage, moved unchanged from motorcycle.ts onto the shared two-wheeler crash glue:
 * kit/two-wheeler-crash.ts): a tube frame and its forks (stiffer than the Chetak's body, the crash guards taking a
 * side), open, the engine low in the frame; the parts that break where they are; the rider and a pillion (astride or
 * side-saddle). Down on its side its engine guard, footrest and tank's flank on that side dent and scrape. Only types
 * come from motorcycle.ts (erased), so there is no import cycle with it.
 */
export const BULLET_CRASH_PARTS: readonly CrashPart[] = [
  {
    id: 'headlamp',
    along: 0.85,
    across: 0,
    height: 1.05,
    reach: 0.1,
    breaks: 3,
  },
  {
    id: 'handlebar',
    along: 0.6,
    across: 0,
    height: 1.05,
    reach: 0.4,
    breaks: 5,
  },
  { id: 'forks', along: 0.78, across: 0, height: 0.6, reach: 0.3, breaks: 5 },
  {
    id: 'wheel-front',
    along: 0.72,
    across: 0,
    height: 0.33,
    reach: 0.25,
    breaks: 4,
  },
  {
    id: 'crash-guard-left',
    along: 0.35,
    across: -0.35,
    height: 0.5,
    reach: 0.12,
    breaks: 4.5,
  },
  {
    id: 'crash-guard-right',
    along: 0.35,
    across: 0.35,
    height: 0.5,
    reach: 0.12,
    breaks: 4.5,
  },
  { id: 'tank', along: 0.2, across: 0, height: 0.95, reach: 0.22, breaks: 6 },
  {
    id: 'tail-lamp',
    along: -1.0,
    across: 0,
    height: 0.8,
    reach: 0.06,
    breaks: 2.5,
  },
];
export const BULLET_CRASH_SEATS: readonly CrashSeat[] = [
  { along: -0.1, across: 0, height: 0.8, facing: 'astride', holding: true },
  { along: -0.5, across: 0, height: 0.85, facing: 'astride', holding: true },
];

export function bulletCrashBody(
  bullet: Pick<Bullet, 'rider' | 'pillion' | 'goods'>,
): CrashBody {
  return {
    mass:
      BULLET.mass +
      (bullet.rider ? BULLET.person : 0) +
      (bullet.pillion !== 'none' ? BULLET.person : 0) +
      bullet.goods,
    stiffness: { front: 0.4e6, rear: 0.35e6, side: 0.25e6 },
    open: true,
    engine: 'under',
    parts: BULLET_CRASH_PARTS,
  };
}

/** Those on it now, the thrown ones gone: the rider, the pillion (side-saddle faces across). */
export function bulletCrashSeats(
  bullet: Pick<Bullet, 'rider' | 'pillion' | 'thrown'>,
): {
  seats: CrashSeat[];
  index: number[];
} {
  const places = BULLET_CRASH_SEATS.map(
    (seat, k): CrashSeat =>
      k === 1 && bullet.pillion === 'side-saddle'
        ? { ...seat, facing: 'across' }
        : seat,
  );
  return aboard(bullet, [bullet.rider, bullet.pillion !== 'none'], places);
}

/** Its circles for knocks (people; all, with no contact world): the front wheel and guard, the rear and boxes. */
export function bulletCircles(
  bullet: Pick<Bullet, 'x' | 'z' | 'heading'>,
): CrashCircle[] {
  const along = BULLET.length / 2 - 0.35;
  const c = Math.cos(bullet.heading);
  const s = Math.sin(bullet.heading);
  return [
    { x: bullet.x + c * along, z: bullet.z - s * along, r: 0.35, end: 'front' },
    { x: bullet.x - c * along, z: bullet.z + s * along, r: 0.35, end: 'rear' },
  ];
}

/** Its crashes on the shared glue: down (a fall, a wash-out, its side stand dug in), knocked. */
export const BULLET_CRASH: TwoWheelerCrashSpec<Bullet> = {
  body: bulletCrashBody,
  seats: bulletCrashSeats,
  circles: bulletCircles,
  footprint: BULLET_FOOTPRINT,
  falls: ['fell', 'washed-out', 'side-stand-dug-in'],
  spillAbove: 0.5,
  scrapes: [
    [0.35, 0.43],
    [0.05, 0.85],
    [-0.55, 0.6],
  ],
  scrapeAcross: BULLET.width / 2 - 0.05,
  knockHeight: { person: 0.7, other: 0.5 },
  wheelRadius: BULLET.wheelRadius,
};
