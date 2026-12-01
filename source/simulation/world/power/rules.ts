import type { GreeneryKind } from '../types.js';
import type { LineKind } from './config.js';

/**
 * The grid's figures (asset record art/records/m12-power-network.md). Sourced: 8 m / 9 m RCC poles 1/6 buried, the
 * 65 m span limit, Indian Electricity Rules 1956 rules 77 and 79 clearances. EST (estimates, not sourced): the rest,
 * each marked.
 */

/** Overall pole length by kind (m): LT 8, HT 9; an LT pole beside a span across a road is 9 m too (EST, common practice). */
export const POLE_LENGTH: Readonly<Record<LineKind, 8 | 9>> = { lt: 8, ht: 9 };
/** A sixth of a pole is buried. */
export const BURIED = 1 / 6;
/** A pole's height above the ground (m). */
export const aboveGround = (length: number) => length * (1 - BURIED);
/** The pole's collider radius (m), as the contact map gives it. */
export const POLE_RADIUS = 0.18;
/**
 * A road's pole line stands this far out past its shoulder's edge (m, EST): at the road's edge, as Kerala's poles
 * do, which keeps LT conductors rule 79's 1.2 m off bazaar verandas built close to the road.
 */
export const POLE_OUT = 0.3;
/** A pole may slide this far along its line to clear what it may not stand on (m). */
export const SLIDE = 8;
/** No span shorter than this (m, EST). */
export const MIN_SPAN = 5;
/** Two poles of any lines keep this far apart (m, EST). */
export const POLE_GAP = 2;

/** The span compile aims for (m, EST) and the longest allowed (sourced cost-data span). */
export const SPAN: Readonly<Record<LineKind, number>> = { lt: 45, ht: 60 };
export const MAX_SPAN = 65;
/** A deck (water or a bridge) longer than this along a line needs poles on its banks (m). */
export const DECK_RUN = 2 * SLIDE;

/**
 * The catenary parameter, tension over weight per metre (m, EST): LT 45 m spans sag about 0.21 m, HT 60 m about
 * 0.5 m (near 1 % of span, the record's noon-heat figure, with LT strung taut enough to meet rule 77 on 8 m poles).
 */
export const CATENARY: Readonly<Record<LineKind, number>> = {
  lt: 1200,
  ht: 900,
};

/** Rule 77: the lowest conductor above the ground along a street and across one (m). */
export const ALONG: Readonly<Record<LineKind, number>> = { lt: 5.5, ht: 5.8 };
export const ACROSS: Readonly<Record<LineKind, number>> = { lt: 5.8, ht: 6.1 };
/** Rule 79: above a roof (HT 3.7 m EST, from memory) and beside a wall (m). */
export const ABOVE_ROOF: Readonly<Record<LineKind, number>> = {
  lt: 2.5,
  ht: 3.7,
};
export const BESIDE_WALL = 1.2;
/** A tree's crown keeps this far from any wire (m). */
export const TREE_CLEAR = 2;

/** LT conductors one above another (the user's choice), on the road side of the pole: R, Y, B, neutral, street light. */
export const LT_PHASES = ['R', 'Y', 'B', 'N', 'SL'] as const;
/** The top LT conductor this far under the pole's top, the rest this far apart, this far out from the pole (m, EST). */
export const LT_STACK = { top: 0.05, spacing: 0.2, out: 0.15 } as const;
/** HT on a V cross-arm: the outer pins this far either side and below the top, the middle pin on the top (m, EST). */
export const HT_PHASES = ['R', 'Y', 'B'] as const;
export const HT_ARM = { half: 0.7, drop: 0.3, top: 0.2 } as const;
export type Phase = (typeof LT_PHASES)[number];

/** A turn sharper than this at a pole makes it an angle pole: a rail pole with a stay (radians). */
export const TURN_LIMIT = (10 * Math.PI) / 180;
/** A stay's anchor this far from its pole, its egg insulator this high, its wire this far under the top (m, EST). */
export const STAY = { lead: 3.5, egg: 3, below: 0.3, block: 0.4 } as const;
/** A strut (where a stay's anchor would stand on the road): its foot this far out on the other side (m, EST). */
export const STRUT = 1.5;

/** The DP structure: its poles this far apart, its platform this high (m). */
export const DP = { gap: 2.5, platform: 3.5, length: 9 } as const;
/** DP terminals: HT bushings at the top, this far apart along it (m, EST). */
export const DP_HT_GAP = 0.8;

/** The substation yard (m) and its outgoing gantry: this high, feeders this far apart along its front. */
export const YARD = { width: 40, depth: 30, gantry: 8, outlet: 8 } as const;
/** HT phases at a gantry outlet this far apart (m, EST). */
export const OUTLET_PHASE = 0.9;

/** A service drop's longest reach in plan (m, EST). */
export const SERVICE_REACH = 35;
/** A junction's lamp hangs on an LT pole this near it (m, EST), this high, on a bracket this long toward the road. */
export const LAMP_REACH = 25;
export const LAMP_HEIGHT = 5;
export const LAMP_ARM = 1;
/** Street lamps switched by the game clock (EST: the lineman's 18:30, off at dawn). */
export const LAMP_HOURS = { on: 18.5, off: 6 } as const;

/** A building with any of these fixtures is wired (no new flag: the record's rule). */
export const WIRED_FIXTURES: ReadonlySet<string> = new Set([
  'switchboard',
  'lamp',
  'fan',
]);

/**
 * The LT line's resistance to a point (Ω, EST): the transformer's own share plus the conductor's, so the evening peak
 * (electricity.ts `houseVoltage`, 110 A) leaves a lamp 300 m out near 189 V and one 400 m out under 185 V.
 */
export const LINE_OHMS = { base: 0.1, perMetre: 0.0012 } as const;

/** Crown radius by plant kind (m, EST; 0 for shrubs, which stay under the wires). */
export const CROWN: Readonly<Record<GreeneryKind, number>> = {
  'coconut-palm': 4,
  arecanut: 1.5,
  mango: 5,
  jackfruit: 4.5,
  banyan: 10,
  plantain: 1.5,
  croton: 0,
  chembarathi: 0,
  thechi: 0,
  fern: 0,
};
/** The largest a plant grows over its kind's size (greenery.ts). */
export const PLANT_SCALE = 1.2;
