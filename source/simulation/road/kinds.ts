import type { TyreGround } from '../tyre.js';

/**
 * The 1980s Kerala road kinds and what lies along them (spec: docs/superpowers/specs/2026-11-06-roads-design.md).
 * Figures are estimates from IRC practice and the user's road photographs (art/records/m2-road-surfaces.md); the
 * paces are a careful local driver's, not legal limits.
 */

export type RoadKind = 'main' | 'village' | 'laterite' | 'mud';

/** A road across: its carriageway, shoulders and camber, its markings and ruts, and the pace a driver keeps on it. */
export interface CrossSection {
  /** Lanes on the carriageway: two on a main road, one on the rest. */
  lanes: 1 | 2;
  /** The carriageway's width (m). */
  width: number;
  surface: TyreGround;
  /** Either side of the carriageway: width (m), ground, and how far it lies below the carriageway's edge (m). */
  shoulder: { width: number; surface: TyreGround; drop: number };
  /** The fall from the middle to each edge (a share: 0.025 is 2.5%). */
  camber: number;
  /** Faded white dashes down the middle. */
  centreLine: boolean;
  /** Two wheel ruts worn in: their middles either side of the road's (m), width and depth (m); depth 0 for none. */
  ruts: { offset: number; width: number; depth: number };
  /** A careful driver's pace on the open road (km/h). */
  pace: number;
}

export const ROAD_KINDS: Readonly<Record<RoadKind, CrossSection>> = {
  main: {
    lanes: 2,
    width: 5.5,
    surface: 'tar',
    shoulder: { width: 1.2, surface: 'laterite', drop: 0.03 },
    camber: 0.025,
    centreLine: true,
    ruts: { offset: 0, width: 0, depth: 0 },
    pace: 50,
  },
  village: {
    lanes: 1,
    width: 3.5,
    surface: 'tar',
    shoulder: { width: 0.8, surface: 'laterite', drop: 0.04 },
    camber: 0.03,
    centreLine: false,
    ruts: { offset: 0, width: 0, depth: 0 },
    pace: 35,
  },
  laterite: {
    lanes: 1,
    width: 3,
    surface: 'laterite',
    shoulder: { width: 0, surface: 'grass', drop: 0 },
    camber: 0.04,
    centreLine: false,
    ruts: { offset: 0, width: 0, depth: 0 },
    pace: 25,
  },
  mud: {
    lanes: 1,
    width: 2.5,
    surface: 'mud',
    shoulder: { width: 0, surface: 'grass', drop: 0 },
    camber: 0,
    centreLine: false,
    ruts: { offset: 0.7, width: 0.45, depth: 0.08 },
    pace: 15,
  },
};

/** The ground past a road's shoulders. */
export const VERGE: TyreGround = 'grass';
/** Over this far past the shoulder (m) the road's edge eases into the land. */
export const VERGE_BLEND = 3;
/** The shoulder falls away outward at this share. */
export const SHOULDER_FALL = 0.03;

/** A village speed breaker: a steep hump across the road (the test ground's figures). */
export const BREAKER = { length: 1.8, height: 0.12, pace: 8 } as const;
/** A culvert: the road humped over a pipe, low parapet walls on the shoulder line. */
export const CULVERT = {
  length: 10,
  height: 0.3,
  pace: 20,
  parapet: 0.45,
  wall: 0.3,
} as const;
/** A one-lane bridge: kerbs and parapets either side of the carriageway, one vehicle at a time. */
export const BRIDGE = {
  kerb: { width: 0.3, height: 0.15 },
  parapet: { width: 0.2, height: 0.75 },
  pace: 20,
} as const;
/** A pothole in a driver's lane slows them to this (km/h). */
export const POTHOLE_PACE = 20;
/** A bus stop's bay along the road (m), the shoulder paved there, the waiting shed set back from it. */
export const BUS_STOP = {
  bay: 15,
  dwell: 10,
  shed: { length: 4, depth: 2.4, setBack: 1.6 },
} as const;
/** Junctions: a level paved patch this much wider than the widest road's half-width with shoulders (m), camber eased out over `fade` m beyond it, and the pace through. */
export const JUNCTION = { margin: 1.5, fade: 6, pace: 15 } as const;

/** A place along a road: metres from its start, or the point nearest a spot. */
export type Along = number | { x: number; z: number };

export type RoadFeature =
  | { kind: 'breaker'; s: Along }
  | {
      kind: 'pothole';
      s: Along;
      /** Its middle across the road (m, + right of the road's direction), its radius and depth (m). */
      across: number;
      radius: number;
      depth: number;
    }
  | {
      kind: 'broken-edge';
      from: Along;
      to: Along;
      side: 'left' | 'right';
      /** How much carriageway the crumbled edge has eaten (m), and its drop to the shoulder (m). */
      bite: number;
      drop: number;
    }
  | { kind: 'culvert'; s: Along }
  | { kind: 'bridge'; from: Along; to: Along }
  | { kind: 'bus-stop'; s: Along; side: 'left' | 'right' };

export type FeatureKind = RoadFeature['kind'];
