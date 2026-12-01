import { clamp } from './units.js';

/**
 * A dashboard's needles and lamps. The speedometer and odometer are cable-driven, so they read with or without the
 * key; the odometer is a mechanical drum and reads the distance as it is, with no lag. The fuel and temperature gauges
 * are electric: live only with the ignition on, falling to rest with it off; each needle lags, the fuel gauge slowest
 * (3 s), so only slosh kept up for seconds (a long climb, hard braking down a ghat) leans it, and a passing jolt does
 * not show. The temperature needle never reads below its rest stop. The charge lamp lights with the key on and the
 * dynamo not charging (engine stopped, or a broken fan belt); the oil lamp with the key on and no oil pressure. A
 * reading that is not a finite number counts as rest (nothing, the needle's stop, or the odometer's last reading), so
 * one bad input cannot stick a needle. Rounded lags, unverified.
 */
export interface Gauges {
  /** Speedometer (km/h), fuel (0 empty – 1 full), temperature (°C), odometer (km). */
  speed: number;
  fuel: number;
  temp: number;
  odometer: number;
  chargeLamp: boolean;
  oilLamp: boolean;
}

export interface GaugeInput {
  ignition: boolean;
  speedKmh: number;
  /** The tank's fill 0–1, the coolant (°C). */
  fuelShare: number;
  coolant: number;
  /** Whether the dynamo is charging, and whether the engine has oil pressure. */
  charging: boolean;
  oilPressure: boolean;
  /**
   * How hard the fuel sloshes along the car (g), + speeding up: the fuel is thrown back towards the sender, and the
   * needle reads high; braking, low. Clamped to ±1.
   */
  slosh: number;
  /** The distance the car has gone (km). */
  odometerKm: number;
}

/**
 * Where the needles rest with the key off: empty, and the temperature needle on its stop (°C). Frozen: copy it to start
 * a dashboard from it.
 */
export const GAUGES_AT_REST: Readonly<Gauges> = Object.freeze({
  speed: 0,
  fuel: 0,
  temp: 40,
  odometer: 0,
  chargeLamp: false,
  oilLamp: false,
});

/** Each needle's lag (s), and how far a full g of slosh moves the fuel needle (share of the tank). */
const LAG = { speed: 0.3, fuel: 3, temp: 4 } as const;
const SLOSH = 0.04;

const towards = (now: number, target: number, lag: number, seconds: number) =>
  now + (target - now) * (1 - Math.exp(-seconds / lag));

/** The value, or `rest` when it is not a finite number. */
const finite = (value: number, rest: number) =>
  Number.isFinite(value) ? value : rest;

export function stepGauges(
  g: Gauges,
  input: GaugeInput,
  rawSeconds: number,
): Gauges {
  const seconds = Math.max(0, rawSeconds);
  const slosh = clamp(finite(input.slosh, 0), -1, 1);
  const fuelTarget = input.ignition
    ? clamp(finite(input.fuelShare, 0) + SLOSH * slosh, 0, 1)
    : GAUGES_AT_REST.fuel;
  const tempTarget = input.ignition
    ? Math.max(GAUGES_AT_REST.temp, finite(input.coolant, GAUGES_AT_REST.temp))
    : GAUGES_AT_REST.temp;
  return {
    speed: towards(
      g.speed,
      Math.abs(finite(input.speedKmh, 0)),
      LAG.speed,
      seconds,
    ),
    fuel: towards(g.fuel, fuelTarget, LAG.fuel, seconds),
    temp: towards(g.temp, tempTarget, LAG.temp, seconds),
    odometer: Math.max(0, finite(input.odometerKm, g.odometer)),
    chargeLamp: input.ignition && !input.charging,
    oilLamp: input.ignition && !input.oilPressure,
  };
}
