import type { QuarterTurn } from '../../buildings/index.js';
import type { Along } from '../../road/kinds.js';
import type { Spot } from '../../village.js';

/**
 * The village grid as configuration (asset record art/records/m12-power-network.md, approved 2026-11-07): KSEB's
 * 33/11 kV substation, its 11 kV feeders, double-pole transformers, and the 11 kV (HT) and low-tension (LT) lines
 * that follow the roads. Poles are never placed by hand: compile drops them along each line.
 */

export type LineKind = 'ht' | 'lt';

/** Which side of its way a line runs on: the left or right of the direction it is laid in. */
export type LineSide = 'left' | 'right';

/** A 33/11 kV substation: a fenced yard (40 × 30 m) whose front (local +z, turned by `turns`) faces its road. */
export interface SubstationConfig {
  id: string;
  name: string;
  /** The yard's middle. */
  x: number;
  z: number;
  turns: QuarterTurn;
  /** The road its front (and its control room's door, power/control-room.ts) faces. */
  road: string;
}

/**
 * An 11 kV feeder leaving a substation's gantry. Each has its own outage schedule: `seed` drives power.ts
 * `outageInHour`, so the market feeder's 1980 keeps today's chayakada and PowerService unchanged.
 */
export interface FeederConfig {
  id: string;
  name: string;
  substation: string;
  seed: number;
}

export type Kva = 25 | 63 | 100;

/**
 * A double-pole (DP) transformer, 11 kV to 433 V: two 9 m poles 2.5 m apart along its local x, the platform between
 * them. It hangs off the nearest HT pole of its feeder.
 */
export interface TransformerConfig {
  id: string;
  name: string;
  x: number;
  z: number;
  turns: QuarterTurn;
  kva: Kva;
  feeder: string;
}

/**
 * A stretch of a line: along a road from `start` to `end` (default its whole length in `dir`), or straight through
 * `points` across open ground (a spur through a compound, or a short cut across fields, as real lines take).
 */
export type LineLeg =
  | { road: string; dir?: 1 | -1; start?: Along; end?: Along }
  | { points: readonly Spot[] };

export interface PowerLineConfig {
  id: string;
  kind: LineKind;
  /**
   * What feeds it: an HT line a feeder (from its substation's gantry) or another HT line; an LT line a transformer or
   * another LT line. A line fed by another is tapped from that line's nearest pole.
   */
  from: string;
  /** Its way, in order: road legs keep `side`, so a line round a junction stays on its side. */
  legs: readonly LineLeg[];
  side: LineSide;
  /** The span compile aims for (m); default LT 45, HT 60. */
  span?: number;
  /** The longest span this line may make where no pole can stand: a river crossing (m). */
  crossing?: number;
}

export type LampFitting = 'tube' | 'bulb';

/** A street lamp beyond the default one at every named junction: on the LT pole nearest the point. */
export interface LampConfig {
  id: string;
  road: string;
  at: Along;
  side: LineSide;
  /** Default: a tube on a main road, a bulb in an enamel shade elsewhere. */
  fitting?: LampFitting;
}

export interface PowerConfig {
  substations?: readonly SubstationConfig[];
  feeders?: readonly FeederConfig[];
  transformers?: readonly TransformerConfig[];
  lines?: readonly PowerLineConfig[];
  lamps?: readonly LampConfig[];
}
