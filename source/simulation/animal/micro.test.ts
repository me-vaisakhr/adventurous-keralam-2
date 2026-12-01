import { describe, expect, it } from 'vitest';
import { catAsOther, catLook, newCat, stepCat, type CatWorld } from './cat.js';
import { dogLook, newDog, stepDog, type DogWorld } from './dog.js';
import {
  henLook,
  newHen,
  roosterLook as roosterLookFor,
  stepFlock,
  type Hen,
  type HenWorld,
} from './hen.js';
import {
  newRuminant,
  ruminantAsOther,
  ruminantLook,
  stepRuminant,
  type Ruminant,
  type RuminantWorld,
} from './ruminant.js';

/** Micro-interactions the audit found missing or wrong (art/records/m13-ox.md, plan 4). */

const dogYard = (over: Partial<DogWorld> = {}): DogWorld => ({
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
});

const catYard = (over: Partial<CatWorld> = {}): CatWorld => ({
  clock: 0,
  hour: 9,
  rain: 0,
  people: [],
  dogs: [],
  prey: [],
  home: { x: 0, z: 0 },
  range: 8,
  bed: { x: 2, z: 2 },
  high: [],
  shade: [{ x: -3, z: 3 }],
  cover: [{ x: 5, z: 5 }],
  food: [],
  open: (x, z) => Math.abs(x) < 11.5 && Math.abs(z) < 11.5,
  ...over,
});

const STALE = { x: 9.5, z: -9.5 };

describe('heads not left turned to old things', () => {
  it('a dog starting something new forgets where it was looking', () => {
    const d = newDog('dog', 3, dogLook(3), { x: 0, z: 0 });
    d.lookAt = { ...STALE };
    d.until = 0;
    const w = dogYard();
    let stale = 0;
    for (let t = 0; t < 30; t += 1 / 30) {
      w.clock += 1 / 30;
      stepDog(d, w, 1 / 30);
      if (d.lookAt && d.lookAt.x === STALE.x && d.lookAt.z === STALE.z)
        stale += 1;
    }
    expect(stale).toBeLessThan(5);
  });

  it('so does a cat', () => {
    const c = newCat('cat', 3, catLook(3), { x: 0, z: 0 });
    c.tired = 0;
    c.lookAt = { ...STALE };
    c.until = 0;
    const w = catYard();
    let stale = 0;
    for (let t = 0; t < 30; t += 1 / 30) {
      w.clock += 1 / 30;
      stepCat(c, w, 1 / 30);
      if (c.lookAt && c.lookAt.x === STALE.x && c.lookAt.z === STALE.z)
        stale += 1;
    }
    expect(stale).toBeLessThan(5);
  });
});

const field = (over: Partial<RuminantWorld> = {}): RuminantWorld => ({
  clock: 0,
  hour: 10,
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
});

/** Step a mother and her young together. */
function together(
  mother: Ruminant,
  young: Ruminant,
  seconds: number,
  each: () => void,
) {
  const w = field();
  for (let t = 0; t < seconds; t += 0.05) {
    w.clock += 0.05;
    stepRuminant(mother, { ...w, herd: [ruminantAsOther(young)] }, 0.05);
    stepRuminant(young, { ...w, herd: [ruminantAsOther(mother)] }, 0.05);
    each();
  }
}

describe('a young one and its lying mother', () => {
  it('a calf nudges its lying mother until she gets up, hind end first, and only then suckles', () => {
    const cow = newRuminant(
      'cow',
      5,
      ruminantLook('cow', 5, { sex: 'female' }),
      {
        x: 0,
        z: 0,
      },
    );
    cow.pose = 'lie';
    cow.activity = 'ruminate';
    cow.rumen = 1;
    cow.until = 1e9;
    const calf = newRuminant('calf', 6, ruminantLook('cow', 6), {
      x: 1.5,
      z: 1,
    });
    calf.age = 0.05;
    calf.mother = 'cow';
    calf.thirst = 0.95;
    calf.until = 0;
    let suckledLying = 0;
    let rose = false;
    let suckled = false;
    together(cow, calf, 60, () => {
      const down = cow.pose === 'lie' || cow.pose === 'kneel';
      if (calf.pose === 'suckle' && down) suckledLying += 1;
      if (cow.pose === 'rise') rose = true;
      if (calf.pose === 'suckle' && cow.pose !== 'lie') suckled = true;
    });
    expect(suckledLying).toBe(0);
    expect(rose).toBe(true);
    expect(suckled).toBe(true);
  });
});

