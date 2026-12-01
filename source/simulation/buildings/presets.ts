import {
  PARTIES,
  type BuildingConfig,
  type FixtureConfig,
  type PartyId,
} from './config.js';

/**
 * Saved configs: the three houses (phase 1), four shops (phase 2) the civic buildings (phase 3) and the cinema and factories (phase 4). Sizes and heights from art/records/m2-kerala-houses.md and the
 * brief's catalogue; each passes every check in checks.ts.
 */

/** A one-room hut: mud walls on a low earth plinth, a steep coconut-leaf thatch coming low over them. */
export const HOUSE_POOR: BuildingConfig = {
  id: 'house-poor',
  name: 'Poor house (thatched hut)',
  width: 5,
  depth: 4,
  storeys: 1,
  floorHeight: 2.3,
  plinth: 0.15,
  wall: { material: 'mud', thickness: 0.25 },
  roof: { kind: 'thatch', pitch: 40, overhang: 0.6 },
  openings: [
    { face: 'front', kind: 'door', at: -0.8 },
    { face: 'front', kind: 'window', at: 1.2 },
    { face: 'back', kind: 'window', at: 0 },
  ],
  age: 0.5,
};

/** Laterite and whitewash under a tiled hip roof, a veranda with thinna under its lean-to, three steps up. */
export const HOUSE_MIDDLE: BuildingConfig = {
  id: 'house-middle',
  name: 'Middle-class house (tiled)',
  width: 9,
  depth: 7,
  storeys: 1,
  floorHeight: 3,
  plinth: 0.45,
  wall: { material: 'whitewash', thickness: 0.3 },
  roof: { kind: 'tile-hip', pitch: 30, overhang: 0.75 },
  veranda: { depth: 1.8, pillars: 4, thinna: true },
  openings: [
    { face: 'front', kind: 'door', at: 0 },
    { face: 'front', kind: 'window', at: -2.6 },
    { face: 'front', kind: 'window', at: 2.6 },
    { face: 'back', kind: 'door', at: 1.5 },
    { face: 'back', kind: 'window', at: -1.8 },
    { face: 'left', kind: 'window', at: 0 },
    { face: 'right', kind: 'window', at: 0 },
  ],
  age: 0.3,
};

/**
 * Two storeys in colour-washed plaster under a concrete terrace, a pillared veranda with a balcony over it, and an
 * outside stair up the left wall to the upper room's side door.
 */
export const HOUSE_UPPER: BuildingConfig = {
  id: 'house-upper',
  name: 'Upper-class house (two storeys)',
  width: 10,
  depth: 8,
  storeys: 2,
  floorHeight: 3,
  plinth: 0.6,
  wall: { material: 'colourwash', thickness: 0.3, colour: 0xe8d9a8 },
  roof: { kind: 'terrace', pitch: 0, overhang: 0.45 },
  veranda: { depth: 2, pillars: 4, thinna: false },
  stair: { face: 'left' },
  openings: [
    { face: 'front', kind: 'double-door', at: 0 },
    { face: 'front', kind: 'window', at: -3 },
    { face: 'front', kind: 'window', at: 3 },
    { face: 'back', kind: 'door', at: 2 },
    { face: 'back', kind: 'window', at: -2 },
    { face: 'right', kind: 'window', at: -1.5 },
    { face: 'right', kind: 'window', at: 1.5 },
    { face: 'front', kind: 'door', at: 0, storey: 1 },
    { face: 'front', kind: 'window', at: -3, storey: 1 },
    { face: 'front', kind: 'window', at: 3, storey: 1 },
    { face: 'back', kind: 'window', at: -2, storey: 1 },
    { face: 'back', kind: 'window', at: 2, storey: 1 },
    { face: 'right', kind: 'window', at: -1.5, storey: 1 },
    { face: 'right', kind: 'window', at: 1.5, storey: 1 },
    { face: 'left', kind: 'door', at: -2.1, storey: 1 },
  ],
  age: 0.15,
};

/**
 * The village tea shop: an open front shut by eleven planks, a front window, a lean-to over a bench outside, the
 * counter and the tea maker's corner on the right, a long table between two benches on the left, a fan over it.
 * Floor height 3.3 m so the signboard fits under the lean-to.
 */
export const CHAYAKADA: BuildingConfig = {
  id: 'chayakada',
  name: 'Chayakada (tea shop)',
  width: 6.5,
  depth: 5.5,
  storeys: 1,
  floorHeight: 3.3,
  plinth: 0.3,
  wall: { material: 'whitewash', thickness: 0.3 },
  roof: { kind: 'tile-hip', pitch: 30, overhang: 0.75 },
  veranda: { depth: 1.6, pillars: 3, thinna: false },
  openings: [
    {
      face: 'front',
      kind: 'shopfront',
      at: -0.9,
      width: 3.2,
      stack: { face: 'left', at: 1.2 },
    },
    { face: 'front', kind: 'window', at: 1.85 },
    { face: 'back', kind: 'door', at: 1.5 },
    { face: 'right', kind: 'window', at: 0 },
  ],
  fixtures: [
    { kind: 'counter', x: 1.6, z: 0.9, facing: 'left' },
    { kind: 'shelf', x: 1.8, z: 0, facing: 'front' },
    { kind: 'table', x: -1.3, z: -0.6, facing: 'front', length: 2 },
    { kind: 'bench', x: -1.3, z: -1.25, facing: 'front', length: 2 },
    { kind: 'bench', x: -1.3, z: 0.05, facing: 'back', length: 2 },
    { kind: 'bench', x: 1.85, z: 2.95, facing: 'front', length: 1.6 },
    { kind: 'switchboard', x: 0.3, z: 0, facing: 'front' },
    { kind: 'lamp', x: 0, z: 0.9, facing: 'front' },
    { kind: 'fan', x: -1.3, z: -0.6, facing: 'front' },
  ],
  sign: {
    malayalam: 'ശ്രീ ഭഗവതി ടീ സ്റ്റാൾ',
    english: 'SREE BHAGAVATHI TEA STALL',
    ground: 0xf2e3b0,
    ink: 0x8b1a1a,
  },
  age: 0.45,
};

/**
 * The provision shop (palacharakku kada): twelve numbered planks across the front, stacked by the right wall when
 * open; a long counter behind them with a passage to reach the planks, shelves on the back and left walls.
 */
export const PALACHARAKKU_KADA: BuildingConfig = {
  id: 'palacharakku-kada',
  name: 'Palacharakku kada (provision shop)',
  width: 5,
  depth: 4.5,
  storeys: 1,
  floorHeight: 3.3,
  plinth: 0.45,
  wall: { material: 'colourwash', thickness: 0.3, colour: 0xcfe0c3 },
  roof: { kind: 'tile-hip', pitch: 30, overhang: 0.75 },
  openings: [
    {
      face: 'front',
      kind: 'shopfront',
      at: 0,
      width: 3.4,
      stack: { face: 'right', at: 0.45 },
    },
    { face: 'back', kind: 'door', at: -1.2 },
  ],
  fixtures: [
    { kind: 'counter', x: -0.3, z: 1, facing: 'front', length: 3 },
    { kind: 'shelf', x: -0.9, z: 0, facing: 'front', length: 2.6 },
    { kind: 'shelf', x: 0, z: -0.6, facing: 'right', length: 1.4 },
    { kind: 'switchboard', x: 0, z: 1, facing: 'left' },
    { kind: 'lamp', x: 0, z: 0, facing: 'front' },
  ],
  sign: {
    malayalam: 'മാധവൻ സ്റ്റോഴ്സ്',
    english: 'MADHAVAN STORES',
    ground: 0x1f4e8c,
    ink: 0xffffff,
  },
  age: 0.35,
};

