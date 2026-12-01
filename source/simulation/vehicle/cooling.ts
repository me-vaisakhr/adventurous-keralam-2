import { clamp } from './units.js';

/**
 * A water-cooled engine's radiator: about a third of the fuel's heat goes into the coolant, which the air through
 * the radiator (by road speed and the fan) carries away once the thermostat opens. Short of water it cools less and
 * boils; holed, it loses water by the minute. (`car.ts`'s model.) Rounded, unverified.
 */
export interface CoolingSpec {
  /** The thermostat opens at (°C). */
  thermostat: number;
  /** The coolant boils at (°C). */
  boils: number;
  /** The engine seizes at (°C). Not acted on here: the caller (the powertrain) seizes the engine. */
  seizes: number;
  /** The share (0–1) of the fuel's heat that goes into the coolant. */
  heatShare: number;
  /** Cooling with the car still and the engine off, per °C of coolant over the air (W/°C). */
  still: number;
  /** Extra cooling per m/s of air through the radiator (W/°C per m/s). */
  perSpeed: number;
  /** Extra cooling from the fan while the engine runs (W/°C). */
  fan: number;
  /** Coolant (L), its heat capacity (J/°C per L), the engine iron warmed with it (J/°C). */
  litres: number;
  capacity: number;
  iron: number;
  /** The fuel's heat (J/L). */
  fuelEnergy: number;
}

export interface CoolingInput {
  /** Fuel burnt (L/s). */
  burnLps: number;
  /** Air through the radiator from road speed (m/s). */
  airSpeed: number;
  running: boolean;
  air: number;
  /** Water lost through a hole (L/min). */
  leak: number;
  /** The water pump turns (the fan belt is on); without it the water barely moves and the fan is still. Default true. */
  pump?: boolean;
  /** The radiator cap is off: no pressure, so it boils at about 100 °C instead of its rated point, and boils away faster. */
  capOff?: boolean;
}

/** Unpressurised (its cap off), water boils at this (°C). */
const OPEN_BOIL = 100;
/** Water boiled off a second (L/s), capped and with the cap off. */
const BOIL_OFF = { capped: 0.02, open: 0.06 } as const;
/** Without the pump only this share of the water moves (the thermosiphon); the thermostat shut, this share leaks by. */
const PUMPLESS_FLOW = 0.1;
const SHUT_FLOW = 0.08;

/**
 * The temperature (°C) the coolant boils at: its rated point under the cap's pressure, about 100 °C (never above the
 * rated point) with the cap off. The one place that says so: the step and its callers' 'boiling' edges both use it.
 */
export function boilingPoint(spec: CoolingSpec, capOff: boolean): number {
  return capOff ? Math.min(spec.boils, OPEN_BOIL) : spec.boils;
}

/**
 * Coolant temperature (°C) and water (L) after `seconds`, and whether it is boiling. One explicit Euler step: with the
 * thermostat open it overshoots past about 10 s, so callers step it a second or less at a time (the powertrain's slow
 * step is a frame).
 */
export function stepCooling(
  spec: CoolingSpec,
  coolant: number,
  water: number,
  input: CoolingInput,
  seconds: number,
): { coolant: number; water: number; boiling: boolean } {
  const waterShare = clamp(water / spec.litres, 0, 1);
  const pump = input.pump !== false;
  const capOff = input.capOff === true;
  const flowing =
    (coolant > spec.thermostat ? 1 : SHUT_FLOW) * (pump ? 1 : PUMPLESS_FLOW);
  // The fan is on the same belt as the pump.
  const fanning = input.running && pump;
  const through = Math.abs(input.airSpeed) + (fanning ? 3 : 0);
  const cooled =
    (coolant - input.air) *
    (spec.still + spec.perSpeed * through + (fanning ? spec.fan : 0)) *
    flowing *
    waterShare;
  const heat = input.burnLps * spec.fuelEnergy * spec.heatShare;
  const warmth = spec.iron + spec.capacity * water;
  const next = coolant + ((heat - cooled) / warmth) * seconds;
  const boiling = next > boilingPoint(spec, capOff);
  const boilOff = capOff ? BOIL_OFF.open : BOIL_OFF.capped;
  const left = Math.max(
    0,
    water - (input.leak / 60) * seconds - (boiling ? boilOff * seconds : 0),
  );
  return { coolant: next, water: left, boiling };
}
