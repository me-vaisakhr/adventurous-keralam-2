import { flowering, riceStage, topsoil, type RiceStage } from './growth.js';

/**
 * The small plants of the village through the year, day by day, as data
 * and plain curves: grass growing fast with the rains and browning in the
 * dry months, coming back after it is cut, its seed heads after the
 * monsoon, a path worn by feet that greens over when left; the
 * touch-me-not (thottavadi) folding its leaflets at a touch and at
 * nightfall; rice from nursery to golden heads; a croton's colours
 * brightening in sun; a plantain from sucker to bunch, its great leaves
 * shredding in the wind, toppling in a monsoon gust when heavy and unpropped.
 * Rates and thresholds are rounded from general knowledge of Kerala
 * gardens and fields (unverified).
 */

const clamp = (value: number, low = 0, high = 1) =>
  Math.min(high, Math.max(low, value));

/** How fast grass grows a day (m) on a day: fast in wet soil, barely at all in the dry months. */
export const grassGrowth = (day: number) => 0.002 + 0.016 * topsoil(day);

/**
 * Grass's height (m) `sinceCut` days after it was cut to stubble (about
 * 3 cm), on `day`: growing at the season's rate, levelling at about half a
 * metre where nobody cuts it.
 */
export function grassHeight(day: number, sinceCut: number): number {
  const stubble = 0.03;
  const most = 0.5;
  const grown = stubble + grassGrowth(day) * Math.max(0, sinceCut);
  // Taller grass grows more slowly, levelling off.
  return (
    most - (most - stubble) * Math.exp(-(grown - stubble) / (most - stubble))
  );
}

/** How much of the grass is in seed head (0–1): after the monsoon, October to December. */
export const grassHeads = (day: number) => flowering('grass', day);

/** A worn path (0 untouched … 1 bare earth) after `days` left alone: it greens over in a few weeks when the soil is wet. */
export const pathRecovered = (wear: number, days: number, day: number) =>
  clamp(wear * Math.exp(-days * (0.02 + 0.1 * topsoil(day))));

/** One more pass of feet over a spot wears it this much (0–1). */
export const FOOTSTEP_WEAR = 0.06;

/**
 * How open a touch-me-not's leaflets are (0 folded, 1 spread): they fold
 * within a couple of seconds of a touch and open again over about ten
 * minutes; they fold at dusk and open at dawn.
 */
export function mimosaOpen(hour: number, sinceTouch: number): number {
  const h = ((hour % 24) + 24) % 24;
  const daylight =
    h < 5.5 || h > 19 ? 0 : h < 6.5 ? h - 5.5 : h > 18 ? 19 - h : 1;
  // Folding within two seconds of a touch, staying shut a minute, opening over the next nine.
  const touch =
    sinceTouch < 2
      ? 1 - sinceTouch / 2
      : sinceTouch < 60
        ? 0
        : (sinceTouch - 60) / 540;
  return clamp(daylight) * clamp(touch);
}

export interface Rice {
  stage: RiceStage;
  /** Height of the leaves (m), tillers on a hill, how far the heads have come out (0–1), how ripe the grain is (0 milky green … 1 hard and golden), and how far the heads bow (0–1). */
  height: number;
  tillers: number;
  heads: number;
  grain: number;
  bow: number;
}

/** A rice hill `age` days from sowing (see `riceStage`). */
export function riceAt(age: number): Rice {
  const stage = riceStage(age);
  const height =
    age < 25
      ? 0.05 + 0.2 * (age / 25)
      : age < 35
        ? 0.22
        : 0.22 + 0.68 * clamp((age - 35) / 60) ** 0.8;
  return {
    stage,
    height,
    tillers: Math.round(age < 35 ? 2 : 2 + 14 * clamp((age - 35) / 35)),
    heads: clamp((age - 70) / 15),
    grain: clamp((age - 90) / 30),
    bow: clamp((age - 85) / 30),
  };
}

/** How vivid a croton's reds and yellows are (0 shade-green … 1 blazing) for the hours of direct sun it gets a day. */
export const crotonColour = (sunHours: number) => clamp(0.25 + sunHours / 8);

