import { rollingResistance, type TyreGround, type TyreSize } from '../tyre.js';

/** Air at sea level (kg/m³). */
export const AIR_DENSITY = 1.2;

/**
 * Air drag (N) at `speed` (m/s): `dragArea` is Cd × frontal area (m²). It has the sign of the speed (it grows with
 * its square); the caller subtracts it from the driving force.
 */
export function airDrag(dragArea: number, speed: number): number {
  return 0.5 * AIR_DENSITY * dragArea * speed * Math.abs(speed);
}

/**
 * Rolling drag (N) on `ground` at `kPa` under `weight` (N). It is a magnitude; the caller gives it the direction
 * opposing the motion.
 */
export function rollingDrag(
  ground: TyreGround,
  kPa: number,
  weight: number,
  size?: TyreSize,
): number {
  return rollingResistance(ground, kPa, size) * weight;
}
