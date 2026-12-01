import { describe, expect, it } from 'vitest';
import {
  CATTLE_BREEDS,
  RUMINANT,
  newRuminant,
  ruminantAsOther,
  ruminantLook,
  stepRuminant,
  type CattleBreed,
  type Ruminant,
  type RuminantWorld,
} from './ruminant.js';

describe('the ox look', () => {
  it('gives each breed its size, coat and horns', () => {
    for (let seed = 1; seed < 40; seed++) {
      const v = ruminantLook('cow', seed, { breed: 'vechur', role: 'ox' });
      const k = ruminantLook('cow', seed, { breed: 'kasaragod', role: 'ox' });
      const g = ruminantLook('cow', seed, { breed: 'kangayam', role: 'ox' });
      expect(v.size).toBeLessThan(k.size);
      expect(k.size).toBeLessThan(g.size);
      expect(g.coat).toBe('grey-white');
      expect(['red', 'fawn', 'black']).toContain(v.coat);
      expect(g.horns.length).toBeGreaterThan(v.horns.length);
      for (const ox of [v, k, g]) {
        expect(ox.sex).toBe('male');
        expect(ox.breed).toBeDefined();
        expect(ox.ox).toBeDefined();
        expect(ox.hump).toBeGreaterThanOrEqual(0.75);
        expect(ox.dewlap).toBeGreaterThanOrEqual(0.6);
      }
    }
    expect(CATTLE_BREEDS).toEqual(['vechur', 'kasaragod', 'kangayam']);
  });

  it('paints some horns in bands and hangs a bell on most', () => {
    let painted = 0;
    let belled = 0;
    for (let seed = 1; seed <= 200; seed++) {
      const ox = ruminantLook('cow', seed, {
        breed: 'kasaragod',
        role: 'ox',
      }).ox;
      if (!ox) throw new Error('no ox gear');
      if (ox.paint.length > 0) painted++;
      if (ox.bell) belled++;
      expect(ox.paint.length).toBeLessThanOrEqual(3);
    }
    expect(painted).toBeGreaterThan(120);
    expect(painted).toBeLessThan(190);
    expect(belled).toBeGreaterThan(150);
  });

  it('keeps a plain cow without ox gear and with her old look', () => {
    const cow = ruminantLook('cow', 7);
    expect(cow.ox).toBeUndefined();
    expect(cow.breed).toBe('vechur');
  });
});

export function yard(over: Partial<RuminantWorld> = {}): RuminantWorld {
  return {
    clock: 0,
    hour: 9,
    rain: 0,
    people: [],
    herd: [],
    browse: [],
    shade: [{ x: 5, z: 5 }],
    shed: { x: -8, z: 0 },
    fodder: [],
    posts: [],
    open: () => true,
    ...over,
  };
}

export function run(
  a: Ruminant,
  w: RuminantWorld,
  seconds: number,
  each?: (clock: number) => void,
) {
  for (let t = 0; t < seconds; t += 0.05) {
    w.clock += 0.05;
    stepRuminant(a, w, 0.05);
    each?.(w.clock);
  }
}

const ox = (seed: number, breed: CattleBreed = 'kasaragod') =>
  newRuminant(
    `o${seed}`,
    seed,
    ruminantLook('cow', seed, { breed, role: 'ox' }),
    {
      x: 0,
      z: 0,
    },
  );

