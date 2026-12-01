import { clamp } from './units.js';

/**
 * The clutch between engine and gearbox. It passes up to its grip: the torque that would close the slip between the
 * engine and the shaft this substep (as if locked), held to that grip, so it slips while they turn at different speeds
 * and drags a slow engine down into a stall. One solve for every vehicle (each used to carry its own copy).
 */
export interface ClutchSolve {
  /** Its most torque now (N·m), from `clutchGrip`. */
  grip: number;
  /** Engine speed and the driven wheel's (rad/s). */
  engineSpin: number;
  shaftSpin: number;
  /** Overall ratio engine to wheel (gear × final drive). */
  ratio: number;
  /** The engine's own net torque (made less friction; 0 while the starter has it). */
  engineNet: number;
  engineInertia: number;
  /** The road's torque against the wheel (traction × radius), and the wheel side's inertia. */
  roadTorque: number;
  wheelInertia: number;
  efficiency: number;
  seconds: number;
}

/** The clutch's grip (N·m) with the pedal `pedal` 0 up – 1 down. */
export function clutchGrip(most: number, pedal: number): number {
  return most * (1 - clamp(pedal, 0, 1)) ** 2;
}

/**
 * The torque (N·m) the clutch passes from the engine this substep, on the engine side: the wheel gets it × ratio ×
 * efficiency. Nothing in neutral (no ratio) or over no time.
 */
export function clutchTorque(s: ClutchSolve): number {
  if (s.grip <= 0 || s.ratio === 0 || s.seconds <= 0) return 0;
  const slip = s.engineSpin - s.shaftSpin * s.ratio;
  const engineAlone = s.engineNet / s.engineInertia;
  const wheelAlone = -s.roadTorque / s.wheelInertia;
  const lock =
    (slip / s.seconds + engineAlone - s.ratio * wheelAlone) /
    (1 / s.engineInertia + (s.ratio * s.ratio * s.efficiency) / s.wheelInertia);
  return clamp(lock, -s.grip, s.grip);
}

/** What the clutch needs to know to hold against a fixed engine: the solve without the engine's side. */
export type FixedClutchSolve = Pick<
  ClutchSolve,
  | 'grip'
  | 'shaftSpin'
  | 'ratio'
  | 'roadTorque'
  | 'wheelInertia'
  | 'efficiency'
  | 'seconds'
>;

/**
 * The torque (N·m, engine side) the clutch passes against an engine that cannot turn (a seized one): `clutchTorque`'s
 * solve with the engine still and its inertia without end, so only the wheel side moves: the torque that would stop
 * the shaft this substep, held to the grip. Negative while the wheels turn it forwards: it holds them back.
 */
export function clutchTorqueAgainstFixed(s: FixedClutchSolve): number {
  if (s.grip <= 0 || s.ratio === 0 || s.seconds <= 0) return 0;
  const lock =
    (-s.shaftSpin * s.ratio) / s.seconds +
    (s.ratio * s.roadTorque) / s.wheelInertia;
  return clamp(
    lock / ((s.ratio * s.ratio * s.efficiency) / s.wheelInertia),
    -s.grip,
    s.grip,
  );
}
