import { GRAVITY } from '../../plants.js';
import {
  rollingResistance,
  tyreGrip,
  type Leak,
  type TyreGround,
  type TyreSize,
} from '../../tyre.js';
import { walkBackForce } from '../../walk-back.js';
import { WADING, type Wading } from '../wading.js';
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
  easyGripBars,
  holdBars,
  type RidingAssist,
} from './assist.js';
import type { WaterSampler } from './stages.js';
import {
  TWO_WHEELS,
  twoWheelerWater,
  type TwoWheelerWheel,
} from './two-wheeler.js';

/**
 * The bicycle body (vehicle kit design §1; migrations plan phase 6): a pedalled single-track machine, the roadster's
 * own step moved here unchanged. No engine and no clutch: the rider's pedalling is its "engine half"
 * (`BicyclePedals`, each bicycle's own: the push their feet put through the chain, what it drives off its wheels, its
 * drivetrain's wear). The body does the rest: on its stand or fallen it goes nowhere (pedalled on the stand the rear
 * wheel spins in the air and runs down on its bearings); otherwise the push, the rider's feet walking it back, the
 * slope, the air, rolling (a flat tyre on its rim rolls four times as hard), or a walker holding it at their pace; the
 * rod brakes on the rims (each as hard as its tyre grips, the rear locking into a skid, the front sliding out from
 * under a rider); it steers about its rear wheel, the cranks turning with the wheel while driven and the freewheel's
 * pawls ticking while it overruns; ridden, the rider holds it at the lean its turn needs, wobbling slow and a foot down
 * at a stop; let go it runs upright only in a narrow band of speed and slower capsizes; leant too far it falls.
 *
 * Why its own body, not the two-wheeler's (kit/two-wheeler.ts): that one's arithmetic is a substepped engine and clutch
 * solve with two springs, a lean that topples about the tyres' line and drums; the roadster's is one step a call (its
 * callers substep it), a first-order lean, rim brakes against each tyre's share of the weight and a speed integrated
 * straight from the forces. One loop for both would change one trace or both, so it moved unchanged, as the jeep's
 * four-wheel-drive body did. What they share is shared: the wheels' names and the water sampler (`twoWheelerWater`),
 * the walking back (walk-back.ts), the tyres' rolling and grip (tyre.ts), wading (wading.ts, the `wade` stage) and the
 * wet brakes (`wetBrakesStage`).
 *
 * In standing water (only in a world with water) the tyres and rims are soaked, the water drags it and rolls against
 * it; out of it, rims still wet from a ford brake as rain-wet ones until they dry.
 */

export type BicycleWheel = TwoWheelerWheel;
export const BICYCLE_WHEELS: readonly BicycleWheel[] = TWO_WHEELS;

/** Who works it: ridden, a child half pedalling through the frame, pushed beside it at a walk, let go riderless, parked. */
export type BicycleRiding =
  | 'ridden'
  | 'half-pedal'
  | 'pushed'
  | 'let-go'
  | 'parked';

/** A bicycle's figures (each bicycle's, rounded and unverified). */
export interface BicycleSpec {
  /** Wheelbase and wheel radius (m). */
  wheelbase: number;
  wheelRadius: number;
  /** Teeth on the chainwheel and the rear sprocket. */
  chainwheel: number;
  sprocket: number;
  /** Its tyres' size, and the pressure (kPa) under which a tyre is flat, on its rim. */
  tyre: TyreSize;
  flat: number;
  /** Both wheels' rotating inertia (kg m²). */
  wheelInertia: number;
  /** Air drag: half the air's density × the rider's frontal area and drag coefficient (kg/m). */
  drag: number;
  /** Rim brakes, each lever hard: the deceleration each gives dry (share of g), and the share left wet. */
  brakes: { front: number; rear: number; wet: number };
  /** The centre of mass ridden and alone (m). */
  centre: { ridden: number; alone: number };
  /** Ridden, the rider balances it above this speed (m/s); let go, it runs upright between these. */
  balanceFrom: number;
  selfStable: { from: number; to: number };
  /** A walker's pace pushing it (m/s). */
  walk: number;
  /** The freewheel's pawl clicks a turn of the wheel against the cranks. */
  clicks: number;
}

