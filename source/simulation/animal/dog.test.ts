import { describe, expect, it } from 'vitest';
import { clearAt } from './steer.js';
import {
  DOG,
  dogGrowth,
  dogLook,
  dogStage,
  dogStruck,
  newDog,
  stepDog,
  type Dog,
  type DogPerson,
  type DogWorld,
} from './dog.js';

/** His house's ground: home in the middle of a 24 m yard, his bed by the house, a tree's shade, the eaves for cover. */
function yard(over: Partial<DogWorld> = {}): DogWorld {
  return {
    clock: 0,
    hour: 9,
    rain: 0,
    people: [],
    prey: [],
    home: { x: 0, z: 0 },
    range: 8,
    bed: { x: 2, z: 2 },
    shade: [{ x: -6, z: 0 }],
    cover: [{ x: 5, z: 5 }],
    food: [],
    open: (x, z) => Math.abs(x) < 11.5 && Math.abs(z) < 11.5,
    ...over,
  };
}

const dog = (seed = 1) => newDog('dog', seed, dogLook(seed), { x: 0, z: 0 });

function run(
  d: Dog,
  world: DogWorld,
  seconds: number,
  each?: (w: DogWorld) => void,
) {
  const dt = 1 / 30;
  const end = world.clock + seconds;
  while (world.clock < end) {
    world.clock += dt;
    stepDog(d, world, dt);
    each?.(world);
  }
}

/** A person walking from (x, z) at (vx, vz) m/s, stepped along each frame. */
function walker(
  id: string,
  known: boolean,
  x: number,
  z: number,
  vx: number,
  vz: number,
) {
  const p: DogPerson = { id, known, x, z, vx, vz };
  return {
    p,
    step(world: DogWorld) {
      p.x += vx / 30;
      p.z += vz / 30;
      world.people = [p];
    },
  };
}

describe('a village dog’s look', () => {
  it('varies his size, coat and every colour from a seed, and keeps a coat asked for', () => {
    const a = dogLook(1, 'fawn');
    const b = dogLook(2, 'fawn');
    expect(a.coat).toBe('fawn');
    expect(a.base).not.toBe(b.base);
    expect(a.size).not.toBe(b.size);
    expect(dogLook(3, 'black-and-tan').pattern).toBe('tan-points');
    expect(dogLook(4, 'brindle', 1.1).size).toBe(1.1);
    expect(dogLook(5)).toEqual(dogLook(5));
  });
});

describe('a village dog on his own', () => {
  it('wanders his ground at a walk, nose down on a scent half the time, and stays on it', () => {
    const d = dog();
    const world = yard({ hour: 8 });
    d.tired = 0;
    const poses = new Set<string>();
    let fastest = 0;
    let furthest = 0;
    run(d, world, 240, () => {
      poses.add(d.pose);
      if (d.activity === 'wander') fastest = Math.max(fastest, d.speed);
      furthest = Math.max(furthest, Math.hypot(d.x, d.z));
    });
    expect(poses).toContain('sniff');
    expect(poses).toContain('move');
    expect(fastest).toBeLessThan(DOG.speed.trot * 1.2);
    expect(furthest).toBeLessThan(world.range + DOG.wanderStep.max);
  });

  it('turns round on the spot before lying down, curls up to sleep, and gets up with a stretch', () => {
    const d = dog(2);
    const world = yard({ hour: 13 });
    const order: string[] = [];
    let turned = 0;
    let lastHeading = d.heading;
    run(d, world, 900, () => {
      if (order[order.length - 1] !== d.pose) order.push(d.pose);
      if (d.pose === 'circle') turned += Math.abs(d.heading - lastHeading);
      lastHeading = d.heading;
    });
    const circle = order.indexOf('circle');
    expect(circle).toBeGreaterThanOrEqual(0);
    expect(order.indexOf('lie')).toBeGreaterThan(circle);
    // At 13:00 he may stretch out on his side in the heat rather than curl up.
    expect(order.some((p) => p === 'curl' || p === 'side')).toBe(true);
    expect(order).toContain('stretch');
    // At least one full turn round.
    expect(turned).toBeGreaterThan(Math.PI * 2 * 0.9);
  });

  it('sleeps through the night by his bed', () => {
    const d = dog(3);
    const world = yard({ hour: 1 });
    run(d, world, 600);
    expect(d.activity).toBe('sleep');
    expect(Math.hypot(d.x - 2, d.z - 2)).toBeLessThan(1.5);
    expect(['lie', 'curl']).toContain(d.pose);
  });

  it('goes under cover in heavy rain, and shakes himself when it stops', () => {
    const d = dog(4);
    const world = yard({ rain: 0.8 });
    run(d, world, 60);
    expect(d.activity).toBe('shelter');
    expect(Math.hypot(d.x - 5, d.z - 5)).toBeLessThan(1.5);
    world.rain = 0;
    let shook = false;
    run(d, world, 5, () => {
      shook ||= d.pose === 'shake';
    });
    expect(shook).toBe(true);
  });

  it('is the same dog doing the same things from the same seed', () => {
    const a = dog(6);
    const b = dog(6);
    run(a, yard(), 120);
    run(b, yard(), 120);
    expect(a).toEqual(b);
  });
});

