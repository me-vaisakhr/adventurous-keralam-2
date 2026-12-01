extends SceneTree
class Fixtures extends Node3D:
 var nodes:Dictionary={}
 var rests:Dictionary={}
var failures:Array[String]=[]
func check(value:bool,label:String)->void:
 print(('PASS 'if value else 'FAIL ')+label)
 if not value:failures.append(label)
func _initialize()->void:call_deferred('run')
func run()->void:
 check(FileAccess.file_exists('res://adventure/person_visual.gd'),'the person can be presented in the shared world')
 if not failures.is_empty():quit(1);return
 var person=load('res://adventure/person_visual.gd').new();root.add_child(person);await process_frame
 check(person.rig!=null and person.player!=null,'existing rig and native animation player are preserved')
 person.locomotion(1.4,false);person.tick(.3)
 check(person.motion=='Walk'and person.cloth.is_visible_in_tree(),'walking synchronizes body and visible mundu')
 person.locomotion(3.4,true);person.tick(.3)
 check(person.motion=='Jog','jogging uses a separate recorded motion')
 var jeep=Fixtures.new();root.add_child(jeep);var model=load('res://assets/monsoon-jeep.glb').instantiate();jeep.add_child(model)
 for node in model.find_children('*','Node3D',true,false):jeep.nodes[String(node.name)]=node;jeep.rests[String(node.name)]=node.transform
 person.reparent(jeep.nodes.body,false);person.position=Vector3(.37,0,.3);person.rotation.y=PI
 person.locomotion(0,false);person.request_motion('Chair',.01);person.tick(.1)
 var state={'jeep':{'steered':0.0,'accel':0.0},'controls':{'throttle':0.0,'brake':0.0,'clutch':0.0,'key':'off'}}
 person.pose_driver(jeep,state)
 for name in ['hips','left_hand','right_hand','left_foot','right_foot']:
  check(float(person.pose_errors.get(name,INF))<.03,'driver '+name+' reaches the actual vehicle fixture')
 for side in ['l','r']:
  check(person.world_point('lowerarm_'+side).y<person.world_point('middle_02_'+side).y-.04,'driver elbow hangs naturally below the wheel grip '+side)
  check(person.world_point('hand_'+side).y<person.world_point('middle_02_'+side).y,'driver wrist approaches the wheel from below '+side)
 state.jeep.steered=.4;person.tick(.1);person.pose_driver(jeep,state)
 check(float(person.pose_errors.get('right_hand',INF))<.03,'steering keeps the right palm on the rim')
 var maximum=0.0
 for steering in [-.55,-.40,0.0,.40,.55]:
  state.jeep.steered=steering;person.tick(.1);person.pose_driver(jeep,state)
  maximum=maxf(maximum,maxf(float(person.pose_errors.left_hand),float(person.pose_errors.right_hand)))
 print('FULL_LOCK_HAND_ERROR ',maximum)
 check(maximum<.03,'both palms remain reachable through full steering lock')
 maximum=0
 for frame in range(240):
  jeep.rotation.y+=.006;jeep.nodes.body.rotation.z=sin(frame*.06)*.015;state.jeep.steered=sin(frame*.05)*.4
  person.tick(1.0/60);person.pose_driver(jeep,state)
  maximum=maxf(maximum,float(person.pose_errors.right_hand))
 print('MOVING_DRIVER_HAND_ERROR ',maximum)
 check(maximum<.03,'continuous targeting does not accumulate skeletal distortion')
 print('ADVENTURE_PERSON_ERRORS ',person.pose_errors)
 print('ADVENTURE_PERSON_FAILURES ',failures);quit(0 if failures.is_empty()else 1)
