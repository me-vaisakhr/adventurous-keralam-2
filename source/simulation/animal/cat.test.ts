import { describe, expect, it } from 'vitest';
import {
  CAT,
  catLook,
  catStage,
  catStruck,
  newCat,
  stepCat,
  type Cat,
  type CatDog,
  type CatPerson,
  type CatWorld,
} from './cat.js';

/** Her ground: a 24 m yard, her bed by the house, a wall top 1.2 m up and a branch 1.8 m up to jump onto. */
function yard(over: Partial<CatWorld> = {}): CatWorld {
  return {
    clock: 0,
    hour: 9,
    rain: 0,
    people: [],
    dogs: [],
    prey: [],
    home: { x: 0, z: 0 },
    range: 8,
    bed: { x: 2, z: 2 },
    high: [
      { id: 'wall', x: -6, z: 0, y: 1.2, foot: { x: -5.5, z: 0 } },
      { id: 'branch', x: 6, z: -6, y: 1.8, foot: { x: 5.6, z: -5.6 } },
    ],
    shade: [{ x: -3, z: 3 }],
    cover: [{ x: 5, z: 5 }],
    food: [],
    open: (x, z) => Math.abs(x) < 11.5 && Math.abs(z) < 11.5,
    ...over,
  };
}

const cat = (seed = 1) => {
  const c = newCat('cat', seed, catLook(seed), { x: 0, z: 0 });
  c.tired = 0;
  return c;
};

function run(
  c: Cat,
  world: CatWorld,
  seconds: number,
  each?: (w: CatWorld) => void,
) {
  const dt = 1 / 30;
  const end = world.clock + seconds;
  while (world.clock < end) {
    world.clock += dt;
    stepCat(c, world, dt);
    each?.(world);
  }
}

/** A dog running at (vx, vz) from (x, z), stepped along each frame. */
function dogAt(x: number, z: number, vx: number, vz: number, after = true) {
  const d: CatDog = { id: 'dog', x, z, vx, vz, after };
  return {
    d,
    step(world: CatWorld) {
      d.x += vx / 30;
      d.z += vz / 30;
      world.dogs = [d];
    },
  };
}

describe('a village cat’s look', () => {
  it('varies her size, coat and every colour from a seed, and keeps a coat asked for', () => {
    const a = catLook(1, 'brown-tabby');
    const b = catLook(2, 'brown-tabby');
    expect(a.pattern).toBe('tabby');
    expect(a.base).not.toBe(b.base);
    expect(a.size).not.toBe(b.size);
    expect(catLook(3, 'calico').pattern).toBe('calico');
    expect(catLook(4, 'black', 1.1).size).toBe(1.1);
    expect(catLook(5)).toEqual(catLook(5));
  });
});

describe('a village cat through the day', () => {
  it('spends most of the day resting or asleep, and is up and about (hunting) at dusk', () => {
    const c = cat(3);
    const world = yard({ hour: 6 });
    let down = 0;
    let total = 0;
    const seen = new Set<string>();
    // Sixteen hours, 6:00 to 22:00, at a minute of hers to a second of the clock's.
    for (let h = 6; h < 22; h += 0.25) {
      world.hour = h;
      run(c, world, 60, () => {
        total += 1;
        if (c.activity === 'rest' || c.activity === 'sleep') down += 1;
        seen.add(c.activity);
      });
    }
    expect(down / total).toBeGreaterThan(0.45);
    expect(seen.has('groom')).toBe(true);
    expect(seen.has('mouse')).toBe(true);
  });

  it('mousing: still over a spot, crouched, for a long while, then the wiggle and the pounce', () => {
    const c = cat(11);
    c.keenness = 1;
    const world = yard({ hour: 18.5 });
    const poses = new Set<string>();
    let longest = 0;
    let crouchedSince = -1;
    run(c, world, 600, (w) => {
      if (c.activity !== 'mouse') return;
      poses.add(c.pose);
      if (c.pose === 'crouch' && c.speed < 0.05) {
        if (crouchedSince < 0) crouchedSince = w.clock;
        longest = Math.max(longest, w.clock - crouchedSince);
      } else crouchedSince = -1;
    });
    expect(poses.has('crouch')).toBe(true);
    expect(poses.has('wiggle')).toBe(true);
    expect(poses.has('pounce')).toBe(true);
    expect(longest).toBeGreaterThan(CAT.wait.min * 0.8);
  });

  it('runs under cover in heavy rain, and grooms herself dry after', () => {
    const c = cat(4);
    const world = yard({ rain: 0.8 });
    c.until = 0;
    run(c, world, 30);
    expect(c.activity).toBe('shelter');
    expect(Math.hypot(c.x - 5, c.z - 5)).toBeLessThan(1);
    world.rain = 0;
    const seen = new Set<string>();
    run(c, world, 200, () => seen.add(c.activity));
    expect(seen.has('groom')).toBe(true);
  });
});

