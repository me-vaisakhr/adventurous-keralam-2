import { GRAVITY } from '../plants.js';

/**
 * A vehicle's springs and dampers and the body they carry. The body heaves, pitches and rolls on a spring and damper
 * at each corner; each spring is preloaded so the empty body rests level with each corner carrying its share of the
 * weight. People and loads aboard weigh it down where they sit (so it sags, and leans towards a heavy side);
 * speeding up squats it, braking dives it, a bend rolls it outward; a bump at a wheel lifts that corner and the
 * dampers settle it. A wheel can lift off (a spring only pushes) and a bottomed spring meets its bump stop. The
 * forces at the wheels are what the tyres grip with. Frame: along + forward and across + right of the centre of mass;
 * heave + up, pitch + nose up, roll + right side up. Integrated at 240 Hz; rounded, unverified figures.
 */
export interface Corner {
  along: number;
  across: number;
  /** Spring rate (N/m) and damping (N·s/m) at the wheel; travel before the bump stop (m). */
  spring: number;
  damper: number;
  bump: number;
  /** How far the wheel can drop below where it rests before its damper holds it (m, full droop); `DROOP` if left out. */
  droop?: number;
}

/**
 * A low point of the body (a bumper's corner, m from the centre of mass as a corner is) and how high its underside
 * stands over level ground with the body at rest there (m).
 */
export interface BodyPoint {
  along: number;
  across: number;
  clearance: number;
}

export interface SuspensionSpec<K extends string> {
  order: readonly K[];
  /** The sprung mass (kg) and each corner's unsprung mass (wheel, brake, axle share; kg). */
  sprung: number;
  unsprung: number;
  /**
   * The body's pitch and roll inertia (kg·m²), its centre of mass's height (m), and the height of the axis it rolls
   * about (m): the linkages hold the body up to that height in a bend, so only the height above it levers it over.
   */
  pitchInertia: number;
  rollInertia: number;
  centreHeight: number;
  rollCentre: number;
  corners: Readonly<Record<K, Corner>>;
  /** The empty body's weight share on each corner (sums to 1; balanced about the centre of mass). */
  restShare: Readonly<Record<K, number>>;
  /** Its low points that can come down on the ground (its bumpers' corners): the body rests on them there. */
  underbody?: readonly BodyPoint[];
}

/** A person or a load aboard: its mass (kg) and where it sits from the centre of mass (m). */
export interface BodyLoad {
  mass: number;
  along: number;
  across: number;
}

export interface Suspension<K extends string> {
  heave: number;
  pitch: number;
  roll: number;
  heaveV: number;
  pitchV: number;
  rollV: number;
  /** The ground height under each wheel at the last step (m), for its rate. */
  ground: Record<K, number>;
}

export interface SuspensionInput<K extends string> {
  loads: readonly BodyLoad[];
  /** Acceleration (m/s²): `ax` + forward, `ay` + to the right. */
  ax: number;
  ay: number;
  /** The ground height under each wheel now (m). */
  ground: Readonly<Record<K, number>>;
  /** Each corner's spring and damper as a share of new (a broken spring about 0.25, a damper gone about 0.1). Default all 1. */
  condition?: Readonly<Record<K, CornerCondition>>;
  /** The ground's height under each of the spec's `underbody` points now (m), in its order; none: they touch nothing. */
  under?: readonly number[];
  /** The fastest the ground can rise or fall under a wheel as the dampers feel it (m/s); none: as fast as it moves. */
  rateMost?: number;
}

/** A corner's spring and damper as a share of new (0–1). */
export interface CornerCondition {
  spring: number;
  damper: number;
}

/** Steps a second; the bump stop's rate (N/m), and its rubber's damping of the body coming down onto it (N·s/m: a landing is soaked up, not sprung back). */
const RATE = 240;
const BUMP_STOP = 200_000;
const BUMP_DAMPER = 9_000;
/** How far into the bump stop its damping is full (m). */
const BUMP_FIRM = 0.03;
/** A car's wheel drops about 10 cm below where it rests before its damper and spring hold it (full droop). */
const DROOP = 0.1;
/**
 * How far into its bump stop (m) a corner's rubber squeezes before the corner is solid: the axle against the body, the
 * sump and sills on the ground. Past it nothing is stored to spring back: the body is held up there and its fall at that
 * corner stopped dead (a landing off a ledge or a drop onto one wheel bottoms the car, it does not catapult it). Ordinary
 * driving (the hills, breakers, potholes and kerb at up to 100 km/h) never squeezes the rubber this far.
 */
export const BUMP_SOLID = 0.15;
/**
 * The most the body pitches or rolls on its springs (rad, about 52°): rollover is not modelled, so a car tipped this far
 * (one side fallen off a bank's edge) rests there, on its side's sill and wheels, rather than turning on over.
 */
