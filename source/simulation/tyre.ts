import { GRAVITY } from './plants.js';

/**
 * The tyres of a 1980 road (TYRE_SIZES: a bicycle's, a scooter's, a
 * motorcycle's, an autorickshaw's, the Ambassador's, a bus's), each with
 * an inner tube; every function takes the size (the car's by default).
 * A tyre (here the car's crossply 5.90-15):
 * how it squashes under its share of the car (the contact patch carries
 * the load at the air pressure, the carcass a little more), how fast air
 * leaks and a foot pump puts it back, how hard it grips and rolls on each
 * village surface, wet or dry, new or bald, how far a car on it stops, and
 * the speed it skims on standing water (Horne's rule). A scrapped tyre
 * rolled by a child stays up while it is fast enough, then wobbles, curves
 * and falls. Pure, so it is unit-tested; the values are rounded and
 * unverified.
 */

/** One kind of tyre: its size and how it is used. */
export interface TyreSize {
  id: TyreKind;
  /** What it is, and what runs on it. */
  name: string;
  vehicle: string;
  /** Across (m), its section's width (m), and the rim's radius (m). */
  diameter: number;
  width: number;
  rim: number;
  /** The air inside (m³), and its working pressure (kPa above the air). */
  air: number;
  working: number;
  /** The load on one tyre (kg) as the vehicle is usually used, and the tyre alone (kg). */
  load: number;
  mass: number;
  /** What the carcass and sidewalls carry by themselves (kPa-equivalent): a flat still stands, squashed. */
  carcass: number;
  /** Vertical stiffness per kPa of pressure plus carcass (N/m per kPa). */
  springiness: number;
  /** Tread depth new (m), and how far it lasts (km). */
  tread: number;
  life: number;
  /** Its pump's stroke (m³ of air at the open air's pressure): a hand pump for a cycle, a foot pump for the rest. */
  stroke: number;
  atmosphere: number;
  /** Its tread: a cycle's fine ribs, a scooter's or car's ribs, a motorcycle's blocks, a bus's deep lugs. */
  pattern: 'roadster' | 'rib' | 'block' | 'lug';
}

export type TyreKind =
  | 'bicycle'
  | 'scooter'
  | 'motorcycle'
  | 'autorickshaw'
  | 'car'
  | 'jeep'
  | 'bus';

/**
 * The tyres of a 1980 Kerala road, from their size markings: a section's
 * width, about as tall as it is wide (a crossply's), on the rim size.
 * Rounded and unverified: pressures, loads and lives must be checked
 * against period makers' tables (Dunlop, MRF, Ceat) before use.
 */
