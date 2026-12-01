/** Shared little helpers for the vehicle parts (each vehicle file used to redefine these). */

/** rad/s × RPM = revolutions a minute. */
export const RPM = 60 / (2 * Math.PI);

export const clamp = (value: number, low: number, high: number): number =>
  Math.min(high, Math.max(low, value));

/** Adds `event` to this frame's events unless it is already there (a substep loop would repeat it thousands of times). */
export function pushOnce(events: string[], event: string): void {
  if (!events.includes(event)) events.push(event);
}
