import { GRAVITY } from '../../plants.js';
import {
  tyreDrop,
  tyreGrip,
  tyreRolling,
  type TyreGround,
  type TyreSize,
} from '../../tyre.js';
import type { Load } from '../electrics.js';
import {
  stepPowertrainFast,
  stepPowertrainSlow,
  type DrivenWheel,
  type PowertrainEnvironment,
  type PowertrainHealth,
  type PowertrainInput,
  type PowertrainSpec,
  type PowertrainState,
} from '../powertrain.js';
import { airDrag } from '../resistance.js';
import {
  cornerLoads,
  settleSuspension,
  stepSuspension,
  wheelHeights,
  type BodyLoad,
  type CornerCondition,
  type Suspension,
  type SuspensionInput,
  type SuspensionSpec,
} from '../suspension.js';
import {
  chewedShare,
  steepestEdge,
  stepTyre,
  tyreFromCrash,
  type TyreState,
} from '../tyres.js';
import { clamp, pushOnce } from '../units.js';
import { WADING, brakeBite, type Wading } from '../wading.js';
import {
  newSingleTrackTurn,
  sideslipOf,
  stepSingleTrack,
  type SingleTrackFigures,
} from './single-track.js';
import type {
  BodyDynamics,
  FrameStart,
  KitInput,
  KitVehicle,
  VehicleTypes,
} from './definition.js';

/**
 * The four-wheel body (from the Ambassador Mark 4): its driven rear axle pushed by the shared powertrain through tyres
 * that grip only as hard as the ground and each wheel's load let them; drums front and rear that lock past the grip; a
 * single track's steering (single-track.ts: the tyres' slip, the body's sideslip and yaw inertia) that runs wide past
 * the front tyres' grip and lets the tail out on locked rear wheels; four springs carrying the body (suspension.ts),
 * fed by the ground under each wheel and how low each corner rides on its tyre; a slope's pull from the road; a wheel
 * off scraping on its drum; and the landing after a jump. Its layout helpers (the ground and water under each wheel,
 * each corner's drop, the rolling drag, the road's slope, setting it down on the ground) serve every four-wheeler.
 *
 * Nothing here is the Mark 4's own. The four-wheelers' glue (the steering's pulls, the loads drawn, the tyres stepped and
 * burst by a crash) is shared below. A four-wheeler driven wheel by wheel through live axles (the jeep, its transfer case
 * and hubs) is four-wheel-drive.ts.
 */

export type WheelCorner =
  | 'front-left'
  | 'front-right'
  | 'rear-left'
  | 'rear-right';
export const WHEEL_CORNERS: readonly WheelCorner[] = [
  'front-left',
  'front-right',
  'rear-left',
  'rear-right',
];

/** A four-wheeler's layout: where its wheels are, their tyres, what a wheel off does and how it steers. */
export interface FourWheelLayout {
  /** Its springs: corners measured from the centre of mass (suspension.ts). */
  suspension: SuspensionSpec<WheelCorner>;
  /** How far the centre of mass sits ahead of the vehicle's middle (its x, z) (m). */
  centreAhead: number;
  wheelbase: number;
  wheelRadius: number;
  /** Its tyres' size (tyre.ts `TYRE_SIZES`). */
  tyre: TyreSize;
  /** A wheel off: its drum sits this much lower (m) and scrapes the road at this share of the corner's load. */
  wheelOff: { drop: number; scrape: number };
  /** Loose nuts wobble the steering by `amount × sin(odometer × perMetre)` (rad). */
  wobble: { amount: number; perMetre: number };
  /** How it turns: its axles' cornering stiffness and grip, its yaw inertia (single-track.ts). */
  handling: SingleTrackFigures;
}

/** A four-wheel body's own figures: its layout plus its drag (Cd·A, m²) and its powertrain. */
export interface FourWheelSpec<G extends string> extends FourWheelLayout {
  drag: number;
  power: PowertrainSpec<G>;
}

/** What a four-wheeler's state has for the body to move. */
export interface FourWheelVehicle<G extends string> extends KitVehicle {
  x: number;
  z: number;
  heading: number;
  speed: number;
  accel: number;
  wheelSpin: number;
  yawRate: number;
  /**
   * Its sideways speed at the centre of mass (m/s, + left), the sideslip it makes (rad, + its way left of its heading:
   * in a steady left turn at speed it is a little negative, the nose pointing into the turn), and the front wheels'
   * turn as the steering left them this frame (rad, + left: the driver's, the setup's pulls and wobble, the lock).
   */
  sideSpeed: number;
  sideslip: number;
  steered: number;
  power: PowertrainState<G>;
  tyres: Record<WheelCorner, TyreState>;
  wheelspin: boolean;
  skid: boolean;
  frontLocked: boolean;
  odometer: number;
  suspension: Suspension<WheelCorner>;
  wheelLoads: Record<WheelCorner, number>;
  /**
   * Each tyre's pressure (kPa) when the springs last stepped: a tyre going down since (burst, punctured, let down)
   * lowers its corner without the road moving. Absent: as now.
   */
  springKpa?: Record<WheelCorner, number>;
}

/** What a four-wheeler's input has for the body: the driver's steering (rad at the wheels). */
export interface FourWheelInput extends KitInput, PowertrainInput {
  steer: number;
}

/** The world a four-wheeler moves through. */
export interface FourWheelWorld {
  groundAt(x: number, z: number): TyreGround;
  wetness: number;
  rain: number;
  air: number;
  heightAt?(x: number, z: number): number;
  waterAt?(x: number, z: number): number;
}

