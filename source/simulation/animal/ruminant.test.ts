import { describe, expect, it } from 'vitest';
import {
  RUMINANT,
  newRuminant,
  ruminantAsOther,
  ruminantLook,
  stepRuminant,
  type Ruminant,
  type RuminantKind,
  type RuminantPerson,
  type RuminantWorld,
} from './ruminant.js';

function yard(over: Partial<RuminantWorld> = {}): RuminantWorld {
  return {
    clock: 0,
    hour: 9,
    rain: 0,
    people: [],
    herd: [],
    browse: [{ x: 4, z: 4, y: 0.9 }],
    shade: [{ x: -5, z: 0 }],
    shed: { x: 8, z: -8 },
    fodder: [],
    posts: [{ x: -6, z: -6 }],
    open: (x, z) => Math.abs(x) < 11 && Math.abs(z) < 11,
    ...over,
  };
}

const beast = (
  kind: RuminantKind,
  id: string,
  seed: number,
  x = 0,
  z = 0,
  sex: 'female' | 'male' = 'female',
) => newRuminant(id, seed, ruminantLook(kind, seed, { sex }), { x, z });

/** Step them all together, each seeing the others. */
function run(
  all: Ruminant[],
  world: RuminantWorld,
  seconds: number,
  each?: (w: RuminantWorld) => void,
) {
  const dt = 1 / 20;
  const end = world.clock + seconds;
  while (world.clock < end) {
    world.clock += dt;
    for (const a of all) {
      world.herd = all.filter((o) => o !== a).map(ruminantAsOther);
      stepRuminant(a, world, dt);
    }
    each?.(world);
  }
}

describe('their looks', () => {
  it('a cow and a goat each have their own horns, ears and the rest, and keep what is asked for', () => {
    const cow = ruminantLook('cow', 3, { sex: 'female' });
    expect(cow.hump).toBeGreaterThan(0);
    expect(cow.beard).toBe(0);
    const buck = ruminantLook('goat', 4, { sex: 'male' });
    expect(buck.beard).toBeGreaterThan(0.5);
    const asked = ruminantLook('goat', 5, {
      horns: { shape: 'twisted', length: 0.3, spread: 0.9 },
      ears: 'drooping',
      coat: 'black-white',
    });
    expect(asked.horns.shape).toBe('twisted');
    expect(asked.horns.length).toBe(0.3);
    expect(asked.ears).toBe('drooping');
    expect(asked.pattern).toBe('pied');
    expect(
      ruminantLook('cow', 6, { horns: { shape: 'none' } }).horns.length,
    ).toBe(0);
    expect(ruminantLook('cow', 7)).toEqual(ruminantLook('cow', 7));
  });
});

describe('a day’s grazing', () => {
  it('grazes, then lies down front knees first to chew the cud, and gets up hind end first', () => {
    const cow = beast('cow', 'cow', 1);
    cow.rumen = 0.6;
    const world = yard();
    const poses: string[] = [];
    let chewed = false;
    run([cow], world, 600, () => {
      if (poses[poses.length - 1] !== cow.pose) poses.push(cow.pose);
      if (cow.mood.chew && cow.pose === 'lie') chewed = true;
    });
    expect(poses).toContain('graze');
    const kneel = poses.indexOf('kneel');
    expect(kneel).toBeGreaterThan(-1);
    expect(poses[kneel + 1]).toBe('lie');
    expect(chewed).toBe(true);
    expect(poses).toContain('rise');
  });

  it('tethered to a peg, it eats its circle and never goes past the rope', () => {
    const goat = beast('goat', 'goat', 2, 1, 1);
    goat.tether = { x: 0, z: 0, length: 2.5 };
    const world = yard();
    let farthest = 0;
    run([goat], world, 400, () => {
      farthest = Math.max(farthest, Math.hypot(goat.x, goat.z));
    });
    expect(farthest).toBeLessThan(2.6);
  });

  it('a goat goes in out of light rain; a cow keeps grazing in it', () => {
    const goat = beast('goat', 'goat', 3);
    const cow = beast('cow', 'cow', 4, 2, 0);
    const world = yard({ rain: 0.3 });
    run([goat, cow], world, 30);
    expect(goat.activity).toBe('shelter');
    expect(cow.activity).not.toBe('shelter');
  });

  it('a goat browses a bush, up on its hind legs for the high leaves', () => {
    const goat = beast('goat', 'goat', 5, 3, 4);
    goat.rumen = 0.1;
    const world = yard();
    const poses = new Set<string>();
    run([goat], world, 300, () => poses.add(goat.pose));
    expect(poses.has('rearBrowse')).toBe(true);
  });
});

