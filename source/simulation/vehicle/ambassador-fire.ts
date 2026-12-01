import { light, type FireAir } from '../fire.js';
import {
  BURNING_PARTS,
  burntAway,
  downwindFor,
  freshFire,
  heatOn,
  onFire,
  partHeat,
  PETROL_KG_PER_L,
  spill,
  stepVehicleFire,
  VEHICLE_FUELS,
  type Place,
  type VehicleAir,
  type VehicleFire,
  type VehicleLayout,
  type Weathered,
} from '../vehicle-fire.js';
import { isOut } from '../glass.js';
import {
  glassEvents,
  mk4GlassInFire,
  syncGlassParts,
  wholeMk4Glass,
  type Mk4Glass,
} from './ambassador-glass.js';
import { OIL_OVERFULL, PLACES, damageRecord } from './ambassador-parts.js';
import { mk4CabinAir, mk4CabinOpen } from './ambassador-windows.js';
import { rainInArea } from './cabin.js';
import { withPart, working, type Parts } from './parts.js';
import {
  AMBASSADOR_MK4 as SPEC,
  AMBASSADOR_MK4_CRASH_PARTS,
  type AmbassadorPart,
} from './specs/ambassador-mk4.js';
import { RPM, clamp, pushOnce } from './units.js';
import type {
  Ambassador,
  AmbassadorInput,
  AmbassadorWorld,
} from './ambassador.js';

/**
 * The Ambassador Mark 4 on fire, true to how cars do catch fire: never from boiling alone (its coolant is mostly water:
 * it steams, and run on boiling the engine seizes, which the powertrain already does), but from something that burns
 * meeting something hot enough or a spark:
 *
 * - petrol on the exhaust manifold: the B-series carries its carburettor right over the exhaust manifold (both
 *   manifolds on its left), so a weeping carburettor or a perished fuel line drips onto it. The mechanical pump only
 *   pumps while the engine turns. Petrol flashes off a hot surface before it can light there, so it takes a manifold
 *   near red heat (hot-surface ignition about 450–650 °C in the open: a hard climb, not idling); an arcing plug lead
 *   (one off or worn out) lights its vapour at any heat;
 * - petrol overfilled at the filler: it runs down the wing to the ground at its foot (`MK4_PLACES.fillerGround`, from
 *   the filler's place, the crash model's `fuel-filler` in specs/ambassador-mk4.ts: the right rear wing). The exhaust is
 *   on that side too: the silencer under the floor about a metre away, the tailpipe's end about 0.75 m. A few litres'
 *   pool reaches the tailpipe's vapour, but neither gets hot enough to light petrol vapour (the silencer at most about
 *   350 °C, the tailpipe about 270 °C, against 450 °C and more), so it soaks away unlit unless someone drops a lit
 *   match or beedi in it;
 * - engine oil on the manifold: thrown out of an open (or perished) oil filler or pushed out of an overfilled sump while
 *   the engine turns, it smokes at idle heat and lights from about 340 °C (a manifold under load);
 * - an electrical short: chafed wiring (`wiring` worn to 0.3 or below) on a live circuit shorts to the body. On a fused
 *   circuit the fuse blows and that is all; a missing fuse leaves its circuit dead; a wire or silver paper in place of
 *   the fuse (`bridged`), or the unfused feed from the battery, lets the short run, heating the loom until it lights,
 *   its arcs lighting any petrol vapour near;
 * - a crash: one that tears off the fuel line spills the float bowl and line on the engine, one that splits the tank
 *   pours its petrol under the boot; the impact's sparks and a crushed battery's short light it.
 *
 * The exhaust's heat is kept here: the manifold heads toward a temperature set by the engine's load (about 260 °C
 * idling warm, 700 °C flat out) and cools slowly once it stops; the silencer at the end of the pipe follows at a
 * fraction. Ignition is a hazard (per second) from each meeting of fuel and heat or spark, and the fire lights when the
 * hazard summed passes a seeded random draw (a Poisson process: a likely meeting lights soon, an unlikely one maybe never).
 *
 * Once lit, vehicle-fire.ts burns it (MK4_FIRE_LAYOUT): the petrol, the oil, the engine bay's loom, hoses and grime, the
 * cabin's seats and trim behind the steel bulkhead (which holds the fire back until its seals burn through), the four
 * tyres; the tank warms, vents and bursts. Shut up, the cabin starves its seats' fire of air until its windows break;
 * wound down, open doors or glass gone feed it (ambassador-windows.ts `mk4CabinAir`). Here the car's parts take the damage: the loom burnt through (no spark: the
 * engine dies, the lamps go out), the fuel line's rubber burnt through, the tyres burnt flat; and its glass takes the
 * heat on each pane (ambassador-glass.ts on glass.ts: the toughened side and back windows shatter out once the cabin is
 * well alight, the windscreen crazes or cracks by its kind, the lenses and mirrors crack; water on hot glass shocks it).
 * Water puts out the loom and the seats but only scatters burning petrol and oil; sand smothers spilt petrol. In the
 * weather (`mk4FireExposure`): the rain falls on the tyres and on a pool on the ground; into the engine bay as far as
 * the bonnet is open (a little through the grille and the bonnet's gaps when shut); into the cabin only through its
 * openings, driven in by the wind (cabin.ts); onto the tank only with the boot open. Pure,
 * stepped once a frame (never in the substep loop). Figures rounded, order-of-magnitude, unverified.
 */

/** The filler on its wing (the crash model's `fuel-filler`: one place says which side it is on). */
const FILLER = AMBASSADOR_MK4_CRASH_PARTS.find(
  (part) => part.id === 'fuel-filler',
) ?? { along: -1.64, across: 0.7, height: 0.99 };

