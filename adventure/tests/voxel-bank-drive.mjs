import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createSession,restore,snapshot,advance,heightAt,acceptInput} from '../../bridge/model.mjs';
import {chunks,enableEstatePilot} from '../../bridge/terrain-chunks.mjs';
import {enableIrrigation} from '../../bridge/water-depth.mjs';
import {bankHeight,loadVoxelBank} from '../../bridge/voxel-bank.mjs';

enableIrrigation(true);enableEstatePilot(true);
assert.equal(loadVoxelBank(process.argv[2]),3);
const c=chunks[0];
const grid=(x,z)=>c.heights[(z-326)*311+x+75];
assert.ok(grid(36,364)-bankHeight(36,364)>.29);
let nativeRayError=null;
if(process.argv[3]){
 const rays=JSON.parse(readFileSync(process.argv[3],'utf8'));
 assert.equal(rays.length,121);
 nativeRayError=Math.max(...rays.map(([x,z,y])=>Math.abs(bankHeight(x,z)-y)));
 assert.ok(nativeRayError<.0002);
}
const visits={};
for(const direction of [-1,1]){
 const packet=snapshot(createSession());
 Object.assign(packet.jeep,{x:35.9,z:364-direction*4.2,heading:-direction*Math.PI/2});
 const s=restore(packet);
 Object.assign(s.jeep,{transfer:'4L',hubs:'locked'});
 for(const [ticks,controls] of [[480,{key:'heat',handbrake:true}],[165,{key:'start',handbrake:true}]]){
  acceptInput(s,controls);
  for(let i=0;i<ticks;i++){s.lastInput=Date.now();advance(s,1/60);}
 }
 const visited=new Set();let minHeight=Infinity,minSpeed=Infinity,maxLoad=0;
 for(let i=0;i<2400;i++){
  acceptInput(s,{key:'on',gear:'1',throttle:.65,handbrake:false});
  advance(s,1/60);
  const frame=snapshot(s);
  for(const [wheel,v] of Object.entries(frame.look.wheelGround)){
   if(v.x>34&&v.x<38&&v.z>362&&v.z<366){
    assert.equal(heightAt(v.x,v.z),bankHeight(v.x,v.z));
    assert.ok(v.surface==='mud'||v.surface==='laterite');
    visited.add(wheel);minHeight=Math.min(minHeight,v.height);maxLoad=Math.max(maxLoad,v.load);
   }
  }
  minSpeed=Math.min(minSpeed,s.jeep.speed);
  if((s.jeep.z-364)*direction>4.2)break;
 }

 assert.equal(visited.size,4);assert.ok((s.jeep.z-364)*direction>4.2);
 assert.ok(maxLoad>100&&s.jeep.crashes===0);
 visits[direction]={wheels:[...visited].sort(),endZ:s.jeep.z,minSpeed,minHeight,maxLoad};
}
console.log(JSON.stringify({geometry:'replayed native Transvoxel surface',nativeRayError,cutDepth:grid(36,364)-bankHeight(36,364),visits},null,2));
