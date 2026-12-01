import type {
  Bicycle,
  BicycleControls,
  BicycleWorld,
} from '../../../bicycle.js';
import type { BotPlan } from '../../../road/bot.js';
import { DEVELOPMENT, ROADSTER } from '../../../vehicle/specs/roadster.js';
import type { BigMapGround } from '../ground.js';
import { paceAsk, pursuitSteer } from './core.js';

/** The bars' reach for a rider in traffic (rad); the easy assist holds them to what the tyre grips at speed. */
const BAR_LOCK = 0.7;
/** Pedalling, the rider turns the cranks this much faster (rpm) than the pace asks: the chain takes up and pulls. */
const CADENCE_LEAD = 12;
const CADENCE_MOST = 90;
/** Faster than the pace by this (m/s), the rider stops pedalling and freewheels. */
const OVER = 0.2;

/** The cranks' turns a minute that ride at `speed` m/s (one turn: `DEVELOPMENT` m). */
export const cadenceFor = (speed: number): number =>
  (Math.max(0, speed) / DEVELOPMENT) * 60;

/**
 * A rider on the roadster following the road kit's plan: pedals steadily at the pace (harder under it), freewheels over
 * it, pulls both
 * levers over it or to stop, and steers for the plan's aim with the easy Riding assist (the lean it needs held). With
 * `lamps` (lights.ts) the dynamo goes on the tyre: the lamp then glows by the speed, as the sim has it, dark stood still.
 */
export function driveBicycle(
  bike: Bicycle,
  plan: BotPlan,
  out: BicycleControls,
  lamps = false,
): BicycleControls {
  const { throttle, brake } = paceAsk(bike.speed, plan.speed);
  out.riding = 'ridden';
  // At the pace the rider keeps turning the cranks at its cadence (the chain just taking up); over it, freewheels.
  out.cadence =
    plan.speed > 0.3 && bike.speed < plan.speed + OVER
      ? Math.min(CADENCE_MOST, cadenceFor(plan.speed) + CADENCE_LEAD * throttle)
      : 0;
  out.front = brake;
  out.rear = brake;
  out.steer = pursuitSteer(bike, plan.aim, ROADSTER.wheelbase, BAR_LOCK);
  out.assist = 'easy';
  out.dynamo = lamps;
  return out;
}

/** The bicycle's world where it is: the ground, the grade it faces, how wet. */
export function bicycleWorld(
  ground: BigMapGround,
  bike: Bicycle,
  wetness: number,
): BicycleWorld {
  return {
    ground: ground.ground,
    grade: ground.gradeAhead(bike.x, bike.z, bike.heading),
    wetness: Math.max(wetness, ground.wetAt(bike.x, bike.z)),
  };
}
