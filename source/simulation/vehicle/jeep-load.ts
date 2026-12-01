import {
  CJ500D,
  JEEP_CARGO,
  JEEP_SEAT_PLACES,
  type JeepCargo,
} from './specs/jeep.js';
import { clamp } from './units.js';

/**
 * What the jeep carries (moved unchanged from jeep.ts, migrations plan phase 5): people on its seats and benches, cargo
 * on the tub's floor, luggage on the roof rack and a trailer's tongue on its hitch, as its mass and where its weight's
 * centre is.
 */

export const isCargo = (id: string): id is JeepCargo =>
  Object.prototype.hasOwnProperty.call(JEEP_CARGO, id);

/** How much tub floor the cargo takes (m²). */
export const cargoFloor = (cargo: Partial<Record<JeepCargo, number>>) =>
  Object.entries(cargo).reduce(
    (sum, [id, count]) =>
      sum + (isCargo(id) ? JEEP_CARGO[id].floor * (count ?? 0) : 0),
    0,
  );
export const cargoMass = (cargo: Partial<Record<JeepCargo, number>>) =>
  Object.entries(cargo).reduce(
    (sum, [id, count]) =>
      sum + (isCargo(id) ? JEEP_CARGO[id].kg * (count ?? 0) : 0),
    0,
  );

/** What the load reads of the jeep. */
export interface JeepLoading {
  people: number;
  cargo: Partial<Record<JeepCargo, number>>;
  roof: number;
  trailer: { load: number } | undefined;
  thrown?: readonly boolean[];
}

/** Its mass (kg) and its weight's centre (m: along, across, height), with all it carries and the trailer's tongue. */
export function jeepLoad(jeep: JeepLoading): {
  mass: number;
  along: number;
  across: number;
  height: number;
  tongue: number;
} {
  let mass: number = CJ500D.mass;
  let along = CJ500D.mass * CJ500D.centre.along;
  let across = 0;
  let height = CJ500D.mass * CJ500D.centre.height;
  const add = (kg: number, a: number, c: number, h: number) => {
    mass += kg;
    along += kg * a;
    across += kg * c;
    height += kg * h;
  };
  const people = clamp(Math.round(jeep.people), 0, CJ500D.seats);
  for (let k = 0; k < people; k += 1) {
    const place = JEEP_SEAT_PLACES[k];
    // Those thrown out in a crash are not aboard.
    if (place && !jeep.thrown?.[k])
      add(CJ500D.person, place.along, place.across, place.height);
  }
  // The cargo on the tub floor, between the rear benches; luggage on the rack over the back.
  add(cargoMass(jeep.cargo), -1.2, 0, 0.8);
  add(jeep.roof, -1.0, 0, 1.95);
  // A tenth of the trailer and its load rests on the hitch, behind the rear axle.
  const tongue = jeep.trailer
    ? (CJ500D.trailer.mass + jeep.trailer.load) * 0.1
    : 0;
  add(tongue, -CJ500D.wheelbase / 2 - CJ500D.trailer.hitch, 0, 0.5);
  return {
    mass,
    along: along / mass,
    across: across / mass,
    height: height / mass,
    tongue,
  };
}
