extends SceneTree
const Person=preload('res://adventure/person_visual.gd')
const Boarding=preload('res://adventure/boarding_motion.gd')
const Layout=preload('res://adventure/occupant_layout.gd')
const Surface=preload('res://adventure/tests/skinned_surface_audit.gd')
const TOLERANCE=.0001
class Fixtures extends Node3D:
 var nodes:Dictionary={}
 var rests:Dictionary={}
var jeep
var person
var failures:Array[String]=[]
func _initialize()->void:call_deferred('run')
func check(ok:bool,label:String)->void:
 print(('PASS 'if ok else 'FAIL ')+label)
 if not ok:failures.append(label)
func lower(label:String)->bool:
 return label=='pelvis'or label.begins_with('thigh_')or label.begins_with('calf_')or label.begins_with('foot_')or label.begins_with('ball_')
func maximum_difference(first:Dictionary,last:Dictionary,lower_only:bool)->Dictionary:
 var maximum=0.0;var label='';var index_at=-1
 for index in range(first.points.size()):
  if lower_only and not lower(first.labels[index]):continue
  var delta=Vector3(first.points[index]).distance_to(last.points[index])
  if delta>maximum:maximum=delta;label=String(first.labels[index])if first.has('labels')else 'cloth';index_at=index
 return {'maximum':maximum,'label':label,'vertex':index_at}
func pose(id:String,progress:float)->Dictionary:
 var sample=Boarding.sample(id,progress)
 person.global_transform=jeep.nodes.body.global_transform*Transform3D(Basis(Vector3.UP,float(sample.yaw)),Vector3(sample.hip)-Vector3(0,.975,0))
 person.tick(0);person.pose_boarding(jeep,sample)
 return Surface.skin_geometry(person,[])
func support_arm(id:String)->void:
 var side='r'if id=='driver'else 'l'
 for pair in [[.1018,.102],[.9468,.947]]:
  var first=pose(id,pair[0]);var last=pose(id,pair[1]);var maximum=0.0;var at=''
  for index in range(first.points.size()):
   var label=String(first.labels[index])
   if not label.ends_with('_'+side):continue
   if not(label.begins_with('upperarm_')or label.begins_with('lowerarm_')or label.begins_with('hand_')or label.begins_with('thumb_')or label.begins_with('index_')or label.begins_with('middle_')or label.begins_with('ring_')or label.begins_with('pinky_')):continue
   var difference=Vector3(first.points[index]).distance_to(last.points[index])
   if difference>maximum:maximum=difference;at=label
  check(maximum<.002,id+' support arm has no pole/curl jump across '+str(pair)+' (max '+str(maximum)+' m, '+at+')')
 pose(id,1)
 var neutral_error=0.0
 for index in range(person.rig.get_bone_count()):
  var name=String(person.rig.get_bone_name(index))
  if not(name.begins_with('upperarm_')or name.begins_with('lowerarm_')or name.begins_with('hand_')or person._finger(name)):continue
  var expected=Transform3D(person.supported_base.Chair[index]).basis.get_rotation_quaternion()
  var actual=person.rig.get_bone_pose_rotation(index)
  neutral_error=maxf(neutral_error,minf((expected-actual).length(),(expected+actual).length()))
 check(neutral_error<.000001,id+' released final arms and fingers exactly return to canonical neutral Chair locals ('+str(neutral_error)+')')
func prefix_soles(id:String)->void:
 var minimum=INF;var at=0.0
 for frame in range(81):
  var progress=frame*.001;var skin=pose(id,progress)
  for index in range(skin.points.size()):
   var label=String(skin.labels[index])
   if not(label.begins_with('foot_')or label.begins_with('ball_')):continue
   if Vector3(skin.points[index]).y<minimum:minimum=Vector3(skin.points[index]).y;at=progress
 # scripts/test_world.gd puts the actual tar surface 12 mm above height_at.
 check(minimum>=.012,id+' intro actual soles stay above tar (minimum '+str(minimum)+' m at '+str(at)+')')
func boundary(id:String)->void:
 person.global_transform=Transform3D.IDENTITY;person.request_motion('Standing',.01);person.tick(1.0);person.clock=0;person.tick(0)
 # Compare actual world skin after placing both source and supported pelvis
 # at the same physical point. Root rebasing must not count as deformation.
 # The separate diagnostic prints the approach-stance horizontal shift.
 var sample=Boarding.sample(id,0);var basis=Basis(Vector3.UP,float(sample.yaw))
 var standing_pelvis=person._point('pelvis')
 person.global_transform=jeep.nodes.body.global_transform*Transform3D(basis,Vector3(sample.hip)-basis*standing_pelvis)
 person.tick(0)
 var standing=Surface.skin_geometry(person,[]);var standing_cloth=Surface.cloth_geometry(person)
 var boarding=pose(id,0);var boarding_cloth=Surface.cloth_geometry(person)
 var difference=maximum_difference(standing,boarding,true)
 check(difference.maximum<=TOLERANCE,id+' p0 actual lower-body skin equals source Standing at the same world pelvis ('+str(difference)+')')
 if standing_cloth.valid and boarding_cloth.valid and standing_cloth.source=='legacy'and boarding_cloth.source=='legacy':
  var cloth_difference=maximum_difference(standing_cloth,boarding_cloth,false)
  check(cloth_difference.maximum<=TOLERANCE,id+' p0 fallback garment equals source Standing at the same world pelvis ('+str(cloth_difference)+')')
 else:print('BOARDING_STANDING_CLOTH ',{'seat':id,'standing_source':standing_cloth.source,'boarding_source':boarding_cloth.source,'note':'baked supported garment boundary audited separately'})
 person.global_transform=jeep.nodes.body.global_transform*Transform3D(basis,Vector3(Layout.seat(id).entry)+Vector3(0,.012,0));person.tick(0)
 var approach=Surface.skin_geometry(person,[]);var approach_cloth=Surface.cloth_geometry(person)
 var actual_world=maximum_difference(approach,boarding,false)
 check(actual_world.maximum<=TOLERANCE,id+' p0 full actual world body equals on-foot approach Standing0 ('+str(actual_world)+')')
 if approach_cloth.valid and boarding_cloth.valid and approach_cloth.source=='legacy'and boarding_cloth.source=='legacy':
  var actual_cloth=maximum_difference(approach_cloth,boarding_cloth,false)
  check(actual_cloth.maximum<=TOLERANCE,id+' p0 actual world fallback garment equals on-foot approach Standing0 ('+str(actual_cloth)+')')
 var epsilon=.00001
 for progress in [0.0,.04,.08]:
  var first=pose(id,maxf(0,progress-epsilon));var last=pose(id,progress+epsilon)
  var step=maximum_difference(first,last,true)
  check(step.maximum<.0002,id+' intro leg skin is continuous at '+str(progress)+' ('+str(step)+')')
func run()->void:
 jeep=Fixtures.new();root.add_child(jeep);jeep.add_child(load('res://assets/monsoon-jeep.glb').instantiate())
 for node in jeep.find_children('*','Node3D',true,false):jeep.nodes[String(node.name)]=node;jeep.rests[String(node.name)]=node.transform
 person=Person.new();root.add_child(person)
 for id in ['driver','passenger']:boundary(id);support_arm(id);prefix_soles(id)
 person.free();print('BOARDING_STANDING_BOUNDARY_FAILURES ',failures);quit(0 if failures.is_empty()else 1)
