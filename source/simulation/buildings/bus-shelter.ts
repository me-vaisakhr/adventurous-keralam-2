import type { BuildingConfig } from './config.js';
import { BUS_SHED } from './presets.js';

/**
 * A roadside bus shelter (kaathirippu kendram) at a stop, from the building kit: open to the road and at both ends, its
 * back wall carrying the roof with the corner pillars and the beams over the open sides, a long backed bench along the
 * back wall, the stop's name painted on the board over the front in Malayalam (and English under it).
 *
 * - `concrete`: the panchayat's or the KSRTC's: whitewashed walls under a flat cast slab (the kit's bus shed).
 * - `village`: the older village one: laterite walls under a low tiled gable, its board in the village's colours.
 *
 * Small (3.6 m by 2 m, 3 m to the wall plate: the board hangs under the front beam, clear of heads), so it stands back from the kerb where it fits.
 */
export type BusShelterStyle = 'concrete' | 'village';

export interface BusShelterStop {
  /** The stop's id (the shelter's id is made from it), its name in Malayalam and in English. */
  id: string;
  malayalam: string;
  english: string;
}

/** Open to the road and at both ends (people see the bus coming from under it): the back wall and the pillars carry
 * the roof. */
const OPEN = ['front', 'left', 'right'] as const;

/** The shelter's enclosure (outside, m); its roof's overhang past it is `roof.overhang`. */
export const BUS_SHELTER_SIZE = { width: 3.6, depth: 2, height: 3 } as const;

export function busShelter(
  stop: BusShelterStop,
  style: BusShelterStyle,
): BuildingConfig {
  const { width, depth, height } = BUS_SHELTER_SIZE;
  const bench = {
    kind: 'bench' as const,
    x: 0,
    z: -(depth / 2 - 0.45),
    facing: 'front' as const,
    length: 2.6,
    back: true,
  };
  const name = `Bus shelter, ${stop.english}`;
  if (style === 'concrete')
    return {
      ...BUS_SHED,
      id: `bus-shelter-${stop.id}`,
      name,
      width,
      depth,
      floorHeight: height,
      plinth: 0.2,
      wall: { material: 'whitewash', thickness: 0.2 },
      roof: { kind: 'terrace', pitch: 0, overhang: 0.4, parapet: false },
      open: OPEN,
      fixtures: [bench],
      sign: {
        malayalam: stop.malayalam,
        english: stop.english.toUpperCase(),
        ground: 0xf2c230,
        ink: 0x1a1a1a,
      },
      age: 0.55,
    };
  return {
    ...BUS_SHED,
    id: `bus-shelter-${stop.id}`,
    name,
    width,
    depth,
    floorHeight: height,
    plinth: 0.2,
    wall: { material: 'laterite', thickness: 0.25 },
    roof: { kind: 'tile-gable', pitch: 25, overhang: 0.5 },
    open: OPEN,
    fixtures: [bench],
    sign: {
      malayalam: stop.malayalam,
      english: stop.english.toUpperCase(),
      ground: 0x2e5e3a,
      ink: 0xfff8e1,
    },
    age: 0.7,
  };
}
