import {createKitBodyShake, JEEP_SHAKE} from './reference-shake.mjs';
import {JEEP_BODY,JEEP_HANDLING,WHEEL_AT} from '../source/simulation/vehicle/specs/jeep.ts';
import {steadySteer} from '../source/simulation/vehicle/kit/single-track.ts';
import {contactPatch,TYRE_SIZES,TYRE_GROUND} from '../source/simulation/tyre.ts';
import {axleGround,wheelContact} from '../source/simulation/vehicle/kit/four-wheel-drive.ts';
import {newJeep, stepJeep, JEEP_IDLE, CJ500D, JEEP_RPM, shiftTransfer, turnHubs, settleJeep} from '../source/simulation/jeep.ts';
import type {Jeep, JeepControls, JeepWorld} from '../source/simulation/jeep.ts';
import {touching} from './../source/simulation/vehicle/obstacles.ts';
import {strikeBody} from '../source/simulation/dents.ts';
import {collide,recordCrash,impactOf,crashRandom} from '../source/simulation/crash.ts';
import {jeepCircles,jeepCrashBody,jeepCrashSeats} from '../source/simulation/vehicle/jeep-crash.ts';
export const SPEC=CJ500D;
import {irrigation,waterAt} from './water-depth.mjs';
import {TEST_WORLD,terrainHeight,surfaceAt} from './test-world';
export const heightAt=terrainHeight;
import {estatePilot,northernLimit} from './terrain-chunks.mjs';
const [minX,maxX,minZ,maxZ]=TEST_WORLD.bounds;
const adventureNorth=northernLimit(maxZ);
const northLimit=()=>estatePilot?adventureNorth:maxZ;
type SceneryObstacle = JeepWorld['obstacles'][number];
function identified(obstacle: SceneryObstacle, defaultOwner: string): SceneryObstacle {
 const {kind,box,x,z,radius,minY,maxY} = obstacle;
 const owner = obstacle.owner ?? defaultOwner;
 const shape = box ? ['box',box.minX,box.maxX,box.minZ,box.maxZ] : ['circle',x,z,radius];
 const obstacleId = obstacle.obstacleId ?? [owner,kind,...shape,minY,maxY].join('/');
 return {...obstacle, owner, obstacleId, contactKey:JSON.stringify([owner,obstacleId])};
}
const defaultObstacles: SceneryObstacle[]=[
 {kind:'wall',box:{minX:-8.3,maxX:-1.7,minZ:-11.4,maxZ:-5.6}},
 {kind:'wall',box:{minX:-3.5,maxX:-1.7,minZ:-5.3,maxZ:-4.7}},
 ...TEST_WORLD.palms.map(([x,z])=>({kind:'tree' as const,x,z,radius:.20})),
 ...TEST_WORLD.houses.map(([x,z])=>({kind:'wall' as const,box:{minX:x-3,maxX:x+3,minZ:z-2.5,maxZ:z+2.5}})),
];
export const obstacles = defaultObstacles.map(o => identified(o, 'test-world'));
export function world(wet=false,x=0,z=0,heading=0):JeepWorld {
 const dx=Math.cos(heading)*.5,dz=-Math.sin(heading)*.5;
 return {groundAt:surfaceAt,heightAt,gradeInHeightMap:true,waterAt:irrigation?waterAt:undefined,wetness:wet?.85:0,grade:heightAt(x+dx,z+dz)-heightAt(x-dx,z-dz),air:28,obstacles};
}
function initialJeep(){const j=newJeep(0,0,0);j.top='full';return j;}
export type ImpactEvent={id:number;obstacleId:string|null;owner:string|null;kind:string;speed:number;x:number;y:number;z:number;nx:number;nz:number;ground:string;glass:string[];time:number;ny?:number;zone?:string};
export function createSession(){return {bodyContacts:new Set<string>(),roofContacts:new Set<string>(),impacts:[] as ImpactEvent[],recoveries:0,brushBoxes:[] as {minX:number,maxX:number,minZ:number,maxZ:number}[],collisionObjects:obstacles.slice(),impact:{id:0,obstacleId:null,owner:null,kind:'none',speed:0,x:0,y:.7,z:0,nx:0,nz:1,ground:'tar',glass:[] as string[],time:-100} as ImpactEvent,shake:createKitBodyShake(JEEP_SHAKE),elapsed:0,wiper:false,vents:{left:false,right:false},indicator:'none',batteryConnected:true,doorsFitted:false,fuelCap:false,rearCurtainOverride:null as boolean|null,paint:'blue',doorLeft:false,doorRight:false,jeep:initialJeep(),controls:{...JEEP_IDLE,manualClutch:false,handbrake:false},lastInput:Date.now(),wet:false,cash:180,job:'available',notice:'Welcome to the estate. Click Start engine, or hold C then K for a manual cold start.',bonnet:false,tailgate:false,lights:false,saveError:''};}
export type Session=ReturnType<typeof createSession>;
export function acceptScenery(s:Session,value:unknown):boolean {
 if(!Array.isArray(value)||value.length>2000)return false;
 const brushBoxes:Session["brushBoxes"]=[];
 const checked:JeepWorld['obstacles'][number][]=[];
 for(const raw of value){
  if(!raw||typeof raw!=='object'||!['wall','tree','post'].includes(raw.kind))return false;
  if(raw.disabled===true && raw.kind==="wall" && typeof raw.brush==="boolean")continue;
  const labelValid = (v:unknown) => v === undefined || (typeof v === 'string' && v.trim().length > 0 && v.length <= 256);
  if(!labelValid(raw.obstacleId) || !labelValid(raw.owner)) return false;
  const labels = {obstacleId:raw.obstacleId,owner:raw.owner};
  const finite=(v:unknown)=>typeof v==='number'&&Number.isFinite(v)&&Math.abs(v)<2000;
  if((raw.minY!==undefined&&!finite(raw.minY))||(raw.maxY!==undefined&&!finite(raw.maxY))||(raw.minY!==undefined&&raw.maxY!==undefined&&raw.minY>=raw.maxY))return false;
  if(raw.box){const b=raw.box;if(![b.minX,b.maxX,b.minZ,b.maxZ].every(finite)||b.minX>=b.maxX||b.minZ>=b.maxZ)return false;if(raw.kind==='wall'&&raw.brush===true){brushBoxes.push({...b});continue;}checked.push(identified({...labels,kind:raw.kind,box:{...b},minY:raw.minY,maxY:raw.maxY},'scenery'));}
  else {if(![raw.x,raw.z,raw.radius].every(finite)||raw.radius<=0||raw.radius>5)return false;checked.push(identified({...labels,kind:raw.kind,x:raw.x,z:raw.z,radius:raw.radius,minY:raw.minY,maxY:raw.maxY},'scenery'));}
 }
 s.brushBoxes=brushBoxes;s.collisionObjects=checked;return true;
}
const numeric=['throttle','brake','clutch','steer'];
const booleans=['manualClutch','stop','handbrake','lights'];
export function acceptInput(s:Session,value:unknown):boolean {
 if(!value||typeof value!=='object'||Array.isArray(value))return false;
 const input=value as Record<string,unknown>;
 if(Object.keys(input).some(k=>![...numeric,...booleans,'gear','key'].includes(k)))return false;
 for(const [k,v] of Object.entries(input)) {
  if(numeric.includes(k)&&!(typeof v==='number'&&Number.isFinite(v)&&v>=(k==='steer'?-CJ500D.lock:0)&&v<=(k==='steer'?CJ500D.lock:1)))return false;
  if(booleans.includes(k)&&typeof v!=='boolean')return false;
  if(k==='gear'&&!(typeof v==='string'&&['R','N','1','2','3','4'].includes(v)))return false;
  if(k==='key'&&!(typeof v==='string'&&['off','on','heat','start'].includes(v)))return false;
 }
 const next={...s.controls,...input};
 if(next.key!==s.controls.key){
  if(next.key==='heat')s.notice='Glow plugs heating: hold C until hot, then hold K to crank.';
  else if(next.key==='start')s.notice=s.jeep.glow>=0.7||s.jeep.coolant>55?'Cranking the diesel…':'Cranking cold: release K, hold C to heat the glow plugs, then try K.';
  else if(next.key==='off')s.notice='Key off. Hold C to heat, then K to start.';
  else if(s.controls.key==='off')s.notice='Key on: hold C to heat the glow plugs, then K to start.';
 }
 if(next.handbrake!==s.controls.handbrake)s.notice=next.handbrake?'Handbrake applied. Space releases it.':'Handbrake released.';
 if(next.gear!==s.controls.gear)s.notice='Gear '+next.gear+(next.gear==='N'?' — neutral.':' selected.');
 if(next.throttle>0.05&&s.controls.throttle<=0.05){
  if(s.jeep.engine==='seized'){s.notice='Engine seized after damage. Press F9 for workshop recovery.';s.controls=next;s.lastInput=Date.now();return true;}
  if(s.jeep.engine!=='running')s.notice='Engine stopped: hold C to heat the glow plugs, then K to start.';
  else if(next.handbrake)s.notice='Handbrake applied. Press Space to release it.';
  else if(next.gear==='N')s.notice='Gearbox in neutral. Select 1 for forward or R for reverse.';
  else if(s.jeep.transfer==='N')s.notice='Transfer case in neutral. Stop and select 2H, 4H or 4L with J.';
 }
 s.controls=next;s.lastInput=Date.now();return true;
}
function strikeOverhead(s:Session,previous:Jeep){
 const j=s.jeep,base=heightAt(j.x,j.z),roof=j.top!=='off'?1.9:j.windscreen==='up'?1.86:1.3;
 const c=Math.cos(j.heading),sn=Math.sin(j.heading);
 const samples=[];
 for(const along of [.15,-.65,-1.45])for(const across of [-.52,0,.52]){
  samples.push({x:j.x+c*along+sn*across,z:j.z-sn*along+c*across,r:.24});
 }
 const overhead=s.collisionObjects.filter(o=>o.minY!==undefined&&o.maxY!==undefined&&o.minY>base+1.3&&o.minY<base+roof&&o.maxY>base+1.3);
 // A rebound can leave a few millimetres of daylight. Re-arm once the roof
 // footprint clears the same registered beam, including after a scenery resync.
 const retained=new Set<string>();
 for(const obstacle of overhead){
  const id=obstacle.contactKey;
  if(id&&s.roofContacts.has(id)&&samples.some(p=>touching({...p,r:p.r+.12},obstacle)))retained.add(id);
 }
 s.roofContacts=retained;
 for(const obstacle of overhead){
  for(const circle of samples){
   const hit=touching(circle,obstacle);if(!hit)continue;
   const vx=c*j.speed-sn*j.sideSpeed,vz=-sn*j.speed-c*j.sideSpeed;
   const into=-(vx*hit.nx+vz*hit.nz);if(into<=0)continue;
   const id=obstacle.contactKey;
   if(into<=.35 || (id && retained.has(id))){
    j.x=previous.x;j.z=previous.z;
    const tangentialX=vx+hit.nx*into,tangentialZ=vz+hit.nz*into;
    j.speed=tangentialX*c-tangentialZ*sn;
    j.sideSpeed=-(tangentialX*sn+tangentialZ*c);
    return;
   }
   if(id)retained.add(id);
   const point={x:circle.x+hit.nx*(hit.depth-circle.r),z:circle.z+hit.nz*(hit.depth-circle.r)};
   const height=Math.min(roof,Math.max(1.35,obstacle.minY!-base+.02));
   const blow=impactOf(j,point,hit,into,obstacle.kind,height);
   const seats=jeepCrashSeats(j),outcome=collide(jeepCrashBody(j),blow,seats.seats,crashRandom(j.crashes*7919+13));
   // An overhead strike bends roof/frame/glass, not the axle or radiator below.
   outcome.broken=[];
   j.body=strikeBody(j.body,{speed:into,along:blow.along,across:blow.across,height,into:{along:blow.into.along*.15,across:blow.into.across*.15,up:-1},end:blow.along>0?'front':'sides',what:'wall'});
   recordCrash(j,outcome,{with:obstacle.kind,...(obstacle.obstacleId && {obstacleId:obstacle.obstacleId}),...(obstacle.owner && {owner:obstacle.owner}),kmh:into*3.6,into:blow.into,seats:seats.index,contact:{...point,height},normal:{x:hit.nx,z:hit.nz}});
   j.damage=Math.min(1,j.damage+Math.min(.15,into/80));j.events.push('roof-impact');
   if(outcome.stalls&&j.engine==='running')j.engine='stopped';
   j.x=previous.x;j.z=previous.z;j.speed=-Math.sign(j.speed)*Math.min(.3,into*.08);j.sideSpeed=0;
   return;
  }
 }
}
export function advance(s:Session,dt:number){
 if(Date.now()-s.lastInput>500)s.controls={...s.controls,throttle:0,brake:1,clutch:1};
 const previous=s.jeep;
 const applied:JeepControls=s.batteryConnected?s.controls:{...s.controls,key:s.jeep.engine==='running'&&s.controls.key!=='off'?'on':'off',lights:false};
 if(!s.batteryConnected&&(s.controls.key==='start'||s.controls.key==='heat'))s.notice='Battery disconnected. Reconnect the positive cable before starting.';
 const base=heightAt(s.jeep.x,s.jeep.z);
 const groundObjects=s.collisionObjects.filter(o=>(o.minY===undefined||o.minY-base<=1.3)&&(o.maxY===undefined||o.maxY-base>=(o.kind==='tree'?.15:.42)));
 if(s.bodyContacts.size){
  const footprint=jeepCircles(s.jeep).map(p=>({...p,r:p.r+.12}));
  for(const key of s.bodyContacts){
   const obstacle=groundObjects.find(o=>o.contactKey===key);
   if(!obstacle||!footprint.some(p=>touching(p,obstacle)))s.bodyContacts.delete(key);
  }
 }
 s.jeep=stepJeep(s.jeep,applied,dt,{...world(s.wet,s.jeep.x,s.jeep.z,s.jeep.heading),obstacles:groundObjects,damageContacts:s.bodyContacts});

 // Brush yields under the bumper. Apply drag once even where fence spans overlap.
 const car=s.jeep, headingX=Math.cos(car.heading), headingZ=-Math.sin(car.heading);
 const inBrush=s.brushBoxes.some(box=>{
  if(car.x<box.minX-3 || car.x>box.maxX+3 || car.z<box.minZ-3 || car.z>box.maxZ+3)return false;
  return [-1.2,0,1.2].some(offset=>{
   const x=car.x+headingX*offset,z=car.z+headingZ*offset;
   return Math.hypot(x-Math.max(box.minX,Math.min(x,box.maxX)),z-Math.max(box.minZ,Math.min(z,box.maxZ)))<.78;
  });
 });
 if(inBrush){const drag=Math.exp(-1.35*dt);car.speed*=drag;car.sideSpeed*=drag;}
 strikeOverhead(s,previous);
 if(s.jeep.crashes>previous.crashes){
  const crash=s.jeep.crash,point=crash?.contact,normal=crash?.normal;
  const x=point?.x??s.jeep.x,z=point?.z??s.jeep.z;
  const glass=Object.keys(s.jeep.body.glass).filter(p=>p!=='rear-window'&&s.jeep.body.glass[p as keyof typeof s.jeep.body.glass]==='broken'&&previous.body.glass[p as keyof typeof previous.body.glass]!=='broken');
  for(const part of s.jeep.broken)if((part.startsWith('headlamp-')||part.startsWith('indicator-front-'))&&!previous.broken.includes(part))glass.push(part);
  s.impact={id:s.impact.id+1,obstacleId:crash?.obstacleId??null,owner:crash?.owner??null,kind:String(crash?.with??'wall'),speed:(crash?.kmh??Math.abs(previous.speed)*3.6)/3.6,x,y:heightAt(x,z)+(point?.height??.7),z,nx:normal?.x??-Math.cos(previous.heading),nz:normal?.z??Math.sin(previous.heading),ny:(point?.height??.7)>1.3?-1:0,zone:(point?.height??.7)>1.3?'top':'body',ground:surfaceAt(x,z),glass,time:s.elapsed};
  s.impacts.push(s.impact);if(s.impacts.length>8)s.impacts.shift();
  s.notice='Collision with '+s.impact.kind+'.'+(s.jeep.engine==='seized'?' Engine seized; Backspace recovers and repairs.':s.jeep.broken.length?' Damage: '+s.jeep.broken.join(', ')+'. Backspace recovers and repairs.':' Backspace recovers if stuck.');
 }

 const safeX=Math.max(minX+4,Math.min(maxX-4,s.jeep.x)),safeZ=Math.max(minZ+4,Math.min(northLimit()-4,s.jeep.z));
 if(safeX!==s.jeep.x||safeZ!==s.jeep.z){s.jeep.x=safeX;s.jeep.z=safeZ;s.jeep.speed=0;s.jeep.accel=0;s.jeep.sideSpeed=0;s.notice='End of test area. Reverse or turn back toward the village road; F9 recovers to the workshop.';}
 s.elapsed+=dt;s.shake.stepEngine(s.jeep,0.5*s.jeep.wear,0,dt);
 if(s.controls.key==='heat'&&previous.glow<0.7&&s.jeep.glow>=0.7)s.notice='The glow plugs are hot: hold K to start.';
 if(previous.engine!=='running'&&s.jeep.engine==='running')s.notice='The diesel is running. Select 1, then W to drive. S brakes.';
 else if(previous.engine==='running'&&s.jeep.engine!=='running'&&s.jeep.crashes===previous.crashes)s.notice=s.jeep.engine==='seized'?'Engine seized after damage. Press F9 for workshop recovery.':s.jeep.fuel<=0?'Out of diesel. Refill and bleed the fuel system.':s.controls.stop||s.controls.key==='off'?'Engine stopped.':'Engine stalled: hold K to restart (heat first if cold).';
}
function deliveryTarget() {
 return estatePilot ? { x: 32, z: 378, label: 'estate depot' } : { x: 70, z: 0, label: 'weighing shed' };
}
export function interact(s:Session,action:string){
 const stopped=Math.abs(s.jeep.speed)<0.2;
 if(action==='recover'){
  s.recoveries++;
  const old=s.jeep;const fresh=initialJeep();
  Object.assign(fresh,{fuel:old.fuel,charge:Math.max(old.charge,20),odometer:old.odometer,cargo:old.cargo,top:old.top,windscreen:'up'});
  s.jeep=settleJeep(fresh);s.controls={...JEEP_IDLE,manualClutch:false};s.shake=createKitBodyShake(JEEP_SHAKE);s.lastInput=Date.now();
  s.batteryConnected=true;s.bonnet=false;s.tailgate=false;s.doorLeft=false;s.doorRight=false;s.notice='Recovered and repaired at the workshop. Progress retained. Start the engine to drive.';return;
 }
 if(action==='vent-left'||action==='vent-right'){const side=action==='vent-left'?'left':'right';s.vents[side]=!s.vents[side];s.notice=`${side==='left'?'Left':'Right'} cowl vent ${s.vents[side]?'opened':'closed'}.`;return;}
 if(action==='wiper'){s.wiper=!s.wiper;s.notice=s.wiper?'Wiper on.':'Wiper off.';return;}
 if(action==='indicator-left'||action==='indicator-right'){const side=action==='indicator-left'?'left':'right';s.indicator=s.indicator===side?'none':side;return;}
 if(action==='weather'){s.wet=!s.wet;s.notice=s.wet?'Wet road: reduced tyre grip.':'Dry road selected.';return;}
 if(!stopped){s.notice='Stop the Jeep first.';return;}
 if((action==='curtains'||action==='top'||action==='rear-curtain')&&s.jeep.windscreen==='folded'){s.notice='Raise the windscreen before fitting the roof or padutha.';return;}
 if(action==='rear-curtain'){if(!['full','curtains-up'].includes(s.jeep.top)){s.notice='Fit the canvas roof before handling the rear curtain.';return;}s.rearCurtainOverride=!(s.rearCurtainOverride??(s.jeep.top==='curtains-up'));s.notice=s.rearCurtainOverride?'Rear padutha rolled and strapped.':'Rear padutha lowered and fastened.';return;}
 if(action==='curtains'){s.rearCurtainOverride=null;s.jeep.top=s.jeep.top==='full'?'curtains-up':'full';s.notice=s.jeep.top==='full'?'Canvas curtains let down.':'Canvas curtains rolled up.';return;}
 if(action==='top'){s.rearCurtainOverride=null;const tops=['off','frame','curtains-up','full'] as const;const top=tops[(tops.indexOf(s.jeep.top)+1)%tops.length];if(top)s.jeep.top=top;s.notice='Canvas top: '+s.jeep.top;return;}
 if(action==='windscreen'){if(s.jeep.windscreen==='up'&&(s.jeep.top!=='off'||(s.doorsFitted&&(!s.doorLeft||!s.doorRight))||s.bonnet)){s.notice='To fold the windscreen: remove the roof with M, open both doors, and close the bonnet.';return;}s.jeep.windscreen=s.jeep.windscreen==='up'?'folded':'up';s.notice='Windscreen '+s.jeep.windscreen;return;}
 if(action==='battery'){if(!s.bonnet){s.notice='Open the bonnet to reach the battery cable.';return;}if(s.jeep.engine!=='stopped'){s.notice='Switch the engine off before servicing the battery.';return;}s.batteryConnected=!s.batteryConnected;s.notice=s.batteryConnected?'Battery connected. Electrical starting circuit restored.':'Positive cable disconnected. Starter and glow plugs have no supply.';return;}
 if(action==='door-left'){s.doorsFitted=true;s.doorLeft=!s.doorLeft;s.notice=s.doorLeft?'Left soft door opened.':'Left soft door latched.';return;}
 if(action==='door-right'){s.doorsFitted=true;s.doorRight=!s.doorRight;s.notice=s.doorRight?'Driver door opened.':'Driver door latched.';return;}
 if(action==='doors-fit'){s.doorsFitted=!s.doorsFitted;s.doorLeft=false;s.doorRight=false;s.notice=s.doorsFitted?'Soft doors fitted and latched.':'Soft doors removed; open utility doorways.';return;}
 if(action==='paint'){const colors=['olive','ivory','blue'];s.paint=colors[(colors.indexOf(s.paint)+1)%colors.length]??'olive';s.notice='Paint: '+s.paint;return;}
 if(action==='fuel-cap'){s.fuelCap=!s.fuelCap;s.notice=s.fuelCap?'Fuel cap unscrewed, retained by its tether.':'Fuel cap secured.';return;}
 if(action==='refill'){if(s.jeep.engine!=='stopped'){s.notice='Stop the engine before refuelling.';return;}if(!s.fuelCap){s.notice='Open the fuel cap first.';return;}if(Math.hypot(s.jeep.x,s.jeep.z)>12){s.notice='Return to the workshop for a diesel refill.';return;}const added=Math.min(5,CJ500D.tank-s.jeep.fuel);s.jeep.fuel+=added;s.notice=`Added ${added.toFixed(1)} L of diesel at the workshop.`;return;}
 if(action==='bonnet'){if(!s.bonnet&&s.jeep.windscreen==='folded'){s.notice='Raise the folded windscreen before lifting the bonnet.';return;}s.bonnet=!s.bonnet;s.notice=s.bonnet?'Bonnet opened.':'Bonnet closed.';return;}
 if(action==='tailgate'){s.tailgate=!s.tailgate;s.notice=s.tailgate?'Tailgate opened.':'Tailgate closed.';return;}
 if(action==='hubs'){const r=turnHubs(s.jeep,s.jeep.hubs==='free'?'locked':'free');s.jeep=r.jeep;s.notice=r.ok?'Front hubs: '+s.jeep.hubs:(r.why??'Cannot change hubs.');return;}
 if(action==='transfer'){const a=['2H','4H','N','4L'] as const;const next=a[(a.indexOf(s.jeep.transfer)+1)%4];if(next){const r=shiftTransfer(s.jeep,next);s.jeep=r.jeep;s.notice=r.ok?'Transfer: '+s.jeep.transfer:(r.why??'Cannot shift.');}return;}
 const depot=Math.hypot(s.jeep.x+25,s.jeep.z)<7;
 const destination = deliveryTarget();
 const shed = Math.hypot(s.jeep.x - destination.x, s.jeep.z - destination.z) < 7;
 if(action==='job'){
  if(depot&&s.job==='available'){s.jeep={...s.jeep,cargo:{'tea-sack':1}};s.job='loaded';s.notice=`30 kg of tea loaded. Deliver at the ${destination.label}.`;}
  else if(shed&&s.job==='loaded'){s.jeep={...s.jeep,cargo:{}};s.job='delivered';s.cash+=120;s.notice='Tea delivered. Earned 120 demo rupees. Return to the depot to refuel.';}
  else s.notice=s.job==='delivered'?'Delivery complete. Explore the mud and articulation lane.':s.job==='loaded'?`Deliver at the ${destination.label}.`:'Collect at the depot, x = -25 m.';
 }
 if(action==='refuel'){
  if(!depot){s.notice='Refuel only at the depot.';return;}
  if(s.jeep.engine!=='stopped'){s.notice='Switch the engine off before refuelling.';return;}
  const litres=Math.min(CJ500D.tank-s.jeep.fuel,s.cash/5,10);s.jeep.fuel+=litres;s.cash-=litres*5;s.notice=`Added ${litres.toFixed(1)} L (5 demo rupees/L).`;
 }
}
export function presentation(s:Session){
 const j=s.jeep,base=heightAt(j.x,j.z),c=Math.cos(j.heading),h=Math.sin(j.heading);
 const wheelGround={} as Record<keyof typeof WHEEL_AT,{x:number;z:number;height:number;rise:number;surface:string;hang:number;load:number;grounded:boolean}>;
 const ground={} as Record<keyof typeof WHEEL_AT,number>;
 for(const id of Object.keys(WHEEL_AT) as (keyof typeof WHEEL_AT)[]){
  const at=WHEEL_AT[id],tyre=j.wheels[id];
  const x=j.x+c*at.along+h*at.across,z=j.z-h*at.along+c*at.across;
  const patch = wheelContact(heightAt,x,z,j.heading,CJ500D.wheelRadius);
  wheelGround[id]={x,z,...patch,surface:surfaceAt(x,z),load:tyre.load,hang:tyre.hang,grounded:tyre.load>0 && tyre.hang<=0};
  ground[id]=patch.height+tyre.hang-(tyre.hang>0?0:contactPatch(tyre.load/9.81,tyre.kPa,TYRE_SIZES.jeep).squash)-base;
 }
 const up=j.rolled?0:1;
 return {base,ground,wheelGround,heave:j.heave-base,
  rock:{roll:s.shake.roll*up,pitch:s.shake.pitch*up,heave:s.shake.heave*up},
  tremble:j.rolled?{bob:0,phase:0}:s.shake.tremble(),time:s.elapsed,
  steerLimit:steadySteer(JEEP_HANDLING,CJ500D.wheelbase,Math.abs(j.speed),0.45*9.81,CJ500D.lock,TYRE_GROUND.tar.dry)};
}
export function snapshot(s:Session){return {version:1,impacts:s.impacts,recoveries:s.recoveries,impact:s.impact,deliveryTarget: deliveryTarget(), collisionCount:s.collisionObjects.length,geometry:{wheelbase:CJ500D.wheelbase,track:CJ500D.track,wheelRadius:CJ500D.wheelRadius},doorsFitted:s.doorsFitted,fuelCap:s.fuelCap,rearCurtainRolled:s.rearCurtainOverride??(s.jeep.top==='curtains-up'),paint:s.paint,batteryConnected:s.batteryConnected,doorLeft:s.doorLeft,doorRight:s.doorRight,jeep:s.jeep,look:presentation(s),wiper:s.wiper,vents:s.vents,indicator:s.indicator,cash:s.cash,job:s.job,notice:s.notice,bonnet:s.bonnet,tailgate:s.tailgate,wet:s.wet,lights:s.controls.lights&&s.batteryConnected,rpm:s.jeep.engineSpin*JEEP_RPM,controls:s.controls,saveError:s.saveError};}
export function restore(value:unknown):Session {
 if(!value||typeof value!=='object')throw Error('Invalid save');
 const v=value as Record<string,unknown>;const j=v.jeep as Record<string,unknown>;
 if(v.version!==1||!j||typeof v.cash!=='number'||!Number.isFinite(v.cash)||v.cash<0||v.cash>1e6||!['available','loaded','delivered'].includes(String(v.job)))throw Error('Invalid save');
 const bounds:Record<string,[number,number]>={x:[minX+1,maxX-1],z:[minZ+1,northLimit()-1],heading:[-1e8,1e8],fuel:[0,45],charge:[0,55],wear:[0,1],odometer:[0,1e10]};
 for(const [k,[lo,hi]] of Object.entries(bounds)){const n=j[k];if(typeof n!=='number'||!Number.isFinite(n)||n<lo||n>hi)throw Error('Invalid saved '+k);}
 const s=createSession();for(const k of Object.keys(bounds))Object.assign(s.jeep,{[k]:j[k]});
 s.cash=v.cash;s.job=String(v.job);s.jeep.cargo=s.job==='loaded'?{'tea-sack':1}:{};s.jeep=settleJeep(s.jeep,axleGround(JEEP_BODY,s.jeep,heightAt));s.notice='Local progress restored. Engine is safely switched off.';return s;
}
