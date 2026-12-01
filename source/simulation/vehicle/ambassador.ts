import { intactBody, type BodyDamage } from '../dents.js';
import type { ContactBody } from '../contact/world.js';
import { noCrash, type CrashRecord } from '../crash.js';
import { peopleAboard } from './ambassador-ground.js';
import { newTyre, type TyreState } from './tyres.js';
import {
  FULL_FLUIDS,
  NO_DAMAGE,
  newAmbassadorParts,
  type AmbassadorDamage,
} from './ambassador-parts.js';
import { freshMk4Fire, type Mk4Fire } from './ambassador-fire.js';
import {
  AMBASSADOR_MK4_DEFINITION,
  type Mk4Types,
} from './ambassador-definition.js';
import { GAUGES_AT_REST, type Gauges } from './gauges.js';
import type { ShiftRequest } from './gearbox.js';
import { createVehicleStep } from './kit/pipeline.js';
import type { Wading } from './wading.js';
import type { Obstacle } from './obstacles.js';
import type { Fluids, Parts } from './parts.js';
import {
  newPowertrain,
  type PowertrainInput,
  type PowertrainState,
} from './powertrain.js';
import {
  AMBASSADOR_MK4 as SPEC,
  AMBASSADOR_MK4_SEATS,
  AMBASSADOR_MK4_SUSPENSION as SUSPENSION,
  type AmbassadorFluid,
  type AmbassadorGear,
  type AmbassadorPart,
} from './specs/ambassador-mk4.js';
import {
  AMBASSADOR_MK4_WINDOWS,
  type Mk4Pane,
} from './specs/ambassador-mk4-glass.js';
import {
  cornerLoads,
  settleSuspension,
  type Suspension,
} from './suspension.js';
import type { TyreGround } from '../tyre.js';
import { shutPanes, type Panes } from './windows.js';

export {
  FAST_STEPS,
  OPENINGS,
  WHEELS,
  massOf,
  AMBASSADOR_MK4_DEFINITION,
  type Mk4Types,
} from './ambassador-definition.js';

/**
 * The Ambassador Mark 4 on the vehicle framework: its powertrain (powertrain.ts) drives the rear wheels, whose tyres
 * push only as hard as the ground lets them; the drums brake front and rear and lock past the grip; it steers as a
 * bicycle does, sliding wide past the front tyres' grip; it carries its people (each weighed) and only moves for a
 * driver in the driver's seat; tyres leak; doors, bonnet, boot and the filler cap swing; its windows wind and its
 * quarter-lights swing by hand, letting the rain into the cabin (ambassador-windows.ts); it strikes walls, trees and
 * people (crash.ts). Its body rides on four springs (suspension.ts), over the ground's bumps, sagging under its people,
 * squatting, diving and rolling; each tyre grips by the load its spring puts on it. Its dashboard's needles and lamps
 * follow the engine and the tank (gauges.ts), and `ambassadorEffects` (ambassador-effects.ts) gives the client the
 * engine's shake on its mounts and the smoke from its tailpipe (vibration.ts, exhaust.ts). Its ground and its crashes
 * are in ambassador-ground.ts and ambassador-crash.ts. Its parts and fluids (ambassador-parts.ts) give the powertrain
 * its health each frame, wear with use (shoes per end, clutch plate, oil, loose wheel nuts), break in crashes and keep
 * the old car's damage record; the Workshop's `setPart` and `setFluid` change them. Its frame's setup (ambassador-frame.ts)
 * reads them for the brakes, the loads and the steering, whose pulls and half lock come from the parts alone: the
 * crash record's `broken` is history, for the client's visuals. They fail its body as in life: brakes
 * without fluid or shoes, a wheel off (its drum on the road), broken springs and dampers, the steering linkage gone,
 * the fuel cap lost, fuses blown and lamps broken. Pure.
 *
 * It is a definition on the vehicle kit (ambassador-definition.ts, kit/): `stepAmbassador` is the kit's pipeline over
 * `AMBASSADOR_MK4_DEFINITION`, its body the kit's four-wheel body (kit/four-wheel.ts).
 */

