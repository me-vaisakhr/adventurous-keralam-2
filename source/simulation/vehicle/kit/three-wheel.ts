import { GRAVITY } from '../../plants.js';
import {
  rollingResistance,
  tyreGrip,
  type TyreGround,
  type TyreSize,
} from '../../tyre.js';
import { clutchGrip, clutchTorque, type ClutchSolve } from '../clutch.js';
import type { TyreState } from '../tyres.js';
import { RPM, clamp } from '../units.js';
import { WADING, brakeBite, type Wading } from '../wading.js';
import type {
  BodyDynamics,
  FrameStart,
  KitInput,
  KitVehicle,
  VehicleTypes,
} from './definition.js';
import {
  EASY_ASSIST,
  easyAssist,
  holdBars,
  type RidingAssist,
} from './assist.js';
import {
  newSingleTrackTurn,
  sideslipOf,
  stepSingleTrack,
  steadySteer,
  type SingleTrackFigures,
} from './single-track.js';
import type { WaterSampler } from './stages.js';
import type { EngineSubstep } from './two-wheeler.js';

/**
 * The three-wheel body (vehicle kit design §1): one steered front wheel on its link and a live rear axle driven through
 * the shared clutch solve (clutch.ts) by the vehicle's own engine half (`ThreeWheelEngine`), the rear tyres pushing as
 * hard as they grip; the foot pedal on all three drums, the hand lever on the rear, the front drum's own lever; rolling,
 * air and slope. It steers as a single track (single-track.ts: the tyres' slip, the body's sideslip and yaw inertia),
 * running wide past the front tyre's grip and letting its tail out on locked rear wheels. Three wheels tip far
 * sooner than four: past the sideways pull its stability triangle allows (the line from the front wheel to the outer
 * rear wheel) the inner rear wheel lifts, and more rolls it over onto its side (the vehicle's own `overturned` says what
 * that breaks); on its side it scrapes to a stop and its engine makes nothing. Each wheel's spring and damper over the
 * road's bumps, a sagged or broken spring letting its corner down; the body's roll and pitch from their squash. In
 * standing water (the `wade` stage) the water drags it, the tyres grip as on a wet road, wet brakes bite less and water
 * at the intake drowns the engine.
 *
 * The autorickshaw's own loop moved here unchanged (autorickshaw.ts, phase 4 of the migrations plan), its arithmetic
 * kept in order (the trace method); wading added (it runs only in a world with water). Its scratch (the clutch solve,
 * the engine's substep) is made once per body and filled afresh each substep; vehicles step one at a time.
 */

export type ThreeWheelWheel = 'front' | 'rear-left' | 'rear-right';
export const THREE_WHEELS: readonly ThreeWheelWheel[] = [
  'front',
  'rear-left',
  'rear-right',
];
export type ThreeWheelSpring = 'good' | 'sagged' | 'broken';

/** A three-wheeler's figures (each vehicle's, rounded and unverified). */
export interface ThreeWheelSpec {
  /** Wheelbase, the rear wheels' track and the wheels' radius (m). */
  wheelbase: number;
  track: number;
  wheelRadius: number;
  /** The rear wheels, half-shafts and differential (kg·m²); the clutch's most torque (N·m); the drive's efficiency. */
  wheelInertia: number;
  clutch: number;
  driveline: number;
  /** Its tyres' size; the rear tyres' slip (share of the speed) at which they push hardest. */
  tyre: TyreSize;
  tyreSlip: number;
  /**
   * A tyre this soft (kPa) is flat: it grips at `grip` and drags `drag` of the weight more, and a flat rear pulls the
   * steering `pull` (rad) toward its side. A ruined tyre grips at `ruinedGrip`.
   */
  flat: { below: number; grip: number; drag: number; pull: number };
  ruinedGrip: number;
  /**
   * Drums: the foot pedal's most retarding force (a share of the weight) and the front's share of it; the hand
   * parking lever's on the rear; the front drum's own lever.
   */
  brakes: { most: number; front: number; hand: number; lever: number };
  /** Air drag: coefficient × frontal area (m²). */
  drag: number;
  /** The front wheel's most turn (rad). */
  lock: number;
  /** The rear wheels' share of the weight stays within these as the load shifts. */
  rearLoad: { least: number; most: number };
  /** How it turns: its axles' cornering stiffness and grip, its yaw inertia (single-track.ts). */
  handling: SingleTrackFigures;
  /**
   * Tipping, as shares of the tipping pull: a rear wheel lifts past `lifts` and comes down below `settles`; past `over`
   * it goes over. A lifted wheel rolls the body `liftRoll` (rad) more.
   */
  tip: { lifts: number; settles: number; over: number; liftRoll: number };
  /** On its side it scrapes along at this share of its weight. */
  scrape: number;
  /** Travel (m), springs (N/m) front and each rear, damping (share of critical) good and worn. */
  suspension: {
    travel: { front: number; rear: number };
    spring: { front: number; rear: number };
    damping: { good: number; worn: number };
  };
  /** A sagged and a broken spring keep these shares of their rate. */
  springs: { sagged: number; broken: number };
  /** The road's bumps' height on each ground (m). */
  rough: Readonly<Record<TyreGround, number>>;
}

