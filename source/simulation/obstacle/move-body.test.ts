import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { applyMovement, moveBody } from '../movement.js';
import { useWalkWorld } from '../walk-world.js';
import { compileWorld } from '../world/compile.js';
import { ADULT, MOVE_SECONDS } from './body.js';
import { standHeightAt } from './field.js';
import { LIVED_IN } from './fixture.test-support.js';
import type { LooseThing } from './react.js';

// A legacy area far off, so the big map's rules hold round the fixture's houses.
const world = compileWorld({
  ...LIVED_IN,
  places: LIVED_IN.places.map((place, i) =>
    i === 0
      ? { ...place, legacy: { minX: -355, maxX: -340, minZ: 130, maxZ: 145 } }
      : place,
  ),
});
const house = world.plots.find((p) => p.plot.id === 'e-house')?.placed;
const plinth = house?.solids.find((b) => b.part === 'plinth');
if (!house || !plinth) throw new Error('fixture e-house missing');
const tick = 1 / 30;
beforeAll(() => useWalkWorld(world));
afterAll(() => useWalkWorld(undefined));

/** Walks towards (dx, dz) from `at` until something other than a walk is met (at most 3 s). */
function walkInto(
  at: { x: number; z: number },
  dx: number,
  dz: number,
  loose: LooseThing[] = [],
) {
  let position = at;
  for (let i = 0; i < 90; i += 1) {
    const r = moveBody(
      position,
      { sequence: i, x: dx, z: dz },
      tick,
      1.4,
      undefined,
      [],
      {
        body: ADULT,
        loose,
      },
    );
    if (r.reaction.kind !== 'walk') return { ...r, before: position };
    position = r.position;
  }
  return { position, reaction: { kind: 'walk' as const }, before: position };
}

describe('moveBody', () => {
  it('without a body, is applyMovement', () => {
    const at = { x: 100, z: 60 };
    const intent = { sequence: 1, x: 1, z: 0 };
    expect(moveBody(at, intent, tick).position).toEqual(
      applyMovement(at, intent, tick),
    );
  });
  it('walks open ground', () => {
    const r = moveBody(
      { x: 100, z: 60 },
      { sequence: 1, x: 1, z: 0 },
      tick,
      1.4,
      undefined,
      [],
      {
        body: ADULT,
      },
    );
    expect(r.reaction.kind).toBe('walk');
    expect(r.position.x).toBeCloseTo(100 + 1.4 * tick, 2);
  });
  it('commits to a climb onto the veranda without moving', () => {
    const start = { x: 172.5, z: plinth.maxZ + 1 };
    const met = walkInto(start, 0, -1);
    expect(met.reaction.kind).toBe('climb');
    expect(met.position).toEqual(met.before);
    if (met.reaction.kind === 'climb') {
      expect(met.reaction.seconds).toBe(MOVE_SECONDS.climb);
      expect(
        standHeightAt(world, met.reaction.to.x, met.reaction.to.z),
      ).toBeCloseTo(plinth.maxY, 3);
    }
  });
  it('is stopped by a wall', () => {
    // Walk east along the outside of the house's back wall line into its west wall.
    const met = walkInto(
      { x: plinth.minX - 1.5, z: (plinth.minZ + plinth.maxZ) / 2 - 2 },
      1,
      0,
    );
    expect(['blocked', 'climb']).toContain(met.reaction.kind);
  });
  it('pushes a stool ahead, walking slower', () => {
    const stool: LooseThing = {
      id: 's',
      kind: 'stool',
      x: 100.38,
      z: 60,
      tipped: false,
    };
    const r = moveBody(
      { x: 100, z: 60 },
      { sequence: 1, x: 1, z: 0 },
      tick,
      1.4,
      undefined,
      [],
      {
        body: ADULT,
        loose: [stool],
      },
    );
    expect(r.reaction.kind).toBe('push');
    expect(r.position.x - 100).toBeLessThan(1.4 * tick * 0.7);
    expect(r.position.x - 100).toBeGreaterThan(0);
  });
  it('is stopped by an ural', () => {
    const ural: LooseThing = {
      id: 'u',
      kind: 'ural',
      x: 100.38,
      z: 60,
      tipped: false,
    };
    const r = moveBody(
      { x: 100, z: 60 },
      { sequence: 1, x: 1, z: 0 },
      tick,
      1.4,
      undefined,
      [],
      {
        body: ADULT,
        loose: [ural],
      },
    );
    expect(r.reaction.kind).toBe('blocked');
    expect(r.position).toEqual({ x: 100, z: 60 });
  });
});
