import { beforeAll, describe, expect, it } from 'vitest';
import { compileWorld, type CompiledWorld } from '../compile.js';
import { MARK, buildWalkGrid, type WalkGrid } from '../walk-grid.js';
import { WORLD } from '../world.js';
import { createPathfinder, findPath, type Point } from './path.js';

/** A 20 × 20 grid of 1 m cells from (0, 0) with a wall down column 10; `gap` is the one open row in it. */
function wallGrid(gap: number | undefined): WalkGrid {
  const columns = 20;
  const rows = 20;
  const blocked = new Uint8Array(columns * rows);
  for (let r = 0; r < rows; r += 1)
    if (r !== gap) blocked[r * columns + 10] = 1;
  const region = new Int32Array(columns * rows);
  for (let i = 0; i < region.length; i += 1)
    region[i] = blocked[i] ? -1 : gap === undefined && i % columns > 10 ? 1 : 0;
  const cellOf = (x: number, z: number) => {
    const c = Math.floor(x);
    const r = Math.floor(z);
    return c < 0 || r < 0 || c >= columns || r >= rows ? -1 : r * columns + c;
  };
  return {
    minX: 0,
    minZ: 0,
    columns,
    rows,
    blocked,
    top: new Uint8Array(columns * rows),
    marks: new Uint8Array(columns * rows),
    head: new Uint8Array(columns * rows),
    cellAt: cellOf,
    region,
    mainRegion: 0,
    blockedAt: (x, z) => {
      const i = cellOf(x, z);
      return i < 0 || blocked[i] === 1;
    },
    regionAt: (x, z) => {
      const i = cellOf(x, z);
      return i < 0 ? -1 : (region[i] ?? -1);
    },
  };
}

const points = (route: readonly number[]) =>
  Array.from({ length: route.length / 2 }, (_, i) => ({
    x: route[i * 2] ?? 0,
    z: route[i * 2 + 1] ?? 0,
  }));

const length = (route: readonly number[]) =>
  points(route).reduce(
    (sum, p, i, all) =>
      i === 0
        ? 0
        : sum +
          Math.hypot(p.x - (all[i - 1]?.x ?? 0), p.z - (all[i - 1]?.z ?? 0)),
    0,
  );

/** Every metre along the route is open: the corners see each other on the grid. */
function walkable(grid: WalkGrid, route: readonly number[]) {
  const pts = points(route);
  for (let i = 1; i < pts.length; i += 1) {
    const a = pts[i - 1] ?? { x: 0, z: 0 };
    const b = pts[i] ?? { x: 0, z: 0 };
    const steps = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) * 4);
    for (let s = 0; s <= steps; s += 1) {
      const t = steps === 0 ? 0 : s / steps;
      if (grid.blockedAt(a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t))
        return false;
    }
  }
  return true;
}

