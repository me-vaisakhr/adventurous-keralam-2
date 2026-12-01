import { GRAVITY } from '../../plants.js';
import type { PayloadPiece } from '../kit/payload.js';
import { LORRY_1210SE, LORRY_DECK_INSIDE } from '../specs/lorry-1210se.js';

/**
 * What a 1980s Kerala lorry carries, as its weight on the deck. Each kind: its name, its density as loaded (kg/m³;
 * a pile's, with its gaps), the height it is usually piled to over the floor and the most (m), the share of its mass
 * it can soak up in rain uncovered, and one piece's mass (kg) for the work plan (phase 2). How it holds on the deck's
 * planks: its static friction along and across the deck (`grip`; rolling things, logs across their length and coconuts,
 * grip less across), and for a granular load the most its centre slumps, a share of its run (`slump`; 0: it slides
 * whole). Sand and straw slump; so does a loose heap of coconuts: across the whole deck they roll out over each other
 * against the side, not across it as one block. Sources: art/records/m11-lorry.md "Load densities" and "Loads that move". Rounded, unverified where the
 * record says so.
 */
export const LOAD_KINDS = {
  sand: {
    name: 'River sand',
    density: 1600,
    pile: 0.55,
    most: 0.9,
    soaks: 0.19,
    piece: 30,
    grip: { along: 0.3, across: 0.3 },
    slump: 1 / 6,
  },
  logs: {
    name: 'Timber logs',
    density: 550,
    pile: 1.0,
    most: 1.6,
    soaks: 0,
    piece: 700,
    grip: { along: 0.45, across: 0.15 },
    slump: 0,
  },
  laterite: {
    name: 'Laterite blocks',
    density: 1500,
    pile: 0.7,
    most: 1.0,
    soaks: 0,
    piece: 21,
    grip: { along: 0.55, across: 0.55 },
    slump: 0,
  },
  rocks: {
    name: 'Granite rubble',
    density: 1500,
    pile: 0.6,
    most: 0.9,
    soaks: 0,
    piece: 50,
    grip: { along: 0.6, across: 0.6 },
    slump: 0,
  },
  sacks: {
    name: 'Rice sacks',
    density: 750,
    pile: 1.2,
    most: 1.8,
    soaks: 0,
    piece: 75,
    grip: { along: 0.5, across: 0.5 },
    slump: 0,
  },
  cement: {
    name: 'Cement bags',
    density: 1200,
    pile: 0.9,
    most: 1.3,
    soaks: 0,
    piece: 50,
    grip: { along: 0.5, across: 0.5 },
    slump: 0,
  },
  coconuts: {
    name: 'Coconuts',
    density: 350,
    pile: 1.2,
    most: 1.8,
    soaks: 0,
    piece: 1.2,
    grip: { along: 0.3, across: 0.2 },
    slump: 1 / 6,
  },
  hay: {
    name: 'Paddy straw',
    density: 90,
    pile: 3.0,
    most: 3.3,
    soaks: 0.6,
    piece: 20,
    grip: { along: 0.35, across: 0.35 },
    slump: 1 / 8,
  },
  bricks: {
    name: 'Fired bricks',
    density: 1300,
    pile: 0.8,
    most: 1.1,
    soaks: 0,
    piece: 3,
    grip: { along: 0.55, across: 0.55 },
    slump: 0,
  },
} as const;
export type LoadKind = keyof typeof LOAD_KINDS;
export const LOAD_KIND_IDS: readonly LoadKind[] = [
  'sand',
  'logs',
  'laterite',
  'rocks',
  'sacks',
  'cement',
  'coconuts',
  'hay',
  'bricks',
];

/**
 * A load as it was put aboard (dry kg), and where: `from` the headboard back (m, default 0), its middle `across` the
 * deck (m, + right, default 0); `roped` down over the deck's hooks.
 */
export interface DeckLoad {
  kind: LoadKind;
  kg: number;
  from?: number;
  across?: number;
  roped?: boolean;
}

/** A piece of a load on the deck: its kind, which load it is of (its index in the loads), its mass and place (kit/payload.ts). */
export interface DeckPiece extends PayloadPiece {
  kind: LoadKind;
  load: number;
}

/** Where a load lies as put (m): its front edge along, its length of deck (0: none of it fitted), its middle across. */
export interface DeckRun {
  front: number;
  length: number;
  across: number;
}

/**
 * How far a load has moved on the deck from where it was put (m, along + ahead, across + right) and how fast it is
 * sliding now (m/s).
 */
