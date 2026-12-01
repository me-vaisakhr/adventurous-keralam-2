extends SceneTree
const Surface=preload('res://adventure/tests/skinned_surface_audit.gd')
const Layout=preload('res://adventure/occupant_layout.gd')
const Boarding=preload('res://adventure/boarding_motion.gd')
const SEAM_SEGMENTS=12
const LANDMARKS=['pelvis','thigh_l','calf_l','foot_l','thigh_r','calf_r','foot_r','spine_02']
const GUIDE_BONES=['pelvis','thigh_l','thigh_r','calf_l','calf_r']
class Fixtures extends Node3D:
 var nodes:Dictionary={}
 var rests:Dictionary={}
var jeep
var person
var bind_hip:Vector3
var bind_thigh:Dictionary={}
var uv=PackedVector2Array()
var indices=PackedInt32Array()
var output='/tmp/monsoon-supported-cloth-blue-first-v3-input'
var manifest:Dictionary={}
var standing=PackedVector3Array()
func _initialize()->void:call_deferred('run')
func vec(p:Vector3)->Array:return [p.x,p.y,p.z]
func topology()->void:
 for row in range(49):
  for col in range(97):uv.append(Vector2(col/96.0,row/48.0))
 for row in range(48):
  for col in range(96):
   if col==64:continue
   var a=row*97+col;indices.append_array(PackedInt32Array([a,a+1,a+98,a,a+98,a+97]))
 var start=uv.size()
 for row in range(49):
  for col in range(SEAM_SEGMENTS+1):uv.append(Vector2(64/96.0,row/48.0))
 for row in range(48):
  for col in range(SEAM_SEGMENTS):
   var a=start+row*(SEAM_SEGMENTS+1)+col;var b=a+SEAM_SEGMENTS+1
   indices.append_array(PackedInt32Array([a,a+1,b+1,a,b+1,b]))
func candidate_cloth_points()->PackedVector3Array:
 var result=PackedVector3Array();var offset=person._point('pelvis')-bind_hip
 var dl:Transform3D=person._bone('thigh_l')*Transform3D(bind_thigh.l).affine_inverse();var dr:Transform3D=person._bone('thigh_r')*Transform3D(bind_thigh.r).affine_inverse()
 for i in range(49*97):
  var p:Vector3=standing[i];var fitted=(dr*p).lerp(dl*p,smoothstep(-.1,.1,p.x))
  # Folded cloth descends from row0 to the hem at row24, then returns to
  # the waist at row48. Material UV.y is not distance down the body.
  var leg_weight=smoothstep(.03,.34,bind_hip.y-p.y)
  var base=(p+offset).lerp(fitted,leg_weight);result.append(person.to_global(base))
 for row in range(49):
  for col in range(SEAM_SEGMENTS+1):result.append(result[row*97+64].lerp(result[row*97],float(col)/SEAM_SEGMENTS))
 return result
func store_frame(body_file:FileAccess,seed_file:FileAccess,roots_file:FileAccess,pose_file:FileAccess,landmark_file:FileAccess,guide_file:FileAccess)->void:
 var body=Surface.skin_geometry(person,[])
 if not manifest.has('skin_vertex_count'):
  manifest.skin_vertex_count=body.points.size();var file=FileAccess.open(output+'/skin-indices.i32',FileAccess.WRITE);file.store_buffer(body.indices.to_byte_array());file.close()
  var mesh:MeshInstance3D=person.actor.find_child('StudyBody',true,false);var spine=PackedFloat32Array();var bindings:Array[String]=[]
  for index in range(mesh.skin.get_bind_count()):
   var bone=mesh.skin.get_bind_bone(index)
   if bone<0:bone=person.rig.find_bone(mesh.skin.get_bind_name(index))
   bindings.append(person.rig.get_bone_name(bone))
  for surface in range(mesh.mesh.get_surface_count()):
   var arrays=mesh.mesh.surface_get_arrays(surface);var weights:PackedFloat32Array=arrays[Mesh.ARRAY_WEIGHTS];var bones=arrays[Mesh.ARRAY_BONES];var count=arrays[Mesh.ARRAY_VERTEX].size();var influences=bones.size()/count
   for vertex in range(count):
    var value=0.0
    for influence in range(influences):
     var index=vertex*influences+influence
     if bindings[int(bones[index])].begins_with('spine_'):value+=weights[index]
    spine.append(value)
  file=FileAccess.open(output+'/skin-spine-weights.f32',FileAccess.WRITE);file.store_buffer(spine.to_byte_array());file.close();manifest.skin_spine_weights='skin-spine-weights.f32'
  var anchors=PackedInt32Array()
  for triangle in range(0,body.indices.size(),3):
   var keep=true
   for corner in range(3):
    if String(body.labels[body.indices[triangle+corner]])not in ['pelvis','spine_01','spine_02']:keep=false
   if keep:anchors.append_array(PackedInt32Array([body.indices[triangle],body.indices[triangle+1],body.indices[triangle+2]]))
  file=FileAccess.open(output+'/waist-anchor-indices.i32',FileAccess.WRITE);file.store_buffer(anchors.to_byte_array());file.close();manifest.waist_anchor_indices='waist-anchor-indices.i32'
 body_file.store_buffer(body.points.to_byte_array());seed_file.store_buffer(candidate_cloth_points().to_byte_array())
 var t:Transform3D=person.global_transform;var raw=PackedFloat32Array()
 for p in [t.basis.x,t.basis.y,t.basis.z,t.origin]:raw.append_array(PackedFloat32Array([p.x,p.y,p.z]))
 roots_file.store_buffer(raw.to_byte_array())
 var poses=PackedFloat32Array()
 for index in range(person.rig.get_bone_count()):
  var bone:Transform3D=person.rig.get_bone_pose(index)
  for p in [bone.basis.x,bone.basis.y,bone.basis.z,bone.origin]:poses.append_array(PackedFloat32Array([p.x,p.y,p.z]))
 pose_file.store_buffer(poses.to_byte_array())
 var landmarks=PackedVector3Array()
 for name in LANDMARKS:landmarks.append(person.world_point(name))
 landmark_file.store_buffer(landmarks.to_byte_array())
 var guide=PackedFloat32Array();var to_person:Transform3D=person.global_transform.affine_inverse()*person.rig.global_transform
 for name in GUIDE_BONES:
  var transform:Transform3D=to_person*person._bone(name)
  for p in [transform.basis.x,transform.basis.y,transform.basis.z,transform.origin]:guide.append_array(PackedFloat32Array([p.x,p.y,p.z]))
 guide_file.store_buffer(guide.to_byte_array())