describe('a dog asleep and his owner', () => {
  /** A curled-up sleeping dog at night, his owner walking a line past him. */
  function asleep() {
    const d = newDog('dog', 7, dogLook(7), { x: 2, z: 2 });
    d.activity = 'sleep';
    d.pose = 'curl';
    d.until = 1e9;
    return d;
  }

  it('stays asleep (an ear up, a thump of the tail) as his owner walks past a few metres off', () => {
    const d = asleep();
    const w = dogYard({ hour: 23 });
    let woke = false;
    let ear = 0;
    for (let t = 0; t < 12; t += 1 / 30) {
      w.clock += 1 / 30;
      const x = -4 + t;
      w.people = [{ id: 'me', x, z: -2, vx: 1, vz: 0, known: true }];
      stepDog(d, w, 1 / 30);
      if (d.activity !== 'sleep') woke = true;
      ear = Math.max(ear, d.mood.ears);
    }
    expect(woke).toBe(false);
    expect(ear).toBeGreaterThan(0.6);
  });

  it('wakes with a stretch when his owner comes right up to him, then greets him', () => {
    const d = asleep();
    const w = dogYard({ hour: 23 });
    const poses: string[] = [];
    for (let t = 0; t < 12; t += 1 / 30) {
      w.clock += 1 / 30;
      w.people = [{ id: 'me', x: 3, z: 2.6, vx: 0.4, vz: 0, known: true }];
      stepDog(d, w, 1 / 30);
      poses.push(`${d.activity}/${d.pose}`);
    }
    const stretched = poses.findIndex((p) => p.endsWith('/stretch'));
    const greeted = poses.findIndex((p) => p.startsWith('greet'));
    expect(stretched).toBeGreaterThanOrEqual(0);
    expect(greeted).toBeGreaterThan(stretched);
  });
});

const henYard = (over: Partial<HenWorld> = {}): HenWorld => ({
  clock: 0,
  hour: 9,
  rain: 0,
  threats: [],
  grain: [],
  coop: { door: { x: 9, z: 0 }, perches: [{ x: 10, z: 0, y: 0.6 }] },
  shade: [{ x: -7, z: 0 }],
  cover: [{ x: 9.6, z: 1.2 }],
  dust: [{ x: 0, z: -7 }],
  open: (x, z) => Math.abs(x) < 11.5 && Math.abs(z) < 11.5,
  ...over,
});

function brood(): Hen[] {
  const mother = newHen('mother', 11, henLook(11), { x: 0, z: 0 }, 0);
  const chicks = [0, 1, 2].map((i) => {
    const c = newHen(
      `chick-${i}`,
      20 + i,
      henLook(20 + i),
      { x: 0.3 * i, z: 0.2 },
      i,
    );
    c.age = 0.02;
    c.mother = 'mother';
    return c;
  });
  return [mother, ...chicks];
}

describe('chicks under their mother', () => {
  it('stay on the ground when she flaps up, never lifted with her', () => {
    const hens = brood();
    const mother = hens[0];
    if (!mother) throw new Error('no mother');
    const w = henYard();
    let lifted = 0;
    for (let t = 0; t < 4; t += 1 / 30) {
      w.clock += 1 / 30;
      mother.activity = 'alert';
      mother.y = 0.4;
      stepFlock(hens, w, 1 / 30);
      mother.y = 0.4;
      for (const c of hens.slice(1)) lifted = Math.max(lifted, c.y);
    }
    expect(lifted).toBeLessThan(0.01);
  });

  it('at night, tucked under her on the ground as she sits brooding them', () => {
    const hens = brood();
    const mother = hens[0];
    if (!mother) throw new Error('no mother');
    const w = henYard({ hour: 22 });
    let brooding = false;
    for (let t = 0; t < 90; t += 1 / 30) {
      w.clock += 1 / 30;
      stepFlock(hens, w, 1 / 30);
      if ((mother.broodUntil ?? -1) > w.clock) brooding = true;
    }
    expect(brooding).toBe(true);
    for (const c of hens.slice(1)) {
      expect(c.pose).toBe('hide');
      expect(c.y).toBe(0);
    }
  }, 60_000);
});