export interface Plantain {
  /** Height of the pseudostem (m); leaves standing; bunch filled (0 none … 1 full). */
  height: number;
  leaves: number;
  bunch: number;
  /** Hands opened so far: the bud lifts one bract after another, a hand of fingers under each. */
  hands: number;
  /** Whether the bud (koombu, kodappan) still hangs at the stalk's end. */
  bud: boolean;
  /** How far the shoot has come (0 still inside the stem, 0.5 standing upright out of the top, 1 bent over and hanging). */
  shoot: number;
  /** The bud's length (m): full when it first hangs, shrinking as it opens its last bracts. */
  budLength: number;
  /** The bare stalk between the last hand and the bud, lengthening as the bud goes on down (m). */
  male: number;
}

/** When the shoot shows (days from the sucker), how long it takes to stand out of the top and bend over, how long each hand takes to open, and the hands a bunch has. */
export const SHOOT = {
  shows: 205,
  upright: 7,
  over: 6,
  handEvery: 2.5,
  hands: 9,
} as const;

/**
 * A plantain `age` days from its sucker (see `plantainStage` in growth.ts):
 * the pseudostem and leaves growing; the shoot pushing up out of the top,
 * bending over and hanging; its bud lifting bract after bract, a hand of
 * fingers under each, then going on down the lengthening bare stalk as it
 * shrinks; the fingers filling for about three months.
 */
export function plantainAt(age: number, budCut = false): Plantain {
  const height = 0.4 + 2.8 * clamp(age / 210) ** 0.8;
  const out = age - SHOOT.shows;
  const shoot =
    out < 0
      ? 0
      : out < SHOOT.upright
        ? 0.5 * (out / SHOOT.upright)
        : 0.5 + 0.5 * clamp((out - SHOOT.upright) / SHOOT.over);
  const hanging = out - SHOOT.upright - SHOOT.over;
  const hands =
    hanging <= 0
      ? 0
      : Math.min(SHOOT.hands, Math.ceil(hanging / SHOOT.handEvery));
  const lastHand = SHOOT.hands * SHOOT.handEvery;
  const beyond = Math.max(0, hanging - lastHand);
  return {
    height,
    leaves: Math.round(3 + 9 * clamp(age / 150)),
    bunch: hanging <= 0 ? 0 : clamp(hanging / 100),
    hands,
    bud: out >= 0 && !budCut && age < 335,
    shoot,
    budLength: 0.32 - 0.12 * clamp(beyond / 60),
    // About a centimetre a day down the bare stalk after the last hand.
    male: Math.min(0.6, beyond * 0.01),
  };
}

/**
 * How shredded a plantain leaf is (0 whole … 1 in strips to the midrib)
 * after so much wind (m/s-hours above a light breeze): its blade splits
 * along the veins, which spares the plant in a storm.
 */
export const leafShreds = (windDose: number) =>
  clamp(1 - Math.exp(-windDose / 40));

/** Wind (m/s) above a light breeze adds this much dose an hour. */
export const shredDose = (wind: number, hours: number) =>
  Math.max(0, wind - 3) * hours;

/**
 * The wind (m/s) that topples a plantain: lower the heavier its bunch and
 * the softer the ground; a bamboo prop holds it.
 */
export function plantainTopples(
  bunch: number,
  soilWet: number,
  propped: boolean,
): number {
  if (propped) return Infinity;
  return 13 - 5 * clamp(bunch) - 2 * clamp(soilWet);
}

/**
 * A slender stem (an arecanut, a coconut, a plantain) bending in the wind
 * as a beam fixed at the ground: the wind's drag on the crown (and on the
 * stem) pushes the top over by F·L³ / 3EI, the pull growing with the
 * square of the wind speed; the stem rocks back and forth about that lean
 * at its own natural period, gusts setting it swinging. Sizes, stiffness
 * and drag are rounded estimates (unverified).
 */
export interface Stem {
  /** Height (m), diameter (m), stiffness (Young's modulus, Pa), the crown's area to the wind (m²) and drag coefficient, the crown's mass and the stem's (kg), and how fast a swing dies away (damping ratio). */
  height: number;
  diameter: number;
  stiffness: number;
  crownArea: number;
  drag: number;
  crownMass: number;
  stemMass: number;
  damping: number;
}

