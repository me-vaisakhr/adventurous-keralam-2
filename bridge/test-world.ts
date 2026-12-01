import {estatePilot,chunkMaterial,chunkHeight} from './terrain-chunks.mjs';
import {irrigation,bund,floodAt,depthAt} from './water-depth.mjs';
import data from '../assets/test-world.json';
export const TEST_WORLD=data;
export function roadDistance(x:number,z:number,road:typeof data.roads[number]):number {
 let result=Infinity;
 for(let i=1;i<road.points.length;i++){
  const a=road.points[i-1],b=road.points[i],dx=b[0]-a[0],dz=b[1]-a[1];
  const t=Math.max(0,Math.min(1,((x-a[0])*dx+(z-a[1])*dz)/(dx*dx+dz*dz||1)));
  result=Math.min(result,Math.hypot(x-a[0]-t*dx,z-a[1]-t*dz));
 }
 return result;
}
export function surfaceAt(x:number,z:number):'tar'|'laterite'|'mud'{
 if(estatePilot && z>=data.bounds[3]){const m=chunkMaterial(x,z);if(m!==null)return m;}
 if(depthAt(x,z)>.025 || floodAt(x,z)>.01)return "mud";
 for(const road of data.roads)if(roadDistance(x,z,road)<=road.width/2)return road.surface as 'tar'|'laterite'|'mud';
 return 'laterite';
}
export function terrainHeight(x:number,z:number):number {
 if(estatePilot && z>=data.bounds[3]){const y=chunkHeight(x,z);if(y!==null)return y;}
 let h=0;
 for(const [cx,cz,radius,height] of data.hills){const r=Math.hypot(x-cx,z-cz)/radius;if(r<1)h+=height*(1-r*r)**2;}
 for(const [cx,cz,radius,height] of data.bumps){const r=Math.hypot(x-cx,z-cz)/radius;if(r<1)h+=height*(1-r*r);}
 const [cx,cz,radius,amplitude]=data.rough,r=Math.hypot(x-cx,z-cz)/radius;
 if(r<1)h+=amplitude*(1-r*r)**2*Math.sin(x*1.2)*Math.sin(z*.9);
 return h+Math.max(0,Math.min(6,(z-118)*.055))+Math.max(0,Math.min(3,(z-221)*.25))-depthAt(x,z)+bund(x,z);
}
