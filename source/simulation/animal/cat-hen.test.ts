import { describe, expect, it } from 'vitest';
import { catLook, catVelocity, newCat, stepCat, type CatWorld } from './cat.js';
import { henLook, newHen, stepFlock, type HenWorld } from './hen.js';

/** A cat after a mother hen's chicks on open ground, all stepped together as the stage does. */
function scene(seed: number) {
  const mother = newHen('mother', seed, henLook(seed), { x: 0, z: 0 }, 0);
  mother.age = 0.6;
  const chicks = Array.from({ length: 4 }, (_, i) => {
    const chick = newHen(
      `chick-${i}`,
      seed + 10 + i,
      henLook(seed + 10 + i),
      { x: 0.4 * Math.cos(i * 1.6), z: 0.4 * Math.sin(i * 1.6) },
      i + 1,
    );
    chick.age = 0.05;
    chick.mother = 'mother';
    return chick;
  });
  const hens = [mother, ...chicks];
  const cat = newCat('cat', seed, catLook(seed), { x: 6, z: 0 });
  cat.tired = 0;
  cat.keenness = 1;
  const open = () => true;
  const hw: HenWorld = {
    clock: 0,
    hour: 9,
    rain: 0,
    threats: [],
    grain: [],
    coop: {
      door: { x: 9, z: 9 },
      perches: [{ x: 10, z: 9, y: 0.6, heading: 0 }],
    },
    shade: [],
    cover: [],
    dust: [],
    open,
  };
  const cw: CatWorld = {
    clock: 0,
    hour: 9,
    rain: 0,
    people: [],
    dogs: [],
    prey: [],
    home: { x: 0, z: 0 },
    range: 10,
    bed: { x: 8, z: 8 },
    high: [],
    shade: [],
    cover: [],
    food: [],
    open,
  };
  const step = (dt: number) => {
    hw.clock += dt;
    cw.clock = hw.clock;
    hw.threats = [
      { id: 'cat', kind: 'cat', x: cat.x, z: cat.z, ...catVelocity(cat) },
    ];
    cw.prey = hens.map((h) => ({
      id: h.id,
      x: h.x,
      z: h.z,
      small: h.mother !== undefined,
      guard: h.broody,
      charging: h.activity === 'defend',
      safe: h.activity === 'dead',
    }));
    stepFlock(hens, hw, dt);
    stepCat(cat, cw, dt);
  };
  return { mother, chicks, cat, step };
}

describe('a mother hen and a cat', () => {
  it('a cat coming near her chicks: she goes for it, feathers up; the chicks freeze; the cat runs off', () => {
    const { mother, chicks, cat, step } = scene(3);
    // The cat walks straight at the brood.
    cat.activity = 'hunt' as typeof cat.activity;
    cat.with = 'chick-0';
    cat.until = 60;
    let defended = false;
    let froze = false;
    let ran = false;
    let caught = 0;
    for (let i = 0; i < 30 * 15; i++) {
      step(1 / 30);
      if (mother.activity === 'defend') {
        defended = true;
        expect(mother.pose).toBe('defend');
        if (chicks.every((c) => c.speed === 0)) froze = true;
      }
      if (cat.activity === 'flee' && cat.with === 'mother') ran = true;
      caught += cat.caught.length;
    }
    expect(defended).toBe(true);
    expect(froze).toBe(true);
    expect(ran).toBe(true);
    expect(caught).toBe(0);
    // Seen off: she goes back to her chicks.
    expect(mother.activity).not.toBe('defend');
    expect(Math.hypot(cat.x - mother.x, cat.z - mother.z)).toBeGreaterThan(3);
  });
});
