import {
  CHAYAKADA,
  CHURCH,
  COIR_SHED,
  PALACHARAKKU_KADA,
  RATION_SHOP,
  TODDY_SHOP,
  VAYANASHALA,
} from '../../buildings/index.js';
import type { PowerConfig } from '../power/config.js';
import type { PlaceConfig } from '../types.js';
import { vary } from '../vary.js';
import { fieldBlock, house } from './helpers.js';

/**
 * Vayalkara, the paddy-and-river village west of the river: three blocks of fields between canals, house clusters
 * along the main road and the paddy loop, the church (its one main place of worship) and a wayside shrine by the
 * pond, the toddy shop by the north canal and the coir shed by the river. West of it the main road runs on across
 * the lowland paddy (blocks d–g) to the map's edge, past a canal and a few houses.
 */

/** Vayalkara's grid: a 63 kVA DP east of the bazaar, LT both sides of the main road, up the loop to the toddy shop, a spur to the church; the 11 kV branch to Meenkadavu leaves across the fields. */
const PADDY_POWER: PowerConfig = {
  transformers: [
    {
      id: 'tr-vayalkara',
      name: 'Vayalkara DP',
      x: -595,
      z: 121,
      turns: 0,
      kva: 63,
      feeder: 'fd-west',
    },
  ],
  lines: [
    {
      id: 'lt-vayalkara-north',
      kind: 'lt',
      from: 'tr-vayalkara',
      side: 'right',
      legs: [
        { road: 'main-paddy', dir: -1, start: { x: -598, z: 112 } },
        { road: 'paddy-loop-a', dir: 1 },
        { road: 'toddy-lane', dir: 1, end: 175 },
      ],
    },
    {
      id: 'lt-vayalkara-south',
      kind: 'lt',
      from: 'tr-vayalkara',
      side: 'left',
      legs: [
        {
          road: 'main-paddy',
          dir: -1,
          start: { x: -598, z: 112 },
          end: { x: -690, z: 112 },
        },
      ],
    },
    {
      id: 'lt-church',
      kind: 'lt',
      from: 'lt-vayalkara-south',
      side: 'left',
      legs: [
        {
          points: [
            { x: -592, z: 130 },
            { x: -586, z: 158 },
          ],
        },
      ],
    },
    {
      // A spur across the open ground south of the bazaar to the pump house on the south canal (record
      // art/records/m12-pump-sets.md): an agricultural connection of its own.
      id: 'lt-pump-south',
      kind: 'lt',
      from: 'lt-vayalkara-south',
      side: 'left',
      legs: [
        {
          points: [
            { x: -692, z: 118 },
            { x: -752, z: 150 },
            { x: -756, z: 232 },
          ],
        },
      ],
    },
    {
      // Across the fields from the main road to Meenkadavu's road, clear of the bazaar's LT both sides.
      id: 'ht-fishing',
      kind: 'ht',
      from: 'ht-west',
      side: 'right',
      legs: [
        {
          points: [
            { x: -592, z: 98 },
            { x: -600, z: 0 },
            { x: -604, z: -100 },
            { x: -640, z: -300 },
          ],
        },
        { road: 'fishing-road-a', dir: 1, start: { x: -700, z: -315 } },
        { road: 'fishing-road-b', dir: 1, end: 325 },
      ],
    },
  ],
};

