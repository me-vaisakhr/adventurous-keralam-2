import { GRAVITY } from '../../plants.js';
import {
  STICK,
  heldInGear,
  rollingTraction,
  sharedSpeed,
} from '../../rolling-grip.js';
import {
  rollingResistance,
  tyreGrip,
  type TyreGround,
  type TyreSize,
} from '../../tyre.js';
import { walkBackForce } from '../../walk-back.js';
import { clutchGrip, clutchTorque, type ClutchSolve } from '../clutch.js';
import type { TyreState } from '../tyres.js';
import { RPM, clamp } from '../units.js';
import { WADING, brakeBite, type Wading } from '../wading.js';
import type {
  BodyDynamics,
  FrameStart,
  KitInput,
  KitVehicle,
  StageAfter,
  VehicleTypes,
} from './definition.js';
import {
  EASY_ASSIST,
  easyAssist,
  easyGripBars,
  holdBars,
  type RidingAssist,
} from './assist.js';
import { leakingTyres, type WaterSampler } from './stages.js';

/**
 * The two-wheeler body (vehicle kit design §1): a single-track machine on a driven rear wheel. The engine's torque (the
 * vehicle's own engine half, `TwoWheelerEngine`) reaches the rear wheel through the shared clutch solve (clutch.ts),
 * held at a crawl by the tyre's static grip (rolling-grip.ts); a front drum by the lever and a rear one by the pedal;
 * rolling, air and slope; the rider's feet walking it back. It steers as a bicycle model would, the rider holding it at
 * the lean its turn needs, wobbling slow and a foot down at a stop; asked more than the front tyre grips it washes out
 * and goes down on the inside; left rolling without a rider it capsizes; down, it topples about its tyres' line and
 * rests on what sticks out of its side. Two springs over the road's bumps. On its stand or tipped by hand its rear wheel
 * spins in the air. In standing water (`wade` stage) the water drags it, the tyres grip as on a wet road, wet brakes
 * bite less and water at the intake drowns the engine.
 *
 * Typed options a vehicle's figures may add: a side stand besides the centre stand (it leans on it, creeps downhill on
 * it and folds, digs in ridden off with it down), and a chain to the rear wheel (its slack grows with the miles; slack,
 * it jumps its sprocket under a hard pull and nothing reaches the wheel). A load off to one side (a side-saddle pillion)
 * is held against in the lean (the setup's `leanOffset`).
 *
 * The Chetak's own motion moved here unchanged (scooter.ts, phase 2 of the migrations plan); the Bullet joined it in
 * phase 3, bringing the side stand, the chain and the lean's offset (motorcycle.ts). The rider's gear and clutch are
 * kit/rider.ts's (shared with the autorickshaw). Its scratch (the clutch solve, the engine's substep) is made once per body and filled afresh each substep, so the
 * substeps allocate nothing; vehicles step one at a time.
 */

export type TwoWheelerWheel = 'front' | 'rear';
export const TWO_WHEELS: readonly TwoWheelerWheel[] = ['front', 'rear'];

