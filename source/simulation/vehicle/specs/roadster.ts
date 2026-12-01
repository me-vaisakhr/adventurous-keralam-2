import type { Footprint } from '../../contact/footprint.js';
import { TYRE_SIZES } from '../../tyre.js';
import type { BicycleSpec } from '../kit/bicycle.js';
import type { WadingSpec } from '../wading.js';
import type { WeatheringSpec } from '../weathering.js';

/**
 * A 1980 Kerala roadster bicycle (a Hercules, Atlas or BSA, 22-inch men's frame): its figures. The rider's feet turn
 * the cranks; the chain carries their torque from the 44-tooth chainwheel to the 18-tooth freewheel on the rear wheel,
 * about 5.5 m a crank turn. Rod brakes on chromed steel rims; two 28 × 1½ tyres; a dynamo lamp on the front fork; a
 * carrier over the rear wheel; a stand. Figures rounded and unverified.
 *
 * `ROADSTER` is its figures as they always were (bicycle.ts re-exports it); the rest are the same figures in the shapes
 * the vehicle kit's shared parts take (vehicle kit design §7, phase 6).
 */
export const ROADSTER = {
  /** The bicycle (kg); wheelbase and length (m). */
  mass: 20,
  wheelbase: 1.12,
  length: 1.85,
  wheelRadius: TYRE_SIZES.bicycle.diameter / 2,
  /** Teeth on the chainwheel and the freewheel's sprocket; the crank's length (m). */
  chainwheel: 44,
  sprocket: 18,
  crank: 0.17,
  /** The rider: weight (kg), the power held for a ride (W), the most crank torque seated and standing on the pedals (N·m), walking pace pushing it (m/s). */
  rider: { mass: 55, power: 180, seated: 55, standing: 92, walk: 1.1 },
  /** A child riding half pedal through the frame: their weight (kg), and their share of a grown rider's power and torque. */
  child: { mass: 30, share: 0.45, lean: 0.22 },
  /** Air drag: half the air's density × the upright rider's frontal area and drag coefficient (kg/m). */
  drag: 0.5 * 1.2 * 0.6,
  /** The chain's efficiency clean and oiled, and rusty. */
  efficiency: { clean: 0.97, rusty: 0.86 },
  /** Rod brakes, each lever hard: the deceleration each can give dry (share of g), and the share left wet on the chromed rims. */
  brakes: { front: 0.25, rear: 0.25, wet: 0.25 },
  /** The rear wheel's share of the weight; the centre of mass with a rider and alone (m). */
  rearShare: 0.62,
  centre: { ridden: 1.0, alone: 0.55 },
  /** Ridden, the rider balances it above this speed (m/s); a riderless one is upright between these. */
  balanceFrom: 1.4,
  selfStable: { from: 4.3, to: 6.5 },
  /** The dynamo: its lamp full at this speed (m/s), the lamp's power (W), the dynamo's efficiency. */
  dynamo: { full: 4.2, watts: 3, efficiency: 0.3 },
  /** The carrier's rated load (kg). */
  carrier: 25,
  /** Each broken spoke throws the rim this far out of true (m); past this it rubs the brake blocks. */
  spoke: { runout: 0.0012, rubs: 0.003 },
  /** Clicks of the freewheel's pawls a turn of the wheel against the cranks. */
  clicks: 24,
  /** The chain's life (km) oiled on tar; rust grows over this long wet and unoiled (s). */
  chainLife: 5000,
  rustsIn: 3 * 24 * 3600,
  /** A loose cotter pin lets the crank off after this far (m). */
  cotterOff: 2000,
  /** Hire at the cycle shop (rupees an hour; unverified). */
  hire: 0.5,
} as const;

/** Metres the bicycle goes for one turn of the cranks. */
export const DEVELOPMENT =
  2 *
  Math.PI *
  ROADSTER.wheelRadius *
  (ROADSTER.chainwheel / ROADSTER.sprocket);

/** Under this pressure (kPa) a tyre is flat: it rides on the rim. */
export const ROADSTER_FLAT = 40;

/** The roadster for the kit's bicycle body (kit/bicycle.ts): its wheels, gearing, brakes, balance and drag. */
export const ROADSTER_BODY: BicycleSpec = {
  wheelbase: ROADSTER.wheelbase,
  wheelRadius: ROADSTER.wheelRadius,
  chainwheel: ROADSTER.chainwheel,
  sprocket: ROADSTER.sprocket,
  tyre: TYRE_SIZES.bicycle,
  flat: ROADSTER_FLAT,
  wheelInertia: 2 * 0.12,
  drag: ROADSTER.drag,
  brakes: ROADSTER.brakes,
  centre: ROADSTER.centre,
  balanceFrom: ROADSTER.balanceFrom,
  selfStable: ROADSTER.selfStable,
  walk: ROADSTER.rider.walk,
  clicks: ROADSTER.clicks,
};

/**
 * Wading (wading.ts): the narrow tyre meets the water over its 4 cm; below the pedals' lowest (12 cm) only the wheels
 * do, above it the rider's feet and shins and the chainwheel push through it too, and water over the pedals wets the
 * rider's feet (the "floor"); there is no engine to drown (the intake out of reach); water over the rims' bottom wets
 * the rod brakes' blocks on the rims. Rounded, unverified.
 */
export const ROADSTER_WADING: WadingSpec = {
  tyreWidth: TYRE_SIZES.bicycle.width,
  wheelRadius: ROADSTER.wheelRadius,
  leading: 1,
  width: 0.25,
  floor: 0.12,
  sills: 0.12,
  intake: Number.POSITIVE_INFINITY,
  drums: 0.05,
  tyreCd: 0.4,
  bodyCd: 0.8,
  rolling: 0.03,
};

/**
 * How the roadster weathers (weathering.ts): open, its big thin wheels throwing mud up the mudguards, the chain guard,
 * the down tube and the rider's legs; dust on the frame; rain on all of it, the rider most. No glass. Rounded, set
 * against the renders.
 */
export const ROADSTER_WEATHERING: WeatheringSpec = {
  mud: {
    front: 0.05,
    sides: 0.04,
    rear: 0.06,
    roof: 0,
    lower: 0.1,
    wheels: 0.35,
    riders: 0.04,
  },
  dust: {
    front: 0.004,
    sides: 0.006,
    rear: 0.01,
    roof: 0,
    lower: 0.01,
    wheels: 0.02,
    riders: 0.004,
  },
  rain: {
    front: 0.9,
    sides: 0.9,
    rear: 0.9,
    roof: 0,
    lower: 0.6,
    wheels: 0.7,
    riders: 1,
  },
  panes: { screen: false, rear: false, sides: false },
  screenDust: 0,
  wipers: false,
};

/** The roadster seen from above (its wheels and its bar), measured from its model (contact/footprint.ts). */
export const ROADSTER_FOOTPRINT: Footprint = {
  outline: [
    [-0.92, -0.03],
    [0.05, -0.3],
    [0.92, -0.01],
    [0.92, 0.01],
    [0.05, 0.3],
    [-0.92, 0.03],
  ],
  bands: { bumper: 0.35, body: 0.85, roof: 1.03 },
};
