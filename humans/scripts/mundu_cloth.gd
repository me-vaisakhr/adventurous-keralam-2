extends MeshInstance3D
# Small position-based cloth lattice. The waist is pinned to the pelvis;
# stretch/shear/bending constraints and moving leg capsules act on free points.
var upper:=false
var folded:=false
var torso:int
var torso_rest_inverse:Transform3D
var anchors:=PackedVector3Array()
var row_centers:=PackedVector3Array()
var rows:int
var cols:int
var fitted:=PackedVector3Array()
var points:=PackedVector3Array()
var previous:=PackedVector3Array()
var edge_a:=PackedInt32Array()
var edge_b:=PackedInt32Array()
var lengths:=PackedFloat32Array()
var stiffness:=PackedFloat32Array()
var inverse_mass:=PackedFloat32Array()
var indices:=PackedInt32Array()
var uvs:=PackedVector2Array()
var rig:Skeleton3D
var pelvis:int
var rest_inverse:Transform3D
var material:ShaderMaterial
var source:Dictionary
var capsules:Array[Dictionary]=[]
var accumulated:=0.0
var simulation_steps:=0
var max_penetration:=0.0
var position_texture:ImageTexture
var render_initialized:=false
var render_previous:=PackedVector3Array()
var surface_contacts:Dictionary={}
func setup(data:Dictionary,skeleton:Skeleton3D,config:Dictionary) -> void:
 source=data;rows=int(data.rows);cols=int(data.cols);rig=skeleton;pelvis=rig.find_bone('pelvis');upper=bool(data.get('upper',false))
 torso=rig.find_bone('spine_03');torso_rest_inverse=rig.get_bone_global_rest(torso).affine_inverse()
 rest_inverse=rig.get_bone_global_rest(pelvis).affine_inverse()
 material=ShaderMaterial.new();material.shader=load('res://humans/scripts/mundu_cloth.gdshader');material_override=material
 material.set_shader_parameter('upper',upper)
 mesh=ArrayMesh.new()
 for r in range(rows):
  for c in range(cols):
   uvs.append(Vector2(float(c)/(cols-1),float(r)/(rows-1)))
   var pinned:bool=(r==0 or (float(r)/(rows-1)>=.48 and float(r)/(rows-1)<=.58)) if upper else r==rows-1
   inverse_mass.append(0.0 if pinned else 1.0)
   if r<rows-1 and c<cols-1:
    var a:int=r*cols+c;indices.append_array(PackedInt32Array([a,a+1,a+cols,a+1,a+cols+1,a+cols]))
 for side in ['l','r']:
  for pair in ([['upperarm_','lowerarm_',.061],['lowerarm_','hand_',.047]] if upper else [['thigh_','calf_',.091],['calf_','foot_',.068],['foot_','ball_',.051]]):
   capsules.append({'a':rig.find_bone(pair[0]+side),'b':rig.find_bone(pair[1]+side),'radius':float(pair[2]),'start':Vector3.ZERO,'end':Vector3.ZERO})
 # Torso contact follows the fitted drape anchors; a round chest capsule balloons a sari panel.
 fit(config)
func fit(config:Dictionary) -> void:
 surface_contacts.clear()
 rest_inverse=rig.get_bone_global_rest(pelvis).affine_inverse()
 torso_rest_inverse=rig.get_bone_global_rest(torso).affine_inverse()
 fitted.clear()
 for value in source.points:fitted.append(Vector3(value[0],value[1],value[2]))
 for name in source.morphs:
  var stem:String=String(name).trim_suffix('Minus').trim_suffix('Plus')
  var value:float=float(config.get(stem,0.0))
  var weight:float=maxf(0,-value) if String(name).ends_with('Minus') else maxf(0,value)
  if weight==0:continue
  var values:Array=source.morphs[name]
  for i in range(fitted.size()):
   var base:Array=source.points[i];var target:Array=values[i]
   fitted[i]+=(Vector3(target[0]-base[0],target[1]-base[1],target[2]-base[2]))*weight
 folded=not upper and bool(config.get('folded_mundu',false))
 material.set_shader_parameter('folded',folded)
 if folded:
  var waist:float=fitted[(rows-1)*cols].y
  for i in range(fitted.size()):fitted[i].y=waist-(waist-fitted[i].y)*.50
 row_centers.resize(rows)
 for r in range(rows):
  var low:=Vector3(INF,INF,INF);var high:=-low
  for c in range(cols):low=low.min(fitted[r*cols+c]);high=high.max(fitted[r*cols+c])
  row_centers[r]=(low+high)*.5
 edge_a.clear();edge_b.clear();lengths.clear();stiffness.clear()
 for r in range(rows):
  for c in range(cols):
   var a:int=r*cols+c
   if c+1<cols:add_edge(a,a+1,1.0)
   if r+1<rows:add_edge(a,a+cols,1.0)
   if c+1<cols and r+1<rows:
    add_edge(a,a+cols+1,.55);add_edge(a+1,a+cols,.55)
   if c+2<cols:add_edge(a,a+2,.12)
   if r+2<rows:add_edge(a,a+cols*2,.18)
 # Keep the two overlapping front layers together without welding the free hem.
 if not upper:
  for r in range(rows):
   for c in range(6):add_edge(r*cols+c,r*cols+c+27,.75)
 for capsule in capsules:
  capsule.fitted_radius=float(capsule.radius)*(1.0+maxf(0,float(config.get('Build',0)))*.22+maxf(0,float(config.get('Muscle',0)))*.08+maxf(0,float(config.get('Frame',0)))*.04)
 material.set_shader_parameter('border_tint',Color(config.get('border','#a98c52')))
 reset_pose()