export interface ThreeWheelCorner {
  /** How far the spring is pressed in past its free length (m), and how fast (m/s). */
  compression: number;
  rate: number;
  spring: ThreeWheelSpring;
  wornDamper: boolean;
}

/** What every three-wheeler on this body is. */
export interface ThreeWheelState extends KitVehicle {
  x: number;
  z: number;
  /** Heading (rad, 0 along +x); speed along it (m/s); its acceleration. */
  heading: number;
  speed: number;
  accel: number;
  /** The rear wheels' turning (rad/s); the yaw rate (rad/s); how far each wheel has turned (rad). */
  wheelSpin: number;
  yawRate: number;
  /**
   * Its sideways speed at the centre of mass (m/s, + left), the sideslip it makes (rad, + its way left of its heading),
   * and the front wheel's turn this frame (rad, + left) (kit/four-wheel.ts's alike).
   */
  sideSpeed: number;
  sideslip: number;
  steered: number;
  turned: Record<ThreeWheelWheel, number>;
  /** The engine's spin (rad/s): the clutch couples it to the rear axle. */
  engineSpin: number;
  tyres: Record<ThreeWheelWheel, TyreState>;
  corners: Record<ThreeWheelWheel, ThreeWheelCorner>;
  /** Body roll (rad, + leaning to its left) and pitch (rad, + nose up), from the springs. */
  roll: number;
  pitch: number;
  /** A rear wheel lifted, over on its side, and which side it lies on (-1 its left, +1 its right, 0 upright). */
  lifted: boolean;
  tipped: boolean;
  tippedTo: number;
  odometer: number;
  /** In standing water (the `wade` stage keeps it while the brakes are wet). */
  wading?: Wading;
}

/** The driver's hands and feet this frame. */
export interface ThreeWheelInput extends KitInput {
  /** 0–1 each: the throttle; the foot pedal (all three drums); the front drum's own lever. */
  throttle: number;
  brake: number;
  frontLever: number;
  /** The hand parking lever on. */
  parked: boolean;
  /** The bars (rad at the front wheel, + to its left). */
  steer: number;
  /** The Riding assist (kit/assist.ts); absent drives it as `real`. */
  assist?: RidingAssist;
}

export interface ThreeWheelWorld {
  groundAt(x: number, z: number): TyreGround;
  wetness: number;
  /** Rise over run ahead (+ uphill). */
  grade: number;
  /** The air (°C). */
  air: number;
  /** Standing water's depth (m) here, if the world has any. */
  waterAt?: (x: number, z: number) => number;
}

/**
 * Worked out once a frame: the weight's share on the rear axle and its centre's height (m); the sideways pull (g) it
 * tips at; each wheel's standing load (N); the steering's pull from bent parts (rad) and the bars' lock now (rad).
 */
export interface ThreeWheelSetup {
  rearShare: number;
  height: number;
  threshold: number;
  loads: Record<ThreeWheelWheel, number>;
  bent: number;
  lock: number;
}

/** What the body reports after its substeps: the brakes' energy this frame (J), front and rear. */
export interface ThreeWheelReport {
  brakedFront: number;
  brakedRear: number;
}

export interface ThreeWheelTypes extends VehicleTypes {
  vehicle: ThreeWheelState;
  input: ThreeWheelInput;
  world: ThreeWheelWorld;
  setup: ThreeWheelSetup;
  body: ThreeWheelReport;
}

/**
 * A three-wheeler's own engine, worked by the body each substep (as a two-wheeler's: `EngineSubstep`): `torque` before
 * the clutch, `turned` after the engine has spun on, `after` once the body has moved, `drowned` when water reaches its
 * intake; and `overturned` when it goes over onto its side `falls` (-1 its left, +1 its right) at a sideways pull of
 * `lateral` g (its crash, its lamp, its dents: the vehicle's own).
 */