/** A one-chair barber shop under an asbestos-sheet roof: the chair facing the mirror, a waiting bench. */
export const BARBER_SHOP: BuildingConfig = {
  id: 'barber-shop',
  name: 'Barber shop',
  width: 4,
  depth: 3.6,
  storeys: 1,
  floorHeight: 2.8,
  plinth: 0.3,
  wall: { material: 'colourwash', thickness: 0.25, colour: 0xb8d8e8 },
  roof: { kind: 'ac-sheet', pitch: 12, overhang: 0.5 },
  openings: [
    { face: 'front', kind: 'door', at: -0.6 },
    { face: 'front', kind: 'window', at: 0.85 },
  ],
  fixtures: [
    { kind: 'mirror', x: 0.3, z: 0, facing: 'front' },
    { kind: 'barber-chair', x: 0.3, z: -0.6, facing: 'back' },
    { kind: 'bench', x: -1.575, z: 0.2, facing: 'right', length: 1.4 },
    { kind: 'switchboard', x: 0, z: 1, facing: 'left' },
    { kind: 'lamp', x: 0.3, z: -0.3, facing: 'front' },
  ],
  sign: {
    malayalam: 'ഹെയർ കട്ടിംഗ് സലൂൺ',
    english: 'HAIR CUTTING SALOON',
    ground: 0xffffff,
    ink: 0x1b5e20,
  },
  age: 0.4,
};

/** The ration shop: a door, a grilled counter window to be served through, a bench for the queue on the veranda. */
export const RATION_SHOP: BuildingConfig = {
  id: 'ration-shop',
  name: 'Ration shop',
  width: 6,
  depth: 5,
  storeys: 1,
  floorHeight: 3,
  plinth: 0.45,
  wall: { material: 'whitewash', thickness: 0.3 },
  roof: { kind: 'tile-hip', pitch: 30, overhang: 0.75 },
  veranda: { depth: 1.6, pillars: 3, thinna: false },
  openings: [
    { face: 'front', kind: 'door', at: -1.6 },
    { face: 'front', kind: 'hatch', at: 0.5 },
    { face: 'front', kind: 'window', at: 1.8 },
    { face: 'back', kind: 'door', at: 1.5 },
    { face: 'right', kind: 'window', at: 0 },
  ],
  fixtures: [
    { kind: 'counter', x: 0.5, z: 1.5, facing: 'front', length: 1.6 },
    { kind: 'shelf', x: 1, z: 0, facing: 'front', length: 3 },
    { kind: 'bench', x: -2.825, z: 3.15, facing: 'right', length: 1.1 },
    { kind: 'switchboard', x: -0.8, z: 0, facing: 'front' },
    { kind: 'lamp', x: 0.5, z: 1, facing: 'front' },
  ],
  sign: {
    malayalam: 'അംഗീകൃത റേഷൻ കട നമ്പർ 112',
    english: 'AUTHORISED RATION DEPOT No. 112',
    ground: 0xfdf6e3,
    ink: 0xb71c1c,
  },
  age: 0.5,
};

/**
 * A party office: one rented room with its door and window on the lane, the party's board over them, its slogan
 * painted down the left wall, and its flag on a pole in front. Built for any of the fictional parties.
 */
export function partyOffice(party: PartyId): BuildingConfig {
  const p = PARTIES[party];
  const ground = p.bands[0] ?? 0xc62828;
  return {
    id: 'party-office',
    name: `Party office (${p.name})`,
    width: 4.5,
    depth: 4,
    storeys: 1,
    floorHeight: 3,
    plinth: 0.3,
    wall: { material: 'whitewash', thickness: 0.25 },
    roof: { kind: 'tile-hip', pitch: 30, overhang: 0.6 },
    openings: [
      { face: 'front', kind: 'door', at: -0.9 },
      { face: 'front', kind: 'window', at: 0.95 },
    ],
    fixtures: [
      { kind: 'table', x: 0, z: -0.6, facing: 'front', length: 1.4 },
      { kind: 'bench', x: 0, z: -1.3, facing: 'front', length: 1.4 },
      { kind: 'bench', x: -1.825, z: 0.6, facing: 'right', length: 1.2 },
      { kind: 'switchboard', x: 0, z: 1, facing: 'left' },
      { kind: 'lamp', x: 0, z: 0, facing: 'front' },
      { kind: 'flagpole', x: 1.5, z: 3.5, facing: 'front' },
    ],
    sign: {
      malayalam: `${p.malayalam} ഓഫീസ്`,
      english: `${p.name.toUpperCase()} OFFICE`,
      ground,
      ink: p.ink,
    },
    paintings: [
      {
        face: 'left',
        at: 0,
        width: 3,
        malayalam: `${p.malayalam} സിന്ദാബാദ്`,
        english: `${p.name.toUpperCase()} ZINDABAD`,
        ground,
        ink: p.ink,
      },
    ],
    party,
    age: 0.5,
  };
}

export const PARTY_OFFICE: BuildingConfig = partyOffice('janapatha-vedi');

/** The reading room (vayanashala): two reading tables between benches, a shelf of books, a veranda under a lean-to. */
export const VAYANASHALA: BuildingConfig = {
  id: 'vayanashala',
  name: 'Vayanashala (reading room)',
  width: 7,
  depth: 5,
  storeys: 1,
  floorHeight: 3,
  plinth: 0.45,
  wall: { material: 'whitewash', thickness: 0.3 },
  roof: { kind: 'tile-hip', pitch: 30, overhang: 0.75 },
  veranda: { depth: 1.4, pillars: 3, thinna: false },
  openings: [
    { face: 'front', kind: 'door', at: 0 },
    { face: 'front', kind: 'window', at: -2.2 },
    { face: 'front', kind: 'window', at: 2.2 },
    { face: 'back', kind: 'window', at: -2.2 },
    { face: 'back', kind: 'window', at: 2.2 },
    { face: 'left', kind: 'window', at: 0 },
    { face: 'right', kind: 'window', at: 0 },
  ],
  fixtures: [
    { kind: 'table', x: -1.6, z: 0, facing: 'front' },
    { kind: 'table', x: 1.6, z: 0, facing: 'front' },
    { kind: 'bench', x: -1.6, z: -0.65, facing: 'front' },
    { kind: 'bench', x: -1.6, z: 0.65, facing: 'back' },
    { kind: 'bench', x: 1.6, z: -0.65, facing: 'front' },
    { kind: 'bench', x: 1.6, z: 0.65, facing: 'back' },
    { kind: 'shelf', x: 0, z: 0, facing: 'front', length: 2.4 },
    { kind: 'switchboard', x: 1, z: 0, facing: 'back' },
    { kind: 'lamp', x: -1.6, z: 0, facing: 'front' },
    { kind: 'lamp', x: 1.6, z: 0, facing: 'front' },
  ],
  sign: {
    malayalam: 'പുലരി ഗ്രന്ഥശാല & വായനശാല',
    english: 'PULARI GRANDHASALA & VAYANASALA',
    ground: 0x2e5e3a,
    ink: 0xfff8e1,
  },
  age: 0.4,
};

