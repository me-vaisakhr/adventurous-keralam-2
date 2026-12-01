import { noCrash, type CrashReport, type Severity } from '../../crash.js';
import { intactBody, type BodyDamage } from '../../dents.js';
import { GRAVITY } from '../../plants.js';
import type { AutoClutch } from '../auto-clutch.js';
import { GAUGES_AT_REST, type Gauges } from '../gauges.js';
import type { StrikeWorld } from '../kit/crash.js';
import type { DieselWorked } from '../kit/diesel-engine.js';
import {
  axleFigures,
  axleTyreSag,
  axleWheelPlace,
  settleAxles,
  spinningAxleWheels,
  tipsPast,
  tyresOn,
  type AxleWheel,
  type AxleWheelState,
  type FourWheelDriveWorld,
} from '../kit/four-wheel-drive.js';
import {
  heavyIdle,
  heavyInput,
  heavyWheels,
  stepHeavy,
  type HeavyControls,
  type HeavyStepping,
} from '../kit/heavy.js';
import { payload, type Payload } from '../kit/payload.js';
import { createVehicleStep } from '../kit/pipeline.js';
import type { Obstacle } from '../obstacles.js';
import {
  LORRY_1210SE,
  LORRY_BODY,
  lorryBase,
  type LorryBodyKind,
} from '../specs/lorry-1210se.js';
import { TATA_1210, type Tata1210Gear } from '../specs/tata-1210.js';
import {
  LORRY_DEFINITION,
  LORRY_MAX_FRAME,
  type LorryTypes,
} from './definition.js';
import { lorryAboard } from './aboard.js';
import {
  deckPieces,
  slideLoads,
  type DeckLoad,
  type DeckPiece,
  type DeckPush,
  type LoadShift,
} from './loads.js';

/**
 * The 1980s Tata 1210 SE lorry (specs/lorry-1210se.ts on the shared 1210 chassis, specs/tata-1210.ts): its state, its
 * controls, `newLorry` and `stepLorry`, the kit's pipeline over `LORRY_DEFINITION`. What it carries (`loads`, soaked by
 * `soak` when the tarpaulin is off) is its weight and its weight's centre each frame (`lorryPayload`): heavier, it pulls
 * away slower, climbs slower, stops longer, sits lower, and with a high load tips sooner. Its loads move on the deck
 * (`shifts`, loads.ts `slideLoads`): braking, cornering and slopes slide or slump them until the headboard, a side, the
 * tailgate, the load beside or a rope stops them, and the moved weight is its weight's centre the next frame.
 */

export type LorryGear = Tata1210Gear;
export type LorryWheelState = AxleWheelState;

export interface Lorry extends DieselWorked {
  wheels: Record<AxleWheel, LorryWheelState>;
  gear: LorryGear;
  auto: AutoClutch;
  autoReason: string;
  /** Its body's dents and which body it has, the people in the cab (0–3; 0: no driver), what is on the deck (dry kg), the tarpaulin over it, how soaked the load is 0–1. */
  body: BodyDamage;
  bodyKind: LorryBodyKind;
  people: number;
  loads: DeckLoad[];
  /** How far each load (by its index in `loads`) has moved on the deck and how fast it slides; one missing is unshifted. */
  shifts: LoadShift[];
  tarpaulin: boolean;
  soak: number;
  /** Its weight with all aboard, as the frame began (kit/payload.ts). */
  load: Payload;
  damage: number;
  odometer: number;
  injuries: Severity[];
  thrown: boolean[];
  crash: CrashReport | undefined;
  crashes: number;
  gauges: Gauges;
  shakePhase: number;
}

export type LorryControls = HeavyControls<LorryGear>;

export const LORRY_IDLE: LorryControls = heavyIdle<LorryGear>('N');

export interface LorryWorld extends FourWheelDriveWorld, StrikeWorld {
  obstacles: readonly Obstacle[];
}

const FIGURES = axleFigures(LORRY_BODY);
const LEVEL = () => 0;

/** What it carries now: the deck's loads as pieces (soaked as they are), each where it has moved to on the deck. */
export const lorryDeckPieces = (
  lorry: Pick<Lorry, 'loads' | 'soak'> & Partial<Pick<Lorry, 'shifts'>>,
): DeckPiece[] => deckPieces(lorry.loads, lorry.soak, lorry.shifts).pieces;

/** Its weight and where it acts with its body, the cab's people and the deck's loads (soaked and moved as they are). */
export function lorryPayload(
  lorry: Pick<Lorry, 'bodyKind' | 'people' | 'thrown' | 'loads' | 'soak'> &
    Partial<Pick<Lorry, 'shifts'>>,
): Payload {
  return payloadWith(lorry, lorryDeckPieces(lorry));
}

/** Its weight with the cab's people and these `pieces` on the deck. */
function payloadWith(
  lorry: Pick<Lorry, 'bodyKind' | 'people' | 'thrown'>,
  pieces: readonly DeckPiece[],
): Payload {
  const filled = lorryAboard(lorry);
  const people = LORRY_1210SE.seats
    .filter((_, k) => filled[k])
    .map((place) => ({ kg: LORRY_1210SE.person, ...place }));
  return payload(lorryBase(lorry.bodyKind), [...people, ...pieces]);
}

