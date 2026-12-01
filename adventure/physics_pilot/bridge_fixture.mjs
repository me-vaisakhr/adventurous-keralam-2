import fs from 'node:fs';
import {SPEC,acceptInput,acceptScenery,advance,createSession,interact,restore,snapshot} from '../../bridge/model.mjs';

// The native props replay one recorded production simulation. They cannot feed a second response
// into the Jeep. The separately selected chassis mode has no bridge session or damage writer.
const base=snapshot(createSession());
base.job='loaded';
base.jeep.z=.96;
const session=restore(base);
const gate={kind:'wall',owner:'depot/gate',obstacleId:'depot/gate/EastLeaf',box:{minX:4.935,maxX:5.065,minZ:0,maxZ:2.5},minY:0,maxY:1.1};
if(!acceptScenery(session,[gate]))throw Error('Gate rejected');
if(session.jeep.transfer==='2H')interact(session,'transfer');
if(session.jeep.transfer!=='4H')throw Error('Could not select the parked 4H handoff');
const handoff={x:session.jeep.x,z:session.jeep.z,heading:session.jeep.heading,gear:session.jeep.gear,
 transfer:session.jeep.transfer,cargoKg:session.jeep.cargo['tea-sack']*30,damage:session.jeep.damage,lastImpactId:session.impact.id};
const frames=[];
let hitStep=-1;
for(let step=0;step<1400;step++){
 const jeep=session.jeep;
 const running=jeep.engine==='running';
 const controls={gear:running?'1':'N',key:running?'on':jeep.glow>.78||jeep.engine==='cranking'?'start':'heat',handbrake:!running||hitStep>=0,brake:hitStep>=0?1:0,throttle:running&&hitStep<0?.8:0};
 acceptInput(session,controls);advance(session,1/60);
 if(session.impact.id&&hitStep<0)hitStep=step;
 frames.push([session.jeep.x,session.jeep.heave,session.jeep.z,session.jeep.heading]);
 if(hitStep>=0&&step-hitStep>=150)break;
}
if(session.impact.id!==1||session.impact.obstacleId!==gate.obstacleId||session.jeep.cargo['tea-sack']!==1)throw Error('Loaded production bridge fixture failed');
fs.writeFileSync(process.argv[2],JSON.stringify({spec:SPEC,handoff,frames,hitStep,impact:session.impact,damage:session.jeep.damage}));
