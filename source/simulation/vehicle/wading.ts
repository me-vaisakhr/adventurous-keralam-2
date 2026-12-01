import { GRAVITY } from '../plants.js';
import { clamp } from './units.js';

/**
 * Any vehicle wading through standing water (a ford, a flooded road): the water's drag on the tyres and on the body's
 * front below its floor line, growing with the depth over them and with the speed squared; the extra rolling
 * resistance of tyres pushing through it; the bow wave it raises (over the cabin's floor at speed); the risk of the
 * engine drowning, only once the water and its bow wave reach the air intake; and wet brakes, which lose bite until
 * they dry (with time, faster with use). Pure: the vehicle's step samples the depth under its wheels and applies the
 * forces.
 */

/** Water (kg/m³). */
export const WATER_DENSITY = 1000;

export interface WadingSpec {
  /** Each tyre's width and radius (m): a tyre meets the water over its width, up to its whole height. */
  tyreWidth: number;
  wheelRadius: number;
  /** How many of the wheels (the first in a depths list) lead into the water; the rest follow in their wake. */
  leading: number;
  /** The body's width (m), and its underside's height over the ground (m): below it only the wheels meet the water. */
  width: number;
  floor: number;
  /** The cabin's floor behind the door sills (m): water (and its bow wave) over it comes in. */
  sills: number;
  /** The air intake's mouth over the ground (m): water reaching it drowns the engine. */
  intake: number;
  /** The brakes: water deeper than this (m) reaches the shoes. */
  drums: number;
  /** Drag coefficients: a tyre's face, and the body's front below its floor line (a sloped apron, rounded). */
  tyreCd: number;
  bodyCd: number;
  /** Rolling resistance added at a wheel's full radius of water (a share of the weight). */
  rolling: number;
}

/** Shared by every vehicle: the wake's shelter, the bow wave, and how brakes wet and dry. */
export const WADING = {
  /** A following tyre runs in the leading one's wake: it meets this share of the water's drag. */
  wake: 0.4,
  /** The bow wave rises this share of the speed's head (v²/2g), and at most this many times the depth. */
  bowShare: 0.12,
  bowMost: 0.6,
  /** Wet brakes keep this share of their bite less at worst. */
  wetLoss: 0.55,
  /** Brakes soak through this fast (1/s) under water; dry by themselves with this time constant (s)... */
  soak: 2,
  dryTau: 90,
  /** ... and with use: this much braking energy (J) dries them by a factor of e (a firm stop from 50 km/h). */
  dryEnergy: 150_000,
  /** Water shallower than this (m) is only a wet road. */
  wetFrom: 0.005,
} as const;

/** What wading does to a vehicle now, kept on it between frames (the brakes stay wet a while). */
export interface Wading {
  /** The deepest water under a wheel (m), and the mean under the leading wheels. */
  depth: number;
  front: number;
  /** The bow wave's rise over the water (m) at the speed now. */
  bow: number;
  /** The water (and its bow wave) over the cabin's floor; reaching the intake. */
  overFloor: boolean;
  drowning: boolean;
  /** The water's drag (N, against the motion) and its added rolling resistance (N), as the frame began. */
  drag: number;
  rolling: number;
  /** Drag (N) per (m/s)² of speed at the depth now, for the step's substeps. */
  dragPerSpeed2: number;
  /** The brakes' wetness 0 (dry) – 1 (soaked). */
  brakesWet: number;
}

export const DRY_WADING: Wading = {
  depth: 0,
  front: 0,
  bow: 0,
  overFloor: false,
  drowning: false,
  drag: 0,
  rolling: 0,
  dragPerSpeed2: 0,
  brakesWet: 0,
};

/** Cd × the wetted frontal area (m²): each tyre's face to its depth (the followers' in the wake), the body's front below the water. */
export function wettedDragArea(
  spec: WadingSpec,
  depths: readonly number[],
): number {
  let tyres = 0;
  let front = 0;
  let leading = 0;
  depths.forEach((raw, k) => {
    const depth = clamp(raw, 0, 2 * spec.wheelRadius);
    const face = spec.tyreWidth * depth;
    if (k < spec.leading) {
      tyres += face;
      front += Math.max(0, raw);
      leading += 1;
    } else tyres += face * WADING.wake;
  });
  const bodyDepth = Math.max(0, front / Math.max(1, leading) - spec.floor);
  return spec.tyreCd * tyres + spec.bodyCd * spec.width * bodyDepth;
}

/** The water's drag (N) at `speed` (m/s), with its sign (it grows with the square): the caller subtracts it. */
export function wadingDrag(dragArea: number, speed: number): number {
  return 0.5 * WATER_DENSITY * dragArea * speed * Math.abs(speed);
}

/** The added rolling resistance (N) of tyres pushing through water, under `weight` (N): a magnitude. */
export function wadingRolling(
  spec: WadingSpec,
  depths: readonly number[],
  weight: number,
): number {
  if (depths.length === 0) return 0;
  let share = 0;
  for (const depth of depths)
    share += clamp(depth / spec.wheelRadius, 0, 1) / depths.length;
  return spec.rolling * share * weight;
}

/** The bow wave's rise over still water `depth` deep (m) at `speed` (m/s): the speed's head, capped by the depth. */
export function bowRise(depth: number, speed: number): number {
  if (!(depth > WADING.wetFrom)) return 0;
  const head = (speed * speed) / (2 * GRAVITY);
  return Math.min(WADING.bowMost * depth, WADING.bowShare * head);
}

/** The share of their bite wet brakes keep (1 dry). */
export function brakeBite(wet: number): number {
  return 1 - WADING.wetLoss * clamp(wet, 0, 1);
}

/** Brakes' wetness after `seconds`: soaking under water past the drums, else drying by time and by `braked` (J). */
export function stepBrakesWet(
  wet: number,
  depth: number,
  drums: number,
  braked: number,
  seconds: number,
): number {
  if (depth > drums)
    return 1 - (1 - wet) * Math.exp(-WADING.soak * Math.max(0, seconds));
  const dried = Math.exp(
    -Math.max(0, seconds) / WADING.dryTau -
      Math.max(0, braked) / WADING.dryEnergy,
  );
  const next = wet * dried;
  return next < 1e-4 ? 0 : next;
}

/**
 * Wading as this frame begins, from the depth under each wheel (m; the leading wheels first), the speed (m/s) and the
 * weight (N). The brakes' wetness is carried from `before`: step it with `stepBrakesWet` once the frame's braking is
 * known.
 */
export function wade(
  spec: WadingSpec,
  before: Wading,
  depths: readonly number[],
  speed: number,
  weight: number,
): Wading {
  let depth = 0;
  let front = 0;
  let leading = 0;
  depths.forEach((raw, k) => {
    const d = Math.max(0, raw);
    depth = Math.max(depth, d);
    if (k < spec.leading) {
      front += d;
      leading += 1;
    }
  });
  front /= Math.max(1, leading);
  const wet = depth > WADING.wetFrom;
  const dragArea = wet ? wettedDragArea(spec, depths) : 0;
  const bow = bowRise(front, speed);
  return {
    depth,
    front,
    bow,
    overFloor: wet && front + bow > spec.sills,
    drowning: wet && front + bow >= spec.intake,
    drag: wadingDrag(dragArea, speed),
    rolling: wet ? wadingRolling(spec, depths, weight) : 0,
    dragPerSpeed2: 0.5 * WATER_DENSITY * dragArea,
    brakesWet: before.brakesWet,
  };
}