describe('drinking: hens, dogs, cats', () => {
  it('a thirsty dog and cat go to the bowl and lap', () => {
    const d = newDog('dog', 33, dogLook(33), { x: 0, z: 0 });
    d.parched = 0.95;
    d.until = 0;
    const dw = dogYard({ water: [{ x: 3, z: 1 }] });
    let dogLapped = 0;
    for (let t = 0; t < 40; t += 1 / 30) {
      dw.clock += 1 / 30;
      stepDog(d, dw, 1 / 30);
      if (d.pose === 'lap') dogLapped += 1 / 30;
    }
    expect(dogLapped).toBeGreaterThan(4);
    expect(d.parched).toBeLessThan(0.3);
    const c = newCat('cat', 34, catLook(34), { x: 0, z: 0 });
    c.tired = 0;
    c.parched = 0.95;
    c.until = 0;
    const cw = catYard({ water: [{ x: -3, z: 1 }] });
    let catLapped = 0;
    for (let t = 0; t < 40; t += 1 / 30) {
      cw.clock += 1 / 30;
      stepCat(c, cw, 1 / 30);
      if (c.pose === 'lap') catLapped += 1 / 30;
    }
    expect(catLapped).toBeGreaterThan(4);
    expect(c.parched).toBeLessThan(0.3);
  });

  it('a thirsty hen goes to the water and drinks, a beakful at a time', () => {
    const hen = newHen('h', 31, henLook(31), { x: 0, z: 0 }, 0);
    hen.parched = 0.95;
    hen.until = 0;
    const w = henYard({ water: [{ x: 2, z: 1 }] });
    let sips = 0;
    let was = '';
    for (let t = 0; t < 60; t += 1 / 30) {
      w.clock += 1 / 30;
      stepFlock([hen], w, 1 / 30);
      const now = `${hen.pose}@${hen.poseStart}`;
      if (hen.pose === 'drink' && now !== was) sips += 1;
      was = now;
    }
    expect(sips).toBeGreaterThan(4);
    expect(hen.parched).toBeLessThan(0.3);
  });
});

describe('hens at dawn', () => {
  it('come down off the perch one by one over some minutes, not all at once', () => {
    const w = henYard({ hour: 5.9 });
    const hens = Array.from({ length: 6 }, (_, i) => {
      const h = newHen(`h${i}`, 40 + i, henLook(40 + i), { x: 10, z: 0 }, i);
      h.activity = 'roost';
      h.pose = 'perch';
      h.y = 0.6;
      h.until = 1e9;
      return h;
    });
    const down = new Map<string, number>();
    for (let t = 0; t < 30 * 60; t += 1) {
      w.clock += 1;
      w.hour = 5.9 + t / 3600;
      stepFlock(hens, w, 1);
      for (const h of hens)
        if (!down.has(h.id) && h.activity !== 'roost') down.set(h.id, w.hour);
    }
    const hours = [...down.values()];
    expect(hours.length).toBe(6);
    expect((Math.max(...hours) - Math.min(...hours)) * 60).toBeGreaterThan(5);
  }, 60_000);
});

describe('a cow and her calf', () => {
  it('licks her calf over after it has suckled', () => {
    const cow = newRuminant(
      'cow',
      15,
      ruminantLook('cow', 15, { sex: 'female' }),
      {
        x: 0,
        z: 0,
      },
    );
    const calf = newRuminant('calf', 16, ruminantLook('cow', 16), {
      x: 1.5,
      z: 1,
    });
    calf.age = 0.05;
    calf.mother = 'cow';
    calf.thirst = 0.95;
    calf.until = 0;
    let suckled = false;
    let licked = false;
    together(cow, calf, 150, () => {
      if (calf.pose === 'suckle') suckled = true;
      if (
        suckled &&
        cow.activity === 'groom' &&
        cow.with === 'calf' &&
        cow.pose === 'lick'
      )
        licked = true;
    });
    expect(suckled).toBe(true);
    expect(licked).toBe(true);
  }, 60_000);
});

