import {
  toVillage,
  turnDirection,
  type Face,
  type PlacedBuilding,
} from '../buildings/index.js';

/** A ground-floor way in: the middle of its hole and the outward direction, in the world. */
export interface Doorway {
  id: string;
  x: number;
  z: number;
  /** Unit plan direction out of the building. */
  nx: number;
  nz: number;
}

const WAYS_IN = new Set(['door', 'double-door', 'shopfront']);

const FACE_OUT: Readonly<Record<Face, { x: number; z: number }>> = {
  front: { x: 0, z: 1 },
  back: { x: 0, z: -1 },
  left: { x: -1, z: 0 },
  right: { x: 1, z: 0 },
};

/** Each ground-storey door, double door and shopfront of a placed building, then each side left open (a shed's). */
export function doorwaysOf(placed: PlacedBuilding): Doorway[] {
  const { half, config } = placed.layout;
  const open = (config.open ?? []).map((face) => {
    const out = FACE_OUT[face];
    const at = toVillage(placed.placement, {
      x: out.x * half.x,
      z: out.z * half.z,
    });
    const n = turnDirection(placed.placement, out);
    return {
      id: `${placed.placement.id}/open-${face}`,
      x: at.x,
      z: at.z,
      nx: n.x,
      nz: n.z,
    };
  });
  return [
    ...placed.layout.openings
      .filter((o) => o.storey === 0 && WAYS_IN.has(o.kind))
      .map((o) => {
        const cx = (o.hole.minX + o.hole.maxX) / 2;
        const cz = (o.hole.minZ + o.hole.maxZ) / 2;
        const at = toVillage(placed.placement, { x: cx, z: cz });
        const out = turnDirection(placed.placement, FACE_OUT[o.face]);
        return {
          id: `${placed.placement.id}/${o.id}`,
          x: at.x,
          z: at.z,
          nx: out.x,
          nz: out.z,
        };
      }),
    ...open,
  ];
}
