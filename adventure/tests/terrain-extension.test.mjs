import test from 'node:test';
import assert from 'node:assert/strict';
import {heightAt,createSession,snapshot,restore,advance,acceptInput} from '../../bridge/model.mjs';
import {enableEstatePilot} from '../../bridge/terrain-chunks.mjs';
import {enableIrrigation} from '../../bridge/water-depth.mjs';
import {chunks,chunkHeight} from '../../bridge/terrain-chunks.mjs';

test('shared samples, drivable seam, persisted extension position and studio bounds',()=>{
  enableIrrigation(true);
  enableEstatePilot(!process.argv.includes("--baseline"));
  try {
    const c=chunks[0];
    assert.equal(c.material,'laterite');
    for(const [ix,iz] of [[0,0],[37,48],[310,64]]){
      const x=c.origin[0]+ix*c.spacing,z=c.origin[1]+iz*c.spacing;
      assert.equal(heightAt(x,z),c.heights[iz*(c.cells[0]+1)+ix]);
    }
    const session=createSession();
    Object.assign(session.jeep,{x:17,z:325,heading:-Math.PI/2,speed:5});
    for(let frame=0;frame<80;frame++)advance(session,1/60);
    assert.ok(session.jeep.z>326);
    const state=snapshot(session);
    assert.equal(restore(state).jeep.z,session.jeep.z);
    enableIrrigation(false);enableEstatePilot(false);
    assert.throws(()=>restore(state),/Invalid saved z/);
    assert.notEqual(heightAt(17,355),chunkHeight(17,355));
  } finally {enableIrrigation(false);enableEstatePilot(false);}
});

test('both axles cross north and south, brake straddling the seam and restore their contacts',()=>{
  enableIrrigation(true);enableEstatePilot(true);
  try {
    for(const direction of [-1,1]){
      const fixture=snapshot(createSession());
      Object.assign(fixture.jeep,{x:17,z:326-2*direction,heading:-direction*Math.PI/2});
      const session=restore(fixture);
      session.jeep.speed=4;
      for(let i=0;i<240;i++){
        if((session.jeep.z-326)*direction>-.8)acceptInput(session,{brake:1,handbrake:true});
        advance(session,1/60);
      }
      const stopped=snapshot(session);
      assert.equal(stopped.jeep.speed,0);
      const restored=snapshot(restore(JSON.parse(JSON.stringify(stopped))));
      for(const id of ['FL','FR','RL','RR']){
        const previous=stopped.look.wheelGround[id], now=restored.look.wheelGround[id];
        assert.equal(Math.sign(previous.z-326),id.startsWith('F')?direction:-direction);
        assert.ok(previous.grounded && now.grounded);
        assert.equal(now.surface,'laterite');
        assert.equal(now.height,previous.height);
      }
      const drive=restore(fixture);drive.jeep.speed=6;
      for(let i=0;i<75;i++)advance(drive,1/60);
      assert.ok(Object.values(snapshot(drive).look.wheelGround).every(w=>(w.z-326)*direction>0));
    }
  } finally {enableEstatePilot(false);enableIrrigation(false);}
});