/** What a four-wheeler's frame setup gives the body. */
export interface FourWheelSetup<G extends string> {
  health: PowertrainHealth;
  body: {
    /** Each wheel on its hub (off: it grips nothing; its drum scrapes). */
    wheels: Readonly<Record<WheelCorner, boolean>>;
    /** Each corner's spring and damper as a share of new. */
    corners: Readonly<Record<WheelCorner, CornerCondition>>;
    /** The steering linkage is whole (gone: the driver's wheel turns nothing). */
    steering: boolean;
  };
  /** The powertrain's spec this frame (a vehicle may lighten its electrics for a lamp gone). */
  power: PowertrainSpec<G>;
  /** The brakes' asks at the front and rear wheels (N). */
  brakes: { front: number; rear: number };
  switched: Partial<Record<Load, boolean>>;
  aboard: BodyLoad[];
  lock: number;
  pull: number;
  wobble: boolean;
  wheelOff: boolean;
}

/** What the four-wheel body reports after its substeps. */
export interface FourWheelReport {
  /** The hardest touchdown this frame (m/s falling) after every wheel was off the ground: a jump's landing. */
  landing: number;
  /** The energy each end's brakes took this frame (J). */
  brakedFront: number;
  brakedRear: number;
  /** How much lower (m) each corner rode than on its tyre pumped right (`cornerDrops`). */
  drops: Record<WheelCorner, number>;
}

/** The types a four-wheeler on the kit is made of (its setup and report fixed; its vehicle, input and world its own). */
export interface FourWheelTypes<G extends string> extends VehicleTypes {
  vehicle: FourWheelVehicle<G> & { wading?: Wading };
  input: FourWheelInput;
  world: FourWheelWorld;
  setup: FourWheelSetup<G>;
  body: FourWheelReport;
}

/** The tyre's slip at which it gives most of its grip. */
const TYRE_SLIP = 0.15;
/** Locked, the front tyres slide: the steering turns the car only this share of what it would rolling. */
const FRONT_LOCKED_YAW = 0.15;
/** Slower than this (m/s), wheels held still by their brakes are not sliding: the car is parked or stopping. */
const LOCKED_FROM = 1;
/** The slow steps (fuel, battery, cooling) run every this many substeps, the springs every this many. */
const SLOW_EVERY = 40;
const SPRINGS_EVERY = 10;

const LEVEL = () => 0;

/**
 * A step up under a wheel taller than this share of its radius (with its way's climb, `FACE_SLOPE`) is a face, not
 * ground: the tyre meets it above where it can roll up it (a 15 cm kerb it mounts; the 65 cm drop of an embankment's
 * road edge it cannot). The wheel is stopped against the face, not lifted up it in an instant.
 */
const FACE_SHARE = 0.55;
/**
 * A tyre rolling onto a step rides up it at most this many times its speed (its round meeting the step's edge ahead
 * of its foot), and at least `RATE_LEAST` m/s however slowly: a step crossed between two spring steps is not a rise
 * at the rate of the sampling.
 */
const STEP_CLIMB = 1.5;
const RATE_LEAST = 1;
/** Ground climbing up to 1 in 1 along the wheel's way since the last spring step is ground it rolls up. */
const FACE_SLOPE = 1;
/** Into a face slower than this (m/s) it only stops; it rebounds off one at most this (m/s), a tenth of its speed. */
const FACE_GLANCE = 0.3;
const FACE_REBOUND = 0.4;

/** Writes `sample` at each wheel's contact into `out` (the suspension's order: the front wheels first). */
export function underWheels(
  layout: Pick<FourWheelLayout, 'suspension' | 'centreAhead'>,
  car: { x: number; z: number; heading: number },
  sample: (x: number, z: number) => number,
  out: Record<WheelCorner, number>,
): void {
  const fx = Math.cos(car.heading);
  const fz = -Math.sin(car.heading);
  const rx = Math.sin(car.heading);
  const rz = Math.cos(car.heading);
  for (const place of layout.suspension.order) {
    const c = layout.suspension.corners[place];
    // Corners are measured from the centre of mass; the car's x, z is its middle.
    const along = c.along + layout.centreAhead;
    out[place] = sample(
      car.x + fx * along + rx * c.across,
      car.z + fz * along + rz * c.across,
    );
  }
}

/** Writes the ground's height under each of the body's low points (`suspension.underbody`) into `out`, in their order. */
export function groundUnderBody(
  layout: Pick<FourWheelLayout, 'suspension' | 'centreAhead'>,
  car: { x: number; z: number; heading: number },
  world: { heightAt?(x: number, z: number): number },
  out: number[],
): void {
  const points = layout.suspension.underbody ?? [];
  const sample = world.heightAt ?? LEVEL;
  const fx = Math.cos(car.heading);
  const fz = -Math.sin(car.heading);
  const rx = Math.sin(car.heading);
  const rz = Math.cos(car.heading);
  for (let i = 0; i < points.length; i += 1) {
    const point = points[i];
    if (!point) continue;
    const along = point.along + layout.centreAhead;
    out[i] = sample(
      car.x + fx * along + rx * point.across,
      car.z + fz * along + rz * point.across,
    );
  }
}

/** Writes the ground's height under each wheel into `out` (0 where the world has no heights). */
export function groundUnderWheels(
  layout: Pick<FourWheelLayout, 'suspension' | 'centreAhead'>,
  car: { x: number; z: number; heading: number },
  world: { heightAt?(x: number, z: number): number },
  out: Record<WheelCorner, number>,
): void {
  underWheels(layout, car, world.heightAt ?? LEVEL, out);
}

/** Writes standing water's depth (m) at each wheel into `out` (0 where the world has no water). */
export function waterUnderWheels(
  layout: Pick<FourWheelLayout, 'suspension' | 'centreAhead'>,
  car: { x: number; z: number; heading: number },
  world: { waterAt?(x: number, z: number): number },
  out: Record<WheelCorner, number>,
): void {
  underWheels(layout, car, world.waterAt ?? LEVEL, out);
}

/**
 * How much lower (m) each corner rides than on its tyre pumped right, written into `out`: a soft or flat tyre's drop
 * (tyre.ts `tyreDrop`, under that wheel's load, down to the rim as its rubber is chewed away), or with the wheel off,
 * its drum on the road (`wheelOff.drop`).
 */