/** Where things are on the Mark 4, in its own frame (m: forward of the wheelbase's middle, to the right, up). */
export const MK4_PLACES = {
  /**
   * The exhaust manifold under the carburettor (the B-series' left side): where the carburettor and line drip. These
   * places are the model's own (apps/client/src/ambassador-mk4/bay.ts: `exhaust-manifold`, `fuel-line`,
   * `distributor-cap`, `battery`, `wiring-loom`, the silencer and the fuel tank), so the flames sit on the parts.
   */
  manifold: { along: 1.38, across: -0.17, height: 0.49 },
  /** The rubber fuel line into the carburettor, just over the manifold (a small flicker on the manifold does not reach it). */
  fuelLine: { along: 1.47, across: -0.27, height: 0.65 },
  /** The distributor and plug leads on the engine's left, by the carburettor. */
  distributor: { along: 1.32, across: -0.21, height: 0.77 },
  /**
   * The battery on the right-hand inner wing; the loom, the rubber hoses and the oily grime over the top of the engine,
   * running back to the bulkhead.
   */
  battery: { along: 1.02, across: 0.49, height: 0.79 },
  wiring: { along: 1.1, across: -0.03, height: 0.78 },
  /** The silencer under the floor on the right, and the tailpipe's end at the rear right corner (rear.ts `exhaust-tip`). */
  silencer: { along: -0.7, across: 0.32, height: 0.25 },
  tailpipe: { along: -2.3, across: 0.5, height: 0.33 },
  /** The ground at the foot of the wing under the filler, just outside the body: where an overfill runs to. */
  fillerGround: {
    along: FILLER.along,
    across: Math.sign(FILLER.across) * (SPEC.width / 2 + 0.03),
    height: 0.02,
  },
  /** The tank standing behind the back seat, at the front of the boot. */
  tank: { along: -1.44, across: 0, height: 0.61 },
} as const satisfies Record<string, Place>;

/** The Mark 4 for vehicle-fire.ts. Masses rounded, unverified. */
export const MK4_FIRE_LAYOUT: VehicleLayout = {
  tank: MK4_PLACES.tank,
  engine: MK4_PLACES.manifold,
  wiring: MK4_PLACES.wiring,
  // The dashboard just behind the bulkhead, then the front and the back benches.
  seats: [
    { along: 0.55, across: 0, height: 0.85 },
    { along: -0.1, across: 0, height: 0.6 },
    { along: -0.95, across: 0, height: 0.6 },
  ],
  // It has no rexine hood: a steel roof (the headlining goes with the seats' trim).
  hood: { along: -0.3, across: 0, height: 1.45 },
  tyres: [
    { along: 1.235, across: -0.68, height: 0.33 },
    { along: 1.235, across: 0.68, height: 0.33 },
    { along: -1.235, across: -0.68, height: 0.33 },
    { along: -1.235, across: 0.68, height: 0.33 },
  ],
  // The windscreen over the bonnet's back (the bonnet's paint with it); the doors; the boot lid.
  zones: {
    front: { along: 0.75, across: 0, height: 1.1 },
    sides: { along: 0, across: 0.83, height: 0.8 },
    rear: { along: -2.0, across: 0, height: 0.85 },
  },
  masses: { seats: 25, hood: 0, tyres: 32, wiring: 6 },
  bulkhead: { along: 0.7, passes: 0.15, givesWay: 120 },
  // The rain's catch (m²): the four tyres' treads and sidewalls outside the arches, the cabin's floor and benches, the
  // engine bay's top, the tank's top under the boot floor.
  rainCatch: { tyres: 0.6, seats: 1.5, wiring: 0.6, oil: 0.3, tank: 0.3 },
};

/** A shut bonnet still lets this share of the rain into the engine bay (the grille, its gaps). */
const SHUT_BONNET_RAIN = 0.1;

export const MK4_FIRE = {
  /**
   * The manifold's heat over the air (°C) idling warm and flat out, how fast it heads there heating and cooling (s;
   * cooling faster with air past it); the silencer follows at `share` of the manifold's heat over the air.
   */
  manifold: { idle: 230, full: 700, heats: 50, cools: 420 },
  silencer: { share: 0.45, heats: 120, cools: 480 },
  /** The tailpipe, past the silencer, at this share of the silencer's heat over the air. */
  tailpipe: 0.7,
  /** Hot-surface ignition (°C): none below `from`, the most likely (`surfaceRate` a second) from `sure`. */
  petrolSurface: { from: 450, sure: 650 },
  oilSurface: { from: 340, sure: 520 },
  surfaceRate: 0.6,
  /** A hot surface in a pool's vapour (not wetted by it) takes this share of the hazard; vapour lies this deep (m). */
  vapour: 0.3,
  vapourReach: 0.3,
  /** An arc or sparks in petrol vapour (a second), within this reach of the petrol (m); an arcing plug lead. */
  sparkRate: 2,
  sparkReach: 1.0,
  htArcRate: 0.15,
  /** Petrol leaking while the pump turns (L/s): a weeping and a worn-out carburettor, a cracked and a perished line, the pump's whole flow with the line off. */
  leaks: {
    carbWorn: 0.0005,
    carbWornOut: 0.0015,
    lineWorn: 0.002,
    lineWornOut: 0.004,
    pump: 0.01,
  },
  /** Worn this far a part leaks (`worn`), and this far it leaks badly (`wornOut`). */
  worn: 0.5,
  wornOut: 0.15,
  /** A crash tearing off the fuel line spills the float bowl and the line's petrol (L). */
  crashSpill: 0.15,
  /**
   * Oil thrown on the manifold (L/s per 1000 rpm): with the filler cap off, through a perished cap, and from a sump
   * overfilled to `overfull` (less as it falls back to full); the sump's litres, its density (kg/L).
   */
  oil: {
    capOff: 0.0003,
    capWorn: 0.00003,
    overfill: 0.0004,
    overfull: OIL_OVERFULL,
    sump: 4.5,
    density: 0.88,
  },
  /** Unlit petrol flashing off the manifold, and oil cooking off it (share a second, more the hotter). */
  petrolFlashes: { base: 0.05, hot: 0.25 },
  oilCooks: { base: 0.004, hot: 0.03 },
  /** The least that lights (kg). */
  least: { petrol: 0.002, oil: 0.005 },
  /** Wiring this worn is chafed through its insulation; it shorts at most `shortRate` a second shaken by the engine running, a third of that parked. */
  chafed: 0.3,
  shortRate: 0.03,
  /** A short's current (A) and how long it heats the loom before it lights (s): the battery's feed, a lamp's circuit. */
  shortAmps: { feed: 120, circuit: 60 },
  shortHeats: { feed: 15, circuit: 25 },
  /** The fuel line's rubber burns through after this long (s) with this much heat on it (kW/m²). */
  hoseBurns: 25,
  hoseFlux: 8,
  /** The glass's heat is worked out this often (s): it changes over tens of seconds, and each pane's heat costs a sum over the fire. */
  glassEvery: 0.5,
  /** The loom burnt this far has failed; the tyres burnt this far are flat and ruined. */
  wiringBurnt: 0.25,
  tyresBurnt: 0.4,
  /** The impact's sparks, and a crushed battery's arcing, last this long (s); a fire within this long of a crash is the crash's. */
  crashSparks: 1.5,
  batterySparks: 3,
  crashCause: 60,
  /** Oil on a manifold hotter than this smokes. */
  smokesAbove: 200,
} as const;

