import { describe, expect, it } from 'vitest';
import { WaveField, WAVES } from './wave-field.js';

const CELL = 0.125;
const SIZE = 64;
const DEPTH = 0.9;

const field = (flow = { x: 0, z: 0 }, depth = DEPTH) =>
  new WaveField({
    minX: 0,
    minZ: 0,
    columns: SIZE,
    rows: SIZE,
    cell: CELL,
    depth,
    flow,
  });

const energy = (waves: WaveField) =>
  waves.heights.reduce((sum, height) => sum + height * height, 0);

/** Where the ring's crest is along +x from the middle, in metres. */
function crest(waves: WaveField): number {
  const middle = SIZE / 2;
  let best = 0;
  let at = 0;
  for (let column = middle + 2; column < SIZE - 1; column += 1) {
    const height = Math.abs(waves.heights[middle * SIZE + column] ?? 0);
    if (height > best) {
      best = height;
      at = column;
    }
  }
  return (at - middle) * CELL;
}

describe('wave field', () => {
  it('sends a ring out at the speed shallow water allows', () => {
    const waves = field();
    const middle = (SIZE / 2) * CELL;
    waves.push(middle, middle, 0.05, 0.2);
    const steps = 30;
    for (let step = 0; step < steps; step += 1) waves.step();
    const seconds = steps * WAVES.step;
    const speed = Math.sqrt(WAVES.gravity * DEPTH);
    expect(crest(waves)).toBeCloseTo(speed * seconds, 0);
  });

  it('dies away, losing most of its energy in a few seconds', () => {
    const waves = field();
    waves.push(4, 4, 0.05, 0.2);
    waves.step();
    const start = energy(waves);
    for (let step = 0; step < 5 / WAVES.step; step += 1) waves.step();
    expect(energy(waves)).toBeLessThan(start * 0.05);
  });

  it('stays bounded at its banks: they reflect, nothing blows up', () => {
    const waves = field();
    waves.push(0.2, 4, 0.05, 0.2);
    for (let step = 0; step < 240; step += 1) waves.step();
    for (const height of waves.heights)
      expect(Math.abs(height)).toBeLessThan(0.05);
  });

  it('carries a bump downstream with the flow', () => {
    // Near-still water (a film), so rings hardly travel: only the flow moves it.
    const film = 0.001;
    const flow = { x: 0.25, z: 0 };
    const still = field({ x: 0, z: 0 }, film);
    const flowing = field(flow, film);
    for (const waves of [still, flowing]) waves.push(2, 4, 0.05, 0.4);
    const steps = 120;
    for (let step = 0; step < steps; step += 1) {
      still.step();
      flowing.step();
    }
    // The flowing field's middle of mass has moved +x by about flow·t.
    const centreX = (waves: WaveField) => {
      let sum = 0;
      let weight = 0;
      waves.heights.forEach((height, index) => {
        const w = height * height;
        sum += (index % SIZE) * CELL * w;
        weight += w;
      });
      return sum / weight;
    };
    expect(centreX(flowing) - centreX(still)).toBeCloseTo(
      flow.x * steps * WAVES.step,
      0,
    );
  });

  it('changes its flow without losing the surface', () => {
    const flow = { x: 0.25, z: 0.1 };
    const built = field(flow, 0.001);
    const changed = field({ x: 0, z: 0 }, 0.001);
    changed.setFlow(flow);
    for (const waves of [built, changed]) waves.push(2, 4, 0.05, 0.4);
    for (let step = 0; step < 60; step += 1) {
      built.step();
      changed.step();
    }
    expect(Array.from(changed.heights)).toEqual(Array.from(built.heights));
    expect(() => changed.setFlow({ x: 100, z: 0 })).toThrow('flow');
  });

  it('gives the same surface from the same pushes', () => {
    const a = field();
    const b = field();
    for (const waves of [a, b]) {
      waves.push(3, 3, 0.04, 0.3);
      for (let step = 0; step < 50; step += 1) waves.step();
    }
    expect(Array.from(a.heights)).toEqual(Array.from(b.heights));
  });

  it('reads heights between cells', () => {
    const waves = field();
    waves.push(4, 4, 0.05, 0.3);
    expect(waves.heightAt(4, 4)).toBeLessThan(0);
    expect(waves.heightAt(-10, -10)).toBe(0);
  });

  it('refuses a grid too coarse or too deep to step stably', () => {
    expect(
      () =>
        new WaveField({
          minX: 0,
          minZ: 0,
          columns: 8,
          rows: 8,
          cell: 0.01,
          depth: 10,
          flow: { x: 0, z: 0 },
        }),
    ).toThrow();
  });
});