export function cornerDropsOf(
  layout: Pick<FourWheelLayout, 'tyre' | 'wheelOff'>,
  car: {
    tyres: Readonly<Record<WheelCorner, TyreState>>;
    wheelLoads?: Readonly<Record<WheelCorner, number>>;
  },
  wheels: Readonly<Record<WheelCorner, boolean>>,
  out: Record<WheelCorner, number> = {
    'front-left': 0,
    'front-right': 0,
    'rear-left': 0,
    'rear-right': 0,
  },
): Record<WheelCorner, number> {
  for (const place of WHEEL_CORNERS) {
    const tyre = car.tyres[place];
    out[place] = wheels[place]
      ? tyreDrop(
          tyre.kPa,
          car.wheelLoads
            ? tyreLoadKg(layout.tyre, car.wheelLoads[place])
            : layout.tyre.load,
          layout.tyre,
          chewedShare(tyre),
        )
      : layout.wheelOff.drop;
  }
  return out;
}

/** The four tyres' mean rolling resistance on `ground`, each by its own pressure and how far it is down to its rim. */
export function meanRollingOf(
  tyre: TyreSize,
  ground: TyreGround,
  tyres: Readonly<Record<WheelCorner, TyreState>>,
): number {
  let sum = 0;
  for (const place of WHEEL_CORNERS) {
    const each = tyres[place];
    sum += tyreRolling(ground, each.kPa, chewedShare(each), tyre);
  }
  return sum / WHEEL_CORNERS.length;
}

/**
 * The sine of the road's slope along the car, from the springs' ground under each wheel less how low each corner rides
 * (`cornerDropsOf`; none for the ground alone): a corner sunk on a flat tyre or its drum tilts the car, not the road.
 */
export function roadSlopeSineOf(
  wheelbase: number,
  ground: Readonly<Record<WheelCorner, number>>,
  drops?: Readonly<Record<WheelCorner, number>>,
): number {
  const rise = drops
    ? (ground['front-left'] +
        drops['front-left'] +
        ground['front-right'] +
        drops['front-right'] -
        ground['rear-left'] -
        drops['rear-left'] -
        ground['rear-right'] -
        drops['rear-right']) /
      2
    : (ground['front-left'] +
        ground['front-right'] -
        ground['rear-left'] -
        ground['rear-right']) /
      2;
  return rise / Math.hypot(rise, wheelbase);
}

/**
 * The vehicle set down on the ground under its wheels, at rest on its springs there: its body lifted (and tilted, on a
 * slope or a kerb) by as much as the ground lifts its wheels, still, and its wheel loads worked out, so it does not
 * kick on its first step. Its attitude from its people is kept (the springs are linear while every wheel is down).
 */
export function placeFourWheelOnGround<
  V extends {
    x: number;
    z: number;
    heading: number;
    suspension: Suspension<WheelCorner>;
    wheelLoads: Record<WheelCorner, number>;
  },
>(
  layout: Pick<FourWheelLayout, 'suspension' | 'centreAhead'>,
  car: V,
  world: { heightAt?(x: number, z: number): number },
): V {
  const ground = {
    'front-left': 0,
    'front-right': 0,
    'rear-left': 0,
    'rear-right': 0,
  };
  groundUnderWheels(layout, car, world, ground);
  // How far the new ground lifts and tilts the body on its springs past the ground it rests on now, whoever is aboard:
  // placing it again where it already sits moves it nowhere.
  const s = car.suspension;
  const lifted = settleSuspension(layout.suspension, [], ground);
  const level = settleSuspension(layout.suspension, [], s.ground);
  const suspension: Suspension<WheelCorner> = {
    heave: s.heave + lifted.heave - level.heave,
    pitch: s.pitch + lifted.pitch - level.pitch,
    roll: s.roll + lifted.roll - level.roll,
    heaveV: 0,
    pitchV: 0,
    rollV: 0,
    ground,
  };
  const wheelLoads = { ...car.wheelLoads };
  cornerLoads(layout.suspension, suspension, ground, wheelLoads);
  return { ...car, suspension, wheelLoads };
}

/** How deep (m) a bumper may scrape into ground rising ahead of it before it digs in. */
const DIG = 0.03;

/**
 * Whether a low point of the body (`underbody`) is being driven into the ground: the ground under it risen since the
 * last spring step (`before`) to above its underside by more than `DIG`, with the body as it rides now.
 */
function ploughing<K extends string>(
  spec: SuspensionSpec<K>,
  s: Suspension<K>,
  under: readonly number[],
  before: readonly number[],
): boolean {
  const points = spec.underbody ?? [];
  for (let i = 0; i < points.length; i += 1) {
    const point = points[i];
    const now = under[i] ?? 0;
    if (!point || now <= (before[i] ?? 0)) continue;
    const bottom =
      s.heave + point.along * s.pitch + point.across * s.roll + point.clearance;
    if (now > bottom + DIG) return true;
  }
  return false;
}

/**
 * The body's heave, pitch and roll rates less those the ground's last rises under its wheels (`rise`, m over `over`
 * s) were carrying it at (their fit through the springs, as `settleSuspension` fits the body to the ground): for a
 * vehicle stopped dead, the ground under it no longer moving. Each rate is only ever eased toward still, never turned
 * the other way (a step's rise in one spring step is far faster than anything the body was riding at).
 */
export function stopRide<K extends string>(
  spec: SuspensionSpec<K>,
  s: Suspension<K>,
  rise: Readonly<Record<K, number>>,
  over: number,
): void {
  if (over <= 0) return;
  const level = settleSuspension(spec, []);
  const moved = settleSuspension(spec, [], rise);
  s.heaveV = eased(s.heaveV, (moved.heave - level.heave) / over);
  s.pitchV = eased(s.pitchV, (moved.pitch - level.pitch) / over);
  s.rollV = eased(s.rollV, (moved.roll - level.roll) / over);
}