describe('a cat and a dog', () => {
  it('a dog coming at her sends her up the nearest wall; up there she watches it, ears back, tail lashing', () => {
    const c = cat(5);
    c.x = -3;
    const world = yard();
    const dog = dogAt(4, 0, -4, 0);
    let wasUp = false;
    run(c, world, 6, (w) => {
      dog.step(w);
      if (c.y > 1) wasUp = true;
      // The dog stops below the wall.
      if (dog.d.x < -4.5) {
        dog.d.x = -4.5;
      }
    });
    expect(wasUp).toBe(true);
    expect(c.perch).toBe('wall');
    expect(c.activity).toBe('perch');
    expect(c.mood.lash).toBeGreaterThan(0.3);
    expect(c.mood.ears).toBeLessThan(0.4);
  });

  it('caught on the ground with nowhere to go, she turns at bay: arched, fur up, hissing, and swats it if it comes on', () => {
    const c = cat(6);
    const world = yard({ high: [] });
    // Round the corner onto her before she can run.
    const dog = dogAt(1.5, 0, -0.5, 0);
    const poses = new Set<string>();
    const calls = new Set<string>();
    let swatted = false;
    run(c, world, 3, (w) => {
      dog.step(w);
      poses.add(c.pose);
      for (const call of c.calls) calls.add(call);
      if (c.bites.includes('dog')) swatted = true;
    });
    expect(poses.has('arch')).toBe(true);
    expect(calls.has('hiss')).toBe(true);
    expect(c.mood.puff).toBeGreaterThan(0.5);
    expect(swatted).toBe(true);
  });

  it('a kitten cannot get up onto a high branch', () => {
    const c = cat(7);
    c.age = 0.05;
    expect(catStage(c.age)).toBe('kitten');
    c.x = 4;
    c.z = -4;
    const world = yard({ high: yard().high.filter((p) => p.id === 'branch') });
    const dog = dogAt(-3, 0, 3, -3);
    run(c, world, 4, (w) => dog.step(w));
    expect(c.perch).toBeUndefined();
  });
});

describe('a cat and people', () => {
  const person = (
    id: string,
    known: boolean,
    x: number,
    z: number,
  ): CatPerson => ({
    id,
    known,
    x,
    z,
    vx: 0,
    vz: 0,
  });

  it('greets her own people tail up and winds round their legs', () => {
    const c = cat(8);
    const world = yard({ people: [person('me', true, 3, 0)] });
    let rubbed = false;
    let tailUp = 0;
    run(c, world, 15, () => {
      if (c.pose === 'rub') {
        rubbed = true;
        tailUp = Math.max(tailUp, c.mood.tail);
      }
    });
    expect(rubbed).toBe(true);
    expect(tailUp).toBe(1);
  });

  it('stroked, she purrs with her eyes half shut; after a while the tail lashes, she swats the hand and walks off', () => {
    const c = cat(9);
    const me = person('me', true, 0.6, 0);
    const world = yard({ people: [me], pet: { by: 'me' } });
    c.met.me = 0;
    let purred = false;
    let lashed = false;
    let swat = -1;
    run(c, world, 80, (w) => {
      if (c.calls.includes('purr')) purred = true;
      if (c.activity === 'petted' && c.mood.lash > 0.5) lashed = true;
      if (c.bites.includes('me') && swat < 0) swat = w.clock;
    });
    expect(purred).toBe(true);
    expect(lashed).toBe(true);
    expect(swat).toBeGreaterThan(CAT.patience.min);
    expect(c.activity).not.toBe('petted');
  });

  it('a stray keeps away from a stranger walking up, and comes for food once he steps back', () => {
    const c = cat(10);
    c.owned = false;
    c.hunger = 0.6;
    const stranger = person('man', false, 5, 0);
    stranger.vx = -0.8;
    const world = yard({ people: [stranger] });
    let fled = false;
    run(c, world, 5, () => {
      stranger.x += stranger.vx / 30;
      if (c.activity === 'flee') fled = true;
    });
    expect(fled).toBe(true);
    stranger.vx = 0;
    stranger.x = c.x + 6;
    stranger.z = c.z;
    world.food.push({ x: c.x + 1.5, z: c.z, bites: 3, by: 'man' });
    c.until = world.clock;
    let ate = false;
    run(c, world, 30, () => {
      if (c.activity === 'eat' && c.pose === 'eat') ate = true;
    });
    expect(ate).toBe(true);
    expect(c.trust.man).toBeGreaterThan(0);
  });

  it('a vehicle bearing down: she bolts off its line; struck, she yowls and limps off', () => {
    const c = cat(12);
    const world = yard({
      people: [
        {
          id: 'auto',
          known: false,
          x: -9,
          z: 0,
          vx: 8,
          vz: 0,
          riding: 'vehicle',
        },
      ],
    });
    run(c, world, 0.5);
    expect(c.activity).toBe('flee');
    const hit = cat(13);
    catStruck(hit, { x: -1, z: 0, vx: 8, vz: 0 }, world.clock, world);
    expect(hit.calls).toContain('yowl');
    expect(hit.hurt).toBe(true);
    expect(hit.activity).toBe('flee');
  });
});

