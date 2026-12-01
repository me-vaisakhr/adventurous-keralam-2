"""Authored seated lap and falling hem, isolated from the accepted wardrobe.
A bounded-slope support envelope bridges the crossed legs. Fixed material
columns pass from the secured waist across the lap and down a separate hem
region. This is pose-driven game cloth, not a cloth physics simulation.
"""
import bpy,sys,json,array,math,hashlib,numpy as np
from pathlib import Path
from mathutils import Vector
from mathutils.geometry import convex_hull_2d
R=Path(__file__).resolve().parents[1];sys.path.insert(0,str(R/'source'))
from prepare_actor import prepare_actor
from recorded_motion import apply_pose
from actor_finish import lower_garment_collider
rig,body,shirt,clips,height,scene,cam=prepare_actor();clip=next(c for c in clips if c['label']=='Floor');info=json.loads((R/'assets/wardrobe/Floor-long.json').read_text());data=array.array('f');data.frombytes((R/'assets'/info['file']).read_bytes());cols=info['cols'];rows=info['rows'];inner=info['inner_columns'];stride=cols*rows*3
collider=bpy.data.objects['AnatomicalCollider'];lower_garment_collider(collider,height)
def point(f,r,c):
 i=f*stride+(r*cols+c)*3;return Vector((data[i],-data[i+2],data[i+1]))
def smooth(t):t=max(0,min(1,t));return t*t*(3-2*t)
def cross(a,b):return a.x*b.y-a.y*b.x
origin=sum((point(0,0,c)for c in range(inner)),Vector())/inner
waist_ids=[v.index for v in collider.data.vertices if abs(v.co.z-origin.z)<.030]
lower_ids=[v.index for v in collider.data.vertices if v.co.z<origin.z+.025]
angles=[math.atan2(point(0,rows-1,c).y-origin.y,point(0,rows-1,c).x-origin.x)for c in range(cols)]
# A fixed set of supporting planes has no ray-hit/miss discontinuities. Slopes
# are bounded, so cloth bridges cavities instead of tracing between toes.
normals=np.array([(math.cos(a*2*math.pi/32)*s,math.sin(a*2*math.pi/32)*s,1.)for s in [.3,.8,1.8,4.]for a in range(32)]+[(0,0,1.)])
out=array.array('f',data)
for f,pose in enumerate(clip['frames']):
 phase=f/(len(clip['frames'])-1);blend=smooth((phase-.12)/.30)
 if blend==0:continue
 apply_pose(rig,pose);bpy.context.view_layer.update();ev=collider.evaluated_get(bpy.context.evaluated_depsgraph_get());verts=np.array([tuple(v.co)for v in ev.data.vertices]);waist=sum((point(f,0,c)for c in range(inner)),Vector())/inner;lower=verts[lower_ids];xy=[Vector(p[:2])for p in lower];hull=[xy[i]for i in convex_hull_2d(xy)];planes=np.max(lower@normals.T,axis=0)
 for c,angle in enumerate(angles):
  direction=Vector((math.cos(angle),math.sin(angle)));center=Vector((waist.x,waist.y));radius=.15
  for j,a in enumerate(hull):
   edge=hull[(j+1)%len(hull)]-a;den=cross(direction,edge)
   if abs(den)<1e-8:continue
   t=cross(a-center,edge)/den;u=cross(a-center,direction)/den
   if t>0 and 0<=u<=1:radius=max(radius,t)
  radius+=.027
  radial=max((verts[i,0]-waist.x)*direction.x+(verts[i,1]-waist.y)*direction.y for i in waist_ids)+.009
  start=Vector((waist.x+direction.x*radial,waist.y+direction.y*radial,waist.z));start_xy=Vector(start[:2]);outer=center+direction*radius
  for row in range(rows):
   t=row/(rows-1);u=min(1,t/.72);pos=start_xy.lerp(outer,u);roof=float(np.min(planes-normals[:,0]*pos.x-normals[:,1]*pos.y))+.014
   baseline=waist.z*(1-u)**1.7+.014*(1-(1-u)**1.7);z=max(.014,baseline,roof)
   # Reserve material rows for the curtain rather than stretching the last
   # triangle into a tall wall (which also stretched the woven border).
   fall=max(0,(t-.72)/.28);z=z*(1-fall)+.014*fall
   fold=.003*math.sin(angle*14+t*3)*math.sin(math.pi*t)
   z+=fold
   if c>=inner:z+=.002;pos+=direction*.002
   target=Vector((pos.x,pos.y,max(.014,z)))
   if row==0:target=start
   p=point(f,row,c).lerp(target,blend);i=f*stride+(row*cols+c)*3;out[i:i+3]=array.array('f',(p.x,p.z,-p.y))
 if f%45==0:print('AUTHORED_LAP',f,'blend',blend,flush=True)
folder=R/'assets/drape-pilots';folder.mkdir(exist_ok=True);(folder/'floor-long.bin').write_bytes(out.tobytes());info.update(file='drape-pilots/floor-long.bin',solver='Authored lap support envelope and gravity hem; bounded slopes',experimental=True,authored_seated_drape=True,physical_hem_border=True,drape_source_sha256=hashlib.sha256(Path(__file__).read_bytes()).hexdigest());(folder/'Floor-long.json').write_text(json.dumps(info,indent=2));print('AUTHORED_SEATED_DRAPE_READY',flush=True)