export const LEAN_MOST = 0.9;

/** How far below its resting place the corner's wheel can hang (m): its droop, no more than the spring's preload. */
const droopOf = <K extends string>(spec: SuspensionSpec<K>, k: K): number =>
  Math.min(spec.corners[k].droop ?? DROOP, preload(spec, k));

const preload = <K extends string>(spec: SuspensionSpec<K>, k: K): number =>
  (spec.sprung * GRAVITY * spec.restShare[k]) / spec.corners[k].spring;

/** A record over the spec's corners, every value 0 (copied from `restShare` for its keys, so no cast is needed). */
function zeroGround<K extends string>(
  spec: SuspensionSpec<K>,
): Record<K, number> {
  const ground: Record<K, number> = { ...spec.restShare };
  for (const k of spec.order) ground[k] = 0;
  return ground;
}

/** The determinant of the 3×3 matrix [a b c; d e f; g h i]. */
const det = (
  a: number,
  b: number,
  c: number,
  d: number,
  e: number,
  f: number,
  g: number,
  h: number,
  i: number,
): number => a * (e * i - f * h) - b * (d * i - f * g) + c * (d * h - e * g);

/**
 * The body at rest under `loads`, on level ground or on the given ground heights under the wheels (solved directly: no
 * bounce when it appears). Exact while every wheel stays down and off its bump stop.
 */
export function settleSuspension<K extends string>(
  spec: SuspensionSpec<K>,
  loads: readonly BodyLoad[],
  ground?: Readonly<Record<K, number>>,
): Suspension<K> {
  // Spring sums: Σk, Σk·a, Σk·b, Σk·a², Σk·a·b, Σk·b² (a along, b across).
  let k0 = 0,
    ka = 0,
    kb = 0,
    kaa = 0,
    kab = 0,
    kbb = 0;
  // The ground's lift through the springs: Σk·g, Σk·g·a, Σk·g·b.
  let g0 = 0,
    ga = 0,
    gb = 0;
  for (const k of spec.order) {
    const c = spec.corners[k];
    const lift = c.spring * (ground?.[k] ?? 0);
    g0 += lift;
    ga += lift * c.along;
    gb += lift * c.across;
    k0 += c.spring;
    ka += c.spring * c.along;
    kb += c.spring * c.across;
    kaa += c.spring * c.along * c.along;
    kab += c.spring * c.along * c.across;
    kbb += c.spring * c.across * c.across;
  }
  let m = 0,
    ma = 0,
    mb = 0;
  for (const load of loads) {
    m += load.mass;
    ma += load.mass * load.along;
    mb += load.mass * load.across;
  }
  // [k0 ka kb; ka kaa kab; kb kab kbb]·[heave pitch roll] = −g·[m ma mb] + [g0 ga gb]; by Cramer's rule.
  const r0 = g0 - GRAVITY * m,
    r1 = ga - GRAVITY * ma,
    r2 = gb - GRAVITY * mb;
  const d = det(k0, ka, kb, ka, kaa, kab, kb, kab, kbb);
  return {
    heave: det(r0, ka, kb, r1, kaa, kab, r2, kab, kbb) / d,
    pitch: det(k0, r0, kb, ka, r1, kab, kb, r2, kbb) / d,
    roll: det(k0, ka, r0, ka, kaa, r1, kb, kab, r2) / d,
    heaveV: 0,
    pitchV: 0,
    rollV: 0,
    ground: ground ? { ...ground } : zeroGround(spec),
  };
}

/**
 * The force (N) each wheel presses on the ground with the body as it is (springs, dampers, bump stops, unsprung weight).
 * With `rateOver` (s), the ground is taken to move from `s.ground` to `ground` over that time: the dampers feel its
 * rate, and the springs feel it `progress` (0–1) of the way there. Without it, the ground is still at `ground`.
 * `condition` is each corner's spring and damper as a share of new; the preload stays the new spring's, so a weak
 * spring sags until it carries its share. `rateMost` (m/s) caps the ground's rate the dampers feel.
 */
