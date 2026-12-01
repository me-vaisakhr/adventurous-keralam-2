import { GRAVITY } from '../../plants.js';
import {
  rollingResistance,
  tyreGrip,
  type TyreGround,
  type TyreSize,
} from '../../tyre.js';
import { clutchGrip, clutchTorque, type ClutchSolve } from '../clutch.js';
import {
  BUMP_SOLID,
  holdLean,
  holdUp,
  type BodyInertia,
  type BodyMotion,
} from '../suspension.js';
import type { TyreState } from '../tyres.js';
import { clamp, pushOnce } from '../units.js';
import { brakeBite, type Wading } from '../wading.js';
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
import type { WaterSampler } from './stages.js';

/**
 * The four-wheel-drive body (from the jeep, migrations plan phase 5): two live axles on leaf springs, each wheel with
 * its own load, spin and grip. The engine's torque goes through the clutch to the driven axles (`driven`: the rear, or
 * all four through a part-time transfer case with no centre differential), each axle's open differential giving its two
 * wheels an equal share, so on a diagonal ditch a wheel hangs in the air and spins while the other on that axle stops;
 * with all four driven the two axles turn together, winding up and scrubbing turning on dry tar. Drums on all four, a
 * transmission handbrake on the rear; a single track's steering (single-track.ts: the tyres' slip, the body's sideslip
 * and yaw inertia) running wide past the front tyres' grip, its tail let out by locked rear wheels; the body
 * riding heave, pitch and roll on its springs and dampers over the ground under each wheel (a wheel past its spring's
 * droop hangs clear); its weight's height tipping it onto its side in too hard a turn; held parked by its brakes or by
 * a stopped engine's compression in gear; a trailer's weight towed. The shared wading (wading.ts) drags it and wets its
 * brakes. Each vehicle gives its figures (`FourWheelDriveSpec`) and an engine half (`FourWheelDriveEngine`).
 *
 * The Mark 4's body (four-wheel.ts) is a different model: one lumped rear axle on the shared powertrain and the shared
 * suspension. Its arithmetic is not this one's, so the Mark 4 stays on it (its trace identical); a four-wheeler that is
 * driven through live axles wheel by wheel uses this one.
 */

/** Its wheels: front left and right, rear left and right. */
export type AxleWheel = 'FL' | 'FR' | 'RL' | 'RR';
export const AXLE_WHEELS: readonly AxleWheel[] = ['FL', 'FR', 'RL', 'RR'];
export const FRONT_AXLE: readonly AxleWheel[] = ['FL', 'FR'];
export const REAR_AXLE: readonly AxleWheel[] = ['RL', 'RR'];

/** How many tyres a wheel has: two on each rear wheel with twin tyres, else one. */
export const tyresOn = (
  spec: Pick<FourWheelDriveSpec, 'twinRear'>,
  wheel: AxleWheel,
): 1 | 2 => (spec.twinRear === true && REAR_AXLE.includes(wheel) ? 2 : 1);

/** Which axles the engine drives: the rear alone, or all four wheels. */
export type DrivenAxles = 'rear' | 'all';

export interface FourWheelDriveSpec {
  /** Its kerb weight (kg) and its own weight's centre: ahead of the wheelbase's middle and its height (m). */
  kerb: number;
  centre: { along: number; height: number };
  wheelbase: number;
  track: number;
  wheelRadius: number;
  /**
   * Where each wheel is (m): along from the wheelbase's middle (+ ahead), across (+ right). The springs' rests and
   * moments assume the wheels at ±wheelbase/2, symmetric across: set it to match.
   */
  wheelAt: Readonly<Record<AxleWheel, { along: number; across: number }>>;
  tyre: TyreSize;
  /** The tyre's slip at which it gives most of its grip. */
  tyreSlip: number;
  /** Twin tyres on each rear wheel (a lorry's, a bus's): together twice as stiff and twice the wheel's inertia, each carrying half. */
  twinRear?: boolean;
  /** Each wheel's unsprung share (kg). */
  unsprung: number;
  /** Each wheel's leaf spring (N/m), its travel up from rest and its droop (m); its shock absorber (N per m/s). */
  springs: {
    front: number;
    rear: number;
    bump: number;
    droop: number;
    damper: number;
  };
  /**
   * The springs' spacing across (m), where it is narrower than the track: leaves under the frame's rails. The springs
   * (each in series with its tyres) lean the body at ±half of it, so they resist roll less than at the wheels; the
   * wheels' loads still part across the track. Left out, the springs act at the wheels (`wheelAt`).
   */
  springTrack?: number;
  /**
   * The roll centre's height over the ground (m): live axles on leaf springs roll about about their spring seats. The
   * springs take the turn's moment of the weight's height over it (and the weight leant out with the body); the rest
   * of the turn's transfer goes through the axles to the wheels. Left out, the body rolls about the ground.
   */
  rollCentre?: number;
  /** The body's pitch and roll inertia as its mass times these radii squared (m). */
  gyration: { pitch: number; roll: number };
  /** How it turns: its axles' cornering stiffness and grip, its yaw inertia (single-track.ts). */
  handling: SingleTrackFigures;
  /** The clutch's most torque (N·m), the driveline's efficiency, each wheel's inertia (kg·m²). */
  clutch: number;
  driveline: number;
  wheelInertia: number;
  /**
   * The pedal's most retarding force as a share of the weight, the front's share; the handbrake's. With `sizedFor`
   * (kg), as a heavy vehicle's: the force is that share of that mass's weight whatever it carries (loaded heavier, it
   * stops longer); without it, the share of what it weighs now.
   */
  brakes: { most: number; front: number; hand: number; sizedFor?: number };
  /** A soft tyre (below `below` kPa): its grip share and its added rolling resistance; a ruined one's grip share. */
  flat: { below: number; grip: number; rolling: number };
  ruinedGrip: number;
  /** A bent wheel's added rolling resistance. */
  bentRolling: number;
  /** What it tows: the share of its mass that moves with it, its rolling resistance. */
  towed: { moving: number; rolling: number };
  /** On its side it scrapes along at this share of g. */
  scrape: number;
}

/** A wheel on a live axle: its spin and how far it has turned, the ground's push on it and its spring, its tyre. */
export interface AxleWheelState extends TyreState {
  /** Spin (rad/s), how far it has turned (rad). */
  spin: number;
  turned: number;
  /** The ground's push up on it (N; 0 lifted), its spring's compression past rest (m); how far it hangs clear of the ground (m). */
  load: number;
  compression: number;
  hang: number;
}

