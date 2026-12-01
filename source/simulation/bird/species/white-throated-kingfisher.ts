/**
 * The white-throated kingfisher (Halcyon smyrnensis; ponmaan): a dry-land kingfisher of village wires, posts and
 * compound walls, watching the ground for grasshoppers, lizards, frogs and crabs, dropping on them, beating them on its
 * perch; bobbing its tail; a loud laughing call. Figures and sources: art/records/m7-birds.md ("Figures:
 * white-throated kingfisher").
 */

import { perchPounce } from '../addons/perch-pounce.js';
import type { BirdSpec } from '../types.js';

export const WHITE_THROATED_KINGFISHER: BirdSpec = {
  id: 'bird.white-throated-kingfisher',
  // Dunning 1993: 66–108 g, mean 91; length 26.5–29.5 cm (Fry, Fry & Harris 1992); span about 41 cm (Unverified).
  body: { mass: 0.085, length: 0.28, span: 0.41, legLength: 0.045, neckSegments: 3 },
  // Wingbeat Unverified (Pennycuick 2008 formula, about 9 Hz); fast, direct and low between perches.
  flight: { wingbeatHz: 9, cruise: 10, cruiseHeight: 2, glides: false, hovers: false },
  // It hardly walks: a hop or two on the ground after prey.
  ground: { gait: 'hop', strideHz: 2, stride: 0.04, headBob: false, wades: 0.01 },
  perch: { on: ['wire', 'post', 'branch', 'roost'], tailBob: true },
  // A cat below its wire does not move it (flush 0); on the ground it goes at once.
  // Flush distances Unverified (no study for this species); tolerant of people about houses and paddies.
  senses: { flush: { person: 12, dog: 15, cat: 0, vehicle: 6, cattle: 0 }, fov: 4.4 },
  // Active from first light; roosts alone in dense foliage, sits it out under cover in rain (Unverified).
  day: { leave: 6.1, roost: 18.5, rain: 'cover' },
  // Breeding March–June (Ali & Ripley 1983; Kerala months Unverified).
  breedingMonths: [2, 3, 4, 5],
  // Perches mostly 2–5 m up (Birds 2026, Kerala); watches about a minute; about 8 drops an hour over 2–10 m, about
  // 60% taken; returns to the same perch about 70% of the time (all Unverified).
  addon: perchPounce({ watch: [20, 120], dropChance: 0.13, catchChance: 0.6, reach: [2, 10], watchesPerPerch: [2, 6] }),
};