func add_edge(a:int,b:int,strength:float) -> void:
 edge_a.append(a);edge_b.append(b);lengths.append(fitted[a].distance_to(fitted[b]));stiffness.append(strength)
func bone_transform() -> Transform3D:
 return transform.affine_inverse()*rig.transform*rig.get_bone_global_pose(pelvis)*rest_inverse
func update_anchors() -> void:
 anchors.resize(fitted.size())
 var lower_transform:=bone_transform()
 var upper_transform:Transform3D=transform.affine_inverse()*rig.transform*rig.get_bone_global_pose(torso)*torso_rest_inverse
 var height:float=rig.get_bone_global_rest(rig.find_bone('head')).origin.y/.85
 for i in range(fitted.size()):
  var blend:float=smoothstep(.60*height,.78*height,fitted[i].y) if upper else 0.0
  anchors[i]=(lower_transform*fitted[i]).lerp(upper_transform*fitted[i],blend)
 var conversion:Transform3D=transform.affine_inverse()*rig.transform
 for index in surface_contacts:
  var result:=Vector3.ZERO
  for influence in surface_contacts[index]:result+=(rig.get_bone_global_pose(influence.bone)*influence.local)*float(influence.weight)
  anchors[index]=conversion*result
func reset_pose() -> void:
 points=fitted.duplicate();previous=fitted.duplicate()
 update_anchors()
 for i in range(points.size()):points[i]=anchors[i];previous[i]=points[i]
 accumulated=0
 update_capsules();collide();previous=points.duplicate();render_previous=points.duplicate();draw_mesh()
func update_capsules() -> void:
 var conversion:Transform3D=transform.affine_inverse()*rig.transform
 for capsule in capsules:
  capsule.start=conversion*rig.get_bone_global_pose(capsule.a).origin
  capsule.end=conversion*rig.get_bone_global_pose(capsule.b).origin
  capsule.axis=capsule.end-capsule.start
  capsule.length_squared=maxf(capsule.axis.length_squared(),.00001)
  var radius:float=float(capsule.get('maximum_radius',capsule.fitted_radius))+.012
  capsule.low=minf(capsule.start.y,capsule.end.y)-radius
  capsule.high=capsule.start.y if not upper and rig.get_bone_name(capsule.a).begins_with('thigh_') else maxf(capsule.start.y,capsule.end.y)+radius
func step(dt:float) -> void:
 accumulated+=minf(dt,.05)
 if accumulated<1.0/30.0:
  interpolate_render(accumulated*30.0)
  return
 var elapsed:float=minf(accumulated,.05);accumulated=0
 render_previous=points.duplicate()
 update_capsules()
 update_anchors()
 # Two substeps keep the moving knee from tunnelling through the cloth.
 for substep in range(2):
  var h:float=elapsed*.5
  for i in range(points.size()):
   if inverse_mass[i]==0:points[i]=anchors[i];previous[i]=points[i];continue
   var old:Vector3=points[i]
   var velocity:Vector3=(points[i]-previous[i])*.965
   points[i]+=velocity+Vector3(0,-5.0,0)*h*h
   # Weak shape memory preserves a wrapped garment without rigid skinning.
   points[i]=points[i].lerp(anchors[i],.35 if upper and float(i/cols)/(rows-1)<.48 else .045)
   previous[i]=old
  for iteration in range(3):
   for k in range(edge_a.size()):
    var a:int=edge_a[k];var b:int=edge_b[k]
    var delta:Vector3=points[b]-points[a];var length:float=delta.length()
    var mass:float=inverse_mass[a]+inverse_mass[b]
    if length<.00001 or mass==0:continue
    var correction:Vector3=delta*((length-lengths[k])/length*stiffness[k]/mass)
    points[a]+=correction*inverse_mass[a];points[b]-=correction*inverse_mass[b]
   collide()
  simulation_steps+=1
 interpolate_render(0.0)