/** `rate` less `riding`, no further than still. */
const eased = (rate: number, riding: number): number =>
  rate * riding <= 0
    ? rate
    : Math.sign(rate) * Math.max(0, Math.abs(rate) - Math.abs(riding));

/**
 * The four-wheel body dynamics for a vehicle's figures. Its scratch (the powertrain's wheel and environment, the ground
 * under each wheel, the springs' input) is made once here and filled afresh each substep, so the substeps allocate
 * nothing; vehicles step one at a time, and nothing called keeps a reference past the call.
 */
export function fourWheelBody<G extends string, T extends FourWheelTypes<G>>(
  spec: FourWheelSpec<G>,
): BodyDynamics<T> {
  const wheel: DrivenWheel = { spin: 0, roadTorque: 0 };
  const environment: PowertrainEnvironment = {
    airSpeed: 0,
    air: 0,
    rain: 0,
    g: 0,
  };
  const ground: Record<WheelCorner, number> = {
    'front-left': 0,
    'front-right': 0,
    'rear-left': 0,
    'rear-right': 0,
  };
  const springInput: SuspensionInput<WheelCorner> = {
    loads: [],
    ax: 0,
    ay: 0,
    ground,
  };
  const radius = spec.wheelRadius;
  const inertia = spec.power.wheelInertia;
  // The single track's turn, with the centre of mass `centreAhead` ahead of the wheelbase's middle.
  const turn = newSingleTrackTurn();
  turn.ahead = spec.wheelbase / 2 - spec.centreAhead;
  turn.behind = spec.wheelbase / 2 + spec.centreAhead;
  // Where each wheel's foot is (m), and the pose at the last spring step (the last place no wheel was against a face).
  const feet: Record<WheelCorner, number> = { ...ground };
  const clear = { x: 0, z: 0, heading: 0 };
  const climbable = FACE_SHARE * radius;
  // Each wheel's ground's rise over the last spring step (m), how long it took (s), and its load as the step began (N).
  const rise: Record<WheelCorner, number> = { ...ground };
  let riseOver = 0;
  const loadBefore: Record<WheelCorner, number> = { ...ground };
  // The ground under the body's low points now and at the last spring step (m).
  const points = spec.suspension.underbody ?? [];
  const under = points.map(() => 0);
  const underBefore = points.map(() => 0);

  return {
    kind: 'four-wheel',
    run(frame: FrameStart<T>): FourWheelReport {
      const {
        car,
        next,
        input,
        world,
        setup: setupOf,
        steps,
        dt,
        mass,
        weight,
      } = frame;
      const { health, body } = setupOf;
      const driver = input.driver;
      const wading = frame.wading;
      const inWater = wading !== undefined && wading.depth > WADING.wetFrom;
      const drowning = wading?.drowning === true;
      const wetness = inWater ? 1 : world.wetness;
      const surface = world.groundAt(car.x, car.z);

      const gripOf = (tyre: TyreState) =>
        tyreGrip(surface, wetness, tyre.tread) *
        (tyre.kPa < 40 ? 0.6 : 1) *
        (tyre.ruined ? 0.7 : 1);
      // A wheel off grips nothing: its drum scrapes the road instead.
      const gripAt = (place: WheelCorner) =>
        body.wheels[place] ? gripOf(next.tyres[place]) : 0;
      const grips: Record<WheelCorner, number> = {
        'front-left': gripAt('front-left'),
        'front-right': gripAt('front-right'),
        'rear-left': gripAt('rear-left'),
        'rear-right': gripAt('rear-right'),
      };
      const frontGrip = (grips['front-left'] + grips['front-right']) / 2;
      // The tyres' rolling resistance, each by its own pressure (down to its rim); how low each corner rides on its tyre.
      const rolling = meanRollingOf(spec.tyre, surface, next.tyres);
      const drops = cornerDropsOf(spec, car, body.wheels);
      // The drops the springs' ground was last taken with, at the pressures it was then: a tyre gone down since lowers its
      // corner without the road moving, so that fall is neither a slope nor ground work along. (A tyre squashed more
      // under a heavier load is a spring, and stays in: it gives the energy back.)
      const kPaBefore = car.springKpa;
      const dropsUsed = kPaBefore
        ? cornerDropsOf(
            spec,
            {
              ...car,
              tyres: Object.fromEntries(
                WHEEL_CORNERS.map((place) => [
                  place,
                  { ...car.tyres[place], kPa: kPaBefore[place] },
                ]),
              ) as Record<WheelCorner, TyreState>,
            },
            body.wheels,
          )
        : { ...drops };
      const { power } = setupOf;
      // Wet brakes keep only part of their bite until they dry.
      const bite = brakeBite(wading?.brakesWet ?? 0);
      const brakes =
        bite < 1
          ? {
              front: setupOf.brakes.front * bite,
              rear: setupOf.brakes.rear * bite,
            }
          : setupOf.brakes;
      const waterRolling = wading?.rolling ?? 0;
      const waterDrag = wading?.dragPerSpeed2 ?? 0;
      const powerInput: PowertrainInput = {
        ...input,
        loads: setupOf.switched,
        health,
      };
      // The springs and dampers as they are, for every spring step of the frame.
      springInput.condition = body.corners;
      let sinceSprings = 0;
      let landing = 0;
      // Both rear wheels must be on to drive.
      const rearBoth = body.wheels['rear-left'] && body.wheels['rear-right'];
      let brakedFront = 0;
      let brakedRear = 0;
      clear.x = car.x;
      clear.z = car.z;
      clear.heading = car.heading;
      groundUnderBody(spec, car, world, underBefore);
      if (points.length > 0) springInput.under = under;
      // A knock against a face or a bank, once a frame: the `hit-bank:<km/h>` event (as a strike's, crash.ts).
      let knocked = false;
      const knock = (into: number) => {
        if (into <= FACE_GLANCE || knocked) return;
        next.events.push(`hit-bank:${(into * 3.6).toFixed(0)}`);
        knocked = true;
      };
      // The work the slope's pull has done against the motion since the last spring step (J).
      let slopeWork = 0;
      // The body's sideways pull this substep (m/s², + left).
      let lateral = next.speed * next.yawRate;
      turn.mass = mass;

      for (let step = 0; step < steps; step += 1) {
        // The wheels grip by the load the springs put on them: squatting pulling away loads the driven rear wheels, and
        // diving under braking the front. The rear tyres push as the wheel turns faster than the ground goes by.
        const onWheel = next.wheelLoads;
        // With a rear wheel off the open differential sends all the torque to the free hub: nothing pushes the road.
        const rearHold = rearBoth
          ? onWheel['rear-left'] * grips['rear-left'] +
            onWheel['rear-right'] * grips['rear-right']
          : 0;
        const frontHold =
          onWheel['front-left'] * grips['front-left'] +
          onWheel['front-right'] * grips['front-right'];
        const groundSpeed = next.wheelSpin * radius - next.speed;
        const traction =
          rearHold *
          Math.tanh(
            groundSpeed / Math.max(1, Math.abs(next.speed)) / TYRE_SLIP,
          );

        wheel.spin = next.wheelSpin;
        wheel.roadTorque = traction * radius;
        const drive = stepPowertrainFast(
          power,
          next.power,
          powerInput,
          wheel,
          dt,
          next.events,
        );
        // Water in the intake: the engine cannot breathe, and stops (a bump start or the starter cannot catch it).
        if (
          drowning &&
          next.power.phase !== 'stopped' &&
          next.power.phase !== 'seized'
        ) {
          next.power.phase = 'stopped';
          next.power.engineSpin = 0;
          pushOnce(next.events, 'drowned');
        }
        // The slow step every SLOW_EVERY substeps, and once more on the last for the substeps since: exactly the frame.
        const sinceSlow = (step % SLOW_EVERY) + 1;
        if (sinceSlow === SLOW_EVERY || step === steps - 1) {
          environment.airSpeed = next.speed;
          environment.air = world.air;
          environment.rain = world.rain;
          // The fuel swings off the pickup in a bend as much as braking or pulling away: the whole horizontal pull.
          environment.g = Math.hypot(next.accel, lateral) / GRAVITY;
          stepPowertrainSlow(
            power,
            next.power,
            powerInput,
            environment,
            sinceSlow * dt,
            next.events,
          );
        }

        // The rear wheels: driven, pushed back by the ground, braked (brakes hold or slow, never spin them backwards).
        const wheelAccel = (drive - traction * radius) / inertia;
        const braking = ((brakes.rear * radius) / inertia) * dt;
        const spinAfter = next.wheelSpin + wheelAccel * dt;
        next.wheelSpin =
          Math.abs(spinAfter) <= braking
            ? 0
            : spinAfter - Math.sign(spinAfter) * braking;
        // A seized gearbox holds the rear wheels still, as a full rear brake would.
        if (next.power.gearboxSeized) next.wheelSpin = 0;
        // The rear brakes work only while the wheels turn; locked, the energy goes into the tyres, not the drums.
        if (next.wheelSpin !== 0)
          brakedRear += brakes.rear * Math.abs(next.speed) * dt;

        // The body: the rear tyres' push against rolling, the front brakes (up to their grip: asked more, the front
        // wheels lock and slide on it), a wheel-less drum scraping the road, and the air. Air drag is signed already;
        // the rest are sizes, given the motion's sign.
        const frontBrake = Math.min(brakes.front, frontHold);
        next.frontLocked = brakes.front > frontHold && next.speed !== 0;
        let scrape = 0;
        if (setupOf.wheelOff)
          for (const place of WHEEL_CORNERS)
            if (!body.wheels[place])
              scrape += spec.wheelOff.scrape * onWheel[place];
        // A slope's share of the weight along the car (+ pulling it back, uphill), from the road under its springs (a
        // corner sunk on a flat or its drum tilts the car, not the road).
        const slopePull =
          weight *
          roadSlopeSineOf(spec.wheelbase, next.suspension.ground, dropsUsed);
        // What slows it rolling: the tyres, the front brakes, a scraping drum. What can hold it still adds the rear
        // brakes while they hold the wheels (the handbrake on a hill).
        const moving = rolling * weight + frontBrake + scrape + waterRolling;
        const hold =
          moving + (next.wheelSpin === 0 ? Math.min(brakes.rear, rearHold) : 0);
        let resist =
          moving * Math.sign(next.speed) +
          airDrag(spec.drag, next.speed) +
          waterDrag * next.speed * Math.abs(next.speed) +
          slopePull;
        // Standing still, it stays put while those can hold what the drive and the slope ask; past that it moves.
        if (next.speed === 0) {
          const push = traction - slopePull;
          resist =
            Math.abs(push) <= hold
              ? traction
              : slopePull + Math.sign(push) * hold;
        }
        const before = next.speed;
        brakedFront += frontBrake * Math.abs(before) * dt;
        next.accel = (traction - resist) / mass;
        next.speed += next.accel * dt;
        slopeWork += slopePull * next.speed * dt;
        // Resistances stop it; they do not push it back the other way (a slope steeper than they can hold does).
        if (
          before !== 0 &&
          Math.sign(next.speed) !== Math.sign(before) &&
          Math.abs(traction - slopePull) < hold
        )
          next.speed = 0;
        next.wheelspin =
          Math.abs(groundSpeed) > 1.5 && Math.abs(traction) >= rearHold * 0.9;
        next.skid =
          (Math.abs(next.speed) > 1 &&
            next.wheelSpin === 0 &&
            (brakes.rear > 0 || next.power.gearboxSeized)) ||
          (next.frontLocked && Math.abs(next.speed) > 1);

        // Steering: the single track (single-track.ts); past the front tyres' grip it runs wide, on locked rear wheels
        // the tail steps out. The setup's pulls (a flat, a bent wheel or linkage, a wheel off) push it aside; loose nuts
        // wobble it; with the linkage gone the wheel turns nothing.
        const wobble = setupOf.wobble
          ? spec.wobble.amount * Math.sin(next.odometer * spec.wobble.perMetre)
          : 0;
        const steer = clamp(
          (driver && body.steering ? input.steer : 0) + setupOf.pull + wobble,
          -setupOf.lock,
          setupOf.lock,
        );
        next.steered = steer;
        const frontLoad = onWheel['front-left'] + onWheel['front-right'];
        const rearLoad = onWheel['rear-left'] + onWheel['rear-right'];
        turn.speed = next.speed;
        turn.steer = steer;
        turn.front.load = frontLoad;
        turn.front.grip = frontLoad > 0 ? frontHold / frontLoad : frontGrip;
        // Locked front wheels slide straight on: the steering barely bites.
        turn.front.sliding = next.frontLocked ? 1 - FRONT_LOCKED_YAW : 0;
        turn.rear.load = rearLoad;
        turn.rear.grip =
          rearLoad > 0
            ? (onWheel['rear-left'] * grips['rear-left'] +
                onWheel['rear-right'] * grips['rear-right']) /
              rearLoad
            : 0;
        // Rear wheels held still by their brakes (or a seized gearbox) at speed slide.
        turn.rear.sliding =
          Math.abs(next.speed) > LOCKED_FROM &&
          next.wheelSpin === 0 &&
          (brakes.rear > 0 || next.power.gearboxSeized)
            ? 1
            : 0;
        stepSingleTrack(spec.handling, next, turn, dt);
        lateral = turn.lateral;
        next.speed += turn.along * dt;
        next.heading += next.yawRate * dt;
        // The car's middle goes with the centre of mass, less the yaw's swing of the `centreAhead` between them.
        const across = next.sideSpeed - spec.centreAhead * next.yawRate;
        const cos = Math.cos(next.heading);
        const sin = Math.sin(next.heading);
        next.x += (cos * next.speed - sin * across) * dt;
        next.z -= (sin * next.speed + cos * across) * dt;
        next.odometer += Math.abs(next.speed) * dt;

        // The springs, every SPRINGS_EVERY substeps, with the body's acceleration now (turning left, the pull is to the
        // left: the single track's sideways pull, negated) and the ground under the wheels where they are now: each spring step ramps the ground from where
        // the last one left it, over its own interval, so the dampers feel the true rate whatever the frame rate.
        sinceSprings += 1;
        if (sinceSprings === SPRINGS_EVERY || step === steps - 1) {
          groundUnderWheels(spec, next, world, ground);
          // Each corner rides as low as its tyre lets it (soft, flat, on its rim), or, a wheel off, on its brake drum.
          for (const place of WHEEL_CORNERS) ground[place] -= drops[place];
          // A wheel come up against a face (the ground under it risen past where its foot was by more than it can roll
          // up), or a bumper driven into ground rising ahead of it (a bank steeper than its nose or tail clears): it
          // stops there, put back where it was clear at the last spring step, with a little rebound.
          wheelHeights(spec.suspension, next.suspension, feet);
          groundUnderBody(spec, next, world, under);
          const way = Math.hypot(next.x - clear.x, next.z - clear.z);
          if (
            WHEEL_CORNERS.some(
              (place) =>
                ground[place] > feet[place] + climbable + FACE_SLOPE * way,
            ) ||
            ploughing(spec.suspension, next.suspension, under, underBefore)
          ) {
            const into = Math.abs(next.speed);
            knock(into);
            next.x = clear.x;
            next.z = clear.z;
            next.heading = clear.heading;
            next.speed =
              -Math.sign(next.speed) * Math.min(FACE_REBOUND, into * 0.1);
            // The heave, pitch and roll the ground's slope was giving the body as it drove (a bank's rise under its
            // wheels) stop with it: a car stopped against a face is not left rising as if still driving up the bank.
            stopRide(spec.suspension, next.suspension, rise, riseOver);
            next.accel = 0;
            next.wheelSpin = next.speed / radius;
            slopeWork = 0;
            groundUnderWheels(spec, next, world, ground);
            for (const place of WHEEL_CORNERS) ground[place] -= drops[place];
            groundUnderBody(spec, next, world, under);
          }
          springInput.loads = setupOf.aboard;
          springInput.ax = next.accel;
          springInput.ay = -lateral;
          // A step met between two spring steps rises under the tyre only as fast as it rolls up onto it.
          springInput.rateMost = Math.max(
            RATE_LEAST,
            STEP_CLIMB * Math.abs(next.speed),
          );
          // In the air every wheel hangs unloaded; the step that brings one down again lands it at the body's fall.
          const flying = WHEEL_CORNERS.every(
            (place) => next.wheelLoads[place] <= 0,
          );
          const falling = -next.suspension.heaveV;
          // The ground's work on the wheels as it rises or falls under them (J, each load times its rise), which the
          // motion along pays for: the slope's pull stands for it on an even hill (and holds the car still on one);
          // what the ground's rises took beyond that (a bank driven into, a kerb's face, a breaker hit hard), or less
          // (a crest taken light, flying), is settled here: the ground's rises and falls neither make nor lose energy.
          // (The road's own rise: a corner sunk since by its tyre is taken out.)
          for (const place of WHEEL_CORNERS) {
            rise[place] =
              ground[place] -
              next.suspension.ground[place] +
              drops[place] -
              dropsUsed[place];
            dropsUsed[place] = drops[place];
          }
          for (const place of WHEEL_CORNERS)
            loadBefore[place] = next.wheelLoads[place];
          stepSuspension(
            spec.suspension,
            next.suspension,
            springInput,
            sinceSprings * dt,
            next.wheelLoads,
          );
          riseOver = sinceSprings * dt;
          // Rising, the spring is squeezed from its load before to its load after; falling, it gives back no more
          // than the lighter of the two (ground dropping away from a wheel, a ledge, does no work once the wheel hangs
          // free of it; a landing's spike on a downslope does not shove the car on).
          let groundWork = 0;
          for (const place of WHEEL_CORNERS)
            groundWork +=
              rise[place] > 0
                ? 0.5 *
                  (loadBefore[place] + next.wheelLoads[place]) *
                  rise[place]
                : Math.min(loadBefore[place], next.wheelLoads[place]) *
                  rise[place];
          const owed = groundWork - slopeWork;
          slopeWork = 0;
          if (next.speed !== 0) {
            const left = next.speed * next.speed - (2 * owed) / mass;
            if (left > 0) next.speed = Math.sign(next.speed) * Math.sqrt(left);
            else {
              // Stopped dead by the ground's rise (a bank too steep to drive up at that speed): a knock against it,
              // and the body stops riding up it.
              knock(Math.abs(next.speed));
              next.speed = 0;
              stopRide(spec.suspension, next.suspension, rise, riseOver);
            }
          }
          if (
            flying &&
            WHEEL_CORNERS.some((place) => next.wheelLoads[place] > 0)
          )
            landing = Math.max(landing, falling);
          sinceSprings = 0;
          for (let i = 0; i < under.length; i += 1)
            underBefore[i] = under[i] ?? 0;
          clear.x = next.x;
          clear.z = next.z;
          clear.heading = next.heading;
        }
      }
      next.sideslip = sideslipOf(next);
      next.springKpa = {
        'front-left': car.tyres['front-left'].kPa,
        'front-right': car.tyres['front-right'].kPa,
        'rear-left': car.tyres['rear-left'].kPa,
        'rear-right': car.tyres['rear-right'].kPa,
      };
      return { landing, brakedFront, brakedRear, drops };
    },
  };
}

