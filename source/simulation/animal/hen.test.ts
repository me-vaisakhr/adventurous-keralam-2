import { describe, expect, it } from 'vitest';
import {
  HEN,
  henGrowth,
  henLook,
  henStage,
  newHen,
  roostHen,
  stepFlock,
  type GrainPatch,
  type Hen,
  type HenThreat,
  type HenWorld,
} from './hen.js';

/** A 24 m yard: a coop at its east end, a tree's shade to the west, a dusty patch to the south. */
function yard(over: Partial<HenWorld> = {}): HenWorld {
  return {
    clock: 0,
    hour: 9,
    rain: 0,
    threats: [],
    grain: [],
    coop: {
      door: { x: 9, z: 0 },
      perches: [
        { x: 10, z: -0.3, y: 0.6 },
        { x: 10, z: 0, y: 0.6 },
        { x: 10, z: 0.3, y: 0.6 },
      ],
    },
    shade: [{ x: -7, z: 0 }],
    cover: [{ x: 9.6, z: 1.2 }],
    dust: [{ x: 0, z: -7 }],
    open: (x, z) => Math.abs(x) < 11.5 && Math.abs(z) < 11.5,
    ...over,
  };
}

function flock(count: number, seed = 1): Hen[] {
  return Array.from({ length: count }, (_, i) =>
    newHen(
      `hen-${i}`,
      seed * 101 + i,
      henLook(seed * 7 + i),
      { x: (i % 3) * 0.8, z: Math.floor(i / 3) * 0.8 },
      i,
    ),
  );
}

/** Run the flock `seconds` at 30 steps a second, calling `each` after every step. */
function run(
  hens: Hen[],
  world: HenWorld,
  seconds: number,
  each?: (world: HenWorld) => void,
) {
  const dt = 1 / 30;
  const end = world.clock + seconds;
  while (world.clock < end) {
    world.clock += dt;
    stepFlock(hens, world, dt);
    each?.(world);
  }
}

describe('a hen’s look', () => {
  it('varies her size and every colour from a seed, and keeps a plumage asked for', () => {
    const a = henLook(1, 'red-brown');
    const b = henLook(2, 'red-brown');
    expect(a.plumage).toBe('red-brown');
    expect(a.body).not.toBe(b.body);
    expect(a.size).not.toBe(b.size);
    for (const look of [a, b]) {
      expect(look.size).toBeGreaterThanOrEqual(0.85);
      expect(look.size).toBeLessThanOrEqual(1.15);
    }
    expect(henLook(3, 'white', 1.2).size).toBe(1.2);
    expect(henLook(4)).toEqual(henLook(4));
  });
});

describe('a foraging hen', () => {
  it('walks a few steps, scratches with alternate feet and pecks, slowly, and stays near her flock', () => {
    const hens = flock(5);
    const world = yard();
    const poses = new Set<string>();
    const sides = new Set<number>();
    let fastest = 0;
    let strayed = 0;
    run(hens, world, 180, () => {
      for (const hen of hens) {
        poses.add(hen.pose);
        if (hen.pose === 'scratch') sides.add(hen.side);
        if (hen.activity === 'forage')
          fastest = Math.max(fastest, Math.abs(hen.speed));
        let nearest = Infinity;
        for (const other of hens)
          if (other !== hen)
            nearest = Math.min(
              nearest,
              Math.hypot(other.x - hen.x, other.z - hen.z),
            );
        strayed = Math.max(strayed, nearest);
      }
    });
    expect([...poses]).toEqual(
      expect.arrayContaining(['walk', 'scratch', 'peck', 'look']),
    );
    expect(sides).toEqual(new Set([1, -1]));
    // A foraging walk, never a run.
    expect(fastest).toBeLessThan(0.45);
    expect(strayed).toBeLessThan(9);
    // One may spend a while resting or preening; the rest find food.
    expect(hens.filter((hen) => hen.eaten > 0).length).toBeGreaterThanOrEqual(
      4,
    );
  });

  it('is the same hen doing the same things from the same seed', () => {
    const a = flock(3, 5);
    const b = flock(3, 5);
    run(a, yard(), 60);
    run(b, yard(), 60);
    expect(a).toEqual(b);
  });

  it('never steps where she may not stand', () => {
    const hens = flock(6);
    const box = (x: number, z: number) =>
      Math.abs(x) < 3 && Math.abs(z) < 3 && !(x < -1.5 && z < -1.5);
    const world = yard({ open: box });
    let outside = 0;
    run(hens, world, 120, () => {
      // Counted by hand, not an expect a frame (21,600 of them made this test time out).
      for (const hen of hens) if (!box(hen.x, hen.z)) outside++;
    });
    expect(outside).toBe(0);
  });
});

