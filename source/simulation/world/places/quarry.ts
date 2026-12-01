import { CHAYAKADA } from '../../buildings/index.js';
import type { PowerConfig } from '../power/config.js';
import type { PlaceConfig } from '../types.js';
import { vary } from '../vary.js';
import { house } from './helpers.js';

/**
 * Chenkalpara, the laterite quarry hamlet on the plateau in the south-east (spec revision 1, item 6): a village road
 * from the end of Malayoram's spur road across the plateau (wide enough for the bus and the lorries), the workers'
 * houses and a chayakada along its last stretch, a turning loop round the loading yard, the cutting faces east of it
 * and an old pit full of rainwater. Placeholder name until the Malayalam pass.
 */
/** Chenkalpara's grid: a 25 kVA DP by the quarry gate, LT back past the chayakada. */
const QUARRY_POWER: PowerConfig = {
  transformers: [
    {
      id: 'tr-chenkalpara',
      name: 'Chenkalpara DP',
      x: 1329,
      z: 847,
      turns: 0,
      kva: 25,
      feeder: 'fd-east',
    },
  ],
  lines: [
    {
      id: 'lt-chenkalpara',
      kind: 'lt',
      from: 'tr-chenkalpara',
      side: 'right',
      legs: [{ road: 'quarry-road', dir: -1, start: 878, end: 800 }],
    },
  ],
};

