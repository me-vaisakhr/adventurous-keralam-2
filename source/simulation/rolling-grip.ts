/**
 * A tyre's static grip at a crawl: rolling without slipping. The slip
 * model (a tanh of the tyre's slip, soft enough to step stably) lets a
 * held wheel's vehicle creep a few centimetres a second down a slope; a
 * real tyre does not slide at all until the force it must carry passes its
 * grip. So at a crawl, with the tyre not sliding, the force that keeps the
 * wheel turning with the ground is solved for and used, up to the grip;
 * past it, the slip model as before. Shared by the scooter and the
 * motorcycle (their driven rear wheels).
 */

/** Below this speed (m/s), with the tyre sliding less than `slip` (m/s), it may be held by static grip. */
export const STICK = { speed: 0.5, slip: 0.05 } as const;

export interface RollingGripInput {
  /** The vehicle's mass (kg); its driven wheel's inertia (kg·m²) and radius (m). */
  mass: number;
  wheelInertia: number;
  radius: number;
  /** The other forces on the vehicle along its way (N, + forward): the slope, the air, a rider's feet. */
  pushing: number;
  /** The torque driving the wheel (N·m, + forward): the clutch's through the gears. */
  wheelTorque: number;
  /** The most the tyre can carry before it slips (N). */
  grip: number;
}

/**
 * The tyre's force on the vehicle (N, + forward) that keeps the wheel
 * rolling with the ground: from m·a = pushing + T and I·a/r = τ − T·r with
 * a the same for both. Undefined past the tyre's grip (it slips).
 */
export function rollingTraction(input: RollingGripInput): number | undefined {
  const { mass, wheelInertia, radius, pushing, wheelTorque, grip } = input;
  const accel =
    (pushing + wheelTorque / radius) / (mass + wheelInertia / radius ** 2);
  const need = (wheelTorque - (wheelInertia * accel) / radius) / radius;
  return Math.abs(need) <= grip ? need : undefined;
}

/** The vehicle and its wheel brought to one speed (no slip), their momentum kept: brakes and drag act on both. */
export function sharedSpeed(
  mass: number,
  wheelInertia: number,
  radius: number,
  speed: number,
  wheelSpin: number,
): { speed: number; wheelSpin: number } {
  const wheelMass = wheelInertia / radius ** 2;
  const shared =
    (mass * speed + wheelMass * wheelSpin * radius) / (mass + wheelMass);
  return { speed: shared, wheelSpin: shared / radius };
}

/**
 * Parked in gear with the engine stopped: whether the slope and the rest can
 * turn it over. The torque they put on the crank through the gears (against
 * its compression and friction, `resistance` N·m) must beat it, and the
 * clutch must carry it; short of that, the engine, the wheel and the
 * vehicle stay put (static, not a slow creep).
 */
export function heldInGear(input: {
  /** The forces on the vehicle along its way (N), the driven wheel's radius (m). */
  pushing: number;
  radius: number;
  /** Engine turns per wheel turn, the drive's efficiency; the clutch's grip now (N·m). */
  ratio: number;
  driveline: number;
  clutchGrip: number;
  /** What the stopped engine resists being turned with (N·m). */
  resistance: number;
}): boolean {
  const { pushing, radius, ratio, driveline, clutchGrip, resistance } = input;
  if (!(ratio > 0) || !(clutchGrip > 0)) return false;
  const atCrank = (Math.abs(pushing) * radius) / (ratio * driveline);
  return atCrank <= Math.min(resistance, clutchGrip);
}
