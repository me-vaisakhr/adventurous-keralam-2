extends RefCounted
# Upper-body-only pose overlay. Lower-body motion and garment caches are untouched.
var study
var choice:=0
var skeleton:Skeleton3D
var poses:Dictionary={}
var current:Dictionary={}
var clock:=0.0
var cross_path:Array=[]
var cross_phase:=0.0
var path_initialized:=false
func _init(owner)->void:study=owner
func rig(node:Node)->Skeleton3D:
 if node is Skeleton3D:return node
 for child in node.get_children():
  var found=rig(child)
  if found:return found
 return null
func _arm(name:String)->bool:
 return name.begins_with("upperarm_")or name.begins_with("lowerarm_")or name.begins_with("hand_")or name.begins_with("index_")or name.begins_with("middle_")or name.begins_with("ring_")or name.begins_with("pinky_")or name.begins_with("thumb_")
func capture()->void:
 var found=rig(study.actor)
 if skeleton==found and not poses.is_empty():return
 skeleton=found;poses.clear();current.clear();cross_path.clear();path_initialized=false
 var old_animation=study.animation_name;var time=study.player.current_animation_position
 for label in ["Relaxed","ArmsCrossed","OpenPalms","SoftFist"]:
  for animation in study.player.get_animation_list():
   if String(animation).to_lower().ends_with(("Gesture"+label).to_lower()):
    study.player.play(animation);study.player.seek(1.0/60.0,true);study.player.pause();var target:Dictionary={}
    for i in range(skeleton.get_bone_count()):
     if _arm(skeleton.get_bone_name(i)):target[i]=skeleton.get_bone_pose_rotation(i)
    poses[label]=target
 for animation in study.player.get_animation_list():
  if String(animation).to_lower().ends_with("gesturecrosstransition"):
   var length=study.player.get_animation(animation).length
   for frame in range(81):
    study.player.play(animation);study.player.seek(length*float(frame)/80.0,true);study.player.pause();var target:Dictionary={}
    for i in range(skeleton.get_bone_count()):
     if _arm(skeleton.get_bone_name(i)):target[i]=skeleton.get_bone_pose_rotation(i)
    cross_path.append(target)
 study.player.play(old_animation);study.player.seek(time,true);study.player.pause()
func apply(delta:float=0.0)->void:
 if String(study.caches[study.selected].label)!="Standing":return
 capture()
 var label="Relaxed"if choice==0 else "ArmsCrossed"if choice==1 else "OpenPalms"
 if not poses.has(label):return
 clock+=delta
 if not path_initialized:
  cross_phase=1.0 if choice==1 else 0.0;path_initialized=true
 if choice in [0,1] and not cross_path.is_empty():
  cross_phase=move_toward(cross_phase,1.0 if choice==1 else 0.0,delta/1.8)
  var position=cross_phase*float(cross_path.size()-1);var a=int(position);var b=min(a+1,cross_path.size()-1)
  for i in cross_path[a]:
   var value:Quaternion=cross_path[a][i].slerp(cross_path[b][i],position-float(a));current[i]=value;skeleton.set_bone_pose_rotation(i,value)
  return
 var amount=1.0-exp(-delta/0.16)if delta>0 else 0.0
 for i in poses[label]:
  var start:Quaternion=current.get(i,skeleton.get_bone_pose_rotation(i));var desired:Quaternion=poses[label][i]
  if choice==2 and poses.has("SoftFist"):
   var t=fposmod(clock,6.0)/6.0;var closed=clamp((t-.15)/.25,0.,1.)*(1.0-clamp((t-.65)/.25,0.,1.));closed=closed*closed*(3.0-2.0*closed);desired=desired.slerp(poses["SoftFist"][i],closed)
  elif choice==0 and (String(skeleton.get_bone_name(i)).begins_with("index_")or String(skeleton.get_bone_name(i)).begins_with("middle_")):
   desired=desired*Quaternion(Vector3.RIGHT,sin(clock*TAU/5.5+float(i)*.6)*.015)
  var value=start.slerp(desired,amount);current[i]=value;skeleton.set_bone_pose_rotation(i,value)
 # Low-amplitude breathing is independent of leg/cloth motion; no head bob.
 var spine=skeleton.find_bone("spine_03")
 if spine>=0:skeleton.set_bone_pose_rotation(spine,skeleton.get_bone_pose_rotation(spine)*Quaternion(Vector3.RIGHT,sin(clock*TAU/4.5)*.003))
