import {
  aboard,
  crashRandom,
  overturn,
  recordCrash,
  type CrashBody,
  type CrashOutcome,
  type CrashPart,
  type CrashRecord,
  type CrashReport,
  type CrashSeat,
} from '../crash.js';
import { strikeBody } from '../dents.js';
import {
  strikeObstacles,
  type StrikeFrame,
  type StrikeSpec,
  type StrikeWorld,
} from './kit/crash.js';
import { AUTO, AUTO_FOOTPRINT } from './specs/autorickshaw.js';
import type { Autorickshaw } from '../autorickshaw.js';

/**
 * The autorickshaw's crash glue (moved unchanged from autorickshaw.ts, migrations plan phase 4): its parts and seats
 * for crash.ts, its strike (the contact world, or its circles), a blow against the world's obstacles (the `crash`
 * stage) and going over onto its side in a hard turn (the three-wheel body's `overturned`). A three-wheeler tips, it
 * does not fall: its knock is its own (the two-wheelers' crash glue is kit/two-wheeler-crash.ts). Only types come from
 * autorickshaw.ts.
 */

/** The circles it is checked against people with, and everything with no contact world: the nose, the cab, the tail. */
export function autoCircles(
  auto: Pick<Autorickshaw, 'x' | 'z' | 'heading'>,
): { x: number; z: number; r: number; end: 'front' | 'middle' | 'rear' }[] {
  const along = AUTO.length / 2 - AUTO.width / 2;
  const c = Math.cos(auto.heading);
  const s = Math.sin(auto.heading);
  const r = AUTO.width / 2;
  return [
    { x: auto.x + c * along, z: auto.z - s * along, r: r * 0.7, end: 'front' },
    { x: auto.x, z: auto.z, r, end: 'middle' },
    { x: auto.x - c * along, z: auto.z + s * along, r, end: 'rear' },
  ];
}

/**
 * The autorickshaw for crash.ts: a thin steel cab (soft to crush), open at the sides, the engine under the back
 * seat; the parts that break where they are; the driver at the bar, three on the bench (filled from the middle).
 */
export const AUTO_CRASH_PARTS: readonly CrashPart[] = [
  {
    id: 'headlamp',
    along: 1.25,
    across: 0,
    height: 0.95,
    reach: 0.12,
    breaks: 2.5,
  },
  {
    id: 'indicator-front-left',
    along: 1.25,
    across: -0.45,
    height: 0.85,
    reach: 0.05,
    breaks: 2.5,
  },
  {
    id: 'indicator-front-right',
    along: 1.25,
    across: 0.45,
    height: 0.85,
    reach: 0.05,
    breaks: 2.5,
  },
  {
    id: 'wheel-front',
    along: 1.0,
    across: 0,
    height: 0.2,
    reach: 0.25,
    breaks: 3.5,
  },
  {
    id: 'handlebar',
    along: 0.75,
    across: 0,
    height: 1.0,
    reach: 0.4,
    breaks: 6,
  },
  {
    id: 'wheel-rear-left',
    along: -1.0,
    across: -0.575,
    height: 0.2,
    reach: 0.25,
    breaks: 4,
  },
  {
    id: 'wheel-rear-right',
    along: -1.0,
    across: 0.575,
    height: 0.2,
    reach: 0.25,
    breaks: 4,
  },
  {
    id: 'tail-lamp-left',
    along: -1.3,
    across: -0.55,
    height: 0.7,
    reach: 0.08,
    breaks: 2.5,
  },
  {
    id: 'tail-lamp-right',
    along: -1.3,
    across: 0.55,
    height: 0.7,
    reach: 0.08,
    breaks: 2.5,
  },
  {
    id: 'fuel-tank',
    along: -0.6,
    across: 0.3,
    height: 0.5,
    reach: 0.25,
    breaks: 7,
  },
];
export const AUTO_CRASH_SEATS: readonly CrashSeat[] = [
  { along: 0.35, across: 0, height: 0.85, facing: 'forward', holding: true },
  {
    along: -0.45,
    across: -0.38,
    height: 0.8,
    facing: 'forward',
    holding: true,
  },
  { along: -0.45, across: 0, height: 0.8, facing: 'forward', holding: false },
  { along: -0.45, across: 0.38, height: 0.8, facing: 'forward', holding: true },
];

export function autoCrashBody(
  auto: Pick<Autorickshaw, 'passengers' | 'luggage' | 'driver'>,
): CrashBody {
  return {
    mass:
      AUTO.mass +
      (auto.driver ? AUTO.person : 0) +
      auto.passengers * AUTO.person +
      auto.luggage,
    stiffness: { front: 0.5e6, rear: 0.55e6, side: 0.25e6 },
    open: true,
    engine: 'rear',
    parts: AUTO_CRASH_PARTS,
  };
}

