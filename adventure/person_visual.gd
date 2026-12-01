extends Node3D
const ROOT='res://humans/research/assets/'
const Limb=preload('res://adventure/limb_pose.gd')
const Layout=preload('res://adventure/occupant_layout.gd')
const SteeringGrips=preload('res://adventure/steering_grips.gd')
var actor:Node3D
var rig:Skeleton3D
var player:AnimationPlayer
var cloth:MeshInstance3D
var cotton:ShaderMaterial
var face=preload('res://humans/research/scripts/facial_presence.gd').new()
var profiles:Dictionary={}
var animations:Dictionary={}
var motion='Standing'
var phase=0.0
var clock=0.0
var rate=1.0
var blend_time=1.0
var blend_duration=.22
var previous_motion='Standing'
var previous_phase=0.0
var previous_pose:Array=[]
var fingers:Dictionary={}
var hand_alignment:Dictionary={}
var pose_errors:Dictionary={}
var current_hip=Vector3.ZERO
var driver_upper:Dictionary={}
var first_person_body:MeshInstance3D
var steering_grips=SteeringGrips.new()
var frame_dt=1.0/60.0
var key_reach=0.0
var grip_state:Dictionary={}
var auxiliary_hand_readiness=0.0
var ignition_forearm_active=false
var ignition_forearm_basis=Basis.IDENTITY
var ignition_forearm_axis=Vector3.ZERO
var ignition_forearm_return=0.0
var interaction_contacts:Array=[]
var cabin_eye=Vector3.ZERO
var eye_offset=Vector3.ZERO
var cloth_reference:Dictionary={}
var supported_cloth=preload('res://adventure/supported_cloth.gd').new()
var brake_visual=0.0
var supported_base:Dictionary={}

func _ready()->void:
 actor=load(ROOT+'transition-actor-face.glb').instantiate();add_child(actor)
 rig=_find(actor,'Skeleton3D')as Skeleton3D;player=_find(actor,'AnimationPlayer')as AnimationPlayer
 for label in ['Walk','Jog','Standing','Chair','GestureRelaxed','GestureSoftFist']:
  for name in player.get_animation_list():
   if String(name).to_lower().ends_with(label.to_lower()):animations[label]=name
 _shirts(actor)
 profiles=_garment_profiles("folded")
 for label in ['GestureRelaxed','GestureSoftFist']:
  _seek(label,0);var values:Dictionary={}
  for i in range(rig.get_bone_count()):
   if _finger(rig.get_bone_name(i)):values[i]=rig.get_bone_pose_rotation(i)
  fingers[label]=values
 _seek('Standing',0)
 for bone in ['spine_01','spine_02','spine_03','clavicle_l','clavicle_r','neck_01','neck_02','head']:
  if rig.find_bone(bone)>=0:driver_upper[bone]=_bone(bone).basis.orthonormalized()
 for side in ['l','r']:
  var hand=_bone('hand_'+side);var d=_point('middle_01_'+side)-hand.origin;var width=_point('index_01_'+side)-_point('pinky_01_'+side)
  var normal=d.cross(width)*(-1 if side=='l'else 1)
  hand_alignment[side]=(Limb.frame(d,normal).inverse()*hand.basis.orthonormalized()).orthonormalized()
 var eyes=actor.find_child('Eyes',true,false)as MeshInstance3D
 if eyes:
  var rest_head=rig.get_bone_global_rest(rig.find_bone('head'))
  eye_offset=rest_head.affine_inverse()*rig.to_local(eyes.to_global(eyes.get_aabb().get_center()))
 for label in ['Standing','Chair']:
  _seek(label,.52 if label=='Chair'else 0.0);var values:Array=[]
  for index in range(rig.get_bone_count()):values.append(rig.get_bone_pose(index))
  supported_base[label]=values
 _seek('Standing',0)
 _make_cloth();supported_cloth.setup(cotton,cloth.mesh.surface_get_arrays(0)[Mesh.ARRAY_VERTEX].size());_make_first_person_body();_set_texture('current','Standing');_set_texture('previous','Standing')
 face.bind(actor);tick(0)

var mundu_long:=false
var garment_sets:Dictionary={}

func _garment_profiles(style:String)->Dictionary:
 if garment_sets.has(style):return garment_sets[style]
 var result:Dictionary={}
 var bundled: Array=JSON.parse_string(FileAccess.get_file_as_string(ROOT+"cloth-clips.json"))
 for label in ['Standing','Walk','Jog','Chair']:
  var path:String=ROOT+'wardrobe/'+label+'-'+style+'.json'
  var profile:Variant=JSON.parse_string(FileAccess.get_file_as_string(path)) if FileAccess.file_exists(path) else null
  var loaded:=_load_cloth_texture(profile)
  if loaded.is_empty():
   for candidate in bundled:
    if candidate.label==label and candidate.folded==(style=="folded"):
     loaded=_load_cloth_texture(candidate)
     break
  if loaded.is_empty():return {}
  result[label]=loaded
 garment_sets[style]=result
 return result

