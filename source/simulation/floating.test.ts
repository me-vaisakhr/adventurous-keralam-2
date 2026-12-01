import { describe, expect, it } from 'vitest';
import { COCONUT } from './plants.js';
import {
  capVolume,
  draught,
  FLOAT,
  segmentArea,
  stepFloat,
  type Ball,
  type Basin,
  type Currents,
  type FloatState,
} from './floating.js';

const NUT: Ball = { mass: COCONUT.nutMassKg, radius: COCONUT.nutDiameterM / 2 };
const POND: Basin = {
  surface: -0.3,
  floor: -1,
  minX: 0,
  maxX: 7,
  minZ: 0,
  maxZ: 6,
};
const CALM: Currents = { drift: { x: 0, z: 0 }, wind: { x: 0, z: 0 } };

function run(
  state: FloatState,
  seconds: number,
  currents: Currents = CALM,
  ball = NUT,
) {
  let now = state;
  let entered: number | undefined;
  let lowest = state.y;
  for (let t = 0; t < seconds; t += 1 / 60) {
    const next = stepFloat(now, ball, POND, currents, 1 / 60);
    now = next.state;
    entered ??= next.entered;
    lowest = Math.min(lowest, now.y);
  }
  return { state: now, entered, lowest };
}

describe('floating ball', () => {
  it('measures a ball’s wetted volume and side area', () => {
    const r = 0.1;
    expect(capVolume(r, 2 * r)).toBeCloseTo((4 / 3) * Math.PI * r ** 3, 10);
    expect(capVolume(r, r)).toBeCloseTo((2 / 3) * Math.PI * r ** 3, 10);
    expect(segmentArea(r, r)).toBeCloseTo((Math.PI * r * r) / 2, 10);
    expect(capVolume(r, -1)).toBe(0);
  });
  it('floats a ripe coconut high, at the depth where its displaced water weighs as much as it', () => {
    const depth = draught(NUT);
    expect(capVolume(NUT.radius, depth) * FLOAT.waterDensity).toBeCloseTo(
      NUT.mass,
      6,
    );
    // About a third of its height under water.
    expect(depth / COCONUT.nutDiameterM).toBeGreaterThan(0.28);
    expect(depth / COCONUT.nutDiameterM).toBeLessThan(0.4);
    expect(draught({ mass: 10, radius: 0.1 })).toBe(0.2);
  });
  it('plunges when dropped in, bobs back up and settles afloat', () => {
    const speed = 13;
    const { state, entered, lowest } = run(
      {
        x: 3,
        y: POND.surface + NUT.radius + 0.01,
        z: 3,
        vx: 0,
        vy: -speed,
        vz: 0,
      },
      12,
    );
    expect(entered).toBeGreaterThan(speed - 0.5);
    // Well under the surface for a moment…
    expect(lowest + NUT.radius).toBeLessThan(POND.surface - 0.2);
    // …then floating at rest at its draught.
    const bottom = state.y - NUT.radius;
    expect(POND.surface - bottom).toBeCloseTo(draught(NUT), 2);
    expect(Math.abs(state.vy)).toBeLessThan(0.01);
    expect(state.x).toBeCloseTo(3, 6);
  });
  it('sinks to the floor when heavier than the water it displaces', () => {
    const { state } = run(
      { x: 3, y: POND.surface, z: 3, vx: 0, vy: 0, vz: 0 },
      6,
      CALM,
      { mass: 10, radius: 0.1 },
    );
    expect(state.y).toBeCloseTo(POND.floor + 0.1, 6);
  });
  it('drifts downwind faster than the surface drift, but far slower than the wind', () => {
    const resting = POND.surface - draught(NUT) + NUT.radius;
    const currents = { drift: { x: 0.24, z: 0 }, wind: { x: 8, z: 0 } };
    const { state } = run(
      { x: 0.5, y: resting, z: 3, vx: 0, vy: 0, vz: 0 },
      4,
      currents,
    );
    expect(state.vx).toBeGreaterThan(0.24);
    expect(state.vx).toBeLessThan(0.8);
    expect(Math.abs(state.vz)).toBeLessThan(1e-9);
  });
  it('fetches up against the bank instead of leaving the water', () => {
    const resting = POND.surface - draught(NUT) + NUT.radius;
    const { state } = run({ x: 6, y: resting, z: 3, vx: 0, vy: 0, vz: 0 }, 20, {
      drift: { x: 0.24, z: 0 },
      wind: { x: 8, z: 0 },
    });
    expect(state.x).toBeCloseTo(POND.maxX - NUT.radius, 6);
  });
  it('limits a long frame and ignores a zero one', () => {
    const start = { x: 3, y: 2, z: 3, vx: 0, vy: 0, vz: 0 };
    expect(stepFloat(start, NUT, POND, CALM, 0).state).toEqual(start);
    const { state } = stepFloat(start, NUT, POND, CALM, 5);
    expect(state.vy).toBeCloseTo(-9.81 * FLOAT.maxSeconds, 1);
  });
});