// ---------------------------------------------------------------------------------------------------------------------
// The four-wheelers' glue (the Mark 4's, shared once the jeep came: the rule of two): the steady pulls on the steering,
// the electrical loads its lamps and fuses let draw, and the tyres stepped once a frame (the edges each wheel met, the
// load, the cornering, a locked slide) and burst or cut by a crash's blow at a wheel.
// ---------------------------------------------------------------------------------------------------------------------

/**
 * The steady pulls on the steering (rad of wheel angle, + left): bent linkage pulls a little to the left; a bent front
 * wheel toward its own side; a flat front tyre (below `flatBelow` kPa) by a slight angle, a flat rear one by less (its
 * drag on that side), each twice as hard on its rim and gentler past `flatPullSpeed` m/s (its angle falls with the
 * speed's square, so on its own it pulls the car off its line, not round in a hard turn); a wheel off pulls harder to
 * its side, its drum dragging. Loose nuts (below `looseNuts`) wobble it.
 */
export interface SteeringPullSpec {
  bentSteering: number;
  bentWheel: number;
  flat: number;
  rearFlat: number;
  flatBelow: number;
  flatPullSpeed: number;
  wheelOff: number;
  looseNuts: number;
}

/** What the pulls read of the parts: each front wheel and the linkage bent, each wheel fitted and its nuts' condition. */
export interface SteeringHealth {
  bent: Readonly<Record<'front-left' | 'front-right' | 'steering', boolean>>;
  wheels: Readonly<Record<WheelCorner, boolean>>;
  nuts: Readonly<Record<WheelCorner, number>>;
}