export type Mk4FireCause =
  | 'petrol-leak'
  | 'petrol-spill'
  | 'oil-leak'
  | 'electrical'
  | 'crash';
export type Mk4FireSource =
  | 'hot manifold'
  | 'hot silencer'
  | 'HT spark'
  | 'short'
  | 'sparks'
  | 'match'
  | 'flames';
export type Circuit = 'feed' | 'lamps' | 'horn' | 'wipers';
type FusedCircuit = Exclude<Circuit, 'feed'>;
const FUSED: readonly FusedCircuit[] = ['lamps', 'horn', 'wipers'];
const FUSE_PART: Readonly<Record<FusedCircuit, AmbassadorPart>> = {
  lamps: 'fuse-lamps',
  horn: 'fuse-horn',
  wipers: 'fuse-wipers',
};

export interface Mk4Fire {
  /** What burns, and how (vehicle-fire.ts over `MK4_FIRE_LAYOUT`). */
  burning: VehicleFire;
  /** The exhaust manifold's and the silencer's surface (°C). */
  manifold: number;
  silencer: number;
  /** Unlit petrol wetting the manifold (kg): it flashes off, or lights. */
  manifoldPetrol: number;
  /** Where the spilt petrol on the ground came from (the filler's overfill, or a crash). */
  spiltBy?: 'petrol-spill' | 'crash';
  /** What started it, and what lit it. */
  cause?: Mk4FireCause;
  litBy?: Mk4FireSource;
  /** The ignition hazard summed, and the draw it lights at (−ln u); the seed of the next draw. */
  hazard: number;
  due: number;
  seed: number;
  /** A short running now (in which circuit), how far it has heated the loom (0–1 to lighting); the chafe's own hazard and draw. */
  short?: Circuit | undefined;
  shortHeat: number;
  shortHazard: number;
  shortDue: number;
  /** A wire or silver paper in place of a fuse: that circuit shorts unprotected. */
  bridged: Readonly<Record<FusedCircuit, boolean>>;
  /** The cabin's side and back windows have begun breaking out in the heat (said once). */
  windowsOut?: boolean;
  /** Seconds of fire since the glass's heat was last worked out (it is worked out every `MK4_FIRE.glassEvery`). */
  glassSince?: number;
  /** Seconds of sparks left (a crash's impact, a crushed battery) and where; seconds since a crash broke the fuel system. */
  sparks: number;
  sparksAt: Place;
  sinceCrash: number;
  /** How long fire has played on the fuel line's rubber (s). */
  hoseHeated: number;
  /** Smoke off oil cooking on the manifold or a loom heating, 0–1 (for the client). */
  smoking: number;
}

/** No fire, cold metal at the air's `air` °C. */
export function freshMk4Fire(air: number, seed = 1): Mk4Fire {
  const first = draw(seed);
  const second = draw(first.seed);
  return {
    burning: freshFire(MK4_FIRE_LAYOUT),
    manifold: air,
    silencer: air,
    manifoldPetrol: 0,
    hazard: 0,
    due: first.due,
    seed: second.seed,
    shortHeat: 0,
    shortHazard: 0,
    shortDue: second.due,
    bridged: { lamps: false, horn: false, wipers: false },
    sparks: 0,
    sparksAt: MK4_PLACES.battery,
    sinceCrash: Infinity,
    hoseHeated: 0,
    smoking: 0,
  };
}

/** A seeded draw for a Poisson process: the hazard (summed rate × time) it fires at, −ln u (u kept from 0.05). */
function draw(seed: number): { due: number; seed: number } {
  const next = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  const u = Math.max(0.05, next / 4294967296);
  return { due: -Math.log(u), seed: next };
}

/** `litres` of petrol overfilled at the filler: it runs down the wing to the ground at its foot. */
export function spillAtFiller(fire: Mk4Fire, litres: number): Mk4Fire {
  if (litres <= 0) return fire;
  return {
    ...fire,
    burning: spill(
      fire.burning,
      'petrol',
      litres * PETROL_KG_PER_L,
      MK4_PLACES.fillerGround,
    ),
    spiltBy: 'petrol-spill',
  };
}

/** What a crash broke of the fuel system and the electrics. */
export interface CrashBreaks {
  fuelLine: boolean;
  tank: boolean;
  battery: boolean;
}

/**
 * The fire just after a crash broke these (its parts already broken by the crash): the torn line spills the float bowl
 * and the line's petrol (`crashSpill`, outside the tank) on the engine; the split tank starts pouring under the boot;
 * the impact strikes sparks there, and a crushed battery arcs in the engine bay for a few seconds.
 */
