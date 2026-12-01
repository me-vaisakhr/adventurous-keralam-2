import { slopeSpeedFactor, isTooSteep } from './slope.js';
import { FRESH_STAMINA, movementSpeed, type Gait } from './stamina.js';

/**
 * A midland Kerala hillside (kunnu) and the laterite faces cut into it: how
 * fast a person walks up and down it, whether a dropped coconut rolls, how
 * rain soaks in or runs off and washes the bare soil down, and when a
 * monsoon-soaked slope or a cut face gives way. The landslip is the
 * standard infinite-slope factor of safety with the soil's suction lost as
 * it wets; a cut face stands up to the Rankine critical height. The soil
 * is lateritic earth over softer clay (lithomarge); its strength, depth and
 * the erosion rate are rounded textbook values (unverified).
 */

const GRAVITY = 9.81;
const DEGREES = Math.PI / 180;

export const HILL = {
  /** Lateritic soil over the slip surface: depth (m), unit weight (kN/m³), friction angle. */
  soil: { depth: 2, weight: 18, friction: 32 * DEGREES },
  /** Its true cohesion (kPa), and the extra its suction gives while it is dry. */
  cohesion: 5,
  suction: 20,
  water: 9.81,
  /** Water the soil column holds when full, and what it holds by suction before water collects on the slip surface (mm). */
  holds: 700,
  fieldCapacity: 250,
  /** How fast rain soaks in, bare and under grass (mm/h). */
  soaks: { bare: 15, grass: 30 },
  /** The water in it drains down the slope with this half-life (h). */
  drainHalfLife: 72,
  /** Bulk density of the soil (kg/m³), to turn soil washed off into depth. */
  density: 1500,
} as const;

export const gradeOf = (degrees: number) => Math.tan(degrees * DEGREES);
export const degreesOf = (grade: number) => Math.atan(grade) / DEGREES;

/** Walking speed (m/s) straight up and straight down a slope, and whether it is too steep to walk. */
export function slopeWalk(
  grade: number,
  gait: Gait = 'walk',
): { up: number; down: number; tooSteep: boolean } {
  const flat = movementSpeed(gait, FRESH_STAMINA);
  return {
    up: flat * slopeSpeedFactor(Math.abs(grade)),
    down: flat * slopeSpeedFactor(-Math.abs(grade)),
    tooSteep: isTooSteep(grade),
  };
}

export interface Roller {
  name: string;
  /** Its moment of inertia as a share of m·r²: 0.4 solid ball, 0.67 hollow. */
  inertia: number;
  /** Rolling resistance on short grass and on bare laterite. */
  resistance: { grass: number; bare: number };
}

export const ROLLERS = {
  coconut: {
    name: 'Coconut',
    inertia: 0.5,
    // The husk is fibrous and lumpy: it stops easily on grass.
    resistance: { grass: 0.18, bare: 0.08 },
  },
  ball: {
    name: 'Rubber ball',
    inertia: 0.67,
    resistance: { grass: 0.06, bare: 0.02 },
  },
  stone: {
    name: 'Laterite stone',
    inertia: 0.4,
    resistance: { grass: 0.3, bare: 0.15 },
  },
} as const satisfies Record<string, Roller>;

/** Acceleration (m/s²) down the slope of a body rolling on it; negative means it is slowing. */
export function rollingAcceleration(
  grade: number,
  roller: Roller,
  grass: boolean,
): number {
  const angle = Math.atan(Math.abs(grade));
  const resistance = grass ? roller.resistance.grass : roller.resistance.bare;
  return (
    (GRAVITY * (Math.sin(angle) - resistance * Math.cos(angle))) /
    (1 + roller.inertia)
  );
}

/** Whether a body set down at rest starts to roll (it needs a little more than its rolling resistance). */
export const startsRolling = (grade: number, roller: Roller, grass: boolean) =>
  Math.abs(grade) >
  1.3 * (grass ? roller.resistance.grass : roller.resistance.bare);

export interface SlopeWater {
  /** Water in the soil column (mm). */
  stored: number;
}

