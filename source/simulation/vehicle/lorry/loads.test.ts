import { describe, expect, it } from 'vitest';
import {
  LORRY_1210SE,
  LORRY_DECK_INSIDE,
  ratedPayload,
} from '../specs/lorry-1210se.js';
import { GRAVITY } from '../../plants.js';
import {
  deckPieces,
  LOAD_KIND_IDS,
  LOAD_KINDS,
  slideLoads,
  soakedKg,
  type DeckLoad,
  type DeckPush,
  type LoadShift,
} from './loads.js';

const sum = (pieces: readonly { kg: number }[]) =>
  pieces.reduce((s, p) => s + p.kg, 0);
const centre = (pieces: readonly { kg: number; height: number }[]) =>
  pieces.reduce((s, p) => s + p.kg * p.height, 0) / sum(pieces);
const rated = ratedPayload('drop-side');

describe('loads on the deck', () => {
  it('a rated load of sand all fits, its mass kept, low over the floor', () => {
    const { pieces, fitted } = deckPieces([{ kind: 'sand', kg: rated }], 0);
    expect(sum(pieces)).toBeCloseTo(rated);
    expect(fitted[0]).toBeCloseTo(rated);
    const h = centre(pieces);
    expect(h).toBeGreaterThan(LORRY_1210SE.deck.floor);
    expect(h).toBeLessThan(LORRY_1210SE.deck.floor + 0.6);
  });

  it('hay is piled high (its centre over a metre above the sand) and only a few tonnes of it fit', () => {
    const hay = deckPieces([{ kind: 'hay', kg: rated }], 0);
    const sand = deckPieces([{ kind: 'sand', kg: rated }], 0);
    expect(centre(hay.pieces)).toBeGreaterThan(centre(sand.pieces) + 1);
    expect(hay.fitted[0]).toBeLessThan(4000);
    expect(sum(hay.pieces)).toBeCloseTo(hay.fitted[0] ?? 0);
  });

  it('loads lie front to back in the order listed, across the deck evenly', () => {
    const { pieces } = deckPieces(
      [
        { kind: 'sacks', kg: 2000 },
        { kind: 'rocks', kg: 2000 },
      ],
      0,
    );
    const sacks = pieces.filter((p) => p.kind === 'sacks');
    const rocks = pieces.filter((p) => p.kind === 'rocks');
    const along = (ps: typeof pieces) =>
      ps.reduce((s, p) => s + p.kg * p.along, 0) / sum(ps);
    expect(along(sacks)).toBeGreaterThan(along(rocks));
    expect(pieces.reduce((s, p) => s + p.kg * p.across, 0)).toBeCloseTo(0);
    for (const p of pieces) {
      expect(p.along).toBeLessThanOrEqual(LORRY_1210SE.deck.front);
      expect(p.along).toBeGreaterThanOrEqual(LORRY_1210SE.deck.rear);
    }
  });

  it('loads too many for the deck together all lie on it: the later one is cut to what fits behind the first', () => {
    // 5 t of sacks take about 2.4 m of the 3.4 m deck at their usual pile; the logs get what is left.
    const loads = [
      { kind: 'sacks', kg: 5000 },
      { kind: 'logs', kg: 7000 },
    ] as const;
    const { pieces, fitted } = deckPieces(loads, 0.5);
    for (const p of pieces) {
      expect(p.along).toBeLessThanOrEqual(LORRY_1210SE.deck.front);
      expect(p.along).toBeGreaterThan(LORRY_1210SE.deck.rear);
    }
    expect(sum(pieces)).toBeCloseTo(
      loads.reduce((s, l, k) => s + soakedKg(l.kind, fitted[k] ?? 0, 0.5), 0),
    );
    expect(fitted[1]).toBeLessThan(7000);
    const logs = pieces.filter((p) => p.kind === 'logs');
    expect(logs.length).toBeGreaterThan(0);
    expect(
      logs.reduce((s, p) => s + p.kg * p.along, 0) / sum(logs),
    ).toBeGreaterThan(LORRY_1210SE.deck.rear + 0.25);
  });

  it('a light load is a short heap at its usual pile where it is put, not a layer over the deck', () => {
    const { front, floor, width } = LORRY_1210SE.deck;
    const sand = LOAD_KINDS.sand;
    const heap = 500 / (sand.density * sand.pile * width);
    const at = (from: number, across: number) =>
      deckPieces([{ kind: 'sand', kg: 500, from, across }], 0).pieces;
    for (const p of at(0, 0)) {
      expect(p.along).toBeGreaterThan(front - heap);
      expect(p.height).toBeCloseTo(floor + sand.pile / 2);
    }
    const back = at(2, 0.4);
    for (const p of back) {
      expect(p.along).toBeLessThan(front - 2);
      expect(p.along).toBeGreaterThan(front - 2 - heap);
    }
    expect(
      back.reduce((s, p) => s + p.kg * p.across, 0) / sum(back),
    ).toBeCloseTo(0.4);
  });

  it('loads with no `from` are balanced on the deck: centred along; with a `from` they lie from the headboard', () => {
    const { front, rear } = LORRY_1210SE.deck;
    const centre = (ps: { kg: number; along: number }[]) =>
      ps.reduce((s, p) => s + p.kg * p.along, 0) / sum(ps);
    const heap = deckPieces([{ kind: 'sand', kg: 500 }], 0).pieces;
    expect(Math.abs(centre(heap) - (front + rear) / 2)).toBeLessThan(0.05);
    const two = deckPieces(
      [
        { kind: 'sand', kg: 1500 },
        { kind: 'cement', kg: 500 },
      ],
      0,
    ).pieces;
    expect(Math.abs(centre(two) - (front + rear) / 2)).toBeLessThan(0.05);
    const head = deckPieces([{ kind: 'sand', kg: 500, from: 0 }], 0).pieces;
    expect(Math.max(...head.map((p) => p.along))).toBeGreaterThan(front - 0.5);
    expect(centre(head)).toBeGreaterThan(front - 1);
  });

  it('across is clamped so every piece stays within the deck width', () => {
    const half = LORRY_DECK_INSIDE / 2;
    for (const across of [5, -5]) {
      const { pieces } = deckPieces([{ kind: 'sand', kg: 500, across }], 0);
      expect(pieces.length).toBeGreaterThan(0);
      for (const p of pieces)
        expect(Math.abs(p.across)).toBeLessThanOrEqual(half + 1e-9);
    }
  });

  it('soaked, sand and hay grow heavier; bricks do not', () => {
    expect(soakedKg('sand', 1000, 1)).toBeCloseTo(
      1000 * (1 + LOAD_KINDS.sand.soaks),
    );
    expect(soakedKg('hay', 1000, 0.5)).toBeCloseTo(
      1000 * (1 + LOAD_KINDS.hay.soaks * 0.5),
    );
    expect(soakedKg('bricks', 1000, 1)).toBe(1000);
    const dry = deckPieces([{ kind: 'sand', kg: 3000 }], 0);
    const wet = deckPieces([{ kind: 'sand', kg: 3000 }], 1);
    expect(sum(wet.pieces)).toBeGreaterThan(sum(dry.pieces));
  });

  it('lists every load kind once', () => {
    expect([...LOAD_KIND_IDS].sort()).toEqual(Object.keys(LOAD_KINDS).sort());
  });

  it('nothing aboard is no pieces', () => {
    expect(deckPieces([], 0).pieces).toEqual([]);
    expect(deckPieces([{ kind: 'sand', kg: 0 }], 0).pieces).toEqual([]);
  });
});