func collide() -> void:
 max_penetration=0
 for i in range(points.size()):
  if inverse_mass[i]==0:continue
  var point:Vector3=points[i]
  var before:Vector3=point
  for capsule in capsules:
   if point.y<float(capsule.low) or point.y>float(capsule.high):continue
   var start:Vector3=capsule.start;var axis:Vector3=capsule.axis
   var t:float=clampf((point-start).dot(axis)/float(capsule.length_squared),0,1)
   var near:Vector3=start+axis*t;var delta:Vector3=point-near;var distance:float=delta.length()
   var radius:float=profile_radius(capsule,t)+.012
   if distance<radius:
    max_penetration=maxf(max_penetration,radius-distance)
    point=near+(delta/distance if distance>.00001 else Vector3.FORWARD)*radius
  # The studio floor in skeleton coordinates, allowing the hem to settle.
  point.y=maxf(point.y,.018)
  previous[i]+=point-before
  points[i]=point
 if not upper:contain_wrap()
 else:
  for i in range(points.size()):
   var displacement:Vector3=points[i]-anchors[i]
   var limit:float=.006 if float(i/cols)/(rows-1)<.58 else .035
   if displacement.length()>limit:
    var corrected:Vector3=anchors[i]+displacement.normalized()*limit
    previous[i]+=corrected-points[i];points[i]=corrected
func contain_wrap() -> void:
 var anchor:=bone_transform()
 for r in range(rows-1):
  var center:Vector3=anchor*row_centers[r]
  for c in range(cols):
   var i:int=r*cols+c
   var direction:=Vector2(anchors[i].x-center.x,anchors[i].z-center.z).normalized()
   var point:Vector3=points[i]
   point.y=clampf(point.y,anchors[i].y-.018,anchors[i].y+.018)
   var required:float=Vector2(anchors[i].x-center.x,anchors[i].z-center.z).length()*.86
   for capsule in capsules:
    if point.y<float(capsule.low) or point.y>float(capsule.high):continue
    var axis:Vector3=capsule.axis;var start:Vector3=capsule.start
    var t:float=clampf((point.y-start.y)/axis.y,0,1) if absf(axis.y)>.00001 else .5
    var radius:float=profile_radius(capsule,t)+.012
    var near:Vector3=start+axis*t;var dy:float=absf(point.y-near.y)
    if dy>=radius:continue
    var section:float=sqrt(radius*radius-dy*dy)
    required=maxf(required,Vector2(near.x-center.x,near.z-center.z).dot(direction)+section+.010)
   if c>=27:
    var inner:Vector3=points[r*cols+c-27]
    required=maxf(required,Vector2(inner.x-center.x,inner.z-center.z).length()+.006)
   var rest_radius:float=Vector2(anchors[i].x-center.x,anchors[i].z-center.z).length()
   var radial:float=clampf(Vector2(point.x-center.x,point.z-center.z).dot(direction),required,maxf(required,rest_radius)+.008)
   point.x=center.x+direction.x*radial;point.z=center.z+direction.y*radial
   previous[i]+=point-points[i]
   points[i]=point
func interpolate_render(fraction:float) -> void:
 if render_previous.size()!=points.size():return
 var displayed:=PackedVector3Array();displayed.resize(points.size())
 for i in range(points.size()):displayed[i]=render_previous[i].lerp(points[i],fraction)
 draw_mesh(displayed)
