import type { PumpKind } from './config.js';

/**
 * The pump sets' figures (asset record art/records/m12-pump-sets.md). Sourced in the record: the 7 m suction limit,
 * the pump's 1–2 s run-down (pumping.ts `SPIN.pump`). EST (estimates, not sourced): the rest, each marked.
 */

/** A pump's curve and drive (EST: a 3 HP monoblock and a 5 HP diesel set, the record's "parts" table). */
export interface PumpSpec {
  /** The drive's shaft power (W). */
  watts: number;
  /** Flow (L/s) at its rated head, full speed; the head (m) at which it pushes nothing, full speed. */
  ratedFlow: number;
  ratedHead: number;
  shutoffHead: number;
}

export const PUMP_SPECS: Readonly<Record<PumpKind, PumpSpec>> = {
  electric: { watts: 2240, ratedFlow: 6, ratedHead: 6, shutoffHead: 15 },
  diesel: { watts: 3730, ratedFlow: 7, ratedHead: 5, shutoffHead: 13 },
};

/** Suction lift beyond which a pump loses its prime and runs dry (m; pumping.ts `PUMP.maxSuction`). */
export const PUMP_MAX_SUCTION = 7;

/** The pump house (EST, the record): 2.2 m across its door wall, 2 m deep; the cart 1.8 m long, 1 m wide. */
export const PUMP_FOOTPRINT: Readonly<
  Record<PumpKind, { width: number; depth: number }>
> = {
  electric: { width: 2.2, depth: 2 },
  diesel: { width: 1, depth: 1.8 },
};
/** The pump's inlet stands this far over the ground it stands on (m, EST). */
export const PUMP_INLET = 0.3;
/** A well's shaft radius with its parapet (m; the walk grid's well). */
export const PUMP_WELL_RADIUS = 0.9;
/** A pump house stands this far from its well's parapet, the suction pipe crossing the gap (m, EST). */
export const PUMP_WELL_GAP = 0.6;
/** …and its well must be at most this far from its back wall for the rigid suction pipe (m, EST). */
export const PUMP_WELL_REACH = 2;
/** A set on a bank stands this far back from the water's edge (m, EST). */
export const PUMP_BANK_GAP = 1.5;
/** The suction pipe or hose: 6 m (the record's spiral hose). */
export const PUMP_SUCTION_REACH = 6;
/** The cistern stands this far out of the pump house's door wall (m, EST). */
export const PUMP_CISTERN_OUT = 0.6;
/** The delivery's longest run (m, EST): an earth field channel (chaal) from the cistern, a 30 m roll of flat hose. */
export const PUMP_DELIVERY_REACH: Readonly<Record<PumpKind, number>> = {
  electric: 40,
  diesel: 30,
};
/** A flat hose ends this far inside its field, over the bund (m, EST). */
export const PUMP_HOSE_IN = 1;

/**
 * Where a well's water stands in the dry season: this far under the plains (m, EST), the water table following the
 * land's rise above the plains at this share (EST), so a well on the hill draws from far deeper.
 */
export const PUMP_DRY_TABLE = 3;
export const PUMP_TABLE_FOLLOW = 0.5;

/** An electric set must have a fed LT pole (three-phase) within this of its pump house (m, the record's check). */
export const PUMP_REACH = 30;

/**
 * The 3 HP motor on 415 V three-phase (EST): its current per phase running, and the starting current of a
 * direct-on-line start (EST, about 6 times). A loaded pump motor stalls below this share of nominal (EST: a heavier
 * load than electricity.ts's generic motor at 75 %), so it fails to start on a long line's evening sag.
 */
export const PUMP_MOTOR = {
  runAmps: 3.9,
  startAmps: 23,
  stallBelow: 0.8,
} as const;

/** The diesel set's tank (L) and its burn (L/h) at work (EST, the record). */
export const DIESEL_SET = { tank: 6, burn: 0.8 } as const;

/** A field holds this much water before it spills over its far bund (m, EST: ankle deep and a little more)… */
export const FIELD_FULL = 0.1;
/** …and loses this much a game day to seepage and the sun (m; the record's "seeps away over a game day"). */
export const SEEP_PER_DAY = 0.05;

/**
 * When the bot farmers run each set (game hours, EST: early, when the voltage is good; the diesel through the
 * morning). Nobody pumps in the monsoon.
 */
export const PUMP_HOURS: Readonly<
  Record<PumpKind, { start: number; stop: number }>
> = {
  electric: { start: 6.5, stop: 9 },
  diesel: { start: 7, stop: 10 },
};