export const TYRE_SIZES: Readonly<Record<TyreKind, TyreSize>> = {
  bicycle: {
    id: 'bicycle',
    name: '28 × 1½ roadster',
    vehicle: 'Hercules or Atlas bicycle',
    diameter: 0.711,
    width: 0.04,
    rim: 0.3175,
    air: 0.0024,
    working: 280,
    load: 50,
    mass: 0.9,
    carcass: 15,
    springiness: 278,
    tread: 0.003,
    life: 4000,
    stroke: 0.00015,
    atmosphere: 101,
    pattern: 'roadster',
  },
  scooter: {
    id: 'scooter',
    name: '3.50-10',
    vehicle: 'Bajaj or Lambretta scooter',
    diameter: 0.432,
    width: 0.089,
    rim: 0.127,
    air: 0.0067,
    working: 150,
    load: 130,
    mass: 3.2,
    carcass: 20,
    springiness: 500,
    tread: 0.005,
    life: 15000,
    stroke: 0.0003,
    atmosphere: 101,
    pattern: 'rib',
  },
  motorcycle: {
    id: 'motorcycle',
    name: '3.50-19 rear',
    vehicle: 'Rajdoot, Yezdi or Enfield motorcycle',
    diameter: 0.66,
    width: 0.089,
    rim: 0.241,
    air: 0.0112,
    working: 195,
    load: 110,
    mass: 4.5,
    carcass: 20,
    springiness: 420,
    tread: 0.006,
    life: 15000,
    stroke: 0.0003,
    atmosphere: 101,
    pattern: 'block',
  },
  autorickshaw: {
    id: 'autorickshaw',
    name: '4.00-8',
    vehicle: 'Bajaj autorickshaw',
    diameter: 0.407,
    width: 0.102,
    rim: 0.1016,
    air: 0.0078,
    working: 240,
    load: 210,
    mass: 4,
    carcass: 25,
    springiness: 430,
    tread: 0.006,
    life: 20000,
    stroke: 0.0003,
    atmosphere: 101,
    pattern: 'rib',
  },
  car: {
    id: 'car',
    name: '5.90-15',
    vehicle: 'Hindustan Ambassador',
    // A 5.90-inch section, 92% as tall as wide, on a 15-inch rim (art/source/vehicles/build_ambassador_wheel.py).
    diameter: 0.657,
    width: 0.15,
    rim: 0.1905,
    air: 0.025,
    working: 165,
    load: 300,
    mass: 9,
    carcass: 35,
    springiness: 750,
    tread: 0.008,
    life: 40000,
    stroke: 0.0003,
    atmosphere: 101,
    pattern: 'rib',
  },
  jeep: {
    id: 'jeep',
    name: '7.00-16 (lug)',
    vehicle: 'Mahindra jeep',
    // A 7.00-inch section about 92% as tall as wide on a 16-inch rim (fitted on hill jeeps in place of the
    // 6.00-16; unverified); a lug tread for the estates' tracks.
    diameter: 0.734,
    width: 0.178,
    rim: 0.2032,
    air: 0.03,
    working: 193,
    load: 475,
    mass: 15,
    carcass: 45,
    springiness: 800,
    tread: 0.011,
    life: 30000,
    stroke: 0.0003,
    atmosphere: 101,
    pattern: 'lug',
  },
  bus: {
    id: 'bus',
    name: '9.00-20 (12 ply)',
    vehicle: 'Tata bus or lorry',
    diameter: 0.966,
    width: 0.229,
    rim: 0.254,
    air: 0.095,
    working: 620,
    load: 2000,
    mass: 45,
    carcass: 100,
    springiness: 908,
    tread: 0.014,
    life: 60000,
    stroke: 0.0003,
    atmosphere: 101,
    pattern: 'lug',
  },
};
export const TYRE_KINDS: readonly TyreKind[] = [
  'bicycle',
  'scooter',
  'motorcycle',
  'autorickshaw',
  'car',
  'jeep',
  'bus',
];

/** The Ambassador's tyre, as the car and the rest of the code know it (`quarter` is its load: a quarter of the car). */
export const CAR_TYRE = {
  ...TYRE_SIZES.car,
  quarter: TYRE_SIZES.car.load,
} as const;

export type TyreGround = 'tar' | 'laterite' | 'mud' | 'grass';

/** Peak grip dry and wet, and rolling resistance, on each ground. */
export const TYRE_GROUND: Readonly<
  Record<TyreGround, { dry: number; wet: number; rolling: number }>
> = {
  tar: { dry: 0.8, wet: 0.5, rolling: 0.015 },
  laterite: { dry: 0.6, wet: 0.4, rolling: 0.03 },
  mud: { dry: 0.45, wet: 0.25, rolling: 0.12 },
  grass: { dry: 0.5, wet: 0.3, rolling: 0.07 },
};

/** How a hole lets air out: the time (s) for the pressure to fall to a third. */
export const LEAKS = {
  none: Number.POSITIVE_INFINITY,
  slow: 7 * 24 * 3600,
  nail: 240,
  /** A pinch flat's two small slits ("snake bite"). */
  pinch: 60,
  gash: 6,
  /** A blow-out or a torn valve: gone in a moment. */
  burst: 0.3,
} as const;
export type Leak = keyof typeof LEAKS;

/** The patch of tread on the ground under `loadKg` at `kPa`: its area (m²), length (m), and how far the tyre squashes (m). */
export function contactPatch(
  loadKg: number,
  kPa: number,
  size: TyreSize = CAR_TYRE,
): { area: number; length: number; squash: number } {
  // A tyre is a spring: stiffer the harder it is pumped, the carcass adding its own (about 150 kN/m for the car's at 24 psi).
  const stiffness = size.springiness * (Math.max(0, kPa) + size.carcass);
  const radius = size.diameter / 2;
  // Flat, it settles on its own folded rubber: the rim stays a fifth of the section off the road.
  const most = (radius - size.rim) * 0.78;
  const squash = Math.min(most, (Math.max(0, loadKg) * GRAVITY) / stiffness);
  // The tread flattens along a chord of the squashed circle (shorter than the bare chord: the belt resists).
  const length =
    1.3 * Math.sqrt(Math.max(0, 2 * radius * squash - squash * squash));
  return { area: length * size.width * 0.75, length, squash };
}