export const PADDY: PlaceConfig = {
  id: 'paddy',
  name: 'Vayalkara',
  bounds: { minX: -2000, maxX: -400, minZ: -650, maxZ: 550 },
  spawn: { x: -657, z: 104 },
  nodes: [
    { id: 'far-west', x: -1995, z: 112 },
    { id: 'west-end', x: -985, z: 112 },
    {
      id: 'paddy-west',
      x: -900,
      z: 112,
      major: ['main-west-end', 'main-paddy-2'],
    },
    {
      id: 'paddy-junction',
      x: -700,
      z: 112,
      name: 'Vayalkara junction',
      major: ['main-paddy-2', 'main-paddy'],
    },
    { id: 'pl-ne', x: -702, z: -121 },
    { id: 'toddy-end', x: -700, z: -300 },
  ],
  roads: [
    // On west across the lowland paddy to the map's edge, over the west canal.
    {
      id: 'main-west-far',
      name: 'Main road',
      kind: 'main',
      from: 'far-west',
      to: 'west-end',
      features: [{ kind: 'culvert', s: { x: -1500, z: 112 } }],
    },
    {
      id: 'main-west-end',
      name: 'Main road',
      kind: 'main',
      from: 'west-end',
      to: 'paddy-west',
    },
    {
      id: 'main-paddy-2',
      name: 'Main road',
      kind: 'main',
      from: 'paddy-west',
      to: 'paddy-junction',
    },
    {
      id: 'main-paddy',
      name: 'Main road',
      kind: 'main',
      from: 'paddy-junction',
      to: 'bridge-west',
      features: [
        { kind: 'bus-stop', s: { x: -600, z: 112 }, side: 'left' },
        { kind: 'bus-stop', s: { x: -600, z: 112 }, side: 'right' },
      ],
    },
    {
      id: 'paddy-loop-a',
      name: 'Paddy loop',
      kind: 'village',
      from: 'paddy-junction',
      to: 'pl-ne',
      via: [{ x: -701, z: 0 }],
    },
    {
      id: 'paddy-loop-b',
      name: 'Paddy loop',
      kind: 'village',
      from: 'pl-ne',
      to: 'paddy-west',
      via: [
        { x: -716.0, z: -121.5 },
        { x: -730.0, z: -122.0 },
        { x: -744.1, z: -122.0 },
        { x: -758.2, z: -122.0 },
        { x: -772.3, z: -122.0 },
        { x: -786.4, z: -122.0 },
        { x: -800.5, z: -122.0 },
        { x: -814.5, z: -122.0 },
        { x: -828.6, z: -122.0 },
        { x: -842.7, z: -122.0 },
        { x: -856.8, z: -122.0 },
        { x: -870.9, z: -122.0 },
        { x: -885.0, z: -122.0 },
        { x: -890.7, z: -120.9 },
        { x: -895.6, z: -117.6 },
        { x: -898.9, z: -112.7 },
        { x: -900.0, z: -107.0 },
        { x: -900.0, z: -93.6 },
        { x: -900.0, z: -80.2 },
        { x: -900.0, z: -66.9 },
        { x: -900.0, z: -53.5 },
        { x: -900.0, z: -40.1 },
        { x: -900.0, z: -26.8 },
        { x: -900.0, z: -13.4 },
        { x: -900.0, z: 0.0 },
        { x: -900.0, z: 14.0 },
        { x: -900.0, z: 28.0 },
        { x: -900.0, z: 42.0 },
        { x: -900.0, z: 56.0 },
        { x: -900.0, z: 70.0 },
        { x: -900.0, z: 84.0 },
        { x: -900.0, z: 98.0 },
      ],
      features: [{ kind: 'bus-stop', s: { x: -900, z: -20 }, side: 'left' }],
    },
    {
      id: 'toddy-lane',
      name: 'Toddy lane',
      kind: 'laterite',
      from: 'pl-ne',
      to: 'toddy-end',
    },
  ],
  water: [
    // The lowland's irrigation canal, between blocks d–e and f–g, open at both ends.
    {
      id: 'west-canal',
      kind: 'canal',
      points: [
        { x: -1500, z: -560 },
        { x: -1500, z: 540 },
      ],
      width: 3,
      depth: 0.6,
    },
    {
      id: 'paddy-canal-north',
      kind: 'canal',
      points: [
        { x: -960, z: -330 },
        { x: -418, z: -330 },
      ],
      width: 3,
      depth: 0.6,
    },
    {
      id: 'paddy-canal-south',
      kind: 'canal',
      points: [
        { x: -960, z: 240 },
        { x: -423, z: 240 },
      ],
      width: 3,
      depth: 0.6,
    },
  ],
  ponds: [
    {
      id: 'pd-pond',
      area: { minX: -650, maxX: -622, minZ: 45, maxZ: 75 },
      depth: 1.8,
    },
  ],
  paddy: [
    ...fieldBlock(
      'field-a',
      { minX: -885, maxX: -715, minZ: -105, maxZ: 85 },
      4,
      6,
    ),
    // Block b is split by the laterite road north to Meenkadavu (x −700).
    ...fieldBlock(
      'field-b',
      { minX: -960, maxX: -712, minZ: -560, maxZ: -360 },
      5,
      6,
    ),
    ...fieldBlock(
      'field-b-east',
      { minX: -688, maxX: -470, minZ: -560, maxZ: -360 },
      5,
      6,
    ),
    ...fieldBlock(
      'field-c',
      { minX: -960, maxX: -490, minZ: 250, maxZ: 520 },
      11,
      8,
    ),
    // The lowland west: larger fields either side of the main road and the west canal.
    ...fieldBlock(
      'field-d',
      { minX: -1960, maxX: -1530, minZ: -560, maxZ: 60 },
      5,
      8,
    ),
    ...fieldBlock(
      'field-e',
      { minX: -1470, maxX: -1040, minZ: -560, maxZ: 60 },
      5,
      8,
    ),
    ...fieldBlock(
      'field-f',
      { minX: -1960, maxX: -1530, minZ: 165, maxZ: 540 },
      5,
      5,
    ),
    ...fieldBlock(
      'field-g',
      { minX: -1470, maxX: -1040, minZ: 165, maxZ: 540 },
      5,
      5,
    ),
  ],
  plots: [
    // Along the main road, north side facing it (+z) and south side facing it (−z).
    {
      id: 'pd-chayakada',
      building: vary(CHAYAKADA, 'pd-chayakada', { age: 0.65 }),
      x: -665,
      z: 102,
      turns: 0,
      frontage: 'main-paddy',
    },
    {
      id: 'pd-provision',
      building: vary(PALACHARAKKU_KADA, 'pd-provision', { age: 0.5 }),
      x: -646,
      z: 103,
      turns: 0,
      frontage: 'main-paddy',
    },
    {
      id: 'pd-ration',
      building: vary(RATION_SHOP, 'pd-ration', { age: 0.5 }),
      x: -628,
      z: 102,
      turns: 0,
      frontage: 'main-paddy',
    },
    house('pd-house-1', 'middle', -575, 99, 0, 'main-paddy', 3, {
      colour: 0xe8dcc0,
      age: 0.5,
      trim: 0x2f5d50,
    }),
    house('pd-house-2', 'poor', -545, 102, 0, 'main-paddy', 2, { age: 0.65 }),
    {
      id: 'pd-coir',
      building: vary(COIR_SHED, 'pd-coir', { age: 0.6 }),
      x: -505,
      z: 102,
      turns: 0,
      frontage: 'main-paddy',
    },
    {
      id: 'pd-vayanashala',
      building: vary(VAYANASHALA, 'pd-vayanashala', { age: 0.5 }),
      x: -665,
      z: 124,
      turns: 2,
      frontage: 'main-paddy',
    },
    house('pd-house-3', 'upper', -630, 126, 2, 'main-paddy', 3, {
      colour: 0xf1e2bd,
      age: 0.3,
      trim: 0x3c5a7a,
    }),
    house('pd-house-4', 'middle', -578, 125, 2, 'main-paddy', 3, {
      colour: 0xdccaa2,
      age: 0.55,
      trim: 0x6b3b2a,
    }),
    house('pd-house-5', 'poor', -546, 123, 2, 'main-paddy', 2, { age: 0.7 }),
    house('pd-house-6', 'middle', -512, 125, 2, 'main-paddy', 2, {
      colour: 0xe3d3b8,
      age: 0.45,
      trim: 0x8a2f2f,
    }),
    {
      id: 'pd-church',
      building: vary(CHURCH, 'pd-church', { age: 0.5 }),
      x: -560,
      z: 178,
      turns: 2,
      frontage: 'main-paddy',
    },
    // The loop's west leg (fronts east, +x) and north leg (fronts south, +z).
    house('pd-house-7', 'middle', -914, -80, 1, 'paddy-loop-b', 2, {
      colour: 0xe6d8bc,
      age: 0.5,
      trim: 0x2f5d50,
    }),
    house('pd-house-8', 'poor', -911, -45, 1, 'paddy-loop-b', 2, { age: 0.6 }),
    house('pd-house-9', 'poor', -911, 10, 1, 'paddy-loop-b', 2, { age: 0.75 }),
    house('pd-house-10', 'middle', -914, 50, 1, 'paddy-loop-b', 3, {
      colour: 0xd9c9a3,
      age: 0.6,
      trim: 0x6b3b2a,
    }),
    house('pd-house-11', 'middle', -860, -135, 0, 'paddy-loop-b', 3, {
      colour: 0xeadfc6,
      age: 0.4,
      trim: 0x3c5a7a,
    }),
    house('pd-house-12', 'poor', -820, -132, 0, 'paddy-loop-b', 2, {
      age: 0.65,
    }),
    house('pd-house-13', 'poor', -780, -132, 0, 'paddy-loop-b', 2, {
      age: 0.8,
    }),
    house('pd-house-14', 'upper', -740, -136, 0, 'paddy-loop-b', 3, {
      colour: 0xf0d9b5,
      age: 0.35,
      trim: 0x2f5d50,
    }),
    // South of the main road's west end.
    house('pd-house-15', 'middle', -860, 125, 2, 'main-paddy-2', 2, {
      colour: 0xe0d2b0,
      age: 0.55,
      trim: 0x8a2f2f,
    }),
    house('pd-house-16', 'poor', -800, 123, 2, 'main-paddy-2', 2, { age: 0.6 }),
    // The toddy lane (fronts west, −x).
    house('pd-house-17', 'poor', -688, -180, 3, 'toddy-lane', 1, { age: 0.7 }),
    house('pd-house-18', 'poor', -688, -225, 3, 'toddy-lane', 1, { age: 0.5 }),
    {
      id: 'pd-toddy',
      building: vary(TODDY_SHOP, 'pd-toddy', { age: 0.7 }),
      x: -690,
      z: -282,
      turns: 3,
      frontage: 'toddy-lane',
    },
    // The lowland west, along the main road.
    house('lw-house-1', 'middle', -1250, 99, 0, 'main-west-far', 2, {
      colour: 0xe6d8bc,
      age: 0.55,
      trim: 0x2f5d50,
    }),
    house('lw-house-2', 'poor', -1225, 101, 0, 'main-west-far', 1, {
      age: 0.7,
    }),
    house('lw-house-3', 'poor', -1240, 124, 2, 'main-west-far', 1, {
      age: 0.6,
    }),
    house('lw-house-4', 'middle', -1700, 125, 2, 'main-west-far', 1, {
      colour: 0xdccaa2,
      age: 0.5,
      trim: 0x6b3b2a,
    }),
    house('lw-house-5', 'poor', -1730, 101, 0, 'main-west-far', 1, {
      age: 0.65,
    }),
  ],
  props: [
    { id: 'pd-well-1', kind: 'well', x: -565, z: 88 },
    { id: 'pd-well-3', kind: 'well', x: -642, z: 138 },
    { id: 'pd-well-6', kind: 'well', x: -500, z: 136 },
    { id: 'pd-well-7', kind: 'well', x: -925, z: -70 },
    { id: 'pd-well-10', kind: 'well', x: -925, z: 60 },
    { id: 'pd-well-11', kind: 'well', x: -850, z: -147 },
    { id: 'pd-well-14', kind: 'well', x: -730, z: -150 },
    { id: 'pd-well-15', kind: 'well', x: -848, z: 138 },
    { id: 'lw-well-1', kind: 'well', x: -1262, z: 92 },
    { id: 'lw-well-3', kind: 'well', x: -1250, z: 132 },
    { id: 'lw-well-4', kind: 'well', x: -1712, z: 136 },
    { id: 'lw-well-5', kind: 'well', x: -1740, z: 94 },
    // The paddy well of the pump house by the loop's north end.
    { id: 'pd-well-pump', kind: 'well', x: -706, z: -90 },
  ],
  // The farm pump sets (record art/records/m12-pump-sets.md): two electric, one diesel cart run by bots.
  pumps: [
    {
      id: 'pump-loop',
      kind: 'electric',
      source: { well: 'pd-well-pump' },
      field: 'field-a-3-0',
    },
    {
      id: 'pump-south-canal',
      kind: 'electric',
      source: { water: 'paddy-canal-south', near: { x: -760, z: 240 } },
      field: 'field-c-4-0',
    },
    {
      id: 'pump-diesel',
      kind: 'diesel',
      source: { water: 'paddy-canal-north', near: { x: -580, z: -330 } },
      field: 'field-b-east-2-5',
    },
  ],
  spots: [
    { id: 'tea-pd-chayakada', kind: 'tea', x: -657, z: 106, capacity: 6 },
    { id: 'shop-pd-provision', kind: 'shop', x: -640, z: 107, capacity: 3 },
    { id: 'shop-pd-ration', kind: 'shop', x: -620, z: 106, capacity: 4 },
    { id: 'aalthara-pd-pond', kind: 'aalthara', x: -575, z: 70, capacity: 6 },
    {
      id: 'aalthara-pd-vayanashala',
      kind: 'aalthara',
      x: -655,
      z: 118,
      capacity: 5,
    },
    // A wayside shrine (a small lamp-stand and image, no building) by the pond, where the temple stood.
    { id: 'worship-pd-shrine', kind: 'worship', x: -615, z: 80, capacity: 4 },
    { id: 'worship-pd-church', kind: 'worship', x: -560, z: 160, capacity: 12 },
    { id: 'play-pd-ground', kind: 'play', x: -600, z: 62, capacity: 12 },
    { id: 'work-pd-coir', kind: 'work', x: -495, z: 106, capacity: 4 },
    { id: 'work-field-a', kind: 'work', x: -840, z: -50, capacity: 3 },
    { id: 'work-field-a2', kind: 'work', x: -760, z: 40, capacity: 3 },
    { id: 'work-field-b', kind: 'work', x: -800, z: -450, capacity: 3 },
    { id: 'work-field-b2', kind: 'work', x: -560, z: -400, capacity: 3 },
    { id: 'work-field-c', kind: 'work', x: -800, z: 350, capacity: 3 },
    { id: 'work-field-c2', kind: 'work', x: -600, z: 450, capacity: 3 },
    { id: 'toddy-pd-toddy', kind: 'toddy', x: -700, z: -270, capacity: 6 },
    {
      id: 'wander-pd-north-kadavu',
      kind: 'wander',
      x: -445,
      z: -355,
      capacity: 4,
    },
    { id: 'wander-pd-west-bank', kind: 'wander', x: -460, z: 0, capacity: 4 },
    { id: 'work-field-d', kind: 'work', x: -1700, z: -250, capacity: 3 },
    { id: 'work-field-e', kind: 'work', x: -1250, z: -250, capacity: 3 },
    { id: 'work-field-g', kind: 'work', x: -1250, z: 350, capacity: 3 },
    { id: 'wander-lw-canal', kind: 'wander', x: -1490, z: -100, capacity: 3 },
    // A wayside shrine by the main road near the canal (no building: a lamp-stand under a tree).
    { id: 'worship-lw-shrine', kind: 'worship', x: -1460, z: 100, capacity: 3 },
  ],
  // R3's stand, where it waits between rounds: on the paddy loop's verge north of Vayalkara junction, facing on round;
  // two bays for its two buses.
  busStands: [
    { id: 'vayalkara', road: 'paddy-loop-a', s: 115, side: 'left', bays: 2 },
  ],
  parking: [
    {
      id: 'pd-auto',
      vehicle: 'autorickshaw',
      at: {
        stand: 'main-paddy',
        s: { x: -680, z: 112 },
        slot: 0,
        side: 'right',
      },
    },
    {
      id: 'pd-scooter',
      vehicle: 'scooter',
      at: { plot: 'pd-house-3', side: 'front' },
    },
    {
      id: 'pd-cycle-1',
      vehicle: 'bicycle',
      at: { plot: 'pd-chayakada', side: 'left', lean: true },
    },
    {
      id: 'pd-cycle-2',
      vehicle: 'bicycle',
      at: { plot: 'pd-house-8', side: 'right', lean: true },
    },
    {
      id: 'pd-cycle-3',
      vehicle: 'bicycle',
      at: { plot: 'pd-house-13', side: 'right', lean: true },
    },
    { id: 'ferry-north', vehicle: 'vanji', at: { kadavu: 'k-north-w' } },
    { id: 'ferry-south', vehicle: 'vanji', at: { kadavu: 'k-south-w' } },
    {
      id: 'sand-vanji',
      vehicle: 'vanji',
      at: { kadavu: 'k-north-e', side: 'right' },
    },
    {
      id: 'vallam',
      vehicle: 'vanji',
      at: { kadavu: 'k-south-e', side: 'left' },
    },
    {
      id: 'lw-cycle',
      vehicle: 'bicycle',
      at: { plot: 'lw-house-2', side: 'right', lean: true },
    },
  ],
  animals: [
    { id: 'pd-hens-1', animal: 'hen', x: -569, z: 104, count: 2, range: 12 },
    {
      id: 'pd-rooster-1',
      animal: 'rooster',
      x: -569,
      z: 104,
      count: 1,
      range: 12,
    },
    { id: 'pd-hens-7', animal: 'hen', x: -903, z: -80, count: 3, range: 12 },
    { id: 'pd-hens-11', animal: 'hen', x: -854, z: -130, count: 2, range: 12 },
    {
      id: 'pd-rooster-11',
      animal: 'rooster',
      x: -854,
      z: -130,
      count: 1,
      range: 12,
    },
    { id: 'pd-hens-15', animal: 'hen', x: -854, z: 120, count: 3, range: 12 },
    { id: 'pd-dog-1', animal: 'dog', x: -624, z: 121, count: 1, range: 60 },
    { id: 'pd-dog-2', animal: 'dog', x: -914, z: 0, count: 1, range: 40 },
    { id: 'pd-cats', animal: 'cat', x: -624, z: 121, count: 2, range: 15 },
    {
      id: 'pd-cows-north',
      animal: 'cow',
      x: -700,
      z: -345,
      count: 3,
      range: 40,
    },
    {
      id: 'pd-cows-south',
      animal: 'cow',
      x: -700,
      z: 245,
      count: 2,
      range: 40,
    },
    { id: 'lw-hens', animal: 'hen', x: -1220, z: 104, count: 2, range: 12 },
    {
      id: 'lw-rooster',
      animal: 'rooster',
      x: -1244,
      z: 104,
      count: 1,
      range: 12,
    },
    { id: 'lw-dog', animal: 'dog', x: -1694, z: 120, count: 1, range: 40 },
    { id: 'lw-cows', animal: 'cow', x: -1300, z: 62, count: 2, range: 40 },
  ],
  roadside: {
    boards: [
      {
        id: 'board-vayalkara-east',
        road: 'main-paddy',
        at: { x: -490, z: 112 },
        side: 'right',
        toward: -1,
        malayalam: 'വയൽക്കര',
        english: 'VAYALKARA',
      },
      {
        id: 'board-vayalkara-west',
        road: 'main-west-end',
        at: { x: -960, z: 112 },
        side: 'left',
        toward: 1,
        malayalam: 'വയൽക്കര',
        english: 'VAYALKARA',
      },
    ],
    letterBoxes: [
      {
        id: 'box-vayalkara',
        kind: 'wall',
        at: { plot: 'pd-provision', side: 'left' },
      },
    ],
    stops: [
      {
        road: 'main-paddy',
        at: { x: -600, z: 112 },
        side: 'left',
        malayalam: 'വയൽക്കര',
        english: 'VAYALKARA',
      },
      {
        road: 'main-paddy',
        at: { x: -600, z: 112 },
        side: 'right',
        malayalam: 'വയൽക്കര',
        english: 'VAYALKARA',
      },
      {
        road: 'paddy-loop-b',
        at: { x: -900, z: -20 },
        side: 'left',
        malayalam: 'പടിഞ്ഞാറേ വയൽക്കര',
        english: 'WEST VAYALKARA',
      },
    ],
  },
  power: PADDY_POWER,
  greenery: [
    {
      id: 'pd-north-strip',
      area: { minX: -690, maxX: -480, minZ: 60, maxZ: 92 },
      kinds: [
        { kind: 'coconut-palm', share: 0.8 },
        { kind: 'plantain', share: 0.1 },
        { kind: 'mango', share: 0.1 },
      ],
      spacing: 7,
      seed: 201,
    },
    {
      id: 'pd-south-strip',
      area: { minX: -690, maxX: -480, minZ: 136, maxZ: 232 },
      kinds: [
        { kind: 'coconut-palm', share: 0.8 },
        { kind: 'plantain', share: 0.1 },
        { kind: 'jackfruit', share: 0.1 },
      ],
      spacing: 7,
      seed: 202,
    },
    {
      id: 'pd-west-strip',
      area: { minX: -990, maxX: -925, minZ: -160, maxZ: 230 },
      kinds: [
        { kind: 'coconut-palm', share: 0.85 },
        { kind: 'plantain', share: 0.15 },
      ],
      spacing: 7,
      seed: 203,
    },
    {
      id: 'pd-north-leg-strip',
      area: { minX: -890, maxX: -705, minZ: -180, maxZ: -145 },
      kinds: [
        { kind: 'coconut-palm', share: 0.8 },
        { kind: 'mango', share: 0.1 },
        { kind: 'plantain', share: 0.1 },
      ],
      spacing: 7,
      seed: 204,
    },
    {
      id: 'pd-toddy-strip',
      area: { minX: -680, maxX: -640, minZ: -320, maxZ: -150 },
      kinds: [{ kind: 'coconut-palm', share: 1 }],
      spacing: 6,
      seed: 205,
    },
    {
      id: 'pd-west-bank',
      area: { minX: -470, maxX: -446, minZ: -600, maxZ: 500 },
      kinds: [
        { kind: 'coconut-palm', share: 0.8 },
        { kind: 'arecanut', share: 0.2 },
      ],
      spacing: 7,
      seed: 206,
    },
    {
      id: 'pd-hedges',
      area: { minX: -640, maxX: -612, minZ: 140, maxZ: 146 },
      kinds: [
        { kind: 'croton', share: 0.3 },
        { kind: 'chembarathi', share: 0.4 },
        { kind: 'thechi', share: 0.3 },
      ],
      spacing: 2.5,
      seed: 207,
    },
    {
      id: 'pd-banyan',
      area: { minX: -590, maxX: -576, minZ: 74, maxZ: 88 },
      kinds: [{ kind: 'banyan', share: 1 }],
      spacing: 10,
      seed: 208,
    },
    {
      id: 'lw-road-north',
      area: { minX: -1990, maxX: -1000, minZ: 62, maxZ: 105 },
      kinds: [
        { kind: 'coconut-palm', share: 0.8 },
        { kind: 'mango', share: 0.1 },
        { kind: 'plantain', share: 0.1 },
      ],
      spacing: 9,
      seed: 209,
    },
    {
      id: 'lw-road-south',
      area: { minX: -1990, maxX: -1000, minZ: 119, maxZ: 163 },
      kinds: [
        { kind: 'coconut-palm', share: 0.8 },
        { kind: 'jackfruit', share: 0.1 },
        { kind: 'plantain', share: 0.1 },
      ],
      spacing: 9,
      seed: 210,
    },
  ],
};
