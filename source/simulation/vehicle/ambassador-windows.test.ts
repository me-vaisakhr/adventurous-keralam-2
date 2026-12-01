import { describe, expect, it } from 'vitest';
import { light } from '../fire.js';
import { burntAway, VEHICLE_FUELS } from '../vehicle-fire.js';
import {
  mk4CabinAir,
  mk4CabinOpen,
  mk4PaneOpening,
} from './ambassador-windows.js';
import {
  IDLE_INPUT,
  newAmbassador,
  stepAmbassador,
  type Ambassador,
  type AmbassadorInput,
  type AmbassadorWorld,
} from './ambassador.js';
import { freshMk4Fire, stepMk4Fire, type Mk4Fire } from './ambassador-fire.js';
import { newAmbassadorParts, setPart } from './ambassador-parts.js';
import { withPart, type Parts } from './parts.js';
import type { AmbassadorPart } from './specs/ambassador-mk4.js';
import { AMBASSADOR_MK4_WINDOWS } from './specs/ambassador-mk4-glass.js';
import { winderTurns } from './windows.js';

const WORLD: AmbassadorWorld = {
  groundAt: () => 'tar',
  wetness: 0,
  rain: 0,
  air: 28,
  obstacles: [],
};
const parked = () => newAmbassador({ x: 0, z: 0, heading: 0 });

/** The car stepped for `seconds` with this input (the key off unless given). */
function run(
  car: Ambassador,
  seconds: number,
  input: Partial<AmbassadorInput>,
  world: Partial<AmbassadorWorld> = {},
): Ambassador {
  let next = car;
  for (let t = 0; t < seconds - 1e-9; t += 0.05)
    next = stepAmbassador(next, { ...IDLE_INPUT, ...input }, 0.05, {
      ...WORLD,
      ...world,
    });
  return next;
}

describe('the Mark 4’s winding windows', () => {
  it('starts with every window and quarter-light shut, and the seats dry', () => {
    const car = parked();
    expect(Object.values(car.windows).every((share) => share === 0)).toBe(true);
    expect(car.cabinWet).toBe(0);
  });

  it('winds the driver’s window down in about three seconds with the key off, and it stays where it is left', () => {
    const car = parked();
    expect(IDLE_INPUT.key).toBe('off');
    const half = run(car, 1.45, { windows: { 'window-front-right': 1 } });
    expect(half.windows['window-front-right']).toBeGreaterThan(0.45);
    expect(half.windows['window-front-right']).toBeLessThan(0.55);
    // Three and a half turns of the winder for the whole drop: about 1.7 so far.
    expect(
      winderTurns(
        AMBASSADOR_MK4_WINDOWS,
        'window-front-right',
        half.windows['window-front-right'],
      ),
    ).toBeCloseTo(1.75, 0);
    const down = run(half, 2, { windows: { 'window-front-right': 1 } });
    expect(down.windows['window-front-right']).toBe(1);
    // Let go of the winder: it holds the glass there.
    const left = run(down, 2, {});
    expect(left.windows['window-front-right']).toBe(1);
    expect(left.windows['window-front-left']).toBe(0);
  });

  it('stops a rear door’s pane just short of fully down (the wheel arch), and swings a quarter-light open', () => {
    const car = run(parked(), 6, {
      windows: { 'window-rear-left': 1, 'quarter-front-left': 1 },
    });
    expect(car.windows['window-rear-left']).toBe(0.95);
    expect(car.windows['quarter-front-left']).toBe(1);
  });

  it('counts a pane broken out or gone with its side’s glass as open', () => {
    const car = parked();
    expect(mk4PaneOpening(car, 'window-rear-right')).toBe(0);
    const smashed = setPart(car, 'glass-right', { fitted: false });
    expect(mk4PaneOpening(smashed, 'window-rear-right')).toBe(1);
    expect(mk4PaneOpening(smashed, 'quarter-front-right')).toBe(1);
    expect(mk4PaneOpening(smashed, 'window-front-left')).toBe(0);
    expect(mk4CabinOpen(smashed)).toBeGreaterThan(mk4CabinOpen(car) + 0.5);
  });
});

describe('rain into the Mark 4’s cabin', () => {
  const rainy = { rain: 1, wetness: 1, wind: 2 };

  it('keeps the seats dry with everything shut, and wets them through an open window', () => {
    const shut = run(parked(), 120, {}, rainy);
    expect(shut.cabinWet).toBe(0);
    const open = run(
      parked(),
      120,
      { windows: { 'window-front-right': 1, 'window-rear-right': 1 } },
      rainy,
    );
    expect(open.cabinWet).toBeGreaterThan(0);
    // An open door lets more in than a window.
    const door = run(
      parked(),
      120,
      { open: { ...IDLE_INPUT.open, 'door-rear-left': true } },
      rainy,
    );
    expect(door.cabinWet).toBeGreaterThan(open.cabinWet);
    // The windscreen gone too.
    const noScreen = run(
      setPart(parked(), 'glass-front', { fitted: false }),
      120,
      {},
      rainy,
    );
    expect(noScreen.cabinWet).toBeGreaterThan(0);
  });
});

describe('a fire in the Mark 4’s cabin and its windows', () => {
  it('opens the cabin to the air by its windows, doors and missing glass', () => {
    const car = parked();
    expect(mk4CabinAir(car)).toBe(0);
    const twoDown = {
      ...car,
      windows: {
        ...car.windows,
        'window-front-right': 1,
        'window-front-left': 1,
      },
    };
    expect(mk4CabinAir(twoDown)).toBe(1);
    expect(
      mk4CabinAir({
        ...car,
        windows: { ...car.windows, 'quarter-front-right': 1 },
      }),
    ).toBeGreaterThan(0);
    expect(
      mk4CabinAir({
        ...car,
        windows: { ...car.windows, 'quarter-front-right': 1 },
      }),
    ).toBeLessThan(0.2);
  });

  it('burns faster with the windows down than shut up: a shut saloon starves its own fire', () => {
    /** The seats alight (a match on the back seat), the engine off, stepped for `seconds`. */
    const burn = (cabinAir: number, seconds: number) => {
      let fire: Mk4Fire = freshMk4Fire(30);
      let parts: Parts<AmbassadorPart> = newAmbassadorParts();
      fire = {
        ...fire,
        burning: {
          ...fire.burning,
          parts: {
            ...fire.burning.parts,
            seats: light(fire.burning.parts.seats, VEHICLE_FUELS.seats),
          },
        },
      };
      for (let t = 0; t < seconds; t += 0.1) {
        const step = stepMk4Fire(fire, {
          seconds: 0.1,
          air: 30,
          wind: 0,
          rain: 0,
          speed: 0,
          turning: false,
          running: false,
          rpm: 0,
          load: 0,
          parts,
          oil: 1,
          petrol: 30,
          charge: 31,
          live: { lamps: false, horn: false, wipers: false },
          cabinAir,
        });
        fire = step.fire;
        parts = step.parts;
      }
      return burntAway(fire.burning, 'seats');
    };
    const shut = burn(0, 120);
    const open = burn(1, 120);
    expect(open).toBeGreaterThan(0);
    expect(shut).toBeLessThan(open * 0.6);
  });

  it('feeds the cabin fire through the windows the heat breaks out (they count as open)', () => {
    const car = parked();
    const broken = {
      ...car,
      parts: withPart<AmbassadorPart>(
        withPart<AmbassadorPart>(car.parts, 'glass-left', { fitted: false }),
        'glass-right',
        { fitted: false },
      ),
    };
    expect(mk4CabinAir(broken)).toBe(1);
  });
});