/** A two-wheeler's figures (each vehicle's, rounded and unverified). */
export interface TwoWheelerSpec {
  /** Wheelbase and wheel radius (m). */
  wheelbase: number;
  wheelRadius: number;
  /** The rear wheel and gear train (kg·m²); the clutch's most torque (N·m); the drive's efficiency to the wheel. */
  wheelInertia: number;
  clutch: number;
  driveline: number;
  /** Its tyres' size; the rear tyre's slip (share of the speed) at which it pushes hardest. */
  tyre: TyreSize;
  tyreSlip: number;
  /** A tyre this soft (kPa) is flat: it grips at `flat.grip` and drags `flat.drag` of the weight more. */
  flat: { below: number; grip: number; drag: number };
  /** Brakes: most retarding force as a share of the weight, the front lever's and the rear pedal's. */
  brakes: { front: number; rear: number };
  /** Air drag: coefficient × frontal area (m²) with the rider sitting up. */
  drag: number;
  /** The bars' lock (rad at the front wheel). */
  lock: number;
  /**
   * The rider's balance: below `from` (m/s) they wobble by `wobble` (rad) at `wobblePerMetre`; below `footDown` (m/s) a
   * foot is down and it leans `footLean` (rad); they hold at most `most` (rad) of lean, chasing it at `follow` a second.
   */
  balance: {
    from: number;
    footDown: number;
    footLean: number;
    wobble: number;
    wobblePerMetre: number;
    most: number;
    follow: number;
  };
  /**
   * What it lies on once down, each side (m: across from the middle, up from the ground, upright), the tyres' section
   * radius (m: leaned over they roll onto their shoulders), and the lean (rad) it comes to rest at down on its side.
   */
  sides: Readonly<Record<string, readonly [number, number]>>;
  tyreSection: number;
  lyingLean: number;
  /** The springs (N/m), their travel (m), damping ratio good and worn. */
  suspension: {
    front: number;
    rear: number;
    travel: { front: number; rear: number };
    damping: { good: number; worn: number };
  };
  /** The road's bumps' height on each ground (m). */
  rough: Readonly<Record<TyreGround, number>>;
  /** A side stand on its left, besides the centre stand; none without. */
  sideStand?: SideStandSpec;
  /** A chain to the rear wheel; none with a direct drive. */
  chain?: ChainSpec;
}

/**
 * A side stand (on the left): the lean it rests at on it (rad, to its left); ridden with it down, the lean past which it
 * digs in and levers it over to its right; how far (m) its wheel may roll forward on it, unridden, before the stand
 * swings back and folds and down it goes on its left (parked facing downhill out of gear).
 */
export interface SideStandSpec {
  lean: number;
  digs: number;
  folds: number;
}

/**
 * A chain to the rear wheel: its slack (0 adjusted – 1 hanging) grows by `perKm` a kilometre ridden; slacker than
 * `jumps`, it jumps its sprocket when the clutch passes more than `pull` (N·m), and drives nothing until put back.
 */
export interface ChainSpec {
  perKm: number;
  jumps: number;
  pull: number;
}

export interface TwoWheelerCorner {
  /** Pressed in past its free length (m), and how fast (m/s). */
  compression: number;
  rate: number;
  wornDamper: boolean;
}

/** What every two-wheeler on this body is. */
export interface TwoWheelerState extends KitVehicle {
  x: number;
  z: number;
  /** Heading (rad, 0 along +x, + toward -z); speed along it (m/s); its acceleration; its turn rate. */
  heading: number;
  speed: number;
  accel: number;
  yawRate: number;
  /** Lean (rad, + to its left) and its rate; fallen over, and to which side (-1 its left, +1 its right). */
  lean: number;
  leanRate: number;
  fallen: boolean;
  fallenTo: number;
  /** On its stand (rear wheel off the ground); tipped on its side by hand. */
  standDown: boolean;
  tipped: boolean;
  /** The engine's spin (rad/s): the clutch couples it to the rear wheel. */
  engineSpin: number;
  /** The rear wheel's spin (rad/s); how far each wheel has turned (rad). */
  wheelSpin: number;
  turned: Record<TwoWheelerWheel, number>;
  tyres: Record<TwoWheelerWheel, TyreState>;
  corners: Record<TwoWheelerWheel, TwoWheelerCorner>;
  pitch: number;
  odometer: number;
  /** In standing water (the `wade` stage keeps it while the brakes are wet). */
  wading?: Wading;
  /** With a side stand (`TwoWheelerSpec.sideStand`): whether it is down, and how far (m) it has rolled forward on it. */
  sideStand?: boolean;
  standRoll?: number;
  /** With a chain (`TwoWheelerSpec.chain`): its slack (0 adjusted – 1 hanging), and whether it is off its sprocket. */
  chain?: number;
  chainOff?: boolean;
}

/** The rider's hands and feet this frame (seat 0's `driver` rides it). */
export interface TwoWheelerInput extends KitInput {
  /** 0–1 each: the throttle grip; the front brake's lever; the rear brake's pedal. */
  throttle: number;
  front: number;
  rear: number;
  /** Handlebar (rad at the front wheel, + to the left). */
  steer: number;
  /** Walked back by the rider's feet 0–1 (walk-back.ts). */
  walkBack: number;
  /** The Riding assist (kit/assist.ts); absent rides it as `real`. */
  assist?: RidingAssist;
}

