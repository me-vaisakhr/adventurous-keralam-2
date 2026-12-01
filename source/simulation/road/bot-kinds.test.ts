import { describe, expect, it } from 'vitest';
import { BOT_KINDS, type BotKind } from './bot.js';
import { buildNetwork } from './network.js';
import { newTraffic, stepTraffic } from './traffic.js';

/** A straight main road, 800 m. */
const network = buildNetwork({
  nodes: [
    { id: 'a', x: 0, z: 0, height: 0 },
    { id: 'b', x: 800, z: 0, height: 0 },
  ],
  roads: [{ id: 'r', name: 'Road', kind: 'main', from: 'a', to: 'b' }],
});

/** One bot alone on the road: its speed (km/h) after `seconds`. */
function speedAfter(kind: BotKind, seconds: number): number {
  const traffic = newTraffic(network, {
    bots: [
      { id: kind, kind, legs: [{ road: 'r', dir: 1 }], loop: false, along: 0 },
    ],
    walkers: [],
    cows: [],
  });
  for (let t = 0; t < seconds; t += 0.1) stepTraffic(traffic, 0.1);
  return (traffic.bots[0]?.speed ?? 0) * 3.6;
}

describe('motorbikes and lorries in traffic', () => {
  it('have the real bodies: a Bullet, a lorry', () => {
    expect(BOT_KINDS.motorbike.length).toBeCloseTo(2.1, 1);
    expect(BOT_KINDS.motorbike.width).toBeCloseTo(0.8, 1);
    expect(BOT_KINDS.lorry.length).toBeCloseTo(7.5, 1);
    expect(BOT_KINDS.lorry.width).toBeCloseTo(2.4, 1);
    expect(BOT_KINDS.lorry.slow).toBe(false);
  });

  it('a Bullet pulls away quicker than a lorry, and both keep to the road pace', () => {
    expect(speedAfter('motorbike', 4)).toBeGreaterThan(
      speedAfter('lorry', 4) + 10,
    );
    const bike = speedAfter('motorbike', 30);
    const lorry = speedAfter('lorry', 30);
    expect(bike).toBeGreaterThan(45);
    expect(bike).toBeLessThanOrEqual(51);
    expect(lorry).toBeGreaterThan(30);
    expect(lorry).toBeLessThanOrEqual(51);
  });
});
