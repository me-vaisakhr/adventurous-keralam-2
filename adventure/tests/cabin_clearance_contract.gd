extends SceneTree
class Fixtures extends Node3D:
 var nodes:Dictionary={}
 var rests:Dictionary={}
var failures:Array[String]=[]
func check(ok:bool,label:String)->void:
 print(('PASS 'if ok else 'FAIL ')+label)
 if not ok:failures.append(label)
func _initialize()->void:call_deferred('run')
func disk_crossing(a:Vector3,b:Vector3,wheel:Transform3D,margin:float=.035)->bool:
 var p=wheel.affine_inverse()*a;var q=wheel.affine_inverse()*b
 for i in range(41):
  var at=p.lerp(q,i/40.0)
  var radial=Vector2(at.x,at.z).length()
  # Euclidean capsule-to-disk clearance, including the 12 mm rim section.
  # Expanding a rectangular bounding slab also rejects clear diagonal paths.
  var distance=Vector2(maxf(0,radial-.204),at.y).length()-.012-margin
  if distance<0:return true
 return false
func run()->void:
 var person=load('res://adventure/person_visual.gd').new();root.add_child(person);await process_frame
 var jeep=Fixtures.new();root.add_child(jeep);var model=load('res://assets/monsoon-jeep.glb').instantiate();jeep.add_child(model)
 for node in model.find_children('*','Node3D',true,false):jeep.nodes[String(node.name)]=node;jeep.rests[String(node.name)]=node.transform
 person.reparent(jeep.nodes.body,false);person.position=Vector3(.37,0,.3);person.rotation.y=PI
 person.request_motion('Chair',.01);person.tick(.1)
 var state={'jeep':{'steered':0.0,'accel':0.0},'controls':{'throttle':0.0,'brake':0.0,'clutch':0.0,'key':'heat'}}
 for frame in range(90):person.tick(1.0/60);person.pose_driver(jeep,state)
 var wheel:Transform3D=jeep.nodes.body.global_transform*jeep.rests.steering_wheel
 check(not disk_crossing(person.world_point('lowerarm_l'),person.world_point('hand_l'),wheel),'ignition forearm goes below the wheel instead of through the spokes')
 check(float(person.pose_errors.left_hand)<.025,'ignition fingers actually reach the real key')
 var hip=person.world_point('pelvis');var chest=person.world_point('spine_03')
 check(not disk_crossing(hip,chest,wheel,.13),'seated torso and shirt stay behind the steering assembly')
 print('CABIN_CLEARANCE_ERRORS ',person.pose_errors);print('CABIN_CLEARANCE_FAILURES ',failures);quit(0 if failures.is_empty()else 1)
