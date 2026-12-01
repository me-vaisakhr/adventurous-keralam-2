import { describe, expect, it } from 'vitest';
import { ROAD_KINDS } from './kinds.js';
import { BOT_KINDS } from './bot.js';
import {
  bridgeClear,
  canMeet,
  cycleOffset,
  edgeOffset,
  followGap,
  followSpeed,
  inPath,
  keepLeftOffset,
  mustGiveWay,
  reachable,
  safeToPass,
  turnOf,
  type Approach,
} from './rules.js';

const kmh = (v: number) => v / 3.6;

describe('keeping left', () => {
  it('drives the left lane on a main road, a quarter left on a one-lane road', () => {
    expect(keepLeftOffset(ROAD_KINDS.main, 1.7, false)).toBeCloseTo(-1.375, 6);
    expect(keepLeftOffset(ROAD_KINDS.main, 1.7, true)).toBeCloseTo(-1.375, 6);
    expect(keepLeftOffset(ROAD_KINDS.village, 1.7, false)).toBeCloseTo(
      -0.875,
      6,
    );
  });

  it('moves over onto the shoulder to meet one coming on a one-lane road', () => {
    // Outer wheels on the shoulder's middle: 1.75 + 0.4 − 0.85.
    expect(keepLeftOffset(ROAD_KINDS.village, 1.7, true)).toBeCloseTo(-1.3, 6);
    // A narrow lane with no shoulder: the carriageway's edge, but never less over than the quarter.
    expect(keepLeftOffset(ROAD_KINDS.laterite, 1.7, true)).toBeCloseTo(
      -0.75,
      6,
    );
    expect(keepLeftOffset(ROAD_KINDS.laterite, 1.2, true)).toBeCloseTo(-0.9, 6);
  });

  it('keeps a bullock cart’s outer wheels 10 cm in from the left edge', () => {
    // 2.75 − 0.85 − 0.1 on a main road.
    expect(edgeOffset(ROAD_KINDS.main, 1.7)).toBeCloseTo(-1.8, 6);
  });

  it('keeps a bicycle half a metre in from the left edge', () => {
    expect(cycleOffset(ROAD_KINDS.main)).toBeCloseTo(-2.25, 6);
  });
});

describe('pace and following', () => {
  it('slows in time to reach a lower pace by a feature', () => {
    // Braking at 1.5 m/s² to 8 km/h at a breaker: 20 m before it, under 30 km/h.
    expect(reachable(kmh(8), 20, 1.5) * 3.6).toBeLessThan(30);
    expect(reachable(kmh(8), 0, 1.5) * 3.6).toBeCloseTo(8, 6);
  });

  it('keeps two seconds and four metres', () => {
    expect(followGap(10)).toBe(24);
    expect(followGap(0)).toBe(4);
  });

  it('stops short behind a standing thing and settles behind a mover', () => {
    expect(followSpeed(0, 0, 2)).toBe(0);
    expect(followSpeed(9, 0, 2)).toBeCloseTo(6, 6);
    // Following a mover at 10 m/s with exactly the gap: its pace.
    expect(followSpeed(followGap(10) - 3, 10, 2)).toBeCloseTo(10, 6);
    // Too close: slower than it.
    expect(followSpeed(10, 10, 2)).toBeLessThan(10);
  });

  it('sees a thing in its way only where their sides come within 0.3 m', () => {
    expect(inPath(-1.4, 1.7, -1.0, 0.6)).toBe(true);
    expect(inPath(-1.4, 1.7, 1.4, 1.7)).toBe(false);
  });
});

describe('giving way at a junction', () => {
  const from = (
    heading: number,
    major = false,
    turn: Approach['turn'] = 'straight',
  ): Approach => ({
    major,
    heading,
    turn,
  });

  it('gives way from the minor road to the major, not the other way', () => {
    expect(mustGiveWay(from(0), from(Math.PI, true))).toBe(true);
    expect(mustGiveWay(from(Math.PI, true), from(0))).toBe(false);
  });

  it('between equals, gives way to one coming from the right', () => {
    // Heading along +x; one from the right travels a quarter turn left of that.
    expect(mustGiveWay(from(0), from(Math.PI / 2))).toBe(true);
    expect(mustGiveWay(from(Math.PI / 2), from(0))).toBe(false);
  });

  it('turning right, gives way to one coming the other way going straight', () => {
    expect(mustGiveWay(from(0, true, 'right'), from(Math.PI, true))).toBe(true);
    expect(mustGiveWay(from(Math.PI, true), from(0, true, 'right'))).toBe(
      false,
    );
    expect(
      mustGiveWay(from(0, true, 'right'), from(Math.PI, true, 'right')),
    ).toBe(false);
  });

  it('names a turn by the change of heading', () => {
    expect(turnOf(0, 0.2)).toBe('straight');
    expect(turnOf(0, Math.PI / 2)).toBe('left');
    expect(turnOf(0, -Math.PI / 2)).toBe('right');
  });
});

describe('a one-lane bridge', () => {
  it('waits for one on the deck or one who gets there first', () => {
    expect(bridgeClear(3, 'a', [])).toBe(true);
    expect(bridgeClear(3, 'a', [{ onDeck: true, eta: 0, id: 'b' }])).toBe(
      false,
    );
    expect(bridgeClear(3, 'a', [{ onDeck: false, eta: 2, id: 'b' }])).toBe(
      false,
    );
    expect(bridgeClear(3, 'a', [{ onDeck: false, eta: 6, id: 'b' }])).toBe(
      true,
    );
    expect(bridgeClear(3, 'a', [{ onDeck: false, eta: 3, id: 'b' }])).toBe(
      true,
    );
    expect(bridgeClear(3, 'b', [{ onDeck: false, eta: 3, id: 'a' }])).toBe(
      false,
    );
  });
});

describe('passing', () => {
  const past = {
    speed: kmh(50),
    length: 4.3,
    slowSpeed: kmh(13),
    slowLength: 1.8,
    gap: 15,
    oncomingSpeed: kmh(50),
  };

  it('passes a cyclist with the other lane clear', () => {
    expect(safeToPass({ ...past, oncoming: Number.POSITIVE_INFINITY })).toBe(
      true,
    );
  });

  it('does not pass with a car 60 m off coming at 50 km/h', () => {
    expect(safeToPass({ ...past, oncoming: 60 })).toBe(false);
  });

  it('does not pass one nearly as fast', () => {
    expect(
      safeToPass({
        ...past,
        slowSpeed: kmh(48),
        oncoming: Number.POSITIVE_INFINITY,
      }),
    ).toBe(false);
  });
});

describe('canMeet', () => {
  const width = (kind: 'bus' | 'lorry' | 'car' | 'auto' | 'bicycle') =>
    BOT_KINDS[kind].width;
  it('is whether two can pass each other on the road', () => {
    expect(canMeet(ROAD_KINDS.village, width('bus'), width('lorry'))).toBe(
      false,
    );
    expect(canMeet(ROAD_KINDS.village, width('bus'), width('car'))).toBe(false);
    expect(canMeet(ROAD_KINDS.village, width('bus'), width('auto'))).toBe(true);
    expect(canMeet(ROAD_KINDS.village, width('car'), width('car'))).toBe(true);
    expect(canMeet(ROAD_KINDS.laterite, width('car'), width('car'))).toBe(
      false,
    );
    expect(canMeet(ROAD_KINDS.laterite, width('car'), width('bicycle'))).toBe(
      true,
    );
    expect(canMeet(ROAD_KINDS.main, width('bus'), width('lorry'))).toBe(true);
  });
});
