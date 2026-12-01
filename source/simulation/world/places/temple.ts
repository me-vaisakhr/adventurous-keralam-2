import { PALACHARAKKU_KADA, TEMPLE } from '../../buildings/index.js';
import type { PowerConfig } from '../power/config.js';
import type { PlaceConfig } from '../types.js';
import { vary } from '../vary.js';
import { house } from './helpers.js';

/**
 * Kunnambalam, the hilltop temple hamlet in the north-east (spec revision 1, items 6 and 7): a hill 45 m above the
 * plateau with the small temple (the kit's sreekovil) on its top, reached by stone steps straight up its south face
 * and by a laterite road that climbs round it at 10 %; the hamlet's houses and a shop on a lane at its foot. The
 * laterite road from Malayoram's upper lane runs north across the plateau to it. Two houses stand on the north path
 * down the rise to the west. Placeholder name until the Malayalam pass.
 */
/** Kunnambalam's grid: a 25 kVA DP by the junction, LT along the lane past the shop. */
const TEMPLE_POWER: PowerConfig = {
  transformers: [
    {
      id: 'tr-kunnambalam',
      name: 'Kunnambalam DP',
      x: 1095,
      z: -811,
      turns: 0,
      kva: 25,
      feeder: 'fd-east',
    },
  ],
  lines: [
    {
      id: 'lt-kunnambalam',
      kind: 'lt',
      from: 'tr-kunnambalam',
      side: 'right',
      legs: [{ road: 'temple-lane', dir: 1, start: 12, end: 80 }],
    },
  ],
};