describe('milk', () => {
  it('milked, she stands chewing and the milk comes after the let-down', () => {
    const cow = beast('cow', 'cow', 6);
    cow.temper = 'placid';
    cow.udder = 1.5;
    const me: RuminantPerson = {
      id: 'me',
      known: true,
      x: 0.3,
      z: 0.5,
      vx: 0,
      vz: 0,
    };
    const world = yard({ people: [me], milker: { by: 'me' } });
    let first = -1;
    let total = 0;
    run([cow], world, 120, (w) => {
      if (cow.milked > 0 && first < 0) first = w.clock;
      total += cow.milked;
    });
    expect(cow.activity).toBe('milked');
    expect(first).toBeGreaterThan(RUMINANT.cow.letDown * 0.9);
    expect(total).toBeGreaterThan(1);
    expect(cow.udder).toBeLessThan(0.5);
  });

  it('a nervous goat milked by a stranger kicks', () => {
    const goat = beast('goat', 'goat', 7);
    goat.temper = 'nervous';
    const man: RuminantPerson = {
      id: 'man',
      known: false,
      x: 0.3,
      z: 0.4,
      vx: 0,
      vz: 0,
    };
    const world = yard({ people: [man], milker: { by: 'man' } });
    let kicked = false;
    run([goat], world, 60, () => {
      if (goat.kicks.includes('man')) kicked = true;
    });
    expect(kicked).toBe(true);
  });

  it('a calf suckles from its mother, who stands for it; her udder goes down', () => {
    const cow = beast('cow', 'cow', 8);
    cow.udder = 1.5;
    const calf = beast('cow', 'calf', 9, 2, 0);
    calf.age = 0.05;
    calf.mother = 'cow';
    calf.thirst = 0.9;
    const world = yard();
    let suckled = false;
    let nursed = false;
    const before = cow.udder;
    run([cow, calf], world, 90, () => {
      if (calf.pose === 'suckle') suckled = true;
      if (cow.activity === 'nurse') nursed = true;
    });
    expect(suckled).toBe(true);
    expect(nursed).toBe(true);
    expect(cow.udder).toBeLessThan(before);
  });
});

describe('young ones at play', () => {
  it('a calf races about bucking; a kid capers', () => {
    const cow = beast('cow', 'cow', 10);
    const calf = beast('cow', 'calf', 11, 1, 0);
    calf.age = 0.1;
    calf.mother = 'cow';
    calf.thirst = 0;
    calf.tired = 0;
    const doe = beast('goat', 'doe', 12, 5, 5);
    const kid = beast('goat', 'kid', 13, 5.5, 5);
    kid.age = 0.1;
    kid.mother = 'doe';
    kid.thirst = 0;
    kid.tired = 0;
    const world = yard();
    const calfPoses = new Set<string>();
    const kidPoses = new Set<string>();
    run([cow, calf, doe, kid], world, 240, () => {
      calfPoses.add(calf.pose);
      kidPoses.add(kid.pose);
    });
    expect(calfPoses.has('buck')).toBe(true);
    expect(kidPoses.has('caper')).toBe(true);
  });
});

