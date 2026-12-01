import {readFileSync} from './assets.js';
let bins=null,revision=-1;
export function loadVoxelBank(file){
 const p=JSON.parse(readFileSync(file,'utf8'));
 if(p.schema!==1||p.generator!==1||p.region!=='north-valley/drain-east'||!Number.isInteger(p.cuts)||p.cuts<0||p.cuts>3||!Array.isArray(p.triangles)||!p.triangles.length||p.triangles.length>100000||p.triangles.length%9)throw Error('Invalid voxel bank');
 const next=new Map(), values=p.triangles;
 for(let i=0;i<values.length;i+=9){
  const t=[];
  for(let j=0;j<9;j+=3){
   const [x,y,z]=values.slice(i+j,i+j+3);
   if(![x,y,z].every(Number.isInteger)||x<0||x>40000||z<0||z>40000||y<0||y>70000)throw Error('Bad bank vertex');
   t.push([34+x/10000,10+y/10000,362+z/10000]);
  }
  const xs=t.map(v=>v[0]),zs=t.map(v=>v[2]);
  for(let x=Math.floor((Math.min(...xs)-34)*4);x<=Math.floor((Math.max(...xs)-34)*4);x++)
   for(let z=Math.floor((Math.min(...zs)-362)*4);z<=Math.floor((Math.max(...zs)-362)*4);z++){
    const key=x+17*z;if(!next.has(key))next.set(key,[]);next.get(key).push(t);
   }
 }
 bins=next;revision=p.cuts;return revision;
}
export function voxelRevision(){return revision;}
export function bankHeight(x,z){
 if(!bins||x<34||x>38||z<362||z>366)return null;
 let highest=-Infinity;
 for(const [a,b,c] of bins.get(Math.floor((x-34)*4)+17*Math.floor((z-362)*4))??[]){
  const ux=b[0]-a[0],uz=b[2]-a[2],vx=c[0]-a[0],vz=c[2]-a[2],area=ux*vz-uz*vx;
  if(Math.abs(area)<1e-8)continue;
  const dx=x-a[0],dz=z-a[2],j=(dx*vz-dz*vx)/area,k=(ux*dz-uz*dx)/area;
  if(j>=-.00002&&k>=-.00002&&j+k<=1.00002)highest=Math.max(highest,a[1]+j*(b[1]-a[1])+k*(c[1]-a[1]));
 }
 return Number.isFinite(highest)?highest:null;
}
