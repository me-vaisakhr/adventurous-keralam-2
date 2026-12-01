import type { Area } from '../village.js';

/** Boxes filed by the square cells they touch, so a point finds its few near boxes without a scan. */
export interface CellIndex {
  size: number;
  cells: Map<number, number[]>;
}

const NONE: readonly number[] = [];
/** Cells are keyed as column × KEY + row, offset so negative columns and rows stay distinct. */
const KEY = 1 << 16;
const OFFSET = KEY / 2;
const keyOf = (column: number, row: number) =>
  (column + OFFSET) * KEY + (row + OFFSET);

export function buildCellIndex(
  boxes: readonly Area[],
  size: number,
): CellIndex {
  const cells = new Map<number, number[]>();
  boxes.forEach((box, i) => {
    for (
      let c = Math.floor(box.minX / size);
      c <= Math.floor(box.maxX / size);
      c += 1
    )
      for (
        let r = Math.floor(box.minZ / size);
        r <= Math.floor(box.maxZ / size);
        r += 1
      ) {
        const key = keyOf(c, r);
        const list = cells.get(key);
        if (list) list.push(i);
        else cells.set(key, [i]);
      }
  });
  return { size, cells };
}

/** The boxes filed in the cell holding (x, z): a superset of those containing it. */
export const near = (
  index: CellIndex,
  x: number,
  z: number,
): readonly number[] =>
  index.cells.get(
    keyOf(Math.floor(x / index.size), Math.floor(z / index.size)),
  ) ?? NONE;
