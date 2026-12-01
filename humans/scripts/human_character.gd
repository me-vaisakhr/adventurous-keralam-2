extends Node3D
const GarmentClearance=preload("res://humans/scripts/garment_clearance.gd")
var meshes:Array[MeshInstance3D]=[]
var skeleton:Skeleton3D
var bindings:Array[Dictionary]=[]
var cloth_materials:Array=[]
var actors:Dictionary={}
var active_sex:=-1
var player:AnimationPlayer
var native_height:=1.67
var native_ground:=0.0
var configuration:Dictionary={}
var walking:=false
var motion_name:='Idle'
var playback_rate:=1.0
var paused:=false
var cloth_response:=0.0
var garment_folded:=false
var dynamic_cloth:MeshInstance3D
var dynamic_drape:MeshInstance3D
func _ready() -> void:select_actor(0)
func select_actor(sex:int) -> void:
 if sex==active_sex:return
 if actors.has(active_sex):actors[active_sex].model.visible=false
 if not actors.has(sex):
  var stem:='configurable-female' if sex==1 else 'configurable-human'
  var dimensions=JSON.parse_string(FileAccess.get_file_as_string('res://humans/assets/'+stem+'-dimensions.json'))
  var model=(load('res://humans/assets/'+stem+'.glb') as PackedScene).instantiate();add_child(model)
  var actor:Dictionary={'model':model,'meshes':[],'bindings':[],'cottons':[],'height':dimensions.height,'ground':dimensions.ground}
  for node in model.find_children('*','',true,false):
   if node is Skeleton3D:actor.skeleton=node
   if not node is MeshInstance3D:continue
   actor.meshes.append(node)
   for surface in range(node.mesh.get_surface_count()):
    var source=node.get_active_material(surface)
    if not source is StandardMaterial3D:continue
    var material:StandardMaterial3D=source.duplicate()
    material.metallic=0;material.roughness=.72;material.transparency=BaseMaterial3D.TRANSPARENCY_DISABLED;material.albedo_color.a=1;material.cull_mode=BaseMaterial3D.CULL_BACK
    var kind:='skin' if String(node.name).begins_with('HumanBody') else 'hair' if String(node.name).begins_with('Hair') or String(node.name).begins_with('Brows') else 'outfit' if String(node.name).begins_with('EverydayClothes') else 'other'
    if kind=='skin':material.subsurf_scatter_enabled=true;material.subsurf_scatter_strength=.06
    if kind=='hair':material.transparency=BaseMaterial3D.TRANSPARENCY_ALPHA_SCISSOR;material.alpha_scissor_threshold=.4;material.cull_mode=BaseMaterial3D.CULL_DISABLED
    node.set_surface_override_material(surface,material)
    if String(node.name).begins_with('Mundu') or String(node.name).begins_with('Neriyathu'):
     var cotton:=ShaderMaterial.new();cotton.shader=load('res://humans/scripts/cotton.gdshader')
     cotton.set_shader_parameter('cloth_tint',material.albedo_color)
     cotton.set_shader_parameter('kasavu','Kasavu' in source.resource_name)
     cotton.set_shader_parameter('lower_wrap',String(node.name).begins_with('Mundu'))
     cotton.set_shader_parameter('body_height',float(actor.height))
     cotton.set_shader_parameter('front_clearance',.012 if String(node.name).begins_with('Neriyathu') else 0.0)
     cotton.set_shader_parameter('thread_count',Vector2(700,850) if String(node.name).begins_with('Mundu') else Vector2(300,1000))
     node.set_surface_override_material(surface,cotton)
     actor.cottons.append({'material':cotton,'border':'Kasavu' in source.resource_name})
    actor.bindings.append({'kind':kind,'material':material,'original':material.albedo_color})
  actor.rests=[];actor.global_rests=[];actor.skin_bindings=[]
  for i in range(actor.skeleton.get_bone_count()):
   actor.rests.append(actor.skeleton.get_bone_rest(i));actor.global_rests.append(actor.skeleton.get_bone_global_rest(i))
  for mesh in actor.meshes:
   if mesh.skin==null:continue
   mesh.skin=mesh.skin.duplicate()
   var skin_data:Dictionary={'skin':mesh.skin,'poses':[],'bones':[]}
   for i in range(mesh.skin.get_bind_count()):
    skin_data.poses.append(mesh.skin.get_bind_pose(i))
    var bone:int=mesh.skin.get_bind_bone(i)
    if bone<0:bone=actor.skeleton.find_bone(mesh.skin.get_bind_name(i))
    skin_data.bones.append(bone)
   actor.skin_bindings.append(skin_data)
  actor.joint_fits=JSON.parse_string(FileAccess.get_file_as_string('res://humans/assets/'+stem+'-joint-fits.json'))
  actor.pose_corrections=[];actor.position_corrections=[]
  actors[sex]=actor
  actor.player=build_player(actor,stem)
  actor.cloth=load('res://humans/scripts/mundu_cloth.gd').new()
  actor.skeleton.get_parent().add_child(actor.cloth)
  actor.cloth.setup(JSON.parse_string(FileAccess.get_file_as_string('res://humans/assets/'+stem+'-cloth.json')),actor.skeleton,{})
  actor.cloth.name='SimulatedMundu'
  actor.drape=null
  if sex==1:
   var fabric_data=JSON.parse_string(FileAccess.get_file_as_string('res://humans/assets/'+stem+'-cloth.json'))
   actor.drape=load('res://humans/scripts/mundu_cloth.gd').new();actor.skeleton.get_parent().add_child(actor.drape)
   actor.drape.setup(fabric_data.upper_drape,actor.skeleton,{})
   actor.drape.name='SimulatedNeriyathu'
 var actor:Dictionary=actors[sex]
 active_sex=sex;actor.model.visible=true
 meshes.assign(actor.meshes);bindings.assign(actor.bindings);cloth_materials.assign(actor.cottons);skeleton=actor.skeleton;player=actor.player
 native_height=float(actor.height);native_ground=float(actor.ground);dynamic_cloth=actor.cloth;dynamic_drape=actor.drape
 player.play(motion_name);player.advance(0)
