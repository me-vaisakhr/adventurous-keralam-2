import { describe, expect, it } from 'vitest';
import {
  clutchGrip,
  clutchTorque,
  clutchTorqueAgainstFixed,
  type ClutchSolve,
} from './clutch.js';

const base: ClutchSolve = {
  grip: 170,
  engineSpin: 100,
  shaftSpin: 10,
  ratio: 10,
  engineNet: 0,
  engineInertia: 0.14,
  roadTorque: 0,
  wheelInertia: 2.4,
  efficiency: 0.9,
  seconds: 1 / 2400,
};

describe('clutch', () => {
  it('grips by the square of how far the pedal is up', () => {
    expect(clutchGrip(170, 0)).toBe(170);
    expect(clutchGrip(170, 1)).toBe(0);
    expect(clutchGrip(170, 0.5)).toBeCloseTo(42.5);
  });

  it('passes nothing with the pedal down', () => {
    expect(clutchTorque({ ...base, grip: 0 })).toBe(0);
  });

  it('passes nothing when locked with nothing pushing', () => {
    expect(clutchTorque(base)).toBeCloseTo(0);
  });

  it('slips at its grip with the engine racing', () => {
    expect(clutchTorque({ ...base, engineSpin: 300 })).toBe(170);
    expect(clutchTorque({ ...base, engineSpin: 0 })).toBe(-170);
  });

  it('carries the engine torque through when locked', () => {
    const passed = clutchTorque({ ...base, engineNet: 50 });
    // No slip, so the lock is (50 / 0.14) / (1 / 0.14 + 10² × 0.9 / 2.4) = 357.14 / 44.64 = 8 N·m on the engine side.
    const lock = 50 / 0.14 / (1 / 0.14 + (10 * 10 * 0.9) / 2.4);
    expect(lock).toBeCloseTo(8);
    expect(passed).toBeCloseTo(lock);
  });

  it('passes nothing in neutral or over no time', () => {
    expect(clutchTorque({ ...base, ratio: 0, engineNet: 50 })).toBe(0);
    expect(clutchTorque({ ...base, engineSpin: 300, seconds: 0 })).toBe(0);
  });

  it('holds against a fixed engine (a seized one) up to its grip', () => {
    // The shaft turning slowly against it: with the engine immovable, the torque that stops the shaft this substep.
    const slow = { ...base, shaftSpin: 0.001 };
    const lock = (-0.001 * 10 * 2400) / ((10 * 10 * 0.9) / 2.4);
    expect(lock).toBeCloseTo(-0.64);
    expect(clutchTorqueAgainstFixed(slow)).toBeCloseTo(lock);
    // The engine-side limit of the free-engine solve as its inertia grows without end.
    expect(
      clutchTorque({ ...slow, engineSpin: 0, engineInertia: 1e12 }),
    ).toBeCloseTo(lock);
    // Rolling fast, it slips at its grip against the turning; the road pushing the wheel is resisted too.
    expect(clutchTorqueAgainstFixed(base)).toBe(-170);
    expect(clutchTorqueAgainstFixed({ ...base, shaftSpin: -10 })).toBe(170);
    expect(
      clutchTorqueAgainstFixed({ ...base, shaftSpin: 0, roadTorque: -100 }),
    ).toBeCloseTo((10 * -100) / 2.4 / ((10 * 10 * 0.9) / 2.4));
  });

  it('holds nothing against a fixed engine in neutral, with the pedal down or over no time', () => {
    expect(clutchTorqueAgainstFixed({ ...base, ratio: 0 })).toBe(0);
    expect(clutchTorqueAgainstFixed({ ...base, grip: 0 })).toBe(0);
    expect(clutchTorqueAgainstFixed({ ...base, seconds: 0 })).toBe(0);
  });
});
