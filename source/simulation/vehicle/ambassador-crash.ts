import {
  aboard,
  doorBursts,
  type CrashBody,
  type CrashSeat,
} from '../crash.js';
import {
  glassEvents,
  mk4GlassAfterCrash,
  mk4PaneOut,
  mk4Windscreen,
  syncGlassParts,
} from './ambassador-glass.js';
import {
  bodyHealth,
  breakFromCrash,
  damageRecord,
  NO_DAMAGE,
} from './ambassador-parts.js';
import {
  strikeObstacles,
  type StrikeFrame,
  type StrikeSpec,
} from './kit/crash.js';
import {
  AMBASSADOR_MK4 as SPEC,
  AMBASSADOR_MK4_CENTRE_AHEAD,
  AMBASSADOR_MK4_FOOTPRINT,
  AMBASSADOR_MK4_CRASH_PARTS,
  AMBASSADOR_MK4_SEATS,
  MK4_DOOR_LATCHES,
  MK4_WINDSCREEN_THROUGH,
  type Mk4Door,
} from './specs/ambassador-mk4.js';
import { pushOnce } from './units.js';
import type {
  Ambassador,
  AmbassadorInput,
  AmbassadorWorld,
} from './ambassador.js';

/**
 * The Ambassador against walls, trees, people and other vehicles: its body for the crash model, its ways out for those
 * aboard, its strike (through the contact world, its circles when there is none and for people), and the blow itself
 * (crash.ts), which breaks its parts and adds to its damage record (ambassador-parts.ts). Only types come from
 * ambassador.ts (erased), so there is no import cycle with it.
 */

/**
 * Its body for the crash model: open (those aboard can be thrown out of it) with a door, the bonnet or the boot swung open,
 * or with a door or a lid missing, or the windscreen, the rear window or a door's glass out.
 */
export function ambassadorCrashBody(
  car: Pick<Ambassador, 'open' | 'parts' | 'fluids'> &
    Partial<Pick<Ambassador, 'damage'>>,
  mass: number,
): CrashBody {
  return {
    mass,
    stiffness: { front: 1.0e6, rear: 0.8e6, side: 0.35e6 },
    open:
      Object.values(car.open).some((amount) => amount > 0.3) ||
      bodyHealth(car).open,
    engine: 'front',
    parts: AMBASSADOR_MK4_CRASH_PARTS,
  };
}

/**
 * A seat with its ways out as the car is now: its own door, swung open or gone, to its side; the windscreen, out, for
 * the front seats. A shut door holds them in, whatever else is open (the bonnet, the boot, another door, a window),
 * unless the blow springs its latch (`MK4_DOOR_LATCHES`); an intact toughened windscreen holds the front seats in
 * unless their head breaks it (`MK4_WINDSCREEN_THROUGH`).
 */
export function mk4SeatOut(
  car: Pick<Ambassador, 'open' | 'parts' | 'damage'>,
  seat: CrashSeat,
): CrashSeat {
  const front = seat.along > -0.5;
  const door: Mk4Door = `door-${front ? 'front' : 'rear'}-${seat.across > 0 ? 'right' : 'left'}`;
  const ahead = front && mk4PaneOut(car, 'windscreen');
  const toughened =
    front && !ahead && mk4Windscreen(car.damage.glass) === 'toughened';
  return {
    ...seat,
    out: {
      side: car.open[door] > 0.3 || !car.parts[door].fitted,
      ahead,
      ...(car.parts[door].fitted ? { door: MK4_DOOR_LATCHES[door] } : {}),
      ...(toughened ? { windscreen: MK4_WINDSCREEN_THROUGH } : {}),
    },
  };
}

/** Its doors whose latches the blow springs (fitted and shut), burst open: `door-burst:<door>`. */
function burstDoors(
  next: Ambassador,
  blow: Parameters<typeof doorBursts>[1],
  outcome: { deltaV: number; crush: number },
): void {
  for (const [door, latch] of Object.entries(MK4_DOOR_LATCHES) as [
    Mk4Door,
    (typeof MK4_DOOR_LATCHES)[Mk4Door],
  ][]) {
    if (!next.parts[door].fitted || next.open[door] > 0.3) continue;
    if (!doorBursts(latch, blow, outcome.deltaV, outcome.crush)) continue;
    next.open = { ...next.open, [door]: 1 };
    pushOnce(next.events, `door-burst:${door}`);
  }
}

