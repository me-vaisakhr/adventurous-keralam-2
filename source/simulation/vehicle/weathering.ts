import type { TyreGround } from '../tyre.js';
import { clamp } from './units.js';

/**
 * Weathering, a part of every vehicle (docs/superpowers/specs/2026-10-29-vehicle-weathering-design.md): what the
 * road and the weather leave on it, by zone, as a real one gathers and loses it. Each vehicle supplies its own
 * `WeatheringSpec` (how fast each zone takes mud and dust from its wheels, how exposed each is to the rain, which
 * glass it has and whether that glass is wiped); the state and the rates are shared.
 *
 * - **Mud.** Through wet mud, wet laterite or a muddy puddle the tyres throw mud: the wheels first, then the zones
 *   behind and above them (a saloon's sills, arches, rear panel; an open vehicle's riders' legs); more with speed (or
 *   a spinning wheel) and wetter ground. It lands wet and dries (a ten-minute time constant, slower in damp air); rain
 *   wets it again.
 * - **Dust.** On dry laterite (murram) the dust cloud the vehicle raises settles back on it, heaviest where its wake
 *   pulls the cloud in.
 * - **Washing.** Rain washes what it reaches: dust first, part of it turned to streaky mud on the way, wet mud faster
 *   than dried. Standing water (a ford) rinses the lower body and the wheels. Wipers clear their arcs of the
 *   windscreen's dust only while the glass is wet.
 * - **Rain on the glass.** Drops gather on each pane: a windscreen drives into the rain and takes more at speed, a
 *   rear window sits in the wake and takes less; at speed the air clears some off the windscreen and side glass. Once
 *   the rain stops they run off and dry over about a minute.
 *
 * Amounts are coverage 0–1 (how much of the zone is covered, as drawn). `stepWeathering` changes the state in place,
 * so a frame allocates nothing. First figures, set against the renders; real rates vary widely with soil and speed.
 */

/**
 * The zones: the body's front, sides, rear and roof (or canopy, canvas top), the lower body (sills, arches, wings
 * behind the wheels, mudguards), the wheels and tyres, and the riders (an open vehicle's people and seats; a closed
 * car's take none).
 */
export const WEATHER_ZONES = [
  'front',
  'sides',
  'rear',
  'roof',
  'lower',
  'wheels',
  'riders',
] as const;
export type WeatherZone = (typeof WEATHER_ZONES)[number];

/** The glass a vehicle may have: a windscreen, a rear window, side glass. */
export const WEATHER_PANES = ['screen', 'rear', 'sides'] as const;
export type WeatherPane = (typeof WEATHER_PANES)[number];

export interface ZoneDirt {
  /** Mud's cover 0–1. */
  mud: number;
  /** How wet that mud is, 0 dried hard – 1 fresh. */
  wet: number;
  /** Dust's cover 0–1. */
  dust: number;
}

export interface VehicleWeathering {
  zones: Record<WeatherZone, ZoneDirt>;
  /** The windscreen's dust film outside the wipers' arcs, and inside them (0–1; both the same without wipers). */
  screenDust: number;
  wipedDust: number;
  /** Rain drops' cover on each pane 0–1 (0 on a pane the vehicle does not have). */
  drops: Record<WeatherPane, number>;
  /** How fast drops are landing on the windscreen now (a share of the glass a second), for its wiped arcs. */
  screenRate: number;
  /** What the tyres throw this frame, 0–1 (for the particles): mud spray, a dust cloud, water spray. */
  thrown: { mud: number; dust: number; water: number };
}

/** Where the vehicle is and what the weather does, this frame. */
export interface WeatherConditions {
  /** The ground under it; any other name (a gravel road) counts as loose stony ground. */
  surface: TyreGround | (string & {});
  /** The ground's wetness 0–1 (rain on it, a wet patch). */
  wetness: number;
  /** Standing water's depth over the ground (m). */
  water: number;
  /** Ground speed (m/s, either way). */
  speed: number;
  /** How fast a driven wheel's tread slips over the ground (m/s): a wheel spinning in mud throws it while stuck. */
  slip?: number;
  /** Rain falling now 0 – 1 (heavy). */
  rain: number;
  /** Relative humidity 0–1. */
  humidity: number;
  /** The wipers are sweeping (ignored without wipers). */
  wipers?: boolean;
}

