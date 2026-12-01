/**
 * A place things are kept: a scooter's glovebox, a bag, a box, with its
 * inside's size. A thing goes in if it fits through and lies in the space
 * left (each thing's own size, turned whichever way fits best, and the
 * volume the others take). Things kept, and what a 1980s rider kept in a
 * Chetak's glovebox (rounded, unverified sizes).
 */

export interface KeptThing {
  name: string;
  /** Its size (m), any way round; its mass (kg). */
  size: readonly [number, number, number];
  kg: number;
  /** Its colour for a stand-in (hex). */
  colour: number;
}

export const KEPT_THINGS = {
  papers: {
    name: 'The papers (RC book and licence)',
    size: [0.15, 0.1, 0.008],
    kg: 0.1,
    colour: 0x9a3a2a,
  },
  'tool-roll': {
    name: 'The toolkit’s roll (spanners, plug spanner)',
    size: [0.17, 0.045, 0.045],
    kg: 1.1,
    colour: 0x2a2a2a,
  },
  'spare-plug': {
    name: 'A spare spark plug in its box',
    size: [0.07, 0.025, 0.025],
    kg: 0.06,
    colour: 0xd8c08a,
  },
  rag: {
    name: 'A rag',
    size: [0.12, 0.05, 0.03],
    kg: 0.05,
    colour: 0xb6a88a,
  },
  torch: {
    name: 'A torch',
    size: [0.15, 0.035, 0.035],
    kg: 0.3,
    colour: 0x3c5a8a,
  },
  purse: {
    name: 'A purse',
    size: [0.11, 0.025, 0.08],
    kg: 0.15,
    colour: 0x6b3a20,
  },
  'oil-bottle': {
    name: 'A half-litre of 2T oil',
    size: [0.07, 0.05, 0.16],
    kg: 0.5,
    colour: 0xb51717,
  },
  tiffin: {
    name: 'A steel tiffin carrier',
    size: [0.12, 0.12, 0.18],
    kg: 1.2,
    colour: 0xb4b7ba,
  },
} as const satisfies Record<string, KeptThing>;

export type KeptThingId = keyof typeof KEPT_THINGS;
export const isKeptThing = (id: string): id is KeptThingId =>
  Object.prototype.hasOwnProperty.call(KEPT_THINGS, id);

export interface Store {
  /** The inside (m): across, deep, high. */
  inside: readonly [number, number, number];
  things: readonly KeptThingId[];
}

export const volumeOf = (size: readonly [number, number, number]) =>
  size[0] * size[1] * size[2];

/** Whether a thing could pass in and lie in an empty store, turned to fit (its sizes against the inside's, largest to largest). */
export function fitsIn(
  inside: readonly [number, number, number],
  size: readonly [number, number, number],
): boolean {
  const a = [...inside].sort((x, y) => y - x);
  const b = [...size].sort((x, y) => y - x);
  return b.every((dimension, i) => dimension <= (a[i] ?? 0));
}

/** Space left (m³), packing loosely (things never fill a box: about 70% at best). */
export function spaceLeft(store: Store): number {
  const used = store.things.reduce(
    (total, id) => total + volumeOf(KEPT_THINGS[id].size),
    0,
  );
  return volumeOf(store.inside) * 0.7 - used;
}

/** Put a thing in: kept, or why not (too big for it, or no room left). */
export function putIn(
  store: Store,
  id: KeptThingId,
): { store: Store; kept: boolean; why?: 'too-big' | 'full' } {
  const thing = KEPT_THINGS[id];
  if (!fitsIn(store.inside, thing.size))
    return { store, kept: false, why: 'too-big' };
  if (volumeOf(thing.size) > spaceLeft(store))
    return { store, kept: false, why: 'full' };
  return { store: { ...store, things: [...store.things, id] }, kept: true };
}

/** Take a thing out (the first of it, if there are several). */
export function takeOut(store: Store, id: KeptThingId): Store {
  const at = store.things.indexOf(id);
  if (at < 0) return store;
  return {
    ...store,
    things: [...store.things.slice(0, at), ...store.things.slice(at + 1)],
  };
}

/** The mass kept (kg). */
export const storeMass = (store: Store) =>
  store.things.reduce((total, id) => total + KEPT_THINGS[id].kg, 0);
