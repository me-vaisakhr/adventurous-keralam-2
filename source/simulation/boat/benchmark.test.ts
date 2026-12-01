import { describe, expect, it } from 'vitest';
import { newBoat, stepBoat } from './boat.js';
import { boatmanCommand } from './boatman.js';
import { HULLS } from './hull.js';
import type { LoadItem } from './load.js';
import { riverWater } from './water.js';

describe('boat cost', () => {
  it('steps a loaded ferry with its boatman well inside the vehicle budget (0.5 ms a frame)', () => {
    const river = riverWater({
      width: 40,
      depth: 4,
      speed: 1,
      bank: 0.3,
      bankTop: 2,
    });
    const boat = newBoat(
      HULLS.ferry,
      { x: 0, z: -12, yaw: Math.PI / 2 },
      river,
    );
    const load: LoadItem[] = Array.from({ length: 12 }, (_, i) => ({
      id: `${i}`,
      kind: 'person' as const,
      mass: 55,
      x: -2.7 + (i % 6) * 1.1,
      y: 0.7,
      z: i < 6 ? -0.35 : 0.35,
    }));
    const cmd = { push: 0, side: 0 };
    const landing = { x: 0, z: 18.5 };
    for (let f = 0; f < 120; f += 1) {
      boatmanCommand(boat, landing, river, cmd);
      stepBoat(boat, load, river, cmd, 1 / 60);
    }
    const times: number[] = [];
    for (let f = 0; f < 1200; f += 1) {
      const start = performance.now();
      boatmanCommand(boat, landing, river, cmd);
      stepBoat(boat, load, river, cmd, 1 / 60);
      times.push(performance.now() - start);
    }
    times.sort((a, b) => a - b);
    const median = times[600] ?? Infinity;
    const p95 = times[1140] ?? Infinity;
    console.info(
      `boat step (4 sub-steps a 1/60 s frame): median ${median.toFixed(4)} ms, p95 ${p95.toFixed(4)} ms`,
    );
    expect(median).toBeLessThan(0.5);
  });
});
