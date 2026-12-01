import { describe, expect, it } from 'vitest';
import { landHeightAt } from './land.js';
import { HOUSE_COLLISION } from './house-collision.generated.js';
import { HOUSE_PLACEMENTS } from './house-placement.js';
import { applyMovement, groundHeightAt, type Position } from './movement.js';

function required<T>(value: T | null | undefined, what: string): T {
  if (value === null || value === undefined)
    throw new Error(`The upper house needs its ${what}`);
  return value;
}
const upper = required(
  HOUSE_PLACEMENTS.find((house) => house.asset === 'kerala-house-upper'),
  'placement',
);
const flight = required(
  HOUSE_COLLISION['kerala-house-upper'].flights[0],
  'stair flight',
);
const storey = required(HOUSE_COLLISION['kerala-house-upper'].upper, 'storey');

/** A point given along the flight and across it, in the village (the house faces north, so its plan is turned). */
function onFlight(along: number, across = 0, level?: number): Position {
  const local = {
    x:
      flight.start.x + flight.direction.x * along - flight.direction.z * across,
    z:
      flight.start.z + flight.direction.z * along + flight.direction.x * across,
  };
  const at = { x: upper.x - local.x, z: upper.z - local.z };
  return level ? { ...at, level } : at;
}
/** Walking intent toward "up the flight" (+1) or down it (−1), or across it. */
const UP = { x: -flight.direction.x, z: -flight.direction.z };
/** The house stands on its compound's level terrace: its heights sit on it. */
const LAND = landHeightAt(upper);
const ACROSS = { x: flight.direction.z, z: -flight.direction.x };

function walk(
  from: Position,
  way: { x: number; z: number },
  ticks: number,
): Position {
  let at = from;
  for (let tick = 0; tick < ticks; tick++)
    at = applyMovement(at, { sequence: 1, x: way.x, z: way.z }, 1 / 30, 1.4);
  return at;
}

describe('house stairs', () => {
  it('climbs from the foot of the flight onto the upper floor', () => {
    const top = walk(onFlight(-0.4), UP, 120);
    expect(top.level).toBe(1);
    expect(groundHeightAt(top)).toBeCloseTo(LAND + storey.floor);
    const halfway = onFlight(flight.run / 2);
    expect(groundHeightAt(halfway)).toBeCloseTo(
      LAND + (flight.bottom + flight.top) / 2,
      1,
    );
  });

  it('keeps a climber on the flight, never stepping off its side', () => {
    const middle = onFlight(flight.run / 2);
    for (const side of [1, -1]) {
      const pushed = walk(
        middle,
        { x: ACROSS.x * side, z: ACROSS.z * side },
        30,
      );
      // A climber's shoulders stay clear of the handrails, well in from the edge.
      expect(
        Math.abs(pushed.x - middle.x) + Math.abs(pushed.z - middle.z),
      ).toBeLessThan(flight.width / 2 - 0.2);
      expect(pushed.level ?? 0).toBe(0);
      expect(groundHeightAt(pushed)).toBeGreaterThan(LAND + flight.bottom + 1);
    }
  });

  it('cannot be stepped onto from the side on the ground floor', () => {
    // From the hall (the open side; the other side is the hall's back wall),
    // walking straight at the middle of the flight.
    const beside = onFlight(flight.run / 2, flight.width / 2 + 0.6);
    const tried = walk(beside, { x: -ACROSS.x, z: -ACROSS.z }, 60);
    const moved = Math.hypot(tried.x - beside.x, tried.z - beside.z);
    expect(moved).toBeGreaterThan(0.3);
    expect(moved).toBeLessThan(0.6);
    expect(tried.level ?? 0).toBe(0);
    expect(groundHeightAt(tried)).toBeCloseTo(LAND + flight.bottom);
  });

  it('walks back down to the ground floor', () => {
    const top = walk(onFlight(-0.4), UP, 120);
    const down = walk(top, { x: -UP.x, z: -UP.z }, 120);
    expect(down.level ?? 0).toBe(0);
    expect(groundHeightAt(down)).toBeCloseTo(LAND + flight.bottom);
  });

  it('keeps people upstairs on the upper floor, away from the stairwell', () => {
    const top = walk(onFlight(-0.4), UP, 120);
    for (const way of [ACROSS, { x: -ACROSS.x, z: -ACROSS.z }, UP]) {
      const moved = walk(top, way, 200);
      expect(moved.level, JSON.stringify(way)).toBe(1);
      expect(groundHeightAt(moved)).toBeCloseTo(LAND + storey.floor);
    }
  });
});
