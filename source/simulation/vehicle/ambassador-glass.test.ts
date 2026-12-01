import { describe, expect, it, beforeAll } from 'vitest';
import {
  contactForTests,
  rapierForTests,
} from '../contact/rapier.test-support.js';
import { collide, crashRandom, type Collision } from '../crash.js';
import type { Obstacle } from './obstacles.js';
import {
  IDLE_INPUT,
  newAmbassador,
  stepAmbassador,
  type Ambassador,
  type AmbassadorInput,
} from './ambassador.js';
import { ambassadorCrashBody } from './ambassador-crash.js';
import {
  fitMk4Windscreen,
  mk4GlassAfterCrash,
  mk4GlassAfterRoll,
  mk4GlassStruck,
  mk4PaneOut,
  setMk4Glass,
  wholeMk4Glass,
} from './ambassador-glass.js';
import { bodyHealth, setPart, withGlass } from './ambassador-parts.js';
import { mk4CabinOpen, mk4PaneOpening } from './ambassador-windows.js';
import {
  AMBASSADOR_MK4,
  AMBASSADOR_MK4_SEATS,
} from './specs/ambassador-mk4.js';
import { MK4_GLASS_PANES } from './specs/ambassador-mk4-glass.js';

/** The car set going toward +z at `kmh`, the engine running in third, the foot off: it coasts into whatever is there. */
// Its blows resolved by the contact world (contact/world.ts), each world a fresh one.
beforeAll(rapierForTests);

function crashInto(
  obstacle: Obstacle,
  kmh: number,
  seats: readonly boolean[] = [true, false, false, false],
  start: (car: Ambassador) => Ambassador = (car) => car,
  seen: string[] = [],
): Ambassador {
  const base = start(newAmbassador({ x: 0, z: 0, heading: -Math.PI / 2 }));
  const speed = kmh / 3.6;
  let car: Ambassador = {
    ...base,
    speed,
    wheelSpin: speed / AMBASSADOR_MK4.wheelRadius,
    power: {
      ...base.power,
      phase: 'running',
      engineSpin: 230,
      runningFor: 1,
      gear: '3',
    },
  };
  const input: AmbassadorInput = {
    ...IDLE_INPUT,
    key: 'on',
    handbrake: false,
    seats,
  };
  const world = {
    groundAt: () => 'tar' as const,
    wetness: 0,
    rain: 0,
    air: 28,
    obstacles: [obstacle],
    contact: contactForTests('car'),
  };
  for (let t = 0; t < 3; t += 1 / 30) {
    car = stepAmbassador(car, input, 1 / 30, world);
    seen.push(...car.events);
  }
  return car;
}

/** A wall across the road this far ahead of the car's middle. */
const wallAhead = (z: number): Obstacle => ({
  kind: 'wall',
  box: { minX: -4, maxX: 4, minZ: z, maxZ: z + 0.3 },
});
const conditions = (car: Ambassador) =>
  Object.fromEntries(
    MK4_GLASS_PANES.filter(
      (pane) => car.damage.glass[pane].condition !== 'intact',
    ).map((pane) => [pane, car.damage.glass[pane].condition]),
  );