describe('a village dog and people', () => {
  it('greets his owner wagging hard, then follows him at a few metres and sits when he stops', () => {
    const d = dog(7);
    d.tired = 0;
    const world = yard({ hour: 9 });
    const owner = walker('owner', true, 8, 0, 0, 0);
    world.people = [owner.p];
    let wagged = 0;
    run(d, world, 8, () => {
      wagged = Math.max(wagged, d.mood.wag);
    });
    expect(wagged).toBeGreaterThan(0.9);
    expect(d.activity).toBe('follow');
    // He walks off along +x at 1.2 m/s; the dog keeps up.
    const going = walker('owner', true, owner.p.x, owner.p.z, -1.2, 0);
    let far = 0;
    run(d, world, 8, (w) => {
      going.step(w);
      far = Math.max(far, Math.hypot(going.p.x - d.x, going.p.z - d.z));
    });
    expect(far).toBeLessThan(DOG.follow.max + 2.5);
    // He stops: the dog sits or stands by him.
    const stood = walker('owner', true, going.p.x, going.p.z, 0, 0);
    world.people = [stood.p];
    let sat = false;
    run(d, world, 10, () => {
      sat ||= d.pose === 'sit';
    });
    expect(sat).toBe(true);
  });

  it('barks in bouts at a stranger on his ground, keeps his distance, and lets him go', () => {
    const d = dog(8);
    d.tired = 0;
    const world = yard({ hour: 10 });
    const stranger = walker('stranger', false, -16, 0, 1.2, 0);
    let barks = 0;
    let nearest = Infinity;
    let tail = 0;
    let ears = 0;
    run(d, world, 14, (w) => {
      stranger.step(w);
      if (d.calls.includes('bark') || d.calls.includes('growl')) barks++;
      nearest = Math.min(
        nearest,
        Math.hypot(stranger.p.x - d.x, stranger.p.z - d.z),
      );
      tail = Math.max(tail, d.mood.tail);
      ears = Math.max(ears, d.mood.ears);
    });
    expect(barks).toBeGreaterThan(5);
    // A walking stranger never gets within reach of him.
    expect(nearest).toBeGreaterThan(DOG.keepOff - 1.5);
    expect(tail).toBeGreaterThan(0.9);
    expect(ears).toBe(1);
    // He walks on and away: the dog goes back to his own business.
    run(d, world, 25, (w) => stranger.step(w));
    expect(['wander', 'rest', 'sleep', 'scratch', 'wake']).toContain(
      d.activity,
    );
  });

  it('flees with his tail tucked from someone running at him', () => {
    const d = dog(9);
    d.tired = 0;
    const world = yard();
    const runner = walker('stranger', false, -6, 0, 4, 0);
    let fled = false;
    let tucked = 1;
    run(d, world, 4, (w) => {
      runner.step(w);
      fled ||= d.activity === 'flee';
      if (d.activity === 'flee') tucked = Math.min(tucked, d.mood.tail);
    });
    expect(fled).toBe(true);
    expect(tucked).toBe(0);
  });

  it('wakes at night to bark at someone passing near', () => {
    const d = dog(10);
    const world = yard({ hour: 1 });
    run(d, world, 300);
    expect(d.activity).toBe('sleep');
    const passer = walker('stranger', false, -12, 2, 1.2, 0);
    let barked = false;
    run(d, world, 20, (w) => {
      passer.step(w);
      barked ||= d.calls.includes('bark');
    });
    expect(barked).toBe(true);
  });
});

