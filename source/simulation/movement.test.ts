import { beforeAll, expect, it } from 'vitest';
import {
  applyMovement,
  isStandingSpot,
  normalizeIntent,
  PERSON_GAP,
  useWalkWorld,
  WORLD_BOUNDS,
  type Position,
} from './movement.js';
import { compileWorld, WORLD, type CompiledWorld } from './world/index.js';

let compiled: CompiledWorld;
beforeAll(() => {
  compiled = compileWorld(WORLD);
}, 60_000);

it('normalizes diagonal input without accepting client speed', () => {
  const normalized = normalizeIntent({ sequence: 1, x: 1, z: 1 });
  expect(normalized.x).toBeCloseTo(Math.SQRT1_2);
  expect(normalized.z).toBeCloseTo(Math.SQRT1_2);
  expect(() => normalizeIntent({ sequence: 1, x: Number.NaN, z: 0 })).toThrow();
  expect(() => normalizeIntent({ sequence: 1, x: 2, z: 0 })).toThrow();
});

it('uses fixed server time and stops at static world boundaries', () => {
  // On the level kavala, so no slope changes the step.
  const origin: Position = { x: -22, z: 4 };
  const stepped = applyMovement(origin, { sequence: 1, x: 1, z: 0 }, 1 / 30);
  expect(stepped.x).toBeCloseTo(origin.x + 0.06, 9);
  expect(stepped.z).toBe(origin.z);
  // The east edge of the village, on the clear walk beside the paddy.
  expect(
    applyMovement(
      { x: WORLD_BOUNDS.maxX - 0.05, z: -10 },
      { sequence: 2, x: 1, z: 0 },
      1 / 30,
    ),
  ).toEqual({ x: WORLD_BOUNDS.maxX, z: -10 });
});

it('blocks tea-shop walls and its counter while preserving the doorway route', () => {
  expect(
    applyMovement({ x: -6.9, z: -2 }, { sequence: 3, x: 1, z: 0 }, 1 / 30),
  ).toEqual({ x: -6.9, z: -2 });
  expect(
    applyMovement({ x: -2.17, z: -0.2 }, { sequence: 4, x: 0, z: -1 }, 1 / 30),
  ).toEqual({ x: -2.17, z: -0.2 });
  expect(
    applyMovement({ x: -3.8, z: 1.3 }, { sequence: 5, x: 0, z: -1 }, 1 / 30).z,
  ).toBeLessThan(1.3);
});

it('keeps people from walking through each other, but lets them step apart', () => {
  // Open road by the chayakada.
  const other = { x: 3, z: 8.5 };
  let at: Position = { x: 2, z: 8.5 };
  for (let tick = 0; tick < 60; tick++)
    at = applyMovement(
      at,
      { sequence: 1, x: 1, z: 0 },
      1 / 30,
      1.4,
      undefined,
      [other],
    );
  expect(at.x).toBeGreaterThan(2.4);
  expect(other.x - at.x).toBeGreaterThanOrEqual(PERSON_GAP - 0.05);
  // Closer than the gap already, walking away still works.
  const away = applyMovement(
    { x: 2.7, z: 8.5 },
    { sequence: 1, x: -1, z: 0 },
    1 / 30,
    1.4,
    undefined,
    [other],
  );
  expect(away.x).toBeLessThan(2.7);
  // Someone upstairs is not in the way below.
  const below = applyMovement(
    { x: 2.6, z: 8.5 },
    { sequence: 1, x: 1, z: 0 },
    1 / 30,
    1.4,
    undefined,
    [{ ...other, level: 1 }],
  );
  expect(below.x).toBeGreaterThan(2.6);
});

it("walks out of today's village onto the big map and back", () => {
  useWalkWorld(compiled);
  try {
    // The old road south, inside the legacy area (its edge is z 90).
    let at: Position = { x: 0, z: 85 };
    for (let step = 0; step < 200; step += 1)
      at = applyMovement(at, { sequence: step, x: 0, z: 1 }, 0.1);
    expect(at.z).toBeGreaterThan(95);
    expect(isStandingSpot(at)).toBe(true);
    for (let step = 0; step < 200; step += 1)
      at = applyMovement(at, { sequence: step, x: 0, z: -1 }, 0.1);
    expect(at.z).toBeLessThan(85);
    expect(isStandingSpot(at)).toBe(true);
  } finally {
    useWalkWorld(undefined);
  }
}, 60_000);
