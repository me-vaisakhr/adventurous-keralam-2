/**
 * Lightning over a Kerala village, one of the most thunder-prone places in
 * India, worst in the pre-monsoon (April–May) and northeast-monsoon
 * (October–November) afternoons. A flash is seen at once and its thunder
 * heard later, at the speed of sound (count the seconds, divide by three
 * for kilometres). A downward leader is captured by whatever reaches up to
 * meet it first: each object attracts strikes from a radius that grows with
 * its height and with the stroke's current (Eriksson's attractive radius),
 * so a lone coconut palm draws strikes from tens of metres round. Where it
 * strikes, the current spreads through the ground, and the voltage between
 * two feet a stride apart can kill people and, worse, cattle. Standard
 * lightning-engineering formulas; storm timing and rates are unverified.
 */

export const SOUND_SPEED = 343;

/** Seconds from a flash to its thunder at a distance (m). */
export const thunderDelay = (distance: number) =>
  Math.max(0, distance) / SOUND_SPEED;

/** The "count and divide by three" rule: kilometres for a delay (s). */
export const kilometresFromDelay = (seconds: number) =>
  (Math.max(0, seconds) * SOUND_SPEED) / 1000;

/**
 * A first return stroke's peak current (kA) for a draw `u` in (0, 1):
 * lognormal with median about 31 kA (CIGRE), so most are 10–80 kA.
 */
export function strokeCurrent(u: number): number {
  const p = Math.min(1 - 1e-6, Math.max(1e-6, u));
  // Inverse normal by a rational approximation (Acklam, shortened).
  const q = p - 0.5;
  const z =
    Math.abs(q) <= 0.425
      ? (q * (2.50662823884 + q * q * -18.61500062529)) /
        (1 + q * q * (-8.4736510917 + q * q * 23.08336743743))
      : Math.sign(q) * Math.sqrt(-2 * Math.log(q < 0 ? p : 1 - p)) * 0.98;
  return 31 * Math.exp(0.7 * z);
}

/** How far a leader "sees" (m) before it jumps to an object: the electrogeometric striking distance. */
export const strikingDistance = (kA: number) => 10 * Math.max(1, kA) ** 0.65;

/** The radius (m) round an object of height `h` (m) within which a descending leader is drawn to it (Eriksson). */
export const attractiveRadius = (kA: number, height: number) =>
  0.84 * Math.max(1, kA) ** 0.74 * Math.max(0.1, height) ** 0.6;

export interface Rod {
  id: string;
  x: number;
  z: number;
  height: number;
}

/**
 * Where a leader coming down over (x, z) strikes: the object it comes
 * within the attractive radius of, the one reaching furthest out if
 * several; the ground beneath it if none.
 */
export function strikePoint(
  objects: readonly Rod[],
  at: { x: number; z: number },
  kA: number,
): { id: string | undefined; x: number; z: number; height: number } {
  let best: Rod | undefined;
  let margin = 0;
  for (const object of objects) {
    const reach =
      attractiveRadius(kA, object.height) -
      Math.hypot(object.x - at.x, object.z - at.z);
    if (reach > margin) {
      margin = reach;
      best = object;
    }
  }
  return best
    ? { id: best.id, x: best.x, z: best.z, height: best.height }
    : { id: undefined, x: at.x, z: at.z, height: 0 };
}

/**
 * The voltage (kV) between two feet `stride` metres apart, `distance`
 * metres from a strike of `kA` into ground of resistivity `rho` (Ω·m; damp
 * village soil about 100): the current spreads out like a hemisphere.
 */
export function stepVoltage(
  kA: number,
  distance: number,
  stride = 0.8,
  rho = 100,
): number {
  const r = Math.max(0.5, distance);
  return (
    (((rho * kA * 1000) / (2 * Math.PI)) * (1 / r - 1 / (r + stride))) / 1000
  );
}

/** What a step voltage (kV) does to someone standing in it (very roughly: a few kV across the legs is dangerous). */
export function stepEffect(
  kV: number,
): 'nothing' | 'a jolt' | 'thrown down' | 'dangerous to life' {
  if (kV < 0.05) return 'nothing';
  if (kV < 0.5) return 'a jolt';
  if (kV < 2) return 'thrown down';
  return 'dangerous to life';
}

/**
 * How likely a thunderstorm is in a month (1–12) at an hour: Kerala's
 * storms build on afternoons before the monsoon and in the northeast
 * monsoon, from about 14:00 to 20:00 (unverified shape).
 */
export function stormLikelihood(month: number, hour: number): number {
  const seasonal =
    [0.05, 0.1, 0.35, 0.8, 0.75, 0.3, 0.15, 0.15, 0.3, 0.8, 0.6, 0.15][
      Math.min(11, Math.max(0, Math.round(month) - 1))
    ] ?? 0;
  const h = ((hour % 24) + 24) % 24;
  const daily = h >= 14 && h < 20 ? 1 : h >= 12 && h < 22 ? 0.4 : 0.1;
  return seasonal * daily;
}

/** Flashes a minute from a storm at a distance (m): a few overhead, rarer (to the eye) far off (unverified). */
export function flashRate(distance: number): number {
  return 4 * Math.exp(-Math.max(0, distance) / 5000) + 0.3;
}

/** Thunder heard at a distance (m): a crack and a bang close by, a long rumble far off, nothing beyond about 15 km. */
export function thunderSound(distance: number): {
  crack: number;
  rumble: number;
  seconds: number;
} {
  const d = Math.max(30, distance);
  if (d > 15000) return { crack: 0, rumble: 0, seconds: 0 };
  return {
    crack: d < 1000 ? Math.min(1, 300 / d) : 0,
    rumble: Math.min(1, 1.6 / Math.sqrt(d / 300)),
    seconds: 1.5 + Math.min(8, d / 1500),
  };
}