/**
 * The circles it is checked against people with, and against everything with no contact world: front, middle and
 * rear, the ends' circles reaching the bumpers' faces (the rear overhang the longer, `SPEC.reach`).
 */
export function ambassadorCircles(
  car: Pick<Ambassador, 'x' | 'z' | 'heading'>,
): { x: number; z: number; r: number; end: 'front' | 'middle' | 'rear' }[] {
  const c = Math.cos(car.heading);
  const s = Math.sin(car.heading);
  const r = SPEC.width / 2;
  const ahead = SPEC.reach.front - r;
  const behind = SPEC.reach.rear - r;
  return [
    { x: car.x + c * ahead, z: car.z - s * ahead, r, end: 'front' },
    { x: car.x, z: car.z, r, end: 'middle' },
    { x: car.x - c * behind, z: car.z + s * behind, r, end: 'rear' },
  ];
}

/** The Mark 4's strike (kit/crash.ts): its parts list, its glass and its crush record after each blow. */
const MK4_STRIKE: StrikeSpec<
  Ambassador,
  { input: AmbassadorInput; mass: number }
> = {
  circles: ambassadorCircles,
  footprint: () => AMBASSADOR_MK4_FOOTPRINT,
  centreAhead: () => AMBASSADOR_MK4_CENTRE_AHEAD,
  height: { person: 0.6, other: 0.6 },
  // Dented where it struck, as deep as the blow was hard (dents.ts): the model draws them (ambassador-mk4/crumple.ts).
  dents: (car) => car,
  body: (car, { mass }) => ambassadorCrashBody(car, mass),
  seats: (car, { input }) => {
    const people = aboard(car, input.seats, AMBASSADOR_MK4_SEATS);
    return {
      seats: people.seats.map((seat) => mk4SeatOut(car, seat)),
      index: people.index,
    };
  },
  struck(next, outcome, { end, blow, random, people }) {
    pushOnce(next.events, 'crash');
    // Its doors' latches sprung by the blow, occupied or not.
    burstDoors(next, blow, outcome);
    // What it broke, in its parts list, its glass (ambassador-glass.ts), and the crush on the end it struck (the
    // middle: its sides).
    next.parts = breakFromCrash(next, outcome.broken, outcome.deltaV);
    const before = next.damage.glass ?? NO_DAMAGE.glass;
    const glass = mk4GlassAfterCrash(
      before,
      blow,
      outcome,
      people.seats,
      random,
    );
    next.parts = syncGlassParts(next.parts, glass);
    next.damage = damageRecord(
      { parts: next.parts, damage: { ...next.damage, glass } },
      {
        end: end === 'middle' ? 'sides' : end,
        deltaV: outcome.deltaV,
      },
    );
    for (const event of glassEvents(before, glass)) next.events.push(event);
    if (outcome.stalls && next.power.phase === 'running') {
      next.power.phase = 'stopped';
      // Its flywheel stops with it: left turning, the next frame would take that for a bump start and catch it again.
      next.power.engineSpin = 0;
      pushOnce(next.events, 'stalled');
    }
  },
  rebound: 0.4,
  rolled(next) {
    next.wheelSpin = next.speed / SPEC.wheelRadius;
  },
};

/**
 * Against walls, trees and people (kit/crash.ts): through the contact world when it has one (Rapier's rebound, slide
 * and spin), else by its circles (pushed out, stopped dead with a rebound); the crash worked out (crash.ts) and kept,
 * its parts broken and its crush recorded.
 */
export function strike(
  next: Ambassador,
  world: AmbassadorWorld,
  input: AmbassadorInput,
  mass: number,
  frame: Omit<StrikeFrame, 'contact'>,
): void {
  strikeObstacles(
    MK4_STRIKE,
    next,
    world.obstacles,
    { input, mass },
    {
      ...frame,
      contact: world.contact,
    },
  );
}