/** Which way each side's pull is: + left. */
const PULL_SIDE: Readonly<Record<WheelCorner, number>> = {
  'front-left': 1,
  'front-right': -1,
  'rear-left': 1,
  'rear-right': -1,
};

/**
 * The steady pull on the steering (rad, + left) from the parts and tyres (`SteeringPullSpec`), and whether loose nuts
 * wobble it or a wheel is off.
 */
export function steeringPull(
  spec: SteeringPullSpec,
  health: SteeringHealth,
  tyres: Readonly<Record<WheelCorner, Pick<TyreState, 'kPa' | 'flatRun'>>>,
  speed = 0,
): { pull: number; wobble: boolean; wheelOff: boolean } {
  const flatShare = Math.min(
    1,
    (spec.flatPullSpeed / Math.max(1e-3, Math.abs(speed))) ** 2,
  );
  let pull =
    ((health.bent['front-left'] ? 1 : 0) -
      (health.bent['front-right'] ? 1 : 0)) *
      spec.bentWheel +
    (health.bent.steering ? spec.bentSteering : 0);
  for (const place of WHEEL_CORNERS)
    if (health.wheels[place] && tyres[place].kPa < spec.flatBelow)
      pull +=
        PULL_SIDE[place] *
        (place.startsWith('front') ? spec.flat : spec.rearFlat) *
        (1 + chewedShare(tyres[place])) *
        flatShare;
  let wobble = false;
  let wheelOff = false;
  for (const place of WHEEL_CORNERS) {
    if (!health.wheels[place]) {
      wheelOff = true;
      pull += PULL_SIDE[place] * spec.wheelOff;
    } else if (health.nuts[place] < spec.looseNuts) wobble = true;
  }
  return { pull, wobble, wheelOff };
}