describe('lying down and getting up', () => {
  it('a lying ox someone runs at gets up over the whole rise, hind end first, before it goes', () => {
    const a = ox(3);
    a.pose = 'lie';
    a.activity = 'ruminate';
    a.until = 1e9;
    const w = yard({
      people: [{ id: 'p', x: 3, z: 0, vx: -3, vz: 0, known: false }],
    });
    const poses: string[] = [];
    run(a, w, 8, () => poses.push(a.pose));
    const first = poses.indexOf('rise');
    expect(first).toBeGreaterThanOrEqual(0);
    const rising = poses.slice(first).findIndex((p) => p !== 'rise');
    expect(rising * 0.05).toBeGreaterThanOrEqual(RUMINANT.cow.getUp - 0.1);
  });

  it('takes 4–6 s to lie down and 3–5 s to get up (cattle)', () => {
    expect(RUMINANT.cow.lieDown).toBeGreaterThanOrEqual(4);
    expect(RUMINANT.cow.lieDown).toBeLessThanOrEqual(6);
    expect(RUMINANT.cow.getUp).toBeGreaterThanOrEqual(3);
    expect(RUMINANT.cow.getUp).toBeLessThanOrEqual(5);
  });

  it('a lying cow calls her calf lying down', () => {
    const cow = newRuminant('c', 5, ruminantLook('cow', 5, { sex: 'female' }), {
      x: 0,
      z: 0,
    });
    cow.pose = 'lie';
    cow.activity = 'ruminate';
    cow.rumen = 1;
    cow.until = 1e9;
    const calf = newRuminant('k', 6, ruminantLook('cow', 6), { x: 15, z: 0 });
    calf.age = 0.05;
    calf.mother = 'c';
    const w = yard({ herd: [ruminantAsOther(calf)] });
    let called = false;
    let stood = false;
    run(cow, w, 60, () => {
      if (cow.mood.call) called = true;
      if (cow.pose === 'call') stood = true;
    });
    expect(called).toBe(true);
    expect(stood).toBe(false);
  });
});

describe('fidgets on the animal', () => {
  it('swishes in bursts by day (not noise), from its own fidgets', () => {
    const a = ox(8, 'vechur');
    const w = yard({ hour: 12.5, day: 200, wind: 1 });
    let switches = 0;
    let last = 0;
    run(a, w, 300, () => {
      if (a.mood.swish !== last) switches++;
      last = a.mood.swish;
    });
    expect(switches).toBeGreaterThan(10);
    expect(switches).toBeLessThan(300);
  });
});

describe('drinking', () => {
  it('a thirsty ox walks to the trough and drinks, muzzle down, then is not thirsty', () => {
    const a = ox(12);
    a.parched = 0.95;
    a.until = 0;
    const w = yard({ water: [{ x: 4, z: 0 }] });
    let drank = 0;
    run(a, w, 120, () => (drank += a.pose === 'drink' ? 0.05 : 0));
    expect(drank).toBeGreaterThan(10);
    expect(a.parched).toBeLessThan(0.3);
  });

  it('gets thirsty faster in the midday heat, and never drinks with no water about', () => {
    const hot = ox(1);
    const cool = ox(1);
    hot.parched = cool.parched = 0;
    run(hot, yard({ hour: 13 }), 100);
    run(cool, yard({ hour: 7 }), 100);
    expect(hot.parched).toBeGreaterThan(cool.parched);
    expect(hot.activity).not.toBe('drink');
  });
});

function pair() {
  const near = ox(21);
  const off = ox(22);
  off.x = 1.5;
  off.z = 0.5;
  near.mate = off.id;
  near.side = 'near';
  off.mate = near.id;
  off.side = 'off';
  return { near, off };
}

function runPair(
  p: { near: Ruminant; off: Ruminant },
  w: RuminantWorld,
  seconds: number,
  each?: () => void,
) {
  for (let t = 0; t < seconds; t += 0.05) {
    w.clock += 0.05;
    stepRuminant(p.near, { ...w, herd: [ruminantAsOther(p.off)] }, 0.05);
    stepRuminant(p.off, { ...w, herd: [ruminantAsOther(p.near)] }, 0.05);
    each?.();
  }
}

describe('the pair', () => {
  it('lie down side by side to chew the cud', () => {
    const p = pair();
    p.near.rumen = p.off.rumen = 1;
    p.near.until = p.off.until = 0;
    const w = yard({ hour: 16 });
    runPair(p, w, 120);
    expect(p.near.pose).toBe('lie');
    expect(p.off.pose).toBe('lie');
    expect(Math.hypot(p.near.x - p.off.x, p.near.z - p.off.z)).toBeLessThan(
      2.2,
    );
  });

  it('lick each other about the head and neck now and then, about 40 s a time', () => {
    const p = pair();
    const w = yard({ hour: 10 });
    let grooming = 0;
    let bouts = 0;
    let was = false;
    runPair(p, w, 1800, () => {
      const now = p.near.activity === 'groom' && p.near.pose === 'lick';
      if (now) grooming += 0.05;
      if (now && !was) bouts++;
      was = now;
    });
    expect(bouts).toBeGreaterThan(0);
    expect(grooming / bouts).toBeGreaterThan(20);
    expect(grooming / bouts).toBeLessThan(60);
  }, 60_000);

  it('keeps grazing near each other', () => {
    const p = pair();
    p.off.x = 20;
    const w = yard({ hour: 10 });
    runPair(p, w, 600);
    expect(Math.hypot(p.near.x - p.off.x, p.near.z - p.off.z)).toBeLessThan(8);
  }, 60_000);
});

