"""Offline cloth authoring. Baked folds are then fitted to the body morphs."""
import bpy,numpy as np,time
from mathutils import Vector

def add_colliders(body,body_coords,body_ids,clothes,clothes_coords):
 helpers=[];allowed=set(body_ids)
 for name,source,coords,faces in [
  ('DrapeBodyCollider',body,body_coords,[tuple(p.vertices)for p in body.data.polygons if all(i in allowed for i in p.vertices)]),
  ('DrapeClothesCollider',clothes,clothes_coords,[tuple(p.vertices)for p in clothes.data.polygons])]:
  faces=[face for face in faces if max(coords.reshape(-1,3)[list(face),2])>.105]
  mesh=bpy.data.meshes.new(name);mesh.from_pydata(coords.reshape(-1,3).tolist(),[],faces);mesh.update()
  obj=bpy.data.objects.new(name,mesh);bpy.context.collection.objects.link(obj);obj.hide_render=True
  obj.modifiers.new('Cloth contact','COLLISION');obj.collision.thickness_outer=.003;obj.collision.cloth_friction=8
  helpers.append(obj)
 return helpers

def bake_drape(obj,rows,cols,kind,frames=42):
 pins=obj.vertex_groups.new(name='DrapePins')
 for v in obj.data.vertices:
  row=v.index//cols
  if kind=='Mundu':weight=1.0 if row>=rows-2 else .30 if row<=1 else 0.0
  else:
   t=row/(rows-1)
   u=v.index%cols/(cols-1)
   weight=1.0 if (.48<=t<=.58 and .30<u<.70) or row==0 else 0.0
  if weight:pins.add([v.index],weight,'REPLACE')
 modifier=obj.modifiers.new('Cotton draping','CLOTH');settings=modifier.settings
 settings.quality=7;settings.mass=.14;settings.air_damping=4
 settings.tension_stiffness=28;settings.compression_stiffness=24;settings.shear_stiffness=12
 settings.bending_stiffness=.65 if kind=='Mundu' else .50
 settings.tension_damping=8;settings.compression_damping=8;settings.shear_damping=7;settings.bending_damping=.8
 settings.vertex_group_mass=pins.name;settings.pin_stiffness=1
 collision=modifier.collision_settings;collision.use_collision=True;collision.collision_quality=4;collision.distance_min=.003
 collision.use_self_collision=True;collision.self_distance_min=.003
 modifier.point_cache.frame_start=1;modifier.point_cache.frame_end=frames
 before=np.array([tuple(v.co)for v in obj.data.vertices],dtype=np.float32)
 began=time.monotonic()
 for frame in range(1,frames+1):
  bpy.context.scene.frame_set(frame);bpy.context.view_layer.update()
  evaluated=obj.evaluated_get(bpy.context.evaluated_depsgraph_get());mesh=evaluated.to_mesh()
  if frame==frames:after=np.array([tuple(v.co)for v in mesh.vertices],dtype=np.float32)
  evaluated.to_mesh_clear()
  if frame%10==0:print('CLOTH_STEP',kind,frame,round(time.monotonic()-began,2),flush=True)
 obj.modifiers.remove(modifier);bpy.context.scene.frame_set(1)
 if kind=='Mundu':after=finish_hem(after,float(before[:,2].max())/.575)
 if not np.isfinite(after).all() or np.linalg.norm(after-before,axis=1).max()>.50:raise RuntimeError('Unstable cloth drape: '+kind)
 print('CLOTH_BAKED',kind,'max_shift',float(np.linalg.norm(after-before,axis=1).max()),flush=True)
 return after-before


def finish_hem(points,height):
 """Artist cleanup: retain a sewn hem while keeping the folds above it."""
 import math
 points=points.copy();cols=97
 for row in range(3):
  ids=slice(row*cols,(row+1)*cols);old=points[ids].copy()
  for col in range(cols):
   theta=-.25+col/96*(2*math.pi+1.20);t=row/48
   target=height*(.046+.529*t)-.006*math.sin(theta*2)*(1-t)
   points[row*cols+col,2]=target*(1-row/3)+old[col,2]*(row/3)
   if 2<=col<cols-2:points[row*cols+col,:2]=(old[col-2,:2]+2*old[col-1,:2]+3*old[col,:2]+2*old[col+1,:2]+old[col+2,:2])/9
 return points