export function afterCrash(fire: Mk4Fire, broke: CrashBreaks): Mk4Fire {
  if (!broke.fuelLine && !broke.tank && !broke.battery) return fire;
  const next: Mk4Fire = { ...fire, sinceCrash: 0 };
  if (broke.fuelLine) {
    next.manifoldPetrol += MK4_FIRE.crashSpill * PETROL_KG_PER_L;
    next.sparks = Math.max(next.sparks, MK4_FIRE.crashSparks);
    next.sparksAt = MK4_PLACES.manifold;
  }
  if (broke.tank) {
    next.burning = {
      ...next.burning,
      tank: { ...next.burning.tank, split: true },
    };
    next.spiltBy = 'crash';
    next.sparks = Math.max(next.sparks, MK4_FIRE.crashSparks);
    next.sparksAt = { ...MK4_PLACES.tank, height: 0.1 };
  }
  if (broke.battery) {
    next.sparks = Math.max(next.sparks, MK4_FIRE.batterySparks);
    next.sparksAt = MK4_PLACES.battery;
  }
  return next;
}

/** What the fire step is told of the car this frame. */
export interface Mk4FireSituation {
  seconds: number;
  /** Air (°C), wind (m/s), rain 0–1; the car's speed (m/s). */
  air: number;
  wind: number;
  rain: number;
  speed: number;
  /** The engine turning (running or on the starter: the mechanical pump pumps), running, its revs, its load 0 idle – 1 flat out. */
  turning: boolean;
  running: boolean;
  rpm: number;
  load: number;
  parts: Parts<AmbassadorPart>;
  /** Engine oil level (1 full, up to `OIL_OVERFULL`); petrol in the tank (L); the battery's charge (A·h). */
  oil: number;
  petrol: number;
  charge: number;
  /** The fused circuits switched on now. */
  live: Readonly<Record<FusedCircuit, boolean>>;
  /** Thrown or dropped on it this frame: a bucket of water (10 L), sand on the spilt petrol, a lit match or beedi. */
  action?: 'water' | 'sand' | 'match';
  /** What a crash broke this frame. */
  broke?: CrashBreaks;
  /** How open the cabin is to the air (ambassador-windows.ts `mk4CabinAir`): a shut one starves its seats' fire. */
  cabinAir?: number;
  /** Its glass now (the damage record's), heated pane by pane; whole when absent. */
  glass?: Mk4Glass;
  /** How much of the rain reaches each thing (`mk4FireExposure`; the pool's is worked out here from where it lies); all of it when absent. */
  exposed?: Partial<Record<Weathered, number>>;
  /** Where the wind blows toward in the car's own frame (unit: forward, to the right); unknown when absent. */
  downwind?: { along: number; across: number };
}

export interface Mk4FireStep {
  fire: Mk4Fire;
  /** Petrol out of the tank (L), oil out of the sump (L), charge drawn from the battery by a short (A·h). */
  taken: number;
  oilLost: number;
  drawn: number;
  /** The parts after it (a fuse blown, the loom or the fuel line burnt through, the tank burst, glass broken out). */
  parts: Parts<AmbassadorPart>;
  /** Its glass after the heat (the same record when nothing changed). */
  glass: Mk4Glass;
  /** The tyres are burnt flat. */
  tyresBurnt: boolean;
  events: string[];
}

/** Less than this (kg) is gone: far below a single frame's drip at 60 frames a second (about 4 mg of oil at idle). */
const TRACE = 1e-8;

/** The tailpipe's surface (°C): past the silencer, cooler again. */
export const tailpipeHeat = (fire: Mk4Fire, air: number): number =>
  air + MK4_FIRE.tailpipe * Math.max(0, fire.silencer - air);

/** How likely (a second) a surface this hot lights a fuel on it. */
function surfaceHazard(
  temperature: number,
  range: { from: number; sure: number },
): number {
  const share = clamp(
    (temperature - range.from) / (range.sure - range.from),
    0,
    1,
  );
  return MK4_FIRE.surfaceRate * share * share;
}

/** Petrol leaking onto the manifold while the pump turns (L/s): from the carburettor and the line, as worn or gone as they are. */
function petrolLeak(parts: Parts<AmbassadorPart>): number {
  const { leaks, worn, wornOut } = MK4_FIRE;
  const carb = parts.carburettor;
  const line = parts['fuel-line'];
  // With the line off the pump pumps everything onto the engine (and nothing reaches the carburettor).
  if (!line.fitted) return leaks.pump;
  let flow = 0;
  if (!carb.fitted) flow += leaks.pump;
  else if (carb.condition <= wornOut) flow += leaks.carbWornOut;
  else if (carb.condition <= worn) flow += leaks.carbWorn;
  if (line.condition <= wornOut) flow += leaks.lineWornOut;
  else if (line.condition <= worn) flow += leaks.lineWorn;
  return flow;
}

/** Oil thrown onto the manifold while the engine turns (L/s): an open or perished filler, an overfilled sump. */
function oilLeak(
  parts: Parts<AmbassadorPart>,
  oil: number,
  rpm: number,
): number {
  const { oil: spec, worn } = MK4_FIRE;
  const thousands = Math.max(0, rpm) / 1000;
  const cap = parts['oil-filler-cap'];
  let flow = 0;
  if (!cap.fitted) flow += spec.capOff * thousands;
  else if (cap.condition <= worn) flow += spec.capWorn * thousands;
  const over = clamp((oil - 1) / (spec.overfull - 1), 0, 1);
  flow += spec.overfill * over * thousands;
  return Math.min(flow, (Math.max(0, oil) * spec.sump) / 10);
}

const distance = (a: Place, b: Place) =>
  Math.hypot(a.along - b.along, a.across - b.across, a.height - b.height);
const flat = (a: Place, b: Place) =>
  Math.hypot(a.along - b.along, a.across - b.across);

/** A spilt pool's radius on the ground (m): petrol spreads to about 2 mm deep. */
const poolRadius = (kg: number) =>
  Math.sqrt(Math.max(0, kg) / PETROL_KG_PER_L / 1000 / (Math.PI * 0.002));

