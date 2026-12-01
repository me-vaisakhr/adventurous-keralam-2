import {readFileSync} from './assets.js';
const profiles=JSON.parse(readFileSync(new URL('../assets/water-sections.json',import.meta.url),'utf8'));
export let irrigation=false;
export function enableIrrigation(value){ irrigation=value; }
export function depthAt(x,z){
 if(!irrigation || z<3 || z>321 || x< -65 || x>20 || (z<=118 && x> -24 && x<15))return 0;
 const {start,step,sections}=profiles[x<0?0:1], row=(z-start)/step,i=Math.floor(row);
 if(i<0||i+1>=sections.length)return 0;
 const a=sections[i],b=sections[i+1],f=row-i;
 const left=a[0]+f*(b[0]-a[0]),right=a[1]+f*(b[1]-a[1]);
 const t=Math.max(0,Math.min(1,(x-left)/Math.max(.001,right-left)));
 return Math.min((a[2]+f*(b[2]-a[2]))*4*t*(1-t),.82*Math.max(0,Math.min(x-left,right-x)));
}
const relief=readFileSync(new URL('../assets/bund-rise.bin',import.meta.url));
export function bund(x,z){
 if(!irrigation||x< -71||x>=21||z<2||z>=120)return 0;
 const gx=(x+71)*8,gz=(z-2)*8,ix=Math.floor(gx),iz=Math.floor(gz),i=iz*737+ix;
 const fx=gx-ix,fz=gz-iz;
 return .01*((1-fz)*((1-fx)*relief[i]+fx*relief[i+1])+fz*((1-fx)*relief[i+737]+fx*relief[i+738]));
}
let fields=[];
let channelRise=0;
let drawdown=0;
function channelDepth(x,z){const d=depthAt(x,z);const t=Math.max(0,Math.min(1,(z-229)/6));return d>0.004?Math.max(0,d+channelRise-drawdown*t*t*(3-2*t)):d;}
export function setFloodedFields(rows,rise=0,levelDrop=0){
 if(Number.isFinite(levelDrop))drawdown=Math.max(0,Math.min(1.2,levelDrop));
 if(Number.isFinite(rise))channelRise=Math.max(0,Math.min(.12,rise));
 if(Array.isArray(rows)&&rows.length===8&&rows.every(d=>Number.isFinite(d)&&d>=0&&d<=.30))fields=rows;
}
export function floodAt(x,z){
 if(!irrigation || !fields.length || z<11 || z>119 || x< -70 || x>19)return 0;
 let u=x,v=z;
 for(let i=0;i<4;i++){
  const west=u< -24;
  const dx=west? .47*Math.sin((v-19)*.061)+.14*Math.sin((v-19)*.153):
   .5*Math.sin(v*.43+u*.12)+.19*Math.sin(v*1.1)+.075*(v-19);
  const dz=west? .25*Math.sin((u+30)*.31):.58*Math.sin(u*.34+v*.13)+.23*Math.cos(u*.82)+.055*(u-6);
  u=x-dx;v=z-dz;
 }
 const west=u < -30;
 const col=Math.floor(west?(-30-u)/9.5:(u+4.75)/10.5);
 const row=west?0:Math.floor((v-12.5)/7);
 if(col<0||col>=(west?4:2)||row<0||row>=2)return 0;
 const cx=west?-30-(col+.5)*9.5:.5+col*10.5,cz=west?66:16+row*7;
 if(Math.abs(u-cx)>(west?4.75:5.25)-.32 || Math.abs(v-cz)>(west?52:3.5)-.32)return 0;
 return fields[west?4+col:row*2+col];
}
export function waterAt(x,z){return Math.max(0,Math.max(channelDepth(x,z),floodAt(x,z))-bund(x,z));}