describe('goats sorting it out', () => {
  it('two bucks: a stare, then rearing and clashing and shoving head to head, until one turns away', () => {
    const a = beast('goat', 'a', 14, 0, 0, 'male');
    const b = beast('goat', 'b', 15, 1.2, 0, 'male');
    a.rank = 0.7;
    b.rank = 0.4;
    a.rumen = b.rumen = 0.2;
    const world = yard({ browse: [] });
    const poses = new Set<string>();
    let clashes = 0;
    let retreated = false;
    run([a, b], world, 120, () => {
      poses.add(a.pose);
      poses.add(b.pose);
      if (a.calls.includes('clash')) clashes++;
      if (a.activity === 'retreat' || b.activity === 'retreat')
        retreated = true;
    });
    expect(poses.has('threat')).toBe(true);
    expect(poses.has('rear')).toBe(true);
    expect(poses.has('push')).toBe(true);
    expect(clashes).toBeGreaterThan(0);
    expect(retreated).toBe(true);
  });
});

describe('a cow and her calf', () => {
  it('lowers her head at a stranger near her calf', () => {
    const cow = beast('cow', 'cow', 16);
    const calf = beast('cow', 'calf', 17, 1, 1);
    calf.age = 0.05;
    calf.mother = 'cow';
    const man: RuminantPerson = {
      id: 'man',
      known: false,
      x: 2.5,
      z: 1.5,
      vx: 0,
      vz: 0,
    };
    const world = yard({ people: [man] });
    let guarded = false;
    run([cow, calf], world, 10, () => {
      if (cow.activity === 'guard') guarded = true;
    });
    expect(guarded).toBe(true);
  });
});

describe('room for each other', () => {
  /** How far apart two bodies are (m between their spines, less their thickness); below 0 they overlap. */
  const gap = (a: Ruminant, b: Ruminant) => {
    const o = ruminantAsOther(a);
    const p = ruminantAsOther(b);
    const ends = (q: typeof o) => {
      const l = q.half * 0.7;
      return [
        q.x + Math.cos(q.heading) * l,
        q.z - Math.sin(q.heading) * l,
        q.x - Math.cos(q.heading) * l,
        q.z + Math.sin(q.heading) * l,
      ] as const;
    };
    const [ax, az, bx, bz] = ends(o);
    const [cx, cz, dx, dz] = ends(p);
    let best = Infinity;
    for (let i = 0; i <= 10; i++)
      for (let j = 0; j <= 10; j++) {
        const s = i / 10;
        const t = j / 10;
        best = Math.min(
          best,
          Math.hypot(
            ax + (bx - ax) * s - (cx + (dx - cx) * t),
            az + (bz - az) * s - (cz + (dz - cz) * t),
          ),
        );
      }
    return best - (o.half + p.half) * 0.32;
  };

  it('a herd about the yard, running and fighting, never walks through one another', () => {
    const all = [
      beast('cow', 'cow', 20, 0, 0),
      beast('goat', 'a', 21, 1.5, 0, 'male'),
      beast('goat', 'b', 22, -1.5, 0.5, 'male'),
      beast('goat', 'c', 23, 0, 1.5),
      beast('goat', 'd', 24, 0.5, -1.5),
    ];
    for (const a of all) a.rumen = 0.2;
    const world = yard({ browse: [] });
    let worst = Infinity;
    run(all, world, 240, () => {
      for (let i = 0; i < all.length; i++)
        for (let j = i + 1; j < all.length; j++) {
          const a = all[i];
          const b = all[j];
          if (a && b) worst = Math.min(worst, gap(a, b));
        }
    });
    expect(worst).toBeGreaterThan(-0.06);
  });

  it('fighting goats meet horn to horn, their bodies a neck apart', () => {
    const a = beast('goat', 'a', 14, 0, 0, 'male');
    const b = beast('goat', 'b', 15, 1.2, 0, 'male');
    a.rank = 0.7;
    b.rank = 0.4;
    a.rumen = b.rumen = 0.2;
    const world = yard({ browse: [] });
    let closest = Infinity;
    let fought = false;
    run([a, b], world, 60, () => {
      if (a.pose === 'clash' || a.pose === 'push') {
        fought = true;
        closest = Math.min(closest, Math.hypot(a.x - b.x, a.z - b.z));
      }
    });
    expect(fought).toBe(true);
    const half = ruminantAsOther(a).half;
    expect(closest).toBeGreaterThan(half * 2);
  });
});

