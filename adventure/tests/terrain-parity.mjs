import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdtempSync, writeFileSync, readFileSync, rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createSession,heightAt,snapshot} from '../../bridge/model.mjs';
import {enableEstatePilot} from '../../bridge/terrain-chunks.mjs';
import {enableIrrigation} from '../../bridge/water-depth.mjs';

const root = fileURLToPath(new URL('../../',import.meta.url));
enableIrrigation(true);
  enableEstatePilot(!process.argv.includes("--baseline"));
const {wheelbase,track}=snapshot(createSession()).geometry;
const points=[];
function probe(group,x,z){points.push({group,x,z,bridge:heightAt(x,z)});}
for(const [name,x,z,heading] of [
  ['substation',13,206.8,0.6], ['grade',-10,225,Math.PI/2],
  ['hill',65,191,1.2], ['crest',94,267,0.7], ['rough',85,31,0.3],
  ['bund-edge',-70.7,12,.2], ['north-seam',17,325.5,1.5],
]){
  probe(name,x,z);
  for(const axle of [-1,1]) for(const side of [-1,1]){
    const along=axle*wheelbase/2, across=side*track/2;
    probe(name,x+along*Math.cos(heading)+across*Math.sin(heading),
      z-along*Math.sin(heading)+across*Math.cos(heading));
  }
}
for(const z of [220.999,221.001,232.999,233.001])probe('grade-seam',-10.24,z);
const baseline=process.argv.includes('--baseline');
if (!baseline) for(const [x,z] of [[17.3,325.99],[17.3,326.01],[48.25,326.01],[23.7,355.2],[80.6,383.8]])probe('extension',x,z);
const tmp=mkdtempSync(join(tmpdir(),'terrain-parity-'));
try {
  const input=join(tmp,'points.json'), output=join(tmp,'hits.json');
  writeFileSync(input,JSON.stringify(points));
  execFileSync(process.env.GODOT_BIN || 'godot',['--headless','--path',root,'--log-file',join(tmp,'godot.log'),'--script','res://adventure/tests/terrain_parity.gd','--',input,output,...(baseline?['--baseline']:[])],{stdio:'inherit',timeout:120000});
  const rows=JSON.parse(readFileSync(output,'utf8'));
  const checked=baseline?rows.filter(r=>r.z<326):rows;
  const worst={};
  for(const field of ['physics','earth','road']){
    const values=checked.filter(r=>r[field]!==null);
    assert(values.length);
    const r=values.reduce((a,b)=>Math.abs(b[field]-b.bridge)>Math.abs(a[field]-a.bridge)?b:a);
    worst[field]={metres:Math.abs(r[field]-r.bridge),group:r.group,x:r.x,z:r.z,samples:values.length};
  }
  const report={mode:baseline?'baseline':'current',worst,rows};
  const dest=process.argv.indexOf('--report');
  if(dest>=0)writeFileSync(process.argv[dest+1],JSON.stringify(report,null,2)+'\n');
  console.log(JSON.stringify(worst,null,2));
  assert(checked.every(r=>r.physics!==null && r.earth!==null),'Missing terrain collision or visible ground');
  assert(worst.physics.metres<=.025 && worst.earth.metres<=.035 && worst.road.metres<=.045,'Terrain disagreement exceeds contact or visual budget');
} finally { rmSync(tmp,{recursive:true,force:true}); }
