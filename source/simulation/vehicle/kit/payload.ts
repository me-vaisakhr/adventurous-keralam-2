import type { AxleLoad } from './four-wheel-drive.js';

/**
 * What a vehicle carries, as its weight and where it acts (shared: the lorry's deck, the bus's people and roof cargo,
 * any later carrier). Each piece is a mass at a place in the vehicle's frame; the sum is the four-wheel-drive body's
 * `AxleLoad`, with the share on each axle (on the flat, at rest) and how far over its rating it is.
 */

/** One thing aboard: its mass (kg) and where its weight acts (m: along from the wheelbase's middle, + ahead; across, + right; up from the ground). */
export interface PayloadPiece {
  kg: number;
  along: number;
  across: number;
  height: number;
}

/** The vehicle empty: its kerb (kg), its own weight's centre (m), its wheelbase (m), its rated gross weight (kg). */
export interface PayloadBase {
  kerb: number;
  centre: { along: number; height: number };
  wheelbase: number;
  ratedGross: number;
}

/** Its weight with all aboard, the share on the front and rear axles (kg), and its mass over its rated gross (1 at the rating). */
export interface Payload extends AxleLoad {
  front: number;
  rear: number;
  rated: number;
}

export function payload(
  base: PayloadBase,
  pieces: readonly PayloadPiece[],
): Payload {
  let mass = base.kerb;
  let along = base.kerb * base.centre.along;
  let across = 0;
  let height = base.kerb * base.centre.height;
  for (const piece of pieces) {
    if (!(piece.kg > 0)) continue;
    mass += piece.kg;
    along += piece.kg * piece.along;
    across += piece.kg * piece.across;
    height += piece.kg * piece.height;
  }
  const centre = along / mass;
  // The front axle at half the wheelbase ahead of its middle: the centre's lever over the wheelbase.
  const front = mass * (0.5 + centre / base.wheelbase);
  return {
    mass,
    along: centre,
    across: across / mass,
    height: height / mass,
    front,
    rear: mass - front,
    rated: mass / base.ratedGross,
  };
}
