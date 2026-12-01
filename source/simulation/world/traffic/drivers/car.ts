import {
  spinning,
  type Jeep,
  type JeepControls,
  type JeepGear,
  type JeepWorld,
} from '../../../jeep.js';
import type { BotPlan } from '../../../road/bot.js';
import type {
  Ambassador,
  AmbassadorInput,
  AmbassadorWorld,
} from '../../../vehicle/ambassador.js';
import {
  newAutoShift,
  stepAutoShift,
  type AutoShift,
  type AutoShiftSpec,
} from '../../../vehicle/auto-shift.js';
import {
  AMBASSADOR_MK4,
  type AmbassadorGear,
} from '../../../vehicle/specs/ambassador-mk4.js';
import {
  CJ500D,
  JEEP_DIESEL,
  JEEP_GEARS,
} from '../../../vehicle/specs/jeep.js';
import type { BigMapGround } from '../ground.js';
import { paceAsk, pursuitSteer } from './core.js';

/**
 * Bot drivers at the Ambassador's (the taxi's too) and the jeep's own controls (spec 2026-11-14 §5 A2): the key turned
 * to start it, the throttle and brakes for the plan's pace, the gears as the player's Gears: Automatic changes them
 * (`stepAutoShift`, the clutch the sims' own automatic one; never reverse) and the wheel turned by pure pursuit within
 * each car's lock; the lamps switched on with `lamps` (lights.ts). Pure apart from filling `out` and the driver's memory.
 */

/** How often the drivers are asked (s) unless told: the road kit plans every 0.1 s. */
const PLAN_STEP = 0.1;

/** One driver's memory between frames: the automatic gears' timers, and the plan's aims not yet reached (its line). */
export interface CarDriver {
  gears: AutoShift;
  trail: { x: number; z: number }[];
}

export const newCarDriver = (): CarDriver => ({
  gears: newAutoShift(),
  trail: [],
});

/** Below this coolant (°C) the Ambassador's driver pulls the choke to start it (it will not catch cold without). */
const CHOKE_BELOW = AMBASSADOR_MK4.power.engine.catchAfter.coldBelow;
/** The rear wheels carry at least this (N): on the ground, for the gears. */
const GROUNDED = 100;

const AMBASSADOR_GEARS: AutoShiftSpec<AmbassadorGear> = {
  gearbox: AMBASSADOR_MK4.power.gearbox,
  finalDrive: AMBASSADOR_MK4.power.finalDrive,
  wheelRadius: AMBASSADOR_MK4.wheelRadius,
  engine: AMBASSADOR_MK4.power.engine.published,
};

/** The jeep's gearing in the transfer case's high or low range (its neutral: none), as its stage gives the automatic. */
function jeepGears(
  transfer: Jeep['transfer'],
): AutoShiftSpec<JeepGear> | undefined {
  if (transfer === 'N') return undefined;
  return {
    gearbox: {
      ratios: CJ500D.gears,
      order: JEEP_GEARS,
      pattern: 'gated',
      neutral: 'N',
      reverse: 'R',
    },
    finalDrive:
      CJ500D.axle *
      (transfer === '4L' ? CJ500D.transfer.low : CJ500D.transfer.high),
    wheelRadius: CJ500D.wheelRadius,
    engine: CJ500D.engine.spec,
  };
}

/** The driver at the Ambassador's controls for `plan`, `seconds` since it was last asked: fills and returns `out`. */
export function driveAmbassador(
  car: Ambassador,
  plan: BotPlan,
  driver: CarDriver,
  out: AmbassadorInput,
  seconds = PLAN_STEP,
  lamps = false,
): AmbassadorInput {
  const running = car.power.phase === 'running';
  const ask = paceAsk(car.speed, plan.speed);
  out.driver = true;
  out.manualClutch = false;
  out.clutch = 0;
  out.key = running ? 'on' : 'start';
  out.choke = !running && car.power.coolant < CHOKE_BELOW;
  out.handbrake = !running;
  // The lamp switch's headlamps (the side and tail lamps with them); a new record only when it turns.
  if (out.loads.headlamps !== lamps || out.loads.sidelamps !== lamps)
    out.loads = { ...out.loads, headlamps: lamps, sidelamps: lamps };
  const picked = stepAutoShift(
    AMBASSADOR_GEARS,
    driver.gears,
    {
      gear: car.power.gear,
      speed: car.speed,
      throttle: ask.throttle,
      // Never its brake: held at a standstill it would pick reverse, and a bot never backs.
      brake: 0,
      running,
      grounded:
        car.wheelLoads['rear-left'] + car.wheelLoads['rear-right'] > GROUNDED,
      spinning: car.wheelspin,
      accel: car.accel,
    },
    seconds,
  );
  if (picked) out.shift = { to: picked.to };
  else delete out.shift;
  out.throttle = running ? ask.throttle : 0;
  out.brake = ask.brake;
  out.steer = carSteer(
    car,
    plan,
    driver,
    AMBASSADOR_MK4.wheelbase,
    AMBASSADOR_MK4.lock,
  );
  return out;
}

