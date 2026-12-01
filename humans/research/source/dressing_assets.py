"""Dressing-only shirt access shape and real shorts underlayer."""
import bpy,bmesh,math
from mathutils import Vector
FRONT_TUCK_LIFT_M=.062

def shirt_access(obj):
 # Cotton shirt needs wearing ease over the original waist attachment.
 for vertex in obj.data.vertices:
  if vertex.co.z<1.055:
   radial=Vector((vertex.co.x,vertex.co.y+.012,0));w=max(0,min(1,(1.055-vertex.co.z)/.14))
   if radial.length>1e-6:vertex.co+=radial.normalized()*.012*w
 if not obj.data.shape_keys:obj.shape_key_add(name='Basis')
 key=obj.shape_key_add(name='DressingLift')
 def smooth(t):t=max(0,min(1,t));return t*t*(3-2*t)
 arms={g.index for g in obj.vertex_groups if g.name.startswith(('upperarm_','lowerarm_','hand_','index_','middle_','ring_','pinky_','thumb_'))}
 for i,v in enumerate(obj.data.vertices):
  arm_weight=sum(g.weight for g in v.groups if g.group in arms);torso=1-smooth((arm_weight-.05)/.20);w=smooth((1.07-v.co.z)/.185)*torso
  key.data[i].co=v.co+Vector((0,-.004*w,.115*w))
 front=obj.shape_key_add(name='DressingTuck')
 for i,v in enumerate(obj.data.vertices):
  side=smooth((.195-abs(v.co.x))/.09);face=smooth((-v.co.y-.015)/.09);lower=smooth((1.09-v.co.z)/.16);w=side*face*lower
  # Keep the original fastening covered while making room for the raised
  # fold. The former 80 mm lift left an exposed 10 mm waist seam.
  front.data[i].co=v.co+Vector((0,.004*w,FRONT_TUCK_LIFT_M*w))
 from fitted_shirt_slot import fit_tuck_shape
 fit_tuck_shape(obj,front)
 return key

def tuck_amount(label,t):
 def smooth(x):x=max(0,min(1,x));return x*x*(3-2*x)
 return smooth((t-2.2)/1.5)if label=='Fold'else 1-smooth((t-1.70)/1.30)if label=='Unfold'else 0.0

def shorts_underlayer(body,rig):
 obj=body.copy();obj.data=body.data.copy();obj.name='StudyShorts';bpy.context.collection.objects.link(obj)
 if obj.data.shape_keys:obj.shape_key_clear()
 bm=bmesh.new();bm.from_mesh(obj.data);weights=bm.verts.layers.deform.verify();arm={g.index for g in obj.vertex_groups if g.name.startswith(('upperarm_','lowerarm_','hand_','index_','middle_','ring_','pinky_','thumb_'))}
 bmesh.ops.delete(bm,geom=[v for v in bm.verts if sum(w for g,w in v[weights].items()if g in arm)>.15],context='VERTS')
 for z,normal in [(.59,(0,0,-1)),(.96,(0,0,1))]:
  bmesh.ops.bisect_plane(bm,geom=list(bm.verts)+list(bm.edges)+list(bm.faces),dist=.000001,plane_co=(0,0,z),plane_no=normal,clear_outer=True,clear_inner=False)
 bmesh.ops.delete(bm,geom=[v for v in bm.verts if not(.5899<=v.co.z<=.9601)],context='VERTS')
 for v in bm.verts:
  t=max(0,min(1,(.86-v.co.z)/.18));center=Vector((.095 if v.co.x>0 else -.095,-.008,v.co.z));origin=Vector((0,-.008,v.co.z)).lerp(center,t);d=v.co-origin;d.z=0
  if d.length>1e-6:v.co+=d.normalized()*.008
  if abs(v.co.x)<.125 and .70<v.co.z<.87:
   if v.co.y<-.05:v.co.y=min(v.co.y,-.145)
 bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces));bm.to_mesh(obj.data);bm.free();obj.data.update()
 for p in obj.data.polygons:p.use_smooth=True
 obj.data.materials.clear();mat=bpy.data.materials.new('Navy cotton shorts');mat.diffuse_color=(.035,.055,.085,1);mat.use_nodes=True;bs=mat.node_tree.nodes.get('Principled BSDF');bs.inputs['Base Color'].default_value=(.035,.055,.085,1);bs.inputs['Roughness'].default_value=.92;obj.data.materials.append(mat)
 solid=obj.modifiers.new('Sewn cloth thickness','SOLIDIFY');solid.thickness=.0015
 return obj

def bake_shirt_shapes(obj):
 """Apply tailoring subdivision for every shape, retaining skin weights and UVs.

The glTF exporter otherwise drops morphs on topology-changing modifiers.
 """
 keys=obj.data.shape_keys.key_blocks;names=[k.name for k in keys][1:];armatures=[m for m in obj.modifiers if m.type=='ARMATURE'];states=[m.show_viewport for m in armatures]
 for m in armatures:m.show_viewport=False
 snapshots={};basis=None
 for name in ['Basis',*names]:
  for key in keys:key.value=1.0 if key.name==name and name!='Basis'else 0.0
  bpy.context.view_layer.update();deps=bpy.context.evaluated_depsgraph_get();evaluated=obj.evaluated_get(deps);mesh=bpy.data.meshes.new_from_object(evaluated,preserve_all_data_layers=True,depsgraph=deps)
  if name=='Basis':basis=mesh
  else:snapshots[name]=[v.co.copy()for v in mesh.vertices];bpy.data.meshes.remove(mesh)
 obj.data=basis
 for modifier in list(obj.modifiers):
  if modifier.type!='ARMATURE':obj.modifiers.remove(modifier)
 for m,show in zip(armatures,states):m.show_viewport=show
 assert sum(bool(v.groups)for v in obj.data.vertices)==len(obj.data.vertices),'Subdivision lost shirt skin weights'
 obj.shape_key_add(name='Basis')
 for name,points in snapshots.items():
  assert len(points)==len(obj.data.vertices);key=obj.shape_key_add(name=name)
  for i,p in enumerate(points):key.data[i].co=p
 print('DRESSING_SHIRT_SHAPES_BAKED',obj.name,len(obj.data.vertices),names,flush=True)
