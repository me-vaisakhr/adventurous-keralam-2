"""Focused seated-hem correction: preserve the lap, expand a shrinking hem.
The original lower rows followed the crossed ankles inward, leaving the shins
outside the wrap. Only settled Floor/full-length cloth is changed here.
"""
import bpy,sys,json,array,math,hashlib
from pathlib import Path
from mathutils import Vector
from mathutils.geometry import convex_hull_2d
R=Path(__file__).resolve().parents[1];sys.path.insert(0,str(R/'source'))
from prepare_actor import prepare_actor
from recorded_motion import apply_pose
from actor_finish import lower_garment_collider
rig,body,shirt,clips,h,scene,cam=prepare_actor();clip=next(c for c in clips if c['label']=='Floor');c=json.loads((R/'assets/wardrobe/Floor-long.json').read_text());a=array.array('f');a.frombytes((R/'assets'/c['file']).read_bytes());cols=c['cols'];rows=c['rows'];inner=c['inner_columns'];stride=cols*rows*3;out=array.array('f',a);collider=bpy.data.objects['AnatomicalCollider'];lower_garment_collider(collider,h)
def at(f,r,col):
 i=f*stride+(r*cols+col)*3;return Vector((a[i],-a[i+2],a[i+1]))
def smooth(t):t=max(0,min(1,t));return t*t*(3-2*t)
def cross(a,b):return a.x*b.y-a.y*b.x
neutral=sum((at(0,0,col)for col in range(inner)),Vector())/inner
angles=[math.atan2(at(0,rows-1,col).y-neutral.y,at(0,rows-1,col).x-neutral.x)for col in range(cols)]
ids=[v.index for v in collider.data.vertices if v.co.z<neutral.z+.025]
for f,pose in enumerate(clip['frames']):
 blend=smooth((f/(c['frames']-1)-.48)/.20)
 if not blend:continue
 apply_pose(rig,pose);bpy.context.view_layer.update();verts=collider.evaluated_get(bpy.context.evaluated_depsgraph_get()).data.vertices;xy=[Vector((verts[i].co.x,verts[i].co.y))for i in ids];hull=[xy[i]for i in convex_hull_2d(xy)];waist=sum((at(f,0,col)for col in range(inner)),Vector())/inner;center=Vector((waist.x,waist.y))
 for col,angle in enumerate(angles):
  direction=Vector((math.cos(angle),math.sin(angle)));radius=.15
  for j,p in enumerate(hull):
   edge=hull[(j+1)%len(hull)]-p;den=cross(direction,edge)
   if abs(den)<1e-8:continue
   t=cross(p-center,edge)/den;u=cross(p-center,direction)/den
   if t>0 and 0<=u<=1:radius=max(radius,t)
  target=center+direction*(radius+.030+( .003 if col>=inner else 0))
  for row in range(rows):
   weight=blend*smooth((row/(rows-1)-.53)/.33)
   if not weight:continue
   p=at(f,row,col);p.x=p.x*(1-weight)+target.x*weight;p.y=p.y*(1-weight)+target.y*weight;i=f*stride+(row*cols+col)*3;out[i:i+3]=array.array('f',(p.x,p.z,-p.y))
folder=R/'assets/hem-pilots';folder.mkdir(exist_ok=True);(folder/'floor-long.bin').write_bytes(out.tobytes());c.update(file='hem-pilots/floor-long.bin',solver='Existing anatomical lap; corrected settled hem perimeter',experimental=True,seated_hem_correction=True,drape_source_sha256=hashlib.sha256(Path(__file__).read_bytes()).hexdigest());(folder/'Floor-long.json').write_text(json.dumps(c,indent=2));print('SEATED_HEM_PILOT_READY',flush=True)