/** The driver at the jeep's controls for `plan` (in its transfer's 2H as it stands): heats the glow plugs cold, then cranks; fills and returns `out`. */
export function driveJeep(
  jeep: Jeep,
  plan: BotPlan,
  driver: CarDriver,
  out: JeepControls,
  seconds = PLAN_STEP,
  lamps = false,
): JeepControls {
  const running = jeep.engine === 'running';
  const ask = paceAsk(jeep.speed, plan.speed);
  const hot =
    jeep.glow > JEEP_DIESEL.glow.hot || jeep.coolant > JEEP_DIESEL.warm;
  out.manualClutch = false;
  out.clutch = 0;
  out.key = running ? 'on' : hot ? 'start' : 'heat';
  out.stop = false;
  out.handbrake = !running;
  out.lights = lamps;
  const spec = jeepGears(jeep.transfer);
  if (spec) {
    const picked = stepAutoShift(
      spec,
      driver.gears,
      {
        gear: jeep.gear,
        speed: jeep.speed,
        throttle: ask.throttle,
        brake: 0,
        running,
        grounded: jeep.wheels.RL.load + jeep.wheels.RR.load > GROUNDED,
        spinning: spinning(jeep).length > 0,
        accel: jeep.accel,
      },
      seconds,
    );
    // The gear goes in by the lever; the jeep's automatic clutch dips for it.
    if (picked) out.gear = picked.to;
  }
  out.throttle = running ? ask.throttle : 0;
  out.brake = ask.brake;
  out.steer = carSteer(jeep, plan, driver, CJ500D.wheelbase, CJ500D.lock);
  return out;
}

/** The aim is pursued from the rear axle (the cars' x, z are the middle of the wheelbase), as pure pursuit assumes. */
const REAR = -0.5;
/**
 * How far ahead of the car (m) it steers for: at least `NEAR`, else `NEAR_TIME` s of its speed. The plan's own aim lies
 * farther on, which in a car cuts a bend's corner by a metre; the driver keeps the aims it was given (they trace its
 * line) and steers for the oldest still that far ahead.
 */
const NEAR = 4;
const NEAR_TIME = 0.4;
/** A new aim is kept once it has moved this far (m) from the last one kept. */
const AIM_MOVED = 0.2;

/** The front wheels' turn (rad) for the plan: pure pursuit from the rear axle for the nearest kept aim far enough ahead. */
function carSteer(
  pose: { x: number; z: number; heading: number; speed: number },
  plan: BotPlan,
  driver: CarDriver,
  wheelbase: number,
  lock: number,
): number {
  const fx = Math.cos(pose.heading);
  const fz = -Math.sin(pose.heading);
  const rear = {
    x: pose.x + fx * REAR * wheelbase,
    z: pose.z + fz * REAR * wheelbase,
    heading: pose.heading,
  };
  const { trail } = driver;
  const last = trail[trail.length - 1];
  if (!last || Math.hypot(plan.aim.x - last.x, plan.aim.z - last.z) > AIM_MOVED)
    trail.push({ x: plan.aim.x, z: plan.aim.z });
  const reach =
    Math.max(NEAR, NEAR_TIME * Math.abs(pose.speed)) - REAR * wheelbase;
  const ahead = (p: { x: number; z: number }) =>
    (p.x - rear.x) * fx + (p.z - rear.z) * fz;
  // The newest aim stays even when close (stopping at the route's end).
  while (trail.length > 1 && ahead(trail[0] ?? plan.aim) < reach) trail.shift();
  return pursuitSteer(rear, trail[0] ?? plan.aim, wheelbase, lock);
}

/** The Ambassador's world where it is on the big map (no obstacles: the traffic keeps its own distances). */
export function ambassadorWorld(
  ground: BigMapGround,
  wetness: number,
  air = 28,
): AmbassadorWorld {
  return {
    groundAt: ground.ground,
    heightAt: ground.heightAt,
    wetness,
    rain: 0,
    air,
    obstacles: [],
  };
}

/** The jeep's world where it is on the big map: the ground, the grade it faces, how wet. */
export function jeepWorld(
  ground: BigMapGround,
  jeep: Jeep,
  wetness: number,
  air = 28,
): JeepWorld {
  return {
    groundAt: ground.ground,
    heightAt: ground.heightAt,
    wetAt: ground.wetAt,
    wetness,
    grade: ground.gradeAhead(jeep.x, jeep.z, jeep.heading),
    air,
    obstacles: [],
  };
}
