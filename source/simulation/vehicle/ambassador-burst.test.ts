import { describe, expect, it } from 'vitest';
import {
  IDLE_INPUT,
  newAmbassador,
  stepAmbassador,
  type Ambassador,
} from './ambassador.js';
import { placeOnGround } from './ambassador-ground.js';

/**
 * A tyre bursting lowers its corner onto the rim; the road under it has not moved. A crash's blow that burst both
 * front tyres of a stalled Mark 4 sent it accelerating backward for most of a second and rolling back 1.8 m: the
 * springs took the corners' drop as ground falling away under the wheels, its fall as work done along the car, and
 * (until they caught up with it) as the front standing higher, a slope pulling it back.
 */
const world = {
  groundAt: () => 'tar' as const,
  wetness: 0,
  rain: 0,
  air: 28,
  obstacles: [],
  heightAt: () => 0,
};
const free = { ...IDLE_INPUT, handbrake: false };

function settled(): Ambassador {
  let car = placeOnGround(newAmbassador({ x: 0, z: 0, heading: 0 }), world);
  for (let i = 0; i < 30; i++) car = stepAmbassador(car, free, 1 / 60, world);
  return car;
}

const burst = (car: Ambassador): Ambassador => ({
  ...car,
  tyres: {
    ...car.tyres,
    'front-left': { ...car.tyres['front-left'], kPa: 0, leak: 'burst' },
    'front-right': { ...car.tyres['front-right'], kPa: 0, leak: 'burst' },
  },
});

describe('the Mark 4’s front tyres bursting', () => {
  it('drops its nose onto the rims without moving it, stalled and off the handbrake', () => {
    let car = burst(settled());
    let fastest = 0;
    let knocked = false;
    for (let i = 0; i < 120; i++) {
      car = stepAmbassador(car, free, 1 / 60, world);
      fastest = Math.max(fastest, Math.abs(car.speed));
      knocked ||= car.events.some((e) => e.startsWith('hit-bank'));
    }
    expect(fastest).toBeLessThan(0.02);
    expect(Math.hypot(car.x, car.z)).toBeLessThan(0.01);
    expect(knocked).toBe(false);
    // Nose down on its rims.
    expect(car.suspension.pitch).toBeLessThan(-0.02);
  });

  it('rolling back slowly, never speeds up, and stops sooner than on good tyres', () => {
    const rollBack = (flat: boolean) => {
      const start = settled();
      let car = flat ? burst(start) : start;
      car = { ...car, speed: -0.4, wheelSpin: -0.4 / 0.3 };
      let fastest = 0;
      for (let i = 0; i < 240; i++) {
        car = stepAmbassador(car, free, 1 / 60, world);
        fastest = Math.max(fastest, Math.abs(car.speed));
      }
      return { fastest, back: -car.x };
    };
    const flat = rollBack(true);
    const good = rollBack(false);
    expect(flat.fastest).toBeLessThanOrEqual(0.41);
    expect(flat.back).toBeLessThan(good.back);
  });
});
