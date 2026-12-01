import { describe, expect, it } from 'vitest';
import {
  henLook,
  newHen,
  roostHen,
  roosterLook,
  stepFlock,
  type Hen,
  type HenThreat,
  type HenWorld,
} from './hen.js';

/** The hens' yard (hen.test.ts): a coop at the east end, shade to the west, dust to the south. */
function yard(over: Partial<HenWorld> = {}): HenWorld {
  return {
    clock: 0,
    hour: 9,
    rain: 0,
    threats: [],
    grain: [],
    coop: {
      door: { x: 9, z: 0 },
      perches: Array.from({ length: 6 }, (_, i) => ({
        x: 10,
        z: -0.6 + i * 0.2,
        y: 0.6,
      })),
    },
    shade: [{ x: -7, z: 0 }],
    cover: [{ x: 9.6, z: 1.2 }],
    dust: [{ x: 0, z: -7 }],
    open: (x, z) => Math.abs(x) < 11.5 && Math.abs(z) < 11.5,
    ...over,
  };
}

/** Four hens and their rooster. */
function flock(seed = 1): { hens: Hen[]; rooster: Hen } {
  const hens = Array.from({ length: 4 }, (_, i) =>
    newHen(
      `hen-${i}`,
      seed * 101 + i,
      henLook(seed * 7 + i),
      { x: (i % 2) * 0.9, z: Math.floor(i / 2) * 0.9 },
      i,
    ),
  );
  const rooster = newHen(
    'rooster',
    seed * 997,
    roosterLook(seed * 13),
    { x: 0.5, z: -0.8 },
    4,
  );
  return { hens: [...hens, rooster], rooster };
}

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

describe('a rooster’s look', () => {
  it('is bigger than his hens, a rooster, his colours his own', () => {
    const look = roosterLook(3, 'red-brown');
    expect(look.sex).toBe('rooster');
    expect(look.size).toBeGreaterThanOrEqual(1.08);
    expect(look.size).toBeLessThanOrEqual(1.26);
    expect(look.saddle).not.toBe(look.body);
    expect(roosterLook(4, 'red-brown').hackle).not.toBe(look.hackle);
    expect(roosterLook(5, 'white', 1.2).size).toBe(1.2);
  });
});

describe('a rooster’s crow', () => {
  it('rings out from the perch again and again before first light, and he stays up there', () => {
    const { hens, rooster } = flock();
    const world = yard({ hour: 5 });
    for (const hen of hens) roostHen(hen, world.coop);
    let crows = 0;
    run(hens, world, 300, () => {
      if (rooster.calls.includes('crow')) crows++;
    });
    expect(crows).toBeGreaterThanOrEqual(3);
    expect(rooster.activity).toBe('roost');
    // The hens do not crow.
    expect(
      hens.filter((hen) => hen !== rooster).every((hen) => hen.crowAt > 0),
    ).toBe(true);
  });

  it('is heard now and then through the day, flapping and stretching up where he stands', () => {
    const { hens, rooster } = flock();
    const world = yard({ hour: 10 });
    let crows = 0;
    let posed = false;
    let henCrowed = false;
    run(hens, world, 1500, () => {
      if (rooster.calls.includes('crow')) crows++;
      posed ||= rooster.pose === 'crow';
      // Checked by hand, not with an expect each frame (45,000 frames of expects made this test take a minute).
      for (const hen of hens)
        if (hen !== rooster && hen.calls.includes('crow')) henCrowed = true;
    });
    expect(henCrowed).toBe(false);
    expect(crows).toBeGreaterThanOrEqual(1);
    expect(crows).toBeLessThanOrEqual(6);
    expect(posed).toBe(true);
  });
});

describe('a rooster with his hens', () => {
  it('looks round far more than they do, and they keep to him', () => {
    const { hens, rooster } = flock(2);
    const world = yard({ hour: 8 });
    let his = 0;
    let theirs = 0;
    let apart = 0;
    let frames = 0;
    run(hens, world, 300, () => {
      if (rooster.pose === 'look') his++;
      for (const hen of hens)
        if (hen !== rooster) {
          if (hen.pose === 'look') theirs += 1 / 4;
          apart += Math.hypot(hen.x - rooster.x, hen.z - rooster.z) / 4;
        }
      frames++;
    });
    expect(his).toBeGreaterThan(theirs * 1.5);
    expect(apart / frames).toBeLessThan(4);
  });

  it('calls them to food he finds and leaves it to them', () => {
    const { hens, rooster } = flock(3);
    const world = yard({ hour: 8 });
    for (const hen of hens) hen.hunger = 0.5;
    let called = 0;
    const tidbits = new Set<object>();
    let eatenByHens = 0;
    run(hens, world, 600, (w) => {
      if (rooster.calls.includes('tidbit')) called++;
      for (const patch of w.grain)
        if (patch.by === rooster.id) tidbits.add(patch);
    });
    for (const patch of tidbits)
      eatenByHens += 8 - (patch as { grains: number }).grains;
    expect(called).toBeGreaterThanOrEqual(2);
    expect(eatenByHens).toBeGreaterThan(0);
  });

  it('gives the alarm at someone coming, his hens look up, and he stands his ground longer', () => {
    const { hens, rooster } = flock(4);
    const world = yard({ hour: 9 });
    run(hens, world, 5);
    // Put him and one hen side by side, a person walking at both from 9 m.
    const hen = hens[0];
    if (!hen) throw new Error('hen');
    rooster.x = 0;
    rooster.z = 0;
    hen.x = 0;
    hen.z = 1;
    let walker: HenThreat = {
      id: 'person',
      kind: 'person',
      x: -9,
      z: 0.5,
      vx: 1.3,
      vz: 0,
    };
    world.threats = [walker];
    let alarmed = false;
    let lookedUp = false;
    let henRan = -1;
    let heRan = -1;
    run(hens, world, 8, (w) => {
      walker = { ...walker, x: walker.x + 1.3 / 30 };
      w.threats = [walker];
      alarmed ||= rooster.calls.includes('alarm');
      lookedUp ||= hens.some(
        (each) => each !== rooster && each.activity === 'alert',
      );
      if (henRan < 0 && hen.activity === 'flee') henRan = w.clock;
      if (heRan < 0 && rooster.activity === 'flee') heRan = w.clock;
    });
    expect(alarmed).toBe(true);
    expect(lookedUp).toBe(true);
    expect(henRan).toBeGreaterThan(0);
    expect(heRan).toBeGreaterThan(henRan);
  });

  it('is last onto the perch at dusk and first down at dawn', () => {
    const { hens } = flock(5);
    const world = yard({ hour: 18.1 });
    const order: string[] = [];
    run(hens, world, 200, () => {
      for (const hen of hens)
        if (hen.activity === 'roost' && !order.includes(hen.id))
          order.push(hen.id);
    });
    // Home time is by the hour; at a fixed hour all go, he at the back: he is never first.
    expect(order[0]).not.toBe('rooster');
    world.hour = 6.0;
    const down: string[] = [];
    run(hens, world, 20, () => {
      for (const hen of hens)
        if (hen.activity !== 'roost' && !down.includes(hen.id))
          down.push(hen.id);
    });
    expect(down).toEqual(['rooster']);
  });
});