/** The body on its springs: heave (m), pitch (rad, nose up +), roll (rad, + leaning left), and how fast each goes. */
export interface AxleBody {
  heave: number;
  pitch: number;
  roll: number;
  heaveRate: number;
  pitchRate: number;
  rollRate: number;
}

/** What a four-wheel-drive vehicle's state has for the body to move. */
export interface FourWheelDriveVehicle extends KitVehicle, AxleBody {
  x: number;
  z: number;
  heading: number;
  speed: number;
  accel: number;
  yawRate: number;
  lateral: number;
  /**
   * Its sideways speed at the centre of mass (m/s, + left), the sideslip it makes (rad, + its way left of its heading),
   * and the front wheels' turn this frame (rad, + left) (kit/four-wheel.ts's alike).
   */
  sideSpeed: number;
  sideslip: number;
  steered: number;
  /** Rolled over onto a side (-1 left, +1 right); 0 on its wheels. */
  rolled: number;
  wheels: Record<AxleWheel, AxleWheelState>;
  engineSpin: number;
  odometer: number;
  wading?: Wading;
}

/** Its weight and where it acts, with everything aboard (kg; m along, across, up from the wheelbase's middle). */
export interface AxleLoad {
  mass: number;
  along: number;
  across: number;
  height: number;
}

/** The world it drives through. */
export interface FourWheelDriveWorld {
  groundAt: (x: number, z: number) => TyreGround;
  /** The ground's height (m) at a point (bumps, ditches); 0 if left out. */
  heightAt?: (x: number, z: number) => number;
  wetness: number;
  /** Rise over run along its heading (+ uphill). */
  grade: number;
  /** The supplied height map already includes the road grade. */
  gradeInHeightMap?: boolean;
  air: number;
  /** How wet the ground is at a point 0–1, over the weather's (a bog wet in the dry season); none if left out. */
  wetAt?: (x: number, z: number) => number;
  /** Standing water's depth over the ground at a point (m: a ford); none if left out. */
  waterAt?: (x: number, z: number) => number;
}

/** What a four-wheel-drive vehicle's frame setup gives the body. */
export interface FourWheelDriveSetup {
  load: AxleLoad;
  /** What it tows (kg). */
  towed: number;
  /** The axles driven (its transfer case and hubs) and the overall ratio, engine turns per wheel turn (0: nothing drives). */
  driven: DrivenAxles;
  ratio: number;
  /** The brake pedal 0–1, the handbrake. */
  brake: number;
  handbrake: boolean;
  /** The front wheels' turn this frame (rad, + left), its pulls and lock already in it. */
  steer: number;
  /** Air drag, Cd × area (m²), as it is set up now. */
  drag: number;
  /** Each wheel bent in a crash (it drags). */
  bent: Readonly<Record<AxleWheel, boolean>>;
}

/** What the four-wheel-drive body reports after its substeps. */
export interface FourWheelDriveReport {
  /** The energy each end's brakes took this frame (J). */
  brakedFront: number;
  brakedRear: number;
}

/** The types a four-wheel-drive vehicle on the kit is made of (its setup and report fixed; the rest its own). */
export interface FourWheelDriveTypes extends VehicleTypes {
  vehicle: FourWheelDriveVehicle;
  input: KitInput;
  world: FourWheelDriveWorld;
  setup: FourWheelDriveSetup;
  body: FourWheelDriveReport;
}

/** The engine's state in one substep, as its engine half leaves it for the body. */
export interface AxleEngineSubstep {
  /** Running (as the substep began), cranking; the torque it makes and the starter's (N·m). */
  running: boolean;
  cranking: boolean;
  made: number;
  starter: number;
  /** What slows it turning (N·m, 0 while still), and what a stopped engine resists being turned with (compression). */
  friction: number;
  resistance: number;
  /** Its flywheel (kg·m²); the clutch pedal now (0 up – 1 down): the driver's, or the automatic clutch's. */
  inertia: number;
  clutch: number;
}

/**
 * A four-wheel-drive vehicle's own engine, worked by the body each substep: `torque` before the clutch (the key, the
 * starter, catching and stopping, what it makes and what slows it, the clutch pedal), `turned` after it has spun on (a stall), `after`
 * once the body has moved (fuel burnt, heat, the battery); `drowned` when water reaches its intake (once a frame,
 * before the substeps); `overturned` as it goes over onto its side (its crash glue).
 */
export interface FourWheelDriveEngine<T extends FourWheelDriveTypes> {
  torque(
    frame: FrameStart<T>,
    rpm: number,
    dt: number,
    out: AxleEngineSubstep,
  ): void;
  turned(frame: FrameStart<T>, out: AxleEngineSubstep, dt: number): void;
  after(
    frame: FrameStart<T>,
    out: AxleEngineSubstep,
    rpm: number,
    dt: number,
  ): void;
  drowned(frame: FrameStart<T>): void;
  overturned(frame: FrameStart<T>, side: number): void;
}

const RPM = 60 / (2 * Math.PI);

/** The figures worked out once from a spec: the kerb's sprung weight, the tyre's stiffness pumped right and its most squash, each spring's rest. */
export interface AxleFigures {
  spec: FourWheelDriveSpec;
  nominalTyre: number;
  /** Each wheel's tyres' stiffness pumped right (N/m): its tyres' count times one's. */
  tyreRate: Readonly<Record<AxleWheel, number>>;
  tyreMost: number;
  rest: Readonly<Record<AxleWheel, number>>;
  rate: Readonly<Record<AxleWheel, number>>;
  /** Where each wheel's spring leans the body, across (m): at ±`springTrack`/2, or at the wheel. */
  lever: Readonly<Record<AxleWheel, number>>;
}

/** A tyre's stiffness (N/m) at `kPa`: the air's and its carcass's (tyre.ts `contactPatch`). */
export function axleTyreStiffness(size: TyreSize, kPa: number): number {
  return size.springiness * (Math.max(0, kPa) + size.carcass);
}