func _load_cloth_texture(profile:Variant)->Dictionary:
 if not profile is Dictionary:return {}
 var data:Dictionary=profile
 var path:String=ROOT+str(data.get("file",""))
 if not FileAccess.file_exists(path):return {}
 var width:=int(data.get("cols",0))*int(data.get("rows",0))
 var frames:=int(data.get("frames",0))
 var bytes:=FileAccess.get_file_as_bytes(path)
 if width<=0 or frames<=0 or bytes.size()!=width*frames*12:return {}
 data.texture=ImageTexture.create_from_image(Image.create_from_data(width,frames,false,Image.FORMAT_RGBF,bytes))
 return data

func toggle_mundu()->void:
 var next:=_garment_profiles("folded" if mundu_long else "long")
 if next.is_empty():return
 mundu_long=not mundu_long
 profiles=next
 _set_texture('previous',previous_motion)
 _set_texture('current',motion)

func _find(node:Node,type:String)->Node:
 if node.is_class(type):return node
 for child in node.get_children():
  var found=_find(child,type)
  if found:return found
 return null

func _shirts(node:Node)->void:
 if node is MeshInstance3D:
  var title=String(node.name)
  if title.begins_with('StudyShirt'):node.visible=title=='StudyShirtRolledFolded'
  if node.mesh:
   for i in range(node.mesh.get_surface_count()):
    var source=node.get_active_material(i)
    if source is StandardMaterial3D:
     var mat=source.duplicate()as StandardMaterial3D
     mat.roughness=maxf(mat.roughness,.72);node.set_surface_override_material(i,mat)
 for child in node.get_children():_shirts(child)

func _finger(name:String)->bool:return name.begins_with('thumb_')or name.begins_with('index_')or name.begins_with('middle_')or name.begins_with('ring_')or name.begins_with('pinky_')
func _bone(name:String)->Transform3D:return rig.get_bone_global_pose(rig.find_bone(name))
func _point(name:String)->Vector3:return _bone(name).origin
func world_point(name:String)->Vector3:return rig.to_global(_point(name))

func _seek(label:String,at:float)->void:
 var key='GestureRelaxed'if label=='Standing'else label
 if not animations.has(key):key='Standing'
 player.play(animations[key]);player.pause()
 var duration=float(profiles.get(label,{}).get('duration',0))
 player.seek(1.0/60.0+at*duration,true);rig.force_update_all_bone_transforms()

func _make_cloth()->void:
 cloth=MeshInstance3D.new();cloth.name='Mundu';add_child(cloth)
 var verts=PackedVector3Array();var uv=PackedVector2Array();var uv2=PackedVector2Array();var indices=PackedInt32Array()
 for row in range(49):
  for col in range(97):uv2.append(Vector2(verts.size(),-1));verts.append(Vector3.ZERO);uv.append(Vector2(col/96.0,row/48.0))
 for row in range(48):
  for col in range(96):
   if col==64:continue
   var a=row*97+col;indices.append_array(PackedInt32Array([a,a+1,a+98,a,a+98,a+97]))
 var seam_start=verts.size()
 for row in range(49):
  for col in range(13):uv2.append(Vector2(verts.size(),col/12.0));verts.append(Vector3.ZERO);uv.append(Vector2(64/96.0,row/48.0))
 for row in range(48):
  for col in range(12):
   var a=seam_start+row*13+col;var b=a+13;indices.append_array(PackedInt32Array([a,a+1,b+1,a,b+1,b]))
 var arrays=[];arrays.resize(Mesh.ARRAY_MAX);arrays[Mesh.ARRAY_VERTEX]=verts;arrays[Mesh.ARRAY_TEX_UV]=uv;arrays[Mesh.ARRAY_TEX_UV2]=uv2;arrays[Mesh.ARRAY_INDEX]=indices
 var mesh=ArrayMesh.new();mesh.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES,arrays);cloth.mesh=mesh
 cotton=ShaderMaterial.new();cotton.shader=load('res://adventure/cotton_blend.gdshader');cloth.material_override=cotton;cloth.custom_aabb=AABB(Vector3(-1,-.3,-1),Vector3(2,2.5,2));cloth.cast_shadow=GeometryInstance3D.SHADOW_CASTING_SETTING_DOUBLE_SIDED

func _set_texture(prefix:String,label:String)->void:
 cotton.set_shader_parameter(prefix+'_continuous',profiles[label].get('inner_columns',65)==0)
 cotton.set_shader_parameter(prefix+'_cache',profiles[label].texture);cotton.set_shader_parameter(prefix+'_rows',int(profiles[label].rows));cotton.set_shader_parameter(prefix+'_frames',int(profiles[label].frames))