export interface TwoWheelerWorld {
  groundAt: (x: number, z: number) => TyreGround;
  wetness: number;
  /** The road's grade along it (rise over run, + uphill). */
  grade: number;
  /** The air (°C). */
  air: number;
  /** Standing water's depth (m) here, if the world has any. */
  waterAt?: (x: number, z: number) => number;
}

/**
 * Worked out once a frame: the weight's share on the rear wheel and its centre's height (m); the bars' pull (rad); the
 * lean (rad, + to its left) the rider holds it off the turn's to balance a load off to one side (0 for none).
 */
export interface TwoWheelerSetup {
  rearShare: number;
  height: number;
  pull: number;
  leanOffset: number;
}

/** What the body reports after its substeps: the brakes' energy this frame (J), front and rear. */
export interface TwoWheelerReport {
  brakedFront: number;
  brakedRear: number;
}

export interface TwoWheelerTypes extends VehicleTypes {
  vehicle: TwoWheelerState;
  input: TwoWheelerInput;
  world: TwoWheelerWorld;
  setup: TwoWheelerSetup;
  body: TwoWheelerReport;
}

/** The engine's side of one substep, filled by `TwoWheelerEngine.torque`. */
export interface EngineSubstep {
  /** Whether it runs this substep; the torque it makes (N·m). */
  running: boolean;
  made: number;
  /** What slows it turning (N·m, 0 while still), and what a stopped engine resists being turned with (compression). */
  friction: number;
  resistance: number;
  /** Its flywheel (kg·m²); the ratio engine to rear wheel now (0 in neutral); the clutch lever (0 out – 1 in). */
  inertia: number;
  ratio: number;
  clutch: number;
  /** The torque (N·m, engine side) the clutch passed this substep: the body sets it before `turned`. */
  coupled: number;
}

/**
 * A two-wheeler's own engine, worked by the body each substep: `torque` before the clutch (the ignition, fuel, the
 * torque made, the gear and the clutch lever), `turned` after the engine has spun on (a stall, a seizure), `after` once
 * the body has moved (fuel burnt, heat, wear), `drowned` when water reaches its intake.
 */
export interface TwoWheelerEngine<T extends TwoWheelerTypes> {
  torque(frame: FrameStart<T>, dt: number, out: EngineSubstep): void;
  turned(frame: FrameStart<T>, out: EngineSubstep, dt: number): void;
  after(
    frame: FrameStart<T>,
    out: EngineSubstep,
    rpm: number,
    dt: number,
  ): void;
  drowned(frame: FrameStart<T>): void;
}

/** Faster than this (m/s) it will not go onto its stand or be tipped over; slower, on its side stand it rests on it. */
const STILL = 0.3;
/** On its side stand it settles onto it at this rate (a second). */
const SIDE_STAND_SETTLE = 6;
/** Ridden off with its side stand down, it is levered over at this lean rate (rad/s). */
const DUG_IN = 2;
/** Tipped by hand onto its side, it lies at this lean (rad). */
const TIPPED_LEAN = 0.7;
/** The rear wheel's share of the weight stays within these (shares of the weight) as the load shifts. */
const REAR_LOAD = { least: 0.2, most: 1 } as const;
/** The air's density (kg/m³). */
const AIR = 1.2;
/** Turning the engine over slower than this (rpm), stopped and in gear on a gripping tyre, it holds the slope. */
const PARK_RPM = 30;
/** Below this speed (m/s) a machine held in gear stops dead. */
const PARKED = 0.05;
/** The front washes out past this share of its grip sideways. */
const WASH_OUT = 0.95;
/** Riderless, it capsizes from this lean (rad) at least, against this damping (1/s). */
const CAPSIZE = { seed: 0.01, damping: 1.5 } as const;
/** A knock that sent it the other way is pushed over first at this (rad/s²); it bounces off its side by this share above `bounceFrom` rad/s. */
const TOPPLE = { push: 12, bounceFrom: 0.5, bounce: 0.25 } as const;
/** Past this lean (rad) it falls over. */
const FALLS = 1.05;
/** Down, its side scrapes along at this share of g. */
const SCRAPE = 0.5;
/** The road's bumps: per metre along it, the rear's phase behind the front (rad); a spring bottoming this fast (m/s) is told. */
const BUMPS = {
  perMetre: 4.6,
  rearPhase: 2.3,
  bottoms: 0.4,
  topOut: -0.02,
} as const;

