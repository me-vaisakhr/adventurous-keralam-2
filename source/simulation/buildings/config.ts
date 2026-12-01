import type { FurnitureKind } from '../furniture/index.js';

/**
 * The 1980s Kerala building kit's settings (docs/superpowers/specs/2026-11-06-building-kit-design.md). A building is
 * a plain-data `BuildingConfig`; `layoutBuilding` (layout.ts) turns it into walls, openings, solids and sockets that
 * the server, the tests and the client's meshes all share. A preset is only a saved config.
 *
 * Frame: metres, origin at the middle of the enclosure on the ground, +y up, the front facing +z, +x to the right
 * seen from the front. Every length snaps to the 5 cm grid, so joints meet exactly.
 */

/** The grid every length snaps to (m). */
export const GRID = 0.05;

/** A length on the grid. */
export const snap = (metres: number): number =>
  Math.round(metres / GRID) * GRID;

export type WallMaterial = 'laterite' | 'whitewash' | 'mud' | 'colourwash';
export type RoofKind =
  | 'tile-hip'
  | 'tile-gable'
  | 'thatch'
  | 'ac-sheet'
  | 'terrace';
export type OpeningKind =
  | 'door'
  | 'double-door'
  | 'window'
  /** A counter window (ration shop): a grille with a pass slot at the sill, one shutter opening inward. */
  | 'hatch'
  /** A shop's open front, shut at night by numbered wooden planks (palaka) standing in a channel. */
  | 'shopfront';
/** A wall of the enclosure, named as seen from outside the front. */
export type Face = 'front' | 'back' | 'left' | 'right';

export interface OpeningConfig {
  face: Face;
  kind: OpeningKind;
  /** The opening's middle along its face, from the face's middle (m), + to the right seen from outside that face. */
  at: number;
  /** 0 the ground storey, 1 the upper. */
  storey?: number;
  /** A shopfront's clear width (m); other kinds have their fixed size. */
  width?: number;
  /** Where a shopfront's planks stand stacked inside: against a wall, centred `at` along it (from its middle). */
  stack?: { face: Face; at: number };
}

/** Furniture and fittings come from the shared definitions (../furniture). */
export type FixtureKind = FurnitureKind;

/**
 * Furniture and fittings on the ground floor or the veranda. `x`, `z` are the middle of its footprint;
 * `facing` is the way its front (or a sitter, or a user) faces. Shelves, mirrors and switchboards are fixed to the
 * wall behind them: their position along that wall is `x` (front and back walls) or `z` (side walls), and the
 * other is ignored.
 */
export interface FixtureConfig {
  kind: FixtureKind;
  x: number;
  z: number;
  facing: Face;
  /** Across its front (m); each kind has a default. */
  length?: number;
  /** A bench's backrest, a chair's arms. */
  back?: boolean;
  arms?: boolean;
}

/** A painted board above the front openings: the shop's name in Malayalam and English. */
export interface SignConfig {
  malayalam: string;
  english: string;
  /** Board and letter colours. */
  ground: number;
  ink: number;
}

/** A front veranda on the plinth, under its own lean-to roof (chaypu) or the upper house's slab. */
export interface VerandaConfig {
  depth: number;
  pillars: number;
  /** Ummarathinna ledges either side of the front door. */
  thinna: boolean;
}

/** An outside stair up a side wall to the upper storey's side door. */
export interface StairConfig {
  face: 'left' | 'right';
}

export interface BuildingConfig {
  id: string;
  name: string;
  /** The enclosure's outside width (along x) and depth (along z), m. */
  width: number;
  depth: number;
  storeys: 1 | 2;
  /** Floor to floor (or to the wall plate), m. */
  floorHeight: number;
  plinth: number;
  wall: { material: WallMaterial; thickness: number; colour?: number };
  /** `parapet: false` leaves a terrace bare (a shed's slab); a terrace has one by default. */
  roof: { kind: RoofKind; pitch: number; overhang: number; parapet?: boolean };
  veranda?: VerandaConfig;
  stair?: StairConfig;
  openings: readonly OpeningConfig[];
  /**
   * A cinema's projection booth over the entrance, inside the front wall: its floor `floor` m above the plinth and
   * `depth` m deep, a front wall with a door and two projector ports, and a stair up the `stair` side wall.
   */
  booth?: { depth: number; floor: number; stair: 'left' | 'right' };
  /** Sides left open (a bus shed's front): no wall; corner pillars and a beam carry the roof. */
  open?: readonly Face[];
  fixtures?: readonly FixtureConfig[];
  sign?: SignConfig;
  /** Lettering painted straight on a wall's outside (a party slogan). */
  paintings?: readonly PaintingConfig[];
  /** The party whose office this is: its flag on the flagpole. */
  party?: PartyId;
  /** 0 new to 1 worn (weathering; drawn by the client). */
  age: number;
  /** Paint on the doors and window shutters (sRGB); each kind has a default. */
  trim?: number;
}

/** Lettering painted on a wall: centred `at` along it (from its middle), `width` across. */
export interface PaintingConfig extends SignConfig {
  face: Face;
  at: number;
  width: number;
}

/**
 * The village's fictional parties (brief section 4). Names, colours and symbols are made up; none is a real
 * Kerala party's.
 */
export type PartyId =
  | 'janapatha-vedi'
  | 'desa-seva-sangham'
  | 'vayal-karshaka-munnani';
export interface Party {
  name: string;
  malayalam: string;
  /** Flag bands top to bottom, and the symbol's colour. */
  bands: readonly number[];
  symbol: 'palm' | 'umbrella' | 'sheaf';
  ink: number;
}
export const PARTIES: Readonly<Record<PartyId, Party>> = {
  'janapatha-vedi': {
    name: 'Janapatha Vedi',
    malayalam: 'ജനപഥ വേദി',
    bands: [0xc62828],
    symbol: 'palm',
    ink: 0xffffff,
  },
  'desa-seva-sangham': {
    name: 'Desa Seva Sangham',
    malayalam: 'ദേശസേവാ സംഘം',
    // Plain teal: three horizontal bands would read as the national flag.
    bands: [0x00695c],
    symbol: 'umbrella',
    ink: 0xffffff,
  },

  'vayal-karshaka-munnani': {
    name: 'Vayal Karshaka Munnani',
    malayalam: 'വയൽ കർഷക മുന്നണി',
    // One band: blue over yellow would read as a national flag.
    bands: [0x1e4fa0],
    symbol: 'sheaf',
    ink: 0xf6c915,
  },
};

/** Each opening's clear size and sill (m). Doors stand on the floor. */
export const OPENING_SIZES: Readonly<
  Record<OpeningKind, { width: number; height: number; sill: number }>
> = {
  door: { width: 0.9, height: 2.0, sill: 0 },
  'double-door': { width: 1.2, height: 2.1, sill: 0 },
  window: { width: 1.0, height: 1.2, sill: 0.8 },
  hatch: { width: 0.6, height: 0.45, sill: 0.95 },
  shopfront: { width: 3.0, height: 2.2, sill: 0 },
};

/** The frame's width round an opening (m); the hole is the clear size plus this each side. */
export const FRAME = 0.06;
/** A shut leaf's play inside its frame, each side (m). */
export const PLAY = 0.003;
/** Least wall between an opening's hole and a corner or another hole (m). */
export const PIER = 0.3;
/** Roof slab thickness, measured square to the slope (m), per kind. */
export const ROOF_THICKNESS: Readonly<Record<RoofKind, number>> = {
  'tile-hip': 0.08,
  'tile-gable': 0.08,
  thatch: 0.22,
  'ac-sheet': 0.03,
  terrace: 0.12,
};
