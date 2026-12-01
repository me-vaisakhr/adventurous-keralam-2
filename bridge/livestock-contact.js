// Distances are metres in the simulation's forward (+X at heading zero) frame.
function gap(x,z,heading,animal) {
 const c=Math.cos(heading), s=Math.sin(heading);
 const dx=animal.x-x, dz=animal.z-z;
 const along=dx*c-dz*s, across=dx*s+dz*c;
 const front=Math.abs(along)-1.89, side=Math.abs(across)-.83;
 return Math.hypot(Math.max(0,front),Math.max(0,side))+Math.min(0,Math.max(front,side))-animal.r;
}

export function stopAtLivestock(before,car,animals,heightAt) {
 const dx=car.x-before.x, dz=car.z-before.z;
 const turn=Math.atan2(Math.sin(car.heading-before.heading),Math.cos(car.heading-before.heading));
 const travel=Math.hypot(dx,dz)+Math.abs(turn)*2.1;
 if(travel<.000001 || travel>10) return;
 const steps=Math.ceil(travel/.08);
 let limit=1;
 for(const animal of animals){
  if(Math.hypot(animal.x-before.x,animal.z-before.z)>3+travel) continue;
  let previous=gap(before.x,before.z,before.heading,animal);
  for(let i=1;i<=steps;i++){
   const t=i/steps;
   if((i-1)/steps>=limit) break;
   const x=before.x+dx*t,z=before.z+dz*t;
   const current=gap(x,z,before.heading+turn*t,animal);
   if(current<0 && current<previous-.000001){
    const y=heightAt(x,z);
    if(animal.y<y+2 && animal.y+animal.h>y+.01){
     limit=(i-1)/steps;
     break;
    }
   }
   previous=current;
  }
 }
 if(limit<1){
  car.x=before.x+dx*limit;car.z=before.z+dz*limit;car.heading=before.heading+turn*limit;
  car.speed=0;car.sideSpeed=0;car.accel=0;
 }
}
