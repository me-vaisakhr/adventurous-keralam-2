import { describe, expect, it } from 'vitest';
import { setMk4Glass } from './ambassador-glass.js';
import { NO_DAMAGE } from './ambassador-parts.js';
import {
  IDLE_INPUT,
  newAmbassador,
  stepAmbassador,
  type Ambassador,
  type AmbassadorWorld,
} from './ambassador.js';
import { AMBASSADOR_MK4_SUSPENSION as SUSPENSION } from './specs/ambassador-mk4.js';
import { WHEELS } from './ambassador.js';

/** A Mark 4's hard landing breaks its glass; a crazed or badly cracked window will not wind. */
const WORLD: AmbassadorWorld = {
  groundAt: () => 'tar',
  wetness: 0,
  rain: 0,
  air: 28,
  obstacles: [],
};

/** The car in the air `height` m above its rest, falling at `speed` m/s, every wheel hanging unloaded. */
function falling(car: Ambassador, height: number, speed: number): Ambassador {
  const wheelLoads = { ...car.wheelLoads };
  for (const place of WHEELS) wheelLoads[place] = 0;
  return {
    ...car,
    suspension: {
      ...car.suspension,
      heave: car.suspension.heave + height,
      heaveV: -speed,
    },
    wheelLoads,
  };
}

/** Stepped until it is down and settled. */
function land(car: Ambassador): Ambassador {
  let next = car;
  for (let k = 0; k < 60; k += 1)
    next = stepAmbassador(next, IDLE_INPUT, 1 / 60, WORLD);
  return next;
}

const glassOf = (car: Ambassador) => car.damage.glass ?? NO_DAMAGE.glass;

describe('the Mark 4’s glass on a hard landing', () => {
  it('lands a small drop with its glass whole', () => {
    const car = land(
      falling(newAmbassador({ x: 0, z: 0, heading: 0 }), 0.12, 1.5),
    );
    expect(
      Object.values(glassOf(car)).every((pane) => pane.condition === 'intact'),
    ).toBe(true);
  });

  it('breaks the windscreen when it comes down from a jump falling 8 m/s', () => {
    const car = land(
      falling(newAmbassador({ x: 0, z: 0, heading: 0 }), 0.12, 8),
    );
    expect(glassOf(car).windscreen.condition).not.toBe('intact');
  });

  it('drops a crazed windscreen in at any jolt of a landing', () => {
    const start = newAmbassador({ x: 0, z: 0, heading: 0 });
    const crazed: Ambassador = {
      ...start,
      damage: {
        ...start.damage,
        glass: setMk4Glass(glassOf(start), 'windscreen', 'crazed'),
      },
    };
    // Past its droop, so every wheel hangs before it comes down.
    const car = land(
      falling(
        crazed,
        0.12 + (SUSPENSION.corners['front-left'].droop ?? 0.1),
        4,
      ),
    );
    expect(glassOf(car).windscreen.condition).toBe('shattered');
  });
});

describe('a broken window’s winder', () => {
  const start = newAmbassador({ x: 0, z: 0, heading: 0 });
  const withPane = (condition: 'crazed' | 'shattered'): Ambassador => {
    const glass = setMk4Glass(glassOf(start), 'window-front-right', condition);
    return { ...start, damage: { ...start.damage, glass } };
  };
  const wind = (car: Ambassador) => {
    let next = car;
    const events: string[] = [];
    for (let k = 0; k < 40; k += 1) {
      next = stepAmbassador(
        next,
        { ...IDLE_INPUT, windows: { 'window-front-right': 1 } },
        0.05,
        WORLD,
      );
      events.push(...next.events);
    }
    return { car: next, events };
  };

  it('will not wind a crazed pane, and says why', () => {
    const { car, events } = wind(withPane('crazed'));
    expect(car.windows['window-front-right']).toBe(0);
    expect(events).toContain('window-jammed');
  });

  it('winds the empty channel once the glass has shattered out', () => {
    expect(
      wind(withPane('shattered')).car.windows['window-front-right'],
    ).toBeGreaterThan(0.5);
  });

  it('winds a whole pane as before', () => {
    const { car, events } = wind(start);
    expect(car.windows['window-front-right']).toBeGreaterThan(0.5);
    expect(events).not.toContain('window-jammed');
  });
});
