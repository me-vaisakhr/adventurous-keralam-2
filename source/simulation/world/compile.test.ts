import { describe, expect, it } from 'vitest';
import { newHit, roadAt } from '../road/network.js';
import { compileWorld } from './compile.js';
import { doorwaysOf } from './doors.js';
import { FIXTURE } from './fixture.test-support.js';
import { scatterGreenery } from './greenery.js';
import { CROWN, PLANT_SCALE, TREE_CLEAR } from './power/rules.js';
import { WORLD } from './world.js';

describe('compiling a world', () => {
  const world = compileWorld(FIXTURE);

  it('joins the places and links into one network and bounds', () => {
    expect(world.network.roads.map((r) => r.id).sort()).toEqual([
      'link-road',
      'w-road',
    ]);
    expect(world.bounds).toEqual({
      minX: -360,
      maxX: 300,
      minZ: -150,
      maxZ: 150,
    });
  });

  it('gives nodes the land height when left out', () => {
    const node = world.network.nodes.find((n) => n.id === 'w-mid');
    expect(node?.height).toBeCloseTo(world.land.heightAt(-150, 0), 6);
  });

  it('stands each building on its level flat', () => {
    const house = world.plots.find((p) => p.plot.id === 'w-house');
    if (!house) throw new Error('no house');
    const { x, z } = house.placed.placement;
    expect(house.placed.placement.y).toBeCloseTo(world.heightAt(x, z), 6);
  });

  it('tags every item with its place', () => {
    expect(world.spots.map((s) => [s.id, s.place])).toEqual([
      ['w-tea', 'west'],
    ]);
    expect(world.kadavus.map((k) => k.place).sort()).toEqual(['links', 'west']);
  });

  it('keeps plants off roads, plots and paths', () => {
    expect(world.plants.length).toBeGreaterThan(50);
    for (const p of world.plants)
      expect(Math.abs(p.x + 150)).toBeGreaterThan(1.6);
  });

  it('is the same every time', () => {
    const again = compileWorld(FIXTURE);
    expect(again.plants).toEqual(world.plants);
    expect(again.heightAt(37, -12)).toBe(world.heightAt(37, -12));
  });

  it('scatters its plants once, on first read', () => {
    expect(world.plants).toBe(world.plants);
  });
});

describe("the big map's plants", () => {
  it('keeps clear of what a scan of every road, plot, path, item and door keeps clear of', () => {
    // The plain test the cell indexes replaced: every plot, footpath segment, item and door step compared.
    const world = compileWorld(WORLD);
    const { legacy, network, land } = world;
    const items = [
      ...world.kadavus,
      ...world.spots,
      ...world.parking,
      ...world.props,
    ];
    const steps = world.plots.flatMap(({ placed }) =>
      doorwaysOf(placed).map((d) => ({ x: d.x + d.nx, z: d.z + d.nz })),
    );
    const within = (
      a: { minX: number; maxX: number; minZ: number; maxZ: number },
      x: number,
      z: number,
    ) => x >= a.minX && x <= a.maxX && z >= a.minZ && z <= a.maxZ;
    const toPath = (
      points: readonly { x: number; z: number }[],
      x: number,
      z: number,
    ) =>
      Math.min(
        ...points.slice(1).map((b, i) => {
          const a = points[i] ?? b;
          const vx = b.x - a.x;
          const vz = b.z - a.z;
          const t = Math.max(
            0,
            Math.min(
              1,
              ((x - a.x) * vx + (z - a.z) * vz) / (vx * vx + vz * vz || 1),
            ),
          );
          return Math.hypot(x - (a.x + vx * t), z - (a.z + vz * t));
        }),
      );
    // The grid: poles, stays and DP feet kept like items, the yard and its fence, each tree's crown off the wires.
    const { power } = world;
    const gridItems = [
      ...power.poles.map((p) => ({ x: p.x, z: p.z, clear: 2.5 })),
      ...power.stays.map((s) => ({ x: s.foot.x, z: s.foot.z, clear: 2.5 })),
      ...power.transformers.flatMap((t) =>
        t.poles.map((p) => ({ x: p.x, z: p.z, clear: 3.5 })),
      ),
    ];
    const yards = power.substations.map((s) => ({
      fence: [...s.corners, s.corners[0] ?? { x: 0, z: 0 }],
      box: {
        minX: Math.min(...s.corners.map((c) => c.x)),
        maxX: Math.max(...s.corners.map((c) => c.x)),
        minZ: Math.min(...s.corners.map((c) => c.z)),
        maxZ: Math.max(...s.corners.map((c) => c.z)),
      },
    }));
    const wires = power.spans.flatMap((s) =>
      s.wires[0] ? [[s.wires[0].a, s.wires[0].b]] : [],
    );
    const hit = newHit();
    const plain = scatterGreenery(
      [...WORLD.places, WORLD.links].flatMap((p) => p.greenery ?? []),
      (x, z, kind) =>
        yards.some((y) => within(y.box, x, z) || toPath(y.fence, x, z) < 2.5) ||
        gridItems.some((i) => Math.hypot(i.x - x, i.z - z) < i.clear) ||
        (CROWN[kind] > 0 &&
          wires.some(
            (w) => toPath(w, x, z) < CROWN[kind] * PLANT_SCALE + TREE_CLEAR,
          )) ||
        (legacy !== undefined && within(legacy, x, z)) ||
        roadAt(network, x, z, hit) ||
        world.plots.some((p) => within(p.placed.plot, x, z)) ||
        world.footpaths.some((f) => toPath(f.points, x, z) < f.width / 2 + 1) ||
        land.waterAt(x, z) > 0 ||
        items.some((i) => Math.hypot(i.x - x, i.z - z) < 2.5) ||
        steps.some((d) => Math.hypot(d.x - x, d.z - z) < 2),
    );
    expect(world.plants).toEqual(plain);
  }, 60_000);
});