/** One vehicle's weathering: by zone, mud a second at full splash, dust a second at full dust, its share of the rain. */
export interface WeatheringSpec {
  mud: Record<WeatherZone, number>;
  dust: Record<WeatherZone, number>;
  rain: Record<WeatherZone, number>;
  /** The glass it has; the windscreen's dust a second at full dust; whether wipers sweep the windscreen. */
  panes: Readonly<Record<WeatherPane, boolean>>;
  screenDust: number;
  wipers: boolean;
}

export const WEATHERING = {
  /** The speed (m/s) at which mud splashes at its full rate, and dust rises at its full rate; both grow to `most`×. */
  splashSpeed: 8,
  dustSpeed: 10,
  most: 1.5,
  /** Below this speed (m/s) dust does not rise. */
  dustFrom: 2,
  /** Mud's drying time constant (s) at humidity 0.6, longer in damper air (about 12 min in Kerala's 0.75). */
  dryTau: 600,
  /** Rain wets dried mud again at this rate a second (at full rain). */
  rewet: 0.05,
  /** Full rain washes dust off a fully exposed face with this time constant (s); wet mud and dried mud with these. */
  dustWash: 60,
  wetMudWash: 300,
  dryMudWash: 720,
  /** The share of dust washed by rain that stays on as streaky mud. */
  streaks: 0.35,
  /**
   * Water this deep (m) or more rinses at the full rate (`rinse` a second at walking pace and over, wet mud; dried
   * mud and dust come off at `dried` of it); shallower splashes.
   */
  ford: 0.12,
  rinse: 0.3,
  dried: 0.4,
  /** Standing water shallower than this (m) is a puddle: it splashes the ground's mud. */
  puddle: 0.03,
  /** Drops land on a pane at `dropRate` of the glass a second in full rain; once it stops they go with time constant `dropTau` (s). */
  dropRate: 0.6,
  dropTau: 20,
  /** The air starts clearing the windscreen's drops at `airFrom` (m/s), at most `airClear` a second by `airFull`. */
  airFrom: 8,
  airFull: 18,
  airClear: 0.25,
  /** Wipers sweeping wet glass clear their arcs' dust at this rate a second; dry glass hardly at all. */
  wipeWet: 0.5,
  wipeDry: 0.01,
} as const;

/** Mud's and dust's sources by the ground and how wet it is: sticky splash 0–1, dust 0–1. */
export function groundDirt(
  surface: string,
  wetness: number,
): { muddy: number; dusty: number } {
  const wet = clamp(wetness, 0, 1);
  const dry = 1 - wet;
  switch (surface) {
    case 'mud':
      return { muddy: 0.3 + 0.7 * wet, dusty: 0.4 * dry * dry };
    case 'laterite': {
      // Red murram: dust when dry, a sticky red slurry once well wet.
      const soaked = clamp((wet - 0.2) / 0.6, 0, 1);
      return {
        muddy: 0.55 * soaked * soaked * (3 - 2 * soaked),
        dusty: clamp(1 - wet / 0.3, 0, 1),
      };
    }
    case 'grass':
      return { muddy: 0.1 * wet, dusty: 0.05 * dry };
    case 'tar':
      // A wet road's grime; a dry one's little dust.
      return { muddy: 0.04 * wet, dusty: 0.02 * dry };
    default:
      // Loose stony ground (a gravel or murram road): dusty dry, gritty wet.
      return { muddy: 0.2 * wet, dusty: 0.6 * dry };
  }
}

const zone = (): ZoneDirt => ({ mud: 0, wet: 0, dust: 0 });

