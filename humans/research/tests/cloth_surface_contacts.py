"""Audit rendered cloth edges against the actual leg mesh, not just vertices."""
import bpy,sys,json,array,math
from pathlib import Path
from mathutils import Vector
from mathutils.bvhtree import BVHTree
ROOT=Path(__file__).resolve().parents[1];sys.path.insert(0,str(ROOT/'source'))
from prepare_actor import prepare_actor
from recorded_motion import apply_pose
from actor_finish import lower_garment_collider
rig,body,shirt,clips,height,scene,cam=prepare_actor();collider=bpy.data.objects['AnatomicalCollider'];lower_garment_collider(collider,height)
reports=[]
for info in json.loads((ROOT/'assets/cloth-clips.json').read_text()):
 clip=next(c for c in clips if c['label']==info['label']);cols=info['cols'];rows=info['rows'];stride=cols*rows*3
 files=info.get('fold_variants',{'default':info['file']})
 for style,file in files.items():
  data=array.array('f');data.frombytes((ROOT/'assets'/file).read_bytes());hits=[];angles=[];buried=[]
  for frame in range(0,len(clip['frames'])-1):
   apply_pose(rig,clip['frames'][frame]);bpy.context.view_layer.update();ev=collider.evaluated_get(bpy.context.evaluated_depsgraph_get());tree=BVHTree.FromPolygons([v.co.copy()for v in ev.data.vertices],[list(p.vertices)for p in ev.data.polygons])
   def point(row,col):
    i=frame*stride+(row*cols+col)*3;return Vector((data[i],-data[i+2],data[i+1]))
   for row in range(rows):
    for col in range(cols):
     p=point(row,col)
     for rr,cc in [(row+1,col),(row,col+1),(row+1,col+1)]:
      if rr>=rows or cc>=cols or (col==64 and info.get('inner_columns')==65 and cc==65):continue
      q=point(rr,cc);d=q-p
      if d.length<.0001:continue
      hit,_,_,_=tree.ray_cast(p+d.normalized()*.00005,d.normalized(),d.length-.0001)
      if hit is not None:hits.append((frame,row,col,rr,cc))
   if info.get('folded'):
    points=[point(r,c)for r in range(rows)for c in range(cols)];faces=[]
    for r in range(rows-1):
     for c in range(65):
      a=r*cols+c;b=r*cols+(c+1)%65;faces.append((a,b,b+cols,a+cols))
    support=BVHTree.FromPolygons(points,faces)
    center=rig.pose.bones['pelvis'].head;rot=rig.pose.bones['pelvis'].matrix.to_quaternion()@rig.data.bones['pelvis'].matrix_local.to_quaternion().inverted();f=rot@Vector((0,-1,0));yaw=math.atan2(f.x,-f.y)
    for row in range(rows):
     position=point(row,65);d=Vector((position.x-center.x,position.y-center.y,0)).normalized();origin=Vector((center.x,center.y,position.z));hit,_,_,travel=support.ray_cast(origin+d*.7,-d,1.4)
     if hit is not None and .7-travel>(position-origin).length+.0005:buried.append((frame,row))
     p=position-center;angle=math.atan2(p.x,-p.y)-yaw;angles.append(abs(math.atan2(math.sin(angle),math.cos(angle))))
  report={'clip':info['label'],'style':style,'body_edge_hits':len(hits),'examples':hits[:8],'max_front_kara_angle':max(angles,default=0),'buried_front_border_samples':len(buried)};reports.append(report);print(report,flush=True)
(ROOT/'review/surface-contact-audit.json').write_text(json.dumps(reports,indent=2))
assert all(r['body_edge_hits']==0 for r in reports),'Leg crosses rendered cloth edges'
assert all(r['max_front_kara_angle']<.08 for r in reports),'Folded kara leaves front centre'
assert all(r['buried_front_border_samples']==0 for r in reports),'Front kara is buried inside the support wrap'
print('CLOTH_SURFACE_CONTACT_PASS',flush=True)