func draw_mesh(displayed:PackedVector3Array=PackedVector3Array()) -> void:
 var data:PackedByteArray=displayed.to_byte_array() if not displayed.is_empty() else points.to_byte_array()
 var image:=Image.create_from_data(cols,rows,false,Image.FORMAT_RGBF,data)
 if position_texture==null:
  position_texture=ImageTexture.create_from_image(image)
  material.set_shader_parameter('cloth_positions',position_texture)
  material.set_shader_parameter('lattice_size',Vector2(cols,rows))
 else:position_texture.update(image)
 if render_initialized:return
 # The solver stays compact; a denser render grid interpolates its surface on the GPU.
 var render_rows:int=(rows-1)*3+1;var render_cols:int=(cols-1)*3+1
 var vertices:=PackedVector3Array();var texcoords:=PackedVector2Array();var triangles:=PackedInt32Array();var normals:=PackedVector3Array()
 for r in range(render_rows):
  for c in range(render_cols):
   var uv:=Vector2(float(c)/(render_cols-1),float(r)/(render_rows-1))
   vertices.append(Vector3(uv.x,uv.y,0));texcoords.append(uv);normals.append(Vector3.FORWARD)
   if r<render_rows-1 and c<render_cols-1:
    var i:int=r*render_cols+c;triangles.append_array(PackedInt32Array([i,i+1,i+render_cols,i+1,i+render_cols+1,i+render_cols]))
 var arrays:Array=[];arrays.resize(Mesh.ARRAY_MAX);arrays[Mesh.ARRAY_VERTEX]=vertices;arrays[Mesh.ARRAY_NORMAL]=normals;arrays[Mesh.ARRAY_TEX_UV]=texcoords;arrays[Mesh.ARRAY_INDEX]=triangles
 (mesh as ArrayMesh).clear_surfaces();(mesh as ArrayMesh).add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES,arrays)
 custom_aabb=AABB(Vector3(-1,-.1,-1),Vector3(2,2.3,2))
 render_initialized=true

func bind_surface_contact(body_mesh:MeshInstance3D) -> void:
 if not upper:return
 var vertices:=PackedVector3Array();var surface_normals:=PackedVector3Array();var influences:Array=[]
 for surface in range(body_mesh.mesh.get_surface_count()):
  var arrays:Array=body_mesh.mesh.surface_get_arrays(surface)
  var base:PackedVector3Array=arrays[Mesh.ARRAY_VERTEX]
  var normals:PackedVector3Array=arrays[Mesh.ARRAY_NORMAL]
  var posed:PackedVector3Array=base.duplicate()
  var shapes:Array=body_mesh.mesh.surface_get_blend_shape_arrays(surface)
  for shape in range(shapes.size()):
   var amount:float=body_mesh.get_blend_shape_value(shape)
   if amount==0:continue
   var target:PackedVector3Array=shapes[shape][Mesh.ARRAY_VERTEX]
   for i in range(posed.size()):posed[i]+=(target[i]-base[i] if body_mesh.mesh.blend_shape_mode==Mesh.BLEND_SHAPE_MODE_NORMALIZED else target[i])*amount
  var bones:PackedInt32Array=arrays[Mesh.ARRAY_BONES];var weights:PackedFloat32Array=arrays[Mesh.ARRAY_WEIGHTS]
  var count:int=bones.size()/base.size()
  for i in range(posed.size()):
   vertices.append(posed[i]);surface_normals.append(normals[i]);var skin:Array=[]
   for j in range(count):
    var weight:float=weights[i*count+j]
    if weight<.0001:continue
    var bind:int=bones[i*count+j];var bone:int=body_mesh.skin.get_bind_bone(bind)
    if bone<0:bone=rig.find_bone(body_mesh.skin.get_bind_name(bind))
    skin.append({'bone':bone,'bind':body_mesh.skin.get_bind_pose(bind),'weight':weight})
   influences.append(skin)
 for i in range(fitted.size()):
  var best:PackedInt32Array=PackedInt32Array([-1,-1,-1]);var distances:=PackedFloat32Array([INF,INF,INF])
  for j in range(vertices.size()):
   var distance:float=fitted[i].distance_squared_to(vertices[j])
   if distance<distances[2]:
    var slot:=2
    while slot>0 and distance<distances[slot-1]:
     distances[slot]=distances[slot-1];best[slot]=best[slot-1];slot-=1
    distances[slot]=distance;best[slot]=j
  if distances[0]>.0144:continue
  var near:=Vector3.ZERO;var normal:=Vector3.ZERO;var total:=0.0
  for j in range(3):
   var weight:float=1.0/maxf(distances[j],.00001);near+=vertices[best[j]]*weight;normal+=surface_normals[best[j]]*weight;total+=weight
  near/=total;normal=normal.normalized()
  var offset:Vector3=fitted[i]-near
  var row_position:float=float(i/cols)/(rows-1)
  var clearance:float=.012 if row_position>=.48 and row_position<=.58 else .022
  offset+=normal*(clearance-offset.dot(normal))
  var bindings:Array=[]
  for j in range(3):
   var weight:float=1.0/maxf(distances[j],.00001)/total
   for influence in influences[best[j]]:
    bindings.append({'bone':influence.bone,'local':influence.bind*(vertices[best[j]]+offset),'weight':float(influence.weight)*weight})
  surface_contacts[i]=bindings
 reset_pose()

