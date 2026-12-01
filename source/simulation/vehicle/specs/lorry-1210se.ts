import type { Footprint } from '../../contact/footprint.js';
import type { CrashPart } from '../../crash.js';
import type { AxleWheel, FourWheelDriveSpec } from '../kit/four-wheel-drive.js';
import type { PayloadBase } from '../kit/payload.js';
import type { WadingSpec } from '../wading.js';
import { TATA_1210, TATA_1210_HANDLING } from './tata-1210.js';

/**
 * The 1980s Tata 1210 SE lorry on the 1210 chassis (specs/tata-1210.ts), bonneted as the user's photos show it (the
 * engine under a rounded bonnet ahead of the cab, the cab behind the front axle; record "The front look"), a wooden
 * drop-side body (default) or a steel tipper. Lengths are from the wheelbase's middle (+ ahead), heights from the
 * ground. Sources and confidence: art/records/m11-lorry.md; rounded, unverified where it says so.
 */
export type LorryBodyKind = 'drop-side' | 'tipper';

export const LORRY_1210SE = {
  /** The chassis and cab (kg), each body's own mass (kg), the rated gross weight (kg), a person (kg). */
  chassis: TATA_1210.chassisCab,
  bodies: { 'drop-side': 800, tipper: 1500 } satisfies Record<
    LorryBodyKind,
    number
  >,
  ratedGross: TATA_1210.ratedGross,
  person: 60,
  /**
   * Overall length (the bumper 1.15 m ahead of the front axle to the tailgate), width, the cab roof's height (the
   * photos' scale, record "The front look"; the name board stands 0.4 m over it); wheelbase; the track (front and twin
   * rear alike, m).
   */
  length: 6.85,
  width: 2.44,
  height: 2.5,
  wheelbase: 4.2,
  track: 1.85,
  /**
   * The chassis-cab's own weight's centre (the engine under the bonnet over the front axle, the cab behind it) and
   * each body's, the deck's middle (m).
   */
  centre: { along: 0.85, height: 0.95 },
  bodyCentre: { along: -1.9, height: 1.45 },
  /**
   * The deck: its front edge (a hand's width behind the cab's back at -0.1, the cab 1.65 m long) and rear edge along
   * (3.4 m long, the user's choice 2026-11-07: its tail where it was before the cab got its length back), its width
   * outside its sides (the lorry's own 2.44, the user's choice 2026-11-07; the cab is 2.14), its boards' thickness, its
   * floor's height, its sides' height (m). A load balanced on it lies 0.2 m ahead of the rear axle (record).
   */
  deck: {
    front: -0.2,
    rear: -3.6,
    width: 2.44,
    board: 0.05,
    floor: 1.3,
    sides: 0.75,
  },
  /** Air drag, coefficient × frontal area (m²): the cab's. */
  drag: 5.6,
  /** The cab's seats: driver (right), middle, cleaner (left), their weights' places (m). */
  seats: [
    { along: 0.9, across: 0.6, height: 1.65 },
    { along: 0.9, across: 0, height: 1.65 },
    { along: 0.9, across: -0.6, height: 1.65 },
  ],
} as const;

/** The deck's width inside its sides, where the loads lie (m). */
export const LORRY_DECK_INSIDE: number =
  LORRY_1210SE.deck.width - 2 * LORRY_1210SE.deck.board;

/** Its kerb (kg) and its own weight's centre with a body on (m). */
export function lorryKerb(body: LorryBodyKind): {
  kerb: number;
  centre: { along: number; height: number };
} {
  const b = LORRY_1210SE.bodies[body];
  const kerb = LORRY_1210SE.chassis + b;
  const mix = (chassis: number, own: number) =>
    (LORRY_1210SE.chassis * chassis + b * own) / kerb;
  return {
    kerb,
    centre: {
      along: mix(LORRY_1210SE.centre.along, LORRY_1210SE.bodyCentre.along),
      height: mix(LORRY_1210SE.centre.height, LORRY_1210SE.bodyCentre.height),
    },
  };
}

/** Its payload base (kit/payload.ts) with a body on. */
export const lorryBase = (body: LorryBodyKind): PayloadBase => ({
  ...lorryKerb(body),
  wheelbase: LORRY_1210SE.wheelbase,
  ratedGross: LORRY_1210SE.ratedGross,
});

/** What it may carry with a body on (kg): the rated gross less the kerb and a driver. */
export const ratedPayload = (body: LorryBodyKind): number =>
  LORRY_1210SE.ratedGross - lorryKerb(body).kerb - LORRY_1210SE.person;

const WHEEL_AT: Readonly<Record<AxleWheel, { along: number; across: number }>> =
  {
    FL: { along: LORRY_1210SE.wheelbase / 2, across: -LORRY_1210SE.track / 2 },
    FR: { along: LORRY_1210SE.wheelbase / 2, across: LORRY_1210SE.track / 2 },
    RL: { along: -LORRY_1210SE.wheelbase / 2, across: -LORRY_1210SE.track / 2 },
    RR: { along: -LORRY_1210SE.wheelbase / 2, across: LORRY_1210SE.track / 2 },
  };