/** Pressure (kPa) after `seconds` with a hole: a small tyre's little air goes sooner through the same hole. */
export function leakDown(
  kPa: number,
  seconds: number,
  leak: Leak,
  size: TyreSize = CAR_TYRE,
): number {
  const tau = LEAKS[leak] * (size.air / CAR_TYRE.air);
  if (!Number.isFinite(tau)) return kPa;
  return Math.max(0, kPa * Math.exp(-Math.max(0, seconds) / tau));
}

/** Pressure (kPa) after one foot-pump stroke: the stroke's air squeezed into the tyre. */
export function pumpStroke(kPa: number, size: TyreSize = CAR_TYRE): number {
  const added = (size.stroke * size.atmosphere) / size.air;
  return Math.max(0, kPa) + added;
}

/** Grip on `ground`, `wetness` 0–1, `tread` left 0–1 (a bald tyre loses most of its wet grip). */
export function tyreGrip(
  ground: TyreGround,
  wetness: number,
  tread: number,
): number {
  const { dry, wet } = TYRE_GROUND[ground];
  const soaked = Math.min(1, Math.max(0, wetness));
  const left = Math.min(1, Math.max(0, tread));
  const wetGrip = wet * (0.55 + 0.45 * left);
  return dry + (wetGrip - dry) * soaked;
}

/** Rolling resistance on `ground` at `kPa`: a soft tyre drags more. */
export function rollingResistance(
  ground: TyreGround,
  kPa: number,
  size: TyreSize = CAR_TYRE,
): number {
  const soft = Math.sqrt(size.working / Math.max(20, kPa));
  return TYRE_GROUND[ground].rolling * soft;
}

/** How far (m) a car braking hard from `speed` m/s stops, wheels at the grip limit. */
export function stoppingDistance(speed: number, grip: number): number {
  return (speed * speed) / (2 * Math.max(0.05, grip) * GRAVITY);
}

/** Horne's rule: the speed (m/s) a tyre at `kPa` skims on standing water; bald, it goes sooner. */
export function aquaplaneSpeed(kPa: number, tread: number): number {
  const kmh =
    6.36 *
    Math.sqrt(Math.max(0, kPa)) *
    (0.7 + 0.3 * Math.min(1, Math.max(0, tread)));
  return kmh / 3.6;
}

/** A rolled tyre is self-righting above this speed (m/s): it steers into its lean. */
export function hoopStableSpeed(
  radius: number = CAR_TYRE.diameter / 2,
): number {
  return 0.75 * Math.sqrt(GRAVITY * radius);
}

export interface Hoop {
  /** Speed along the ground (m/s), lean off upright (rad, + to the left), and its heading (rad). */
  speed: number;
  lean: number;
  leanRate: number;
  heading: number;
  fallen: boolean;
}

/**
 * One step of a rolled tyre: rolling resistance slows it; above its stable
 * speed its gyroscopic steering pulls the lean back up, below it the lean
 * grows; it turns toward its lean (a tighter turn the slower and the more
 * leaned); past about 70° it falls.
 */
export function stepHoop(
  hoop: Hoop,
  seconds: number,
  rolling: number,
  radius: number = CAR_TYRE.diameter / 2,
): Hoop {
  if (hoop.fallen) return hoop;
  const dt = Math.max(0, seconds);
  const speed = Math.max(0, hoop.speed - rolling * GRAVITY * dt * 1.5);
  const stable = hoopStableSpeed(radius);
  // Gravity tips it; its spin's steering rights it, more the faster it goes.
  const righting = (speed / stable) ** 2;
  const accel =
    (GRAVITY / radius) * (Math.sin(hoop.lean) * (1 - righting)) -
    2.5 * hoop.leanRate;
  const leanRate = hoop.leanRate + accel * dt;
  const lean = hoop.lean + leanRate * dt;
  const turn =
    speed > 0.05
      ? (GRAVITY * Math.tan(Math.max(-1.2, Math.min(1.2, lean)))) /
        Math.max(0.3, speed)
      : 0;
  const fallen = Math.abs(lean) > 1.2 || speed === 0;
  return {
    speed: fallen ? 0 : speed,
    lean: fallen ? Math.sign(lean || 1) * (Math.PI / 2) : lean,
    leanRate: fallen ? 0 : leanRate,
    heading: hoop.heading + turn * dt * 0.15,
    fallen,
  };
}

/** The section's height (m): rim to tread. */
export const sectionHeight = (size: TyreSize = CAR_TYRE): number =>
  size.diameter / 2 - size.rim;
/** The car tyre's section height (m). */
export const SECTION_HEIGHT = sectionHeight();

