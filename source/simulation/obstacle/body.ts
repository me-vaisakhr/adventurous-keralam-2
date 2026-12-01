/** A walker as the obstacle rule sees them: how tall (m) and how wide round (m). */
export interface Body {
  height: number;
  radius: number;
}

/** The limits as shares of body height (spec section 1). */
export const LIMITS = {
  /** A rise or drop this share of height or less is just a step. */
  step: 0.2,
  /** Up to this share: vault or climb; above it, blocked. */
  climb: 0.6,
  /** Something overhead lower than this share blocks (no crawling in v1). */
  duck: 0.6,
  /** Headroom over the head before ducking (m). */
  headroom: 0.05,
  /** A loose thing up to this share of body mass is pushed. */
  push: 0.35,
  /** A rise this deep or less (m) is vaulted; deeper, climbed onto. */
  thin: 0.6,
} as const;

/** Seconds a committed move takes. */
export const MOVE_SECONDS = { vault: 0.7, climb: 0.9, drop: 0.6 } as const;
/** Walking speed share while ducking or pushing. */
export const SLOW = { duck: 0.6, push: 0.6 } as const;

/** Every player in v1 (their look carries no height the server knows); the radius is first-locality's STANDING_RADIUS. */
export const ADULT: Body = { height: 1.65, radius: 0.16 };

/** Body mass (kg) from height at BMI 21. */
export const bodyMass = (body: Body): number => 21 * body.height ** 2;
