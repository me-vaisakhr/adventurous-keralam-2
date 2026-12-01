import { describe, expect, it } from 'vitest';
import { checkShift, targetGear, type GearboxSpec } from './gearbox.js';

type CarGear = 'R' | 'N' | '1' | '2' | '3' | '4';
const COLUMN: GearboxSpec<CarGear> = {
  ratios: { R: -3.6, N: 0, '1': 3.6, '2': 2.2, '3': 1.4, '4': 1.0 },
  order: ['R', 'N', '1', '2', '3', '4'],
  pattern: 'gated',
  neutral: 'N',
  reverse: 'R',
};
type BikeGear = 'N' | '1' | '2' | '3' | '4';
const PEDAL: GearboxSpec<BikeGear> = {
  ratios: { N: 0, '1': 15.5, '2': 10.3, '3': 7.4, '4': 5.8 },
  order: ['1', 'N', '2', '3', '4'],
  pattern: 'sequential',
  neutral: 'N',
};

describe('gearbox', () => {
  it('steps up and down through its order, stopping at the ends', () => {
    expect(targetGear(COLUMN, 'N', { step: 1 })).toBe('1');
    expect(targetGear(COLUMN, '1', { step: -1 })).toBe('N');
    expect(targetGear(COLUMN, '4', { step: 1 })).toBeUndefined();
    expect(targetGear(PEDAL, '1', { step: 1 })).toBe('N');
    expect(targetGear(PEDAL, 'N', { step: 1 })).toBe('2');
  });

  it('has no step from a gear outside its order', () => {
    const noReverseLever = {
      ...COLUMN,
      order: ['N', '1', '2', '3', '4'] as const,
    };
    expect(targetGear(noReverseLever, 'R', { step: 1 })).toBeUndefined();
    expect(targetGear(noReverseLever, 'R', { step: -1 })).toBeUndefined();
  });

  it('goes straight to a gear only on a gated box (or to neutral)', () => {
    expect(targetGear(COLUMN, '1', { to: '3' })).toBe('3');
    expect(targetGear(PEDAL, '1', { to: '3' })).toBeUndefined();
    expect(targetGear(PEDAL, '2', { to: 'N' })).toBe('N');
    expect(targetGear(COLUMN, '2', { to: '2' })).toBeUndefined();
  });

  it('crunches without the clutch while the engine turns', () => {
    const spinning = { clutchDown: false, turning: true, speed: 5 };
    expect(checkShift(COLUMN, '2', spinning)).toEqual({
      ok: false,
      why: 'crunch',
    });
    expect(checkShift(COLUMN, 'N', spinning)).toEqual({ ok: true, gear: 'N' });
    expect(checkShift(COLUMN, '2', { ...spinning, clutchDown: true })).toEqual({
      ok: true,
      gear: '2',
    });
    expect(checkShift(COLUMN, '2', { ...spinning, turning: false })).toEqual({
      ok: true,
      gear: '2',
    });
  });

  it('goes into reverse only nearly stopped, and forward only not rolling back', () => {
    const down = { clutchDown: true, turning: true };
    expect(checkShift(COLUMN, 'R', { ...down, speed: 2 })).toEqual({
      ok: false,
      why: 'rolling-forward',
    });
    expect(checkShift(COLUMN, 'R', { ...down, speed: 0.2 })).toEqual({
      ok: true,
      gear: 'R',
    });
    expect(checkShift(COLUMN, '1', { ...down, speed: -2 })).toEqual({
      ok: false,
      why: 'rolling-back',
    });
  });
});