describe('a village dog and hens', () => {
  it('a keen one stalks a hen head low, then chases her flat out, and gives up after a few seconds', () => {
    const d = dog(11);
    d.prey = 1;
    d.tired = 0;
    const hen = { id: 'hen', x: 7, z: 0, safe: false };
    const world = yard({ prey: [hen], open: () => true });
    const seen: string[] = [];
    let fastest = 0;
    run(d, world, 40, () => {
      // She runs off once he comes for her.
      if (d.activity === 'chase') hen.x += 3.5 / 30;
      if (seen[seen.length - 1] !== d.activity) seen.push(d.activity);
      if (d.activity === 'chase') fastest = Math.max(fastest, d.speed);
    });
    const stalk = seen.indexOf('stalk');
    expect(stalk).toBeGreaterThanOrEqual(0);
    expect(seen.indexOf('chase')).toBeGreaterThan(stalk);
    expect(fastest).toBeGreaterThan(DOG.gallopFrom);
    expect(d.gait).not.toBe('gallop');
  });

  it('pants after running', () => {
    const d = dog(12);
    d.prey = 1;
    d.tired = 0;
    const hen = { id: 'hen', x: 3, z: 0, safe: false };
    const world = yard({ prey: [hen], open: () => true });
    let pant = 0;
    run(d, world, 30, () => {
      if (d.activity === 'chase') hen.x += 6.5 / 30;
      pant = Math.max(pant, d.mood.pant);
    });
    expect(pant).toBeGreaterThan(0.1);
  });
});

describe('a village dog and what is in his way', () => {
  /** A pit 4 m square between him and a hen: he goes round it or gives up, never over its edge. */
  const pit = (x: number, z: number) => !(x > 1 && x < 5 && z > -2 && z < 2);
  const open = (x: number, z: number) =>
    Math.abs(x) < 11.5 && Math.abs(z) < 11.5 && pit(x, z);

  it('runs round a pit after a hen across it, never with any of him over the edge', () => {
    const d = dog(13);
    d.prey = 1;
    d.tired = 0;
    const hen = { id: 'hen', x: 7, z: 0, safe: false, running: true };
    const world = yard({ prey: [hen], open });
    let over = 0;
    const seen: string[] = [];
    let closest = Infinity;
    run(d, world, 12, () => {
      if (!clearAt(open, d.x, d.z, d.heading, DOG.half * d.look.size)) {
        over++;
        if (over < 4)
          seen.push(
            [
              d.activity,
              d.pose,
              d.x.toFixed(2),
              d.z.toFixed(2),
              d.heading.toFixed(2),
            ].join(' '),
          );
      }
      closest = Math.min(closest, Math.hypot(hen.x - d.x, hen.z - d.z));
    });
    expect(seen).toEqual([]);
    expect(over).toBe(0);
    // Round the pit to her (not stuck at its near edge, 3 m short).
    expect(closest).toBeLessThan(2.5);
  });

  it('sets off after a hen that dashes off near him', () => {
    const d = dog(14);
    d.tired = 0;
    const hen = { id: 'hen', x: 3, z: 1, safe: false, running: true };
    const world = yard({ prey: [hen] });
    let after = -1;
    run(d, world, 3, (w) => {
      if (after < 0 && d.activity === 'chase') after = w.clock;
    });
    expect(after).toBeGreaterThan(0);
    expect(after).toBeLessThan(1.5);
  });
});

