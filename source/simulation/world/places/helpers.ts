import {
  HOUSE_MIDDLE,
  HOUSE_POOR,
  HOUSE_UPPER,
} from '../../buildings/index.js';
import { PADDY as PADDY_BUND } from '../../paddy.js';
import type { Area } from '../../village.js';
import type { PaddyField, Plot } from '../types.js';
import { vary } from '../vary.js';

/** A house plot: the kit's poor, middle or upper house made this site's own, facing `frontage`, with its residents. */
export const house = (
  id: string,
  kind: 'poor' | 'middle' | 'upper',
  x: number,
  z: number,
  turns: Plot['turns'],
  frontage: string,
  residents: number,
  look: { colour?: number; age?: number; trim?: number },
): Plot => ({
  id,
  building: vary(
    kind === 'poor'
      ? HOUSE_POOR
      : kind === 'middle'
        ? HOUSE_MIDDLE
        : HOUSE_UPPER,
    id,
    look,
  ),
  x,
  z,
  turns,
  frontage,
  residents,
});

/**
 * A block of fields `columns` × `rows`, 0.8 m apart (a bund's foot, `BUND_RIDGE`), each sunk a bund's height under the
 * land, so its bunds (`bunds.ts`) stand about level with the land round the block.
 */
export function fieldBlock(
  id: string,
  area: Area,
  columns: number,
  rows: number,
): PaddyField[] {
  const bund = 0.8;
  const width = (area.maxX - area.minX - bund * (columns - 1)) / columns;
  const depth = (area.maxZ - area.minZ - bund * (rows - 1)) / rows;
  const fields: PaddyField[] = [];
  for (let c = 0; c < columns; c += 1)
    for (let r = 0; r < rows; r += 1) {
      const minX = area.minX + c * (width + bund);
      const minZ = area.minZ + r * (depth + bund);
      fields.push({
        id: `${id}-${c}-${r}`,
        area: { minX, maxX: minX + width, minZ, maxZ: minZ + depth },
        sink: PADDY_BUND.bund.height,
      });
    }
  return fields;
}
