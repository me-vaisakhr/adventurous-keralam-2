import { GRAVITY } from './plants.js';

/**
 * Smoke and steam over a village. A hot plume rises by its buoyancy (the
 * heat it carries), is bent over and carried off by the wind, widens as it
 * mixes, and fades; how far it rises and how fast it spreads depends on the
 * air: on a still, clear dawn the air near the ground is stable, so hearth
 * smoke rises a little and then lies flat in a layer at roof height; at a
 * sunny noon the air churns and smoke climbs and breaks up quickly; wind
 * bends it down. Steam is water vapour that shows only while it is mixing
 * and still over-saturated: a kettle's plume is long on a cool, damp
 * morning and gone in a breath on a hot, dry afternoon. Briggs plume-rise
 * formulas and the saturation curve; the spread rates and smoke looks are
 * order-of-magnitude (unverified).
 */

export type Stability = 'unstable' | 'neutral' | 'stable';

/**
 * How the air near the ground mixes (after Pasquill): strong sun and light
 * wind churn it; night with light wind leaves it stable; wind or cloud make
 * it neutral.
 */
export function stabilityOf(
  sunlight: number,
  wind: number,
  cloud = 0,
): Stability {
  if (wind >= 6 || cloud > 0.7) return 'neutral';
  if (sunlight > 300) return wind < 5 ? 'unstable' : 'neutral';
  if (sunlight <= 20) return wind < 4 ? 'stable' : 'neutral';
  return 'neutral';
}

/** How fast a plume widens: its half-width grows by this share of the distance it has travelled. */
export const SPREAD: Record<Stability, number> = {
  unstable: 0.22,
  neutral: 0.12,
  stable: 0.05,
};

/** Air's density (kg/m³), heat capacity (J/kg K) and temperature (K) for buoyancy. */
const RHO = 1.2;
const CP = 1005;
const AMBIENT = 300;
/**
 * A still, clear dawn's ground inversion: air warming about 0.3 °C per metre
 * up in the lowest tens of metres (a strong but common radiation inversion;
 * unverified), as a buoyancy frequency squared (s⁻²).
 */
const STABLE_S = (GRAVITY / AMBIENT) * 0.3;
/** The depth of air a sunny day's thermals stir (m; unverified, typical of the tropics). */
const MIXED_LAYER = 800;
/** Thermals lift what they carry at about this on average (m/s). */
const THERMAL_LIFT = 0.4;

/** A plume's buoyancy flux (m⁴/s³) from the heat it carries up (W): about 70% of a fire's heat goes into the plume. */
export function buoyancyFlux(heat: number): number {
  return (GRAVITY * 0.7 * Math.max(0, heat)) / (Math.PI * RHO * CP * AMBIENT);
}

/** How high (m) a plume settles above its source: Briggs's final rise in stable and neutral air; in churning noon air, the top of the mixed layer. */
export function finalRise(
  heat: number,
  wind: number,
  stability: Stability,
): number {
  const f = buoyancyFlux(heat);
  if (f <= 0) return 0;
  const u = Math.max(0.5, wind);
  if (stability === 'stable')
    return wind < 1
      ? 5 * f ** 0.25 * STABLE_S ** -0.375
      : 2.6 * (f / (u * STABLE_S)) ** (1 / 3);
  // Churning noon air has no lid below the mixed layer: thermals carry smoke up and away.
  if (stability === 'unstable') return MIXED_LAYER;
  // Neutral: the small-fire form of Briggs's final rise.
  return (21.4 * f ** 0.75) / u;
}

/**
 * How high (m) a plume has risen `seconds` after leaving its source: the
 * bent-over "two-thirds law" in a wind, a steady climb in calm air, and no
 * higher than its final rise.
 */
export function riseAfter(
  heat: number,
  wind: number,
  stability: Stability,
  seconds: number,
): number {
  const f = buoyancyFlux(heat);
  if (f <= 0 || seconds <= 0) return 0;
  const cap = finalRise(heat, wind, stability);
  const u = Math.max(0.5, wind);
  const bent = 1.6 * f ** (1 / 3) * u ** (-1 / 3) * seconds ** (2 / 3);
  // In calm air a plume from a point climbs as z ∝ (F t²)^(1/4).
  const calm = 1.9 * (f * seconds * seconds) ** 0.25;
  const own = wind < 1 ? calm : bent;
  return Math.min(
    cap,
    stability === 'unstable' ? own + THERMAL_LIFT * seconds : own,
  );
}

/** Smoke as it looks from different fires (colour, and how thick it is near the source, 0–1). */
export const SMOKES = {
  dryWood: { name: 'Dry firewood', colour: 0x9a9fa6, thickness: 0.25 },
  dampLeaves: { name: 'Damp leaves', colour: 0xd9d6cf, thickness: 0.85 },
  huskSmudge: { name: 'Smouldering husks', colour: 0xc9c4ba, thickness: 0.7 },
  kerosene: { name: 'Kerosene lamp', colour: 0x2a2724, thickness: 0.5 },
  charcoal: { name: 'Charcoal', colour: 0xb8b4ae, thickness: 0.05 },
} as const;

/**
 * How thick smoke still looks (0–1) after spreading for `seconds`:
 * thinned by the plume's growing cross-section.
 */
export function smokeThickness(
  thickness: number,
  wind: number,
  stability: Stability,
  seconds: number,
): number {
  const travelled = Math.max(0.2, Math.max(0.5, wind) * seconds);
  const width = 0.3 + SPREAD[stability] * travelled;
  return Math.min(1, thickness * (0.3 / width) ** 2 * 4);
}

/** Saturation vapour pressure (kPa) at a temperature (°C), Tetens. */
export const saturation = (celsius: number) =>
  0.611 * Math.exp((17.27 * celsius) / (celsius + 237.3));

/**
 * How long (s) steam leaving a source at `source` °C (saturated) stays
 * visible in air at `air` °C and `humidity` (0–1): it mixes with more and
 * more air, and shows while the mixture holds more vapour than air at the
 * mixture's temperature can (a mixing line crossing the saturation curve).
 * Wind mixes it faster.
 */
export function steamSeconds(
  source: number,
  air: number,
  humidity: number,
  wind: number,
): number {
  const ambient = saturation(air) * Math.min(1, Math.max(0, humidity));
  const vapour = saturation(source);
  const visible = (dilution: number) => {
    const t = air + (source - air) / dilution;
    const e = ambient + (vapour - ambient) / dilution;
    return e > saturation(t);
  };
  if (!visible(1.05)) return 0;
  let low = 1.05;
  let high = 2000;
  if (visible(high)) return Infinity;
  for (let step = 0; step < 60; step += 1) {
    const middle = Math.sqrt(low * high);
    if (visible(middle)) low = middle;
    else high = middle;
  }
  // Dilution grows with time as the plume entrains air: D − 1 ≈ (t/τ)^1.5.
  const tau = 0.25 / (1 + 0.5 * Math.max(0, wind));
  return tau * (low - 1) ** (2 / 3);
}

/** How a plume treats people downwind: a faint smell, smarting eyes, or coughing. */
export function smokeFeel(
  thickness: number,
): 'none' | 'smell' | 'eyes' | 'cough' {
  if (thickness > 0.5) return 'cough';
  if (thickness > 0.2) return 'eyes';
  if (thickness > 0.03) return 'smell';
  return 'none';
}
