"""Authored lap placement for sitting in an unsewn wrap.
A deliberate seated drape is required: unconstrained falling cloth ends beneath
crossed legs. Preserve small simulated wrinkles around a supported lap surface.
"""
import bpy,sys,json,array,math,hashlib
from pathlib import Path
from mathutils import Vector
from mathutils.bvhtree import BVHTree
ROOT=Path(__file__).resolve().parents[1];sys.path.insert(0,str(ROOT/'source'))
from prepare_actor import prepare_actor
from recorded_motion import apply_pose
from actor_finish import lower_garment_collider
rig,body,shirt,clips,height,scene,cam=prepare_actor();clip=next(c for c in clips if c['label']=='Floor');collider=bpy.data.objects['AnatomicalCollider'];lower_garment_collider(collider,height)
def smooth(t):t=max(0,min(1,t));return t*t*(3-2*t)
for mode in (['long','folded']if '--both'in sys.argv else ['long']):
 path=ROOT/'assets/wardrobe'/f'Floor-{mode}.json';c=json.loads(path.read_text());cols=c['cols'];rows=c['rows'];inner=c.get('inner_columns',0);assert inner,'Seated drape requires secured wrap topology';raw=ROOT/'source/wardrobe-raw'/Path(c['file']).name;a=array.array('f');a.frombytes(raw.read_bytes());result=array.array('f',a);stride=cols*rows*3
 for f,pose in enumerate(clip['frames']):
  phase=f/(len(clip['frames'])-1);blend=smooth((phase-.12)/.22)
  if not blend:continue
  apply_pose(rig,pose);bpy.context.view_layer.update();root=rig.pose.bones['pelvis'].head.copy();ev=collider.evaluated_get(bpy.context.evaluated_depsgraph_get());tree=BVHTree.FromPolygons([v.co.copy()for v in ev.data.vertices],[list(p.vertices)for p in ev.data.polygons])
  for row in range(rows):
   t=row/(rows-1)
   for col in range(cols):
    outer=col>=inner;u=(col-inner)/(cols-inner-1)if outer else col/inner;depth=(2*t if t<=.5 else 2*(1-t))if mode=='folded'and outer else t;returned=max(0,2*t-1)if mode=='folded'and outer else 0
    angle=(-1.45+1.48*u)if outer else math.tau*u;angle=angle*(1-.86*returned**2)+.03*returned**2
    rx=.205+.195*smooth(depth);ry=.19+.25*smooth(depth);z=(root.z+.095)*(1-depth)+.022*depth+.065*math.sin(math.pi*depth)
    z+=.009*math.cos(angle*10+depth*5)*math.sin(math.pi*depth)
    p=Vector((root.x+rx*math.sin(angle),root.y-.08*depth-ry*math.cos(angle),z))
    if outer:p+=Vector((math.sin(angle),-math.cos(angle),.6))*.007
    if depth<.18:
     direction=Vector((p.x-root.x,p.y-root.y,0)).normalized();origin=Vector((root.x,root.y,p.z))
     for attempt in range(4):
      hit,n,_,_=tree.ray_cast(origin,direction,.6)
      if hit is None:break
      p=hit+direction*.014;origin=hit+direction*.0002
    # Smooth anatomical support avoids discontinuous silhouette-height rays.
    for side in ['l','r']:
     for upper,lower,radius in [('thigh_','calf_',.072),('calf_','foot_',.063),('foot_','ball_',.046)]:
      a0=rig.pose.bones[upper+side].head;b0=rig.pose.bones[lower+side].head;delta=b0-a0;horizontal=Vector((delta.x,delta.y,0))
      if horizontal.length<.12 or horizontal.length/max(.001,delta.length)<.6:continue
      u=max(0,min(1,Vector((p.x-a0.x,p.y-a0.y,0)).dot(horizontal)/horizontal.length_squared));q=a0.lerp(b0,u);distance=Vector((p.x-q.x,p.y-q.y,0)).length
      support=q.z+radius+.014-2*max(0,distance-radius)
      if depth>.08:p.z=max(p.z,support)
    i=f*stride+(row*cols+col)*3;original=Vector((a[i],-a[i+2],a[i+1]));p=original.lerp(p,blend);p.z=max(.014,p.z);result[i:i+3]=array.array('f',(p.x,p.z,-p.y))
 (ROOT/'assets'/c['file']).write_bytes(result.tobytes());c['seated_lap_placement']=True;c['kara_at_start']=False;c['motion_digest']=hashlib.sha256(json.dumps(clip['frames'],separators=(',',':')).encode()).hexdigest();path.write_text(json.dumps(c,indent=2));print('SEATED_LAP_READY',mode,flush=True)
