import { GRAVITY } from './plants.js';

/**
 * Bulk goods in a gunny sack or a basket: what they weigh by volume, the
 * steepest slope they heap to, and how they run out of a hole. Grain does
 * not run like water: its flow through a hole is the same however full the
 * sack (Beverloo's law: the grains arch over the hole and only those just
 * above it fall), it jams in a hole only a few grains wide, and what runs
 * out heaps into a cone at its angle of repose. Pure, so it is unit-tested;
 * the values are rounded and unverified.
 */

export type BulkGoods =
  | 'rice'
  | 'paddy'
  | 'copra'
  | 'onions'
  | 'mangoes'
  | 'coconuts';

export interface Goods {
  /** Bulk density, air gaps and all (kg/m³). */
  bulk: number;
  /** Angle of repose: the steepest its heap stands (rad). */
  repose: number;
  /** A grain's or a piece's size across (m). */
  size: number;
  /** One piece (kg); grain is weighed, not counted. */
  piece: number;
}

export const GOODS: Readonly<Record<BulkGoods, Goods>> = {
  // Milled rice: small, hard, slippery grains.
  rice: { bulk: 830, repose: 0.58, size: 0.003, piece: 0.00002 },
  // Paddy: in the husk, lighter and rougher.
  paddy: { bulk: 580, repose: 0.63, size: 0.004, piece: 0.00003 },
  // Copra: dried coconut-meat cups and pieces.
  copra: { bulk: 450, repose: 0.7, size: 0.04, piece: 0.03 },
  onions: { bulk: 600, repose: 0.55, size: 0.065, piece: 0.14 },
  mangoes: { bulk: 560, repose: 0.5, size: 0.085, piece: 0.3 },
  // Husked coconuts, a fist of fibre left round the nut.
  coconuts: { bulk: 420, repose: 0.45, size: 0.13, piece: 0.7 },
};

/** Beverloo's law: its constant, and the edge band a grain wide that does not flow (in grain sizes). */
export const BEVERLOO = { c: 0.58, k: 1.5 } as const;

/**
 * Grain running out of a round hole `hole` m across (kg/s): the same at any
 * depth of grain above it; nothing when the hole is too few grains wide and
 * they jam across it.
 */
export function grainFlow(goods: BulkGoods, hole: number): number {
  const { bulk, size } = GOODS[goods];
  const free = hole - BEVERLOO.k * size;
  if (free <= 0) return 0;
  return BEVERLOO.c * bulk * Math.sqrt(GRAVITY) * free ** 2.5;
}

/** The cone `volume` m³ of grain heaps into on flat ground, at its angle of repose. */
export function pileCone(
  goods: BulkGoods,
  volume: number,
): { radius: number; height: number } {
  const slope = Math.tan(GOODS[goods].repose);
  const radius = Math.cbrt((3 * Math.max(0, volume)) / (Math.PI * slope));
  return { radius, height: radius * slope };
}

/** A 1980 gunny sack: jute, a "50 kg" rice sack, standing open. */
export const SACK = {
  radius: 0.22,
  height: 0.58,
  /** Kept free at the top to tie or roll the mouth (m). */
  mouth: 0.08,
  /** Its jute (kg), and how much water a soaked sack takes up for each kg of it. */
  jute: 0.65,
  soaks: 1.4,
} as const;

/** What a sack holds (m³): its round body below the mouth. */
export const SACK_VOLUME =
  Math.PI * SACK.radius * SACK.radius * (SACK.height - SACK.mouth);

/** A sack of `goods`, `fill` 0–1 full, `wetness` 0–1: its weight (kg). */
export function sackMass(goods: BulkGoods, fill: number, wetness = 0): number {
  const share = Math.min(1, Math.max(0, fill));
  const soaked = Math.min(1, Math.max(0, wetness));
  return (
    SACK.jute * (1 + SACK.soaks * soaked) +
    SACK_VOLUME * share * GOODS[goods].bulk
  );
}
