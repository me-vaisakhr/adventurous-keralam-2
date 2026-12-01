import { describe, expect, it } from 'vitest';
import { dogLook, dogVelocity, newDog, stepDog, type Dog } from './dog.js';
import { henLook, henStruck, newHen, stepFlock, type Hen } from './hen.js';

/** A dog after a flock of three hens on open ground, both stepped together as the stage does. */
function chase(
  seed: number,
  seconds: number,
  each?: (dog: Dog, hens: Hen[], clock: number) => void,
) {
  const hens = [0, 1, 2].map((i) =>
    newHen(
      `hen-${i}`,
      seed + i,
      henLook(seed + i),
      { x: 3 + i * 0.6, z: 0 },
      i,
    ),
  );
  const dog = newDog('dog', seed, dogLook(seed), { x: -4, z: 0 });
  dog.prey = 1;
  dog.tired = 0;
  const open = () => true;
  const hw = {
    clock: 0,
    hour: 9,
    rain: 0,
    threats: [] as never[],
    grain: [],
    coop: { door: { x: 9, z: 0 }, perches: [{ x: 10, z: 0, y: 0.6 }] },
    shade: [],
    cover: [],
    dust: [],
    open,
  };
  const dw = {
    clock: 0,
    hour: 9,
    rain: 0,
    people: [],
    prey: [] as never[],
    home: { x: 0, z: 0 },
    range: 9,
    bed: { x: 0, z: 2 },
    shade: [],
    cover: [],
    food: [],
    open,
  };
  for (let i = 0; i < seconds * 30; i++) {
    hw.clock = dw.clock = i / 30;
    dw.prey = hens.map((h) => ({
      id: h.id,
      x: h.x,
      z: h.z,
      safe: h.activity === 'dead',
      running: h.activity === 'flee',
      y: h.y,
    })) as never[];
    stepDog(dog, dw as never, 1 / 30);
    for (const id of dog.caught) {
      const h = hens.find((x) => x.id === id);
      if (h) henStruck(h, false, i / 30);
    }
    hw.threats = [
      { id: 'dog', kind: 'dog', x: dog.x, z: dog.z, ...dogVelocity(dog) },
    ] as never[];
    stepFlock(hens, hw as never, 1 / 30);
    each?.(dog, hens, i / 30);
  }
  return { dog, hens };
}

describe('a dog after hens', () => {
  it('the hen runs, cuts aside and flap-jumps away as he comes on her, and he never runs through her', () => {
    let flapped = 0;
    let longestOnTop = 0;
    for (const seed of [3, 4, 5, 6]) {
      let onTop = 0;
      chase(seed, 20, (dog, hens) => {
        for (const h of hens) {
          if (h.pose === 'hop' && h.activity === 'flee') flapped++;
          const d = Math.hypot(h.x - dog.x, h.z - dog.z);
          if (d < 0.25 && h.y < 0.05 && h.activity !== 'dead') onTop++;
          else onTop = 0;
          longestOnTop = Math.max(longestOnTop, onTop);
        }
      });
    }
    expect(flapped).toBeGreaterThan(0);
    // Never on top of her for more than a few frames (a grab's moment).
    expect(longestOnTop).toBeLessThan(20);
  });

  it('now and then he catches one: she struggles free hurt, missing feathers', () => {
    let caught = 0;
    let hurt = 0;
    for (const seed of [11, 12, 13, 14, 15, 16]) {
      const { hens } = chase(seed, 25, (dog) => {
        caught += dog.caught.length;
      });
      hurt += hens.filter((h) => h.hurt).length;
    }
    expect(caught).toBeGreaterThan(0);
    expect(hurt).toBeGreaterThan(0);
  });

  it('a killed hen lies still', () => {
    const hen = newHen('h', 1, henLook(1), { x: 0, z: 0 }, 0);
    henStruck(hen, true, 0);
    const world = {
      clock: 0,
      hour: 9,
      rain: 0,
      threats: [],
      grain: [],
      coop: { door: { x: 9, z: 0 }, perches: [] },
      shade: [],
      cover: [],
      dust: [],
      open: () => true,
    };
    for (let i = 0; i < 60; i++) {
      world.clock += 1 / 30;
      stepFlock([hen], world as never, 1 / 30);
    }
    expect(hen.activity).toBe('dead');
    expect(Math.hypot(hen.x, hen.z)).toBe(0);
  });
});