/** A bicycle's tyre: its pressure (kPa) and the hole letting it out; the shared tyre state's other fields may follow. */
export interface BicycleBodyTyre {
  kPa: number;
  leak: Leak;
}

/** What the body reads and changes of a bicycle. */
export interface BicycleBodyState extends KitVehicle {
  /** Along its heading (m/s); where it is (m) and which way it points (rad, 0 along +x, + to the left). */
  speed: number;
  x: number;
  z: number;
  heading: number;
  /** Lean (rad, + to the left) and its rate; fallen over. */
  lean: number;
  leanRate: number;
  fallen: boolean;
  /** How far the cranks and wheels have turned (rad); the rear wheel spinning on the stand (rad/s). */
  crank: number;
  front: number;
  rear: number;
  rearSpin: number;
  standDown: boolean;
  /** The rider stands on the pedals; the climb is too steep and they push it (its pedals half sets these). */
  standing: boolean;
  tooSteep: boolean;
  tyres: Record<BicycleWheel, BicycleBodyTyre>;
  /** The front wheel buckled (it can only be walked); the crank off its axle (the cranks turn nothing). */
  buckled: boolean;
  crankOff: boolean;
  /** A brake rod slack (that brake barely works), and the brake blocks worn 0–1. */
  rodSlack: Record<BicycleWheel, boolean>;
  blocks: Record<BicycleWheel, number>;
  odometer: number;
  /** The freewheel's clicks in this frame (a fraction at short frames), told by its `tick` event. */
  clicks: number;
  wading?: Wading;
}

/** What the body takes of the rider's hands and feet. */
export interface BicycleBodyInput extends KitInput {
  riding: BicycleRiding;
  /** Crank turns a minute (0 to freewheel). */
  cadence: number;
  /** Each lever pulled 0–1: the front brake, the rear. */
  front: number;
  rear: number;
  /** Handlebar turned (rad, + to the left). */
  steer: number;
  /** Walked back by the rider's feet astride it 0–1 (walk-back.ts; none if left out). */
  walkBack?: number;
  /** The Riding assist (kit/assist.ts); absent rides it as `real`. */
  assist?: RidingAssist;
}

export interface BicycleBodyWorld {
  ground: (x: number, z: number) => TyreGround;
  /** Rise over run ahead (+ uphill), and wetness 0–1. */
  grade: number;
  wetness: number;
  /** Standing water's depth (m) here (a ford), if the world has any. */
  waterAt?: (x: number, z: number) => number;
}

/** Once a frame: the weight on each tyre (kg), the centre's height (m), the bars pulled aside (rad), a lean held off. */
export interface BicycleSetup {
  loads: Record<BicycleWheel, number>;
  height: number;
  pull: number;
  leanOffset: number;
}

/** What the body reports: it stood (on its stand or fallen: nothing moved), and the brakes' work (J) for wet brakes. */
export interface BicycleReport {
  stood: boolean;
  brakedFront: number;
  brakedRear: number;
}

export interface BicycleTypes extends VehicleTypes {
  vehicle: BicycleBodyState;
  input: BicycleBodyInput;
  world: BicycleBodyWorld;
  setup: BicycleSetup;
  body: BicycleReport;
}

/** The rider's push this step (N at the rear wheel) and whether their feet drive it, from the pedals half. */
export interface BicyclePedalling {
  push: number;
  pedalling: boolean;
}

/** How far it went this step and what its wheels went over, for the pedals half's wear. */
export interface BicycleStepped {
  /** Metres along (signed), whole crank turns made, the rider driving it, the ground under it. */
  metres: number;
  turned: number;
  pedalling: boolean;
  ground: TyreGround;
}

