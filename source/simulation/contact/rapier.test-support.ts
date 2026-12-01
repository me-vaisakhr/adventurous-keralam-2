import { createRequire } from 'node:module';
import { useRapier, type Rapier } from './rapier.js';
import { ContactWorld, type ContactBody } from './world.js';

/**
 * Rapier for the simulation's tests, read by Node itself (Vitest's module runner cannot run its bundled WebAssembly
 * loader) and shared as `loadRapier` would (contact/rapier.ts). Call it in a `beforeAll`.
 */
const require = createRequire(import.meta.url);
let started: Promise<Rapier> | undefined;
export function rapierForTests(): Promise<Rapier> {
  started ??= (async () => {
    const rapier = require('@dimforge/rapier3d-compat') as Rapier;
    await rapier.init();
    useRapier(rapier);
    return rapier;
  })();
  return started;
}

/** A vehicle's body in a fresh contact world of its own, once Rapier is read; nothing before. */
export function contactForTests(id = 'vehicle'): ContactBody | undefined {
  return ContactWorld.create()?.vehicle(id);
}