export interface ThreeWheelEngine<T extends ThreeWheelTypes> {
  torque(frame: FrameStart<T>, dt: number, out: EngineSubstep): void;
  turned(frame: FrameStart<T>, out: EngineSubstep, dt: number): void;
  after(
    frame: FrameStart<T>,
    out: EngineSubstep,
    rpm: number,
    dt: number,
  ): void;
  drowned(frame: FrameStart<T>): void;
  overturned(frame: FrameStart<T>, falls: number, lateral: number): void;
}

/** The road's waves: two per metre-ish, the second faster and smaller; each wheel's phase along them. */
const WAVES = { first: 4.1, second: 9.7, share: 0.6, phaseGain: 2.3 } as const;
const PHASE: Readonly<Record<ThreeWheelWheel, number>> = {
  front: 0,
  'rear-left': 1.7,
  'rear-right': 3.1,
};
/** A spring bottoming this fast (m/s) is told; it tops out this far past its free length (m). */
const BOTTOMS = 0.4;
const TOP_OUT = -0.03;
/** The air's density (kg/m³). */
const AIR = 1.2;
/** Slower than this (m/s), wheels held still by their brakes are not sliding: it is parked or stopping. */
const LOCKED_FROM = 1;

/** The road's height under a wheel `metres` along on `rough` (m): small waves, rougher on laterite and mud. */
export function threeWheelBump(
  rough: number,
  metres: number,
  phase: number,
): number {
  return (
    rough * Math.sin(metres * WAVES.first + phase) +
    rough *
      WAVES.share *
      Math.sin(metres * WAVES.second + phase * WAVES.phaseGain)
  );
}

/** A corner's spring rate (N/m): sagged or broken, less. */
export function threeWheelSpringRate(
  spec: Pick<ThreeWheelSpec, 'suspension' | 'springs'>,
  corner: Pick<ThreeWheelCorner, 'spring'>,
  wheel: ThreeWheelWheel,
): number {
  const k =
    wheel === 'front'
      ? spec.suspension.spring.front
      : spec.suspension.spring.rear;
  return (
    k *
    (corner.spring === 'broken'
      ? spec.springs.broken
      : corner.spring === 'sagged'
        ? spec.springs.sagged
        : 1)
  );
}

/** Each wheel's standing load (N) for a weight (N) and the share of it on the rear axle. */
export function threeWheelLoads(
  weight: number,
  rearShare: number,
): Record<ThreeWheelWheel, number> {
  return {
    front: weight * (1 - rearShare),
    'rear-left': (weight * rearShare) / 2,
    'rear-right': (weight * rearShare) / 2,
  };
}

/** The springs pressed in by their standing loads (N), at rest. */
export function settleThreeWheel<V extends ThreeWheelState>(
  spec: Pick<ThreeWheelSpec, 'suspension' | 'springs'>,
  vehicle: V,
  loads: Record<ThreeWheelWheel, number>,
): V {
  const corners = { ...vehicle.corners };
  for (const wheel of THREE_WHEELS) {
    const corner = vehicle.corners[wheel];
    const travel =
      wheel === 'front'
        ? spec.suspension.travel.front
        : spec.suspension.travel.rear;
    corners[wheel] = {
      ...corner,
      compression: Math.min(
        travel,
        loads[wheel] / threeWheelSpringRate(spec, corner, wheel),
      ),
      rate: 0,
    };
  }
  return { ...vehicle, corners };
}

/**
 * The sideways pull (as a share of g) at which it tips: its centre's distance in from the line joining the front
 * wheel's contact to the outer rear wheel's, over its height. Loaded high at the back it tips sooner.
 */
export function threeWheelTipThreshold(
  spec: Pick<ThreeWheelSpec, 'wheelbase' | 'track'>,
  rearShare: number,
  height: number,
): number {
  const fromFront = rearShare * spec.wheelbase;
  const half = spec.track / 2;
  const inward = (fromFront * half) / Math.hypot(spec.wheelbase, half);
  return inward / height;
}

/** Righted after tipping over (pushed back onto its wheels): upright and still. */
export const rightThreeWheel = <V extends ThreeWheelState>(vehicle: V): V => ({
  ...vehicle,
  tipped: false,
  tippedTo: 0,
  lifted: false,
  speed: 0,
  wheelSpin: 0,
  roll: 0,
});