describe('making friends with a village dog', () => {
  it('a stranger’s food: he waits while they stand over it, eats once they step back, and trusts them more for it', () => {
    const d = dog(15);
    d.tired = 0;
    d.hunger = 0.6;
    const world = yard({ hour: 10 });
    // The stranger stands by the food 2 m from the dog's ground's middle.
    const giver: DogPerson = {
      id: 'stranger',
      known: false,
      x: 3,
      z: 0.5,
      vx: 0,
      vz: 0,
    };
    world.people = [giver];
    world.food.push({ x: 3, z: 0, bites: 4, by: 'stranger' });
    let waited = false;
    run(d, world, 10, () => {
      waited ||= d.pose === 'wait';
    });
    expect(waited).toBe(true);
    expect(world.food[0]?.bites).toBe(4);
    // They step well back: he eats it all, and trusts them for it.
    giver.x = 8;
    run(d, world, 15);
    expect(world.food).toHaveLength(0);
    expect(d.trust['stranger']).toBeGreaterThan(0.4);
  });

  it('fed enough, a stranger is no longer barked at, and in the end is greeted and followed', () => {
    const d = dog(16);
    d.tired = 0;
    d.trust['stranger'] = 0.65;
    const world = yard({ hour: 10 });
    const p = walker('stranger', false, 6, 0, -0.5, 0);
    let barks = 0;
    let followed = false;
    run(d, world, 12, (w) => {
      p.step(w);
      if (d.calls.includes('bark')) barks++;
      followed ||= d.activity === 'follow' || d.activity === 'greet';
    });
    expect(barks).toBe(0);
    expect(followed).toBe(true);
  });

  it('stroked by his owner he leans in wagging, and may roll over for his belly rubbed', () => {
    const d = dog(17);
    d.tired = 0;
    const world = yard({ hour: 10 });
    const owner: DogPerson = {
      id: 'owner',
      known: true,
      x: d.x + 0.9,
      z: d.z,
      vx: 0,
      vz: 0,
    };
    world.people = [owner];
    world.pet = { by: 'owner' };
    const poses = new Set<string>();
    let wag = 0;
    run(d, world, 40, () => {
      poses.add(d.pose);
      if (d.activity === 'petted') wag = Math.max(wag, d.mood.wag);
    });
    expect(poses).toContain('lean');
    expect(poses).toContain('belly');
    expect(wag).toBeGreaterThan(0.7);
  });

  it('a stranger reaching to stroke him: he slips away, tail low', () => {
    const d = dog(18);
    d.temper = 'steady';
    d.tired = 0;
    const world = yard({ hour: 10 });
    const stranger: DogPerson = {
      id: 'stranger',
      known: false,
      x: d.x + 1,
      z: d.z,
      vx: 0,
      vz: 0,
    };
    world.people = [stranger];
    world.pet = { by: 'stranger' };
    let petted = false;
    let low = 1;
    run(d, world, 5, () => {
      if (d.activity === 'petted') {
        petted = true;
        low = Math.min(low, d.mood.tail);
      }
    });
    expect(petted).toBe(true);
    expect(low).toBeLessThan(0.4);
    expect(Math.hypot(d.x - stranger.x, d.z - stranger.z)).toBeGreaterThan(1.8);
  });
});

describe('a dog’s life', () => {
  it('a pup plays: zooming about, play-bowing, pouncing', () => {
    const d = dog(19);
    d.age = 0.1;
    d.tired = 0;
    const world = yard({ hour: 8 });
    const poses = new Set<string>();
    let played = false;
    run(d, world, 240, () => {
      if (d.activity === 'play') {
        played = true;
        poses.add(d.pose);
      }
    });
    expect(played).toBe(true);
    expect(poses).toContain('stretch');
    expect(poses).toContain('move');
  });

  it('a pup is a third of his grown size and grows to full by a year; an old dog is slower', () => {
    expect(dogGrowth(0)).toBeCloseTo(0.35);
    expect(dogGrowth(0.25)).toBe(1);
    expect(dogStage(0.1)).toBe('puppy');
    expect(dogStage(0.92)).toBe('old');
    const fastest = (age: number) => {
      const d = dog(20);
      d.age = age;
      d.prey = 1;
      d.tired = 0;
      const hen = { id: 'hen', x: 3, z: 0, safe: false, running: true };
      const world = yard({ prey: [hen], open: () => true });
      let top = 0;
      run(d, world, 3, () => {
        if (d.activity === 'chase') hen.x += 3 / 30;
        top = Math.max(top, d.speed);
      });
      return top;
    };
    expect(fastest(0.92)).toBeLessThan(fastest(0.5) * 0.8);
  });
});