describe('the Mark 4’s glass in a crash', () => {
  it('a low bump into a wall breaks nothing', () => {
    // The bumper's face 2.23 m ahead of the middle: the wall half a metre beyond it, met at about 6 km/h.
    const car = crashInto(wallAhead(2.8), 6);
    expect(car.crashes).toBe(1);
    expect(conditions(car)).toEqual({});
    expect(car.broken).toEqual([]);
  });

  it('a head-on into a wall at about 30 km/h crazes the toughened windscreen where the driver’s head strikes it and breaks the headlamps’ lenses', () => {
    const seen: string[] = [];
    const car = crashInto(wallAhead(4), 30, undefined, undefined, seen);
    const glass = car.damage.glass;
    expect(glass.windscreen.condition).toBe('crazed');
    // The driver sits on the right: seen from in front, the pane's left half.
    expect(glass.windscreen.at.u).toBeLessThan(0.5);
    expect(glass.windscreen.from).toBe('inside');
    expect(glass['headlamp-left'].condition).toBe('shattered');
    expect(glass['headlamp-right'].condition).toBe('shattered');
    // The side and back glass is untouched at this speed.
    for (const pane of [
      'window-front-left',
      'window-rear-left',
      'window-rear-right',
      'rear-window',
    ] as const)
      expect(glass[pane].condition).toBe('intact');
    // The crazed screen is still in its frame: it keeps the rain out, but there is no seeing through it.
    expect(car.parts['glass-front'].fitted).toBe(true);
    expect(seen).toContain('glass-crazed:windscreen');
  });

  it('a laminated windscreen fitted instead stars into a bullseye in front of the head that struck it, and stays', () => {
    const car = crashInto(wallAhead(4), 30, [true, true, false, false], (c) =>
      withGlass(c, fitMk4Windscreen(c.damage.glass, 'laminated')),
    );
    const screen = car.damage.glass.windscreen;
    expect(screen.kind).toBe('laminated');
    expect(screen.condition).toBe('cracked');
    expect(screen.pattern).toBe('bullseye');
    expect(mk4PaneOut(car, 'windscreen')).toBe(false);
  });

  it('at 50 km/h the front’s crush racks the windscreen out of the driver’s sight and can break a front door’s glass', () => {
    const car = crashInto(wallAhead(4), 50, [true, true, false, false]);
    const glass = car.damage.glass;
    expect(['crazed', 'shattered']).toContain(glass.windscreen.condition);
    const doors = [glass['window-front-left'], glass['window-front-right']];
    expect(doors.some((door) => door.condition === 'shattered')).toBe(true);
    // The rear doors are not reached.
    expect(glass['window-rear-left'].condition).toBe('intact');
    expect(glass['window-rear-right'].condition).toBe('intact');
  });

  it('a lamp struck by a post breaks its own lens and leaves the other', () => {
    // A post in line with the left headlamp (the car's left is +x heading +z... measured: the left lamp at x = 0.6).
    const left = crashInto({ kind: 'post', x: 0.6, z: 3, radius: 0.08 }, 15);
    const glass = left.damage.glass;
    const struck = (['headlamp-left', 'headlamp-right'] as const).filter(
      (lamp) => glass[lamp].condition === 'shattered',
    );
    expect(struck).toHaveLength(1);
    const other =
      struck[0] === 'headlamp-left' ? 'headlamp-right' : 'headlamp-left';
    expect(['intact', 'cracked']).toContain(glass[other].condition);
    // The lens and its lamp go together.
    expect(left.parts[struck[0] ?? 'headlamp-left'].fitted).toBe(false);
  });

  it('a side hit shatters that side’s door glass out, crumbs and all, and leaves the far side whole', () => {
    const car = newAmbassador({ x: 0, z: 0, heading: 0 });
    // Struck on the right door by another car at 30 km/h.
    const blow: Collision = {
      speed: 30 / 3.6,
      along: -0.1,
      across: 0.8,
      height: 0.6,
      into: { along: 0, across: -1 },
      with: 'vehicle',
      otherMass: 1200,
      width: 1.6,
      tall: true,
    };
    const random = crashRandom(3);
    const seats = AMBASSADOR_MK4_SEATS.slice(0, 1);
    const outcome = collide(
      ambassadorCrashBody(car, 1300),
      blow,
      seats,
      random,
    );
    const glass = mk4GlassAfterCrash(
      car.damage.glass,
      blow,
      outcome,
      seats,
      random,
    );
    expect(glass['window-front-right'].condition).toBe('shattered');
    expect(glass['window-rear-right'].condition).toBe('shattered');
    expect(glass['window-front-left'].condition).toBe('intact');
    expect(glass['window-rear-left'].condition).toBe('intact');
    const after = withGlass(car, glass);
    expect(mk4PaneOpening(after, 'window-front-right')).toBe(1);
    expect(mk4CabinOpen(after)).toBeGreaterThan(mk4CabinOpen(car));
    // The cabin is now open to being thrown out of.
    expect(bodyHealth(after).open).toBe(true);
    expect(bodyHealth(car).open).toBe(false);
  });

  it('a person on foot struck at 25 km/h is carried onto the bonnet; their head crazes the windscreen low down, from outside', () => {
    const car = crashInto({ kind: 'person', x: 0, z: 3, radius: 0.25 }, 25);
    const screen = car.damage.glass.windscreen;
    expect(screen.condition).toBe('crazed');
    expect(screen.from).toBe('outside');
    expect(screen.at.v).toBeLessThan(0.5);
  });

  it('a crazed windscreen falls in at the next jolt, or rolling over', () => {
    const crazed = setMk4Glass(wholeMk4Glass(), 'windscreen', 'crazed');
    const rolled = mk4GlassAfterRoll(crazed, { side: 1, speed: 5 }, () => 0.5);
    expect(rolled.windscreen.condition).toBe('shattered');
    // Rolled onto its right side, that side's door glass is crushed out, the far side's stays.
    expect(rolled['window-front-right'].condition).toBe('shattered');
    expect(rolled['window-front-left'].condition).toBe('intact');
    // A hard landing from a jump only twists the big panes at a real drop.
    const landed = mk4GlassAfterRoll(wholeMk4Glass(), { drop: 2 }, () => 0.5);
    expect(landed).toEqual(wholeMk4Glass());
  });
});