func profile_radius(capsule:Dictionary,t:float) -> float:
 if not capsule.has('radii'):return float(capsule.fitted_radius)
 var radii:PackedFloat32Array=capsule.radii
 var fraction:float=clampf(t,0,1)*(radii.size()-1)
 var lower:int=mini(floori(fraction),radii.size()-1)
 return lerpf(radii[lower],radii[mini(lower+1,radii.size()-1)],fraction-lower)
func fit_body_radii(body_mesh:MeshInstance3D) -> void:
 if upper:return
 var bins:Dictionary={};var capsule_bones:Dictionary={}
 for capsule in capsules:
  var bone:int=capsule.a;capsule_bones[bone]=capsule
  bins[bone]=[0.0,0.0,0.0,0.0,0.0,0.0,0.0]
 for surface in range(body_mesh.mesh.get_surface_count()):
  var arrays:Array=body_mesh.mesh.surface_get_arrays(surface)
  var base:PackedVector3Array=arrays[Mesh.ARRAY_VERTEX];var points_rest:PackedVector3Array=base.duplicate()
  var shapes:Array=body_mesh.mesh.surface_get_blend_shape_arrays(surface)
  for shape in range(shapes.size()):
   var amount:float=body_mesh.get_blend_shape_value(shape)
   if amount==0:continue
   var target:PackedVector3Array=shapes[shape][Mesh.ARRAY_VERTEX]
   for i in range(base.size()):points_rest[i]+=(target[i]-base[i] if body_mesh.mesh.blend_shape_mode==Mesh.BLEND_SHAPE_MODE_NORMALIZED else target[i])*amount
  var bones:PackedInt32Array=arrays[Mesh.ARRAY_BONES];var weights:PackedFloat32Array=arrays[Mesh.ARRAY_WEIGHTS]
  var count:int=bones.size()/base.size();var skin_matrices:Array[Transform3D]=[];var skin_bones:Array[int]=[]
  for j in range(body_mesh.skin.get_bind_count()):
   var bone:int=body_mesh.skin.get_bind_bone(j)
   if bone<0:bone=rig.find_bone(body_mesh.skin.get_bind_name(j))
   skin_bones.append(bone);skin_matrices.append(rig.get_bone_global_rest(bone)*body_mesh.skin.get_bind_pose(j))
  for i in range(base.size()):
   var relevant:Array[int]=[]
   for j in range(count):
    var bone:int=skin_bones[bones[i*count+j]]
    if weights[i*count+j]>.18 and capsule_bones.has(bone):relevant.append(bone)
   if relevant.is_empty():continue
   var point:=Vector3.ZERO
   for j in range(count):point+=(skin_matrices[bones[i*count+j]]*points_rest[i])*weights[i*count+j]
   for bone in relevant:
    var capsule:Dictionary=capsule_bones[bone]
    var a:Vector3=rig.get_bone_global_rest(capsule.a).origin;var b:Vector3=rig.get_bone_global_rest(capsule.b).origin
    var axis:Vector3=b-a;var t:float=(point-a).dot(axis)/maxf(axis.length_squared(),.00001)
    if t<.05 or t>.95:continue
    var radius:float=point.distance_to(a+axis*t)
    var slot:int=clampi(roundi(t*6),0,6)
    bins[bone][slot]=maxf(bins[bone][slot],radius+.003)
 for capsule in capsules:
  var values:Array=bins[capsule.a];var maximum:=0.0
  for i in range(values.size()):
   if values[i]<.01:
    var nearest:int=-1
    for j in range(values.size()):
     if values[j]>=.01 and (nearest<0 or absi(j-i)<absi(nearest-i)):nearest=j
    values[i]=values[nearest] if nearest>=0 else float(capsule.fitted_radius)
   maximum=maxf(maximum,values[i])
  capsule.radii=PackedFloat32Array(values);capsule.maximum_radius=maximum
 reset_pose()
