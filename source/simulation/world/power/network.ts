import type { QuarterTurn } from '../../buildings/index.js';
import type { Spot } from '../../village.js';
import type {
  FeederConfig,
  Kva,
  LampFitting,
  LineKind,
  LineSide,
} from './config.js';
import type { Phase } from './rules.js';

/**
 * The compiled grid: everything a renderer, the server's supply and checkWorld need, in world metres (+x east, −z
 * north, y up). Poles, spans and the rest refer to each other by index into these arrays.
 */

export interface Point3 {
  x: number;
  y: number;
  z: number;
}

export type PoleKind = 'rcc' | 'rail';
/** A pole's job: on a straight run, at an angle, or at a line's end (both of the latter rail poles with stays). */
export type PoleRole = 'line' | 'angle' | 'end';

export interface Pole {
  id: string;
  place: string;
  line: string;
  kind: PoleKind;
  role: PoleRole;
  /** Overall length (m), a sixth of it buried. */
  length: 8 | 9;
  x: number;
  z: number;
  /** The ground at its foot and the height of its top (m). */
  ground: number;
  top: number;
  /** The line's unit plan direction through it. */
  dx: number;
  dz: number;
  /** Unit plan direction from the pole toward its road (the side its LT conductors hang on). */
  rx: number;
  rz: number;
  /** Plan turn between its spans (radians); 0 at an end. */
  turn: number;
  /** Conductor length back to its transformer or substation (m): the line's voltage drop grows with it. */
  fromSource: number;
  /** A fixed look (spalling, rust, creepers) from this. */
  seed: number;
}

/** One conductor between two ends, hanging as a catenary of parameter `c` (m). */
export interface Wire {
  phase: Phase;
  a: Point3;
  b: Point3;
  c: number;
}

export interface Span {
  line: string;
  kind: LineKind;
  /** Pole indices at its ends; left out where an end is a terminal (a gantry or a DP transformer). */
  from?: number;
  to?: number;
  /** Its plan length (m). */
  length: number;
  /** It crosses a carriageway (rule 77's across figure applies). */
  across: boolean;
  /** It spans a deck (water or a bridge) no pole can stand on. */
  crossing: boolean;
  /** It joins a line to its source (a gantry, a transformer, a parent line), or a transformer to its feeder. */
  tap: boolean;
  wires: readonly Wire[];
}

export type InsulatorKind = 'pin' | 'shackle' | 'disc';

export interface Insulator {
  pole: number;
  kind: InsulatorKind;
  phase: Phase;
  x: number;
  y: number;
  z: number;
}

export interface Stay {
  pole: number;
  /** A stay wire to an anchor block, or a strut pushing from the other side where the anchor would stand on the road. */
  kind: 'stay' | 'strut';
  top: Point3;
  /** The anchor block or the strut's foot, on the ground. */
  foot: Point3;
  /** A stay's egg insulator. */
  egg?: Point3;
}

export interface Feeder extends FeederConfig {
  place: string;
}

export interface Substation {
  id: string;
  place: string;
  name: string;
  x: number;
  z: number;
  ground: number;
  turns: QuarterTurn;
  /** The yard's corners, front-left first, going round. */
  corners: readonly Spot[];
  /** The middle of its front fence, where the gate is. */
  gate: Spot;
  /** Its control room's plot id (power/control-room.ts): a building-kit plot in the yard, with the world's plots. */
  controlRoom: string;
  /** Each feeder's outlet on the gantry: the middle phase's point. */
  outlets: readonly { feeder: string; at: Point3 }[];
}

export interface Transformer {
  id: string;
  place: string;
  name: string;
  feeder: string;
  kva: Kva;
  x: number;
  z: number;
  ground: number;
  turns: QuarterTurn;
  /** The two 9 m poles' feet. */
  poles: readonly [Spot, Spot];
  /** The platform's height over the ground (m). */
  platform: number;
  /** The span from its feeder's nearest HT pole; absent when none is in reach. */
  feed?: number;
}

export interface ServiceDrop {
  plot: string;
  place: string;
  pole: number;
  /** On the pole, under its LT conductors; on the building's wall at the eave (the building kit's `service_in`). */
  from: Point3;
  to: Point3;
  length: number;
}

export interface Lamp {
  id: string;
  place: string;
  pole: number;
  fitting: LampFitting;
  /** The fitting on the end of its bracket. */
  x: number;
  y: number;
  z: number;
  /** Its feeder (via its LT line), when the line is fed. */
  feeder?: string;
  /** Conductor length from its transformer (m). */
  fromSource: number;
}

/** What feeds a line, as its config names it. */
export type LineSource =
  | { kind: 'feeder'; id: string }
  | { kind: 'transformer'; id: string }
  | { kind: 'line'; id: string };

export interface PowerLine {
  id: string;
  place: string;
  kind: LineKind;
  side: LineSide;
  source: LineSource;
  /** The longest span allowed over a deck (m): its declared crossing, else the plain limit. */
  crossing: number;
  /** Its poles, in order. */
  poles: readonly number[];
  /** The span joining it to its source; absent when that is out of reach or unknown. */
  tap?: number;
  /** Its feeder, traced through its sources; absent when the trace fails. */
  feeder?: string;
}

/** Something compile could not do, for checkWorld to report. */
export interface PowerFault {
  check: 'pole-clearance' | 'line-unfed' | 'plot-unwired';
  place: string;
  item: string;
  x: number;
  z: number;
  message: string;
}

export interface PowerNetwork {
  feeders: readonly Feeder[];
  substations: readonly Substation[];
  transformers: readonly Transformer[];
  lines: readonly PowerLine[];
  poles: readonly Pole[];
  spans: readonly Span[];
  insulators: readonly Insulator[];
  stays: readonly Stay[];
  drops: readonly ServiceDrop[];
  lamps: readonly Lamp[];
  faults: readonly PowerFault[];
}