/** How far one approach toward a target over `tau` seconds goes in `dt`. */
const approach = (now: number, target: number, tau: number, dt: number) =>
  now + (target - now) * (1 - Math.exp(-dt / Math.max(1e-6, tau)));

/** One way it could light this frame: its hazard (a second), what it lights, what started it and what lit it. */
interface Way {
  rate: number;
  lights: 'manifold-petrol' | 'pool' | 'oil' | 'wiring';
  cause: Mk4FireCause;
  by: Mk4FireSource;
}

/** The fire a frame later, and what it did to the car. */
export function stepMk4Fire(
  start: Mk4Fire,
  situation: Mk4FireSituation,
): Mk4FireStep {
  const dt = clamp(situation.seconds, 0, 1);
  const events: string[] = [];
  let parts = situation.parts;
  let glass = situation.glass ?? wholeMk4Glass();
  const fire: Mk4Fire = { ...start };
  const { air } = situation;

  // The exhaust's heat: toward the load's temperature running, the air's stopped (faster with air past it).
  const spec = MK4_FIRE.manifold;
  const hot = situation.running
    ? air + spec.idle + (spec.full - spec.idle) * clamp(situation.load, 0, 1)
    : air;
  const breeze = 1 + Math.abs(situation.speed) / 10;
  fire.manifold = approach(
    fire.manifold,
    hot,
    hot > fire.manifold ? spec.heats : spec.cools / breeze,
    dt,
  );
  const silencerHot =
    air + MK4_FIRE.silencer.share * Math.max(0, fire.manifold - air);
  fire.silencer = approach(
    fire.silencer,
    silencerHot,
    silencerHot > fire.silencer
      ? MK4_FIRE.silencer.heats
      : MK4_FIRE.silencer.cools / breeze,
    dt,
  );
  if (dt <= 0)
    return {
      fire,
      taken: 0,
      oilLost: 0,
      drawn: 0,
      parts,
      glass,
      tyresBurnt: false,
      events,
    };
  fire.sinceCrash += dt;
  fire.sparks = Math.max(0, fire.sparks - dt);
  if (situation.broke) Object.assign(fire, afterCrash(fire, situation.broke));

  let burning = fire.burning;
  let taken = 0;
  let oilLost = 0;
  let drawn = 0;
  // A tank split by the Workshop (worn right out: rusted through) leaks as a crash's would.
  if (
    parts['fuel-tank'].fitted &&
    parts['fuel-tank'].condition <= 0 &&
    !burning.tank.split
  )
    burning = { ...burning, tank: { ...burning.tank, split: true } };

  // Petrol onto the manifold while the pump turns; oil thrown onto it while the engine turns.
  if (situation.turning && parts['fuel-tank'].fitted) {
    const leak = Math.min(petrolLeak(parts) * dt, situation.petrol - taken);
    if (leak > 0) {
      taken += leak;
      // Burning there already, it feeds the fire; otherwise it wets the metal.
      if (
        burning.parts.petrol.phase !== 'unlit' &&
        distance(burning.pool, MK4_PLACES.manifold) < 0.3
      )
        burning = spill(burning, 'petrol', leak * PETROL_KG_PER_L);
      else fire.manifoldPetrol += leak * PETROL_KG_PER_L;
    }
    const thrown = oilLeak(parts, situation.oil, situation.rpm) * dt;
    if (thrown > 0) {
      oilLost += thrown;
      burning = spill(burning, 'oil', thrown * MK4_FIRE.oil.density);
    }
  }
  // Unlit petrol flashes off the hot manifold; unlit oil cooks off it, smoking.
  const heat = clamp((fire.manifold - 60) / 300, 0, 1);
  fire.manifoldPetrol *= Math.max(
    0,
    1 - (MK4_FIRE.petrolFlashes.base + MK4_FIRE.petrolFlashes.hot * heat) * dt,
  );
  if (fire.manifoldPetrol < TRACE) fire.manifoldPetrol = 0;
  const oilState = burning.parts.oil;
  fire.smoking = 0;
  if (oilState.phase === 'unlit' && oilState.mass > 0) {
    const cooks = clamp((fire.manifold - MK4_FIRE.smokesAbove) / 300, 0, 1);
    const mass =
      oilState.mass *
      Math.max(
        0,
        1 - (MK4_FIRE.oilCooks.base + MK4_FIRE.oilCooks.hot * cooks) * dt,
      );
    burning = {
      ...burning,
      parts: {
        ...burning.parts,
        oil: { ...oilState, mass: mass < TRACE ? 0 : mass },
      },
    };
    if (fire.manifold > MK4_FIRE.smokesAbove && mass > MK4_FIRE.least.oil) {
      fire.smoking = clamp(mass / 0.05, 0.2, 1);
      events.push('oil-smoking');
    }
  }
  if (
    fire.manifoldPetrol > MK4_FIRE.least.petrol &&
    burning.parts.petrol.phase === 'unlit'
  )
    events.push('petrol-smell');

  // A short in chafed wiring: it starts on a live circuit (a switched-on fused one first, else the battery's unfused
  // feed); a fuse whole and not bridged blows; otherwise it runs, heating the loom and arcing.
  const wiring = parts.wiring;
  const battery = working(parts, 'battery') && situation.charge > 0;
  const live = (circuit: Circuit): boolean =>
    battery &&
    working(parts, 'wiring') &&
    (circuit === 'feed' ||
      (situation.live[circuit] &&
        (parts[FUSE_PART[circuit]].fitted || fire.bridged[circuit])));
  const chafed = wiring.fitted && wiring.condition <= MK4_FIRE.chafed;
  if (fire.short === undefined && chafed && battery) {
    const rate =
      MK4_FIRE.shortRate *
      ((MK4_FIRE.chafed - wiring.condition) / MK4_FIRE.chafed) *
      (situation.running ? 1 : 1 / 3);
    fire.shortHazard += rate * dt;
    if (fire.shortHazard >= fire.shortDue) {
      const next = draw(fire.seed);
      fire.seed = next.seed;
      fire.shortDue = next.due;
      fire.shortHazard = 0;
      fire.short = FUSED.find((circuit) => live(circuit)) ?? 'feed';
    }
  }
  if (fire.short !== undefined) {
    const circuit = fire.short;
    if (!live(circuit)) {
      // Switched off, the battery gone or flat, or the loom burnt open: no current.
      fire.short = undefined;
      fire.shortHeat = 0;
    } else if (circuit !== 'feed' && !fire.bridged[circuit]) {
      parts = withPart<AmbassadorPart>(parts, FUSE_PART[circuit], {
        fitted: false,
      });
      events.push(`fuse-blown:${circuit}`);
      fire.short = undefined;
      fire.shortHeat = 0;
    } else {
      if (start.short === undefined || start.shortHeat === 0)
        events.push('short');
      const kind = circuit === 'feed' ? 'feed' : 'circuit';
      drawn += (MK4_FIRE.shortAmps[kind] * dt) / 3600;
      fire.shortHeat = Math.min(
        1,
        fire.shortHeat + dt / MK4_FIRE.shortHeats[kind],
      );
      fire.smoking = Math.max(fire.smoking, fire.shortHeat);
    }
  }

  // The ways it could light now.
  const petrolKg = burning.parts.petrol.mass;
  const poolUnlit =
    burning.parts.petrol.phase === 'unlit' && petrolKg > MK4_FIRE.least.petrol;
  const radius = poolRadius(petrolKg);
  const poolNear = (at: Place, reach: number) =>
    poolUnlit && flat(burning.pool, at) <= radius + reach;
  const wet = fire.manifoldPetrol > MK4_FIRE.least.petrol;
  const crashed = fire.sinceCrash <= MK4_FIRE.crashCause;
  const poolCause: Mk4FireCause =
    fire.spiltBy ?? (crashed ? 'crash' : 'petrol-leak');
  const leakCause: Mk4FireCause = crashed ? 'crash' : 'petrol-leak';
  const ways: Way[] = [];
  if (wet)
    ways.push({
      rate: surfaceHazard(fire.manifold, MK4_FIRE.petrolSurface),
      lights: 'manifold-petrol',
      cause: leakCause,
      by: 'hot manifold',
    });
  if (
    burning.parts.oil.phase === 'unlit' &&
    burning.parts.oil.mass > MK4_FIRE.least.oil
  )
    ways.push({
      rate: surfaceHazard(fire.manifold, MK4_FIRE.oilSurface),
      lights: 'oil',
      cause: 'oil-leak',
      by: 'hot manifold',
    });
  // The silencer and the tailpipe after it, low under the car, in a spilt pool's vapour.
  for (const pipe of [
    { at: MK4_PLACES.silencer, heat: fire.silencer },
    { at: MK4_PLACES.tailpipe, heat: tailpipeHeat(fire, air) },
  ])
    if (pipe.at.height <= 0.5 && poolNear(pipe.at, MK4_FIRE.vapourReach))
      ways.push({
        rate:
          MK4_FIRE.vapour * surfaceHazard(pipe.heat, MK4_FIRE.petrolSurface),
        lights: 'pool',
        cause: poolCause,
        by: 'hot silencer',
      });
  // Arcs and sparks light petrol vapour near them: a running short, the crash's sparks, a plug lead off or worn out.
  const arcs: { at: Place; by: Mk4FireSource; rate: number }[] = [];
  if (fire.short !== undefined)
    arcs.push({
      at: MK4_PLACES.wiring,
      by: 'short',
      rate: MK4_FIRE.sparkRate,
    });
  if (fire.sparks > 0)
    arcs.push({
      at: fire.sparksAt,
      by: 'sparks',
      rate: MK4_FIRE.sparkRate,
    });
  const arcing = (['ht-lead-1', 'ht-lead-2', 'ht-lead-3', 'ht-lead-4'] as const)
    .map((lead) => parts[lead])
    .some((lead) => !lead.fitted || lead.condition <= MK4_FIRE.wornOut);
  if (situation.running && arcing)
    arcs.push({
      at: MK4_PLACES.distributor,
      by: 'HT spark',
      rate: MK4_FIRE.htArcRate,
    });
  for (const arc of arcs) {
    const cause: Mk4FireCause = arc.by === 'sparks' ? 'crash' : leakCause;
    if (wet && distance(arc.at, MK4_PLACES.manifold) <= MK4_FIRE.sparkReach)
      ways.push({
        rate: arc.rate,
        lights: 'manifold-petrol',
        cause: arc.by === 'short' ? 'electrical' : cause,
        by: arc.by,
      });
    if (poolNear(arc.at, MK4_FIRE.sparkReach))
      ways.push({
        rate: arc.rate,
        lights: 'pool',
        cause: arc.by === 'sparks' ? 'crash' : poolCause,
        by: arc.by,
      });
  }

  // A match lights spilt petrol at once; the loom lights once the short has heated it through.
  let lighting: Way | undefined;
  if (situation.action === 'match' && (poolUnlit || wet))
    lighting = {
      rate: Infinity,
      lights: poolUnlit ? 'pool' : 'manifold-petrol',
      cause: poolUnlit ? poolCause : leakCause,
      by: 'match',
    };
  else if (
    fire.short !== undefined &&
    fire.shortHeat >= 1 &&
    burning.parts.wiring.phase === 'unlit'
  )
    lighting = {
      rate: Infinity,
      lights: 'wiring',
      cause: 'electrical',
      by: 'short',
    };
  else {
    let total = 0;
    for (const way of ways) total += way.rate;
    fire.hazard += total * dt;
    if (total > 0 && fire.hazard >= fire.due) {
      lighting = ways.reduce((most, way) =>
        way.rate > most.rate ? way : most,
      );
      const next = draw(fire.seed);
      fire.seed = next.seed;
      fire.due = next.due;
      fire.hazard = 0;
    }
  }
  const wasBurning = onFire(burning);
  if (lighting) {
    burning = lightIt(burning, fire, lighting.lights);
    if (!wasBurning && onFire(burning)) {
      fire.cause = lighting.cause;
      fire.litBy = lighting.by;
      events.push(`fire:${lighting.cause}`);
    }
  }
  // Flames on the engine (burning petrol, oil or the loom) light the petrol wetting the manifold.
  if (
    fire.manifoldPetrol > MK4_FIRE.least.petrol &&
    onFire(burning) &&
    heatOn(burning, MK4_FIRE_LAYOUT, MK4_PLACES.manifold, fireAir(situation)) >=
      VEHICLE_FUELS.petrol.catchesAt
  )
    burning = lightIt(burning, fire, 'manifold-petrol');

  // The fire itself (vehicle-fire.ts): it spreads, burns its fuels down, heats the tank, scorches and cracks.
  const quiet =
    BURNING_PARTS.every((part) => {
      const phase = burning.parts[part].phase;
      return phase === 'unlit' || phase === 'out';
    }) &&
    burning.parts.petrol.mass <= 1e-4 &&
    !burning.tank.split &&
    situation.action === undefined;
  let tyresBurnt = false;
  if (!quiet) {
    const exposed = situation.exposed
      ? {
          ...situation.exposed,
          // Burning on the engine it is under the bonnet; spilt on the ground it is in the open.
          petrol:
            distance(burning.pool, MK4_PLACES.manifold) < 0.3
              ? (situation.exposed.oil ?? 1)
              : 1,
        }
      : undefined;
    const stepped = stepVehicleFire(burning, MK4_FIRE_LAYOUT, {
      seconds: dt,
      air: fireAir(situation),
      ...(exposed ? { exposed } : {}),
      tankLitres: Math.max(0, situation.petrol - taken),
      tapOpen: false,
      exhaust: 0,
      onSide: false,
      scraping: false,
      spark: false,
      water: situation.action === 'water' ? 10 : 0,
      sand: situation.action === 'sand',
      ...(situation.cabinAir === undefined
        ? {}
        : { cabinAir: situation.cabinAir }),
    });
    burning = stepped.fire;
    taken += stepped.taken;
    for (const event of burning.events) {
      if (event === 'seats-lit') events.push('fire-cabin');
      else if (event === 'wiring-lit') events.push('fire-loom');
      else if (event === 'tyres-lit') events.push('fire-tyres');
      else if (event === 'oil-lit') events.push('fire-oil');
      else if (event === 'petrol-lit') continue;
      else if (event === 'wiring-blown-out') {
        // The gust cools the shorting loom too: it must heat again before it relights.
        fire.shortHeat = Math.min(fire.shortHeat, 0.5);
        events.push('fire-wiring-blown-out');
      } else events.push(`fire-${event}`);
    }
    if (burning.events.includes('tank-burst'))
      parts = withPart<AmbassadorPart>(parts, 'fuel-tank', { condition: 0 });
    // Each pane's heat (glass.ts `heatGlass`): the radiant heat the fire throws on it, every half second (and at once
    // when water is thrown: it shocks hot glass); a pane already out has no heat worth summing.
    const hot = glass;
    const water = situation.action === 'water';
    fire.glassSince = (fire.glassSince ?? 0) + dt;
    if (fire.glassSince >= MK4_FIRE.glassEvery || water) {
      const since = fire.glassSince;
      fire.glassSince = 0;
      glass = mk4GlassInFire(
        glass,
        (id, pane) =>
          isOut(hot[id])
            ? 0
            : heatOn(burning, MK4_FIRE_LAYOUT, pane, fireAir(situation)),
        since,
        water,
      );
    }
    for (const event of glassEvents(hot, glass)) {
      events.push(event);
      if (event.endsWith(':windscreen')) events.push('fire-glass-cracked');
      else if (
        event.startsWith('glass-shattered:') &&
        !event.includes('lamp') &&
        !event.includes('mirror') &&
        !fire.windowsOut
      ) {
        // The first side or back window to go: the cabin's heat is breaking them out.
        fire.windowsOut = true;
        events.push('fire-windows-out');
      }
    }
    if (glass !== hot) parts = syncGlassParts(parts, glass);
    // The fuel line's rubber burns through in the flames on the engine.
    if (
      heatOn(
        burning,
        MK4_FIRE_LAYOUT,
        MK4_PLACES.fuelLine,
        fireAir(situation),
      ) >= MK4_FIRE.hoseFlux
    )
      fire.hoseHeated += dt;
    if (fire.hoseHeated >= MK4_FIRE.hoseBurns && parts['fuel-line'].fitted) {
      parts = withPart<AmbassadorPart>(parts, 'fuel-line', { fitted: false });
      events.push('fuel-line-burnt');
    }
    // The loom burnt through: no spark, no lamps, and any short is open.
    if (
      burntAway(burning, 'wiring') >= MK4_FIRE.wiringBurnt &&
      parts.wiring.condition > 0
    ) {
      parts = withPart<AmbassadorPart>(parts, 'wiring', { condition: 0 });
      events.push('wiring-burnt');
    }
    tyresBurnt = burntAway(burning, 'tyres') >= MK4_FIRE.tyresBurnt;
    if (wasBurning && !onFire(burning)) events.push('fire-out');
  } else if (MK4_GLASS_COOLING(glass)) {
    // Out, the glass cools.
    glass = mk4GlassInFire(glass, () => 0, dt);
  }
  fire.burning = burning;
  return { fire, taken, oilLost, drawn, parts, glass, tyresBurnt, events };
}