export const STEMS = {
  // A pole-thin stem 13 m tall under a small crown: it whips furthest of all.
  arecanut: {
    height: 13,
    diameter: 0.15,
    stiffness: 5e9,
    crownArea: 4,
    drag: 0.5,
    crownMass: 40,
    stemMass: 100,
    damping: 0.06,
  },
  // A thick, stiff trunk under a big crown: the trunk barely moves; its fronds toss.
  coconut: {
    height: 12,
    diameter: 0.32,
    stiffness: 8e9,
    crownArea: 20,
    drag: 0.4,
    crownMass: 250,
    stemMass: 500,
    damping: 0.08,
  },
  // A soft, watery pseudostem under great leaves: it leans and rocks heavily.
  plantain: {
    height: 3,
    diameter: 0.24,
    stiffness: 6e7,
    crownArea: 6,
    drag: 0.6,
    crownMass: 15,
    stemMass: 45,
    damping: 0.12,
  },
} as const satisfies Record<string, Stem>;

const AIR = 1.2;
const bendStiffness = (stem: Stem) =>
  (3 * stem.stiffness * Math.PI * stem.diameter ** 4) / 64 / stem.height ** 3;

/** The push of a wind (m/s) on the crown, with the stem's own drag taken to the top (N). */
export function stemPush(stem: Stem, wind: number): number {
  const crown = 0.5 * AIR * stem.drag * stem.crownArea * wind * Math.abs(wind);
  const trunk =
    0.5 * AIR * 1 * stem.diameter * stem.height * wind * Math.abs(wind) * 0.375;
  return crown + trunk;
}

/** How far the top leans (m) in a steady wind (m/s). */
export const stemLean = (stem: Stem, wind: number) =>
  stemPush(stem, wind) / bendStiffness(stem);

/** The mass that swings with the top: the crown and about a quarter of the stem (kg). */
const swinging = (stem: Stem) => stem.crownMass + 0.24 * stem.stemMass;

/** How long one swing back and forth takes (s). */
export const stemPeriod = (stem: Stem) =>
  2 * Math.PI * Math.sqrt(swinging(stem) / bendStiffness(stem));

/** Where the top is (m, from upright) and how fast it moves, across the wind's two directions. */
export interface StemState {
  x: number;
  z: number;
  vx: number;
  vz: number;
}

/** Swing the top on by `seconds` under a wind (m/s, as a vector), as a damped spring pushed by the drag. */
export function stepStem(
  state: StemState,
  stem: Stem,
  wind: { x: number; z: number },
  seconds: number,
): StemState {
  const k = bendStiffness(stem);
  const m = swinging(stem);
  const c = 2 * stem.damping * Math.sqrt(k * m);
  let { x, z, vx, vz } = state;
  // Small steps keep the spring steady at any frame rate.
  const steps = Math.max(1, Math.ceil(seconds / 0.02));
  const dt = seconds / steps;
  for (let step = 0; step < steps; step += 1) {
    // Drag acts on the air moving past the swinging top.
    const relX = wind.x - vx;
    const relZ = wind.z - vz;
    const speed = Math.hypot(relX, relZ);
    const push = speed > 0 ? stemPush(stem, speed) / speed : 0;
    const ax = (push * relX - k * x - c * vx) / m;
    const az = (push * relZ - k * z - c * vz) / m;
    vx += ax * dt;
    vz += az * dt;
    x += vx * dt;
    z += vz * dt;
  }
  return { x, z, vx, vz };
}

/**
 * How a plantain gives way in the wind: the wind's push on its leaves at
 * the top of the stem and the bunch's weight hanging off to one side bend
 * it at the foot (N·m). A soft pseudostem snaps partway up when that
 * passes its strength; on soaked ground the corm's grip gives first and the
 * whole plant tears out and goes over. A bamboo prop under the bunch takes
 * most of the load. Strengths are rounded estimates (unverified).
 */
export const PLANTAIN_HOLD = {
  /** The bending moment the pseudostem snaps at (N·m), and where it breaks (share of its height). */
  snaps: 520,
  breaksAt: 0.45,
  /** The corm's grip in firm ground and in soaked ground (N·m). */
  gripDry: 1100,
  gripWet: 380,
  /** The bunch hangs about this far out from the stem's line (m). */
  bunchOut: 0.45,
  /** The share of the load a prop leaves on the plant. */
  propped: 0.3,
} as const;