/** A bus waiting shed: open to the road, a concrete slab on its back and side walls and two corner pillars, a long bench. */
export const BUS_SHED: BuildingConfig = {
  id: 'bus-shed',
  name: 'Bus waiting shed',
  width: 5,
  depth: 2.5,
  storeys: 1,
  floorHeight: 2.7,
  plinth: 0.3,
  wall: { material: 'whitewash', thickness: 0.25 },
  roof: { kind: 'terrace', pitch: 0, overhang: 0.45, parapet: false },
  openings: [],
  open: ['front'],
  fixtures: [{ kind: 'bench', x: 0, z: -0.8, facing: 'front', length: 3.6 }],
  age: 0.6,
};

/** The toddy shop (kallu shappu): bare laterite under a low thatch, tables and benches, the counter by the back. */
export const TODDY_SHOP: BuildingConfig = {
  id: 'toddy-shop',
  name: 'Toddy shop (kallu shappu)',
  width: 6,
  depth: 5,
  storeys: 1,
  floorHeight: 3,
  plinth: 0.3,
  wall: { material: 'laterite', thickness: 0.3 },
  roof: { kind: 'thatch', pitch: 40, overhang: 0.6 },
  openings: [
    { face: 'front', kind: 'door', at: -1.5 },
    { face: 'front', kind: 'window', at: 1.2 },
    { face: 'back', kind: 'door', at: 1.5 },
    { face: 'right', kind: 'window', at: 0 },
  ],
  fixtures: [
    { kind: 'counter', x: 1.2, z: -1.4, facing: 'front', length: 2 },
    { kind: 'table', x: -1.2, z: 0.2, facing: 'front', length: 1.6 },
    { kind: 'bench', x: -1.2, z: -0.45, facing: 'front', length: 1.6 },
    { kind: 'bench', x: -1.2, z: 0.85, facing: 'back', length: 1.6 },
    { kind: 'lamp', x: 0, z: 0, facing: 'front' },
  ],
  sign: {
    malayalam: 'കള്ളു ഷാപ്പ് നം. 7',
    english: 'TODDY SHOP No. 7',
    ground: 0xffffff,
    ink: 0x111111,
  },
  age: 0.6,
};

/**
 * A rural cinema: a long asbestos-roofed hall, the screen on the back wall, bench class near it and chair class
 * behind, a projection booth over the two entrances with its stair up the left wall, two ticket windows, side exits,
 * film posters by the windows.
 */
export const CINEMA: BuildingConfig = {
  id: 'cinema',
  name: 'Cinema theatre (rural)',
  width: 12,
  depth: 28,
  storeys: 1,
  floorHeight: 6,
  plinth: 0.45,
  wall: { material: 'colourwash', thickness: 0.3, colour: 0xe6d3b3 },
  roof: { kind: 'ac-sheet', pitch: 15, overhang: 0.6 },
  booth: { depth: 3, floor: 3.2, stair: 'left' },
  openings: [
    { face: 'front', kind: 'double-door', at: -1.6 },
    { face: 'front', kind: 'double-door', at: 1.6 },
    { face: 'front', kind: 'hatch', at: -4 },
    { face: 'front', kind: 'hatch', at: 4 },
    { face: 'left', kind: 'double-door', at: 0 },
    { face: 'left', kind: 'double-door', at: -9 },
    { face: 'right', kind: 'double-door', at: 0 },
    { face: 'right', kind: 'double-door', at: 9 },
  ],
  fixtures: [
    { kind: 'screen', x: 0, z: 0, facing: 'front', length: 8 },
    { kind: 'bench', x: -2.6, z: -8.0, facing: 'back', length: 4, back: true },
    { kind: 'bench', x: 2.6, z: -8.0, facing: 'back', length: 4, back: true },
    { kind: 'bench', x: -2.6, z: -7.1, facing: 'back', length: 4, back: true },
    { kind: 'bench', x: 2.6, z: -7.1, facing: 'back', length: 4, back: true },
    { kind: 'bench', x: -2.6, z: -6.2, facing: 'back', length: 4, back: true },
    { kind: 'bench', x: 2.6, z: -6.2, facing: 'back', length: 4, back: true },
    { kind: 'bench', x: -2.6, z: -5.3, facing: 'back', length: 4, back: true },
    { kind: 'bench', x: 2.6, z: -5.3, facing: 'back', length: 4, back: true },
    { kind: 'bench', x: -2.6, z: -4.4, facing: 'back', length: 4, back: true },
    { kind: 'bench', x: 2.6, z: -4.4, facing: 'back', length: 4, back: true },
    { kind: 'bench', x: -2.6, z: -3.5, facing: 'back', length: 4, back: true },
    { kind: 'bench', x: 2.6, z: -3.5, facing: 'back', length: 4, back: true },
    { kind: 'bench', x: -2.6, z: -2.6, facing: 'back', length: 4, back: true },
    { kind: 'bench', x: 2.6, z: -2.6, facing: 'back', length: 4, back: true },
    { kind: 'bench', x: -2.6, z: -1.7, facing: 'back', length: 4, back: true },
    { kind: 'bench', x: 2.6, z: -1.7, facing: 'back', length: 4, back: true },
    { kind: 'chair-row', x: -2.6, z: 0.5, facing: 'back', length: 4 },
    { kind: 'chair-row', x: 2.6, z: 0.5, facing: 'back', length: 4 },
    { kind: 'chair-row', x: -2.6, z: 1.4, facing: 'back', length: 4 },
    { kind: 'chair-row', x: 2.6, z: 1.4, facing: 'back', length: 4 },
    { kind: 'chair-row', x: -2.6, z: 2.3, facing: 'back', length: 4 },
    { kind: 'chair-row', x: 2.6, z: 2.3, facing: 'back', length: 4 },
    { kind: 'chair-row', x: -2.6, z: 3.2, facing: 'back', length: 4 },
    { kind: 'chair-row', x: 2.6, z: 3.2, facing: 'back', length: 4 },
    { kind: 'chair-row', x: -2.6, z: 4.1, facing: 'back', length: 4 },
    { kind: 'chair-row', x: 2.6, z: 4.1, facing: 'back', length: 4 },
    { kind: 'lamp', x: 0, z: -4, facing: 'front' },
    { kind: 'lamp', x: 0, z: 4, facing: 'front' },
  ],
  sign: {
    malayalam: 'നീലാംബരി ടാക്കീസ്',
    english: 'NEELAMBARI TALKIES',
    ground: 0x7b1f2b,
    ink: 0xffe9a8,
  },
  paintings: [
    {
      face: 'front',
      at: -5.15,
      width: 0.9,
      malayalam: 'കായൽ കാറ്റ്',
      english: 'KAAYAL KAATTU',
      ground: 0x1d4f6b,
      ink: 0xfff3c4,
    },
    {
      face: 'front',
      at: 5.15,
      width: 0.9,
      malayalam: 'മഴപ്പാട്ട്',
      english: 'MAZHAPPAATTU',
      ground: 0x6b2d1d,
      ink: 0xfff3c4,
    },
  ],
  age: 0.4,
};