func _make_first_person_body()->void:
 var source=actor.find_child('StudyBody',true,false)as MeshInstance3D
 if not source:return
 source.layers=4
 for name in ['Hair','Eyes','Brows']:
  var head_mesh=actor.find_child(name,true,false)
  if head_mesh is MeshInstance3D:head_mesh.layers=4
 var head_bindings:Dictionary={}
 for binding in range(source.skin.get_bind_count()):
  var bone=source.skin.get_bind_bone(binding)
  if bone<0:bone=rig.find_bone(source.skin.get_bind_name(binding))
  var name=String(rig.get_bone_name(bone))
  if name=='head'or name.begins_with('neck_'):head_bindings[binding]=true
 var mesh=ArrayMesh.new()
 for surface in range(source.mesh.get_surface_count()):
  var arrays=source.mesh.surface_get_arrays(surface);var vertices:PackedVector3Array=arrays[Mesh.ARRAY_VERTEX];var old_indices:PackedInt32Array=arrays[Mesh.ARRAY_INDEX];var kept=PackedInt32Array()
  var bones=arrays[Mesh.ARRAY_BONES];var weights=arrays[Mesh.ARRAY_WEIGHTS];var influences=int(bones.size()/vertices.size());var head_vertices=PackedByteArray();head_vertices.resize(vertices.size())
  # Mesh bone indices address Skin binds. Classify the authored anatomical
  # region instead of baking the actor's creation altitude or tilt into
  # the camera mesh. Limbs retain their complete original skin geometry.
  for vertex in range(vertices.size()):
   var highest=-1.0;var dominant=0
   for influence in range(influences):
    var offset=vertex*influences+influence
    if float(weights[offset])>highest:highest=float(weights[offset]);dominant=int(bones[offset])
   head_vertices[vertex]=1 if head_bindings.has(dominant)else 0
  for i in range(0,old_indices.size(),3):
   var a=old_indices[i];var b=old_indices[i+1];var c=old_indices[i+2]
   if not(head_vertices[a]or head_vertices[b]or head_vertices[c]):kept.append_array(PackedInt32Array([a,b,c]))
  if kept.is_empty():continue
  arrays[Mesh.ARRAY_INDEX]=kept;mesh.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES,arrays);mesh.surface_set_material(mesh.get_surface_count()-1,source.get_active_material(surface))
 first_person_body=MeshInstance3D.new();first_person_body.name='FirstPersonBody';first_person_body.mesh=mesh;first_person_body.skin=source.skin;first_person_body.skeleton=source.skeleton;first_person_body.transform=source.transform;first_person_body.layers=8;first_person_body.cast_shadow=GeometryInstance3D.SHADOW_CASTING_SETTING_OFF;source.get_parent().add_child(first_person_body)

func request_motion(label:String,duration:float=.22)->void:
 if label==motion:return
 previous_pose.clear()
 for i in range(rig.get_bone_count()):previous_pose.append(rig.get_bone_pose(i))
 previous_motion=motion;previous_phase=phase;motion=label;phase=.52 if label=='Chair'else 0.0;blend_time=0;blend_duration=maxf(duration,.01)
 _set_texture('previous',previous_motion);_set_texture('current',motion)

func locomotion(speed:float,running:bool)->void:
 var label='Jog'if running and speed>1.9 else 'Walk'if speed>.12 else 'Standing'
 request_motion(label)
 rate=clampf(speed/(3.5 if label=='Jog'else 1.4),.60,1.35)if label!='Standing'else 1.0

func tick(dt:float)->void:
 if not is_instance_valid(rig):return
 frame_dt=dt
 supported_cloth.clear()
 clock+=dt;blend_time+=dt
 if motion in ['Walk','Jog']:phase=fposmod(phase+dt*rate/float(profiles[motion].duration),1.0)
 var blend=smoothstep(0.0,blend_duration,blend_time)
 for i in range(rig.get_bone_count()):rig.set_bone_pose_scale(i,Vector3.ONE)
 _seek(motion,phase)
 if blend<1.0 and previous_pose.size()==rig.get_bone_count():
  for i in range(rig.get_bone_count()):
   var a:Transform3D=previous_pose[i];var b=rig.get_bone_pose(i)
   rig.set_bone_pose_position(i,a.origin.lerp(b.origin,blend));rig.set_bone_pose_rotation(i,a.basis.get_rotation_quaternion().slerp(b.basis.get_rotation_quaternion(),blend))
 rig.force_update_all_bone_transforms();current_hip=_point('pelvis')
 for side in ['l','r']:cloth_reference[side]=_bone('thigh_'+side)
 cotton.set_shader_parameter('pose_fit',0.0)
 cotton.set_shader_parameter('phase',phase);cotton.set_shader_parameter('previous_phase',previous_phase);cotton.set_shader_parameter('transition',blend);cotton.set_shader_parameter('cloth_offset',Vector3.ZERO)
 if motion=='Standing':
  var spine=rig.find_bone('spine_03');rig.set_bone_pose_rotation(spine,rig.get_bone_pose_rotation(spine)*Quaternion(Vector3.RIGHT,sin(clock*1.5)*.002))
 face.tick(dt)