/** The bending moment at a plantain's foot (N·m) from a wind (m/s) and its bunch (kg). */
export function plantainLoad(
  height: number,
  bunchKg: number,
  wind: number,
): number {
  const stem = { ...STEMS.plantain, height };
  return (
    stemPush(stem, wind) * height * 0.85 +
    bunchKg * 9.81 * PLANTAIN_HOLD.bunchOut
  );
}

export type PlantainFailure = 'stands' | 'snaps' | 'uproots';

/** Whether a plantain stands, snaps partway up, or tears out at its foot in this wind on this ground (0 dry … 1 soaked). */
export function plantainFails(
  height: number,
  bunchKg: number,
  wind: number,
  soilWet: number,
  propped: boolean,
): PlantainFailure {
  const load =
    plantainLoad(height, bunchKg, wind) * (propped ? PLANTAIN_HOLD.propped : 1);
  const grip =
    PLANTAIN_HOLD.gripDry +
    (PLANTAIN_HOLD.gripWet - PLANTAIN_HOLD.gripDry) * clamp(soilWet);
  // Partway up, the stem carries a little less than the whole load.
  const atBreak = load * (1 - PLANTAIN_HOLD.breaksAt * 0.6);
  if (load > grip && grip <= PLANTAIN_HOLD.snaps) return 'uproots';
  if (atBreak > PLANTAIN_HOLD.snaps) return 'snaps';
  if (load > grip) return 'uproots';
  return 'stands';
}

/**
 * The village's usual wind through the year (m/s, a month's mean): calm in
 * the cool dry months, rising with the pre-monsoon storms, strongest and
 * gustiest through the south-west monsoon (rounded, unverified).
 */
const MONTH_WIND = [2, 2, 2.5, 3.5, 4, 6, 6.5, 6, 4.5, 3.5, 3, 2] as const;
export const seasonWind = (day: number) =>
  MONTH_WIND[Math.floor((((((day - 1) % 365) + 365) % 365) / 365) * 12)] ?? 3;

/**
 * The wind a plantain leaf has taken (m/s-hours over a light breeze) from
 * the day it unrolled to `day`: the gusty hours of each day, more the more
 * the month's wind runs over 3 m/s (a monsoon month tears a leaf to ribbons,
 * the calm cool months barely touch it); a sheltered plant (0 open … 1 in the
 * lee of a house) takes far less, and a tough leaf (0.5–1.5) tears less.
 */
export function leafWindDose(
  born: number,
  day: number,
  shelter: number,
  toughness: number,
): number {
  let dose = 0;
  for (let d = Math.ceil(born); d <= day; d += 1)
    dose += Math.max(0, seasonWind(d) - 3) * 0.8;
  // A lee cuts the gusts far more than in proportion: the eddies behind a house are mild.
  return (dose * (1 - clamp(shelter)) ** 2) / Math.max(0.3, toughness);
}

export type PlantainLeafStage =
  | 'rolled'
  | 'green'
  | 'yellowing'
  | 'dead'
  | 'fallen';

/** Each leaf's life (days from unrolling): green, yellowing, dead and hanging down the stem, then falling. */
export const PLANTAIN_LEAF = {
  every: 12,
  first: 20,
  rolled: 8,
  green: 135,
  yellowing: 155,
  falls: 185,
} as const;

export interface PlantainLeafState {
  /** Its index from the first leaf, the day (from the sucker) it unrolled, its age and stage. */
  index: number;
  born: number;
  age: number;
  stage: PlantainLeafStage;
}

/**
 * A plantain's leaves `age` days from its sucker: a new one about every
 * twelve days until the shoot comes (no more after), each living its
 * course to yellow, die, hang and fall.
 */
export function plantainLeaves(age: number): PlantainLeafState[] {
  const leaves: PlantainLeafState[] = [];
  for (
    let index = 0, born = PLANTAIN_LEAF.first;
    born <= Math.min(age, SHOOT.shows);
    index += 1, born += PLANTAIN_LEAF.every
  ) {
    const leafAge = age - born;
    const stage: PlantainLeafStage =
      leafAge < PLANTAIN_LEAF.rolled
        ? 'rolled'
        : leafAge < PLANTAIN_LEAF.green
          ? 'green'
          : leafAge < PLANTAIN_LEAF.yellowing
            ? 'yellowing'
            : leafAge < PLANTAIN_LEAF.falls
              ? 'dead'
              : 'fallen';
    leaves.push({ index, born, age: leafAge, stage });
  }
  return leaves;
}
