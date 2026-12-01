/**
 * A gearbox: its ratios (reverse negative, neutral 0) and how the driver moves through them. A gated box (the
 * Ambassador's column change, the jeep's floor lever) can go to any gear; a sequential one (the Bullet's foot pedal,
 * the autorickshaw's and Chetak's twist grip) only steps through its order, or drops to neutral. One guard for every
 * vehicle: with the engine turning, any gear but neutral needs the clutch down or it crunches; reverse only nearly
 * stopped; a forward gear not while rolling back.
 */
export interface GearboxSpec<G extends string> {
  ratios: Readonly<Record<G, number>>;
  /** The order the lever or grip steps through, lowest first. */
  order: readonly G[];
  pattern: 'gated' | 'sequential';
  neutral: G;
  reverse?: G;
}

/** Up or down a step (E/Q), or straight to a gear (1–4, N, R). */
export type ShiftRequest<G extends string> = { step: 1 | -1 } | { to: G };

export interface ShiftCheck {
  clutchDown: boolean;
  /** Whether the engine is turning (running or cranking). */
  turning: boolean;
  /** Forward speed (m/s). */
  speed: number;
}

export type ShiftOutcome<G extends string> =
  | { ok: true; gear: G }
  | { ok: false; why: 'crunch' | 'rolling-forward' | 'rolling-back' };

/**
 * The gear a request asks for from `from`; none when it cannot be asked (past the ends, a step from a gear outside the
 * order, or a jump on a sequential box).
 */
export function targetGear<G extends string>(
  box: GearboxSpec<G>,
  from: G,
  request: ShiftRequest<G>,
): G | undefined {
  if ('step' in request) {
    const at = box.order.indexOf(from);
    return at < 0 ? undefined : box.order[at + request.step];
  }
  if (request.to === from) return undefined;
  if (box.pattern === 'gated' || request.to === box.neutral) return request.to;
  return undefined;
}

/** Whether moving into `to` goes in cleanly. */
export function checkShift<G extends string>(
  box: GearboxSpec<G>,
  to: G,
  check: ShiftCheck,
): ShiftOutcome<G> {
  if (check.turning && !check.clutchDown && to !== box.neutral)
    return { ok: false, why: 'crunch' };
  if (to === box.reverse && check.speed > 0.6)
    return { ok: false, why: 'rolling-forward' };
  if (check.speed < -0.6 && to !== box.reverse && to !== box.neutral)
    return { ok: false, why: 'rolling-back' };
  return { ok: true, gear: to };
}