describe('a village dog and people on the move', () => {
  it('goes after someone running past his ground, barking and snapping at the heels, and gives up past it', () => {
    let pursued = 0;
    let snapped = 0;
    let furthest = 0;
    for (const seed of [21, 22, 23, 24]) {
      const d = dog(seed);
      d.temper = 'fierce';
      d.tired = 0;
      const world = yard({ hour: 10, open: () => true });
      // Running at 3.5 m/s along z = 2 from one side of his ground to the other and on.
      const runner = walker('runner', false, -10, 2, 3.5, 0);
      let went = false;
      run(d, world, 12, (w) => {
        runner.step(w);
        if (d.activity === 'pursue') {
          went = true;
          furthest = Math.max(furthest, Math.hypot(d.x, d.z));
          if (d.calls.includes('snap')) snapped++;
        }
      });
      if (went) pursued++;
    }
    expect(pursued).toBeGreaterThanOrEqual(3);
    expect(snapped).toBeGreaterThan(0);
    // Never far past his ground (range 8 and 5 more, and the step he is taking when he stops).
    expect(furthest).toBeLessThan(8 + DOG.chaseBeyond + 2);
  });

  it('runs alongside a car out of its wheels’ way', () => {
    const d = dog(25);
    d.temper = 'fierce';
    d.tired = 0;
    d.pursued = {};
    const world = yard({ hour: 10, open: () => true });
    const car: DogPerson = {
      id: 'car',
      known: false,
      x: -12,
      z: 1,
      vx: 5,
      vz: 0,
      riding: 'vehicle',
    };
    let closest = Infinity;
    let pursued = false;
    run(d, world, 6, (w) => {
      car.x += 5 / 30;
      w.people = [car];
      // Beside it (not behind it, catching up).
      if (d.activity === 'pursue' && Math.abs(d.x - car.x) < 2) {
        pursued = true;
        closest = Math.min(closest, Math.abs(d.z - car.z));
      }
    });
    if (pursued) expect(closest).toBeGreaterThan(1.2);
  });

  it('a timid dog seldom goes after them', () => {
    let pursued = 0;
    for (const seed of [31, 32, 33, 34, 35, 36]) {
      const d = dog(seed);
      d.temper = 'timid';
      d.tired = 0;
      const world = yard({ hour: 10, open: () => true });
      const runner = walker('runner', false, -10, 2, 3.5, 0);
      let went = false;
      run(d, world, 8, (w) => {
        runner.step(w);
        went ||= d.activity === 'pursue';
      });
      if (went) pursued++;
    }
    expect(pursued).toBeLessThanOrEqual(2);
  });
});

