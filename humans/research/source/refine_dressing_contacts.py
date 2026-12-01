"""Actual skin/underlayer surface clearance; preserve air gaps and explicit anchors."""
import bpy,bmesh,sys,json,array,math,shutil
from pathlib import Path
from mathutils import Vector
from mathutils.bvhtree import BVHTree
R=Path(__file__).resolve().parents[1];sys.path.insert(0,str(R/'source'))
from prepare_actor import prepare_actor
from recorded_motion import apply_pose
from dressing_assets import shorts_underlayer
from dressing_geometry import state,smooth
from surface_clearance import clear_surfaces
rig,body,shirt,_,_,_,_=prepare_actor();shorts=shorts_underlayer(body,rig)
for mod in shorts.modifiers:
 if mod.type=='SOLIDIFY':mod.show_viewport=False
arms={g.index for g in body.vertex_groups if g.name.startswith(('upperarm_','lowerarm_','hand_','index_','middle_','ring_','pinky_','thumb_'))};allowed={v.index for v in body.data.vertices if sum(g.weight for g in v.groups if g.group in arms)<.25 and v.co.z<1.15};faces=[list(p.vertices)for p in body.data.polygons if all(i in allowed for i in p.vertices)]
guide=json.loads((R/'assets/dressing-guides/Fold.json').read_text());graw=array.array('f');graw.frombytes((R/'assets'/guide['file']).read_bytes());gc=guide['cols'];gr=guide['rows'];waist=sum(graw[c*3+1]for c in range(gc))/gc;hem=sum(graw[((gr-1)*gc+c)*3+1]for c in range(gc))/gc;depth=waist-hem
summary={}
for label in ['Wear','Fold','Unfold']:
 d=json.loads((R/'assets/dressing'/f'{label}.json').read_text());clip=json.loads((R/'assets/dressing'/f'{label}-motion.json').read_text());path=R/'assets'/d['file'];raw=array.array('f');raw.frombytes(path.read_bytes());n=d['cols']*d['rows'];frames=[];held=[]
 for f in range(d['frames']):
  frames.append([Vector((raw[f*n*3+i],-raw[f*n*3+i+2],raw[f*n*3+i+1]))for i in range(0,n*3,3)]);held.append({g['row']*d['cols']+g['col']for g in d['grips'][f]+d.get('foot_pins',[[]for _ in range(d['frames'])])[f]})
 for repeat in range(2):
  old=frames;frames=[[p.copy()for p in frame]for frame in old]
  for f in range(1,len(frames)-1):
   for i in range(n):
    if i not in held[f]:frames[f][i]=old[f-1][i]*.2+old[f][i]*.6+old[f+1][i]*.2
 maximum=0;changed=0
 for f,points in enumerate(frames):
  apply_pose(rig,clip['frames'][f]);bpy.context.view_layer.update();deps=bpy.context.evaluated_depsgraph_get();ev=body.evaluated_get(deps);skin=BVHTree.FromPolygons([v.co.copy()for v in ev.data.vertices],faces);ev=shorts.evaluated_get(deps);shell=bmesh.new();shell.from_mesh(ev.data);bmesh.ops.holes_fill(shell,edges=[edge for edge in shell.edges if edge.is_boundary],sides=0);bmesh.ops.recalc_face_normals(shell,faces=list(shell.faces));underlayer=BVHTree.FromBMesh(shell);shell.free();s=state(label,f/30,waist,depth)
  for i,p in enumerate(points):
   row=i//d['cols'];u=(i%d['cols'])/(d['cols']-1);v=row/(d['rows']-1)
   if i in held[f]or row<=1:continue
   angle=-1.5+(math.tau+1.5)*u;front=max(0,math.cos(angle))**2;outer=smooth((u-.77)/.10);end_hem=waist-.12+.09*front+.03*smooth((u-.96)/.04)-.085*outer*math.sin(math.pi*max(0,min(1,(u-.80)/.20)));end_f=max(0,min(1,(end_hem-hem)/depth))
   factor=0
   if label=='Fold':
    factor=s['lift']*end_f;rear=max(factor,max(0,min(1,(s['rear_height']-hem)/depth)));factor=factor*(1-math.exp(-((u-.64)/.12)**2)*(1-s['transfer']))+rear*math.exp(-((u-.64)/.12)**2)*(1-s['transfer'])
   elif label=='Unfold':factor=(1-smooth((f/30-1.25-.18*(1-front)-.08*(1-u))/1.55))*end_f
   layer=smooth((v-(1-factor/2))*d['rows']);corner=smooth((u-.93)/.07)*smooth((v-.88)/.12)*s.get('tuck_strength',0);margin=(.006+.003*u+.004*layer)*(1-corner)+.006*corner;fixed=clear_surfaces(p,[skin,underlayer],margin);delta=(fixed-p).length
   if delta>1e-6:changed+=1;maximum=max(maximum,delta);points[i]=fixed
 summary[label]={'method':'oriented nearest skin and shorts surfaces; no convex/radial body envelope','maximum_surface_projection_m':maximum,'projected_samples':changed,'waist_and_hand_foot_anchors_preserved':True}
 out=array.array('f',(x for frame in frames for p in frame for x in(p.x,p.z,-p.y)));shutil.copy2(path,path.with_suffix('.guided.bin'));path.write_bytes(out.tobytes());d['contact_refinement']=summary[label];d['validated_contacts']=False;(R/'assets/dressing'/f'{label}.json').write_text(json.dumps(d,separators=(',',':')));print('DRESSING_SURFACE_CLEARANCE',label,summary[label],flush=True)
(R/'review/dressing-clearance.json').write_text(json.dumps(summary,indent=2))
