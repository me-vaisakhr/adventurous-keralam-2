/**
 * Real-world sizes, weights and simple physics of the village's coconut palms
 * and plantains (living plants design, M7/M8). Figures are typical of Kerala
 * varieties around 1980; they drive falling objects, harvesting and impacts.
 */

/** Standard gravity (m/s²). */
export const GRAVITY = 9.81;

export const COCONUT = {
  /** A ripe nut in its husk: 1.2–2 kg; this is a typical one. */
  nutMassKg: 1.5,
  nutDiameterM: 0.22,
  /** A tender (green) nut is heavier with water. */
  tenderNutMassKg: 2.0,
  /** A green frond 4–6 m long weighs 10–15 kg; a dry one 3–5 kg. */
  greenFrondMassKg: 12,
  dryFrondMassKg: 4,
  frondLengthM: 4.5,
  trunkDiameterM: 0.32,
  /** Nuts a bearing palm gives a year: 50–80. */
  nutsPerYear: 65,
} as const;

export const PLANTAIN = {
  /** A cut bunch (Nendran–Poovan sizes): 8–25 kg; this is a typical one. */
  bunchMassKg: 12,
  /** The pseudostem is mostly water: 30–60 kg, 0.2–0.3 m across. */
  stemMassKg: 45,
  stemDiameterM: 0.24,
  leafMassKg: 1.2,
  dryLeafMassKg: 0.2,
  leafLengthM: 2.3,
  /** A vakathi (billhook) fells a stem in a few strokes: it is soft. */
  strokesToFell: 3,
  /**
   * A stem snaps when struck with about this much momentum (kg·m/s): a
   * strong kick barely does, a bicycle at speed might, a car or bus always.
   */
  snapImpulse: 600,
} as const;

export interface Fall {
  /** Seconds from letting go to the ground. */
  seconds: number;
  /** Speed on landing (m/s). */
  impactSpeed: number;
  /** Energy on landing (joules). */
  impactEnergy: number;
}

/**
 * Something dropping from rest through `heightM` of air. Air drag is small for
 * a coconut over a palm's height (it shaves a few per cent), so it is left out.
 */
export function fallFrom(heightM: number, massKg: number): Fall {
  if (!Number.isFinite(heightM) || heightM < 0)
    throw new Error('Invalid fall height');
  if (!Number.isFinite(massKg) || massKg <= 0)
    throw new Error('Invalid falling mass');
  const seconds = Math.sqrt((2 * heightM) / GRAVITY);
  const impactSpeed = GRAVITY * seconds;
  return {
    seconds,
    impactSpeed,
    impactEnergy: 0.5 * massKg * impactSpeed * impactSpeed,
  };
}

/** Whether a blow with this much momentum (kg·m/s) snaps a plantain stem. */
export function snapsPlantain(massKg: number, speedMs: number): boolean {
  return massKg * Math.max(0, speedMs) >= PLANTAIN.snapImpulse;
}
