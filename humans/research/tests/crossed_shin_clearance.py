"""Crossed calf skin must not intersect; ankle contact uses actual anatomy.
Centerline distance is diagnostic, not a constant-radius calf approximation.
"""
import bpy,sys,json
from pathlib import Path
from mathutils import Vector
from mathutils.bvhtree import BVHTree
R=Path(__file__).resolve().parents[1];sys.path.insert(0,str(R/'source'))
from prepare_actor import prepare_actor
from recorded_motion import apply_pose
rig,body,shirt,clips,h,scene,cam=prepare_actor();apply_pose(rig,next(c for c in clips if c['label']=='Standing')['frames'][0]);bpy.context.view_layer.update();neutral=[v.co.copy()for v in body.evaluated_get(bpy.context.evaluated_depsgraph_get()).data.vertices];low=rig.pose.bones['foot_l'].head.z+.015;high=rig.pose.bones['calf_l'].head.z+.04;low,high=(-10,.87)if '--supported'in sys.argv else(low,high);regions={s:{i for i,p in enumerate(neutral)if low<p.z<high and p.x*sign>(.015 if '--supported'in sys.argv else 0)}for s,sign in [('l',1),('r',-1)]};faces={s:[tuple(p.vertices)for p in body.data.polygons if all(i in regions[s]for i in p.vertices)]for s in ['l','r']}
clip=next(c for c in clips if c['label']=='Floor')
if '--legacy'in sys.argv:clip=next(c for c in json.loads((R.parents[3]/'work/humans/research/revision-10-preserved/activity-clips.json').read_text())if c['label']=='Floor')
pose=json.loads((R/'assets/seated-supported-candidate.json').read_text())['pose']if '--supported'in sys.argv else json.loads((R/'assets/seated-review-base.json').read_text())['pose']if '--capture'in sys.argv else clip['frames'][round(.85*(len(clip['frames'])-1))];apply_pose(rig,pose);bpy.context.view_layer.update();a=rig.pose.bones['calf_l'].head;b=rig.pose.bones['foot_l'].head;c=rig.pose.bones['calf_r'].head;d=rig.pose.bones['foot_r'].head;minimum=min((a.lerp(b,i/160)-c.lerp(d,j/160)).length for i in range(161)for j in range(161));print('CROSSED_SHIN_AXIS_CLEARANCE_M',minimum,flush=True);pts=[v.co.copy()for v in body.evaluated_get(bpy.context.evaluated_depsgraph_get()).data.vertices];trees={s:BVHTree.FromPolygons(pts,faces[s])for s in ['l','r']};hits=[]
for side,other in [('l','r'),('r','l')]:
 edges={tuple(sorted((face[k],face[(k+1)%len(face)])))for face in faces[side]for k in range(len(face))}
 for i,j in edges:
  delta=pts[j]-pts[i];length=delta.length
  if length<.0001:continue
  hit,_,_,_=trees[other].ray_cast(pts[i]+delta.normalized()*.00005,delta.normalized(),length-.0001)
  if hit is not None:hits.append((side,i,j))
print('CROSSED_CALF_SKIN_INTERSECTIONS',len(hits),hits[:8],flush=True);assert not hits,'Crossed calf skin intersects; drape cannot fix intersecting anatomy';print('CROSSED_SHIN_CLEARANCE_PASS',flush=True)
