import assert from 'node:assert/strict';
import {advance,createSession,heightAt} from '../../bridge/model.mjs';
import {stopAtLivestock} from '../../bridge/livestock-contact.mjs';

for(const direction of [-1,1]){
 const session=createSession();
 session.jeep.speed=direction*14;
 const animal={x:direction*3,z:0,y:heightAt(direction*3,0),h:.38,r:.16};
 for(let frame=0;frame<20;frame++){
  const before=session.jeep;
  advance(session,1/60);
  stopAtLivestock(before,session.jeep,[animal],heightAt);
  if(session.jeep.speed===0) break;
 }
 assert.equal(session.jeep.speed,0);
 assert.ok(session.jeep.x*direction>0.7 && session.jeep.x*direction<1);
 assert.equal(session.jeep.crashes,0);
}
for(const [x,z,y,dir] of [[3,1.4,0,1],[3,0,3,1],[1.95,0,0,-1]]){
 const before={x:0,z:0,heading:0};
 const car={x:dir*5,z:0,heading:0,speed:dir*18};
 stopAtLivestock(before,car,[{x,z,y,r:.15,h:.4}],()=>0);
 assert.equal(car.speed,dir*18);
}
console.log('Passed jeep contact in forward and reverse gear, alongside, above and moving away.');
