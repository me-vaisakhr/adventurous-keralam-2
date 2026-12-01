import { describe, expect, it } from 'vitest';
import {
  cutFaceLimit,
  DRY_SLOPE,
  gradeOf,
  ROLLERS,
  rollingAcceleration,
  safetyFactor,
  slopeWalk,
  startsRolling,
  stepSlope,
  washRate,
  type SlopeWater,
} from './hillslope.js';
import { dailyRain, MONTH_RAIN, rainBefore, rainyDayRate } from './seasons.js';

const soak = (grade: number, rain: number, hours: number) => {
  let water: SlopeWater = DRY_SLOPE;
  for (let hour = 0; hour < hours; hour += 1)
    water = stepSlope(water, rain, grade, 1, 1).water;
  return water;
};

describe('hillslope', () => {
  it('is slower up and a little quicker down, and too steep past the walkable limit', () => {
    const walk = slopeWalk(gradeOf(25));
    expect(walk.up).toBeLessThan(1.8);
    expect(walk.down).toBeGreaterThan(1.8);
    expect(walk.tooSteep).toBe(false);
    expect(slopeWalk(gradeOf(45)).tooSteep).toBe(true);
  });
  it('lets a coconut lie on a gentle grass slope but roll down a steep one, faster on bare earth', () => {
    const coconut = ROLLERS.coconut;
    expect(startsRolling(gradeOf(8), coconut, true)).toBe(false);
    expect(startsRolling(gradeOf(25), coconut, true)).toBe(true);
    expect(rollingAcceleration(gradeOf(25), coconut, false)).toBeGreaterThan(
      rollingAcceleration(gradeOf(25), coconut, true),
    );
  });
  it('soaks rain in until full, then runs it off; washes bare soil, hardly any under grass', () => {
    const light = stepSlope(DRY_SLOPE, 5, 0.4, 1, 1);
    expect(light.runoff).toBe(0);
    const storm = stepSlope(DRY_SLOPE, 50, 0.4, 0, 1);
    expect(storm.runoff).toBeGreaterThan(30);
    expect(storm.washed).toBeGreaterThan(0.1);
    expect(washRate(30, 0.4, 1)).toBeLessThan(washRate(30, 0.4, 0) / 10);
  });
  it('holds a steep slope when dry and lets it slip after days of monsoon rain; a gentle one holds', () => {
    const steep = gradeOf(32);
    expect(safetyFactor(steep, DRY_SLOPE)).toBeGreaterThan(1.5);
    expect(safetyFactor(steep, soak(steep, 15, 72))).toBeLessThan(1);
    const gentle = gradeOf(12);
    expect(safetyFactor(gentle, soak(gentle, 15, 72))).toBeGreaterThan(1);
  });
  it('stands a dry laterite cut several metres tall, and slumps a soaked 2.5 m cut', () => {
    expect(cutFaceLimit(DRY_SLOPE)).toBeGreaterThan(5);
    expect(cutFaceLimit(soak(0.5, 15, 72))).toBeLessThan(2.5);
  });
  it('rains most in the southwest monsoon and least in the winter months', () => {
    expect(
      MONTH_RAIN.reduce((sum, month) => sum + month.mm, 0),
    ).toBeGreaterThan(2800);
    expect(dailyRain(196)).toBeGreaterThan(dailyRain(15) * 30);
    expect(rainyDayRate(196)).toBeGreaterThan(4);
    expect(rainBefore(200, 30)).toBeGreaterThan(rainBefore(60, 30) * 10);
  });
});