func build_player(actor:Dictionary,stem:String,clips:Array=[]) -> AnimationPlayer:
 var result:=AnimationPlayer.new();add_child(result);result.root_node=NodePath('..');result.callback_mode_process=AnimationMixer.ANIMATION_CALLBACK_MODE_PROCESS_MANUAL
 var data=JSON.parse_string(FileAccess.get_file_as_string('res://humans/assets/'+stem+'-motion.json'))
 actor.motion_clips=data.clips
 var library:=AnimationLibrary.new()
 for name in data.clips:
  if not clips.is_empty() and name not in clips:continue
  var clip:Dictionary=data.clips[name]
  var animation:=Animation.new();animation.length=float(clip.duration);animation.loop_mode=Animation.LOOP_LINEAR if clip.loop else Animation.LOOP_NONE
  for j in range(data.bones.size()):
   var index:int=actor.skeleton.find_bone(data.bones[j])
   if index<0:continue
   var track:=animation.add_track(Animation.TYPE_ROTATION_3D)
   animation.track_set_path(track,NodePath(str(get_path_to(actor.skeleton))+':'+data.bones[j]))
   var rest:Quaternion=actor.skeleton.get_bone_rest(index).basis.orthonormalized().get_rotation_quaternion()
   for f in range(clip.frames.size()):
    var q:Array=clip.frames[f][j]
    animation.rotation_track_insert_key(track,float(clip.duration)*f/(clip.frames.size()-1),rest*Quaternion(q[0],q[1],q[2],q[3]))
  var pelvis:int=actor.skeleton.find_bone('pelvis')
  var track:=animation.add_track(Animation.TYPE_POSITION_3D)
  animation.track_set_path(track,NodePath(str(get_path_to(actor.skeleton))+':pelvis'))
  var rest_position:Vector3=actor.skeleton.get_bone_rest(pelvis).origin
  for f in range(clip.heave.size()):
   var offset:Array=clip.pelvis_offset[f] if clip.has('pelvis_offset') else [0,float(clip.heave[f]),0]
   animation.position_track_insert_key(track,float(clip.duration)*f/(clip.heave.size()-1),rest_position+Vector3(offset[0],offset[1],offset[2]))
  library.add_animation(name,animation)
 result.add_animation_library('',library)
 return result