/** A tile works: a long shed open to the yard, the kiln at one end, drying racks, the chimney behind. */
export const TILE_FACTORY: BuildingConfig = {
  id: 'tile-factory',
  name: 'Tile factory',
  width: 20,
  depth: 10,
  storeys: 1,
  floorHeight: 4.5,
  plinth: 0.15,
  wall: { material: 'laterite', thickness: 0.3 },
  roof: { kind: 'tile-gable', pitch: 25, overhang: 0.75 },
  open: ['front'],
  openings: [{ face: 'back', kind: 'door', at: 0 }],
  fixtures: [
    { kind: 'kiln', x: 6.5, z: -2.5, facing: 'front' },
    { kind: 'drying-rack', x: -6, z: -2, facing: 'front' },
    { kind: 'drying-rack', x: -2, z: -2, facing: 'front' },
    { kind: 'drying-rack', x: 2, z: -2, facing: 'front' },
    { kind: 'table', x: -6, z: 2, facing: 'front' },
    { kind: 'table', x: -2, z: 2, facing: 'front' },
    { kind: 'chimney', x: 6.5, z: -7.5, facing: 'front' },
  ],
  sign: {
    malayalam: 'നിള ടൈൽ വർക്സ്',
    english: 'NILA TILE WORKS',
    ground: 0xf2e3b0,
    ink: 0x7b1f1f,
  },
  age: 0.6,
};

/** A village rice mill: plank-shuttered front, the diesel engine driving the huller, a platform scale. */
export const RICE_MILL: BuildingConfig = {
  id: 'rice-mill',
  name: 'Rice mill',
  width: 8,
  depth: 6,
  storeys: 1,
  floorHeight: 4,
  plinth: 0.3,
  wall: { material: 'whitewash', thickness: 0.3 },
  roof: { kind: 'tile-hip', pitch: 30, overhang: 0.75 },
  openings: [
    {
      face: 'front',
      kind: 'shopfront',
      at: 0,
      width: 3,
      stack: { face: 'right', at: 0 },
    },
    { face: 'back', kind: 'door', at: -2.5 },
    { face: 'left', kind: 'window', at: 0 },
  ],
  fixtures: [
    { kind: 'engine', x: -2, z: -1.5, facing: 'front' },
    { kind: 'huller', x: 1, z: -1.4, facing: 'front' },
    { kind: 'scale', x: 2.8, z: 1.5, facing: 'front' },
    { kind: 'switchboard', x: 0, z: 2, facing: 'right' },
    { kind: 'lamp', x: 0, z: 0, facing: 'front' },
  ],
  sign: {
    malayalam: 'ശ്രീ മുരുകൻ റൈസ് മിൽ',
    english: 'SREE MURUGAN RICE MILL',
    ground: 0xffffff,
    ink: 0x1b5e20,
  },
  age: 0.5,
};

/** A cashew factory: a long tiled shed of work tables, women on stools either side, the roasting drum in a corner. */
export const CASHEW_FACTORY: BuildingConfig = {
  id: 'cashew-factory',
  name: 'Cashew factory',
  width: 18,
  depth: 8,
  storeys: 1,
  floorHeight: 3.5,
  plinth: 0.3,
  wall: { material: 'whitewash', thickness: 0.3 },
  roof: { kind: 'tile-gable', pitch: 25, overhang: 0.75 },
  openings: [
    { face: 'front', kind: 'window', at: -7.5 },
    { face: 'front', kind: 'double-door', at: -4 },
    { face: 'front', kind: 'window', at: -1.2 },
    { face: 'front', kind: 'window', at: 1.2 },
    { face: 'front', kind: 'double-door', at: 4 },
    { face: 'front', kind: 'window', at: 7.5 },
    { face: 'back', kind: 'window', at: -6 },
    { face: 'back', kind: 'window', at: -2 },
    { face: 'back', kind: 'window', at: 2 },
    { face: 'back', kind: 'window', at: 6 },
    { face: 'left', kind: 'window', at: 0 },
    { face: 'right', kind: 'window', at: 0 },
  ],
  fixtures: [
    { kind: 'table', x: -6, z: 0, facing: 'front', length: 3 },
    { kind: 'stool', x: -7.1, z: -0.65, facing: 'front' },
    { kind: 'stool', x: -7.1, z: 0.65, facing: 'back' },
    { kind: 'stool', x: -6.4, z: -0.65, facing: 'front' },
    { kind: 'stool', x: -6.4, z: 0.65, facing: 'back' },
    { kind: 'stool', x: -5.6, z: -0.65, facing: 'front' },
    { kind: 'stool', x: -5.6, z: 0.65, facing: 'back' },
    { kind: 'stool', x: -4.9, z: -0.65, facing: 'front' },
    { kind: 'stool', x: -4.9, z: 0.65, facing: 'back' },
    { kind: 'table', x: -2, z: 0, facing: 'front', length: 3 },
    { kind: 'stool', x: -3.1, z: -0.65, facing: 'front' },
    { kind: 'stool', x: -3.1, z: 0.65, facing: 'back' },
    { kind: 'stool', x: -2.4, z: -0.65, facing: 'front' },
    { kind: 'stool', x: -2.4, z: 0.65, facing: 'back' },
    { kind: 'stool', x: -1.6, z: -0.65, facing: 'front' },
    { kind: 'stool', x: -1.6, z: 0.65, facing: 'back' },
    { kind: 'stool', x: -0.9, z: -0.65, facing: 'front' },
    { kind: 'stool', x: -0.9, z: 0.65, facing: 'back' },
    { kind: 'table', x: 2, z: 0, facing: 'front', length: 3 },
    { kind: 'stool', x: 0.9, z: -0.65, facing: 'front' },
    { kind: 'stool', x: 0.9, z: 0.65, facing: 'back' },
    { kind: 'stool', x: 1.6, z: -0.65, facing: 'front' },
    { kind: 'stool', x: 1.6, z: 0.65, facing: 'back' },
    { kind: 'stool', x: 2.4, z: -0.65, facing: 'front' },
    { kind: 'stool', x: 2.4, z: 0.65, facing: 'back' },
    { kind: 'stool', x: 3.1, z: -0.65, facing: 'front' },
    { kind: 'stool', x: 3.1, z: 0.65, facing: 'back' },
    { kind: 'table', x: 6, z: 0, facing: 'front', length: 3 },
    { kind: 'stool', x: 4.9, z: -0.65, facing: 'front' },
    { kind: 'stool', x: 4.9, z: 0.65, facing: 'back' },
    { kind: 'stool', x: 5.6, z: -0.65, facing: 'front' },
    { kind: 'stool', x: 5.6, z: 0.65, facing: 'back' },
    { kind: 'stool', x: 6.4, z: -0.65, facing: 'front' },
    { kind: 'stool', x: 6.4, z: 0.65, facing: 'back' },
    { kind: 'stool', x: 7.1, z: -0.65, facing: 'front' },
    { kind: 'stool', x: 7.1, z: 0.65, facing: 'back' },
    { kind: 'roaster', x: 7, z: -2.9, facing: 'front' },
    { kind: 'lamp', x: -4, z: 0, facing: 'front' },
    { kind: 'lamp', x: 4, z: 0, facing: 'front' },
  ],
  sign: {
    malayalam: 'കായൽ കശുവണ്ടി ഫാക്ടറി',
    english: 'KAAYAL CASHEW FACTORY',
    ground: 0xffffff,
    ink: 0x6d3b12,
  },
  age: 0.5,
};