describe('grass', () => {
  it('put on the road, a cow walks onto the grass to graze, and grazes only there', () => {
    const cow = beast('cow', 'cow', 25, 0, -3);
    cow.rumen = 0.1;
    const world = yard({ grass: (_x, z) => z > 0, posts: [] });
    let grazedOff = false;
    let grazedOn = false;
    run([cow], world, 200, () => {
      if (cow.pose === 'graze' && cow.activity === 'graze') {
        if (cow.z > 0) grazedOn = true;
        else grazedOff = true;
      }
    });
    expect(grazedOn).toBe(true);
    expect(grazedOff).toBe(false);
  });
});

describe('at a bush', () => {
  it('browses at the edge of the leaves, up on its hind legs only in short spells', () => {
    const goat = beast('goat', 'goat', 26, 3, 1);
    goat.rumen = 0.1;
    const bush = { x: 4, z: 4, y: 0.9, radius: 0.55 };
    const world = yard({ browse: [bush], posts: [] });
    let browsing = 0;
    let up = 0;
    let longest = 0;
    let since = 0;
    let nearest = Infinity;
    run([goat], world, 300, () => {
      if (goat.activity !== 'browse' || goat.target) return;
      browsing++;
      nearest = Math.min(nearest, Math.hypot(goat.x - bush.x, goat.z - bush.z));
      if (goat.pose === 'rearBrowse') {
        up++;
        since++;
        longest = Math.max(longest, since);
      } else since = 0;
    });
    expect(browsing).toBeGreaterThan(200);
    expect(up).toBeGreaterThan(0);
    expect(up / browsing).toBeLessThan(0.35);
    expect(longest / 20).toBeLessThan(5.5);
    expect(nearest).toBeGreaterThan(bush.radius);
  });
});

describe('a kid on its mother', () => {
  it('is up on her back only while she lies under it, and gets down when she rises', () => {
    const doe = beast('goat', 'doe', 27, 0, 0);
    doe.rumen = 1;
    doe.activity = 'ruminate';
    doe.pose = 'lie';
    doe.until = 120;
    const kid = beast('goat', 'kid', 28, 0.5, 0);
    kid.age = 0.08;
    kid.mother = 'doe';
    kid.thirst = 0;
    kid.tired = 0;
    const world = yard({ browse: [], posts: [] });
    let climbed = 0;
    let stray = 0;
    run([doe, kid], world, 240, (w) => {
      // She chews the cud lying down for two minutes, then gets up to graze.
      if (w.clock < 120) {
        doe.pose = 'lie';
        doe.rumen = 1;
        if (kid.activity !== 'play' && kid.activity !== 'suckle') {
          kid.activity = 'play';
          kid.until = w.clock + 30;
        }
      }
      if (kid.pose !== 'climb') return;
      climbed++;
      if (
        doe.pose !== 'lie' ||
        Math.hypot(doe.x - kid.x, doe.z - kid.z) > 0.4 * doe.look.size
      )
        stray++;
    });
    expect(climbed).toBeGreaterThan(0);
    expect(stray).toBeLessThanOrEqual(2);
  });
});

describe('a fight in step', () => {
  it('the two rear, clash and shove together: neither shoves at one that is up on its hind legs', () => {
    const a = beast('goat', 'a', 14, 0, 0, 'male');
    const b = beast('goat', 'b', 15, 1.2, 0, 'male');
    a.rank = 0.7;
    b.rank = 0.4;
    a.rumen = b.rumen = 0.2;
    const world = yard({ browse: [] });
    let together = 0;
    let apart = 0;
    run([a, b], world, 60, () => {
      if (a.activity !== 'fight' || b.activity !== 'fight') return;
      const poses = [a.pose, b.pose].sort().join();
      if (poses === 'push,rear') apart++;
      else together++;
    });
    expect(together).toBeGreaterThan(50);
    expect(apart / (together + apart)).toBeLessThan(0.05);
  });
});