/**
 * The push on what lies on its deck, per kg (m/s²): its acceleration reversed (braking, `accel` −, pushes ahead; a turn
 * left, `lateral` +, pushes right, outward) and gravity's share along its tilt: the hill's `grade` (+ uphill) and its
 * pitch on its springs (+ nose up) push it back, its roll (+ leaning left) pushes it left.
 */
export const lorryDeckPush = (
  lorry: Pick<Lorry, 'accel' | 'lateral' | 'pitch' | 'roll'>,
  grade: number,
): DeckPush => ({
  along: -lorry.accel - GRAVITY * Math.sin(Math.atan(grade) + lorry.pitch),
  across: lorry.lateral - GRAVITY * Math.sin(lorry.roll),
});

export function newLorry(
  x = 0,
  z = 0,
  heading = 0,
  bodyKind: LorryBodyKind = 'drop-side',
): Lorry {
  const lorry: Lorry = {
    x,
    z,
    heading,
    speed: 0,
    accel: 0,
    yawRate: 0,
    lateral: 0,
    sideSpeed: 0,
    sideslip: 0,
    steered: 0,
    heave: 0,
    pitch: 0,
    roll: 0,
    heaveRate: 0,
    pitchRate: 0,
    rollRate: 0,
    rolled: 0,
    wheels: heavyWheels(TATA_1210.tyre.working),
    engine: 'stopped',
    engineSpin: 0,
    runningFor: 0,
    stoppedFor: 60,
    glow: 0,
    coolant: 30,
    fuel: TATA_1210.tank,
    charge: TATA_1210.battery.capacity * 0.9,
    wear: 0,
    airlocked: false,
    gear: 'N',
    auto: { dip: 0, engaged: false, moving: 0, reason: undefined },
    autoReason: '',
    body: intactBody(),
    bodyKind,
    people: 1,
    loads: [],
    shifts: [],
    tarpaulin: false,
    soak: 0,
    load: payload(lorryBase(bodyKind), []),
    damage: 0,
    events: [],
    odometer: 0,
    ...noCrash(LORRY_1210SE.seats.length),
    gauges: { ...GAUGES_AT_REST },
    shakePhase: 0,
  };
  return settleLorry(lorry);
}

/** Settled on its springs over the ground under each wheel, with what it carries now. */
export function settleLorry(
  lorry: Lorry,
  ground: (wheel: AxleWheel) => number = LEVEL,
): Lorry {
  const next: Lorry = {
    ...lorry,
    wheels: { ...lorry.wheels },
    load: lorryPayload(lorry),
  };
  settleAxles(FIGURES, next, next.load, ground);
  return next;
}

/**
 * How much lower than when pumped a wheel's hub sits on its tyres at `kPa` carrying `load` (N): a twin rear wheel's
 * two tyres each take half (the body settles with it as it rides).
 */
export const lorryTyreSag = (
  wheel: AxleWheel,
  kPa: number,
  load: number,
): number => axleTyreSag(FIGURES, kPa, load, tyresOn(LORRY_BODY, wheel));

/**
 * The lateral acceleration (m/s²) past which it tips: the track's half over its weight's height, less what the body's
 * lean on its springs (rad) has carried the weight out toward the outer wheels.
 */
export const lorryTippingLateral = (height: number, roll = 0): number =>
  tipsPast(LORRY_1210SE.track, height, roll);

/** A wheel spinning while its ground goes by far slower: what spins (for the readout and the mud). */
export const lorrySpinning = (lorry: Lorry): AxleWheel[] =>
  spinningAxleWheels(LORRY_BODY, lorry);

/** Where a wheel is on the ground (m), the lorry standing where it is. */
export const lorryWheelPlace = (
  lorry: Pick<Lorry, 'x' | 'z' | 'heading'>,
  wheel: AxleWheel,
): { x: number; z: number } => axleWheelPlace(LORRY_BODY, lorry, wheel);

const STEPPING: HeavyStepping<LorryTypes> = {
  figures: FIGURES,
  step: createVehicleStep(LORRY_DEFINITION),
  maxFrame: LORRY_MAX_FRAME,
};

/**
 * One step of `seconds`: the controls in, the lorry out, its weight where its loads lay as the frame began; then its
 * loads moved on the deck by how the body moved. A frame of no time only rides its springs for none.
 */
export function stepLorry(
  lorry: Lorry,
  controls: LorryControls,
  seconds: number,
  world: LorryWorld,
): Lorry {
  const deck = deckPieces(lorry.loads, lorry.soak, lorry.shifts);
  const next = stepHeavy(
    STEPPING,
    lorry,
    heavyInput(controls, lorryAboard(lorry), payloadWith(lorry, deck.pieces)),
    seconds,
    world,
  );
  // The step's own copy: the loads' moves for as long as the body was stepped (its longest frame at most).
  next.shifts = slideLoads(
    lorry.loads,
    deck.runs,
    lorry.shifts,
    lorryDeckPush(next, world.grade),
    Math.min(Math.max(0, seconds), LORRY_MAX_FRAME),
  );
  return next;
}
