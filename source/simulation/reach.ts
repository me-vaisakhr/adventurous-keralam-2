/**
 * How a person reaches down to something lower than their hands (water off
 * a step, a thing on the ground), from how far above their feet the hands
 * must go. Standing, the hands hang at about the thighs; lower than that the
 * body bends at the hips with the legs nearly straight, as people do washing
 * in shallow water; lower still the knees bend too, into a squat; below
 * that, it is out of reach. Shared: the server offers only what is in reach,
 * the avatar takes the stance.
 */
export const REACH = {
  /** The hands hang this high above the feet, standing (m). */
  hanging: 0.72,
  /** Bending only at the hips, the hands reach down to this (m above the feet). */
  hinge: 0.25,
  /** Squatting too, they reach down to this (m; below the feet off a step). */
  lowest: -0.25,
  /** The hips' bend at the hinge (rad). */
  bow: 1.1,
} as const;

export interface ReachStance {
  /** Bend at the hips (rad). */
  bow: number;
  /** How far into a squat, 0 standing – 1 full. */
  crouch: number;
  reachable: boolean;
}

/** The stance that brings the hands to `handHeight` m above the feet. */
export function reachStance(handHeight: number): ReachStance {
  const { hanging, hinge, lowest, bow } = REACH;
  if (handHeight >= hanging) return { bow: 0, crouch: 0, reachable: true };
  if (handHeight >= hinge)
    return {
      bow: (bow * (hanging - handHeight)) / (hanging - hinge),
      crouch: 0,
      reachable: true,
    };
  return {
    bow,
    crouch: Math.min(1, (hinge - handHeight) / (hinge - lowest)),
    reachable: handHeight >= lowest,
  };
}
