extends SceneTree
const CLIPS:=["Idle","Walk","Turn","Carry"]
var PATHS:=PackedStringArray(["res://assets/idle.ozz","res://assets/walk.ozz","res://assets/turn.ozz","res://assets/carry.ozz"])
func _initialize()->void:call_deferred("run")
func run()->void:
 var actor=load("res://assets/resident.glb").instantiate()
 root.add_child(actor)
 var ctl:AnimationPlayer=actor.find_children("*","AnimationPlayer",true,false)[0]
 var rig:Skeleton3D=actor.find_children("*","Skeleton3D",true,false)[0]
 var second=load("res://assets/resident.glb").instantiate()
 root.add_child(second)
 var native:Skeleton3D=second.find_children("*","Skeleton3D",true,false)[0]
 var source=ClassDB.instantiate("OzzResidentPlayback")
 if not source or not source.configure("res://assets/resident.ozz",PATHS) or not source.add_actor(native):
  push_error("Native rig/cache binding failed.");quit(1);return
 var hand:=rig.find_bone("hand_r")
 var head:=rig.find_bone("head")
 var results:Dictionary={}
 for clip in CLIPS.size():
  var label:String=CLIPS[clip]
  ctl.play(label)
  var length:=ctl.get_animation(label).length
  var err:=0.;var angle:=0.;var wrist:=0.;var gaze:=0.;var worst:=""
  for ratio in [.05,.2,.44,.67,.84,.97]:
   ctl.seek(length*ratio,true)
   source.sample(clip,ratio,0.,true)
   for i in rig.get_bone_count():
    var a:=rig.get_bone_global_pose(i)
    var b:=native.get_bone_global_pose(i)
    var d:=a.origin.distance_to(b.origin)
    if d>err:err=d;worst=String(rig.get_bone_name(i))
    angle=maxf(angle,a.basis.get_rotation_quaternion().angle_to(b.basis.get_rotation_quaternion()))
   wrist=maxf(wrist,rig.get_bone_global_pose(hand).origin.distance_to(native.get_bone_global_pose(hand).origin))
   gaze=maxf(gaze,rig.get_bone_global_pose(head).basis.z.angle_to(native.get_bone_global_pose(head).basis.z))
  results[label]={"godot_length":length,"ozz_length":source.duration(clip),"joint_error_m":err,"joint_angle_deg":rad_to_deg(angle),"hand_error_m":wrist,"gaze_deg":rad_to_deg(gaze),"worst_bone":worst}
  print("POSE ",label," ",results[label])
 var file:=FileAccess.open(OS.get_cmdline_user_args()[0],FileAccess.WRITE);file.store_string(JSON.stringify(results,"  "));file.close();quit()
