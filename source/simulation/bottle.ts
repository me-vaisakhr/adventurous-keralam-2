import type { BottleKind } from '@ak/contracts';
import { BOTTLES } from './insect-jar.js';
import { GRAVITY } from './plants.js';

/**
 * A glass bottle in water: what it weighs (its glass, and the water in it),
 * how much it holds, and how fast water gets in at its mouth. Empty and
 * corked it floats, its glass outweighed by the water it pushes aside.
 * Its heavy base hangs lowest, so it floats tipped neck-up with the mouth
 * clear; open, the ripples (more in wind) slop water over the mouth, the
 * water inside stands it more upright and sinks it lower, until the mouth
 * goes under and it floods (orifice flow, faster the deeper the mouth, a
 * narrow neck glugging) and goes down. Each bottle is taken as a ball of
 * the same outside volume for the float model (floating.ts). Pure, so it is
 * unit-tested; the shapes are rounded and unverified.
 */

export const GLASS = {
  /** Soda-lime glass (kg/m³). */
  density: 2500,
  /** Orifice flow: discharge coefficient. */
  discharge: 0.6,
  /** Ripples slop water over a mouth this close to the surface (m), and wind waves this much more per m/s. */
  slop: 0.002,
  windSlop: 0.003,
  /** Afloat it lies at this angle above level (rad) empty, standing to `full` as it fills. */
  empty: 0.5,
  full: 1.3,
} as const;

/**
 * Each kind's shape: the share of a cylinder of its height and radius it fills (its shoulders and neck), and its
 * wall (m). A Codd-neck soda bottle is long-necked and thick-walled (it holds the gas); a kuppi thin; a jar nearly
 * a cylinder.
 */
export const SHAPES: Readonly<
  Record<BottleKind, { fills: number; wall: number }>
> = {
  kuppi: { fills: 0.6, wall: 0.0025 },
  soda: { fills: 0.5, wall: 0.005 },
  jar: { fills: 0.85, wall: 0.003 },
};

/**
 * Each bottle's mouth: its radius (m), and the share of free flow it lets in. Air in it must get out at the same
 * mouth: a narrow neck glugs, water in and air out by turns; a wide mouth lets the air out beside the water.
 */
export const MOUTHS: Readonly<
  Record<BottleKind, { radius: number; glug: number }>
> = {
  kuppi: { radius: 0.008, glug: 0.3 },
  soda: { radius: 0.009, glug: 0.3 },
  jar: { radius: 0.03, glug: 0.8 },
};

export interface BottleBody {
  /** Its glass (kg). */
  glass: number;
  /** What it holds (m³). */
  capacity: number;
  /** Its outside volume (m³), and the radius of a ball that size (m). */
  volume: number;
  radius: number;
}

/** A bottle's glass, capacity and size, from its height and radius. */
export function bottleBody(kind: BottleKind): BottleBody {
  const { height, radius } = BOTTLES[kind];
  const { fills, wall } = SHAPES[kind];
  const volume = Math.PI * radius * radius * height * fills;
  // Its wall: the side and the base.
  const surface =
    2 * Math.PI * radius * height * fills + Math.PI * radius * radius;
  const glassVolume = surface * wall;
  return {
    glass: glassVolume * GLASS.density,
    capacity: Math.max(0, volume - glassVolume),
    volume,
    radius: Math.cbrt((3 * volume) / (4 * Math.PI)),
  };
}

/** The ball the float model moves: the glass and the water in it (m³), the bottle's size. */
export function bottleBall(
  kind: BottleKind,
  waterInside: number,
): { mass: number; radius: number } {
  const body = bottleBody(kind);
  const water = Math.min(body.capacity, Math.max(0, waterInside));
  return { mass: body.glass + water * 1000, radius: body.radius };
}

/**
 * Water running in at an open mouth (m³/s), the mouth `below` m under the
 * surface (negative: above it), in wind `wind` m/s: within the ripples'
 * reach of the surface, they slop a little over it.
 */
export function inflow(kind: BottleKind, below: number, wind = 0): number {
  const mouth = MOUTHS[kind];
  const area = Math.PI * mouth.radius ** 2;
  const head = below + GLASS.slop + GLASS.windSlop * Math.max(0, wind);
  if (head <= 0) return 0;
  return mouth.glug * GLASS.discharge * area * Math.sqrt(2 * GRAVITY * head);
}

/** The angle above level (rad) a bottle afloat lies at, `filled` 0–1. */
export function floatAngle(filled: number): number {
  const share = Math.min(1, Math.max(0, filled));
  return GLASS.empty + (GLASS.full - GLASS.empty) * share;
}

/**
 * How far under the surface (m) the mouth of a bottle afloat is (negative:
 * above it), with `waterInside` m³ in it: standing neck-up, as much of its
 * height shows above the water as it has buoyancy to spare (the share of
 * its volume its weight does not need); with none to spare the mouth is at
 * the surface, and it floods.
 */
export function mouthBelow(kind: BottleKind, waterInside: number): number {
  const body = bottleBody(kind);
  const ball = bottleBall(kind, waterInside);
  const spare = 1 - ball.mass / (body.volume * 1000);
  return -spare * BOTTLES[kind].height;
}