describe('a village dog’s warnings', () => {
  it('a fierce dog pressed on his own ground stares and growls, lunges, then bites one who keeps coming', () => {
    const d = dog(41);
    d.temper = 'fierce';
    d.tired = 0;
    const world = yard({ hour: 10 });
    // A stranger walking slowly straight at him, and on into him.
    let p: DogPerson = {
      id: 'stranger',
      known: false,
      x: d.x - 8,
      z: d.z,
      vx: 0.8,
      vz: 0,
    };
    world.people = [p];
    const order: string[] = [];
    let bitten = false;
    run(d, world, 14, (w) => {
      if (Math.hypot(p.x - d.x, p.z - d.z) > 0.4)
        p = { ...p, x: p.x + 0.8 / 30 };
      w.people = [p];
      for (const call of d.calls)
        if (order[order.length - 1] !== call) order.push(call);
      bitten ||= d.bites.includes('stranger');
    });
    const growl = order.indexOf('growl');
    const snap = order.indexOf('snap');
    const bite = order.indexOf('bite');
    expect(growl).toBeGreaterThanOrEqual(0);
    expect(snap).toBeGreaterThan(growl);
    expect(bite).toBeGreaterThan(snap);
    expect(bitten).toBe(true);
  });

  it('a timid dog backs off instead, and does not bite someone who lets him get away', () => {
    const d = dog(42);
    d.temper = 'timid';
    d.tired = 0;
    const world = yard({ hour: 10 });
    let p: DogPerson = {
      id: 'stranger',
      known: false,
      x: d.x - 8,
      z: d.z,
      vx: 0.8,
      vz: 0,
    };
    world.people = [p];
    let bitten = false;
    let nearest = Infinity;
    run(d, world, 10, (w) => {
      p = { ...p, x: p.x + 0.8 / 30 };
      w.people = [p];
      bitten ||= d.bites.length > 0;
      nearest = Math.min(nearest, Math.hypot(p.x - d.x, p.z - d.z));
    });
    expect(bitten).toBe(false);
    expect(nearest).toBeGreaterThan(2);
  });

  it('cornered, even a timid dog warns, and bites a stranger who reaches for him', () => {
    const d = dog(43);
    d.temper = 'timid';
    d.tired = 0;
    // A narrow pen: nowhere to back off to.
    const pen = (x: number, z: number) =>
      Math.abs(x) < 1.2 && Math.abs(z) < 0.6;
    const world = yard({ hour: 10, open: pen });
    const p: DogPerson = {
      id: 'stranger',
      known: false,
      x: d.x + 0.9,
      z: d.z,
      vx: 0,
      vz: 0,
    };
    world.people = [p];
    world.pet = { by: 'stranger' };
    let growled = false;
    let bitten = false;
    run(d, world, 10, () => {
      growled ||= d.calls.includes('growl');
      bitten ||= d.bites.includes('stranger');
    });
    expect(growled).toBe(true);
    expect(bitten).toBe(true);
  });

  it('growls over his food at a stranger who leans in', () => {
    const d = dog(44);
    d.tired = 0;
    d.hunger = 0.8;
    const world = yard({ hour: 10 });
    world.food.push({ x: 2, z: 0, bites: 10, by: 'owner' });
    const owner: DogPerson = {
      id: 'owner',
      known: true,
      x: 8,
      z: 0,
      vx: 0,
      vz: 0,
    };
    world.people = [owner];
    run(d, world, 6);
    expect(d.activity).toBe('eat');
    const stranger: DogPerson = {
      id: 'stranger',
      known: false,
      x: 2.9,
      z: 0.5,
      vx: 0,
      vz: 0,
    };
    world.people = [owner, stranger];
    let growled = false;
    run(d, world, 3, () => {
      growled ||= d.calls.includes('growl');
    });
    expect(growled).toBe(true);
  });
});

describe('two village dogs', () => {
  /** Step two dogs together, each seeing the other. */
  function pair(
    a: Dog,
    b: Dog,
    worldA: DogWorld,
    worldB: DogWorld,
    seconds: number,
    housemates: boolean,
    each?: () => void,
  ) {
    const dt = 1 / 30;
    const as = (d: Dog) => ({
      id: d.id,
      x: d.x,
      z: d.z,
      vx: Math.cos(d.heading) * d.speed,
      vz: -Math.sin(d.heading) * d.speed,
      housemate: housemates,
      temper: d.temper,
      activity: d.activity,
      with: d.with,
    });
    for (let t = 0; t < seconds; t += dt) {
      worldA.clock += dt;
      worldB.clock += dt;
      worldA.dogs = [as(b)];
      worldB.dogs = [as(a)];
      stepDog(a, worldA, dt);
      stepDog(b, worldB, dt);
      each?.();
    }
  }

  it('a dog from another house on his ground is walked up to and sniffed, and a fierce resident sees him off', () => {
    const home = newDog('home', 51, dogLook(51), { x: 0, z: 0 });
    home.temper = 'fierce';
    home.tired = 0;
    const visitor = newDog('visitor', 52, dogLook(52), { x: 5, z: 0 });
    visitor.temper = 'steady';
    visitor.tired = 0;
    const open = () => true;
    const worldA = yard({ hour: 10, open });
    // The visitor's own ground is far off to the east.
    const worldB = yard({
      hour: 10,
      open,
      home: { x: 25, z: 0 },
      range: 8,
      bed: { x: 25, z: 0 },
    });
    const seen: string[] = [];
    let gaveWay = false;
    pair(home, visitor, worldA, worldB, 30, false, () => {
      if (seen[seen.length - 1] !== home.activity) seen.push(home.activity);
      gaveWay ||= visitor.activity === 'give-way';
    });
    const meet = seen.indexOf('meet');
    expect(meet).toBeGreaterThanOrEqual(0);
    expect(seen.indexOf('see-off')).toBeGreaterThan(meet);
    expect(gaveWay).toBe(true);
    // Off his ground in the end.
    expect(Math.hypot(visitor.x, visitor.z)).toBeGreaterThan(8);
  });

  it('two easy dogs meeting let each other be or play, and never see each other off', () => {
    let fights = 0;
    for (const seed of [61, 62, 63]) {
      const a = newDog('a', seed, dogLook(seed), { x: 0, z: 0 });
      const b = newDog('b', seed + 50, dogLook(seed + 50), { x: 4, z: 0 });
      a.temper = 'steady';
      b.temper = 'timid';
      a.tired = 0;
      b.tired = 0;
      const worldA = yard({ hour: 10, open: () => true });
      const worldB = yard({
        hour: 10,
        open: () => true,
        home: { x: 25, z: 0 },
        bed: { x: 25, z: 0 },
      });
      pair(a, b, worldA, worldB, 25, false, () => {
        if (a.activity === 'see-off') fights++;
      });
    }
    expect(fights).toBe(0);
  });

  it('housemates play together, taking turns to chase', () => {
    const a = newDog('a', 71, dogLook(71), { x: 0, z: 0 });
    const b = newDog('b', 72, dogLook(72), { x: 2, z: 0 });
    a.tired = 0;
    b.tired = 0;
    const worldA = yard({ hour: 9, open: () => true });
    const worldB = yard({ hour: 9, open: () => true });
    let together = 0;
    pair(a, b, worldA, worldB, 240, true, () => {
      if (a.activity === 'romp' && b.activity === 'romp') together++;
    });
    expect(together).toBeGreaterThan(30);
  });
});

