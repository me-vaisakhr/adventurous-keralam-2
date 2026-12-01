import assert from 'node:assert/strict';
import test from 'node:test';
import {advance, acceptInput, createSession} from '../../bridge/model.mjs';
import {depthAt, enableIrrigation, setFloodedFields, waterAt} from '../../bridge/water-depth.mjs';

test('canal bed admits a descending axle and preserves open axle differentials', () => {
  enableIrrigation(true);
  try {
    for (const transfer of ['2H', '4H']) {
      const session = createSession();
      Object.assign(session.jeep, {x: -22, z: 21, heading: Math.PI - .22, transfer, hubs: transfer === '2H' ? 'free' : 'locked'});
      function run(frames, controls, observe) {
        acceptInput(session, controls);
        for (let i = 0; i < frames; i++) {
          session.lastInput = Date.now();
          advance(session, 1 / 60);
          observe?.(session.jeep);
        }
      }
      run(480, {key: 'heat'});
      run(165, {key: 'start'});
      let depth = 0, rearSplit = 0, carrierDifference = 0;
      run(440, {key: 'on', gear: '1', throttle: .65}, jeep => {
        const {FL, FR, RL, RR} = jeep.wheels;
        depth = Math.max(depth, depthAt(jeep.x + Math.cos(jeep.heading)*1.155, jeep.z - Math.sin(jeep.heading)*1.155));
        rearSplit = Math.max(rearSplit, Math.abs(RL.spin - RR.spin));
        carrierDifference = Math.max(carrierDifference, Math.abs((RL.spin + RR.spin - FL.spin - FR.spin)/2));
      });
      assert.ok(depth > .75, 'front axle enters deep water');
      assert.ok(rearSplit > 1, 'rear wheels rotate independently over the angled bank');
      assert.ok(transfer === '2H' ? carrierDifference > 1 : carrierDifference < 1e-8);
      assert.ok(session.jeep.wading.brakesWet > 0);
      assert.equal(session.jeep.engine, 'seized', 'submerged diesel intake hydrolocks');
    }
    setFloodedFields(Array(8).fill(0.12));
    assert.equal(waterAt(-34, 42), 0.12);
    setFloodedFields(Array(8).fill(0));
    assert.equal(waterAt(-34, 42), 0);
  } finally {
    enableIrrigation(false);
  }
});
