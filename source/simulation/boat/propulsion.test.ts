import { describe, expect, it } from 'vitest';
import { HULLS } from './hull.js';
import { driveForce, newDrive } from './propulsion.js';
import { riverWater, type Water } from './water.js';

const out = { x: 0, z: 0, moment: 0 };
const shallow = riverWater({
  width: 40,
  depth: 2,
  speed: 0,
  bank: 0.3,
  bankTop: 2,
});
const deep = riverWater({
  width: 40,
  depth: 6,
  speed: 0,
  bank: 0.3,
  bankTop: 2,
});
const at = { x: 0, z: 0, yaw: 0, lever: 4 };
const STEP = 1 / 240;

function pole(water: Water, seconds: number, push = 1) {
  const d = newDrive('pole');
  let impulse = 0;
  for (let t = 0; t < seconds; t += STEP) {
    driveForce(d, HULLS.ferry, { push, side: 0 }, at, water, STEP, out);
    impulse += out.x * STEP;
  }
  return { d, impulse };
}

describe('drive', () => {
  it('poles forward where the pole reaches the bed', () => {
    const { d, impulse } = pole(shallow, 2);
    expect(impulse).toBeGreaterThan(200);
    expect(d.noBottom).toBe(false);
  });

  it('back-poles to slow or reverse', () => {
    expect(pole(shallow, 2, -1).impulse).toBeLessThan(-200);
  });

  it('finds no bottom in deep water and pushes nothing', () => {
    const { d, impulse } = pole(deep, 2);
    expect(impulse).toBe(0);
    expect(d.noBottom).toBe(true);
  });

  it('lets go after a stroke and recovers before planting again', () => {
    const d = newDrive('pole');
    const moving = { ...at };
    let plants = 0;
    let last = d.phase;
    for (let t = 0; t < 8; t += STEP) {
      moving.x += 1 * STEP; // the boat going ahead at 1 m/s
      driveForce(
        d,
        HULLS.ferry,
        { push: 1, side: 0 },
        moving,
        shallow,
        STEP,
        out,
      );
      if (d.phase === 'recover') expect(out.x).toBe(0);
      if (d.phase === 'planted' && last !== 'planted') plants += 1;
      last = d.phase;
    }
    expect(plants).toBeGreaterThanOrEqual(2);
  });

  it('paddles in deep water, in strokes', () => {
    const d = newDrive('paddle');
    const seen = new Set<number>();
    let impulse = 0;
    for (let t = 0; t < 2.8; t += STEP) {
      driveForce(d, HULLS.vallam, { push: 1, side: 0 }, at, deep, STEP, out);
      seen.add(Math.sign(out.x));
      impulse += out.x * STEP;
    }
    expect(seen.has(0) && seen.has(1)).toBe(true);
    expect(impulse).toBeCloseTo(110 * 2 * 1.4 * 0.55, -1);
  });

  it('turns the bow away from the side worked', () => {
    const d = newDrive('paddle');
    driveForce(d, HULLS.vallam, { push: 1, side: 1 }, at, deep, STEP, out);
    expect(out.moment).toBeLessThan(0);
    const p = newDrive('pole');
    driveForce(p, HULLS.ferry, { push: 1, side: 1 }, at, shallow, STEP, out);
    expect(out.moment).toBeLessThan(0);
  });
});