func _curl(side:String,amount:float)->void:
 for i in fingers.GestureSoftFist:
  if String(rig.get_bone_name(i)).ends_with('_'+side):rig.set_bone_pose_rotation(i,fingers.GestureRelaxed[i].slerp(fingers.GestureSoftFist[i],amount))
 rig.force_update_all_bone_transforms()

func reach_hand(side:String,world_goal:Vector3,world_normal:Vector3,world_direction:Vector3,weight:float=1.0,curl:float=.55,world_pole:Vector3=Vector3.INF)->float:
 var amount=clampf(weight,0.0,1.0)
 if amount<=0:return world_point('middle_02_'+side).distance_to(world_goal)
 var original_arm:Dictionary={}
 if amount<1:
  for index in range(rig.get_bone_count()):
   var bone_name=String(rig.get_bone_name(index))
   if bone_name.ends_with('_'+side)and(bone_name in ['upperarm_'+side,'lowerarm_'+side,'hand_'+side]or _finger(bone_name)):
    original_arm[index]=rig.get_bone_pose_rotation(index)
 # The elbow pole and finger curl belong to the complete contact pose.
 # Blending only its wrist target still changes the bend plane at weight 0.
 weight=1.0
 _curl(side,curl)
 var hand_name='hand_'+side;var hand=_bone(hand_name)
 var desired_world=Limb.frame(world_direction,world_normal)*hand_alignment[side]
 var desired=(rig.global_basis.orthonormalized().inverse()*desired_world).orthonormalized()
 var orientation=hand.basis.orthonormalized().get_rotation_quaternion().slerp(desired.get_rotation_quaternion(),weight)
 var offset=Basis(orientation)*hand.basis.inverse()*(_point('middle_02_'+side)-hand.origin)
 var contact=rig.to_local(world_goal);var target=hand.origin.lerp(contact-offset,weight)
 var shoulder=_point('upperarm_'+side)
 var pole=rig.to_local(world_pole)if world_pole.is_finite()else shoulder+Vector3(.22 if side=='l'else -.22,-.48,.12)
 Limb.solve(rig,'upperarm_'+side,'lowerarm_'+side,hand_name,target,pole)
 # Share pronation with the forearm rather than putting the entire turn into
 # the wrist. Rotation about elbow-to-wrist preserves the contact position.
 var lower_name='lowerarm_'+side;var lower=_bone(lower_name);hand=_bone(hand_name)
 var axis=(hand.origin-lower.origin).normalized();var difference=orientation*hand.basis.orthonormalized().get_rotation_quaternion().inverse()
 var projected=Vector3(difference.x,difference.y,difference.z).dot(axis)
 var turn=wrapf(2*atan2(projected,difference.w),-PI,PI)
 var pronation=clampf(turn,-1.55,1.55)*.82
 Limb.set_global_rotation(rig,rig.find_bone(lower_name),Basis(Quaternion(axis,pronation))*lower.basis.orthonormalized());rig.force_update_all_bone_transforms()
 Limb.set_global_rotation(rig,rig.find_bone(hand_name),Basis(orientation));rig.force_update_all_bone_transforms()
 for index in original_arm:
  rig.set_bone_pose_rotation(index,Quaternion(original_arm[index]).slerp(rig.get_bone_pose_rotation(index),amount))
 if not original_arm.is_empty():rig.force_update_all_bone_transforms()
 return world_point('middle_02_'+side).distance_to(world_goal)

func _fixture(jeep:Node3D,name:String,fallback:Vector3)->Vector3:
 if jeep.nodes.has(name):
  var node:Node3D=jeep.nodes[name]
  return node.to_global(node.get_aabb().get_center())if node is MeshInstance3D else node.global_position
 return jeep.nodes.body.to_global(fallback)

func place_pelvis(world_goal:Vector3,weight:float=1.0)->void:
 var index=rig.find_bone('pelvis');var old=rig.get_bone_global_pose(index).origin
 var target=old.lerp(rig.to_local(world_goal),weight)
 Limb.set_global_position(rig,index,target);rig.force_update_all_bone_transforms()
 cotton.set_shader_parameter('cloth_offset',cloth.global_basis.inverse()*rig.global_basis*(target-old))

func upright(weight:float=1.0,lean:float=0.0,duck:float=0.0)->void:
 for name in driver_upper:
  var angle=lean+duck if name in ['neck_01','neck_02','head']else lean
  var index=rig.find_bone(name);var desired=Basis(Quaternion(Vector3.RIGHT,angle))*driver_upper[name]
  var current=rig.get_bone_global_pose(index).basis.orthonormalized()
  Limb.set_global_rotation(rig,index,Basis(current.get_rotation_quaternion().slerp(desired.get_rotation_quaternion(),weight)));rig.force_update_all_bone_transforms()