/** Whether any pane is still warm from a fire (it cools only while stepped). */
const MK4_GLASS_COOLING = (glass: Mk4Glass): boolean =>
  Object.values(glass).some((pane) => pane.heat > 0.5);

/** The air the fire burns in: the wind (and where it blows), and rain as mm/h (heavy rain about 30). */
const fireAir = (situation: Mk4FireSituation): VehicleAir => ({
  wind: situation.wind,
  rain: clamp(situation.rain, 0, 1) * 30,
  ...(situation.downwind ? { downwind: situation.downwind } : {}),
});

/**
 * How much of the rain reaches each burning thing on the Mark 4 (0–1): the tyres all of it; the engine bay (its loom,
 * oil and petrol on the engine) as far as the bonnet stands open (gone, all of it); the cabin's seats the rain the
 * wind and its speed drive in through its openings (cabin.ts) over the cabin's catch; the tank with the boot open.
 */
export function mk4FireExposure(
  car: Pick<Ambassador, 'windows' | 'open' | 'parts' | 'speed' | 'damage'>,
  wind: number,
): Partial<Record<Weathered, number>> {
  const opened = (part: 'bonnet' | 'boot-lid', opening: 'bonnet' | 'boot') =>
    car.parts[part].fitted ? clamp(car.open[opening], 0, 1) : 1;
  const bay =
    SHUT_BONNET_RAIN + (1 - SHUT_BONNET_RAIN) * opened('bonnet', 'bonnet');
  const cabin = rainInArea(mk4CabinOpen(car), wind, car.speed);
  return {
    tyres: 1,
    wiring: bay,
    oil: bay,
    seats: clamp(cabin / (MK4_FIRE_LAYOUT.rainCatch?.seats ?? 1), 0, 1),
    tank: opened('boot-lid', 'boot'),
  };
}

