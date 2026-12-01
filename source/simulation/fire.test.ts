import { describe, expect, it } from 'vitest';
import {
  canLight,
  douse,
  emberReach,
  flameHeight,
  flamesReach,
  flameTilt,
  FUELS,
  heatRelease,
  light,
  matchSurvives,
  radiantFlux,
  stepFire,
  unlit,
  type FireAir,
  type FireState,
  type Fuel,
} from './fire.js';

const CALM: FireAir = { wind: 0, rain: 0 };
function burn(state: FireState, fuel: Fuel, seconds: number, air = CALM) {
  let now = state;
  let peak = 0;
  let tallest = 0;
  for (let t = 0; t < seconds; t += 0.5) {
    now = stepFire(now, fuel, air, 0.5);
    const heat = heatRelease(now, fuel, air);
    peak = Math.max(peak, heat);
    tallest = Math.max(tallest, flameHeight(heat, fuel.width));
  }
  return { state: now, peak, tallest };
}

describe('fire', () => {
  it('flares a dry leaf heap to tall flames, then embers, then ash', () => {
    const heap = light(unlit(2), FUELS.leaves);
    expect(heap.phase).toBe('growing');
    const minute = burn(heap, FUELS.leaves, 60);
    expect(minute.tallest).toBeGreaterThan(1);
    expect(minute.tallest).toBeLessThan(4);
    const later = burn(minute.state, FUELS.leaves, 600);
    expect(later.state.phase).toBe('out');
    expect(later.state.mass).toBeCloseTo(2 * FUELS.leaves.ash, 2);
  });
  it('keeps a hearth of firewood at a cooking flame for half an hour and more', () => {
    const hearth = light(unlit(2), FUELS.firewood);
    const lit = burn(hearth, FUELS.firewood, 300);
    expect(lit.state.phase).toBe('flaming');
    const height = flameHeight(
      heatRelease(lit.state, FUELS.firewood, CALM),
      FUELS.firewood.width,
    );
    expect(height).toBeGreaterThan(0.2);
    expect(height).toBeLessThan(1);
    expect(burn(lit.state, FUELS.firewood, 1500).state.phase).not.toBe('out');
  });
  it('will not light damp fuel', () => {
    const wet = unlit(2, 0.5);
    expect(canLight(wet, FUELS.leaves)).toBe(false);
    expect(light(wet, FUELS.leaves).phase).toBe('unlit');
  });
  it('burns harder and leans further in the wind', () => {
    const fire = burn(light(unlit(2), FUELS.leaves), FUELS.leaves, 20).state;
    const still = heatRelease(fire, FUELS.leaves, CALM);
    const windy = heatRelease(fire, FUELS.leaves, { wind: 6, rain: 0 });
    expect(windy).toBeGreaterThan(still * 1.5);
    expect(flameTilt(still, 0)).toBe(0);
    expect(flameTilt(still, 6)).toBeGreaterThan(flameTilt(still, 2));
  });
  it('lights nearby leaves by its radiant heat, but not far ones', () => {
    const fire = burn(light(unlit(2), FUELS.leaves), FUELS.leaves, 30).state;
    const heat = heatRelease(fire, FUELS.leaves, CALM);
    expect(radiantFlux(heat, 0.8)).toBeGreaterThan(FUELS.leaves.catchesAt);
    expect(radiantFlux(heat, 6)).toBeLessThan(FUELS.leaves.catchesAt);
    expect(flamesReach(heat, 1, 8, 1.4, 1)).toBe(true);
    expect(flamesReach(heat, 1, 8, 1.4, -1)).toBe(false);
  });
  it('throws embers downwind only in a strong wind', () => {
    expect(emberReach(5e5, 2)).toBe(0);
    expect(emberReach(5e5, 10)).toBeGreaterThan(3);
  });
  it('is put out by a bucket of water and left too wet to relight', () => {
    const fire = burn(light(unlit(2), FUELS.leaves), FUELS.leaves, 20).state;
    const doused = douse(fire, FUELS.leaves, 10, CALM);
    expect(doused.phase).toBe('unlit');
    expect(canLight(doused, FUELS.leaves)).toBe(false);
    // A cup does little to a big fire.
    expect(douse(fire, FUELS.leaves, 0.2, CALM).phase).not.toBe('unlit');
  });
  it('dies in a downpour, and wet fuel must dry before it will light', () => {
    const hearth = burn(
      light(unlit(2), FUELS.firewood),
      FUELS.firewood,
      300,
    ).state;
    const soaked = burn(hearth, FUELS.firewood, 900, { wind: 0, rain: 60 });
    expect(soaked.state.phase).toBe('unlit');
    expect(canLight(soaked.state, FUELS.firewood)).toBe(false);
  });
  it('lights with a shielded match in a breeze, not in a strong gust', () => {
    expect(matchSurvives(3)).toBe(true);
    expect(matchSurvives(8)).toBe(false);
  });
});