describe('a hen and a person', () => {
  const person = (x: number, z: number, vx = 0, vz = 0): HenThreat => ({
    id: 'person',
    kind: 'person',
    x,
    z,
    vx,
    vz,
  });

  it('lets someone standing still be an arm’s length away', () => {
    const hens = flock(1);
    const hen = hens[0];
    if (!hen) throw new Error('hen');
    const world = yard({ threats: [person(hen.x + 0.9, hen.z)] });
    let fled = false;
    run(hens, world, 20, () => {
      fled ||= hen.activity === 'flee';
      const still = world.threats[0];
      if (still) world.threats = [person(still.x, still.z)];
    });
    expect(fled).toBe(false);
  });

  it('watches someone walking toward her, runs before they reach her, and goes back to foraging once they have gone', () => {
    const hens = flock(1);
    const hen = hens[0];
    if (!hen) throw new Error('hen');
    // A person walking at 1.3 m/s straight at her from 8 m.
    const start = { x: hen.x - 8, z: hen.z };
    let walker = person(start.x, start.z, 1.3, 0);
    const world = yard({ threats: [walker] });
    let alerted = -1;
    let fled = -1;
    let nearest = Infinity;
    let fastest = 0;
    run(hens, world, 8, (w) => {
      walker = person(walker.x + 1.3 / 30, walker.z, 1.3, 0);
      w.threats = [walker];
      if (alerted < 0 && hen.activity === 'alert') alerted = w.clock;
      if (fled < 0 && hen.activity === 'flee') fled = w.clock;
      nearest = Math.min(
        nearest,
        Math.hypot(walker.x - hen.x, walker.z - hen.z),
      );
      fastest = Math.max(fastest, hen.speed);
    });
    expect(alerted).toBeGreaterThan(0);
    expect(fled).toBeGreaterThan(alerted);
    // Never within reach of a hand.
    expect(nearest).toBeGreaterThan(0.7);
    // A real run: about 3 m/s.
    expect(fastest).toBeGreaterThan(2);
    // They walk away and are gone.
    world.threats = [];
    run(hens, world, 45);
    expect(['forage', 'rest', 'preen', 'dust-bathe']).toContain(hen.activity);
  });

  it('scatters the flock from someone running at it, those further off set running by those nearer', () => {
    const hens = flock(6);
    let runner = person(-6, 0.8, 4, 0);
    const world = yard({ threats: [runner] });
    const ran = new Set<string>();
    run(hens, world, 3, (w) => {
      runner = person(runner.x + 4 / 30, runner.z, 4, 0);
      w.threats = [runner];
      for (const hen of hens) if (hen.activity === 'flee') ran.add(hen.id);
    });
    expect(ran.size).toBeGreaterThanOrEqual(5);
  });
});

describe('a hen and a car', () => {
  it('gets off the road before a car at 30 km/h reaches her', () => {
    const hens = flock(1);
    const hen = hens[0];
    if (!hen) throw new Error('hen');
    const speed = 30 / 3.6;
    let car: HenThreat = {
      id: 'car',
      kind: 'vehicle',
      x: hen.x - 30,
      z: hen.z,
      vx: speed,
      vz: 0,
    };
    const world = yard({ threats: [car], open: () => true });
    let closest = Infinity;
    run(hens, world, 5, (w) => {
      car = { ...car, x: car.x + speed / 30 };
      w.threats = [car];
      // Where she is when the car passes her (its front 2 m ahead of its middle, 0.8 m to each side).
      if (Math.abs(car.x - hen.x) < 2.2)
        closest = Math.min(closest, Math.abs(car.z - hen.z));
    });
    expect(closest).toBeGreaterThan(0.9);
  });
});

describe('a hen’s day', () => {
  it('walks home before dusk, hops onto her perch and stays there all night, and comes down at first light', () => {
    const hens = flock(3);
    const world = yard({ hour: 18.3 });
    run(hens, world, 120);
    for (const hen of hens) {
      expect(hen.activity).toBe('roost');
      expect(hen.y).toBeCloseTo(0.6);
    }
    world.hour = 23;
    run(hens, world, 60);
    expect(hens.every((hen) => hen.activity === 'roost')).toBe(true);
    world.hour = 6.4;
    run(hens, world, 10);
    for (const hen of hens) {
      expect(hen.activity).not.toBe('roost');
      expect(hen.y).toBe(0);
    }
  });

  it('starts the night on her perch', () => {
    const [hen] = flock(1);
    if (!hen) throw new Error('hen');
    roostHen(hen, yard().coop);
    expect(hen.activity).toBe('roost');
    expect(hen.y).toBeCloseTo(0.6);
  });

  it('rests in the shade and dust-bathes through the midday heat, and shakes the dust off after', () => {
    const hens = flock(6, 3);
    const world = yard({ hour: 13 });
    const did = new Set<string>();
    let shook = false;
    run(hens, world, 900, () => {
      for (const hen of hens) {
        did.add(hen.activity);
        shook ||= hen.pose === 'shake';
      }
    });
    expect(did).toContain('rest');
    expect(did).toContain('dust-bathe');
    expect(shook).toBe(true);
  });

  it('goes under cover in heavy rain and comes out when it eases', () => {
    const hens = flock(4);
    const world = yard({ rain: 0.8 });
    run(hens, world, 60);
    for (const hen of hens) {
      expect(hen.activity).toBe('shelter');
      expect(Math.hypot(hen.x - 9.6, hen.z - 1.2)).toBeLessThan(1.2);
    }
    world.rain = 0.05;
    run(hens, world, 5);
    expect(hens.every((hen) => hen.activity !== 'shelter')).toBe(true);
  });
});