export const QUARRY: PlaceConfig = {
  id: 'quarry',
  name: 'Chenkalpara',
  bounds: { minX: 700, maxX: 2000, minZ: 550, maxZ: 1500 },
  spawn: { x: 1300, z: 770 },
  nodes: [
    // Off the hill's flank onto the plateau: here the land stops rising.
    { id: 'quarry-rise', x: 930, z: 166 },
    { id: 'quarry-gate', x: 1320, z: 860, name: 'Chenkalpara' },
    { id: 'quarry-yard', x: 1320, z: 920 },
  ],
  roads: [
    {
      id: 'quarry-link',
      name: 'Quarry road',
      kind: 'village',
      from: 'spur-end',
      to: 'quarry-rise',
      via: [{ x: 872, z: 181 }],
    },
    {
      id: 'quarry-road',
      name: 'Quarry road',
      kind: 'village',
      from: 'quarry-rise',
      to: 'quarry-gate',
      via: [
        { x: 1000, z: 166 },
        { x: 1080, z: 195 },
        { x: 1160, z: 280 },
        { x: 1230, z: 420 },
        { x: 1280, z: 560 },
        { x: 1305, z: 660 },
        { x: 1320, z: 740 },
      ],
      features: [
        // Mottakkunnu, on the plateau: R1 would otherwise run over 1.2 km between stops each way.
        { kind: 'bus-stop', s: 300, side: 'left' },
        { kind: 'bus-stop', s: 300, side: 'right' },
        { kind: 'bus-stop', s: { x: 1319, z: 725 }, side: 'left' },
        { kind: 'bus-stop', s: { x: 1319, z: 725 }, side: 'right' },
      ],
    },
    // The turning loop round the loading yard (radius 30 m).
    {
      id: 'quarry-loop-a',
      name: 'Quarry yard',
      kind: 'village',
      from: 'quarry-gate',
      to: 'quarry-yard',
      via: [
        { x: 1298.8, z: 868.8 },
        { x: 1290, z: 890 },
        { x: 1298.8, z: 911.2 },
      ],
    },
    {
      id: 'quarry-loop-b',
      name: 'Quarry yard',
      kind: 'village',
      from: 'quarry-yard',
      to: 'quarry-gate',
      via: [
        { x: 1341.2, z: 911.2 },
        { x: 1350, z: 890 },
        { x: 1341.2, z: 868.8 },
      ],
    },
  ],
  // An old cutting, filled with rainwater.
  ponds: [
    {
      id: 'quarry-pond',
      area: { minX: 1400, maxX: 1440, minZ: 880, maxZ: 915 },
      depth: 2,
    },
  ],
  plots: [
    // The road's west side (fronts east, +x) and east side (fronts west, −x).
    house('qr-house-1', 'poor', 1308, 780, 1, 'quarry-road', 2, { age: 0.75 }),
    house('qr-house-2', 'poor', 1308, 800, 1, 'quarry-road', 1, { age: 0.65 }),
    house('qr-house-5', 'middle', 1305, 830, 1, 'quarry-road', 2, {
      colour: 0xd9c9a3,
      age: 0.6,
      trim: 0x5a3a24,
    }),
    house('qr-house-3', 'poor', 1332, 790, 3, 'quarry-road', 2, { age: 0.7 }),
    house('qr-house-4', 'poor', 1332, 810, 3, 'quarry-road', 1, { age: 0.6 }),
    {
      id: 'qr-chayakada',
      building: vary(CHAYAKADA, 'qr-chayakada', { age: 0.7 }),
      x: 1334,
      z: 835,
      turns: 3,
      frontage: 'quarry-road',
    },
  ],
  props: [
    { id: 'qr-well-1', kind: 'well', x: 1299, z: 790 },
    { id: 'qr-well-2', kind: 'well', x: 1342, z: 800 },
  ],
  spots: [
    { id: 'tea-qr-chayakada', kind: 'tea', x: 1326, z: 846, capacity: 5 },
    { id: 'work-qr-face-1', kind: 'work', x: 1420, z: 960, capacity: 6 },
    { id: 'work-qr-face-2', kind: 'work', x: 1460, z: 930, capacity: 4 },
    { id: 'work-qr-loading', kind: 'work', x: 1372, z: 905, capacity: 3 },
    // A wayside shrine (a lamp-stand at the quarry gate, no building).
    { id: 'worship-qr-shrine', kind: 'worship', x: 1295, z: 850, capacity: 2 },
    { id: 'wander-qr-pond', kind: 'wander', x: 1396, z: 898, capacity: 3 },
    { id: 'play-qr-ground', kind: 'play', x: 1290, z: 770, capacity: 6 },
  ],
  // R1's far stand: by the quarry gate on the road's east verge, three bays for R1's three buses, facing back down to
  // town; clear of the gate's junction by 25 m and past the gate's bus stop.
  busStands: [
    { id: 'quarry', road: 'quarry-road', s: 818, side: 'right', bays: 3 },
  ],
  parking: [
    {
      id: 'qr-lorry',
      vehicle: 'lorry',
      at: { stand: 'quarry-loop-b', s: 45, slot: 0, side: 'right' },
    },
    {
      id: 'qr-cycle-1',
      vehicle: 'bicycle',
      at: { plot: 'qr-house-1', side: 'right', lean: true },
    },
    {
      id: 'qr-cycle-2',
      vehicle: 'bicycle',
      at: { plot: 'qr-chayakada', side: 'left', lean: true },
    },
  ],
  animals: [
    { id: 'qr-hens', animal: 'hen', x: 1296, z: 800, count: 2, range: 12 },
    {
      id: 'qr-rooster',
      animal: 'rooster',
      x: 1297,
      z: 802,
      count: 1,
      range: 12,
    },
    { id: 'qr-dog', animal: 'dog', x: 1316, z: 830, count: 1, range: 40 },
    { id: 'qr-goats', animal: 'goat', x: 1250, z: 900, count: 2, range: 50 },
  ],
  roadside: {
    boards: [
      {
        id: 'board-chenkalpara',
        road: 'quarry-road',
        at: 820,
        side: 'left',
        toward: 1,
        malayalam: 'ചെങ്കൽപ്പാറ',
        english: 'CHENKALPARA',
      },
    ],
    stops: [
      {
        road: 'quarry-road',
        at: { x: 1319, z: 725 },
        side: 'left',
        malayalam: 'ചെങ്കൽപ്പാറ',
        english: 'CHENKALPARA',
      },
      {
        road: 'quarry-road',
        at: { x: 1319, z: 725 },
        side: 'right',
        malayalam: 'ചെങ്കൽപ്പാറ',
        english: 'CHENKALPARA',
      },
      {
        road: 'quarry-road',
        at: 300,
        side: 'left',
        malayalam: 'മൊട്ടക്കുന്ന്',
        english: 'MOTTAKKUNNU',
      },
      {
        road: 'quarry-road',
        at: 300,
        side: 'right',
        malayalam: 'മൊട്ടക്കുന്ന്',
        english: 'MOTTAKKUNNU',
      },
    ],
  },
  power: QUARRY_POWER,
  greenery: [
    {
      id: 'qr-west-gardens',
      area: { minX: 1278, maxX: 1300, minZ: 760, maxZ: 845 },
      kinds: [
        { kind: 'coconut-palm', share: 0.5 },
        { kind: 'jackfruit', share: 0.25 },
        { kind: 'plantain', share: 0.25 },
      ],
      spacing: 8,
      seed: 601,
    },
    {
      id: 'qr-east-gardens',
      area: { minX: 1340, maxX: 1362, minZ: 770, maxZ: 845 },
      kinds: [
        { kind: 'coconut-palm', share: 0.5 },
        { kind: 'mango', share: 0.25 },
        { kind: 'plantain', share: 0.25 },
      ],
      spacing: 8,
      seed: 602,
    },
    // The laterite plateau: sparse mango and jackfruit.
    {
      id: 'qr-plateau-trees',
      area: { minX: 1000, maxX: 1950, minZ: 560, maxZ: 1450 },
      kinds: [
        { kind: 'mango', share: 0.5 },
        { kind: 'jackfruit', share: 0.3 },
        { kind: 'coconut-palm', share: 0.2 },
      ],
      spacing: 28,
      seed: 603,
    },
  ],
};
