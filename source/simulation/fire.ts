import { GRAVITY } from './plants.js';

/**
 * Fire in a village yard, from the fire triangle: dry fuel, heat to light
 * it and air to feed it. A lit fuel grows to its full burn, gives heat in
 * proportion to the fuel it is eating, flames as tall as that heat makes
 * them (Heskestad's flame height), leans in the wind, sinks to embers as
 * the fuel runs out and leaves ash. Damp fuel will not catch and smokes;
 * rain and thrown water take heat away (each litre turning to steam takes
 * 2.6 MJ) until the fire dies. Heat radiated from a big fire, and flames
 * blown sideways, light fuel nearby; strong wind carries embers further.
 * Pure, so it is unit-tested; fuel figures are order-of-magnitude
 * (unverified).
 */

export interface Fuel {
  name: string;
  /** Heat given burning a dry kilogram (J). */
  heat: number;
  /** Share of its mass burnt each second at full burn. */
  burn: number;
  /** Seconds from lighting to full burn. */
  growth: number;
  /** Above this moisture (share of dry mass) it will not catch. */
  ignitesBelow: number;
  /** Radiant heat (kW/m²) that lights it from a nearby fire within seconds. */
  catchesAt: number;
  /** Share of its mass left as ash. */
  ash: number;
  /** Width of the burning heap or bundle (m). */
  width: number;
}

/**
 * Village fuels: dry coconut and mango leaves (a raked heap flares and is
 * gone in a minute or two), a dry coconut frond, coconut husks and shells
 * (the everyday hearth fuel: slow, smoky, long-lasting), split firewood,
 * and charcoal (the tea boiler's).
 */
export const FUELS = {
  leaves: {
    name: 'Dry leaf heap',
    heat: 16e6,
    burn: 0.02,
    growth: 6,
    ignitesBelow: 0.3,
    catchesAt: 8,
    ash: 0.05,
    width: 1,
  },
  frond: {
    name: 'Dry coconut frond',
    heat: 16e6,
    burn: 0.015,
    growth: 10,
    ignitesBelow: 0.3,
    catchesAt: 12,
    ash: 0.05,
    width: 0.6,
  },
  husk: {
    name: 'Coconut husks and shells',
    heat: 18e6,
    burn: 0.003,
    growth: 60,
    ignitesBelow: 0.25,
    catchesAt: 15,
    ash: 0.03,
    width: 0.5,
  },
  firewood: {
    name: 'Split firewood',
    heat: 17e6,
    burn: 0.0008,
    growth: 120,
    ignitesBelow: 0.25,
    catchesAt: 20,
    ash: 0.01,
    width: 0.35,
  },
  charcoal: {
    name: 'Charcoal',
    heat: 30e6,
    burn: 0.0005,
    growth: 300,
    ignitesBelow: 0.15,
    catchesAt: 25,
    ash: 0.03,
    width: 0.3,
  },
} as const satisfies Record<string, Fuel>;

export const FIRE = {
  /** Share of the heat that burning actually releases. */
  efficiency: 0.8,
  /** Share of a fire's heat radiated away from it. */
  radiant: 0.3,
  /** Heat to warm and boil off a kilogram of water (J). */
  steam: 2.6e6,
  /** Below this share of its full heat, it is only embers. */
  embers: 0.1,
  /** Wind feeds it air: up to this many times faster burning. */
  maxDraught: 2.5,
} as const;

/**
 * A safety match: struck, it flares and burns for about 20 s; held to fine
 * dry fuel (leaflets, husk fibre) for a couple of seconds it starts the
 * fire. Cupped hands shield it from a breeze, but a strong gust blows it
 * out (unverified thresholds).
 */
export const MATCH = {
  /** Seconds it must be held to the fuel. */
  hold: 2,
  /** Wind (m/s) above which it is blown out even shielded. */
  blowsOut: 6,
} as const;

/** Whether a struck match stays alight in this wind long enough to light anything. */
export const matchSurvives = (wind: number) => wind < MATCH.blowsOut;

export type FirePhase = 'unlit' | 'growing' | 'flaming' | 'embers' | 'out';

export interface FireState {
  phase: FirePhase;
  /** Fuel left (kg, dry). */
  mass: number;
  /** Fuel at the start (kg). */
  start: number;
  /** Water in the fuel, as a share of its dry mass. */
  moisture: number;
  /** 0–1 through its growth. */
  grown: number;
  /** Seconds since lit. */
  age: number;
  /** The highest heat it has given (W), to judge embers. */
  peak: number;
}

/** A heap of fuel, not yet lit: `mass` kg dry with `moisture` (share of its dry mass) in it. */
export function unlit(mass: number, moisture = 0.1): FireState {
  return {
    phase: 'unlit',
    mass,
    start: mass,
    moisture,
    grown: 0,
    age: 0,
    peak: 0,
  };
}