/**
 * The rim's flange (m): how far it stands proud of the bead seat (`rim`). Once the rubber under it is ground away it
 * is what meets the road. About a ninth of the section (17 mm on the car's 15-inch rim; unverified).
 */
export const rimFlange = (size: TyreSize = CAR_TYRE): number =>
  sectionHeight(size) * 0.11;

/**
 * Hub to road (m) under `loadKg` at `kPa`: the tyre's radius less its squash (`contactPatch`). Soft, it squashes more;
 * flat, the rim rides on the folded rubber, about a fifth of the section up. `chewed` (0–1) is how much of that rubber
 * driving on flat has ground away: at 1 the rim's flange is on the road.
 */
export function loadedRadius(
  kPa: number,
  loadKg: number,
  size: TyreSize = CAR_TYRE,
  chewed = 0,
): number {
  const loaded = size.diameter / 2 - contactPatch(loadKg, kPa, size).squash;
  const onRim = size.rim + rimFlange(size);
  const ground = Math.min(1, Math.max(0, chewed));
  return loaded - Math.max(0, loaded - onRim) * ground;
}

/**
 * How much lower (m) the hub rides than on the same tyre pumped to its working pressure under the same load: what a
 * soft or flat tyre (or one down to its rim) takes off its corner's height. Nothing at or above the working pressure.
 */
export function tyreDrop(
  kPa: number,
  loadKg: number,
  size: TyreSize = CAR_TYRE,
  chewed = 0,
): number {
  return Math.max(
    0,
    loadedRadius(size.working, loadKg, size) -
      loadedRadius(kPa, loadKg, size, chewed),
  );
}

/**
 * Rolling resistance on the bare rim: a bent steel rim and balled-up shreds of rubber grinding on tar and digging into
 * soft ground; about thirteen times a good tyre's on tar (a rough guess; unverified).
 */
export const RIM_ROLLING: Readonly<Record<TyreGround, number>> = {
  tar: 0.2,
  laterite: 0.25,
  mud: 0.35,
  grass: 0.25,
};

/** Rolling resistance of one tyre on `ground` at `kPa`, toward the bare rim's as `chewed` (0–1) grinds its rubber away. */
export function tyreRolling(
  ground: TyreGround,
  kPa: number,
  chewed = 0,
  size: TyreSize = CAR_TYRE,
): number {
  const rubber = rollingResistance(ground, kPa, size);
  const share = Math.min(1, Math.max(0, chewed));
  return rubber + Math.max(0, RIM_ROLLING[ground] - rubber) * share;
}

/** Every way the tyre fails, what it does to the air, and whether the puncture shop can mend it. */
export const TYRE_FAULTS = {
  puncture: {
    name: 'Puncture (nail, thorn, sharp stone)',
    leak: 'nail',
    mend: 'patch the tube',
  },
  'sidewall-cut': {
    name: 'Sidewall cut (kerb or laterite edge)',
    leak: 'gash',
    mend: 'a new tyre',
  },
  'slow-leak': {
    name: 'Slow leak (porous tube, valve core, rusty rim)',
    leak: 'slow',
    mend: 'a new valve core or tube',
  },
  'valve-torn': {
    name: 'Valve torn off (driven soft, the tube crept round)',
    leak: 'burst',
    mend: 'a new tube',
  },
  'pinch-flat': {
    name: 'Pinch flat (pothole hit soft; the tube nipped on the rim)',
    leak: 'pinch',
    mend: 'patch the tube',
  },
  'blow-out': {
    name: 'Blow-out (too hot: soft, overloaded, cracked)',
    leak: 'burst',
    mend: 'a new tyre and tube',
  },
  'bead-off': {
    name: 'Bead off the rim (cornered hard while soft)',
    leak: 'burst',
    mend: 'refit and pump',
  },
  'tread-separation': {
    name: 'Tread separation (a retread peels when hot)',
    leak: 'none',
    mend: 'a new tyre',
  },
  bulge: {
    name: 'Sidewall bulge (cords broken by a hard hit)',
    leak: 'none',
    mend: 'a new tyre',
  },
  'flat-spot': {
    name: 'Flat spot (a locked-wheel skid)',
    leak: 'none',
    mend: 'a new tyre',
  },
  perished: {
    name: 'Perished rubber (oil, kerosene, years in store)',
    leak: 'slow',
    mend: 'a new tyre',
  },
  stone: {
    name: 'Stone wedged in the tread',
    leak: 'none',
    mend: 'pick it out',
  },
} as const satisfies Record<string, { name: string; leak: Leak; mend: string }>;
export type TyreFault = keyof typeof TYRE_FAULTS;

