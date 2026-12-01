import test from 'node:test';
import assert from 'node:assert/strict';
import { createSession, interact, restore, snapshot } from '../../bridge/model.mjs';
import { enableEstatePilot } from '../../bridge/terrain-chunks.mjs';

test('each world delivers to its advertised depot and pays once across save/restore', () => {
  try {
    for (const pilot of [false, true]) {
      enableEstatePilot(pilot);
      const session = createSession();
      session.jeep.x = -25;
      session.jeep.z = 0;
      interact(session, 'job');
      assert.equal(session.job, 'loaded');
      const state = snapshot(session);
      const destination = state.deliveryTarget;
      assert.deepEqual([destination.x, destination.z], pilot ? [32,378] : [70,0]);
      const loaded = restore(state);
      Object.assign(loaded.jeep, {x: 4, z: 4});
      interact(loaded, 'job');
      assert.equal(loaded.job, 'loaded');
      loaded.jeep.x = destination.x;
      loaded.jeep.z = destination.z;
      interact(loaded, 'job');
      interact(loaded, 'job');
      assert.equal(loaded.job, 'delivered');
      assert.equal(loaded.cash, state.cash + 120);
      assert.deepEqual(loaded.jeep.cargo, {});
    }
  } finally { enableEstatePilot(false); }
});