/**
 * The four-wheel-drive body's figures with the drop-side body (kit/four-wheel-drive.ts); twin rear tyres. The tipper
 * uses these too: its springs' rest is the drop-side's, so its 700 kg more reads as load sag (recorded, not fixed).
 */
export const LORRY_BODY: FourWheelDriveSpec = {
  kerb: lorryKerb('drop-side').kerb,
  centre: lorryKerb('drop-side').centre,
  wheelbase: LORRY_1210SE.wheelbase,
  track: LORRY_1210SE.track,
  wheelRadius: TATA_1210.wheelRadius,
  wheelAt: WHEEL_AT,
  tyre: TATA_1210.tyre,
  tyreSlip: 0.12,
  twinRear: true,
  unsprung: TATA_1210.unsprung,
  springs: TATA_1210.springs,
  gyration: { pitch: 1.6, roll: 0.75 },
  handling: TATA_1210_HANDLING,
  clutch: TATA_1210.clutch,
  driveline: TATA_1210.driveline,
  wheelInertia: TATA_1210.wheelInertia,
  brakes: { ...TATA_1210.brakes, sizedFor: LORRY_1210SE.ratedGross },
  flat: { below: 150, grip: 0.55, rolling: 0.03 },
  ruinedGrip: 0.7,
  bentRolling: 0.02,
  towed: { moving: 0.9, rolling: 0.02 },
  scrape: 0.6,
};

/**
 * How deep it wades (wading.ts): its 9.00-20 tyres; below about 0.3 m only they meet the water, above it the axles,
 * springs and frame across its width; the cab floor about 1.1 m; the air cleaner's mouth high behind the cab about
 * 1.3 m; the drums 0.35 m. Rounded, unverified.
 */
export const LORRY_WADING: WadingSpec = {
  tyreWidth: TATA_1210.tyre.width * 2,
  wheelRadius: TATA_1210.wheelRadius,
  leading: 2,
  width: LORRY_1210SE.width,
  floor: 0.3,
  sills: 1.1,
  intake: 1.3,
  drums: 0.35,
  tyreCd: 0.9,
  bodyCd: 1.2,
  rolling: 0.03,
};

/** The lorry for crash.ts: the parts that break where they are (m from the wheelbase's middle). */
export const LORRY_CRASH_PARTS: readonly CrashPart[] = [
  {
    id: 'headlamp-left',
    along: 3.0,
    across: -0.86,
    height: 1.08,
    reach: 0.15,
    breaks: 2.5,
  },
  {
    id: 'headlamp-right',
    along: 3.0,
    across: 0.86,
    height: 1.08,
    reach: 0.15,
    breaks: 2.5,
  },
  { id: 'radiator', along: 2.9, across: 0, height: 1.1, reach: 0.5, breaks: 5 },
  {
    id: 'steering',
    along: 2.4,
    across: 0.5,
    height: 0.75,
    reach: 0.6,
    breaks: 8,
  },
  {
    id: 'wheel-FL',
    along: 2.1,
    across: -0.95,
    height: 0.48,
    reach: 0.35,
    breaks: 6,
  },
  {
    id: 'wheel-FR',
    along: 2.1,
    across: 0.95,
    height: 0.48,
    reach: 0.35,
    breaks: 6,
  },
  {
    id: 'wheel-RL',
    along: -2.1,
    across: -1.1,
    height: 0.48,
    reach: 0.4,
    breaks: 7,
  },
  {
    id: 'wheel-RR',
    along: -2.1,
    across: 1.1,
    height: 0.48,
    reach: 0.4,
    breaks: 7,
  },
  {
    id: 'fuel-filler',
    along: -1.0,
    across: -0.95,
    height: 0.97,
    reach: 0.25,
    breaks: 6,
  },
  {
    id: 'tail-lamp-left',
    along: -3.55,
    across: -1.1,
    height: 1.1,
    reach: 0.1,
    breaks: 2.5,
  },
  {
    id: 'tail-lamp-right',
    along: -3.55,
    across: 1.1,
    height: 1.1,
    reach: 0.1,
    breaks: 2.5,
  },
  {
    id: 'tailgate',
    along: -3.6,
    across: 0,
    height: 1.6,
    reach: 0.9,
    breaks: 7,
  },
];

/**
 * Seen from above: the deck's box, narrowing past the mudguards to the bumper (contact/footprint.ts); its top the name
 * board over the cab (2.9 m, 0.4 m over the roof), the bumper's top 0.65 m.
 */
export const LORRY_FOOTPRINT: Footprint = {
  outline: [
    [-3.6, -1.22],
    [2.9, -1.22],
    [3.25, -1.12],
    [3.25, 1.12],
    [2.9, 1.22],
    [-3.6, 1.22],
  ],
  bands: { bumper: 0.65, body: 1.3, roof: 2.9 },
};