func export_profile(id:String,seat_id:String,exiting:bool=false)->void:
 var settled=id in ['driver','passenger'];var count=5 if id=='driver'else 1 if id=='passenger'else 181
 var prefix=output+'/'+id;var bf=FileAccess.open(prefix+'-skin.f32',FileAccess.WRITE);var cf=FileAccess.open(prefix+'-seed.f32',FileAccess.WRITE);var rf=FileAccess.open(prefix+'-roots.f32',FileAccess.WRITE);var pf=FileAccess.open(prefix+'-pose.f32',FileAccess.WRITE);var wf=FileAccess.open(prefix+'-waist-ref.f32',FileAccess.WRITE)
 var lf=FileAccess.open(prefix+'-landmarks.f32',FileAccess.WRITE)
 var gf=FileAccess.open(prefix+'-guide-bones.f32',FileAccess.WRITE);var guides=PackedFloat32Array()
 person.reparent(jeep.nodes.body,false);person.transform=Layout.root_transform(seat_id)if exiting or settled else Transform3D.IDENTITY
 person.request_motion('Chair'if exiting or settled else 'Standing',.01)
 for frame in range(60):person.tick(1.0/60)
 var state={'jeep':{'steered':0.,'accel':0.},'controls':{'key':'off','brake':0.,'throttle':0.,'clutch':0.}}
 if exiting:
  if seat_id=='driver':person.pose_driver(jeep,state)
  else:person.pose_rider(jeep,seat_id)
 var phases=[];var max_foot=0.0;var full_contact_error=0.0;var worst={}
 for index in range(count):
  var phase=index/float(maxi(1,count-1))
  if settled:
   state.controls.brake=phase
   for frame in range(30):
    person.tick(1.0/60)
    if id=='driver':person.pose_driver(jeep,state)
    else:person.pose_rider(jeep,seat_id)
  else:
   var progress=1-phase if exiting else phase;var pose=Boarding.sample(seat_id,progress);pose.exiting=exiting
   person.transform=Transform3D(Basis(Vector3.UP,float(pose.yaw)),Vector3(pose.hip)-Vector3(0,.975,0))
   person.request_motion('Chair'if float(pose.sit)>.15 else 'Standing',.65);person.tick(2.65/(count-1));person.pose_boarding(jeep,pose)
  var error=maxf(float(person.pose_errors.get('left_foot',0)),float(person.pose_errors.get('right_foot',0)))
  if settled or(1-phase if exiting else phase)>=.08:full_contact_error=maxf(full_contact_error,error)
  if error>max_foot:
   max_foot=error;worst={'phase':phase,'errors':person.pose_errors.duplicate(true),'hip':vec(person.world_point('pelvis')),'left_thigh':vec(person.world_point('thigh_l')),'right_thigh':vec(person.world_point('thigh_r')),'left_ankle':vec(person.world_point('foot_l')),'right_ankle':vec(person.world_point('foot_r'))}
  store_frame(bf,cf,rf,pf,lf,gf)
  guides.append(1.0 if settled else float(Boarding.sample(seat_id,1-phase if exiting else phase).sit))
  var waist:Transform3D=person.global_transform.affine_inverse()*person.rig.global_transform*person._bone('spine_02');var reference=PackedFloat32Array()
  for point in [waist.basis.x,waist.basis.y,waist.basis.z,waist.origin]:reference.append_array(PackedFloat32Array([point.x,point.y,point.z]))
  wf.store_buffer(reference.to_byte_array());phases.append(phase)
 bf.close();cf.close();rf.close();pf.close();wf.close();lf.close();gf.close()
 var guide_blend=FileAccess.open(prefix+'-guide-blend.f32',FileAccess.WRITE);guide_blend.store_buffer(guides.to_byte_array());guide_blend.close()
 manifest.profiles.append({'id':id,'frames':count,'skin':id+'-skin.f32','seed':id+'-seed.f32','roots':id+'-roots.f32','pose':id+'-pose.f32','waist_ref':id+'-waist-ref.f32','landmarks':id+'-landmarks.f32','guide_bones':id+'-guide-bones.f32','guide_blend':id+'-guide-blend.f32','phases':phases,'exiting':exiting,'maximum_foot_error':max_foot,'maximum_full_contact_foot_error':full_contact_error,'standing_handoff_end_progress':.08})
 print('EXPORTED_SUPPORTED_CLOTH ',id,' ',count,' frames; foot error ',max_foot,' worst ',worst)