func configure(config:Dictionary) -> void:
 configuration=config.duplicate(true);select_actor(int(config.get('sex',0)))
 scale=Vector3.ONE*float(config.get('Height',1.74))/native_height
 for mesh in meshes:
  for i in range(mesh.get_blend_shape_count()):
   var name:String=mesh.mesh.get_blend_shape_name(i);var stem:=name.trim_suffix('Minus').trim_suffix('Plus');var value:float=config.get(stem,0.0)
   mesh.set_blend_shape_value(i,maxf(0,-value) if name.ends_with('Minus') else maxf(0,value))
  if String(mesh.name).begins_with('HairShort'):mesh.visible=int(config.get('hair',0))==0
  if String(mesh.name).begins_with('HairLong'):mesh.visible=int(config.get('hair',0))==1
  if String(mesh.name).begins_with('Mundu'):mesh.visible=false
  if String(mesh.name).begins_with('Neriyathu'):mesh.visible=false
  if String(mesh.name).begins_with('Moustache'):mesh.visible=bool(config.get('moustache',active_sex==0))
 refit_skeleton(config)
 player.advance(0);apply_fitted_pose()
 var cloth_config:Dictionary=config.duplicate(true)
 garment_folded=motion_name=='Jog' and bool(config.get('fold_for_jog',true))
 cloth_config.folded_mundu=garment_folded
 dynamic_cloth.fit(cloth_config)
 for mesh in meshes:
  if String(mesh.name).begins_with('HumanBody'):dynamic_cloth.fit_body_radii(mesh)
 if dynamic_drape!=null:
  dynamic_drape.fit(config)
  for mesh in meshes:
   if String(mesh.name).begins_with('EverydayClothes'):dynamic_drape.bind_surface_contact(mesh)
 for cloth in cloth_materials:
  if cloth.border:cloth.material.set_shader_parameter('cloth_tint',Color(config.get('border','#a98c52' if active_sex==1 else '#5c6a70')))
 var skin:Color=Color('#f8eee5').lerp(Color('#684632'),float(config.get('tone',.45)))
 var hair:=Color('#211b14').lerp(Color('#b0a99a'),float(config.get('grey',0)))
 for binding in bindings:
  if binding.kind=='skin':binding.material.albedo_color=skin
  if binding.kind=='hair':binding.material.albedo_color=hair
  if binding.kind=='outfit':binding.material.albedo_color=Color(config.get('outfit','#ffffff')) if active_sex==0 else Color(config.get('outfit','#7a2432'))
func set_motion(name:String) -> void:
 if player==null or not player.has_animation(name):return
 motion_name=name;walking=name in ['Walk','Jog'];player.play(name,.22)
 update_activity_clothing()
func seek_motion(seconds:float) -> void:
 if player!=null:
  player.seek(seconds,true)
  apply_fitted_pose()
  update_cloth_pose()
  if dynamic_cloth!=null:dynamic_cloth.reset_pose()
  if dynamic_drape!=null:dynamic_drape.reset_pose()
  update_hand_clearance()
func _process(dt:float) -> void:
 if skeleton==null:return
 # Keep legacy walk toggle compatible while all joint movement comes from clips.
 if walking and motion_name=='Idle':set_motion('Walk')
 if not paused:
  player.advance(dt*playback_rate)
  apply_fitted_pose()
  cloth_response=move_toward(cloth_response,1.0 if motion_name=='Walk' else 1.35 if motion_name=='Jog' else .12,dt*3.0)
 update_cloth_pose()
 for side in ['l','r']:
  for part in ['upperarm_','lowerarm_','thigh_','calf_']:
   var index:=skeleton.find_bone(part+side)
   if index>=0:
    var factor:=1+float(configuration.get('Arms' if part in ['upperarm_','lowerarm_'] else 'Legs',0))*.05
    skeleton.set_bone_pose_scale(index,skeleton.get_bone_rest(index).basis.get_scale()*Vector3(1,factor,1))
 var floor_height:float=INF
 var actor:Dictionary=actors[active_sex]
 if actor.has('sole_markers'):
  for marker in actor.sole_markers:
   var point:=Vector3.ZERO
   for influence in marker:
    point+=(skeleton.get_bone_global_pose(influence.bone)*influence.local)*float(influence.weight)
   floor_height=minf(floor_height,point.y)
 var flight:=false
 if motion_name=='Jog' and actor.motion_clips.has('Jog'):
  var clip:Dictionary=actor.motion_clips.Jog
  var phase:float=fposmod(player.current_animation_position/maxf(float(clip.duration),.001),1.0)
  var support:float=float(clip.get('support_fraction',.4))
  flight=phase>=support and fposmod(phase+.5,1.0)>=support
 position.y=(-minf(0,floor_height) if flight else -floor_height)*scale.y if not is_inf(floor_height) else -native_ground*scale.y
 if not paused:
  if dynamic_cloth!=null:dynamic_cloth.step(dt*playback_rate)
  if dynamic_drape!=null:dynamic_drape.step(dt*playback_rate)
 update_hand_clearance()

