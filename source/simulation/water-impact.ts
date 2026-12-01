import { GRAVITY } from './plants.js';

/**
 * What a thing does to still water when it hits it, worked out from its
 * mass, speed and size rather than chosen by hand: the cavity it opens, the
 * water it throws aside, and the jet that rebounds. At village scale (a
 * pebble to a person) gravity rules splashes, so the cavity's radius grows
 * with the fourth root of the impact energy: (E / ρg)^¼. A broad, flat
 * thing spreads the same water over its own width, so it slaps a wide,
 * shallow dent. The wave field takes the cavity as a dent of equal volume.
 * Pure, so it is unit-tested; scale constants are order-of-magnitude
 * (unverified) until checked against filmed splashes.
 */

export const IMPACT = {
  /** Fresh water (kg/m³). */
  density: 1000,
  /** Cavity radius per (E / ρg)^¼ (unverified, order of magnitude). */
  cavity: 1,
  /** The rebound jet leaves at about this share of the impact speed (unverified). */
  jet: 0.35,
} as const;

/** Something hitting the water: kg, m/s (into the surface) and its contact radius (m). */
export interface Hit {
  mass: number;
  speed: number;
  size: number;
}

/** A dent for the wave field: its depth (m) and Gaussian width (m). */
export interface Dent {
  strength: number;
  radius: number;
}

export interface WaterImpact {
  /** J */
  energy: number;
  /** kg·m/s */
  momentum: number;
  /** Radius of the cavity it opens (m). */
  cavity: number;
  /** Water thrown aside (m³). */
  volume: number;
  dent: Dent;
  /** Speed (m/s) of the spray and jet thrown back up. */
  jet: number;
}

const checked = (name: string, value: number) => {
  if (!Number.isFinite(value) || value < 0)
    throw new RangeError(`${name} must be a finite number ≥ 0, not ${value}`);
  return value;
};

/**
 * A Gaussian dent of depth s and width r holds 2πr²s of water: the dent
 * that moves `volume`. A field cannot draw a dent narrower than about its
 * cell, so `minRadius` widens it, keeping the volume (it gets shallower).
 */
export function dentOf(volume: number, radius: number, minRadius = 0): Dent {
  const width = Math.max(
    checked('radius', radius),
    checked('minRadius', minRadius),
  );
  if (width === 0) return { strength: 0, radius: 0 };
  return {
    strength: checked('volume', volume) / (2 * Math.PI * width * width),
    radius: width,
  };
}

export function waterImpact(hit: Hit, minRadius = 0): WaterImpact {
  const mass = checked('mass', hit.mass);
  const speed = checked('speed', hit.speed);
  const size = checked('size', hit.size);
  const energy = 0.5 * mass * speed * speed;
  const cavity = IMPACT.cavity * (energy / (IMPACT.density * GRAVITY)) ** 0.25;
  // A hemispherical cavity's water.
  const volume = (2 / 3) * Math.PI * cavity ** 3;
  // It cannot open less than its own width; most of a Gaussian dent lies within √2 r.
  const dent = dentOf(volume, Math.max(cavity, size) / Math.SQRT2, minRadius);
  return {
    energy,
    momentum: mass * speed,
    cavity,
    volume,
    dent,
    jet: IMPACT.jet * speed,
  };
}

/**
 * A floating thing bobbing by `rise` (m, either way) pushes aside its
 * waterline's area times that: the rings it sends out.
 */
export function bobDent(
  waterlineArea: number,
  rise: number,
  minRadius = 0,
): Dent {
  const area = checked('waterlineArea', waterlineArea);
  const radius = Math.sqrt(area / Math.PI) / Math.SQRT2;
  return dentOf(area * Math.abs(rise), radius, minRadius);
}
