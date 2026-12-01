/**
 * A vehicle's parts, each fitted or not, in a condition from 1 (new) to 0 (worn out), and its fluids' levels (0 empty
 * – 1 full). There is no health bar: each part acts only through the system that uses it (the powertrain, the brakes,
 * the springs…), so a missing or worn part has its real consequence. Pure: changes return new lists.
 */
export interface Part {
  readonly fitted: boolean;
  readonly condition: number;
}

export type Parts<P extends string> = Readonly<Record<P, Part>>;

/** Fluid levels, each 0 empty – 1 full. */
export type Fluids<F extends string> = Readonly<Record<F, number>>;

/** Every part fitted and new. */
export function newParts<P extends string>(ids: readonly P[]): Parts<P> {
  // Every id in `ids` is a key, and `Object.fromEntries` can only type its result as a string-keyed record.
  return Object.fromEntries(
    ids.map((id) => [id, { fitted: true, condition: 1 }]),
  ) as Record<P, Part>;
}

/** Whether a part is there and above `threshold` (worn below it, it fails). */
export const working = <P extends string>(
  parts: Parts<P>,
  id: P,
  threshold = 0,
): boolean => parts[id].fitted && parts[id].condition > threshold;

/** How much of a part there is to do its job: its condition, or 0 when it is not fitted. */
export const share = <P extends string>(parts: Parts<P>, id: P): number =>
  parts[id].fitted ? parts[id].condition : 0;

/** The list with one part changed (removed, fitted, or set to a condition, kept within 0–1). */
export function withPart<P extends string>(
  parts: Parts<P>,
  id: P,
  change: Partial<Part>,
): Parts<P> {
  const now = parts[id];
  const condition = Math.min(1, Math.max(0, change.condition ?? now.condition));
  return { ...parts, [id]: { fitted: change.fitted ?? now.fitted, condition } };
}

/** The list with a part worn by `amount` of its condition (never below 0). */
export const wornBy = <P extends string>(
  parts: Parts<P>,
  id: P,
  amount: number,
): Parts<P> =>
  amount <= 0
    ? parts
    : withPart(parts, id, { condition: parts[id].condition - amount });
