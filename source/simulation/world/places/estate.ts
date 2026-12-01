import { CHAYAKADA, PALACHARAKKU_KADA } from '../../buildings/index.js';
import type { PowerConfig } from '../power/config.js';
import type { PlaceConfig } from '../types.js';
import { vary } from '../vary.js';
import { fieldBlock, house } from './helpers.js';

/**
 * Thottam, the estate lines in the south (spec revision 1, item 6): a coconut and arecanut estate whose workers live
 * in two rows of small houses facing each other across the lane, the manager's bungalow on its own drive, a chayakada
 * and a store at the gate, a wayside shrine. A village road runs south to it from the main road east of the junction
 * past a few houses and coconut gardens; a mud track goes on west to the river bank. West of the river, a block of
 * paddy. Placeholder name until the Malayalam pass.
 */
/** Thottam's grid: the 11 kV branch down the south road, a 25 kVA DP at the estate gate, LT along the drive past the shops. */
const ESTATE_POWER: PowerConfig = {
  transformers: [
    {
      id: 'tr-thottam',
      name: 'Thottam DP',
      x: 40,
      z: 975,
      turns: 0,
      kva: 25,
      feeder: 'fd-market',
    },
  ],
  lines: [
    {
      id: 'ht-estate',
      kind: 'ht',
      from: 'ht-market',
      side: 'left',
      legs: [{ road: 'south-road', dir: 1, start: 14, end: 835 }],
    },
    {
      id: 'lt-thottam',
      kind: 'lt',
      from: 'tr-thottam',
      side: 'right',
      legs: [{ road: 'estate-drive', dir: 1, start: 14, end: 75 }],
    },
  ],
};

