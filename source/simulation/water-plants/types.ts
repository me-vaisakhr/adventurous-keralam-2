import type { FishWater, FishWaterKind } from '../fish/types.js';

/**
 * Water life, plants (spec docs/superpowers/specs/2026-11-12-fish-and-water-plants-design.md): water lily (ambal),
 * lotus (thamara), water hyacinth (kulavazha) and the floating duckweed-and-salvinia film (paayal). Ambient and
 * client-only like the fish: seeded from the water body, changed by the hour, the season and rain.
 */

export type WaterPlantKind = 'ambal' | 'thamara' | 'kulavazha' | 'paayal';

/** The water a plant lives in: the same shape the fish use. */
export type PlantWater = FishWater;

export interface WaterPlantSpec {
  kind: WaterPlantKind;
  waters: readonly FishWaterKind[];
  /** The water depth it roots in (m); floaters ignore it but need at least the first. */
  depth: readonly [number, number];
  /** Plants (or mats) per square metre of suitable water, and how many grow together in one colony. */
  density: number;
  colony: readonly [number, number];
  /** How far a colony spreads round its middle (m). */
  spread: number;
  /** Its size (m): a pad's or rosette's radius, or a paayal raft's. */
  size: readonly [number, number];
  /** Floats free and drifts with wind and current (hyacinth, paayal); its share of the wind's surface drift. */
  drifts?: { windage: number };
  /** Its pads and flowers stand this far above the water (lotus). */
  raised?: readonly [number, number];
  /** Share of plants carrying a flower. */
  flowering: number;
}

export interface WaterPlant {
  id: string;
  spec: WaterPlantSpec;
  x: number;
  z: number;
  size: number;
  /** Which way its pad's notch or its leaves face (rad). */
  heading: number;
  /** 0 or 1: the white night lily or the purple day lily; unused by the others. */
  variant: 0 | 1;
  flower: boolean;
  /** How high its pad and flower stand over the water (m; 0 for floating ones). */
  raised: number;
  /** For swimming later: the stalk from the bed to the surface (m), 0 for free floaters. */
  stem: number;
  /** Its place in its kind's order of thinning: the first to go when cover falls (0–1). */
  rank: number;
}