/** The fire with one thing lit: the petrol on the manifold (moved into the burning petrol there), the pool, the oil, the loom. */
function lightIt(
  burning: VehicleFire,
  fire: Mk4Fire,
  what: Way['lights'],
): VehicleFire {
  if (what === 'manifold-petrol') {
    const moved = spill(
      burning,
      'petrol',
      fire.manifoldPetrol,
      MK4_PLACES.manifold,
    );
    fire.manifoldPetrol = 0;
    return {
      ...moved,
      parts: {
        ...moved.parts,
        petrol: light(moved.parts.petrol, VEHICLE_FUELS.petrol),
      },
    };
  }
  const part = what === 'pool' ? 'petrol' : what;
  return {
    ...burning,
    parts: {
      ...burning.parts,
      [part]: light(burning.parts[part], VEHICLE_FUELS[part]),
    },
  };
}

/** The heat it gives now (W), all its burning parts together. */
export function mk4FireHeat(fire: Mk4Fire, air: FireAir): number {
  let heat = 0;
  for (const part of BURNING_PARTS) heat += partHeat(fire.burning, part, air);
  return heat;
}

/** Fuel burnt idling (L/s) and flat out (its published power over a brake efficiency of about three quarters). */
const IDLE_BURN = SPEC.power.engine.idleBurn / 3600;
const FULL_BURN =
  ((SPEC.power.engine.published.power.kw / 0.75) * SPEC.power.engine.perKwh) /
    SPEC.power.engine.density /
    3600 +
  IDLE_BURN;