export interface FireAir {
  /** Wind (m/s). */
  wind: number;
  /** Rain falling on it (mm/h). */
  rain: number;
}

/** Whether it can be lit now. */
export const canLight = (state: FireState, fuel: Fuel) =>
  state.phase === 'unlit' &&
  state.mass > state.start * fuel.ash &&
  state.moisture < fuel.ignitesBelow;

/** Light it, if it is dry enough; otherwise unchanged. */
export function light(state: FireState, fuel: Fuel): FireState {
  return canLight(state, fuel)
    ? { ...state, phase: 'growing', grown: 0.02, age: 0 }
    : state;
}

/** Heat it is giving now (W). */
export function heatRelease(
  state: FireState,
  fuel: Fuel,
  air: FireAir,
): number {
  if (state.phase === 'unlit' || state.phase === 'out') return 0;
  const fuelLeft = Math.max(0, state.mass - state.start * fuel.ash);
  const draught = Math.min(FIRE.maxDraught, 1 + 0.15 * Math.max(0, air.wind));
  const damp = Math.max(0, 1 - 2 * state.moisture);
  return (
    fuelLeft *
    fuel.burn *
    fuel.heat *
    FIRE.efficiency *
    draught *
    damp *
    state.grown
  );
}

/** Mean flame height (m) for a heat (W) and a fuel bed width (m): Heskestad. */
export function flameHeight(heat: number, width: number): number {
  const kilowatts = Math.max(0, heat) / 1000;
  return Math.max(0, 0.235 * kilowatts ** 0.4 - 1.02 * width);
}

/** How far the flames lean from upright in a wind (radians): wind against the plume's own rise. */
export function flameTilt(heat: number, wind: number): number {
  const kilowatts = Math.max(0, heat) / 1000;
  const rise = Math.max(0.5, 1.9 * kilowatts ** 0.2);
  return Math.atan2(Math.max(0, wind), rise);
}

/** Radiant heat (kW/m²) a fire throws on something `distance` metres away. */
export function radiantFlux(heat: number, distance: number): number {
  const d = Math.max(0.3, distance);
  return (FIRE.radiant * Math.max(0, heat)) / (4 * Math.PI * d * d) / 1000;
}

/** Whether flames leaning downwind reach something `distance` away in the wind's direction (`downwind` 0–1 how much it lies downwind). */
export function flamesReach(
  heat: number,
  width: number,
  wind: number,
  distance: number,
  downwind: number,
): boolean {
  if (downwind <= 0) return false;
  const height = flameHeight(heat, width);
  const reach = width / 2 + height * Math.sin(flameTilt(heat, wind)) * downwind;
  return reach >= distance;
}

/** How far (m) a strong wind carries embers from a fire this hot; 0 below a breeze. */
export function emberReach(heat: number, wind: number): number {
  if (wind < 4) return 0;
  const lofted = Math.min(6, flameHeight(heat, 1) * 2);
  return lofted * (wind / Math.sqrt(GRAVITY * Math.max(0.1, lofted)));
}

/** Smoke made each second (kg/s): more from damp fuel and smouldering. */
export function smokeRate(state: FireState, fuel: Fuel, air: FireAir): number {
  const heat = heatRelease(state, fuel, air);
  const burning = heat / (fuel.heat * FIRE.efficiency);
  const smoulder = state.phase === 'embers' ? 0.3 : 0;
  return burning * (0.02 + 0.5 * state.moisture + smoulder);
}

/**
 * Throw `litres` of water on it: the water takes heat from the fuel; a fire
 * that cannot boil it off within ten seconds goes out, and the fuel is
 * left wet.
 */
export function douse(
  state: FireState,
  fuel: Fuel,
  litres: number,
  air: FireAir,
): FireState {
  const water = Math.max(0, litres);
  const wetted = state.moisture + water / Math.max(0.1, state.mass);
  if (state.phase === 'unlit' || state.phase === 'out')
    return { ...state, moisture: Math.min(3, wetted) };
  const heat = heatRelease(state, fuel, air);
  const killed = water * FIRE.steam > heat * 10;
  return {
    ...state,
    moisture: Math.min(3, wetted),
    phase: killed ? 'unlit' : state.phase,
    grown: killed ? 0 : state.grown * 0.6,
  };
}

/**
 * Rain on flames, and a gust on a new flame. Rain falling straight into a burning thing's flames takes heat as it
 * boils (`FIRE.steam` a litre), cooling the fuel's burning surface (much of it flashes off in the hot plume first):
 * the flames shrink each second by the rain's cooling over `hold` times the heat they give at full burn. Against a
 * fire's own regrowth (`growthIn`) that is a threshold: a drizzle barely slows an established fire, a downpour on an
 * exposed one puts it out within a few minutes. A gust blows out a flame
 * still just lit (under `newFlame` of its growth) when it is stronger than `gust` times the speed the flame's own
 * heat lifts it (flameTilt's rise), and never below a match's blowing-out wind; a burning liquid's broad pool is not
 * blown out. Thresholds tuned, unverified.
 */
