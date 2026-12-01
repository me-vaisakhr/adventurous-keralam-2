extends SceneTree
var rig:Skeleton3D
var player:AnimationPlayer
var body:MeshInstance3D
func find_nodes(node:Node)->void:
 if node is Skeleton3D:rig=node
 if node is AnimationPlayer:player=node
 if node is MeshInstance3D and String(node.name).contains("StudyBody"):body=node
 for child in node.get_children():find_nodes(child)
func _initialize()->void:call_deferred("run")
func run()->void:
 var actor=load("res://humans/research/assets/transition-actor-contact.glb").instantiate();root.add_child(actor);find_nodes(actor)
 var animation:StringName
 for name in player.get_animation_list():
  if String(name).to_lower().ends_with("vault"):animation=name
 assert(not animation.is_empty());player.play(animation);player.pause()
 var arrays:Array=body.mesh.surface_get_arrays(0);var vertices:PackedVector3Array=arrays[Mesh.ARRAY_VERTEX];var bones:PackedInt32Array=arrays[Mesh.ARRAY_BONES];var weights:PackedFloat32Array=arrays[Mesh.ARRAY_WEIGHTS];var influences=bones.size()/vertices.size();var collisions:=0;var worst:=0.0
 var sample_count=int(round((player.get_animation(animation).length-1.0/60.0)*120.0))+1
 for sample in range(sample_count):
  player.seek((1.0+float(sample)*.5)/60.0,true);rig.force_update_all_bone_transforms();var transforms:Array[Transform3D]=[]
  for bind in range(body.skin.get_bind_count()):
   var bone=body.skin.get_bind_bone(bind)
   if bone<0:bone=rig.find_bone(body.skin.get_bind_name(bind))
   transforms.append(rig.global_transform*rig.get_bone_global_pose(bone)*body.skin.get_bind_pose(bind))
  for i in range(vertices.size()):
   var point:=Vector3.ZERO
   for k in range(influences):point+=transforms[bones[i*influences+k]]*vertices[i]*weights[i*influences+k]
   var depth=min(.55-abs(point.x),.225-abs(point.z),point.y-.706,.75-point.y)
   if depth>.003:
    collisions+=1;worst=max(worst,depth)
    if collisions<=4:
     var names:Array=[]
     for k in range(influences):
      if weights[i*influences+k]>.2:names.append([body.skin.get_bind_name(bones[i*influences+k]),weights[i*influences+k]])
     print("NATIVE_TABLE_DETAIL ",sample," vertex ",i," point ",point," skin ",names)
 print("NATIVE_VAULT_CLEARANCE ",collisions," max_depth_m ",worst);assert(collisions==0,"Native body crosses table between cached poses")
 print("NATIVE_VAULT_CLEARANCE_PASS · ",sample_count," integer and midpoint poses");quit()