export type WheelPlace =
  | 'front-left'
  | 'front-right'
  | 'rear-left'
  | 'rear-right';
export type Opening =
  | 'door-front-left'
  | 'door-front-right'
  | 'door-rear-left'
  | 'door-rear-right'
  | 'bonnet'
  | 'boot';

/** One tyre: its air, leak, tread, heat and faults (tyres.ts, the shared tyre stepping). */
export type Tyre = TyreState;

export interface Ambassador extends CrashRecord {
  x: number;
  z: number;
  heading: number;
  speed: number;
  accel: number;
  wheelSpin: number;
  yawRate: number;
  /** Its sideways speed (m/s, + left), its sideslip (rad) and the front wheels' turn (rad, + left) (kit/four-wheel.ts). */
  sideSpeed: number;
  sideslip: number;
  steered: number;
  power: PowertrainState<AmbassadorGear>;
  tyres: Record<WheelPlace, Tyre>;
  open: Record<Opening, number>;
  /**
   * Each window's and quarter-light's open share (ambassador-windows.ts: 0 shut – its travel), where the winder or the
   * hand left it; and how wet the seats and carpets are from rain let in (0 dry – 1 soaked).
   */
  windows: Panes<Mk4Pane>;
  cabinWet: number;
  events: string[];
  wheelspin: boolean;
  /** Sliding on locked wheels: the rears, or the fronts (`frontLocked`). */
  skid: boolean;
  /**
   * The front wheels are locked: the front brakes ask more than the front tyres can hold, so they slide and the
   * steering loses its bite (it turns the car only `FRONT_LOCKED_YAW` as much) until the brake eases.
   */
  frontLocked: boolean;
  odometer: number;
  /** The body on its springs, and the force on each wheel (N). */
  suspension: Suspension<WheelPlace>;
  wheelLoads: Record<WheelPlace, number>;
  /** The dashboard as it reads now. */
  gauges: Gauges;
  /** The engine shake's phase (rad), advanced once a frame at the shake's frequency (vibration.ts). */
  shakePhase: number;
  /** Its parts and fluids (the Workshop changes them; use wears them; crashes break them). Replaced, never mutated. */
  parts: Parts<AmbassadorPart>;
  fluids: Fluids<AmbassadorFluid>;
  /**
   * Crash damage as the old car kept it, for the model and the demo: crush per end 0–1, broken lamps, the radiator's
   * leak (L/min). Refreshed from the parts each frame; the crush is added by `strike`.
   */
  damage: AmbassadorDamage;
  /** Its dents where it was struck (dents.ts, the shared record; its glass is the Mark 4's own, `damage.glass`). */
  body: BodyDamage;
  /**
   * Its fire (ambassador-fire.ts): the exhaust's heat, petrol or oil spilt where it lies, a short in chafed wiring, and
   * what is burning; stepped once a frame after its crashes.
   */
  fire: Mk4Fire;
  /**
   * In standing water (wading.ts): how deep, the bow wave, the water's drag, and the brakes' wetness (they stay wet a
   * while after). Absent on a car that has never been in a world with water.
   */
  wading?: Wading;
}

export interface AmbassadorInput extends PowertrainInput {
  brake: number;
  steer: number;
  handbrake: boolean;
  /** A gear request this frame (E/Q or 1–4, N, R), sent once on the key press. */
  shift?: ShiftRequest<AmbassadorGear>;
  /** Who is aboard, by seat (the driver is seat 0). */
  seats: readonly boolean[];
  open: Record<Opening, boolean>;
  /** Panes being wound or swung this frame, toward these open shares (whoever turns the winder: no key needed). */
  windows?: Partial<Record<Mk4Pane, number>>;
  capOpen: boolean;
  /** What is in the boot (kg), weighing its tail down. */
  bootLoad?: number;
  /** Thrown or dropped on it this frame: a bucket of water, sand on spilt petrol, a lit match or beedi. */
  fireAction?: 'water' | 'sand' | 'match';
}

