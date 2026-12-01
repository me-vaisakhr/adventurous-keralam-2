import { LORRY_1210SE } from '../specs/lorry-1210se.js';
import { clamp } from '../units.js';
import type { Lorry } from './lorry.js';

/**
 * Who is in the cab, seat by seat: the first `people` seats (rounded, 0 to the seats there are), less anyone thrown.
 * Its own module so crash.ts can use it without a runtime import cycle (lorry.ts → definition.ts → crash.ts).
 */
export function lorryAboard(
  lorry: Pick<Lorry, 'people' | 'thrown'>,
): boolean[] {
  const people = clamp(Math.round(lorry.people), 0, LORRY_1210SE.seats.length);
  return LORRY_1210SE.seats.map((_, k) => k < people && !lorry.thrown[k]);
}
