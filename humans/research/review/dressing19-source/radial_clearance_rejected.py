"""Bounded clearance correction on the actual lower-body surface; never inflate a garment cage."""
import bpy,sys,json,array,math,shutil
from pathlib import Path
from mathutils import Vector
from mathutils.bvhtree import BVHTree
R=Path(__file__).resolve().parents[1];sys.path.insert(0,str(R/'source'))
from prepare_actor import prepare_actor
from recorded_motion import apply_pose
from dressing_assets import shorts_underlayer
from dressing_geometry import state,smooth
rig,body,shirt,_,_,_,_=prepare_actor();shorts=shorts_underlayer(body,rig)
arms={g.index for g in body.vertex_groups if g.name.startswith(('upperarm_','lowerarm_','hand_','index_','middle_','ring_','pinky_','thumb_'))};allowed={v.index for v in body.data.vertices if sum(g.weight for g in v.groups if g.group in arms)<.25 and v.co.z<1.15};faces=[list(p.vertices)for p in body.data.polygons if all(i in allowed for i in p.vertices)]
guide=json.loads((R/'assets/dressing-guides/Fold.json').read_text());graw=array.array('f');graw.frombytes((R/'assets'/guide['file']).read_bytes());gc=guide['cols'];gr=guide['rows'];waist=sum(graw[c*3+1]for c in range(gc))/gc;hem=sum(graw[((gr-1)*gc+c)*3+1]for c in range(gc))/gc;depth=waist-hem
summary={}
for label in (['Fold','Unfold']if '--remaining'in sys.argv else ['Wear','Fold','Unfold']):
 d=json.loads((R/'assets/dressing'/f'{label}.json').read_text());clip=json.loads((R/'assets/dressing'/f'{label}-motion.json').read_text());path=R/'assets'/d['file'];raw=array.array('f');raw.frombytes(path.read_bytes());n=d['cols']*d['rows'];frames=[];held=[]
 for f in range(d['frames']):
  frames.append([Vector((raw[f*n*3+i],-raw[f*n*3+i+2],raw[f*n*3+i+1]))for i in range(0,n*3,3)]);held.append({g['row']*d['cols']+g['col']for g in d['grips'][f]+d.get('foot_pins',[[]for _ in range(d['frames'])])[f]})
 # Two short low-pass passes suppress single-frame numerical collisions, preserving held material exactly.
 for repeat in range(2):
  old=frames;frames=[[p.copy()for p in frame]for frame in old]
  for f in range(1,len(frames)-1):
   for i in range(n):
    if i not in held[f]:frames[f][i]=old[f-1][i]*.2+old[f][i]*.6+old[f+1][i]*.2
 max_delta=0;outside=0
 for f,points in enumerate(frames):
  root=d.get('posture_roots',[0]*d['frames'])[f];phase_state=state(label,f/30,waist,depth)
  apply_pose(rig,clip['frames'][f]);bpy.context.view_layer.update();deps=bpy.context.evaluated_depsgraph_get();ev=body.evaluated_get(deps);verts=[v.co.copy()for v in ev.data.vertices];polys=list(faces);ev=shorts.evaluated_get(deps);offset=len(verts);verts.extend(v.co.copy()for v in ev.data.vertices);polys.extend([i+offset for i in p.vertices]for p in ev.data.polygons);tree=BVHTree.FromPolygons(verts,polys)
  for i,p in enumerate(points):
   if i in held[f] or p.z>.925+root:continue
   origin=Vector((.012,-.012,p.z));direction=p-origin;direction.z=0;radius=direction.length
   if radius<.02:continue
   direction/=radius;hit,normal,_,dist=tree.ray_cast(origin+direction*.55,-direction,1.1)
   if hit is None:continue
   u=(i%d['cols'])/(d['cols']-1);v=(i//d['cols'])/(d['rows']-1);angle=-1.5+(math.tau+1.5)*u;front=max(0,math.cos(angle))**2;outer=smooth((u-.77)/.10);end_hem=waist-.12+.09*front+.03*smooth((u-.96)/.04)-.085*outer*math.sin(math.pi*max(0,min(1,(u-.80)/.20)));end_f=max(0,min(1,(end_hem-hem)/depth));lift=phase_state.get('lift',phase_state.get('fold_amount',0));pivot=1-lift*end_f/2;layer=smooth((v-pivot)*d['rows'])
   delta=max(0,.55-dist+.012+.006*u+.008*layer-radius);max_delta=max(max_delta,delta)
   if delta>.035:outside+=1;delta=.035
   p+=direction*delta
 summary[label]={'maximum_requested_clearance_m':max_delta,'rejected_large_corrections':outside}
 out=array.array('f',(x for frame in frames for p in frame for x in(p.x,p.z,-p.y)));shutil.copy2(path,path.with_suffix('.guided.bin'));path.write_bytes(out.tobytes());d['contact_refinement']=summary[label];d['validated_contacts']=False;(R/'assets/dressing'/f'{label}.json').write_text(json.dumps(d,separators=(',',':')))
 print('DRESSING_CLEARANCE',label,summary[label],flush=True)
(R/'review/dressing-clearance.json').write_text(json.dumps(summary,indent=2))