/** A coir co-operative's shed: open to the yard under thatch, three ratts for spinning yarn. */
export const COIR_SHED: BuildingConfig = {
  id: 'coir-shed',
  name: 'Coir shed',
  width: 10,
  depth: 5,
  storeys: 1,
  floorHeight: 3.3,
  plinth: 0.15,
  wall: { material: 'mud', thickness: 0.25 },
  roof: { kind: 'thatch', pitch: 35, overhang: 0.6 },
  open: ['front'],
  openings: [],
  fixtures: [
    { kind: 'ratt', x: -3, z: 0, facing: 'front' },
    { kind: 'ratt', x: 0, z: 0, facing: 'front' },
    { kind: 'ratt', x: 3, z: 0, facing: 'front' },
    { kind: 'bench', x: 0, z: -1.6, facing: 'front', length: 3 },
  ],
  sign: {
    malayalam: 'കയർ സഹകരണ സംഘം നം. 42',
    english: 'COIR CO-OPERATIVE SOCIETY No. 42',
    ground: 0xf2e3b0,
    ink: 0x3e2a14,
  },
  age: 0.6,
};

/**
 * A classroom block of rooms side by side along x (its front +z): each room a door near its front corner, a window,
 * a blackboard on the back wall, the teacher's table and chair before it, and rows of desks with benches facing it.
 * Rooms are divided by wooden screens that stop short of the front, as in a 1980s Lower Primary school.
 */
function classrooms(
  rooms: number,
  roomWidth: number,
  inner: number,
): FixtureConfig[] {
  const out: FixtureConfig[] = [];
  const half = (rooms * roomWidth) / 2;
  const back = -inner / 2;
  for (let r = 0; r < rooms; r++) {
    const c = -half + (r + 0.5) * roomWidth;
    out.push(
      { kind: 'blackboard', x: c, z: 0, facing: 'front' },
      { kind: 'table', x: c, z: back + 1.05, facing: 'front', length: 1.2 },
      { kind: 'chair', x: c, z: back + 0.45, facing: 'front' },
      { kind: 'lamp', x: c, z: 0, facing: 'front' },
    );
    for (const z of [back + 2.05, back + 3.45])
      for (const side of [-1, 1]) {
        out.push({
          kind: 'school-desk',
          x: c + side * 1.4,
          z,
          facing: 'front',
          length: 2.4,
        });
        out.push({
          kind: 'bench',
          x: c + side * 1.4,
          z: z + 0.55,
          facing: 'back',
          length: 2.4,
        });
      }
    if (r > 0)
      out.push({
        kind: 'partition',
        x: -half + r * roomWidth,
        z: -0.5,
        facing: 'right',
        length: inner - 1,
      });
  }
  return out;
}

const SCHOOL_ROOMS = { rooms: 4, width: 7, depth: 6.5, wall: 0.3 } as const;

/** The village Lower Primary school: classes 1 to 4 in one long tiled block, a veranda on the playground side, the bell. */
export const SCHOOL: BuildingConfig = {
  id: 'school',
  name: 'School (Lower Primary, classes 1–4)',
  width: SCHOOL_ROOMS.rooms * SCHOOL_ROOMS.width,
  depth: SCHOOL_ROOMS.depth,
  storeys: 1,
  floorHeight: 3.3,
  plinth: 0.45,
  wall: { material: 'whitewash', thickness: SCHOOL_ROOMS.wall },
  roof: { kind: 'tile-gable', pitch: 25, overhang: 0.75 },
  veranda: { depth: 2, pillars: 8, thinna: false },
  openings: [-10.5, -3.5, 3.5, 10.5].flatMap((c) => [
    { face: 'front' as const, kind: 'door' as const, at: c + 2 },
    { face: 'front' as const, kind: 'window' as const, at: c - 1.5 },
    { face: 'back' as const, kind: 'window' as const, at: c + 2.3 },
    { face: 'back' as const, kind: 'window' as const, at: c - 2.3 },
  ]),
  fixtures: [
    ...classrooms(
      SCHOOL_ROOMS.rooms,
      SCHOOL_ROOMS.width,
      SCHOOL_ROOMS.depth - 2 * SCHOOL_ROOMS.wall,
    ),
    { kind: 'school-bell', x: -12, z: 8.6, facing: 'front' },
  ],
  sign: {
    malayalam: 'ഗവ. എൽ.പി. സ്കൂൾ',
    english: 'GOVT. L.P. SCHOOL',
    ground: 0xf2e3b0,
    ink: 0x1b3a8a,
  },
  age: 0.45,
};

/** The school's wing: the headmaster's room, the staff room and the store, each with its own door. */
export const SCHOOL_WING: BuildingConfig = {
  id: 'school-wing',
  name: 'School wing (headmaster, staff room, store)',
  width: 27,
  depth: 5.5,
  storeys: 1,
  floorHeight: 3.3,
  plinth: 0.45,
  wall: { material: 'whitewash', thickness: 0.3 },
  roof: { kind: 'tile-gable', pitch: 25, overhang: 0.75 },
  veranda: { depth: 1.5, pillars: 7, thinna: false },
  openings: [-9, 0, 9].flatMap((c) => [
    { face: 'front' as const, kind: 'door' as const, at: c + 2.5 },
    { face: 'front' as const, kind: 'window' as const, at: c - 1.5 },
    { face: 'back' as const, kind: 'window' as const, at: c },
  ]),
  fixtures: [
    { kind: 'partition', x: -4.5, z: -0.5, facing: 'right', length: 3.9 },
    { kind: 'partition', x: 4.5, z: -0.5, facing: 'right', length: 3.9 },
    // Headmaster's room.
    { kind: 'table', x: -9, z: -0.9, facing: 'front', length: 1.4 },
    { kind: 'chair', x: -9, z: -1.6, facing: 'front' },
    { kind: 'chair', x: -9.5, z: 0.1, facing: 'back' },
    { kind: 'chair', x: -8.5, z: 0.1, facing: 'back' },
    { kind: 'shelf', x: -11.5, z: 0, facing: 'front', length: 1.6 },
    // Staff room.
    { kind: 'table', x: 0, z: -0.3, facing: 'front', length: 2.4 },
    { kind: 'chair', x: -0.6, z: -1.0, facing: 'front' },
    { kind: 'chair', x: 0.6, z: -1.0, facing: 'front' },
    { kind: 'chair', x: -0.6, z: 0.4, facing: 'back' },
    { kind: 'chair', x: 0.6, z: 0.4, facing: 'back' },
    // Store.
    { kind: 'shelf', x: 9, z: 0, facing: 'front', length: 3 },
    { kind: 'sack-stack', x: 11.6, z: 0.8, facing: 'front' },
    ...[-9, 0, 9].map((x) => ({
      kind: 'lamp' as const,
      x,
      z: 0,
      facing: 'front' as const,
    })),
  ],
  age: 0.45,
};