describe('the herd keeps together', () => {
  it('two goats grazing apart drift back together; a goat on her own bleats', () => {
    const a = newRuminant(
      'a',
      51,
      ruminantLook('goat', 51, { sex: 'female' }),
      { x: -8, z: 0 },
    );
    const b = newRuminant(
      'b',
      52,
      ruminantLook('goat', 52, { sex: 'female' }),
      { x: 8, z: 0 },
    );
    a.until = b.until = 0;
    const w = field({ hour: 9 });
    let closest = Infinity;
    for (let t = 0; t < 300; t += 0.05) {
      w.clock += 0.05;
      stepRuminant(a, { ...w, herd: [ruminantAsOther(b)] }, 0.05);
      stepRuminant(b, { ...w, herd: [ruminantAsOther(a)] }, 0.05);
      closest = Math.min(closest, Math.hypot(a.x - b.x, a.z - b.z));
    }
    expect(closest).toBeLessThan(6);
    const alone = newRuminant(
      'c',
      53,
      ruminantLook('goat', 53, { sex: 'female' }),
      { x: 0, z: 0 },
    );
    const w2 = field({ hour: 9 });
    let bleats = 0;
    for (let t = 0; t < 120; t += 0.05) {
      w2.clock += 0.05;
      stepRuminant(alone, w2, 0.05);
      if (alone.calls.includes('bleat')) bleats++;
    }
    expect(bleats).toBeGreaterThan(0);
  }, 60_000);
});

describe('a dog in the midday heat', () => {
  it('stretches out on his side in the shade now and then', () => {
    const d = newDog('dog', 61, dogLook(61), { x: -6, z: 0 });
    d.activity = 'rest';
    d.pose = 'lie';
    d.poseUntil = 0;
    d.until = 1e9;
    d.tired = 0.7;
    const w = dogYard({ hour: 13 });
    let side = false;
    for (let t = 0; t < 900; t += 0.1) {
      w.clock += 0.1;
      stepDog(d, w, 0.1);
      const pose: string = d.pose;
      if (pose === 'side') side = true;
    }
    expect(side).toBe(true);
  }, 60_000);
});

describe('chicks at play', () => {
  it('dash about in short bursts, wings flapping, near their mother', () => {
    const hens = brood();
    const w = henYard({ hour: 10 });
    let dashes = 0;
    const was = new Map<string, string>();
    for (let t = 0; t < 180; t += 1 / 30) {
      w.clock += 1 / 30;
      stepFlock(hens, w, 1 / 30);
      for (const c of hens.slice(1)) {
        if (c.pose === 'run' && was.get(c.id) !== 'run') dashes++;
        was.set(c.id, c.pose);
      }
    }
    expect(dashes).toBeGreaterThan(2);
  }, 60_000);
});

describe('cattle and people', () => {
  const person = (x: number, z: number, vx: number, known: boolean) => ({
    id: 'p',
    x,
    z,
    vx,
    vz: 0,
    known,
  });

  it('a cow watches a stranger walking by, head up, and steps off if he comes close', () => {
    const cow = newRuminant(
      'cow',
      71,
      ruminantLook('cow', 71, { sex: 'female' }),
      { x: 0, z: 0 },
    );
    cow.lactating = false;
    const w = field();
    let watched = false;
    for (let t = 0; t < 8; t += 0.05) {
      w.clock += 0.05;
      const x = -4 + t * 1.1;
      stepRuminant(cow, { ...w, people: [person(x, 1, 1.1, false)] }, 0.05);
      if (cow.activity === 'watch' && cow.mood.ears > 0.9) watched = true;
    }
    expect(watched).toBe(true);
  });

  it('comes up to her owner standing still in the field, and a calf creeps up to sniff at anyone', () => {
    const cow = newRuminant(
      'cow',
      72,
      ruminantLook('cow', 72, { sex: 'female' }),
      { x: 0, z: 0 },
    );
    cow.lactating = false;
    const calf = newRuminant('calf', 73, ruminantLook('cow', 73), {
      x: 0.5,
      z: 0.5,
    });
    calf.age = 0.1;
    const w = field();
    const me = person(5, 0, 0, true);
    let came = false;
    let sniffed = false;
    for (let t = 0; t < 240; t += 0.05) {
      w.clock += 0.05;
      stepRuminant(cow, { ...w, people: [me] }, 0.05);
      stepRuminant(calf, { ...w, people: [{ ...me, known: false }] }, 0.05);
      if (cow.activity === 'approach' && Math.hypot(cow.x - 5, cow.z) < 2.6)
        came = true;
      if (calf.activity === 'approach' && calf.pose === 'sniff') sniffed = true;
    }
    expect(came).toBe(true);
    expect(sniffed).toBe(true);
  }, 60_000);
});

