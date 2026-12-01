import { describe, expect, it } from 'vitest';
import { IDLE_BICYCLE, newBicycle, stepBicycle } from '../../../bicycle.js';
import { bigMapGround } from '../ground.js';
import { bicycleWorld, driveBicycle } from './bicycle.js';
import { course, offLine, planFrom } from './drive.test-support.js';

describe('a bot riding the roadster', () => {
  it('pedals up to the pace, freewheels at it, keeps its line round the bend, and stays up', () => {
    const { network, bot } = course();
    const rider = bot('bicycle');
    const ground = bigMapGround(network);
    let bike = {
      ...newBicycle(rider.x, rider.z, rider.heading),
      standDown: false,
    };
    const controls = { ...IDLE_BICYCLE };
    let pedalled = false;
    let freewheeled = false;
    let worst = 0;
    let fell = false;
    const SUB = 12;
    for (let k = 0; k < 600; k += 1) {
      const plan = planFrom(network, rider, bike);
      driveBicycle(bike, plan, controls);
      if (controls.cadence > 0) pedalled = true;
      if (k > 200 && controls.cadence === 0 && bike.speed > 2)
        freewheeled = true;
      for (let i = 0; i < SUB; i += 1) {
        const step = stepBicycle(
          bike,
          controls,
          bicycleWorld(ground, bike, 0),
          0.1 / SUB,
          () => 0.5,
        );
        bike = step.bike;
        if (step.events.some((e) => e.kind === 'fall')) fell = true;
      }
      if (k > 100 && rider.along < rider.route.length - 20)
        worst = Math.max(worst, offLine(rider, bike));
    }
    expect(fell).toBe(false);
    expect(pedalled).toBe(true);
    expect(freewheeled).toBe(true);
    expect(worst).toBeLessThan(0.8);
    expect(rider.along).toBeGreaterThan(160);
  });
});
