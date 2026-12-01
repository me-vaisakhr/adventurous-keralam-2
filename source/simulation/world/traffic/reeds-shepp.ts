/**
 * Car-like paths between two poses (Reeds and Shepp, "Optimal paths for a car that goes both forwards and backwards",
 * 1990): arcs of the vehicle's tightest turn and straights, each driven forward or backed, the heading continuous all
 * the way and never turning faster than 1/turn per metre. A yard move (kerb.ts) drives one: a three-point turn where a
 * single arc cannot fit (2026-11-15: a taxi U-turned across both lanes in a 2.6 m radius, an auto pivoted at 1 m).
 *
 * The CSC and CCC families with their time-flip and reflection (Reeds–Shepp §8.1–8.4), and the forward and backed
 * Dubins CSC (arcs up to a full turn), which always join two poses. Each candidate is integrated and kept only if it
 * lands on the goal, so a family's formula can cost optimality, never correctness. Shortest wins, each change of gear
 * counting `CUSP_COST` turns of length more (a driver shuffles back and forth only when it saves real distance).
 */

/** One piece: a left or right arc of the tightest turn, or a straight; signed length in turns (+ forward, − backed). */
export interface CarSegment {
  type: 'L' | 'R' | 'S';
  length: number;
}

/** A change of gear costs this much length (in turns) when choosing among paths. */
const CUSP_COST = 0.5;
const TAU = Math.PI * 2;
/** A candidate counts as landing on the goal within this (in turns, and rad). */
const LANDS = 1e-6;

/** To (−π, π]. */
const mod2pi = (a: number) => {
  let v = a % TAU;
  if (v <= -Math.PI) v += TAU;
  else if (v > Math.PI) v -= TAU;
  return v;
};
/** To [0, 2π), a hair under 2π read as 0. */
const posmod = (a: number) => {
  const v = ((a % TAU) + TAU) % TAU;
  return v > TAU - 1e-9 ? 0 : v;
};
const polar = (x: number, y: number) => ({
  r: Math.hypot(x, y),
  theta: Math.atan2(y, x),
});

type Triple = [number, number, number] | undefined;

/** L+ S+ L+ (§8.1); `dubins`: arcs taken to [0, 2π) so it always exists. */
function lsl(x: number, y: number, phi: number, dubins: boolean): Triple {
  const { r: u, theta } = polar(x - Math.sin(phi), y - 1 + Math.cos(phi));
  if (dubins) return [posmod(theta), u, posmod(phi - theta)];
  if (theta < -1e-9) return undefined;
  const v = mod2pi(phi - theta);
  return v < -1e-9 ? undefined : [theta, u, v];
}

/** L+ S+ R+ (§8.2); `dubins`: arcs taken to [0, 2π). */
function lsr(x: number, y: number, phi: number, dubins: boolean): Triple {
  const { r, theta: t1 } = polar(x + Math.sin(phi), y - 1 - Math.cos(phi));
  const u2 = r * r;
  if (u2 < 4) return undefined;
  const u = Math.sqrt(u2 - 4);
  const theta = Math.atan2(2, u);
  if (dubins) {
    const t = posmod(t1 + theta);
    return [t, u, posmod(t - phi)];
  }
  const t = mod2pi(t1 + theta);
  const v = mod2pi(t - phi);
  return t >= -1e-9 && v >= -1e-9 ? [t, u, v] : undefined;
}

/** L+ R− L+ (§8.3). */
function lrl(x: number, y: number, phi: number): Triple {
  const { r, theta } = polar(x - Math.sin(phi), y - 1 + Math.cos(phi));
  if (r > 4) return undefined;
  const u = -2 * Math.asin(r / 4);
  const t = mod2pi(theta + u / 2 + Math.PI);
  const v = mod2pi(phi - t + u);
  return t >= -1e-9 && u <= 1e-9 ? [t, u, v] : undefined;
}

const flip = (s: CarSegment[]) =>
  s.map((p) => ({ type: p.type, length: -p.length }));
const mirror = (s: CarSegment[]): CarSegment[] =>
  s.map((p) => ({
    type: p.type === 'L' ? 'R' : p.type === 'R' ? 'L' : 'S',
    length: p.length,
  }));

/** Every candidate: each family on the goal as it is, time-flipped, reflected and both. */
function candidates(x: number, y: number, phi: number): CarSegment[][] {
  const out: CarSegment[][] = [];
  const word = (types: string, t: Triple) =>
    t
      ? [...types].map((type, k) => ({
          type: type as CarSegment['type'],
          length: t[k] ?? 0,
        }))
      : undefined;
  const four = (solve: (x: number, y: number, phi: number) => Triple, types: string, reverse = false) => {
    const order = (s: CarSegment[] | undefined) =>
      s && reverse ? [...s].reverse() : s;
    const add = (s: CarSegment[] | undefined) => {
      if (s) out.push(s);
    };
    const xs = reverse ? x * Math.cos(phi) + y * Math.sin(phi) : x;
    const ys = reverse ? x * Math.sin(phi) - y * Math.cos(phi) : y;
    add(order(word(types, solve(xs, ys, phi))));
    const tf = order(word(types, solve(-xs, ys, -phi)));
    add(tf && flip(tf));
    const rf = order(word(types, solve(xs, -ys, -phi)));
    add(rf && mirror(rf));
    const both = order(word(types, solve(-xs, -ys, phi)));
    add(both && mirror(flip(both)));
  };
  for (const dubins of [false, true]) {
    four((a, b, c) => lsl(a, b, c, dubins), 'LSL');
    four((a, b, c) => lsr(a, b, c, dubins), 'LSR');
  }
  four(lrl, 'LRL');
  four(lrl, 'LRL', true);
  return out;
}

/** Where a path from the origin (heading 0, +y left) ends, in turns. */
export function endOf(path: readonly CarSegment[]): {
  x: number;
  y: number;
  phi: number;
} {
  let x = 0;
  let y = 0;
  let phi = 0;
  for (const { type, length } of path) {
    if (type === 'S') {
      x += length * Math.cos(phi);
      y += length * Math.sin(phi);
      continue;
    }
    const k = type === 'L' ? 1 : -1;
    const next = phi + k * length;
    x += (Math.sin(next) - Math.sin(phi)) / k;
    y += -(Math.cos(next) - Math.cos(phi)) / k;
    phi = next;
  }
  return { x, y, phi };
}

const cost = (path: readonly CarSegment[]) => {
  let total = 0;
  let gear = 0;
  for (const { length } of path) {
    if (Math.abs(length) < 1e-9) continue;
    total += Math.abs(length);
    const sign = Math.sign(length);
    if (gear !== 0 && sign !== gear) total += CUSP_COST;
    gear = sign;
  }
  return total;
};

/**
 * The shortest car path (in turns, its pieces) from the origin facing +x to (x, y) facing `phi`, +y on the left: all
 * three in units of the turning radius.
 */
export function carPath(x: number, y: number, phi: number): CarSegment[] {
  let best: CarSegment[] | undefined;
  let bestCost = Number.POSITIVE_INFINITY;
  for (const path of candidates(x, y, phi)) {
    const end = endOf(path);
    if (
      Math.hypot(end.x - x, end.y - y) > LANDS ||
      Math.abs(mod2pi(end.phi - phi)) > LANDS
    )
      continue;
    const c = cost(path);
    if (c < bestCost) {
      best = path;
      bestCost = c;
    }
  }
  // The forward Dubins LSL always exists and always lands: never here.
  if (!best) throw new Error('no car path');
  return best.filter((p) => Math.abs(p.length) > 1e-9);
}
