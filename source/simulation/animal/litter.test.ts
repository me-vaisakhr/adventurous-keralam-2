import { dogLook, dogVelocity, newDog, stepDog, type DogWorld } from './dog.js';
import { describe, expect, it } from 'vitest';
import {
  catAsOther,
  catLook,
  newCat,
  stepCat,
  type Cat,
  type CatWorld,
} from './cat.js';

function family(seed: number) {
  const mother = newCat('mother', seed, catLook(seed), { x: 0, z: 0 });
  mother.tired = 0;
  const kittens = [0, 1, 2].map((i) => {
    const k = newCat(`kitten-${i}`, seed + 10 + i, catLook(seed + 10 + i), {
      x: 0.5 + i * 0.3,
      z: 0.4,
    });
    k.age = 0.015;
    k.tired = 0;
    k.thirst = 0.2;
    return k;
  });
  const world: CatWorld = {
    clock: 0,
    hour: 10,
    rain: 0,
    people: [],
    dogs: [],
    prey: [],
    home: { x: 0, z: 0 },
    range: 8,
    bed: { x: 0, z: 0 },
    high: [],
    shade: [],
    cover: [],
    food: [],
    open: (x, z) => Math.abs(x) < 11 && Math.abs(z) < 11,
  };
  const all = [mother, ...kittens];
  const step = (dt: number) => {
    world.clock += dt;
    for (const c of all) {
      world.cats = all
        .filter((o) => o !== c)
        .map((o) => catAsOther(o, o === mother ? 'mother' : 'kitten'));
      stepCat(c, world, dt);
    }
  };
  return { mother, kittens, world, step };
}

function run(step: (dt: number) => void, seconds: number, each: () => void) {
  for (let i = 0; i < seconds * 30; i++) {
    step(1 / 30);
    each();
  }
}

describe('a mother cat and her kittens', () => {
  it('hungry kittens come to her; she lies on her side and they knead at her belly as they suckle', () => {
    const { mother, kittens, step } = family(3);
    for (const k of kittens) k.thirst = 0.9;
    let nursing = false;
    let kneading = 0;
    run(step, 60, () => {
      if (mother.activity === 'nurse' && mother.pose === 'sprawl')
        nursing = true;
      kneading = Math.max(
        kneading,
        kittens.filter((k) => k.pose === 'knead').length,
      );
    });
    expect(nursing).toBe(true);
    expect(kneading).toBeGreaterThanOrEqual(2);
    expect(Math.max(...kittens.map((k) => k.thirst))).toBeLessThan(0.6);
  });

  it('a kitten strayed too far: she fetches it back by the scruff, and it hangs limp', () => {
    const { mother, kittens, step } = family(4);
    const lost = kittens[0] as Cat;
    lost.x = 6;
    lost.z = 3;
    lost.thirst = 0;
    let carried = false;
    let setDown: { x: number; z: number } | undefined;
    run(step, 40, () => {
      if (lost.activity === 'carried' && lost.pose === 'limp') carried = true;
      else if (carried && !setDown) setDown = { x: lost.x, z: lost.z };
    });
    expect(carried).toBe(true);
    // Put down back at the nest, by her.
    expect(setDown && Math.hypot(setDown.x, setDown.z)).toBeLessThan(1);
    void mother;
  });

  it('littermates play together: wrestling, chasing, the sideways arched hop, pouncing at mum’s tail', () => {
    const { kittens, step } = family(5);
    for (const k of kittens) k.thirst = 0;
    const poses = new Set<string>();
    run(step, 120, () => {
      for (const k of kittens) {
        if (k.activity === 'play') poses.add(k.pose);
        k.thirst = Math.min(k.thirst, 0.3);
      }
    });
    expect(poses.has('sprawl') || poses.has('pounce')).toBe(true);
    expect(poses.has('arch')).toBe(true);
  });
});

describe('a mother dog and her pups', () => {
  function pack(seed: number) {
    const mother = newDog('mother', seed, dogLook(seed), { x: 0, z: 0 });
    mother.tired = 0;
    const pups = [0, 1, 2].map((i) => {
      const p = newDog(`pup-${i}`, seed + 10 + i, dogLook(seed + 10 + i), {
        x: 0.6 + i * 0.4,
        z: 0.5,
      });
      p.age = 0.05;
      p.tired = 0;
      return p;
    });
    const world: DogWorld = {
      clock: 0,
      hour: 10,
      rain: 0,
      people: [],
      prey: [],
      home: { x: 0, z: 0 },
      range: 8,
      bed: { x: 0, z: 0 },
      shade: [],
      cover: [],
      food: [],
      open: (x, z) => Math.abs(x) < 11 && Math.abs(z) < 11,
    };
    const all = [mother, ...pups];
    const step = (dt: number) => {
      world.clock += dt;
      for (const d of all) {
        world.dogs = all
          .filter((o) => o !== d)
          .map((o) => ({
            id: o.id,
            x: o.x,
            z: o.z,
            heading: o.heading,
            ...dogVelocity(o),
            housemate: true,
            temper: o.temper,
            activity: o.activity,
            with: o.with,
            kin: o === mother ? ('mother' as const) : ('pup' as const),
          }));
        stepDog(d, world, dt);
      }
    };
    return { mother, pups, step };
  }

  it('hungry pups come to her; she lies flat on her side and they suckle, pushing at her', () => {
    const { mother, pups, step } = pack(6);
    for (const p of pups) p.thirst = 0.9;
    let side = false;
    let suckling = 0;
    run(step, 60, () => {
      if (mother.activity === 'nurse' && mother.pose === 'side') side = true;
      suckling = Math.max(
        suckling,
        pups.filter((p) => p.pose === 'suckle').length,
      );
    });
    expect(side).toBe(true);
    expect(suckling).toBeGreaterThanOrEqual(2);
  });

  it('littermates romp and wrestle: one on his back, the other pouncing', () => {
    const { pups, step } = pack(7);
    const poses = new Set<string>();
    run(step, 180, () => {
      for (const p of pups) {
        p.thirst = 0;
        if (p.activity === 'romp') poses.add(p.pose);
      }
    });
    expect(poses.has('belly') || poses.has('lunge')).toBe(true);
  });
});