func update_cloth_pose() -> void:
 var phase:float=TAU*player.current_animation_position/maxf(player.current_animation_length,.001)
 for cloth in cloth_materials:
  cloth.material.set_shader_parameter('motion_phase',phase)
  cloth.material.set_shader_parameter('motion_strength',cloth_response)

func read_frame(values:Array) -> Transform3D:
 return Transform3D(Basis(Vector3(values[0],values[1],values[2]),Vector3(values[4],values[5],values[6]),Vector3(values[8],values[9],values[10])),Vector3(values[12],values[13],values[14]))
func refit_skeleton(config:Dictionary) -> void:
 var actor:Dictionary=actors[active_sex];var data:Dictionary=actor.joint_fits
 var globals:Array[Transform3D]=[]
 for i in range(skeleton.get_bone_count()):
  var name:String=skeleton.get_bone_name(i);var fitted:Transform3D=actor.global_rests[i]
  var base:Transform3D=read_frame(data.basis[name])
  var rotation:Quaternion=fitted.basis.get_rotation_quaternion()
  for key in data.morphs:
   var stem:String=String(key).trim_suffix('Minus').trim_suffix('Plus')
   var amount:float=float(config.get(stem,0))
   var weight:float=maxf(0,-amount) if String(key).ends_with('Minus') else maxf(0,amount)
   if weight==0:continue
   var target:Transform3D=read_frame(data.morphs[key][name])
   fitted.origin+=(target.origin-base.origin)*weight
   var delta:Quaternion=target.basis.get_rotation_quaternion()*base.basis.get_rotation_quaternion().inverse()
   rotation=Quaternion.IDENTITY.slerp(delta,weight)*rotation
  fitted.basis=Basis(rotation);globals.append(fitted)
 actor.pose_corrections.clear();actor.position_corrections.clear()
 for i in range(skeleton.get_bone_count()):
  var parent:int=skeleton.get_bone_parent(i)
  var rest:Transform3D=globals[parent].affine_inverse()*globals[i] if parent>=0 else globals[i]
  skeleton.set_bone_rest(i,rest)
  var original:Transform3D=actor.rests[i]
  actor.pose_corrections.append(rest.basis.get_rotation_quaternion()*original.basis.get_rotation_quaternion().inverse())
  actor.position_corrections.append(rest.origin-original.origin)
 for binding in actor.skin_bindings:
  for j in range(binding.poses.size()):
   var bone:int=binding.bones[j]
   if bone>=0:binding.skin.set_bind_pose(j,globals[bone].affine_inverse()*actor.global_rests[bone]*binding.poses[j])
 actor.sole_markers=[]
 for sample in data.get('sole_contacts',[]):
  var point:Vector3=Vector3(sample.point[0],sample.point[1],sample.point[2])
  for key in sample.morphs:
   var stem:String=String(key).trim_suffix('Minus').trim_suffix('Plus')
   var amount:float=float(config.get(stem,0))
   var weight:float=maxf(0,-amount) if String(key).ends_with('Minus') else maxf(0,amount)
   var target:Array=sample.morphs[key]
   point+=(Vector3(target[0],target[1],target[2])-Vector3(sample.point[0],sample.point[1],sample.point[2]))*weight
  var influences:Array=[]
  for bone_name in sample.weights:
   var bone:int=skeleton.find_bone(bone_name)
   influences.append({'bone':bone,'local':globals[bone].affine_inverse()*point,'weight':float(sample.weights[bone_name])})
  actor.sole_markers.append(influences)
func apply_fitted_pose() -> void:
 var actor:Dictionary=actors[active_sex]
 for i in range(actor.pose_corrections.size()):
  skeleton.set_bone_pose_rotation(i,actor.pose_corrections[i]*skeleton.get_bone_pose_rotation(i))
  # Only pelvis has translation keys; reset other positions rather than accumulating.
  skeleton.set_bone_pose_position(i,skeleton.get_bone_pose_position(i)+actor.position_corrections[i] if skeleton.get_bone_name(i)=='pelvis' else skeleton.get_bone_rest(i).origin)

func update_hand_clearance() -> void:
 if dynamic_cloth!=null:GarmentClearance.apply(self)

func update_activity_clothing() -> void:
 if dynamic_cloth==null:return
 var wanted:bool=motion_name=='Jog' and bool(configuration.get('fold_for_jog',true))
 if wanted==garment_folded:return
 garment_folded=wanted
 var config:Dictionary=configuration.duplicate(true);config.folded_mundu=wanted
 dynamic_cloth.fit(config)
 for mesh in meshes:
  if String(mesh.name).begins_with('HumanBody'):dynamic_cloth.fit_body_radii(mesh)
