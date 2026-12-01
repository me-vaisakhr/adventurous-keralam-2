import test from 'node:test';import assert from 'node:assert/strict';import * as api from '../bridge/model.mjs';
const step=s=>{api.acceptInput(s,{key:'off',gear:'N',handbrake:false});api.advance(s,1/60);};
test('overlapping a house proxy cannot leave the Jeep inside the building',()=>{const s=api.createSession();
 const box=api.obstacles.find(o=>o.kind==='wall' && o.box?.minX===37).box;
 Object.assign(s.jeep,{x:(box.minX+box.maxX)/2,z:(box.minZ+box.maxZ)/2});step(s);
 assert.ok(s.jeep.x<box.minX||s.jeep.x>box.maxX||s.jeep.z<box.minZ||s.jeep.z>box.maxZ);
});
test('solid scenery registered by rendering stops the Jeep and publishes a persistent impact',()=>{
 assert.equal(typeof api.acceptScenery,'function');const s=api.createSession();assert.equal(api.acceptScenery(s,[{kind:'wall',box:{minX:5,maxX:7,minZ:-2,maxZ:2}}]),true);Object.assign(s.jeep,{x:1,z:0,speed:6});
 for(let i=0;i<90;i++)step(s);const a=api.snapshot(s);assert.ok(s.jeep.x<5);assert.ok(a.impact.id>0);assert.equal(a.impact.kind,'wall');const id=a.impact.id;for(let i=0;i<20;i++)step(s);assert.equal(api.snapshot(s).impact.id,id);
});
test('invalid scenery cannot corrupt the collision world',()=>{assert.equal(typeof api.acceptScenery,'function');const s=api.createSession();assert.equal(api.acceptScenery(s,[{kind:'wall',box:{minX:NaN,maxX:5,minZ:0,maxZ:2}}]),false);});
test('collision particles receive a surface point and outward normal',()=>{
 const s=api.createSession();api.acceptScenery(s,[{kind:'wall',box:{minX:5,maxX:7,minZ:-2,maxZ:2}}]);Object.assign(s.jeep,{x:1,z:0,speed:6});
 for(let i=0;i<90;i++)step(s);const hit=api.snapshot(s).impact;
 assert.ok(Math.abs(hit.x-5)<.2,'burst must begin at the wall, not vehicle centre');assert.ok(hit.nx<-.9);assert.ok(hit.y>.4&&hit.y<1.0);assert.ok(Array.isArray(hit.glass));
});

function strikeFixture(wall, extra = []) {
 const session = api.createSession();
 assert.equal(api.acceptScenery(session, [...extra, wall]), true);
 Object.assign(session.jeep, {x:1, z:0, speed:6});
 for (let i=0; i<90; i++) step(session);
 return api.snapshot(session);
}
const diagnosticWall = {kind:'wall', box:{minX:5,maxX:7,minZ:-2,maxZ:2}};
for (const [zone,low] of [['body',0],['top',1.6]]) {
 test(`${zone} impact identifies the producer and exact proxy`, () => {
  const {impact} = strikeFixture({...diagnosticWall, minY:low, maxY:2.4, obstacleId:'yard/gate/leaf', owner:'yard'});
  assert.equal(impact.obstacleId,'yard/gate/leaf');
  assert.equal(impact.owner,'yard');
  assert.equal(impact.zone,zone);
 });
}
test('legacy obstacle identity survives registration reordering', () => {
 const a = strikeFixture(diagnosticWall).impact;
 const b = strikeFixture(diagnosticWall,[{kind:'tree',x:20,z:20,radius:1}]).impact;
 assert.ok(a.obstacleId);
 assert.equal(a.obstacleId,b.obstacleId);
});
test('wheel ground diagnostics sample each wheel in world coordinates', () => {
 const s=api.createSession(); Object.assign(s.jeep,{x:20,z:30,heading:Math.PI/2}); step(s);
 const {look,jeep} = api.snapshot(s);
 assert.deepEqual(Object.keys(look.wheelGround??{}).sort(),Object.keys(jeep.wheels).sort());
 for(const [wheel,ground] of Object.entries(look.wheelGround)) {
  assert.ok(Number.isFinite(ground.x) && Number.isFinite(ground.z) && Number.isFinite(ground.rise));
  assert.ok(Math.abs(ground.height-api.heightAt(ground.x,ground.z))<.05);
  assert.equal(ground.surface,api.world(false).groundAt(ground.x,ground.z));
  assert.equal(ground.load,jeep.wheels[wheel].load);
  assert.equal(ground.grounded,ground.load>0 && jeep.wheels[wheel].hang<=0);
 }
});

