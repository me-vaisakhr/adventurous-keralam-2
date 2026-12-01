import type { Along } from '../../road/kinds.js';
import type { Leg } from '../../road/route.js';
import type { WallSide } from '../types.js';

/**
 * What stands beside the roads as configuration (asset record art/records/m12-roadside-furniture.md, approved
 * 2026-11-07): PWD kilometre and 200 m stones on the main road (a district road: black-topped stones), village name
 * boards, letter boxes, kerbs at the kavala, and the bus stops' name boards. Lettering is Malayalam over English.
 * Culvert paint and parapet seats, and the lime bands on trees by the junctions, follow from the roads and plants
 * themselves (compile), with no config of their own.
 */

export interface PlaceName {
  malayalam: string;
  english: string;
}

/** The road's class, which colours the stone's top (district road: black). Village roads get no stones in v1. */
export type RoadClass = 'mdr';

/** A line of stones along a run of roads: a km stone each kilometre from `zero`, 200 m stones between. */
export interface MilestoneRunConfig {
  id: string;
  /** The roads in order, end to end (the roads kit's legs). */
  legs: readonly Leg[];
  /** The side of the run (in the legs' direction) the stones stand on. */
  side: 'left' | 'right';
  class: RoadClass;
  /** The node counted from (km 0) and its name, on each stone's front. */
  zero: PlaceName & { node: string };
  /** The places toward the run's start and its end, on the stones' sides with their distances. */
  ends: readonly [PlaceName & { node: string }, PlaceName & { node: string }];
}

/**
 * A village name board at its edge: on `side` of `road` at `at`, its face turned to the traffic coming in (`toward`
 * 1: those travelling in the road's own direction read it; −1 those travelling against it).
 */
export interface NameBoardConfig extends PlaceName {
  id: string;
  road: string;
  at: Along;
  side: 'left' | 'right';
  toward: 1 | -1;
}

export type LetterBoxKind = 'wall' | 'post' | 'pillar';

/** On a plot's wall (`along` m right of its middle, seen from outside) or by a road's edge. */
export type LetterBoxAnchor =
  | { plot: string; side: WallSide; along?: number }
  | { road: string; at: Along; side: 'left' | 'right' };

export interface LetterBoxConfig {
  id: string;
  kind: LetterBoxKind;
  at: LetterBoxAnchor;
}

/** Granite kerbs along each road's edges for `run` m out of a junction (default 20). */
export interface KerbConfig {
  junction: string;
  run?: number;
}

/** A bus stop's name, painted on its shed's front beam: the stop on `side` of `road` nearest `at`. */
export interface StopNameConfig extends PlaceName {
  road: string;
  at: Along;
  side: 'left' | 'right';
}

export interface RoadsideConfig {
  milestones?: readonly MilestoneRunConfig[];
  boards?: readonly NameBoardConfig[];
  letterBoxes?: readonly LetterBoxConfig[];
  kerbs?: readonly KerbConfig[];
  stops?: readonly StopNameConfig[];
}