export function cornerLoads<K extends string>(
  spec: SuspensionSpec<K>,
  s: Suspension<K>,
  ground: Readonly<Record<K, number>>,
  out: Record<K, number>,
  rateOver?: number,
  progress = 1,
  condition?: Readonly<Record<K, CornerCondition>>,
  rateMost = Infinity,
): void {
  for (const k of spec.order) {
    const c = spec.corners[k];
    const y = s.heave + c.along * s.pitch + c.across * s.roll;
    const yv = s.heaveV + c.along * s.pitchV + c.across * s.rollV;
    const rest = preload(spec, k);
    const rise = rateOver === undefined ? 0 : ground[k] - s.ground[k];
    // The damper feels the ground's rise only from where the wheel was: a wheel hanging from a body in the air is met
    // by ground rising under it (a ledge's lip, a bank) only as far as it comes up past the hanging wheel.
    const hung = Math.min(ground[k], y - droopOf(spec, k));
    const met = rise > 0 ? ground[k] - Math.max(s.ground[k], hung) : rise;
    const groundRate =
      rateOver === undefined
        ? 0
        : Math.max(-rateMost, Math.min(rateMost, met / rateOver));
    const deflection = rest + ground[k] - rise * (1 - progress) - y;
    const springRate = c.spring * (condition?.[k].spring ?? 1);
    const damperRate = c.damper * (condition?.[k].damper ?? 1);
    // Risen past its full droop, the body has lifted the wheel off the ground: it hangs from the body, and its spring,
    // damper and weight press on nothing (the damper does not hold up a body falling or flying).
    if (deflection <= rest - droopOf(spec, k)) {
      out[k] = 0;
      continue;
    }
    let force = springRate * deflection + damperRate * (groundRate - yv);
    if (deflection > rest + c.bump)
      force +=
        BUMP_STOP * (deflection - rest - c.bump) +
        // Progressive, as rubber is: its damping builds over its first few centimetres, so a landing has no jolt.
        BUMP_DAMPER *
          Math.max(0, -yv) *
          Math.min(1, (deflection - rest - c.bump) / BUMP_FIRM);
    out[k] = Math.max(0, force) + spec.unsprung * GRAVITY;
  }
}

/**
 * Where each wheel is (m, the height its tyre's foot would be at): on the ground under it, or, where the body has
 * risen past full droop (a crest taken fast, a jump), hanging that far below the body. For
 * drawing the wheels; written into `out`.
 */
export function wheelHeights<K extends string>(
  spec: SuspensionSpec<K>,
  s: Suspension<K>,
  out: Record<K, number>,
): void {
  for (const k of spec.order) {
    const c = spec.corners[k];
    const y = s.heave + c.along * s.pitch + c.across * s.roll;
    // At rest the wheel is right under the corner (y); it can hang at most its droop below.
    out[k] = Math.max(s.ground[k], y - droopOf(spec, k));
  }
}

/**
 * Each corner squeezed solid (`BUMP_SOLID` into its bump stop) is held there: the body lifted at that corner by just
 * enough, and the corner's fall stopped, as an inelastic knock through the corner's share of the body's mass and
 * inertia (a corner pushed is lifted, heaved and turned as a blow there would). The ground rising under it lifts it no
 * faster than it rises; nothing here ever throws the body up. The ground is where the substep's ramp has it (`progress`
 * of the way from `s.ground` to `input.ground` over `seconds`). The body's low points (`underbody`) rest on the ground
 * under them (`input.under`) the same way. Twice over, as one point's lift moves the others.
 */
function bottomOut<K extends string>(
  spec: SuspensionSpec<K>,
  s: Suspension<K>,
  input: SuspensionInput<K>,
  seconds: number,
  progress: number,
  inertia: BodyInertia,
): void {
  const points = input.under ? spec.underbody : undefined;
  for (let pass = 0; pass < 2; pass += 1) {
    for (const k of spec.order) {
      const c = spec.corners[k];
      const rise = input.ground[k] - s.ground[k];
      const lowest =
        input.ground[k] - rise * (1 - progress) - c.bump - BUMP_SOLID;
      // It may fall with ground falling away under it, never faster; it is not flung up by ground rising.
      holdUp(
        s,
        inertia,
        c.along,
        c.across,
        lowest,
        Math.min(0, rise / seconds),
      );
    }
    if (points && input.under)
      for (let i = 0; i < points.length; i += 1) {
        const point = points[i];
        const under = input.under[i];
        if (point && under !== undefined)
          holdUp(
            s,
            inertia,
            point.along,
            point.across,
            under - point.clearance,
            0,
          );
      }
  }
}

/** A body riding its springs: heave (m), pitch and roll (rad) and their rates (m/s, rad/s), on the corners' scale. */
export interface BodyMotion {
  heave: number;
  pitch: number;
  roll: number;
  heaveV: number;
  pitchV: number;
  rollV: number;
}

/** What resists a push on the body: its mass (kg) and its pitch and roll inertia (kg·m²). */
export interface BodyInertia {
  mass: number;
  pitch: number;
  roll: number;
}

/**
 * The body held up at a point (`along`, `across`, m) so that point is no lower than `lowest` (m, on the corners'
 * scale), its fall there stopped short of `least` (m/s): lifted and knocked through the point's share of the body's
 * mass and inertia, as a blow there would (no spring: nothing to throw it back up). Nothing when it is above.
 */
