import {
  collide,
  crashRandom,
  noCrash,
  recordCrash,
  type CrashRecord,
} from './crash.js';
import { edgeHit, TYRE_SIZES } from './tyre.js';
import {
  BICYCLE_CRASH_SEATS,
  bicycleCrashBody,
  bicycleCrashSeats,
  takeBlow,
} from './vehicle/bicycle-crash.js';
import {
  ROADSTER_DEFINITION,
  rimRubs,
  roadsterDynamoDrag,
  roadsterLamp,
  type RoadsterInput,
  type RoadsterWorld,
} from './vehicle/bicycle-definition.js';
import {
  rimBraking,
  rimBrakeDecel,
  type BicycleBodyState,
  type BicycleRiding,
  type BicycleWheel as KitBicycleWheel,
} from './vehicle/kit/bicycle.js';
import type { RidingAssist } from './vehicle/kit/assist.js';
import { createVehicleStep } from './vehicle/kit/pipeline.js';
import {
  roadsterCentre,
  roadsterLoads,
  roadsterMass,
  type Passenger as RoadsterPassenger,
} from './vehicle/roadster-load.js';
import {
  DEVELOPMENT,
  ROADSTER,
  ROADSTER_BODY,
  ROADSTER_FLAT,
} from './vehicle/specs/roadster.js';
import type { TyreState } from './vehicle/tyres.js';
import { GRAVITY } from './plants.js';
import type { TyreGround } from './tyre.js';

/**
 * A 1980 Kerala roadster bicycle (a Hercules, Atlas or BSA, 22-inch men's
 * frame; its figures: vehicle/specs/roadster.ts) as a working machine, on the
 * vehicle kit (migrations plan phase 6): `stepBicycle` is the kit's pipeline
 * over its definition (vehicle/bicycle-definition.ts) on the bicycle body
 * (vehicle/kit/bicycle.ts). The rider's feet turn the cranks; the chain
 * carries their torque from the 44-tooth chainwheel to the 18-tooth
 * freewheel on the rear wheel, about 5.5 m a crank turn; it rolls against
 * its tyres' rolling resistance, the air, the slope and, with the lamp on,
 * the dynamo. Seated, a rider manages about an 8% climb; standing on the
 * pedals more; steeper, they get off and push. Stop pedalling and it
 * freewheels, the pawls ticking. Rod brakes rub the rims: fair dry, poor
 * wet on the chromed steel, and the rear locks into a skid on loose ground.
 * Ridden, the rider balances it above a walking pace and puts a foot down
 * to stop; let go, a riderless bicycle runs upright only in a narrow band
 * of speed (it steers itself into its lean), slower it wobbles and falls.
 * A passenger or a load on the carrier makes it heavier, harder uphill and
 * harder on the rear tyre and spokes. It fails as a bicycle does: punctures
 * and pinch flats (the tyre model), a chain off its sprocket or worn and
 * skipping, rusted if not oiled, a broken spoke throwing the wheel out of
 * true until it rubs the brake, a slack brake rod, a loose cotter pin
 * knocking until the crank comes off; a crash buckles the front wheel and
 * bends the fork. It wades a ford (the shared wading: its rims stay wet a
 * while after) and runs into the world's walls, trees and people (the kit's
 * strike). Pure, so it is unit-tested; the numbers are rounded and
 * unverified. Every name it always had is kept here.
 */

export { DEVELOPMENT, ROADSTER };
export {
  BICYCLE_CRASH_PARTS,
  BICYCLE_CRASH_SEATS,
  bicycleCrashBody,
  bicycleCrashSeats,
} from './vehicle/bicycle-crash.js';

export type BicycleWheel = KitBicycleWheel;
export type Passenger = RoadsterPassenger;
export type Riding = BicycleRiding;

/** Its tyre: the shared tyre state (vehicle/tyres.ts), so the Workshop's jobs and the shared look apply; its tread and ruin may be left out. */
export interface BicycleTyre extends Omit<TyreState, 'tread' | 'ruined'> {
  tread?: number;
  ruined?: boolean;
}