export const DRY_SLOPE: SlopeWater = { stored: 120 };

export interface SlopeStep {
  water: SlopeWater;
  /** Rain that could not soak in and ran down the face (mm/h). */
  runoff: number;
  /** Soil washed off each square metre over the step (kg). */
  washed: number;
}

/**
 * Soil washed off (kg/m² each hour) by water running over the slope: more
 * with more and faster water, much more on steep ground, and almost none
 * under grass, whose roots and mat hold it (rounded, unverified).
 */
export function washRate(runoff: number, grade: number, grass: number) {
  if (runoff <= 0) return 0;
  const cover = Math.min(1, Math.max(0, grass));
  return (
    0.003 *
    runoff *
    (runoff / 10) ** 0.4 *
    (Math.abs(grade) / 0.2) ** 1.3 *
    (1 - 0.95 * cover)
  );
}

/** Advance the slope's water through `hours` of rain (mm/h); `grass` is its cover, 0 bare to 1. */
export function stepSlope(
  start: SlopeWater,
  rain: number,
  grade: number,
  grass: number,
  hours: number,
): SlopeStep {
  const dt = Math.max(0, hours);
  const cover = Math.min(1, Math.max(0, grass));
  const rate = HILL.soaks.bare + (HILL.soaks.grass - HILL.soaks.bare) * cover;
  const room = Math.max(0, HILL.holds - start.stored);
  const soaked = Math.min(Math.max(0, rain) * dt, rate * dt, room);
  const runoff = dt > 0 ? Math.max(0, rain - soaked / dt) : 0;
  // Water held by suction stays; the rest drains away along the slip surface.
  const free = Math.max(0, start.stored + soaked - HILL.fieldCapacity);
  const drained = free * (1 - 0.5 ** (dt / HILL.drainHalfLife));
  return {
    water: { stored: start.stored + soaked - drained },
    runoff,
    washed: washRate(runoff, grade, cover) * dt,
  };
}

/** How wet the soil is, 0 dry to 1 soaked through. */
export const slopeWetness = (water: SlopeWater) =>
  Math.min(1, Math.max(0, water.stored / HILL.holds));

/** How high the water stands over the slip surface, as a share of the soil's depth. */
export const waterTable = (water: SlopeWater) =>
  Math.min(
    1,
    Math.max(
      0,
      (water.stored - HILL.fieldCapacity) / (HILL.holds - HILL.fieldCapacity),
    ),
  );

/** The soil's cohesion now (kPa): its suction goes as it wets. */
const cohesionOf = (water: SlopeWater) =>
  HILL.cohesion + HILL.suction * (1 - slopeWetness(water));

/**
 * The slope's factor of safety against a slip of its soil layer: above 1 it
 * holds, below 1 it slides (infinite slope, water flowing parallel to it).
 */
export function safetyFactor(grade: number, water: SlopeWater): number {
  const angle = Math.atan(Math.abs(grade));
  if (angle < 1e-3) return Infinity;
  const { depth, weight, friction } = HILL.soil;
  const holding = cohesionOf(water);
  const pushed = weight * depth * Math.sin(angle) * Math.cos(angle);
  const buoyed = 1 - (waterTable(water) * HILL.water) / weight;
  return holding / pushed + (buoyed * Math.tan(friction)) / Math.tan(angle);
}

/**
 * The tallest vertical cut (m) the soil stands in now (Rankine, with a
 * water-filled tension crack when soaked): a dry laterite face stands
 * several metres; a soaked one slumps.
 */
export function cutFaceLimit(water: SlopeWater): number {
  const { weight, friction } = HILL.soil;
  const dry =
    (4 * cohesionOf(water) * Math.tan(Math.PI / 4 + friction / 2)) / weight;
  // Water in the crack behind the face pushes it out: up to a third less when soaked.
  return dry * (1 - waterTable(water) / 3);
}

/** Depth (mm) of soil washed off by `kg` per square metre. */
export const washedDepth = (kg: number) => (kg / HILL.density) * 1000;