func _supported_pose_base(sit:float)->void:
 # A supported pose has one body surface for each progress value. Blending
 # from last frame's IK pose changes thigh twist with frame rate and cannot
 # share a collision-checked garment cache with the same nominal pose.
 var amount=clampf(sit,0,1)
 for index in range(rig.get_bone_count()):
  var standing:Transform3D=supported_base.Standing[index];var seated:Transform3D=supported_base.Chair[index]
  rig.set_bone_pose_position(index,standing.origin.lerp(seated.origin,amount))
  rig.set_bone_pose_rotation(index,standing.basis.get_rotation_quaternion().slerp(seated.basis.get_rotation_quaternion(),amount))
  rig.set_bone_pose_scale(index,Vector3.ONE)
 rig.force_update_all_bone_transforms()
 current_hip=_point('pelvis')
 for side in ['l','r']:cloth_reference[side]=_bone('thigh_'+side)

func place_feet(jeep:Node3D,seat:Dictionary,goals:Dictionary,weight:float=1.0)->void:
 var body:Node3D=jeep.nodes.body;var hip_world=world_point('pelvis')
 for side in ['l','r']:
  var name='foot_'+side;var original=_bone(name);var target_world:Vector3=goals[side]
  var target=original.origin.lerp(rig.to_local(target_world),weight)
  var pole_world:Vector3
  if seat.id=='driver':pole_world=hip_world+body.global_basis*Vector3(-.36 if side=='l'else .36,.18,-.50)
  elif seat.rear:pole_world=hip_world+body.global_basis*Vector3(-float(seat.side)*.50,.10,0)
  else:pole_world=hip_world+global_basis*Vector3(.14 if side=='l'else -.14,.18,.50)
  Limb.solve(rig,'thigh_'+side,'calf_'+side,name,target,rig.to_local(pole_world))
  var flat=rig.get_bone_global_rest(rig.find_bone(name)).basis
  Limb.set_global_rotation(rig,rig.find_bone(name),Basis(Quaternion(Vector3.RIGHT,-.65 if seat.id=='driver'else 0.0))*flat);rig.force_update_all_bone_transforms()
  pose_errors['left_foot'if side=='l'else 'right_foot']=world_point(name).distance_to(target_world)

func _steady_ignition_forearm(reaching:bool)->void:
 if not reaching and not ignition_forearm_active:return
 var lower=_bone('lowerarm_l');var hand=_bone('hand_l');var axis=(hand.origin-lower.origin).normalized()
 if not ignition_forearm_active:
  ignition_forearm_active=true;ignition_forearm_basis=lower.basis.orthonormalized();ignition_forearm_axis=axis;ignition_forearm_return=0.0;return
 ignition_forearm_return=0.0 if reaching else ignition_forearm_return+maxf(frame_dt,0.0)
 # The frozen reach solver wraps/clamps pronation at PI. Transport only the
 # forearm roll, keeping its elbow-to-wrist axis and the exact solved hand
 # frame. Once the key hand returns, fade fully to canonical before clearing.
 if ignition_forearm_return>=.24:
  ignition_forearm_active=false;ignition_forearm_axis=Vector3.ZERO;ignition_forearm_basis=Basis.IDENTITY;ignition_forearm_return=0.0;return
 var transported=(Basis(Quaternion(ignition_forearm_axis,axis))*ignition_forearm_basis).orthonormalized()
 var amount=maxf(1-exp(-maxf(frame_dt,0.0)*12.0),smoothstep(0,.24,ignition_forearm_return))
 var rotation=transported.slerp(lower.basis.orthonormalized(),amount).orthonormalized()
 Limb.set_global_rotation(rig,rig.find_bone('lowerarm_l'),rotation);rig.force_update_all_bone_transforms()
 Limb.set_global_rotation(rig,rig.find_bone('hand_l'),hand.basis);rig.force_update_all_bone_transforms()
 ignition_forearm_basis=_bone('lowerarm_l').basis.orthonormalized();ignition_forearm_axis=(_point('hand_l')-_point('lowerarm_l')).normalized()