/** The water under its three wheels, the front leading going forward (for the `wade` stage). */
export function threeWheelWater<
  V extends Pick<ThreeWheelState, 'x' | 'z' | 'heading'>,
  W extends Pick<ThreeWheelWorld, 'waterAt'>,
>(
  spec: Pick<ThreeWheelSpec, 'wheelbase' | 'track'>,
): WaterSampler<ThreeWheelWheel, V, W> {
  const half = spec.wheelbase / 2;
  const side = spec.track / 2;
  return {
    order: THREE_WHEELS,
    under(vehicle, world, out) {
      const at = world.waterAt;
      const c = Math.cos(vehicle.heading);
      const s = Math.sin(vehicle.heading);
      const place = (along: number, across: number) =>
        at
          ? at(
              vehicle.x + c * along + s * across,
              vehicle.z - s * along + c * across,
            )
          : 0;
      out.front = place(half, 0);
      out['rear-left'] = place(-half, -side);
      out['rear-right'] = place(-half, side);
    },
  };
}

/** The three-wheel body for a vehicle's figures and its engine. */
export function threeWheelBody<T extends ThreeWheelTypes>(
  spec: ThreeWheelSpec,
  engine: ThreeWheelEngine<T>,
): BodyDynamics<T> {
  const out: EngineSubstep = {
    running: false,
    made: 0,
    friction: 0,
    resistance: 0,
    inertia: 1,
    ratio: 0,
    clutch: 0,
    coupled: 0,
  };
  const solve: ClutchSolve = {
    grip: 0,
    engineSpin: 0,
    shaftSpin: 0,
    ratio: 0,
    engineNet: 0,
    engineInertia: 1,
    roadTorque: 0,
    wheelInertia: spec.wheelInertia,
    efficiency: spec.driveline,
    seconds: 0,
  };
  const radius = spec.wheelRadius;
  const { brakes, flat, suspension, tip } = spec;
  const size = spec.tyre;
  const turn = newSingleTrackTurn();

  return {
    kind: 'three-wheel',
    run(frame: FrameStart<T>): ThreeWheelReport {
      const { car, next, input, world, steps, dt, mass, weight, setup } = frame;
      const { rearShare, height, threshold, loads } = setup;
      // The Riding assist (kit/assist.ts): Easy holds the bars short of the pull that lifts the inner rear wheel.
      const easyPull = easyAssist(input)
        ? EASY_ASSIST.tip * tip.lifts * threshold * GRAVITY
        : undefined;
      const ground = world.groundAt(car.x, car.z);
      const slope = Math.atan(world.grade);
      const rough = spec.rough[ground];
      // In standing water: grip as on a soaked road, the water's drag and rolling, wet brakes biting less.
      const wading = frame.wading;
      const inWater = wading !== undefined && wading.depth > WADING.wetFrom;
      const wetness = inWater ? 1 : world.wetness;
      const bite = brakeBite(wading?.brakesWet ?? 0);
      const waterRolling = inWater ? wading.rolling : 0;
      const waterDrag = inWater ? wading.dragPerSpeed2 : 0;
      const gripOf = (tyre: TyreState) =>
        tyreGrip(ground, wetness, tyre.tread) *
        (tyre.kPa < flat.below ? flat.grip : 1) *
        (tyre.ruined ? spec.ruinedGrip : 1);
      let brakedFront = 0;
      let brakedRear = 0;
      turn.mass = mass;

      for (let step = 0; step < steps; step += 1) {
        const rpm = next.engineSpin * RPM;
        // Water at the intake: the engine cannot breathe, and stops before it can make anything.
        if (wading?.drowning === true) engine.drowned(frame);
        engine.torque(frame, dt, out);
        const { made, friction } = out;

        // The rear tyres push as they turn faster than the ground goes by, up to their grip.
        const transfer = (mass * next.accel * height) / spec.wheelbase;
        const rear = clamp(
          weight * rearShare + transfer,
          weight * spec.rearLoad.least,
          weight * spec.rearLoad.most,
        );
        const front = weight - rear;
        const rearGrip =
          (gripOf(next.tyres['rear-left']) + gripOf(next.tyres['rear-right'])) /
          2;
        const frontGrip = gripOf(next.tyres.front);
        const slipSpeed = next.wheelSpin * radius - next.speed;
        const traction =
          (next.tipped ? 0 : 1) *
          rear *
          rearGrip *
          Math.tanh(
            slipSpeed / Math.max(1, Math.abs(next.speed)) / spec.tyreSlip,
          );

        // The clutch, solved for the torque that would lock it this step, held to its grip (clutch.ts).
        const ratio = out.ratio;
        solve.grip = ratio !== 0 ? clutchGrip(spec.clutch, out.clutch) : 0;
        solve.engineSpin = next.engineSpin;
        solve.shaftSpin = next.wheelSpin;
        solve.ratio = ratio;
        solve.engineNet = made - friction;
        solve.engineInertia = out.inertia;
        solve.seconds = dt;
        solve.roadTorque = traction * radius;
        const coupled = clutchTorque(solve);
        next.engineSpin = Math.max(
          0,
          next.engineSpin + ((made - friction - coupled) / out.inertia) * dt,
        );
        out.coupled = coupled;
        engine.turned(frame, out, dt);

        // The rear wheels: driven through the gears, pushed back by the ground, braked by the pedal and the lever.
        const pedal = weight * brakes.most * clamp(input.brake, 0, 1);
        const hand = input.parked ? weight * brakes.hand : 0;
        const rearForce = pedal * (1 - brakes.front) + hand;
        const rearBrake = (inWater ? rearForce * bite : rearForce) * radius;
        const wheelAccel =
          (coupled * ratio * spec.driveline - traction * radius) /
          spec.wheelInertia;
        const braking = (rearBrake / spec.wheelInertia) * dt;
        const spinAfter = next.wheelSpin + wheelAccel * dt;
        next.wheelSpin =
          Math.abs(spinAfter) <= braking
            ? 0
            : spinAfter - Math.sign(spinAfter) * braking;
        if (next.wheelSpin !== 0)
          brakedRear += (rearBrake / radius) * Math.abs(next.speed) * dt;

        // The body: the rear tyres' push and the slope drive it; rolling, air and the front drum only resist.
        const pressure =
          (next.tyres.front.kPa +
            next.tyres['rear-left'].kPa +
            next.tyres['rear-right'].kPa) /
          3;
        const flatDrag =
          THREE_WHEELS.filter((w) => next.tyres[w].kPa < flat.below).length *
          flat.drag;
        let rolling =
          (rollingResistance(ground, pressure, size) + flatDrag) *
          weight *
          Math.cos(slope);
        if (inWater) rolling += waterRolling;
        let air = 0.5 * AIR * spec.drag * next.speed * Math.abs(next.speed);
        if (inWater) air += waterDrag * next.speed * Math.abs(next.speed);
        // The front drum: from the pedal, or harder from its own lever (whichever pulls more).
        const lever = weight * brakes.lever * clamp(input.frontLever, 0, 1);
        const frontForce = Math.max(pedal * brakes.front, lever);
        const frontBrake = Math.min(
          inWater ? frontForce * bite : frontForce,
          front * frontGrip,
        );
        const scrape = next.tipped ? weight * spec.scrape : 0;
        const drive = traction - weight * Math.sin(slope) - air;
        const before = next.speed;
        brakedFront += frontBrake * Math.abs(before) * dt;
        next.speed += (drive / mass) * dt;
        const resisting = ((rolling + frontBrake + scrape) / mass) * dt;
        next.speed =
          Math.abs(next.speed) <= resisting
            ? Math.abs(drive) < rolling + frontBrake + scrape
              ? 0
              : next.speed
            : next.speed - Math.sign(next.speed) * resisting;
        next.accel = (next.speed - before) / dt;

        // Steering: the single front wheel, as a single track (single-track.ts); past its grip it runs wide, and locked
        // wheels slide. A flat rear tyre pulls; bent parts (setup).
        const pull =
          (next.tyres['rear-left'].kPa < flat.below ? flat.pull : 0) -
          (next.tyres['rear-right'].kPa < flat.below ? flat.pull : 0);
        let steer = clamp(
          input.steer + pull + setup.bent,
          -setup.lock,
          setup.lock,
        );
        if (easyPull !== undefined && !next.tipped)
          steer = holdBars(
            steer,
            steadySteer(
              spec.handling,
              spec.wheelbase,
              next.speed,
              easyPull,
              setup.lock,
              Math.min(frontGrip, rearGrip),
            ),
          );
        next.steered = steer;
        if (next.tipped) {
          next.yawRate = 0;
          next.sideSpeed = 0;
          turn.lateral = 0;
        } else {
          // The centre of mass sits over the wheelbase by the share of the weight each end carries.
          turn.speed = next.speed;
          turn.steer = steer;
          turn.ahead = (spec.wheelbase * rear) / weight;
          turn.behind = spec.wheelbase - turn.ahead;
          const moving = Math.abs(next.speed) > LOCKED_FROM;
          turn.front.load = front;
          turn.front.grip = frontGrip;
          turn.front.sliding = moving && frontForce > front * frontGrip ? 1 : 0;
          turn.rear.load = rear;
          turn.rear.grip = rearGrip;
          turn.rear.sliding = moving && next.wheelSpin === 0 ? 1 : 0;
          stepSingleTrack(spec.handling, next, turn, dt);
          next.speed += turn.along * dt;
        }
        next.heading += next.yawRate * dt;
        // Its middle goes with the centre of mass, less the yaw's swing of the distance between them.
        const across =
          next.sideSpeed - (spec.wheelbase / 2 - turn.ahead) * next.yawRate;
        const cos = Math.cos(next.heading);
        const sin = Math.sin(next.heading);
        next.x += (cos * next.speed - sin * across) * dt;
        next.z -= (sin * next.speed + cos * across) * dt;
        const metres = Math.abs(next.speed) * dt;
        next.odometer += metres;
        next.turned.front += (next.speed / radius) * dt;
        next.turned['rear-left'] += next.wheelSpin * dt;
        next.turned['rear-right'] += next.wheelSpin * dt;

        // Three wheels tip: the sideways pull past the stability triangle's lifts the inner rear wheel; more rolls it over.
        const lateral = turn.lateral / GRAVITY;
        if (!next.tipped) {
          const over = Math.abs(lateral) / threshold;
          if (over > tip.lifts && !next.lifted) {
            next.lifted = true;
            next.events.push('wheel-lifted');
          }
          if (over < tip.settles) next.lifted = false;
          if (over > tip.over) {
            next.tipped = true;
            next.lifted = false;
            next.events.push('tipped');
            // It lands on the outside of the turn.
            const falls = Math.sign(next.roll || lateral) || 1;
            engine.overturned(frame, falls, lateral);
            next.tippedTo = falls;
          }
        }
        // The springs: each corner's load (standing, shifted by speeding up, braking and turning) against its spring
        // and damper, over the road's bumps.
        const sideShift = (mass * lateral * GRAVITY * height) / spec.track;
        for (const wheel of THREE_WHEELS) {
          const corner = next.corners[wheel];
          const k = threeWheelSpringRate(spec, corner, wheel);
          const share = loads[wheel] / GRAVITY;
          const travel =
            wheel === 'front'
              ? suspension.travel.front
              : suspension.travel.rear;
          const zeta = corner.wornDamper
            ? suspension.damping.worn
            : suspension.damping.good;
          const c = 2 * zeta * Math.sqrt(k * share);
          const along =
            wheel === 'front'
              ? -transfer
              : transfer / 2 +
                (wheel === 'rear-left' ? -sideShift : sideShift) / 2;
          const road = threeWheelBump(rough, next.odometer, PHASE[wheel]);
          const roadRate =
            (threeWheelBump(rough, next.odometer + metres, PHASE[wheel]) -
              road) /
            dt;
          const force =
            loads[wheel] +
            along -
            k * (corner.compression - road) -
            c * (corner.rate - roadRate);
          corner.rate += (force / share) * dt;
          corner.compression += corner.rate * dt;
          if (corner.compression > travel) {
            if (corner.rate > BOTTOMS) next.events.push(`bottomed-${wheel}`);
            corner.compression = travel;
            corner.rate = Math.min(0, corner.rate);
          }
          if (corner.compression < TOP_OUT) {
            corner.compression = TOP_OUT;
            corner.rate = Math.max(0, corner.rate);
          }
        }
        // The body's roll and pitch from the corners' squash (the track and the wheelbase).
        const rearAverage =
          (next.corners['rear-left'].compression +
            next.corners['rear-right'].compression) /
          2;
        next.pitch =
          (rearAverage - next.corners.front.compression) / spec.wheelbase;
        next.roll =
          (next.corners['rear-left'].compression -
            next.corners['rear-right'].compression) /
            spec.track +
          (next.lifted ? Math.sign(lateral) * tip.liftRoll : 0);

        engine.after(frame, out, rpm, dt);
      }
      next.sideslip = sideslipOf(next);
      return { brakedFront, brakedRear };
    },
  };
}
