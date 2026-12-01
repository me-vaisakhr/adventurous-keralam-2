import type { DieselWorked } from './diesel-engine.js';

/**
 * The heavy diesel's Workshop jobs (the lorry's and the bus's, as the jeep's `bleedJeep` and its overhaul), on the
 * kit's diesel-engine state (kit/diesel-engine.ts): run dry, its injection pump has drawn air and it will not fire
 * until bled; seized (overheated) or drowned (hydrolocked), only an overhaul frees it.
 */

export interface HeavyJob<T> {
  vehicle: T;
  ok: boolean;
  why?: string;
}

/** Its fuel system bled of air: with diesel in the tank, it can fire again. */
export function bleedHeavy<T extends DieselWorked>(vehicle: T): HeavyJob<T> {
  if (vehicle.engine === 'running')
    return { vehicle, ok: false, why: 'stop the engine first' };
  if (vehicle.fuel <= 0)
    return {
      vehicle,
      ok: false,
      why: 'no diesel in the tank to bleed it with',
    };
  return { vehicle: { ...vehicle, airlocked: false }, ok: true };
}

/** The engine overhauled: worn, seized or drowned, it comes back as new and stopped. */
export function overhaulHeavy<T extends DieselWorked>(vehicle: T): HeavyJob<T> {
  if (vehicle.engine === 'running')
    return { vehicle, ok: false, why: 'stop the engine first' };
  return { vehicle: { ...vehicle, wear: 0, engine: 'stopped' }, ok: true };
}