/**
 * The fire's frame on the car, after its crashes (`unstruck` is its parts before the frame's strike, to tell what a
 * crash broke): told of the engine, its parts, the switched-on circuits, the weather and what was thrown on it, and the
 * car takes what the fire did (petrol and oil spent, charge drawn by a short, parts burnt, tyres burnt flat). Mutates
 * `next`, the frame's own copy.
 */
export function burnAmbassador(
  next: Ambassador,
  unstruck: Parts<AmbassadorPart>,
  input: AmbassadorInput,
  world: AmbassadorWorld,
  seconds: number,
): void {
  const power = next.power;
  const parts = next.parts;
  const crashed = next.crash !== undefined;
  const keyOn = input.key !== 'off';
  const loads = input.loads;
  const step = stepMk4Fire(next.fire, {
    seconds,
    air: world.air,
    wind: world.wind ?? 0,
    rain: world.rain,
    speed: next.speed,
    turning: power.phase === 'running' || power.phase === 'cranking',
    running: power.phase === 'running',
    rpm: power.engineSpin * RPM,
    load: clamp((power.burn - IDLE_BURN) / (FULL_BURN - IDLE_BURN), 0, 1),
    parts,
    oil: next.fluids['engine-oil'],
    petrol: power.tank.load.petrol,
    charge: power.charge,
    cabinAir: mk4CabinAir(next),
    exposed: mk4FireExposure(next, world.wind ?? 0),
    ...(world.downwind
      ? { downwind: downwindFor(next.heading, world.downwind) }
      : {}),
    glass: next.damage.glass,
    live: {
      lamps:
        loads.sidelamps === true ||
        loads.headlamps === true ||
        loads.dashLamps === true,
      horn: keyOn && loads.horn === true,
      wipers: keyOn && (loads.wipers === true || loads.indicators === true),
    },
    ...(input.fireAction ? { action: input.fireAction } : {}),
    ...(crashed
      ? {
          broke: {
            fuelLine:
              unstruck['fuel-line'].fitted && !parts['fuel-line'].fitted,
            tank:
              unstruck['fuel-tank'].condition > 0 &&
              parts['fuel-tank'].condition <= 0,
            battery:
              unstruck.battery.condition > 0 && parts.battery.condition <= 0,
          },
        }
      : {}),
  });
  next.fire = step.fire;
  if (step.taken > 0)
    power.tank.load.petrol = Math.max(0, power.tank.load.petrol - step.taken);
  if (step.drawn > 0) power.charge = Math.max(0, power.charge - step.drawn);
  if (step.oilLost > 0)
    next.fluids = {
      ...next.fluids,
      'engine-oil': Math.max(
        0,
        next.fluids['engine-oil'] - step.oilLost / MK4_FIRE.oil.sump,
      ),
    };
  if (step.parts !== parts || step.glass !== next.damage.glass) {
    next.parts = step.parts;
    next.damage = damageRecord({
      parts: next.parts,
      damage: { ...next.damage, glass: step.glass },
    });
  }
  if (step.tyresBurnt)
    for (const place of PLACES) {
      const tyre = next.tyres[place];
      tyre.kPa = 0;
      tyre.ruined = true;
    }
  for (const event of step.events) pushOnce(next.events, event);
}
