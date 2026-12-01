extends SceneTree
var failures:Array[String]=[]
func check(value:bool,label:String)->void:
 print(('PASS 'if value else 'FAIL ')+label)
 if not value:failures.append(label)
func _initialize()->void:call_deferred('run')
func find_rig(node:Node)->Skeleton3D:
 if node is Skeleton3D:return node
 for child in node.get_children():
  var rig=find_rig(child)
  if rig:return rig
 return null
func point(rig:Skeleton3D,name:String)->Vector3:return rig.get_bone_global_pose(rig.find_bone(name)).origin
func run()->void:
 check(FileAccess.file_exists('res://adventure/limb_pose.gd'),'interaction pose solver exists')
 if not failures.is_empty():quit(1);return
 var actor=load('res://humans/research/assets/transition-actor-face.glb').instantiate();root.add_child(actor)
 var rig=find_rig(actor);var solve=load('res://adventure/limb_pose.gd')
 var a=point(rig,'upperarm_l');var b=point(rig,'lowerarm_l');var c=point(rig,'hand_l');var upper=a.distance_to(b);var lower=b.distance_to(c)
 var target=a+Vector3(.08,-.23,.25)
 solve.solve(rig,'upperarm_l','lowerarm_l','hand_l',target,a+Vector3(.4,-.1,0))
 check(point(rig,'hand_l').distance_to(target)<.002,'real rig wrist reaches a reachable control')
 check(absf(point(rig,'upperarm_l').distance_to(point(rig,'lowerarm_l'))-upper)<.001,'reaching does not stretch the upper arm')
 check(absf(point(rig,'lowerarm_l').distance_to(point(rig,'hand_l'))-lower)<.001,'reaching does not stretch the forearm')
 solve.solve(rig,'upperarm_l','lowerarm_l','hand_l',a+Vector3(0,0,10),a+Vector3(.4,-.1,0))
 check(point(rig,'hand_l').is_finite(),'unreachable controls cannot produce invalid bone transforms')
 check(point(rig,'hand_l').distance_to(a)<upper+lower+.002,'unreachable targets are clamped to anatomical reach')
 print('ADVENTURE_POSE_FAILURES ',failures);quit(0 if failures.is_empty()else 1)