/**
 * A bicycle's "engine half": its rider and drivetrain (each bicycle's own). `standCrank` is how fast the rider turns
 * the cranks on the stand (rad/s; 0 if nothing drives the wheel); `pedal` their push against `resist` (N: rolling,
 * slope and air), setting `standing` and `tooSteep` and saying a slipped or snapped chain; `drag` adds what it drives
 * off its wheels and what rubs (N) to the rolling friction; `after` wears its drivetrain and wheels for the step.
 */
export interface BicyclePedals<T extends BicycleTypes> {
  standCrank(frame: FrameStart<T>): number;
  pedal(frame: FrameStart<T>, resist: number, out: BicyclePedalling): void;
  drag(frame: FrameStart<T>, friction: number): number;
  after(frame: FrameStart<T>, step: BicycleStepped): void;
}

/** Rim brakes' deceleration (m/s²) for each lever pulled, before the tyres' grip: slack rods and worn blocks weaken them. */
export function rimBrakeDecel(
  spec: Pick<BicycleSpec, 'brakes'>,
  bike: Pick<BicycleBodyState, 'rodSlack' | 'blocks'>,
  front: number,
  rear: number,
  wetness: number,
): Record<BicycleWheel, number> {
  const wet = 1 + (spec.brakes.wet - 1) * Math.min(1, Math.max(0, wetness));
  const works = (wheel: BicycleWheel) =>
    (bike.rodSlack[wheel] ? 0.1 : 1) * (1 - 0.8 * bike.blocks[wheel]);
  const lever = (pulled: number) => Math.min(1, Math.max(0, pulled));
  return {
    front: spec.brakes.front * GRAVITY * wet * lever(front) * works('front'),
    rear: spec.brakes.rear * GRAVITY * wet * lever(rear) * works('rear'),
  };
}

/** Rim braking on `ground`: the deceleration each wheel gives (m/s²) and in all, a rear locked into a skid, a front sliding out. */
export interface RimBraking {
  decel: number;
  front: number;
  rear: number;
  skid: boolean;
  slide: boolean;
}

/**
 * Braking on `ground`: each tyre grips as hard as the weight on it (`loads`, kg), and braking throws the weight forward
 * off the rear (a bicycle is tall for its wheelbase: its centre `height`, m), so a hard rear brake locks the wheel into
 * a skid; a front pulled past its grip slides out.
 */
export function rimBraking(
  spec: Pick<BicycleSpec, 'brakes' | 'wheelbase'>,
  bike: Pick<BicycleBodyState, 'rodSlack' | 'blocks'>,
  front: number,
  rear: number,
  ground: TyreGround,
  wetness: number,
  loads: Record<BicycleWheel, number>,
  height: number,
): RimBraking {
  const brakes = rimBrakeDecel(spec, bike, front, rear, wetness);
  const grip = tyreGrip(ground, wetness, 1) * GRAVITY;
  const transfer =
    ((brakes.front + brakes.rear) / GRAVITY) * (height / spec.wheelbase);
  const rearShare = Math.max(
    0.05,
    loads.rear / Math.max(1, loads.front + loads.rear) - transfer,
  );
  const rearGrip = grip * rearShare;
  const frontGrip = grip * (1 - rearShare);
  const skid = brakes.rear > rearGrip;
  const slide = brakes.front > frontGrip;
  const frontDecel = slide ? frontGrip * 0.75 : brakes.front;
  const rearDecel = skid ? rearGrip * 0.75 : brakes.rear;
  return {
    decel: frontDecel + rearDecel,
    front: frontDecel,
    rear: rearDecel,
    skid,
    slide,
  };
}

/** The water under its two wheels, for the `wade` stage (the two-wheeler's sampler: front wheel leading). */
export function bicycleWater<
  V extends Pick<BicycleBodyState, 'x' | 'z' | 'heading'>,
  W extends Pick<BicycleBodyWorld, 'waterAt'>,
