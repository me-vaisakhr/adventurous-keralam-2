import {
  AUTO,
  canShiftAuto,
  pullStart,
  type AutoControls,
  type AutoWorld,
  type Autorickshaw,
} from '../../../autorickshaw.js';
import type { BotPlan } from '../../../road/bot.js';
import {
  newAutoShift,
  stepAutoShift,
  type AutoShift,
  type AutoShiftSpec,
} from '../../../vehicle/auto-shift.js';
import {
  AUTO_GEARBOX,
  AUTO_PULL,
  type AutoGear,
} from '../../../vehicle/specs/autorickshaw.js';
import type { BigMapGround } from '../ground.js';
import { paceAsk, pursuitSteer } from './core.js';

/** Its gearing and engine for the shared automatic gears (the player's Gears: Automatic). */
const GEARING: AutoShiftSpec<AutoGear> = {
  gearbox: AUTO_GEARBOX,
  finalDrive: AUTO.final,
  wheelRadius: AUTO.wheelRadius,
  engine: AUTO.engine.spec,
};
/** A driver pulls the starter lever about once a second until it catches. */
const PULL_EVERY = 1;
/** The air (°C) on the big map when the caller does not say. */
const AIR = 28;

/** One bot driver's own memory: the automatic gears' timers, and the time since the last pull on the starter. */
export interface AutoDriver {
  shift: AutoShift;
  sincePull: number;
}

export function newAutoDriver(): AutoDriver {
  return { shift: newAutoShift(), sincePull: PULL_EVERY };
}

/**
 * A driver at the autorickshaw's real controls following the road kit's plan, for `seconds` (the plan's interval):
 * parking lever off; engine off, a pull on the starter about once a second (the choke out while the head is cold);
 * throttle and the foot brake from the pace; the shared automatic gears pick the gear, put in through the twist grip's
 * own check, and the sim's automatic clutch works the lever; bars by pure pursuit within its lock, the easy assist;
 * the lights switched on with `lamps` (lights.ts).
 * Fills `out`; returns the autorickshaw (a new one after a pull, else the same).
 */
export function driveAuto(
  auto: Autorickshaw,
  plan: BotPlan,
  state: AutoDriver,
  out: AutoControls,
  seconds: number,
  random: () => number = Math.random,
  lamps = false,
): Autorickshaw {
  out.parked = false;
  out.lights = lamps;
  out.manualClutch = false;
  out.tap = 'on';
  out.kill = false;
  out.assist = 'easy';
  // The choke out only to pull it started cold: once it runs it is pushed in (left out, it races).
  out.choke = auto.engine !== 'running' && auto.head < AUTO_PULL.coldBelow;
  out.steer = pursuitSteer(auto, plan.aim, AUTO.wheelbase, AUTO.lock);
  const { throttle, brake } = paceAsk(auto.speed, plan.speed);
  out.throttle = throttle;
  out.brake = brake;
  state.sincePull += seconds;

  let next = auto;
  if (auto.engine === 'stopped') {
    out.throttle = 0;
    if (out.gear !== 'N' && canShiftAuto(auto, { ...out, clutch: 1 }, 'N').ok)
      out.gear = 'N';
    if (state.sincePull >= PULL_EVERY) {
      state.sincePull = 0;
      next = pullStart(auto, out, random);
    }
  }

  const picked = stepAutoShift(
    GEARING,
    state.shift,
    {
      gear: out.gear,
      speed: next.speed,
      throttle: out.throttle,
      brake: out.brake,
      running: next.engine === 'running',
      grounded: !next.tipped,
      spinning:
        Math.abs(next.wheelSpin * AUTO.wheelRadius - next.speed) >
        Math.max(1, 0.3 * Math.abs(next.speed)),
      accel: next.accel,
    },
    seconds,
  );
  // A bot never backs up: the automatic's reverse (the brake held at a stop) is left alone.
  if (
    picked &&
    picked.to !== AUTO_GEARBOX.reverse &&
    canShiftAuto(next, { ...out, clutch: 1 }, picked.to).ok
  )
    out.gear = picked.to;
  return next;
}

/** The autorickshaw's world where it is: the ground, the grade it faces, how wet, the air; no obstacles. */
export function autoWorld(
  ground: BigMapGround,
  auto: Autorickshaw,
  wetness: number,
  air = AIR,
): AutoWorld {
  return {
    groundAt: ground.ground,
    grade: ground.gradeAhead(auto.x, auto.z, auto.heading),
    wetness: Math.max(wetness, ground.wetAt(auto.x, auto.z)),
    air,
    obstacles: [],
  };
}
