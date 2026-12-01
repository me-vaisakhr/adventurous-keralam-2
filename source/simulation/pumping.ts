/**
 * Water pumped from a well: a 1 HP monoblock centrifugal pump lifts well
 * water up its suction pipe (no more than about 7 m: the air's pressure is
 * what pushes the water up) and delivers it to a tank. Its flow falls as
 * the height it must lift rises and as it slows on a low voltage (the pump
 * affinity laws: flow ∝ speed, head ∝ speed²). The tank fills and, if no
 * one switches the pump off, overflows; the well's water drops as it is
 * drawn and slowly recovers. And motors keep turning after the power goes:
 * a ceiling fan's heavy rotor coasts for half a minute or more, a pump's
 * stops in a second or two. Typical figures (unverified).
 */

export const PUMP = {
  /** Flow (L/s) at its rated head, full speed. */
  ratedFlow: 0.9,
  ratedHead: 12,
  /** The head (m) at which it can push no water at all, full speed. */
  shutoffHead: 24,
  /** Suction lift beyond which it loses its prime and runs dry (m). */
  maxSuction: 7,
} as const;

/**
 * Flow (L/s) at a share of full speed against a total head (m): a
 * centrifugal pump's curve, flow² + k·head = constant, scaled by the
 * affinity laws.
 */
export function pumpFlow(speed: number, head: number): number {
  const n = Math.max(0, Math.min(1, speed));
  if (n <= 0) return 0;
  const shutoff = PUMP.shutoffHead * n * n;
  if (head >= shutoff) return 0;
  // Through (ratedHead, ratedFlow) at full speed, zero at shutoff.
  const full =
    PUMP.ratedFlow / Math.sqrt(1 - PUMP.ratedHead / PUMP.shutoffHead);
  return full * n * Math.sqrt(1 - head / shutoff);
}

export interface Tank {
  /** Litres it holds when full. */
  capacity: number;
  /** Litres in it now. */
  litres: number;
}

/** Fill a tank by `inflow` (L/s) for `seconds`: what spills over its rim (L) comes back too. */
export function stepTank(
  tank: Tank,
  inflow: number,
  seconds: number,
): { tank: Tank; spilled: number } {
  const litres = tank.litres + Math.max(0, inflow) * Math.max(0, seconds);
  const spilled = Math.max(0, litres - tank.capacity);
  return {
    tank: { ...tank, litres: Math.min(tank.capacity, litres) },
    spilled,
  };
}

export interface WellWater {
  /** Water surface below the ground (m). */
  depth: number;
  /** Where it settles when not drawn (m). */
  rest: number;
  /** Surface area of the shaft (m²). */
  area: number;
}

/**
 * Draw `litres` from a well over `seconds`: its water falls by the volume
 * over the shaft's area, and seeps back toward its rest level (recovering
 * in about half an hour; unverified, varies hugely with the season).
 */
export function stepWell(
  well: WellWater,
  litres: number,
  seconds: number,
): WellWater {
  const drawn = Math.max(0, litres) / 1000 / well.area;
  const recover =
    (well.depth - well.rest) * (1 - Math.exp(-Math.max(0, seconds) / 1800));
  return { ...well, depth: well.depth + drawn - recover };
}

/** How fast motors spin up and run down (time constants, s, and bearing friction, share of full speed lost per s): a fan coasts on its heavy rotor. */
export const SPIN = {
  fan: { up: 4, down: 25, friction: 0.012 },
  pump: { up: 0.6, down: 1.5, friction: 0.3 },
} as const;

/** Bring a motor's speed (0–1) toward its target: quick to start, slow to coast down. */
export function spinToward(
  speed: number,
  target: number,
  kind: keyof typeof SPIN,
  seconds: number,
): number {
  const { up, down, friction } = SPIN[kind];
  const dt = Math.max(0, seconds);
  if (target > speed) {
    const next = target + (speed - target) * Math.exp(-dt / up);
    return target - next < 1e-3 ? target : next;
  }
  // Coasting: air drag (proportional) and bearing friction (steady), so it does come to rest.
  const next = target + (speed - target) * Math.exp(-dt / down) - friction * dt;
  return Math.max(target, next);
}
