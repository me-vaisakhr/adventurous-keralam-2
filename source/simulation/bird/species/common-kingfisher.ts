/**
 * The common kingfisher (Alcedo atthis taprobana; cheriya meenkotti): tiny and brilliant, a cyan stripe down its
 * back, orange below, sitting low on a twig over the pond or the canal, watching the water, plunging head first for a
 * small fish, now and then hovering first; off low and straight over the water with a shrill whistle.
 * Figures and sources: art/records/m7-birds.md ("Figures: common kingfisher").
 */

import { plungeDive } from '../addons/plunge-dive.js';
import type { BirdSpec } from '../types.js';

export const COMMON_KINGFISHER: BirdSpec = {
  id: 'bird.common-kingfisher',
  // Length 15–17 cm, span 24–26 cm (Fry et al. 1992); the Indian race is smaller than Europe's 34–46 g (Unverified).
  body: { mass: 0.03, length: 0.16, span: 0.25, legLength: 0.025, neckSegments: 3 },
  // Wingbeat Unverified (Pennycuick estimate, 12–14 Hz); fast, low and straight over the water.
  flight: { wingbeatHz: 13, cruise: 10, cruiseHeight: 0.6, glides: false, hovers: true },
  ground: { gait: 'hop', strideHz: 2, stride: 0.025, headBob: false, wades: 0 },
  perch: { on: ['twig', 'branch', 'post', 'roost'], tailBob: true },
  // Shy (Unverified: no flush-distance study found).
  senses: { flush: { person: 15, dog: 20, cat: 5, vehicle: 8, cattle: 0 }, fov: 4.2 },
  // Shelters in rain; active from dawn (Unverified).
  day: { leave: 6.1, roost: 18.4, rain: 'cover' },
  // February–June (an estimate; south Indian sources give February–September).
  breedingMonths: [1, 2, 3, 4, 5],
  // Perches 1–2 m over the water; watches about 30 s; dives at a steep angle to 20 cm or so, under for half a second;
  // hovers first now and then; about half its dives take a fish (most of these Unverified).
  addon: plungeDive({
    watch: [10, 60],
    diveChance: 0.12,
    hoverChance: 0.15,
    catchChance: 0.45,
    reach: [0.4, 1.6],
    depth: 0.15,
    watchesPerPerch: [3, 8],
  }),
};