describe('a stray', () => {
  it('trusts nobody to start with, even someone a house dog would know', () => {
    const d = dog(81);
    d.owned = false;
    d.tired = 0;
    const world = yard({ hour: 18 });
    const p = walker('villager', true, 6, 0, -0.6, 0);
    let greeted = false;
    let barked = false;
    run(d, world, 10, (w) => {
      p.step(w);
      greeted ||= d.activity === 'greet' || d.activity === 'follow';
      barked ||= d.calls.includes('bark') || d.activity === 'watch';
    });
    expect(greeted).toBe(false);
    expect(barked).toBe(true);
  });

  it('sleeps through the midday heat and is up and about in the evening', () => {
    const d = dog(82);
    d.owned = false;
    const noon = yard({ hour: 12.5 });
    run(d, noon, 400);
    expect(['sleep', 'rest']).toContain(d.activity);
    const evening = yard({ hour: 19 });
    const e = dog(83);
    e.owned = false;
    e.tired = 0;
    run(e, evening, 60);
    expect(e.activity).not.toBe('sleep');
  });

  it('scavenges scraps lying about', () => {
    const d = dog(84);
    d.owned = false;
    d.tired = 0;
    d.hunger = 0.7;
    const world = yard({ hour: 19 });
    world.food.push({ x: 3, z: 2, bites: 3, by: 'litter' });
    run(d, world, 30);
    expect(world.food).toHaveLength(0);
  });
});

describe('dogs biting people', () => {
  it('a fierce dog, or one with his pack, at a runner’s heels a while bites', () => {
    let bites = 0;
    for (const seed of [91, 92, 93, 94]) {
      const d = dog(seed);
      d.temper = 'fierce';
      d.tired = 0;
      const world = yard({ hour: 10, open: () => true });
      // A slow jogger: he is caught up with.
      const runner = walker('runner', false, -8, 1, 2.5, 0);
      run(d, world, 12, (w) => {
        runner.step(w);
        if (d.bites.includes('runner')) bites++;
      });
    }
    expect(bites).toBeGreaterThan(0);
  });

  it('a steady dog alone snaps at a runner’s heels but does not bite', () => {
    let bites = 0;
    for (const seed of [95, 96, 97]) {
      const d = dog(seed);
      d.temper = 'steady';
      d.tired = 0;
      const world = yard({ hour: 10, open: () => true });
      const runner = walker('runner', false, -8, 1, 2.5, 0);
      run(d, world, 12, (w) => {
        runner.step(w);
        bites += d.bites.length;
      });
    }
    expect(bites).toBe(0);
  });
});

