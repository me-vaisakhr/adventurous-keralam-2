import type { Spot } from './village.js';

/**
 * A body of water's surface as a grid of heights, stepped by the shallow-
 * water wave equation: a dent sends a ring out at √(g·depth), the banks
 * (and any solid cells, such as kadavu steps) reflect it, rings cross, and
 * damping lets them die away. A flowing body carries its surface
 * downstream. Fixed steps, pure and deterministic: the same pushes give the
 * same surface on every screen. Spec: docs/superpowers/specs/2026-10-11-paddy-and-water-design.md.
 */
export const WAVES = {
  /** One step of the surface (s): 60 a second, whatever the frame rate. */
  step: 1 / 60,
  /** Each step keeps this share of the motion. */
  damping: 0.99,
  gravity: 9.81,
  /** c·dt/dx must stay below this for the steps to stay stable. */
  maxCourant: 0.7,
} as const;

export interface WaveFieldOptions {
  /** The grid's corner (m), its size in cells, and each cell's width (m). */
  minX: number;
  minZ: number;
  columns: number;
  rows: number;
  cell: number;
  /** The water's depth (m): it sets how fast rings travel. */
  depth: number;
  /** The water's flow (m/s), carrying the surface downstream. */
  flow: Spot;
  /** Cells that are not water (kadavu steps): walls the rings reflect from. */
  solid?: (x: number, z: number) => boolean;
}

export class WaveField {
  readonly minX: number;
  readonly minZ: number;
  readonly columns: number;
  readonly rows: number;
  readonly cell: number;
  /** The surface now: heights above the still water (m), row by row. */
  heights: Float32Array;
  private previous: Float32Array;
  private next: Float32Array;
  private readonly courant2: number;
  private shift: Spot;
  private readonly walls: Uint8Array;

  constructor(options: WaveFieldOptions) {
    const { minX, minZ, columns, rows, cell, depth, flow } = options;
    const courant = (Math.sqrt(WAVES.gravity * depth) * WAVES.step) / cell;
    if (!(courant < WAVES.maxCourant))
      throw new Error(`Wave grid unstable: courant ${courant.toFixed(2)}`);
    this.minX = minX;
    this.minZ = minZ;
    this.columns = columns;
    this.rows = rows;
    this.cell = cell;
    this.courant2 = courant * courant;
    this.shift = {
      x: (flow.x * WAVES.step) / cell,
      z: (flow.z * WAVES.step) / cell,
    };
    const size = columns * rows;
    this.heights = new Float32Array(size);
    this.previous = new Float32Array(size);
    this.next = new Float32Array(size);
    this.walls = new Uint8Array(size);
    if (options.solid)
      for (let row = 0; row < rows; row += 1)
        for (let column = 0; column < columns; column += 1)
          if (
            options.solid(
              minX + (column + 0.5) * cell,
              minZ + (row + 0.5) * cell,
            )
          )
            this.walls[row * columns + column] = 1;
  }

  /** Press the surface down here (m), `strength` deep at the middle, over about `radius`. */
  /**
   * Change the flow (m/s) carrying the surface, keeping the waves already on
   * it: wind drift rising and falling, a canal in spate. It must stay under a
   * cell per step for the carry to stay exact.
   */
  setFlow(flow: Spot): void {
    const shift = {
      x: (flow.x * WAVES.step) / this.cell,
      z: (flow.z * WAVES.step) / this.cell,
    };
    if (!(Math.abs(shift.x) < 1 && Math.abs(shift.z) < 1))
      throw new Error('Wave grid flow too fast for its cells');
    this.shift = shift;
  }

  push(x: number, z: number, strength: number, radius: number): void {
    const reach = Math.ceil((radius * 3) / this.cell);
    const centreColumn = (x - this.minX) / this.cell - 0.5;
    const centreRow = (z - this.minZ) / this.cell - 0.5;
    const spread = 2 * radius * radius;
    for (
      let row = Math.max(0, Math.floor(centreRow) - reach);
      row <= Math.min(this.rows - 1, Math.ceil(centreRow) + reach);
      row += 1
    )
      for (
        let column = Math.max(0, Math.floor(centreColumn) - reach);
        column <= Math.min(this.columns - 1, Math.ceil(centreColumn) + reach);
        column += 1
      ) {
        const index = row * this.columns + column;
        if (this.walls[index]) continue;
        const dx = (column - centreColumn) * this.cell;
        const dz = (row - centreRow) * this.cell;
        const dent = strength * Math.exp(-(dx * dx + dz * dz) / spread);
        // Pressed, not struck: the dent starts at rest and rings out from there.
        this.heights[index] = (this.heights[index] ?? 0) - dent;
        this.previous[index] = (this.previous[index] ?? 0) - dent;
      }
  }

