import type { CrashBody, CrashSeat } from '../../crash.js';
import type { StrikeCircle } from '../kit/crash.js';
import { heavyCrash, heavyCrashSeats } from '../kit/heavy.js';
import {
  LORRY_1210SE,
  LORRY_CRASH_PARTS,
  LORRY_FOOTPRINT,
} from '../specs/lorry-1210se.js';
import { TATA_1210 } from '../specs/tata-1210.js';
import { lorryAboard } from './aboard.js';
import type { Lorry } from './lorry.js';

/**
 * The lorry's crash glue (as the jeep's, jeep-crash.ts): its crash body and seats for crash.ts, its strike through the
 * kit (kit/crash.ts: the contact world, or its circles), and going over onto its side (both the heavy kit's,
 * kit/heavy.ts, as the bus's). A closed steel cab: nobody is thrown out. Only types come from lorry.ts (erased), and who is aboard from aboard.ts, so there is no import cycle.
 */

/** Its nose and tailgate (m from the wheelbase's middle), and its circles' radius (m). */
const TAIL = LORRY_1210SE.deck.rear;
const NOSE = TAIL + LORRY_1210SE.length;
const R = 1.25;

/** Its circles for knocks (people, and everything with no contact world): the cab, the middle and the tailgate. */
export function lorryCircles(
  lorry: Pick<Lorry, 'x' | 'z' | 'heading'>,
): StrikeCircle[] {
  const c = Math.cos(lorry.heading);
  const s = Math.sin(lorry.heading);
  const at = (along: number, end: StrikeCircle['end']): StrikeCircle => ({
    x: lorry.x + c * along,
    z: lorry.z - s * along,
    r: R,
    end,
  });
  return [
    at(NOSE - R, 'front'),
    at((NOSE + TAIL) / 2, 'middle'),
    at(TAIL + R, 'rear'),
  ];
}

/** The lorry for crash.ts: its loaded mass, a heavy ladder frame and bumper, a closed cab, the engine in front. */
export const lorryCrashBody = (mass: number): CrashBody => ({
  mass,
  stiffness: { front: 3.5e6, rear: 2.5e6, side: 1.2e6 },
  open: false,
  engine: 'front',
  parts: LORRY_CRASH_PARTS,
});

/** Its cab seats for crash.ts: the driver holds the wheel; all face forward. */
export const LORRY_CRASH_SEATS: readonly CrashSeat[] = LORRY_1210SE.seats.map(
  (place): CrashSeat => ({ ...place, facing: 'forward', holding: true }),
);

export const lorryCrashSeats = heavyCrashSeats(lorryAboard, LORRY_CRASH_SEATS);

const LORRY_CRASH = heavyCrash<Lorry>({
  circles: lorryCircles,
  footprint: LORRY_FOOTPRINT,
  crashBody: lorryCrashBody,
  seats: lorryCrashSeats,
  wheelRadius: () => TATA_1210.wheelRadius,
  side: { width: LORRY_1210SE.width, height: 1.6, seed: 17 },
});

/** Against walls, trees and people (kit/crash.ts). */
export const lorryStrike = LORRY_CRASH.strike;

/** Over on its side (-1 left, +1 right) with its weight's centre `height` up: dented, worn, its people hurt inside. */
export const lorryOverturned = LORRY_CRASH.overturned;
