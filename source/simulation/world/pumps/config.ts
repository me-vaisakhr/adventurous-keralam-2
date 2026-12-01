import type { Spot } from '../../village.js';

/**
 * Vayalkara's farm pump sets as configuration (asset record art/records/m12-pump-sets.md, approved 2026-11-07): an
 * electric set in a laterite pump house with a tiled roof, or a diesel set on a hand-cart (run by bots in v1). Each
 * is placed by its anchors, never by hand: compile stands it beside its source on the side toward the field it feeds,
 * its delivery running into that field.
 */

export type PumpKind = 'electric' | 'diesel';

/**
 * What a set draws from: a well (a `props` well, its own new one beside a pump house), or a water line (a canal or
 * the river) at the point of it nearest `near`.
 */
export type PumpSource = { well: string } | { water: string; near: Spot };

export interface PumpSetConfig {
  id: string;
  kind: PumpKind;
  source: PumpSource;
  /** The paddy field (a `PaddyField` id) its delivery runs into. */
  field: string;
}