export function newWeathering(): VehicleWeathering {
  return {
    zones: {
      front: zone(),
      sides: zone(),
      rear: zone(),
      roof: zone(),
      lower: zone(),
      wheels: zone(),
      riders: zone(),
    },
    screenDust: 0,
    wipedDust: 0,
    drops: { screen: 0, rear: 0, sides: 0 },
    screenRate: 0,
    thrown: { mud: 0, dust: 0, water: 0 },
  };
}

/** A wash: every zone clean, the glass left wet (it dries off in a minute). */
export function washWeathering(
  state: VehicleWeathering,
  spec: WeatheringSpec,
): void {
  for (const name of WEATHER_ZONES) {
    const each = state.zones[name];
    each.mud = 0;
    each.wet = 0;
    each.dust = 0;
  }
  state.screenDust = 0;
  state.wipedDust = 0;
  for (const pane of WEATHER_PANES)
    if (spec.panes[pane]) state.drops[pane] = Math.max(state.drops[pane], 0.6);
}

/** Adds `amount` of fresh (wet) mud to a zone. */
function splash(each: ZoneDirt, amount: number): void {
  if (amount <= 0) return;
  const added = amount * (1 - each.mud);
  const total = each.mud + added;
  each.wet = total > 0 ? (each.wet * each.mud + added) / total : 0;
  each.mud = total;
}

/** The share removed by a process with this rate (1/s) over `dt`. */
const share = (rate: number, dt: number) =>
  rate > 0 ? 1 - Math.exp(-rate * dt) : 0;

/** A pane's drops after `dt`: landing at `rate` (share a second), going at `clear` a second (exact for constant rates). */
function drops(cover: number, rate: number, clear: number, dt: number): number {
  const total = rate + clear;
  if (total <= 0) return cover;
  const target = rate / total;
  return target + (cover - target) * Math.exp(-total * dt);
}