export interface LoadShift {
  along: number;
  across: number;
  alongSpeed: number;
  acrossSpeed: number;
}

/** The push on what lies on the deck, per kg (m/s², along + ahead, across + right): the deck's acceleration reversed and gravity's share along its tilt. */
export interface DeckPush {
  along: number;
  across: number;
}

const UNSHIFTED: LoadShift = {
  along: 0,
  across: 0,
  alongSpeed: 0,
  acrossSpeed: 0,
};

/** A rope's hold on a roped load, per kg (m/s²): an estimate (record). */
export const ROPE_HOLD = 0.5 * GRAVITY;
/** Sliding friction as a share of the static (record: estimate). */
export const SLIDING_GRIP = 0.75;
/** How much lower a granular heap's centre over the floor sits, fully slumped (share; estimate). */
const SLUMP_DROP = 0.1;

/** A load's mass (kg) soaked `wet` 0–1 (uncovered in rain). */
export const soakedKg = (kind: LoadKind, kg: number, wet: number): number =>
  kg * (1 + LOAD_KINDS[kind].soaks * Math.min(1, Math.max(0, wet)));

/** Pieces across the deck (one each side of its middle). */
const ACROSS = 2;
/** How far a load reaches each side of its middle (m): its outer pieces' edges, the deck's whole inside width. */
const HALF_ACROSS = (ACROSS / 2) * (LORRY_DECK_INSIDE / ACROSS);

/**
 * The loads as pieces on the deck, front to back in the order listed, soaked `wet` 0–1; and how much of each fitted
 * (dry kg). Each lies at its usual pile from its `from`, or behind the load before it if that reaches further back,
 * taking the deck's length it needs: 500 kg of sand is a short heap, not a thin layer. One that would not fit in the
 * length left behind it is piled higher there, up to its most, and cut to what fits at that. When no load gives a
 * `from`, the loaders balance them: the group lies centred on the deck's length, not against the headboard. A load's
 * `across` is held so its pieces' outer edges are within the deck's width inside its sides. Each load is moved by its `shifts` entry
 * (`slideLoads`; none: where it was put), a slumped granular heap lower; `runs` are where each was put, unshifted.
 */
export function deckPieces(
  loads: readonly DeckLoad[],
  wet: number,
  shifts: readonly LoadShift[] = [],
): { pieces: DeckPiece[]; fitted: number[]; runs: DeckRun[] } {
  const { front, rear, floor } = LORRY_1210SE.deck;
  const width = LORRY_DECK_INSIDE;
  const pieces: DeckPiece[] = [];
  const runs: DeckRun[] = [];
  const balanced = loads.every((l) => l.from === undefined);
  const reach = width / 2 - width / ACROSS / 2;
  let at: number = front;
  const fitted = loads.map(
    ({ kind, kg: put, from = 0, across: wanted = 0 }, load) => {
      const own = LOAD_KINDS[kind];
      const across = Math.max(-reach, Math.min(reach, wanted));
      at = Math.max(rear, Math.min(at, front - from));
      const left = at - rear;
      const dry = Math.min(
        Math.max(0, put),
        own.density * own.most * width * left,
      );
      if (!(dry > 0)) {
        runs.push({ front: at, length: 0, across });
        return 0;
      }
      const length = Math.min(left, dry / (own.density * own.pile * width));
      const pile = dry / (own.density * width * length);
      const along = Math.max(1, Math.round(length));
      const kg = soakedKg(kind, dry, wet) / (along * ACROSS);
      const moved = shifts[load] ?? UNSHIFTED;
      const lower = SLUMP_DROP * slumped(kind, length, moved);
      for (let i = 0; i < along; i += 1)
        for (let j = 0; j < ACROSS; j += 1)
          pieces.push({
            kind,
            load,
            kg,
            along: at - ((i + 0.5) * length) / along + moved.along,
            across:
              across + (j - (ACROSS - 1) / 2) * (width / ACROSS) + moved.across,
            height: floor + (pile / 2) * (1 - lower),
          });
      runs.push({ front: at, length, across });
      at -= length;
      return dry;
    },
  );
  if (balanced) {
    const shift = (at - rear) / 2;
    for (const p of pieces) p.along -= shift;
    for (const r of runs) r.front -= shift;
  }
  return { pieces, fitted, runs };
}

/** How far a granular heap of `length` has slumped by `moved`, 0–1 of the most it can (0 for a load that slides whole). */
function slumped(kind: LoadKind, length: number, moved: LoadShift): number {
  const { slump } = LOAD_KINDS[kind];
  if (!(slump > 0) || !(length > 0)) return 0;
  const along = Math.abs(moved.along) / (slump * length);
  const across = Math.abs(moved.across) / (slump * LORRY_DECK_INSIDE);
  return Math.min(1, Math.max(along, across));
}

