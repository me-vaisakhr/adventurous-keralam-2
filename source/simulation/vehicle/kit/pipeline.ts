import { GRAVITY } from '../../plants.js';
import { clamp } from '../units.js';
import {
  AFTER_BODY,
  BEFORE_BODY,
  type FrameAfter,
  type FrameStart,
  type StageAfter,
  type StageBefore,
  type VehicleDefinition,
  type VehicleTypes,
} from './definition.js';

/**
 * The one step every vehicle on the kit takes (design: docs/superpowers/specs/2026-10-29-vehicle-kit-design.md):
 *
 * 1. the input trusted (whoever sits in seat 0 drives), the vehicle copied for the frame, the frame's length clamped
 *    and cut into fast substeps, its mass and weight, and its setup (definition `setup`);
 * 2. the `setup` hooks, then the stages before the body: `power`, `shift`, `wade`;
 * 3. the body's substeps (definition `body`);
 * 4. the `body` hooks, then the stages after it: `brakes`, `tyres`, `wear`, `openings`, `panes`, `gauges`, `crash`,
 *    `fire`, `shake`;
 * 5. the `end` hooks.
 *
 * Only the stages a definition lists run. The definition is read once, when the step is made, so a frame costs a few
 * calls beyond the systems' own work; the substeps stay inside the body's own loop. Pure from outside (state in, a new
 * state out).
 */
export type VehicleStep<T extends VehicleTypes> = (
  car: T['vehicle'],
  input: T['input'],
  seconds: number,
  world: T['world'],
) => T['vehicle'];

/** The step for a definition. */
export function createVehicleStep<T extends VehicleTypes>(
  definition: VehicleDefinition<T>,
): VehicleStep<T> {
  const before: StageBefore<T>[] = [];
  for (const name of BEFORE_BODY) {
    const stage = definition.before[name];
    if (stage) before.push(stage);
  }
  const after: StageAfter<T>[] = [];
  let crashAt = -1;
  for (const name of AFTER_BODY) {
    const stage = definition.after[name];
    if (!stage) continue;
    if (name === 'crash') crashAt = after.length;
    after.push(stage);
  }
  // A fire is told what the crash broke: the vehicle is kept as it was just before the crash stage.
  const keepBeforeCrash = definition.after.fire !== undefined && crashAt >= 0;
  const setupHooks: StageBefore<T>[] = [];
  const bodyHooks: StageAfter<T>[] = [];
  const endHooks: StageAfter<T>[] = [];
  for (const hook of definition.hooks) {
    if (hook.at === 'setup') setupHooks.push((frame) => hook.run(frame));
    else if (hook.at === 'body') bodyHooks.push((frame) => hook.run(frame));
    else endHooks.push((frame) => hook.run(frame));
  }
  const { body, fastSteps, maxFrame } = definition;

  return (car, rawInput, seconds, world) => {
    const input: T['input'] = {
      ...rawInput,
      driver: rawInput.seats[0] === true,
    };
    const next = definition.begin(car);
    const total = clamp(seconds, 0, maxFrame);
    const steps = Math.max(1, Math.ceil(total * fastSteps));
    const mass = definition.mass(input);
    const weight = mass * GRAVITY;
    const start: FrameStart<T> = {
      car,
      next,
      input,
      world,
      total,
      steps,
      dt: total / steps,
      mass,
      weight,
      setup: definition.setup(car, input, weight),
      wading: undefined,
    };
    for (const hook of setupHooks) hook(start);
    for (const stage of before) stage(start);
    const frame: FrameAfter<T> = Object.assign(start, {
      body: body.run(start),
      beforeCrash: undefined,
    });
    for (const hook of bodyHooks) hook(frame);
    for (let k = 0; k < after.length; k += 1) {
      if (k === crashAt && keepBeforeCrash) frame.beforeCrash = { ...next };
      after[k]?.(frame);
    }
    for (const hook of endHooks) hook(frame);
    return next;
  };
}