/** What the loads read of the parts: the lamps' wiring, the horn, the wipers' and indicators' circuit, the headlamps left. */
export interface LoadsHealth {
  lamps: boolean;
  horn: boolean;
  wipers: boolean;
  headlamps: number;
}

/**
 * The loads the driver switched on that the fuses and the lamps left let draw (the brake lamps follow the pedal, with a
 * driver): no lamps without their wiring, no horn, no wipers or indicators without theirs, no headlamps with both gone.
 */
export function loadsDrawn(
  switchedOn: Partial<Record<Load, boolean>> | undefined,
  braking: boolean,
  health: LoadsHealth,
): Partial<Record<Load, boolean>> {
  const switched: Partial<Record<Load, boolean>> = {
    ...switchedOn,
    brakeLamps: braking,
  };
  if (!health.lamps) {
    switched.headlamps = false;
    switched.sidelamps = false;
    switched.brakeLamps = false;
    switched.dashLamps = false;
    switched.interiorLamp = false;
  }
  if (!health.horn) switched.horn = false;
  if (!health.wipers) {
    switched.wipers = false;
    switched.indicators = false;
  }
  if (health.headlamps === 0) switched.headlamps = false;
  return switched;
}

/** The path since the last frame is sampled for edges every this far (m), at most `MOST_EDGE_SAMPLES` times. */
const EDGE_SPACING = 0.02;
const MOST_EDGE_SAMPLES = 48;

