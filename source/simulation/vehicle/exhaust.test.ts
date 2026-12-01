import { describe, expect, it } from 'vitest';
import { exhaustOf, type ExhaustInput } from './exhaust.js';

const warmIdle: ExhaustInput = {
  phase: 'running',
  rpm: 750,
  opening: 0.06,
  choke: false,
  coolant: 85,
  coldBelow: 45,
  air: 28,
  humidity: 0.7,
  wear: 0,
  misfire: 0,
  runningFor: 20,
  boiling: false,
};

describe('exhaust', () => {
  it('is clear from a warm, sound engine', () => {
    const out = exhaustOf(warmIdle);
    expect(out.colour).toBe('none');
    expect(out.flow).toBeGreaterThan(0);
  });

  it('breathes white vapour cold, more on a damp cool morning', () => {
    const cold = exhaustOf({ ...warmIdle, coolant: 25 });
    expect(cold.colour).toBe('white');
    const dawn = exhaustOf({
      ...warmIdle,
      coolant: 25,
      air: 20,
      humidity: 0.95,
    });
    const noon = exhaustOf({
      ...warmIdle,
      coolant: 25,
      air: 34,
      humidity: 0.4,
    });
    expect(dawn.white).toBeGreaterThan(noon.white);
  });

  it('breathes almost no vapour cold in hot, dry air', () => {
    expect(
      exhaustOf({ ...warmIdle, coolant: 25, air: 40, humidity: 0 }).white,
    ).toBeLessThan(0.05);
  });

  it('shows white starting cold on the choke, not black', () => {
    const out = exhaustOf({ ...warmIdle, coolant: 25, choke: true });
    expect(out.colour).toBe('white');
  });

  it('gives no vapour only cranking, at most a faint puff', () => {
    const cranking = exhaustOf({
      ...warmIdle,
      phase: 'cranking',
      rpm: 240,
      coolant: 25,
      choke: true,
      runningFor: 0,
    });
    expect(cranking.white).toBe(0);
    expect(cranking.black).toBeLessThanOrEqual(0.1);
    expect(cranking.blue).toBe(0);
  });

  it('shows grey when vapour and black smoke mix', () => {
    expect(exhaustOf({ ...warmIdle, coolant: 25, misfire: 0.6 }).colour).toBe(
      'grey',
    );
  });

  it('smokes black when rich: the choke left out warm, or misfiring', () => {
    expect(exhaustOf({ ...warmIdle, choke: true }).colour).toBe('black');
    expect(exhaustOf({ ...warmIdle, misfire: 0.6 }).black).toBeGreaterThan(0.3);
  });

  it('smokes blue burning oil when worn', () => {
    expect(exhaustOf({ ...warmIdle, wear: 0.9 }).colour).toBe('blue');
  });

  it('smokes black over its blue haze worn and flat out', () => {
    expect(
      exhaustOf({ ...warmIdle, wear: 0.9, opening: 1, rpm: 4000 }).colour,
    ).toBe('black');
  });

  it('grows its flat-out black smoke smoothly with the throttle and the wear', () => {
    const black = (opening: number, wear: number) =>
      exhaustOf({ ...warmIdle, opening, wear, rpm: 4000 }).black;
    expect(black(0.85, 0.9)).toBeGreaterThan(0.05);
    expect(black(0.85, 0.9)).toBeLessThan(black(1, 0.9));
    expect(black(1, 0.5)).toBeGreaterThan(0.05);
    expect(black(1, 0.5)).toBeLessThan(black(1, 0.9));
    expect(black(0.8, 0.9)).toBe(0);
    expect(black(1, 0.4)).toBe(0);
  });

  it('puffs as it catches', () => {
    expect(exhaustOf({ ...warmIdle, runningFor: 0.05 }).black).toBeGreaterThan(
      0.3,
    );
  });

  it('gives nothing stopped, and steam when boiling', () => {
    const off = exhaustOf({ ...warmIdle, phase: 'stopped', rpm: 0 });
    expect(off.flow).toBe(0);
    expect(off.colour).toBe('none');
    expect(exhaustOf({ ...warmIdle, boiling: true }).steam).toBe(1);
  });
});
