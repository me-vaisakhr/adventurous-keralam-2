/**
 * Carrying a load: which ways a person can, how hard it is, and when they
 * need a hand up. Loads go on the head (on a rolled cloth), on the shoulder
 * (a sack), on the hip (a basket or a pot), in the hand, or are dragged.
 * The head is the cheapest: up to a fifth of one's own weight costs no more
 * than walking unloaded (Maloiy et al., 1986, women head-loading in Kenya);
 * beyond, each share of body weight adds about as much effort again. A
 * hand carry costs most. Lifting more than half one's weight up to the head
 * or shoulder takes a second person. A headload worker (chumattu
 * thozhilali) carries nearly twice an ordinary villager's most. Pure, so it
 * is unit-tested; the values are rounded and unverified.
 */

export type CarryWay = 'head' | 'shoulder' | 'hip' | 'hand' | 'drag';

/** What a load is, for how it can be carried. */
export type LoadShape = 'sack' | 'basket';

export const CARRY = {
  /** An adult villager (kg). */
  body: 55,
  /** The most one carries each way, as a share of one's weight. */
  most: { head: 0.6, shoulder: 0.9, hip: 0.3, hand: 0.25, drag: 2 },
  /** Carried free: no extra effort up to this share. */
  free: { head: 0.2, shoulder: 0.05, hip: 0.05, hand: 0, drag: 0 },
  /** Extra effort (times walking unloaded) for each share of one's weight beyond the free part. */
  cost: { head: 1, shoulder: 1.1, hip: 1.3, hand: 1.6, drag: 2.5 },
  /** More than this share needs a second pair of hands to lift it up. */
  liftAlone: 0.5,
  /** A headload worker manages this many times an ordinary villager's most. */
  trained: 1.7,
} as const;

/** The ways each shape of load is carried, the easiest first. */
const WAYS: Readonly<Record<LoadShape, readonly CarryWay[]>> = {
  sack: ['head', 'shoulder', 'drag'],
  basket: ['head', 'hip', 'hand'],
};

/** Effort carrying `kg` this way: 1 is walking unloaded. */
export function loadEffort(
  kg: number,
  way: CarryWay,
  body = CARRY.body,
): number {
  const share = Math.max(0, kg) / body;
  return 1 + CARRY.cost[way] * Math.max(0, share - CARRY.free[way]);
}

/** Whether `kg` can be carried this way at all. */
export function canCarry(
  kg: number,
  way: CarryWay,
  body = CARRY.body,
  trained = false,
): boolean {
  return kg <= CARRY.most[way] * body * (trained ? CARRY.trained : 1);
}

/** Whether lifting `kg` up to the head or shoulder needs someone to help. */
export function needsHelpUp(kg: number, body = CARRY.body): boolean {
  return kg > CARRY.liftAlone * body;
}

/** The easiest way to carry a load, or undefined when one person cannot move it. */
export function bestWay(
  kg: number,
  shape: LoadShape,
  body = CARRY.body,
  trained = false,
): { way: CarryWay; effort: number } | undefined {
  let best: { way: CarryWay; effort: number } | undefined;
  for (const way of WAYS[shape]) {
    if (!canCarry(kg, way, body, trained)) continue;
    const effort = loadEffort(kg, way, body);
    if (!best || effort < best.effort) best = { way, effort };
  }
  return best;
}