  /** One fixed step of the surface. */
  step(): void {
    const { columns, rows, heights, previous, next, walls } = this;
    const at = (column: number, row: number, own: number) => {
      if (column < 0 || column >= columns || row < 0 || row >= rows) return own;
      const index = row * columns + column;
      return walls[index] ? own : (heights[index] ?? own);
    };
    for (let row = 0; row < rows; row += 1)
      for (let column = 0; column < columns; column += 1) {
        const index = row * columns + column;
        if (walls[index]) {
          next[index] = 0;
          continue;
        }
        const here = heights[index] ?? 0;
        const around =
          at(column - 1, row, here) +
          at(column + 1, row, here) +
          at(column, row - 1, here) +
          at(column, row + 1, here) -
          4 * here;
        next[index] =
          (2 * here - (previous[index] ?? 0) + this.courant2 * around) *
          WAVES.damping;
      }
    this.previous = heights;
    this.heights = next;
    this.next = previous;
    if (this.shift.x !== 0 || this.shift.z !== 0) {
      this.carry(this.heights);
      this.carry(this.previous);
    }
  }

  /** The surface here (m above still water), between cells; 0 off the grid. */
  heightAt(x: number, z: number): number {
    const fx = (x - this.minX) / this.cell - 0.5;
    const fz = (z - this.minZ) / this.cell - 0.5;
    if (fx < 0 || fz < 0 || fx > this.columns - 1 || fz > this.rows - 1)
      return 0;
    return this.sample(this.heights, fx, fz);
  }

  private sample(source: Float32Array, fx: number, fz: number): number {
    const column = Math.min(Math.max(Math.floor(fx), 0), this.columns - 2);
    const row = Math.min(Math.max(Math.floor(fz), 0), this.rows - 2);
    const sx = Math.min(Math.max(fx - column, 0), 1);
    const sz = Math.min(Math.max(fz - row, 0), 1);
    const at = (c: number, r: number) => source[r * this.columns + c] ?? 0;
    const top = at(column, row) + (at(column + 1, row) - at(column, row)) * sx;
    const bottom =
      at(column, row + 1) +
      (at(column + 1, row + 1) - at(column, row + 1)) * sx;
    return top + (bottom - top) * sz;
  }

  /**
   * Carry a layer one step downstream: each cell takes what was upstream of
   * it. The shift is the same everywhere (under a cell), so it is four fixed
   * weights over the upstream neighbours; the grid's edge holds its own.
   */
  private carry(layer: Float32Array): void {
    const { columns, rows, walls } = this;
    const copy = this.next;
    copy.set(layer);
    const sx = this.shift.x;
    const sz = this.shift.z;
    const dx = sx >= 0 ? -1 : 1;
    const dz = sz >= 0 ? -1 : 1;
    const fx = Math.abs(sx);
    const fz = Math.abs(sz);
    const w00 = (1 - fx) * (1 - fz);
    const w10 = fx * (1 - fz);
    const w01 = (1 - fx) * fz;
    const w11 = fx * fz;
    for (let row = 0; row < rows; row += 1) {
      const upRow = Math.min(rows - 1, Math.max(0, row + dz));
      for (let column = 0; column < columns; column += 1) {
        const index = row * columns + column;
        if (walls[index]) continue;
        const upColumn = Math.min(columns - 1, Math.max(0, column + dx));
        layer[index] =
          w00 * (copy[index] ?? 0) +
          w10 * (copy[row * columns + upColumn] ?? 0) +
          w01 * (copy[upRow * columns + column] ?? 0) +
          w11 * (copy[upRow * columns + upColumn] ?? 0);
      }
    }
  }
}