/** Those aboard now (the bench filled from its middle out, as the visual seats them), the thrown ones gone. */
export function autoCrashSeats(
  auto: Pick<Autorickshaw, 'driver' | 'passengers' | 'thrown'>,
): {
  seats: CrashSeat[];
  index: number[];
} {
  const p = auto.passengers;
  return aboard(auto, [auto.driver, p >= 2, p >= 1, p >= 3], AUTO_CRASH_SEATS);
}

/** A crash kept on the auto (crash.ts's record): its lamp, a stall. */
export function takeCrash(
  next: Autorickshaw,
  outcome: CrashOutcome,
  report: Omit<CrashReport, keyof CrashOutcome>,
): void {
  const record: CrashRecord = next;
  recordCrash(record, outcome, report);
  takeOutcome(next, outcome);
}

/** What a crash already on its record does to the auto: its lamp, a stall. */
function takeOutcome(next: Autorickshaw, outcome: CrashOutcome): void {
  if (outcome.broken.includes('headlamp')) next.lamp = 'blown';
  if (outcome.stalls && next.engine === 'running') next.engine = 'stopped';
  next.events.push('crash');
}

/** Its strike (kit/crash.ts): dented where it struck, its lamp and a stall, the thin cab crumpled at that end. */
const AUTO_STRIKE: StrikeSpec<Autorickshaw, undefined> = {
  circles: autoCircles,
  // Its centre of mass taken at its middle: it moves with who sits on the bench, by a few centimetres.
  footprint: () => AUTO_FOOTPRINT,
  height: { person: 0.8, other: 0.55 },
  dents: (auto) => auto,
  body: autoCrashBody,
  seats: autoCrashSeats,
  struck(next, outcome, { end }) {
    takeOutcome(next, outcome);
    // A light, thin-skinned cab: it crumples sooner than a car.
    const crumpled = end === 'middle' ? 'sides' : end;
    next.damage[crumpled] = Math.min(
      1,
      next.damage[crumpled] + Math.min(1, (outcome.deltaV / 12) ** 1.5) * 1.4,
    );
  },
  rebound: 0.3,
  rolled(next) {
    next.wheelSpin = next.speed / AUTO.wheelRadius;
  },
};

/**
 * The crash stage's glue against the world's obstacles (a wall, a tree, a person; kit/crash.ts): through the contact
 * world when it has one (it rebounds, glances and spins off), else by its circles (pushed out, it stops short); dented
 * where it struck, the blow's breakage and those hurt (crash.ts), the cab crumpled.
 */
export function autoStrike(
  next: Autorickshaw,
  world: StrikeWorld,
  frame: Omit<StrikeFrame, 'contact'>,
): void {
  strikeObstacles(AUTO_STRIKE, next, world.obstacles, undefined, {
    ...frame,
    contact: world.contact,
  });
}

/**
 * Over on its side `falls` (-1 its left, +1 its right) (the three-wheel body's `overturned`): the sides crushed, its roof frame over those aboard (those it throws go out of the open side), the
 * lamp may go (a draw from `random`), dents where the rear body's side panel and the roof's edge land.
 */
export function autoOverturned(
  next: Autorickshaw,
  falls: number,
  random: () => number,
): void {
  next.damage.sides = Math.min(1, next.damage.sides + 0.5);
  // Over on its side (crash.ts): its roof frame over them, those it throws go out of the open side.
  const people = autoCrashSeats(next);
  takeCrash(
    next,
    overturn(
      autoCrashBody(next),
      falls > 0 ? 1 : -1,
      Math.abs(next.speed),
      0.9,
      people.seats,
      crashRandom(next.crashes * 7919 + 13),
      true,
    ),
    {
      with: 'ground',
      kmh: Math.abs(next.speed) * 3.6,
      into: { along: 0, across: -falls },
      seats: people.index,
    },
  );
  if (next.lamp !== 'blown' && random() < 0.5) next.lamp = 'blown';
  // Where it lands: the rear body's side panel (the cab's middle is open) and the roof's edge.
  for (const [along, height] of [
    [-0.75, 0.85],
    [-0.2, 1.62],
  ] as const)
    next.body = strikeBody(next.body, {
      speed: Math.abs(next.speed),
      along,
      across: falls * (AUTO.width / 2),
      height,
      end: 'sides',
      what: 'ground',
    });
}