export function axleFigures(spec: FourWheelDriveSpec): AxleFigures {
  // The body's own weight at kerb, on the springs (N): the kerb less the four unsprung shares.
  const kerbSprung = (spec.kerb - 4 * spec.unsprung) * GRAVITY;
  // Each spring's compression at rest under the kerb's sprung weight on the flat (m): the front axle's share of the
  // whole kerb by the lever, less its two wheels' unsprung shares (they sit at the axle, so they move no weight between
  // the ends).
  const front =
    (0.5 + spec.centre.along / spec.wheelbase) * spec.kerb * GRAVITY -
    2 * spec.unsprung * GRAVITY;
  const frontRest = front / 2 / spec.springs.front;
  const rearRest = (kerbSprung - front) / 2 / spec.springs.rear;
  const nominal = axleTyreStiffness(spec.tyre, spec.tyre.working);
  const tyreRate = {
    FL: nominal * tyresOn(spec, 'FL'),
    FR: nominal * tyresOn(spec, 'FR'),
    RL: nominal * tyresOn(spec, 'RL'),
    RR: nominal * tyresOn(spec, 'RR'),
  };
  return {
    spec,
    nominalTyre: nominal,
    tyreRate,
    // How far a tyre squashes before the rim rides on its folded rubber (m).
    tyreMost: (spec.tyre.diameter / 2 - spec.tyre.rim) * 0.78,
    rest: { FL: frontRest, FR: frontRest, RL: rearRest, RR: rearRest },
    rate: {
      FL: spec.springs.front,
      FR: spec.springs.front,
      RL: spec.springs.rear,
      RR: spec.springs.rear,
    },
    lever: {
      FL: springAcross(spec, 'FL'),
      FR: springAcross(spec, 'FR'),
      RL: springAcross(spec, 'RL'),
      RR: springAcross(spec, 'RR'),
    },
  };
}

/** Where a wheel's spring leans the body (m across): at ±`springTrack`/2, or at the wheel itself. */
function springAcross(spec: FourWheelDriveSpec, wheel: AxleWheel): number {
  const { across } = spec.wheelAt[wheel];
  return spec.springTrack === undefined
    ? across
    : (Math.sign(across) * spec.springTrack) / 2;
}

/** Solve a 3×3 system A·x = b (Gaussian elimination, partial pivoting); undefined if singular. */
function solve3(
  a: readonly (readonly number[])[],
  b: readonly number[],
): [number, number, number] | undefined {
  const m = a.map((row, i) => [
    row[0] ?? 0,
    row[1] ?? 0,
    row[2] ?? 0,
    b[i] ?? 0,
  ]);
  for (let col = 0; col < 3; col += 1) {
    let pivot = col;
    for (let row = col + 1; row < 3; row += 1)
      if (Math.abs(m[row]?.[col] ?? 0) > Math.abs(m[pivot]?.[col] ?? 0))
        pivot = row;
    const top = m[pivot];
    const here = m[col];
    if (!top || !here || Math.abs(top[col] ?? 0) < 1e-9) return undefined;
    m[pivot] = here;
    m[col] = top;
    for (let row = 0; row < 3; row += 1) {
      const other = m[row];
      if (row === col || !other) continue;
      const factor = (other[col] ?? 0) / (top[col] ?? 1);
      for (let c = col; c < 4; c += 1)
        other[c] = (other[c] ?? 0) - factor * (top[c] ?? 0);
    }
  }
  const x = m.map((row, i) => (row[3] ?? 0) / (row[i] ?? 1));
  return [x[0] ?? 0, x[1] ?? 0, x[2] ?? 0];
}

/** What the springs work with: the body's acceleration and turn now, and each tyre's pressure. */
type Sprung = Pick<FourWheelDriveVehicle, 'accel' | 'lateral'> & {
  wheels: Readonly<Record<AxleWheel, Pick<AxleWheelState, 'kPa'>>>;
};

/** The weight, its moments with the transfers, and each spring's push for a body's heave, pitch and roll. */
function springing(
  figures: AxleFigures,
  body: Sprung,
  load: AxleLoad,
  ground: (wheel: AxleWheel) => number,
) {
  const { spec } = figures;
  const { along, across, height } = load;
  // The body on the springs: all but the wheels' unsprung shares.
  const mass = load.mass - 4 * spec.unsprung;
  const weight = mass * GRAVITY;
  // The moments the weight and the transfers make about the wheelbase's middle. The unsprung shares sit at the axles,
  // evenly front and rear, left and right, so theirs cancel: the springs take the whole weight's moment at its centre.
  const whole = load.mass * GRAVITY;
  const accel = clamp(body.accel, -12, 12);
  const lateral = clamp(body.lateral, -12, 12);
  const pitchMoment = whole * along - mass * accel * height;
  // Turning left (lateral +), the weight goes to the outer (right, + across) wheels. About a roll centre the springs
  // take only the weight's height over it, and the weight leant out with the body (`lean` a radian of roll: roll +
  // leans it left, carrying the weight left); the turn's transfer under it goes through the axles (`sprungWheels`).
  const arm = spec.rollCentre === undefined ? height : height - spec.rollCentre;
  const rollMoment = whole * across + mass * lateral * arm;
  const lean = spec.rollCentre === undefined ? 0 : weight * arm;
  const k = figures.rate;
  const forceOf = (wheel: AxleWheel, h: number, p: number, r: number) => {
    const a = spec.wheelAt[wheel].along;
    const c = figures.lever[wheel];
    const rest = figures.rest[wheel];
    // The leaf spring and the tyre in series: the stack's squeeze from its rest, the body down and the ground up
    // pressing it (the body's height over the wheel: roll + raises its right side, leaning it left). A soft tyre
    // gives more of it: a flat one lets the corner down onto its folded rubber.
    const tyre =
      axleTyreStiffness(spec.tyre, body.wheels[wheel].kPa) *
      tyresOn(spec, wheel);
    const squeeze =
      rest +
      (rest * k[wheel]) / figures.tyreRate[wheel] +
      ground(wheel) -
      (h + a * p + c * r);
    let force = squeeze / (1 / k[wheel] + 1 / tyre);
    // Squashed to the rim's rubber, the tyre goes solid: the rest on the spring.
    if (force / tyre > figures.tyreMost)
      force = (squeeze - figures.tyreMost) * k[wheel];
    // Past its travel, the bump stop.
    const spring = force / k[wheel];
    if (spring > rest + spec.springs.bump)
      force += (spring - rest - spec.springs.bump) * k[wheel] * 10;
    return Math.max(0, force);
  };
  return { mass, weight, pitchMoment, rollMoment, lean, k, forceOf };
}

