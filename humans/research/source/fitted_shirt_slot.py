"""Keep the dressing shirt between the original fastening and raised leaves.

Fit only the lower front of the Tuck morph. The periodic body fitting surface
comes from the standing guide before any hem is raised. No body or cloth mesh
is hidden, deleted, or inflated to mask intersections.
"""
import array,json,math
from functools import lru_cache
from pathlib import Path
import bpy
from mathutils import Vector,Matrix
R=Path(__file__).resolve().parents[1]
BASIS_SEAM_CLEARANCE_M=.009

def smooth(x):
 x=max(0,min(1,x));return x*x*(3-2*x)

@lru_cache(maxsize=1)
def load_field():
 profile=json.loads((R/'assets/dressing-guides/Fold.json').read_text());cols=profile['cols'];rows=profile['rows'];raw=array.array('f')
 with (R/'assets'/profile['file']).open('rb')as file:raw.frombytes(file.read(cols*rows*12))
 waist=sum(raw[c*3+1]for c in range(cols))/cols;hem=sum(raw[((rows-1)*cols+c)*3+1]for c in range(cols))/cols;radii=[math.hypot(raw[i*3]-.012,raw[i*3+2]-.012)for i in range(cols*rows)]
 return cols,rows,waist,hem,radii

def radius_at(angle,height):
 cols,rows,waist,hem,radii=load_field();u=((angle+1.5)%math.tau)/(math.tau+1.5);x=u*(cols-1);y=max(0,min(rows-1,(waist-height)/(waist-hem)*(rows-1)));c=int(x);r=int(y);fx=x-c;fy=y-r;k=min(r+1,rows-1);b=min(c+1,cols-1);lo=radii[r*cols+c]*(1-fx)+radii[r*cols+b]*fx;hi=radii[k*cols+c]*(1-fx)+radii[k*cols+b]*fx
 return lo*(1-fy)+hi*fy-.012*u,u

def fit_tuck_shape(obj,key):
 rig=next(mod.object for mod in obj.modifiers if mod.type=='ARMATURE');saved={bone.name:bone.matrix_basis.copy()for bone in rig.pose.bones}
 from recorded_motion import apply_pose
 apply_pose(rig,json.loads((R/'assets/standing-gestures.json').read_text())['Relaxed']['pose']);bpy.context.view_layer.update()
 matrices={bone.name:rig.pose.bones[bone.name].matrix@bone.matrix_local.inverted()for bone in rig.data.bones};relative=rig.matrix_world.inverted()@obj.matrix_world;relative_inverse=relative.inverted();changed=0;maximum=0
 for i,vertex in enumerate(obj.data.vertices):
  groups=[(obj.vertex_groups[g.group].name,g.weight)for g in vertex.groups if obj.vertex_groups[g.group].name in matrices];total=sum(weight for name,weight in groups)
  if total<.001 or sum(weight for name,weight in groups if name.startswith(('upperarm_','lowerarm_','hand_')))>.15:continue
  skin=Matrix(((0.,0.,0.,0.),)*4)
  for name,weight in groups:skin+=matrices[name]*(weight/total)
  basis=obj.data.shape_keys.key_blocks['Basis'];original=skin@(relative@basis.data[i].co);angle0=math.atan2(original.x-.012,-(original.y+.012));basis_weight=smooth((original.z-.78)/.07)*(1-smooth((original.z-.98)/.05))*(1-smooth((abs(angle0)-1.45)/.20))
  if basis_weight>0:
   # The resting hem needs room for its interpolated/subdivided faces as well
   # as the control vertices. Nine millimetres clears the original two leaves;
   # the raised Tuck shape below is still fitted into its narrower layer gap.
   b0,u0=radius_at(angle0,original.z);outer0=u0+math.tau/(math.tau+1.5);original_u0=outer0 if outer0<=1 else u0;r0=Vector((original.x-.012,original.y+.012,0));lift=max(0,b0+.012*original_u0+BASIS_SEAM_CLEARANCE_M-r0.length)*basis_weight
   if lift>.00001:
    adjusted0=original+r0.normalized()*lift;rest_delta=relative_inverse@(skin.inverted()@adjusted0)-basis.data[i].co
    for shape in obj.data.shape_keys.key_blocks:shape.data[i].co+=rest_delta
    maximum=max(maximum,lift)
  point=skin@(relative@key.data[i].co);angle=math.atan2(point.x-.012,-(point.y+.012));weight=smooth((point.z-.78)/.07)*(1-smooth((point.z-.98)/.05))*(1-smooth((abs(angle)-1.45)/.20))
  if weight<=0:continue
  base,u=radius_at(angle,point.z);outer_u=u+math.tau/(math.tau+1.5);original_u=outer_u if outer_u<=1 else u;lower=base+.012*original_u+.003;upper=base+.019;radial=Vector((point.x-.012,point.y+.012,0));radius=radial.length;target=max(lower,min(upper,radius));delta=(target-radius)*weight
  if abs(delta)<.00001:continue
  adjusted=point+radial.normalized()*delta;key.data[i].co=relative_inverse@(skin.inverted()@adjusted);maximum=max(maximum,abs(delta));changed+=1
 for name,matrix in saved.items():rig.pose.bones[name].matrix_basis=matrix
 bpy.context.view_layer.update();assert maximum<.025,('Shirt fit would alter its silhouette too far',obj.name,maximum);print('DRESSING_SHIRT_SLOT',obj.name,changed,maximum,flush=True)
 return key
