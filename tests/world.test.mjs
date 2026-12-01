import test from 'node:test';import assert from 'node:assert/strict';
import {world,heightAt,createSession,restore,snapshot,advance,acceptInput,interact} from '../bridge/model.mjs';
test('paved loop and laterite/mud branches have distinct tyre surfaces',()=>{
 const w=world(false);assert.equal(w.groundAt(0,0),'tar');assert.equal(w.groundAt(110,90),'tar');assert.equal(w.groundAt(60,40),'laterite');assert.equal(w.groundAt(90,20),'mud');
});
test('expanded world accepts a Jeep beyond the original narrow strip',()=>{
 const s=createSession();s.jeep.x=150;s.jeep.z=80;assert.equal(restore(snapshot(s)).jeep.z,80);
 for(const o of world().obstacles)if(o.kind==='wall')assert.ok(!(o.box.minZ===13 ||o.box.minZ===-13),'old test-strip boundary blocks the new routes');
});
test('offroad hill has real height while service yard stays flat',()=>{
 assert.equal(heightAt(0,0),0);assert.ok(heightAt(125,55)>1.5);assert.ok(heightAt(100,45)>.15);
});
test('placed scenery leaves every route centreline clear for a Jeep',async()=>{
 const {default:data}=await import('../assets/test-world.json',{with:{type:'json'}});
 for(const road of data.roads)for(const [x,z] of road.points)for(const o of world().obstacles){
  if(o.kind==='tree')assert.ok(Math.hypot(x-o.x,z-o.z)>1.2);
  if(o.kind==='wall')assert.ok(!(x>o.box.minX-1&&x<o.box.maxX+1&&z>o.box.minZ-1&&z<o.box.maxZ+1));
 }
});
test('test-area boundary stops travel without accumulating crash damage',()=>{
 const s=createSession();s.jeep.x=-70.9;s.jeep.z=12;s.jeep.heading=Math.PI;s.jeep.speed=5;
 for(let i=0;i<120;i++){acceptInput(s,{gear:'N',handbrake:false,key:'off',throttle:0});advance(s,1/60);}
 assert.ok(s.jeep.x>=-71);assert.equal(s.jeep.damage,0);assert.notEqual(s.jeep.engine,'seized');
});
test('workshop recovery clears a seized Jeep while keeping earned progress',()=>{
 const s=createSession();s.jeep.engine='seized';s.jeep.damage=.95;s.jeep.broken=['radiator'];s.jeep.x=-73;s.jeep.odometer=1234;s.cash=300;s.jeep.fuel=24;
 interact(s,'recover');assert.equal(s.jeep.engine,'stopped');assert.equal(s.jeep.x,0);assert.equal(s.jeep.damage,0);assert.deepEqual(s.jeep.broken,[]);assert.equal(s.jeep.odometer,1234);assert.equal(s.cash,300);assert.equal(s.jeep.fuel,24);
});

for(const [site,x,z] of [['flat workshop',0,0],['northern incline',0,222],['high plateau approach',0,228]]){
 test('parked Jeep restores its suspension on the '+site,()=>{
  const initial=createSession();
  Object.assign(initial.jeep,{x,z,heading:.4});
  const loaded=restore(snapshot(initial));
  assert.ok(Math.abs(loaded.jeep.heave-heightAt(x,z))<.12,'restored chassis must start near the local terrain');
  for(let i=0;i<180;i++){
   acceptInput(loaded,{gear:'N',key:'off',handbrake:true});
   advance(loaded,1/60);
  }
  assert.equal(loaded.jeep.crashes,0);
  assert.equal(loaded.jeep.damage,0);
  assert.equal(loaded.impact.id,0);
 });
}
