import { birdRandom } from '../bird/types.js';

/**
 * Water life (spec docs/superpowers/specs/2026-11-12-fish-and-water-plants-design.md): the village's fish. Every group
 * of fish (a paral or tilapia shoal, a karimeen pair, a lone varal) is one `FishGroup` with one brain; the drawing
 * lays its members round its centre. Ambient and client-only: seeded from the water and stepped on the shared clock.
 */

export type FishKind = 'karimeen' | 'paral' | 'varal' | 'tilapia';
export type FishWaterKind =
  | 'pond'
  | 'canal'
  | 'river'
  | 'stream'
  | 'paddy'
  | 'well';

export interface FishSpec {
  kind: FishKind;
  /** Adult length (m). */
  length: number;
  /** How many swim together under one brain: a shoal's range, [2, 2] for a pair, [1, 1] alone. */
  members: readonly [number, number];
  /** How far the members spread round the group's centre (m). */
  spread: number;
  waters: readonly FishWaterKind[];
  /** Months (0–11) it is found in a kind of water, where not all year (varal in the paddy in the monsoon). */
  months?: Partial<Record<FishWaterKind, readonly number[]>>;
  /** The shallowest water it lives in (m), and the deepest it prefers to wander in (paral keep to the edges). */
  minDepth: number;
  maxDepth?: number;
  /** Groups per 100 m² of water deep enough for it. */
  density: number;
  /** Speeds (m/s): wandering, and darting away. */
  cruise: number;
  dart: number;
  /** Flee distances (m) from a walking and a running person or a splash; a still person is feared at `still` of the walking distance (it gets used to them). */
  flee: { walk: number; run: number; still: number };
  /** Seconds after the last fright before it goes back to its ways. */
  regroup: number;
  /** How far under the surface it holds (m): by day, and at dawn and dusk. */
  holds: { day: number; twilight: number };
  /** Its surface habit: gulping air (varal) or sipping (tilapia), every so many seconds. */
  surface?: { kind: 'gulp' | 'sip'; every: readonly [number, number] };
  /** Thrown food or feet on the kadavu steps draw it from this far (m). */
  lure?: { reach: number };
}

export interface FishWater {
  kind: FishWaterKind;
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number };
  /** The surface's height (m). */
  surface: number;
  /** The water's depth at (x, z) (m); 0 on dry ground. */
  depth(x: number, z: number): number;
}

/** Something that frightens fish: feet on the bank or in the water, a splash, a shadow passing over. */
export interface FishThreat {
  id: string;
  x: number;
  z: number;
  vx: number;
  vz: number;
  /** A splash here this step (a stone, a diving bird): feared as a running person. */
  splash?: boolean;
}

/** Something that draws fish: thrown rice or scraps, feet on the kadavu's wet steps. */
export interface FishLure {
  x: number;
  z: number;
  /** A person standing still at the water's edge (fish come close, as at the kadavu, but stop short of them). */
  person?: boolean;
}

export interface FishWorld {
  clock: number;
  /** 0–24 */
  hour: number;
  /** 0–11 */
  month: number;
  /** 0 dry – 1 heavy */
  rain: number;
  water: FishWater;
  threats: readonly FishThreat[];
  lures: readonly FishLure[];
}

export type FishActivity = 'cruise' | 'flee' | 'lured';
/** What a group did this step that shows at the surface: a flash of scattering, a sip's ring, a gulp's plop. */
export type FishEvent = 'scatter' | 'ring' | 'plop';

export interface FishGroup {
  id: string;
  spec: FishSpec;
  x: number;
  /** Its centre's height (m), under the surface. */
  y: number;
  z: number;
  heading: number;
  speed: number;
  count: number;
  /** Its count when whole; birds take fish from it and it fills back up one at a time (clock s of the next). */
  full: number;
  refillAt: number;
  activity: FishActivity;
  /** When the current wander leg or fright ends (clock s). */
  until: number;
  goal: { x: number; z: number };
  /** When it next rises to the surface, and until when it is up there (clock s). */
  nextRise: number;
  riseEnd: number;
  /** Set for the one step it happens (exactOptionalPropertyTypes: held as undefined otherwise). */
  event: FishEvent | undefined;
  /** Its random stream's state. */
  seed: number;
}

/** The group's next random number in [0, 1). */
export function fishRandom(group: FishGroup): number {
  const [value, next] = birdRandom(group.seed);
  group.seed = next;
  return value;
}

export const between = (
  range: readonly [number, number],
  share: number,
): number => range[0] + (range[1] - range[0]) * share;