/** A row of shops under one roof, sharing inside walls: each its own plank shutters, counter, shelf and lamp. */
function shopRow(
  id: string,
  name: string,
  shops: number,
  sign: BuildingConfig['sign'],
): BuildingConfig {
  const width = 6.1;
  const half = (shops * width) / 2;
  const centres = Array.from(
    { length: shops },
    (_, i) => -half + (i + 0.5) * width,
  );
  return {
    id,
    name,
    width: shops * width,
    depth: 5.4,
    storeys: 1,
    floorHeight: 3.3,
    plinth: 0.45,
    wall: { material: 'colourwash', thickness: 0.3, colour: 0xe9dcc0 },
    roof: { kind: 'tile-gable', pitch: 25, overhang: 0.75 },
    veranda: { depth: 1.4, pillars: shops + 1, thinna: false },
    openings: centres.map((c) => ({
      face: 'front' as const,
      kind: 'shopfront' as const,
      at: c,
      width: 3.4,
      stack: { face: 'back' as const, at: -(c + 2) },
    })),
    fixtures: [
      ...centres.slice(1).map((c) => ({
        kind: 'inner-wall' as const,
        x: c - width / 2,
        z: 0,
        facing: 'right' as const,
        length: 5.4 - 0.6,
      })),
      ...centres.flatMap((c) => [
        {
          kind: 'counter' as const,
          x: c,
          z: 0.5,
          facing: 'front' as const,
          length: 2.4,
        },
        {
          kind: 'shelf' as const,
          x: c,
          z: 0,
          facing: 'front' as const,
          length: 3,
        },
        { kind: 'lamp' as const, x: c, z: 0, facing: 'front' as const },
      ]),
    ],
    ...(sign ? { sign } : {}),
    age: 0.5,
  };
}

export const EAST_SHOPS = shopRow('east-shops', 'Shop row (east bazaar)', 4, {
  malayalam: 'ശ്രീ ലക്ഷ്മി ബിൽഡിംഗ്സ്',
  english: 'SREE LAKSHMI BUILDINGS',
  ground: 0x7b1f2b,
  ink: 0xfff3c4,
});
export const WEST_SHOPS = shopRow('west-shops', 'Shop row (west bazaar)', 4, {
  malayalam: 'ചന്ത റോഡ് ബിൽഡിംഗ്സ്',
  english: 'MARKET ROAD BUILDINGS',
  ground: 0x1f4e8c,
  ink: 0xffffff,
});

/** The police station: the office at the front, the lock-up behind an inside wall with its own barred door. */
export const POLICE_STATION: BuildingConfig = {
  id: 'police-station',
  name: 'Police station',
  width: 8,
  depth: 12,
  storeys: 1,
  floorHeight: 3.3,
  plinth: 0.45,
  wall: { material: 'colourwash', thickness: 0.3, colour: 0xe6c9a0 },
  roof: { kind: 'tile-hip', pitch: 30, overhang: 0.75 },
  veranda: { depth: 2, pillars: 4, thinna: false },
  openings: [
    { face: 'front', kind: 'door', at: -1 },
    { face: 'front', kind: 'window', at: 2 },
    { face: 'left', kind: 'window', at: 2 },
    { face: 'right', kind: 'window', at: -2 },
    // The lock-up's door, on its side wall, and its barred window at the back.
    { face: 'right', kind: 'door', at: 3.5 },
    { face: 'back', kind: 'window', at: 0 },
  ],
  fixtures: [
    { kind: 'inner-wall', x: 0, z: -1.5, facing: 'front', length: 8 - 0.6 },
    { kind: 'desk', x: 0.5, z: 1.5, facing: 'front', length: 1.4 },
    // The officer sits at the desk's open front; a visitor faces him across it.
    { kind: 'chair', x: 0.5, z: 2.55, facing: 'back' },
    { kind: 'chair', x: 0.5, z: 0.5, facing: 'front' },
    { kind: 'shelf', x: 0, z: 2, facing: 'left', length: 2 },
    { kind: 'bench', x: -2.5, z: 6.85, facing: 'front', length: 1.6 },
    { kind: 'bench', x: 0, z: -3.9, facing: 'right', length: 1.6 },
    { kind: 'lamp', x: 0, z: 2, facing: 'front' },
    { kind: 'lamp', x: 0, z: -3.5, facing: 'front' },
  ],
  sign: {
    malayalam: 'പോലീസ് സ്റ്റേഷൻ',
    english: 'POLICE STATION',
    ground: 0x1b2a4a,
    ink: 0xffffff,
  },
  age: 0.4,
};

/** The primary health centre: waiting benches on the veranda, the doctor's room, the dispensary window, a two-bed ward. */
export const HEALTH_CENTRE: BuildingConfig = {
  id: 'health-centre',
  name: 'Primary health centre',
  width: 12,
  depth: 8,
  storeys: 1,
  floorHeight: 3.3,
  plinth: 0.45,
  wall: { material: 'whitewash', thickness: 0.3 },
  roof: { kind: 'tile-hip', pitch: 30, overhang: 0.75 },
  veranda: { depth: 1.8, pillars: 5, thinna: false },
  openings: [
    { face: 'front', kind: 'window', at: -4.8 },
    { face: 'front', kind: 'door', at: -3 },
    { face: 'front', kind: 'hatch', at: 2.5 },
    { face: 'front', kind: 'door', at: 4.8 },
    { face: 'back', kind: 'window', at: -3 },
    { face: 'back', kind: 'window', at: 3 },
    { face: 'left', kind: 'window', at: 1.5 },
  ],
  fixtures: [
    { kind: 'inner-wall', x: -2.6, z: 0, facing: 'front', length: 6.2 },
    { kind: 'inner-wall', x: 3.6, z: 0, facing: 'front', length: 4.2 },
    { kind: 'inner-wall', x: 0, z: 1.9, facing: 'right', length: 3.6 },
    // Doctor's room.
    { kind: 'exam-table', x: -4.5, z: 2, facing: 'right' },
    { kind: 'table', x: -2, z: 1, facing: 'front', length: 1.2 },
    { kind: 'chair', x: -2, z: 0.45, facing: 'front' },
    // Dispensary.
    { kind: 'counter', x: 2.5, z: 2.6, facing: 'front', length: 1.6 },
    { kind: 'shelf', x: 0, z: 1.8, facing: 'left', length: 2.4 },
    // Ward.
    { kind: 'cot', x: -3, z: -2.95, facing: 'front' },
    { kind: 'cot', x: 3, z: -2.95, facing: 'front' },
    // Waiting, on the veranda.
    { kind: 'bench', x: -0.75, z: 4.2, facing: 'front', length: 1.5 },
    ...[-3, 3].map((x) => ({
      kind: 'lamp' as const,
      x,
      z: 2,
      facing: 'front' as const,
    })),
    { kind: 'lamp', x: 0, z: -2, facing: 'front' },
  ],
  sign: {
    malayalam: 'പ്രാഥമികാരോഗ്യ കേന്ദ്രം',
    english: 'PRIMARY HEALTH CENTRE',
    ground: 0xffffff,
    ink: 0x1b5e20,
  },
  age: 0.4,
};

