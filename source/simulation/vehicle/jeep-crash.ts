import {
  aboard,
  crashRandom,
  overturn,
  recordCrash,
  type CrashBody,
  type CrashOutcome,
  type CrashRecord,
  type CrashReport,
  type CrashSeat,
} from '../crash.js';
import { strikeBody } from '../dents.js';
import { jeepLoad, type JeepLoading } from './jeep-load.js';
import {
  strikeObstacles,
  type StrikeFrame,
  type StrikeSpec,
  type StrikeWorld,
} from './kit/crash.js';
import { AXLE_WHEELS } from './kit/four-wheel-drive.js';
import {
  CJ500D,
  JEEP_CRASH_PARTS,
  JEEP_FOOTPRINT,
  JEEP_SEAT_PLACES,
} from './specs/jeep.js';
import type { Jeep } from '../jeep.js';

/**
 * The jeep's crash glue (moved unchanged from jeep.ts, migrations plan phase 5): its crash body and seats for crash.ts,
 * its strike (the kit's, kit/crash.ts: the contact world, or its circles), and going over onto its side in too hard a
 * turn (the four-wheel-drive body's `overturned`): an open jeep with no roll bar throws its people out. Only types come
 * from jeep.ts (erased), so there is no import cycle with it.
 */

/** Its circles for knocks (people, and everything with no contact world): the bonnet and the tub. */
export function jeepCircles(
  jeep: Pick<Jeep, 'x' | 'z' | 'heading'>,
): { x: number; z: number; r: number; end: 'front' | 'middle' | 'rear' }[] {
  const c = Math.cos(jeep.heading);
  const s = Math.sin(jeep.heading);
  const along = CJ500D.length / 2 - 0.75;
  return [
    { x: jeep.x + c * along, z: jeep.z - s * along, r: 0.78, end: 'front' },
    { x: jeep.x, z: jeep.z, r: 0.78, end: 'middle' },
    { x: jeep.x - c * along, z: jeep.z + s * along, r: 0.8, end: 'rear' },
  ];
}

/**
 * The jeep for crash.ts: its loaded mass; a ladder frame and bumper stiff at the front, a softer tail, the tub's thin
 * sides; open (no doors, a soft top at most); the engine in front; the parts that break where they are.
 */
export function jeepCrashBody(jeep: JeepLoading): CrashBody {
  return {
    mass: jeepLoad(jeep).mass,
    stiffness: { front: 1.2e6, rear: 0.9e6, side: 0.45e6 },
    open: true,
    engine: 'front',
    stallSpeed: { near: 8, anywhere: 12 },
    parts: JEEP_CRASH_PARTS,
  };
}

/** The jeep's seats for crash.ts: the driver holds the wheel, the others the grab handle or rail; the benches face across. */
export const JEEP_CRASH_SEATS: readonly CrashSeat[] = JEEP_SEAT_PLACES.map(
  (place, k): CrashSeat => ({
    ...place,
    facing: k < 2 ? 'forward' : 'across',
    holding: true,
  }),
);

/** Those aboard now, for crash.ts, in their seats' order (the thrown ones gone), and their seats' numbers. */
export function jeepCrashSeats(jeep: Pick<Jeep, 'people' | 'thrown'>): {
  seats: CrashSeat[];
  index: number[];
} {
  const people = Math.min(jeep.people, CJ500D.seats);
  return aboard(
    jeep,
    JEEP_CRASH_SEATS.map((_, k) => k < people),
    JEEP_CRASH_SEATS,
  );
}

/** What a crash already on its record does to the jeep: its wear, the engine stalled. */
function takeOutcome(next: Jeep, outcome: CrashOutcome): void {
  next.damage = Math.min(
    1,
    next.damage + Math.min(0.6, (outcome.deltaV / 14) ** 1.5),
  );
  if (outcome.stalls && next.engine === 'running') {
    next.engine = 'stopped';
    next.events.push('stalled');
  }
  next.events.push('crash');
}

/** A crash's outcome kept on the jeep (crash.ts's record), its wear, the engine stalled. */
function takeCrash(
  next: Jeep,
  outcome: CrashOutcome,
  report: Omit<CrashReport, keyof CrashOutcome>,
): void {
  const record: CrashRecord = next;
  recordCrash(record, outcome, report);
  takeOutcome(next, outcome);
}

/**
 * Its strike (kit/crash.ts; through the contact world when it has one): dented where it struck at its bumper's height,
 * its wear, a stall; all four wheels turn with its speed after the blow.
 */
const JEEP_STRIKE: StrikeSpec<Jeep, undefined> = {
  circles: jeepCircles,
  footprint: () => JEEP_FOOTPRINT,
  // Its weight's centre moves with what it carries.
  centreAhead: (jeep) => jeepLoad(jeep).along,
  height: { person: 0.7, other: 0.7 },
  dents: (jeep) => jeep,
  body: jeepCrashBody,
  seats: jeepCrashSeats,
  struck: takeOutcome,
  rebound: 0.5,
  rolled(next) {
    for (const wheel of AXLE_WHEELS)
      next.wheels[wheel].spin = next.speed / CJ500D.wheelRadius;
  },
};

/** Against walls, trees and people (kit/crash.ts): Rapier's contacts in a contact world, else its circles. */
export function jeepStrike(
  next: Jeep,
  world: StrikeWorld,
  frame: Omit<StrikeFrame, 'contact'>,
): void {
  strikeObstacles(JEEP_STRIKE, next, world.obstacles, undefined, {
    ...frame,
    contact: world.contact,
    damageContacts: world.damageContacts,
  });
}

/**
 * Over on its side (-1 its left, +1 its right) with its weight's centre `height` up (m): its side dented where it lands,
 * its wear; the side's parts break and an open jeep with no roll bar throws its people out (crash.ts).
 */
export function jeepOverturned(next: Jeep, side: number, height: number): void {
  next.body = strikeBody(next.body, {
    speed: Math.max(3, Math.abs(next.speed)),
    along: 0,
    across: side * (CJ500D.width / 2),
    height: 1.2,
    end: 'sides',
    what: 'ground',
  });
  next.damage = Math.min(1, next.damage + 0.4);
  const people = jeepCrashSeats(next);
  const outcome = overturn(
    jeepCrashBody(next),
    side > 0 ? 1 : -1,
    Math.abs(next.speed),
    height,
    people.seats,
    crashRandom(next.crashes * 7919 + 13),
  );
  takeCrash(next, outcome, {
    with: 'ground',
    kmh: Math.abs(next.speed) * 3.6,
    into: { along: 0, across: side > 0 ? -1 : 1 },
    seats: people.index,
  });
}
