extends SceneTree
const Person=preload('res://adventure/person_visual.gd')
const Boarding=preload('res://adventure/boarding_motion.gd')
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
func place(sample:Dictionary)->void:
 person.global_transform=jeep.nodes.body.global_transform*Transform3D(Basis(Vector3.UP,float(sample.yaw)),Vector3(sample.hip)-Vector3(0,.975,0))
func geometry()->PackedVector3Array:
 var points=PackedVector3Array()
 # Read the actual skinned StudyBody, including torso, arms and fingers.
 for point in Surface.skin_geometry(person,[]).points:points.append(person.to_local(point))
 return points
func maximum_difference(a:PackedVector3Array,b:PackedVector3Array)->float:
 if a.size()!=b.size():return INF
 var maximum=0.0
 for index in range(a.size()):maximum=maxf(maximum,a[index].distance_to(b[index]))
 return maximum
func prepare_history(id:String,history:String)->void:
 person.request_motion('Chair'if history=='Chair'else 'Standing',.01);person.tick(1.2)
 if history=='IK':
  var previous=Boarding.sample(id,.58);place(previous);person.pose_boarding(jeep,previous)
  # Capture an already solved rig as the next animation's blend source.
  person.request_motion('Chair',.65)
func pose_with_history(id:String,progress:float,history:String,dt:float)->PackedVector3Array:
 prepare_history(id,history)
 var sample=Boarding.sample(id,progress);place(sample)
 person.request_motion('Chair'if float(sample.sit)>.15 else 'Standing',.65)
 person.tick(dt);person.pose_boarding(jeep,sample)
 return geometry()
func histories()->void:
 for id in ['driver','passenger']:
  for progress in [0.0,.30,.50,.687,.90,1.0]:
   var reference=pose_with_history(id,progress,'Standing',1.0/60)
   var maximum=0.0;var worst=''
   for variant in [['Standing',.21],['Chair',1.0/120],['IK',.002]]:
    var error=maximum_difference(reference,pose_with_history(id,progress,variant[0],variant[1]))
    if error>maximum:maximum=error;worst=String(variant[0])+' dt '+str(variant[1])
   check(maximum<=TOLERANCE,id+' full skinned body is history/dt independent at '+str(progress)+' (max '+str(maximum)+' m, '+worst+')')
func translations()->void:
 var translate=Callable(Boarding,'translate_sample')
 check(translate.is_valid(),'boarding exposes a common translation for hip, feet, knee poles and hand targets')
 if not translate.is_valid():return
 for id in ['driver','passenger']:
  for progress in [0.0,.05,.10,.15,.179]:
   var sample=Boarding.sample(id,progress);sample.exiting=true
   place(sample);person.request_motion('Standing',.01);person.tick(1.0);person.pose_boarding(jeep,sample)
   var reference=geometry()
   var delta=Vector3(.25 if id=='driver'else -.25,0,.035)*(1-smoothstep(0,.18,progress))
   var shifted=sample.duplicate(true);var returned=translate.call(shifted,delta)
   if returned is Dictionary:shifted=returned
   var target_error=0.0
   for key in ['hip','left_foot','right_foot']:target_error=maxf(target_error,Vector3(shifted[key]).distance_to(Vector3(sample[key])+delta))
   for side in sample.knee_poles:target_error=maxf(target_error,Vector3(shifted.knee_poles[side]).distance_to(Vector3(sample.knee_poles[side])+delta))
   for index in range(sample.hands.size()):target_error=maxf(target_error,Vector3(shifted.hands[index].point).distance_to(Vector3(sample.hands[index].point)+delta))
   check(target_error<=TOLERANCE,id+' landing correction co-translates every target at '+str(progress)+' (max '+str(target_error)+' m)')
   place(shifted);person.tick(1.0);person.pose_boarding(jeep,shifted)
   var maximum=maximum_difference(reference,geometry())
   check(maximum<=TOLERANCE,id+' common landing translation preserves the full local body at '+str(progress)+' (max '+str(maximum)+' m)')
func run()->void:
 jeep=Fixtures.new();root.add_child(jeep);jeep.add_child(load('res://assets/monsoon-jeep.glb').instantiate())
 for node in jeep.find_children('*','Node3D',true,false):jeep.nodes[String(node.name)]=node;jeep.rests[String(node.name)]=node.transform
 jeep.global_transform=Transform3D(Basis(Vector3.UP,.64),Vector3(4,.3,-3))
 person=Person.new();root.add_child(person)
 histories();translations()
 person.free()
 print('BOARDING_POSE_CONSISTENCY_FAILURES ',failures)
 quit(0 if failures.is_empty()else 1)