/** Its crash record (crash.ts: the rider and a passenger hurt or thrown off) is spread in; its motion the bicycle body's. */
export interface Bicycle extends BicycleBodyState, CrashRecord {
  tyres: Record<BicycleWheel, BicycleTyre>;
  /** Broken spokes and the rim's runout (m) on each wheel; the fork bent in a crash. */
  spokes: Record<BicycleWheel, number>;
  runout: Record<BicycleWheel, number>;
  forkBent: boolean;
  /** The chain: on its sprockets, snapped (a link broken), worn 0–1, rusty 0–1, oil left 0–1. */
  chainOn: boolean;
  chainBroken: boolean;
  chainWear: number;
  rust: number;
  oil: number;
  /** The cotter pin loose, and how far since it worked loose (m). */
  cotterLoose: number | undefined;
  /** Hub bearings' wear 0–1. */
  bearings: Record<BicycleWheel, number>;
  /** The lamp's brightness 0–1. */
  lamp: number;
  /** On the carrier (kg), and who else rides. */
  load: number;
  passenger: Passenger;
  /** Time on hire (s). */
  hired: number;
}

export interface BicycleControls {
  riding: Riding;
  /** The rider's pedalling (crank turns a minute; 0 to freewheel). */
  cadence: number;
  /** Each lever pulled 0–1: the right lever the front brake, the left the rear. */
  front: number;
  rear: number;
  /** Handlebar turned (rad, + to the left). */
  steer: number;
  dynamo: boolean;
  hiring: boolean;
  /** Walked back by the rider's feet astride it 0–1 (walk-back.ts; none if left out). */
  walkBack?: number;
  /** The Riding assist (vehicle/kit/assist.ts); absent rides it as `real`. */
  assist?: RidingAssist;
}

/** Its world: the ground, the slope and wetness; standing water (a ford) and what it can run into, if any. */
export type BicycleWorld = RoadsterWorld;

export type BicycleEvent =
  /** The freewheel's pawls clicking: how many clicks this step (a fraction at short steps). */
  | { kind: 'tick'; count: number }
  | { kind: 'skid' }
  | { kind: 'skip' }
  | { kind: 'snap' }
  | { kind: 'knock' }
  | { kind: 'crank-off' }
  | { kind: 'rub' }
  | { kind: 'fall' }
  | { kind: 'rim'; wheel: BicycleWheel };

export const IDLE_BICYCLE: BicycleControls = {
  riding: 'parked',
  cadence: 0,
  front: 0,
  rear: 0,
  steer: 0,
  dynamo: false,
  hiring: false,
};

export function newBicycle(x = 0, z = 0, heading = 0): Bicycle {
  const tyre = (): BicycleTyre => ({
    kPa: TYRE_SIZES.bicycle.working,
    leak: 'none',
    tread: 1,
    ruined: false,
  });
  return {
    speed: 0,
    x,
    z,
    heading,
    lean: 0,
    leanRate: 0,
    fallen: false,
    crank: 0,
    front: 0,
    rear: 0,
    rearSpin: 0,
    standDown: true,
    standing: false,
    tooSteep: false,
    tyres: { front: tyre(), rear: tyre() },
    spokes: { front: 0, rear: 0 },
    runout: { front: 0, rear: 0 },
    buckled: false,
    forkBent: false,
    chainOn: true,
    chainBroken: false,
    chainWear: 0,
    rust: 0,
    oil: 1,
    rodSlack: { front: false, rear: false },
    blocks: { front: 0, rear: 0 },
    cotterLoose: undefined,
    crankOff: false,
    bearings: { front: 0, rear: 0 },
    lamp: 0,
    load: 0,
    passenger: 'none',
    odometer: 0,
    hired: 0,
    events: [],
    clicks: 0,
    ...noCrash(BICYCLE_CRASH_SEATS.length),
  };
}

/** Everything that rolls (kg): the bicycle, who rides it, and the carrier's load. */
export const bicycleMass = (
  bike: Pick<Bicycle, 'load' | 'passenger'>,
  riding: Riding,
): number => roadsterMass(bike, riding);

/** The load (kg) on each tyre: the carrier's load and its passenger sit over the rear. */
export const wheelLoads = (
  bike: Pick<Bicycle, 'load' | 'passenger'>,
  riding: Riding,
): Record<BicycleWheel, number> => roadsterLoads(bike, riding);

