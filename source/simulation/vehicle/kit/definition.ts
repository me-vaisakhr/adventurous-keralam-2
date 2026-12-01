import type { Footprint } from '../../contact/footprint.js';
import type { TyreKind } from '../../tyre.js';
import type { Wading } from '../wading.js';

/**
 * A vehicle as a definition (design: docs/superpowers/specs/2026-10-29-vehicle-kit-design.md): the types it is made
 * of, the body dynamics that move it, the shared systems it enables (each a stage, listed by name, run by the shared
 * pipeline in pipeline.ts in a fixed order), and the hooks for what is truly its own. A system it does not list is
 * not run: there are no flags.
 */

/** The five types a vehicle is made of, bundled so a definition takes one type argument. */
export interface VehicleTypes {
  /** Its state, replaced each frame (the pipeline's `begin` copies what the frame changes). */
  vehicle: KitVehicle;
  /** The driver's and the world's input this frame. */
  input: KitInput;
  /** The world it moves through (ground, weather, water, what it can hit). */
  world: unknown;
  /** What it works out once a frame before its substeps (its parts' health, the brakes' asks, the loads). */
  setup: unknown;
  /** What its body dynamics report after the substeps (a landing, the brakes' energy, how low each wheel rides). */
  body: unknown;
}

/** What every vehicle's state has: the frame's events, and the crash record's latest blow (cleared each frame). */
export interface KitVehicle {
  events: string[];
}

/** What every vehicle's input has: who sits where (seat 0 drives), and whether someone drives (taken from the seats). */
export interface KitInput {
  seats: readonly boolean[];
  driver: boolean;
}

/** The frame as it begins: what every stage and hook before the body sees. */
export interface FrameStart<T extends VehicleTypes> {
  /** The vehicle as the frame began (read only), and the one being built. */
  readonly car: T['vehicle'];
  readonly next: T['vehicle'];
  /** The input, its `driver` taken from seat 0 (the input's own is not trusted). */
  readonly input: T['input'];
  readonly world: T['world'];
  /** The frame's length (s, clamped), its fast substeps and their length. */
  readonly total: number;
  readonly steps: number;
  readonly dt: number;
  /** Its mass with everything aboard (kg) and its weight (N). */
  readonly mass: number;
  readonly weight: number;
  readonly setup: T['setup'];
  /** In standing water this frame (the `wade` stage sets it); none on dry land. */
  wading: Wading | undefined;
}

/** The frame after the body's substeps: what every stage and hook after the body sees. */
export interface FrameAfter<T extends VehicleTypes> extends FrameStart<T> {
  readonly body: T['body'];
  /**
   * The vehicle as it was just before the `crash` stage (a shallow copy), for a `fire` stage to see what the blow
   * broke; set only when the definition has a `fire` stage.
   */
  beforeCrash: T['vehicle'] | undefined;
}

/** A stage before the body, and one after it. */
export type StageBefore<T extends VehicleTypes> = (
  frame: FrameStart<T>,
) => void;
export type StageAfter<T extends VehicleTypes> = (frame: FrameAfter<T>) => void;

/** The stages before the body, in the order they run. */
export const BEFORE_BODY = ['power', 'shift', 'wade'] as const;
/** The stages after the body, in the order they run. */
export const AFTER_BODY = [
  'brakes',
  'tyres',
  'wear',
  'openings',
  'panes',
  'gauges',
  'crash',
  'fire',
  'shake',
] as const;
export type StageBeforeName = (typeof BEFORE_BODY)[number];
export type StageAfterName = (typeof AFTER_BODY)[number];

/**
 * What moves the vehicle within a frame: the substeps (engine, wheels, tyres, the body's motion, the springs). One per
 * kind of vehicle (four-wheel.ts; three-wheel, two-wheeler and bicycle come with their first vehicles), each owning
 * its own substep loop so the hot path stays concrete.
 */
export interface BodyDynamics<T extends VehicleTypes> {
  readonly kind: 'four-wheel' | 'three-wheel' | 'two-wheeler' | 'bicycle';
  run(frame: FrameStart<T>): T['body'];
}

/** Where a hook runs: after the frame's setup, after the body's substeps, or at the very end of the frame. */
export type HookPoint = 'setup' | 'body' | 'end';

/**
 * A vehicle's own system (the Bullet's decompressor, the jeep's transfer case, the autorickshaw's rain sheets, a
 * two-wheeler's stand): named, run at its point in the order listed. `setup` hooks see the frame before the body.
 */
export type VehicleHook<T extends VehicleTypes> =
  | {
      readonly id: string;
      readonly at: 'setup';
      run(frame: FrameStart<T>): void;
    }
  | {
      readonly id: string;
      readonly at: 'body' | 'end';
      run(frame: FrameAfter<T>): void;
    };

/** A vehicle: what it is made of, how it moves, the systems it has and its own hooks. */
export interface VehicleDefinition<T extends VehicleTypes> {
  /** Its id (`ambassador-mk4`), for logs and tests. */
  readonly id: string;
  /** Its body dynamics. */
  readonly body: BodyDynamics<T>;
  /** Fast substeps a second, and the longest frame stepped at once (s): a longer one is clamped to it. */
  readonly fastSteps: number;
  readonly maxFrame: number;
  /** A copy of the vehicle for a new frame: what the frame changes is copied, its events emptied. */
  begin(car: T['vehicle']): T['vehicle'];
  /** Its mass with what the input puts aboard (kg). */
  mass(input: T['input']): number;
  /** Its frame's setup, from the vehicle as the frame begins, the trusted input and its weight (N). */
  setup(car: T['vehicle'], input: T['input'], weight: number): T['setup'];
  /** The shared systems it has, before and after its body (stages.ts makes the shared ones). */
  readonly before: Partial<Record<StageBeforeName, StageBefore<T>>>;
  readonly after: Partial<Record<StageAfterName, StageAfter<T>>>;
  /** Its own systems, in order at each point. */
  readonly hooks: readonly VehicleHook<T>[];
  /** What it is, for the client kit and the tests: its seats (seat 0 drives), wheels, tyre size, parts and openings. */
  readonly describe: VehicleDescription;
  /** Its shape for contacts (contact/footprint.ts), measured from its model; without one it strikes with circles. */
  readonly footprint?: Footprint;
}

/** A vehicle described for the client kit: names only, no behaviour. */
export interface VehicleDescription {
  readonly seats: number;
  readonly wheels: readonly string[];
  readonly tyre: TyreKind;
  readonly parts: readonly string[];
  readonly openings: readonly string[];
  readonly panes: readonly string[];
}