/**
 * A load's sliding speed (m/s) after `dt` (s) under `push` (m/s² per kg): at rest it stays put while the push is within
 * its `grip`; past it, or already sliding, it is slowed by its `drag` (both m/s²), and stops when that has taken its
 * speed.
 */
function slid(
  speed: number,
  push: number,
  grip: number,
  drag: number,
  dt: number,
): number {
  if (speed === 0)
    return Math.abs(push) > grip ? (push - Math.sign(push) * drag) * dt : 0;
  const next = speed + (push - Math.sign(speed) * drag) * dt;
  return next * speed > 0 ? next : 0;
}

/**
 * The loads moved on the deck for `dt` (s) by `push`, from `shifts` (one per load by index, a missing one unshifted),
 * `runs` where `deckPieces` put them: each sticks while the push is within its grip (its kind's static friction along
 * and across, a rope's hold if roped) and past that slides, slowed by its sliding friction, until it stops against the
 * headboard, the tailgate, a side or the load ahead or behind it (its speed then 0). A granular load's centre moves at
 * most its kind's `slump` share of its run, and of the deck's width across. Loads lie one behind another, each across
 * the whole deck, so they meet only along, and one that slides whole has no room across: the sides hold it. Deterministic; the shifts given are left as they were.
 */
export function slideLoads(
  loads: readonly DeckLoad[],
  runs: readonly DeckRun[],
  shifts: readonly LoadShift[],
  push: DeckPush,
  dt: number,
): LoadShift[] {
  const { front: headboard, rear: tailgate } = LORRY_1210SE.deck;
  const width = LORRY_DECK_INSIDE;
  const reach = width / 2 - width / ACROSS / 2;
  const next: LoadShift[] = [];
  // The back edge of the last load ahead with deck under it, as moved this step (the headboard before any).
  let ahead: number = headboard;
  for (let k = 0; k < loads.length; k += 1) {
    const load = loads[k];
    const run = runs[k];
    const was = shifts[k] ?? UNSHIFTED;
    if (!load || !run || !(run.length > 0)) {
      next.push({ ...was });
      continue;
    }
    const own = LOAD_KINDS[load.kind];
    const rope = load.roped ? ROPE_HOLD : 0;
    const gripAlong = own.grip.along * GRAVITY + rope;
    const gripAcross = own.grip.across * GRAVITY + rope;
    let alongSpeed = slid(
      was.alongSpeed,
      push.along,
      gripAlong,
      gripAlong * SLIDING_GRIP,
      dt,
    );
    let acrossSpeed = slid(
      was.acrossSpeed,
      push.across,
      gripAcross,
      gripAcross * SLIDING_GRIP,
      dt,
    );
    // The next load behind with deck under it, where it was (the tailgate behind any).
    let behind: number = tailgate;
    for (let j = k + 1; j < loads.length; j += 1) {
      const after = runs[j];
      if (after && after.length > 0) {
        behind = after.front + (shifts[j] ?? UNSHIFTED).along;
        break;
      }
    }
    const back = run.front - run.length;
    let mostAhead = ahead - run.front;
    let mostBack = behind - back;
    // Sliding whole, only the room between its outer edges and the sides (none for a load as wide as the deck: the
    // sides hold it). A slumping heap shifts its mass across as far as its middle may go, at most its slump cap.
    let mostRight = Math.max(0, width / 2 - (run.across + HALF_ACROSS));
    let mostLeft = Math.min(0, -width / 2 - (run.across - HALF_ACROSS));
    if (own.slump > 0) {
      mostAhead = Math.min(mostAhead, own.slump * run.length);
      mostBack = Math.max(mostBack, -own.slump * run.length);
      mostRight = Math.min(reach - run.across, own.slump * width);
      mostLeft = Math.max(-reach - run.across, -own.slump * width);
    }
    let along = was.along + alongSpeed * dt;
    if (along >= mostAhead || along <= mostBack) {
      along = Math.max(mostBack, Math.min(mostAhead, along));
      alongSpeed = 0;
    }
    let across = was.across + acrossSpeed * dt;
    if (across >= mostRight || across <= mostLeft) {
      across = Math.max(mostLeft, Math.min(mostRight, across));
      acrossSpeed = 0;
    }
    next.push({ along, across, alongSpeed, acrossSpeed });
    ahead = back + along;
  }
  return next;
}