describe('a dog struck by a vehicle', () => {
  it('yelps, is knocked aside, and runs off limping, slower, for some minutes', () => {
    const d = dog(101);
    d.tired = 0;
    const world = yard({ hour: 10 });
    run(d, world, 2);
    const before = { x: d.x, z: d.z };
    dogStruck(d, { x: d.x - 1, z: d.z, vx: 8, vz: 0 }, world.clock, world);
    expect(d.calls).toContain('yelp');
    expect(d.hurt).toBe(true);
    expect(Math.hypot(d.x - before.x, d.z - before.z)).toBeGreaterThan(0.5);
    expect(d.activity).toBe('flee');
    let fastest = 0;
    run(d, world, 6, () => {
      fastest = Math.max(fastest, d.speed);
    });
    expect(fastest).toBeLessThan(DOG.speed.gallop * 0.8 * 0.6);
  });
});

describe('a young pup and his mother', () => {
  const mum = (x: number, z: number, activity: Dog['activity'] = 'wander') => ({
    id: 'mother',
    x,
    z,
    vx: 0,
    vz: 0,
    housemate: true,
    temper: 'steady' as const,
    activity,
    kin: 'mother' as const,
  });

  it('keeps within a few metres of her as she moves about, and lies down by her when she lies down', () => {
    const pup = dog(7);
    pup.age = 0.05;
    pup.tired = 0;
    const world = yard({ hour: 8 });
    const mother = mum(0, 0);
    world.dogs = [mother];
    let farthest = 0;
    run(pup, world, 90, (w) => {
      // She walks a slow loop round the yard.
      mother.x = Math.cos(w.clock * 0.05) * 6;
      mother.z = Math.sin(w.clock * 0.05) * 6;
      if (w.clock > 20)
        farthest = Math.max(
          farthest,
          Math.hypot(pup.x - mother.x, pup.z - mother.z),
        );
    });
    expect(farthest).toBeLessThan(DOG.nurse.leash + 2.5);
    mother.activity = 'sleep';
    pup.until = world.clock;
    pup.tired = 0.9;
    pup.thirst = 0;
    run(pup, world, 30);
    expect(['sleep', 'rest']).toContain(pup.activity);
    expect(Math.hypot(pup.x - mother.x, pup.z - mother.z)).toBeLessThan(2);
  });

  it('runs to her when someone comes at him', () => {
    const pup = dog(8);
    pup.age = 0.05;
    const world = yard({ hour: 9 });
    world.dogs = [mum(-5, 0)];
    pup.x = 3;
    const s = walker('stranger', false, 6, 0, -3, 0);
    run(pup, world, 3, (w) => s.step(w));
    expect(pup.activity).toBe('flee');
    expect(
      pup.target && Math.hypot(pup.target.x + 5, pup.target.z),
    ).toBeLessThan(1.5);
  });

  it('a weaned pup goes his own way', () => {
    const pup = dog(9);
    pup.age = 0.2;
    const world = yard({ hour: 9 });
    world.dogs = [mum(0, 0)];
    pup.x = 7;
    run(pup, world, 0.1);
    expect(
      pup.target === undefined || Math.hypot(pup.target.x, pup.target.z) > 2,
    ).toBe(true);
  });

  it('she warns off a stranger who comes near her pup', () => {
    const mother = dog(10);
    mother.temper = 'timid';
    mother.tired = 0;
    // Away from home, where she would only watch a stranger go by.
    const world = yard({ hour: 9, home: { x: -40, z: 0 } });
    world.dogs = [
      {
        id: 'pup',
        x: 1,
        z: 0,
        vx: 0,
        vz: 0,
        housemate: true,
        temper: 'steady',
        activity: 'play',
        kin: 'pup',
      },
    ];
    const s = walker('stranger', false, 7, 0, -0.8, 0);
    const seen = new Set<string>();
    run(mother, world, 9, (w) => {
      s.step(w);
      seen.add(mother.activity);
    });
    expect(seen.has('warn')).toBe(true);
    // Without the pup there she lets him pass.
    const alone = dog(10);
    alone.temper = 'timid';
    alone.tired = 0;
    const away = yard({ hour: 9, home: { x: -40, z: 0 } });
    const t = walker('stranger', false, 7, 0, -0.8, 0);
    const alsoSeen = new Set<string>();
    run(alone, away, 9, (w) => {
      t.step(w);
      alsoSeen.add(alone.activity);
    });
    expect(alsoSeen.has('warn')).toBe(false);
  });
});