describe('things striking the Mark 4’s glass', () => {
  it('a laterite chip thrown up by a lorry shatters the toughened windscreen, but only chips a laminated one', () => {
    const chip = {
      energy: 5,
      sharp: 1,
      at: { u: 0.6, v: 0.5 },
      from: 'outside' as const,
    };
    const toughened = mk4GlassStruck(
      wholeMk4Glass(),
      'windscreen',
      chip,
      () => 0.5,
    );
    expect(toughened.windscreen.condition).toBe('crazed');
    const laminated = mk4GlassStruck(
      wholeMk4Glass('laminated'),
      'windscreen',
      { ...chip, energy: 1 },
      () => 0.5,
    );
    expect(laminated.windscreen.condition).toBe('chipped');
  });

  it('a falling coconut through the rear window: toughened, it crazes in its rubber', () => {
    const coconut = {
      energy: 1.5 * 9.8 * 10,
      sharp: 0.1,
      at: { u: 0.5, v: 0.7 },
      from: 'outside' as const,
    };
    const glass = mk4GlassStruck(
      wholeMk4Glass(),
      'rear-window',
      coconut,
      () => 0.5,
    );
    expect(glass['rear-window'].condition).toBe('crazed');
  });
});

describe('the Workshop and the glass parts', () => {
  it('sets any pane to any state its kind allows, and replaces it', () => {
    const car = newAmbassador({ x: 0, z: 0, heading: 0 });
    const out = withGlass(
      car,
      setMk4Glass(car.damage.glass, 'window-front-left', 'shattered'),
    );
    expect(mk4PaneOut(out, 'window-front-left')).toBe(true);
    expect(mk4PaneOpening(out, 'window-front-left')).toBe(1);
    const back = withGlass(
      out,
      setMk4Glass(out.damage.glass, 'window-front-left', 'intact'),
    );
    expect(mk4PaneOut(back, 'window-front-left')).toBe(false);
    // A mirror cracks; a toughened pane asked to crack crazes instead.
    expect(
      setMk4Glass(car.damage.glass, 'mirror-right', 'cracked')['mirror-right']
        .condition,
    ).toBe('cracked');
    expect(
      setMk4Glass(car.damage.glass, 'rear-window', 'cracked')['rear-window']
        .condition,
    ).toBe('crazed');
  });

  it('a glass part taken off removes its panes; fitted new, they are whole again; the part follows its panes', () => {
    const car = newAmbassador({ x: 0, z: 0, heading: 0 });
    const off = setPart(car, 'glass-left', { fitted: false });
    expect(off.damage.glass['window-front-left'].condition).toBe('missing');
    expect(off.damage.glass['quarter-front-left'].condition).toBe('missing');
    expect(off.damage.glass['window-front-right'].condition).toBe('intact');
    const on = setPart(off, 'glass-left', { fitted: true, condition: 1 });
    expect(on.damage.glass['window-front-left'].condition).toBe('intact');
    expect(on.parts['glass-left'].fitted).toBe(true);
    // Every pane of a side out: its part is gone.
    let glass = car.damage.glass;
    for (const pane of [
      'window-front-right',
      'window-rear-right',
      'quarter-front-right',
      'pane-rear-right',
    ] as const)
      glass = setMk4Glass(glass, pane, 'shattered');
    expect(withGlass(car, glass).parts['glass-right'].fitted).toBe(false);
    // A headlamp refitted gets a whole lens.
    const smashed = withGlass(
      car,
      setMk4Glass(car.damage.glass, 'headlamp-left', 'shattered'),
    );
    expect(smashed.parts['headlamp-left'].fitted).toBe(false);
    const lit = setPart(smashed, 'headlamp-left', {
      fitted: true,
      condition: 1,
    });
    expect(lit.damage.glass['headlamp-left'].condition).toBe('intact');
  });

  it('keeps the glass through every frame’s refresh of the damage record', () => {
    const car = withGlass(
      newAmbassador({ x: 0, z: 0, heading: 0 }),
      setMk4Glass(wholeMk4Glass(), 'windscreen', 'crazed'),
    );
    const later = stepAmbassador(car, IDLE_INPUT, 0.1, {
      groundAt: () => 'tar',
      wetness: 0,
      rain: 0,
      air: 28,
      obstacles: [],
    });
    expect(later.damage.glass.windscreen.condition).toBe('crazed');
  });
});
