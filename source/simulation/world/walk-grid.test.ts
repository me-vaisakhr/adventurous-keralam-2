import { describe, expect, it } from 'vitest';
import { compileWorld } from './compile.js';
import { FIXTURE } from './fixture.test-support.js';
import { buildWalkGrid } from './walk-grid.js';

describe('the walk grid', () => {
  const world = compileWorld(FIXTURE);
  const grid = buildWalkGrid(world);

  it('blocks buildings and the river, and leaves roads and the culvert open', () => {
    const house = world.plots.find((p) => p.plot.id === 'w-house');
    if (!house) throw new Error('no house');
    const { x, z } = house.placed.placement;
    // Its side wall is solid; its rooms are open floor, reached through its door.
    expect(grid.blockedAt(x + house.placed.layout.half.x - 0.1, z)).toBe(true);
    expect(grid.regionAt(x, z)).toBe(grid.mainRegion);
    expect(grid.blockedAt(-280, 100)).toBe(true);
    expect(grid.blockedAt(0, 0)).toBe(false);
    expect(grid.blockedAt(-150, 30)).toBe(false);
  });

  it('joins both banks through the ferry', () => {
    expect(grid.regionAt(-310, 80)).toBe(grid.mainRegion);
    expect(grid.regionAt(150, -8)).toBe(grid.mainRegion);
  });

  it('without the ferry the far bank is apart', () => {
    const noFerry = buildWalkGrid(
      compileWorld({ ...FIXTURE, links: { ...FIXTURE.links, ferries: [] } }),
    );
    expect(noFerry.regionAt(-310, 80)).not.toBe(noFerry.mainRegion);
  });
  it('lets a footpath cross water on planks', () => {
    const planked = buildWalkGrid(
      compileWorld({
        ...FIXTURE,
        links: {
          ...FIXTURE.links,
          ferries: [],
          footpaths: [
            ...(FIXTURE.links.footpaths ?? []),
            {
              id: 'planks',
              points: [
                { x: -250, z: 40 },
                { x: -320, z: 40 },
              ],
              width: 1.2,
            },
          ],
        },
      }),
    );
    expect(planked.blockedAt(-280, 40)).toBe(false);
    expect(planked.regionAt(-310, 80)).toBe(planked.mainRegion);
  });
});