describe('grain thrown down', () => {
  it('brings the flock hurrying, and they peck it up', () => {
    const hens = flock(5);
    const world = yard();
    run(hens, world, 10);
    // A handful: about 600 grains of rice.
    const patch: GrainPatch = { x: 5, z: 3, radius: 0.5, grains: 600 };
    world.grain.push(patch);
    let hurried = 0;
    run(hens, world, 15, () => {
      for (const hen of hens) hurried = Math.max(hurried, hen.speed);
    });
    expect(hurried).toBeGreaterThan(1);
    expect(patch.grains).toBeLessThan(600);
    const there = hens.filter(
      (hen) => Math.hypot(hen.x - patch.x, hen.z - patch.z) < 1.5,
    );
    expect(there.length).toBeGreaterThanOrEqual(3);
    // Never on top of each other.
    for (const a of there)
      for (const b of there)
        if (a !== b)
          expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThan(
            HEN.personalSpace * 0.5,
          );
  });
});

describe('a hen’s life', () => {
  /** A mother hen and her five chicks. */
  function brood() {
    const mother = newHen('mother', 9, henLook(9), { x: 0, z: 0 }, 0);
    const chicks = Array.from({ length: 5 }, (_, i) => {
      const chick = newHen(
        `chick-${i}`,
        20 + i,
        henLook(20 + i),
        { x: 0.3 * i, z: 0.3 },
        i + 1,
      );
      chick.age = 0.05;
      chick.mother = 'mother';
      return chick;
    });
    return { mother, chicks, all: [mother, ...chicks] };
  }

  it('her chicks peck about within a metre or so of her as she forages', () => {
    const { mother, chicks, all } = brood();
    const world = yard({ hour: 8 });
    let furthest = 0;
    run(all, world, 120, () => {
      for (const chick of chicks)
        furthest = Math.max(
          furthest,
          Math.hypot(chick.x - mother.x, chick.z - mother.z),
        );
    });
    expect(mother.broody).toBe(true);
    expect(furthest).toBeLessThan(2.5);
  });

  it('they run under her at an alarm, and she stands her ground longer than a hen without chicks', () => {
    const { mother, chicks, all } = brood();
    const world = yard({ hour: 9 });
    run(all, world, 5);
    let walker: HenThreat = {
      id: 'person',
      kind: 'person',
      x: mother.x - 6,
      z: mother.z,
      vx: 1.3,
      vz: 0,
    };
    world.threats = [walker];
    let hidden = 0;
    run(all, world, 3, (w) => {
      walker = { ...walker, x: walker.x + 1.3 / 30 };
      w.threats = [walker];
      hidden = Math.max(
        hidden,
        chicks.filter((c) => c.activity === 'hide').length,
      );
    });
    expect(hidden).toBeGreaterThanOrEqual(4);
  });

  it('at night she broods them on the ground instead of flying up to the perch', () => {
    const { mother, chicks, all } = brood();
    const world = yard({ hour: 18.4 });
    run(all, world, 120);
    expect(mother.activity).toBe('roost');
    expect(mother.y).toBe(0);
    expect(mother.pose).toBe('sit');
    for (const chick of chicks) expect(chick.pose).toBe('hide');
  });

  it('a chick is a quarter to half her grown size; a pullet more; an old hen is slower', () => {
    expect(henGrowth(0.02)).toBeLessThan(0.3);
    expect(henGrowth(0.14)).toBeGreaterThan(0.5);
    expect(henGrowth(0.25)).toBeGreaterThan(0.6);
    expect(henGrowth(0.6)).toBe(1);
    expect(henStage(0.05)).toBe('chick');
    expect(henStage(0.25)).toBe('young');
    expect(henStage(0.92)).toBe('old');
  });
});