describe('a dog', () => {
  it('an ox paws, snorts and lowers its head at a dog coming close', () => {
    const a = ox(31);
    const w = yard({ dogs: [{ id: 'd', x: 3, z: 0, vx: -1.5, vz: 0 }] });
    let pawed = false;
    let snorted = false;
    let ears = 1;
    run(a, w, 10, () => {
      if (a.pose === 'paw') pawed = true;
      if (a.calls.includes('snort')) snorted = true;
      if (a.activity === 'bluff') ears = Math.min(ears, a.mood.ears);
    });
    expect(pawed).toBe(true);
    expect(snorted).toBe(true);
    expect(ears).toBeLessThan(0.3);
  });

  it('goats run from a dog; a cow with a young calf faces it', () => {
    const goat = newRuminant('g', 41, ruminantLook('goat', 41), {
      x: 0,
      z: 0,
    });
    run(goat, yard({ dogs: [{ id: 'd', x: 3, z: 0, vx: -2, vz: 0 }] }), 3);
    expect(goat.activity).toBe('flee');
    const cow = newRuminant(
      'c',
      42,
      ruminantLook('cow', 42, { sex: 'female' }),
      { x: 0, z: 0 },
    );
    const calf = newRuminant('k', 43, ruminantLook('cow', 43), {
      x: 1,
      z: 0,
    });
    calf.age = 0.05;
    calf.mother = 'c';
    run(
      cow,
      yard({
        herd: [ruminantAsOther(calf)],
        dogs: [{ id: 'd', x: 2.5, z: 0, vx: -1, vz: 0 }],
      }),
      2,
    );
    expect(cow.activity).toBe('guard');
  });
});

describe('people and the ox', () => {
  it('a placid ox leans into a pat from someone it knows; a nervous one tosses its head and steps off', () => {
    const calm = ox(51, 'vechur');
    calm.temper = 'placid';
    const jumpy = ox(52, 'vechur');
    jumpy.temper = 'nervous';
    const person = { id: 'p', x: 0.3, z: 0.8, vx: 0, vz: 0, known: true };
    run(calm, yard({ people: [person], pat: { by: 'p', target: calm.id } }), 3);
    run(
      jumpy,
      yard({
        people: [{ ...person, known: false }],
        pat: { by: 'p', target: jumpy.id },
      }),
      3,
    );
    expect(calm.activity).toBe('patted');
    expect(calm.mood.ears).toBeGreaterThan(0.5);
    expect(jumpy.activity).not.toBe('patted');
  });

  it('follows on its nose rope at a walk, and balks when pulled at a run', () => {
    const a = ox(61);
    const w = yard({ lead: { by: 'p', target: a.id, x: 2, z: 0, speed: 1 } });
    run(a, w, 4);
    expect(a.activity).toBe('led');
    w.lead = { by: 'p', target: a.id, x: 8, z: 0, speed: 1 };
    run(a, w, 12);
    expect(Math.hypot(a.x - 8, a.z)).toBeLessThan(2);
    w.lead = { by: 'p', target: a.id, x: 14, z: 0, speed: 3.5 };
    run(a, w, 1);
    expect(a.balking).toBe(true);
  });

  it('stands to be washed and comes out wet, drying over minutes', () => {
    const a = ox(71);
    const w = yard({ wash: { by: 'p', target: a.id } });
    run(a, w, 10);
    expect(a.activity).toBe('bathe');
    expect(a.speed).toBeLessThan(0.05);
    expect(a.wet).toBeGreaterThan(0.9);
    w.wash = undefined;
    run(a, w, 600);
    expect(a.wet).toBeLessThan(0.3);
  });
});
