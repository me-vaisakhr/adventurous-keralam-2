import { describe, expect, it } from 'vitest';
import { catLook, newCat, stepCat, type CatWorld } from './cat.js';
import {
  INSECT,
  newInsect,
  stepInsect,
  type Insect,
  type InsectWorld,
} from './insect.js';

function garden(over: Partial<InsectWorld> = {}): InsectWorld {
  return {
    clock: 0,
    hour: 10,
    rain: 0,
    flowers: [{ x: 2, z: 1, y: 0.45 }],
    perches: [{ x: -3, z: 2, y: 0.7 }],
    threats: [],
    open: (x, z) => Math.abs(x) < 11 && Math.abs(z) < 11,
    ...over,
  };
}

function fly(
  bug: Insect,
  world: InsectWorld,
  seconds: number,
  each?: () => void,
) {
  const dt = 1 / 30;
  const end = world.clock + seconds;
  while (world.clock < end) {
    world.clock += dt;
    stepInsect(bug, world, dt);
    each?.();
  }
}

describe('a butterfly', () => {
  it('flutters low on a bobbing, wandering line at about a metre a second, and settles on a flower', () => {
    const bug = newInsect('b', 3, 'plain-tiger', { x: 0, z: 0 });
    const world = garden();
    let top = 0;
    let bottom = Infinity;
    let fastest = 0;
    let settled = false;
    fly(bug, world, 60, () => {
      if (bug.state === 'fly') {
        top = Math.max(top, bug.y);
        bottom = Math.min(bottom, bug.y);
        fastest = Math.max(fastest, Math.hypot(bug.vx, bug.vz));
      }
      if (bug.state === 'settled') settled = true;
    });
    expect(top).toBeLessThan(2.6);
    expect(top - bottom).toBeGreaterThan(0.3);
    expect(fastest).toBeLessThan(INSECT.butterfly.speed * 2.5);
    expect(settled).toBe(true);
  });

  it('is gone at night and in heavy rain', () => {
    const bug = newInsect('b', 4, 'grass-yellow', { x: 0, z: 0 });
    fly(bug, garden({ hour: 21 }), 1);
    expect(bug.state).toBe('away');
    const wet = newInsect('w', 5, 'grass-yellow', { x: 0, z: 0 });
    fly(wet, garden({ rain: 0.8 }), 1);
    expect(wet.state).toBe('away');
  });

  it('something leaping at it sends it up and away', () => {
    const bug = newInsect('b', 6, 'common-crow', { x: 0, z: 0 });
    const world = garden({
      threats: [{ id: 'cat', x: 0.2, y: 0.5, z: 0, striking: true }],
    });
    const before = bug.y;
    fly(bug, world, 1.2);
    expect(bug.y).toBeGreaterThan(before);
    expect(Math.hypot(bug.x, bug.z)).toBeGreaterThan(0.5);
  });
});

describe('a dragonfly', () => {
  it('darts fast in straight dashes, hovers between, and settles on its perch', () => {
    const bug = newInsect('d', 7, 'crimson-glider', { x: 0, z: 0 });
    const world = garden();
    let fastest = 0;
    let hovered = false;
    let settled = false;
    fly(bug, world, 40, () => {
      const v = Math.hypot(bug.vx, bug.vz);
      fastest = Math.max(fastest, v);
      if (bug.state === 'fly' && v === 0) hovered = true;
      if (bug.state === 'settled') settled = true;
    });
    expect(fastest).toBeGreaterThan(3);
    expect(hovered).toBe(true);
    expect(settled).toBe(true);
  });
});

describe('a cat and a butterfly', () => {
  it('a kitten goes after one fluttering low: follows it, head up, and leaps at it', () => {
    const cat = newCat('cat', 9, catLook(9), { x: 0, z: 0 });
    cat.age = 0.06;
    cat.tired = 0;
    const bug = newInsect('b', 9, 'plain-tiger', { x: 1, z: 0 });
    // A flower beside her it keeps coming back to.
    const iw = garden({ flowers: [{ x: 1.2, z: 0.4, y: 0.4 }] });
    const cw: CatWorld = {
      clock: 0,
      hour: 10,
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
      open: iw.open,
    };
    let chased = false;
    let leapt = false;
    let lookedUp = false;
    let startled = false;
    for (let i = 0; i < 30 * 60; i++) {
      iw.clock += 1 / 30;
      cw.clock = iw.clock;
      // Kept low, as a butterfly over the grass.
      bug.y = Math.min(bug.y, 0.7);
      cw.insects = bug.caught
        ? []
        : [
            {
              id: bug.id,
              x: bug.x,
              y: bug.y,
              z: bug.z,
              settled: bug.state === 'settled',
              quick: false,
            },
          ];
      iw.threats = [
        {
          id: 'cat',
          x: cat.x,
          y: cat.y + 0.3,
          z: cat.z,
          striking: cat.pose === 'leap' || cat.pose === 'pounce',
        },
      ];
      stepInsect(bug, iw, 1 / 30);
      stepCat(cat, cw, 1 / 30);
      if (cat.activity === 'insect') chased = true;
      if (cat.pose === 'leap' && cat.y > 0.15) leapt = true;
      if (cat.lookY !== undefined && cat.lookY > 0.2) lookedUp = true;
      if (iw.clock < bug.startled) startled = true;
      if (cat.caught.includes(bug.id)) bug.caught = true;
    }
    expect(chased).toBe(true);
    expect(lookedUp).toBe(true);
    expect(leapt).toBe(true);
    expect(startled).toBe(true);
  });
});