/** The steepest edge each wheel met along the frame's path (`edgesMet`), with its scratch made once. */
export interface EdgeSampler<W extends string> {
  /**
   * The steepest edge each wheel met going from `from` to `to` (the frame's start and end), written into `out`: the
   * road's height under each wheel sampled along the way (none where the world has no heights).
   */
  edgesMet(
    from: { x: number; z: number; heading: number },
    to: { x: number; z: number; heading: number },
    world: { heightAt?(x: number, z: number): number },
    out: Record<W, number>,
  ): void;
}

/** An edge sampler for `wheels`, `under` writing the ground's height under each wheel for a pose. */
export function edgeSampler<W extends string>(
  wheels: readonly W[],
  under: (
    pose: { x: number; z: number; heading: number },
    world: { heightAt?(x: number, z: number): number },
    out: Record<W, number>,
  ) => void,
): EdgeSampler<W> {
  // Scratch for the ground under each wheel along the path, filled afresh each frame (vehicles step one at a time).
  const path = {} as Record<W, Float64Array>;
  const at = {} as Record<W, number>;
  for (const place of wheels) {
    path[place] = new Float64Array(MOST_EDGE_SAMPLES + 1);
    at[place] = 0;
  }
  const pose = { x: 0, z: 0, heading: 0 };
  return {
    edgesMet(from, to, world, out) {
      const distance = Math.hypot(to.x - from.x, to.z - from.z);
      if (world.heightAt === undefined || distance < 1e-4) {
        for (const place of wheels) out[place] = 0;
        return;
      }
      const steps = Math.min(
        MOST_EDGE_SAMPLES,
        Math.max(1, Math.ceil(distance / EDGE_SPACING)),
      );
      for (let k = 0; k <= steps; k += 1) {
        const t = k / steps;
        pose.x = from.x + (to.x - from.x) * t;
        pose.z = from.z + (to.z - from.z) * t;
        pose.heading = from.heading + (to.heading - from.heading) * t;
        under(pose, world, at);
        for (const place of wheels) path[place][k] = at[place];
      }
      for (const place of wheels)
        out[place] = steepestEdge(path[place], steps + 1, distance / steps);
    },
  };
}

/** What a tyre stepping reads of each wheel this frame. */
export interface WheelTyreFrame<W extends string> {
  /** The wheel is on its hub (off: no tyre on the road, it is left as it was). */
  fitted(place: W): boolean;
  /** The ground under it, the load it carried as the frame began (kg), whether it slid locked; how low its hub rode (m, for the look). */
  ground(place: W): TyreGround;
  loadKg(place: W): number;
  locked(place: W): boolean;
  drop?(place: W): number;
}

/**
 * The frame's tyres, once its substeps are done: each fitted wheel's tyre stepped (tyres.ts) with its load, the edge it
 * met, the cornering (`sideways`, m/s²), whether it slid locked, on the ground under it; events `tyre-<fault>:<place>`.
 * The seed is each wheel's own by its place in `wheels`.
 */
export function stepWheelTyres<W extends string>(
  wheels: readonly W[],
  size: TyreSize,
  tyres: Record<W, TyreState>,
  edges: Readonly<Record<W, number>>,
  moving: {
    seconds: number;
    speed: number;
    sideways: number;
    air: number;
    odometer: number;
    crashes: number;
    events: string[];
  },
  each: WheelTyreFrame<W>,
): void {
  wheels.forEach((place, k) => {
    const tyre = tyres[place];
    if (!each.fitted(place)) return;
    if (each.drop) tyre.drop = each.drop(place);
    const happened = stepTyre(
      tyre,
      {
        seconds: moving.seconds,
        speed: moving.speed,
        ground: each.ground(place),
        loadKg: each.loadKg(place),
        air: moving.air,
        sideways: moving.sideways,
        locked: each.locked(place),
        edge: edges[place],
        seed:
          Math.round(moving.odometer * 131) +
          k * 7919 +
          moving.crashes * 104_729,
      },
      size,
    );
    for (const fault of happened) moving.events.push(`tyre-${fault}:${place}`);
  });
}

/** A wheel's load (kg) from its force (N), within twice what the tyre usually carries (a hard landing's spike is not a load). */
export const tyreLoadKg = (tyre: TyreSize, force: number | undefined): number =>
  Math.min(2 * tyre.load, Math.max(0, (force ?? 0) / GRAVITY));

/** This frame's crash (if any) at a wheel: the tyre on each wheel it broke (`partOf` the wheel's crash part) burst, cut or knocked. */
export function tyresFromCrash<W extends string>(
  wheels: readonly W[],
  tyres: Record<W, TyreState>,
  crash: { broken: readonly string[]; deltaV: number } | undefined,
  partOf: (place: W) => string,
  events: string[],
): void {
  if (!crash) return;
  for (const place of wheels) {
    if (!crash.broken.includes(partOf(place))) continue;
    const fault = tyreFromCrash(tyres[place], crash.deltaV);
    events.push(`tyre-${fault}:${place}`);
  }
}