describe('the hens among themselves and with people', () => {
  it('a higher hen pecks a lower one aside at the grain', () => {
    const a = newHen('a', 81, henLook(81), { x: 0, z: 0 }, 0);
    const b = newHen('b', 82, henLook(82), { x: 0.2, z: 0 }, 1);
    a.rank = 0.9;
    b.rank = 0.1;
    a.hunger = b.hunger = 0.9;
    const w = henYard({ grain: [{ x: 0.1, z: 0, radius: 0.3, grains: 400 }] });
    let pushed = 0;
    for (let t = 0; t < 30; t += 1 / 30) {
      w.clock += 1 / 30;
      stepFlock([a, b], w, 1 / 30);
      if (b.calls.includes('squawk')) pushed++;
    }
    expect(pushed).toBeGreaterThan(0);
  });

  it('lets her owner come nearer than a stranger', () => {
    const near = (known: boolean) => {
      const hen = newHen('h', 83, henLook(83), { x: 0, z: 0 }, 0);
      const w = henYard({
        threats: [
          { id: 'p', kind: 'person', x: 2.5, z: 0, vx: -0.6, vz: 0, known },
        ],
      });
      let closest = Infinity;
      for (let t = 0; t < 4; t += 1 / 30) {
        w.clock += 1 / 30;
        const p = w.threats[0];
        if (p) w.threats = [{ ...p, x: p.x - 0.6 / 30 }];
        stepFlock([hen], w, 1 / 30);
        if (hen.activity !== 'flee' && hen.activity !== 'alert')
          closest = Math.min(
            closest,
            Math.hypot((w.threats[0]?.x ?? 0) - hen.x, hen.z),
          );
      }
      return closest;
    };
    expect(near(true)).toBeLessThan(near(false));
  });

  it('stretches a wing and leg, or rouses her feathers, now and then', () => {
    const hen = newHen('h', 84, henLook(84), { x: 0, z: 0 }, 0);
    const w = henYard();
    const seen = new Set<string>();
    for (let t = 0; t < 600; t += 1 / 30) {
      w.clock += 1 / 30;
      stepFlock([hen], w, 1 / 30);
      seen.add(hen.pose);
    }
    expect(seen.has('stretch')).toBe(true);
    expect(seen.has('shake')).toBe(true);
  }, 60_000);

  it('a rooster courts a hen with his wing-drop dance', () => {
    const cock = newHen('r', 85, roosterLookFor(85), { x: 0, z: 0 }, 0);
    const hen = newHen('h', 86, henLook(86), { x: 0.6, z: 0 }, 1);
    const w = henYard();
    let danced = false;
    for (let t = 0; t < 300; t += 1 / 30) {
      w.clock += 1 / 30;
      stepFlock([cock, hen], w, 1 / 30);
      if (cock.pose === 'waltz') danced = true;
    }
    expect(danced).toBe(true);
  }, 60_000);

  it('two roosters square up and leap at each other; the lower gives way and the other crows', () => {
    const a = newHen('a', 87, roosterLookFor(87), { x: 0, z: 0 }, 0);
    const b = newHen('b', 88, roosterLookFor(88), { x: 1.5, z: 0 }, 1);
    a.rank = 0.8;
    b.rank = 0.2;
    const w = henYard();
    let leapt = false;
    let crowed = false;
    for (let t = 0; t < 20; t += 1 / 30) {
      w.clock += 1 / 30;
      stepFlock([a, b], w, 1 / 30);
      if (a.activity === 'spar' && a.pose === 'hop') leapt = true;
      if (a.calls.includes('crow')) crowed = true;
    }
    expect(leapt).toBe(true);
    expect(crowed).toBe(true);
    expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThan(2);
  });
});

