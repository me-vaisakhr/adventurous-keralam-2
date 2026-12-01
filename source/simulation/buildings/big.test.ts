import { describe, expect, it } from 'vitest';
import { checkBuilding, sound } from './checks.js';
import { layoutBuilding } from './layout.js';
import { CINEMA, COIR_SHED, RICE_MILL, TILE_FACTORY } from './presets.js';

describe('cinema', () => {
  const layout = layoutBuilding(CINEMA);

  it('is sound, with bench class and chair class rows facing the screen', () => {
    expect(sound(checkBuilding(layout))).toBe(true);
    expect(layout.seats.length).toBeGreaterThan(150);
    for (const seat of layout.seats)
      expect(seat.facing).toEqual({ x: 0, z: -1 });
    expect(layout.sockets.filter((s) => s.kind === 'serve')).toHaveLength(2);
  });

  it('reaches the projection booth by a stair of 15–20 cm risers to its floor, through a door that opens', () => {
    const stair = layout.flights.find((f) => f.id === 'booth-stair');
    const floor = layout.boxes.find((b) => b.name === 'booth-floor');
    expect(stair?.top).toBeCloseTo(floor?.maxY ?? 0, 6);
    expect(stair?.rise).toBeGreaterThanOrEqual(0.15);
    expect(stair?.rise).toBeLessThanOrEqual(0.2);
    const door = layout.leaves.find((l) => l.id === 'booth-door-leaf');
    expect(
      ((door?.rest ?? 0) * Math.abs(door?.turn ?? 0) * 180) / Math.PI,
    ).toBeGreaterThanOrEqual(80);
  });

  it('refuses a booth lower than the entrance doors, and an exit behind its stair', () => {
    expect(() =>
      layoutBuilding({
        ...CINEMA,
        booth: { depth: 3, floor: 2, stair: 'left' },
      }),
    ).toThrow(/lower than the front openings/);
    expect(() =>
      layoutBuilding({
        ...CINEMA,
        openings: [...CINEMA.openings, { face: 'left', kind: 'door', at: 8 }],
      }),
    ).toThrow(/stair/);
  });
});

describe('factories', () => {
  it('carries an open side on pillars no more than 5 m apart', () => {
    const layout = layoutBuilding(TILE_FACTORY);
    const xs = layout.boxes
      .filter((b) => b.part === 'pillar' && b.maxZ > layout.half.z - 0.01)
      .map((b) => (b.minX + b.maxX) / 2)
      .sort((a, b) => a - b);
    for (let i = 1; i < xs.length; i++)
      expect((xs[i] ?? 0) - (xs[i - 1] ?? 0)).toBeLessThanOrEqual(5 + 1e-9);
    expect(xs.length).toBeGreaterThanOrEqual(5);
  });

  it('stands the chimney outside, and refuses it under the roof', () => {
    const layout = layoutBuilding(TILE_FACTORY);
    const chimney = layout.boxes.filter((b) => b.name.startsWith('chimney'));
    expect(Math.max(...chimney.map((b) => b.maxY))).toBeCloseTo(18, 6);
    expect(() =>
      layoutBuilding({
        ...TILE_FACTORY,
        fixtures: [{ kind: 'chimney', x: 6.5, z: -5.5, facing: 'front' }],
      }),
    ).toThrow(/outside/);
  });

  it('gives the rice mill engine and huller turning wheels, and the coir shed three ratts', () => {
    const mill = layoutBuilding(RICE_MILL);
    const wheels = mill.sockets.filter((s) => s.kind === 'machine' && s.wheel);
    expect(wheels).toHaveLength(2);
    for (const w of wheels)
      expect(
        Math.hypot(w.wheel?.axis.x ?? 0, w.wheel?.axis.z ?? 0),
      ).toBeCloseTo(1, 6);
    const coir = layoutBuilding(COIR_SHED);
    expect(coir.sockets.filter((s) => s.kind === 'machine')).toHaveLength(3);
    expect(coir.signs).toHaveLength(1);
  });
});
