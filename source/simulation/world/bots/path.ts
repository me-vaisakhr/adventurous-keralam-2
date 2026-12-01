import { LIMITS } from '../../obstacle/body.js';
import { GRID_ADULT, HEIGHT_UNIT, MARK, type WalkGrid } from '../walk-grid.js';

export interface Point {
  x: number;
  z: number;
}

/** A route as flat x, z pairs (m): where the walk starts, its corners, where it ends. */
export type Route = number[];

export type PathResult = 'pending' | 'none' | Route;

export interface Pathfinder {
  /** Begins a new search for a walker `height` m tall (the grid's adult by default), dropping any in progress. */
  start(from: Point, to: Point, height?: number): void;
  /**
   * Does up to `budget` units of work: a cell taken off the open list, or LINE_CELLS cells of line checks while the
   * found route is pulled tight. The route once done, 'none' if there is none.
   */
  step(budget: number): PathResult;
  /** Work units the current search has done so far (what `budget` bounds). */
  readonly expanded: number;
}

export interface PathfinderOptions {
  /** Window cells to allocate up front (see `windowCells`), so no search grows the arrays during play. */
  cells?: number;
}

/**
 * How far round the two ends the search may wander (m). The whole grid (≈12 M cells) would need ≈150 MB of search
 * arrays, so each search looks only inside the box round its ends grown by this margin.
 */
const MARGIN = 200;
const DIAGONAL = Math.SQRT2;
/** Breaks ties among equal-cost cells towards the goal (a route at most 0.1 % longer, far fewer cells looked at). */
const TIE = 1.001;
/** Neighbour steps: four straight, then four diagonal. */
const DC = [1, -1, 0, 0, 1, 1, -1, -1];
const DR = [0, 0, 1, -1, 1, -1, 1, -1];
/**
 * Line-check cells per unit of work while pulling a route tight. A line cell costs ≈8 ns and an expansion ≈0.5 µs, so
 * this keeps a unit at most about an expansion's cost.
 */
const LINE_CELLS = 16;
/** Extra cost (cells) of a climb or vault between two cells, of ducking under something, of a loose thing's cell. */
export const CLIMB_COST = 6;
export const DUCK_COST = 2;
export const LOOSE_COST = 8;

/** The search window round two ends (grid cells from the grid's corner), clipped to the grid. */
function windowOf(
  grid: WalkGrid,
  ac: number,
  ar: number,
  bc: number,
  br: number,
) {
  const c0 = Math.max(0, Math.min(ac, bc) - MARGIN);
  const r0 = Math.max(0, Math.min(ar, br) - MARGIN);
  return {
    c0,
    r0,
    width: Math.min(grid.columns, Math.max(ac, bc) + MARGIN + 1) - c0,
    height: Math.min(grid.rows, Math.max(ar, br) + MARGIN + 1) - r0,
  };
}

/** Cells in the window a search from `a` to `b` uses: allocate the largest once with `PathfinderOptions.cells`. */
export function windowCells(grid: WalkGrid, a: Point, b: Point): number {
  const { width, height } = windowOf(
    grid,
    Math.floor(a.x - grid.minX),
    Math.floor(a.z - grid.minZ),
    Math.floor(b.x - grid.minX),
    Math.floor(b.z - grid.minZ),
  );
  return width * height;
}

