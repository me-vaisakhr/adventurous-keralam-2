import test from'node:test';import assert from'node:assert/strict';import{createSession,acceptScenery,acceptInput,advance}from'../bridge/model.mjs';
function impact(speed,gear='N'){const s=createSession();acceptScenery(s,[{kind:'wall',box:{minX:3,maxX:3.3,minZ:-3,maxZ:3}}]);Object.assign(s.jeep,{engine:'running',engineSpin:1100*2*Math.PI/60,runningFor:10,speed});for(let i=0;i<90;i++){acceptInput(s,{key:'on',gear,throttle:.15,handbrake:false});advance(s,1/60);if(s.jeep.crashes)break;}return s;}
test('moderate bumper impact does not shut the diesel off',()=>{const s=impact(4.8);assert.ok(s.jeep.crashes);assert.equal(s.jeep.engine,'running');assert.equal(s.jeep.crash.stalls,false);});
test('severe frontal collision can still stall the engine',()=>{const s=impact(10);assert.ok(s.jeep.crashes);assert.equal(s.jeep.engine,'stopped');assert.equal(s.jeep.crash.stalls,true);});

test('assisted clutch keeps first gear idling after a moderate collision',()=>{const s=impact(4.8,'1');for(let i=0;i<60;i++){acceptInput(s,{key:'on',gear:'1',throttle:0,brake:1});advance(s,1/60);}assert.equal(s.jeep.engine,'running');});
