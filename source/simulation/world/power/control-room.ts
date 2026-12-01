import type { BuildingConfig } from '../../buildings/index.js';
import type { Plot } from '../types.js';
import type { SubstationConfig } from './config.js';

/**
 * The substation's control room (asset record art/records/m12-power-network.md): a small KSEB office, one storey of
 * whitewashed walls on the kit's laterite plinth under a terrace roof with its parapet, barred windows (the kit bars
 * every window) and a double door facing the yard's gate, the board over it in Malayalam over English. No wired
 * fixtures: the room is fed from the yard's own station transformer, not an LT service drop.
 */
export const KSEB_CONTROL_ROOM: BuildingConfig = {
  id: 'kseb-control-room',
  name: 'KSEB substation control room',
  width: 8,
  depth: 5,
  storeys: 1,
  floorHeight: 3.2,
  plinth: 0.45,
  wall: { material: 'whitewash', thickness: 0.3 },
  roof: { kind: 'terrace', pitch: 0, overhang: 0.3, parapet: true },
  openings: [
    { face: 'front', kind: 'double-door', at: 0 },
    { face: 'front', kind: 'window', at: -2.6 },
    { face: 'front', kind: 'window', at: 2.6 },
    { face: 'back', kind: 'window', at: -2 },
    { face: 'back', kind: 'window', at: 2 },
    { face: 'left', kind: 'window', at: 0 },
    { face: 'right', kind: 'window', at: 0 },
  ],
  fixtures: [
    // The duty operator sits at the desk's open front, toward the door.
    { kind: 'desk', x: -2, z: 0.2, facing: 'front', length: 1.4 },
    { kind: 'chair', x: -2, z: 1.25, facing: 'back' },
    { kind: 'shelf', x: 2, z: -2, facing: 'front', length: 2 },
  ],
  sign: {
    malayalam: 'കെ.എസ്.ഇ.ബി',
    english: 'KSEB',
    ground: 0x1d4f91,
    ink: 0xffffff,
  },
  age: 0.4,
};

/** The room's middle in the yard's own frame (+z toward the gate): the back right corner, clear of both gantries and the transformer. */
const ROOM_AT = { x: 12, z: -9 } as const;

/** The control room's plot id for a substation. */
export const controlRoomId = (substation: string) =>
  `${substation}-control-room`;

/** The control room standing in a substation's yard, turned with it so its door faces the gate and the road. */
export function controlRoomPlot(s: SubstationConfig): Plot {
  const c = [1, 0, -1, 0][s.turns] ?? 1;
  const n = [0, 1, 0, -1][s.turns] ?? 0;
  return {
    id: controlRoomId(s.id),
    building: { ...KSEB_CONTROL_ROOM, id: controlRoomId(s.id) },
    x: s.x + ROOM_AT.x * c + ROOM_AT.z * n,
    z: s.z - ROOM_AT.x * n + ROOM_AT.z * c,
    turns: s.turns,
    frontage: s.road,
  };
}