export function stepWeathering(
  state: VehicleWeathering,
  at: WeatherConditions,
  dt: number,
  spec: WeatheringSpec,
): void {
  if (!(dt > 0)) return;
  const W = WEATHERING;
  const speed = Math.abs(at.speed);
  const rain = clamp(at.rain, 0, 1);
  const water = Math.max(0, at.water);
  const standing = water > 0.005;
  const source = groundDirt(at.surface, standing ? 1 : at.wetness);
  // Deep water rinses rather than splashing; a shallow puddle splashes the mud under it.
  const deep = clamp((water - W.puddle) / (W.ford - W.puddle), 0, 1);
  const muddy = standing
    ? Math.max(source.muddy, 0.25) * (1 - deep)
    : source.muddy;
  // A spinning wheel throws as if it were going as fast as its tread slips.
  const throwSpeed = Math.max(speed, Math.abs(at.slip ?? 0));
  const splashing = clamp(throwSpeed / W.splashSpeed, 0, W.most);
  const rising =
    rain > 0.05
      ? 0
      : clamp((speed - W.dustFrom) / (W.dustSpeed - W.dustFrom), 0, W.most);
  const dust = source.dusty * rising;
  const rolling = throwSpeed > 0.2 ? clamp(0.25 + splashing, 0, W.most) : 0;
  const rinsing = standing
    ? deep * (0.3 + 0.7 * clamp(speed / 1.5, 0, 1)) * W.rinse
    : 0;
  const dryTau = W.dryTau / Math.max(0.2, 1.6 - clamp(at.humidity, 0, 1));
  const drying = Math.exp(-dt / dryTau);

  for (const name of WEATHER_ZONES) {
    const each = state.zones[name];
    const exposed = spec.rain[name];
    // Mud thrown up (the wheels pick it up even at a crawl).
    splash(
      each,
      spec.mud[name] * muddy * (name === 'wheels' ? rolling : splashing) * dt,
    );
    // Dust settling from the cloud.
    each.dust += (1 - each.dust) * share(spec.dust[name] * dust, dt);
    // Rain: dust washed, some of it left as streaky mud; mud wetted and washed.
    if (rain > 0 && exposed > 0) {
      const washed = each.dust * share((rain * exposed) / W.dustWash, dt);
      each.dust -= washed;
      splash(each, washed * W.streaks);
      each.wet += (1 - each.wet) * share(rain * exposed * W.rewet, dt);
      const mudWash =
        rain *
        exposed *
        (each.wet / W.wetMudWash + (1 - each.wet) / W.dryMudWash);
      each.mud *= 1 - share(mudWash, dt);
    }
    // A ford rinses the lower body and wheels (and, at speed, the sides' and riders' feet a little).
    const rinse =
      name === 'lower' || name === 'wheels'
        ? rinsing
        : (name === 'sides' || name === 'riders') && speed > 3
          ? rinsing * 0.2
          : 0;
    if (rinse > 0) {
      each.mud *= 1 - share(rinse * (W.dried + (1 - W.dried) * each.wet), dt);
      each.dust *= 1 - share(rinse * W.dried, dt);
      each.wet += (1 - each.wet) * share(rinse * 4, dt);
    }
    each.wet *= drying;
    if (each.mud < 1e-7) {
      each.mud = 0;
      each.wet = 0;
    }
    if (each.dust < 1e-7) each.dust = 0;
  }

  // The windscreen's dust film, inside and outside the wipers' arcs.
  if (spec.panes.screen) {
    const gain = share(spec.screenDust * dust, dt);
    state.screenDust += (1 - state.screenDust) * gain;
    state.wipedDust += (1 - state.wipedDust) * gain;
    if (rain > 0) {
      const kept = 1 - share(rain / W.dustWash, dt);
      state.screenDust *= kept;
      state.wipedDust *= kept;
    }
    if (spec.wipers && at.wipers) {
      const wetGlass = rain > 0.05 || state.drops.screen > 0.1;
      state.wipedDust *= 1 - share(wetGlass ? W.wipeWet : W.wipeDry, dt);
    }
  }

  // Rain on the glass.
  const ahead = speed / 6.5;
  const air = clamp((speed - W.airFrom) / (W.airFull - W.airFrom), 0, 1);
  const dry = rain > 0.02 ? 0 : 1 / W.dropTau;
  const land = rain * W.dropRate;
  state.screenRate = spec.panes.screen ? land * (1 + 0.8 * ahead) : 0;
  state.drops.screen = spec.panes.screen
    ? drops(state.drops.screen, state.screenRate, dry + air * W.airClear, dt)
    : 0;
  state.drops.rear = spec.panes.rear
    ? drops(state.drops.rear, land / (1 + ahead * 0.65), dry, dt)
    : 0;
  state.drops.sides = spec.panes.sides
    ? drops(
        state.drops.sides,
        land * (0.6 + 0.2 * clamp(ahead / 1.5, 0, 1)),
        dry + air * W.airClear * 0.6,
        dt,
      )
    : 0;

  // What is thrown this frame, for the particles.
  state.thrown.mud = clamp(
    muddy * clamp(throwSpeed / W.splashSpeed, 0, 1),
    0,
    1,
  );
  state.thrown.dust = clamp(dust / W.most, 0, 1);
  state.thrown.water = clamp(
    clamp(water / 0.1, 0, 1) * clamp(speed / 4, 0, 1) +
      // A wet hard road's fine spray at speed (soft wet ground throws mud instead).
      (standing
        ? 0
        : clamp(at.wetness, 0, 1) *
          (1 - source.muddy) *
          clamp((speed - 5) / 10, 0, 1) *
          0.35),
    0,
    1,
  );
}

/** The muddiest and the dustiest zone and how covered each is, for a readout. */
export function weatheringSummary(state: VehicleWeathering): {
  mud: number;
  dust: number;
  muddiest: WeatherZone;
  dustiest: WeatherZone;
} {
  let muddiest: WeatherZone = 'lower';
  let dustiest: WeatherZone = 'rear';
  for (const name of WEATHER_ZONES) {
    if (state.zones[name].mud > state.zones[muddiest].mud) muddiest = name;
    if (state.zones[name].dust > state.zones[dustiest].dust) dustiest = name;
  }
  return {
    mud: state.zones[muddiest].mud,
    dust: state.zones[dustiest].dust,
    muddiest,
    dustiest,
  };
}