/** Under this pressure (kPa) a tyre is flat: it rides on the rim. */
export const FLAT = ROADSTER_FLAT;

/** The lamp's brightness 0–1 at `speed`: the dynamo's voltage rises with speed; a filament glows by about its cube. */
export const lampBrightness = roadsterLamp;

/** The force (N) the dynamo drags at `speed`, lit. */
export const dynamoDrag = roadsterDynamoDrag;

/** The most deceleration (m/s²) each brake gives for its lever pulled, before the tyres' grip. */
export const brakeDecel = (
  bike: Pick<Bicycle, 'rodSlack' | 'blocks'>,
  front: number,
  rear: number,
  wetness: number,
): Record<BicycleWheel, number> =>
  rimBrakeDecel(ROADSTER_BODY, bike, front, rear, wetness);

/**
 * Braking on `ground`: each tyre grips as hard as the weight on it, and
 * braking throws the weight forward off the rear (a bicycle is tall for its
 * wheelbase), so a hard rear brake locks the wheel into a skid; a front
 * pulled past its grip slides out.
 */
export function braking(
  bike: Pick<Bicycle, 'rodSlack' | 'blocks' | 'load' | 'passenger'>,
  front: number,
  rear: number,
  ground: TyreGround,
  wetness: number,
  riding: Riding,
): { decel: number; skid: boolean; slide: boolean } {
  const { decel, skid, slide } = rimBraking(
    ROADSTER_BODY,
    bike,
    front,
    rear,
    ground,
    wetness,
    wheelLoads(bike, riding),
    roadsterCentre(riding),
  );
  return { decel, skid, slide };
}

/** Whether the rim rubs its brake blocks as it turns. */
export const rubs = (
  bike: Pick<Bicycle, 'runout'>,
  wheel: BicycleWheel,
): boolean => rimRubs(bike, wheel);

/** Seconds with the levers hard to stop from `speed` and the distance (m), dry or wet, on tar. */
export function bicycleStopping(
  speed: number,
  wetness: number,
): { seconds: number; metres: number } {
  const { decel } = braking(newBicycle(), 1, 1, 'tar', wetness, 'ridden');
  return { seconds: speed / decel, metres: (speed * speed) / (2 * decel) };
}

/** The steepest climb (rise over run) a rider can pedal, seated and standing, with this much rolling. */
export function steepestClimb(
  totalKg: number,
  rolling: number,
  standing: boolean,
  child = false,
): number {
  const torque =
    (standing ? ROADSTER.rider.standing : ROADSTER.rider.seated) *
    (child ? ROADSTER.child.share : 1);
  const force =
    (torque * (ROADSTER.sprocket / ROADSTER.chainwheel)) / ROADSTER.wheelRadius;
  const share = force / (totalKg * GRAVITY) - rolling;
  return Math.max(0, Math.tan(Math.asin(Math.min(1, Math.max(0, share)))));
}

/** Hire owed (rupees) for `seconds`, by the hour started. */
export const hireOwed = (seconds: number): number =>
  Math.max(0, Math.ceil(seconds / 3600 - 1e-9)) * ROADSTER.hire;

const step = createVehicleStep(ROADSTER_DEFINITION);

/** The kit's events of a frame as the bicycle's own (a wade's or a strike's have no kind here: they stay on `events`). */
function bicycleEvents(bike: Bicycle): BicycleEvent[] {
  const told: BicycleEvent[] = [];
  for (const event of bike.events) {
    if (event === 'tick') told.push({ kind: 'tick', count: bike.clicks });
    else if (event === 'rim:front' || event === 'rim:rear')
      told.push({
        kind: 'rim',
        wheel: event === 'rim:front' ? 'front' : 'rear',
      });
    else if (
      event === 'skid' ||
      event === 'skip' ||
      event === 'snap' ||
      event === 'knock' ||
      event === 'crank-off' ||
      event === 'rub' ||
      event === 'fall'
    )
      told.push({ kind: event });
  }
  return told;
}

/**
 * One step of the bicycle (one step of the whole of `seconds`: callers substep it). `random` (0–1) decides the chancy
 * things: a worn chain skipping or snapping. The kit's events (wading, a strike) stay on the bicycle's `events`.
 */
