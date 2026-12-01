import {stopAtLivestock} from './livestock-contact.mjs';
import net from 'node:net';
import fs from 'node:fs';
import { createSession, advance, acceptInput, interact, snapshot, restore, heightAt, acceptScenery } from './model.mjs';
import {enableIrrigation,setFloodedFields} from './water-depth.mjs';
import {enableEstatePilot} from './terrain-chunks.mjs';
enableIrrigation(process.argv[4]==='village');
enableEstatePilot(process.argv[4]==='village' && process.argv[5]==='--estate-pilot');
import {loadVoxelBank,voxelRevision} from './voxel-bank.mjs';
const bankFile=process.argv[5]==='--estate-pilot'?process.argv[6]:'';
if(bankFile)loadVoxelBank(bankFile);
const port=Number(process.argv[2]??48731);
const savePath=process.argv[3];
let session=createSession();
if(savePath&&fs.existsSync(savePath)){try{session=restore(JSON.parse(fs.readFileSync(savePath,'utf8')));}catch(e){session.notice='Save could not be read: '+e.message;console.error(session.notice);}}
let client=null;
let sceneryProxies=[];
let animals=[], animalsUpdated=0;
const save=()=>{if(!savePath)return;try{fs.writeFileSync(savePath+'.tmp',JSON.stringify(snapshot(session)));fs.renameSync(savePath+'.tmp',savePath);session.saveError='';}catch(e){session.saveError='Save failed: '+e.message;console.error(session.saveError);}};
// Bound each NDJSON message independently; the full village currently sends ~330 KiB.
const maxInputChars = 2 * 1024 * 1024;
const server=net.createServer(socket=>{
 if(client){socket.end();return;}client=socket;socket.setNoDelay(true);socket.setEncoding('utf8');let buffer='';
 socket.on('data',chunk=>{
  buffer+=chunk;
  let n;while((n=buffer.indexOf('\n'))>=0){
   if(n>maxInputChars){socket.destroy();return;}
   const line=buffer.slice(0,n);buffer=buffer.slice(n+1);
   try{const m=JSON.parse(line);if(!m||typeof m!=='object')continue;
    if(m.type==='voxel-bank' && bankFile){loadVoxelBank(bankFile);}
    else if(m.type==='input'){if(!acceptInput(session,m.controls)){socket.destroy();return;}}
    else if(m.type==='animals'){
     if(!Array.isArray(m.contacts)||m.contacts.length>256||!m.contacts.every(a=>a&&[a.x,a.y,a.z,a.r,a.h].every(Number.isFinite)&&a.r>0&&a.r<=2&&a.h>0&&a.h<=3)){socket.destroy();return;}
     animals=m.contacts;animalsUpdated=performance.now();
    }
    else if(m.type==='paddy-water'){setFloodedFields(m.depths,m.channelRise,m.drawdown);}
    else if(m.type==='scenery'){if(!acceptScenery(session,m.obstacles)){socket.destroy();return;}sceneryProxies=m.obstacles;}
    else if(m.type==='broken-panel'){
     const proxy=sceneryProxies[m.index];
     if(proxy?.kind==='wall' && typeof proxy.brush==='boolean' && !proxy.disabled){
      const b=proxy.box;
      const matches=box=>box && box.minX===b.minX && box.maxX===b.maxX && box.minZ===b.minZ && box.maxZ===b.maxZ;
      if(proxy.brush)session.brushBoxes=session.brushBoxes.filter(box=>!matches(box));
      else session.collisionObjects=session.collisionObjects.filter(object=>!matches(object.box));
      proxy.disabled=true;
     }
    }
    else if(m.type==='shutdown'){stop();return;}
    else if(m.type==='action'&&typeof m.action==='string'){interact(session,m.action);save();}
   }catch{socket.destroy();return;}
  }
  if(buffer.length>maxInputChars)socket.destroy();
 });
 socket.on('error',e=>console.error('Bridge socket:',e.message));socket.on('close',()=>{client=null;animals=[];session.lastInput=0;save();});
});
server.on('error',e=>{console.error('Bridge:',e.message);process.exit(1);});
server.listen(port,'127.0.0.1',()=>console.log('Jeep simulation on 127.0.0.1:'+port));
let last=performance.now(),accumulator=0,ticks=0;
const clock=setInterval(()=>{
 const now=performance.now();accumulator+=Math.min((now-last)/1000,0.15);last=now;
 while(accumulator>=1/60){
  const before=session.jeep;
  advance(session,1/60);
  if(animals.length && now-animalsUpdated<350)stopAtLivestock(before,session.jeep,animals,heightAt);
  accumulator-=1/60;ticks++;
 }
 if(client&&!client.destroyed&&client.writableLength<65536)client.write(JSON.stringify({...snapshot(session), voxelRevision:voxelRevision(), sentUnixMs:Date.now()})+'\n');
 if(ticks>=300){ticks=0;save();}
},1000/60);
function stop(){save();clearInterval(clock);client?.destroy();server.close(()=>process.exit(0));setTimeout(()=>process.exit(0),500).unref();}
process.on('SIGTERM',stop);process.on('SIGINT',stop);