func run()->void:
 var args=OS.get_cmdline_user_args();var only='--driver-only'in args
 if only:output='/tmp/monsoon-supported-cloth-driver'
 var output_argument=args.find('--output')
 if output_argument>=0 and output_argument+1<args.size():output=String(args[output_argument+1])
 DirAccess.make_dir_recursive_absolute(output)
 jeep=Fixtures.new();root.add_child(jeep);jeep.add_child(load('res://assets/monsoon-jeep.glb').instantiate())
 for node in jeep.find_children('*','Node3D',true,false):jeep.nodes[String(node.name)]=node;jeep.rests[String(node.name)]=node.transform
 person=load('res://adventure/person_visual.gd').new();root.add_child(person);await process_frame
 person._seek('Standing',0);bind_hip=person._point('pelvis');bind_thigh={'l':person._bone('thigh_l'),'r':person._bone('thigh_r')};topology()
 for i in range(49*97):standing.append(Surface._cached(person,'Standing',0,uv[i]))
 var depths=PackedFloat32Array()
 for p in standing:depths.append(bind_hip.y-p.y)
 for row in range(49):
  for col in range(SEAM_SEGMENTS+1):depths.append(lerpf(depths[row*97+64],depths[row*97],float(col)/SEAM_SEGMENTS))
 var depth_file=FileAccess.open(output+'/binding-depths.f32',FileAccess.WRITE);depth_file.store_buffer(depths.to_byte_array());depth_file.close()
 var file=FileAccess.open(output+'/cloth-indices.i32',FileAccess.WRITE);file.store_buffer(indices.to_byte_array());file.close();file=FileAccess.open(output+'/cloth-uv.f32',FileAccess.WRITE);file.store_buffer(uv.to_byte_array());file.close()
 var wheel:Transform3D=jeep.nodes.body.global_transform*jeep.rests.steering_wheel
 manifest={'version':1,'vertex_count':uv.size(),'cloth_indices':'cloth-indices.i32','uv':'cloth-uv.f32','binding_depths':'binding-depths.f32','skin_indices':'skin-indices.i32','seam_segments':SEAM_SEGMENTS,'steering':{'origin':vec(wheel.origin),'basis':[vec(wheel.basis.x),vec(wheel.basis.y),vec(wheel.basis.z)],'radius':.2039,'tube':.012,'axis':1},'profiles':[]}
 manifest.bone_count=person.rig.get_bone_count();manifest.landmark_names=LANDMARKS;manifest.guide_bone_names=GUIDE_BONES;manifest.geometry_sources={}
 for path in ['res://adventure/boarding_motion.gd','res://adventure/person_visual.gd','res://adventure/occupant_layout.gd','res://adventure/limb_pose.gd','res://humans/research/assets/transition-actor-face.glb','res://assets/monsoon-jeep.glb']:manifest.geometry_sources[path]=FileAccess.get_sha256(path)
 export_profile('driver','driver')
 if not only:
  for seat in ['driver','passenger']:
   export_profile('enter_'+seat,seat,false);export_profile('exit_'+seat,seat,true)
  export_profile('passenger','passenger')
 file=FileAccess.open(output+'/manifest.json',FileAccess.WRITE);file.store_string(JSON.stringify(manifest,'  '));file.close()
 print('SUPPORTED_CLOTH_MANIFEST ',output+'/manifest.json');quit()
