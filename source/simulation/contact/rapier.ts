// Rapier (Dimforge's physics library, Apache-2.0), read only when it is wanted: a dynamic import, so nothing waits on
// its WebAssembly until a vehicle or a ragdoll needs it. One start is shared by every caller (the client's ragdolls
// read it through here too). Rapier resolves contacts only: the vehicles' own simulation still moves them.
import type RAPIER from '@dimforge/rapier3d-compat';

export type Rapier = typeof RAPIER;

let loading: Promise<Rapier> | undefined;
let loaded: Rapier | undefined;

/** Rapier, read and started once (each later call shares the first). A failure is kept: callers fall back. */
export function loadRapier(): Promise<Rapier> {
  loading ??= import('@dimforge/rapier3d-compat').then(async (module) => {
    const rapier = module.default;
    await rapier.init();
    loaded = rapier;
    return rapier;
  });
  return loading;
}

/**
 * Rapier read and started by the caller its own way (Node's tests, whose module runner cannot run the bundled
 * WebAssembly loader): shared from now on as if `loadRapier` had read it.
 */
export function useRapier(rapier: Rapier): void {
  loaded = rapier;
  loading ??= Promise.resolve(rapier);
}

/** Rapier if it has been read and started, else nothing (vehicles then strike with their circles). */
export function rapierNow(): Rapier | undefined {
  return loaded;
}
