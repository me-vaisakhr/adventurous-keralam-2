import { expect, it } from 'vitest';
import { LAND } from './land.js';
import {
  advanceStamina,
  effectiveGait,
  FRESH_STAMINA,
  MOVEMENT_SPEEDS,
  movementSpeed,
  spendJump,
  STAMINA,
  type Stamina,
} from './stamina.js';
import { applyMovement } from './movement.js';

const run = (stamina: Stamina, seconds: number) => {
  let next = stamina;
  for (let elapsed = 0; elapsed < seconds; elapsed += 0.1)
    next = advanceStamina(next, effectiveGait('run', next), true, 0.1);
  return next;
};

it('tires a runner after about twelve seconds of sprinting', () => {
  expect(run(FRESH_STAMINA, 10).exhausted).toBe(false);
  const spent = run(FRESH_STAMINA, 12.5);
  // Out of breath at twelve seconds; the forced walk barely recovers yet.
  expect(spent.exhausted).toBe(true);
  expect(spent.level).toBeLessThan(0.05);
  expect(effectiveGait('run', spent)).toBe('walk');
  expect(movementSpeed('run', spent)).toBe(MOVEMENT_SPEEDS.tired);
  expect(spendJump(spent)).toBeUndefined();
});

it('recovers faster at rest than walking, and only past the threshold', () => {
  const spent: Stamina = { level: 0, exhausted: true };
  let resting = spent,
    walking = spent;
  for (let step = 0; step < 20; step++) {
    resting = advanceStamina(resting, 'walk', false, 0.1);
    walking = advanceStamina(walking, 'walk', true, 0.1);
  }
  expect(resting.level).toBeGreaterThan(walking.level);
  expect(resting.exhausted).toBe(true);
  for (let step = 0; step < 10; step++)
    resting = advanceStamina(resting, 'walk', false, 0.1);
  expect(resting.level).toBeGreaterThanOrEqual(STAMINA.recoveredAt);
  expect(resting.exhausted).toBe(false);
});

it('runs faster, crouches slower and charges a jump', () => {
  const origin = { x: 0, z: 0 };
  const intent = { sequence: 1, x: 1, z: 0 };
  const walked = applyMovement(origin, intent, 1, MOVEMENT_SPEEDS.walk).x;
  const ran = applyMovement(origin, intent, 1, MOVEMENT_SPEEDS.run).x;
  const crept = applyMovement(origin, intent, 1, MOVEMENT_SPEEDS.crouch).x;
  expect(ran).toBeGreaterThan(walked);
  expect(crept).toBeLessThan(walked);
  expect(spendJump(FRESH_STAMINA)?.level).toBeCloseTo(1 - STAMINA.jumpCost);
});

it('drains walking up the steepest slope as fast as running on the flat', () => {
  const half = { level: 0.5, exhausted: false };
  const uphill = advanceStamina(half, 'walk', true, 1, LAND.steepest);
  expect(uphill.level).toBeCloseTo(0.5 - STAMINA.runDrainPerSecond);
});

it('drains running uphill faster than running on the flat', () => {
  const flat = advanceStamina(FRESH_STAMINA, 'run', true, 1, 0);
  const uphill = advanceStamina(FRESH_STAMINA, 'run', true, 1, LAND.steepest);
  expect(uphill.level).toBeLessThan(flat.level);
});

it('recovers walking downhill as on the flat', () => {
  const half = { level: 0.5, exhausted: false };
  expect(
    advanceStamina(half, 'walk', true, 1, -LAND.steepest).level,
  ).toBeCloseTo(advanceStamina(half, 'walk', true, 1, 0).level);
});
