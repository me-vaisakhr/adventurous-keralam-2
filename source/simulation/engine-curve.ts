/**
 * An engine's full-throttle torque curve from its published figures, so
 * every vehicle's power, torque and (with its gearing and drag) top speed
 * match its spec: the peak torque at its rpm and the peak power at its rpm.
 * The curve is the net torque at the crank (what a test bench measures);
 * each vehicle adds its own friction and pumping back to get the gross the
 * engine makes, so the net at full throttle is the spec's.
 *
 * Its shape: rising from idle to the torque peak; between the torque and
 * power peaks a fall that steepens to leave power flat at the power peak
 * (dT/drpm = −T/rpm there), never above the stated torque; past it falling faster, the power
 * down to about 80% of its peak at the redline; nothing much past the
 * redline (the governor or a burst of valve float).
 */

export interface EngineSpec {
  /** Where it idles (rpm) and where it is all done (rpm). */
  idle: number;
  redline: number;
  /** The peak torque (N·m) and its rpm; the peak power (kW) and its rpm. Net, at the crank. */
  torque: { nm: number; rpm: number };
  power: { kw: number; rpm: number };
}

const RPM_PER_RAD = 60 / (2 * Math.PI);

/** The torque (N·m) the spec's power gives at `rpm`. */
const torqueOf = (kw: number, rpm: number) => (kw * 1000) / (rpm / RPM_PER_RAD);

/** The net full-throttle torque (N·m) at `rpm`. */
export function fullThrottleTorque(spec: EngineSpec, rpm: number): number {
  const { idle, redline, torque, power } = spec;
  if (rpm <= 0 || rpm > redline * 1.06) return 0;
  const peak = torque.nm;
  const atPower = torqueOf(power.kw, power.rpm);
  if (rpm <= torque.rpm) {
    // From about 60% at idle up to the peak; held there below idle (a starter's cranking speed fires it), fading
    // only at the slowest turns.
    const span = Math.max(1, torque.rpm - idle);
    const below = Math.min(1, Math.max(0, (torque.rpm - rpm) / span));
    const shaped = peak * (1 - 0.4 * below * below);
    return shaped * Math.min(1, rpm / (0.3 * idle));
  }
  if (rpm <= power.rpm) {
    // Falling from the torque peak (flat there) to the torque at the power peak, steepening so that power is flat at
    // its peak: T = peak − (peak − T_power)·tⁿ, n set by that end slope (never above the stated peak).
    const span = power.rpm - torque.rpm;
    const t = (rpm - torque.rpm) / span;
    const drop = peak - atPower;
    if (drop <= 0) return peak;
    const n = Math.max(1.2, ((atPower / power.rpm) * span) / drop);
    return peak - drop * t ** n;
  }
  // Past the power peak: falling on with the flat-power slope, then curving down to 80% power at the redline.
  const past = Math.min(rpm, redline) - power.rpm;
  const reach = Math.max(1, redline - power.rpm);
  const atRedline = 0.8 * atPower * (power.rpm / redline);
  const slope = -atPower / power.rpm;
  const curve = (atPower + slope * reach - atRedline) / (reach * reach);
  const shaped = atPower + slope * past - curve * past * past;
  // Over the redline it falls away to nothing.
  const over = rpm > redline ? 1 - (rpm - redline) / (redline * 0.06) : 1;
  return Math.max(0, shaped * over);
}

/** The curve's measured peaks (for checking a vehicle against its spec). */
export function curvePeaks(
  torqueAt: (rpm: number) => number,
  from: number,
  to: number,
): { torque: { nm: number; rpm: number }; power: { kw: number; rpm: number } } {
  let best = { nm: 0, rpm: from };
  let most = { kw: 0, rpm: from };
  for (let rpm = from; rpm <= to; rpm += 25) {
    const nm = torqueAt(rpm);
    if (nm > best.nm) best = { nm, rpm };
    const kw = (nm * rpm) / RPM_PER_RAD / 1000;
    if (kw > most.kw) most = { kw, rpm };
  }
  return { torque: best, power: most };
}