/**
 * What the wheels carry of their springs' pushes (N): each spring's own, or, with the springs inboard
 * (`springTrack`) or a roll centre (`rollCentre`), each axle's pair parted across the track, the springs' moment over
 * it and the turn's transfer under the roll centre on top (shared by the axles as they carry), none below nothing.
 */
function wheelPushes(
  figures: AxleFigures,
  springs: Readonly<Record<AxleWheel, number>>,
  lateral: number,
  mass: number,
): Readonly<Record<AxleWheel, number>> {
  const { spec } = figures;
  if (spec.springTrack === undefined && spec.rollCentre === undefined)
    return springs;
  const carried = AXLE_WHEELS.reduce((sum, w) => sum + springs[w], 0);
  const under = mass * clamp(lateral, -12, 12) * (spec.rollCentre ?? 0);
  const out = { ...springs };
  for (const [left, right] of [
    ['FL', 'FR'],
    ['RL', 'RR'],
  ] as const) {
    const pair = springs[left] + springs[right];
    const track = Math.abs(
      spec.wheelAt[right].across - spec.wheelAt[left].across,
    );
    const moment =
      springs[right] * figures.lever[right] +
      springs[left] * figures.lever[left] +
      (carried > 0 ? (under * pair) / carried : 0);
    const shift = moment / track;
    out[left] = Math.max(0, pair / 2 - shift);
    out[right] = Math.max(0, pair / 2 + shift);
  }
  return out;
}

/** Each wheel's load, its spring's compression and how far it hangs, the body where it is (written into `out`). */
function sprungWheels(
  figures: AxleFigures,
  out: AxleBody &
    Pick<Sprung, 'lateral'> & { wheels: Record<AxleWheel, AxleWheelState> },
  ground: (wheel: AxleWheel) => number,
  forceOf: (wheel: AxleWheel, h: number, p: number, r: number) => number,
  mass: number,
): void {
  const { spec } = figures;
  const wheels = { ...out.wheels };
  const springs = {
    FL: forceOf('FL', out.heave, out.pitch, out.roll),
    FR: forceOf('FR', out.heave, out.pitch, out.roll),
    RL: forceOf('RL', out.heave, out.pitch, out.roll),
    RR: forceOf('RR', out.heave, out.pitch, out.roll),
  };
  const pushes = wheelPushes(figures, springs, out.lateral, mass);
  for (const wheel of AXLE_WHEELS) {
    const a = spec.wheelAt[wheel].along;
    const lift = out.heave + a * out.pitch;
    // The wheel's place under the body, and its spring's (where the body leans on it).
    const compression =
      ground(wheel) - (lift + spec.wheelAt[wheel].across * out.roll);
    const squeezed = ground(wheel) - (lift + figures.lever[wheel] * out.roll);
    // The axle drops on with the ground past the spring's free length, to its droop; lifted further, it hangs clear.
    const rate = figures.rate[wheel];
    const stack = figures.rest[wheel] * (1 + rate / figures.tyreRate[wheel]);
    const hang = Math.max(0, -(stack + squeezed) - spec.springs.droop);
    wheels[wheel] = {
      ...wheels[wheel],
      // On the ground, its own unsprung weight presses too: a drooped wheel still grips a little.
      load: pushes[wheel] + (hang > 0 ? 0 : spec.unsprung * GRAVITY),
      compression,
      hang,
    };
  }
  out.wheels = wheels;
}

/**
 * The body settled on its four springs over the ground (each wheel's height from `ground`), with the load's weight and
 * the turn's and the acceleration's transfer: a solved heave, pitch and roll, each wheel's load, written into `out`. A
 * wheel past its spring's droop hangs (no load): on a diagonal ditch one front and the opposite rear wheel can lift.
 */
export function settleAxles(
  figures: AxleFigures,
  out: Sprung & AxleBody & { wheels: Record<AxleWheel, AxleWheelState> },
  load: AxleLoad,
  ground: (wheel: AxleWheel) => number,
): void {
  const { spec } = figures;
  const { mass, weight, pitchMoment, rollMoment, lean, k, forceOf } = springing(
    figures,
    out,
    load,
    ground,
  );
  // Started from the ground under its wheels when it was set down somewhere else (a course on a hillside).
  const under = AXLE_WHEELS.reduce((sum, wheel) => sum + ground(wheel), 0) / 4;
  let heave = Math.abs(out.heave - under) > 0.3 ? under : out.heave;
  let pitch = out.pitch;
  let roll = out.roll;
  // Newton on heave, pitch and roll together (the springs' sum and moments against the weight's), its 3×3
  // Jacobian from the springs carrying, a little stiffness from the hanging ones so a diagonal pair still solves.
  for (let pass = 0; pass < 30; pass += 1) {
    const f = AXLE_WHEELS.map((w) => forceOf(w, heave, pitch, roll));
    const residual = [
      f.reduce((sum, v) => sum + v, 0) - weight,
      AXLE_WHEELS.reduce(
        (sum, w, i) => sum + (f[i] ?? 0) * spec.wheelAt[w].along,
        0,
      ) - pitchMoment,
      AXLE_WHEELS.reduce(
        (sum, w, i) => sum + (f[i] ?? 0) * figures.lever[w],
        0,
      ) -
        (rollMoment - lean * roll),
    ];
    const jacobian = [
      [0, 0, 0],
      [0, 0, 0],
      [0, 0, 0],
    ];
    AXLE_WHEELS.forEach((w, i) => {
      const stiffness = (f[i] ?? 0) > 0 ? k[w] : k[w] * 0.02;
      const arm = [1, spec.wheelAt[w].along, figures.lever[w]];
      for (let r = 0; r < 3; r += 1)
        for (let c = 0; c < 3; c += 1) {
          const row = jacobian[r];
          if (row)
            row[c] = (row[c] ?? 0) + stiffness * (arm[r] ?? 0) * (arm[c] ?? 0);
        }
    });
    // The weight leant out with the body works against the springs' hold on the roll.
    const rolling = jacobian[2];
    if (rolling) rolling[2] = (rolling[2] ?? 0) - lean;
    const step = solve3(jacobian, residual);
    if (!step) break;
    const [dh, dp, dr] = step;
    heave += clamp(dh, -0.05, 0.05);
    pitch += clamp(dp, -0.05, 0.05);
    roll += clamp(dr, -0.05, 0.05);
    if (Math.abs(dh) + Math.abs(dp) + Math.abs(dr) < 1e-7) break;
  }
  out.heave = heave;
  out.pitch = pitch;
  out.roll = roll;
  out.heaveRate = 0;
  out.pitchRate = 0;
  out.rollRate = 0;
  sprungWheels(figures, out, ground, forceOf, mass);
}