>(spec: Pick<BicycleSpec, 'wheelbase'>): WaterSampler<BicycleWheel, V, W> {
  return twoWheelerWater<V, W>(spec);
}

/** On its side it lies at this lean (rad). */
const LYING_LEAN = 1.35;
/** Leant past this (rad) it falls. */
const FALLS_PAST = 1.1;
/** On the stand, the rear wheel spinning free runs down by this much (rad/s²) and this share of its spin a second. */
const SPIN_DOWN = { still: 0.6, share: 0.08 } as const;
/** The freewheel ticks only overrunning the cranks by more than this (rad/s at the wheel). */
const TICKS_FROM = 0.5;
/** Pushed, the walker holds it this upright (rad), and on a climb steeper than this walks at `steep` of their pace. */
const PUSHED = { lean: 0.05, steep: 0.15, slower: 0.7, grip: 2 } as const;
/** Ridden: a foot down at a stop leans it this far (rad); the wobble slowing; the rider's hold on the lean. */
const RIDDEN = {
  footDown: 0.14,
  stopped: 0.3,
  wobble: 0.12,
  sway: 3.1,
  hold: 4,
} as const;
/** Below this speed (m/s) the rider has a foot down and leans it onto that foot (sooner in Easy), for the client's
 * rider to stand on it. */
export const bicycleFootDownBelow = (assist?: RidingAssist): number =>
  assist === 'easy' ? EASY_ASSIST.footDown : RIDDEN.stopped;
/** Let go: its self-steering's righting in the stable band, its damping. */
const LET_GO = { righting: 12, fast: 0.97, slow: 0.6, damping: 2.5 } as const;

