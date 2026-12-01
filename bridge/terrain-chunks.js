import {bankHeight} from './voxel-bank.js';
import {readFileSync} from './assets.js';

const data=JSON.parse(readFileSync(new URL('../assets/terrain/chunks.json',import.meta.url),'utf8'));
if(data.schemaVersion!==1)throw Error('Unsupported terrain chunk schema');
export const chunks=data.chunks;
export let estatePilot=false;
export function enableEstatePilot(value){estatePilot=value===true;}
for(const c of chunks){
  if(c.spacing<=0 || c.heights.length!==(1+c.cells[0])*(1+c.cells[1]))throw Error('Invalid terrain chunk '+c.id);
}
export function northernLimit(villageMax){
  return Math.max(villageMax,...chunks.map(c=>c.origin[1]+c.spacing*c.cells[1]));
}
export function chunkHeight(x,z){
  const bank=bankHeight(x,z);if(bank!==null)return bank;
  for(const c of chunks){
    const u=(x-c.origin[0])/c.spacing, v=(z-c.origin[1])/c.spacing;
    const [nx,nz]=c.cells;
    if(u<0 || v<0 || u>nx || v>nz)continue;
    const i=Math.min(Math.floor(u),nx-1), j=Math.min(Math.floor(v),nz-1);
    const dx=u-i,dz=v-j,stride=nx+1,k=j*stride+i,h=c.heights;
    if(dx+dz<=1)return h[k]*(1-dx-dz)+h[k+1]*dx+h[k+stride]*dz;
    return h[k+stride+1]*(dx+dz-1)+h[k+1]*(1-dz)+h[k+stride]*(1-dx);
  }
  return null;
}

export function chunkMaterial(x,z){
  for(const c of chunks){
    const u=(x-c.origin[0])/c.spacing,v=(z-c.origin[1])/c.spacing,[nx,nz]=c.cells;
    if(u<0||u>nx||v<0||v>nz)continue;
    return c.surfaceNames[c.surfaceIds[Math.round(v)*(nx+1)+Math.round(u)]];
  }
  return null;
}