test('continuous overhead contact stops the Jeep and damages once until it clears and returns',()=>{
 const session=api.createSession();
 const beam={kind:'wall',obstacleId:'gate/beam',owner:'gate',box:{minX:5,maxX:5.2,minZ:-2,maxZ:2},minY:1.6,maxY:1.8};
 api.acceptScenery(session,[beam]);
 Object.assign(session.jeep,{x:1,z:0,speed:6});
 const drive=()=>{
  const jeep=session.jeep;
  const running=jeep.engine==='running';
  api.acceptInput(session,{key:running?'on':jeep.glow>.78||jeep.engine==='cranking'?'start':'heat',gear:running?'1':'N',handbrake:false,throttle:running?.9:0});
  api.advance(session,1/60);
 };
 while(session.elapsed<2 && !session.impact.id)drive();
 assert.equal(session.impact.id,1);
 const firstDamage=session.jeep.damage;
 for(let i=0;i<900;i++){
  if(i===300)api.acceptScenery(session,[structuredClone(beam)]);
  drive();
 }
 assert.equal(session.impact.id,1,'holding the throttle against the same crossbeam must not repeat damage');
 assert.equal(session.jeep.damage,firstDamage);
 assert.ok(session.jeep.x<beam.box.minX,'a glancing low-speed approach must remain blocked');
 // Move clear between distinct approaches; a later real collision must still damage.
 Object.assign(session.jeep,{x:1,z:0,speed:6});
 for(let i=0;i<90;i++)drive();
 assert.equal(session.impact.id,2);
});

test('holding throttle against one body proxy charges damage once per owner and approach',()=>{
 const s=api.createSession();
 const barrier={kind:'wall',owner:'north-yard',obstacleId:'panel',box:{minX:5,maxX:5.3,minZ:-3,maxZ:3}};
 api.acceptScenery(s,[barrier]);
 while(s.jeep.engine!=='running' && s.elapsed<20){
  api.acceptInput(s,{gear:'N',key:s.jeep.glow>.78||s.jeep.engine==='cranking'?'start':'heat',handbrake:true});
  api.advance(s,1/60);
 }
 assert.equal(s.jeep.engine,'running');
 Object.assign(s.jeep,{x:1,z:0,speed:5});
 const drive=(n)=>{
  for(let i=0;i<n;i++){
   const j=s.jeep,running=j.engine==='running';
   api.acceptInput(s,{gear:running?'1':'N',key:running?'on':j.glow>.78||j.engine==='cranking'?'start':'heat',throttle:running?.9:0,handbrake:false});
   api.advance(s,1/60);
  }
 };
 drive(600);
 assert.equal(s.impact.id,1,'one wall contact episode');
 const damage=s.jeep.damage;
 api.acceptScenery(s,[structuredClone(barrier)]);drive(240);
 assert.equal(s.impact.id,1);assert.equal(s.jeep.damage,damage);
 assert.ok(s.jeep.x<5);
 // A second owner may use the same local ID. Its first contact remains independent.
 api.acceptScenery(s,[{...barrier,owner:'south-yard'}]);
 s.jeep.speed=2;drive(60);
 assert.equal(s.impact.id,2);assert.equal(s.impact.owner,'south-yard');
 Object.assign(s.jeep,{x:1,z:0,speed:5});drive(90);
 assert.equal(s.impact.id,3,'returning after physical clearance is another impact');
});