/** Incremental A* on the walk grid, spread over calls by a cell budget. Its arrays are reused between searches. */
export function createPathfinder(
  grid: WalkGrid,
  { cells: allocated = 0 }: PathfinderOptions = {},
): Pathfinder {
  const { columns, blocked, top, head, marks, minX, minZ } = grid;
  // The searching walker's limits, in the grid's height units (set by `start`).
  let stepUnits = 0;
  let climbUnits = 0;
  let duckUnits = 0;
  let headUnits = 0;
  const limit = (height: number) => {
    stepUnits = (LIMITS.step * height) / HEIGHT_UNIT;
    climbUnits = (LIMITS.climb * height) / HEIGHT_UNIT;
    duckUnits = (LIMITS.duck * height) / HEIGHT_UNIT;
    headUnits = (height + LIMITS.headroom) / HEIGHT_UNIT;
  };
  limit(GRID_ADULT);
  /** Whether a rise between cells `a` and `b` is over their front steps (walked, not climbed). */
  const onSteps = (a: number, b: number) =>
    (((marks[a] ?? 0) | (marks[b] ?? 0)) & MARK.stepped) !== 0;
  const isLoose = (b: number) => ((marks[b] ?? 0) & MARK.loose) !== 0;
  /** Extra cost of stepping from cell `a` into cell `b` (grid indices), or −1 when this walker cannot. */
  const extra = (a: number, b: number) => {
    const rise = Math.abs((top[b] ?? 0) - (top[a] ?? 0));
    if (rise > climbUnits) return -1;
    const room = head[b] ?? 0;
    if (room > 0 && room < duckUnits) return -1;
    return (
      (rise > stepUnits && !onSteps(a, b) ? CLIMB_COST : 0) +
      (room > 0 && room < headUnits ? DUCK_COST : 0) +
      (isLoose(b) ? LOOSE_COST : 0)
    );
  };
  /** A straight line may pass a cell only if it is plain: no ducking, no loose thing, no climb from the one before. */
  const plain = (a: number, b: number) =>
    (head[b] ?? 0) === 0 &&
    !isLoose(b) &&
    (Math.abs((top[b] ?? 0) - (top[a] ?? 0)) <= stepUnits || onSteps(a, b));
  // The search window (grid cells) and its arrays, indexed by window cell.
  let c0 = 0;
  let r0 = 0;
  let width = 0;
  let height = 0;
  let g = new Float32Array(allocated);
  let parent = new Int32Array(allocated);
  /** The generation that last reached a cell, and the one that closed it. */
  let seen = new Uint32Array(allocated);
  let closed = new Uint32Array(allocated);
  let generation = 0;
  // A binary min-heap of window cells keyed by f (entries go stale when a cell is improved; skipped on pop).
  let heapCell = new Int32Array(1024);
  let heapKey = new Float32Array(1024);
  let heapSize = 0;

  let goalC = 0;
  let goalR = 0;
  let fromPoint: Point = { x: 0, z: 0 };
  let toPoint: Point = { x: 0, z: 0 };
  let result: PathResult = 'none';
  let expanded = 0;

  const open = (c: number, r: number) =>
    c >= c0 &&
    r >= r0 &&
    c < c0 + width &&
    r < r0 + height &&
    blocked[r * columns + c] === 0;

  const heuristic = (c: number, r: number) => {
    const dc = Math.abs(c - goalC);
    const dr = Math.abs(r - goalR);
    return (Math.max(dc, dr) + (DIAGONAL - 1) * Math.min(dc, dr)) * TIE;
  };

  const push = (cell: number, key: number) => {
    if (heapSize === heapCell.length) {
      const cells = new Int32Array(heapSize * 2);
      cells.set(heapCell);
      heapCell = cells;
      const keys = new Float32Array(heapSize * 2);
      keys.set(heapKey);
      heapKey = keys;
    }
    let i = heapSize++;
    while (i > 0) {
      const up = (i - 1) >> 1;
      const upKey = heapKey[up] ?? 0;
      if (upKey <= key) break;
      heapCell[i] = heapCell[up] ?? 0;
      heapKey[i] = upKey;
      i = up;
    }
    heapCell[i] = cell;
    heapKey[i] = key;
  };

  const pop = () => {
    const top = heapCell[0] ?? 0;
    heapSize -= 1;
    const cell = heapCell[heapSize] ?? 0;
    const key = heapKey[heapSize] ?? 0;
    let i = 0;
    for (;;) {
      let child = i * 2 + 1;
      if (child >= heapSize) break;
      if (
        child + 1 < heapSize &&
        (heapKey[child + 1] ?? 0) < (heapKey[child] ?? 0)
      )
        child += 1;
      const childKey = heapKey[child] ?? 0;
      if (childKey >= key) break;
      heapCell[i] = heapCell[child] ?? 0;
      heapKey[i] = childKey;
      i = child;
    }
    heapCell[i] = cell;
    heapKey[i] = key;
    return top;
  };

  /** Points the window at the box round both ends, growing the arrays only when a window is bigger than before. */
  const frame = (ac: number, ar: number, bc: number, br: number) => {
    ({ c0, r0, width, height } = windowOf(grid, ac, ar, bc, br));
    if (width * height > g.length) {
      g = new Float32Array(width * height);
      parent = new Int32Array(width * height);
      seen = new Uint32Array(width * height);
      closed = new Uint32Array(width * height);
      generation = 0;
    }
    generation += 1;
  };

  /**
   * True when a walker can go straight between two points (grid units from the grid's corner): every cell the line
   * passes through is open, and where it passes exactly through a corner both cells beside it are open.
   */
  const sees = (u0: number, v0: number, u1: number, v1: number) => {
    let c = Math.floor(u0);
    let r = Math.floor(v0);
    const endC = Math.floor(u1);
    const endR = Math.floor(v1);
    const du = Math.abs(u1 - u0);
    const dv = Math.abs(v1 - v0);
    const sc = u1 > u0 ? 1 : -1;
    const sr = v1 > v0 ? 1 : -1;
    const deltaC = du === 0 ? Infinity : 1 / du;
    const deltaR = dv === 0 ? Infinity : 1 / dv;
    let nextC = du === 0 ? Infinity : (sc > 0 ? c + 1 - u0 : u0 - c) * deltaC;
    let nextR = dv === 0 ? Infinity : (sr > 0 ? r + 1 - v0 : v0 - r) * deltaR;
    let before = r * columns + c;
    for (
      let left = Math.abs(endC - c) + Math.abs(endR - r);
      left > 0;
      left -= 1
    ) {
      if (Math.abs(nextC - nextR) < 1e-9) {
        if (!open(c + sc, r) || !open(c, r + sr)) return false;
        if (
          !plain(before, r * columns + c + sc) ||
          !plain(before, (r + sr) * columns + c)
        )
          return false;
        c += sc;
        r += sr;
        nextC += deltaC;
        nextR += deltaR;
        left -= 1;
      } else if (nextC < nextR) {
        c += sc;
        nextC += deltaC;
      } else {
        r += sr;
        nextR += deltaR;
      }
      if (!open(c, r)) return false;
      const here = r * columns + c;
      if (!plain(before, here)) return false;
      before = here;
    }
    return true;
  };

  // Pulling the found route tight: the cells from start to goal, the route so far, the corner it is pulled from and
  // the cell it is checked at.
  let cells: number[] = [];
  let route: Route = [];
  let anchor = 0;
  let at = 0;
  let pulling = false;

  // Grid units of path cell i: the exact ends, the middles of the cells between.
  const u = (i: number) =>
    i === 0
      ? fromPoint.x - minX
      : i === cells.length - 1
        ? toPoint.x - minX
        : c0 + ((cells[i] ?? 0) % width) + 0.5;
  const v = (i: number) =>
    i === 0
      ? fromPoint.z - minZ
      : i === cells.length - 1
        ? toPoint.z - minZ
        : r0 + Math.floor((cells[i] ?? 0) / width) + 0.5;

  const beginPull = (goal: number) => {
    cells = [];
    for (let cell = goal; cell >= 0; cell = parent[cell] ?? -1)
      cells.push(cell);
    cells.reverse();
    route = [fromPoint.x, fromPoint.z];
    anchor = 0;
    at = 1;
    pulling = true;
  };

  /**
   * String-pulls the path to the corners a walker must turn at, until the step's work reaches `budget` (`spent` is
   * done already; a step's first line check always runs); the route once done. A long route's checks took 3–14 ms in one go.
   */
  const pull = (budget: number, spent: number): PathResult => {
    const last = cells.length - 1;
    let n = spent;
    for (; at < last; at += 1) {
      const u0 = u(anchor);
      const v0 = v(anchor);
      const u1 = u(at + 1);
      const v1 = v(at + 1);
      const work = Math.ceil(
        (Math.abs(Math.floor(u1) - Math.floor(u0)) +
          Math.abs(Math.floor(v1) - Math.floor(v0)) +
          1) /
          LINE_CELLS,
      );
      if (n > 0 && n + work > budget) return 'pending';
      n += work;
      expanded += work;
      if (!sees(u0, v0, u1, v1)) {
        route.push(minX + u(at), minZ + v(at));
        anchor = at;
      }
    }
    route.push(toPoint.x, toPoint.z);
    pulling = false;
    cells = [];
    return route;
  };

  return {
    get expanded() {
      return expanded;
    },
    start(from, to, height = GRID_ADULT) {
      limit(height);
      fromPoint = { x: from.x, z: from.z };
      toPoint = { x: to.x, z: to.z };
      expanded = 0;
      heapSize = 0;
      pulling = false;
      const region = grid.regionAt(from.x, from.z);
      if (region < 0 || region !== grid.regionAt(to.x, to.z)) {
        result = 'none';
        return;
      }
      const ac = Math.floor(from.x - minX);
      const ar = Math.floor(from.z - minZ);
      goalC = Math.floor(to.x - minX);
      goalR = Math.floor(to.z - minZ);
      frame(ac, ar, goalC, goalR);
      const startCell = (ar - r0) * width + (ac - c0);
      g[startCell] = 0;
      parent[startCell] = -1;
      seen[startCell] = generation;
      push(startCell, heuristic(ac, ar));
      result = 'pending';
    },
    step(budget) {
      if (result !== 'pending') return result;
      if (pulling) return (result = pull(budget, 0));
      const goal = (goalR - r0) * width + (goalC - c0);
      for (let n = 0; n < budget; ) {
        if (heapSize === 0) return (result = 'none');
        // Every cell taken off the heap counts, stale entries too: a search can pop over 100,000 of those between
        // two expansions, which once made a 1,500-cell step take 15–30 ms.
        const cell = pop();
        expanded += 1;
        n += 1;
        if (closed[cell] === generation) continue;
        if (cell === goal) {
          beginPull(goal);
          return (result = pull(budget, n));
        }
        closed[cell] = generation;
        const c = c0 + (cell % width);
        const r = r0 + Math.floor(cell / width);
        const base = g[cell] ?? 0;
        const here = r * columns + c;
        const hereTop = top[here];
        for (let k = 0; k < 8; k += 1) {
          const dc = DC[k] ?? 0;
          const dr = DR[k] ?? 0;
          const nc = c + dc;
          const nr = r + dr;
          if (!open(nc, nr)) continue;
          if (k >= 4 && (!open(c + dc, r) || !open(c, r + dr))) continue;
          const next = cell + dr * width + dc;
          if (closed[next] === generation) continue;
          // Plain ground to plain ground (most cells) costs nothing more; anything else asks `extra`.
          const there = nr * columns + nc;
          const more =
            top[there] === hereTop && head[there] === 0 && marks[there] === 0
              ? 0
              : extra(here, there);
          if (more < 0) continue;
          const cost = base + (k < 4 ? 1 : DIAGONAL) + more;
          if (seen[next] === generation && cost >= (g[next] ?? 0)) continue;
          seen[next] = generation;
          g[next] = cost;
          parent[next] = cell;
          push(next, cost + heuristic(nc, nr));
        }
      }
      return result;
    },
  };
}

/** The whole search at once (tests, tools); the server spreads its searches over ticks with `createPathfinder`. */
export function findPath(
  grid: WalkGrid,
  from: Point,
  to: Point,
  /** The walker's height (m): the grid's adult by default. */
  height?: number,
): 'none' | Route {
  const pathfinder = createPathfinder(grid);
  pathfinder.start(from, to, height);
  const result = pathfinder.step(Number.POSITIVE_INFINITY);
  return result === 'pending' ? 'none' : result;
}