describe('a dog with the cattle and goats', () => {
  it('backs off from an ox pawing at him, and barks at a goat running past', () => {
    const d = newDog('dog', 91, dogLook(91), { x: 0, z: 0 });
    const w = dogYard();
    const ox = {
      id: 'ox',
      kind: 'cow' as const,
      x: 2,
      z: 0,
      vx: 0,
      vz: 0,
      bluffing: true,
    };
    for (let t = 0; t < 5; t += 1 / 30) {
      w.clock += 1 / 30;
      stepDog(d, { ...w, livestock: [ox] }, 1 / 30);
    }
    expect(Math.hypot(d.x - ox.x, d.z - ox.z)).toBeGreaterThan(4);
    const d2 = newDog('dog2', 92, dogLook(92), { x: 0, z: 0 });
    const w2 = dogYard();
    let barked = false;
    for (let t = 0; t < 10; t += 1 / 30) {
      w2.clock += 1 / 30;
      const goat = {
        id: 'g',
        kind: 'goat' as const,
        x: -3 + t * 1.5,
        z: 2,
        vx: 1.5,
        vz: 0,
        bluffing: false,
      };
      stepDog(d2, { ...w2, livestock: [goat] }, 1 / 30);
      if (d2.activity === 'livestock' && d2.calls.includes('bark'))
        barked = true;
    }
    expect(barked).toBe(true);
  });

  it('yawns as he settles down to lie', () => {
    const d = newDog('dog', 93, dogLook(93), { x: 0, z: 0 });
    d.tired = 0.9;
    d.until = 0;
    const w = dogYard({ hour: 13 });
    let yawned = 0;
    for (let t = 0; t < 120; t += 1 / 30) {
      w.clock += 1 / 30;
      stepDog(d, w, 1 / 30);
      yawned = Math.max(yawned, d.mood.yawn ?? 0);
    }
    expect(yawned).toBeGreaterThan(0.8);
  }, 60_000);
});

describe('cats with cats, and their claws', () => {
  const grown = (id: string, seed: number, x: number, size: number) => {
    const c = newCat(id, seed, { ...catLook(seed), size }, { x, z: 0 });
    c.tired = 0;
    c.age = 0.5;
    return c;
  };

  it('two strange cats stare each other down; the smaller walks off', () => {
    const big = grown('big', 101, 0, 1.15);
    const small = grown('small', 102, 1.8, 0.9);
    const w = catYard();
    let stood = false;
    let from = -1;
    let most = 0;
    for (let t = 0; t < 20; t += 1 / 30) {
      w.clock += 1 / 30;
      stepCat(big, { ...w, cats: [catAsOther(small, 'stranger')] }, 1 / 30);
      stepCat(small, { ...w, cats: [catAsOther(big, 'stranger')] }, 1 / 30);
      if (big.activity === 'standoff' && small.activity === 'standoff')
        stood = true;
      // Walking off: still in the stand-off, on her way.
      if (small.activity === 'standoff' && small.target) {
        const d = Math.hypot(big.x - small.x, big.z - small.z);
        if (from < 0) from = d;
        most = Math.max(most, d);
      }
    }
    expect(stood).toBe(true);
    expect(from).toBeGreaterThan(0);
    expect(most - from).toBeGreaterThan(1.5);
  });

  it('rubs her cheek along one of her house', () => {
    const a = grown('a', 103, 0, 1);
    const b = grown('b', 104, 0.6, 1);
    const w = catYard();
    let rubbed = false;
    for (let t = 0; t < 5; t += 1 / 30) {
      w.clock += 1 / 30;
      stepCat(a, { ...w, cats: [catAsOther(b, 'housemate')] }, 1 / 30);
      if (a.pose === 'rub') rubbed = true;
    }
    expect(rubbed).toBe(true);
  });

  it('up from a nap she yawns, stretches, and often sharpens her claws on the trunk', () => {
    let clawed = 0;
    let yawned = 0;
    for (let seed = 1; seed <= 6; seed++) {
      const c = grown('c', 110 + seed, 0, 1);
      c.activity = 'rest';
      c.pose = 'loaf';
      c.until = 0.1;
      const w = catYard({
        high: [{ id: 'trunk', x: 2, z: 0, y: 1.8, foot: { x: 1.6, z: 0 } }],
      });
      let did = false;
      for (let t = 0; t < 15; t += 1 / 30) {
        w.clock += 1 / 30;
        stepCat(c, w, 1 / 30);
        const pose: string = c.pose;
        if (pose === 'claw') did = true;
        yawned = Math.max(yawned, c.mood.yawn ?? 0);
      }
      if (did) clawed++;
    }
    expect(yawned).toBeGreaterThan(0.8);
    expect(clawed).toBeGreaterThan(0);
  }, 60_000);
});