/** The bicycle body: `pedals` is the bicycle's rider and drivetrain. One step of the whole frame a call. */
export function bicycleBody<T extends BicycleTypes>(
  spec: BicycleSpec,
  pedals: BicyclePedals<T>,
): BodyDynamics<T> {
  const size = spec.tyre;
  const radius = spec.wheelRadius;
  // Scratch for the pedals half's answers, made once (vehicles step one at a time).
  const stroke: BicyclePedalling = { push: 0, pedalling: false };
  const stepped: BicycleStepped = {
    metres: 0,
    turned: 0,
    pedalling: false,
    ground: 'tar',
  };

  return {
    kind: 'bicycle',
    run(frame: FrameStart<T>): BicycleReport {
      const { next, input, world, mass, setup } = frame;
      const dt = frame.total;
      const report: BicycleReport = {
        stood: false,
        brakedFront: 0,
        brakedRear: 0,
      };
      const riding = input.riding;
      const ridden = riding === 'ridden' || riding === 'half-pedal';
      // The Riding assist (kit/assist.ts): Easy holds the bars to the front tyre's grip, never pulls the front lever
      // past it, puts a foot down sooner and wobbles less.
      const easy = ridden && easyAssist(input);
      const ground = world.ground(next.x, next.z);
      const flat = (wheel: BicycleWheel) => next.tyres[wheel].kPa < spec.flat;
      const rollingOf = (wheel: BicycleWheel) =>
        flat(wheel)
          ? rollingResistance(ground, size.working, size) * 4
          : rollingResistance(ground, next.tyres[wheel].kPa, size);
      const loads = setup.loads;
      const rolling =
        (rollingOf('front') * loads.front + rollingOf('rear') * loads.rear) /
        Math.max(1, loads.front + loads.rear);
      const slope = Math.atan(world.grade);
      // In standing water: tyres and rims soaked, the water's drag and rolling; rims wet from a ford brake as wet ones.
      const wading = frame.wading;
      const inWater = wading !== undefined && wading.depth > WADING.wetFrom;
      const wetness =
        wading === undefined
          ? world.wetness
          : inWater
            ? 1
            : Math.max(world.wetness, wading.brakesWet);

      // On its stand, or fallen: it goes nowhere; pedalled on the stand, the rear wheel spins in the air.
      if (next.fallen || next.standDown) {
        next.speed = 0;
        next.lean = next.fallen ? Math.sign(next.lean || 1) * LYING_LEAN : 0;
        next.leanRate = 0;
        next.standing = false;
        next.tooSteep = false;
        const crankRate = pedals.standCrank(frame);
        const driven = crankRate * (spec.chainwheel / spec.sprocket);
        // Spun up by the cranks, it runs down on its bearings once they stop.
        next.rearSpin =
          driven > next.rearSpin
            ? driven
            : Math.max(
                0,
                next.rearSpin -
                  (SPIN_DOWN.still + SPIN_DOWN.share * next.rearSpin) * dt,
              );
        next.crank += crankRate * dt;
        next.rear += next.rearSpin * dt;
        if (next.rearSpin - driven > TICKS_FROM) {
          next.clicks =
            (((next.rearSpin - driven) * dt) / (2 * Math.PI)) * spec.clicks;
          next.events.push('tick');
        }
        report.stood = true;
        return report;
      }
      next.rearSpin = 0;

      // The rider's push at the rear wheel (the pedals half), against what holds it back.
      const ratio = spec.sprocket / spec.chainwheel;
      let resist =
        mass * GRAVITY * (rolling * Math.cos(slope) + Math.sin(slope)) +
        spec.drag * next.speed * Math.abs(next.speed);
      if (inWater)
        resist +=
          wading.rolling +
          wading.dragPerSpeed2 * next.speed * Math.abs(next.speed);
      pedals.pedal(frame, resist, stroke);
      const { push, pedalling } = stroke;
      // What drives it along or back: the rider's push, the slope, the air. Rolling resistance, what it drives off its
      // wheels and a rubbing rim only resist motion: they slow it to a stop but never move it.
      // Astride and not pedalling, the rider may walk it back with their feet (the freewheel lets the wheel turn back).
      const feet =
        ridden && !pedalling
          ? walkBackForce(input.walkBack ?? 0, next.speed)
          : 0;
      let force =
        push +
        feet -
        mass * GRAVITY * Math.sin(slope) -
        spec.drag * next.speed * Math.abs(next.speed);
      let friction = mass * GRAVITY * rolling * Math.cos(slope);
      friction = pedals.drag(frame, friction);
      if (inWater) {
        force -= wading.dragPerSpeed2 * next.speed * Math.abs(next.speed);
        friction += wading.rolling;
      }
      if (riding === 'pushed' || (ridden && next.tooSteep)) {
        // Walked beside it: the walker holds it at their pace, up or down the slope.
        const walk =
          spec.walk * (world.grade > PUSHED.steep ? PUSHED.slower : 1);
        force = (walk - next.speed) * mass * PUSHED.grip;
        friction = 0;
      }

      // The brakes, each only as hard as its tyre grips; the rear locks into a skid past it.
      const brake = rimBraking(
        spec,
        next,
        input.front,
        input.rear,
        ground,
        wetness,
        loads,
        setup.height,
      );
      const decel = brake.decel;
      if (brake.skid && next.speed > 0.5) next.events.push('skid');
      if (brake.slide && next.speed > 1.5 && ridden && !easy) {
        // The front tyre slides out: down it goes.
        next.fallen = true;
        next.events.push('fall');
      }

      const effective = mass + spec.wheelInertia / radius ** 2;
      let speed = next.speed + (force / effective) * dt;
      const slowing = (decel + friction / effective) * dt;
      speed =
        speed > 0 ? Math.max(0, speed - slowing) : Math.min(0, speed + slowing);
      if (riding === 'parked' && next.speed < 0.3) speed = 0;
      // Ridden and not driving, at a crawl the rider's foot goes down and holds it, even on a slope.
      if (
        ridden &&
        push === 0 &&
        feet === 0 &&
        Math.abs(next.speed) < 0.3 &&
        Math.abs(speed) < 0.3
      )
        speed = 0;
      if (next.buckled) speed = Math.min(speed, 0.4);
      // The brakes' work this step (J), for wet brakes drying with use.
      const travelled = Math.abs(next.speed) * dt * mass;
      report.brakedFront = brake.front * travelled;
      report.brakedRear = brake.rear * travelled;
      next.speed = speed;

      // Where it goes: it turns about the rear wheel by the bars; a bent fork pulls it to one side.
      const asked = input.steer + setup.pull;
      const steer = easy
        ? holdBars(
            asked,
            easyGripBars(
              spec.wheelbase,
              next.speed,
              tyreGrip(ground, wetness, 1),
              Math.abs(asked),
            ),
          )
        : asked;
      next.heading += ((next.speed * Math.tan(steer)) / spec.wheelbase) * dt;
      const metres = next.speed * dt;
      next.x += Math.cos(next.heading) * metres;
      next.z -= Math.sin(next.heading) * metres;
      next.odometer += Math.abs(metres);
      const turn = metres / radius;
      next.front += turn;
      next.rear += turn;

      // The cranks turn with the wheel while the rider drives it, at their own pace while it freewheels.
      const wheelRate = next.speed / radius;
      const crankRate = pedalling
        ? wheelRate * ratio
        : ridden
          ? Math.min(wheelRate * ratio, (input.cadence / 60) * 2 * Math.PI)
          : 0;
      const before = next.crank;
      next.crank += next.crankOff ? 0 : crankRate * dt;
      const overrun = wheelRate - crankRate / ratio;
      if (overrun > TICKS_FROM) {
        next.clicks = ((overrun * dt) / (2 * Math.PI)) * spec.clicks;
        next.events.push('tick');
      }
      const turned =
        Math.floor(next.crank / (2 * Math.PI)) -
        Math.floor(before / (2 * Math.PI));
      stepped.metres = metres;
      stepped.turned = turned;
      stepped.pedalling = pedalling;
      stepped.ground = ground;
      pedals.after(frame, stepped);

      // Balance. Ridden, the rider holds it at the lean its turn needs, wobbling as it slows, and puts a foot down to stop.
      const turnLean = Math.atan(
        (next.speed * next.speed * Math.tan(steer)) /
          (spec.wheelbase * GRAVITY),
      );
      if (ridden || riding === 'pushed') {
        let want =
          riding === 'pushed' ? PUSHED.lean : turnLean + setup.leanOffset;
        if (ridden && next.speed < spec.balanceFrom) {
          // A foot down at a stop; wobbling in between.
          const slow = 1 - next.speed / spec.balanceFrom;
          want =
            next.speed < bicycleFootDownBelow(easy ? 'easy' : 'real')
              ? RIDDEN.footDown
              : want +
                RIDDEN.wobble *
                  (easy ? EASY_ASSIST.wobble : 1) *
                  slow *
                  Math.sin(next.odometer * RIDDEN.sway);
        }
        next.leanRate = (want - next.lean) * RIDDEN.hold;
        next.lean += next.leanRate * dt;
      } else {
        // Let go: in its stable band it steers itself upright; slower it capsizes, faster it slowly topples.
        const height = spec.centre.alone;
        const { from, to } = spec.selfStable;
        const righting =
          next.speed >= from && next.speed <= to
            ? LET_GO.righting
            : next.speed > to
              ? (GRAVITY / height) * LET_GO.fast
              : (GRAVITY / height) * (next.speed / from) * LET_GO.slow;
        const acceleration =
          (GRAVITY / height) * Math.sin(next.lean) -
          righting * next.lean -
          LET_GO.damping * next.leanRate;
        next.leanRate += acceleration * dt;
        next.lean += next.leanRate * dt;
        if (Math.abs(next.lean) < 1e-4 && next.speed < from) next.lean = 0.01;
      }
      if (Math.abs(next.lean) > FALLS_PAST && !next.fallen) {
        next.fallen = true;
        next.events.push('fall');
      }
      // Down, it lies still (the `crash` stage reads the speed the frame began at, for those it threw off).
      if (next.fallen) next.speed = 0;
      return report;
    },
  };
}