export interface AmbassadorWorld {
  groundAt(x: number, z: number): TyreGround;
  wetness: number;
  /** Rain falling 0–1 (into an open filler). */
  rain: number;
  air: number;
  obstacles: readonly Obstacle[];
  /** The ground's height under (x, z) (m); flat when absent. */
  heightAt?(x: number, z: number): number;
  /** The wind (m/s), which feeds and leans a fire; still when absent. */
  wind?: number;
  /** Where the wind blows toward on the ground (a unit vector in x and z), which a fire leans and throws embers along. */
  downwind?: { x: number; z: number };
  /** Standing water's depth over the ground at (x, z) (m): a ford, a flooded road; none when absent. */
  waterAt?(x: number, z: number): number;
  /** Its body in a contact world (contact/world.ts): Rapier resolves its blows; by its circles when absent. */
  contact?: ContactBody | undefined;
}

export const IDLE_INPUT: AmbassadorInput = {
  driver: true,
  throttle: 0,
  clutch: 0,
  manualClutch: false,
  key: 'off',
  choke: false,
  tap: 'on',
  loads: {},
  brake: 0,
  steer: 0,
  handbrake: true,
  seats: [true, false, false, false],
  open: {
    'door-front-left': false,
    'door-front-right': false,
    'door-rear-left': false,
    'door-rear-right': false,
    bonnet: false,
    boot: false,
  },
  capOpen: false,
};

/**
 * A new Ambassador, resting on its springs on level ground (its springs' ground at 0 under every wheel). One spawned on
 * raised or uneven ground must go through `placeOnGround` first, or its springs take the ground's whole height as a
 * sudden rise on its first step and it kicks.
 */
export function newAmbassador(
  at: { x: number; z: number; heading: number },
  air = 28,
  fuel = 20,
): Ambassador {
  const tyre = (): Tyre => newTyre();
  const car: Ambassador = {
    ...at,
    speed: 0,
    accel: 0,
    wheelSpin: 0,
    yawRate: 0,
    sideSpeed: 0,
    sideslip: 0,
    steered: 0,
    power: newPowertrain(SPEC.power, fuel, air),
    tyres: {
      'front-left': tyre(),
      'front-right': tyre(),
      'rear-left': tyre(),
      'rear-right': tyre(),
    },
    open: {
      'door-front-left': 0,
      'door-front-right': 0,
      'door-rear-left': 0,
      'door-rear-right': 0,
      bonnet: 0,
      boot: 0,
    },
    windows: shutPanes(AMBASSADOR_MK4_WINDOWS),
    cabinWet: 0,
    events: [],
    wheelspin: false,
    skid: false,
    frontLocked: false,
    odometer: 0,
    suspension: settleSuspension(SUSPENSION, peopleAboard(IDLE_INPUT.seats)),
    wheelLoads: {
      'front-left': 0,
      'front-right': 0,
      'rear-left': 0,
      'rear-right': 0,
    },
    gauges: { ...GAUGES_AT_REST },
    shakePhase: 0,
    parts: newAmbassadorParts(),
    fluids: FULL_FLUIDS,
    damage: { ...NO_DAMAGE },
    body: intactBody(),
    fire: freshMk4Fire(air),
    ...noCrash(AMBASSADOR_MK4_SEATS.length),
  };
  cornerLoads(
    SUSPENSION,
    car.suspension,
    car.suspension.ground,
    car.wheelLoads,
  );
  return car;
}

/** The kit's step over the Mark 4's definition, made once. */
const STEP = createVehicleStep<Mk4Types>(AMBASSADOR_MK4_DEFINITION);

/** One step of `seconds` (at most 0.1): the input in, the car and what happened out. */
export function stepAmbassador(
  car: Ambassador,
  input: AmbassadorInput,
  seconds: number,
  world: AmbassadorWorld,
): Ambassador {
  return STEP(car, input, seconds, world);
}