func pose_driver(jeep:Node3D,state:Dictionary,weight:float=1.0,hand_action:String='',hand_phase:float=0.0,release_pedals:bool=false)->void:
 var body:Node3D=jeep.nodes.body;var seat=Layout.seat('driver')
 _supported_pose_base(1.0)
 place_pelvis(body.to_global(seat.hip),weight);upright(weight,.035)
 cabin_eye=body.to_local(world_point('head'))
 key_reach=move_toward(key_reach,1.0 if String(state.controls.get('key','off'))in ['heat','start']else 0.0,frame_dt*3.5)
 if key_reach>.001:
  var spine=rig.find_bone('spine_01');Limb.set_global_rotation(rig,spine,Basis(Vector3.RIGHT,.45*key_reach)*rig.get_bone_global_pose(spine).basis);rig.force_update_all_bone_transforms()
 var wheel:Transform3D=body.global_transform*jeep.rests.steering_wheel
 var action_weight=sin(PI*clampf(hand_phase,0,1))
 var auxiliary_request=key_reach>.001 or(hand_action in ['gear','transfer','handbrake']and action_weight>.000001)
 var auxiliary=auxiliary_request or auxiliary_hand_readiness>.000001
 grip_state=steering_grips.sample(float(state.jeep.get('steered',0))*16.0,frame_dt,'r'if auxiliary else '')
 auxiliary_hand_readiness=move_toward(auxiliary_hand_readiness,1.0 if auxiliary_request and bool(grip_state.get('anchor_ready',true))else 0.0,frame_dt*4.0)
 grip_state.auxiliary_readiness=auxiliary_hand_readiness
 var hand_key_reach=key_reach*auxiliary_hand_readiness
 var hand_action_weight=action_weight*auxiliary_hand_readiness
 pose_errors={'hips':world_point('pelvis').distance_to(body.to_global(seat.hip))}
 for side in ['l','r']:
  var grip:Dictionary=grip_state[side];var goal=wheel*Vector3(grip.point)
  var normal=wheel.basis*Vector3(grip.normal);var direction=wheel.basis*Vector3(grip.direction)
  var curl=float(grip.curl);var pole=rig.to_global(_point('upperarm_'+side)+Vector3(.20 if side=='l'else -.20,-.65,-.06))
  if side=='l'and hand_action in ['gear','transfer','handbrake']:
   var part='gear_lever'if hand_action=='gear'else 'transfer_lever'if hand_action=='transfer'else 'handbrake'
   var knob:Vector3=jeep.nodes[part].to_global(Vector3(0,.27 if part!='handbrake'else .12,0))
   var under=body.to_global(Vector3(.10,1.05,.16))
   goal=goal.bezier_interpolate(under,under,knob,hand_action_weight);normal=normal.lerp(body.global_basis.z,hand_action_weight);direction=direction.lerp(body.global_basis.y,hand_action_weight)
   curl=lerpf(curl,.72,hand_action_weight)
  if side=='l'and hand_key_reach>.001:
   var key=_fixture(jeep,'key_bow',Vector3(.27,1.13,-.2057))
   var around=body.to_global(Vector3(.05,1.015,.10))
   goal=goal.bezier_interpolate(around,around,key,hand_key_reach)
   # The key is inboard of the column. Use the near (left) hand, reaching
   # up-forward under the rim, with a left/down elbow support plane.
   normal=normal.lerp(-body.global_basis.x,hand_key_reach);direction=direction.lerp(body.global_basis*Vector3(0,.7,-.7),hand_key_reach);curl=lerpf(curl,.35,hand_key_reach)
   pole=pole.lerp(world_point('upperarm_l')+body.global_basis*Vector3(-.45,-.55,-.15),hand_key_reach)
  pose_errors['left_hand'if side=='l'else 'right_hand']=reach_hand(side,goal,normal,direction,weight,curl,pole)
  if side=='l':_steady_ignition_forearm(hand_key_reach>.001)
 var controls:Dictionary=state.controls;var brake=clampf(float(controls.get('brake',0)),0,1)
 brake_visual=move_toward(brake_visual,0.0 if release_pedals else brake,frame_dt*5.0)
 var goals={'l':body.to_global(Vector3(.19,.718015,-.038561)),'r':body.to_global(Vector3(.50,.718015,-.030868)).lerp(body.to_global(Vector3(.35,.718015,-.030868)),brake_visual)}
 place_feet(jeep,seat,goals,weight);fit_seated_cloth()
 supported_cloth.apply('driver',brake_visual)
 _update_supported_waist()

func pose_rider(jeep:Node3D,id:String,weight:float=1.0)->void:
 var body:Node3D=jeep.nodes.body;var seat=Layout.seat(id)
 if not seat.rear:_supported_pose_base(1.0)
 place_pelvis(body.to_global(seat.hip),weight)
 if not seat.rear:upright(weight,-.045)
 pose_errors={'hips':world_point('pelvis').distance_to(body.to_global(seat.hip))}
 place_feet(jeep,seat,{'l':body.to_global(seat.feet.l),'r':body.to_global(seat.feet.r)},weight)
 if id=='passenger':
  # Rest the bare toes apart inside the footwell without moving the measured
  # ankle contacts or letting the long toes pass through the cowl panel.
  for side in ['l','r']:
   var bone=rig.find_bone('foot_'+side);var flat=rig.get_bone_global_rest(bone).basis
   Limb.set_global_rotation(rig,bone,Basis(Vector3.UP,.75 if side=='l'else -.75)*flat)
  rig.force_update_all_bone_transforms()
 for side in ['l','r']:
  var hip=world_point('thigh_'+side);var knee=world_point('calf_'+side)
  var goal=hip.lerp(knee,.72)+body.global_basis.y*.075
  var direction=(knee-hip).normalized()
  pose_errors['left_hand'if side=='l'else 'right_hand']=reach_hand(side,goal,body.global_basis.y,direction,weight,.20)
 fit_seated_cloth()
 if id=='passenger':supported_cloth.apply('passenger',0.0)
 _update_supported_waist()

