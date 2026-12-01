import { describe, expect, it } from 'vitest';
import { compileWorld, type CompiledWorld } from '../compile.js';
import { WORLD } from '../world.js';
import { checkRoadside } from './check.js';
import type { Milestone, Roadside } from './compile.js';
import { bandedTrees } from './trees.js';

const world = compileWorld(WORLD);
const { roadside } = world;
const names = (w: CompiledWorld) =>
  [...new Set(checkRoadside(w).map((i) => `${i.check} ${i.item}`))].sort();
const withRoadside = (change: Partial<Roadside>): CompiledWorld => ({
  ...world,
  roadside: { ...roadside, ...change },
});
const stone = (index: number): Milestone => {
  const m = roadside.milestones.find((s) => s.index === index);
  if (!m) throw new Error(`no stone ${index}`);
  return m;
};

describe('roadside furniture', () => {
  it('stands a stone every 200 m along the main road, counted both ways from Puthenkavala', () => {
    // 1997 m west to the map's edge, 1100 m east to Malayoram's bazaar.
    expect(roadside.milestones.map((m) => m.index)).toEqual([
      -9, -8, -7, -6, -5, -4, -3, -2, -1, 1, 2, 3, 4, 5,
    ]);
    const km = stone(-5);
    expect(km).toMatchObject({ kind: 'km', count: 1, class: 'mdr' });
    expect(km.front).toEqual({
      malayalam: 'പുത്തൻകവല',
      english: 'PUTHENKAVALA',
      km: 1,
    });
    expect(km.sides?.map((s) => [s.english, s.km])).toEqual([
      ['VAYALKARA', 0],
      ['MALAYORAM', 2],
    ]);
    expect(stone(-3)).toMatchObject({ kind: 'hectometre', count: 6 });
    // On the north side (the run's left), facing south across to the road.
    expect(km.z).toBeLessThan(112);
    expect(km.fz).toBeCloseTo(1, 6);
  });

  it('slides a stone off the bridge rather than onto it', () => {
    expect(stone(-2).slid).not.toBe(0);
    expect(stone(-2).x).toBeGreaterThan(-392);
  });

  it('has its boards, letter boxes, kerbs, culverts and stop names', () => {
    expect(roadside.boards).toHaveLength(9);
    expect(roadside.letterBoxes.map((b) => [b.id, b.kind])).toEqual([
      ['box-post-office', 'pillar'],
      ['box-vayalkara', 'wall'],
      ['box-malayoram', 'post'],
    ]);
    expect(roadside.kerbs.length).toBeGreaterThan(0);
    expect(
      roadside.culverts.every(
        (c) => c.paint === 'black-white' && c.seats.length > 0,
      ),
    ).toBe(true);
    // 17, and Malayoram's far side for R1's back run (plan B2).
    expect(roadside.stopBoards.length).toBe(18);
    expect(bandedTrees(world).length).toBeGreaterThan(0);
  });

  it('passes its checks, and each fails against a hand-made fault', () => {
    expect(names(world)).toEqual([]);
    const moved = roadside.milestones.map((m) =>
      m.index === 1
        ? { ...m, x: 202, z: 112 }
        : m.index === 3
          ? { ...m, count: 0.4 }
          : m,
    );
    expect(names(withRoadside({ milestones: moved }))).toEqual([
      'furniture-clearance main-road/1',
      'milestone-sequence main-road/3',
    ]);
    const skipped = roadside.milestones.filter((m) => m.index !== 2);
    expect(names(withRoadside({ milestones: skipped }))).toEqual([
      'milestone-sequence main-road/3',
    ]);
  });

  it('finds a bus route that runs over 1.2 km without a stop', () => {
    const R1 = WORLD.routes.find((r) => r.id === 'R1');
    if (!R1) throw new Error('no R1');
    // Without the new quarry-road stops, R1 runs about 1.2 km and more up and down the hill.
    const bare = compileWorld({
      ...WORLD,
      places: WORLD.places.map((p) =>
        p.id === 'quarry'
          ? {
              ...p,
              roads: (p.roads ?? []).map((r) =>
                r.id === 'quarry-road'
                  ? {
                      ...r,
                      features: (r.features ?? []).filter(
                        (f) => !(f.kind === 'bus-stop' && f.s === 300),
                      ),
                    }
                  : r,
              ),
            }
          : p,
      ),
      routes: [R1],
    });
    expect(
      checkRoadside({ ...bare, roadside: { ...bare.roadside, faults: [] } })
        .filter((i) => i.check === 'stop-spacing')
        .map((i) => i.item.split('@')[0]),
    ).toEqual(['R1', 'R1/back']);
  });
});