/** The lean (rad) a turn needs at a speed: tan(lean) = v² tan(steer) / (wheelbase g). */
export function twoWheelerLeanFor(
  spec: Pick<TwoWheelerSpec, 'wheelbase'>,
  speed: number,
  steer: number,
): number {
  return Math.atan(
    (speed * speed * Math.tan(steer)) / (spec.wheelbase * GRAVITY),
  );
}

/** How far (m) it must stand up off its tyres' line at a lean so nothing on its low side is below the ground. */
export function twoWheelerGroundLift(
  spec: Pick<TwoWheelerSpec, 'sides' | 'tyreSection'>,
  lean: number,
): number {
  const a = Math.abs(lean);
  const r = spec.tyreSection;
  const lowest = Math.min(
    r * Math.cos(a) - r,
    ...Object.values(spec.sides).map(
      ([across, up]) => up * Math.cos(a) - across * Math.sin(a),
    ),
  );
  return Math.max(0, -lowest);
}

/** Down onto its stand (stopped only) or off it (rocked forward). */
export function setTwoWheelerStand<V extends TwoWheelerState>(
  vehicle: V,
  down: boolean,
): V {
  if (down === vehicle.standDown) return vehicle;
  if (down && Math.abs(vehicle.speed) > STILL) return vehicle;
  return {
    ...vehicle,
    standDown: down,
    lean: 0,
    leanRate: 0,
    speed: down ? 0 : vehicle.speed,
    wheelSpin: down ? vehicle.wheelSpin : 0,
  };
}

/** Its stands as one word: on the centre stand, leaning on the side stand, or up off both. */
export type TwoWheelerStand = 'centre' | 'side' | 'up';

export const twoWheelerStandOf = (
  vehicle: Pick<TwoWheelerState, 'standDown' | 'sideStand'>,
): TwoWheelerStand =>
  vehicle.standDown ? 'centre' : vehicle.sideStand === true ? 'side' : 'up';

/**
 * Onto its centre stand (stopped only: heaved up, its wheel kept spinning in the air), its side stand (it leans over
 * onto it) or up off both (rolled forward). For a machine with a side stand (`side`, its spec's).
 */
export function setTwoWheelerStands<V extends TwoWheelerState>(
  vehicle: V,
  side: SideStandSpec,
  stand: TwoWheelerStand,
): V {
  if (stand === twoWheelerStandOf(vehicle)) return vehicle;
  if (stand === 'centre' && Math.abs(vehicle.speed) > STILL) return vehicle;
  return {
    ...vehicle,
    standDown: stand === 'centre',
    sideStand: stand === 'side',
    standRoll: 0,
    lean: stand === 'side' ? side.lean : 0,
    leanRate: 0,
    speed: stand === 'centre' ? 0 : vehicle.speed,
    wheelSpin: stand === 'centre' ? vehicle.wheelSpin : 0,
  };
}

/** Tipped onto its left side by hand (a flooded two-stroke's old trick), or set upright again. */
export function tipTwoWheeler<V extends TwoWheelerState>(
  vehicle: V,
  tipped: boolean,
): V {
  if (vehicle.fallen || Math.abs(vehicle.speed) > STILL) return vehicle;
  return { ...vehicle, tipped, lean: tipped ? TIPPED_LEAN : 0, leanRate: 0 };
}

/** Picked up after falling over: upright on its wheels. */
export const pickUpTwoWheeler = <V extends TwoWheelerState>(vehicle: V): V => ({
  ...vehicle,
  fallen: false,
  fallenTo: 0,
  lean: 0,
  leanRate: 0,
  speed: 0,
  wheelSpin: 0,
});

/** The water under its two wheels, the front leading going forward (for the `wade` stage). */
export function twoWheelerWater<
  V extends Pick<TwoWheelerState, 'x' | 'z' | 'heading'>,
  W extends Pick<TwoWheelerWorld, 'waterAt'>,