/** A godown: a long closed shed with a plank-shuttered loading front, sacks stacked inside, the platform scale. */
export const GODOWN: BuildingConfig = {
  id: 'godown',
  name: 'Godown',
  width: 20,
  depth: 8,
  storeys: 1,
  floorHeight: 4.2,
  plinth: 0.6,
  wall: { material: 'laterite', thickness: 0.3 },
  roof: { kind: 'ac-sheet', pitch: 15, overhang: 0.6 },
  openings: [
    {
      face: 'front',
      kind: 'shopfront',
      at: -4,
      width: 3,
      stack: { face: 'left', at: 2.5 },
    },
    { face: 'front', kind: 'door', at: 4 },
    { face: 'back', kind: 'window', at: -5 },
    { face: 'back', kind: 'window', at: 5 },
  ],
  fixtures: [
    ...[-7, -3.5, 0, 3.5, 7].map((x) => ({
      kind: 'sack-stack' as const,
      x,
      z: -2.5,
      facing: 'front' as const,
    })),
    ...[-7, 7].map((x) => ({
      kind: 'sack-stack' as const,
      x,
      z: 0,
      facing: 'front' as const,
    })),
    { kind: 'scale', x: 1, z: 2.3, facing: 'front' },
    { kind: 'lamp', x: -4, z: 0, facing: 'front' },
    { kind: 'lamp', x: 4, z: 0, facing: 'front' },
  ],
  sign: {
    malayalam: 'ഗോഡൗൺ',
    english: 'GODOWN',
    ground: 0xf2e3b0,
    ink: 0x3e2a14,
  },
  age: 0.6,
};

/** The bus stand: a long shed open to the yard on its concrete slab, benches along the back, the timing board. */
export const BUS_STAND: BuildingConfig = {
  id: 'bus-stand',
  name: 'Bus stand',
  width: 20,
  depth: 5,
  storeys: 1,
  floorHeight: 3.2,
  plinth: 0.3,
  wall: { material: 'whitewash', thickness: 0.3 },
  roof: { kind: 'terrace', pitch: 0, overhang: 0.6, parapet: false },
  open: ['front'],
  openings: [],
  fixtures: [
    ...[-6.5, 0, 6.5].map((x) => ({
      kind: 'bench' as const,
      x,
      z: -1.6,
      facing: 'front' as const,
      length: 4,
    })),
    { kind: 'blackboard', x: -7, z: 0, facing: 'front', length: 1.8 },
    ...[-6, 0, 6].map((x) => ({
      kind: 'lamp' as const,
      x,
      z: 0,
      facing: 'front' as const,
    })),
  ],
  sign: {
    malayalam: 'ബസ് സ്റ്റാൻഡ്',
    english: 'BUS STAND',
    ground: 0xf2e3b0,
    ink: 0x7b1f1f,
  },
  age: 0.5,
};

/** The village temple's sreekovil: a square shrine under a steep pyramidal roof, its mukhamandapam, lamp pillar and flag mast before it. Visit only. */
export const TEMPLE: BuildingConfig = {
  id: 'temple',
  name: 'Temple (sreekovil)',
  width: 4.5,
  depth: 4.5,
  storeys: 1,
  floorHeight: 3.4,
  plinth: 0.9,
  wall: { material: 'laterite', thickness: 0.4 },
  roof: { kind: 'tile-hip', pitch: 40, overhang: 0.8 },
  veranda: { depth: 1.8, pillars: 4, thinna: false },
  openings: [{ face: 'front', kind: 'double-door', at: 0 }],
  fixtures: [
    { kind: 'lamp-pillar', x: 0, z: 7, facing: 'front' },
    { kind: 'kodimaram', x: 0, z: 9, facing: 'front' },
  ],
  age: 0.6,
};

/** A village church: the nave under a tiled gable with its porch, pews facing the altar rail, the bell tower beside and the kurishady. Visit only. */
export const CHURCH: BuildingConfig = {
  id: 'church',
  name: 'Church',
  width: 8,
  depth: 16,
  storeys: 1,
  floorHeight: 5,
  plinth: 0.6,
  wall: { material: 'whitewash', thickness: 0.35 },
  roof: { kind: 'tile-gable', pitch: 35, overhang: 0.6 },
  veranda: { depth: 2, pillars: 2, thinna: false },
  openings: [
    { face: 'front', kind: 'double-door', at: 0 },
    { face: 'left', kind: 'double-door', at: 5.5 },
    { face: 'right', kind: 'double-door', at: -5.5 },
    ...[-5, -1, 1.5].flatMap((at) => [
      { face: 'left' as const, kind: 'window' as const, at },
      { face: 'right' as const, kind: 'window' as const, at: -at },
    ]),
  ],
  fixtures: [
    ...[-3, -2, -1, 0, 1, 2, 3, 4].flatMap((z) =>
      [-1.9, 1.9].map((x) => ({
        kind: 'pew' as const,
        x,
        z,
        facing: 'back' as const,
      })),
    ),
    { kind: 'altar-rail', x: 0, z: -4.8, facing: 'front', length: 6 },
    { kind: 'table', x: 0, z: -6.6, facing: 'front', length: 2 },
    { kind: 'lamp', x: 0, z: 2, facing: 'front' },
    { kind: 'lamp', x: 0, z: -4, facing: 'front' },
    { kind: 'bell-tower', x: -6.5, z: -2, facing: 'front' },
    { kind: 'kurishu', x: 6.2, z: 6, facing: 'front' },
  ],
  sign: {
    malayalam: 'സെന്റ് മേരീസ് പള്ളി',
    english: "ST. MARY'S CHURCH",
    ground: 0xffffff,
    ink: 0x1b3a8a,
  },
  age: 0.4,
};

/** A village mosque in the old Kerala manner: a tiled roof on wide eaves, a deep veranda, the minaret and the ablution tank beside. Visit only. */
export const MOSQUE: BuildingConfig = {
  id: 'mosque',
  name: 'Mosque (Juma Masjid)',
  width: 10,
  depth: 9,
  storeys: 1,
  floorHeight: 3.6,
  plinth: 0.6,
  wall: { material: 'whitewash', thickness: 0.35 },
  roof: { kind: 'tile-hip', pitch: 35, overhang: 1 },
  veranda: { depth: 1.8, pillars: 5, thinna: false },
  openings: [
    { face: 'front', kind: 'double-door', at: 0 },
    { face: 'front', kind: 'window', at: -3 },
    { face: 'front', kind: 'window', at: 3 },
    { face: 'left', kind: 'window', at: -2 },
    { face: 'left', kind: 'window', at: 2 },
    { face: 'right', kind: 'window', at: -2 },
    { face: 'right', kind: 'window', at: 2 },
  ],
  fixtures: [
    { kind: 'lamp', x: -2, z: 0, facing: 'front' },
    { kind: 'lamp', x: 2, z: 0, facing: 'front' },
    { kind: 'minaret', x: 7, z: 3, facing: 'front' },
    { kind: 'ablution-tank', x: 7.5, z: -2.5, facing: 'front' },
  ],
  sign: {
    malayalam: 'ജുമാ മസ്ജിദ്',
    english: 'JUMA MASJID',
    ground: 0x1b5e20,
    ink: 0xffffff,
  },
  age: 0.4,
};

