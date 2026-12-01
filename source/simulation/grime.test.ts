import { describe, expect, it } from 'vitest';
import {
  cleanGrime,
  splashHeight,
  stepGrime,
  type Grime,
  type GrimeWorld,
} from './grime.js';
import type { TyreGround } from './tyre.js';

const drive = (
  seconds: number,
  ground: TyreGround,
  speed: number,
  wetness = 0.5,
  rain = 0,
  start: Grime = cleanGrime(),
) => {
  let grime = start;
  const world: GrimeWorld = {
    seconds: 0.1,
    ground,
    wetness,
    rain,
    speed,
  };
  for (let t = 0; t < seconds; t += 0.1) grime = stepGrime(grime, world);
  return grime;
};

describe('mud and dust on the body', () => {
  it('splashes mud higher the faster it goes, thickest on the front', () => {
    expect(splashHeight(1)).toBeLessThan(0.25);
    expect(splashHeight(5)).toBeGreaterThan(0.6);
    expect(splashHeight(20)).toBe(0.9);
    const slow = drive(20, 'mud', 1);
    const fast = drive(5, 'mud', 4);
    // The same 20 m of mud: at a crawl it hardly splashes.
    expect(fast.front.mud).toBeGreaterThan(slow.front.mud * 4);
    expect(fast.front.line).toBeGreaterThan(slow.front.line);
    expect(fast.front.mud).toBeGreaterThan(fast.sides.mud);
    expect(fast.front.wet).toBeGreaterThan(0.9);
    expect(drive(10, 'tar', 6).front.mud).toBe(0);
  });

  it('raises dust on dry laterite, settling most on the back; none off wet ground', () => {
    const dry = drive(10, 'laterite', 8, 0);
    expect(dry.rear.dust).toBeGreaterThan(0.3);
    expect(dry.rear.dust).toBeGreaterThan(dry.front.dust * 2);
    expect(dry.front.mud).toBe(0);
    expect(drive(30, 'laterite', 8, 0.9).rear.dust).toBe(0);
    expect(drive(30, 'tar', 8, 0).rear.dust).toBe(0);
  });

  it('lets the mud dry to a crust, and the rain rinses the dust fast and the mud slowly', () => {
    const muddy = drive(5, 'mud', 5);
    const dried = drive(900, 'tar', 0, 0, 0, muddy);
    expect(dried.front.wet).toBe(0);
    expect(dried.front.mud).toBeCloseTo(muddy.front.mud, 6);
    const dusty = drive(30, 'laterite', 8, 0);
    const rinsed = drive(60, 'tar', 0, 1, 1, {
      ...dusty,
      front: muddy.front,
    });
    expect(rinsed.rear.dust).toBe(0);
    expect(rinsed.front.mud).toBeGreaterThan(muddy.front.mud * 0.8);
    // Driving in the rain washes it faster than standing.
    const standing = drive(300, 'tar', 0, 1, 1, muddy);
    const driven = drive(300, 'tar', 8, 1, 1, muddy);
    expect(driven.front.mud).toBeLessThan(standing.front.mud * 0.8);
  });

  it('does nothing in no time', () => {
    const muddy = drive(5, 'mud', 5);
    expect(
      stepGrime(muddy, {
        seconds: 0,
        ground: 'mud',
        wetness: 1,
        rain: 1,
        speed: 5,
      }),
    ).toBe(muddy);
  });
});
