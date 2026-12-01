"""Garment-specific anatomical collision selection and hand articulation."""
import bpy,math
from mathutils import Vector,Quaternion

def lower_garment_collider(collider,height):
 # Lower cloth collides with the actual pelvis and legs. Walking fingers must not hook its free edge.
 upper={'clavicle_l','clavicle_r','upperarm_l','upperarm_r','lowerarm_l','lowerarm_r','hand_l','hand_r'}
 prefixes=('index_','middle_','ring_','pinky_','thumb_')
 remove=[]
 for v in collider.data.vertices:
  arm_weight=sum(g.weight for g in v.groups if collider.vertex_groups[g.group].name in upper or collider.vertex_groups[g.group].name.startswith(prefixes))
  if arm_weight>.25 or v.co.z>height*.65:remove.append(v.index)
 bpy.ops.object.select_all(action='DESELECT');collider.select_set(True);bpy.context.view_layer.objects.active=collider
 bpy.context.scene.tool_settings.mesh_select_mode=(True,False,False)
 for p in collider.data.polygons:p.select=False
 for e in collider.data.edges:e.select=False
 doomed=set(remove)
 for v in collider.data.vertices:v.select=v.index in doomed
 bpy.ops.object.mode_set(mode='EDIT');bpy.ops.mesh.delete(type='VERT');bpy.ops.object.mode_set(mode='OBJECT')
 print('LOWER_CLOTH_COLLIDER',len(collider.data.vertices),'anatomical vertices; hand collision excluded',flush=True)

def shirt_ease(shirt):
 # The untucked hem follows the pelvis, not either thigh. Preserve its sewn topology and UVs.
 pelvis=shirt.vertex_groups.get('pelvis');moved=0
 for v in shirt.data.vertices:
  if abs(v.co.x)>.235 or v.co.z>1.10:continue
  weight=max(0,min(1,(1.10-v.co.z)/.13));radial=Vector((v.co.x,v.co.y+.012,0))
  if radial.length>1e-5:v.co+=radial.normalized()*.018*weight
  leg_weights=[(shirt.vertex_groups[g.group],float(g.weight))for g in v.groups if shirt.vertex_groups[g.group].name.startswith(('thigh_','calf_'))]
  transfer=sum(weight for group,weight in leg_weights)
  for group,weight in leg_weights:group.remove([v.index])
  if transfer and pelvis:pelvis.add([v.index],transfer,'ADD');moved+=1
 # Regularize the lower sewn edge and make its weighting continuous.
 # The stock shirt has an uneven edge and differing spine blends along it.
 counts={}
 for polygon in shirt.data.polygons:
  for edge in polygon.edge_keys:
   key=tuple(sorted(edge));counts[key]=counts.get(key,0)+1
 boundary={i for edge,count in counts.items()if count==1 for i in edge}
 hem={i for i in boundary if shirt.data.vertices[i].co.z<.91}
 for i in hem:
  v=shirt.data.vertices[i]
  v.co.z=.885+.012*min(1,abs(v.co.x)/.20)**2
 for v in shirt.data.vertices:
  if v.co.z<.96 and abs(v.co.x)<.235:
   for group in list(shirt.vertex_groups):group.remove([v.index])
   pelvis.add([v.index],1,'REPLACE')
 shirt.data.update();print('SHIRT_HEM_BINDING corrected',moved,'vertices',flush=True)

def relaxed_hands(rig,clips):
 # CMU does not record finger articulation. These are explicit authored relaxed poses.
 for side in ['l','r']:
  wrist=rig.data.bones['hand_'+side].head_local
  middle=rig.data.bones['middle_01_'+side].head_local
  width=rig.data.bones['index_01_'+side].head_local-rig.data.bones['pinky_01_'+side].head_local
  normal=(middle-wrist).cross(width).normalized()
  if normal.z>0:normal=-normal
  for clip in clips:
   amount=1 if clip['label']=='Walk' else 1.25
   for finger,factor in [('index',.8),('middle',1),('ring',1.05),('pinky',1.1)]:
    for joint,angle in [('01',.30),('02',.38),('03',.23)]:
     name=finger+'_'+joint+'_'+side;bone=rig.data.bones[name];direction=(bone.tail_local-bone.head_local).normalized();axis=direction.cross(normal).normalized();axis=bone.matrix_local.to_quaternion().inverted()@axis
     q=Quaternion(axis,angle*factor*amount)
     for pose in clip['frames']:pose[name]['q']=list(q)

def opaque_surfaces(objects):
 # Skin, eyes and cotton are opaque. Alpha-card hair and brows remain cutouts.
 for obj in objects:
  for material in obj.data.materials:
   if not material or not material.use_nodes:continue
   material.surface_render_method='DITHERED'
   color=list(material.diffuse_color);color[3]=1;material.diffuse_color=color
   for node in material.node_tree.nodes:
    if node.type=='BSDF_PRINCIPLED':
     alpha=node.inputs['Alpha']
     for link in list(alpha.links):material.node_tree.links.remove(link)
     alpha.default_value=1