describe('walk paths', () => {
  const from: Point = { x: 2.5, z: 2.5 };
  const to: Point = { x: 17.5, z: 2.5 };

  it('goes through the gap in a wall, with corners only', () => {
    const grid = wallGrid(15);
    const route = findPath(grid, from, to);
    if (!Array.isArray(route)) throw new Error(`no route: ${route}`);
    const pts = points(route);
    expect(pts[0]).toEqual(from);
    expect(pts[pts.length - 1]).toEqual(to);
    // Open all the way (so through the gap, the wall's one opening), turning beside it.
    expect(walkable(grid, route)).toBe(true);
    expect(
      pts.some(
        (p) => Math.abs(p.x - 10.5) <= 1.5 && Math.abs(p.z - 15.5) <= 1.5,
      ),
    ).toBe(true);
    // String-pulled: in, a corner each side of the gap, out.
    expect(pts.length).toBeLessThanOrEqual(4);
  });

  it('a little each step: pending until done, the same work as one run', () => {
    const grid = wallGrid(15);
    const once = createPathfinder(grid);
    once.start(from, to);
    const whole = once.step(1e9);
    const stepped = createPathfinder(grid);
    stepped.start(from, to);
    let result = stepped.step(50);
    let calls = 1;
    while (result === 'pending') {
      result = stepped.step(50);
      calls += 1;
    }
    expect(calls).toBeGreaterThan(1);
    expect(result).toEqual(whole);
    expect(stepped.expanded).toBe(once.expanded);
    // Reused for another search, it gives the same answer again.
    stepped.start(from, to);
    expect(stepped.step(1e9)).toEqual(whole);
  });

  it('from one region to another is none at once', () => {
    const pathfinder = createPathfinder(wallGrid(undefined));
    pathfinder.start(from, to);
    expect(pathfinder.step(1)).toBe('none');
    expect(pathfinder.expanded).toBe(0);
  });

  describe('on the compiled world', () => {
    let world: CompiledWorld;
    let grid: WalkGrid;
    let gridMs = 0;

    beforeAll(() => {
      world = compileWorld(WORLD);
      const heap = process.memoryUsage();
      const t0 = performance.now();
      grid = buildWalkGrid(world);
      gridMs = performance.now() - t0;
      const after = process.memoryUsage();
      console.log(
        `walk grid ${grid.columns} × ${grid.rows} (${((grid.columns * grid.rows) / 1e6).toFixed(1)} M cells): ` +
          `${gridMs.toFixed(0)} ms, +${((after.arrayBuffers - heap.arrayBuffers) / 1e6).toFixed(0)} MB array buffers, ` +
          `rss ${(after.rss / 1e6).toFixed(0)} MB`,
      );
    });

    const timed = (a: Point, b: Point, label: string) => {
      const pathfinder = createPathfinder(grid);
      const t0 = performance.now();
      pathfinder.start(a, b);
      const route = pathfinder.step(1e9);
      const ms = performance.now() - t0;
      console.log(
        `${label}: ${ms.toFixed(1)} ms, ${pathfinder.expanded} expanded, ` +
          `${(pathfinder.expanded / ms).toFixed(0)} expansions/ms, ` +
          `${Array.isArray(route) ? `${route.length / 2} corners, ${length(route).toFixed(0)} m` : route}`,
      );
      return route;
    };

    it('the kavala spawn to the aalthara: open all the way, under twice the straight line', () => {
      const spawn = world.config.places[0]?.spawn ?? { x: 0, z: 0 };
      const spot = world.spots.find((s) => s.id === 'aalthara-kavala');
      if (!spot) throw new Error('no aalthara-kavala');
      const route = timed(spawn, spot, 'kavala spawn → aalthara');
      if (!Array.isArray(route)) throw new Error(`no route: ${route}`);
      expect(walkable(grid, route)).toBe(true);
      expect(length(route)).toBeLessThan(
        2 * Math.hypot(spot.x - spawn.x, spot.z - spawn.z),
      );
    });

    it('times the kavala to Vayalkara (about 700 m)', () => {
      // The kavala's spawn to Vayalkara's (the market and paddy places).
      const spawnOf = (id: string) => {
        const place = world.config.places.find((p) => p.id === id);
        if (!place) throw new Error(`no place ${id}`);
        return place.spawn;
      };
      timed(spawnOf('market'), spawnOf('paddy'), 'kavala → Vayalkara (cold)');
      const route = timed(
        spawnOf('market'),
        spawnOf('paddy'),
        'kavala → Vayalkara (warm)',
      );
      if (!Array.isArray(route)) throw new Error(`no route: ${route}`);
      expect(walkable(grid, route)).toBe(true);
    });
  });
});

/** Rows top to bottom (z = row), columns left to right (x = column): `#` blocked, `=` a ledge `rise` units high, `s` the ledge's
 * front steps, `^`
 * headroom of 22 units (1.1 m), `o` a loose thing's cell, `.` open. One region for every open cell. */
function gridOf(rows: string[], rise = 10): WalkGrid {
  const columns = rows[0]?.length ?? 0;
  const n = columns * rows.length;
  const blocked = new Uint8Array(n);
  const top = new Uint8Array(n);
  const head = new Uint8Array(n);
  const marks = new Uint8Array(n);
  rows.forEach((row, r) =>
    [...row].forEach((ch, c) => {
      const i = r * columns + c;
      if (ch === '#') blocked[i] = 1;
      if (ch === '=') top[i] = rise;
      if (ch === '^') head[i] = 22;
      if (ch === 'o') marks[i] = MARK.loose;
      if (ch === 's') {
        top[i] = rise;
        marks[i] = MARK.stepped;
      }
    }),
  );
  const cellAt = (x: number, z: number) =>
    x < 0 || z < 0 || x >= columns || z >= rows.length
      ? -1
      : Math.floor(z) * columns + Math.floor(x);
  const region = new Int32Array(n).map((_, i) => (blocked[i] ? -1 : 0));
  return {
    minX: 0,
    minZ: 0,
    columns,
    rows: rows.length,
    blocked,
    top,
    head,
    marks,
    cellAt,
    region,
    mainRegion: 0,
    blockedAt: (x, z) => {
      const i = cellAt(x, z);
      return i < 0 || blocked[i] === 1;
    },
    regionAt: (x, z) => {
      const i = cellAt(x, z);
      return i < 0 ? -1 : (region[i] ?? -1);
    },
  };
}

