/**
 * Village ground and water: how the top 10 cm of a soil fills with rain,
 * drains, ponds into puddles when it cannot take more, and dries again in
 * the sun and wind; and what that wetness does — darker colour, less grip
 * underfoot, deeper footprints and ruts, no dust when damp. Laterite roads
 * drain fast and dry to red dust; paddy clay holds water and turns to
 * slippery mud; coastal sand drains at once and never gets muddy. Pure, so
 * it is unit-tested; soil properties are typical textbook values
 * (unverified).
 */

export interface Soil {
  name: string;
  /** Water the top 10 cm holds when full (mm). */
  holds: number;
  /** How fast water soaks in once it is wet through (mm/h), and how much faster into dry soil. */
  soaks: number;
  dryBoost: number;
  /** How fast it drains down when full (mm/h). */
  drains: number;
  /** Friction for a bare foot or a sandal, dry and soaked. */
  grip: { dry: number; wet: number };
  /** How deep (mm) a standing person's foot sinks, dry and soaked. */
  print: { dry: number; wet: number };
  /** How loose its dry surface is: 1 for a beaten laterite road, near 0 under grass. */
  loose: number;
  /** Below this wetness (0–1) it can smoke with dust. */
  dustyBelow: number;
  /** Soaked through, it turns to mud. */
  muddy: boolean;
}

export const SOILS = {
  laterite: {
    name: 'Laterite road',
    holds: 30,
    soaks: 8,
    dryBoost: 4,
    drains: 6,
    grip: { dry: 0.7, wet: 0.5 },
    print: { dry: 0, wet: 6 },
    loose: 1,
    dustyBelow: 0.15,
    muddy: false,
  },
  clay: {
    name: 'Paddy clay',
    holds: 45,
    soaks: 1,
    dryBoost: 3,
    drains: 0.5,
    grip: { dry: 0.75, wet: 0.2 },
    print: { dry: 1, wet: 80 },
    loose: 0.4,
    dustyBelow: 0.1,
    muddy: true,
  },
  loam: {
    name: 'Garden earth',
    holds: 35,
    soaks: 12,
    dryBoost: 3,
    drains: 3,
    grip: { dry: 0.7, wet: 0.35 },
    print: { dry: 2, wet: 35 },
    loose: 0.6,
    dustyBelow: 0.12,
    muddy: true,
  },
  sand: {
    name: 'Coastal sand',
    holds: 12,
    soaks: 150,
    dryBoost: 1.5,
    drains: 150,
    grip: { dry: 0.55, wet: 0.65 },
    print: { dry: 15, wet: 8 },
    loose: 0.9,
    dustyBelow: 0.2,
    muddy: false,
  },
} as const satisfies Record<string, Soil>;

export interface GroundWater {
  /** Water in the top 10 cm (mm). */
  stored: number;
  /** Water standing on top: puddles (mm). */
  ponded: number;
}

export const DRY_SOIL: GroundWater = { stored: 3, ponded: 0 };

/** The stage's rain control (0–1) as a rain rate: a drizzle near 1 mm/h to a 60 mm/h downpour. */
export const rainRate = (rain: number) =>
  60 * Math.min(1, Math.max(0, rain)) ** 2;

/** Saturation vapour pressure (kPa) of air at a temperature (°C), Tetens. */
const saturation = (celsius: number) =>
  0.611 * Math.exp((17.27 * celsius) / (celsius + 237.3));

/**
 * How fast open wet ground or a puddle loses water (mm/h): sunlight it
 * absorbs spent evaporating water (680 W/m² for each mm/h), plus wind
 * carrying off the humid air (unverified coefficient, humid coast at 75%).
 */
export function evaporationRate(
  sunlight: number,
  wind: number,
  air: number,
  humidity = 0.75,
): number {
  const energy = (0.6 * 0.8 * Math.max(0, sunlight)) / 680;
  const dryness = saturation(air) * (1 - Math.min(1, Math.max(0, humidity)));
  return energy + 0.04 * Math.max(0, wind) * dryness + 0.02;
}

const STEP_HOURS = 1 / 60;

