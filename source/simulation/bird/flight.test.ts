import { describe, expect, it } from 'vitest';
import { stepFlight } from './flight.js';
import type { Bird, BirdObject, BirdSpec } from './types.js';
import { CATTLE_EGRET_TEST_SPEC, testBird } from './test-support.js';

describe('stepFlight', () => {
  it('takes off, cruises at its height and speed, and lands on the target', () => {
    const bird: Bird = testBird({ x: 0, z: 0 });
    const target = { x: 40, y: 0, z: 0 };
    let highest = 0;
    let fastest = 0;
    let landed = false;
    for (let t = 0; t < 20 && !landed; t += 0.05) {
      landed = stepFlight(bird, CATTLE_EGRET_TEST_SPEC, target, false, 0.05);
      highest = Math.max(highest, bird.y);
      fastest = Math.max(fastest, bird.speed);
    }
    expect(landed).toBe(true);
    expect(bird.mode).toBe('ground');
    expect(Math.hypot(bird.x - 40, bird.z)).toBeLessThan(0.3);
    expect(highest).toBeGreaterThan(CATTLE_EGRET_TEST_SPEC.flight.cruiseHeight * 0.8);
    expect(fastest).toBeCloseTo(CATTLE_EGRET_TEST_SPEC.flight.cruise, 0);
  });

  it('lands perched at a perch’s height', () => {
    const bird = testBird({ x: 0, z: 0 });
    let landed = false;
    for (let t = 0; t < 20 && !landed; t += 0.05)
      landed = stepFlight(bird, CATTLE_EGRET_TEST_SPEC, { x: 10, y: 4, z: 5 }, true, 0.05);
    expect(bird.mode).toBe('perched');
    expect(bird.y).toBeCloseTo(4, 1);
  });

  it('flies over a garden wall and round a house, never inside either', () => {
    const wall: BirdObject = { id: 'wall', kind: 'wall', x: 15, z: 0, shape: { halfX: 0.2, halfZ: 10 }, bottom: 0, top: 2, opacity: 1 };
    const house: BirdObject = { id: 'house', kind: 'building', x: 30, z: 0, shape: { halfX: 3, halfZ: 3 }, bottom: 0, top: 14, opacity: 1 };
    const bird = testBird({ x: 0, z: 0 });
    let landed = false;
    for (let t = 0; t < 30 && !landed; t += 0.05) {
      landed = stepFlight(bird, CATTLE_EGRET_TEST_SPEC, { x: 45, y: 0, z: 0 }, false, 0.05, [wall, house]);
      for (const object of [wall, house]) {
        if (!('halfX' in object.shape)) continue;
        const inside =
          Math.abs(bird.x - object.x) < object.shape.halfX &&
          Math.abs(bird.z - object.z) < object.shape.halfZ &&
          bird.y < object.top;
        expect(inside).toBe(false);
      }
      expect(bird.y).toBeGreaterThanOrEqual(0);
    }
    expect(landed).toBe(true);
  });

  it('climbs over a wall a little above its cruising height instead of turning', () => {
    const tall: BirdObject = { id: 'tall', kind: 'building', x: 20, z: 0, shape: { halfX: 1, halfZ: 30 }, bottom: 0, top: 10, opacity: 1 };
    const bird = testBird({ x: 0, z: 0 });
    bird.mode = 'air';
    bird.y = 8;
    bird.speed = CATTLE_EGRET_TEST_SPEC.flight.cruise;
    let overTop = 0;
    let landed = false;
    for (let t = 0; t < 20 && !landed; t += 0.05) {
      landed = stepFlight(bird, CATTLE_EGRET_TEST_SPEC, { x: 40, y: 0, z: 0 }, false, 0.05, [tall]);
      const inside = Math.abs(bird.x - 20) < 1 && Math.abs(bird.z) < 30 && bird.y < 10;
      expect(inside).toBe(false);
      if (Math.abs(bird.x - 20) < 1) overTop = Math.max(overTop, bird.y);
    }
    expect(overTop).toBeGreaterThan(10);
    expect(landed).toBe(true);
  });

  it('never flies below the ground over a rise, and lands on it at its height', () => {
    const hill = (x: number) => Math.max(0, 3 - Math.abs(x - 15) * 0.3);
    const bird = testBird({ x: 0, z: 0 });
    let landed = false;
    for (let t = 0; t < 30 && !landed; t += 0.05) {
      landed = stepFlight(bird, CATTLE_EGRET_TEST_SPEC, { x: 15, y: hill(15), z: 0 }, false, 0.05, [], undefined, hill);
      expect(bird.y).toBeGreaterThanOrEqual(hill(bird.x) - 1e-9);
    }
    expect(landed).toBe(true);
    expect(bird.y).toBeCloseTo(3, 3);
  });

  it('a gliding species glides part of the way; one that cannot only flaps', () => {
    const poses = (spec: BirdSpec) => {
      const bird = testBird({ x: 0, z: 0 });
      const seen = new Set<string>();
      for (let t = 0; t < 6; t += 0.05) {
        stepFlight(bird, spec, { x: 200, y: 0, z: 0 }, false, 0.05);
        seen.add(bird.pose);
      }
      return seen;
    };
    expect(poses(CATTLE_EGRET_TEST_SPEC).has('glide')).toBe(true);
    const noGlide = { ...CATTLE_EGRET_TEST_SPEC, flight: { ...CATTLE_EGRET_TEST_SPEC.flight, glides: false } };
    expect(poses(noGlide).has('glide')).toBe(false);
  });
});