/** The cells a route's straight legs pass through (sampled every 0.1 m). */
function cellsOf(grid: WalkGrid, route: readonly number[]): number[] {
  const out: number[] = [];
  for (let k = 2; k + 1 < route.length; k += 2) {
    const x0 = route[k - 2] ?? 0;
    const z0 = route[k - 1] ?? 0;
    const x1 = route[k] ?? 0;
    const z1 = route[k + 1] ?? 0;
    const steps = Math.max(1, Math.ceil(Math.hypot(x1 - x0, z1 - z0) / 0.1));
    for (let s = 0; s <= steps; s += 1)
      out.push(
        grid.cellAt(x0 + ((x1 - x0) * s) / steps, z0 + ((z1 - z0) * s) / steps),
      );
  }
  return out;
}

describe('paths over ledges, under lines and round loose things', () => {
  it('goes round a short low wall', () => {
    const grid = gridOf(['.......', '...=...', '...=...', '.......']);
    const route = findPath(grid, { x: 0.5, z: 1.5 }, { x: 6.5, z: 1.5 });
    if (route === 'none') throw new Error('no route');
    expect(cellsOf(grid, route).some((i) => (grid.top[i] ?? 0) > 0)).toBe(
      false,
    );
  });
  it('climbs over a long low wall', () => {
    const grid = gridOf(Array.from({ length: 40 }, () => '...=...'));
    const route = findPath(grid, { x: 0.5, z: 20.5 }, { x: 6.5, z: 20.5 });
    if (route === 'none') throw new Error('no route');
    expect(cellsOf(grid, route).some((i) => (grid.top[i] ?? 0) > 0)).toBe(true);
  });
  it('a child does not take a rise an adult can', () => {
    // 0.8 m: the grid adult's limit is 0.876 m, a 1.25 m child's 0.75 m.
    const grid = gridOf(
      Array.from({ length: 5 }, () => '...=...'),
      16,
    );
    expect(findPath(grid, { x: 0.5, z: 2.5 }, { x: 6.5, z: 2.5 })).not.toBe(
      'none',
    );
    expect(findPath(grid, { x: 0.5, z: 2.5 }, { x: 6.5, z: 2.5 }, 1.25)).toBe(
      'none',
    );
  });
  it('ducks under a line rather than go far round', () => {
    const grid = gridOf(Array.from({ length: 30 }, () => '...^...'));
    const route = findPath(grid, { x: 0.5, z: 15.5 }, { x: 6.5, z: 15.5 });
    if (route === 'none') throw new Error('no route');
    expect(cellsOf(grid, route).some((i) => (grid.head[i] ?? 0) > 0)).toBe(
      true,
    );
  });
  it('walks up a veranda by its steps rather than climb its edge', () => {
    const rows = Array.from({ length: 40 }, (_, r) =>
      r === 20 ? '...s...' : '...=...',
    );
    const grid = gridOf(rows);
    const route = findPath(grid, { x: 0.5, z: 18.5 }, { x: 6.5, z: 18.5 });
    if (route === 'none') throw new Error('no route');
    expect(cellsOf(grid, route)).toContain(grid.cellAt(3.5, 20.5));
  });
  it('steps round a loose thing in the way', () => {
    const grid = gridOf(['.......', '...o...', '.......']);
    const route = findPath(grid, { x: 0.5, z: 1.5 }, { x: 6.5, z: 1.5 });
    if (route === 'none') throw new Error('no route');
    expect(cellsOf(grid, route).some((i) => grid.marks[i] === MARK.loose)).toBe(
      false,
    );
  });
});