describe('a cat and the hens', () => {
  it('stalks a chick belly-low, wiggles and pounces; a mother hen near the chick puts her off', () => {
    const c = cat(14);
    c.keenness = 1;
    const world = yard({
      prey: [{ id: 'chick', x: 4, z: 0, small: true, safe: false }],
    });
    const poses = new Set<string>();
    run(c, world, 40, () => {
      if (c.activity === 'hunt') poses.add(c.pose);
    });
    expect(poses.has('crouch')).toBe(true);
    expect(poses.has('wiggle')).toBe(true);
    expect(poses.has('pounce')).toBe(true);

    const wary = cat(15);
    wary.keenness = 1;
    const guarded = yard({
      prey: [
        { id: 'chick', x: 4, z: 0, small: true, safe: false },
        {
          id: 'mother',
          x: 4.4,
          z: 0.3,
          small: false,
          guard: true,
          safe: false,
        },
      ],
    });
    let hunted = false;
    run(wary, guarded, 40, () => {
      if (wary.activity === 'hunt') hunted = true;
    });
    expect(hunted).toBe(false);
  });
});

describe('a kitten and a dog', () => {
  it('with nowhere to climb, she bolts under the coop where the dog cannot follow', () => {
    const c = cat(16);
    c.age = 0.05;
    const world = yard({ high: [], hide: [{ x: -4, z: 0 }] });
    const dog = dogAt(5, 0, -3, 0);
    run(c, world, 4, (w) => {
      dog.step(w);
      if (dog.d.x < -2.5) dog.d.x = -2.5;
    });
    expect(Math.hypot(c.x + 4, c.z)).toBeLessThan(0.5);
  });
});

describe('a cat with her person', () => {
  it('comes and sits by her person standing about, glancing up at them', () => {
    const c = cat(21);
    c.met.me = 0;
    const me: CatPerson = { id: 'me', known: true, x: 3, z: 0, vx: 0, vz: 0 };
    const world = yard({ people: [me] });
    let sat = false;
    let glanced = false;
    run(c, world, 200, () => {
      if (c.activity === 'company' && c.pose === 'sit') {
        sat = true;
        expect(Math.hypot(c.x - me.x, c.z - me.z)).toBeLessThan(1);
        if (c.lookY !== undefined) glanced = true;
      }
    });
    expect(sat).toBe(true);
    expect(glanced).toBe(true);
  });

  it('stroked, she now and then licks the hand', () => {
    const c = cat(22);
    const me: CatPerson = { id: 'me', known: true, x: 0.6, z: 0, vx: 0, vz: 0 };
    const world = yard({ people: [me], pet: { by: 'me' } });
    c.met.me = 0;
    let licked = false;
    run(c, world, 40, () => {
      if (c.pose === 'lick') licked = true;
    });
    expect(licked).toBe(true);
  });
});
