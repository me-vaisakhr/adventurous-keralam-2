import { describe, expect, it } from 'vitest';
import { eyeOf, inView, visibility } from './sight.js';
import { CATTLE_EGRET_TEST_SPEC, testBird } from './test-support.js';
import type { BirdObject } from './types.js';

const wall: BirdObject = { id: 'wall', kind: 'wall', x: 5, z: 0, shape: { halfX: 0.15, halfZ: 4 }, bottom: 0, top: 1.8, opacity: 1 };
const hedge: BirdObject = { id: 'hedge', kind: 'foliage', x: 5, z: 0, shape: { halfX: 0.5, halfZ: 4 }, bottom: 0, top: 1.4, opacity: 0.5 };
const trunk: BirdObject = { id: 'trunk', kind: 'trunk', x: 5, z: 0, shape: { radius: 0.3 }, bottom: 0, top: 6, opacity: 1 };

describe('sight', () => {
  it('has its eyes at its head, standing and flying', () => {
    const bird = testBird({ x: 0, z: 0 });
    expect(eyeOf(bird, CATTLE_EGRET_TEST_SPEC).y).toBeCloseTo(0.16 + 0.35 * 0.5, 5);
    bird.mode = 'air';
    bird.y = 7;
    expect(eyeOf(bird, CATTLE_EGRET_TEST_SPEC).y).toBe(7);
  });

  it('does not see behind it, in its blind spot', () => {
    const eye = { x: 0, y: 0.3, z: 0, heading: 0 };
    expect(inView(eye, 5.2, 10, 0)).toBe(true);
    expect(inView(eye, 5.2, 0, 10)).toBe(true);
    expect(inView(eye, 5.2, -10, 0)).toBe(false);
    expect(inView(eye, 5.2, -0.3, 0)).toBe(true);
  });

  it('a wall hides what is behind it, below its top; a bird above it sees over', () => {
    expect(visibility({ x: 0, y: 0.3, z: 0 }, { x: 10, y: 1.6, z: 0 }, [wall])).toBe(0);
    expect(visibility({ x: 0, y: 5, z: 0 }, { x: 10, y: 1.6, z: 0 }, [wall])).toBe(1);
  });

  it('a hedge lets half through, two layers a quarter; a trunk only blocks its own line', () => {
    expect(visibility({ x: 0, y: 0.3, z: 0 }, { x: 10, y: 1, z: 0 }, [hedge])).toBeCloseTo(0.5, 5);
    const second = { ...hedge, id: 'hedge-2', x: 7 };
    expect(visibility({ x: 0, y: 0.3, z: 0 }, { x: 10, y: 1, z: 0 }, [hedge, second])).toBeCloseTo(0.25, 5);
    expect(visibility({ x: 0, y: 0.3, z: 0 }, { x: 10, y: 1, z: 0 }, [trunk])).toBe(0);
    expect(visibility({ x: 0, y: 0.3, z: 0 }, { x: 10, y: 1, z: 3 }, [trunk])).toBe(1);
  });

  it('skips the object it is asked to ignore (the tree a perch is in)', () => {
    expect(visibility({ x: 0, y: 0.3, z: 0 }, { x: 10, y: 1, z: 0 }, [trunk], 'trunk')).toBe(1);
  });
});