/** Advance the ground's water by `hours` of rain (mm/h) and drying (mm/h). */
export function stepGround(
  start: GroundWater,
  soil: Soil,
  rain: number,
  evaporation: number,
  hours: number,
): GroundWater {
  const steps = Math.max(1, Math.ceil(hours / STEP_HOURS));
  const dt = hours / steps;
  let { stored, ponded } = start;
  for (let step = 0; step < steps && hours > 0; step += 1) {
    const share = stored / soil.holds;
    // Dry soil drinks fast; a full one only as fast as it drains below.
    const room = soil.holds - stored;
    const canSoak =
      soil.soaks * (1 + soil.dryBoost * Math.max(0, 1 - share)) * dt;
    const arriving = ponded + rain * dt;
    const soaked = Math.min(
      arriving,
      canSoak,
      room + soil.drains * share ** 4 * dt,
    );
    ponded = arriving - soaked;
    stored += soaked;
    stored -= soil.drains * (stored / soil.holds) ** 4 * dt;
    // Puddles dry first; then the soil, slower as it empties.
    let drying = evaporation * dt;
    const fromPuddle = Math.min(ponded, drying);
    ponded -= fromPuddle;
    drying -= fromPuddle;
    stored -= drying * Math.sqrt(Math.max(0, stored / soil.holds));
    stored = Math.min(soil.holds, Math.max(0, stored));
    ponded = Math.max(0, ponded);
  }
  return { stored, ponded };
}

/** How wet the ground is, 0 (bone dry) to 1 (soaked). */
export const wetness = (ground: GroundWater, soil: Soil) =>
  Math.min(1, Math.max(0, ground.stored / soil.holds));

/**
 * How wet its surface is: water standing on top soaks the top centimetre
 * however dry the soil below, so a puddled clay field is slick at once.
 */
export const surfaceWetness = (ground: GroundWater, soil: Soil) =>
  Math.min(1, wetness(ground, soil) + ground.ponded / 5);

export type GroundState = 'dusty' | 'dry' | 'damp' | 'wet' | 'mud' | 'puddled';

export function groundState(ground: GroundWater, soil: Soil): GroundState {
  const share = wetness(ground, soil);
  if (ground.ponded > 1) return 'puddled';
  if (share >= 0.75 && soil.muddy) return 'mud';
  if (share >= 0.45) return 'wet';
  if (share >= soil.dustyBelow + 0.1) return 'damp';
  return share < soil.dustyBelow ? 'dusty' : 'dry';
}

const smooth = (x: number) => {
  const t = Math.min(1, Math.max(0, x));
  return t * t * (3 - 2 * t);
};

/** Friction underfoot. */
export function gripOf(ground: GroundWater, soil: Soil): number {
  const share = smooth((surfaceWetness(ground, soil) - 0.2) / 0.6);
  const puddle = ground.ponded > 1 && soil.muddy ? 0.8 : 1;
  return (soil.grip.dry + (soil.grip.wet - soil.grip.dry) * share) * puddle;
}

/** How deep (mm) a standing person's foot sinks; twice as deep walking or running. */
export function footprintDepth(ground: GroundWater, soil: Soil): number {
  const share = surfaceWetness(ground, soil) ** 2;
  return soil.print.dry + (soil.print.wet - soil.print.dry) * share;
}

/**
 * How deep (mm) a wheel ruts the ground: a footprint's depth scaled by how
 * much harder it presses (a person stands at about 25 kPa; a bicycle tyre
 * about 300, a car tyre about 200; unverified), sublinearly.
 */
export function rutDepth(
  ground: GroundWater,
  soil: Soil,
  pressureKpa: number,
): number {
  return (
    footprintDepth(ground, soil) * Math.sqrt(Math.max(0, pressureKpa) / 25)
  );
}

/** How readily its surface gives up dust to the wind, 0–1: dry and loose. */
export function dustiness(ground: GroundWater, soil: Soil): number {
  const share = wetness(ground, soil);
  if (ground.ponded > 0.1 || share >= soil.dustyBelow) return 0;
  return soil.loose * (1 - share / soil.dustyBelow);
}

/** How much darker wet soil looks, 0–1 (water in the pores darkens it). */
export const darkening = (ground: GroundWater, soil: Soil) =>
  0.45 * smooth(surfaceWetness(ground, soil) / 0.6);