/** `loads` pushed by `push` (m/s² per kg) for `seconds` in 1/60 s frames from `shifts`: the shifts after. */
const pushed = (
  loads: readonly DeckLoad[],
  push: DeckPush,
  seconds: number,
  shifts: readonly LoadShift[] = [],
) => {
  const { runs } = deckPieces(loads, 0);
  let now = shifts;
  for (let t = 0; t < seconds; t += 1 / 60)
    now = slideLoads(loads, runs, now, push, 1 / 60);
  return now;
};
const ahead = (g: number): DeckPush => ({ along: g * GRAVITY, across: 0 });
const extent = (pieces: readonly { along: number }[]) => ({
  front: Math.max(...pieces.map((p) => p.along)),
  back: Math.min(...pieces.map((p) => p.along)),
});

describe('loads that move on the deck', () => {
  const logs: DeckLoad[] = [{ kind: 'logs', kg: 2000 }];

  it('a load at rest stays put while the push is under its grip', () => {
    const after = pushed(logs, ahead(0.15), 3);
    expect(after[0]?.along ?? 0).toBe(0);
    expect(after[0]?.alongSpeed ?? 0).toBe(0);
  });

  it('past its grip it slides forward and stops against the headboard, not past it', () => {
    const { runs } = deckPieces(logs, 0);
    const run = runs[0];
    expect(run).toBeDefined();
    const after = pushed(logs, ahead(0.6), 3);
    const shift = after[0];
    expect(shift?.along).toBeGreaterThan(0.5);
    expect((run?.front ?? 0) + (shift?.along ?? 0)).toBeCloseTo(
      LORRY_1210SE.deck.front,
    );
    expect(shift?.alongSpeed).toBe(0);
    const { pieces } = deckPieces(logs, 0, after);
    expect(Math.max(...pieces.map((p) => p.along))).toBeLessThanOrEqual(
      LORRY_1210SE.deck.front,
    );
  });

  it('roped, the same push does not move it', () => {
    const after = pushed(
      [{ kind: 'logs', kg: 2000, roped: true }],
      ahead(0.6),
      3,
    );
    expect(after[0]?.along ?? 0).toBe(0);
  });

  it('a load behind stops against the load ahead: they never pass through each other', () => {
    const two: DeckLoad[] = [
      { kind: 'logs', kg: 1500, from: 0.5 },
      { kind: 'laterite', kg: 1500, from: 2.2 },
    ];
    const after = pushed(two, ahead(0.8), 3);
    const { pieces } = deckPieces(two, 0, after);
    const first = extent(pieces.filter((p) => p.load === 0));
    const second = extent(pieces.filter((p) => p.load === 1));
    expect(first.front).toBeLessThanOrEqual(LORRY_1210SE.deck.front);
    const { runs } = deckPieces(two, 0);
    const end = (k: number) =>
      (runs[k]?.front ?? 0) + (after[k]?.along ?? 0) - (runs[k]?.length ?? 0);
    // The front one's tail and the next one's front meet, the one behind not past it.
    expect((runs[1]?.front ?? 0) + (after[1]?.along ?? 0)).toBeCloseTo(end(0));
    expect(second.front).toBeLessThan(first.back);
  });

  it('pushed back it stops at the tailgate', () => {
    const after = pushed(logs, ahead(-0.8), 3);
    const { pieces } = deckPieces(logs, 0, after);
    const { runs } = deckPieces(logs, 0);
    expect(
      (runs[0]?.front ?? 0) - (runs[0]?.length ?? 0) + (after[0]?.along ?? 0),
    ).toBeCloseTo(LORRY_1210SE.deck.rear);
    expect(Math.min(...pieces.map((p) => p.along))).toBeGreaterThanOrEqual(
      LORRY_1210SE.deck.rear,
    );
  });

  it('rolling loads grip less across: coconuts go out sideways under a push logs along would hold', () => {
    expect(LOAD_KINDS.logs.grip.across).toBeLessThan(
      LOAD_KINDS.logs.grip.along,
    );
    expect(LOAD_KINDS.coconuts.grip.across).toBeLessThan(
      LOAD_KINDS.coconuts.grip.along,
    );
    const nuts: DeckLoad[] = [{ kind: 'coconuts', kg: 1500 }];
    const after = pushed(nuts, { along: 0, across: 0.3 * GRAVITY }, 3);
    expect(after[0]?.across).toBeGreaterThan(0.1);
    // Held by the deck's side: its pieces within the deck's width.
    const { pieces } = deckPieces(nuts, 0, after);
    for (const p of pieces)
      expect(Math.abs(p.across)).toBeLessThanOrEqual(
        LORRY_DECK_INSIDE / 2 + 1e-9,
      );
  });

  it('a load sliding whole fills the deck’s width: the sides hold it, it does not move across; one that slumps does', () => {
    const push = { along: 0, across: 0.6 * GRAVITY };
    for (const kind of [
      'logs',
      'laterite',
      'rocks',
      'sacks',
      'cement',
      'bricks',
    ] as const) {
      expect(LOAD_KINDS[kind].slump, kind).toBe(0);
      const after = pushed([{ kind, kg: 1500 }], push, 3);
      expect(after[0]?.across ?? 0, kind).toBe(0);
      expect(after[0]?.acrossSpeed ?? 0, kind).toBe(0);
    }
    // Sand slumps out toward the side, up to its cap (its share of the deck's width).
    const sand = pushed([{ kind: 'sand', kg: 1500 }], push, 3);
    expect(sand[0]?.across).toBeCloseTo(
      LOAD_KINDS.sand.slump * LORRY_DECK_INSIDE,
    );
  });

  it('sand slumps rather than sliding whole: less shift than logs under the same push, and its heap lower', () => {
    const sand: DeckLoad[] = [{ kind: 'sand', kg: 2000 }];
    const sandAfter = pushed(sand, ahead(0.6), 3);
    const logsAfter = pushed(logs, ahead(0.6), 3);
    expect(sandAfter[0]?.along).toBeGreaterThan(0);
    expect(sandAfter[0]?.along ?? 0).toBeLessThan(
      (logsAfter[0]?.along ?? 0) * 0.5,
    );
    const { runs } = deckPieces(sand, 0);
    expect(sandAfter[0]?.along ?? 0).toBeLessThanOrEqual(
      (runs[0]?.length ?? 0) * LOAD_KINDS.sand.slump + 1e-9,
    );
    const height = (shifts: readonly LoadShift[]) =>
      centre(deckPieces(sand, 0, shifts).pieces);
    expect(height(sandAfter)).toBeLessThan(height([]) - 0.01);
  });

  it('a load with no shift entry counts as unshifted; the shifts given are left as they were', () => {
    const before: LoadShift[] = [];
    const after = pushed(logs, ahead(0.15), 1, before);
    expect(before).toEqual([]);
    expect(deckPieces(logs, 0, after).pieces).toEqual(
      deckPieces(logs, 0).pieces,
    );
    const moving = pushed(logs, ahead(0.6), 0.3);
    const kept = JSON.stringify(moving);
    const { runs } = deckPieces(logs, 0);
    slideLoads(logs, runs, moving, ahead(0.6), 1 / 60);
    expect(JSON.stringify(moving)).toBe(kept);
  });
});
