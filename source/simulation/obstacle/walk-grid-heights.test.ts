import { describe, expect, it } from 'vitest';
import { compileWorld } from '../world/compile.js';
import { HEIGHT_UNIT, MARK, buildWalkGrid } from '../world/walk-grid.js';
import { LIVED_IN } from './fixture.test-support.js';

const world = compileWorld(LIVED_IN);
const grid = buildWalkGrid(world);
const house = world.plots.find((p) => p.plot.id === 'e-house')?.placed;
if (!house) throw new Error('fixture e-house missing');

describe('the walk grid’s heights', () => {
  it('stores the plinth as a stood-on height inside the house, not a block', () => {
    const i = grid.cellAt(house.placement.x, house.placement.z);
    expect(grid.blocked[i]).toBe(0);
    expect((grid.top[i] ?? 0) * HEIGHT_UNIT).toBeCloseTo(
      house.layout.config.plinth,
      1,
    );
  });
  it('keeps the walls blocked', () => {
    const wall = house.solids.find(
      (b) => b.part === 'wall' && b.maxX - b.minX > 2,
    );
    if (!wall) throw new Error('no long wall');
    expect(
      grid.blockedAt((wall.minX + wall.maxX) / 2, (wall.minZ + wall.maxZ) / 2),
    ).toBe(true);
  });
  it('marks a clothesline as headroom, open to walk under', () => {
    const line = world.loose.overheads.find((o) => o.kind === 'clothesline');
    if (!line) throw new Error('no clothesline');
    const i = grid.cellAt(line.shape.x, line.shape.z);
    expect(grid.blocked[i]).toBe(0);
    expect((grid.head[i] ?? 0) * HEIGHT_UNIT).toBeCloseTo(1.1, 1);
  });
  it('blocks an ural (too heavy to push)', () => {
    for (const t of world.loose.things.filter((each) => each.kind === 'ural'))
      expect(grid.blockedAt(t.x, t.z)).toBe(true);
  });
  it('keeps the other loose things’ cells open, and listed', () => {
    for (const t of world.loose.things.filter((each) => each.kind !== 'ural')) {
      expect(grid.blockedAt(t.x, t.z)).toBe(false);
      expect((grid.marks[grid.cellAt(t.x, t.z)] ?? 0) & MARK.loose).toBe(
        MARK.loose,
      );
    }
  });
});