export function holdUp(
  body: BodyMotion,
  inertia: BodyInertia,
  along: number,
  across: number,
  lowest: number,
  least: number,
): void {
  const y = body.heave + along * body.pitch + across * body.roll;
  if (y >= lowest) return;
  // How far a unit push at the point moves it (1/kg): through the heave, the pitch and the roll.
  const give =
    1 / inertia.mass +
    (along * along) / inertia.pitch +
    (across * across) / inertia.roll;
  const lift = (lowest - y) / give;
  body.heave += lift / inertia.mass;
  body.pitch += (lift * along) / inertia.pitch;
  body.roll += (lift * across) / inertia.roll;
  const yv = body.heaveV + along * body.pitchV + across * body.rollV;
  if (yv >= least) return;
  const blow = (least - yv) / give;
  body.heaveV += blow / inertia.mass;
  body.pitchV += (blow * along) / inertia.pitch;
  body.rollV += (blow * across) / inertia.roll;
}

/** The body's pitch and roll held within `LEAN_MOST`: at it, its turning on further is stopped. */
export function holdLean(body: BodyMotion): void {
  if (Math.abs(body.pitch) > LEAN_MOST) {
    if (body.pitchV * body.pitch > 0) body.pitchV = 0;
    body.pitch = Math.sign(body.pitch) * LEAN_MOST;
  }
  if (Math.abs(body.roll) > LEAN_MOST) {
    if (body.rollV * body.roll > 0) body.rollV = 0;
    body.roll = Math.sign(body.roll) * LEAN_MOST;
  }
}

/**
 * Steps the body `seconds` (in 240 Hz substeps), writing each wheel's load (N) at the end of the step into `out`.
 * Mutates `s`.
 */
export function stepSuspension<K extends string>(
  spec: SuspensionSpec<K>,
  s: Suspension<K>,
  input: SuspensionInput<K>,
  seconds: number,
  out: Record<K, number>,
): void {
  if (seconds <= 0) return;
  const steps = Math.max(1, Math.ceil(seconds * RATE));
  const dt = seconds / steps;
  let mass = spec.sprung,
    ma = 0,
    mb = 0;
  for (const load of input.loads) {
    mass += load.mass;
    ma += load.mass * load.along;
    mb += load.mass * load.across;
  }
  // Braking and speeding up pitch it by the whole height of the centre of mass; a bend rolls it by the height above
  // its roll axis. The ground under each wheel moves evenly from the last step's (s.ground) to this one's across the
  // substeps, so a long step rides the same as many short ones.
  const inertia: BodyInertia = {
    mass,
    pitch: spec.pitchInertia,
    roll: spec.rollInertia,
  };
  const h = spec.centreHeight;
  const rollArm = spec.centreHeight - spec.rollCentre;
  for (let step = 0; step < steps; step += 1) {
    cornerLoads(
      spec,
      s,
      input.ground,
      out,
      seconds,
      (step + 1) / steps,
      input.condition,
      input.rateMost,
    );
    let lift = 0,
      nose = 0,
      side = 0;
    for (const k of spec.order) {
      const spring =
        out[k] > 0 ? Math.max(0, out[k] - spec.unsprung * GRAVITY) : 0;
      lift += spring;
      nose += spring * spec.corners[k].along;
      side += spring * spec.corners[k].across;
    }
    // Speeding up, braking and turning pitch and roll it through the tyres' grip on the ground, and the people
    // aboard lean it on its springs: in the air (no wheel pressing) everything falls together and none of them turns
    // it, and lightly loaded only in proportion.
    const grounded = Math.min(1, lift / (mass * GRAVITY));
    const heaveA = lift / mass - GRAVITY;
    const pitchA =
      (nose + grounded * (mass * input.ax * h - GRAVITY * ma)) /
      spec.pitchInertia;
    const rollA =
      (side + grounded * (mass * input.ay * rollArm - GRAVITY * mb)) /
      spec.rollInertia;
    s.heaveV += heaveA * dt;
    s.pitchV += pitchA * dt;
    s.rollV += rollA * dt;
    s.heave += s.heaveV * dt;
    s.pitch += s.pitchV * dt;
    s.roll += s.rollV * dt;
    bottomOut(spec, s, input, seconds, (step + 1) / steps, inertia);
    holdLean(s);
  }
  // The loads of the body as the last substep left it (those written inside the loop are from before its update).
  cornerLoads(
    spec,
    s,
    input.ground,
    out,
    seconds,
    1,
    input.condition,
    input.rateMost,
  );
  for (const k of spec.order) s.ground[k] = input.ground[k];
}