/**
 * The body riding its springs and shock absorbers for `seconds` over the ground under each wheel, written into `out`:
 * heave, pitch and roll with its mass and inertia, pushed by each spring (and its damper while it carries), against its
 * weight and the turn's and the acceleration's transfer. A rock under one wheel lifts that corner and the body follows
 * it, swaying and settling; a wheel the body lifts past its spring's length hangs clear.
 */
export function rideAxles(
  figures: AxleFigures,
  out: Sprung & AxleBody & { wheels: Record<AxleWheel, AxleWheelState> },
  load: AxleLoad,
  ground: (wheel: AxleWheel) => number,
  seconds: number,
): void {
  const { spec } = figures;
  const { mass, weight, pitchMoment, rollMoment, lean, forceOf } = springing(
    figures,
    out,
    load,
    ground,
  );
  const pitchInertia = mass * spec.gyration.pitch ** 2;
  const rollInertia = mass * spec.gyration.roll ** 2;
  const inertia: BodyInertia = { mass, pitch: pitchInertia, roll: rollInertia };
  const steps = Math.max(1, Math.ceil(seconds / 0.004));
  const dt = seconds / steps;
  let { heave, pitch, roll, heaveRate, pitchRate, rollRate } = out;
  // The body as `holdUp` and `holdLean` move it (suspension.ts), and how low each wheel's corner can come: past its
  // bump stop's rubber and the tyre squashed to its rim, the axle is solid against the body (it bottoms, it is not
  // sprung back off a ledge's foot).
  const motion: BodyMotion = {
    heave,
    pitch,
    roll,
    heaveV: heaveRate,
    pitchV: pitchRate,
    rollV: rollRate,
  };
  const solid = spec.springs.bump + BUMP_SOLID + figures.tyreMost;
  for (let step = 0; step < steps; step += 1) {
    let lift = 0;
    let nose = 0;
    let side = 0;
    for (const wheel of AXLE_WHEELS) {
      const a = spec.wheelAt[wheel].along;
      const c = figures.lever[wheel];
      const spring = forceOf(wheel, heave, pitch, roll);
      // The damper works while the spring carries, against the body's own movement there.
      const rate = heaveRate + a * pitchRate + c * rollRate;
      const force =
        spring > 0 ? Math.max(0, spring - spec.springs.damper * rate) : 0;
      lift += force;
      nose += force * a;
      side += force * c;
    }
    heaveRate += ((lift - weight) / mass) * dt;
    pitchRate += ((nose - pitchMoment) / pitchInertia) * dt;
    rollRate += ((side - (rollMoment - lean * roll)) / rollInertia) * dt;
    heave += heaveRate * dt;
    pitch += pitchRate * dt;
    roll += rollRate * dt;
    motion.heave = heave;
    motion.pitch = pitch;
    motion.roll = roll;
    motion.heaveV = heaveRate;
    motion.pitchV = pitchRate;
    motion.rollV = rollRate;
    for (let pass = 0; pass < 2; pass += 1)
      for (const wheel of AXLE_WHEELS) {
        const { along: a, across: c } = spec.wheelAt[wheel];
        holdUp(motion, inertia, a, c, ground(wheel) - solid, 0);
      }
    holdLean(motion);
    ({ heave, pitch, roll } = motion);
    heaveRate = motion.heaveV;
    pitchRate = motion.pitchV;
    rollRate = motion.rollV;
  }
  out.heave = heave;
  out.pitch = pitch;
  out.roll = roll;
  out.heaveRate = heaveRate;
  out.pitchRate = pitchRate;
  out.rollRate = rollRate;
  sprungWheels(figures, out, ground, forceOf, mass);
}

/**
 * How much lower than when pumped its hub sits on its `tyres` (1, or 2 for a twin wheel, each taking half) at `kPa`
 * carrying `load` (N): flat, it sits down on the folded rubber (the body settles with it as it rides).
 */
export function axleTyreSag(
  figures: AxleFigures,
  kPa: number,
  load: number,
  tyres = 1,
): number {
  const each = load / tyres;
  const squash = Math.min(
    figures.tyreMost,
    each / axleTyreStiffness(figures.spec.tyre, kPa),
  );
  return Math.max(
    0,
    squash - Math.min(figures.tyreMost, each / figures.nominalTyre),
  );
}

/**
 * The lateral acceleration (m/s²) past which it tips: the track's half over its weight's height, less what the body's
 * lean on its springs (rad) has carried the weight out toward the outer wheels.
 */
export function tipsPast(track: number, height: number, roll = 0): number {
  return (GRAVITY * (track / 2 - height * Math.abs(roll))) / height;
}

/** Where a wheel is on the ground (m), the vehicle standing at `at`. */
export function axleWheelPlace(
  spec: Pick<FourWheelDriveSpec, 'wheelAt'>,
  at: { x: number; z: number; heading: number },
  wheel: AxleWheel,
): { x: number; z: number } {
  const { along, across } = spec.wheelAt[wheel];
  const c = Math.cos(at.heading);
  const s = Math.sin(at.heading);
  return {
    x: at.x + c * along + s * across,
    z: at.z - s * along + c * across,
  };
}

/**
 * Where a wheel of radius `radius` meets uneven ground along its way: the highest point of the ground it touches (its
 * height under the wheel's centre, m) and the slope at that touch (rise over run, + climbing). A wheel nearing a
 * ditch's wall or a step meets its edge ahead of its centre and is lifted and pushed back by it.
 */
export function wheelContact(
  heightAt: (x: number, z: number) => number,
  x: number,
  z: number,
  heading: number,
  radius: number,
): { height: number; rise: number } {
  const c = Math.cos(heading);
  const s = Math.sin(heading);
  let height = -Infinity;
  let rise = 0;
  for (let k = -4; k <= 4; k += 1) {
    const d = (k / 4) * radius * 0.85;
    const drop = radius - Math.sqrt(radius * radius - d * d);
    const at = heightAt(x + c * d, z - s * d) - drop;
    if (at > height + 1e-6) {
      height = at;
      rise = d / Math.sqrt(radius * radius - d * d);
    }
  }
  // On even ground the touch is under the centre, its slope the ground's own.
  if (Math.abs(rise) < 1e-6) {
    const reach = radius * 0.7;
    rise =
      (heightAt(x + c * reach, z - s * reach) -
        heightAt(x - c * reach, z + s * reach)) /
      (2 * reach);
  }
  return { height, rise: clamp(rise, -1.5, 1.5) };
}

