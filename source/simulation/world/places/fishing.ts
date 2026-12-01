import { CHAYAKADA } from '../../buildings/index.js';
import type { PowerConfig } from '../power/config.js';
import type { PlaceConfig } from '../types.js';
import { vary } from '../vary.js';
import { fieldBlock, house } from './helpers.js';

/**
 * Meenkadavu, the fishing hamlet on the river's west bank in the north-west (spec revision 1, item 6): a laterite road
 * north from Vayalkara's toddy lane over the north canal, houses either side of it between the road and the river,
 * a chayakada, the kadavu with its ferry to the east bank, the fishing vallams, and a wayside shrine. West of it a
 * mud track runs through the north lowland past scattered houses, beside a block of paddy. Placeholder name until the
 * Malayalam pass.
 */
/** Meenkadavu's grid: a 25 kVA DP at the end of the 11 kV branch from Vayalkara, LT past the chayakada. */
const FISHING_POWER: PowerConfig = {
  transformers: [
    {
      id: 'tr-meenkadavu',
      name: 'Meenkadavu DP',
      x: -550,
      z: -974,
      turns: 0,
      kva: 25,
      feeder: 'fd-west',
    },
  ],
  lines: [
    {
      id: 'lt-meenkadavu',
      kind: 'lt',
      from: 'tr-meenkadavu',
      side: 'left',
      legs: [{ road: 'fishing-road-b', dir: 1, start: 340, end: 400 }],
    },
  ],
};

