import type { VehicleKind } from './types.js';

/**
 * Each vehicle's body on the ground (m): what a parking spot must hold. From the asset records (art/records/m11-*.md)
 * where they state it: Ambassador 4.31 long, autorickshaw 2.6 × 1.3, jeep 3.9 × 1.6, lorry 6.85 × 2.44; the rest are
 * the period vehicles' brochure sizes, rounded up.
 */
export const VEHICLE_FOOTPRINT: Readonly<
  Record<VehicleKind, { length: number; width: number }>
> = {
  ambassador: { length: 4.31, width: 1.66 },
  autorickshaw: { length: 2.6, width: 1.3 },
  motorcycle: { length: 2.15, width: 0.8 },
  scooter: { length: 1.8, width: 0.7 },
  bicycle: { length: 1.8, width: 0.6 },
  jeep: { length: 3.9, width: 1.6 },
  bus: { length: 10.6, width: 2.45 },
  lorry: { length: 6.85, width: 2.44 },
  vanji: { length: 9, width: 1.6 },
};