/** The village's own small cinema ("talkies"), sized for the ground there is: 8 × 16 m, booth over the entrances. */
export const CINEMA_VILLAGE: BuildingConfig = {
  id: 'cinema-village',
  name: 'Cinema (village talkies)',
  width: 8,
  depth: 16,
  storeys: 1,
  floorHeight: 5.5,
  plinth: 0.3,
  wall: { material: 'colourwash', thickness: 0.3, colour: 0xe6d3b3 },
  roof: { kind: 'ac-sheet', pitch: 15, overhang: 0.6 },
  booth: { depth: 2.5, floor: 2.6, stair: 'left' },
  openings: [
    { face: 'front', kind: 'double-door', at: -1.6 },
    { face: 'front', kind: 'double-door', at: 1.6 },
    { face: 'front', kind: 'hatch', at: -3 },
    { face: 'front', kind: 'hatch', at: 3 },
    { face: 'left', kind: 'double-door', at: -5 },
    { face: 'right', kind: 'double-door', at: -5 },
  ],
  fixtures: [
    { kind: 'screen', x: 0, z: 0, facing: 'front', length: 6 },
    {
      kind: 'bench',
      x: -1.55,
      z: -5.6,
      facing: 'back',
      length: 2.3,
      back: true,
    },
    { kind: 'bench', x: 1.9, z: -5.6, facing: 'back', length: 3, back: true },
    {
      kind: 'bench',
      x: -1.55,
      z: -4.7,
      facing: 'back',
      length: 2.3,
      back: true,
    },
    { kind: 'bench', x: 1.9, z: -4.7, facing: 'back', length: 3, back: true },
    {
      kind: 'bench',
      x: -1.55,
      z: -3.8,
      facing: 'back',
      length: 2.3,
      back: true,
    },
    { kind: 'bench', x: 1.9, z: -3.8, facing: 'back', length: 3, back: true },
    {
      kind: 'bench',
      x: -1.55,
      z: -2.9,
      facing: 'back',
      length: 2.3,
      back: true,
    },
    { kind: 'bench', x: 1.9, z: -2.9, facing: 'back', length: 3, back: true },
    {
      kind: 'bench',
      x: -1.55,
      z: -2.0,
      facing: 'back',
      length: 2.3,
      back: true,
    },
    { kind: 'bench', x: 1.9, z: -2.0, facing: 'back', length: 3, back: true },
    {
      kind: 'bench',
      x: -1.55,
      z: -1.1,
      facing: 'back',
      length: 2.3,
      back: true,
    },
    { kind: 'bench', x: 1.9, z: -1.1, facing: 'back', length: 3, back: true },
    { kind: 'chair-row', x: -1.55, z: 0.2, facing: 'back', length: 2.3 },
    { kind: 'chair-row', x: 1.9, z: 0.2, facing: 'back', length: 3 },
    { kind: 'chair-row', x: -1.55, z: 1.2, facing: 'back', length: 2.3 },
    { kind: 'chair-row', x: 1.9, z: 1.2, facing: 'back', length: 3 },
    { kind: 'chair-row', x: -1.55, z: 2.2, facing: 'back', length: 2.3 },
    { kind: 'chair-row', x: 1.9, z: 2.2, facing: 'back', length: 3 },
    { kind: 'chair-row', x: -1.55, z: 3.2, facing: 'back', length: 2.3 },
    { kind: 'chair-row', x: 1.9, z: 3.2, facing: 'back', length: 3 },
    { kind: 'chair-row', x: -1.55, z: 4.2, facing: 'back', length: 2.3 },
    { kind: 'chair-row', x: 1.9, z: 4.2, facing: 'back', length: 3 },
    { kind: 'lamp', x: 0, z: -3, facing: 'front' },
    { kind: 'lamp', x: 0, z: 2, facing: 'front' },
  ],
  sign: {
    malayalam: 'നീലാംബരി ടാക്കീസ്',
    english: 'NEELAMBARI TALKIES',
    ground: 0x7b1f2b,
    ink: 0xffe9a8,
  },
  age: 0.4,
};

/** A small cashew-shelling shed for the village: two work tables with stools both sides, the roaster in a corner. */
export const CASHEW_FACTORY_VILLAGE: BuildingConfig = {
  id: 'cashew-factory-village',
  name: 'Cashew factory (village shed)',
  width: 10,
  depth: 6,
  storeys: 1,
  floorHeight: 3.3,
  plinth: 0.3,
  wall: { material: 'whitewash', thickness: 0.3 },
  roof: { kind: 'tile-gable', pitch: 25, overhang: 0.75 },
  openings: [
    { face: 'front', kind: 'window', at: -3.2 },
    { face: 'front', kind: 'window', at: 0 },
    { face: 'front', kind: 'double-door', at: 3.2 },
    { face: 'back', kind: 'window', at: -3 },
    { face: 'back', kind: 'window', at: 3 },
  ],
  fixtures: [
    { kind: 'table', x: -2.5, z: 0, facing: 'front', length: 3 },
    { kind: 'stool', x: -3.6, z: -0.65, facing: 'front' },
    { kind: 'stool', x: -3.6, z: 0.65, facing: 'back' },
    { kind: 'stool', x: -2.9, z: -0.65, facing: 'front' },
    { kind: 'stool', x: -2.9, z: 0.65, facing: 'back' },
    { kind: 'stool', x: -2.1, z: -0.65, facing: 'front' },
    { kind: 'stool', x: -2.1, z: 0.65, facing: 'back' },
    { kind: 'stool', x: -1.4, z: -0.65, facing: 'front' },
    { kind: 'stool', x: -1.4, z: 0.65, facing: 'back' },
    { kind: 'table', x: 2.5, z: 0, facing: 'front', length: 3 },
    { kind: 'stool', x: 1.4, z: -0.65, facing: 'front' },
    { kind: 'stool', x: 1.4, z: 0.65, facing: 'back' },
    { kind: 'stool', x: 2.1, z: -0.65, facing: 'front' },
    { kind: 'stool', x: 2.1, z: 0.65, facing: 'back' },
    { kind: 'stool', x: 2.9, z: -0.65, facing: 'front' },
    { kind: 'stool', x: 2.9, z: 0.65, facing: 'back' },
    { kind: 'stool', x: 3.6, z: -0.65, facing: 'front' },
    { kind: 'stool', x: 3.6, z: 0.65, facing: 'back' },
    { kind: 'roaster', x: 3.5, z: -2, facing: 'front' },
    { kind: 'lamp', x: -2.5, z: 0, facing: 'front' },
    { kind: 'lamp', x: 2.5, z: 0, facing: 'front' },
  ],
  sign: {
    malayalam: 'കായൽ കശുവണ്ടി ഫാക്ടറി',
    english: 'KAAYAL CASHEW FACTORY',
    ground: 0xffffff,
    ink: 0x6d3b12,
  },
  age: 0.5,
};

export const PRESETS: readonly BuildingConfig[] = [
  HOUSE_POOR,
  HOUSE_MIDDLE,
  HOUSE_UPPER,
  CHAYAKADA,
  PALACHARAKKU_KADA,
  BARBER_SHOP,
  RATION_SHOP,
  PARTY_OFFICE,
  VAYANASHALA,
  BUS_SHED,
  TODDY_SHOP,
  CINEMA,
  TILE_FACTORY,
  RICE_MILL,
  CASHEW_FACTORY,
  COIR_SHED,
  SCHOOL,
  SCHOOL_WING,
  EAST_SHOPS,
  WEST_SHOPS,
  POLICE_STATION,
  HEALTH_CENTRE,
  GODOWN,
  BUS_STAND,
  TEMPLE,
  CHURCH,
  MOSQUE,
  CINEMA_VILLAGE,
  CASHEW_FACTORY_VILLAGE,
];