export const FISHING: PlaceConfig = {
  id: 'fishing',
  name: 'Meenkadavu',
  bounds: { minX: -2000, maxX: -100, minZ: -1500, maxZ: -650 },
  spawn: { x: -533, z: -1045 },
  nodes: [
    { id: 'fishing-fork', x: -700, z: -700 },
    { id: 'fishing-end', x: -525, z: -1180, name: 'Meenkadavu' },
    { id: 'nw-track-end', x: -1350, z: -700 },
  ],
  roads: [
    {
      id: 'fishing-road-a',
      name: 'Kadavu road',
      kind: 'laterite',
      from: 'toddy-end',
      to: 'fishing-fork',
      features: [{ kind: 'culvert', s: { x: -700, z: -330 } }],
    },
    {
      id: 'fishing-road-b',
      name: 'Kadavu road',
      kind: 'laterite',
      from: 'fishing-fork',
      to: 'fishing-end',
      via: [
        { x: -692, z: -800 },
        { x: -645, z: -880 },
        { x: -575, z: -930 },
        { x: -532, z: -990 },
        { x: -525, z: -1060 },
        { x: -525, z: -1120 },
      ],
    },
    {
      id: 'nw-track',
      name: 'Bund track',
      kind: 'mud',
      from: 'fishing-fork',
      to: 'nw-track-end',
    },
  ],
  paddy: [
    ...fieldBlock(
      'field-h',
      { minX: -1700, maxX: -760, minZ: -1320, maxZ: -760 },
      10,
      8,
    ),
  ],
  plots: [
    // Between the road and the river (fronts west, −x).
    house('fs-house-1', 'poor', -510, -1010, 3, 'fishing-road-b', 1, {
      age: 0.7,
    }),
    house('fs-house-2', 'poor', -510, -1035, 3, 'fishing-road-b', 2, {
      age: 0.6,
    }),
    house('fs-house-3', 'middle', -508, -1095, 3, 'fishing-road-b', 2, {
      colour: 0xd9e3e8,
      age: 0.55,
      trim: 0x2f5d50,
    }),
    house('fs-house-4', 'poor', -510, -1125, 3, 'fishing-road-b', 1, {
      age: 0.75,
    }),
    // The road's west side (fronts east, +x).
    {
      id: 'fs-chayakada',
      building: vary(CHAYAKADA, 'fs-chayakada', { age: 0.7 }),
      x: -541,
      z: -1000,
      turns: 1,
      frontage: 'fishing-road-b',
    },
    house('fs-house-5', 'poor', -540, -1030, 1, 'fishing-road-b', 1, {
      age: 0.65,
    }),
    house('fs-house-6', 'middle', -543, -1065, 1, 'fishing-road-b', 2, {
      colour: 0xe8dcc0,
      age: 0.5,
      trim: 0x8a2f2f,
    }),
    house('fs-house-7', 'poor', -540, -1100, 1, 'fishing-road-b', 1, {
      age: 0.6,
    }),
    // Scattered along the bund track: north side fronts south (+z), south side north (−z).
    house('nw-house-1', 'middle', -950, -712, 0, 'nw-track', 2, {
      colour: 0xe0d2b0,
      age: 0.6,
      trim: 0x3c5a7a,
    }),
    house('nw-house-2', 'poor', -1100, -690, 2, 'nw-track', 1, { age: 0.7 }),
    house('nw-house-3', 'poor', -1250, -710, 0, 'nw-track', 1, { age: 0.65 }),
    // On the north path east of the river (fronts north, −z).
    house('np-house-1', 'middle', -150, -962, 2, 'north-path', 1, {
      colour: 0xe3d3b8,
      age: 0.5,
      trim: 0x2f5d50,
    }),
  ],
  props: [
    { id: 'fs-well-1', kind: 'well', x: -502, z: -1022 },
    { id: 'fs-well-2', kind: 'well', x: -553, z: -1047 },
    { id: 'nw-well-1', kind: 'well', x: -961, z: -712 },
    { id: 'nw-well-2', kind: 'well', x: -1110, z: -684 },
    { id: 'nw-well-3', kind: 'well', x: -1260, z: -712 },
    { id: 'np-well-1', kind: 'well', x: -165, z: -958 },
  ],
  spots: [
    { id: 'tea-fs-chayakada', kind: 'tea', x: -533, z: -998, capacity: 6 },
    { id: 'work-fs-nets', kind: 'work', x: -495, z: -1075, capacity: 4 },
    { id: 'work-fs-drying', kind: 'work', x: -497, z: -1145, capacity: 3 },
    {
      id: 'aalthara-fs-kadavu',
      kind: 'aalthara',
      x: -505,
      z: -1062,
      capacity: 4,
    },
    // A wayside shrine (a kurishady cross on its pedestal, no building) at the road's end by the bank.
    {
      id: 'worship-fs-shrine',
      kind: 'worship',
      x: -512,
      z: -1160,
      capacity: 3,
    },
    { id: 'play-fs-ground', kind: 'play', x: -550, z: -1140, capacity: 6 },
    { id: 'wander-fs-bank', kind: 'wander', x: -495, z: -1190, capacity: 3 },
    { id: 'work-field-h', kind: 'work', x: -1200, z: -1000, capacity: 3 },
    {
      id: 'wander-east-bank-north',
      kind: 'wander',
      x: -430,
      z: -900,
      capacity: 3,
    },
  ],
  parking: [
    { id: 'ferry-fish', vehicle: 'vanji', at: { kadavu: 'k-fish-e' } },
    {
      id: 'fs-vallam-1',
      vehicle: 'vanji',
      at: { kadavu: 'k-fish-w', side: 'left' },
    },
    {
      id: 'fs-vallam-2',
      vehicle: 'vanji',
      at: { kadavu: 'k-fish-w', side: 'right' },
    },
    {
      id: 'fs-cycle-1',
      vehicle: 'bicycle',
      at: { plot: 'fs-house-5', side: 'left', lean: true },
    },
    {
      id: 'fs-cycle-2',
      vehicle: 'bicycle',
      at: { plot: 'fs-house-3', side: 'right', lean: true },
    },
  ],
  animals: [
    { id: 'fs-hens', animal: 'hen', x: -550, z: -1035, count: 3, range: 12 },
    {
      id: 'fs-rooster',
      animal: 'rooster',
      x: -552,
      z: -1033,
      count: 1,
      range: 12,
    },
    { id: 'fs-cat', animal: 'cat', x: -507, z: -1011, count: 1, range: 15 },
    { id: 'fs-dog', animal: 'dog', x: -532, z: -1065, count: 1, range: 40 },
    { id: 'nw-hens', animal: 'hen', x: -944, z: -707, count: 2, range: 12 },
  ],
  roadside: {
    boards: [
      {
        id: 'board-meenkadavu',
        road: 'fishing-road-b',
        at: 300,
        side: 'left',
        toward: 1,
        malayalam: 'മീൻകടവ്',
        english: 'MEENKADAVU',
      },
    ],
  },
  power: FISHING_POWER,
  greenery: [
    {
      id: 'fs-bank-palms',
      area: { minX: -505, maxX: -488, minZ: -1250, maxZ: -900 },
      kinds: [
        { kind: 'coconut-palm', share: 0.85 },
        { kind: 'mango', share: 0.15 },
      ],
      spacing: 7,
      seed: 401,
    },
    {
      id: 'fs-gardens',
      area: { minX: -575, maxX: -548, minZ: -1150, maxZ: -980 },
      kinds: [
        { kind: 'coconut-palm', share: 0.6 },
        { kind: 'mango', share: 0.15 },
        { kind: 'plantain', share: 0.25 },
      ],
      spacing: 8,
      seed: 402,
    },
    {
      id: 'fs-palms-north',
      area: { minX: -740, maxX: -580, minZ: -1320, maxZ: -1000 },
      kinds: [
        { kind: 'coconut-palm', share: 0.9 },
        { kind: 'plantain', share: 0.1 },
      ],
      spacing: 9,
      seed: 403,
    },
    {
      id: 'nw-track-palms',
      area: { minX: -1350, maxX: -720, minZ: -750, maxZ: -570 },
      kinds: [
        { kind: 'coconut-palm', share: 0.75 },
        { kind: 'mango', share: 0.1 },
        { kind: 'jackfruit', share: 0.1 },
        { kind: 'plantain', share: 0.05 },
      ],
      spacing: 10,
      seed: 404,
    },
    {
      id: 'ne-bank-groves',
      area: { minX: -420, maxX: -110, minZ: -1400, maxZ: -700 },
      kinds: [
        { kind: 'coconut-palm', share: 0.7 },
        { kind: 'arecanut', share: 0.2 },
        { kind: 'mango', share: 0.1 },
      ],
      spacing: 12,
      seed: 405,
    },
  ],
};