export const RAIN_ON_FIRE = {
  hold: 1.5,
  newFlame: 0.1,
  gust: 2,
} as const;

/** How far a growing fire grows in `seconds` (share of its full burn): faster the more of it is already alight. */
const growthIn = (grown: number, fuel: Fuel, seconds: number) =>
  seconds / fuel.growth + (grown * seconds * 0.5) / fuel.growth;

/** Heat it would give at full growth now (W): what the rain's cooling is weighed against. */
const fullHeat = (state: FireState, fuel: Fuel, air: FireAir) =>
  heatRelease({ ...state, grown: 1 }, fuel, air);

/**
 * `litresPerSecond` of rain falling on a burning thing for `seconds` (after stepFire's own step): a growing fire grows
 * slower or shrinks; an established one holds while it would regrow faster than the rain beats it back, and otherwise
 * shrinks back to growing; embers are beaten down. Once no bigger than a just-lit flame it is out, left too wet to
 * relight until it dries. Unlit or out, unchanged (stepFire wets unlit fuel).
 */
export function rainCools(
  state: FireState,
  fuel: Fuel,
  litresPerSecond: number,
  air: FireAir,
  seconds: number,
): FireState {
  const water = Math.max(0, litresPerSecond);
  const dt = Math.max(0, seconds);
  if (water <= 0 || dt <= 0) return state;
  if (state.phase === 'unlit' || state.phase === 'out') return state;
  const full = fullHeat(state, fuel, air);
  if (full <= 0) return state;
  const beaten = ((water * FIRE.steam) / (RAIN_ON_FIRE.hold * full)) * dt;
  if (state.phase === 'flaming' && beaten <= growthIn(state.grown, fuel, dt))
    return state;
  const grown = state.grown - beaten;
  if (grown <= 0.02)
    return {
      ...state,
      phase: 'unlit',
      grown: 0,
      moisture: Math.max(state.moisture, fuel.ignitesBelow),
    };
  return {
    ...state,
    grown,
    phase: state.phase === 'flaming' ? 'growing' : state.phase,
  };
}

/** Whether a gust of `air.wind` blows this flame out: only one just lit, small enough that the wind beats its rise. */
export function blownOut(state: FireState, fuel: Fuel, air: FireAir): boolean {
  if (state.phase !== 'growing' || state.grown >= RAIN_ON_FIRE.newFlame)
    return false;
  const kilowatts = heatRelease(state, fuel, air) / 1000;
  const rise = Math.max(0.5, 1.9 * kilowatts ** 0.2);
  return air.wind >= Math.max(MATCH.blowsOut, RAIN_ON_FIRE.gust * rise);
}

/** Advance a fire by `seconds` in the wind and rain. */
export function stepFire(
  start: FireState,
  fuel: Fuel,
  air: FireAir,
  seconds: number,
  /** Sun drying unlit fuel (moisture share lost per hour). */
  drying = 0.05,
): FireState {
  const dt = Math.max(0, Math.min(1, seconds));
  const s = { ...start };
  // Rain wets it: each mm on its top is a litre per square metre.
  const rainWater =
    (Math.max(0, air.rain) / 3600) * dt * fuel.width * fuel.width;
  if (s.phase === 'unlit' || s.phase === 'out') {
    s.moisture = Math.max(
      0,
      s.moisture +
        rainWater / Math.max(0.1, s.mass) -
        (air.rain > 0 ? 0 : (drying / 3600) * dt),
    );
    return s;
  }
  s.age += dt;
  const heat = heatRelease(s, fuel, air);
  // Rain soaks the fuel; the fire's own heat dries what it is about to burn.
  s.moisture = Math.max(
    0,
    s.moisture +
      (rainWater - (heat * 0.02 * dt) / FIRE.steam) / Math.max(0.1, s.mass),
  );
  if (s.moisture >= fuel.ignitesBelow * 2) {
    // Too wet to keep burning: it dies with a hiss and must dry before it lights.
    return { ...s, phase: 'unlit', grown: 0 };
  }
  if (s.phase === 'growing') {
    // As `growthIn`, summed term by term (kept in this order so a fire steps exactly as it always has).
    s.grown = Math.min(
      1,
      s.grown + dt / fuel.growth + (s.grown * dt * 0.5) / fuel.growth,
    );
    if (s.grown >= 1) s.phase = 'flaming';
  }
  const burnt = heat / (fuel.heat * FIRE.efficiency);
  s.mass = Math.max(s.start * fuel.ash, s.mass - burnt * dt);
  s.peak = Math.max(s.peak, heat);
  const now = heatRelease(s, fuel, air);
  if (s.phase === 'flaming' && now < s.peak * FIRE.embers) s.phase = 'embers';
  if (s.phase === 'embers' && s.mass <= s.start * fuel.ash * 1.02)
    s.phase = 'out';
  return s;
}