func pose_boarding(jeep:Node3D,sample:Dictionary)->void:
 var body:Node3D=jeep.nodes.body
 if String(sample.get('seat_id','driver')) in ['driver','passenger']:_supported_pose_base(float(sample.sit))
 place_pelvis(body.to_global(sample.hip))
 if String(sample.get('seat_id','driver')).begins_with('rear-'):
  upright(1-smoothstep(.45,.78,float(sample.get('progress',1))),float(sample.lean),float(sample.get('duck',float(sample.lean)*.35)))
 else:upright(1.0,float(sample.lean),float(sample.get('duck',float(sample.lean)*.35)))
 pose_errors={'hips':world_point('pelvis').distance_to(body.to_global(sample.hip))}
 var feet={'l':body.to_global(sample.left_foot),'r':body.to_global(sample.right_foot)}
 var hip=world_point('pelvis')
 var leg_weight=smoothstep(0,.08,float(sample.get('progress',1)))if String(sample.get('seat_id',''))in ['driver','passenger']else 1.0
 for side in ['l','r']:
  var original_leg:Dictionary={}
  var original_ankle=Vector3.ZERO;var original_foot_basis=Basis.IDENTITY
  if leg_weight<1:
   original_ankle=_point('foot_'+side);original_foot_basis=_bone('foot_'+side).basis.orthonormalized()
   for prefix in ['thigh_','calf_','foot_']:
    var index=rig.find_bone(prefix+side);original_leg[index]=rig.get_bone_pose_rotation(index)
  var pole=hip+global_basis*Vector3(.12 if side=='l'else -.12,.06,.46)
  if sample.get('knee_poles',{}).has(side):pole=body.to_global(sample.knee_poles[side])
  elif sample.get('seat_id','')=='driver':pole=pole.lerp(hip+body.global_basis*Vector3(-.36 if side=='l'else .36,.18,-.50),smoothstep(.4,.85,float(sample.sit)))
  if String(sample.get('seat_id',''))in ['driver','passenger']:
   var joint=world_point('thigh_'+side);var axis=(Vector3(feet[side])-joint).normalized()
   var forward=global_basis.z.slide(axis)
   if forward.length()<.0001:forward=global_basis.y.slide(axis)
   forward=forward.normalized()
   var outward=(global_basis.x*(1.0 if side=='l'else -1.0)).slide(axis).slide(forward).normalized()
   var side_bias=lerpf(.12,.65,smoothstep(.48,.74,float(sample.progress)))
   var bend=(forward+outward*side_bias).normalized()
   var seated=body.to_global(sample.knee_poles[side])
   var destination=(seated-joint).slide(axis).normalized()
   var finish=smoothstep(.74,.84,float(sample.progress))
   pole=joint+bend.slerp(destination,finish).normalized()*.8
   if finish>.999999:pole=seated
  Limb.solve(rig,'thigh_'+side,'calf_'+side,'foot_'+side,rig.to_local(feet[side]),rig.to_local(pole))
  pose_errors['left_foot'if side=='l'else 'right_foot']=world_point('foot_'+side).distance_to(feet[side])
  var name='foot_'+side;var flat=rig.get_bone_global_rest(rig.find_bone(name)).basis
  var foot_yaw=float(sample.get('foot_yaws',{}).get(side,sample.yaw))-float(sample.yaw)
  var foot_pitch=float(sample.get('foot_pitches',{}).get(side,-.35))
  Limb.set_global_rotation(rig,rig.find_bone(name),Basis(Vector3.UP,foot_yaw)*Basis(Quaternion(Vector3.RIGHT,foot_pitch))*flat);rig.force_update_all_bone_transforms()
  var solved_foot_basis=_bone(name).basis.orthonormalized()if leg_weight<1 else Basis.IDENTITY
  # Begin with the source Standing leg shape. Re-solving its ankle with a
  # support pole at zero progress changes the knee despite no foot lift.
  for index in original_leg:
   rig.set_bone_pose_rotation(index,Quaternion(original_leg[index]).slerp(rig.get_bone_pose_rotation(index),leg_weight))
  if not original_leg.is_empty():
   rig.force_update_all_bone_transforms()
   if leg_weight>0:
    # Keep the blended sole on its support surface. Interpolating chain
    # locals alone makes the ankle dip and temporarily pitches the toes.
    var ankle=original_ankle.lerp(rig.to_local(feet[side]),leg_weight)
    Limb.solve(rig,'thigh_'+side,'calf_'+side,name,ankle,_point('calf_'+side))
    var rotation=original_foot_basis.get_rotation_quaternion().slerp(solved_foot_basis.get_rotation_quaternion(),leg_weight)
    Limb.set_global_rotation(rig,rig.find_bone(name),Basis(rotation));rig.force_update_all_bone_transforms()
   pose_errors['left_foot'if side=='l'else 'right_foot']=world_point(name).distance_to(feet[side])
 fit_seated_cloth()
 for grip in sample.hands:
  var grip_weight=float(grip.weight)
  if grip_weight<=.001:continue
  var original_arm:Dictionary={}
  if grip_weight<1:
   for index in range(rig.get_bone_count()):
    var bone_name=String(rig.get_bone_name(index))
    if bone_name.ends_with('_'+String(grip.side))and(bone_name in ['upperarm_'+String(grip.side),'lowerarm_'+String(grip.side),'hand_'+String(grip.side)]or _finger(bone_name)):
     original_arm[index]=rig.get_bone_pose_rotation(index)
  var error=reach_hand(grip.side,body.to_global(grip.point),body.global_basis*Vector3(grip.normal),body.global_basis*Vector3(grip.direction),1.0,float(grip.curl))
  # Blend the solved arm itself. A nearly unchanged wrist target can
  # still select a different IK bend plane, so target weighting alone pops.
  for index in original_arm:
   rig.set_bone_pose_rotation(index,Quaternion(original_arm[index]).slerp(rig.get_bone_pose_rotation(index),grip_weight))
  if not original_arm.is_empty():rig.force_update_all_bone_transforms();error=world_point('middle_02_'+String(grip.side)).distance_to(body.to_global(grip.point))
  if grip_weight>.99:pose_errors['support_'+String(grip.side)]=error
 if String(sample.get('seat_id','')) in ['driver','passenger']:
  supported_cloth.apply(('exit_'if bool(sample.get('exiting',false))else 'enter_')+String(sample.seat_id),1-float(sample.progress)if bool(sample.get('exiting',false))else float(sample.progress))
  _update_supported_waist()