/**
 * How much hotter than the air (°C) the tyre runs at `speed` m/s: it heats
 * by flexing, so in proportion to how far it squashes (soft or overloaded
 * flexes more) and how often (speed). About 30 °C at 24 psi, a quarter of
 * the car and 80 km/h.
 */
export function tyreHeat(
  kPa: number,
  loadKg: number,
  speed: number,
  size: TyreSize = CAR_TYRE,
): number {
  const nominal = contactPatch(size.load, size.working, size).squash;
  const flex = contactPatch(loadKg, kPa, size).squash / nominal;
  return 30 * flex ** 1.3 * (Math.max(0, speed) / 22);
}

/** The chance a second (1/s) that it blows out at `celsius`: none until it is hot; far sooner cracked or bulged. */
export function blowOutRate(
  celsius: number,
  cracked: boolean,
  bulged: boolean,
): number {
  if (celsius < 85) return 0;
  return (
    1e-4 * Math.exp((celsius - 95) / 6) * (cracked ? 4 : 1) * (bulged ? 20 : 1)
  );
}

/** The chance a second (1/s) a hot retread sheds its tread. */
export function treadSeparationRate(
  celsius: number,
  retreaded: boolean,
): number {
  if (!retreaded || celsius < 80) return 0;
  return 5e-4 * Math.exp((celsius - 90) / 5);
}

/**
 * Hitting an edge (a pothole's lip, a kerb) `edge` m high at `speed` m/s:
 * the tyre bottoms out when the hit squashes it past what its sidewalls
 * have left; then it nips the tube on the rim (a pinch flat), and a harder
 * hit breaks sidewall cords (a bulge). Soft tyres have less to give.
 */
export function edgeHit(
  kPa: number,
  loadKg: number,
  edge: number,
  speed: number,
  size: TyreSize = CAR_TYRE,
): { travel: number; deflection: number; pinch: boolean; bulge: boolean } {
  const height = sectionHeight(size);
  // What it has left to give: its section less its squash and the rim flange's share.
  const travel =
    height - contactPatch(loadKg, kPa, size).squash - height * 0.145;
  // A stiffer (harder) tyre gives less under the same hit.
  const softness = Math.sqrt(size.working / Math.max(20, kPa));
  // Crawling, it mostly climbs the edge; fast, it has no time to and takes the hit.
  const deflection =
    Math.max(0, edge) * (0.25 + 0.025 * Math.max(0, speed)) * softness;
  return {
    travel,
    deflection,
    pinch: deflection > travel,
    bulge: deflection > travel + height * 0.18 && speed > 6,
  };
}

/** A soft tyre cornered hard rolls its bead off the rim. */
export function beadRollsOff(
  kPa: number,
  sideways: number,
  size: TyreSize = CAR_TYRE,
): boolean {
  const soft = size.working * 0.42;
  return kPa < soft && Math.abs(sideways) > 0.45 * 9.81 * (kPa / soft);
}

/** Driving soft, the tyre creeps round the rim and drags the valve with it: the chance a second (1/s). */
export function valveTearRate(
  kPa: number,
  speed: number,
  size: TyreSize = CAR_TYRE,
): number {
  const soft = size.working * 0.36;
  if (kPa > soft || speed < 2) return 0;
  return 0.002 * (1 - kPa / soft) * Math.min(1, speed / 15);
}

/** Tread worn away per metre (m), at the centre and at the shoulders: soft wears the shoulders, hard the centre; rough laterite and heavy loads faster. */
export function treadWear(
  kPa: number,
  loadKg: number,
  ground: TyreGround,
  size: TyreSize = CAR_TYRE,
): { centre: number; shoulder: number } {
  // Its tread over its life, used as it usually is.
  const base =
    (size.tread / (size.life * 1000)) *
    (loadKg / size.load) ** 1.5 *
    (ground === 'laterite'
      ? 1.6
      : ground === 'mud'
        ? 1.2
        : ground === 'grass'
          ? 0.8
          : 1);
  const pressure = Math.max(20, kPa) / size.working;
  return { centre: base * pressure, shoulder: base / pressure };
}

/** A locked-wheel skid of `distance` m grinds a flat spot this deep (m). */
export const flatSpotDepth = (
  distance: number,
  size: TyreSize = CAR_TYRE,
): number => Math.min(size.tread, Math.max(0, distance) * 0.0003);