>(
  spec: Pick<TwoWheelerSpec, 'wheelbase'>,
): WaterSampler<TwoWheelerWheel, V, W> {
  const half = spec.wheelbase / 2;
  return {
    order: TWO_WHEELS,
    under(vehicle, world, out) {
      const c = Math.cos(vehicle.heading);
      const s = Math.sin(vehicle.heading);
      const at = world.waterAt;
      out.front = at ? at(vehicle.x + c * half, vehicle.z - s * half) : 0;
      out.rear = at ? at(vehicle.x - c * half, vehicle.z + s * half) : 0;
    },
  };
}

/**
 * `tyres`: each tyre leaks by its hole over the frame (tyre.ts); ridden flat (below `ruinBelow` kPa, faster than
 * `ruinFrom` m/s) it is ruined (stages.ts `leakingTyres` over its two wheels).
 */
export function twoWheelerTyres<T extends TwoWheelerTypes>(
  size: TyreSize,
  ruinBelow: number,
  ruinFrom: number,
): StageAfter<T> {
  return leakingTyres<TwoWheelerWheel, T>(
    TWO_WHEELS,
    size,
    ruinBelow,
    ruinFrom,
  );
}

/** The two-wheeler body for a vehicle's figures and its engine. */
export function twoWheelerBody<T extends TwoWheelerTypes>(
  spec: TwoWheelerSpec,
  engine: TwoWheelerEngine<T>,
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
  const { balance, suspension, chain } = spec;
  const side = spec.sideStand;

  return {
    kind: 'two-wheeler',
    run(frame: FrameStart<T>): TwoWheelerReport {
      const { car, next, input, world, steps, dt, mass, weight, setup } = frame;
      const { rearShare, height } = setup;
      const rider = input.driver;
      // The Riding assist (kit/assist.ts): Easy holds the bars to the front tyre's grip, puts a foot down sooner and
      // flicks a side stand up as it is ridden off.
      const easy = easyAssist(input);
      const footDown = easy
        ? Math.max(balance.footDown, EASY_ASSIST.footDown)
        : balance.footDown;
      const wobble = easy
        ? balance.wobble * EASY_ASSIST.wobble
        : balance.wobble;
      const ground = world.groundAt(car.x, car.z);
      const slope = Math.atan(world.grade);
      const size = spec.tyre;
      // Down, it lies still; on its stand or tipped by hand, its wheel is off the ground.
      const grounded = !next.fallen && !next.standDown && !next.tipped;
      // In standing water: grip as on a soaked road, the water's drag and rolling, wet brakes biting less.
      const wading = frame.wading;
      const inWater = wading !== undefined && wading.depth > WADING.wetFrom;
      const wetness = inWater ? 1 : world.wetness;
      const bite = brakeBite(wading?.brakesWet ?? 0);
      const waterRolling = inWater ? wading.rolling : 0;
      const waterDrag = inWater ? wading.dragPerSpeed2 : 0;
      let brakedFront = 0;
      let brakedRear = 0;

      for (let step = 0; step < steps; step += 1) {
        const rpm = next.engineSpin * RPM;
        // Water at the intake: the engine cannot breathe, and stops before it can make anything.
        if (wading?.drowning === true) engine.drowned(frame);
        engine.torque(frame, dt, out);
        const { running, made, friction, resistance } = out;
        // Off its sprocket, the chain drives nothing.
        const ratio =
          chain !== undefined && next.chainOff === true ? 0 : out.ratio;

        // The rear tyre pushes as it turns faster than the ground goes by, up to its grip.
        const transfer = (mass * next.accel * height) / spec.wheelbase;
        const rear = clamp(
          weight * rearShare + transfer,
          weight * REAR_LOAD.least,
          weight * REAR_LOAD.most,
        );
        const front = weight - rear;
        const gripOf = (tyre: TyreState) =>
          tyreGrip(ground, wetness, tyre.tread) *
          (tyre.kPa < spec.flat.below ? spec.flat.grip : 1) *
          (tyre.ruined ? 0.7 : 1);
        const rearGrip = gripOf(next.tyres.rear);
        const frontGrip = gripOf(next.tyres.front);
        const slipSpeed = next.wheelSpin * radius - next.speed;
        let traction =
          (grounded ? 1 : 0) *
          rear *
          rearGrip *
          Math.tanh(
            slipSpeed / Math.max(1, Math.abs(next.speed)) / spec.tyreSlip,
          );

        // The clutch, solved for the torque that would lock it this step, held to its grip (clutch.ts).
        const grip = ratio !== 0 ? clutchGrip(spec.clutch, out.clutch) : 0;
        solve.grip = grip;
        solve.engineSpin = next.engineSpin;
        solve.shaftSpin = next.wheelSpin;
        solve.ratio = ratio;
        solve.engineNet = made - friction;
        solve.engineInertia = out.inertia;
        solve.seconds = dt;
        solve.roadTorque = traction * radius;
        let coupled = clutchTorque(solve);
        // At a crawl with the tyre not sliding, static grip: the force that keeps the wheel rolling with the ground,
        // up to the tyre's grip (rolling-grip.ts); the clutch solved again with it.
        const feetForce =
          grounded && rider ? walkBackForce(input.walkBack, next.speed) : 0;
        let airDrag = 0.5 * AIR * spec.drag * next.speed * Math.abs(next.speed);
        if (inWater) airDrag += waterDrag * next.speed * Math.abs(next.speed);
        let held = false;
        if (
          grounded &&
          Math.abs(next.speed) < STICK.speed &&
          Math.abs(slipSpeed) < STICK.slip
        )
          for (let pass = 0; pass < 2; pass += 1) {
            const hold = rollingTraction({
              mass,
              wheelInertia: spec.wheelInertia,
              radius,
              pushing: feetForce - weight * Math.sin(slope) - airDrag,
              wheelTorque: coupled * ratio * spec.driveline,
              grip: rear * rearGrip,
            });
            if (hold === undefined) break;
            traction = hold;
            held = true;
            solve.roadTorque = traction * radius;
            coupled = clutchTorque(solve);
          }
        // Parked in gear, engine stopped, the tyre gripping: the slope cannot turn the engine over against its
        // compression; it all stays put.
        const parkedInGear =
          held &&
          !running &&
          next.engineSpin * RPM < PARK_RPM &&
          heldInGear({
            pushing: feetForce - weight * Math.sin(slope),
            radius,
            ratio,
            driveline: spec.driveline,
            clutchGrip: grip,
            resistance,
          });
        next.engineSpin = Math.max(
          0,
          next.engineSpin + ((made - friction - coupled) / out.inertia) * dt,
        );
        out.coupled = coupled;
        engine.turned(frame, out, dt);
        // A slack chain jumps its sprocket under a hard pull.
        if (
          chain !== undefined &&
          next.chainOff !== true &&
          (next.chain ?? 0) > chain.jumps &&
          Math.abs(coupled) > chain.pull
        ) {
          next.chainOff = true;
          next.events.push('chain-off');
        }

        // The rear wheel: driven, pushed back by the ground, braked by the pedal (spinning free on the stand).
        const rearForce = weight * spec.brakes.rear * clamp(input.rear, 0, 1);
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

        if (grounded) {
          // The body: the rear tyre's push and the slope drive it; rolling, air and the front drum resist.
          const pressure = (next.tyres.front.kPa + next.tyres.rear.kPa) / 2;
          const flatDrag =
            TWO_WHEELS.filter((w) => next.tyres[w].kPa < spec.flat.below)
              .length * spec.flat.drag;
          let rolling =
            (rollingResistance(ground, pressure, size) + flatDrag) *
            weight *
            Math.cos(slope);
          if (inWater) rolling += waterRolling;
          const frontForce =
            weight * spec.brakes.front * clamp(input.front, 0, 1);
          const frontBrake = Math.min(
            inWater ? frontForce * bite : frontForce,
            front * frontGrip,
          );
          const drive =
            traction - weight * Math.sin(slope) - airDrag + feetForce;
          const before = next.speed;
          brakedFront += frontBrake * Math.abs(before) * dt;
          next.speed += (drive / mass) * dt;
          const resisting = ((rolling + frontBrake) / mass) * dt;
          next.speed =
            Math.abs(next.speed) <= resisting
              ? Math.abs(drive) < rolling + frontBrake
                ? 0
                : next.speed
              : next.speed - Math.sign(next.speed) * resisting;
          next.accel = (next.speed - before) / dt;
          if (held) {
            // Rolling without slipping: the machine and its wheel at one speed.
            const shared = sharedSpeed(
              mass,
              spec.wheelInertia,
              radius,
              next.speed,
              next.wheelSpin,
            );
            next.speed = shared.speed;
            next.wheelSpin = shared.wheelSpin;
          }
          if (parkedInGear && Math.abs(next.speed) < PARKED) {
            next.speed = 0;
            next.wheelSpin = 0;
            next.engineSpin = 0;
            next.accel = 0;
          }
        } else if (next.fallen) {
          // Sliding along on its side: what sticks out scrapes it to a stop.
          const scrape = SCRAPE * GRAVITY * dt;
          next.speed =
            Math.abs(next.speed) <= scrape
              ? 0
              : next.speed - Math.sign(next.speed) * scrape;
          next.accel = 0;
        } else {
          next.speed = 0;
          next.accel = 0;
        }

        // Steering: a single-track vehicle turns as its bars and lean let it; bent parts pull it aside (setup).
        let steer = clamp(input.steer + setup.pull, -spec.lock, spec.lock);
        if (easy && grounded && rider)
          steer = holdBars(
            steer,
            easyGripBars(spec.wheelbase, next.speed, frontGrip, spec.lock),
          );
        const yaw =
          grounded && rider
            ? (next.speed * Math.tan(steer)) / spec.wheelbase
            : 0;
        next.yawRate = yaw;
        next.heading += yaw * dt;
        next.x += Math.cos(next.heading) * next.speed * dt;
        next.z -= Math.sin(next.heading) * next.speed * dt;
        const metres = Math.abs(next.speed) * dt;
        next.odometer += metres;
        if (chain !== undefined)
          next.chain = Math.min(
            1,
            (next.chain ?? 0) + (metres / 1000) * chain.perKm,
          );
        if (grounded) next.turned.front += (next.speed / radius) * dt;
        next.turned.rear += next.wheelSpin * dt;

        // Balance. Ridden, the rider holds it at the turn's lean (against a load off to one side), wobbles as it
        // slows, puts a foot down at a stop; parked on its side stand it leans on it (stopped, or creeping forward on
        // it once it has started to). Easy: ridden off on it, the rider flicks it up.
        if (
          easy &&
          side !== undefined &&
          next.sideStand === true &&
          grounded &&
          rider &&
          (input.throttle > 0 || Math.abs(next.speed) > STILL)
        ) {
          next.sideStand = false;
          next.standRoll = 0;
          next.events.push('side-stand-up');
        }
        const onSideStand =
          side !== undefined &&
          next.sideStand === true &&
          (Math.abs(next.speed) < STILL || (next.standRoll ?? 0) > 0);
        if (grounded && onSideStand && !(rider && input.throttle > 0)) {
          next.lean +=
            (side.lean - next.lean) * Math.min(1, dt * SIDE_STAND_SETTLE);
          next.leanRate = 0;
          // Parked facing downhill out of gear it creeps forward (as far as its wheel rolls: held in gear, the wheel
          // stays put); the stand swings back, folds, and down it goes on its left.
          const rolled =
            (next.standRoll ?? 0) + Math.max(0, next.wheelSpin * radius) * dt;
          next.standRoll = rolled;
          if (rolled > side.folds && !next.fallen) {
            next.sideStand = false;
            next.standRoll = 0;
            next.fallen = true;
            next.fallenTo = -1;
            next.events.push('side-stand-folded');
          }
        } else if (grounded && rider) {
          let want =
            twoWheelerLeanFor(spec, next.speed, steer) - setup.leanOffset;
          if (next.speed < balance.from) {
            const slow = 1 - next.speed / balance.from;
            want =
              next.speed < footDown
                ? balance.footLean
                : want +
                  wobble *
                    slow *
                    Math.sin(next.odometer * balance.wobblePerMetre);
          }
          next.leanRate =
            (clamp(want, -balance.most, balance.most) - next.lean) *
            balance.follow;
          next.lean += next.leanRate * dt;
          // Asking more of the tyres than they grip: the front washes out and it slides down (a low-side).
          const sideways = Math.abs(yaw * next.speed);
          if (sideways > frontGrip * GRAVITY * WASH_OUT && !next.fallen) {
            // A low-side: the front slides out and it goes down on the inside of the turn (steer + is left).
            next.fallen = true;
            next.fallenTo = -Math.sign(steer) || 1;
            next.events.push('washed-out');
          }
          // Ridden off with the side stand down: leaned left, it digs in and levers it over to the right.
          if (
            side !== undefined &&
            next.sideStand === true &&
            next.lean > side.digs &&
            !next.fallen
          ) {
            next.fallen = true;
            next.fallenTo = 1;
            next.leanRate = -DUG_IN;
            next.events.push('side-stand-dug-in');
          }
        } else if (grounded) {
          // Rolling with nobody on it: it capsizes.
          const acceleration =
            (GRAVITY / height) * Math.sin(next.lean || CAPSIZE.seed) -
            CAPSIZE.damping * next.leanRate;
          next.leanRate += acceleration * dt;
          next.lean += next.leanRate * dt;
        } else if (next.fallen) {
          // Going down: it topples about its tyres' line under its own weight (pushed over, first, if a knock
          // sent it the other way), lands on what sticks out of its side and bounces a little to rest there.
          const side = -(next.fallenTo || 1);
          const toppling =
            (GRAVITY / height) * Math.sin(next.lean) +
            (next.lean * side <= 0 ? side * TOPPLE.push : 0);
          next.leanRate += toppling * dt;
          next.lean += next.leanRate * dt;
          if (next.lean * side >= spec.lyingLean && next.leanRate * side > 0) {
            next.lean = side * spec.lyingLean;
            next.leanRate =
              Math.abs(next.leanRate) > TOPPLE.bounceFrom
                ? -next.leanRate * TOPPLE.bounce
                : 0;
          }
        } else if (next.standDown) {
          next.lean = 0;
          next.leanRate = 0;
        }
        if (!next.fallen && Math.abs(next.lean) > FALLS) {
          next.fallen = true;
          next.fallenTo = Math.sign(next.lean) > 0 ? -1 : 1;
          next.events.push('fell');
        }

        // The springs over the road's bumps.
        if (!next.fallen) {
          for (const wheel of TWO_WHEELS) {
            const corner = next.corners[wheel];
            const k = wheel === 'front' ? suspension.front : suspension.rear;
            const load = wheel === 'front' ? front : rear;
            const share = load / GRAVITY;
            const zeta = corner.wornDamper
              ? suspension.damping.worn
              : suspension.damping.good;
            const c = 2 * zeta * Math.sqrt(k * share);
            const phase = wheel === 'front' ? 0 : BUMPS.rearPhase;
            const a = grounded ? spec.rough[ground] : 0;
            const road = a * Math.sin(next.odometer * BUMPS.perMetre + phase);
            const roadNext =
              a * Math.sin((next.odometer + metres) * BUMPS.perMetre + phase);
            const force =
              load -
              k * (corner.compression - road) -
              c * (corner.rate - (roadNext - road) / dt);
            corner.rate += (force / share) * dt;
            corner.compression += corner.rate * dt;
            const travel =
              wheel === 'front'
                ? suspension.travel.front
                : suspension.travel.rear;
            if (corner.compression > travel) {
              if (corner.rate > BUMPS.bottoms)
                next.events.push(`bottomed-${wheel}`);
              corner.compression = travel;
              corner.rate = Math.min(0, corner.rate);
            }
            if (corner.compression < BUMPS.topOut) {
              corner.compression = BUMPS.topOut;
              corner.rate = Math.max(0, corner.rate);
            }
          }
          next.pitch =
            (next.corners.rear.compression - next.corners.front.compression) /
            spec.wheelbase;
        }

        engine.after(frame, out, rpm, dt);
      }
      return { brakedFront, brakedRear };
    },
  };
}