export const ESTATE: PlaceConfig = {
  id: 'estate',
  name: 'Thottam',
  bounds: { minX: -2000, maxX: 700, minZ: 550, maxZ: 1500 },
  spawn: { x: 0, z: 990 },
  nodes: [
    { id: 'estate-gate', x: 30, z: 960, name: 'Thottam' },
    { id: 'estate-west', x: -170, z: 960 },
    { id: 'estate-far', x: -220, z: 960 },
    { id: 'estate-drive-end', x: 175, z: 958 },
    { id: 'sw-track-end', x: -360, z: 1030 },
  ],
  roads: [
    {
      id: 'south-road',
      name: 'Estate road',
      kind: 'village',
      from: 'south-turn',
      to: 'estate-gate',
      via: [
        { x: 92, z: 190 },
        { x: 90, z: 320 },
        { x: 80, z: 480 },
        { x: 64, z: 640 },
        { x: 48, z: 800 },
        { x: 36, z: 900 },
      ],
      features: [
        { kind: 'bus-stop', s: { x: 83, z: 450 }, side: 'left' },
        { kind: 'bus-stop', s: { x: 83, z: 450 }, side: 'right' },
      ],
    },
    {
      id: 'estate-lane',
      name: 'Estate lines',
      kind: 'village',
      from: 'estate-gate',
      to: 'estate-west',
      features: [{ kind: 'bus-stop', s: { x: -120, z: 960 }, side: 'left' }],
    },
    // The bus's turning circle at the lane's west end (radius 25 m).
    {
      id: 'estate-turn-a',
      name: 'Estate lines',
      kind: 'village',
      from: 'estate-west',
      to: 'estate-far',
      via: [
        { x: -177.3, z: 942.3 },
        { x: -195, z: 935 },
        { x: -212.7, z: 942.3 },
      ],
    },
    {
      id: 'estate-turn-b',
      name: 'Estate lines',
      kind: 'village',
      from: 'estate-far',
      to: 'estate-west',
      via: [
        { x: -212.7, z: 977.7 },
        { x: -195, z: 985 },
        { x: -177.3, z: 977.7 },
      ],
    },
    {
      id: 'estate-drive',
      name: 'Bungalow drive',
      kind: 'laterite',
      from: 'estate-gate',
      to: 'estate-drive-end',
    },
    {
      id: 'sw-track',
      name: 'River track',
      kind: 'mud',
      from: 'estate-far',
      to: 'sw-track-end',
      via: [{ x: -285, z: 985 }],
    },
  ],
  paddy: [
    ...fieldBlock(
      'field-i',
      { minX: -1400, maxX: -620, minZ: 640, maxZ: 1000 },
      8,
      5,
    ),
  ],
  plots: [
    // The lines: the north row fronts south (+z), the south row north (−z).
    ...[-20, -30, -40, -50].map((x, i) =>
      house(
        `es-line-n${i + 1}`,
        'poor',
        x,
        949,
        0,
        'estate-lane',
        i % 2 ? 1 : 2,
        {
          age: 0.7 + i * 0.03,
        },
      ),
    ),
    ...[-20, -30, -40, -50].map((x, i) =>
      house(
        `es-line-s${i + 1}`,
        'poor',
        x,
        971,
        2,
        'estate-lane',
        i % 2 ? 2 : 1,
        {
          age: 0.68 + i * 0.03,
        },
      ),
    ),
    house('es-bungalow', 'upper', 140, 945, 0, 'estate-drive', 2, {
      colour: 0xf3ead2,
      age: 0.3,
      trim: 0x2f5d50,
    }),
    {
      id: 'es-chayakada',
      building: vary(CHAYAKADA, 'es-chayakada', { age: 0.6 }),
      x: 60,
      z: 972,
      turns: 2,
      frontage: 'estate-drive',
    },
    {
      id: 'es-store',
      building: vary(PALACHARAKKU_KADA, 'es-store', { age: 0.55 }),
      x: 85,
      z: 970,
      turns: 2,
      frontage: 'estate-drive',
    },
    // Along the estate road: east side fronts west (−x), west side east (+x).
    house('sr-house-1', 'middle', 105, 400, 3, 'south-road', 2, {
      colour: 0xe8dcc0,
      age: 0.5,
      trim: 0x3c5a7a,
    }),
    house('sr-house-2', 'poor', 60, 560, 1, 'south-road', 1, { age: 0.65 }),
    house('sr-house-3', 'poor', 88, 720, 3, 'south-road', 1, { age: 0.7 }),
    // On the river track (fronts south, +z).
    house('sw-house-1', 'poor', -300, 972, 0, 'sw-track', 1, { age: 0.75 }),
  ],
  props: [
    { id: 'es-well-1', kind: 'well', x: -35, z: 938 },
    { id: 'es-well-2', kind: 'well', x: -35, z: 982 },
    { id: 'es-well-3', kind: 'well', x: 155, z: 944 },
    { id: 'sr-well-1', kind: 'well', x: 118, z: 392 },
    { id: 'sr-well-2', kind: 'well', x: 50, z: 552 },
    { id: 'sr-well-3', kind: 'well', x: 98, z: 728 },
    { id: 'sw-well-1', kind: 'well', x: -310, z: 965 },
  ],
  spots: [
    { id: 'tea-es-chayakada', kind: 'tea', x: 60, z: 964, capacity: 6 },
    { id: 'shop-es-store', kind: 'shop', x: 85, z: 964, capacity: 3 },
    { id: 'work-es-grove-west', kind: 'work', x: -300, z: 1200, capacity: 4 },
    { id: 'work-es-grove-east', kind: 'work', x: 300, z: 1150, capacity: 4 },
    { id: 'work-es-copra', kind: 'work', x: 100, z: 1000, capacity: 3 },
    // A wayside shrine (a small lamp-stand and image under a tree, no building) by the estate gate.
    { id: 'worship-es-shrine', kind: 'worship', x: 10, z: 935, capacity: 3 },
    { id: 'aalthara-es-lines', kind: 'aalthara', x: 0, z: 990, capacity: 4 },
    { id: 'play-es-ground', kind: 'play', x: -60, z: 1010, capacity: 10 },
    { id: 'wander-es-river', kind: 'wander', x: -375, z: 1035, capacity: 3 },
    { id: 'work-field-i', kind: 'work', x: -1000, z: 820, capacity: 3 },
    { id: 'work-sr-gardens', kind: 'work', x: 200, z: 600, capacity: 3 },
  ],
  // R2's far stand: on the estate lane by the lines, two bays for its two buses facing back east; clear of the turning
  // circle's junction by 25 m.
  busStands: [
    { id: 'estate', road: 'estate-lane', s: 146, side: 'right', bays: 2 },
  ],
  parking: [
    {
      id: 'es-car',
      vehicle: 'ambassador',
      at: { plot: 'es-bungalow', porch: true },
    },
    {
      id: 'es-scooter',
      vehicle: 'scooter',
      at: { plot: 'es-store', side: 'front' },
    },
    {
      id: 'es-cycle-1',
      vehicle: 'bicycle',
      at: { plot: 'es-line-n1', side: 'right', lean: true },
    },
    {
      id: 'es-cycle-2',
      vehicle: 'bicycle',
      at: { plot: 'es-chayakada', side: 'front', lean: true },
    },
    {
      id: 'sr-cycle',
      vehicle: 'bicycle',
      at: { plot: 'sr-house-1', side: 'left', lean: true },
    },
  ],
  animals: [
    { id: 'es-hens', animal: 'hen', x: -45, z: 972, count: 3, range: 12 },
    {
      id: 'es-rooster',
      animal: 'rooster',
      x: -45,
      z: 972,
      count: 1,
      range: 12,
    },
    { id: 'es-hens-2', animal: 'hen', x: -15, z: 952, count: 2, range: 12 },
    { id: 'es-dog', animal: 'dog', x: -13, z: 968, count: 1, range: 60 },
    { id: 'es-cat', animal: 'cat', x: -13, z: 968, count: 1, range: 15 },
    { id: 'es-cows', animal: 'cow', x: -100, z: 1040, count: 2, range: 40 },
    { id: 'es-goats', animal: 'goat', x: -150, z: 1010, count: 2, range: 50 },
    { id: 'sr-hens', animal: 'hen', x: 106, z: 400, count: 2, range: 12 },
  ],
  roadside: {
    boards: [
      {
        id: 'board-thottam',
        road: 'south-road',
        at: 800,
        side: 'left',
        toward: 1,
        malayalam: 'തോട്ടം',
        english: 'THOTTAM',
      },
    ],
    stops: [
      {
        road: 'south-road',
        at: { x: 83, z: 450 },
        side: 'left',
        malayalam: 'പുളിമൂട്',
        english: 'PULIMOODU',
      },
      {
        road: 'south-road',
        at: { x: 83, z: 450 },
        side: 'right',
        malayalam: 'പുളിമൂട്',
        english: 'PULIMOODU',
      },
      {
        road: 'estate-lane',
        at: { x: -120, z: 960 },
        side: 'left',
        malayalam: 'തോട്ടം',
        english: 'THOTTAM',
      },
    ],
  },
  power: ESTATE_POWER,
  greenery: [
    {
      id: 'es-grove-west',
      area: { minX: -400, maxX: -240, minZ: 880, maxZ: 1350 },
      kinds: [
        { kind: 'arecanut', share: 0.5 },
        { kind: 'coconut-palm', share: 0.5 },
      ],
      spacing: 8,
      seed: 701,
    },
    {
      id: 'es-grove-south',
      area: { minX: -160, maxX: 240, minZ: 1030, maxZ: 1400 },
      kinds: [
        { kind: 'coconut-palm', share: 0.6 },
        { kind: 'arecanut', share: 0.4 },
      ],
      spacing: 8,
      seed: 702,
    },
    {
      id: 'es-grove-east',
      area: { minX: 200, maxX: 600, minZ: 880, maxZ: 1300 },
      kinds: [
        { kind: 'coconut-palm', share: 0.7 },
        { kind: 'arecanut', share: 0.3 },
      ],
      spacing: 8,
      seed: 703,
    },
    {
      id: 'es-gardens',
      area: { minX: -60, maxX: 20, minZ: 930, maxZ: 990 },
      kinds: [
        { kind: 'plantain', share: 0.4 },
        { kind: 'jackfruit', share: 0.3 },
        { kind: 'croton', share: 0.3 },
      ],
      spacing: 6,
      seed: 704,
    },
    {
      id: 'sr-groves-west',
      area: { minX: -300, maxX: 40, minZ: 300, maxZ: 880 },
      kinds: [
        { kind: 'coconut-palm', share: 0.7 },
        { kind: 'mango', share: 0.1 },
        { kind: 'jackfruit', share: 0.1 },
        { kind: 'plantain', share: 0.1 },
      ],
      spacing: 11,
      seed: 705,
    },
    {
      id: 'sr-groves-east',
      area: { minX: 120, maxX: 500, minZ: 300, maxZ: 880 },
      kinds: [
        { kind: 'coconut-palm', share: 0.7 },
        { kind: 'mango', share: 0.1 },
        { kind: 'jackfruit', share: 0.1 },
        { kind: 'plantain', share: 0.1 },
      ],
      spacing: 11,
      seed: 706,
    },
    {
      id: 'sw-palms',
      area: { minX: -1900, maxX: -1420, minZ: 620, maxZ: 1100 },
      kinds: [
        { kind: 'coconut-palm', share: 0.85 },
        { kind: 'mango', share: 0.15 },
      ],
      spacing: 12,
      seed: 707,
    },
  ],
};