export const TEMPLE_HILL: PlaceConfig = {
  id: 'temple',
  name: 'Kunnambalam',
  bounds: { minX: -100, maxX: 2000, minZ: -1500, maxZ: -650 },
  spawn: { x: 1095, z: -790 },
  hills: [{ x: 1150, z: -1100, radius: 260, height: 45 }],
  nodes: [
    { id: 'temple-foot', x: 1110, z: -800, name: 'Kunnambalam' },
    { id: 'temple-lane-end', x: 970, z: -800 },
    // Where the slope first reaches the climb's grade, and the top, 28 m short of the summit.
    { id: 'temple-bend', x: 1115.4, z: -870.6 },
    { id: 'temple-top', x: 1161.9, z: -1125.5 },
  ],
  roads: [
    {
      id: 'temple-road',
      name: 'Temple road',
      kind: 'laterite',
      from: 'lane-end',
      to: 'temple-foot',
      via: [
        { x: 985, z: -125 },
        { x: 1045, z: -200 },
        { x: 1080, z: -330 },
        { x: 1095, z: -500 },
        { x: 1105, z: -680 },
      ],
    },
    {
      id: 'temple-lane',
      name: 'Temple lane',
      kind: 'laterite',
      from: 'temple-foot',
      to: 'temple-lane-end',
    },
    {
      id: 'temple-climb-a',
      name: 'Temple hill road',
      kind: 'laterite',
      from: 'temple-foot',
      to: 'temple-bend',
    },
    // Round the hill's west and north sides at a steady 10 % (points traced up the hill's slope).
    {
      id: 'temple-climb-b',
      name: 'Temple hill road',
      kind: 'laterite',
      from: 'temple-bend',
      to: 'temple-top',
      via: [
        { x: 1111.7, z: -881.8 },
        { x: 1105.0, z: -891.8 },
        { x: 1097.5, z: -901.1 },
        { x: 1089.8, z: -910.3 },
        { x: 1082.2, z: -919.6 },
        { x: 1074.7, z: -928.9 },
        { x: 1067.5, z: -938.5 },
        { x: 1060.7, z: -948.4 },
        { x: 1054.3, z: -958.6 },
        { x: 1048.4, z: -969.0 },
        { x: 1043.1, z: -979.8 },
        { x: 1038.5, z: -990.9 },
        { x: 1034.6, z: -1002.2 },
        { x: 1031.5, z: -1013.8 },
        { x: 1029.2, z: -1025.6 },
        { x: 1027.8, z: -1037.5 },
        { x: 1027.3, z: -1049.5 },
        { x: 1027.8, z: -1061.5 },
        { x: 1029.4, z: -1073.4 },
        { x: 1032.0, z: -1085.1 },
        { x: 1035.7, z: -1096.5 },
        { x: 1040.6, z: -1107.4 },
        { x: 1046.6, z: -1117.8 },
        { x: 1053.7, z: -1127.5 },
        { x: 1061.9, z: -1136.2 },
        { x: 1071.1, z: -1143.9 },
        { x: 1081.3, z: -1150.3 },
        { x: 1092.2, z: -1155.2 },
        { x: 1103.8, z: -1158.4 },
        { x: 1115.7, z: -1159.6 },
        { x: 1127.6, z: -1158.6 },
        { x: 1139.1, z: -1155.2 },
        { x: 1149.5, z: -1149.2 },
        { x: 1157.7, z: -1140.5 },
      ],
    },
  ],
  footpaths: [
    // The temple steps, straight up the hill's south face to the temple's front.
    {
      id: 'temple-steps',
      points: [
        { x: 1150, z: -836 },
        { x: 1150, z: -1087 },
      ],
      width: 2,
    },
  ],
  plots: [
    {
      id: 'tp-temple',
      building: vary(TEMPLE, 'tp-temple', { age: 0.7 }),
      x: 1150,
      z: -1100,
      turns: 0,
      frontage: 'temple-steps',
    },
    // The lane's north side (fronts south, +z) and south side (fronts north, −z).
    house('tp-house-1', 'poor', 1080, -810, 0, 'temple-lane', 2, { age: 0.7 }),
    {
      id: 'tp-shop',
      building: vary(PALACHARAKKU_KADA, 'tp-shop', { age: 0.55 }),
      x: 1050,
      z: -810,
      turns: 0,
      frontage: 'temple-lane',
    },
    house('tp-house-2', 'middle', 1015, -813, 0, 'temple-lane', 2, {
      colour: 0xe8dcc0,
      age: 0.5,
      trim: 0x2f5d50,
    }),
    house('tp-house-3', 'poor', 1070, -790, 2, 'temple-lane', 1, { age: 0.6 }),
    house('tp-house-4', 'middle', 1000, -787, 2, 'temple-lane', 2, {
      colour: 0xdccaa2,
      age: 0.55,
      trim: 0x6b3b2a,
    }),
    // The temple's keeper, at the foot of the steps (fronts east, +x).
    house('tp-house-5', 'middle', 1135, -820, 1, 'temple-steps', 1, {
      colour: 0xf1e2bd,
      age: 0.45,
      trim: 0x8a2f2f,
    }),
    // On the north path, down the rise to the west.
    house('np-house-2', 'poor', 200, -922, 2, 'north-path', 1, { age: 0.65 }),
    house('np-house-3', 'poor', 480, -905, 0, 'north-path', 1, { age: 0.7 }),
  ],
  props: [
    { id: 'tp-well-1', kind: 'well', x: 1090, z: -812 },
    { id: 'tp-well-2', kind: 'well', x: 1031, z: -815 },
    { id: 'tp-well-4', kind: 'well', x: 1000, z: -777 },
    { id: 'np-well-2', kind: 'well', x: 212, z: -918 },
    { id: 'np-well-3', kind: 'well', x: 490, z: -910 },
  ],
  spots: [
    {
      id: 'worship-tp-temple',
      kind: 'worship',
      x: 1150,
      z: -1095,
      capacity: 10,
    },
    { id: 'shop-tp-shop', kind: 'shop', x: 1050, z: -803, capacity: 3 },
    { id: 'aalthara-tp-foot', kind: 'aalthara', x: 1095, z: -790, capacity: 4 },
    { id: 'wander-tp-summit', kind: 'wander', x: 1120, z: -1112, capacity: 6 },
    { id: 'play-tp-ground', kind: 'play', x: 985, z: -812, capacity: 6 },
    { id: 'work-tp-groves', kind: 'work', x: 300, z: -1100, capacity: 3 },
  ],
  parking: [
    {
      id: 'tp-cycle',
      vehicle: 'bicycle',
      at: { plot: 'tp-shop', side: 'right', lean: true },
    },
    {
      id: 'tp-bullet',
      vehicle: 'motorcycle',
      at: { plot: 'tp-house-2', side: 'front' },
    },
  ],
  animals: [
    { id: 'tp-hens', animal: 'hen', x: 1077, z: -793, count: 2, range: 12 },
    {
      id: 'tp-rooster',
      animal: 'rooster',
      x: 1077,
      z: -793,
      count: 1,
      range: 12,
    },
    { id: 'tp-dog', animal: 'dog', x: 1060, z: -795, count: 1, range: 40 },
    { id: 'tp-goats', animal: 'goat', x: 1250, z: -950, count: 3, range: 60 },
    { id: 'tp-cow', animal: 'cow', x: 950, z: -780, count: 1, range: 30 },
  ],
  roadside: {
    boards: [
      {
        id: 'board-kunnambalam',
        road: 'temple-road',
        at: 720,
        side: 'left',
        toward: 1,
        malayalam: 'കുന്നമ്പലം',
        english: 'KUNNAMBALAM',
      },
    ],
  },
  power: TEMPLE_POWER,
  greenery: [
    {
      id: 'tp-foot-gardens',
      area: { minX: 960, maxX: 1100, minZ: -830, maxZ: -770 },
      kinds: [
        { kind: 'jackfruit', share: 0.3 },
        { kind: 'mango', share: 0.2 },
        { kind: 'coconut-palm', share: 0.3 },
        { kind: 'plantain', share: 0.2 },
      ],
      spacing: 8,
      seed: 501,
    },
    {
      id: 'tp-hill-trees',
      area: { minX: 920, maxX: 1380, minZ: -1340, maxZ: -860 },
      kinds: [
        { kind: 'mango', share: 0.3 },
        { kind: 'jackfruit', share: 0.3 },
        { kind: 'coconut-palm', share: 0.2 },
        { kind: 'arecanut', share: 0.2 },
      ],
      spacing: 13,
      seed: 502,
    },
    {
      id: 'tp-temple-hedge',
      area: { minX: 1138, maxX: 1162, minZ: -1088, maxZ: -1078 },
      kinds: [
        { kind: 'thechi', share: 0.6 },
        { kind: 'chembarathi', share: 0.4 },
      ],
      spacing: 2.5,
      seed: 503,
    },
    {
      id: 'tp-north-groves',
      area: { minX: -100, maxX: 860, minZ: -1400, maxZ: -960 },
      kinds: [
        { kind: 'coconut-palm', share: 0.6 },
        { kind: 'arecanut', share: 0.2 },
        { kind: 'mango', share: 0.1 },
        { kind: 'jackfruit', share: 0.1 },
      ],
      spacing: 13,
      seed: 504,
    },
  ],
};