export function stepBicycle(
  bike: Bicycle,
  controls: BicycleControls,
  world: BicycleWorld,
  seconds: number,
  random: () => number = Math.random,
): { bike: Bicycle; events: BicycleEvent[] } {
  const ridden =
    controls.riding === 'ridden' || controls.riding === 'half-pedal';
  const input: RoadsterInput = {
    ...controls,
    seats: [ridden, ridden && bike.passenger !== 'none'],
    driver: ridden,
    load: bike.load,
    passenger: bike.passenger,
    random,
  };
  const next = step(bike, input, seconds, world);
  return { bike: next, events: bicycleEvents(next) };
}

/** The pothole or kerb edge (m) it hits at its speed: each tyre may pinch, an overloaded rear may break a spoke, a worn chain jumps off. */
export function hitEdge(
  bike: Bicycle,
  riding: Riding,
  edge: number,
  random: () => number = Math.random,
): {
  bike: Bicycle;
  pinched: BicycleWheel[];
  spoke: boolean;
  chainOff: boolean;
} {
  const next: Bicycle = {
    ...bike,
    tyres: { front: { ...bike.tyres.front }, rear: { ...bike.tyres.rear } },
    spokes: { ...bike.spokes },
    runout: { ...bike.runout },
  };
  const loads = wheelLoads(bike, riding);
  const pinched: BicycleWheel[] = [];
  let spoke = false;
  for (const wheel of ['front', 'rear'] as const) {
    const hit = edgeHit(
      next.tyres[wheel].kPa,
      loads[wheel],
      edge,
      Math.max(1, bike.speed),
      TYRE_SIZES.bicycle,
    );
    if (hit.pinch && next.tyres[wheel].leak === 'none') {
      next.tyres[wheel].leak = 'pinch';
      pinched.push(wheel);
    }
    // A hit past the tyre's give lands on the rim: a loaded wheel loses a spoke.
    if (
      hit.deflection > hit.travel &&
      loads[wheel] > 60 &&
      random() < Math.min(0.9, (loads[wheel] - 60) / 60)
    ) {
      next.spokes[wheel] += 1;
      next.runout[wheel] += ROADSTER.spoke.runout;
      spoke = true;
    }
  }
  const chainOff =
    next.chainOn &&
    !next.chainBroken &&
    next.chainWear > 0.45 &&
    random() < next.chainWear;
  if (chainOff) next.chainOn = false;
  return { bike: next, pinched, spoke, chainOff };
}

/**
 * It hits something solid (a wall, a cow, a parked cart) head on at its speed: the rider falls; harder, the front wheel
 * buckles, harder still the fork bends back (the same blow as its strike on the world's obstacles: bicycle-crash.ts).
 */
export function crashBicycle(
  bike: Bicycle,
  riding: Riding = 'ridden',
  what: 'wall' | 'tree' | 'person' | 'vehicle' = 'wall',
): {
  bike: Bicycle;
  fell: boolean;
  buckled: boolean;
  forkBent: boolean;
} {
  const v = Math.abs(bike.speed);
  // What the blow does (crash.ts): head-on at the front wheel; those on it thrown over the bars and hurt.
  const people = bicycleCrashSeats(bike, riding);
  const outcome = collide(
    bicycleCrashBody(bike, riding),
    {
      speed: v,
      // The front tyre's front, at the hub's height.
      along: 0.93,
      across: 0,
      height: 0.35,
      into: { along: -1, across: 0 },
      with: what,
      width: what === 'wall' ? 3 : 0.4,
      tall: what !== 'person',
    },
    people.seats,
    crashRandom(bike.crashes * 7919 + Math.round(bike.odometer * 97)),
  );
  const next: Bicycle = { ...bike };
  const record: CrashRecord = next;
  recordCrash(record, outcome, {
    with: what,
    kmh: v * 3.6,
    into: { along: -1, across: 0 },
    seats: people.index,
  });
  const taken = takeBlow(next, outcome, v);
  return { bike: next, ...taken };
}

/** Picked up after a fall (upright, still), or put on its stand. */
export const pickUp = (bike: Bicycle): Bicycle => ({
  ...bike,
  fallen: false,
  lean: 0,
  leanRate: 0,
  speed: 0,
});
