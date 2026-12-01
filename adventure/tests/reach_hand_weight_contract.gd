extends SceneTree
const Person=preload('res://adventure/person_visual.gd')
const Surface=preload('res://adventure/tests/skinned_surface_audit.gd')
var failures:Array[String]=[]
var person
func _initialize()->void:call_deferred('run')
func check(ok:bool,label:String)->void:
 print(('PASS 'if ok else 'FAIL ')+label)
 if not ok:failures.append(label)
func maximum(first:PackedVector3Array,last:PackedVector3Array)->float:
 var value=0.0
 for index in range(first.size()):value=maxf(value,first[index].distance_to(last[index]))
 return value
func prepare(poses:Array)->void:
 for index in range(poses.size()):person.rig.set_bone_pose(index,poses[index])
 person.rig.force_update_all_bone_transforms()
func arm_bone(name:String,side:String)->bool:
 return name.ends_with('_'+side)and(name in ['upperarm_'+side,'lowerarm_'+side,'hand_'+side]or person._finger(name))
func run()->void:
 person=Person.new();root.add_child(person);person.clock=0;person.tick(0)
 var poses:Array=[]
 for index in range(person.rig.get_bone_count()):poses.append(person.rig.get_bone_pose(index))
 for heading in [0.0,.71,-2.19]:
  person.global_transform=Transform3D(Basis(Vector3.UP,heading),Vector3(3.2,.18,-4.1))
  for side in ['l','r']:
   var sign_side=1.0 if side=='l'else -1.0
   var goal=person.to_global(Vector3(sign_side*.37,1.25,.52));var normal=person.global_basis*Vector3.FORWARD;var direction=person.global_basis.y
   for explicit_pole in [false,true]:
    var pole=person.to_global(Vector3(sign_side*.62,1.05,.02))if explicit_pole else Vector3.INF
    prepare(poses);var reference=Surface.skin_geometry(person,[]).points
    var expected_error=person.world_point('middle_02_'+side).distance_to(goal)
    var returned=person.reach_hand(side,goal,normal,direction,0.0,.75,pole)
    var zero=maximum(reference,Surface.skin_geometry(person,[]).points)
    var label=side+' heading '+str(heading)+' '+('explicit'if explicit_pole else 'default')+' pole'
    check(zero==0.0,label+' zero weight leaves actual full skin bit-exact ('+str(zero)+' m)')
    check(returned==expected_error,label+' zero weight reports the unchanged actual palm error')
    for weight in [.000001,.0001,.001,.01]:
     prepare(poses);var before:Array=[]
     for index in range(person.rig.get_bone_count()):before.append(person.rig.get_bone_pose(index))
     returned=person.reach_hand(side,goal,normal,direction,weight,.75,pole)
     var movement=maximum(reference,Surface.skin_geometry(person,[]).points)
     check(movement<=3.0*weight+.000001,label+' small weight '+str(weight)+' smoothly moves actual skin ('+str(movement)+' m)')
     var actual_error=person.world_point('middle_02_'+side).distance_to(goal)
     check(absf(returned-actual_error)<.0000001,label+' weight '+str(weight)+' returns actual blended palm error')
     var other_changed=false
     for index in range(person.rig.get_bone_count()):
      if arm_bone(String(person.rig.get_bone_name(index)),side):continue
      if person.rig.get_bone_pose(index)!=before[index]:other_changed=true
     check(not other_changed,label+' weight '+str(weight)+' preserves the other arm and full body locals')
 person.free();print('REACH_HAND_WEIGHT_FAILURES ',failures);quit(0 if failures.is_empty()else 1)
