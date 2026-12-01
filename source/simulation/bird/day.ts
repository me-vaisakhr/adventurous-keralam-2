/** A bird's day and year: off the roost at its hour, back at dusk; in breeding plumage in its months. */

import type { BirdSpec } from './types.js';

export function dayPhase(spec: BirdSpec, hour: number): 'roost' | 'active' {
  return hour >= spec.day.leave && hour < spec.day.roost ? 'active' : 'roost';
}

export function breeding(spec: BirdSpec, month: number): boolean {
  return spec.breedingMonths.includes(month);
}
