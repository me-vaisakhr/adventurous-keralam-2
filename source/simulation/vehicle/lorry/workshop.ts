import {
  bleedHeavy,
  overhaulHeavy,
  type HeavyJob,
} from '../kit/heavy-workshop.js';
import type { DieselWorked } from '../kit/diesel-engine.js';

/**
 * The lorry's Workshop jobs on its diesel: the heavy diesel's (kit/heavy-workshop.ts, shared with the bus) under their
 * old names, the job's vehicle as `lorry` (the lorry stage reads it so) until the lorry moves to `bleedHeavy`.
 */
export { bleedHeavy, overhaulHeavy, type HeavyJob };

export interface WorkshopJob<T> {
  lorry: T;
  ok: boolean;
  why?: string;
}

const asLorry = <T>({ vehicle, ...rest }: HeavyJob<T>): WorkshopJob<T> => ({
  lorry: vehicle,
  ...rest,
});

/** Its fuel system bled of air (`bleedHeavy`). */
export const bleedLorry = <T extends DieselWorked>(lorry: T): WorkshopJob<T> =>
  asLorry(bleedHeavy(lorry));

/** The engine overhauled (`overhaulHeavy`). */
export const overhaulLorry = <T extends DieselWorked>(
  lorry: T,
): WorkshopJob<T> => asLorry(overhaulHeavy(lorry));
