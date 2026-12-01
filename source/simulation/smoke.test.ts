import { describe, expect, it } from 'vitest';
import {
  buoyancyFlux,
  finalRise,
  riseAfter,
  smokeFeel,
  smokeThickness,
  stabilityOf,
  steamSeconds,
} from './smoke.js';

const HEARTH = 20e3;

describe('smoke and steam', () => {
  it('judges the air: churning at a sunny noon, stable on a still night, neutral in wind or cloud', () => {
    expect(stabilityOf(900, 2)).toBe('unstable');
    expect(stabilityOf(0, 1)).toBe('stable');
    expect(stabilityOf(0, 8)).toBe('neutral');
    expect(stabilityOf(900, 2, 0.9)).toBe('neutral');
  });
  it('lets a hearth’s smoke rise only to about roof height on a still dawn, far higher at noon', () => {
    const dawn = finalRise(HEARTH, 0.5, 'stable');
    expect(dawn).toBeGreaterThan(3);
    expect(dawn).toBeLessThan(20);
    expect(finalRise(HEARTH, 0.5, 'unstable')).toBeGreaterThan(dawn * 2);
    // A minute on, noon smoke is far above the dawn layer.
    expect(riseAfter(HEARTH, 1, 'unstable', 60)).toBeGreaterThan(dawn * 1.5);
  });
  it('bends a plume over in the wind: lower the stronger it blows', () => {
    const breeze = riseAfter(HEARTH, 2, 'neutral', 5);
    const gale = riseAfter(HEARTH, 10, 'neutral', 5);
    expect(breeze).toBeGreaterThan(gale);
    expect(riseAfter(HEARTH, 2, 'neutral', 1)).toBeLessThan(breeze);
    expect(riseAfter(HEARTH, 2, 'neutral', 1000)).toBeCloseTo(
      finalRise(HEARTH, 2, 'neutral'),
      6,
    );
  });
  it('gives a big fire more buoyancy than a small one, and none without heat', () => {
    expect(buoyancyFlux(5e5)).toBeGreaterThan(buoyancyFlux(HEARTH) * 20);
    expect(riseAfter(0, 2, 'neutral', 5)).toBe(0);
  });
  it('thins smoke faster in churning air than in stable air', () => {
    const noon = smokeThickness(0.8, 2, 'unstable', 10);
    const dawn = smokeThickness(0.8, 2, 'stable', 10);
    expect(noon).toBeLessThan(dawn);
    expect(smokeFeel(smokeThickness(0.8, 1, 'stable', 0.5))).toBe('cough');
    expect(smokeFeel(0)).toBe('none');
  });
  it('shows a kettle’s steam long on a cool damp morning and briefly on a hot dry afternoon', () => {
    const morning = steamSeconds(100, 23, 0.95, 0.5);
    const afternoon = steamSeconds(100, 34, 0.55, 3);
    expect(morning).toBeGreaterThan(afternoon * 2);
    expect(afternoon).toBeGreaterThan(0);
  });
  it('steams off a sun-hot wet road only into humid air', () => {
    const humid = steamSeconds(50, 27, 0.95, 1);
    const dry = steamSeconds(50, 32, 0.5, 1);
    expect(humid).toBeGreaterThan(0.5);
    // In dry air it is gone in a blink.
    expect(dry).toBeLessThan(0.2);
  });
});