/** The ground's height a wheel stands on, the vehicle at `at` (0 where the world has no heights). */
export function axleGround(
  spec: Pick<FourWheelDriveSpec, 'wheelAt' | 'wheelRadius'>,
  at: { x: number; z: number; heading: number },
  heightAt: (x: number, z: number) => number,
): (wheel: AxleWheel) => number {
  return (wheel) => {
    const place = axleWheelPlace(spec, at, wheel);
    return wheelContact(
      heightAt,
      place.x,
      place.z,
      at.heading,
      spec.wheelRadius,
    ).height;
  };
}

/**
 * A step up under a wheel taller than this share of its radius (with its way's climb, up to 1 in 1) is a face it
 * cannot roll up: it is stopped against it, rebounding at most `FACE_REBOUND` (m/s), a tenth of its speed; slower
 * into it than `FACE_GLANCE` (m/s), no knock (as four-wheel.ts's).
 */
const FACE_SHARE = 0.55;
const FACE_SLOPE = 1;
const FACE_GLANCE = 0.3;
const FACE_REBOUND = 0.5;
/** Slower than this (m/s), wheels held still by their brakes are not sliding: it is parked or stopping. */
const LOCKED_FROM = 1;

/** The wheels spinning while their ground goes by far slower (for the readout and the mud). */
export function spinningAxleWheels(
  spec: Pick<FourWheelDriveSpec, 'wheelRadius'>,
  vehicle: Pick<FourWheelDriveVehicle, 'wheels' | 'speed'>,
): AxleWheel[] {
  return AXLE_WHEELS.filter(
    (w) =>
      Math.abs(vehicle.wheels[w].spin * spec.wheelRadius - vehicle.speed) > 1.5,
  );
}

/** The `wade` stage's sampler: the water at its middle and under each wheel (the front pair leading). */
export function axleWater<
  V extends { x: number; z: number; heading: number },
  W extends { waterAt?: (x: number, z: number) => number },
>(spec: Pick<FourWheelDriveSpec, 'wheelAt'>): WaterSampler<AxleWheel, V, W> {
  return {
    order: AXLE_WHEELS,
    under(car, world, out) {
      for (const wheel of AXLE_WHEELS) {
        const at = axleWheelPlace(spec, car, wheel);
        out[wheel] = world.waterAt?.(at.x, at.z) ?? 0;
      }
    },
  };
}

/**
 * The four-wheel-drive body dynamics for a vehicle's figures and its engine half. A frame: the body rides its springs
 * over the ground under its wheels for the whole frame, then the substeps work the engine, the clutch, each wheel and
 * the body's motion; the frame's acceleration is its whole change of speed; past its tipping turn it goes over.
 */