func _update_supported_waist()->void:
 var reference=global_transform.affine_inverse()*rig.global_transform*_bone('spine_02')
 supported_cloth.update_waist(reference)

func pose_contacts(sample:Dictionary)->void:
 upright(1.0,float(sample.get('lean',0)))
 var roll=float(sample.get('roll',0))
 if absf(roll)>.001:
  var spine=rig.find_bone('spine_01');Limb.set_global_rotation(rig,spine,Basis(Vector3.FORWARD,roll)*rig.get_bone_global_pose(spine).basis);rig.force_update_all_bone_transforms()
 var squat=float(sample.get('squat',0))
 if squat>0:
  var planted={'l':world_point('foot_l'),'r':world_point('foot_r')}
  var old=world_point('pelvis');place_pelvis(old-Vector3.UP*squat)
  for side in ['l','r']:
   var pole=world_point('pelvis')+global_basis*Vector3(.14 if side=='l'else -.14,.1,.50)
   Limb.solve(rig,'thigh_'+side,'calf_'+side,'foot_'+side,rig.to_local(planted[side]),rig.to_local(pole))
   var bone=rig.find_bone('foot_'+side);Limb.set_global_rotation(rig,bone,rig.get_bone_global_rest(bone).basis)
  fit_seated_cloth()
 interaction_contacts=[]
 for contact in sample.hands:
  if float(contact.weight)<.001:continue
  var normal:Vector3=contact.normal;var direction:Vector3=contact.direction
  normal=normal.rotated(direction.normalized(),float(contact.get('twist',0)))
  var error=reach_hand(contact.side,contact.point,normal,direction,float(contact.weight),float(contact.curl))
  interaction_contacts.append({'side':contact.side,'error':error,'target':contact.point,'weight':float(contact.weight)})
 _update_supported_waist()

# Kept as a compatibility helper for external study scripts. Runtime actions
# supply distinct contact sequences through pose_contacts().
func pose_reach(_jeep:Node3D,target:Vector3,weight:float,side:String='r')->void:
 var normal=(global_position-target).normalized();reach_hand(side,target,normal,Vector3.UP,weight,.48)

func fit_seated_cloth()->void:
 if cloth_reference.size()!=2:return
 for side in ['l','r']:
  var delta=_bone('thigh_'+side)*Transform3D(cloth_reference[side]).affine_inverse()
  cotton.set_shader_parameter('thigh_delta_'+side,delta)
 cotton.set_shader_parameter('pose_fit',1.0)

func eye_world_position()->Vector3:
 return rig.to_global(_bone('head')*eye_offset)+global_basis.z*.02