export function fourWheelDriveBody<T extends FourWheelDriveTypes>(
  spec: FourWheelDriveSpec,
  engine: FourWheelDriveEngine<T>,
): BodyDynamics<T> {
  const figures = axleFigures(spec);
  const radius = spec.wheelRadius;
  const inertia: Readonly<Record<AxleWheel, number>> = {
    FL: spec.wheelInertia * tyresOn(spec, 'FL'),
    FR: spec.wheelInertia * tyresOn(spec, 'FR'),
    RL: spec.wheelInertia * tyresOn(spec, 'RL'),
    RR: spec.wheelInertia * tyresOn(spec, 'RR'),
  };
  const out: AxleEngineSubstep = {
    running: false,
    cranking: false,
    made: 0,
    starter: 0,
    friction: 0,
    resistance: 0,
    inertia: 1,
    clutch: 0,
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
  const flat = (): Record<AxleWheel, number> => ({
    FL: 0,
    FR: 0,
    RL: 0,
    RR: 0,
  });
  const push = flat();
  const rise = flat();
  const wet = flat();
  const turn = newSingleTrackTurn();

  return {
    kind: 'four-wheel',
    run(frame: FrameStart<T>): FourWheelDriveReport {
      const { car, next, world, setup, steps, dt, total } = frame;
      const { load, driven: axles, ratio } = setup;
      const heightAt = world.heightAt ?? (() => 0);
      // The body riding its springs and dampers over the ground under each wheel.
      rideAxles(figures, next, load, axleGround(spec, car, heightAt), total);
      for (const wheel of AXLE_WHEELS)
        next.wheels[wheel] = { ...next.wheels[wheel] };
      const { mass, height } = load;
      const towed = setup.towed;
      const moving = mass + towed * spec.towed.moving;
      // What the brakes are sized for: a heavy vehicle's rated weight, or what it weighs now.
      const brakedWeight = (spec.brakes.sizedFor ?? mass) * GRAVITY;
      const slope = Math.atan(world.grade);
      const placeOf = (wheel: AxleWheel) => axleWheelPlace(spec, car, wheel);
      const groundOf = (wheel: AxleWheel) => {
        const at = placeOf(wheel);
        return world.groundAt(at.x, at.z);
      };
      const grounds: Record<AxleWheel, TyreGround> = {
        FL: groundOf('FL'),
        FR: groundOf('FR'),
        RL: groundOf('RL'),
        RR: groundOf('RR'),
      };
      // Each wheel's ground as wet as the weather or the place makes it (a bog, a stream's bed).
      for (const wheel of AXLE_WHEELS) {
        const at = placeOf(wheel);
        wet[wheel] = Math.max(world.wetness, world.wetAt?.(at.x, at.z) ?? 0);
      }
      // Water at its intake: it stops (the engine half's own: a diesel hydrolocks).
      const wading = frame.wading;
      if (wading?.drowning) engine.drowned(frame);
      const gripOf = (wheel: AxleWheel) => {
        const tyre = next.wheels[wheel];
        return (
          tyreGrip(grounds[wheel], wet[wheel], tyre.tread) *
          (tyre.kPa < spec.flat.below ? spec.flat.grip : 1) *
          (tyre.ruined ? spec.ruinedGrip : 1)
        );
      };
      // An axle's load, its load-weighted grip and the share of its load on wheels locked at speed (they slide).
      const axleGrip = (
        axle: readonly AxleWheel[],
        into: { load: number; grip: number; sliding: number },
      ) => {
        let carried = 0;
        let held = 0;
        let locked = 0;
        for (const wheel of axle) {
          const each = next.wheels[wheel];
          carried += each.load;
          held += each.load * gripOf(wheel);
          if (each.spin === 0 && Math.abs(next.speed) > LOCKED_FROM)
            locked += each.load;
        }
        into.load = carried;
        into.grip = carried > 0 ? held / carried : 0;
        into.sliding = carried > 0 ? locked / carried : 0;
      };
      // The slope where each wheel touches (a ditch's wall, a hump's side, wheelContact): climbing it, that wheel's share
      // of the weight pulls back.
      for (const wheel of AXLE_WHEELS) rise[wheel] = 0;
      if (world.heightAt)
        for (const wheel of AXLE_WHEELS) {
          const at = placeOf(wheel);
          rise[wheel] = wheelContact(
            heightAt,
            at.x,
            at.z,
            next.heading,
            radius,
          ).rise;
        }
      const driven = axles === 'all' ? AXLE_WHEELS : REAR_AXLE;
      const steer = setup.steer;
      const rolled = next.rolled !== 0;
      // Wet brakes keep only part of their bite until they dry.
      const bite = brakeBite(wading?.brakesWet ?? 0);
      const brakePedal = bite < 1 ? setup.brake * bite : setup.brake;
      const waterRolling = wading?.rolling ?? 0;
      const waterDrag = wading?.dragPerSpeed2 ?? 0;
      let brakedFront = 0;
      let brakedRear = 0;
      // The single track's turn: the centre of mass `load.along` ahead of the wheelbase's middle.
      next.steered = steer;
      turn.mass = mass;
      turn.steer = steer;
      turn.ahead = spec.wheelbase / 2 - load.along;
      turn.behind = spec.wheelbase / 2 + load.along;

      for (let step = 0; step < steps; step += 1) {
        const rpm = next.engineSpin * RPM;
        engine.torque(frame, rpm, dt, out);
        const running = out.running;
        const grip = ratio !== 0 ? clutchGrip(spec.clutch, out.clutch) : 0;

        // Each wheel's ground speed along its own way (the front's longer in a turn; the outer side's longer), its slip, its push.
        for (const wheel of AXLE_WHEELS) {
          const tyre = next.wheels[wheel];
          // Turning left (yaw +), the right (+ across) wheels run the longer way.
          const base = next.speed + next.yawRate * spec.wheelAt[wheel].across;
          const v = FRONT_AXLE.includes(wheel) ? base / Math.cos(steer) : base;
          const slip = tyre.spin * radius - v;
          push[wheel] = rolled
            ? 0
            : tyre.load *
              gripOf(wheel) *
              Math.tanh(slip / Math.max(1, Math.abs(v)) / spec.tyreSlip);
        }

        // The clutch, solved for the torque that would lock the engine to the driven wheels' carrier this step.
        const n = driven.length;
        const carrier =
          n > 0 ? driven.reduce((s, w) => s + next.wheels[w].spin, 0) / n : 0;
        const reaction = driven.reduce((s, w) => s + push[w] * radius, 0);
        solve.grip = grip;
        solve.engineSpin = next.engineSpin;
        solve.shaftSpin = carrier;
        solve.ratio = ratio;
        solve.engineNet = out.made + out.starter - out.friction;
        solve.engineInertia = out.inertia;
        solve.roadTorque = reaction;
        solve.wheelInertia = driven.reduce((s, w) => s + inertia[w], 0);
        solve.seconds = dt;
        const coupled = grip > 0 ? clutchTorque(solve) : 0;
        next.engineSpin = Math.max(
          0,
          next.engineSpin +
            ((out.made + out.starter - out.friction - coupled) / out.inertia) *
              dt,
        );
        engine.turned(frame, out, dt);

        // The wheels: each driven one gets an equal share of the axle's torque (the open differentials), every one
        // is pushed back by the ground and braked by its drum.
        const perWheel = n > 0 ? (coupled * ratio * spec.driveline) / n : 0;
        const pedal =
          brakedWeight * spec.brakes.most * clamp(brakePedal, 0, 1) * radius;
        for (const wheel of AXLE_WHEELS) {
          const tyre = next.wheels[wheel];
          const drive = driven.includes(wheel) ? perWheel : 0;
          const front = FRONT_AXLE.includes(wheel);
          const share = front ? spec.brakes.front : 1 - spec.brakes.front;
          const hand =
            setup.handbrake && REAR_AXLE.includes(wheel)
              ? (brakedWeight * spec.brakes.hand * radius) / 2
              : 0;
          const brake = (pedal * share) / 2 + hand;
          const after =
            tyre.spin + ((drive - push[wheel] * radius) / inertia[wheel]) * dt;
          const braking = (brake / inertia[wheel]) * dt;
          tyre.spin =
            Math.abs(after) <= braking ? 0 : after - Math.sign(after) * braking;
          // The drums take the work while the wheel turns; locked, it goes into the tyre.
          if (tyre.spin !== 0) {
            const work = (brake / radius) * Math.abs(next.speed) * dt;
            if (front) brakedFront += work;
            else brakedRear += work;
          }
        }
        // All four driven: no centre differential, the two carriers turn together (their difference shared out).
        if (driven.length === 4) {
          const front = (next.wheels.FL.spin + next.wheels.FR.spin) / 2;
          const rear = (next.wheels.RL.spin + next.wheels.RR.spin) / 2;
          const gap = (front - rear) / 2;
          next.wheels.FL.spin -= gap;
          next.wheels.FR.spin -= gap;
          next.wheels.RL.spin += gap;
          next.wheels.RR.spin += gap;
        }

        // The body: the tyres' pushes, the slope, the air, rolling, the water and what it tows.
        if (!rolled) {
          // A front tyre runs 1/cos(steer) faster than the body (its ground speed above), so its push, by the work it does
          // on the one way the body moves through the turn, counts that much more: dragging, as all four driven wind up, it costs.
          const along = AXLE_WHEELS.reduce(
            (s, w) =>
              s + push[w] / (FRONT_AXLE.includes(w) ? Math.cos(steer) : 1),
            0,
          );
          const pressure =
            AXLE_WHEELS.reduce((s, w) => s + next.wheels[w].kPa, 0) / 4;
          const rolling =
            AXLE_WHEELS.reduce(
              (s, w) =>
                s +
                next.wheels[w].load *
                  (rollingResistance(grounds[w], pressure, spec.tyre) +
                    (next.wheels[w].kPa < spec.flat.below
                      ? spec.flat.rolling
                      : 0) +
                    (setup.bent[w] ? spec.bentRolling : 0)),
              0,
            ) +
            towed * GRAVITY * spec.towed.rolling +
            waterRolling;
          const air =
            0.5 * 1.2 * setup.drag * next.speed * Math.abs(next.speed) +
            waterDrag * next.speed * Math.abs(next.speed);
          const climbing = AXLE_WHEELS.reduce(
            (sum, w) =>
              sum + next.wheels[w].load * Math.sin(Math.atan(rise[w])),
            0,
          );
          const drive =
            along - (world.gradeInHeightMap ? 0 : (mass + towed) * GRAVITY * Math.sin(slope)) - air - climbing;
          const before = next.speed;
          next.speed += (drive / moving) * dt;
          const resisting = (rolling / moving) * dt;
          next.speed =
            Math.abs(next.speed) <= resisting
              ? Math.abs(drive) < rolling
                ? 0
                : next.speed
              : next.speed - Math.sign(next.speed) * resisting;
          next.accel = (next.speed - before) / dt;
        } else {
          const scrape = spec.scrape * GRAVITY * dt;
          next.speed =
            Math.abs(next.speed) <= scrape
              ? 0
              : next.speed - Math.sign(next.speed) * scrape;
          next.accel = 0;
        }

        // Steering: the single track (single-track.ts): the turn its front wheels ask for, as far as their grip allows
        // (it runs wide past it); wheels locked at speed slide. On its side it does not turn.
        if (rolled) {
          next.yawRate = 0;
          next.sideSpeed = 0;
          next.lateral = 0;
        } else {
          axleGrip(FRONT_AXLE, turn.front);
          axleGrip(REAR_AXLE, turn.rear);
          turn.speed = next.speed;
          stepSingleTrack(spec.handling, next, turn, dt);
          if (turn.wide) pushOnce(next.events, 'running-wide');
          next.lateral = turn.lateral;
          next.speed += turn.along * dt;
        }
        next.heading += next.yawRate * dt;
        // Its middle goes with the centre of mass, less the yaw's swing of the `load.along` between them.
        const across = next.sideSpeed - load.along * next.yawRate;
        const cos = Math.cos(next.heading);
        const sin = Math.sin(next.heading);
        next.x += (cos * next.speed - sin * across) * dt;
        next.z -= (sin * next.speed + cos * across) * dt;
        const metres = Math.abs(next.speed) * dt;
        next.odometer += metres;
        for (const wheel of AXLE_WHEELS)
          next.wheels[wheel].turned += next.wheels[wheel].spin * dt;

        // Parked: stopped and held by the brakes, the handbrake or the engine in gear against its compression, it stays put.
        const still =
          Math.abs(next.speed) < 0.05 &&
          AXLE_WHEELS.every(
            (w) => Math.abs(next.wheels[w].spin * radius) < 0.06,
          );
        if (still && !rolled) {
          // What must be held: the slope's pull less the clutch's drive (a clutch let in pulls it away).
          const driving = (coupled * ratio * spec.driveline) / radius;
          const need = Math.abs(
            (mass + towed) * GRAVITY * Math.sin(slope) - driving,
          );
          const rearGrip = REAR_AXLE.reduce(
            (s, w) => s + next.wheels[w].load * gripOf(w),
            0,
          );
          const allGrip = AXLE_WHEELS.reduce(
            (s, w) => s + next.wheels[w].load * gripOf(w),
            0,
          );
          const brakes = Math.min(
            allGrip,
            brakedWeight * spec.brakes.most * clamp(brakePedal, 0, 1),
          );
          const hand = setup.handbrake
            ? Math.min(rearGrip, brakedWeight * spec.brakes.hand)
            : 0;
          const drivenGrip = driven.reduce(
            (s, w) => s + next.wheels[w].load * gripOf(w),
            0,
          );
          const inGear =
            !running && grip > 0
              ? Math.min(
                  drivenGrip,
                  (Math.min(out.resistance, grip) *
                    Math.abs(ratio) *
                    spec.driveline) /
                    radius,
                )
              : 0;
          if (brakes + hand + inGear >= need) {
            next.speed = 0;
            next.accel = 0;
            for (const wheel of AXLE_WHEELS) next.wheels[wheel].spin = 0;
            if (!running && !out.cranking) next.engineSpin = 0;
          }
        }

        engine.after(frame, out, rpm, dt);
      }
      // A wheel come up against a face (the ground under it risen past where its foot was by more than it can roll
      // up: a ledge, an embankment's road edge): it stops there, put back where it was, with a little rebound, and the
      // body's heave, pitch and roll stop with it (it is not left riding up as if still driving on).
      if (world.heightAt) {
        const way = Math.hypot(next.x - car.x, next.z - car.z);
        const before = axleGround(spec, car, heightAt);
        const after = axleGround(spec, next, heightAt);
        const faced = AXLE_WHEELS.some(
          (wheel) =>
            after(wheel) >
            before(wheel) +
              next.wheels[wheel].hang +
              FACE_SHARE * radius +
              FACE_SLOPE * way,
        );
        if (faced) {
          const into = Math.abs(next.speed);
          if (into > FACE_GLANCE)
            next.events.push(`hit-bank:${(into * 3.6).toFixed(0)}`);
          next.x = car.x;
          next.z = car.z;
          next.heading = car.heading;
          next.speed =
            -Math.sign(next.speed) * Math.min(FACE_REBOUND, into * 0.1);
          for (const wheel of AXLE_WHEELS)
            next.wheels[wheel].spin = next.speed / radius;
          next.heaveRate = Math.min(0, next.heaveRate);
          next.pitchRate = 0;
          next.rollRate = 0;
        }
      }
      // Its acceleration over the whole step (what shifts its weight): each substep's alone is the tyres' chatter as a
      // spinning wheel grips and slips, which would throw the weight about and unload the driven wheels.
      next.accel = (next.speed - car.speed) / total;

      next.sideslip = sideslipOf(next);
      // Tipping: past the lateral acceleration its track and its weight's height allow, it rolls onto its outer side.
      if (
        !rolled &&
        Math.abs(next.lateral) > tipsPast(spec.track, height, next.roll)
      ) {
        next.rolled = next.lateral > 0 ? 1 : -1;
        next.events.push('rolled-over');
        engine.overturned(frame, next.rolled);
      }
      return { brakedFront, brakedRear };
    },
  };
}
